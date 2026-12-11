/* Üretim modu (NODE_ENV=production): tarayıcı hiçbir dış harita/adres/rota servisine gitmemeli;
   bozuk harita dosyası planlamayı durdurmamalı. Veritabanı gerekir (DATABASE_URL).
   Çalıştırma: node test/e2e/uretim-modu.e2e.js */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const MOCK = 3911, APP = 3912, B = `http://localhost:${APP}`;
const PLZ = path.join(ROOT, 'public', 'app', 'plz', 'de.json');

// sahte OSRM: düz çizgi mesafesi
const mock = http.createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  const m = req.url.match(/^\/(table|route)\/v1\/driving\/([^?]+)/);
  const pts = m ? m[2].split(';').map(p => p.split(',').map(Number)) : [];
  const d = (a, b) => Math.hypot((a[0] - b[0]) * 70, (a[1] - b[1]) * 111) * 1000;
  if (m && m[1] === 'table') return res.end(JSON.stringify({ code: 'Ok', distances: pts.map(a => pts.map(b => d(a, b))), durations: pts.map(a => pts.map(b => d(a, b) / 15)) }));
  if (m) { const legs = pts.slice(1).map((p, i) => ({ distance: d(pts[i], p), duration: d(pts[i], p) / 15 }));
    return res.end(JSON.stringify({ code: 'Ok', routes: [{ geometry: { type: 'LineString', coordinates: pts }, legs, distance: 1, duration: 1 }] })); }
  res.statusCode = 404; res.end('{}');
});

(async () => {
  await new Promise(r => mock.listen(MOCK, r));
  const hadPlz = fs.existsSync(PLZ), oldPlz = hadPlz && fs.readFileSync(PLZ);   // test kendi tablosunu yazar, sonra eskisini geri koyar
  fs.mkdirSync(path.dirname(PLZ), { recursive: true });
  const restore = () => { if (hadPlz) fs.writeFileSync(PLZ, oldPlz); else if (fs.existsSync(PLZ)) fs.unlinkSync(PLZ); };
  process.on('exit', restore);   // sunucu açılmazsa da eski tablo geri gelir
  fs.writeFileSync(PLZ, JSON.stringify({ 50667: [50.9384, 6.9513, 'Köln'], 50668: [50.9500, 6.9600, 'Köln'], 53111: [50.7374, 7.0982, 'Bonn'] }));
  const bad = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-')), 'bozuk.pmtiles');
  fs.writeFileSync(bad, 'bu bir harita dosyası değil');
  const app = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, NODE_ENV: 'production', PORT: String(APP), OSRM_URL: `http://localhost:${MOCK}`, GEOCODER_URL: '', PMTILES_FILE: bad } });
  await new Promise((ok, no) => { app.stdout.on('data', d => /çalışıyor/.test(d) && ok()); setTimeout(() => no(new Error('sunucu açılmadı')), 15000); });
  const br = await chromium.launch();
  try {
    const p = await br.newPage({ viewport: { width: 1280, height: 900 } });
    const outside = [], errs = [];
    p.on('request', r => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol.startsWith('http')) outside.push(r.url()); });
    p.on('pageerror', e => errs.push(e.message));
    const H = { 'X-Requested-With': 'app' };
    assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Üretim GmbH', email: 'u' + Date.now() + '@ornek.de', password: 'sifre123456', agb: true }, headers: H })).status(), 200);
    const day = (() => { const d = new Date(); d.setDate(d.getDate() + 1); if (d.getDay() === 0) d.setDate(d.getDate() + 1); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); })() /* varsayılan teslim günü yarın */;
    await p.request.put(B + '/api/state', { headers: H, data: {
      tp_setup_done: true, tp_src: 'manual',
      tp_depots: [{ key: 'KÖLN', code: 'KÖ', addr: 'Industriestr. 1, 50667 Köln', plan: true }],
      tp_fleet3: [{ depo: 'KÖLN', plate: 'K AB 1', cap: 7500, drivers: ['AHMET'], on: true }],
      tp_customers: { 1: { cust: '1', name: 'Market A', street: 'Hohe Str. 1', pk: '50668', city: 'Köln', country: 'Deutschland', tur: '' },
                      2: { cust: '2', name: 'Market B', street: 'Markt 2', pk: '53111', city: 'Bonn', country: 'Deutschland', tur: '' } },
      tp_man_orders: { [day]: [{ k: '1', kg: 300 }, { k: '2', kg: 200 }] } } });
    await p.goto(B + '/planer'); await p.waitForTimeout(800);
    const sv = await p.evaluate(() => window.__BOOT.services);
    assert.deepStrictEqual(sv, { strict: true, route: true, geocode: false, tiles: '/harita/harita.pmtiles', tilesBbox: null }); // bozuk dosya: kapsam okunamaz, harita sınırsız kalır
    await p.click('#manPlan'); await p.waitForTimeout(400);
    await p.click('#planBtn');
    await p.waitForFunction(() => !document.querySelector('#planBtn').disabled, null, { timeout: 60000 });
    await p.waitForTimeout(500);
    const tours = await p.locator('#tours').innerText();
    console.log('durum:', (await p.locator('#status').innerText().catch(() => '')).slice(0, 200));
    assert.ok(!/Önce günün siparişlerini/.test(tours) && /Market A/.test(tours) && /Market B/.test(tours), 'plan oluşmalı: ' + tours.slice(0, 300));
    assert.deepStrictEqual(outside, [], 'dışarı istek gitmemeli');
    assert.ok(!errs.some(e => /LatLng/.test(e)), errs.join(' | '));
    console.log('ÜRETİM MODU E2E: tamam');
  } finally {
    await br.close(); app.kill(); mock.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
