/* Tarayıcı testi (Playwright): elle sipariş girişi. Sunucu açıkken: node test/e2e/elle-giris.e2e.js  (BASE_URL ile adres değişir) */
const { chromium } = require('playwright');
const assert = require('node:assert');
const B = process.env.BASE_URL || 'http://localhost:3000';
const H = { 'X-Requested-With': 'app' };
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext(); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const email = 'elle' + Date.now() + '@ornek.de';
  assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Elle GmbH', email, password: 'sifre123456', agb: true }, headers: H })).status(), 200); await require('./_turkce')(email);
  await p.request.put(B + '/api/state', { headers: H, data: { tp_setup_done: true, tp_depots: [{ key: 'KÖLN', code: 'KÖ', addr: 'Industriestr. 1, 50667 Köln', plan: true }] } });
  await p.goto(B + '/uygulama'); await p.waitForTimeout(600);
  const msg = () => p.locator('#orderMsg').innerText();

  // 1) dosyadan okunan müşteriler listeye öğrenilir
  await p.fill('#orderText', ['Kundennr\tName\tLand\tPLZ\tOrt\tStrasse\tGewicht', '100\tMarket Anadolu\tDeutschland\t50667\tKöln\tHohe Str. 1\t300', '101\tBäckerei Yildiz\tDeutschland\t53111\tBonn\tMarkt 2\t200', '102\tKiosk Mitte\tDeutschland\t40210\tDüsseldorf\tKönigsallee 3\t90'].join('\n'));
  await p.click('#loadOrders'); await p.waitForTimeout(500);
  await p.click('#srcManual');
  assert.strictEqual(await p.locator('#custCount').innerText(), '3');
  assert.ok(await p.locator('#fileArea').isHidden());

  // 2) ada göre arama, klavyeyle seçim, kg + Enter
  await p.fill('#manQ', 'bäck'); await p.waitForTimeout(100);
  assert.match(await p.locator('#manSug').innerText(), /Bäckerei Yildiz/);
  await p.press('#manQ', 'Enter'); await p.fill('#manKg', '120'); await p.press('#manKg', 'Enter');
  // müşteri numarasıyla
  await p.fill('#manQ', '102'); await p.press('#manQ', 'Enter'); await p.fill('#manKg', '45,5'); await p.click('#manAdd');
  // aynı müşteri tekrar: kg toplanır
  await p.fill('#manQ', 'kiosk'); await p.press('#manQ', 'Enter'); await p.fill('#manKg', '10'); await p.press('#manKg', 'Enter');
  assert.strictEqual(await p.locator('#manRows tr').count(), 2);
  assert.strictEqual(await p.locator('#manRows tr').nth(1).locator('[data-kg]').inputValue(), '55,5');
  // seçmeden ekleme: hata
  await p.fill('#manQ', 'yok böyle'); await p.fill('#manKg', '5'); await p.click('#manAdd');
  assert.match(await p.locator('#manErr').innerText(), /Yeni müşteri/);

  // 3) yeni müşteri: hatalı posta kodu reddedilir, doğrusu kaydedilir ve listeye eklenir
  await p.click('#manNewBox summary');
  await p.fill('#mnName', 'Restaurant Ege'); await p.fill('#mnPk', '5066'); await p.fill('#mnCity', 'Köln'); await p.click('#mnSave');
  assert.match(await p.locator('#manErr').innerText(), /biçimine uymuyor/);
  await p.fill('#mnPk', '50668'); await p.click('#mnSave');
  assert.strictEqual(await p.locator('#manQ').inputValue(), 'Restaurant Ege');
  await p.fill('#manKg', '80'); await p.press('#manKg', 'Enter');
  assert.strictEqual(await p.locator('#manRows tr').count(), 3);
  assert.strictEqual(await p.locator('#custCount').innerText(), '4');

  // 4) planlamaya al
  await p.click('#manPlan'); await p.waitForTimeout(400);
  const m4 = await msg(); console.log('planlama:', m4);
  // elle eklenenler aynı günün dosya siparişlerine eklenir, onları silmez (3 dosya + 3 elle satır)
  assert.match(m4, /6 satır okundu \(dosya \+ elle giriş\)/); assert.match(m4, /846 kg/);

  // 5) ertesi gün: liste boş, geçen seferkiler tek tıkla
  const d0 = await p.inputValue('#date'); const d1 = new Date(new Date(d0 + 'T12:00:00').getTime() + 864e5).toISOString().slice(0, 10);
  await p.fill('#date', d1); await p.dispatchEvent('#date', 'change');
  assert.strictEqual(await p.locator('#manRows tr').count(), 0);
  assert.ok(await p.locator('#manLast').isEnabled());
  await p.click('#manLast');
  assert.strictEqual(await p.locator('#manRows tr').count(), 3);

  // 6) yeniden yükleme: mod ve listeler sunucuda
  await p.waitForTimeout(1200); await p.reload(); await p.waitForTimeout(600);
  assert.ok(await p.locator('#manualArea').isVisible());
  assert.strictEqual(await p.locator('#custCount').innerText(), '4');
  assert.strictEqual(await p.locator('#manRows tr').count(), 3, 'bugünün listesi korunur');

  // 7) telefon genişliği: yatay kaydırma yok
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(over <= 0, 'yatay taşma: ' + over);
  await p.fill('#manQ', 'm'); await p.waitForTimeout(100);
  await p.locator('#manualArea').screenshot({ path: process.env.SHOT || '/tmp/elle-giris.png' });

  assert.deepStrictEqual(errs, []);
  console.log('ELLE GİRİŞ E2E: tamam');
  await br.close();
})().catch(e => { console.error(e); process.exit(1); });
