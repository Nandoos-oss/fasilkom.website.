const { redis, getJ, setJ, hashPw, verifyPw, sign, auth, ROSTER } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { action, password, oldPassword, newPassword } = req.body || {};
    const nim = String((req.body || {}).nim || '').trim().toLowerCase();
    const isAdmin = nim === 'admin';

    if (action === 'change') {
      const a = auth(req);
      if (!a) return res.status(401).json({ error: 'Sesi habis' });
      if (!newPassword || newPassword.length < 6) return res.status(400).json({ error: 'Password baru minimal 6 karakter' });
      if (a.role === 'admin') return res.status(400).json({ error: 'Password admin diatur lewat environment variable ADMIN_PASSWORD' });
      const u = await getJ('user:' + a.nim);
      if (!u || !verifyPw(oldPassword || '', u.hash)) return res.status(403).json({ error: 'Password saat ini salah' });
      u.hash = hashPw(newPassword);
      await setJ('user:' + a.nim, u);
      return res.json({ ok: true });
    }

    if (!isAdmin && !ROSTER[nim]) return res.status(404).json({ error: 'NIM tidak terdaftar di kelas ini' });
    const name = isAdmin ? 'Admin' : ROSTER[nim];

    if (action === 'check') {
      if (isAdmin) return res.json({ exists: true, name });
      const u = await getJ('user:' + nim);
      return res.json({ exists: !!u, name });
    }

    // batasi percobaan salah
    const failKey = 'fail:' + nim;
    const fails = Number((await redis(['GET', failKey])) || 0);
    if (fails >= 8) return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.' });
    const bad = async (msg, code = 403) => {
      await redis(['INCR', failKey]);
      await redis(['EXPIRE', failKey, 900]);
      return res.status(code).json({ error: msg });
    };

    if (action === 'register') {
      if (isAdmin) return res.status(400).json({ error: 'Admin tidak perlu daftar' });
      if (!password || password.length < 6) return res.status(400).json({ error: 'Password minimal 6 karakter' });
      if (await getJ('user:' + nim)) return res.status(409).json({ error: 'NIM ini sudah terdaftar. Silakan login.' });
      await setJ('user:' + nim, { hash: hashPw(password), createdAt: Date.now() });
      return res.json({ token: sign({ nim, role: 'student' }), user: { nim, name, role: 'student' } });
    }

    if (action === 'login') {
      if (isAdmin) {
        if (!process.env.ADMIN_PASSWORD) return res.status(500).json({ error: 'ADMIN_PASSWORD belum diatur di Vercel' });
        if (password !== process.env.ADMIN_PASSWORD) return bad('Password admin salah');
        await redis(['DEL', failKey]);
        return res.json({ token: sign({ nim: 'admin', role: 'admin' }), user: { nim: 'admin', name, role: 'admin' } });
      }
      const u = await getJ('user:' + nim);
      if (!u) return res.status(404).json({ error: 'NIM belum membuat password' });
      if (!verifyPw(password || '', u.hash)) return bad('Password salah');
      await redis(['DEL', failKey]);
      return res.json({ token: sign({ nim, role: 'student' }), user: { nim, name, role: 'student' } });
    }

    res.status(400).json({ error: 'Aksi tidak dikenal' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
