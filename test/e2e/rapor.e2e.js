/* Günlük rapor: Heute prüfen çubuğu, açılır/kapanır bölümler (durum hatırlanır), bölüm başlığında kopyalama (TSV).
   Örnek veriyle plan; adres/rota servisi taklit. SHOTS=<klasör> verilirse ekran görüntüsü alır.
   Çalıştırma: node test/e2e/rapor.e2e.js */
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
  let app, br;
  try {
    await new Promise(r => mock.listen(MOCK, r));
    app = spawn(process.execPath, ['server/index.js'], { cwd: path.join(__dirname, '..', '..'), stdio: ['ignore', 'pipe', 'inherit'],
      env: { ...process.env, NODE_ENV: 'production', PORT: String(APP), OSRM_URL: `http://localhost:${MOCK}`, GEOCODER_URL: `http://localhost:${MOCK}/`, PMTILES_FILE: '' } });
    await new Promise((ok, no) => { app.stdout.on('data', d => /çalışıyor/.test(d) && ok()); setTimeout(() => no(new Error('sunucu açılmadı')), 15000); });
    br = await chromium.launch();
    const ctx = await br.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE', deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: B });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    const H = { 'X-Requested-With': 'app' };
    assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Rapor GmbH', email: 'rapor' + Date.now() + '@ornek.de', password: 'sifre123456', agb: true }, headers: H })).status(), 200);
    await p.goto(B + '/planer'); await p.waitForTimeout(600);
    await Promise.all([p.waitForNavigation(), p.click('.wiz [data-demo]')]); await p.waitForTimeout(800);
    assert.ok(await p.locator('#dayCheck').isHidden(), 'plan yokken Heute prüfen gizli');
    await p.click('#planBtn');
    await p.waitForFunction(() => !document.querySelector('#planBtn').disabled, null, { timeout: 60000 });
    await p.waitForTimeout(600);

    // Heute prüfen çubuğu: başlık + en az bir çip, Türkçe yok
    const dc = p.locator('#dayCheck'); assert.ok(await dc.isVisible(), 'Heute prüfen görünmeli');
    const dcText = await dc.innerText(); assert.match(dcText, /^Heute prüfen/, dcText);
    assert.ok(await dc.locator('.dc-chip').count() >= 1);
    assert.ok(!/[çğışöü]\w*\s(tur|durak)|araçsız|şoförsüz|yolunda/i.test(dcText), 'Türkçe kalmamalı: ' + dcText);

    // bir turun şoförünü kaldır → "ohne Fahrer" çipi, tıklayınca tur kartı vurgulanır
    await p.locator('#tour-0-0 select[title=Fahrer]').selectOption(''); await p.waitForTimeout(800);
    const chip = dc.locator('.dc-chip', { hasText: /ohne Fahrer/ });
    assert.strictEqual(await chip.count(), 1, 'şoförsüz çipi: ' + await dc.innerText());
    assert.match(await chip.innerText(), /^1 Tour ohne Fahrer$/);
    await chip.click(); await p.waitForTimeout(200);
    assert.ok(await p.locator('.tour.flash').count() >= 1, 'tur kartı vurgulanmalı');

    // rapor bölümleri: varsayılan Tourenliste açık, diğerleri kapalı
    const sec = k => p.locator(`.rep-sec[data-sec=${k}]`);
    assert.ok(!(await sec('tours').getAttribute('class')).includes('closed'));
    assert.ok((await sec('kg').getAttribute('class')).includes('closed'));
    assert.ok((await sec('cost').getAttribute('class')).includes('closed'));
    assert.ok(await p.locator('#repTours').isVisible()); assert.ok(await p.locator('#repKg').isHidden());
    assert.match(await p.locator('#repToursMeta').innerText(), /\d+ Tour/);
    assert.match(await p.locator('#repCostMeta').innerText(), /€/);
    // maliyet varsayımları maliyet bölümünde
    assert.strictEqual(await sec('cost').locator('#costBox #cDiesel').count(), 1);
    // kapalı bölümde de kopyalama çalışır (TSV)
    await p.click('#repCopyKg'); await p.waitForTimeout(200);
    const kg = await p.evaluate(() => navigator.clipboard.readText());
    assert.match(kg.split('\n')[0], /KG/); assert.ok(kg.includes('\t'), 'kg kopyası TSV olmalı');
    await p.click('#repCopyTours'); await p.waitForTimeout(200);
    const tl = await p.evaluate(() => navigator.clipboard.readText());
    assert.strictEqual(tl.split('\n')[0].split('\t').length, 6, tl.split('\n')[0]); assert.ok(tl.split('\n').length >= 3);
    await p.click('#repCopyCost'); await p.waitForTimeout(200);
    const cc = await p.evaluate(() => navigator.clipboard.readText());
    assert.ok(cc.split('\n').length >= 3 && cc.includes('\t'), cc.slice(0, 200));
    assert.ok(!/[ğış]/.test(tl + kg + cc), 'kopyada Türkçe olmamalı');
    // aç/kapa hatırlanır
    await sec('kg').locator('.rep-tog').click(); await sec('tours').locator('.rep-tog').click(); await p.waitForTimeout(1500);
    assert.ok(await p.locator('#repKg').isVisible()); assert.ok(await p.locator('#repTours').isHidden());
    if (process.env.SHOTS) {
      await sec('cost').locator('.rep-tog').click(); await sec('tours').locator('.rep-tog').click(); await p.waitForTimeout(300);
      await p.screenshot({ path: process.env.SHOTS + '/rapor-1-heute-pruefen.png', clip: await p.evaluate(() => { const r = document.querySelector('#dayCheck').closest('section').getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, width: r.width, height: Math.min(r.height, 700) }; }), fullPage: true });
      await p.locator('#report').screenshot({ path: process.env.SHOTS + '/rapor-2-tagesbericht.png' });
      await sec('cost').locator('.rep-tog').click(); await sec('tours').locator('.rep-tog').click(); await p.waitForTimeout(1500);
    }
    await p.reload(); await p.waitForTimeout(1200);
    assert.ok(!(await sec('kg').getAttribute('class')).includes('closed'), 'kg açık kalmalı');
    assert.ok((await sec('tours').getAttribute('class')).includes('closed'), 'tur listesi kapalı kalmalı');
    assert.deepStrictEqual(errs, []);
    console.log('rapor: tamam');
  } finally {
    if (br) await br.close(); if (app) app.kill(); mock.close();
    if (hadPlz) fs.writeFileSync(PLZ, oldPlz); else fs.rmSync(PLZ, { force: true });
  }
})().catch(e => { console.error(e); process.exit(1); });
