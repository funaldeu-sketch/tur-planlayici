/* Tarayıcı testi: depo sabitleme (müşteriye sabit > tura sabit > en yakın). Sunucu açıkken: node test/e2e/depo-sabit.e2e.js */
const { chromium } = require('playwright');
const assert = require('node:assert');
const B = process.env.BASE_URL || 'http://localhost:3000';
const H = { 'X-Requested-With': 'app' };
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext(); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const email = 'depo' + Date.now() + '@ornek.de';
  assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Depot GmbH', email, password: 'sifre123456', agb: true }, headers: H })).status(), 200);
  await p.request.put(B + '/api/state', { headers: H, data: { tp_setup_done: true,
    tp_depots: [{ key: 'NORD', code: 'NO', addr: 'Industriestr. 1, 50667 Köln', plan: true }, { key: 'SÜD', code: 'SÜ', addr: 'Am Flughafen 1, 87766 Memmingerberg', plan: true }],
    tp_tours2: 'TOUR\tDEPOT\nTOUR A\tNORD' } });
  await p.goto(B + '/planer'); await p.waitForTimeout(600);
  await p.fill('#orderText', ['Kundennr\tName\tLand\tPLZ\tOrt\tStrasse\tTour\tGewicht', '1\tKunde Eins\tDeutschland\t50667\tKöln\tHohe Str. 1\tTOUR A\t300', '2\tKunde Zwei\tDeutschland\t80331\tMünchen\tMarienplatz 1\tTOUR X\t200'].join('\n'));
  await p.click('#loadOrders'); await p.waitForTimeout(500);
  const dp = async i => (await p.locator('#stopRows tr').nth(i).locator('td.dp').innerText()).trim();

  // 1) tura sabit ve listede olmayan tur
  assert.strictEqual(await dp(0), 'NORD (Tour fest)');
  assert.strictEqual(await dp(1), 'nächstes Depot');
  const box = p.locator('#orderMsg .unk-tours'); assert.ok(await box.isVisible(), 'listede olmayan tur formu görünmeli');
  assert.match(await box.innerText(), /TOUR X/);
  assert.match(await box.innerText(), /Von welchem Depot/);

  // 2) listede olmayan turu tek tıkla listeye ekle
  await box.locator('select').selectOption('SÜD'); await box.locator('button').click(); await p.waitForTimeout(400);
  assert.match(await p.inputValue('#tourList'), /TOUR X\tSÜD/);
  assert.strictEqual(await dp(1), 'SÜD (Tour fest)');
  assert.strictEqual(await p.locator('#orderMsg .unk-tours').count(), 0);
  assert.ok(await p.locator('#orderMsg').isHidden() || !(await p.locator('#orderMsg').innerText()).includes('TOUR X'), 'uyarı kalkmalı');
  await p.waitForTimeout(1500);
  await p.reload(); await p.waitForTimeout(600);
  assert.match(await p.inputValue('#tourList'), /TOUR X\tSÜD/);  // sunucuya kaydedildi

  // 3) listeyi elle, boşluklarla yazmak (Tab yok) ve sondaki FEST: doğru okunur
  await p.click('a[href="#einstellungen"]'); await p.waitForTimeout(300);
  await p.evaluate(() => { document.getElementById('erpBox').open = true; document.getElementById('tourList').closest('details').open = true; });
  await p.fill('#tourList', 'TOUR DEPOT FEST\nTOUR A NORD\nTOUR X SÜD FEST\nkaputt');
  await p.click('#tourSave'); await p.waitForTimeout(400);
  assert.strictEqual(await p.locator('#tourCount').innerText(), '2');
  assert.match(await p.locator('#tourBad').innerText(), /Nicht erkannte Zeilen \(1\): kaputt/);
  assert.strictEqual(await dp(0), 'NORD (Tour fest)'); assert.strictEqual(await dp(1), 'SÜD (Tour fest)');
  await p.fill('#tourList', 'TOUR;DEPOT\nTOUR A;NORD\nTOUR X;WEST'); await p.click('#tourSave'); await p.waitForTimeout(300);
  assert.match(await p.locator('#tourBad').innerText(), /Depot nicht in der Depot-Tabelle: WEST/);
  // Tab tuşu listede sütun ayırır
  await p.fill('#tourList', ''); await p.focus('#tourList'); await p.keyboard.type('TOUR A'); await p.keyboard.press('Tab'); await p.keyboard.type('NORD');
  assert.strictEqual(await p.inputValue('#tourList'), 'TOUR A\tNORD');

  assert.deepStrictEqual(errs, []);
  console.log('depo-sabit: tamam'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
