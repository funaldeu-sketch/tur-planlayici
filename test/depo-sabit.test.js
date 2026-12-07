// Depo kaynağı: Tur–Depo listesi ("tura sabit") ya da listede yoksa en yakın depo
const test=require('node:test'), assert=require('node:assert');
const Core=require('../public/app/core.js');
const tours={[Core.norm('TOUR A')]:'NORD'};
const rows=[
  {cust:'1', name:'Kunde Eins', pk:'50667', city:'Köln', tur:'TOUR A', kg:'100'},
  {cust:'3', name:'Kunde Drei', pk:'80331', city:'München', tur:'TOUR X', kg:'50'},
];
const opt={tours, planned:['NORD','SÜD'], weekday:-1};
const by=n=>Core.groupStops(rows,opt).find(s=>s.cust===n);
test('tura sabit: listedeki tur deposunu alır', ()=>{ Core.setRules({}); const s=by('1'); assert.equal(s.depo,'NORD'); assert.equal(s.depoSrc,'tour'); });
test('listede olmayan tur: en yakın depoya bırakılır', ()=>{ Core.setRules({}); const s=by('3'); assert.equal(s.depo,''); assert.equal(s.depoSrc,''); assert.equal(s.unknown,true); });
test('firmaya özel müşteri kuralı tur listesinden önce gelir', ()=>{ Core.setRules({customerDepot:[{name:'kundeeins',depot:'SÜD'}]}); const s=by('1'); Core.setRules({}); assert.equal(s.depo,'SÜD'); assert.equal(s.depoSrc,'kunde'); });

test('Tur–Depo listesi: boşlukla yazılmış satırlar, başlık, FEST ve İ/I farkı', ()=>{
  const t='TOUR\tDEPOT\tFEST\nAVUSTURYA FRİSCH KÖLN FEST\nAVUSTURYA TK KÖLN FEST\nGÜNEY EXPRESS köln\nSÜD 2 LAGER MITTE\nTOUR A\tNORD\nB;KÖLN;x\nkaputt';
  const D=['KÖLN','LAGER MITTE','SPEDITION'], r=Core.tourRows(t,D);
  assert.deepStrictEqual(r.rows.map(x=>[x.tour,x.depot,x.fixed]), [['AVUSTURYA FRİSCH','KÖLN',true],['AVUSTURYA TK','KÖLN',true],['GÜNEY EXPRESS','KÖLN',false],['SÜD 2','LAGER MITTE',false],['TOUR A','NORD',false],['B','KÖLN',true]]);
  assert.deepStrictEqual(r.bad, ['kaputt']);
  const m=Core.parseTours(t,D); assert.equal(Core.tourDep(m,'AVUSTURYA FRISCH'),'KÖLN'); assert.equal(Core.tourDep(m,'avusturya frisch'),'KÖLN');
  assert.ok(Core.parseFixed(t,D).has(Core.norm('AVUSTURYA FRISCH')));
  assert.deepStrictEqual(Core.tourRows('TOUR DEPOT FEST\nX UNBEKANNT',D), {rows:[], bad:['X UNBEKANNT']});
});
