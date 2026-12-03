/* İlk girişte örnek veriyle deneme: sihirbazdan "Mit Beispieldaten testen", plan, sonra kendi verilerine geçiş.
   Adres servisine hiç gidilmemeli (konumlar önbellekte). Veritabanı ve Playwright gerekir.
   Çalıştırma: node test/e2e/ornek-veri.e2e.js */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const MOCK = 3921, APP = 3922, B = `http://localhost:${APP}`;
let geocodeCalls = 0;
const mock = http.createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  const m = req.url.match(/^\/(table|route)\/v1\/driving\/([^?]+)/);
  const pts = m ? m[2].split(';').map(p => p.split(',').map(Number)) : [];
  const d = (a, b) => Math.hypot((a[0] - b[0]) * 70, (a[1] - b[1]) * 111) * 1300;
  if (m && m[1] === 'table') return res.end(JSON.stringify({ code: 'Ok', distances: pts.map(a => pts.map(b => d(a, b))), durations: pts.map(a => pts.map(b => d(a, b) / 12.5)) }));
  if (m) { const legs = pts.slice(1).map((p, i) => ({ distance: d(pts[i], p), duration: d(pts[i], p) / 12.5 }));
    return res.end(JSON.stringify({ code: 'Ok', routes: [{ geometry: { type: 'LineString', coordinates: pts }, legs, distance: legs.reduce((a, l) => a + l.distance, 0), duration: legs.reduce((a, l) => a + l.duration, 0) }] })); }
  if (req.url.startsWith('/api?')) { geocodeCalls++; return res.end(JSON.stringify({ features: [] })); }
  res.statusCode = 404; res.end('{}');
});

// sunucudaki posta kodu tablosu yerine örnek verinin posta kodları (gerçek tabloda hepsi var)
const ROOT = path.join(__dirname, '..', '..'), PLZ = path.join(ROOT, 'public', 'app', 'plz', 'de.json');
const src = fs.readFileSync(path.join(ROOT, 'public', 'app', 'app.js'), 'utf8');
const demoPlz = {}; for (const m of src.match(/const DEMO_PLZ=\[[\s\S]*?\]\];/)[0].matchAll(/\['(\d{5})','([^']+)',([\d.]+),([\d.]+)\]/g)) demoPlz[m[1]] = [+m[3], +m[4], m[2]];
demoPlz['50829'] = [50.979, 6.889, 'Köln'];

(async () => {
  assert.ok(Object.keys(demoPlz).length >= 15, 'örnek posta kodları okunamadı');
  const hadPlz = fs.existsSync(PLZ), oldPlz = hadPlz && fs.readFileSync(PLZ);
  fs.mkdirSync(path.dirname(PLZ), { recursive: true }); fs.writeFileSync(PLZ, JSON.stringify(demoPlz));
  await new Promise(r => mock.listen(MOCK, r));
  const app = spawn(process.execPath, ['server/index.js'], { cwd: path.join(__dirname, '..', '..'), stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, NODE_ENV: 'production', PORT: String(APP), OSRM_URL: `http://localhost:${MOCK}`, GEOCODER_URL: `http://localhost:${MOCK}/`, PMTILES_FILE: '' } });
  await new Promise((ok, no) => { app.stdout.on('data', d => /çalışıyor/.test(d) && ok()); setTimeout(() => no(new Error('sunucu açılmadı')), 15000); });
  const br = await chromium.launch();
  try {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE' });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    const H = { 'X-Requested-With': 'app' };
    assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Demo Test GmbH', email: 'demo' + Date.now() + '@ornek.de', password: 'sifre123456', agb: true }, headers: H })).status(), 200);
    await p.request.put(B + '/api/dil', { headers: H, data: { lang: 'de' } });

    // ilk giriş: sihirbaz ve örnek veri düğmesi
    await p.goto(B + '/uygulama'); await p.waitForTimeout(600);
    assert.ok(await p.locator('.wiz [data-demo]').isVisible(), 'örnek veri düğmesi görünmeli');
    assert.match(await p.locator('.wiz-demo').innerText(), /Erst ausprobieren\?/);
    await Promise.all([p.waitForNavigation(), p.click('.wiz [data-demo]')]);
    await p.waitForTimeout(800);
    assert.strictEqual(await p.locator('.wiz-back').count(), 0, 'sihirbaz kapanmalı');
    assert.match(await p.locator('#demoBar').innerText(), /Beispieldaten.*Routen berechnen/s);
    const nStops = await p.locator('#stopRows tr').count();
    assert.ok(nStops >= 25, 'duraklar okunmalı: ' + nStops);

    // plan
    await p.click('#planBtn');
    await p.waitForFunction(() => !document.querySelector('#planBtn').disabled, null, { timeout: 60000 });
    await p.waitForTimeout(600);
    const tours = await p.locator('#tours').innerText();
    assert.ok(/K-XX 10\d/.test(tours) && /FAHRER [A-D]/.test(tours), 'turlar oluşmalı: ' + tours.slice(0, 300));
    const page = await p.locator('body').innerText();
    assert.ok(!/Konum yok|Kein Standort|Posta kodu merkezi|PLZ-Mittelpunkt|nicht vorhanden|Adresse:/.test(page), 'tüm duraklar konumlu ve adresler geçerli olmalı');
    assert.strictEqual(geocodeCalls, 0, 'adres servisine gidilmemeli');

    // kendi verilerine geçiş: örnek veri silinir, sihirbaz açılır
    await Promise.all([p.waitForNavigation(), p.click('#demoBar button')]);
    await p.waitForTimeout(800);
    assert.ok(await p.locator('.wiz-back').isVisible(), 'sihirbaz açılmalı');
    assert.ok(await p.locator('#demoBar').isHidden());
    const st = await p.evaluate(() => window.__BOOT.state);
    assert.ok(!st.tp_demo && !st.tp_customers && !st.tp_depots, 'örnek veri silinmeli: ' + Object.keys(st));

    // dolu hesapta (depo yok ama müşteri/araç var) örnek veri önerilmez; zorla yüklense de geri dönüşte eski veri geri gelir
    const own = { tp_customers: { 7: { cust: '7', name: 'Eigener Kunde', street: 'Weg 7', pk: '50667', city: 'Köln', country: 'Deutschland', tur: '' } },
      tp_fleet3: [{ depo: '', plate: 'K OWN 1', cap: 3000, drivers: ['X'], on: true }], tp_geo: { 'x|y': { lat: 1, lng: 2 } } };
    assert.strictEqual((await p.request.put(B + '/api/state', { headers: H, data: own })).status(), 200);
    await p.goto(B + '/uygulama'); await p.waitForTimeout(600);
    assert.ok(await p.locator('.wiz-back').isVisible(), 'depo yok: sihirbaz açılmalı');
    assert.strictEqual(await p.locator('.wiz [data-demo]').count(), 0, 'dolu hesapta örnek veri düğmesi olmamalı');
    await Promise.all([p.waitForNavigation(), p.evaluate(() => window.loadDemo())]); await p.waitForTimeout(600);
    assert.ok(await p.locator('#demoBar').isVisible());
    await Promise.all([p.waitForNavigation(), p.click('#demoBar button')]); await p.waitForTimeout(600);
    const back = await p.evaluate(() => window.__BOOT.state);
    assert.deepStrictEqual(back.tp_customers, own.tp_customers, 'kendi müşterileri geri gelmeli');
    assert.deepStrictEqual(back.tp_fleet3, own.tp_fleet3, 'kendi araçları geri gelmeli');
    assert.deepStrictEqual(back.tp_geo, own.tp_geo, 'konum önbelleği geri gelmeli');
    assert.ok(!back.tp_demo && !back.tp_demo_backup && !back.tp_depots && !back.tp_man_orders);

    // şablon: her indirmede yarının tarihi
    const tpl = await p.request.get(B + '/app/vorlage/auftraege-vorlage.csv');
    assert.match(tpl.headers()['content-disposition'], /attachment/);
    const tom = new Date(Date.now() + 864e5).toISOString().slice(0, 10).split('-').reverse().join('.');
    assert.ok((await tpl.text()).includes(tom));
    assert.deepStrictEqual(errs, []);
    console.log('ÖRNEK VERİ E2E: tamam');
  } finally { await br.close(); app.kill(); mock.close(); if (hadPlz) fs.writeFileSync(PLZ, oldPlz); else fs.unlinkSync(PLZ); }
})().catch(e => { console.error(e); process.exit(1); });
