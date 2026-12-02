/* Hanware bağlantısı: adres denetimi, şifreleme, düzleştirme */
const test = require('node:test');
const assert = require('node:assert');
const H = require('../server/hanware');

test('adres: https zorunlu, /api/v1 ve sondaki / atılır, kullanıcı bilgisi ve sorgu reddedilir', () => {
  assert.strictEqual(H.normBase('https://b2b.ornek.de/HanwareBusinessApi/'), 'https://b2b.ornek.de/HanwareBusinessApi');
  assert.strictEqual(H.normBase(' https://b2b.ornek.de/HanwareBusinessApi/api/v1/ '), 'https://b2b.ornek.de/HanwareBusinessApi');
  assert.strictEqual(H.normBase('http://b2b.ornek.de'), null);
  assert.strictEqual(H.normBase('ftp://b2b.ornek.de'), null);
  assert.strictEqual(H.normBase('https://u:p@b2b.ornek.de'), null);
  assert.strictEqual(H.normBase('https://b2b.ornek.de/x?y=1'), null);
  assert.strictEqual(H.normBase('kein url'), null);
});

test('iç ağ adresleri tanınır', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1'])
    assert.ok(H.privateIp(ip), ip);
  for (const ip of ['8.8.8.8', '172.32.0.1', '93.184.216.34', '2a01:4f8::1'])
    assert.ok(!H.privateIp(ip), ip);
});

test('şifreleme: geri çözülür, her seferinde farklı, bozulursa hata', () => {
  const a = H.encrypt('Gizli!Şifre123'), b = H.encrypt('Gizli!Şifre123');
  assert.notStrictEqual(a, b);
  assert.ok(!a.includes('Gizli'));
  assert.strictEqual(H.decrypt(a), 'Gizli!Şifre123');
  const bad = a.slice(0, -4) + (a.slice(-4) === 'AAAA' ? 'BBBB' : 'AAAA');
  assert.throws(() => H.decrypt(bad));
});

test('düzleştirme: iç içe alanlar açılır, listeler atlanır, ISO tarih gg.aa.yyyy olur', () => {
  const r = H.flat({ belegnummer: 300719, name1: 'Müller GmbH', lieferdatum: '2026-12-03T00:00:00', plz: '50667',
    lieferadresse: { ort: 'Köln', strasse: 'Domstr. 1' }, positionen: [{ id: 1 }], bemerkung: null });
  assert.deepStrictEqual(r, { belegnummer: 300719, name1: 'Müller GmbH', lieferdatum: '03.12.2026', plz: '50667', lieferadresse_ort: 'Köln', lieferadresse_strasse: 'Domstr. 1', bemerkung: '' });
});
