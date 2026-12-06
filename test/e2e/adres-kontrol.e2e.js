/* Adres servisi ev numarasını bulamazsa durak "kontrol et" işareti alır, haritada sarı halkalı görünür;
   iğne sürüklenince konum firma genelinde (sunucuda) kaydedilir ve sonraki açılışta kullanılır.
   Veritabanı ve Playwright gerekir. Çalıştırma: node test/e2e/adres-kontrol.e2e.js */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const MOCK = 3931, APP = 3932, B = `http://localhost:${APP}`;
const ROOT = path.join(__dirname, '..', '..'), PLZ = path.join(ROOT, 'public', 'app', 'plz', 'de.json');
const src = fs.readFileSync(path.join(ROOT, 'public', 'app', 'app.js'), 'utf8');
const demoPlz = {}; for (const m of src.match(/const DEMO_PLZ=\[[\s\S]*?\]\];/)[0].matchAll(/\['(\d{5})','([^']+)',([\d.]+),([\d.]+)\]/g)) demoPlz[m[1]] = [+m[3], +m[4], m[2]];
demoPlz['50829'] = [50.979, 6.889, 'Köln'];

const queries = [], limits = [];
const STREET_ONLY = /Muster\s?str(?:aße|\.)\s*3(?!\d)/i;   // 3 numaralı müşteri: servis yalnız sokağı bulur
const WRONG_PLACE = /Muster\s?str(?:aße|\.)\s*5(?!\d)/i;   // 5 numaralı müşteri: servis aynı adlı sokağı başka posta kodunda bulur
const FLAGS = /Ev numarası bulunamadı|Hausnummer nicht gefunden|Adres tam eşleşmedi|Adresse nicht eindeutig/g;
const mock = http.createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  const m = req.url.match(/^\/(table|route)\/v1\/driving\/([^?]+)/);
  const pts = m ? m[2].split(';').map(p => p.split(',').map(Number)) : [];
  const d = (a, b) => Math.hypot((a[0] - b[0]) * 70, (a[1] - b[1]) * 111) * 1300;
  if (m && m[1] === 'table') return res.end(JSON.stringify({ code: 'Ok', distances: pts.map(a => pts.map(b => d(a, b))), durations: pts.map(a => pts.map(b => d(a, b) / 12.5)) }));
  if (m) { const legs = pts.slice(1).map((p, i) => ({ distance: d(pts[i], p), duration: d(pts[i], p) / 12.5 }));
    return res.end(JSON.stringify({ code: 'Ok', routes: [{ geometry: { type: 'LineString', coordinates: pts }, legs, distance: legs.reduce((a, l) => a + l.distance, 0), duration: legs.reduce((a, l) => a + l.duration, 0) }] })); }
  if (req.url.startsWith('/api?')) {
    const sp = new URL(req.url, 'http://x').searchParams, q = sp.get('q'), limit = +sp.get('limit'); queries.push(q); limits.push(limit);
    const pk = (q.match(/\b(\d{5})\b/) || [])[1], c = demoPlz[pk] || [50.94, 6.95];
    const street = STREET_ONLY.test(q), wrong = WRONG_PLACE.test(q);
    const props = street ? { countrycode: 'DE', type: 'street', name: 'Musterstraße' }
      : wrong ? { countrycode: 'DE', type: 'house', housenumber: '5', street: 'Musterstraße', postcode: '99999', city: 'Anderswo' }
      : { countrycode: 'DE', type: 'house', housenumber: '1', street: 'Musterstraße', postcode: pk, city: c[2] || 'Köln' };
    const hit = { geometry: { coordinates: [c[1] + 0.002, c[0] + 0.001] }, properties: props };
    // Sunucuda birden çok ülke var: başka ülkedeki aynı adlı yer önde gelse de uygulama Almanya'dakini seçmeli
    const decoy = { geometry: { coordinates: [5.1, 52.1] }, properties: { countrycode: 'NL', type: 'house', housenumber: '1', street: 'Musterstraat', postcode: '3500 AA', city: 'Utrecht' } };
    return res.end(JSON.stringify({ features: limit > 1 ? [decoy, hit] : [hit] }));
  }
  res.statusCode = 404; res.end('{}');
});

(async () => {
  const hadPlz = fs.existsSync(PLZ), oldPlz = hadPlz && fs.readFileSync(PLZ);
  const restore = () => { if (hadPlz) fs.writeFileSync(PLZ, oldPlz); else if (fs.existsSync(PLZ)) fs.unlinkSync(PLZ); };
  let app, br;
  try {
  fs.mkdirSync(path.dirname(PLZ), { recursive: true }); fs.writeFileSync(PLZ, JSON.stringify(demoPlz));
  await new Promise(r => mock.listen(MOCK, r));
  app = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, NODE_ENV: 'production', PORT: String(APP), OSRM_URL: `http://localhost:${MOCK}`, GEOCODER_URL: `http://localhost:${MOCK}/`, PMTILES_FILE: '' } });
  await new Promise((ok, no) => { app.stdout.on('data', d => /çalışıyor/.test(d) && ok()); setTimeout(() => no(new Error('sunucu açılmadı')), 15000); });
  br = await chromium.launch();
    const p = await (await br.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    const H = { 'X-Requested-With': 'app' };
    assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Adres Test GmbH', email: 'adres' + Date.now() + '@ornek.de', password: 'sifre123456', agb: true }, headers: H })).status(), 200);
    await p.goto(B + '/uygulama'); await p.waitForTimeout(500);
    await Promise.all([p.waitForNavigation(), p.evaluate(() => window.loadDemo())]); await p.waitForTimeout(500);
    // konum önbelleğini boşalt (depo hariç): adresler servisten aranmalı
    const st = await p.evaluate(() => window.__BOOT.state);
    const depotGeo = Object.fromEntries(Object.entries(st.tp_geo).filter(([k]) => k.startsWith('depot|')));
    assert.strictEqual((await p.request.put(B + '/api/state', { headers: H, data: { tp_geo: depotGeo } })).status(), 200);
    await p.goto(B + '/uygulama'); await p.waitForTimeout(600);

    await p.click('#planBtn');
    await p.waitForFunction(() => !document.querySelector('#planBtn').disabled, null, { timeout: 60000 });
    await p.waitForTimeout(800);
    assert.ok(queries.length >= 30, 'adresler servisten aranmalı: ' + queries.length);
    assert.ok(limits.includes(5), 'ülke kodlu aramada sunucu 5 sonuç istemeli (birden çok ülke verisi)');
    const flagged = await p.locator('#stopRows').innerText();
    assert.strictEqual((flagged.match(/Ev numarası bulunamadı|Hausnummer nicht gefunden/g) || []).length, 1, 'ev no bulunamayan tek durak işaretli olmalı');
    assert.strictEqual((flagged.match(/Adres tam eşleşmedi|Adresse nicht eindeutig/g) || []).length, 1, 'başka yerde bulunan durak işaretli olmalı');
    assert.strictEqual(await p.locator('#map .pin.warn').count(), 2, 'haritada iki iğne sarı halkalı olmalı');

    // iğneyi sürükle → konum firma genelinde kaydedilir
    const pin = p.locator('#map .pin.warn').first(); await pin.scrollIntoViewIfNeeded();
    const bb = await pin.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down();
    await p.mouse.move(bb.x + 60, bb.y + 40, { steps: 8 }); await p.mouse.up();
    await p.waitForTimeout(1200);   // kayıt 600 ms sonra sunucuya gider
    assert.match(await p.locator('#status').innerText(), /yeni konum kaydedildi|neuer Standort gespeichert/);
    await p.goto(B + '/uygulama'); await p.waitForTimeout(600);
    const man = (await p.evaluate(() => window.__BOOT.state)).tp_manual || {};
    assert.strictEqual(Object.keys(man).length, 1, 'sürüklenen konum sunucuda saklanmalı');
    const rows = await p.locator('#stopRows').innerText();
    assert.strictEqual((rows.match(/Manuel konum|Manuell/g) || []).length, 1, 'sürüklenen durak elle konumlu görünmeli');
    assert.ok((rows.match(FLAGS) || []).length <= 1, 'düzeltilen durakta işaret kalmamalı');
    // geri al: önceki konum ve işaret geri gelir
    // yenilemeden sonra plan geri gelir: iğneler numaralı (planlanmamışsa nokta)
    const pin2 = p.locator('#map .pin').first(); const b2 = await pin2.boundingBox();
    const before = await p.evaluate(() => JSON.stringify(window.__BOOT.state.tp_manual || {}));
    await p.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2); await p.mouse.down(); await p.mouse.move(b2.x + 50, b2.y + 30, { steps: 6 }); await p.mouse.up();
    await p.waitForTimeout(300);
    await p.click('#statusText button'); await p.waitForTimeout(1200);
    assert.match(await p.locator('#status').innerText(), /geri alındı|rückgängig gemacht/);
    await p.goto(B + '/uygulama'); await p.waitForTimeout(600);
    assert.strictEqual(await p.evaluate(() => JSON.stringify(window.__BOOT.state.tp_manual || {})), before, 'geri alınan konum sunucuda da eski hâline dönmeli');

    // eski önbellek kaydı (ev no bilgisi yok) yeniden aranır
    const n0 = queries.length;
    const g = (await p.evaluate(() => window.__BOOT.state)).tp_geo; const stale = {};
    for (const [k, v] of Object.entries(g)) stale[k] = k.startsWith('depot|') ? v : { lat: v.lat, lng: v.lng, level: v.level };
    await p.request.put(B + '/api/state', { headers: H, data: { tp_geo: stale, tp_manual: null } });
    await p.goto(B + '/uygulama'); await p.waitForTimeout(600);
    await p.click('#planBtn'); await p.waitForFunction(() => !document.querySelector('#planBtn').disabled, null, { timeout: 60000 }); await p.waitForTimeout(600);
    assert.ok(queries.length > n0, 'eski önbellek kayıtları yeniden aranmalı');
    assert.strictEqual(await p.locator('#map .pin.warn').count(), 2, 'yeniden aramada işaret gelmeli');
    assert.deepStrictEqual(errs, []);
    console.log('ADRES KONTROL E2E: tamam');
  } finally { if (br) await br.close(); if (app) app.kill(); mock.close(); restore(); }
})().catch(e => { console.error(e); process.exit(1); });
