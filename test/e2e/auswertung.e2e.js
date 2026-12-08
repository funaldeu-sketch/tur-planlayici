/* Auswertung (analiz ekranı): arşivin özet katmanından göstergeler, önceki dönemle fark, uyarılar, grafik, tablolar, Start paketi sınırı.
   Veriler doğrudan veritabanına yazılır (90 günlük uydurma geçmiş). Sunucu açıkken: node test/e2e/auswertung.e2e.js  (SHOTS=<klasör> ekran görüntüsü) */
const { chromium } = require('playwright');
const assert = require('node:assert');
const { pool } = require('../../server/db');
const { analiz } = require('../../server/analiz');
const B = process.env.BASE_URL || 'http://localhost:3000';
const H = { 'X-Requested-With': 'app' };
const ago = n => { const d = new Date(); d.setUTCHours(12, 0, 0, 0); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

(async () => {
  const br = await chromium.launch();
  try {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE', deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const email = 'analiz' + Date.now() + '@ornek.de';
    assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Analyse GmbH', email, password: 'sifre123456', agb: true }, headers: H })).status(), 200);
    await p.request.put(B + '/api/state', { headers: H, data: { tp_setup_done: true, tp_depots: [{ key: 'KÖLN', code: 'K', addr: 'Industriestr. 1, 50829 Köln', plan: true }] } });
    const cid = (await pool.query('SELECT company_id FROM users WHERE email=$1', [email])).rows[0].company_id;

    // boş hal
    await p.goto(B + '/planer#auswertung'); await p.waitForTimeout(900);
    assert.strictEqual(await p.locator('.views a[aria-current=page]').innerText(), 'Auswertung');
    assert.match(await p.locator('#anaMsg').innerText(), /Daten werden gesammelt/);

    // 90 günlük geçmiş: her gün A ve B turu; son 30 günde B daha pahalı. Dün: yarı boş C+D (birleştirilebilir) ve çok pahalı E.
    const T = [], C = [];
    for (let n = 1; n <= 90; n++) {
      const day = ago(n), recent = n <= 30;
      T.push([day, 1, 'KÖLN', 'Tour A', 'K AB 1', 7500, 15, 4000, 80, 2, 200]);
      T.push([day, 2, 'KÖLN', 'Tour B', 'K AB 2', 3500, 10, 1900, 60, 2, recent ? 120 : 100]);
      if (n % 3 === 0) C.push([day, '300', 'Kiosk Stabil', 'KÖLN', 'Tour A', 300]);
      if (n >= 8 && n % 7 === 1) C.push([day, '100', 'Bäckerei Regelmäßig', 'KÖLN', 'Tour A', 400]);
      if (n % 7 === 2) C.push([day, '200', 'Markt Rückgang', 'KÖLN', 'Tour B', n < 28 ? 150 : 500]);
    }
    T.push([ago(1), 3, 'KÖLN', 'Tour C', 'K AB 3', 3500, 6, 1000, 40, 1.5, 60], [ago(1), 4, 'KÖLN', 'Tour D', 'K AB 4', 3500, 7, 1200, 45, 1.5, 65], [ago(1), 5, 'KÖLN', 'Tour E', 'K AB 5', 7500, 20, 4000, 70, 2, 600]);
    for (const r of T) await pool.query('INSERT INTO day_tours (company_id, day, no, depot, tour, plate, cap, stops, kg, km, hours, cost) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)', [cid, ...r]);
    for (const r of C) await pool.query('INSERT INTO day_customers (company_id, day, cust, name, depot, tour, kg) VALUES ($1,$2,$3,$4,$5,$6,$7)', [cid, ...r]);

    // sunucu hesapları
    const a7 = await analiz(cid, 7);
    assert.strictEqual(a7.now.days, 6); assert.strictEqual(a7.now.tours, 6 * 2 + 3); assert.ok(a7.prev && a7.prev.tours === 14);
    assert.ok(a7.target > 0.05 && a7.target < 0.07, 'hedef ' + a7.target);
    assert.deepStrictEqual(a7.alerts.missing.map(x => x.cust), ['100']);
    assert.deepStrictEqual(a7.alerts.falling.map(x => x.cust), ['200']); assert.ok(a7.alerts.falling[0].pct <= -50);
    assert.deepStrictEqual(a7.alerts.expensive.map(x => x.tour), ['Tour E']);
    assert.strictEqual(a7.alerts.merge.length, 1); assert.deepStrictEqual(a7.alerts.merge[0].tours.sort(), ['Tour C', 'Tour D']);
    assert.strictEqual(a7.trend.length, 6);
    // birleştirme süreye de bakar: iki uzun yarı boş tur (5 + 5 saat > 8 saat) önerilmez
    await pool.query("INSERT INTO day_tours (company_id, day, no, depot, tour, plate, cap, stops, kg, km, hours, cost) VALUES ($1,$2,6,'KÖLN','Tour F','K AB 6',3500,5,1000,90,5,70),($1,$2,7,'KÖLN','Tour G','K AB 7',3500,5,1100,95,5,75)", [cid, ago(2)]);
    assert.strictEqual((await analiz(cid, 7)).alerts.merge.length, 1);
    await pool.query("DELETE FROM day_tours WHERE company_id=$1 AND no IN (6,7)", [cid]);
    // tatil haftası: firmanın son 7 günde tek teslimat günü varsa "sipariş vermedi" atlanır
    const hol = (await pool.query("INSERT INTO companies (name) VALUES ('Urlaub Test') RETURNING id")).rows[0].id;
    for (let n = 1; n <= 40; n++) { if (n <= 7 && n !== 3) continue;
      await pool.query("INSERT INTO day_tours (company_id, day, no, kg, cost) VALUES ($1,$2,1,1000,50)", [hol, ago(n)]);
      if (n > 7 && n % 7 === 1) await pool.query("INSERT INTO day_customers (company_id, day, cust, kg) VALUES ($1,$2,'X',100)", [hol, ago(n)]); }
    const ah = await analiz(hol, 7); assert.strictEqual(ah.alerts.quiet, true); assert.deepStrictEqual(ah.alerts.missing, []);
    await pool.query('DELETE FROM companies WHERE id=$1', [hol]);
    const a365 = await analiz(cid, 365); assert.ok(a365.trend.length >= 13 && a365.trend.length <= 15, 'haftalık ' + a365.trend.length);
    assert.strictEqual((await p.request.get(B + '/api/analiz?tage=12')).status(), 400);

    // ekran
    await p.reload(); await p.waitForSelector('#anaKpis .ana-kpi'); await p.waitForTimeout(300);
    assert.ok(await p.locator('#anaMsg').isHidden());
    const kp = await p.locator('#anaKpis').innerText();
    assert.match(kp, /Kosten \/ kg/); assert.match(kp, /km \/ Tonne/); assert.match(kp, /Auslastung/); assert.match(kp, /zum Vorzeitraum/); assert.match(kp, /Ziel \(Ø letzte 90 Tage\)/);
    const al = await p.locator('#anaAlerts').innerText();
    assert.match(al, /Stammkunden ohne Bestellung\s*1/); assert.match(al, /Bäckerei Regelmäßig/); assert.match(al, /Markt Rückgang/); assert.match(al, /Tour E/); assert.match(al, /Tour C \+ Tour D|Tour D \+ Tour C/);
    assert.strictEqual(await p.locator('#anaCharts .ana-svg').count(), 2);
    await p.locator('#anaCharts .ana-svg').first().hover(); await p.waitForTimeout(100);
    assert.ok(await p.locator('.ana-tip').first().isVisible());
    assert.match(await p.locator('#anaDepots').innerText(), /KÖLN/);
    assert.match(await p.locator('#anaTours').innerText(), /Tour E/);
    // sıralama: €/kg başlığı
    await p.locator('#anaTours th', { hasText: '€/kg' }).click(); await p.waitForTimeout(100);
    assert.match(await p.locator('#anaTours tbody tr').first().innerText(), /Tour E/);
    const page = await p.locator('#viewStats').innerText();
    assert.ok(!/[ğış]|Analiz\b|Dikkat|Gidişat|önceki|hedef\b/.test(page), 'Türkçe kalmamalı: ' + (page.match(/.{0,40}([ğış]|Dikkat|Gidişat|önceki).{0,40}/) || [''])[0]);
    if (process.env.SHOTS) { await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: process.env.SHOTS + '/auswertung-1-kennzahlen.png' }); await p.evaluate(() => document.getElementById('anaTrendBox').scrollIntoView()); await p.waitForTimeout(150); await p.screenshot({ path: process.env.SHOTS + '/auswertung-2-entwicklung.png' }); }
    // 12 ay, seçim hatırlanır
    await p.click('.seg button[data-tage="365"]'); await p.waitForTimeout(800);
    assert.match(await p.locator('#anaCharts').innerText(), /wöchentlich/);
    if (process.env.SHOTS) { await p.evaluate(() => document.getElementById('anaTrendBox').scrollIntoView()); await p.waitForTimeout(150); await p.screenshot({ path: process.env.SHOTS + '/auswertung-3-12-monate.png' }); }
    await p.reload(); await p.waitForTimeout(900);
    assert.strictEqual(await p.locator('.seg button[aria-pressed=true]').innerText(), '12 Monate');

    // Start paketi: yalnız 7 gün
    await pool.query("UPDATE companies SET plan='start' WHERE id=$1", [cid]);
    assert.strictEqual((await p.request.get(B + '/api/analiz?tage=30')).status(), 403);
    await p.reload(); await p.waitForTimeout(1200);
    assert.strictEqual(await p.locator('.seg button[aria-pressed=true]').innerText(), '7 Tage');
    assert.match(await p.locator('#anaMsg').innerText(), /Paket Standard/);
    assert.match(await p.locator('#anaAlerts').innerText(), /Bäckerei Regelmäßig/);   // uyarılar Start'ta da var

    // telefon
    await p.setViewportSize({ width: 375, height: 800 }); await p.waitForTimeout(200);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth); assert.ok(ov <= 376, 'yatay taşma ' + ov);
    if (process.env.SHOTS) { await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: process.env.SHOTS + '/auswertung-4-telefon.png' }); }
    assert.deepStrictEqual(errs, []);
    console.log('auswertung: tamam');
  } finally { await br.close(); await pool.end(); }
})().catch(e => { console.error(e); process.exit(1); });
