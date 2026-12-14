/* Farklı ERP formatları (kullanıcı 11.12.2026: "herkes farklı format kullanır") ve sıfırdan kurulum bulguları.
   - başlıkta "içerir" + içerik ile tanıma, ilk dosyada 5 satır önizleme + onay, onaydan sonra aynı format kendiliğinden
   - zorunlu alan eksikse kırmızı, 0 durakla planlama yok
   - "[x geladen]", sihirbazda Nutzlast + yarım kalan kurulum, varsayılan tarih yarın (pazar atlanır)
   Veritabanı ve Playwright gerekir. Çalıştırma: node test/e2e/format.e2e.js */
const http = require('http');
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const MOCK = 3961, APP = 3962, B = `http://localhost:${APP}`, ROOT = path.join(__dirname, '..', '..');
const mock = http.createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.statusCode = 404; res.end('{}'); });
const XLSX = require(path.join(ROOT, 'node_modules', 'xlsx'));

const TESTER = [['Lieferschein-Nr.', 'Datum', 'Kunden-Nr.', 'Firma', 'Ansprechpartner', 'Straße + Hausnr.', 'PLZ', 'Ort', 'Land', 'Tourname', 'Gewicht netto (kg)', 'Bemerkung zur Lieferung']];
const CITIES = [['50667', 'Köln'], ['53111', 'Bonn'], ['50226', 'Frechen'], ['51063', 'Köln'], ['40210', 'Düsseldorf'], ['50825', 'Köln']];
const day = (() => { const d = new Date(); d.setDate(d.getDate() + 1); if (d.getDay() === 0) d.setDate(d.getDate() + 1); return d; })();
const iso = new Date(day.getTime() - day.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), de = iso.split('-').reverse().join('.');
for (let i = 0; i < 6; i++) TESTER.push([`LS-${1000 + i}`, de, `K${9000 + i}`, `Kunde ${i + 1} GmbH`, 'Hr. X', `Hauptstraße ${i + 3}`, CITIES[i][0], CITIES[i][1], 'Deutschland', i % 2 ? 'NORD' : 'SÜD', (50 + i * 12.5).toFixed(2).replace('.', ','), i === 1 ? 'zwischen 8 und 10 Uhr' : '']);
const csv = rows => rows.map(r => r.join(';')).join('\n');

(async () => {
  let app, br;
  try {
    await new Promise(r => mock.listen(MOCK, r));
    app = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'],
      env: { ...process.env, NODE_ENV: 'production', PORT: String(APP), OSRM_URL: `http://localhost:${MOCK}`, GEOCODER_URL: `http://localhost:${MOCK}/`, PMTILES_FILE: '' } });
    await new Promise((ok, no) => { app.stdout.on('data', d => /çalışıyor/.test(d) && ok()); setTimeout(() => no(new Error('sunucu açılmadı')), 15000); });
    br = await chromium.launch();
    const p = await (await br.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE' })).newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    const H = { 'X-Requested-With': 'app' };
    assert.strictEqual((await p.request.post(B + '/api/kayit', { data: { company: 'Format GmbH', email: 'format' + Date.now() + '@ornek.de', password: 'sifre123456', agb: true }, headers: H })).status(), 200);

    // sihirbaz: yarıda kalınca girilenler kalır; araç adımında Nutzlast
    await p.goto(B + '/planer'); await p.waitForTimeout(600);
    assert.ok(await p.locator('.wiz').isVisible(), 'sihirbaz açılmalı');
    await p.fill('.wiz [data-f=key]', 'LAGER WEST'); await p.fill('.wiz [data-f=addr]', 'Industriestr. 1, 50667 Köln'); await p.waitForTimeout(200);
    await p.reload(); await p.waitForTimeout(600);
    assert.strictEqual(await p.inputValue('.wiz [data-f=key]'), 'LAGER WEST', 'yarım kalan sihirbaz girişi korunmalı');
    await p.click('.wiz-next'); await p.waitForTimeout(300);
    if (/Touren/.test(await p.locator('#wizTitle').innerText())) { await p.click('.wiz-next'); await p.waitForTimeout(300); }
    const fleetHead = await p.locator('.wiz-t thead').innerText();
    assert.match(fleetHead, /Nutzlast \(kg\)/i); assert.doesNotMatch(fleetHead, /Kapazität/i);
    assert.strictEqual(await p.getAttribute('.wiz [data-f=cap]', 'placeholder'), 'z. B. 1100 (Sprinter)');
    await p.reload(); await p.waitForTimeout(600);
    assert.match(await p.locator(".wiz-t thead").innerText(), /Nutzlast/i, 'kalınan adımdan (araçlar) devam etmeli');

    // kurulumu API ile tamamla (sihirbaz taslağı temizlenmeli)
    const rs = await p.request.put(B + '/api/state', { headers: H, data: { tp_setup_done: true,
      tp_depots: [{ key: 'LAGER WEST', code: 'LW', addr: 'Industriestr. 1, 50667 Köln', plan: true }],
      tp_fleet3: [{ depo: 'LAGER WEST', plate: 'K AB 1', cap: 1100, drivers: ['THOMAS'], on: true }, { depo: 'LAGER WEST', plate: 'K AB 2', cap: 3000, drivers: ['JAN'], on: true }],
      tp_tours2: 'TOUR\tDEPOT\nNORD\tLAGER WEST\nSÜD\tLAGER WEST' } });
    assert.strictEqual(rs.status(), 200, await rs.text());
    await p.goto(B + '/planer#planung'); await p.reload(); await p.waitForTimeout(700);
    assert.strictEqual(await p.locator('.wiz').count(), 0, await p.evaluate(() => JSON.stringify(Object.keys(window.__BOOT.state))));
    assert.strictEqual(await p.inputValue('#date'), iso, 'varsayılan teslim günü yarın (pazar atlanır)');

    const upload = async (name, buf) => { await p.setInputFiles('#fileIn', { name, mimeType: 'application/octet-stream', buffer: buf }); await p.waitForTimeout(900); };
    const colOf = async i => p.locator(`#colMap select[data-c="${i}"]`).inputValue();
    // 1) test raporundaki format (xlsx): başlıklar "içerir" ile tanınır, önizleme onay bekler
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(TESTER), 'LS');
    await upload('lieferscheine.xlsx', XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
    assert.strictEqual(await p.inputValue('#orderText'), '[lieferscheine.xlsx geladen]');
    assert.ok(await p.locator('#colMap').isVisible(), 'ilk dosyada önizleme açılmalı');
    assert.deepStrictEqual(await Promise.all([0, 2, 3, 5, 6, 7, 8, 9, 10, 11].map(colOf)), ['belge', 'cust', 'name', 'street', 'pk', 'city', 'country', 'tur', 'kg', 'note']);
    assert.strictEqual(await colOf(4), '', 'Ansprechpartner kullanılmamalı');
    assert.strictEqual(await p.locator('#colMap tbody tr').count(), 5, 'ilk 5 satır');
    assert.ok(await p.locator('#colMap [data-m]').isHidden(), 'eksik zorunlu alan yok');
    assert.ok(await p.locator('#planBtn').isDisabled(), 'onaydan önce planlanmamalı');
    assert.match(await p.locator('#orderMsg').innerText(), /Zuordnung übernehmen/);
    assert.match(await p.locator('#orderMsg').getAttribute('class'), /warn/);
    await p.click('#colMap [data-s]'); await p.waitForTimeout(900);
    assert.ok(await p.locator('#colMap').isHidden());
    assert.ok(await p.locator('#planBtn').isEnabled());
    assert.match(await p.locator('#orderMsg').getAttribute('class'), /\bok\b/);
    assert.match(await p.locator('#orderMsg').innerText(), /Planen: 6 Stopps|6 Stopps/);
    assert.match(await p.locator('#stopRows').innerText(), /08:00|8 und 10/);
    assert.match(await p.locator('#stopRows').innerText(), /laut Tourliste/, 'depo etiketi: laut Tourliste');
    assert.doesNotMatch(await p.locator('#stopRows').innerText(), /Tour fest/);

    // 2) aynı formatta yeni dosya (CSV, sütun sırası farklı): önizleme yok, hemen planlanabilir
    const swapped = TESTER.map(r => [r[10], ...r.slice(0, 10), r[11]]);
    await upload('tag2.csv', Buffer.from(csv(swapped), 'utf8'));
    assert.ok(await p.locator('#colMap').isHidden(), 'onaylı formatta önizleme açılmamalı');
    assert.ok(await p.locator('#planBtn').isEnabled());

    // 3) ağırlık sütunu olmayan dosya: kırmızı, eksik alanlar sayılır, planlanamaz
    const noKg = [['Kunde', 'Adresse', 'PLZ', 'Ort', 'Info'], ...TESTER.slice(1).map(r => [r[3], r[5], r[6], r[7], r[11]])];
    await upload('ohne-gewicht.csv', Buffer.from(csv(noKg), 'utf8'));
    assert.ok(await p.locator('#colMap').isVisible());
    assert.match(await p.locator('#colMap [data-m]').innerText(), /Gewicht/);
    assert.match(await p.locator('#orderMsg').getAttribute('class'), /err/);
    assert.match(await p.locator('#orderMsg').innerText(), /Keine planbaren Stopps/);
    assert.ok(await p.locator('#planBtn').isDisabled(), '0 durakla planlanamaz');
    await p.click('#colMap [data-s]'); await p.waitForTimeout(300);
    assert.match(await p.locator('#colMap [data-e]').innerText(), /Gewicht/, 'eksik alanla onaylanamaz');

    // 4) başlıksız, "PLZ Ort" tek sütun: içerikten tanınır
    const hl = TESTER.slice(1).map(r => [r[2], r[3], r[5], `${r[6]} ${r[7]}`, r[9], r[10]]);
    await upload('export.csv', Buffer.from(csv(hl), 'utf8'));
    assert.ok(await p.locator('#colMap').isVisible());
    assert.strictEqual(await p.locator('#colMap select[data-h]').inputValue(), '-1');
    assert.deepStrictEqual(await Promise.all([1, 2, 3, 5].map(colOf)), ['name', 'street', 'pkcity', 'kg']);
    await p.click('#colMap [data-s]'); await p.waitForTimeout(900);
    assert.match(await p.locator('#stopRows').innerText(), /50667 Köln/);
    assert.match(await p.locator('#stopRows').innerText(), /53111 Bonn/);
    assert.ok(await p.locator('#planBtn').isEnabled());
    assert.deepStrictEqual(errs, []);
    console.log('FORMAT E2E: tamam');
  } finally { if (br) await br.close(); if (app) app.kill(); mock.close(); }
})().catch(e => { console.error(e); process.exit(1); });
