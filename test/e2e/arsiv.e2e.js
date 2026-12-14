/* Gün arşivi: plan sunucuya günlük yazılır (ayrıntı 90 gün, adressiz özet 2 yıl), "Frühere Tage" penceresi, Excel, temizlik.
   Veritabanı ve Playwright gerekir. SHOTS=<klasör> ile ekran görüntüsü. Çalıştırma: node test/e2e/arsiv.e2e.js */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const MOCK = 3931, APP = 3932, B = `http://localhost:${APP}`;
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
    const ctx = await br.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE', acceptDownloads: true, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    const H = { 'X-Requested-With': 'app' };
    assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Archiv GmbH', email: 'arsiv' + Date.now() + '@ornek.de', password: 'sifre123456', agb: true }, headers: H })).status(), 200);
    await p.request.put(B + '/api/state', { headers: H, data: { tp_setup_done: true,
      tp_depots: [{ key: 'KÖLN', code: 'K', addr: 'Industriestr. 1, 50829 Köln', plan: true }],
      tp_fleet3: [{ depo: 'KÖLN', plate: 'K AB 1', cap: 7500, drivers: ['THOMAS'], on: true }, { depo: 'KÖLN', plate: 'K AB 2', cap: 3500, drivers: ['JAN'], on: true }] } });
    // arşiv boş
    let g = await (await p.request.get(B + '/api/gunler')).json();
    assert.deepStrictEqual(g.days, []); assert.strictEqual(g.detailDays, 90); assert.strictEqual(g.summaryDays, 730);
    // eski ya da geçersiz tarih yazılamaz
    assert.strictEqual((await p.request.put(B + '/api/gun/2020-01-01', { headers: H, data: { detail: {}, tours: [], customers: [] } })).status(), 400);
    assert.strictEqual((await p.request.put(B + '/api/gun/2026-02-30', { headers: H, data: { detail: {}, tours: [], customers: [] } })).status(), 400);
    assert.strictEqual((await p.request.put(B + '/api/gun/' + new Date().toISOString().slice(0, 10), { data: { detail: {}, tours: [], customers: [] } })).status(), 403); // X-Requested-With yok

    await p.goto(B + '/planer'); await p.waitForTimeout(600);
    const pk = Object.keys(demoPlz).filter(k => k !== '50829').slice(0, 8);
    await p.fill('#orderText', ['Kundennr\tName\tLand\tPLZ\tOrt\tGewicht', ...pk.map((k, i) => `${100 + i}\tKunde ${i + 1}\tDeutschland\t${k}\t${demoPlz[k][2]}\t${200 + i * 50}`)].join('\n'));
    await p.click('#loadOrders'); await p.waitForTimeout(500);
    await p.click('#colMap [data-s]'); await p.waitForTimeout(500);   // ilk dosya: sütun eşleştirmesi onaylanır
    const day = await p.inputValue('#date');
    await p.click('#planBtn');
    await p.waitForFunction(() => !document.querySelector('#planBtn').disabled, null, { timeout: 60000 });
    await p.waitForTimeout(3500); // plan kaydı (0,4 sn) + arşiv (2,5 sn)

    g = await (await p.request.get(B + '/api/gunler')).json();
    assert.strictEqual(g.days.length, 1, JSON.stringify(g)); const d0 = g.days[0];
    assert.strictEqual(d0.day, day); assert.ok(d0.detail); assert.ok(d0.tours >= 1); assert.strictEqual(d0.stops, 8);
    assert.strictEqual(Math.round(d0.kg), pk.reduce((a, _, i) => a + 200 + i * 50, 0)); assert.ok(d0.km > 0 && d0.cost > 0);
    const det = (await (await p.request.get(B + '/api/gun/' + day)).json()).data;
    assert.ok(det.report.some(s => s.name === 'Tourenliste') && det.plan.length === 1, JSON.stringify(det).slice(0, 300));
    assert.ok(JSON.stringify(det.plan).includes('Kunde 3'));
    assert.strictEqual((await p.request.get(B + '/api/gun/2026-01-01')).status(), 404);

    // Frühere Tage
    assert.strictEqual(await p.locator('#pastBtn').innerText(), 'Frühere Tage');
    await p.click('#pastBtn'); await p.waitForSelector('#pastDetail .past-sec');
    assert.ok(await p.locator('#pastDlg').isVisible());
    assert.match(await p.locator('#pastHint').innerText(), /Details werden 90 Tage, Kennzahlen 730 Tage gespeichert/);
    assert.strictEqual(await p.locator('.past-day').count(), 1);
    assert.match(await p.locator('.past-day').innerText(), /Tour/);
    const txt = await p.locator('#pastDetail').innerText();
    assert.match(txt, /Tourenliste/); assert.match(txt, /Stopps/); assert.match(txt, /KÖLN/);
    assert.ok(!/[ğış]|Günlük|Tur planı|yalnız/.test(txt), 'Türkçe kalmamalı: ' + txt.slice(0, 400));
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#pastDetail button:has-text("Tagesbericht (Excel)")')]);
    assert.strictEqual(dl.suggestedFilename(), `tagesbericht-${day}.xlsx`);
    if (process.env.SHOTS) { await p.locator('#pastDetail .past-sec').nth(1).locator('summary').click(); await p.waitForTimeout(200); await p.screenshot({ path: process.env.SHOTS + '/arsiv-fruehere-tage.png' }); }
    await p.click('#pastClose'); assert.ok(await p.locator('#pastDlg').isHidden());

    // elle değişiklik: aynı gün güncellenir, ikinci gün oluşmaz
    await p.locator('#tour-0-0 select[title=Fahrer]').selectOption(''); await p.waitForTimeout(3500);
    g = await (await p.request.get(B + '/api/gunler')).json(); assert.strictEqual(g.days.length, 1);

    // temizlik: 90 günden eski ayrıntı, 730 günden eski özet silinir
    const { pool } = require('../../server/db'); const arsiv = require('../../server/arsiv');
    const cid = (await pool.query("SELECT id FROM companies WHERE name='Archiv GmbH' ORDER BY id DESC LIMIT 1")).rows[0].id;
    const ago = n => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
    await pool.query("INSERT INTO day_detail (company_id, day, data) VALUES ($1,$2,'{}'),($1,$3,'{}')", [cid, ago(100), ago(80)]);
    await pool.query("INSERT INTO day_tours (company_id, day, no, kg) VALUES ($1,$2,1,500),($1,$3,1,700),($1,$4,1,900)", [cid, ago(100), ago(800), ago(80)]);
    await pool.query("INSERT INTO day_customers (company_id, day, cust, kg) VALUES ($1,$2,'X',5),($1,$3,'X',7)", [cid, ago(100), ago(800)]);
    await arsiv.cleanup();
    const left = (await pool.query("SELECT to_char(day,'YYYY-MM-DD') d FROM day_detail WHERE company_id=$1 ORDER BY day", [cid])).rows.map(r => r.d);
    assert.deepStrictEqual(left, [ago(80), day]);
    const lt = (await pool.query("SELECT to_char(day,'YYYY-MM-DD') d FROM day_tours WHERE company_id=$1 AND no=1 AND day<>$2 ORDER BY day", [cid, day])).rows.map(r => r.d);
    assert.deepStrictEqual(lt, [ago(100), ago(80)]);
    assert.strictEqual(+(await pool.query("SELECT count(*) FROM day_customers WHERE company_id=$1 AND cust='X'", [cid])).rows[0].count, 1);
    // ayrıntısı silinmiş gün listede "nur Kennzahlen"
    await p.click('#pastBtn'); await p.waitForTimeout(800);
    const old = p.locator('.past-day', { hasText: 'nur Kennzahlen' }); assert.strictEqual(await old.count(), 1);
    await old.click(); await p.waitForTimeout(300);
    assert.match(await p.locator('#pastDetail').innerText(), /nach 90 Tagen gelöscht/);
    // telefon (375 px): gün listesi seçilebilir, ayrıntı taşmaz
    await p.setViewportSize({ width: 375, height: 740 }); await p.waitForTimeout(200);
    const m = await p.evaluate(() => { const b = document.querySelector('.past-body'), l = document.querySelector('.past-list'), d = document.querySelector('.past-detail');
      return { bw: b.clientWidth, sw: b.scrollWidth, lh: l.getBoundingClientRect().height, dw: d.getBoundingClientRect().width }; });
    assert.ok(m.lh >= 60, 'gün listesi yüksekliği: ' + JSON.stringify(m)); assert.ok(m.sw <= m.bw + 1 && m.dw <= m.bw + 1, 'taşma: ' + JSON.stringify(m));
    await p.locator('.past-day').first().click(); await p.waitForTimeout(500);
    assert.ok(await p.locator('#pastDetail .past-kpi').isVisible());
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/arsiv-telefon.png' });
    await p.setViewportSize({ width: 1280, height: 900 });
    // veri dışa aktarma arşivi içerir
    const ex = await (await p.request.get(B + '/api/disa-aktar')).json();
    assert.ok(ex.archive && ex.archive.days.length === 2 && ex.archive.tours.length >= 3);
    await pool.end();
    assert.deepStrictEqual(errs, []);
    console.log('arsiv: tamam');
  } finally {
    if (br) await br.close(); if (app) app.kill(); mock.close();
    if (hadPlz) fs.writeFileSync(PLZ, oldPlz); else fs.rmSync(PLZ, { force: true });
  }
})().catch(e => { console.error(e); process.exit(1); });
