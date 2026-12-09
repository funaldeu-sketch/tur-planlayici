const test = require('node:test');
const assert = require('node:assert');
const w = require('../server/wegwerf');

test('wegwerf: liste yüklü, alt alan adı yakalanır, ücretsiz posta servisleri serbest', () => {
  assert.ok(w._boyut() > 1000);
  assert.ok(w.wegwerf('a@mailinator.com')); assert.ok(w.wegwerf('a@x.mailinator.com'));
  for (const e of ['a@gmail.com', 'a@gmx.de', 'a@web.de', 'a@t-online.de', 'a@firma-mailinator.com.de']) assert.ok(!w.wegwerf(e), e);
});
test('wegwerf: güncelleme zamanlayıcısı Node sınırının altında (aşarsa her 1 ms çalışır)', () => {
  assert.ok(w.KONTROL_MS <= 2 ** 31 - 1);
  assert.ok(w.gerekli(Date.now()), 'açılışta bir kez indirilir');
});
test('wegwerf: üretimde zamanlayıcı taşma uyarısı yok, başlangıçta indirme yok', async () => {
  const { spawnSync } = require('node:child_process');
  const r = spawnSync(process.execPath, ['-e', "require('./server/wegwerf').startGuncelleme(); setTimeout(()=>{}, 300)"],
    { cwd: require('path').join(__dirname, '..'), env: { ...process.env, NODE_ENV: 'production', WEGWERF_URL: 'http://127.0.0.1:9/x' }, encoding: 'utf8' });
  assert.ok(!/TimeoutOverflowWarning/.test(r.stderr), r.stderr);
  assert.ok(!/yenilen/.test(r.stdout + r.stderr), 'ilk indirme 60 sn sonra olmalı');
});
