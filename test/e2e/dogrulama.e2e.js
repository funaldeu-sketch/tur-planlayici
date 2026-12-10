/* Kayıtta e-posta doğrulaması (sahte Brevo ile) ve tek kullanımlık adres engeli.
   Veritabanı gerekir (DATABASE_URL). Çalıştırma: node test/e2e/dogrulama.e2e.js */
const path = require('path');
const http = require('http');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { chromium } = require('playwright');
const { pool } = require('../../server/db');
const abonelik = require('../../server/abonelik');

const ROOT = path.join(__dirname, '..', '..');
const H = { 'X-Requested-With': 'app', 'content-type': 'application/json' };
async function start(port, env) {
  const app = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, PORT: String(port), ...env } });
  await new Promise((ok, no) => { app.stdout.on('data', d => /çalışıyor/.test(d) && ok()); setTimeout(() => no(new Error('sunucu açılmadı')), 15000); });
  return app;
}
const post = (B, u, body, cookie) => fetch(B + u, { method: 'POST', headers: { ...H, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
const get = (B, u, cookie) => fetch(B + u, { redirect: 'manual', headers: cookie ? { cookie } : {} });
const ck = r => (r.headers.get('set-cookie') || '').split(';')[0];
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const mails = []; let fail = false;
  const mock = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { if (fail) { res.writeHead(403); return res.end('{}'); } mails.push(JSON.parse(b)); res.writeHead(201, { 'content-type': 'application/json' }); res.end('{}'); }); }).listen(3973);
  const yok = await start(3971, { BREVO_API_KEY: '', MAIL_FROM: '', SITE_URL: '' });
  const var_ = await start(3972, { BREVO_API_KEY: 'test', MAIL_FROM: 'Tourenfix <noreply@beispiel.de>', SITE_URL: 'http://localhost:3972', BREVO_URL: 'http://127.0.0.1:3973/v3/smtp/email' });
  const B1 = 'http://localhost:3971', B2 = 'http://localhost:3972';
  const br = await chromium.launch();
  try {
    // 1) tek kullanımlık adres: Almanca ret; alt alan adı da; gmail serbest
    for (const em of ['x' + Date.now() + '@mailinator.com', 'x' + Date.now() + '@mail.mailinator.com']) {
      const r = await post(B1, '/api/kayit', { company: 'Wegwerf GmbH', email: em, password: 'sifre123456', agb: true });
      assert.strictEqual(r.status, 400, em); assert.match((await r.json()).error, /dauerhafte geschäftliche E-Mail-Adresse/);
    }
    // 2) e-posta servisi yok: eskisi gibi hemen açık, deneme başlamış
    const e1 = 'v' + Date.now() + '@ornek.de';
    const r1 = await post(B1, '/api/kayit', { company: 'Ohne Mail GmbH', email: e1, password: 'sifre123456', agb: true });
    assert.strictEqual(r1.status, 200); assert.strictEqual((await r1.json()).verify, false);
    assert.strictEqual((await get(B1, '/api/abonelik', ck(r1))).status, 200);

    // 3) servis var: hesap kilitli, deneme başlamamış, e-postada bağlantı
    const e2 = 'w' + Date.now() + '@ornek.de';
    const r2 = await post(B2, '/api/kayit', { company: 'Mit Mail GmbH', email: e2, password: 'sifre123456', agb: true });
    assert.strictEqual(r2.status, 200); assert.strictEqual((await r2.json()).verify, true);
    const s2 = ck(r2); await wait(300);
    assert.strictEqual(mails.length, 1); const m = mails[0];
    assert.strictEqual(m.to[0].email, e2); assert.match(m.subject, /Bitte bestätigen Sie Ihre E-Mail-Adresse/);
    assert.match(m.textContent, /Testphase \(14 Tage\) beginnt mit der Bestätigung/); assert.match(m.textContent, /\/impressum/);
    const link = (m.textContent.match(/http:\/\/localhost:3972\/e-mail-bestaetigen\?t=\S+/) || [])[0]; assert.ok(link, m.textContent);
    const row = async () => (await pool.query('SELECT u.email_verified_at, c.trial_ends FROM users u JOIN companies c ON c.id=u.company_id WHERE u.email=$1', [e2])).rows[0];
    assert.strictEqual((await row()).trial_ends, null); assert.strictEqual((await row()).email_verified_at, null);
    const ab = await get(B2, '/api/abonelik', s2); assert.strictEqual(ab.status, 403); assert.match((await ab.json()).error, /bestätigen Sie zuerst/);
    assert.strictEqual((await fetch(B2 + '/api/state', { method: 'PUT', headers: { ...H, cookie: s2 }, body: '{}' })).status, 403);
    const pl = await get(B2, '/planer', s2); assert.strictEqual(pl.status, 302); assert.strictEqual(pl.headers.get('location'), '/bestaetigen');
    assert.strictEqual((await get(B2, '/konto', s2)).headers.get('location'), '/bestaetigen');
    // hemen yeniden gönderme: 2 dakika sınırı
    const er = await post(B2, '/api/bestaetigung/erneut', {}, s2); assert.strictEqual(er.status, 429); assert.match((await er.json()).error, /zwei Minuten/);

    // doğrulama sayfası: adres görünür, Türkçe yok
    const ctx = await br.newContext({ locale: 'de-DE' });
    await ctx.addCookies([{ name: 'sid', value: s2.split('=')[1], url: B2 }]);
    const p = await ctx.newPage(); await p.goto(B2 + '/planer'); await p.waitForURL(/\/bestaetigen/);
    await p.waitForFunction(() => document.getElementById('mail').textContent.includes('@'));
    const txt = await p.locator('main').innerText();
    assert.match(txt, new RegExp(e2.replace('.', '\\.'))); assert.match(txt, /Link erneut senden/); assert.ok(!/[çğışİŞ]/.test(txt), txt);

    // 4) bağlantı: oturumsuz açılınca doğrular, giriş sayfasına; deneme şimdi başlar; ikinci kez geçersiz
    const v = await get(B2, link.replace('http://localhost:3972', ''));
    assert.strictEqual(v.status, 302); assert.strictEqual(v.headers.get('location'), '/anmelden?bestaetigt=1');
    const rw = await row(); assert.ok(rw.email_verified_at);
    const left = new Date(rw.trial_ends) - Date.now(); assert.ok(left > 13.9 * 864e5 && left < 14.1 * 864e5, 'deneme 14 gün');
    // aynı bağlantı tekrar (e-posta tarayıcısı önce açtıysa): yine "doğrulandı"; oturum açıkken planlayıcıya
    assert.strictEqual((await get(B2, link.replace('http://localhost:3972', ''))).headers.get('location'), '/anmelden?bestaetigt=1');
    assert.strictEqual((await get(B2, link.replace('http://localhost:3972', ''), s2)).headers.get('location'), '/planer');
    assert.strictEqual((await get(B2, '/e-mail-bestaetigen?t=falsch')).headers.get('location'), '/bestaetigen?ungueltig=1');
    assert.strictEqual((await get(B2, '/api/abonelik', s2)).status, 200);
    await p.goto(B2 + '/bestaetigen'); await p.waitForURL(/\/planer/);
    // bildirim oturumsuz giriş sayfasında
    const g2 = await (await br.newContext()).newPage(); await g2.goto(B2 + '/anmelden?bestaetigt=1');
    assert.ok(await g2.locator('#bestaetigt').isVisible()); assert.ok(!/[çğışİŞ]/.test(await g2.locator('#bestaetigt').innerText()));
    await g2.goto(B2 + '/bestaetigen?ungueltig=1'); await g2.waitForTimeout(300);
    assert.ok(await g2.locator('#ungueltig').isVisible()); assert.ok(await g2.locator('#ohneKonto').isVisible());

    // 4b) gönderim hatası (ör. Brevo 403): anlaşılır Almanca mesaj, hak düşülmez, sonra tekrar denenebilir
    fail = true; const n0 = mails.length;
    const e4 = 'f' + Date.now() + '@ornek.de';
    const r4 = await post(B2, '/api/kayit', { company: 'Fehler GmbH', email: e4, password: 'sifre123456', agb: true });
    assert.strictEqual(r4.status, 200); const s4 = ck(r4); await wait(300);
    const f4 = await post(B2, '/api/bestaetigung/erneut', {}, s4); assert.strictEqual(f4.status, 502);
    const fe = (await f4.json()).error; assert.match(fe, /E-Mail konnte gerade nicht gesendet werden/); assert.ok(!/[çğışİŞ]|Serverfehler/.test(fe), fe);
    assert.strictEqual((await pool.query('SELECT count(*)::int n FROM email_verifications v JOIN users u ON u.id=v.user_id WHERE u.email=$1', [e4])).rows[0].n, 0);
    fail = false;
    const o4 = await post(B2, '/api/bestaetigung/erneut', {}, s4); assert.strictEqual(o4.status, 200);
    await wait(200); assert.strictEqual(mails.length, n0 + 1); assert.strictEqual(mails[n0].to[0].email, e4);

    // 5) temizlik: 7 günden eski doğrulanmamış hesap silinir, doğrulanmış kalır
    const e3 = 'z' + Date.now() + '@ornek.de';
    assert.strictEqual((await post(B2, '/api/kayit', { company: 'Alt GmbH', email: e3, password: 'sifre123456', agb: true })).status, 200);
    const cid = async em => ((await pool.query('SELECT company_id FROM users WHERE email=$1', [em])).rows[0] || {}).company_id;
    const c3 = await cid(e3), c2 = await cid(e2);
    await pool.query("UPDATE companies SET created_at = now() - interval '6 days' WHERE id = ANY($1)", [[c3, c2]]);
    await abonelik.cleanup(); assert.ok(await cid(e3), '6 gün: kalmalı');
    await pool.query("UPDATE companies SET created_at = now() - interval '8 days' WHERE id = ANY($1)", [[c3, c2]]);
    await abonelik.cleanup(); assert.ok(!(await cid(e3)), '8 gün: silinmeli'); assert.ok(await cid(e2), 'doğrulanmış kalmalı');
    console.log('DOGRULAMA E2E: tamam');
  } finally { await br.close(); yok.kill(); var_.kill(); mock.close(); await pool.end(); }
})().catch(e => { console.error(e); process.exit(1); });
