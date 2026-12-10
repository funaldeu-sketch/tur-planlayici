/* Kurze Touren (kullanıcı 10.12.2026): tur sayısı = bugünkü şoför ya da Aktif araç sayısı (hangisi azsa); bölünen turlar birleşmez.
   Çalıştırma: node test/e2e/kurze.e2e.js */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const MOCK = 3951, APP = 3952, B = `http://localhost:${APP}`;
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
    let p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    const H = { 'X-Requested-With': 'app' };
    assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Demo Test GmbH', email: 'demo' + Date.now() + '@ornek.de', password: 'sifre123456', agb: true }, headers: H })).status(), 200);

    // ilk giriş: sihirbaz ve örnek veri düğmesi
    await p.goto(B + '/planer'); await p.waitForTimeout(600);
    assert.ok(await p.locator('.wiz [data-demo]').isVisible(), 'örnek veri düğmesi görünmeli');
    assert.match(await p.locator('.wiz-demo').innerText(), /Erst ausprobieren\?/);
    await Promise.all([p.waitForNavigation(), p.click('.wiz [data-demo]')]);
    await p.waitForTimeout(800);
    assert.strictEqual(await p.locator('.wiz-back').count(), 0, 'sihirbaz kapanmalı');
    assert.match(await p.locator('#demoBar').innerText(), /Beispieldaten.*Routen berechnen/s);
    const plan = async () => { await p.click('#planBtn'); await p.waitForFunction(() => !document.querySelector('#planBtn').disabled, null, { timeout: 60000 }); await p.waitForTimeout(500);
      return p.locator('#tours .tour').filter({ has: p.locator('tr[data-k]') }).count(); };
    const nW = await plan();
    await p.goto(B + '/planer#einstellungen'); await p.waitForTimeout(400);
    const nV = await p.locator('#fleetRows tr').count();
    const plate0 = await p.inputValue('#vpl0');
    await p.uncheck('#von0'); await p.waitForTimeout(200);
    await p.selectOption('#goal', '5'); await p.waitForTimeout(800);
    await p.goto(B + '/planer#planung'); await p.waitForTimeout(800);
    const nK = await plan();
    console.log('araç', nV, 'Weniger', nW, 'Kurze', nK);
    assert.ok(nK > nW, `Kurze Touren daha çok tur kurmalı: ${nK} / ${nW}`);
    assert.strictEqual(nK, nV - 1, 'her Aktif araç bir tur almalı, Aktif olmayan sayılmaz');
    const vsel = await p.locator('#tours .tour select').evaluateAll(s => s.map(x => x.selectedOptions[0] && x.selectedOptions[0].textContent).join('|'));
    assert.ok(!vsel.includes(plate0), 'Aktif işareti kaldırılan araç kullanılmamalı: ' + vsel);
    // tester bulgusu (PR 58): araç elle başka sınıfa değişince tur süresi hemen yeniden hesaplanmalı
    const t0 = p.locator('#tours .tour').filter({ has: p.locator('tr[data-k]') }).first(), vs0 = t0.locator('select').first();
    const dur = async () => (await t0.locator('.stats > div').nth(2).innerText()).replace(/\s+/g, ' ');
    const cls = kg => kg <= 1500 ? 0 : kg <= 4000 ? 1 : kg <= 8000 ? 2 : 3;
    const opts = await vs0.evaluate(s => [...s.options].map(o => ({ v: o.value, kg: +((o.textContent.match(/\(([\d.]+) kg\)/) || [])[1] || '0').replace(/\./g, ''), sel: o.selected })));
    const cur = opts.find(o => o.sel), other = opts.find(o => o.v !== '-1' && cls(o.kg) !== cls(cur.kg));
    if (other) { const d0 = await dur(); await vs0.selectOption(other.v); await p.waitForTimeout(500);
      const d1 = await dur(); console.log('araç değişimi', cur.kg, '→', other.kg, d0, '→', d1);
      assert.notStrictEqual(d1, d0, 'araç sınıfı değişince süre değişmeli'); assert.match(d1, /Std\. \d\d Min\./, 'süre Almanca yazılmalı'); }
    else console.log('farklı sınıfta araç yok, araç değişimi atlandı');
    assert.deepStrictEqual(errs, []);
    console.log('kurze: tamam');
  } finally { await br.close(); app.kill(); mock.close(); if (hadPlz) fs.writeFileSync(PLZ, oldPlz); else fs.rmSync(PLZ, { force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
