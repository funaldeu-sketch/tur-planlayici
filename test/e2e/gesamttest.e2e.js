/* Gesamttest 8. Dezember bulguları: CSV (Excel/Windows-1252) umlaut, sekme başlığı, Land sütunu yokken uyarı yok,
   tarih değişince günün siparişleri kalır, CSP başlığı, aynı anda kayıtta 409. Sunucu açıkken: node test/e2e/gesamttest.e2e.js */
const { chromium } = require('playwright');
const assert = require('node:assert');
const B = process.env.BASE_URL || 'http://localhost:3000'; const H = { 'X-Requested-With': 'app' };
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ locale: 'de-DE' }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) errs.push(m.text()); });
  try {
    // aynı e-posta ile aynı anda iki kayıt: biri 200, diğeri 409 (500 değil)
    const em2 = 'g' + Date.now() + 'x@ornek.de', body = { company: 'Doppel GmbH', email: em2, password: 'sifre123456', agb: true };
    const rs = await Promise.all([0, 1].map(() => p.request.post(B + '/api/kayit', { data: body, headers: H })));
    assert.deepStrictEqual(rs.map(r => r.status()).sort(), [200, 409], 'eşzamanlı kayıt');

    const email = 'g' + Date.now() + '@ornek.de';
    const r = await p.request.post(B + '/api/kayit', { data: { company: 'Gesamt GmbH', email, password: 'sifre123456', agb: true }, headers: H });
    assert.strictEqual(r.status(), 200);
    await p.request.put(B + '/api/state', { headers: H, data: { tp_setup_done: true, tp_depots: [{ key: 'KÖLN', code: 'KÖ', addr: 'Industriestr. 1, 50667 Köln', plan: true }] } });
    const resp = await p.goto(B + '/planer'); await p.waitForTimeout(600);
    const csp = resp.headers()['content-security-policy'] || '';
    assert.match(csp, /default-src 'self'/); assert.match(csp, /frame-ancestors 'none'/);
    assert.strictEqual(await p.title(), 'Tourenfix', 'sekme başlığı');

    // Excel'in "CSV (Trennzeichen-getrennt)" çıktısı: Windows-1252, ülke sütunu yok
    const csv = ['Kunde;Name;PLZ;Ort;Gewicht', '101;Bäckerei Müller;50667;Köln;120', '102;Getränke Weiß;53111;Bonn;80'].join('\r\n');
    await p.setInputFiles('#fileIn', { name: 'auftraege.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'latin1') });
    await p.waitForTimeout(800);
    const stopTxt = () => p.locator('#stopRows').evaluate(t => t.innerText + ' ' + [...t.querySelectorAll('input,[title]')].map(e => e.value || e.title).join(' '));
    const rows = await stopTxt() + ' ' + await p.inputValue('#orderText');
    assert.match(rows, /Bäckerei Müller/); assert.match(rows, /Getränke Weiß/); assert.doesNotMatch(rows, /�/);
    const chk = await p.locator('#checkBox').isVisible() ? await p.locator('#checkBox').innerText() : '';
    assert.doesNotMatch(chk, /Land fehlt/, 'Land sütunu yokken uyarı');

    // başka güne geçip geri dönünce siparişler duruyor
    const d0 = await p.inputValue('#date');
    assert.strictEqual(d0, await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); if (d.getDay() === 0) d.setDate(d.getDate() + 1); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }), 'yerel tarih: varsayılan yarın, pazar atlanır');
    const d1 = new Date(new Date(d0 + 'T12:00:00Z').getTime() + 864e5).toISOString().slice(0, 10);
    await p.fill('#date', d1); await p.dispatchEvent('#date', 'change'); await p.waitForTimeout(300);
    await p.fill('#date', d0); await p.dispatchEvent('#date', 'change'); await p.waitForTimeout(300);
    assert.match(await stopTxt(), /Bäckerei Müller/, 'tarih değişince siparişler'); assert.strictEqual(await p.locator('#stopRows tr').count(), 2);
    assert.deepStrictEqual(errs, [], 'sayfa/CSP hatası');
    console.log('GESAMTTEST E2E: tamam');
  } finally { await br.close(); }
})().catch(e => { console.error(e); process.exit(1); });
