/* Kurulum sihirbazı: "Touren" adımı (çok depolu firma). Dosyadan tur adları, adrese göre depo önerisi,
   depo seçilmeden ilerlenmez, sonuç Tour–Depot-Liste'ye yazılır; ayarlarda tablo olarak düzenlenir.
   Sunucu açıkken: node test/e2e/kurulum-turlar.e2e.js */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const assert = require('node:assert');
const B = process.env.BASE_URL || 'http://localhost:3000';
const H = { 'X-Requested-With': 'app' };
const PLZ = path.join(__dirname, '..', '..', 'public', 'app', 'plz', 'de.json');
(async () => {
  const hadPlz = fs.existsSync(PLZ);
  fs.mkdirSync(path.dirname(PLZ), { recursive: true });
  if (!hadPlz) fs.writeFileSync(PLZ, JSON.stringify({ '50667': [50.94, 6.955, 'Köln'], '50668': [50.95, 6.96, 'Köln'], '53111': [50.73, 7.1, 'Bonn'],
    '87766': [47.99, 10.24, 'Memmingerberg'], '80331': [48.137, 11.575, 'München'], '89537': [48.62, 10.24, 'Giengen'] }));
  const br = await chromium.launch(); const p = await (await br.newContext()).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  try {
    const email = 'kurt' + Date.now() + '@ornek.de';
    assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Kurulum GmbH', email, password: 'sifre123456', agb: true }, headers: H })).status(), 200);
    await p.goto(B + '/planer'); await p.waitForTimeout(800);
    const title = () => p.locator('#wizTitle').innerText();
    const next = async () => { await p.click('.wiz .wiz-next'); await p.waitForTimeout(250); };

    // 1) iki depo
    await p.fill('.wiz [data-f="key"]', 'NORD'); await p.fill('.wiz [data-f="addr"]', 'Industriestr. 1, 50667 Köln, Deutschland');
    await p.click('.wiz [data-add]'); await p.locator('.wiz [data-f="key"]').nth(1).fill('SÜD'); await p.locator('.wiz [data-f="addr"]').nth(1).fill('Am Flughafen 1, 87766 Memmingerberg, Deutschland');
    await next();
    assert.strictEqual(await title(), 'Touren');
    assert.match(await p.locator('.wiz-body').innerText(), /von welchem Depot jede Tour fährt/);
    const tr = await p.evaluate(() => { const out = []; const w = document.createTreeWalker(document.querySelector('.wiz'), NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { const t = n.nodeValue.trim(); if (t && !n.parentElement.closest('[data-noi18n]')) out.push(t); }
      document.querySelectorAll('.wiz [placeholder], .wiz [title], .wiz [aria-label]').forEach(e => ['placeholder', 'title', 'aria-label'].forEach(a => e.getAttribute(a) && out.push(e.getAttribute(a)))); return out; });
    const bad = tr.filter(t => /[ğışİŞĞ]|\b(ve|ile|için|bir|yok|tur|depo|sil|ekle|seçin)\b/i.test(t));
    assert.deepStrictEqual(bad, [], 'Touren adımında Türkçe metin');

    // 2) dosyadan turlar + öneri
    const csv = ['Kunde;PLZ;Ort;Tour;Gewicht', 'A1;50667;Köln;TOUR A;10', 'A2;53111;Bonn;TOUR A;10', 'B1;80331;München;TOUR B;10', 'B2;89537;Giengen;TOUR B;10', 'C1;99999;Nirgendwo;TOUR C;10'].join('\n');
    await p.setInputFiles('.wiz [data-tfile]', { name: 'auftraege.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await p.waitForFunction(() => document.querySelectorAll('.wiz [data-tdep]').length === 3, null, { timeout: 5000 });
    assert.match(await p.locator('.wiz [data-tmsg]').innerText(), /3 neue Touren gefunden/);
    const dep = i => p.locator('.wiz [data-tdep]').nth(i).inputValue();
    assert.deepStrictEqual([await dep(0), await dep(1), await dep(2)], ['NORD', 'SÜD', '']);
    assert.match(await p.locator('.wiz-body tbody tr').nth(0).innerText(), /Vorschlag/);

    // 3) depo seçilmeden ilerlenmez
    await next();
    assert.strictEqual(await title(), 'Touren');
    assert.match(await p.locator('.wiz-err').innerText(), /Ohne Depot: TOUR C/);
    await p.locator('.wiz [data-tdep]').nth(2).selectOption('NORD'); await p.waitForTimeout(100);
    await p.locator('.wiz [data-tfix]').nth(1).check();
    await p.fill('.wiz [data-tnew]', 'EXPRESS'); await p.press('.wiz [data-tnew]', 'Enter'); await p.waitForTimeout(100);
    assert.strictEqual(await p.locator('.wiz [data-tdep]').count(), 4);
    await p.locator('.wiz [data-tdep]').nth(3).selectOption('SÜD'); await p.waitForTimeout(100);
    await next();
    assert.strictEqual(await title(), 'Fahrzeuge und Fahrer');
    // geri dönünce seçimler duruyor
    await p.click('.wiz .wiz-back-btn'); await p.waitForTimeout(150);
    assert.strictEqual(await p.locator('.wiz [data-tdep]').count(), 4); assert.ok(await p.locator('.wiz [data-tfix]').nth(1).isChecked());
    await next();
    await p.fill('.wiz [data-f="plate"]', 'K AB 1'); await p.fill('.wiz [data-f="cap"]', '7500'); await p.fill('.wiz [data-f="drivers"]', 'THOMAS');
    await next(); await next();
    assert.strictEqual(await title(), 'Fertig');
    await Promise.all([p.waitForNavigation(), p.click('.wiz .wiz-next')]); await p.waitForTimeout(800);

    // 4) ayarlarda tablo
    const list = () => p.inputValue('#tourList');
    const l0 = await list();
    assert.match(l0, /^TOUR\tDEPOT\tFEST\n/); assert.match(l0, /TOUR A\tNORD\n/); assert.match(l0, /TOUR B\tSÜD\tx/); assert.match(l0, /TOUR C\tNORD/); assert.match(l0, /EXPRESS\tSÜD/);
    await p.click('a[href="#einstellungen"]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.locator('#tourRows tr').count(), 4);
    assert.strictEqual(await p.locator('#tourCount').innerText(), '4');
    await p.locator('#tourRows tr').nth(0).locator('select').selectOption('SÜD'); await p.waitForTimeout(200);
    assert.match(await list(), /TOUR A\tSÜD/);
    await p.locator('#tourRows tr').nth(2).locator('button').click(); await p.waitForTimeout(200);
    assert.strictEqual(await p.locator('#tourRows tr').count(), 3);
    await p.fill('#tourNew', 'WEST 1'); await p.selectOption('#tourNewDep', 'NORD'); await p.click('#tourAdd'); await p.waitForTimeout(200);
    assert.match(await list(), /WEST 1\tNORD/);
    assert.strictEqual(await p.locator('#tourCount').innerText(), '4');

    // 4b) ayarlardan dosya: yalnız listede olmayan turlar önerilen depoyla eklenir, mevcutlara dokunulmaz
    const csv2 = ['Kunde;PLZ;Ort;Tour;Gewicht', 'X1;80331;München;OST 9;10', 'X2;50668;Köln;TOUR A;10', 'X3;99999;Nirgendwo;LEER 1;10'].join('\n');
    await p.setInputFiles('#tourFile', { name: 'neu.csv', mimeType: 'text/csv', buffer: Buffer.from(csv2) }); await p.waitForTimeout(600);
    assert.match(await p.locator('#tourFileMsg').innerText(), /2 neue Touren übernommen.*Für 1 Tour wurde keine Adresse/);
    assert.match(await list(), /OST 9\tSÜD/); assert.match(await list(), /LEER 1\tNORD/); assert.match(await list(), /TOUR A\tSÜD/);
    assert.strictEqual(await p.locator('#tourRows tr.tour-new').count(), 2);
    assert.match(await p.locator('#tourRows tr.tour-new').first().innerText(), /neu/);
    await p.setInputFiles('#tourFile', { name: 'neu.csv', mimeType: 'text/csv', buffer: Buffer.from(csv2) }); await p.waitForTimeout(600);
    assert.match(await p.locator('#tourFileMsg').innerText(), /Alle 3 Touren/);
    // eklenenleri sil (sonraki adımlar 4 tur bekliyor)
    for (const t of ['OST 9', 'LEER 1']) { await p.locator('#tourRows tr', { hasText: t }).locator('button').click(); await p.waitForTimeout(200); }
    assert.strictEqual(await p.locator('#tourCount').innerText(), '4');

    // 4c) yalnız Tour + Depot sütunlu liste (Excel): depo dosyadan; mevcut tur dosyadaki depoya geçer; bilinmeyen depo uyarısı
    { const XLSX = require('xlsx'); const ws = XLSX.utils.aoa_to_sheet([['Tour', 'Depot', 'Fest'], ['BİELEFELD', 'SÜD', 'x'], ['TOUR A', 'NORD', ''], ['Amsterdam_Utrecht', 'HOLLANDA', '']]);
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Touren'); const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      await p.setInputFiles('#tourFile', { name: 'touren.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: buf }); await p.waitForTimeout(600); }
    { const m = await p.locator('#tourFileMsg').innerText();
      assert.match(m, /2 neue Touren übernommen/); assert.match(m, /1 Tour laut Datei geändert/); assert.match(m, /erst geplant, wenn das Depot angelegt ist/); assert.match(m, /HOLLANDA/); assert.doesNotMatch(m, /keine Adresse/); assert.doesNotMatch(m, /Spalte/); }
    assert.match(await list(), /BİELEFELD\tSÜD/); assert.match(await list(), /TOUR A\tNORD/); assert.match(await list(), /Amsterdam_Utrecht\tHOLLANDA/); assert.match(await list(), /BİELEFELD\tSÜD\tx/);
    assert.match(await p.locator('#tourBad').innerText(), /HOLLANDA/); assert.ok(await p.locator('#tourBad').isVisible());
    // aynı liste metin (sekmeli) olarak: hepsi zaten listede
    await p.setInputFiles('#tourFile', { name: 'touren.txt', mimeType: 'text/plain', buffer: Buffer.from('Tour\tDepot\nBİELEFELD\tSÜD\nTOUR A\tNORD\n') }); await p.waitForTimeout(600);
    assert.match(await p.locator('#tourFileMsg').innerText(), /Alle 2 Touren/);
    for (const t of ['BİELEFELD', 'Amsterdam_Utrecht']) { await p.locator('#tourRows tr', { hasText: t }).locator('button').click(); await p.waitForTimeout(200); }
    await p.locator('#tourRows tr', { hasText: 'TOUR A' }).locator('select').selectOption('SÜD'); await p.waitForTimeout(200);
    assert.strictEqual(await p.locator('#tourCount').innerText(), '4'); assert.match(await list(), /TOUR A\tSÜD/);

    // 5) anlaşılamayan satır tablo düzenlemesinde silinmez
    await p.evaluate(() => { document.getElementById('tourTextBox').open = true; });
    await p.fill('#tourList', (await list()) + '\nkaputt'); await p.click('#tourSave'); await p.waitForTimeout(200);
    await p.locator('#tourRows tr').nth(0).locator('input[type=checkbox]').check(); await p.waitForTimeout(200);
    assert.match(await list(), /\nkaputt$/);

    // 6) depo adı değişince tur listesi de değişir
    await p.fill('#dky0', 'NORDEN'); await p.press('#dky0', 'Tab'); await p.waitForTimeout(300);
    assert.match(await list(), /WEST 1\tNORDEN/); assert.ok(!/\tNORD(\t|\n|$)/.test(await list()));

    // 7) sihirbaz sayfa yenilenmeden açılınca güncel listeyi gösterir ve kaydedince bozmaz
    await p.evaluate(() => openSetupWizard()); await p.waitForTimeout(300);
    assert.strictEqual(await p.inputValue('.wiz [data-f="key"] >> nth=0'), 'NORDEN');
    await next();
    assert.strictEqual(await p.locator('.wiz [data-tdep]').count(), 4);
    const names = await p.locator('.wiz-body tbody td:first-child').allInnerTexts();
    assert.ok(names.some(t => /WEST 1/.test(t)), names.join('|'));
    assert.strictEqual(await p.locator('.wiz [data-tdep]').nth(names.findIndex(t => /WEST 1/.test(t))).inputValue(), 'NORDEN');
    // depo adı sihirbazda değişince turlar yeni adı alır; silinen depoya bağlı tur ilerlemeyi durdurur
    await p.click('.wiz .wiz-back-btn'); await p.waitForTimeout(150);
    await p.locator('.wiz [data-f="key"]').nth(1).fill('MITTE'); await next();
    assert.ok((await p.locator('.wiz [data-tdep]').evaluateAll(es => es.map(e => e.value))).includes('MITTE'));
    assert.ok(!(await p.locator('.wiz [data-tdep]').evaluateAll(es => es.map(e => e.value))).includes('SÜD'));
    await p.click('.wiz .wiz-back-btn'); await p.waitForTimeout(150);
    await p.locator('.wiz [data-f="key"]').nth(1).fill('SÜD'); await next();
    const before = await list();
    await next(); await next(); await next();
    await Promise.all([p.waitForNavigation(), p.click('.wiz .wiz-next')]); await p.waitForTimeout(800);
    const after = await list();
    assert.deepStrictEqual(after.split('\n').sort(), before.split('\n').sort());
    assert.deepStrictEqual(errs, []);
    console.log('kurulum-turlar: tamam');
  } finally { await br.close(); if (!hadPlz) fs.unlinkSync(PLZ); }
})().catch(e => { console.error(e); process.exit(1); });
