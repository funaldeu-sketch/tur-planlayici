/* Şifre: sunucudan sıfırlama betiği, Konto'da değiştirme, "Passwort vergessen" (e-posta servisi yokken ve sahte Brevo ile).
   Veritabanı gerekir (DATABASE_URL). Çalıştırma: node test/e2e/sifre.e2e.js */
const path = require('path');
const http = require('http');
const assert = require('node:assert');
const { spawn, execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const H = { 'X-Requested-With': 'app', 'content-type': 'application/json' };
async function start(port, env) {
  const app = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, PORT: String(port), ...env } });
  await new Promise((ok, no) => { app.stdout.on('data', d => /çalışıyor/.test(d) && ok()); setTimeout(() => no(new Error('sunucu açılmadı')), 15000); });
  return app;
}
const post = (B, u, body, cookie) => fetch(B + u, { method: 'POST', headers: { ...H, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
const ck = r => (r.headers.get('set-cookie') || '').split(';')[0];

(async () => {
  const mails = [];
  const mock = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { mails.push({ key: req.headers['api-key'], body: JSON.parse(b) }); setTimeout(() => { res.writeHead(201, { 'content-type': 'application/json' }); res.end('{"messageId":"x"}'); }, 300); }); }).listen(3963);
  const yok = await start(3961, { BREVO_API_KEY: '', MAIL_FROM: '', SITE_URL: '' });
  const var_ = await start(3962, { BREVO_API_KEY: 'test-anahtar', MAIL_FROM: 'Tourenfix <noreply@beispiel.de>', SITE_URL: 'https://beispiel.de', BREVO_URL: 'http://127.0.0.1:3963/v3/smtp/email' });
  const B1 = 'http://localhost:3961', B2 = 'http://localhost:3962';
  const br = await chromium.launch();
  try {
    const email = 'pw' + Date.now() + '@ornek.de', pw1 = 'erstes-pass-123';
    assert.strictEqual((await post(B1, '/api/kayit', { company: 'Pw GmbH', email, password: pw1, agb: true })).status, 200);

    // 1) sunucu betiği: geçici şifre, eski şifre ve oturumlar geçersiz
    const s1 = ck(await post(B1, '/api/giris', { email, password: pw1 }));
    const out = execFileSync(process.execPath, ['scripts/sifre-sifirla.js', email.toUpperCase()], { cwd: ROOT, env: process.env }).toString();
    const tmp = (out.match(/geçici şifre: (\S+)/) || [])[1]; assert.ok(tmp && tmp.length >= 12, out);
    assert.strictEqual((await fetch(B1 + '/api/abonelik', { headers: { cookie: s1 } })).status, 401, 'eski oturum kapanmalı');
    assert.strictEqual((await post(B1, '/api/giris', { email, password: pw1 })).status, 401);
    const r1 = await post(B1, '/api/giris', { email, password: tmp }); assert.strictEqual(r1.status, 200);

    // 2) Konto'da değiştirme
    const s2 = ck(r1);
    assert.strictEqual((await post(B1, '/api/passwort-aendern', { current: 'falsch-1234567', password: 'zweites-pass-123' }, s2)).status, 401);
    assert.strictEqual((await post(B1, '/api/passwort-aendern', { current: tmp, password: 'kurz' }, s2)).status, 400);
    assert.strictEqual((await fetch(B1 + '/api/passwort-aendern', { method: 'POST', headers: { 'content-type': 'application/json', cookie: s2 }, body: '{}' })).status, 403, 'X-Requested-With olmadan reddedilmeli');
    const ch = await post(B1, '/api/passwort-aendern', { current: tmp, password: 'zweites-pass-123' }, s2);
    assert.strictEqual(ch.status, 200);
    assert.strictEqual((await fetch(B1 + '/api/abonelik', { headers: { cookie: s2 } })).status, 401, 'diğer oturumlar kapanmalı');
    assert.strictEqual((await fetch(B1 + '/api/abonelik', { headers: { cookie: ck(ch) } })).status, 200, 'bu cihaz açık kalmalı');

    // 3) e-posta servisi yok: dürüst Almanca mesaj, sayfa ve bağlantı
    const p = await (await br.newContext({ locale: 'tr-TR' })).newPage();
    await p.goto(B1 + '/anmelden'); await p.click('text=Passwort vergessen?'); await p.waitForURL(/passwort-vergessen/);
    await p.fill('#email', email); await p.click('button[type=submit]'); await p.waitForTimeout(400);
    const e1 = await p.locator('.err').innerText();
    assert.match(e1, /noch nicht verfügbar/); assert.ok(!/[çğışİŞ]/.test(e1));
    assert.ok(await p.locator('.ok').isHidden());

    // 4) servis var: aynı yanıt (hesap olsun olmasın), e-postada tek kullanımlık bağlantı
    const yokHesap = await post(B2, '/api/passwort-vergessen', { email: 'kimse' + Date.now() + '@ornek.de' });
    assert.strictEqual(yokHesap.status, 200); await new Promise(r => setTimeout(r, 300)); assert.strictEqual(mails.length, 0, 'olmayan hesaba e-posta gitmemeli');
    // Konto'da değiştirme bekleyen bağlantıyı geçersiz kılar; yanıt e-postayı beklemez (süreden hesap anlaşılmaz)
    { const t = Date.now(); await post(B2, '/api/passwort-vergessen', { email }); assert.ok(Date.now() - t < 200, 'yanıt e-postayı beklememeli: ' + (Date.now() - t) + ' ms'); await new Promise(r => setTimeout(r, 400)); const t0 = new URL((mails.pop().body.textContent.match(/https:\/\/\S+/) || [])[0]).searchParams.get('t');
      const sg = ck(await post(B2, '/api/giris', { email, password: 'zweites-pass-123' }));
      assert.strictEqual((await post(B2, '/api/passwort-aendern', { current: 'zweites-pass-123', password: 'zweites-pass-456' }, sg)).status, 200);
      assert.strictEqual((await post(B2, '/api/passwort-neu', { token: t0, password: 'boese-pass-1234' })).status, 400, 'eski bağlantı geçersiz olmalı');
      assert.strictEqual((await post(B2, '/api/passwort-aendern', { current: 'zweites-pass-456', password: 'zweites-pass-123' }, ck(await post(B2, '/api/giris', { email, password: 'zweites-pass-456' })))).status, 200); }
    await p.goto(B2 + '/passwort-vergessen'); await p.fill('#email', email); await p.click('button[type=submit]'); await p.waitForTimeout(600);
    assert.ok(await p.locator('.ok').isVisible()); assert.strictEqual(mails.length, 1);
    const m = mails[0]; assert.strictEqual(m.key, 'test-anahtar'); assert.strictEqual(m.body.to[0].email, email);
    assert.strictEqual(m.body.sender.email, 'noreply@beispiel.de'); assert.ok(!/[çğışİŞ]/.test(m.body.subject + m.body.textContent), 'e-posta Almanca olmalı');
    const link = (m.body.textContent.match(/https:\/\/beispiel\.de(\/passwort-neu\?t=\S+)/) || [])[1]; assert.ok(link, m.body.textContent);
    await p.goto(B2 + link); await p.fill('#password', 'drittes-pass-123'); await p.fill('#password2', 'anderes-pass-123'); await p.click('button[type=submit]'); await p.waitForTimeout(300);
    assert.match(await p.locator('.err').innerText(), /stimmen nicht überein/);
    await p.fill('#password2', 'drittes-pass-123'); await p.click('button[type=submit]'); await p.waitForURL(/\/planer/);
    assert.strictEqual((await post(B2, '/api/giris', { email, password: 'zweites-pass-123' })).status, 401);
    assert.strictEqual((await post(B2, '/api/giris', { email, password: 'drittes-pass-123' })).status, 200);
    // aynı bağlantı ikinci kez çalışmaz; uydurma bağlantı da
    const tok = new URL('https://x' + link).searchParams.get('t');
    const again = await post(B2, '/api/passwort-neu', { token: tok, password: 'viertes-pass-123' });
    assert.strictEqual(again.status, 400); assert.match((await again.json()).error, /ungültig oder abgelaufen/);
    assert.strictEqual((await post(B2, '/api/passwort-neu', { token: 'uydurma', password: 'viertes-pass-123' })).status, 400);

    // 5) Konto sayfasında form, giriş sayfasında bağlantı; Türkçe iz yok
    for (const u of ['/passwort-vergessen', '/passwort-neu?t=x']) {
      const t = await (await fetch(B1 + u)).text(); assert.ok(!/[çğışİŞ]/.test(t.replace(/<script[\s\S]*?<\/script>/g, '')), u);
    }
    const kp = await p.context().newPage(); await kp.goto(B2 + '/konto'); assert.ok(await kp.locator('form[data-api="/api/passwort-aendern"]').isVisible());
    console.log('SIFRE E2E: tamam');
  } finally { await br.close(); yok.kill(); var_.kill(); mock.close(); }
})().catch(e => { console.error(e); process.exit(1); });
