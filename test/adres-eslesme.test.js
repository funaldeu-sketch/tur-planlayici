// Adres servisi sonucunun aranan adresle uyuşma kontrolü ve posta kodu bölgesi dışına düşme
const test = require('node:test');
const assert = require('node:assert');
const C = require('../public/app/core.js');

test('sokak adı yazım farkları aynı sayılır, farklı sokak ve başka yer yakalanır', () => {
  const m = (w, g) => { const r = C.addrMatch(w, g); return { street: r.street, place: r.place }; };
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

test('kısaltmalar, NL posta kodu harfleri, şehir önekleri ve sokak türü', () => {
  const m = (w, g, cc) => C.addrMatch(w, g, cc);
  assert.strictEqual(m({ street: 'St.-Martin-Str. 3', pk: '1', city: 'X' }, { street: 'Sankt-Martin-Straße' }).street, true);
  assert.strictEqual(m({ street: 'Dr.-Müller-Str. 3', pk: '1', city: 'X' }, { street: 'Doktor-Müller-Straße' }).street, true);
  assert.strictEqual(m({ street: 'Prof. Kurt Str. 3', pk: '1', city: 'X' }, { street: 'Professor-Kurt-Straße' }).street, true);
  assert.strictEqual(m({ street: 'Bahnhofstr. 1', pk: '1', city: 'X' }, { street: 'Bahnhofsplatz' }).street, false, 'farklı sokak türü');
  assert.strictEqual(m({ street: 'Bahnhofstr. 1', pk: '1', city: 'X' }, { street: 'Bahnhofsstraße' }).street, true);
  assert.strictEqual(m({ street: 'Kerkstraat 18', pk: '5154 AP', city: 'Elshout' }, { street: 'Kerkstraat', postcode: '5154AR', city: 'Heusden' }, 'nl').place, true, 'NL: ilk 4 hane');
  assert.strictEqual(m({ street: 'X 1', pk: '61350', city: 'Bad Homburg' }, { postcode: '36251', city: 'Bad Hersfeld' }).place, false);
  assert.strictEqual(m({ street: 'X 1', pk: '53757', city: 'St. Augustin' }, { postcode: '53754', city: 'Sankt Augustin' }).place, true);
  assert.strictEqual(m({ street: 'X 1', pk: '51465', city: 'Bergisch Gladbach' }, { postcode: '51469', city: 'Bergisch Gladbach' }).place, true);
  assert.strictEqual(m({ street: 'X 1', pk: '47137', city: 'Duisburg-Meiderich/Beeck' }, { postcode: '47138', city: 'Duisburg' }).place, true);
});

test('ev/iş yeri sonucunun adı sokak sayılmaz', () => {
  assert.strictEqual(C.addrMatch({ street: 'Hauptstr. 10', pk: '55288', city: 'Armsheim' }, { type: 'house', name: 'Bäckerei Schmidt', postcode: '55288', city: 'Armsheim' }).street, true, 'sokak alanı yoksa sınanamaz');
  assert.strictEqual(C.addrMatch({ street: 'Hauptstr. 10', pk: '55288', city: 'Armsheim' }, { type: 'street', name: 'Bahnweg', postcode: '55288', city: 'Armsheim' }).street, false);
  assert.strictEqual(C.addrMatch({ street: 'Hauptstr. 10', pk: '55288', city: 'Armsheim' }, { osm_key: 'highway', name: 'Hauptstraße', postcode: '55288' }).street, true);
});

test('posta kodu birebir tutuyorsa pkExact', () => {
  assert.strictEqual(C.addrMatch({ street: 'A 1', pk: '47179', city: 'Duisburg' }, { street: 'A', postcode: '47179', city: 'Duisburg' }).pkExact, true);
  assert.strictEqual(C.addrMatch({ street: 'A 1', pk: '47179', city: 'Duisburg' }, { street: 'A', postcode: '47178', city: 'Duisburg' }).pkExact, false);
});
