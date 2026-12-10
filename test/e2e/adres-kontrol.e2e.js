/* Adres servisi ev numarasını bulamazsa durak "kontrol et" işareti alır, haritada sarı halkalı görünür.
   Düzeltme (kullanıcı 10.12.2026): durak listesinde "Adresse korrigieren" → adres yeniden aranır ya da Google Maps linki/koordinat
   yapıştırılır; konum müşteri başına firma genelinde (customer_locations) saklanır. İğne sürüklenmez. Eski tp_manual kayıtları taşınır.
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
    await p.goto(B + '/planer'); await p.waitForTimeout(500);
    await Promise.all([p.waitForNavigation(), p.evaluate(() => window.loadDemo())]); await p.waitForTimeout(500);
    // örnek veri, ama gerçek hesap gibi (düzeltmeler sunucudaki tabloya yazılsın): tp_demo kapatılır.
    // konum önbelleği boşaltılır (depo hariç): adresler servisten aranmalı. 7 numaralı müşteri için eski (depo anahtarlı) elle konum.
    const st = await p.evaluate(() => window.__BOOT.state);
    const depotGeo = Object.fromEntries(Object.entries(st.tp_geo).filter(([k]) => k.startsWith('depot|')));
    const c7 = Object.values(st.tp_customers || {}).find(c => String(c.cust) === '9007') || {};
    const legacy = await p.evaluate(([pk, deps]) => { const o = {}; ['', ...deps].forEach(d => { o['9007|' + Core.norm(pk) + '|' + Core.norm(d)] = { lat: 50.9001, lng: 6.9001 }; }); return o; },
      [String(c7.pk || ''), (st.tp_depots || []).map(d => d.key)]);
    assert.ok(c7.pk, 'örnek müşteri 9007 bulunmalı');
    // tester bulgusu (PR 59): aynı müşteri no ile iki teslim adresi (şube). 9008 numaralı müşteri 9005'in başka PLZ'deki şubesi olur.
    const custs = JSON.parse(JSON.stringify(st.tp_customers)), k8 = Object.keys(custs).find(k => String(custs[k].cust) === '9008'), c5 = Object.values(custs).find(c => String(c.cust) === '9005');
    assert.ok(k8 && c5 && custs[k8].pk !== c5.pk, 'şube testi için farklı PLZ gerekli'); custs[k8].cust = '9005'; const branch = custs[k8].name;
    assert.strictEqual((await p.request.put(B + '/api/state', { headers: H, data: { tp_geo: depotGeo, tp_demo: null, tp_manual: legacy, tp_customers: custs } })).status(), 200);
    await p.goto(B + '/planer'); await p.waitForTimeout(600);

    const planNow = async () => { await p.click('#planBtn'); await p.waitForFunction(() => !document.querySelector('#planBtn').disabled, null, { timeout: 60000 }); await p.waitForTimeout(800); };
    await planNow();
    assert.ok(queries.length >= 25, 'adresler servisten aranmalı: ' + queries.length);
    assert.ok(limits.includes(5), 'ülke kodlu aramada sunucu 5 sonuç istemeli (birden çok ülke verisi)');
    const flagged = await p.locator('#stopRows').innerText();
    assert.strictEqual((flagged.match(/Ev numarası bulunamadı|Hausnummer nicht gefunden/g) || []).length, 1, 'ev no bulunamayan tek durak işaretli olmalı');
    assert.strictEqual((flagged.match(/Adres tam eşleşmedi|Adresse nicht eindeutig/g) || []).length, 1, 'başka yerde bulunan durak işaretli olmalı');
    assert.strictEqual(await p.locator('#map .pin.warn').count(), 2, 'haritada iki iğne sarı halkalı olmalı');
    assert.strictEqual(await p.locator('#map .leaflet-marker-draggable').count(), 0, 'iğneler sürüklenmemeli');
    assert.match(flagged, /Korrigierter Standort|Düzeltilmiş konum/, 'eski elle konum düzeltilmiş görünmeli');
    await p.waitForTimeout(800);
    let locs = await (await p.request.get(B + '/api/konumlar')).json();
    assert.strictEqual(locs.length, 1, 'eski elle konum yeni tabloya taşınmalı'); assert.match(locs[0].key, /^c\|9007\|\d{5}$/); assert.strictEqual(locs[0].src, 'karte');
    await p.waitForTimeout(800);
    await p.goto(B + '/planer'); await p.waitForTimeout(500);
    assert.strictEqual(Object.keys(await p.evaluate(() => window.__BOOT.state.tp_manual || {})).length, Object.keys(legacy).length - 1, 'taşınan kayıt tp_manual içinden silinmeli');
    await planNow();

    const rowWith = re => p.locator('#stopRows tr').filter({ hasText: re }).first();
    // 1) adres yeniden aranır (5 numaralı müşteri yanlış yerde bulunmuştu)
    await rowWith(/Adresse nicht eindeutig|Adres tam eşleşmedi/).locator('.fix-btn').click();
    const panel = p.locator('.fix-panel');
    assert.strictEqual(await panel.count(), 1);
    assert.match(await panel.locator('[data-f=street]').inputValue(), /Musterstraße 5/);
    await panel.locator('[data-f=street]').fill('Musterstraße 1'); await panel.locator('[data-search]').click(); await p.waitForTimeout(500);
    assert.match(await panel.locator('.fix-res').innerText(), /Adresse gefunden|Adres bulundu/);
    await panel.locator('[data-ok]').click(); await p.waitForTimeout(600);
    assert.match(await p.locator('#status').innerText(), /Standort gespeichert|konum kaydedildi/);
    assert.match(await p.locator('#stopRows').innerText(), /Korrigierte Adresse: Musterstraße 1|Düzeltilmiş adres: Musterstraße 1/);
    assert.doesNotMatch(await rowWith(branch).innerText(), /Korrigiert|Düzeltilmiş/, 'aynı müşteri nonun başka şubesi düzeltmeden etkilenmemeli');
    // 2) Google Maps linki (3 numaralı müşteri: ev numarası yok)
    const r3 = rowWith(/Hausnummer nicht gefunden|Ev numarası bulunamadı/);
    const pk3 = (await r3.locator('.loc').innerText()).trim().split(' ')[0], c3 = demoPlz[pk3];
    await r3.locator('.fix-btn').click();
    await panel.locator('[data-f=link]').fill(`https://www.google.com/maps/place/Kunde/@${c3[0]},${c3[1]},17z/data=!3m1!4b1!4m6!3m5!8m2!3d${(c3[0] + 0.001).toFixed(6)}!4d${(c3[1] + 0.001).toFixed(6)}`);
    await panel.locator('[data-read]').click(); await p.waitForTimeout(300);
    assert.match(await panel.locator('.fix-res').innerText(), /Standort übernommen|Konum okundu/);
    assert.doesNotMatch(await panel.locator('.fix-res').innerText(), /Bitte prüfen|kontrol edin/);
    await panel.locator('[data-ok]').click(); await p.waitForTimeout(600);
    // 3) uzak koordinat uyarısı; kısa link sunucuda yalnız Google adresleri için
    await p.locator('#stopRows tr .fix-btn').first().click();
    await panel.locator('[data-f=link]').fill('52.52000, 13.40500'); await panel.locator('[data-read]').click(); await p.waitForTimeout(300);
    assert.match(await panel.locator('.fix-res').innerText(), /Bitte prüfen|Lütfen kontrol edin/, 'posta kodu bölgesinden uzak konum uyarı almalı');
    await panel.locator('[data-f=link]').fill('Köln Hauptbahnhof'); await panel.locator('[data-read]').click(); await p.waitForTimeout(300);
    assert.match(await panel.locator('.fix-res').innerText(), /Keine Koordinaten|koordinat bulunamadı/);
    assert.ok(await panel.locator('[data-ok]').isDisabled());
    await panel.locator('[data-close]').click();
    assert.strictEqual((await p.request.post(B + '/api/konum/link', { headers: H, data: { url: 'https://example.com/x' } })).status(), 400);

    // yeniden açılışta (yeni dosya okuması) düzeltmeler kullanılır, işaret kalmaz
    locs = await (await p.request.get(B + '/api/konumlar')).json(); assert.strictEqual(locs.length, 3);
    await p.goto(B + '/planer'); await p.waitForTimeout(600); await planNow();
    let rows = await p.locator('#stopRows').innerText();
    assert.strictEqual((rows.match(FLAGS) || []).length, 0, 'düzeltilen duraklarda işaret kalmamalı');
    assert.strictEqual((rows.match(/Korrigierte|Korrigierter|Düzeltilmiş/g) || []).length, 3);
    assert.strictEqual(await p.locator('#map .pin.warn').count(), 0);
    assert.doesNotMatch(rows, /Adresse im ERP geändert|ERP adresi değişti/, 'şube için yanlış ERP uyarısı olmamalı');

    // ERP adresi değişirse düzeltme kullanılmaz
    const l5 = locs.find(l => l.src === 'adresse');
    assert.strictEqual((await p.request.put(B + '/api/konum', { headers: H, data: { ...l5, orig: { ...l5.orig, street: 'Alte Straße 9' } } })).status(), 200);
    await p.goto(B + '/planer'); await p.waitForTimeout(600); await planNow();
    rows = await p.locator('#stopRows').innerText();
    assert.match(rows, /Adresse im ERP geändert|ERP adresi değişti/);

    // Ayarlar → kayıtlı düzeltmeler: listele, ara, sil
    await p.goto(B + '/planer#einstellungen'); await p.waitForTimeout(500);
    await p.locator('#locBox summary').click();
    assert.strictEqual(await p.locator('#locCount').innerText(), '3');
    assert.strictEqual(await p.locator('#locRows tr').count(), 3);
    await p.fill('#locQ', '9007'); await p.waitForTimeout(200); assert.strictEqual(await p.locator('#locRows tr').count(), 1);
    await p.locator('#locRows tr button').first().click(); await p.waitForTimeout(500);
    assert.strictEqual(await p.locator('#locCount').innerText(), '2');
    assert.strictEqual((await (await p.request.get(B + '/api/konumlar')).json()).length, 2);
    assert.deepStrictEqual(errs, []);
    console.log('ADRES KONTROL E2E: tamam');
  } finally { if (br) await br.close(); if (app) app.kill(); mock.close(); restore(); }
})().catch(e => { console.error(e); process.exit(1); });
