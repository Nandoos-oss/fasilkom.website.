const { redis, getJ, setJ, auth } = require('./_lib');

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';

async function claude(system, user, maxTokens) {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY belum diatur di Vercel');
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || 'Gagal memanggil AI');
  return (j.content || []).map((c) => c.text || '').join('').trim();
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const a = auth(req);
  if (!a) return res.status(401).json({ error: 'Sesi habis, silakan login lagi' });
  try {
    const { taskId } = req.body || {};
    const [tasks, channels] = await Promise.all([getJ('tasks', []), getJ('channels', [])]);
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return res.status(404).json({ error: 'Tugas tidak ditemukan' });
    const ch = channels.find((c) => c.id === task.channelId) || {};

    const brief = `Mata kuliah: ${ch.name || '-'}${ch.teacher ? ' (dosen: ' + ch.teacher + ')' : ''}\nJudul tugas: ${task.title}\nSoal / instruksi:\n${task.description || '(tidak ada detail, kerjakan berdasarkan judul)'}`;

    const answer = await claude(
      'Kamu asisten belajar untuk mahasiswa Fakultas Ilmu Komputer. Kerjakan tugas dengan benar, lengkap, dan terstruktur dalam bahasa Indonesia. Untuk soal hitungan tunjukkan langkah-langkahnya. Untuk soal pemrograman sertakan kode dan penjelasan singkat. Jangan menambahkan basa-basi.',
      brief,
      2500
    );

    let score = 0, feedback = '';
    try {
      const g = await claude(
        'Kamu penilai yang objektif dan ketat. Nilai jawaban terhadap tugas dengan skala 0-100 (ketepatan, kelengkapan, kejelasan). Balas HANYA JSON valid: {"score": angka, "feedback": "alasan singkat 1-3 kalimat"}.',
        `${brief}\n\n=== JAWABAN ===\n${answer}`,
        400
      );
      const m = g.match(/\{[\s\S]*\}/);
      const p = JSON.parse(m ? m[0] : g);
      score = Math.max(0, Math.min(100, Math.round(Number(p.score) || 0)));
      feedback = String(p.feedback || '');
    } catch {
      feedback = 'Penilaian otomatis gagal dibaca.';
    }

    const result = { answer, score, feedback, at: Date.now() };
    const st = await getJ('state:' + a.nim, { done: {}, ai: {} });
    st.ai[taskId] = result;
    st.done[taskId] = true;
    await setJ('state:' + a.nim, st);
    await redis(['SADD', 'stateusers', a.nim]);
    res.json({ result });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
