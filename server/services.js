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
const OSRM_PARAMS = ['annotations', 'overview', 'geometries', 'sources', 'destinations', 'steps'];

function info() {
  return {
    route: !!OSRM_URL,
    geocode: !!GEOCODER_URL,
    tiles: PMTILES_FILE && fs.existsSync(PMTILES_FILE) ? TILE_PATH : null,
  };
}

async function forward(res, url, timeoutMs) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    const body = await r.text();
    res.status(r.status).type(r.headers.get('content-type') || 'application/json').send(body);
  } catch (e) {
    res.status(502).json({ error: 'Servis yanıt vermedi' });
  }
}

const router = express.Router();

router.get('/api/osrm/:svc(table|route)/v1/driving/:coords', auth.requireUser(true), (req, res) => {
  if (!OSRM_URL) return res.status(503).json({ error: 'Rota servisi ayarlı değil' });
  const coords = req.params.coords;
  if (!COORDS.test(coords) || coords.split(';').length > MAX_POINTS) return res.status(400).json({ error: 'Geçersiz koordinat' });
  const q = new URLSearchParams();
  for (const k of OSRM_PARAMS) if (typeof req.query[k] === 'string') q.set(k, req.query[k]);
  forward(res, `${OSRM_URL}/${req.params.svc}/v1/driving/${coords}?${q}`, 60000);
});

router.get('/api/geocode', auth.requireUser(true), (req, res) => {
  if (!GEOCODER_URL) return res.status(503).json({ error: 'Adres servisi ayarlı değil' });
  const text = String(req.query.q || '').slice(0, 300).trim();
  if (!text) return res.status(400).json({ error: 'Adres boş' });
  const q = new URLSearchParams({ q: text, limit: '1', lang: 'de' });
  forward(res, `${GEOCODER_URL}/api?${q}`, 15000);
});

if (PMTILES_FILE) {
  // Range isteklerini express.static karşılar; yalnız giriş yapmış kullanıcılar
  router.get(TILE_PATH, auth.requireUser(true), (req, res, next) =>
    res.sendFile(PMTILES_FILE, { maxAge: '7d', acceptRanges: true }, err => err && next(err)));
}

module.exports = { router, info, TILE_PATH };
