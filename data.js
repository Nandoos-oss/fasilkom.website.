const { redis, getJ, setJ, auth, uid, nameOf } = require('./_lib');

const EMPTY = () => ({ done: {}, ai: {} });

module.exports = async (req, res) => {
  const a = auth(req);
  if (!a) return res.status(401).json({ error: 'Sesi habis, silakan login lagi' });
  try {
    if (req.method === 'GET') {
      const [channels, tasks, state] = await Promise.all([
        getJ('channels', []),
        getJ('tasks', []),
        getJ('state:' + a.nim, EMPTY()),
      ]);
      return res.json({ user: { nim: a.nim, name: a.name, role: a.role }, channels, tasks, state });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const b = req.body || {};
    const adminOnly = () => {
      if (a.role !== 'admin') { res.status(403).json({ error: 'Khusus admin' }); return false; }
      return true;
    };

    switch (b.action) {
      case 'toggleDone': {
        const st = await getJ('state:' + a.nim, EMPTY());
        if (b.done) st.done[b.taskId] = true; else delete st.done[b.taskId];
        await setJ('state:' + a.nim, st);
        await redis(['SADD', 'stateusers', a.nim]);
        return res.json({ ok: true });
      }
      case 'addChannel': {
        if (!adminOnly()) return;
        const name = String(b.name || '').trim();
        if (!name) return res.status(400).json({ error: 'Nama channel wajib diisi' });
        const channels = await getJ('channels', []);
        channels.push({ id: uid(), name, teacher: String(b.teacher || '').trim(), emoji: String(b.emoji || '📚').trim() || '📚' });
        await setJ('channels', channels);
        return res.json({ channels });
      }
      case 'deleteChannel': {
        if (!adminOnly()) return;
        const channels = (await getJ('channels', [])).filter((c) => c.id !== b.id);
        const tasks = (await getJ('tasks', [])).filter((t) => t.channelId !== b.id);
        await setJ('channels', channels);
        await setJ('tasks', tasks);
        return res.json({ channels, tasks });
      }
      case 'addTask': {
        if (!adminOnly()) return;
        const title = String(b.title || '').trim();
        if (!title || !b.channelId || !b.deadline) return res.status(400).json({ error: 'Channel, judul, dan deadline wajib diisi' });
        if (Number.isNaN(new Date(b.deadline).getTime())) return res.status(400).json({ error: 'Format deadline salah' });
        const tasks = await getJ('tasks', []);
        tasks.push({ id: uid(), channelId: b.channelId, title, description: String(b.description || ''), deadline: b.deadline, createdAt: Date.now() });
        await setJ('tasks', tasks);
        return res.json({ tasks });
      }
      case 'deleteTask': {
        if (!adminOnly()) return;
        const tasks = (await getJ('tasks', [])).filter((t) => t.id !== b.id);
        await setJ('tasks', tasks);
        return res.json({ tasks });
      }
      case 'submissions': {
        if (!adminOnly()) return;
        const nims = (await redis(['SMEMBERS', 'stateusers'])) || [];
        const subs = [];
        for (const nim of nims) {
          const st = await getJ('state:' + nim, EMPTY());
          subs.push({ nim, name: nameOf(nim), state: st });
        }
        subs.sort((x, y) => x.nim.localeCompare(y.nim));
        return res.json({ subs });
      }
      default:
        return res.status(400).json({ error: 'Aksi tidak dikenal' });
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
