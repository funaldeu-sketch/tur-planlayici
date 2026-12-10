/* Konum düzeltmesi: yapıştırılan link/koordinat okuma ve kısa link çözme (sunucuya ağ olmadan, sahte fetch ile) */
const test = require('node:test');
const assert = require('node:assert');
const Core = require('../public/app/core.js');

test('parseLoc: Google Maps linkleri ve koordinatlar', () => {
  const eq = (t, lat, lng) => { const r = Core.parseLoc(t); assert.ok(r && Math.abs(r.lat - lat) < 1e-4 && Math.abs(r.lng - lng) < 1e-4, t + ' → ' + JSON.stringify(r)); };
  eq('https://www.google.com/maps/place/Dom/@50.9412784,6.9560927,17z/data=!3m1!4b1!8m2!3d50.9412784!4d6.9582814', 50.9412784, 6.9582814); // iğne, harita ortası değil
  eq('https://maps.google.com/?q=50.93,6.95', 50.93, 6.95);
  eq('https://www.google.de/maps/@50.94,6.95,15z', 50.94, 6.95);
  eq('https://www.google.com/maps/search/50.93,+6.95', 50.93, 6.95);
  eq('50.93752, 6.96012', 50.93752, 6.96012);
  eq('50,93752; 6,96012', 50.93752, 6.96012);
  eq('50°56\'15.1"N 6°57\'36.4"E', 50.93753, 6.96011);
  eq('52°22\'12.0"N 4°53\'24.0"E', 52.37, 4.89);
  assert.deepStrictEqual(Core.parseLoc('https://maps.app.goo.gl/AbC123'), { short: true });
  for (const t of ['', 'Köln', 'https://www.google.com/maps/place/Hohe+Str.+1,+50667+K%C3%B6ln', '0.0, 0.0', '95.1, 6.9', '12 Kisten']) assert.strictEqual(Core.parseLoc(t), null, t);
});

test('resolveLink: yalnız Google kısa linkleri izlenir, sayfa okunmaz', async () => {
  const { resolveLink } = require('../server/konum.js');
  const hops = { 'https://maps.app.goo.gl/x': 'https://goo.gl/maps/y', 'https://goo.gl/maps/y': 'https://www.google.com/maps/place/A/@50.1,6.1,17z/data=!3d50.2!4d6.2' };
  const seen = [];
  const fake = async (u) => { seen.push(u); return { status: hops[u] ? 302 : 200, headers: { get: () => hops[u] || null }, body: null }; };
  assert.strictEqual(await resolveLink('https://maps.app.goo.gl/x', fake), hops['https://goo.gl/maps/y']);
  assert.deepStrictEqual(seen, ['https://maps.app.goo.gl/x', 'https://goo.gl/maps/y']);
  assert.strictEqual(await resolveLink('https://example.com/x', fake), null);
  assert.strictEqual(await resolveLink('http://maps.app.goo.gl/x', fake), null);
  const evil = async () => ({ status: 302, headers: { get: () => 'https://evil.example/@50,6' }, body: null });
  assert.strictEqual(await resolveLink('https://maps.app.goo.gl/x', evil), null);
});
