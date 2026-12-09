/* Plan ekranında sıra kilidi (🔒) ve "Aus dem Plan entfernen" + Rückgängig (kullanıcı 9.12.2026). Örnek veriyle.
   Çalıştırma: node test/e2e/kilit-sil.e2e.js */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const MOCK = 3941, APP = 3942, B = `http://localhost:${APP}`;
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
    const nStops = await p.locator('#stopRows tr').count();
    assert.ok(nStops >= 25, 'duraklar okunmalı: ' + nStops);

    await p.click('#planBtn');
    await p.waitForFunction(() => !document.querySelector('#planBtn').disabled, null, { timeout: 60000 });
    await p.waitForTimeout(500);
    let tour = p.locator('#tours .tour').filter({ has: p.locator('tr[data-k]') }).first();
    const rows = () => tour.locator('tr[data-k]');
    const keys = async () => rows().evaluateAll(t => t.map(x => x.dataset.k));
    const n0 = await rows().count(); assert.ok(n0 >= 4, 'turda en az 4 durak: ' + n0);

    // 1) kilit: son durağı sürükleyip başa bırak -> otomatik kilitli; "Nur Reihenfolge neu" onu yerinde bırakır
    const k0 = await keys(), last = k0[k0.length - 1];
    // HTML5 sürükle-bırak olayları (Playwright dragTo bu tabloda güvenilir değil)
    await tour.evaluate(el => { const rs = el.querySelectorAll('tr[data-k]'), src = rs[rs.length - 1], dst = rs[0], dt = new DataTransfer();
      src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
      dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); });
    await p.waitForTimeout(400);
    let k1 = await keys(); assert.strictEqual(k1[0], last, 'sürüklenen durak başa gelmeli');
    assert.strictEqual(await rows().first().locator('.lk').getAttribute('aria-pressed'), 'true', 'sürüklenen durak kilitli olmalı');
    assert.strictEqual(await rows().nth(1).locator('.lk').getAttribute('aria-pressed'), 'false');
    await p.click('#seqBtn'); await p.waitForFunction(() => !document.querySelector('#seqBtn').disabled, null, { timeout: 30000 }); await p.waitForTimeout(300);
    k1 = await keys(); assert.strictEqual(k1[0], last, 'kilitli durak yerinde kalmalı');
    // kilidi aç: düğme tekrar tıklanınca açılır
    await rows().first().locator('.lk').click(); await p.waitForTimeout(200);
    assert.strictEqual(await rows().first().locator('.lk').getAttribute('aria-pressed'), 'false');
    // elle kilitleme: ikinci durak
    await rows().nth(1).locator('.lk').click(); await p.waitForTimeout(200);
    assert.strictEqual(await rows().nth(1).locator('.lk').getAttribute('aria-pressed'), 'true');
    // elle değişiklikten hemen sonra yenileme: bekleyen plan kaydı kaybolmaz (kilit de planla saklanır)
    // sekme kapanınca bekleyen plan kaydı hemen gönderilir (zamanlayıcı sayfayla ölmez)
    const lockedK = (await keys())[1]; await p.waitForTimeout(150);
    await p.close({ runBeforeUnload: true }); p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.waitForTimeout(800); await p.goto(B + '/planer'); await p.waitForTimeout(1200);
    tour = p.locator('#tours .tour').filter({ has: p.locator('tr[data-k]') }).first();
    assert.strictEqual((await keys())[1], lockedK); assert.strictEqual(await rows().nth(1).locator('.lk').getAttribute('aria-pressed'), 'true', 'yeniden açınca kilit');
    assert.match(await rows().nth(1).locator('.lk').getAttribute('title'), /Position fixiert/);

    // 2) sil: ilk durak plandan çıkar, listede işaretsiz; Rückgängig geri getirir
    const kgTxt = async () => tour.innerText();
    const name = (await rows().first().locator('.nm').innerText()).trim();
    const nBefore = await rows().count();
    const opt = await rows().first().locator('select.mv option[value="__del"]').innerText(); assert.strictEqual(opt.trim(), 'Aus dem Plan entfernen');
    await rows().first().locator('select.mv').selectOption('__del'); await p.waitForTimeout(400);
    assert.strictEqual(await rows().count(), nBefore - 1, 'durak turdan çıkmalı');
    assert.match(await p.locator('#statusText').innerText(), /aus dem Plan entfernt/);
    const stOf = nm => p.evaluate(nm => { const tr = [...document.querySelectorAll('#stopRows tr')].find(t => t.querySelector('.nm') && t.querySelector('.nm').textContent === nm);
      return { inc: tr.querySelector('input[type=checkbox]').checked, rm: tr.querySelector('.stt').textContent.includes('Aus dem Plan entfernt') }; }, nm);
    const st = await stOf(name);
    assert.deepStrictEqual(st, { inc: false, rm: true });
    assert.ok((await p.locator('#stopRows').innerText()).includes('Aus dem Plan entfernt'), 'listede etiket');
    // sayfa yenilenince de hatırlanır
    await p.waitForTimeout(1000); await p.reload(); await p.waitForTimeout(1200);   // kayıt sunucuya 600 ms sonra gider
    assert.deepStrictEqual(await stOf(name), { inc: false, rm: true }, 'yenilemeden sonra');
    assert.ok(!(await p.locator('#tours').innerText()).includes(name), 'geri yüklenen planda olmamalı');
    // yeniden sil + geri al
    const t2 = p.locator('#tours .tour').filter({ has: p.locator('tr[data-k]') }).first();
    const name2 = (await t2.locator('tr[data-k]').first().locator('.nm').innerText()).trim(), n2 = await t2.locator('tr[data-k]').count();
    await t2.locator('tr[data-k]').first().locator('select.mv').selectOption('__del'); await p.waitForTimeout(400);
    await p.locator('#statusText button', { hasText: 'Rückgängig' }).click(); await p.waitForTimeout(400);
    assert.strictEqual(await t2.locator('tr[data-k]').count(), n2, 'geri alınca durak döner');
    assert.strictEqual((await t2.locator('tr[data-k]').first().locator('.nm').innerText()).trim(), name2, 'aynı yerine');
    assert.deepStrictEqual(await stOf(name2), { inc: true, rm: false });
    // listede tekrar işaretlenince "entfernt" kalkar
    await p.evaluate(nm => { const tr = [...document.querySelectorAll('#stopRows tr')].find(t => t.querySelector('.nm') && t.querySelector('.nm').textContent === nm); const cb = tr.querySelector('input[type=checkbox]'); cb.checked = true; cb.dispatchEvent(new Event('change')); }, name);
    assert.deepStrictEqual(await stOf(name), { inc: true, rm: false });
    assert.deepStrictEqual(errs, []);
    console.log('KİLİT-SİL E2E: tamam');
  } finally { await br.close(); app.kill(); mock.close(); if (hadPlz) fs.writeFileSync(PLZ, oldPlz); else fs.unlinkSync(PLZ); }
})().catch(e => { console.error(e); process.exit(1); });
