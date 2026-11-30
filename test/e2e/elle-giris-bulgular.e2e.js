/* Tester bulguları (PR #4, elle giriş). Sunucu açıkken: node test/e2e/elle-giris-bulgular.e2e.js. Düzeltilene kadar başarısız olur. */
const { chromium } = require('playwright');
const assert = require('node:assert');
const B = process.env.BASE_URL || 'http://localhost:3000'; const H = { 'X-Requested-With': 'app' };
(async () => {
  const br = await chromium.launch(); const p = await br.newPage(); const fails = [];
  const check = (name, fn) => { try { fn(); console.log('ok   ' + name); } catch (e) { fails.push(name); console.log('HATA ' + name + ': ' + e.message); } };
  await p.request.post(B + '/api/kayit', { data: { company: 'Bulgu GmbH', email: 'b' + Date.now() + '@ornek.de', password: 'sifre123456' }, headers: H });
  await p.request.put(B + '/api/state', { headers: H, data: { tp_setup_done: true, tp_depots: [{ key: 'KÖLN', code: 'KÖ', addr: 'Industriestr. 1, 50667 Köln', plan: true }] } });
  await p.goto(B + '/uygulama'); await p.waitForTimeout(600);
  await p.fill('#orderText', ['Name\tLand\tPLZ\tOrt\tGewicht', 'Kiosk Mitte\tDeutschland\t50667\tKöln\t100', 'Kiosk Mitte\tDeutschland\t53111\tBonn\t200'].join('\n'));
  await p.click('#loadOrders'); await p.waitForTimeout(500); await p.click('#srcManual');
  const n1 = await p.locator('#custCount').innerText();
  check('E1: numarasız aynı adlı iki müşteri (Köln, Bonn) ayrı kalır', () => assert.strictEqual(n1, '2'));
  await p.click('#manNewBox summary'); await p.fill('#mnName', 'Kiosk Mitte'); await p.fill('#mnPk', '40210'); await p.fill('#mnCity', 'Düsseldorf'); await p.click('#mnSave'); await p.waitForTimeout(200);
  await p.fill('#manQ', 'kiosk mitte'); await p.waitForTimeout(100); const sug = await p.locator('#manSug').innerText();
  check('E1b: aynı adla yeni müşteri eskisinin adresini sessizce ezmez', () => assert.match(sug, /Bonn|Köln/));
  await p.fill('#manQ', 'kiosk'); await p.press('#manQ', 'Enter'); await p.fill('#manKg', '50'); await p.press('#manKg', 'Enter');
  await p.click('#manPlan'); await p.waitForTimeout(400);
  const d0 = await p.inputValue('#date'); const d1 = new Date(new Date(d0 + 'T12:00:00').getTime() + 864e5).toISOString().slice(0, 10);
  await p.fill('#date', d1); await p.dispatchEvent('#date', 'change'); await p.waitForTimeout(300);
  const stops = await p.locator('#stopRows tr').count();
  check('E2: elle modda tarih değişince önceki günün durakları planlamada kalmaz', () => assert.strictEqual(stops, 0));
  await p.fill('#date', d0); await p.dispatchEvent('#date', 'change');
  await p.setViewportSize({ width: 375, height: 800 }); await p.waitForTimeout(200);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('E3: 375 px telefonda yatay taşma yok', () => assert.ok(over <= 0, 'taşma ' + over + ' px'));
  await br.close(); if (fails.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
