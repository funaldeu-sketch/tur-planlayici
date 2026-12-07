/*
  Harita, rota ve adres servisleri (Aşama 4: kendi sunucumuzda).
  Ortam değişkenleri verilmişse tarayıcı bu sunucu üzerinden bizim servislerimize gider; böylece
  müşteri adresleri üçüncü taraflara gitmez. Verilmemişse (yerel geliştirme) tarayıcı eskisi gibi
  herkese açık servisleri kullanır.

  OSRM_URL      ör. http://osrm:5000          (yol mesafesi ve rota)
  GEOCODER_URL  ör. http://photon:2322        (Photon uyumlu adres arama)
  PMTILES_FILE  ör. /data/tiles/harita.pmtiles (Protomaps harita dosyası)
*/
const express = require('express');
const fs = require('fs');
const auth = require('./auth');

const OSRM_URL = (process.env.OSRM_URL || '').replace(/\/+$/, '');
const GEOCODER_URL = (process.env.GEOCODER_URL || '').replace(/\/+$/, '');
const PMTILES_FILE = process.env.PMTILES_FILE || '';
const TILE_PATH = '/harita/harita.pmtiles';

const COORDS = /^-?\d{1,3}(\.\d+)?,-?\d{1,2}(\.\d+)?(;-?\d{1,3}(\.\d+)?,-?\d{1,2}(\.\d+)?)*$/;
const MAX_POINTS = 1000;
const validCoords = c => COORDS.test(c) && c.split(';').every(p => { const [lng, lat] = p.split(',').map(Number); return Math.abs(lng) <= 180 && Math.abs(lat) <= 90; });

/* Basit hız sınırı: kullanıcı başına dakikada en çok LIMIT istek (bir planlama birkaç yüz istek yapabilir) */
const LIMIT = +process.env.SERVIS_LIMIT_DAKIKA || 1200;
const hits = new Map();
function rateLimit(req, res, next) {
  const now = Date.now(), k = req.user.id, h = hits.get(k);
  if (!h || now - h.t > 60000) { hits.set(k, { t: now, n: 1 }); return next(); }
  if (++h.n > LIMIT) return res.status(429).json({ error: 'Çok fazla istek; bir dakika sonra tekrar deneyin.' });
  next();
}
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (now - h.t > 60000) hits.delete(k); }, 60000).unref();

const OSRM_PARAMS = ['annotations', 'overview', 'geometries', 'sources', 'destinations', 'steps'];

const STRICT = process.env.NODE_ENV === 'production';

// Harita dosyasının kapsadığı alan (PMTiles v3 başlığı, bayt 102-117: min/max boylam-enlem ×1e7). Dosya değişince yeniden okunur.
let bboxCache = { mtime: 0, bbox: null };
function tilesBbox() {
  try {
    const st = fs.statSync(PMTILES_FILE);
    if (st.mtimeMs === bboxCache.mtime) return bboxCache.bbox;
    const fd = fs.openSync(PMTILES_FILE, 'r'), b = Buffer.alloc(127);
    try { fs.readSync(fd, b, 0, 127, 0); } finally { fs.closeSync(fd); }
    let bbox = null;
    if (b.toString('latin1', 0, 7) === 'PMTiles' && b[7] === 3) {
      const v = [102, 106, 110, 114].map(o => b.readInt32LE(o) / 1e7); // minLon, minLat, maxLon, maxLat
      if (v[0] >= -180 && v[2] <= 180 && v[1] >= -90 && v[3] <= 90 && v[0] < v[2] && v[1] < v[3]) bbox = v;
    }
    bboxCache = { mtime: st.mtimeMs, bbox };
    return bbox;
  } catch (e) { return null; }
}

function info() {
  const tiles = PMTILES_FILE && fs.existsSync(PMTILES_FILE) ? TILE_PATH : null;
  return {
    strict: STRICT,   // üretimde tarayıcı hiçbir durumda dış harita/adres/rota servisine gitmez
    route: !!OSRM_URL,
    geocode: !!GEOCODER_URL,
    tiles,
    tilesBbox: tiles ? tilesBbox() : null,
  };
}

async function forward(res, url, timeoutMs) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    const body = await r.text();
    res.status(r.status).type('application/json').send(body);
  } catch (e) {
    res.status(502).json({ error: 'Servis yanıt vermedi' });
  }
}

const { requireActive } = require('./abonelik');
const router = express.Router();

router.get('/api/osrm/:svc(table|route)/v1/driving/:coords', auth.requireUser(true), requireActive, rateLimit, (req, res) => {
  if (!OSRM_URL) return res.status(503).json({ error: 'Rota servisi ayarlı değil' });
  const coords = req.params.coords;
  if (!validCoords(coords) || coords.split(';').length > MAX_POINTS) return res.status(400).json({ error: 'Geçersiz koordinat' });
  const q = new URLSearchParams();
  for (const k of OSRM_PARAMS) if (typeof req.query[k] === 'string') q.set(k, req.query[k]);
  forward(res, `${OSRM_URL}/${req.params.svc}/v1/driving/${coords}?${q}`, 60000);
});

router.get('/api/geocode', auth.requireUser(true), requireActive, rateLimit, (req, res) => {
  if (!GEOCODER_URL) return res.status(503).json({ error: 'Adres servisi ayarlı değil' });
  const text = String(req.query.q || '').slice(0, 300).trim();
  if (!text) return res.status(400).json({ error: 'Adres boş' });
  // Birden çok ülkenin verisi tek sunucuda: uygulama ülkeye uyan sonucu seçebilsin diye en çok 5 sonuç
  const limit = Math.min(5, Math.max(1, parseInt(req.query.limit, 10) || 1));
  const q = new URLSearchParams({ q: text, limit: String(limit), lang: 'de' });
  forward(res, `${GEOCODER_URL}/api?${q}`, 15000);
});

if (PMTILES_FILE) {
  // Range isteklerini express.static karşılar; yalnız giriş yapmış kullanıcılar
  router.get(TILE_PATH, auth.requireUser(true), (req, res, next) =>
    res.set('Cache-Control', 'private, max-age=604800').sendFile(PMTILES_FILE, { cacheControl: false, acceptRanges: true }, err => err && next(err)));
}

module.exports = { router, info, TILE_PATH };
