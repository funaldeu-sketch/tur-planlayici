/* Kendi harita/rota/adres servislerine giden vekil uçların testi. Veritabanı gerekir (DATABASE_URL).
   Sahte OSRM ve Photon sunucusu açar, uygulamayı bu adreslerle ayrı bir portta başlatır.
   Çalıştırma: node test/e2e/servisler.e2e.js */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');

const MOCK = 3901, APP = 3902, B = `http://localhost:${APP}`;
const seen = [];
const mock = http.createServer({ maxHeaderSize: 64 * 1024 }, (req, res) => {   // OSRM uzun adresleri kabul eder
  seen.push(req.url);
  res.setHeader('content-type', 'application/json');
  if (req.url.startsWith('/table/')) return res.end(JSON.stringify({ code: 'Ok', durations: [[0, 1], [1, 0]], distances: [[0, 5], [5, 0]] }));
  if (req.url.startsWith('/route/')) return res.end(JSON.stringify({ code: 'Ok', routes: [{ geometry: { type: 'LineString', coordinates: [] } }] }));
  if (req.url.startsWith('/api?')) return res.end(JSON.stringify({ features: [{ geometry: { coordinates: [6.95, 50.94] }, properties: { countrycode: 'DE' } }] }));
  res.statusCode = 404; res.end('{}');
});

(async () => {
  await new Promise(r => mock.listen(MOCK, r));
  const tiles = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-')), 'harita.pmtiles');
  { const h = Buffer.alloc(207); h.write('PMTiles', 0, 'latin1'); h[7] = 3;   // v3 başlığı: kapsam 2.5,46.3 – 17.2,55.1
    [2.5, 46.3, 17.2, 55.1].forEach((v, i) => h.writeInt32LE(Math.round(v * 1e7), 102 + i * 4)); fs.writeFileSync(tiles, h); }
  const app = spawn(process.execPath, ['server/index.js'], { cwd: path.join(__dirname, '..', '..'), stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, PORT: String(APP), OSRM_URL: `http://localhost:${MOCK}`, GEOCODER_URL: `http://localhost:${MOCK}/`, PMTILES_FILE: tiles, YASAL_FIRMA: 'Muster <b>GmbH</b>', YASAL_ADRES: 'Hauptstr. 1\\n50667 Köln' } });
  await new Promise((ok, no) => { app.stdout.on('data', d => /çalışıyor/.test(d) && ok()); setTimeout(() => no(new Error('sunucu açılmadı')), 15000); });
  try {
    const H = { 'X-Requested-With': 'app', 'content-type': 'application/json' };
    // giriş yapmadan servisler kapalı
    assert.strictEqual((await fetch(B + '/api/osrm/table/v1/driving/6.9,50.9;7.0,51.0')).status, 401);
    assert.strictEqual((await fetch(B + '/api/geocode?q=Köln')).status, 401);
    assert.strictEqual((await fetch(B + '/harita/harita.pmtiles')).status, 401);

    const r = await fetch(B + '/api/kayit', { method: 'POST', headers: H, body: JSON.stringify({ company: 'Servis GmbH', email: 's' + Date.now() + '@ornek.de', password: 'sifre123456', agb: true }) });
    assert.strictEqual(r.status, 200);
    const cookie = r.headers.get('set-cookie').split(';')[0];
    const get = (u, h = {}) => fetch(B + u, { headers: { cookie, ...h } });

    const html = await (await get('/planer')).text();
    const boot = JSON.parse(html.match(/window\.__BOOT=(\{.*?\});\s*<\/script>|__BOOT\s*=\s*(\{.*\})/s).slice(1).find(Boolean));
    assert.deepStrictEqual(boot.services, { strict: false, route: true, geocode: true, tiles: '/harita/harita.pmtiles', tilesBbox: [2.5, 46.3, 17.2, 55.1] });
    assert.ok(!/googleapis|cdnjs/.test(html), 'dış CDN kalmamalı');

    const t = await get('/api/osrm/table/v1/driving/6.95,50.94;7.1,50.73?annotations=distance,duration&evil=1');
    assert.strictEqual(t.status, 200); assert.strictEqual((await t.json()).code, 'Ok');
    assert.ok(seen.some(u => u === '/table/v1/driving/6.95,50.94;7.1,50.73?annotations=distance%2Cduration'), 'izinsiz parametre gitmemeli: ' + seen.join(' '));
    assert.strictEqual((await get('/api/osrm/route/v1/driving/6.95,50.94;7.1,50.73?overview=simplified&geometries=geojson')).status, 200);
    assert.strictEqual((await get('/api/osrm/table/v1/driving/x;../../etc')).status, 400);
    // 1000 duraklı gün (üst sınır): ~17 KB'lık adres uygulamadan geçmeli (Node varsayılanı 16 KB → 431)
    const bin = Array.from({ length: 1000 }, (_, i) => `${(6.9 + i / 10000).toFixed(5)},${(50.9 + i / 10000).toFixed(5)}`).join(';');
    const big = await get('/api/osrm/table/v1/driving/' + bin + '?annotations=distance,duration');
    assert.strictEqual(big.status, 200, '1000 duraklı tablo: ' + big.status);
    assert.ok(seen.some(u => u.split(';').length === 1000), '1000 nokta OSRM\'e ulaşmalı');
    assert.strictEqual((await get('/api/osrm/nearest/v1/driving/6.95,50.94')).status, 404);
    assert.strictEqual((await get('/api/osrm/table/v1/driving/6.95,95.5;7.1,50.73')).status, 400, 'enlem aralık dışı');
    assert.strictEqual((await get('/api/osrm/table/v1/driving/190.0,50.9;7.1,50.73')).status, 400, 'boylam aralık dışı');

    const g = await get('/api/geocode?q=' + encodeURIComponent('Hohe Str. 1, 50667 Köln'));
    assert.strictEqual(g.status, 200); assert.strictEqual(g.headers.get('content-type').split(';')[0], 'application/json'); assert.strictEqual((await g.json()).features[0].geometry.coordinates[1], 50.94);
    assert.ok(seen.some(u => u.startsWith('/api?q=Hohe') && u.includes('lang=de')));

    { // harita kapsam dışına kaydırılamaz ve kapsamdan fazla uzaklaşılamaz (gri alan yok)
      const { chromium } = require('playwright'); const br = await chromium.launch();
      try { for (const [w, h] of [[1280, 800], [390, 800]]) {
        const ctx = await br.newContext({ viewport: { width: w, height: h } }); await ctx.addCookies([{ name: 'sid', value: cookie.split('=')[1], url: B }]);
        const p = await ctx.newPage(); await p.goto(B + '/planer'); await p.waitForSelector('#map.pm.leaflet-container', { timeout: 10000 });
        for (let i = 0; i < 12; i++) { const d = await p.$('.leaflet-control-zoom-out:not(.leaflet-disabled)'); if (!d) break; await d.click(); await p.waitForTimeout(350); }
        // en uzak yakınlıkta: uzaklaştırma kapalı, haritayı kuzeydoğuya sürüklesek de kapsam dışı (gri) görünmez
        const box = await p.locator('#map').boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down();
        await p.mouse.move(box.x + 10, box.y + box.height - 10, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(400);
        const r = await p.evaluate(() => { const L_ = document.getElementById('map').lmap; return { z: L_.getZoom(), min: L_.getMinZoom(), inside: L_.options.maxBounds.contains(L_.getBounds()),
          off: !!document.querySelector('.leaflet-control-zoom-out.leaflet-disabled'), bg: getComputedStyle(document.getElementById('map')).backgroundColor }; });
        assert.ok(r.off && r.z === r.min && r.min >= 4, w + ': ' + JSON.stringify(r)); assert.ok(r.inside, w + ': görünüm kapsam içinde kalmalı ' + JSON.stringify(r));
        assert.strictEqual(r.bg, 'rgb(226, 223, 218)'); await ctx.close(); } } finally { await br.close(); }
    }
    const pm = await get('/harita/harita.pmtiles', { range: 'bytes=0-6' });
    assert.strictEqual(pm.status, 206); assert.match(pm.headers.get('cache-control'), /private/); assert.strictEqual(await pm.text(), 'PMTiles');

    for (const u of ['/vendor/leaflet/leaflet.js', '/vendor/xlsx/xlsx.full.min.js', '/vendor/protomaps/protomaps-leaflet.js', '/vendor/fonts/ibm-plex-sans/400.css', '/vendor/fonts/barlow-condensed/600.css'])
      assert.strictEqual((await fetch(B + u)).status, 200, u);
    const css = await (await fetch(B + '/vendor/fonts/ibm-plex-sans/400.css')).text();
    const font = css.match(/url\(\.\/(files\/[^)]+\.woff2)\)/)[1];
    assert.strictEqual((await fetch(B + '/vendor/fonts/ibm-plex-sans/' + font)).status, 200);
    // Impressum / Datenschutz: ortam değişkenlerinden, HTML kaçışlı, eksikler işaretli, girişsiz açılır
    const imp = await (await fetch(B + '/impressum')).text();
    assert.ok(imp.includes('Muster &lt;b&gt;GmbH&lt;/b&gt;'), 'firma adı kaçışlı olmalı');
    assert.ok(imp.includes('Hauptstr. 1<br>50667 Köln'));
    assert.ok(imp.includes('[fehlt: USTID]'));
    const ds = await fetch(B + '/datenschutz'); assert.strictEqual(ds.status, 200); assert.ok((await ds.text()).includes('netcup GmbH'));
    assert.ok((await (await fetch(B + '/anmelden')).text()).includes('href="/impressum"'));
    console.log('SERVİSLER E2E: tamam');
  } finally { app.kill(); mock.close(); }
})().catch(e => { console.error(e); process.exit(1); });
