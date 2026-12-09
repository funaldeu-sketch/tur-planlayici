const test = require('node:test');
const assert = require('node:assert');
const Core = require('../public/app/core.js');

const grid = text => Core.gridToRows(Core.splitText(text)).rows;

test('başlıklı tablo okunur, aynı müşterinin belgeleri tek durakta birleşir', () => {
  Core.setRules({});
  const rows = grid('MüsteriNo\tIsim\tÜlke\tPK\tŞehir\tTur\tAğırlık\tBelgeNo\n1\tMarket A\tDeutschland\t50667\tKöln\tKÖLN\t300,5\t11\n1\tMarket A\tDeutschland\t50667\tKöln\tKÖLN\t1.200\t12\n2\tBüfe B\tNiederlande\t5154\tElshout\tNL\t10\t13');
  const stops = Core.groupStops(rows, { tours: Core.parseTours('TUR\tDEPO\nKÖLN\tKÖLN\nNL\tHOLLANDA'), planned: ['KÖLN', 'HOLLANDA'], weekday: 1 });
  assert.strictEqual(stops.length, 2);
  const a = stops.find(s => s.cust === '1');
  assert.strictEqual(a.kg, 1500.5);
  assert.deepStrictEqual(a.belge, ['11', '12']);
  assert.strictEqual(a.depo, 'KÖLN');
  assert.strictEqual(stops.find(s => s.cust === '2').cc, 'nl');
});

test('firma kuralları profilden gelir ve başka firmayı etkilemez', () => {
  const rows = grid('MüsteriNo\tIsim\tÜlke\tPK\tŞehir\tTur\tAğırlık\n7\tMüller GmbH\tDeutschland\t41540\tDormagen\tKÖLN\t100\n8\tSchmidt\tDeutschland\t64546\tMörfelden\tKÖLN\t100');
  const opt = { tours: Core.parseTours('TUR\tDEPO\nKÖLN\tKÖLN'), planned: ['KÖLN'], weekday: 2 };
  Core.setRules({ customerOpen: [{ name: '^muller', pk: '^41540', open: 9 }], pkDepot: { '64546': 'FRANKFURT' } });
  let s = Core.groupStops(rows, opt);
  assert.strictEqual(s.find(x => x.cust === '7').open, 9);
  assert.strictEqual(s.find(x => x.cust === '8').depo, 'FRANKFURT');
  assert.strictEqual(s.find(x => x.cust === '8').include, false); // Frankfurt planlanmıyor
  Core.setRules({});
  s = Core.groupStops(rows, opt);
  assert.strictEqual(s.find(x => x.cust === '7').open, null);
  assert.strictEqual(s.find(x => x.cust === '8').depo, 'KÖLN');
});

test('notlardan teslim saati okunur, ödeme notu yok sayılır', () => {
  const n = Core.parseNote('en geç 10, nakit ödeme');
  assert.strictEqual(n.deadline, 10);
  assert.strictEqual(n.ignored.length, 1);
  assert.strictEqual(Core.parseNote('14.30\'dan sonra').open, 14.5);
});

test('çözücü araç kapasitesini aşmaz ve her durağı bir kez kullanır', () => {
  Core.setRules({});
  const pts = [{ lat: 50.94, lng: 6.96 }];
  const kg = [0];
  for (let i = 0; i < 12; i++) { pts.push({ lat: 50.9 + (i % 4) * 0.08, lng: 6.8 + Math.floor(i / 4) * 0.12 }); kg.push(400); }
  const D = pts.map(a => pts.map(b => Core.hav(a, b) * 1.3)), T = D.map(r => r.map(v => v / 60));
  const veh = [{ cap: 2000, drivers: ['A'] }, { cap: 2000, drivers: ['B'] }, { cap: 3500, drivers: ['C'] }];
  const routes = Core.solve({ pts, D, T, kg, first: pts.map(() => false), veh, maxH: 9, maxHFar: 10, svcH: pts.map((_, i) => i ? 0.25 : 0), mode: 'auto', groups: new Map(), avail: new Set(['a', 'b', 'c']), fix: 25, bigTh: 2800, tourPen: 0, bigPen: 0, departH: 6, openH: 7 });
  const all = routes.flatMap(r => r.stops).sort((a, b) => a - b);
  assert.deepStrictEqual(all, Array.from({ length: 12 }, (_, i) => i + 1));
  for (const r of routes) assert.ok(r.v < 0 || r.kg <= veh[r.v].cap, `tur ${r.kg} kg, araç ${veh[r.v].cap}`);
});

test('decodeText: UTF-8, BOM ve Windows-1252 (Almanca Excel CSV)', () => {
  const Core = require('../public/app/core.js');
  assert.strictEqual(Core.decodeText(Buffer.from('﻿KÖLN;Getränke;Straße', 'utf8')), 'KÖLN;Getränke;Straße');
  assert.strictEqual(Core.decodeText(Buffer.from([0x4b, 0xd6, 0x4c, 0x4e, 0x3b, 0x47, 0x65, 0x74, 0x72, 0xe4, 0x6e, 0x6b, 0x65, 0x3b, 0xdf, 0x80])), 'KÖLN;Getränke;ß€');
});
