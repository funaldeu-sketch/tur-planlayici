/* Hanware bağlantısı: sahte Hanware sunucusuyla uçtan uca.
   Kurulum formu, yanlış şifre, şifrenin şifreli saklanması, belgelerin sayfa sayfa alınıp durak listesine dönmesi,
   token'ın yeniden kullanılması, iç ağ adresinin engellenmesi. Veritabanı gerekir (DATABASE_URL).
   Çalıştırma: node test/e2e/hanware.e2e.js */
const http = require('http');
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { chromium } = require('playwright');
const { Pool } = require('pg');

const ROOT = path.join(__dirname, '..', '..');
const HW = 3941, APP = 3942, APP2 = 3943, B = `http://localhost:${APP}`;
const USER = 'WebAPIUser', PASS = 'Gizli-Sifre-12345!';
const N = 105; // 2 sayfa (pageSize 100)
const seen = { logins: 0, filters: [], auth: [] };
const belege = Array.from({ length: N }, (_, i) => ({ id: 3000 + i, belegnummer: String(300000 + i), kundennummer: String(10000 + (i % 100)),
  name1: i % 100 === 7 ? 'Plaka Kiosk' : `Markt ${i % 100}`, strasse: `Hohe Str. ${i % 100 + 1}`, plz: i % 2 ? '53111' : '50667', ort: i % 2 ? 'Bonn' : 'Köln', land: 'Deutschland',
  tour: i % 2 ? 'Tur 3' : 'KÖLN 1', gewicht: 10 + i, lieferdatum: '2026-12-03T00:00:00', positionen: [{ id: 1 }] }));
const mock = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); res.setHeader('content-type', 'application/json');
  let body = ''; req.on('data', c => body += c); req.on('end', () => {
    if (req.method === 'POST' && u.pathname === '/HanwareBusinessApi/api/v1/auth/login') {
      const b = JSON.parse(body || '{}'); seen.logins++;
      if (b.benutzername !== USER || b.passwort !== PASS) { res.statusCode = 401; return res.end(JSON.stringify({ fehler: { code: 'UNAUTHORIZED', nachricht: 'Ungültige Zugangsdaten' } })); }
      return res.end(JSON.stringify({ token: 'tok' + seen.logins, ablaufZeit: new Date(Date.now() + 3600e3).toISOString(), tokenTyp: 'Bearer' }));
    }
    if (req.method === 'GET' && u.pathname === '/HanwareBusinessApi/api/v1/lieferscheine') {
      seen.auth.push(req.headers.authorization); seen.filters.push(u.searchParams.get('filter'));
      if (!/^Bearer tok\d+$/.test(req.headers.authorization || '')) { res.statusCode = 401; return res.end('{}'); }
      const page = +u.searchParams.get('page'), size = +u.searchParams.get('pageSize');
      return res.end(JSON.stringify({ daten: belege.slice((page - 1) * size, page * size), paginierung: { seite: page, proSeite: size, gesamtAnzahl: N, gesamtSeiten: Math.ceil(N / size) } }));
    }
    res.statusCode = 404; res.end(JSON.stringify({ fehler: { nachricht: 'nicht gefunden' } }));
  });
});
const start = (port, env) => new Promise((ok, no) => {
  const p = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, PORT: String(port), ...env } });
  p.stdout.on('data', d => /çalışıyor/.test(d) && ok(p)); setTimeout(() => no(new Error('sunucu açılmadı')), 15000);
});

(async () => {
  await new Promise(r => mock.listen(HW, r));
  const app = await start(APP, { HANWARE_HTTP_IZIN: '1', HANWARE_LOKAL_IZIN: '1' });
  const app2 = await start(APP2, { HANWARE_HTTP_IZIN: '1' });
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  const br = await chromium.launch();
  try {
    const p = await br.newPage({ viewport: { width: 1280, height: 900 } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    const H = { 'X-Requested-With': 'app' };
    const email = 'hw' + Date.now() + '@ornek.de';
    assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Hanware Test GmbH', email, password: 'sifre123456' }, headers: H })).status(), 200);
    await p.request.put(B + '/api/state', { headers: H, data: { tp_setup_done: true,
      tp_depots: [{ key: 'KÖLN', code: 'KÖ', addr: 'Industriestr. 1, 50667 Köln', plan: true }],
      tp_fleet3: [{ depo: 'KÖLN', plate: 'K AB 1', cap: 7500, drivers: ['AHMET'], on: true }] } });
    await p.goto(B + '/uygulama'); await p.waitForTimeout(600);
    await p.click('#srcHanware'); await p.waitForTimeout(300);
    assert.ok(await p.isVisible('#hwForm'), 'kurulum formu görünmeli');
    // yanlış şifre: kaydedilmez
    await p.fill('#hwUrl', `http://localhost:${HW}/HanwareBusinessApi/`); await p.fill('#hwUser', USER); await p.fill('#hwPass', 'yanlis');
    await p.click('#hwSave'); await p.waitForTimeout(500);
    assert.match(await p.locator('#hwErr').innerText(), /hatalı/);
    assert.strictEqual((await p.request.get(B + '/api/hanware')).status(), 200);
    assert.strictEqual((await (await p.request.get(B + '/api/hanware')).json()).configured, false);
    // doğru şifre
    await p.fill('#hwPass', PASS); await p.click('#hwSave'); await p.waitForTimeout(500);
    assert.ok(await p.isVisible('#hwOn'), 'bağlı görünüm');
    assert.match(await p.locator('#hwInfo').innerText(), /localhost:3941\/HanwareBusinessApi \(WebAPIUser\)/);
    // şifre ne API yanıtında ne veritabanında düz metin
    const cfgTxt = await (await p.request.get(B + '/api/hanware')).text();
    assert.ok(!cfgTxt.includes(PASS) && /"hasSecret":true/.test(cfgTxt), cfgTxt);
    const row = (await db.query("SELECT h.secret_enc FROM hanware_config h JOIN users u ON u.company_id=h.company_id WHERE u.email=$1", [email])).rows[0];
    assert.ok(row && row.secret_enc.startsWith('v1:') && !row.secret_enc.includes(PASS));
    // dışa aktarma da şifreyi içermez
    assert.ok(!(await (await p.request.get(B + '/api/disa-aktar')).text()).includes(PASS));
    // belgeleri al
    await p.fill('#date', '2026-12-03'); await p.dispatchEvent('#date', 'change');
    const before = seen.logins;
    await p.click('#hwFetch'); await p.waitForTimeout(1500);
    const n1 = await p.locator('#stopRows tr').count();
    assert.strictEqual(n1, 100, 'aynı müşterinin belgeleri birleşir: 100 durak, görünen ' + n1);
    assert.deepStrictEqual(seen.filters.slice(-2), ['Lieferdatum>=2026-12-03 AND Lieferdatum<2026-12-04', 'Lieferdatum>=2026-12-03 AND Lieferdatum<2026-12-04'], 'iki sayfa, doğru filtre');
    const stopsTxt = await p.locator('#stopRows').innerText();
    assert.ok(stopsTxt.includes('Plaka Kiosk') && stopsTxt.includes('Tur 3'));
    // ikinci kez: token yeniden kullanılır
    await p.click('#hwFetch'); await p.waitForTimeout(1200);
    assert.strictEqual(seen.logins - before, 1, 'tek giriş, token yeniden kullanılmalı');
    // dosya sekmesi ayrı tablo tutar; geri dönünce Hanware okunmuş haliyle değil, yeniden alınmayı bekler ama tablo durur
    await p.click('#srcFile'); await p.waitForTimeout(200);
    assert.strictEqual(await p.locator('#stopRows tr').count(), 0);
    await p.click('#srcHanware'); await p.click('#loadOrders').catch(() => {});
    // ayar düzenleme: şifre boş bırakılırsa eskisi kalır
    await p.click('#hwEdit'); await p.selectOption('#hwKind', 'lieferscheine'); await p.click('#hwSave'); await p.waitForTimeout(500);
    assert.ok(await p.isVisible('#hwOn'), 'boş şifreyle kaydedilebilmeli: ' + await p.locator('#hwErr').innerText());
    // iç ağ adresi engellenir (HANWARE_LOKAL_IZIN olmadan)
    const p2 = await br.newPage(); const B2 = `http://localhost:${APP2}`;
    await p2.request.post(B2 + '/api/kayit', { data: { company: 'Ikinci Firma GmbH', email: 'hw2' + Date.now() + '@ornek.de', password: 'sifre123456' }, headers: H });
    const r2 = await p2.request.put(B2 + '/api/hanware', { headers: H, data: { baseUrl: `http://localhost:${HW}/HanwareBusinessApi`, username: USER, password: PASS } });
    assert.strictEqual(r2.status(), 400); assert.match((await r2.json()).error, /iç ağ/);
    const r3 = await p2.request.put(B2 + '/api/hanware', { headers: H, data: { baseUrl: 'ftp://x', username: USER, password: PASS } });
    assert.strictEqual(r3.status(), 400);
    // X-Requested-With olmadan reddedilir
    assert.strictEqual((await p2.request.put(B2 + '/api/hanware', { data: { baseUrl: 'https://x.de', username: 'a', password: 'b' } })).status(), 403);
    // bağlantıyı kaldır
    p.once('dialog', d => d.accept());
    await p.click('#hwEdit'); await p.click('#hwRemove'); await p.waitForTimeout(400);
    assert.strictEqual((await (await p.request.get(B + '/api/hanware')).json()).configured, false);
    assert.deepStrictEqual(errs, []);
    console.log('HANWARE E2E: tamam');
  } finally { await br.close(); app.kill(); app2.kill(); mock.close(); await db.end(); }
})().catch(e => { console.error(e); process.exit(1); });
