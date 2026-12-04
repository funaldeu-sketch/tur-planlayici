/* Tanıtım sitesi için uygulama ekran görüntüleri: uydurma örnek firma ve verilerle uygulamayı açar, planlar,
   ekranın bölümlerini public/site/img/ altına kaydeder. Gerçek müşteri verisi kullanılmaz.
   Gerekenler: DATABASE_URL, Playwright. Çalıştırma: node scripts/site-ekranlari.js */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const MOCK = 3961, APP = 3962, B = `http://localhost:${APP}`;
const PLZ = path.join(ROOT, 'public', 'app', 'plz', 'de.json');
const OUT = path.join(ROOT, 'public', 'site', 'img');

// basit yol mesafesi sunucusu (kuş uçuşu × 1,3; 45 km/sa)
const mock = http.createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  const m = req.url.match(/^\/(table|route)\/v1\/driving\/([^?]+)/);
  const pts = m ? m[2].split(';').map(p => p.split(',').map(Number)) : [];
  const d = (a, b) => Math.hypot((a[0] - b[0]) * 70, (a[1] - b[1]) * 111) * 1300;
  if (m && m[1] === 'table') return res.end(JSON.stringify({ code: 'Ok', distances: pts.map(a => pts.map(b => d(a, b))), durations: pts.map(a => pts.map(b => d(a, b) / 12.5)) }));
  if (m) { const legs = pts.slice(1).map((p, i) => ({ distance: d(pts[i], p), duration: d(pts[i], p) / 12.5 }));
    return res.end(JSON.stringify({ code: 'Ok', routes: [{ geometry: { type: 'LineString', coordinates: pts }, legs, distance: legs.reduce((a, l) => a + l.distance, 0), duration: legs.reduce((a, l) => a + l.duration, 0) }] })); }
  res.statusCode = 404; res.end('{}');
});

// uydurma posta kodları ve konumlar (sabit tohumlu)
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const ORTE = ['Nordstadt', 'Südhafen', 'Weststadt', 'Ostviertel', 'Altdorf', 'Neuheim', 'Lindental', 'Bergheide'];
const NAMEN = ['Beispielmarkt', 'Frischmarkt', 'Bistro Muster', 'Café Muster', 'Feinkost Beispiel', 'Imbiss Muster', 'Kiosk Beispiel', 'Hotel Muster', 'Kantine Beispiel', 'Bäckerei Muster'];
const plz = { 91000: [50.94, 6.96, 'Mitte'] }, kunden = {};
const TOUR = ['NORD', 'NORD', 'OST', 'OST', 'SÜD', 'SÜD', 'WEST', 'WEST'];
ORTE.forEach((o, i) => { const a = i / ORTE.length * 2 * Math.PI, r = 0.12 + rnd() * 0.1;
  const lat = 50.94 + Math.cos(a) * r, lon = 6.96 + Math.sin(a) * r * 1.5;
  for (let j = 0; j < 4; j++) plz[String(91100 + i * 10 + j)] = [+(lat + (rnd() - 0.5) * 0.05).toFixed(4), +(lon + (rnd() - 0.5) * 0.07).toFixed(4), o]; });
const codes = Object.keys(plz).filter(k => k !== '91000');
for (let k = 1; k <= 34; k++) { const ci = Math.floor(rnd() * codes.length), pk = codes[ci];
  kunden[k] = { cust: String(1000 + k), name: `${NAMEN[k % NAMEN.length]} ${['Nord', 'Süd', 'West', 'Ost', 'Mitte', 'Am Markt', 'Am Ring'][k % 7]}`, street: `Musterstraße ${k}`, pk, city: plz[pk][2], country: 'Deutschland', tur: TOUR[Math.floor(ci / 4)] }; }

(async () => {
  await new Promise(r => mock.listen(MOCK, r));
  const hadPlz = fs.existsSync(PLZ); const oldPlz = hadPlz && fs.readFileSync(PLZ);
  fs.mkdirSync(path.dirname(PLZ), { recursive: true }); fs.writeFileSync(PLZ, JSON.stringify(plz));
  fs.mkdirSync(OUT, { recursive: true });
  const app = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, NODE_ENV: 'production', PORT: String(APP), OSRM_URL: `http://localhost:${MOCK}`, GEOCODER_URL: '', PMTILES_FILE: '' } });
  await new Promise((ok, no) => { app.stdout.on('data', d => /çalışıyor/.test(d) && ok()); setTimeout(() => no(new Error('sunucu açılmadı')), 15000); });
  const br = await chromium.launch();
  try {
    const ctx = await br.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2, locale: 'de-DE', colorScheme: 'light' });
    const p = await ctx.newPage(); p.on('dialog', d => d.accept());
    const H = { 'X-Requested-With': 'app' };
    await p.request.post(B + '/api/kayit', { data: { company: 'Beispiel Großhandel GmbH', email: 'demo' + Date.now() + '@beispiel.de', password: 'beispiel-123456', agb: true }, headers: H });
    const day = new Date().toISOString().slice(0, 10);
    const orders = Object.keys(kunden).map(k => ({ k, kg: Math.round(40 + rnd() * 420) }));
    await p.request.put(B + '/api/dil', { headers: H, data: { lang: 'de' } });
    await p.request.put(B + '/api/state', { headers: H, data: {
      tp_setup_done: true, tp_src: 'manual',
      tp_depots: [{ key: 'LAGER NORD', code: 'LN', addr: 'Musterweg 1, 91000 Mitte', plan: true }],
      tp_fleet3: [{ depo: 'LAGER NORD', plate: 'XX-AB 101', cap: 7500, drivers: ['FAHRER 1'], on: true },
                  { depo: 'LAGER NORD', plate: 'XX-AB 102', cap: 12000, drivers: ['FAHRER 2'], on: true },
                  { depo: 'LAGER NORD', plate: 'XX-AB 104', cap: 7500, drivers: ['FAHRER 4'], on: true },
                  { depo: 'LAGER NORD', plate: 'XX-AB 103', cap: 7500, drivers: ['FAHRER 3'], on: true }],
      tp_tours2: 'TUR\tDEPO\n' + ['NORD', 'OST', 'SÜD', 'WEST'].map(t => t + '\tLAGER NORD').join('\n'),
      tp_customers: kunden, tp_man_orders: { [day]: orders } } });
    await p.goto(B + '/uygulama'); await p.waitForTimeout(1000);
    await p.click('#manPlan'); await p.waitForTimeout(500);
    await p.click('#planBtn');
    await p.waitForFunction(() => !document.querySelector('#planBtn').disabled, null, { timeout: 90000 });
    await p.waitForTimeout(1200);
    console.log(await p.locator('#statusText').innerText().catch(() => ''));
    // harita karosu olmadan boş görünür; ekran görüntülerinde gizlenir
    await p.addStyleTag({ content: '#map,#status,#saveWarn{display:none!important} body{background:#fff}' });
    await p.waitForTimeout(300);
    const box = async sel => p.locator(sel).first().boundingBox();
    const shot = async (name, top, bottom, x, w) => {
      await p.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 82, fullPage: true,
        clip: { x: x - 12, y: top - 12, width: w + 24, height: bottom - top + 24 } });
      console.log('kaydedildi', name);
    };
    // 1) turlar: özet + ilk tur kartı
    const sum = await box('#summary'), t1 = await box('#tours .tour, #tours > div:nth-child(2)'), tours = await box('#tours');
    const first = await p.evaluate(() => { const el = [...document.querySelectorAll('#tours > *')].find(e => /TOUR/i.test(e.textContent) && e.offsetHeight > 200); const r = el.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY }; });
    await shot('touren', sum.y, first.bottom, tours.x, tours.width);
    // 2) günlük rapor: tur listesi, kg raporu, maliyet
    const rep = await box('#report');
    const repEnd = await p.evaluate(() => { const c = document.getElementById('repCost'); const r = c.getBoundingClientRect(); return r.bottom + scrollY; });
    await shot('bericht', rep.y, repEnd, rep.x, rep.width);
    // 3) ayarlar: sol sütunun ilk iki bölümü (depolar, kurallar, araçlar)
    // araç tablosu dar sütunda kaydırmalı; bölümü tablonun tam genişliğine aç
    await p.evaluate(() => { const sec = document.querySelectorAll('.col')[0].querySelectorAll(':scope > section')[1];
      const sc = [...sec.querySelectorAll('*')].find(e => e.scrollWidth > e.clientWidth + 4 && getComputedStyle(e).overflowX !== 'visible');
      if (sc) { const extra = sc.scrollWidth - sc.clientWidth + 2; sec.style.width = (sec.offsetWidth + extra) + 'px'; sec.style.maxWidth = 'none'; sec.style.position = 'relative'; sec.style.zIndex = 5; sec.style.background = '#fff'; } });
    await p.addStyleTag({ content: '.col ~ .col{visibility:hidden}' });
    await p.waitForTimeout(300);
    const secs = await p.evaluate(() => [...document.querySelectorAll('.col')[0].querySelectorAll(':scope > section')].slice(0, 2).map(e => { const r = e.getBoundingClientRect(); return { x: r.left, top: r.top + scrollY, bottom: r.bottom + scrollY, w: r.width }; }));
    await shot('fahrzeuge', secs[1].top, secs[1].bottom, secs[1].x, secs[1].w);
  } finally {
    await br.close(); app.kill(); mock.close();
    if (hadPlz) fs.writeFileSync(PLZ, oldPlz); else fs.unlinkSync(PLZ);
  }
})().catch(e => { console.error(e); process.exit(1); });
