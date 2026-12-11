/* Almanca arayüz: dil DE seçiliyken ekranlarda çevrilmemiş Türkçe metin kalmamalı.
   Giriş/kayıt/hesap sayfaları, planlayıcı, elle giriş, planlama sonrası turlar ve rapor taranır.
   Veritabanı gerekir (DATABASE_URL). Çalıştırma: node test/e2e/almanca.e2e.js */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const MOCK = 3921, APP = 3922, B = `http://localhost:${APP}`;
const PLZ = path.join(ROOT, 'public', 'app', 'plz', 'de.json');

const mock = http.createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  const m = req.url.match(/^\/(table|route)\/v1\/driving\/([^?]+)/);
  const pts = m ? m[2].split(';').map(p => p.split(',').map(Number)) : [];
  const d = (a, b) => Math.hypot((a[0] - b[0]) * 70, (a[1] - b[1]) * 111) * 1000;
  if (m && m[1] === 'table') return res.end(JSON.stringify({ code: 'Ok', distances: pts.map(a => pts.map(b => d(a, b))), durations: pts.map(a => pts.map(b => d(a, b) / 15)) }));
  if (m) { const legs = pts.slice(1).map((p, i) => ({ distance: d(pts[i], p), duration: d(pts[i], p) / 15 }));
    return res.end(JSON.stringify({ code: 'Ok', routes: [{ geometry: { type: 'LineString', coordinates: pts }, legs, distance: 1, duration: 1 }] })); }
  res.statusCode = 404; res.end('{}');
});

// Türkçe metin belirtisi: Türkçeye özgü harfler ya da sık Türkçe sözcükler
const TR = /[ğışİŞĞ]|\b(ve|ile|için|bir|yok|var|sipariş|müşteri|durak|araç|şoför|tur(lar)?|depo|kaydet|sil|ekle|bugün|saat|gün|yapıştır|dosya|dk|toplam|deposu)\b|\d\s*sa\b/i;   // "sa" yalnız sayıdan sonra (saat kısaltması); "Sa., 5. Dezember" cumartesi
// Almanca/özel ad olarak geçen, Türkçe sayılmayacak metinler
const OK = [/^(Market [AB]|AHMET|KÖLN|K AB 1|Köln|Bonn|Hohe Str\. 1|Markt 2|Industriestr\. 1.*|Deutschland|Almanca GmbH|TR|DE)$/];

async function untranslated(p) {
  return p.evaluate(() => {
    const out = new Set();
    const vis = el => { for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || e.hidden) return false; } return true; };
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) {
      const p = n.parentElement; if (!p || ['SCRIPT', 'STYLE', 'TEXTAREA'].includes(p.nodeName) || p.closest('[data-noi18n]')) continue;
      const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (t && vis(p)) out.add(t);
    }
    document.querySelectorAll('[placeholder],[title],[aria-label]').forEach(e => ['placeholder', 'title', 'aria-label'].forEach(a => { const v = e.getAttribute(a); if (v) out.add(v.trim()); }));
    document.querySelectorAll('option').forEach(o => out.add(o.textContent.trim()));
    return [...out];
  }).then(a => a.filter(t => TR.test(t) && !OK.some(r => r.test(t))));
}

(async () => {
  await new Promise(r => mock.listen(MOCK, r));
  const hadPlz = fs.existsSync(PLZ);
  fs.mkdirSync(path.dirname(PLZ), { recursive: true });
  if (!hadPlz) fs.writeFileSync(PLZ, JSON.stringify({ 50667: [50.9384, 6.9513, 'Köln'], 50668: [50.95, 6.96, 'Köln'], 53111: [50.7374, 7.0982, 'Bonn'] }));
  const app = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, NODE_ENV: 'production', PORT: String(APP), OSRM_URL: `http://localhost:${MOCK}`, GEOCODER_URL: '', PMTILES_FILE: '' } });
  await new Promise((ok, no) => { app.stdout.on('data', d => /çalışıyor/.test(d) && ok()); setTimeout(() => no(new Error('sunucu açılmadı')), 15000); });
  const br = await chromium.launch();
  const found = {};
  const note = (where, arr) => arr.forEach(t => { (found[t] = found[t] || new Set()).add(where); });
  try {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 900 }, locale: 'tr-TR' });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    const dialogs = []; p.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
    // girişten önce: tarayıcı dili Almanca → sayfalar Almanca
    await p.goto(B + '/anmelden'); note('giris', await untranslated(p));
    assert.strictEqual(await p.locator('h1').innerText(), 'Willkommen zurück');
    assert.ok(!/Abfahrt/.test(await p.locator('body').innerText()));
    await p.goto(B + '/registrieren'); note('kayit', await untranslated(p));
    await p.fill('input[name=company]', 'Almanca GmbH'); await p.fill('input[name=email]', 'de' + Date.now() + '@ornek.de');
    await p.fill('input[name=password]', 'kisa'); await p.click('button[type=submit]'); await p.waitForTimeout(300);
    note('kayit-hata', await untranslated(p));
    const H = { 'X-Requested-With': 'app' };
    const demail = 'd' + Date.now() + '@ornek.de';
    assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Almanca GmbH', email: demail, password: 'sifre123456', agb: true }, headers: H })).status(), 200);
    { const { Pool } = require('pg'); const db = new Pool({ connectionString: process.env.DATABASE_URL });   // ERP sekmesi de çevrilsin: Pro paket
      await db.query("UPDATE companies SET plan='pro' WHERE id=(SELECT company_id FROM users WHERE email=$1)", [demail]); await db.end(); }
    // önce boş hesapta sihirbaz
    await p.goto(B + '/planer'); await p.waitForTimeout(800);
    // her adımda: önce boşken "Weiter" (hata mesajları da çevrilmiş olmalı), sonra doldurup ilerle; 4 adımın hepsi görülmeli
    const doldur = [
      async () => { await p.fill('.wiz [data-f="key"]', 'KÖLN'); await p.fill('.wiz [data-f="addr"]', 'Industriestr. 1, 50667 Köln, Deutschland'); },
      async () => { await p.fill('.wiz [data-f="plate"]', 'K AB 1'); await p.fill('.wiz [data-f="cap"]', '7500'); await p.fill('.wiz [data-f="drivers"]', 'THOMAS'); },
      async () => {}, async () => {}];
    const adimlar = [];
    for (let i = 0; i < 4; i++) {
      adimlar.push(await p.locator('#wizTitle').innerText());
      note('sihirbaz ' + i, await untranslated(p));
      const ph = await p.evaluate(() => [...document.querySelectorAll('.wiz [placeholder]')].map(e => e.placeholder).join(' | '));
      assert.ok(!/AHMET|MEHMET|ör\./.test(ph), 'Almanca örnekler: ' + ph);
      if (i < 2) { await p.click('.wiz .wiz-next'); await p.waitForTimeout(200); note('sihirbaz-hata ' + i, await untranslated(p)); }
      await doldur[i]();
      if (i < 3) { await p.click('.wiz .wiz-next'); await p.waitForTimeout(250); }
    }
    assert.deepStrictEqual(adimlar.map(t => t.toLowerCase()), ['depots', 'fahrzeuge und fahrer', 'arbeitsregeln', 'fertig'], 'sihirbazın 4 adımı görülmeli: ' + adimlar);
    await p.click('.wiz .wiz-later').catch(() => {}); await p.waitForTimeout(200);
    const day = (() => { const d = new Date(); d.setDate(d.getDate() + 1); if (d.getDay() === 0) d.setDate(d.getDate() + 1); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); })() /* varsayılan teslim günü yarın */;
    await p.request.put(B + '/api/state', { headers: H, data: {
      tp_setup_done: true, tp_src: 'manual',
      tp_depots: [{ key: 'KÖLN', code: 'KÖ', addr: 'Industriestr. 1, 50667 Köln', plan: true }],
      tp_fleet3: [{ depo: 'KÖLN', plate: 'K AB 1', cap: 7500, drivers: ['AHMET'], on: true }],
      tp_customers: { 1: { cust: '1', name: 'Market A', street: 'Hohe Str. 1', pk: '50668', city: 'Köln', country: 'Deutschland', tur: '' },
                      2: { cust: '2', name: 'Market B', street: 'Markt 2', pk: '53111', city: 'Bonn', country: 'Deutschland', tur: '' } },
      tp_man_orders: { [day]: [{ k: '1', kg: 300 }, { k: '2', kg: 200 }] } } });
    await p.goto(B + '/planer'); await p.waitForTimeout(800);
    assert.strictEqual(await p.evaluate(() => window.I18N.lang), 'de');
    note('planlayici', await untranslated(p));
    // ayarlar ayrı görünümde: orada da çevrilmemiş metin kalmamalı
    await p.evaluate(() => { location.hash = 'einstellungen'; }); await p.waitForTimeout(300);
    assert.ok(await p.locator('#viewSettings').isVisible() && !(await p.locator('#viewPlan').isVisible()), 'Ayarlar görünümü açılmalı');
    note('ayarlar', await untranslated(p));
    await p.evaluate(() => { location.hash = 'planung'; }); await p.waitForTimeout(300);
    // birleşik mesajlarda bir kalıbın {0}'ı önceki cümleleri yutmamalı
    const bir = await p.evaluate(() => [
      I18N.t('8 satır okundu (elle giriş) → 8 müşteri. Planlanacak: 8 durak, 800 kg. 8 durağın adres verisinde sorun var (Veri kontrolü kutusuna bakın).'),
      I18N.t('Adres servisleri şu an yanıt vermiyor. Kayıtlı müşteriler kayıtlı konumla planlandı. KÖLN deposunda aktif araç yok; 3 durak planlanamadı. Araç listesine KÖLN aracı ekleyin.'),
      I18N.t('Die Adressdienste antworten gerade nicht. Gespeicherte Kunden wurden mit gespeichertem Standort geplant. KÖLN deposunda aktif araç yok; 3 durak planlanamadı. Araç listesine KÖLN aracı ekleyin.')]);
    assert.strictEqual(bir[0], '8 Zeilen eingelesen (manuelle Eingabe) → 8 Kunden. Zu planen: 8 Stopps, 800 kg. Bei 8 Stopps gibt es Adressprobleme (siehe Datenprüfung).');
    assert.strictEqual(bir[2], bir[1]);
    assert.strictEqual(bir[1], 'Die Adressdienste antworten gerade nicht. Gespeicherte Kunden wurden mit gespeichertem Standort geplant. Depot KÖLN hat kein aktives Fahrzeug; 3 Stopps nicht geplant. Fügen Sie ein Fahrzeug für KÖLN hinzu.');
    await p.click('details.acct summary'); // hesap bağlantıları üst çubuktaki menüde
    assert.strictEqual(await p.locator('a[href="/abmelden"]').innerText(), 'Abmelden');
    await p.click('details.acct summary');
    await p.fill('#manQ', 'Mar'); await p.waitForTimeout(200); note('oneri', await untranslated(p));
    await p.fill('#manQ', 'zzzz'); await p.waitForTimeout(200); note('oneri-yok', await untranslated(p));
    await p.click('#manAdd').catch(() => {}); await p.waitForTimeout(200); note('elle-hata', await untranslated(p));
    await p.click('#manPlan'); await p.waitForTimeout(400); note('okundu', await untranslated(p));
    await p.click('#planBtn');
    await p.waitForFunction(() => !document.querySelector('#planBtn').disabled, null, { timeout: 60000 });
    await p.waitForTimeout(600);
    note('plan', await untranslated(p));
    { const at = await p.locator('.leaflet-control-attribution').innerText(); assert.ok(!/Leaflet/.test(at), 'harita atfı: ' + at);
      assert.strictEqual(await p.locator('.leaflet-control-attribution svg, .leaflet-attribution-flag').count(), 0, 'Leaflet bayrağı olmamalı'); }
    const tours = await p.locator('#tours').innerText();
    assert.ok(/Market A/.test(tours) && /Tour/.test(tours), tours.slice(0, 300));
    // dosya modu: sorunlu veri → veri kontrolü kutusu, sonra sütun eşleştirme ekranı
    await p.click('#srcFile'); await p.waitForTimeout(200);
    await p.fill('#orderText', 'Kundennr\tName\tPLZ\tOrt\tLand\tGewicht\n7\tMarket C\t5066\tKöln\tDeutschland\t120\n8\tMarket D\t99999\tBonn\tXland\t80\n9\tMarket E\t\tBonn\t\t50');
    await p.click('#loadOrders'); await p.waitForTimeout(1500); note('veri-kontrol', await untranslated(p));
    await p.click('#mapBtn'); await p.waitForTimeout(400); note('eslestirme', await untranslated(p));
    await p.fill('#orderText', 'a\tb\n1\t2'); await p.click('#loadOrders'); await p.waitForTimeout(600); note('okunamadi', await untranslated(p));
    await p.click('#srcHanware'); await p.waitForTimeout(500); note('hanware', await untranslated(p));
    await p.click('#hwSave'); await p.waitForTimeout(400); note('hanware-hata', await untranslated(p));
    await p.click('#srcFile'); await p.waitForTimeout(200);
    // Türkçe yanlışlıkla açılamaz: dil seçici yok; çerez, tarayıcı dili, URL, yerel kayıt, eski users.lang ve /api/dil hiçbir şeyi değiştirmez
    assert.strictEqual(await p.locator('.dil-btn, [data-dil-secici]').count(), 0, 'dil seçici olmamalı');
    {
      const { Pool } = require('pg'); const db = new Pool({ connectionString: process.env.DATABASE_URL });
      const put = await p.request.put(B + '/api/dil', { headers: H, data: { lang: 'tr' } });
      assert.notStrictEqual(put.status(), 200, '/api/dil artık yok');
      await db.query("UPDATE users SET lang='tr' WHERE email=$1", [demail]);
      const cookies = await ctx.cookies();
      const trCtx = await br.newContext({ locale: 'tr-TR', extraHTTPHeaders: { 'Accept-Language': 'tr-TR,tr;q=0.9' } });
      await trCtx.addCookies([...cookies, { name: 'dil', value: 'tr', url: B }, { name: 'lang', value: 'tr', url: B }]);
      await trCtx.addInitScript(() => { try { for (const k of ['dil', 'lang', 'tp_lang', 'tp_dil']) localStorage.setItem(k, 'tr'); } catch (e) {} });
      const tp = await trCtx.newPage();
      const KAYNAK_TR = /Rotaları hesapla|Kurulum sihirbazı|Teslim tarihi|Depolar ve kurallar|Çıkış|buraya yapıştırın|ör\.|AHMET|MEHMET/;
      for (const u of ['/planer?dil=tr', '/planer?lang=tr&hl=tr', '/planer#tr']) {
        await tp.goto(B + u); await tp.waitForTimeout(500);
        assert.strictEqual(await tp.evaluate(() => window.I18N.lang), 'de', u + ': Almanca kalmalı');
        assert.strictEqual(await tp.locator('.dil-btn, [data-dil-secici]').count(), 0);
        const src = await (await tp.request.get(B + u)).text();
        assert.match(src, /<html lang="de" data-dil="de">/, u);
        const html = src.replace(/<script[\s\S]*?<\/script>/g, '');
        assert.ok(!KAYNAK_TR.test(html), u + ': sayfa kaynağında Türkçe metin: ' + (html.match(KAYNAK_TR) || [])[0]);
      }
      for (const u of ['/app/index.html', '/app/', '/app/INDEX.HTML', '/app/index.html?x=1', '/app//index.html', '/app/./index.html', '/app/%69ndex.html', '/app/index%2ehtml', '/app/../app/index.html', '/gibtesnicht']) {
        const r = await tp.request.get(B + u); assert.strictEqual(r.status(), 404, u); assert.ok(!/Sayfa|Tur Planlayıcı/.test(await r.text()), u);
      }
      { const r = await tp.request.post(B + '/api/giris', { headers: H, data: { email: 'yok' + Date.now() + '@ornek.de', password: 'falsch12345' } });
        const e = (await r.json()).error; assert.ok(e && !/[çğışÇĞİŞ]|hatalı|şifre/i.test(e), 'API hata metni Almanca olmalı: ' + e); }
      for (const u of ['/impressum', '/datenschutz', '/agb', '/', '/anmelden', '/registrieren']) {
        const t = await (await tp.request.get(B + u)).text(); assert.ok(!/Planlayıcı|[ğışİŞ]/.test(t.replace(/<script[\s\S]*?<\/script>/g, '')), u + ': Türkçe iz ' + (t.replace(/<script[\s\S]*?<\/script>/g, '').match(/.{40}(Planlayıcı|[ğışİŞ]).{20}/) || [])[0]);
      }
      for (const [eski, yeni] of [['/giris', '/anmelden'], ['/kayit?x=1', '/registrieren?x=1'], ['/hesap', '/konto'], ['/uygulama', '/planer'], ['/cikis', '/abmelden']]) {
        const r = await fetch(B + eski, { redirect: 'manual' }); assert.strictEqual(r.status, 301, eski); assert.strictEqual(r.headers.get('location'), yeni, eski);
      }
      // yalnız sunucudaki bayrak açar, kapatınca yine Almanca
      await db.query('UPDATE users SET ui_tr=true WHERE email=$1', [demail]);
      await tp.goto(B + '/planer'); await tp.waitForTimeout(400);
      assert.strictEqual(await tp.evaluate(() => window.I18N.lang), 'tr');
      assert.ok(/Rotaları hesapla/.test(await tp.locator('body').innerText()));
      await db.query('UPDATE users SET ui_tr=false WHERE email=$1', [demail]);
      await tp.goto(B + '/planer'); await tp.waitForTimeout(400);
      assert.strictEqual(await tp.evaluate(() => window.I18N.lang), 'de');
      await trCtx.close(); await db.end();
    }
    await p.goto(B + '/konto'); note('hesap', await untranslated(p));
    // LÖSCHEN ile silme (yanlış şifre → Almanca hata)
    const r = await p.request.post(B + '/api/hesap-sil', { headers: H, data: { password: 'yanlis', confirm: 'LÖSCHEN' } });
    assert.strictEqual(r.status(), 401);
    note('pencereler', dialogs.filter(t => TR.test(t)));
    assert.deepStrictEqual(errs, []);
  } finally {
    await br.close(); app.kill(); mock.close();
    if (!hadPlz) fs.unlinkSync(PLZ);
  }
  const keys = Object.keys(found);
  if (keys.length) { console.log('Çevrilmemiş metinler:'); keys.forEach(k => console.log(' -', JSON.stringify(k), '←', [...found[k]].join(', '))); }
  assert.strictEqual(keys.length, 0, keys.length + ' çevrilmemiş metin');
  console.log('ALMANCA E2E: tamam');
})().catch(e => { console.error(e); process.exit(1); });
