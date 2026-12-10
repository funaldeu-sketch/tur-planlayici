/* Sade ayarlar: Erweitert, tek bekleme alanı, tek ERP tur seçimi (yalnız tur listesi varken), maliyet raporda, araç özeti Almanca.
   Sunucu açıkken: node test/e2e/ayarlar.e2e.js */
const { chromium } = require('playwright');
const assert = require('node:assert');
const B = process.env.BASE_URL || 'http://localhost:3000';
const H = { 'X-Requested-With': 'app' };
(async () => {
  const br = await chromium.launch(); const p = await (await br.newContext()).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  try {
    const email = 'ayar' + Date.now() + '@ornek.de';
    assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Ayar GmbH', email, password: 'sifre123456', agb: true }, headers: H })).status(), 200);
    await p.request.put(B + '/api/state', { headers: H, data: { tp_setup_done: true,
      tp_depots: [{ key: 'NORD', code: 'NO', addr: 'Industriestr. 1, 50667 Köln', plan: true }],
      tp_fleet3: [{ depo: 'NORD', plate: 'K AB 1', cap: 7500, drivers: ['THOMAS'], on: true }, { depo: 'NORD', plate: 'K AB 2', cap: 3500, drivers: ['JAN'], on: true }] } });
    await p.goto(B + '/planer#einstellungen'); await p.waitForTimeout(800);

    // Arbeitsregeln: 4 alan açık, gerisi Erweitert
    assert.strictEqual(await p.locator('#moreRules summary').innerText(), 'Erweitert');
    assert.ok(!(await p.locator('#moreRules').evaluate(e => e.open)));
    assert.strictEqual(await p.locator('#einstellungen-regeln input:visible').count(), 4);
    assert.strictEqual(await p.inputValue('#gapOne'), '30');
    // maliyet ayarları raporda
    assert.strictEqual(await p.locator('#einstellungen-weitere #cDiesel').count(), 0);
    assert.strictEqual(await p.locator('#report #costBox #cDiesel').count(), 1);
    // tur listesi boşken ERP seçimi görünmez
    assert.ok(await p.locator('#erpField').isHidden());
    // tek depo, liste boş ama siparişlerde tur sütunu var → seçim yine görünür (crm/mix tur sütunuyla çalışır)
    await p.goto(B + '/planer#planung'); await p.waitForTimeout(600);
    await p.fill('#orderText', ['Kundennr\tName\tLand\tPLZ\tOrt\tStrasse\tTour\tGewicht', '1\tKunde Eins\tDeutschland\t50667\tKöln\tHohe Str. 1\tTOUR A\t300'].join('\n'));
    await p.click('#loadOrders'); await p.waitForTimeout(500);
    await p.goto(B + '/planer#einstellungen'); await p.waitForTimeout(300);
    assert.ok(await p.locator('#erpField').isVisible(), 'siparişte tur varken ERP seçimi görünmeli');
    // araç özeti Almanca
    const sum = await p.locator('#fleetSum').innerText();
    assert.match(sum, /^NORD: 2 Fahrzeuge, 0 Fahrer$|^NORD: 2 Fahrzeuge, 2 Fahrer$/, sum);

    // tek bekleme alanı → küçük + büyük (2×)
    await p.click('#moreRules summary'); await p.fill('#gapOne', '45'); await p.press('#gapOne', 'Tab'); await p.waitForTimeout(100);
    // yol süresi payı araç sınıfına göre (10.12.2026): 4 satır, varsayılanlar, araç sayıları, Almanca, kaydedilir, varsayılana dönülür
    assert.deepStrictEqual(await Promise.all([0, 1, 2, 3].map(i => p.inputValue('#dp' + i))), ['23', '40', '42', '36']);
    assert.match(await p.locator('.dp-t').innerText(), /Nutzlast[\s\S]*Ihre Fahrzeuge[\s\S]*bis 1,5 t[\s\S]*über 8 t/);
    assert.ok(/Standardwerte wiederherstellen/.test(await p.locator('#dpReset').innerText()));
    const nSum = (await Promise.all([0, 1, 2, 3].map(i => p.locator('#dpN' + i).innerText()))).reduce((a, x) => a + (+x || 0), 0);
    assert.ok(nSum >= 1, 'araç sayıları görünmeli: ' + nSum);
    await p.fill('#dp1', '55'); await p.press('#dp1', 'Tab'); await p.waitForTimeout(1500);
    await p.reload(); await p.waitForTimeout(800); await p.click('#moreRules summary');
    assert.strictEqual(await p.inputValue('#dp1'), '55');
    await p.click('#dpReset'); await p.waitForTimeout(300); assert.strictEqual(await p.inputValue('#dp1'), '40');
    // tur eklenince ERP seçimi görünür; seçim kaydedilir
    await p.fill('#tourNew', 'TOUR A'); await p.click('#tourAdd'); await p.waitForTimeout(200);
    assert.ok(await p.locator('#erpField').isVisible());
    assert.strictEqual(await p.inputValue('#erpMode'), 'auto0');
    // sade ayarlar (10.12.2026): hedef 2 seçenek (Az araç varsayılan), ERP 3 seçenek; seçeneğin altında Almanca açıklama
    assert.strictEqual(await p.inputValue('#goal'), '60');
    assert.deepStrictEqual(await p.$$eval('#goal option', o => o.map(x => x.value)), ['60', '5']);
    assert.deepStrictEqual(await p.$$eval('#erpMode option', o => o.map(x => x.value)), ['auto0', 'mix', 'crm']);
    assert.match(await p.locator('#goalHint').innerText(), /Gesamtstrecke ist am kürzesten/);
    assert.match(await p.locator('#erpHint').innerText(), /kürzeste Plan/);
    await p.selectOption('#goal', '5'); await p.waitForTimeout(100);
    assert.match(await p.locator('#goalHint').innerText(), /Touren werden kürzer/);
    await p.selectOption('#goal', '60'); await p.waitForTimeout(100);
    await p.selectOption('#erpMode', 'crm'); await p.waitForTimeout(1500);
    await p.reload(); await p.waitForTimeout(800);
    assert.strictEqual(await p.inputValue('#gapSmall'), '45'); assert.strictEqual(await p.inputValue('#gapBig'), '90'); assert.strictEqual(await p.inputValue('#gapOne'), '45');
    assert.strictEqual(await p.inputValue('#erpMode'), 'crm');
    assert.ok(await p.locator('input[name=mode][value=crm]').isChecked());
    await p.selectOption('#erpMode', 'auto0'); await p.waitForTimeout(100);
    assert.ok(await p.locator('input[name=mode][value=auto]').isChecked()); assert.strictEqual(await p.inputValue('#tourPen'), '0');
    await p.selectOption('#erpMode', 'mix'); await p.waitForTimeout(100);
    assert.strictEqual(await p.inputValue('#tourPen'), '40');
    assert.deepStrictEqual(errs, []);
    console.log('ayarlar: tamam');
  } finally { await br.close(); }
})().catch(e => { console.error(e); process.exit(1); });
