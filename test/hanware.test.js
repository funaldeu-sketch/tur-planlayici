/* Hanware bağlantısı: adres denetimi, şifreleme, düzleştirme */
const test = require('node:test');
const assert = require('node:assert');
const H = require('../server/hanware');

test('adres: https zorunlu, /api/v1 ve sondaki / atılır, kullanıcı bilgisi ve sorgu reddedilir', () => {
  assert.strictEqual(H.normBase('https://b2b.ornek.de/HanwareBusinessApi/'), 'https://b2b.ornek.de/HanwareBusinessApi');
  assert.strictEqual(H.normBase(' https://b2b.ornek.de/HanwareBusinessApi/api/v1/ '), 'https://b2b.ornek.de/HanwareBusinessApi');
  for (const u of ['http://b2b.ornek.de', 'ftp://b2b.ornek.de', 'https://u:p@b2b.ornek.de', 'https://b2b.ornek.de/x?y=1', 'kein url'])
    assert.throws(() => H.normBase(u), /Geçerli bir Hanware adresi/, u);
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

test('IP yazılmış adresler (her biçim) iç ağsa reddedilir', () => {
  for (const u of ['https://127.0.0.1/x', 'https://0x7f000001/', 'https://2130706433/', 'https://127.1/', 'https://0.0.0.0/', 'https://[::1]/', 'https://[::ffff:7f00:1]/', 'https://[::ffff:127.0.0.1]/', 'https://[::]/', 'https://10.0.0.5/', 'https://169.254.169.254/', 'https://[fd00::1]/', 'https://[64:ff9b::7f00:1]/', 'https://[2002:7f00:1::]/'])
    assert.throws(() => H.normBase(u), /iç ağ/, u);
  assert.strictEqual(H.normBase('https://8.8.8.8/api'), 'https://8.8.8.8/api');
  assert.strictEqual(H.normBase('https://[2a01:4f8::1]/api'), 'https://[2a01:4f8::1]/api');
});

test('Alman biçimli sayılar', () => {
  assert.strictEqual(H.num('1,5'), 1.5); assert.strictEqual(H.num('1.234,5'), 1234.5); assert.strictEqual(H.num('1.234'), 1234); assert.strictEqual(H.num(2.25), 2.25);
  assert.ok(isNaN(H.num('')));
});
