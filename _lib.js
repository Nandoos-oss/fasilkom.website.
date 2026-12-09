const crypto = require('crypto');
const { ROSTER } = require('./_roster');

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN_ = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

async function redis(cmd) {
  if (!URL_ || !TOKEN_) throw new Error('Database belum dikonfigurasi (UPSTASH_REDIS_REST_URL / TOKEN).');
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN_, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (j.error) throw new Error('DB: ' + j.error);
  return j.result;
}
async function getJ(key, def = null) {
  const v = await redis(['GET', key]);
  if (v == null) return def;
  try { return JSON.parse(v); } catch { return def; }
}
const setJ = (key, val) => redis(['SET', key, JSON.stringify(val)]);

// ---- Password ----
function hashPw(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(pw, salt, 32).toString('hex');
  return salt + ':' + h;
}
function verifyPw(pw, stored) {
  const [salt, h] = String(stored).split(':');
  const x = crypto.scryptSync(pw, salt, 32);
  const y = Buffer.from(h, 'hex');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// ---- Token ----
const SECRET = () => process.env.SESSION_SECRET || 'ganti-session-secret-ini';
const b64 = (s) => Buffer.from(s).toString('base64url');
function sign(payload) {
  const body = b64(JSON.stringify({ ...payload, exp: Date.now() + 1000 * 60 * 60 * 24 * 30 }));
  const sig = crypto.createHmac('sha256', SECRET()).update(body).digest('base64url');
  return body + '.' + sig;
}
function auth(req) {
  const h = req.headers.authorization || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  const [body, sig] = t.split('.');
  if (!body || !sig) return null;
  const exp = crypto.createHmac('sha256', SECRET()).update(body).digest('base64url');
  if (sig.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (p.exp < Date.now()) return null;
    return { nim: p.nim, role: p.role, name: p.role === 'admin' ? 'Admin' : ROSTER[p.nim] || p.nim };
  } catch { return null; }
}

const uid = () => crypto.randomBytes(6).toString('hex');
const nameOf = (nim) => (nim === 'admin' ? 'Admin' : ROSTER[nim] || nim);

module.exports = { redis, getJ, setJ, hashPw, verifyPw, sign, auth, uid, nameOf, ROSTER };
