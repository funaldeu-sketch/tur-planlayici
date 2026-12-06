const test = require('node:test');
const assert = require('node:assert');
const Core = require('../public/app/core.js');
const { build } = require('../scripts/build-plz.js');

const grid = [
  ['Belge', 'Kunde', 'Name 1', 'Lieferland', 'PLZ', 'Ort', 'Gewicht'],
  ['B1', '100', 'Market A', 'Deutschland', '50667', 'Köln', '300'],
  ['B2', '101', 'Market B', 'DE', '4021', 'Düsseldorf', '200'],
];

test('kayıtlı eşleştirme başlık adlarıyla bulunur, sütun sırası değişse de çalışır', () => {
  const saved = { headerRow: 0, cols: { belge: 0, cust: 1, name: 2, country: 3, pk: 4, city: 5, kg: 6 },
    heads: { belge: 'belge', cust: 'kunde', name: 'name1', country: 'lieferland', pk: 'plz', city: 'ort', kg: 'gewicht' } };
  const swapped = grid.map(r => [r[6], r[5], r[4], r[3], r[2], r[1], r[0]]);
  const r = Core.gridToRows(swapped, saved);
  assert.strictEqual(r.via, 'kayıtlı eşleştirme');
  assert.strictEqual(r.rows.length, 2);
  assert.strictEqual(r.rows[0].name, 'Market A');
  assert.strictEqual(r.rows[0].kg, '300');
});

test('eşleştirme yoksa başlık kendiliğinden tanınır ve eşleşme döner', () => {
  const r = Core.gridToRows(grid, null);
  assert.strictEqual(r.via, 'başlık');
  assert.strictEqual(r.map.pk, 4);
  assert.strictEqual(r.map.kg, 6);
});

test('adres kontrolü: hatalı posta kodu, tanınmayan ülke, posta kodu-şehir uyuşmazlığı', () => {
  Core.setRules({});
  const rows = [
    { cust: '1', name: 'A', country: 'Deutschland', pk: '4021', city: 'Düsseldorf', kg: '1' },
    { cust: '2', name: 'B', country: 'Almanyaa', pk: '50667', city: 'Köln', kg: '1' },
    { cust: '3', name: 'C', country: 'Deutschland', pk: '50667', city: 'Bonn', kg: '1' },
    { cust: '4', name: 'D', country: 'Niederlande', pk: '5154', city: 'AP Elshout', kg: '1' },
    { cust: '5', name: 'E', country: 'Deutschland', pk: '50667', city: 'Köln', kg: '1' },
  ];
  const stops = Core.groupStops(rows, { planned: [], weekday: 1 });
  const plz = { de: { '50667': [50.94, 6.95, 'Köln'] } };
  const by = c => Core.checkStop(stops.find(s => s.cust === c), plz);
  assert.match(by('1')[0].text, /geçersiz \(Almanya, örnek: 50667\)/);
  assert.strictEqual(by('2')[0].code, 'country');
  assert.strictEqual(by('2')[0].guess, 'de');
  assert.strictEqual(stops.find(s => s.cust === '2').cc, 'de');
  // NL posta kodu ama ülke Deutschland: ülke değiştirilmez, yalnız uyarılır
  const nl = Core.checkStop(Core.groupStops([{ cust: '9', name: 'R', country: 'Deutschland', pk: '3074XH', city: 'Rotterdam', kg: '1' }], { planned: [], weekday: 1 })[0], plz);
  assert.match(nl[0].text, /Hollanda posta koduna benziyor, ülkeyi kontrol edin/);
  assert.strictEqual(nl[0].hint, 'nl');
  assert.ok(!by('1')[0].hint, 'DE için 4 hane NL değil, öneri yok');
  assert.match(by('3')[0].text, /şehrine ait değil/);
  assert.deepStrictEqual(by('4'), []);
  assert.deepStrictEqual(by('5'), []);
});

test('GeoNames satırlarından posta kodu tablosu oluşur', () => {
  const txt = 'DE\t50667\tKöln\tNRW\t\t\t\t\t\t50.9\t6.9\t4\nDE\t50667\tKöln Altstadt\tNRW\t\t\t\t\t\t51.0\t7.0\t4\nNL\t5154 AP\tElshout\t\t\t\t\t\t\t51.7\t5.1\t6\n';
  const de = build('DE', txt);
  assert.deepStrictEqual(de['50667'], [50.95, 6.95, 'Köln|Köln Altstadt']);
  assert.ok(build('NL', txt)['5154']);
});

test('Almanca şablon başlıkları (Straße, Gewicht kg) tanınır', () => {
  const tpl = require('../server/vorlage').csv(new Date('2026-12-04T00:00:00Z'));   // BOM ve ; ayırıcı, dosya yüklemedeki gibi
  assert.ok(tpl.startsWith('\uFEFF'));
  const g = Core.gridToRows(Core.splitText(tpl), null);
  assert.strictEqual(g.via, 'başlık');
  for (const f of ['cust', 'name', 'street', 'pk', 'city', 'country', 'tur', 'kg', 'date', 'note']) assert.ok(g.map[f] != null, f + ' sütunu tanınmalı');
  assert.strictEqual(g.rows[0].street, 'Musterstraße 1');
  assert.strictEqual(g.rows[0].kg, '250');
  assert.strictEqual(g.rows[0].date, '04.12.2026');
});

test('posta kodu mesajları Almancada sade', () => {
  const { tx } = require('../public/app/i18n.js');
  assert.strictEqual(tx('Posta kodu "5066" geçersiz (Almanya, örnek: 50667)'), 'PLZ „5066“ ist ungültig (Deutschland, Beispiel: 50667)');
  assert.strictEqual(tx('Posta kodu 99999 mevcut değil (Almanya)'), 'PLZ 99999 gibt es nicht (Deutschland)');
  assert.strictEqual(tx('Posta kodu 50667 "Bonn" şehrine ait değil, şuraya ait: Köln'), 'PLZ 50667 gehört nicht zu „Bonn“, sondern zu Köln');
  assert.strictEqual(tx('Posta kodu "1234AB" geçersiz (Almanya, örnek: 50667). Daha çok Hollanda posta koduna benziyor, ülkeyi kontrol edin.'), 'PLZ „1234AB“ ist ungültig (Deutschland, Beispiel: 50667). Passt eher zu Niederlande, bitte Land prüfen.');
});
