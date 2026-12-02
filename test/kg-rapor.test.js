const test = require('node:test');
const assert = require('node:assert');
const Core = require('../public/app/core.js');
// Korunan firma adı kodda düz yazılmaz (depo herkese açık)
const GIZLI = new RegExp(Buffer.from('dHVuYQ==', 'base64').toString(), 'i');

const K = {
  total: 'top',
  rows: [['top', 'TOPLAM'], ['ana', 'ANA DEPO'], ['b', 'B DEPO'], ['self', 'KENDİSİ ALIYOR'], ['sped', 'SPEDİSYON']],
  rules: [
    { tour: 'abholung|selbst', add: ['ana', 'self'] },
    { tour: '^sp', add: ['ana', 'sped'] },
    { depot: 'Spedition', add: ['ana', 'sped'] },
    { depot: 'B-Stadt', add: ['b'] },
    { add: ['ana'] },
  ],
};

test('kg raporu: kurallar sırayla, ilk eşleşen uygulanır', () => {
  const stops = [
    { tur: 'Selbstabholung', kg: 10, depo: 'B-Stadt' },
    { turs: ['SP Nord'], kg: 20, depo: 'X' },
    { tur: 'T1', kg: 30, depo: 'spedition' },
    { tur: 'T2', kg: 40, depo: 'B-STADT' },
    { tur: 'T3', kg: 50.4, depo: 'Merkez' },
  ];
  assert.deepStrictEqual(Core.kgReport(stops, K), [['TOPLAM', 150.4], ['ANA DEPO', 110.4], ['B DEPO', 40], ['KENDİSİ ALIYOR', 10], ['SPEDİSYON', 50]]);
});

test('kg raporu: profilde yoksa ya da bozuksa null (genel rapor kullanılır)', () => {
  assert.strictEqual(Core.kgReport([], undefined), null);
  assert.strictEqual(Core.kgReport([], 'ozel'), null);
  assert.strictEqual(Core.kgReport([], { rows: [] }), null);
});

test('kg raporu: hatalı desen çökertmez, hiçbir şeyle eşleşmez', () => {
  const r = Core.kgReport([{ tur: 'a', kg: 5 }], { total: 't', rows: [['t', 'T'], ['x', 'X'], ['d', 'D']], rules: [{ tour: '(', add: ['x'] }, { add: ['d'] }] });
  assert.deepStrictEqual(r, [['T', 5], ['X', 0], ['D', 5]]);
});

test('herkese açık kodda firmaya özel isim kalmadı', () => {
  const fs = require('fs'), path = require('path');
  const root = path.join(__dirname, '..');
  const files = [];
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!['node_modules', 'private', '.git', 'plz'].includes(e.name)) walk(p); }
    else if (/\.(js|html|css|json|md|sql|sh|yml|svg)$/.test(e.name) && !/package-lock/.test(e.name)) files.push(p);
  });
  walk(root);
  const bad = files.filter(f => GIZLI.test(fs.readFileSync(f, 'utf8')));
  assert.deepStrictEqual(bad.map(f => path.relative(root, f)), []);
});
