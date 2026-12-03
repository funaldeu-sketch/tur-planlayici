/* Deneme süresi: kayıtta 14 gün, süre dolunca rota/adres/Hanware kapalı, veriler açık; süresi çok geçenler silinir.
   Veritabanı gerekir (DATABASE_URL). Çalıştırma: node test/e2e/deneme.e2e.js */
const http = require('http');
const path = require('path');
const assert = require('node:assert');
const { spawn } = require('child_process');
const { pool } = require('../../server/db');
const abonelik = require('../../server/abonelik');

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

  await new Promise(r => mock.listen(MOCK, r));
  const app = spawn(process.execPath, ['server/index.js'], { cwd: path.join(__dirname, '..', '..'), stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, PORT: String(APP), OSRM_URL: `http://localhost:${MOCK}`, GEOCODER_URL: `http://localhost:${MOCK}/` } });
  await new Promise((ok, no) => { app.stdout.on('data', d => /çalışıyor/.test(d) && ok()); setTimeout(() => no(new Error('sunucu açılmadı')), 15000); });
  try {
    const H = { 'X-Requested-With': 'app', 'content-type': 'application/json' };
    const email = 'deneme' + Date.now() + '@ornek.de';
    const r = await fetch(B + '/api/kayit', { method: 'POST', headers: H, body: JSON.stringify({ company: 'Deneme GmbH', email, password: 'sifre123456' }) });
    assert.strictEqual(r.status, 200);
    const cookie = r.headers.get('set-cookie').split(';')[0];
    const req = (u, o = {}) => fetch(B + u, { ...o, headers: { cookie, ...H, ...(o.headers || {}) } });
    const cid = (await pool.query('SELECT company_id FROM users WHERE email=$1', [email])).rows[0].company_id;

    // yeni kayıt: 14 gün deneme
    const a = await (await req('/api/abonelik')).json();
    assert.strictEqual(a.plan, 'deneme'); assert.strictEqual(a.active, true); assert.strictEqual(a.daysLeft, 14);
    const html = await (await req('/uygulama')).text();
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
    assert.strictEqual((await req('/uygulama')).status, 200);
    assert.strictEqual((await (await req('/api/abonelik')).json()).active, false);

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
