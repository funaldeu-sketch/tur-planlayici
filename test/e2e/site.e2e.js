/* Tanıtım sitesi: / (Almanca), /tr (Türkçe), ürün adı ortam değişkeninden, iletişim düğmesi yalnız e-posta varsa.
   Veritabanı gerekir (DATABASE_URL). Çalıştırma: node test/e2e/site.e2e.js */
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const GIZLI = new RegExp(Buffer.from('dHVuYQ==', 'base64').toString(), 'i'); // korunan firma adı düz yazılmaz
const ROOT = path.join(__dirname, '..', '..');
async function start(port, env) {
  const app = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, PORT: String(port), ...env } });
  await new Promise((ok, no) => { app.stdout.on('data', d => /çalışıyor/.test(d) && ok()); setTimeout(() => no(new Error('sunucu açılmadı')), 15000); });
  return app;
}

(async () => {
  const a1 = await start(3951, { MARKA_ADI: 'Test<Marke>', YASAL_EMAIL: '' });
  const a2 = await start(3952, { MARKA_ADI: '', YASAL_EMAIL: 'info@beispiel.de' });
  const browser = await chromium.launch();
  try {
    const B1 = 'http://localhost:3951', B2 = 'http://localhost:3952';
    // 1. sayfalar açılır, yer tutucu kalmaz, marka adı kaçışlı
    for (const u of ['/', '/tr']) {
      const r = await fetch(B1 + u); assert.strictEqual(r.status, 200);
      const h = await r.text();
      assert.ok(!/\{\{[A-Z_]+\}\}/.test(h), u + ': yer tutucu kaldı');
      assert.ok(h.includes('Test&lt;Marke&gt;') && !h.includes('Test<Marke>'), u + ': marka adı kaçışlı olmalı');
      assert.ok(!/mailto:/.test(h), u + ': e-posta yokken iletişim düğmesi görünmemeli');
      assert.ok(!GIZLI.test(h), u + ': firma adı geçmemeli');
    }
    assert.match(await (await fetch(B1 + '/')).text(), /<html lang="de">/);
    assert.match(await (await fetch(B1 + '/tr')).text(), /<html lang="tr">/);
    // 2. varsayılan ad ve iletişim düğmesi
    const h2 = await (await fetch(B2 + '/')).text();
    assert.ok(h2.includes('Tourenplaner'));
    assert.ok(h2.includes('href="mailto:info@beispiel.de?subject=Pilotphase%20Tourenplaner"'));
    // 3. şablon dosyaları doğrudan sunulmaz, stil sunulur, robots
    assert.strictEqual((await fetch(B1 + '/site/de.html')).status, 404);
    assert.strictEqual((await fetch(B1 + '/site/site.css')).status, 200);
    assert.match(await (await fetch(B1 + '/robots.txt')).text(), /Disallow: \/uygulama/);
    // 4. giriş yapmış kullanıcı uygulamaya yönlenir
    const r = await fetch(B1 + '/api/kayit', { method: 'POST', headers: { 'X-Requested-With': 'app', 'content-type': 'application/json' },
      body: JSON.stringify({ company: 'Site Test GmbH', email: 'site' + Date.now() + '@ornek.de', password: 'sifre123456' }) });
    assert.strictEqual(r.status, 200);
    const cookie = r.headers.get('set-cookie').split(';')[0];
    for (const u of ['/', '/tr']) {
      const x = await fetch(B1 + u, { headers: { cookie }, redirect: 'manual' });
      assert.strictEqual(x.status, 302); assert.strictEqual(x.headers.get('location'), '/uygulama');
    }
    // 5. bağlantılar çalışır, telefon genişliğinde yatay kaydırma yok
    for (const u of ['/', '/tr']) {
      const p = await browser.newPage({ viewport: { width: 360, height: 740 } });
      const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('response', x => x.status() >= 400 && errs.push(x.status() + ' ' + x.url()));
      await p.goto(B1 + u);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), u + ': yatay kaydırma');
      assert.deepStrictEqual(errs, []);
      const links = await p.$$eval('a[href^="/"]', as => [...new Set(as.map(a => a.getAttribute('href')))]);
      for (const l of links) assert.strictEqual((await fetch(B1 + l)).status, 200, u + ' → ' + l);
      await p.close();
    }
    // 6. giriş ve kayıt sayfasından ana sayfaya bağlantı
    for (const u of ['/giris', '/kayit']) assert.ok((await (await fetch(B1 + u)).text()).includes('<a href="/">'), u);
    console.log('site e2e: tamam');
  } finally { await browser.close(); a1.kill(); a2.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
