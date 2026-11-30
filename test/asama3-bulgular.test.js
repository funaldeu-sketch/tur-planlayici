/* Tester bulguları (PR #2, Aşama 3). Bu testler düzeltme yapılana kadar başarısız olur. */
const test = require('node:test');
const assert = require('node:assert');
const Core = require('../public/app/core.js');

const saved = { headerRow: 0, cols: { belge: 0, cust: 1, name: 2, country: 3, pk: 4, city: 5, kg: 6 },
  heads: { belge: 'beleg', cust: 'kd', name: 'firma', country: 'staat', pk: 'postleitz', city: 'stadt', kg: 'mengekg' } };

test('B1: kayıtlı eşleştirme varken başlıksız CRM kopyası yine doğru okunur', () => {
  const crm = [
    ['100', 'Market A', 'Deutschland', '50667', 'Köln', 'T1', '', '', '', '', '', '300', 'B1', ''],
    ['101', 'Market B', 'Deutschland', '40210', 'Düsseldorf', 'T1', '', '', '', '', '', '200', 'B2', ''],
  ];
  const r = Core.gridToRows(crm, saved);
  assert.strictEqual(r.rows.length, 2, 'ilk satır başlık sanılıp atılmamalı');
  assert.strictEqual(r.rows[0].name, 'Market A');
  assert.strictEqual(r.rows[0].kg, '300');
});

test('B1b: kayıtlı başlıklar bulunamazsa sütun numarasına körlemesine geçilmez', () => {
  const other = [['Artikel', 'Menge', 'Preis', 'x', 'y', 'z', 'w'], ['Tomate', '5', '2,00', '', '', '', '']];
  const r = Core.gridToRows(other, saved);
  assert.notStrictEqual(r.via, 'kayıtlı eşleştirme');
});

test('B2: posta kodu-şehir kontrolü Almanca yazım farkını tanır (Muenchen = München, Koeln = Köln)', () => {
  Core.setRules({});
  const plz = { de: { '80331': [48.1, 11.5, 'München'], '50667': [50.9, 6.9, 'Köln'] } };
  for (const [pk, city] of [['80331', 'Muenchen'], ['50667', 'Koeln']]) {
    const s = Core.groupStops([{ cust: pk, name: 'n', country: 'DE', pk, city, kg: 1 }], { planned: [], weekday: 1 })[0];
    assert.deepStrictEqual(Core.checkStop(s, plz), [], city);
  }
});

test('B3: boşluklu Alman posta kodu ("50 667") hata sayılmaz', () => {
  Core.setRules({});
  const s = Core.groupStops([{ cust: '1', name: 'n', country: 'DE', pk: '50 667', city: 'Köln', kg: 1 }], { planned: [], weekday: 1 })[0];
  assert.deepStrictEqual(Core.checkStop(s, null), []);
});
