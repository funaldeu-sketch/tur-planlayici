/* Sütun tanıma (kullanıcı 11.12.2026: "herkes farklı format kullanır"): başlıkta içerir + içerik */
const test = require('node:test');
const assert = require('node:assert');
const C = require('../public/app/core.js');
const map = g => C.gridToRows(g, null);

test('test raporundaki başlıklar (içerir ile)', () => {
  const r = map([['Lieferschein-Nr.', 'Datum', 'Kunden-Nr.', 'Firma', 'Ansprechpartner', 'Straße + Hausnr.', 'PLZ', 'Ort', 'Land', 'Tourname', 'Gewicht netto (kg)', 'Bemerkung zur Lieferung'],
    ['LS-1', '11.12.2026', 'K9000', 'Müller GmbH', 'Hr. M', 'Hauptstraße 12', '50667', 'Köln', 'Deutschland', 'NORD', '123,5', 'zwischen 8 und 10 Uhr']]);
  assert.deepStrictEqual(r.map, { belge: 0, date: 1, cust: 2, name: 3, street: 5, pk: 6, city: 7, country: 8, tur: 9, kg: 10, note: 11 });
  assert.strictEqual(r.rows[0].kg, '123,5'); assert.deepStrictEqual(C.missingFields(r.map), []);
});

test('İngilizce başlıklar; e-posta/telefon/fiyat sütunları alınmaz', () => {
  const r = map([['Order No', 'Customer ID', 'Customer name', 'E-Mail Adresse', 'Address', 'Zip', 'City', 'Price EUR', 'Weight', 'Remarks'],
    ['A1', 'C1', 'Shop One', 'a@b.de', 'High Street 5', '50667', 'Köln', '99,90', 120.5, 'after 10']]);
  assert.deepStrictEqual(r.map, { belge: 0, cust: 1, name: 2, street: 4, pk: 5, city: 6, kg: 8, note: 9 });
});

test('başlıksız: "PLZ Ort" tek sütun, içerikten', () => {
  const g = ['Müller GmbH', 'Schmitz KG', 'Kiosk Ay', 'Feinkost Yilmaz', 'Markt Berg', 'Imbiss Nord', 'Café Süd', 'Laden West']
    .map((n, i) => [String(1000 + i), n, `Musterweg ${i + 2}`, `${50667 + i} Köln`, i % 3 ? 'NORD' : 'SÜD', (50 + i * 7.25).toFixed(2).replace('.', ','), i % 2 ? 'ab 9 Uhr' : '']);
  const r = map(g);
  assert.strictEqual(r.headerRow, -1);
  assert.strictEqual(r.map.pkcity, 3); assert.strictEqual(r.map.name, 1); assert.strictEqual(r.map.kg, 5); assert.strictEqual(r.map.street, 2);
  assert.deepStrictEqual(C.missingFields(r.map), []);
  assert.strictEqual(r.rows[0].pk, '50667'); assert.strictEqual(r.rows[0].city, 'Köln');
});

test('ağırlık yoksa eksik alan olarak bildirilir; mevcut formatlar değişmez', () => {
  const r = map(C.splitText('Kunde;Adresse;PLZ;Ort;Info\nMüller GmbH;Hauptstr. 1;50667;Köln;\nSchmitz KG;Ringstr. 3;53111;Bonn;vor 10 Uhr\n'));
  assert.deepStrictEqual(C.missingFields(r.map), ['Ağırlık (kg)']);
  const hw = map([['MüsteriNo', 'Irsaliye Ismi1', 'Teslim Ülkesi', 'Teslim PK', 'Teslim Şehri', 'Tur', 'Toplam Ağırlık', 'Belge No'], ['1', 'A', 'Deutschland', '50667', 'Köln', 'NORD', '10,5', 'B1']]);
  assert.deepStrictEqual(hw.map, { cust: 0, name: 1, country: 2, pk: 3, city: 4, tur: 5, kg: 6, belge: 7 });
  const crm = map([['123', 'MÜLLER', 'Deutschland', '50667', 'Köln', 'NORD', '', '', '', '', '', '150', 'LS1', 'n'], ['124', 'SCHMITZ', 'Deutschland', '53111', 'Bonn', 'SÜD', '', '', '', '', '', '80', 'LS2', '']]);
  assert.strictEqual(crm.via, 'CRM sütun sırası'); assert.strictEqual(crm.rows[1].kg, '80');
});

test('tester bulguları (PR 60): PLZ/Ort tek sütun, Preis kg sayılmaz, ayrı Hausnr., kodlu "Kunde" sütunu', () => {
  for (const h of ['PLZ/Ort', 'PLZ Ort', 'Postleitzahl / Ort']) {
    const r = map([['Name', 'Straße', h, 'Gewicht'], ['Müller GmbH', 'Hauptstr. 1', '50667 Köln', '12,5'], ['Schmitz KG', 'Ringstr. 3', '53111 Bonn', '100']]);
    assert.strictEqual(r.headerRow, 0, h); assert.strictEqual(r.map.pkcity, 2, h); assert.deepStrictEqual(C.missingFields(r.map), [], h);
    assert.strictEqual(r.rows[1].city, 'Bonn');
  }
  const pr = map([['Name', 'PLZ', 'Ort', 'Preis', 'Menge'], ['Müller GmbH', '50667', 'Köln', '19,99', 'viel'], ['Schmitz KG', '53111', 'Bonn', '5,50', 'wenig']]);
  assert.strictEqual(pr.map.kg, undefined, 'Preis sütunu kg olmamalı');
  const hn = map([['Name', 'Straße', 'Hausnr.', 'PLZ', 'Ort', 'Gewicht'], ['Müller GmbH', 'Hauptstraße', '12a', '50667', 'Köln', '10']]);
  assert.strictEqual(hn.rows[0].street, 'Hauptstraße 12a');
  const kd = map([['Kunde', 'Kundenname', 'PLZ', 'Ort', 'Gewicht'], ['K3000', 'Müller GmbH', '50667', 'Köln', '10'], ['K3001', 'Schmitz KG', '53111', 'Bonn', '20']]);
  assert.strictEqual(kd.map.cust, 0); assert.strictEqual(kd.map.name, 1);
});

test('başlıksız: 5 haneli müşteri no PLZ sayılmaz', () => {
  const g = ['Müller GmbH', 'Schmitz KG', 'Kiosk Ay', 'Feinkost Yilmaz', 'Markt Berg', 'Imbiss Nord', 'Café Süd', 'Laden West']
    .map((n, i) => [String(20001 + i * 13), n, `Musterweg ${i + 2}`, String(50667 + (i % 3)), 'Köln', (50 + i * 7.25).toFixed(2).replace('.', ',')]);
  const r = map(g); assert.strictEqual(r.map.pk, 3); assert.strictEqual(r.map.city, 4);
});
