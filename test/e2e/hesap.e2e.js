/* Hesap sayfası: veri dışa aktarma ve hesap silme. Sunucu açıkken: node test/e2e/hesap.e2e.js */
const assert = require('node:assert');
const B = process.env.BASE_URL || 'http://localhost:3000';
const H = { 'X-Requested-With': 'app', 'content-type': 'application/json' };
(async () => {
  const email = 'sil' + Date.now() + '@ornek.de', password = 'sifre123456';
  const r = await fetch(B + '/api/kayit', { method: 'POST', headers: H, body: JSON.stringify({ company: 'Silinecek GmbH', email, password, agb: true }) });
  assert.strictEqual(r.status, 200);
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const req = (u, o = {}) => fetch(B + u, { ...o, headers: { cookie, ...H, ...(o.headers || {}) } });
  assert.strictEqual((await req('/api/state', { method: 'PUT', body: JSON.stringify({ tp_customers: { 1: { name: 'Market A', pk: '50667' } } }) })).status, 200);

  assert.strictEqual((await fetch(B + '/hesap', { redirect: 'manual' })).status, 302, 'girişsiz hesap sayfası açılmamalı');
  assert.strictEqual((await req('/hesap')).status, 200);
  assert.strictEqual((await fetch(B + '/api/disa-aktar')).status, 401);
  const ex = await req('/api/disa-aktar');
  assert.match(ex.headers.get('content-disposition'), /attachment/);
  const j = await ex.json();
  assert.strictEqual(j.company.name, 'Silinecek GmbH');
  assert.strictEqual(j.state.tp_customers[1].name, 'Market A');
  assert.ok(!JSON.stringify(j).includes('scrypt'), 'şifre özeti dışa aktarılmamalı');

  const sil = body => req('/api/hesap-sil', { method: 'POST', body: JSON.stringify(body) });
  assert.strictEqual((await fetch(B + '/api/hesap-sil', { method: 'POST', headers: { ...H, cookie } , body: '{}' })).status, 400);
  assert.strictEqual((await fetch(B + '/api/hesap-sil', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ password, confirm: 'SİL' }) })).status, 403, 'X-Requested-With olmadan reddedilmeli');
  assert.strictEqual((await sil({ password: 'yanlis-sifre', confirm: 'SİL' })).status, 401);
  assert.strictEqual((await sil({ password, confirm: 'sil' })).status, 400);
  const ok = await sil({ password, confirm: 'SİL' });
  assert.strictEqual(ok.status, 200);

  assert.strictEqual((await req('/api/disa-aktar')).status, 401, 'oturum kapanmalı');
  const g = await fetch(B + '/api/giris', { method: 'POST', headers: H, body: JSON.stringify({ email, password }) });
  assert.strictEqual(g.status, 401, 'kullanıcı silinmeli');
  console.log('HESAP E2E: tamam');
})().catch(e => { console.error(e); process.exit(1); });
