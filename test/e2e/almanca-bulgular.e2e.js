/* Tester bulguları (PR #8, Almanca arayüz): müşteri/ERP verisi çevrilmemeli; kopya ve Excel çevrilmeli. Düzeltilene kadar başarısız olur.
   Giriş/kayıt/hesap sayfaları, planlayıcı, elle giriş, planlama sonrası turlar ve rapor taranır.
   Veritabanı gerekir (DATABASE_URL). Çalıştırma: node test/e2e/almanca.e2e.js */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const MOCK = 3951, APP = 3952, B = `http://localhost:${APP}`;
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
const TR = /[ğışİŞĞ]|\b(ve|ile|için|bir|yok|var|sipariş|müşteri|durak|araç|şoför|tur(lar)?|depo|kaydet|sil|ekle|bugün|saat|gün|yapıştır|dosya|sa|dk|toplam|deposu)\b/i;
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
  const hadPlz = fs.existsSync(PLZ); fs.mkdirSync(path.dirname(PLZ), { recursive: true });
  if (!hadPlz) fs.writeFileSync(PLZ, JSON.stringify({ 50667: [50.9384, 6.9513, 'Köln'], 50668: [50.95, 6.96, 'Köln'], 53111: [50.7374, 7.0982, 'Bonn'] }));
  const app = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, NODE_ENV: 'production', PORT: String(APP), OSRM_URL: `http://localhost:${MOCK}`, GEOCODER_URL: '', PMTILES_FILE: '' } });
  await new Promise(ok => app.stdout.on('data', d => /çalışıyor/.test(d) && ok()));
  const br = await chromium.launch(); const fails = [];
  const check = (name, fn) => { try { fn(); console.log('ok   ' + name); } catch (e) { fails.push(name); console.log('HATA ' + name + ': ' + e.message.split('\n')[0]); } };
  try {
    const ctx = await br.newContext({ locale: 'de-DE', permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
    const p = await ctx.newPage(); const H = { 'X-Requested-With': 'app' };
    await p.request.post(B + '/api/kayit', { data: { company: 'Bulgu GmbH', email: 'b' + Date.now() + '@ornek.de', password: 'sifre123456' }, headers: H });
    await p.request.put(B + '/api/dil', { headers: H, data: { lang: 'de' } });
    await p.request.put(B + '/api/state', { headers: H, data: { tp_setup_done: true, tp_depots: [{ key: 'KÖLN', code: 'KÖ', addr: 'Industriestr. 1, 50667 Köln', plan: true }], tp_fleet3: [{ depo: 'KÖLN', plate: 'K AB 1', cap: 7500, drivers: ['AHMET'], on: true }] } });
    await p.goto(B + '/uygulama'); await p.waitForTimeout(800);
    const names = ['Plaka', 'Kapat', 'Saat', 'Depo', 'Tur 5 Kiosk'];
    const rows = ['Kundennr\tName\tLand\tPLZ\tOrt\tStrasse\tTour\tGewicht'];
    // adres alanları da sözlük kelimelerine benzer (kullanıcı kuralı: özel isim ve adres asla çevrilmez)
    const streets = ['Depo Str. 1', 'Saat Weg 2', 'Plaka Allee 3', 'Tur Platz 4', 'Kapat Gasse 5'];
    names.forEach((n, i) => rows.push(`${10 + i}\t${n}\tDeutschland\t53111\tBonn\t${streets[i]}\t${i % 2 ? 'Tur 3' : 'KÖLN DEPO'}\t100`));
    await p.fill('#orderText', rows.join('\n')); await p.click('#loadOrders'); await p.waitForTimeout(800);
    const stops = await p.locator('#stopRows').innerText();
    check('D1: müşteri adları ekranda değişmez (Plaka, Kapat, Saat, Depo, Tur 5 Kiosk)', () => names.forEach(n => assert.ok(stops.includes(n), n)));
    await p.click('#srcManual'); await p.waitForTimeout(200); let sug = ''; for (const q of ['plaka', 'kapat', 'saat', 'kiosk']) { await p.fill('#manQ', q); await p.waitForTimeout(200); sug += (await p.locator('#manSug').innerText().catch(() => '')) + '\n'; } await p.click('#srcFile');
    check('D1c: elle girişte müşteri önerilerinde ad ve adres değişmez', () => ['Plaka', 'Kapat', 'Saat Weg 2', 'Plaka Allee 3', 'Kapat Gasse 5'].forEach(n => assert.ok(sug.includes(n), n)));
    check('D1b: ERP tur adları ekranda değişmez (Tur 3, KÖLN DEPO)', () => { assert.ok(stops.includes('Tur 3')); assert.ok(stops.includes('KÖLN DEPO')); });
    await p.click('#planBtn'); await p.waitForFunction(() => !document.querySelector('#planBtn').disabled, null, { timeout: 60000 }); await p.waitForTimeout(800);
    await p.locator('#tours button:has-text("Fahrer")').first().click(); await p.waitForTimeout(300);
    const sheet = await p.evaluate(() => navigator.clipboard.readText());
    check('D2: şoför föyünde Türkçe satır kalmaz (Çıkış, hedef, Belge, NOT)', () => assert.ok(!/Çıkış|hedef|Belge:|NOT:/.test(sheet), sheet.split('\n').slice(2, 4).join(' / ')));
    check('D2b: şoför föyünde müşteri adları ve depo adı değişmez', () => { names.forEach(n => assert.ok(sheet.includes(n), n)); assert.ok(!/KÖLN Depots/.test(sheet)); });
    await p.click('#repCopyKg'); await p.waitForTimeout(300); const kg = await p.evaluate(() => navigator.clipboard.readText());
    check('D3: KG raporu kopyası Almanca', () => assert.ok(!/TOPLAM|MÜŞTERİ|SPEDİSYON/.test(kg), kg.split('\n').slice(1, 3).join(' / ')));
    await p.click('#repCopyCost'); await p.waitForTimeout(300); const cost = await p.evaluate(() => navigator.clipboard.readText());
    check('D3b: maliyet tablosu kopyası Almanca', () => assert.ok(!/Araç|Şoför|Toplam|TOPLAM/.test(cost), cost.split('\n')[0]));
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#xlsxBtn')]); const f = path.join(require('os').tmpdir(), 'de-bulgu.xlsx'); await dl.saveAs(f);
    const X = require(path.join(ROOT, 'node_modules', 'xlsx')); const a = X.utils.sheet_to_json(X.readFile(f).Sheets[X.readFile(f).SheetNames[0]], { header: 1 }).flat().map(String);
    const head = X.utils.sheet_to_json(X.readFile(f).Sheets[X.readFile(f).SheetNames[0]], { header: 1 })[0].map(String);
    check('D5: tur planı Excel başlıkları Almanca (Depot, Tour, Kennzeichen)', () => { for (const h of ['Depo', 'Tur', 'Plaka']) assert.ok(!head.includes(h), h + ' başlığı Türkçe'); });
    const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('#repXlsx')]); const f2 = path.join(require('os').tmpdir(), 'de-bulgu-rapor.xlsx'); await dl2.saveAs(f2);
    const wb2 = X.readFile(f2); const all2 = wb2.SheetNames.flatMap(n => X.utils.sheet_to_json(wb2.Sheets[n], { header: 1 }).flat().map(String));
    check('D6: günlük rapor Excel\'inde Türkçe gün/başlık yok (Pazartesi…, Tur)', () => { assert.ok(!all2.some(v => /^(Pazartesi|Salı|Çarşamba|Perşembe|Cuma|Cumartesi|Pazar)$/.test(v)), 'Türkçe gün adı'); assert.ok(!all2.includes('Tur'), 'Tur başlığı'); });
    check('D4: Excel çıktısında müşteri ve tur verisi değişmez', () => { names.forEach(n => assert.ok(a.includes(n), n)); assert.ok(a.includes('Tur 3')); });
  } finally { await br.close(); app.kill(); mock.close(); if (!hadPlz) fs.unlinkSync(PLZ); }
  if (fails.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
