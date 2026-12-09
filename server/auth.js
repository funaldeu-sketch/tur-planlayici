const crypto = require('crypto');
const { pool } = require('./db');

const SESSION_DAYS = 30;
const COOKIE = 'sid';
const SCRYPT = { N: 16384, r: 8, p: 1 };

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw, salt, 64, SCRYPT);
  return ['scrypt', salt.toString('base64'), key.toString('base64')].join('$');
}

function checkPassword(pw, stored) {
  const [alg, s, k] = String(stored || '').split('$');
  if (alg !== 'scrypt' || !s || !k) return false;
  const key = crypto.scryptSync(pw, Buffer.from(s, 'base64'), 64, SCRYPT);
  const ref = Buffer.from(k, 'base64');
  return ref.length === key.length && crypto.timingSafeEqual(ref, key);
}

const sha = t => crypto.createHash('sha256').update(t).digest('hex');

async function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const exp = new Date(Date.now() + SESSION_DAYS * 864e5);
  await pool.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1,$2,$3)', [sha(token), userId, exp]);
  await pool.query('UPDATE users SET last_login=now() WHERE id=$1', [userId]);
  res.cookie(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', path: '/', expires: exp,
    secure: process.env.NODE_ENV === 'production',
  });
}

function readCookie(req) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

async function destroySession(req, res) {
  const t = readCookie(req);
  if (t) await pool.query('DELETE FROM sessions WHERE token_hash=$1', [sha(t)]);
  res.clearCookie(COOKIE, { path: '/' });
}

/* Oturumu çözer: req.user = { id, email, role, company_id, company_name } */
async function loadUser(req, _res, next) {
  try {
    const t = readCookie(req);
    if (t) {
      const r = await pool.query(
        `SELECT u.id, u.email, u.role, u.ui_tr, u.company_id, c.name AS company_name, c.plan, c.trial_ends, u.email_verified_at
           FROM sessions s
           JOIN users u ON u.id = s.user_id
           JOIN companies c ON c.id = u.company_id
          WHERE s.token_hash = $1 AND s.expires_at > now()`, [sha(t)]);
      if (r.rows[0]) { req.user = r.rows[0]; req.user.account = require('./abonelik').status(r.rows[0].plan, r.rows[0].trial_ends); req.user.unverified = !r.rows[0].email_verified_at; }
    }
    next();
  } catch (e) { next(e); }
}

/* Oturum gerekir. E-postası doğrulanmamış hesap yalnız allowUnverified rotalara girer; diğerleri doğrulama sayfasına gider. */
function requireUser(api, allowUnverified) {
  return (req, res, next) => {
    if (req.user && req.user.unverified && !allowUnverified) {
      if (api) return res.status(403).json({ error: 'E-posta adresinizi henüz doğrulamadınız.', unverified: true });
      return res.redirect('/bestaetigen');
    }
    if (req.user) return next();
    if (api) return res.status(401).json({ error: 'Oturum yok' });
    res.redirect('/anmelden');
  };
}

/* Basit deneme sınırı: aynı IP + e-posta için 15 dakikada en çok 8 hatalı giriş */
const fails = new Map();
const WINDOW = 15 * 60e3;
function tooMany(key) {
  const now = Date.now();
  const list = (fails.get(key) || []).filter(t => now - t < WINDOW);
  if (list.length) fails.set(key, list); else fails.delete(key);
  return list.length >= 8;
}
function noteFail(key) {
  const l = fails.get(key) || [];
  l.push(Date.now());
  fails.set(key, l);
}

module.exports = { hashPassword, checkPassword, createSession, destroySession, loadUser, requireUser, tooMany, noteFail };
