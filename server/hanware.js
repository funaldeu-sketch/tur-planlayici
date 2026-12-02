/*
  Hanware Business API bağlantısı (firma başına).
  - Firma kendi Hanware adresini, Web-API kullanıcı adını ve şifresini girer. Şifre AES-256-GCM ile şifreli
    saklanır (anahtar: VERI_ANAHTARI ortam değişkeni) ve tarayıcıya hiçbir zaman geri gönderilmez.
  - Sunucu Hanware'e giriş yapar (POST /api/v1/auth/login → JWT, ~60 dk), token'ı bellekte tutar.
  - GET /api/hanware/belege?datum=YYYY-MM-DD: seçilen belge türünün (varsayılan Aufträge = satış siparişi; Lieferscheine, Rechnungen) o güne ait
    kayıtlarını sayfa sayfa çeker ve düz tablo satırları olarak döner. Tarayıcı bunları sipariş dosyası gibi okur
    (sütun eşleştirme ekranı dahil).
  Güvenlik: yalnız https (geliştirmede HANWARE_HTTP_IZIN=1 ile http), iç ağ adresleri engelli (HANWARE_LOKAL_IZIN=1 ile
  testte açılır), bağlantı anında IP yeniden denetlenir (DNS rebinding), zaman aşımı, yanıt boyutu sınırı.
*/
const crypto = require('crypto');
const dns = require('dns');
const net = require('net');
const http = require('http');
const https = require('https');
const express = require('express');
const { pool } = require('./db');
const auth = require('./auth');

const PROD = process.env.NODE_ENV === 'production';
const HTTP_IZIN = process.env.HANWARE_HTTP_IZIN === '1' && !PROD;
const LOKAL_IZIN = process.env.HANWARE_LOKAL_IZIN === '1';
const BELEGARTEN = { auftraege: 'Aufträge', lieferscheine: 'Lieferscheine', rechnungen: 'Rechnungen' };
const MAX_SAYFA = 30, SAYFA = 100, ZAMAN = 20000, MAX_BOYUT = 20 * 1024 * 1024;

/* ---------- şifreleme ---------- */
function key() {
  const k = process.env.VERI_ANAHTARI || '';
  if (/^[0-9a-f]{64}$/i.test(k)) return Buffer.from(k, 'hex');
  if (PROD) return null;
  return crypto.createHash('sha256').update('gelistirme-anahtari-uretimde-kullanilmaz').digest();
}
function encrypt(text) {
  const k = key(); if (!k) throw Object.assign(new Error('Sunucuda VERI_ANAHTARI ayarlı değil; yönetici .env dosyasına eklemeli.'), { status: 500, show: true });
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return 'v1:' + Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}
function decrypt(s) {
  const k = key(); if (!k || !String(s).startsWith('v1:')) throw Object.assign(new Error('Kayıtlı Hanware şifresi okunamadı; ayarlardan şifreyi yeniden girin.'), { status: 500, show: true });
  const b = Buffer.from(String(s).slice(3), 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', k, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

/* ---------- adres denetimi ---------- */
function normBase(u) {
  let s = String(u || '').trim().replace(/\/+$/, '').replace(/\/api\/v1$/i, '').replace(/\/+$/, '');
  let url; try { url = new URL(s); } catch (e) { return null; }
  if (url.protocol !== 'https:' && !(HTTP_IZIN && url.protocol === 'http:')) return null;
  if (url.username || url.password || url.search || url.hash) return null;
  return url.origin + url.pathname.replace(/\/+$/, '');
}
function privateIp(ip) {
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l.startsWith('::ffff:')) return privateIp(l.slice(7));
    return l === '::1' || l === '::' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe80');
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
// Her bağlantıda çözülen IP'yi denetler (DNS rebinding'e karşı)
function safeLookup(host, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  dns.lookup(host, { ...opts, all: true }, (err, list) => {
    if (err) return cb(err);
    if (!LOKAL_IZIN && list.some(a => privateIp(a.address))) return cb(Object.assign(new Error('iç ağ adresi'), { code: 'IC_AG' }));
    if (opts.all) return cb(null, list);
    cb(null, list[0].address, list[0].family);
  });
}

/* ---------- HTTP ---------- */
function request(method, url, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url), lib = u.protocol === 'https:' ? https : http;
    const data = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = lib.request(u, { method, lookup: safeLookup, timeout: ZAMAN, headers: {
      Accept: 'application/json', 'User-Agent': 'Tourenplaner',
      ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}) } }, res => {
      const parts = []; let size = 0;
      res.on('data', c => { size += c.length; if (size > MAX_BOYUT) { req.destroy(Object.assign(new Error('yanıt çok büyük'), { code: 'BUYUK' })); } else parts.push(c); });
      res.on('end', () => {
        const txt = Buffer.concat(parts).toString('utf8'); let json = null;
        try { json = txt ? JSON.parse(txt) : null; } catch (e) { /* JSON değil */ }
        resolve({ status: res.statusCode, json, text: txt.slice(0, 300) });
      });
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('zaman aşımı'), { code: 'ZAMAN' })));
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}
const fail = (msg, status = 502) => Object.assign(new Error(msg), { status, show: true });
function netError(e) {
  if (e.show) return e;
  if (e.code === 'IC_AG') return fail('Bu adrese bağlanılamaz (iç ağ adresi). Hanware\'in internetten erişilen adresini girin.', 400);
  if (e.code === 'ZAMAN') return fail('Hanware zamanında yanıt vermedi. Daha sonra tekrar deneyin.');
  if (e.code === 'BUYUK') return fail('Hanware yanıtı çok büyük.');
  if (e.code === 'ENOTFOUND' || e.code === 'EAI_AGAIN') return fail('Hanware adresi bulunamadı. Adresi kontrol edin.', 400);
  return fail('Hanware sunucusuna ulaşılamadı. Adresi ve internet bağlantısını kontrol edin.');
}
function apiError(r) {
  const m = r.json && r.json.fehler && r.json.fehler.nachricht ? String(r.json.fehler.nachricht).slice(0, 200) : '';
  if (r.status === 401) return fail('Hanware kullanıcı adı veya şifresi hatalı (Web-API erişimi).', 400);
  if (r.status === 403) return fail('Hanware bu işlem için yetki vermiyor.' + (m ? ' (' + m + ')' : ''), 400);
  if (r.status === 404) return fail('Hanware\'de bu adres bulunamadı. Adresin API adresi olduğunu kontrol edin (ör. https://sunucu/HanwareBusinessApi).', 400);
  if (r.status === 429) return fail('Hanware istek sınırı aşıldı; bir dakika sonra tekrar deneyin.');
  return fail('Hanware hata verdi (' + r.status + ')' + (m ? ': ' + m : '.'));
}

/* ---------- oturum (token) ---------- */
const tokens = new Map(); // company_id → {token, exp, ver}
async function login(cfg) {
  let r;
  try { r = await request('POST', cfg.base + '/api/v1/auth/login', { body: { benutzername: cfg.username, passwort: cfg.password } }); }
  catch (e) { throw netError(e); }
  if (r.status !== 200 || !r.json || !r.json.token) throw apiError(r);
  const exp = Date.parse(r.json.ablaufZeit) || Date.now() + 55 * 60e3;
  return { token: r.json.token, exp };
}
async function tokenFor(companyId, cfg) {
  const t = tokens.get(companyId);
  if (t && t.ver === cfg.ver && t.exp - Date.now() > 120e3) return t.token;
  const n = await login(cfg); tokens.set(companyId, { ...n, ver: cfg.ver }); return n.token;
}
async function getConfig(companyId, withSecret) {
  const r = await pool.query('SELECT base_url, username, secret_enc, belegart, updated_at FROM hanware_config WHERE company_id=$1', [companyId]);
  const c = r.rows[0]; if (!c) return null;
  const out = { base: c.base_url, username: c.username, belegart: c.belegart, hasSecret: !!c.secret_enc, ver: +c.updated_at };
  if (withSecret) out.password = decrypt(c.secret_enc);
  return out;
}

/* ---------- veri ---------- */
const iso = v => { const m = typeof v === 'string' && v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/); return m ? `${m[3]}.${m[2]}.${m[1]}` : v; };
// İç içe nesneleri düz sütunlara açar (ör. lieferadresse.ort → lieferadresse_ort); listeler atlanır
function flat(o, pre = '', out = {}) {
  for (const [k, v] of Object.entries(o || {})) {
    const key = pre + k;
    if (v == null) out[key] = '';
    else if (Array.isArray(v)) continue;
    else if (typeof v === 'object') { if (pre.split('_').length < 3) flat(v, key + '_', out); }
    else out[key] = iso(v);
  }
  return out;
}
function nextDay(d) { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); }

// Ağırlık alanı: belge başlığında, pozisyonda ya da artikelde olabilecek adlar (kg)
const W_KEYS = ['gesamtgewicht', 'bruttogewicht', 'gewichtbrutto', 'gewicht', 'nettogewicht', 'gewichtnetto'];
const lowKeys = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k.toLowerCase(), v]));
function weightOf(o) { const l = lowKeys(o); for (const k of W_KEYS) { const n = Number(l[k]); if (l[k] != null && l[k] !== '' && isFinite(n) && n > 0) return n; } return null; }
const qty = p => { const l = lowKeys(p); for (const k of ['menge', 'anzahl', 'anzeinheit']) { const n = Number(l[k]); if (isFinite(n) && l[k] != null) return n; } return 0; };

const artCache = new Map(); // company_id → Map(artikelId → {w, t})
async function artikelWeights(companyId, cfg, ids, tokenRef) {
  const m = artCache.get(companyId) || new Map(); artCache.set(companyId, m);
  const now = Date.now(), todo = [...ids].filter(id => { const c = m.get(id); return !c || now - c.t > 12 * 3600e3; }).slice(0, 1500);
  let i = 0;
  async function worker() {
    while (i < todo.length) {
      const id = todo[i++];
      let r; try { r = await request('GET', `${cfg.base}/api/v1/artikel/${encodeURIComponent(id)}`, { token: tokenRef.token }); } catch (e) { throw netError(e); }
      if (r.status === 401) { tokens.delete(companyId); tokenRef.token = await tokenFor(companyId, cfg); i--; continue; }
      m.set(id, { w: r.status === 200 && r.json ? weightOf(r.json) : null, t: now });
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, todo.length) }, worker));
  return m;
}

async function fetchAll(companyId, cfg, datum, tokenRef, details) {
  const raw = []; let total = null, truncated = false;
  for (let page = 1; page <= MAX_SAYFA; page++) {
    const q = new URLSearchParams({ filter: `Lieferdatum>=${datum} AND Lieferdatum<${nextDay(datum)}`, page: String(page), pageSize: String(SAYFA) });
    if (details) q.set('mitDetails', 'true');
    const url = `${cfg.base}/api/v1/${cfg.belegart}?${q}`;
    let r;
    try { r = await request('GET', url, { token: tokenRef.token }); } catch (e) { throw netError(e); }
    if (r.status === 401) { tokens.delete(companyId); tokenRef.token = await tokenFor(companyId, cfg); try { r = await request('GET', url, { token: tokenRef.token }); } catch (e) { throw netError(e); } }
    if (r.status !== 200 || !r.json) throw apiError(r);
    const list = Array.isArray(r.json) ? r.json : Array.isArray(r.json.daten) ? r.json.daten : null;
    if (!list) throw fail('Hanware yanıtı beklenen biçimde değil.');
    raw.push(...list);
    const p = r.json.paginierung; if (p) total = p.gesamtAnzahl;
    const pages = p && p.gesamtSeiten ? p.gesamtSeiten : (list.length < SAYFA ? page : page + 1);
    if (page >= pages || !list.length) break;
    if (page === MAX_SAYFA) truncated = true;
  }
  return { raw, total: total ?? raw.length, truncated };
}

async function belege(companyId, datum) {
  const cfg = await getConfig(companyId, true);
  if (!cfg) throw fail('Hanware bağlantısı kurulmamış.', 400);
  const tokenRef = { token: await tokenFor(companyId, cfg) };
  let { raw, total, truncated } = await fetchAll(companyId, cfg, datum, tokenRef, false);
  let kgCalc = false;
  // Belgede ağırlık yoksa: pozisyonlardan (pozisyon ağırlığı ya da artikel ağırlığı × miktar) hesapla
  if (raw.length && !raw.some(b => weightOf(b) != null)) {
    ({ raw } = await fetchAll(companyId, cfg, datum, tokenRef, true));
    const ids = new Set();
    raw.forEach(b => (b.positionen || []).forEach(p => { const l = lowKeys(p); if (weightOf(p) == null && l.artikelid != null) ids.add(String(l.artikelid)); }));
    const aw = ids.size ? await artikelWeights(companyId, cfg, ids, tokenRef) : new Map();
    raw.forEach(b => {
      let sum = 0, known = false;
      (b.positionen || []).forEach(p => { const l = lowKeys(p), pw = weightOf(p), a = aw.get(String(l.artikelid));
        if (pw != null) { sum += pw; known = true; } else if (a && a.w != null) { sum += a.w * qty(p); known = true; } });
      for (const k of Object.keys(b)) if (W_KEYS.includes(k.toLowerCase())) delete b[k]; // boş/0 ağırlık sütunları eşleştirmeyi yanıltmasın
      b.gewicht_berechnet = known ? Math.round(sum * 100) / 100 : '';
    });
    kgCalc = raw.some(b => b.gewicht_berechnet !== '');
  }
  return { rows: raw.map(b => flat(b)), total, truncated, kgCalc };
}

/* ---------- uç noktalar ---------- */
const router = express.Router();
const limits = new Map();
function limit(req, res, next) { // kullanıcı başına dakikada 30 Hanware isteği
  const k = req.user.id, now = Date.now(), a = (limits.get(k) || []).filter(t => now - t < 60e3);
  if (a.length >= 30) return res.status(429).json({ error: 'Çok fazla istek; bir dakika sonra tekrar deneyin.' });
  a.push(now); limits.set(k, a); next();
}
function sameApp(req, res, next) { if (req.get('X-Requested-With') !== 'app') return res.status(403).json({ error: 'Geçersiz istek.' }); next(); }
const owner = (req, res, next) => (req.user.role === 'owner' ? next() : res.status(403).json({ error: 'Bu ayarı yalnız firma hesabının sahibi değiştirebilir.' }));
const wrap = fn => async (req, res) => { try { await fn(req, res); } catch (e) { if (!e.show) console.error('hanware:', e.message); res.status(e.status || 500).json({ error: e.show ? e.message : 'Bir hata oluştu.' }); } };

router.get('/api/hanware', auth.requireUser(true), wrap(async (req, res) => {
  const c = await getConfig(req.user.company_id, false);
  res.json(c ? { configured: true, baseUrl: c.base, username: c.username, belegart: c.belegart, hasSecret: c.hasSecret } : { configured: false });
}));

router.put('/api/hanware', sameApp, auth.requireUser(true), owner, limit, wrap(async (req, res) => {
  const b = req.body || {};
  const base = normBase(b.baseUrl);
  if (!base) throw fail('Geçerli bir Hanware adresi yazın (https://… ile başlamalı).', 400);
  const username = String(b.username || '').trim();
  if (!username || username.length > 200) throw fail('Hanware Web-API kullanıcı adını yazın.', 400);
  const belegart = BELEGARTEN[b.belegart] ? b.belegart : 'auftraege';
  const old = await getConfig(req.user.company_id, false);
  const pw = String(b.password || '');
  if (!pw && !(old && old.hasSecret)) throw fail('Hanware Web-API şifresini yazın.', 400);
  if (pw.length > 500) throw fail('Şifre çok uzun.', 400);
  // önce bağlantıyı dene; yanlış bilgi kaydedilmez
  const password = pw || (await getConfig(req.user.company_id, true)).password;
  await login({ base, username, password });
  await pool.query(`INSERT INTO hanware_config (company_id, base_url, username, secret_enc, belegart, updated_by, updated_at)
    VALUES ($1,$2,$3,$4,$5,$6, now()) ON CONFLICT (company_id) DO UPDATE SET base_url=$2, username=$3, secret_enc=$4, belegart=$5, updated_by=$6, updated_at=now()`,
    [req.user.company_id, base, username, encrypt(password), belegart, req.user.id]);
  tokens.delete(req.user.company_id);
  res.json({ ok: true, baseUrl: base, username, belegart });
}));

router.delete('/api/hanware', sameApp, auth.requireUser(true), owner, wrap(async (req, res) => {
  await pool.query('DELETE FROM hanware_config WHERE company_id=$1', [req.user.company_id]);
  tokens.delete(req.user.company_id);
  res.json({ ok: true });
}));

router.get('/api/hanware/belege', sameApp, auth.requireUser(true), limit, wrap(async (req, res) => {
  const d = String(req.query.datum || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d))) throw fail('Geçersiz tarih.', 400);
  res.json(await belege(req.user.company_id, d));
}));

module.exports = { router, normBase, privateIp, flat, encrypt, decrypt, BELEGARTEN };
