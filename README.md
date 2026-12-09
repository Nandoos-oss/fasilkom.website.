# Tugas Fasilkom B — Papan Tugas Kelas

Website tugas kelas (Vercel). Tanpa dependency npm: frontend statis + serverless function + Upstash Redis + Claude API.

## Cara deploy
1. Upload folder ini ke GitHub (repo baru).
2. Di vercel.com → **Add New Project** → pilih repo itu → Deploy. Beri nama project `tugas-b-fasilkom` agar URL-nya `tugas-b-fasilkom.vercel.app`.
3. Di project Vercel → **Storage** → buat database **Upstash Redis** (Marketplace) lalu *Connect* ke project. Variabel `KV_REST_API_URL` / `KV_REST_API_TOKEN` (atau `UPSTASH_REDIS_REST_URL` / `_TOKEN`) otomatis terisi.
4. Di **Settings → Environment Variables** tambahkan:
   - `ADMIN_PASSWORD` — password admin kamu
   - `SESSION_SECRET` — teks acak panjang (untuk tanda tangan sesi)
   - `ANTHROPIC_API_KEY` — API key dari console.anthropic.com (untuk fitur AI)
   - (opsional) `ANTHROPIC_MODEL` — default `claude-sonnet-5-5`
5. **Redeploy** agar variabel terbaca.

## Cara pakai
- **Mahasiswa**: buka website → masukkan NIM → buat password (login pertama) → selanjutnya login dengan NIM + password.
- **Admin**: login dengan NIM `admin` + `ADMIN_PASSWORD`. Menu **Admin** untuk menambah channel, tugas (isi soal di kolom instruksi agar AI bisa mengerjakan), dan melihat hasil AI semua mahasiswa.
- **AI**: tombol "Kerjakan dengan AI" per tugas atau "Kerjakan semua dengan AI". Hasil: jawaban + skor 0–100 + alasan penilaian.

## Catatan
- Skor adalah estimasi AI, bukan nilai dosen.
- Daftar NIM ada di `api/_roster.js`.
- Percobaan login salah dibatasi (8x / 15 menit per NIM).
