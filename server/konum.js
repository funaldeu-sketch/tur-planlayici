/* Müşteri konum düzeltmeleri (kullanıcı 10.12.2026; tablo: migrations/011_musteri_konum.sql).
   Planlayıcı "Adresse korrigieren" ile adres yeniden aranınca ya da Google Maps linki/koordinat yapıştırılınca
   konum müşteri başına firma genelinde saklanır ve sonraki dosyalarda da kullanılır.
   Kısa Google Maps linkleri (maps.app.goo.gl) tarayıcıda çözülemez: sunucu yalnız yönlendirmeyi izler,
   Google'a yalnız kullanıcının yapıştırdığı link gider (adres gitmez), sayfa içeriği okunmaz. */
const express = require('express');
const { pool } = require('./db');
const auth = require('./auth');

const MAX_ROWS = 20000;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const SRC = new Set(['adresse', 'link', 'karte']);
const COLS = 'cust_key AS key, name, orig_street, orig_pk, orig_city, street, pk, city, cc, lat, lng, src, updated_at';
const row = r => ({ key: r.key, name: r.name, orig: { street: r.orig_street, pk: r.orig_pk, city: r.orig_city }, street: r.street, pk: r.pk, city: r.city, cc: r.cc,
  lat: r.lat, lng: r.lng, src: r.src, at: r.updated_at });

async function listFor(companyId) {
  const q = await pool.query(`SELECT ${COLS} FROM customer_locations WHERE company_id=$1 ORDER BY name, cust_key`, [companyId]);
  return q.rows.map(row);
}

/* Kısa link: yalnız Google'ın link kısaltıcıları ve Google Maps adresleri izlenir */
const SHORT_HOST = /^(maps\.app\.goo\.gl|goo\.gl|g\.co)$/i;
const GOOGLE_HOST = /^((www|maps)\.)?google\.[a-z.]{2,6}$/i;
function okUrl(u) { try { const x = new URL(u); return x.protocol === 'https:' && (SHORT_HOST.test(x.hostname) || GOOGLE_HOST.test(x.hostname)) ? x : null; } catch { return null; } }
async function resolveLink(url, fetchImpl = fetch) {
  let u = okUrl(url); if (!u || !SHORT_HOST.test(u.hostname)) return null;
  for (let i = 0; i < 5; i++) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    let r; try { r = await fetchImpl(u.href, { method: 'GET', redirect: 'manual', signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Tourenplaner)' } }); } finally { clearTimeout(t); }
    try { if (r.body && r.body.cancel) await r.body.cancel(); } catch {}
    const loc = r.headers.get('location'); if (!loc || r.status < 300 || r.status >= 400) return null;
    const next = okUrl(new URL(loc, u).href); if (!next) return null;
    if (GOOGLE_HOST.test(next.hostname)) return next.href;
    u = next;
  }
  return null;
}

/* Kısa link çözme için kullanıcı başına dakikada 20 istek */
const hits = new Map();
function linkLimit(req, res, next) {
  const now = Date.now(), k = req.user.id, h = hits.get(k);
  if (!h || now - h.t > 60000) { hits.set(k, { t: now, n: 1 }); return next(); }
  if (++h.n > 20) return res.status(429).json({ error: 'Çok fazla istek; bir dakika sonra tekrar deneyin.' });
  next();
}

function router(sameApp) {
  const r = express.Router();
  r.get('/api/konumlar', auth.requireUser(true), async (req, res, next) => {
    try { res.set('Cache-Control', 'no-store').json(await listFor(req.user.company_id)); } catch (e) { next(e); }
  });
  /* { key, name, orig:{street,pk,city}, street, pk, city, cc, lat, lng, src } */
  r.put('/api/konum', sameApp, auth.requireUser(true), async (req, res, next) => {
    const b = req.body || {}, o = b.orig || {};
    const key = str(b.key, 200), lat = Number(b.lat), lng = Number(b.lng), src = SRC.has(b.src) ? b.src : 'adresse';
    if (!key || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0))
      return res.status(400).json({ error: 'Geçersiz konum' });
    try {
      const cid = req.user.company_id;
      const n = await pool.query('SELECT count(*)::int AS n FROM customer_locations WHERE company_id=$1', [cid]);
      if (n.rows[0].n >= MAX_ROWS) return res.status(400).json({ error: 'Çok fazla kayıtlı konum' });
      const q = await pool.query(`INSERT INTO customer_locations (company_id, cust_key, name, orig_street, orig_pk, orig_city, street, pk, city, cc, lat, lng, src, updated_at, updated_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,now(),$14)
        ON CONFLICT (company_id, cust_key) DO UPDATE SET name=EXCLUDED.name, orig_street=EXCLUDED.orig_street, orig_pk=EXCLUDED.orig_pk, orig_city=EXCLUDED.orig_city,
          street=EXCLUDED.street, pk=EXCLUDED.pk, city=EXCLUDED.city, cc=EXCLUDED.cc, lat=EXCLUDED.lat, lng=EXCLUDED.lng, src=EXCLUDED.src, updated_at=now(), updated_by=EXCLUDED.updated_by
        RETURNING ${COLS}`,
        [cid, key, str(b.name, 160), str(o.street, 200), str(o.pk, 20), str(o.city, 120), str(b.street, 200), str(b.pk, 20), str(b.city, 120), str(b.cc, 2).toLowerCase(), lat, lng, src, req.user.id]);
      res.json(row(q.rows[0]));
    } catch (e) { next(e); }
  });
  r.delete('/api/konum', sameApp, auth.requireUser(true), async (req, res, next) => {
    const key = str((req.body || {}).key, 200); if (!key) return res.status(400).json({ error: 'Geçersiz anahtar' });
    try { await pool.query('DELETE FROM customer_locations WHERE company_id=$1 AND cust_key=$2', [req.user.company_id, key]); res.json({ ok: true }); } catch (e) { next(e); }
  });
  r.post('/api/konum/link', sameApp, auth.requireUser(true), linkLimit, async (req, res) => {
    const url = str((req.body || {}).url, 500);
    try { const out = await resolveLink(url); if (!out) return res.status(400).json({ error: 'Link çözülemedi' }); res.json({ url: out }); }
    catch { res.status(502).json({ error: 'Link çözülemedi' }); }
  });
  return r;
}

module.exports = { router, listFor, resolveLink };
