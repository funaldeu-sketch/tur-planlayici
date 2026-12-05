// Adres servisi sonucunun aranan adresle uyuşma kontrolü ve posta kodu bölgesi dışına düşme
const test = require('node:test');
const assert = require('node:assert');
const C = require('../public/app/core.js');

test('sokak adı yazım farkları aynı sayılır, farklı sokak ve başka yer yakalanır', () => {
  const m = (w, g) => C.addrMatch(w, g);
  assert.deepStrictEqual(m({ street: 'Hagenauerstr. 57', pk: '47137', city: 'Duisburg' }, { street: 'Hagenauer Straße', postcode: '47137', city: 'Duisburg' }), { street: true, place: true });
  assert.deepStrictEqual(m({ street: 'Bahnhof Str.43-45', pk: '58095', city: 'Hagen' }, { street: 'Bahnhofstraße', postcode: '58095', city: 'Hagen' }), { street: true, place: true });
  assert.strictEqual(m({ street: 'Bahnhof Str. 11', pk: '53773', city: 'Hennef (Sieg)' }, { street: 'Bahnhofstraße', postcode: '53111', city: 'Hennef' }).place, true, 'şehir tutarsa PK farkı sorun değil');
  assert.strictEqual(m({ street: 'Ruselstr. 18', pk: '94469', city: 'Deggendorf' }, { street: 'Ruselstraße', postcode: '94505', city: 'Bernried' }).place, false);
  assert.strictEqual(m({ street: 'Mühlenstr. 69', pk: '47137', city: 'Duisburg' }, { street: 'Mühlheimer Straße', postcode: '47137', city: 'Duisburg' }).street, false);
  assert.deepStrictEqual(m({ street: 'Weg 1', pk: '1', city: 'X' }, {}), { street: true, place: true }, 'servis bilgi vermezse sınanamaz');
});

test('posta kodu bölgesi dışına düşen nokta işaretlenir, kırsal büyük bölgede yanlış alarm yok', () => {
  const T = { 47137: [51.48, 6.76], 47138: [51.47, 6.79], 94469: [48.83, 12.96], 94505: [48.80, 13.02] };
  assert.strictEqual(C.pkOutside({ lat: 51.481, lng: 6.762 }, '47137', T).out, false);
  assert.strictEqual(C.pkOutside({ lat: 48.80, lng: 13.02 }, '94469', T).out, true);
  assert.strictEqual(C.pkOutside({ lat: 48.86, lng: 12.90 }, '94469', T).out, false);
  assert.strictEqual(C.pkOutside({ lat: 1, lng: 1 }, '00000', T), null);
});
