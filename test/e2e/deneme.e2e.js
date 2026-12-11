/* Deneme süresi: kayıtta 14 gün, süre dolunca rota/adres/Hanware kapalı, veriler açık; süresi çok geçenler silinir.
   Veritabanı gerekir (DATABASE_URL). Çalıştırma: node test/e2e/deneme.e2e.js */
const http = require('http');
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { pool } = require('../../server/db');
const abonelik = require('../../server/abonelik');
const Core = require('../../public/app/core.js');
const { chromium } = require('playwright');

const MOCK = 3911, APP = 3912, B = `http://localhost:${APP}`;
const mock = http.createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  if (req.url.startsWith('/table/')) return res.end(JSON.stringify({ code: 'Ok', durations: [[0, 1], [1, 0]], distances: [[0, 5], [5, 0]] }));
  if (req.url.startsWith('/api?')) return res.end(JSON.stringify({ features: [] }));
  res.statusCode = 404; res.end('{}');
});

(async () => {
  // durum hesabı
  const now = Date.parse('2026-12-01T12:00:00Z');
  assert.deepStrictEqual(abonelik.status('pilot', null, now), { plan: 'pilot', active: true });
  const s = abonelik.status('deneme', '2026-12-03T12:00:00Z', now);
  assert.strictEqual(s.active, true); assert.strictEqual(s.daysLeft, 2);
  assert.strictEqual(s.deleteAt, '2027-01-02T12:00:00.000Z');
  const x = abonelik.status('deneme', '2026-11-30T12:00:00Z', now);
  assert.strictEqual(x.active, false); assert.strictEqual(x.daysLeft, 0);
  assert.strictEqual(abonelik.status('deneme', null, now).active, false, 'bitişi olmayan deneme açık kalmamalı');
  // ortam değişkenleri: boş/geçersiz → varsayılan, sınırlar
  assert.strictEqual(abonelik.num('', 30, 7, 365), 30, 'boş değer varsayılana düşmeli');
  assert.strictEqual(abonelik.num('  ', 14, 1, 90), 14);
  assert.strictEqual(abonelik.num('abc', 14, 1, 90), 14);
  assert.strictEqual(abonelik.num('0', 30, 7, 365), 7, 'silme süresi en az 7 gün');
  assert.strictEqual(abonelik.num('-5', 14, 1, 90), 1);
  assert.strictEqual(abonelik.num('21', 14, 1, 90), 21);
  process.env.DENEME_SILME_GUN = ''; process.env.DENEME_GUN = '';
  const t0 = Date.now(); assert.ok(Math.abs(abonelik.trialEnd(t0) - t0 - 14 * 864e5) < 1000, 'boş DENEME_GUN: 14 gün');

  await new Promise(r => mock.listen(MOCK, r));
  const app = spawn(process.execPath, ['server/index.js'], { cwd: path.join(__dirname, '..', '..'), stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, PORT: String(APP), OSRM_URL: `http://localhost:${MOCK}`, GEOCODER_URL: `http://localhost:${MOCK}/` } });
  await new Promise((ok, no) => { app.stdout.on('data', d => /çalışıyor/.test(d) && ok()); setTimeout(() => no(new Error('sunucu açılmadı')), 15000); });
  try {
    const H = { 'X-Requested-With': 'app', 'content-type': 'application/json' };
    // AGB: onaysız kayıt reddedilir, sayfa açılır
    const noAgb = await fetch(B + '/api/kayit', { method: 'POST', headers: H, body: JSON.stringify({ company: 'Ohne AGB GmbH', email: 'oa' + Date.now() + '@ornek.de', password: 'sifre123456' }) });
    assert.strictEqual(noAgb.status, 400); assert.match((await noAgb.json()).error, /AGB/);
    const agbPage = await fetch(B + '/agb'); assert.strictEqual(agbPage.status, 200);
    const agbHtml = await agbPage.text(); assert.match(agbHtml, /ausschließlich an Unternehmer/); assert.match(agbHtml, /14 Tage/);
    const email = 'deneme' + Date.now() + '@ornek.de';
    const r = await fetch(B + '/api/kayit', { method: 'POST', headers: H, body: JSON.stringify({ company: 'Deneme GmbH', email, password: 'sifre123456', agb: true }) });
    assert.strictEqual(r.status, 200); await require('./_turkce')(email);
    const cookie = r.headers.get('set-cookie').split(';')[0];
    const req = (u, o = {}) => fetch(B + u, { ...o, headers: { cookie, ...H, ...(o.headers || {}) } });
    const urow = (await pool.query('SELECT company_id, agb_accepted_at, agb_version FROM users WHERE email=$1', [email])).rows[0];
    const cid = urow.company_id;
    assert.ok(urow.agb_accepted_at && urow.agb_version, 'AGB onayı kaydedilmeli');

    // yeni kayıt: 14 gün deneme
    const a = await (await req('/api/abonelik')).json();
    assert.strictEqual(a.plan, 'deneme'); assert.strictEqual(a.active, true); assert.strictEqual(a.daysLeft, 14);
    const html = await (await req('/planer')).text();
    assert.match(html, /"account":\{"plan":"deneme","active":true/);
    assert.strictEqual((await req('/api/geocode?q=Köln')).status, 200);
    assert.strictEqual((await req('/api/osrm/table/v1/driving/6.9,50.9;7.0,51.0')).status, 200);

    // süre doldu
    await pool.query("UPDATE companies SET trial_ends = now() - interval '1 hour' WHERE id=$1", [cid]);
    const g = await req('/api/geocode?q=Köln');
    assert.strictEqual(g.status, 402); assert.strictEqual((await g.json()).expired, true);
    assert.strictEqual((await req('/api/osrm/table/v1/driving/6.9,50.9;7.0,51.0')).status, 402);
    assert.strictEqual((await req('/api/hanware/belege?datum=2026-12-01')).status, 402);
    assert.strictEqual((await req('/api/state', { method: 'PUT', body: JSON.stringify({ tp_x: 1 }) })).status, 200, 'ayarlar kaydedilebilmeli');
    assert.strictEqual((await req('/api/disa-aktar')).status, 200, 'veriler indirilebilmeli');
    assert.strictEqual((await req('/planer')).status, 200);
    assert.strictEqual((await (await req('/api/abonelik')).json()).active, false);

    // arayüz atlatılsa da (HTML'de active:true) sunucu 402 verir, planlama tahmini mesafeye düşmeden durur
    const day = (() => { const d = new Date(); d.setDate(d.getDate() + 1); if (d.getDay() === 0) d.setDate(d.getDate() + 1); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); })() /* varsayılan teslim günü yarın */, N = Core.norm, dep = 'Werkstr. 1, 50667 Köln';
    const geo = { ['depot|' + N(dep)]: { lat: 50.94, lng: 6.95, level: 'adres' } };
    const cust = {};
    [['1', 'Markt A', 'Weg 1', '50823', 50.95, 6.92], ['2', 'Markt B', 'Weg 2', '50937', 50.92, 6.92], ['3', 'Markt C', 'Weg 3', '51103', 50.94, 7.01]].forEach(([k, n, st, pk, la, ln]) => {
      cust[k] = { cust: k, name: n, street: st, pk, city: 'Köln', country: 'Deutschland', tur: '' }; geo[['de', pk, N('Köln'), N(st)].join('|')] = { lat: la, lng: ln, level: 'adres' }; });
    assert.strictEqual((await req('/api/state', { method: 'PUT', body: JSON.stringify({ tp_setup_done: true, tp_src: 'manual',
      tp_depots: [{ key: 'KÖLN', code: 'KÖ', addr: dep, plan: true }], tp_fleet3: [{ depo: 'KÖLN', plate: 'K AB 1', cap: 7500, drivers: ['A'], on: true }],
      tp_customers: cust, tp_man_orders: { [day]: [{ k: '1', kg: 100 }, { k: '2', kg: 100 }, { k: '3', kg: 100 }] }, tp_geo: geo }) })).status, 200);
    const br = await chromium.launch();
    try {
      const ctx = await br.newContext(); const [cn, cv] = cookie.split('=');
      await ctx.addCookies([{ name: cn, value: cv, url: B }]);
      const p = await ctx.newPage();
      await p.route(B + '/planer', async rt => { const r = await rt.fetch(); const body = (await r.text()).replace('"active":false', '"active":true'); await rt.fulfill({ response: r, body }); });
      await p.goto(B + '/planer'); await p.waitForTimeout(600);
      assert.ok(await p.locator('#trialBar').isHidden() || !/doldu/.test(await p.locator('#trialBar').innerText()), 'test: arayüz atlatılmış olmalı');
      await p.evaluate(() => document.getElementById('manPlan').click()); await p.waitForTimeout(300);
      await p.evaluate(() => document.getElementById('planBtn').click());
      await p.waitForFunction(() => !document.querySelector('#planBtn').disabled, null, { timeout: 30000 });
      await p.waitForTimeout(300);
      assert.match(await p.locator('#status').innerText(), /Deneme süreniz doldu/);
      assert.ok(!/K AB 1/.test(await p.locator('#tours').innerText()), 'plan oluşmamalı');
    } finally { await br.close(); }

    // ücretli paket: tekrar açık
    await pool.query("UPDATE companies SET plan='start' WHERE id=$1", [cid]);
    assert.strictEqual((await req('/api/geocode?q=Köln')).status, 200);

    // temizlik: yalnız süresi 30 günden fazla geçmiş denemeler silinir
    await pool.query("UPDATE companies SET plan='deneme', trial_ends = now() - interval '29 days' WHERE id=$1", [cid]);
    await abonelik.cleanup();
    assert.strictEqual((await pool.query('SELECT 1 FROM companies WHERE id=$1', [cid])).rowCount, 1, '29 gün: silinmemeli');
    await pool.query("UPDATE companies SET plan='pilot', trial_ends = now() - interval '400 days' WHERE id=$1", [cid]);
    await abonelik.cleanup();
    assert.strictEqual((await pool.query('SELECT 1 FROM companies WHERE id=$1', [cid])).rowCount, 1, 'pilot firma silinmemeli');
    await pool.query("UPDATE companies SET plan='deneme', trial_ends = now() - interval '31 days' WHERE id=$1", [cid]);
    await abonelik.cleanup();
    assert.strictEqual((await pool.query('SELECT 1 FROM companies WHERE id=$1', [cid])).rowCount, 0, '31 gün: silinmeli');
    assert.strictEqual((await req('/api/abonelik')).status, 401, 'oturum da kapanmalı');
    console.log('DENEME E2E: tamam');
  } finally { app.kill(); mock.close(); await pool.end(); }
})().catch(e => { console.error(e); process.exit(1); });
