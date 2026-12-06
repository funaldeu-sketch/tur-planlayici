/* Tanıtım sitesi: / (Almanca; /tr kaldırıldı), ürün adı ortam değişkeninden, iletişim düğmesi yalnız e-posta varsa.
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
    for (const u of ['/']) {
      const r = await fetch(B1 + u); assert.strictEqual(r.status, 200);
      const h = await r.text();
      assert.ok(!/\{\{[A-Z_]+\}\}/.test(h), u + ': yer tutucu kaldı');
      assert.ok(h.includes('Test&lt;Marke&gt;') && !h.includes('Test<Marke>'), u + ': marka adı kaçışlı olmalı');
      assert.ok(!/mailto:/.test(h), u + ': e-posta yokken iletişim düğmesi görünmemeli');
      assert.ok(!GIZLI.test(h), u + ': firma adı geçmemeli');
    }
    assert.match(await (await fetch(B1 + '/')).text(), /<html lang="de">/);
    // Türkçe sayfa kaldırıldı: /tr ana sayfaya yönlenir
    const tr = await fetch(B1 + '/tr', { redirect: 'manual' });
    assert.strictEqual(tr.status, 301); assert.strictEqual(tr.headers.get('location'), '/');
    assert.strictEqual((await fetch(B1 + '/site/site.js')).status, 200);
    // 2. varsayılan ad ve iletişim düğmesi
    const h2 = await (await fetch(B2 + '/')).text();
    assert.ok(h2.includes('Tourenfix'));
    assert.ok(h2.includes('href="mailto:info@beispiel.de?subject=Pilotphase%20Tourenfix"'));
    // 3. şablon dosyaları doğrudan sunulmaz, stil sunulur, robots
    assert.strictEqual((await fetch(B1 + '/site/de.html')).status, 404);
    assert.strictEqual((await fetch(B1 + '/site/site.css')).status, 200);
    assert.match(await (await fetch(B1 + '/robots.txt')).text(), /Disallow: \/uygulama/);
    // 4. giriş yapmış kullanıcı uygulamaya yönlenir
    const r = await fetch(B1 + '/api/kayit', { method: 'POST', headers: { 'X-Requested-With': 'app', 'content-type': 'application/json' },
      body: JSON.stringify({ company: 'Site Test GmbH', email: 'site' + Date.now() + '@ornek.de', password: 'sifre123456', agb: true }) });
    assert.strictEqual(r.status, 200);
    const cookie = r.headers.get('set-cookie').split(';')[0];
    for (const u of ['/']) {
      const x = await fetch(B1 + u, { headers: { cookie }, redirect: 'manual' });
      assert.strictEqual(x.status, 302); assert.strictEqual(x.headers.get('location'), '/planer');
    }
    // 5. bağlantılar çalışır, telefon genişliğinde yatay kaydırma yok
    for (const u of ['/']) {
      const p = await browser.newPage({ viewport: { width: 360, height: 740 } });
      const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('response', x => x.status() >= 400 && errs.push(x.status() + ' ' + x.url()));
      await p.goto(B1 + u);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), u + ': yatay kaydırma');
      assert.deepStrictEqual(errs, []);
      const links = await p.$$eval('a[href^="/"]', as => [...new Set(as.map(a => a.getAttribute('href')))]);
      for (const l of links) assert.strictEqual((await fetch(B1 + l)).status, 200, u + ' → ' + l);
      await p.close();
    }
    // 5b. hareketli öğeler: kaydırınca her bölüm görünür olur, adım sekmeleri tıklanır ve klavyeyle gezilir, harita tamamlanır
    {
      const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.goto(B1 + '/');
      const H = await p.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < H; y += 500) { await p.mouse.wheel(0, 500); await p.waitForTimeout(80); }
      await p.waitForTimeout(900);
      assert.strictEqual(await p.$$eval('.reveal:not(.in)', e => e.length), 0, 'görünmeyen bölüm kaldı');
      await p.click('#tab3');
      assert.ok(await p.isVisible('#pane3')); assert.ok(!(await p.isVisible('#pane1')));
      await p.keyboard.press('ArrowDown');
      assert.ok(await p.isVisible('#pane1'), 'ok tuşuyla sonraki adım (başa döner)');
      assert.strictEqual(await p.getAttribute('#tab1', 'aria-selected'), 'true');
      await p.keyboard.press('End'); assert.ok(await p.isVisible('#pane3'), 'End');
      await p.keyboard.press('Home'); assert.ok(await p.isVisible('#pane1'), 'Home');
      assert.strictEqual(await p.getAttribute('#pane1', 'tabindex'), '0');
      // odak sekmedeyken ve durdurma düğmesiyle kendiliğinden ilerlemez
      assert.ok(await p.$('[data-stepper].paused'), 'odaklanınca durmalı');
      await p.click('[data-play]'); await p.mouse.move(5, 5); await p.locator('body').focus().catch(() => {});
      await p.evaluate(() => document.activeElement && document.activeElement.blur());
      await p.waitForTimeout(5800);
      assert.ok(await p.isVisible('#pane1'), 'durdurulunca adım değişmemeli');
      assert.match(await p.textContent('[data-play]'), /starten/);
      await p.waitForSelector('#karte.done', { timeout: 6000 });
      assert.deepStrictEqual(errs, []);
      await p.close();
      // hareket azaltma tercihinde her şey hemen görünür
      const q = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
      await q.goto(B1 + '/');
      assert.strictEqual(await q.$$eval('.reveal:not(.in)', e => e.length), 0);
      assert.ok(await q.$('#karte.done'));
      await q.close();
      // JavaScript kapalıyken içerik gizli kalmaz, üç örnek ekran da görünür
      const ctx = await browser.newContext({ javaScriptEnabled: false }); const n = await ctx.newPage();
      await n.goto(B1 + '/');
      assert.ok(await n.isVisible('text=Aufträge einlesen'));
      for (const id of ['#pane1', '#pane2', '#pane3']) assert.ok(await n.isVisible(id), 'JS kapalı: ' + id);
      await ctx.close();
      // site.js yüklenemezse de sayfa okunur kalır
      const b = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await b.route('**/site/site.js', r => r.abort());
      await b.goto(B1 + '/'); await b.waitForTimeout(1200);
      const hidden = await b.$$eval('h1,h2,h3,p,li', els => els.filter(e => { let x = e; while (x && x !== document.body) { if (+getComputedStyle(x).opacity === 0) return true; x = x.parentElement; } return false; }).length);
      assert.strictEqual(hidden, 0, 'site.js olmadan görünmeyen öğe');
      await b.close();
    }
    // 7. ERP adı sitede geçmez; rota çizgisi ve araç kaydırınca ilerler
    { const html = await (await fetch(B1 + '/')).text();
      assert.ok(!/hanware/i.test(html), 'sitede Hanware yazmamalı');
      for (const w of [1280, 360]) {
        const r = await browser.newPage({ viewport: { width: w, height: 800 } }); const errs = []; r.on('pageerror', e => errs.push(e.message));
        await r.goto(B1 + '/'); await r.waitForTimeout(600);
        const pos = () => r.evaluate(() => { const v = document.querySelector('.route-layer .rl-van'); const b = v.getBoundingClientRect(); return { y: b.top + scrollY, x: b.left, done: +getComputedStyle(document.querySelector('.rl-done')).strokeDashoffset.replace('px', '') }; });
        assert.ok(await r.locator('.route-layer path.rl-base').count() === 1, 'rota çizilmeli');
        const a0 = await pos();
        await r.evaluate(() => scrollTo(0, document.body.scrollHeight * .5)); await r.waitForTimeout(900);
        const a1 = await pos();
        assert.ok(a1.y > a0.y + 300, `araç aşağı ilerlemeli (${w}px): ${a0.y} → ${a1.y}`);
        assert.ok(a1.done < a0.done, 'gidilen yol uzamalı');
        assert.ok(a1.x > -20 && a1.x < w, 'araç ekranda kalmalı');
        assert.ok(await r.locator('.rl-stop.on').count() >= 1, 'geçilen duraklar işaretlenmeli');
        assert.strictEqual(await r.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'yatay kaydırma olmamalı');
        assert.deepStrictEqual(errs, []);
        await r.close();
      } }
    // 6. giriş ve kayıt: sitenin başlık/altlığı, ana sayfaya bağlantı, yalnız Almanca (TR seçeneği yok, Türkçe tercih çerezi yok sayılır)
    for (const u of ['/anmelden', '/registrieren']) {
      const html = await (await fetch(B1 + u)).text();
      assert.ok(html.includes('class="brand" href="/"') && html.includes('/site/site.css') && html.includes('<footer>'), u + ': site tasarımı');
      assert.ok(!/data-dil-secici|\{\{/.test(html), u + ': dil seçici ya da doldurulmamış yer tutucu olmamalı');
      for (const w of [1280, 375]) {
        const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, locale: 'tr-TR' });
        await ctx.addCookies([{ name: 'dil', value: 'tr', url: B1 }]);
        const r = await ctx.newPage(); const errs = []; r.on('pageerror', e => errs.push(e.message));
        await r.goto(B1 + u); await r.waitForTimeout(300);
        const txt = await r.locator('body').innerText();
        assert.ok(!/Giriş yap|Hesap oluştur|Şifre|E-posta/.test(txt), u + ': Türkçe metin olmamalı');
        assert.strictEqual(await r.locator('.dil-btn').count(), 0, u + ': TR/DE düğmesi olmamalı');
        assert.strictEqual(await r.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, u + ': yatay kaydırma olmamalı');
        if (u === '/registrieren') { await r.fill('input[name=company]', 'X GmbH'); await r.fill('input[name=email]', 'x@ornek.de');
          await r.fill('input[name=password]', 'kisa12'); await r.fill('input[name=password2]', 'baska12'); await r.click('button[type=submit]'); await r.waitForTimeout(300);
          assert.match(await r.locator('.err').innerText(), /stimmen nicht überein|Passw/i, 'hata mesajı Almanca olmalı'); }
        assert.deepStrictEqual(errs, []); await ctx.close();
      }
    }
    console.log('site e2e: tamam');
  } finally { await browser.close(); a1.kill(); a2.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
