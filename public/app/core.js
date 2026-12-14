/* ================= Saf mantık (test edilebilir) ================= */
const Core = (() => {
const COUNTRY = {deutschland:'de',germany:'de',almanya:'de',de:'de',d:'de',niederlande:'nl',netherlands:'nl',hollanda:'nl',nederland:'nl',nl:'nl',frankreich:'fr',france:'fr',fransa:'fr',fr:'fr',belgien:'be',belgium:'be',belcika:'be',belgique:'be',be:'be',osterreich:'at',oesterreich:'at',austria:'at',avusturya:'at',at:'at',schweiz:'ch',isvicre:'ch',ch:'ch',norwegen:'no',norway:'no',norvec:'no',no:'no',danemark:'dk',danimarka:'dk',dk:'dk',luxemburg:'lu',luksemburg:'lu',lu:'lu',polen:'pl',polonya:'pl',pl:'pl',italien:'it',italya:'it',it:'it',tschechien:'cz',cz:'cz',schweden:'se',isvec:'se',se:'se',spanien:'es',ispanya:'es',es:'es'};
const COUNTRY_NAME = {de:'Deutschland',nl:'Niederlande',fr:'Frankreich',be:'Belgien',at:'Österreich',ch:'Schweiz',no:'Norwegen',dk:'Dänemark',lu:'Luxemburg',pl:'Polen',it:'Italien',cz:'Tschechien',se:'Schweden',es:'Spanien'};
const norm = s => String(s??'').toLowerCase().replace(/ı/g,'i').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,'');
const cc = s => COUNTRY[norm(s)] || null;
/* yer adı karşılaştırması: Almanca yazım farkları (München = Muenchen, Straße = Strasse) */
const normPlace = s => norm(String(s??'').toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss'));
function num(v){ if(typeof v==='number') return v; let s=String(v??'').trim().replace(/\s/g,''); if(!s) return 0;
  if(s.includes(',')) s=s.replace(/\./g,'').replace(',','.'); else if(/^-?\d{1,3}(\.\d{3})+$/.test(s)) s=s.replace(/\./g,'');
  const n=parseFloat(s); return isFinite(n)?n:0; }
const ALIAS = {
  cust:['musterinumarasi','musterino','musterinr','kundennr','kundennummer','customerno','kdnr','musteri no'],
  name:['isim1','isim','irsaliyeismi1','irsaliyeismi','musteriadi','musteri','unvan','name','name1','kunde','firma','customer'],
  country:['teslimulkesi','ulke','land','country','lieferland'],
  pk:['teslimpk','pk','plz','postakodu','postcode','zip','postleitzahl'],
  city:['teslimsehri','sehir','ort','stadt','city','lieferort'],
  street:['teslimcaddesi','cadde','teslimadresi','teslimadres','adres','adresse','strasse','street','teslimsokak','lieferadresse','strasseundhausnr','strae','straeundhausnr','strasseundhausnummer','straeundhausnummer','anschrift'],  // norm() ß'yi düşürür: Straße → strae
  tur:['tur','tour','route','tourname'],
  kg:['toplamagirlik','agirlik','gewicht','gesamtgewicht','gewichtberechnet','bruttogewicht','gewichtbrutto','nettogewicht','weight','kg','brutto','gewichtkg','gewichtinkg','kgbrutto'],
  belge:['belgenumarasi','belgeno','belegnr','belegnummer','lieferschein','belge'],
  date:['teslimtarihi','belgetarihi','lieferdatum','tarih','datum'],
  note:['not','notiz','bemerkung','note','aciklama']
};
/* Metin dosyası baytları: UTF-8 değilse Windows-1252 (Almanca Excel'in "CSV (Trennzeichen-getrennt)" kaydı) */
function decodeText(buf){ const u8=buf instanceof Uint8Array? buf : new Uint8Array(buf);
  try{ return new TextDecoder('utf-8',{fatal:true}).decode(u8).replace(/^\uFEFF/,''); }
  catch(e){ try{ return new TextDecoder('windows-1252').decode(u8); }catch(e2){ return new TextDecoder('latin1').decode(u8); } } }
function splitText(text){
  const lines=text.replace(/\r/g,'').split('\n').filter(l=>l.trim());
  if(!lines.length) return [];
  const sep = lines[0].includes('\t') ? '\t' : ([';',','].map(s=>[s,lines[0].split(s).length]).sort((a,b)=>b[1]-a[1])[0][0]);
  return lines.map(l=>{ if(sep==='\t') return l.split('\t').map(c=>c.trim());
    const out=[]; let cur='',q=false; for(const ch of l){ if(ch==='"'){q=!q;continue;} if(ch===sep&&!q){out.push(cur);cur='';} else cur+=ch; } out.push(cur); return out.map(c=>c.trim()); });
}
/* Sipariş tablosunun alanları (sütun eşleştirme ekranı için) */
const FIELDS=[['cust','Müşteri no'],['name','Müşteri adı',1],['country','Ülke'],['pk','Posta kodu',1],['city','Şehir',1],['pkcity','Posta kodu + şehir (tek sütun)'],['street','Sokak / adres'],['hnr','Ev no (ayrı sütun)'],['tur','Tur'],['kg','Ağırlık (kg)',1],['belge','Belge no'],['date','Teslim tarihi'],['note','Not']];
/* Eksik zorunlu alanlar: "PLZ + Ort" tek sütunsa posta kodu ve şehir sayılır */
function missingFields(map){ const m=map||{}; return FIELDS.filter(f=>f[2] && m[f[0]]==null && !(m.pkcity!=null && (f[0]==='pk'||f[0]==='city'))).map(f=>f[1]); }
const PKCITY=/^\s*((?:[A-Z]{1,2}\s?-\s?)?\d{4,5}(?:\s?[A-Z]{2}(?![a-zäöüß]))?)[\s,]+(\S.*)$/;
const rowsFrom=(grid,h,map)=>grid.slice(h+1).map(r=>{ const o={}; for(const k in map) if(k!=='pkcity' && k!=='hnr') o[k]=r[map[k]]??'';
  if(map.hnr!=null){ const n=String(r[map.hnr]??'').trim(); if(n) o.street=(String(o.street??'').trim()+' '+n).trim(); }
  if(map.pkcity!=null){ const v=String(r[map.pkcity]??'').trim(), m=v.match(PKCITY); if(map.pk==null) o.pk=m? m[1].replace(/^[A-Z]{1,2}\s?-\s?/,'') : ''; if(map.city==null) o.city=m? m[2].trim() : v; }
  return o; }).filter(o=>Object.values(o).some(v=>String(v).trim()!==''));
/* Sütun tanıma (kullanıcı 11.12.2026: "herkes farklı format kullanır"):
   1) başlık adı: tam eşleşme (ALIAS) ya da içinde geçen kelime ("Gewicht netto (kg)", "Straße + Hausnr.", "Bemerkung zur Lieferung")
   2) içerik: 5 haneli sayı = PLZ, ondalık sayı = kg, tarih, ülke adı, "Sokak 12" = adres, az çeşitli metin = tur …
   Bir sütun tek alana verilir. Sonuç kullanıcıya önizlemede gösterilir ve onaylanınca firma için kaydedilir. */
const HEAD_RE={
  cust:/(kunden|kunde|kd|customer|debitor|musteri|klant|client)(nr|nummer|no|number|num|id|code)|^(kdnr|kunr|debitor|debitornr|knr)$/,
  belge:/lieferschein|beleg|auftrag|bestell|order|rechnung|invoice|belge|dokument|document|vorgang|siparisno|irsaliye(no|numarasi)/,
  date:/datum|date|tarih|liefertag|termin/,
  pkcity:/(plz|postleitzahl|zip|postcode|postakodu|^pk).*(ort|stadt|city|town|sehir|plaats)|(ort|stadt|city|sehir).*(plz|zip|postleitzahl)/,
  pk:/plz|postleitzahl|zip|postcode|postalcode|postakodu|^pk$|postcod/,
  hnr:/^(hausnr|hausnummer|hnr|housenumber|huisnummer|hausnrzusatz|nr|no|kapino)$/,
  kg:/gewicht|weight|agirlik|kilo|tonnage|(^|[^a-z])kg([^a-z]|$)/,
  country:/^land$|lieferland|landescode|country|ulke|pays|^staat$|laendercode|landcode/,
  tur:/^tour|tour$|tourname|tournr|^tur$|^tur(adi|no)|route|rota|^fahrt|liefertour|gebiet/,
  note:/bemerk|hinweis|notiz|note|info|kommentar|comment|aciklama|remark|anmerkung|opmerking|vermerk/,
  street:/strasse|strae|street|adres|anschrift|cadde|sokak|straat|lieferadr/,
  city:/^ort$|^ort[^a-z]|lieferort|ortsname|stadt|city|town|plaats|sehir|^ville|gemeinde|wohnort/,
  name:/name|firma|kunde|customer|empf|unvan|isim|company|klant|adressat|bezeichnung|client|abnehmer/,
};
const HEAD_ORDER=['cust','belge','date','pkcity','pk','kg','country','tur','note','street','hnr','city','name'];
const RE_CODE=/^[A-Za-z]{0,4}[-\/ ]?\d{2,}[A-Za-z]?$/;
const codeShare=vals=>{ const v=vals.map(x=>String(x??'').trim()).filter(Boolean); return v.length? v.filter(x=>RE_CODE.test(x)).length/v.length : 0; };
const HEAD_BAD=/mail|telefon|phone|^tel|tel$|fax|webseite|website|^url|preis|price|betrag|summe|^eur|eur$|wert$|^ust|mwst|steuer|iban|ansprech|kontakt|telefoon/;
function headScore(raw, k){ const h=norm(raw); if(!h) return 0; if(ALIAS[k] && ALIAS[k].includes(h)) return 3;
  const low=String(raw).toLowerCase(); if(HEAD_BAD.test(h) && !(k==='kg' && /gewicht|weight|kg/.test(h))) return 0;
  return HEAD_RE[k].test(k==='kg'? low : h)? 2 : 0; }
const RE_PK=/^(\d{5}|\d{4}\s?[A-Za-z]{2}|[A-Z]{1,2}-\d{4,5})$/, RE_PK4=/^\d{4}$/, RE_DATE=/^(\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4}|\d{4}-\d{2}-\d{2})/, RE_STREET=/[a-zäöüßşçğı]{3,}\.?\s*\d{1,4}\s?[a-z]?(\s*[-\/]\s*\d{1,4}[a-z]?)?$/i;
function colProfile(vals){
  const v=vals.map(x=>typeof x==='number'? x : String(x??'').trim()).filter(x=>x!=='' ), n=v.length; if(!n) return null;
  const share=f=>v.filter(f).length/n, str=x=>String(x);
  const isNum=x=>typeof x==='number' || /^-?\d{1,3}([.]\d{3})*(,\d+)?$|^-?\d+([.,]\d+)?$/.test(str(x));
  const uniq=new Set(v.map(x=>norm(x))).size/n;
  return { n, uniq,
    pk: share(x=>RE_PK.test(str(x))) + (share(x=>RE_PK4.test(str(x)))>0.8 && uniq>0.2? 0.6 : 0),
    pkcity: share(x=>PKCITY.test(str(x)) && /[a-zäöüß]{2}/i.test(str(x).replace(/^\S+/,''))),
    num: share(isNum), dec: share(x=>typeof x==='number'? !Number.isInteger(x) : /[.,]\d{1,3}$/.test(str(x)) && !/^\d{1,3}\.\d{3}$/.test(str(x))),
    big: share(x=>isNum(x) && Math.abs(num(x))>=40000),
    date: share(x=>RE_DATE.test(str(x)) || (typeof x==='number' && x>40000 && x<60000 && Number.isInteger(x))),
    country: share(x=>!!cc(x) && str(x).length>=2),
    street: share(x=>RE_STREET.test(str(x))),
    alpha: share(x=>typeof x!=='number' && /[a-zäöüßşçğı]{2}/i.test(str(x))),
    time: share(x=>/\b\d{1,2}[.:]\d{2}\b|\buhr\b|\banruf|\bvor\b|\bnach\b|\bab\b|\bbis\b|saat|arayın/i.test(str(x))),
    len: v.reduce((a,x)=>a+str(x).length,0)/n };
}
function detectCols(grid){
  const G=grid.slice(0,60), width=Math.max(0,...G.map(r=>r.length));
  let best=null;
  for(let h=-1; h<Math.min(5,G.length); h++){
    const head=h>=0? G[h]: [], body=G.slice(h+1).filter(r=>r.some(c=>String(c??'').trim()!==''));
    if(!body.length) continue;
    const map={}, how={}, used=new Set();
    // 1) başlık adı
    const colVals=i=>body.map(r=>r[i]);
    if(h>=0) for(const k of HEAD_ORDER){ let bi=-1, bs=0;
      for(let i=0;i<width;i++){ if(used.has(i)) continue; let sc=headScore(head[i],k);
        // "Kunde" sütununda K3000 gibi kodlar varsa o sütun müşteri no'dur, ad değil
        if(sc && k==='name' && codeShare(colVals(i))>0.8){ if(map.cust==null){ map.cust=i; how.cust='content'; used.add(i); } continue; }
        // "Nr" yalnız sokak sütununun hemen sağındaysa ev no
        if(sc && k==='hnr' && /^(nr|no)$/.test(norm(head[i])) && map.street!==i-1) continue;
        if(sc>bs){ bs=sc; bi=i; } }
      if(bi>=0){ map[k]=bi; how[k]=bs===3?'head':'contains'; used.add(bi); } }
    // başlığı "PLZ" olsa da içerik "50667 Köln" ise tek sütun PLZ + Ort
    if(map.pk!=null && map.city==null){ const pp=colProfile(colVals(map.pk)); if(pp && pp.pkcity>=0.8){ map.pkcity=map.pk; delete map.pk; how.pkcity=how.pk; delete how.pk; } }
    // başlık satırı sayılması için en az 2 başlık tanınmalı ve satır veri gibi görünmemeli (posta kodu, sayı, tarih)
    if(h>=0 && Object.keys(map).length<2) continue;
    if(h>=0 && head.filter(c=>typeof c==='number' || RE_PK.test(String(c).trim()) || PKCITY.test(String(c)) || RE_DATE.test(String(c).trim()) || /^-?\d+([.,]\d+)?$/.test(String(c).trim())).length>=2) continue;
    // 2) içerik: kalan sütunlar
    // fiyat, telefon, e-posta gibi başlıklı sütunlar içerikten de alınmaz
    const P=[]; for(let i=0;i<width;i++) P[i]=used.has(i) || (h>=0 && HEAD_BAD.test(norm(head[i]))) ? null : colProfile(body.map(r=>r[i]));
    const take=(k,score,min)=>{ if(map[k]!=null) return; let bi=-1, bs=min; P.forEach((p,i)=>{ if(!p || used.has(i)) return; const sc=score(p,i); if(sc>bs){ bs=sc; bi=i; } }); if(bi>=0){ map[k]=bi; how[k]='content'; used.add(bi); } };
    take('date', p=>p.date, 0.8);
    if(map.pk==null && map.city==null) take('pkcity', p=>p.pkcity, 0.8);
    // PLZ: yanında şehir adı olan, tekrar edebilen sütun (5 haneli müşteri numaraları hep farklıdır ve yanında şehir yoktur)
    if(map.pkcity==null) take('pk', (p,i)=>p.pk*(p.alpha<0.3?1:0) + (P[i+1] && P[i+1].alpha>0.8 && P[i+1].street<0.3 ? 0.3 : 0) - (p.uniq>=0.99 && p.n>=8 ? 0.2 : 0), 0.8);
    take('cust', (p,i)=>{ const c=codeShare(body.map(r=>r[i])); return c>0.9 && p.uniq>0.6 && p.dec<0.2 ? c : 0; }, 0.9);
    take('country', p=>p.country*(p.uniq<0.5||p.n<4?1:0.5), 0.8);
    take('street', p=>p.street, 0.6);
    take('kg', p=>p.num>=0.9 && p.big<0.05 && p.pk<0.5 ? p.dec+0.5 : 0, 0.5);
    if(map.city==null && map.pkcity==null){ const pk=map.pk; if(pk!=null && P[pk+1] && !used.has(pk+1) && P[pk+1].alpha>0.8 && P[pk+1].street<0.3){ map.city=pk+1; how.city='content'; used.add(pk+1); } else take('city', p=>p.alpha>0.9 && p.street<0.2 && p.len<30 && p.uniq<0.9 ? 1-p.uniq/2 : 0, 0.5); }
    take('name', p=>p.alpha>0.8 && p.street<0.3 && p.time<0.2 && p.len>=4 ? p.uniq+(p.len>8?0.2:0) : 0, 0.5);
    take('note', p=>p.time>=0.2 && p.alpha>0.5 ? p.time : 0, 0.2);
    take('tur', p=>p.alpha>0.6 && p.uniq<0.35 && p.len<25 && p.n>=6 ? 1-p.uniq : 0, 0.6);
    const miss=missingFields(map).length, hits=Object.keys(map).length, head2=Object.values(how).filter(x=>x!=='content').length;
    const sc=(4-miss)*100 + head2*10 + hits;
    if(!best || sc>best.sc) best={sc, headerRow:h, map, how};
  }
  return best;
}
/* saved: firmanın kaydettiği eşleştirme {headerRow, cols:{alan:sütunNo}, heads:{alan:normBaşlık}} */
function gridToRows(grid, saved){
  if(saved && saved.cols && saved.cols.name!=null){
    // önce kayıtlı başlık adlarıyla ara (sütun sırası değişmiş olabilir), olmazsa kayıtlı sütun numaraları
    if(saved.heads && Object.keys(saved.heads).length){
      for(let h=0; h<Math.min(5,grid.length); h++){
        const head=grid[h].map(norm), map={}; let ok=true;
        for(const k in saved.heads){ const i=head.indexOf(saved.heads[k]); if(i<0){ ok=false; break; } map[k]=i; }
        if(ok) return {via:'kayıtlı eşleştirme', rows:rowsFrom(grid,h,map), headerRow:h, map};
      }
    }
    // başlık adı kayıtlıysa ve bulunamadıysa sütun numaralarına körlemesine geçilmez (başlıksız kopya ya da başka dosya olabilir)
    else if(saved.headerRow!=null && saved.headerRow<grid.length){
      const width=Math.max(0,...grid.slice(0,10).map(r=>r.length));
      if(Object.values(saved.cols).every(i=>i<width)) return {via:'kayıtlı eşleştirme', rows:rowsFrom(grid,saved.headerRow,saved.cols), headerRow:saved.headerRow, map:{...saved.cols}};
    }
  }
  // 1) başlık adları (tam ya da içinde geçen kelime) + içerik; zorunlu alanların hepsi bulunduysa
  const det=detectCols(grid);
  if(det && det.headerRow>=0 && det.map.name!=null) return {via:'başlık', rows:rowsFrom(grid,det.headerRow,det.map), headerRow:det.headerRow, map:det.map, how:det.how};
  // 2) başlıksız CRM kopyası: ülke sütununa göre konum
  const rows=[]; let map=null;
  for(const r of grid){
    const ci=r.findIndex((c,i)=>i>=1 && cc(c) && String(c).length>=2);
    if(ci<1) continue;
    if(!map){ map={name:ci-1,country:ci,pk:ci+1,city:ci+2,tur:ci+3,kg:ci+9,belge:ci+10,note:ci+11}; if(ci>=2) map.cust=ci-2; }
    const g=i=>r[ci+i]??'';
    const cust = ci>=2 ? r[ci-2] : '';
    rows.push({cust, name:r[ci-1], country:r[ci], pk:g(1), city:g(2), tur:g(3), kg:g(9), belge:g(10), note:g(11)});
  }
  if(map){ const width=Math.max(0,...grid.map(r=>r.length)); for(const k in map) if(map[k]>=width) delete map[k]; }
  if(rows.length || !det) return {via:'CRM sütun sırası', rows, headerRow:-1, map};
  // 3) tanınan kadarı: eksik alanlar önizlemede seçilir
  return {via:det.headerRow>=0? 'başlık' : 'içerik', rows:det.map.name!=null? rowsFrom(grid,det.headerRow,det.map) : [], headerRow:det.headerRow, map:det.map, how:det.how};
}
/* Posta kodu biçimleri (ülkeye göre) */
const PK_RE={de:/^\d{5}$/,at:/^\d{4}$/,ch:/^\d{4}$/,li:/^\d{4}$/,nl:/^\d{4}\s?[a-z]{2}$|^\d{4}$/i,be:/^\d{4}$/,lu:/^(l-?)?\d{4}$/i,dk:/^\d{4}$/,no:/^\d{4}$/,fr:/^\d{5}$/,it:/^\d{5}$/,es:/^\d{5}$/,pl:/^\d{2}-?\d{3}$/,cz:/^\d{3}\s?\d{2}$/,se:/^\d{3}\s?\d{2}$/};
// Kullanıcıya gösterilen ülke adı (kaynak Türkçe; arayüz sözlüğü Almancaya çevirir) ve örnek posta kodu
const COUNTRY_TR={de:'Almanya',nl:'Hollanda',fr:'Fransa',be:'Belçika',at:'Avusturya',ch:'İsviçre',no:'Norveç',dk:'Danimarka',lu:'Lüksemburg',pl:'Polonya',it:'İtalya',cz:'Çekya',se:'İsveç',es:'İspanya'};
const PK_EX={de:'50667',at:'1010',ch:'8001',li:'9490',nl:'1234 AB',be:'1000',lu:'L-1234',dk:'2100',no:'0150',fr:'75001',it:'00118',es:'28001',pl:'00-950',cz:'110 00',se:'111 22'};
const ccName=c=>COUNTRY_TR[c]||String(c||'').toUpperCase();
function guessCc(pk){ const p=String(pk||'').trim(); if(/^\d{5}$/.test(p)) return 'de'; if(/^\d{4}\s?[A-Za-z]{2}$/.test(p)) return 'nl'; return null; }
/* Durağın adres verisini kontrol eder. plz: isteğe bağlı posta kodu tablosu {cc:{pk:[lat,lng,"Yer|Yer2"]}} */
function checkStop(s, plz){
  const out=[];
  let pk=String(s.pk||'').trim(), city=String(s.city||'').trim();
  // Hollanda: ERP "5154" + "AP Elshout" diye bölebilir
  if(s.cc==='nl'){ const m=city.match(/^([A-Z]{2})\s+(.+)$/); if(/^\d{4}$/.test(pk) && m){ pk=pk+' '+m[1]; city=m[2]; } }
  const pkC=pk.replace(/\s+/g,'');
  // ülke boşsa ve posta kodu bir ülkeye uyuyorsa (çoğu ERP çıktısında ülke sütunu yok) uyarı yok: ülke posta kodundan alınır
  if(!s.ccKnown){ const g=guessCc(pkC), empty=!String(s.country||'').trim(); if(!(empty && g && g===s.cc)) out.push({code:'country', text: empty? 'Ülke boş' : `Ülke tanınmadı: "${s.country}"`, guess:g}); }
  if(!pk) out.push({code:'pk', text:'Posta kodu boş'});
  else if(PK_RE[s.cc] && !PK_RE[s.cc].test(pkC)) { const g=guessCc(pkC); out.push({code:'pk', text:`Posta kodu "${pk}" geçersiz (${ccName(s.cc)}, örnek: ${PK_EX[s.cc]})`+(g&&g!==s.cc?`. Daha çok ${ccName(g)} posta koduna benziyor, ülkeyi kontrol edin.`:''), hint:g&&g!==s.cc?g:null}); }
  if(!city) out.push({code:'city', text:'Şehir boş'});
  const T=plz && plz[s.cc];
  if(T && pk && (!PK_RE[s.cc] || PK_RE[s.cc].test(pkC))){
    const key=s.cc==='nl'? pk.replace(/\s+/g,'').slice(0,4) : pk.replace(/\s+/g,'');
    const e=T[key];
    if(!e) out.push({code:'pk', text:`Posta kodu ${key} mevcut değil (${ccName(s.cc)})`});
    else if(city){ const places=String(e[2]||'').split('|').map(normPlace).filter(Boolean), c=normPlace(city.split(/\s*[\/,(-]\s*/)[0]);
      if(places.length && c.length>=3 && !places.some(p=>p.includes(c)||c.includes(p))) out.push({code:'city', text:`Posta kodu ${key} "${city}" şehrine ait değil, şuraya ait: ${String(e[2]).split('|').slice(0,2).join(', ')}`}); }
  }
  return out;
}
/* Müşteri notları (kullanıcı, 19.11.2026): teslimatla ilgili tüm notlar okunur; ödeme/para ve teslimat dışı notlar planlamada dikkate alınmaz.
   Okunanlar: saat aralığı (9-10 arası, zwischen 9 und 10), en erken (14.30'dan sonra, ab/nach 14 Uhr, öğleden sonra), en geç (en geç 9, 10'a kadar,
   10'dan önce, bis/spätestens/vor 9, sabah/öğleden önce), tam saat (saat 10'da teslim), önceden arama, nottaki kg (CRM ağırlığı çok düşükse), palet sayısı. */
const NOTE_PAY=/(?:^|[^a-zçğıöşü])(?:ö|o)deme|pe[sş]in|nakit|fatura|kasa(?:ya)?\s|para(?:s[ıi])?(?:\s|$)|\bbar(?:zahlung|geld)?\b|rechnung|zahlung|bezahl|\bec\b|kredi|havale|iban|borc|bor[cç]/i;
function parseNote(text){
  const r={open:null,deadline:null,call:false,kg:null,pallets:null,info:[],ignored:[],other:[]};
  const T=String(text||''); if(!T.trim()) return r;
  const tv=(h,m)=>{ h=+h; m=m?+m:0; return (h>=4 && h<=22 && m<60)? h+m/60 : null; };
  const TT='(\\d{1,2})(?:[:.,](\\d{2}))?\\s*(?:uhr|uur|heures?|h\\b)?';
  const setOpen=x=>{ if(x!=null) r.open=r.open==null?x:Math.max(r.open,x); }, setDl=x=>{ if(x!=null) r.deadline=r.deadline==null?x:Math.min(r.deadline,x); };
  // 5 dil (DE, NL/Flaman, FR, EN, TR; kullanıcı onayı 10.12.2026). Saat yalnız saat kelimesiyle okunur; ardından adet/fiyat birimi gelen sayı saat değildir
  const UNIT=/^\s*(?:kg|kilo|palet|pallet|stk|st(?:ü|u)ck|stuks?|pcs|pieces?|dozen|doos|boxe?s?|kartons?|cartons?|colis|kolli|koli|tane|adet|€|eur|euro|%|x\b)/;
  const KO='(?:\\s*(?:saat|om|at|um|a)\\b|\\s*à)?\\s*';
  const OPEN_KW='(?:\\bab|\\bnach|en\\s*erken|fr(?:ü|ue)hestens|\\bvanaf|\\bna|partir\\s+d[e\']|\\bdès|apr(?:è|e)s|\\bfrom|\\bafter|\\bearliest)';
  const DL_KW='(?:en\\s*ge[cç]|sp(?:ä|ae)testens|\\bbis|\\bvor|\\btot|uiterlijk|\\bvoor|\\bvóór|\\bavant|au\\s+plus\\s+tard|jusqu\'?\\s*(?:à|a|au)?|\\bbefore|\\bby|\\buntil|\\btill|no\\s+later\\s+than|\\blatest)';
  // "11.30 - 12.00 arası": boşluklu tire saat aralığıdır, not parçalarını ayıran tire değil (9.12.2026)
  const T2=T.replace(/(\b\d{1,2}(?:[:.,]\d{2})?\s*(?:uhr|uur|h)?)\s+[-–]\s+(?=\d{1,2}(?:[:.,h]\d{2})?\b)/gi,'$1-');
  const DATE='(?:[0-2]?\\d|3[01])\\.(?:0?[1-9]|1[0-2])';
  const parts=T2.split(/[();!\n]+|(?<!\b(?:[0-2]?\d|3[01])\.(?:0?[1-9]|1[0-2]))\.(?=\s|$)|\s-\s|,\s+/).map(x=>x.trim()).filter(Boolean);
  for(const raw of parts){
    let p=raw.toLowerCase().replace(/ı/g,'i').replace(/[’`´]/g,"'");
    p=p.replace(/\b(\d{1,2})h(\d{2})\b/g,'$1:$2').replace(/\b(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m\b\.?/g,(s,h,mm,ap)=>{ h=+h; if(h<1||h>12) return s; h=h%12+(ap==='p'?12:0); return h+':'+(mm||'00'); });
    // tarih saat değildir: "22.12.", "bis 12.12.", "20.12.2026" (tester bulgusu 10.12.2026)
    p=p.replace(new RegExp('\\b'+DATE+'\\.(?:\\d{2,4}\\b)?','g'),' datum ');
    const M=s=>{ const m=p.match(new RegExp(s)); return (m && !UNIT.test(p.slice(m.index+m[0].length)))? m : null; };
    if(NOTE_PAY.test(raw)){ r.ignored.push(raw); continue; }
    let hit=false;
    // olumsuz/mola saatleri teslim penceresi değildir (9.12.2026): "keine Lieferung vor 9 Uhr" = 9'dan sonra, "nicht nach 14" = en geç 14,
    // "Mittagspause 12 - 13 Uhr", "nicht 12-13 Uhr", "öğle arası 12-13", "12-13 kapalı" pencere sayılmaz, planlamacı notu görür
    const NEG=/\b(?:nicht|keine?n?|kein|niemals|nie|niet|geen|nooit|not|no|never|ne|jamais|aucune?)\b|\bn'|\bpas\s+(?:avant|apr)|don't|de[gğ]il|\byok\b|olmaz|gelme(?:yin|sin)?\b|getirme|teslim\s+etme/;
    const PAUSE=/pause|pauze|mittag(?!s?\s*(?:bis|ab))|(?:ö|o)[gğ]le\s*(?:aras|tatil)|kapal[iı]|geschlossen|gesloten|ruhetag|ferm(?:é|e)|closed|lunch|break/;
    if(NEG.test(p) || PAUSE.test(p)){
      let nm=M('(?:\\bvor|\\bvoor|\\bvóór|\\bavant|\\bbefore)'+KO+TT) || M(TT+"\\s*'?\\s*(?:d|t)(?:e|a)n\\s+(?:ö|o)nce");
      if(NEG.test(p) && nm){ const x=tv(nm[1],nm[2]); if(x!=null){ setOpen(x); hit=true; } }
      else { nm=M('(?:\\bnach|\\bna|apr(?:è|e)s|\\bafter)'+KO+TT) || M(TT+"\\s*'?\\s*(?:d|t)(?:e|a)n\\s+sonra");
        if(NEG.test(p) && nm){ const x=tv(nm[1],nm[2]); if(x!=null){ setDl(x); hit=true; } } }
      if(!hit && new RegExp(TT).test(p.replace(/\d+\s*(?:kg|kilo|palet)\b/g,'')) && /\d/.test(p)){ r.other.push(raw); continue; }
    }
    // yalın saat ("14.30", "14:30 Uhr", "14h30", "14.30 uur", "2:30 pm"): o saat istenir; esnek kural ±30 dk (kullanıcı 10.12.2026)
    { const b=p.match(/^\s*(?:(?:saat|om|at|um|à|a|gegen|rond|vers|around|ca\.?|circa)\s*)?(\d{1,2})(?:[:.](\d{2}))?\s*(uhr|uur|heures?|h)?\s*$/);
      if(b && (b[2]||b[3])){ const x=tv(b[1],b[2]); if(x!=null){ setOpen(x); setDl(x); continue; } } }
    // saat aralığı
    let m=M('(?:saat|zwischen|von|ab|tussen|van|entre|de|between|from)?\\s*'+TT+"\\s*(?:-|–|ile|bis|und|ve|en|et|and|to|à|a|tot|till|until)\\s*"+TT+"(?!\\d)\\s*(?:'?\\s*(?:aras|uhr|uur|saat)|$|\\s+teslim|(?=\\s|[,.]))");
    if(m && /aras|zwischen|von|saat|uhr|teslim|tussen|uur|entre|between|from|\bvan\b|\bde\b|\d\s*h\b|heure/.test(p)){ const a=tv(m[1],m[2]), b=tv(m[3],m[4]); if(a!=null && b!=null && b>a && b-a<=6){ setOpen(a); setDl(b); hit=true; } }
    if(!hit){
      m=M(TT+"\\s*'?\\s*(?:d|t)(?:e|a)n\\s+sonra") || M(OPEN_KW+KO+TT);
      if(m){ const x=tv(m[1],m[2]); if(x!=null){ setOpen(x); hit=true; } }
      m=M(DL_KW+KO+TT) || M(TT+"\\s*'?\\s*(?:y?[ae])?\\s*kadar") || M(TT+"\\s*'?\\s*(?:d|t)(?:e|a)n\\s+(?:ö|o)nce");
      if(m){ const x=tv(m[1],m[2]); if(x!=null){ setDl(x); hit=true; } }
      if(!hit){ m=p.match(new RegExp('saat\\s*'+TT+"\\s*'?\\s*(?:d|t)(?:e|a)\\b")); if(m && /teslim|orada|olsun|bulun/.test(p)){ const x=tv(m[1],m[2]); if(x!=null){ setOpen(x-0.5); setDl(x+0.5); hit=true; } } }
      if(/(?:ö|o)ğ?leden\s+sonra|nachmittag|'s\s*middags|\bnamiddag|apr(?:è|e)s[-\s]?midi|afternoon/.test(p)){ setOpen(12); hit=true; }
      else if(/(?:ö|o)ğ?leden\s+(?:ö|o)nce|vormittag|\bsabah|morgens|voormiddag|'s\s*ochtends|\bochtend|\bmatin(?:ée|ee)?\b|morning/.test(p)){ setDl(12); hit=true; }
    }
    if(/\baray|\baran(?:acak|s[iı]n)|telefon\s*(?:et|aç|ac)|anruf|haber\s*(?:ver|ed)|vorher\s+(?:anrufen|melden|bescheid)|bescheid\s+geben|(?:vooraf|eerst|even)\s+(?:op)?bellen|bellen\s+(?:voor|vooraf)|appeler|t(?:é|e)l(?:é|e)phoner|pr(?:é|e)venir|call\s+(?:ahead|before|first)|phone\s+(?:ahead|before|first)|please\s+call/.test(p)){ r.call=true; hit=true; }
    m=p.match(/(\d{1,3}(?:[.\s]\d{3})+|\d+)\s*(?:kg|kilo)\b/); if(m){ r.kg=+m[1].replace(/[.\s]/g,''); hit=true; }
    m=p.match(/(\d+)\s*palet/); if(m){ r.pallets=+m[1]; hit=true; }
    if(!hit) r.other.push(raw);
  }
  const c=x=>{ const h=Math.floor(x+1e-9), mm=Math.round((x-h)*60); return String(h).padStart(2,'0')+':'+String(mm).padStart(2,'0'); };
  if(r.open!=null && r.deadline!=null && r.open===r.deadline) r.info.push(c(r.open)+' civarı');
  else if(r.open!=null && r.deadline!=null) r.info.push(c(r.open)+'–'+c(r.deadline)+' arası');
  else if(r.open!=null) r.info.push(c(r.open)+"'dan sonra"); else if(r.deadline!=null) r.info.push('en geç '+c(r.deadline));
  if(r.call) r.info.push('varmadan önce aranacak'); if(r.pallets) r.info.push(r.pallets+' palet');
  return r;
}
/* Firmaya özel kurallar (profil > rules). Desenler normalize edilmiş müşteri adı / posta kodu üzerinde düzenli ifadedir. */
let RULES={};
const rx=(p,f)=>{ try{ return p? new RegExp(p,f) : null; }catch(e){ return null; } };
function setRules(r){ r=r||{}; const L=a=>(a||[]).map(x=>({...x, _n:rx(x.name), _p:rx(x.pk), _t:x.tour!=null?norm(x.tour):null, _s:rx(x.street,'i')}));
  RULES={ customerOpen:L(r.customerOpen), customerSvc:L(r.customerSvc), customerDepot:L(r.customerDepot), pkDepot:r.pkDepot||{}, streetDepot:L(r.streetDepot),
    tourSkip:L(r.tourSkip), customerSkip:L(r.customerSkip), firstStop:L(r.firstStop), dropPoints:r.dropPoints||{},
    tourStrip: (r.tourStripWords&&r.tourStripWords.length)? new RegExp('\\b('+r.tourStripWords.map(w=>String(w).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')\\b','gi') : null }; }
setRules({});
const findRule=(list,name,pk,cust)=>list.find(x=>(!x._n || x._n.test(norm(name))) && (!x._p || x._p.test(String(pk).trim())) && (x.cust==null || String(x.cust)===String(cust??'').trim()));
const svcOf=(name,pk)=>{ const r=findRule(RULES.customerSvc,name,pk); return r? r.min : null; };
const openOf=(name,pk)=>{ const r=findRule(RULES.customerOpen,name,pk); return r? r.open : null; };
const custDepot=(name,pk)=>{ const r=findRule(RULES.customerDepot,name,pk); return r? r.depot : null; };
const pkDepot=pk=>RULES.pkDepot[String(pk||'').replace(/\s/g,'').slice(0,5)]||null;
const streetDepot=(tour,street)=>{ const r=RULES.streetDepot.find(x=>(x._t==null||x._t===norm(tour)) && x._s && x._s.test(String(street||''))); return r? r.depot : null; };
// CRM "GÜNEY EXPRESS" yazımı listedeki "GÜNEY EXPRES" ile aynı tur
const tourDep=(tours,t)=>{ const k=norm(String(t||'').trim()); return tours[k] || tours[k.replace(/express/g,'expres')] || tours[k.replace(/expres(?!s)/g,'express')]; };
function groupStops(rows, opt){
  const by=new Map();
  for(const r of rows){
    const name=String(r.name||'').trim(); if(!name) continue;
    const pk=String(r.pk||'').trim(); let tdep=opt.tours? (tourDep(opt.tours,r.tur)||'') : ''; const pkDep=pkDepot(r.pk)||custDepot(name,pk); if(pkDep) tdep=pkDep; const stDep=streetDepot(tdep,r.street); if(stDep) tdep=stDep; const key=(String(r.cust||'').trim()||norm(name))+'|'+norm(pk)+'|'+norm(tdep);
    let s=by.get(key);
    if(!s){ s={key, cust:String(r.cust||'').trim(), name, country:String(r.country||'').trim(), cc:cc(r.country)||guessCc(r.pk)||'de', ccKnown:!!cc(r.country), pk, city:String(r.city||'').trim(), street:String(r.street||'').trim(), turs:[], kg:0, belge:[], notes:[]}; by.set(key,s); }
    s.kg += num(r.kg);
    const t=String(r.tur||'').trim(); if(t && !s.turs.includes(t)) s.turs.push(t);
    const b=String(r.belge||'').trim(); if(b) s.belge.push(b);
    const n=String(r.note||'').trim(); if(n && !s.notes.includes(n)) s.notes.push(n);
  }
  const out=[...by.values()];
  out.forEach(s=>{
    s.kg=Math.round(s.kg*100)/100; s.tur=s.turs.join(' / ');
    const tn=norm(s.tur);
    const pkDep2=pkDepot(s.pk)||custDepot(s.name,s.pk);
    const t0=s.turs[0]||'', stDep2=streetDepot(t0,s.street), trDep=opt.tours ? tourDep(opt.tours,t0) : undefined;
    const dep = pkDep2 || stDep2 || trDep;
    s.depo = dep||''; s.autoDepo=false; s.depoSrc = pkDep2 ? 'kunde' : dep ? 'tour' : ''; s.fixed = !!(opt.fixed && opt.fixed.has(norm(t0)));
    s.unknown = !!opt.tours && !dep && !/abholung|selbst/.test(tn) && !/^sp[\.\s_]/i.test(t0.trim());
    const planned = opt.planned || [];
    const tSkip=RULES.tourSkip.find(x=>x._t===norm(t0) && (x.weekday==null || x.weekday===opt.weekday));
    const cSkip=findRule(RULES.customerSkip,s.name,s.pk,s.cust);
    s.reason = /abholung|selbst/.test(tn) ? 'Müşteri kendisi alıyor'
             : tSkip ? tSkip.reason
             : cSkip ? cSkip.reason
             : (/^sp[\.\s_]/i.test(t0.trim()) || /^spedition/.test(tn) || norm(dep)==='spedition') ? 'Spedisyon'
             : (dep && !planned.some(d=>norm(d)===norm(dep))) ? 'Depo: '+dep+' (merkez planlamıyor)'
             : (opt.exZero && s.kg<=0) ? '0 kg' : '';
    s.include = !s.reason;
    s.first = s.notes.some(n=>/(ö|o)nce.{0,40}ba(s|ş)la|ilk (bu|durak)|zuerst/i.test(n));
    if(RULES.firstStop.some(x=>(x.weekday==null||x.weekday===opt.weekday) && (!x._n||x._n.test(norm(s.name))) && (!x._p||x._p.test(String(s.pk).trim())))) s.first=true;
    s.svcMin = svcOf(s.name,s.pk); s.open = openOf(s.name,s.pk); s.openHard=s.open; s.openSoft=false; s.twSoft=false; s.deadline=null; s.call=false; s.noteInfo=[]; s.noteIgnored=[];
    for(const n of s.notes){ if(/lie+f+e+r+a?d+r?e*s+e?/i.test(n)) continue; const q=parseNote(n);
      if(q.open!=null){ if(s.open==null || q.open>s.open) s.openSoft=true; s.open = s.open==null? q.open : Math.max(s.open,q.open); }
      if(q.deadline!=null) s.twSoft=true;
      if(q.deadline!=null) s.deadline = s.deadline==null? q.deadline : Math.min(s.deadline,q.deadline);
      if(q.call) s.call=true; s.noteInfo.push(...q.info); s.noteIgnored.push(...q.ignored);
      // nottaki ağırlık: CRM ağırlığı nottakinin %20'sinden azsa nottaki geçerli (ör. ERP 1 kg, not 2500 kg)
      if(q.kg && s.kg < q.kg*0.2){ s.kgCrm=s.kg; s.kg=q.kg; s.noteInfo.push('ağırlık nottan '+q.kg+' kg (CRM '+s.kgCrm+' kg)'); } }
    if(s.open!=null && s.deadline!=null && s.open>s.deadline){ s.open=null; s.openSoft=false; }
    // Notta farklı teslim adresi varsa (Lieferadresse … PK Şehir) onu kullan
    for(const n of s.notes){ const m=n.match(/lie+f+e+r+a?d+r?e*s+e?:?\s+(.*?)\b(\d{5})\s+([A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß.\- ]*?)(?=\s*[(,;]|\s+[a-zçğıöşü]|$)/i);
      if(m){ s.origAddr=`${s.pk} ${s.city}`; s.street=m[1].trim().replace(/[,;]\s*$/,""); s.pk=m[2]; s.city=m[3].trim(); s.cc='de'; s.altAddr=true; break; } }
  });
  // "kasaba bırakılsın <şehir>": aynı gün o kasabın teslimi varsa ona eklenir, yoksa adres kasaba çevrilir
  out.forEach(s=>{ if(!s.include) return;
    for(const n of s.notes){ const m=n.match(/kasa(?:ba|p)\S*\s+b[ıi]rak[ıi]l\S*\s+([A-Za-zÄÖÜäöüßçğıöşü]+)/i) || n.match(/([A-Za-zÄÖÜäöüßçğıöşü]+)\s+kasab[ıi]na\s+b[ıi]rak/i);
      const k=m && RULES.dropPoints[norm(m[1])]; if(!k) continue;
      if(String(s.cust)===k.cust) break;
      const t=out.find(x=>x!==s && x.include && String(x.cust)===k.cust);
      if(t){ t.kg=Math.round((t.kg+s.kg)*100)/100; t.belge.push(...s.belge); t.notes.push(`+ ${s.name} (${s.belge.join(', ')}): ${n}`); s.include=false; s.reason=`${k.name} teslimine eklendi`; }
      else { s.origAddr=`${s.pk} ${s.city}`; s.street=k.street; s.pk=k.pk; s.city=k.city; s.cc='de'; s.altAddr=true; s.notes.push(`Teslim: ${k.name}`); }
      break; } });
  return out;
}
function hav(a,b){ const R=6371,t=Math.PI/180,dLa=(b.lat-a.lat)*t,dLo=(b.lng-a.lng)*t; const x=Math.sin(dLa/2)**2+Math.cos(a.lat*t)*Math.cos(b.lat*t)*Math.sin(dLo/2)**2; return 2*R*Math.asin(Math.sqrt(x)); }

/* Çözücü. pts[0]=depo. D km, T saat (asimetrik olabilir). veh=[{cap}], first[i]=bool */
/* Şoför eşleştirme: her kullanılan araca, o aracı kullanabilen ve bugün çalışan farklı bir şoför */
function matchDrivers(vIdx, veh, avail){
  const own={};
  // Kısıtlı şoför önce (ör. yalnız minibüs kullananlar minibüse); çok yönlü şoförler büyük araçlara kalsın
  const flex={}; veh.forEach(v=>(v.drivers||[]).forEach(d=>{ const k=norm(d); flex[k]=(flex[k]||0)+1; }));
  const can=v=>(veh[v].drivers||[]).filter(d=>!avail||avail.has(norm(d))).sort((a,b)=>flex[norm(a)]-flex[norm(b)]);
  const tryV=(v,seen)=>{ for(const d of can(v)){ const k=norm(d); if(seen.has(k)) continue; seen.add(k); if(own[k]==null || tryV(own[k],seen)){ own[k]=v; return true; } } return false; };
  for(const v of vIdx){ if(!(veh[v].drivers||[]).length) continue; if(!tryV(v,new Set())) return null; }
  const out={}; for(const k in own) out[own[k]]=veh[own[k]].drivers.find(d=>norm(d)===k); return out;
}
/* Turlara araç ver: ağır turdan başla, yükü taşıyan en küçük aracı seç; şoför eşleşmesi bozulmasın */
function assignVehicles(kgs, veh, avail){
  const res=kgs.map(()=>-1), used=[];
  kgs.map((k,i)=>i).sort((a,b)=>kgs[b]-kgs[a]).forEach(ri=>{
    const free=veh.map((v,i)=>i).filter(i=>!used.includes(i));
    const fit=free.filter(i=>veh[i].cap>=kgs[ri]).sort((a,b)=>veh[a].cap-veh[b].cap);
    const rest=free.filter(i=>veh[i].cap<kgs[ri]).sort((a,b)=>veh[b].cap-veh[a].cap);
    for(const v of fit.concat(rest)){ if(matchDrivers(used.concat(v),veh,avail)){ res[ri]=v; used.push(v); break; } }
  });
  return res;
}
function maxTours(veh, avail){ const used=[]; veh.forEach((v,i)=>{ if(matchDrivers(used.concat(i),veh,avail)) used.push(i); }); return used.length; }
/* Teslim saati adımı: [yeni saat, gecikme cezası (saat birimi; maliyette ×500 km)].
   Nottan gelen saat esnektir (kullanıcı 9.12.2026: "saatlere tamamen uyamayız"): ±30 dk serbest, ötesi müşteri başına en fazla ~20 km'lik ceza.
   Firma kuralındaki açılış saati (customerOpen) kesindir; esnek açılış onun altına inmez. */
const TW_TOL=0.5, TW_KM=20, TW_RATE=40;
function twStep(p,t,openH){ let L=0; if(openH!=null && t<openH) t=openH;
  const op=p&&p.open; if(op!=null){ const o=p.openSoft? Math.max(op-TW_TOL, p.openHard!=null? p.openHard : -1) : op; if(t<o){ L+=0.05*(o-t); t=o; } }
  const d=p&&p.deadline; if(d!=null){ if(p.twSoft){ const x=t-(d+TW_TOL); if(x>0) L+=Math.min(TW_KM, TW_RATE*x)/500; } else if(t>d) L+=t-d; }
  return [t,L]; }
/* Durak saatinden sapma (ekran uyarısı): erken/geç saat, yoksa 0 */
function twMiss(p,arr){ if(!p) return 0; const tol=p.twSoft? TW_TOL : 1/60; if(p.deadline!=null && arr>p.deadline+tol) return arr-p.deadline; return 0; }
function solve({maxHFar,pts,D,T,kg,first,veh,maxH,svcH,mode,groups,avail,departH,openH,fix,bigTh,tourPen,bigPen,budgetMs,smallDepH}){
  // Uzak turlar (depodan 180 km'den uzak durak) için ayrı süre sınırı (kullanıcı, 19.11.2026: uzak turda 8 saat tam işletilmesin)
  // Uzak tura (depodan 180 km'den uzak durağı olan) depoya yakın (50 km içi) müşteri eklenmez (kullanıcı 10.12.2026; yakınlık app'te p.near)
  const nearI=pts.map((p,i)=>!!(i&&p&&p.near)), mixBad=r=>{ let f=false,nr=false; for(const q of r){ if(farI[q]) f=true; else if(nearI[q]) nr=true; } return f&&nr; };
  const farI=pts.map((p,i)=>!!(i&&p&&p.far)), lim=r=>r.some(q=>farI[q])? Math.max(maxH,maxHFar||maxH) : maxH;
  const n=pts.length-1, K=veh.length, Kmax=maxTours(veh,avail), dep0=departH==null?5:departH;
  const dl=pts.map((p,i)=>i&&p.deadline!=null?p.deadline:null);
  const Ds=D.map((r,i)=>r.map((v,j)=>(v+D[j][i])/2));
  const len=r=>{ if(!r.length) return 0; let s=D[0][r[0]]; for(let i=1;i<r.length;i++) s+=D[r[i-1]][r[i]]; return s+D[r[r.length-1]][0]; };
  const load=r=>r.reduce((s,i)=>s+kg[i],0);
  // Araç sınıfına göre yol süresi çarpanı (veh.tf) ve durak süresi farkı (veh.sd, saat) (Geotab ölçümü, kullanıcı 10.12.2026).
  // Araç belli değilse (tur kurulurken) yükü taşıyan en küçük aracınki kullanılır: atama da en küçük uygun aracı seçer.
  const VTF=veh.map(v=>v.tf>0? v.tf : 1), VSD=veh.map(v=>v.sd||0), byCap=veh.map((v,i)=>i).sort((a,b)=>veh[a].cap-veh[b].cap);
  const vFor=w=>{ for(const i of byCap) if(veh[i].cap+1e-6>=w) return i; return byCap.length? byCap[byCap.length-1] : -1; };
  const vOf=(r,v)=> v!=null && v>=0? v : vFor(load(r)), tfOf=(r,v)=>{ const x=vOf(r,v); return x>=0? VTF[x] : 1; }, sdOf=(r,v)=>{ const x=vOf(r,v); return x>=0? VSD[x] : 0; };
  const hrs=(r,v)=>{ if(!r.length) return 0; let s=T[0][r[0]]; for(let i=1;i<r.length;i++) s+=T[r[i-1]][r[i]]; s+=T[r[r.length-1]][0]; return s*tfOf(r,v)+r.reduce((a,i)=>a+svcH[i],0)+r.length*sdOf(r,v); };
  // Teslim saatini kaçırma toplamı (saat)
  // küçük araçlar büyüklerden sonra çıkar (app schedule: büyük önce, sonra bekleme); yük küçük araca sığıyorsa geç çıkış varsayılır (9.12.2026)
  const smallCap=Math.max(0,...veh.filter(v=>!(bigTh>0) || v.cap<bigTh).map(v=>v.cap)), depOf=r=>(smallDepH>0 && smallCap>0 && load(r)<=smallCap)? dep0+smallDepH : dep0;
  const late=(r,v)=>{ const f=tfOf(r,v), sd=sdOf(r,v); let t=depOf(r),prev=0,L=0; for(const i of r){ t+=T[prev][i]*f; const x=twStep(pts[i],t,openH); t=x[0]; L+=x[1]; t+=svcH[i]+sd; prev=i; } return L; };
  const twoOpt=(r)=>{ const fixed = r.length && first[r[0]]; let p=[0,...r,0], L=late(r), imp=true, g=0;
    while(imp && g++<200){ imp=false; for(let i=fixed?2:1;i<p.length-2;i++) for(let k=i+1;k<p.length-1;k++){
      const d=Ds[p[i-1]][p[k]]+Ds[p[i]][p[k+1]]-Ds[p[i-1]][p[i]]-Ds[p[k]][p[k+1]];
      if(d<-1e-9){ const q=p.slice(); q.splice(i,k-i+1,...q.slice(i,k+1).reverse()); const nl=late(q.slice(1,-1)); if(nl<=L+1e-9){ p=q; L=nl; imp=true; } } } }
    return p.slice(1,-1); };
  const nn=(r,head)=>{ const left=new Set(r), out=[]; let cur=0; for(const h of head){ if(left.has(h)){ out.push(h); left.delete(h); cur=h; } }
    while(left.size){ let b=null,bd=Infinity; for(const j of left){ if(Ds[cur][j]<bd){bd=Ds[cur][j];b=j;} } out.push(b); left.delete(b); cur=b; } return twoOpt(out); };
  // Son güvence (9.12.2026, kullanıcı: kapasite asla aşılmasın): sabit olmayan bir tur aracının kapasitesini (%5 tolerans) aşarsa
  // depodan en uzak duraklar ayrı tura alınır; boş araç varsa ona, yoksa araçsız tur olarak uyarıyla gösterilir.
  function finalize(fin){
    let va=assignVehicles(fin.map(r=>load(r.stops)),veh,avail);
    for(let it=0; it<50; it++){ const j=fin.findIndex((r,k)=>!r.fixed && va[k]>=0 && load(r.stops)>veh[va[k]].cap*1.05+1e-6); if(j<0) break;
      const cap=veh[va[j]].cap*1.05, keep=fin[j].stops.slice(), out=[];
      while(keep.length>1 && load(keep)>cap){ let bi=-1,bs=-Infinity; keep.forEach((i,x)=>{ if(x===0 && first[i]) return; if(Ds[0][i]>bs){bs=Ds[0][i];bi=x;} }); if(bi<0) break; out.push(...keep.splice(bi,1)); }
      if(!out.length) break;
      fin[j]={...fin[j],stops:keep}; fin.push({stops:order(out),name:'',fixed:false});
      va=assignVehicles(fin.map(r=>load(r.stops)),veh,avail); }
    const dm=matchDrivers(va.filter(v=>v>=0),veh,avail)||{};
    return fin.map((r,j)=>({...r, v:va[j], driver:va[j]>=0?(dm[va[j]]||''):'', km:len(r.stops), h:hrs(r.stops,va[j]), kg:load(r.stops)})).sort((a,b)=>(b.fixed-a.fixed)||(b.km-a.km));
  }
  const order=r=>{ if(r.length<2) return r.slice();
    const f=r.find(i=>first[i]), head=f!=null?[f]:[];
    const a=nn(r,head); if(!r.some(i=>dl[i]!=null)) return a;
    const tw=r.filter(i=>dl[i]!=null && i!==f).sort((x,y)=>dl[x]-dl[y]);
    const b=nn(r,head.concat(tw)); const sc=x=>late(x)*1000+len(x); return sc(b)<sc(a)? b : a; };
  const score=rs=>{ let km=0,over=0,oh=0; rs.forEach((r,v)=>{ km+=len(r); over+=Math.max(0,load(r)-veh[v].cap); oh+=Math.max(0,hrs(r,v)-lim(r)); }); return {km,over,oh,s:km+over*10+oh*300}; };

  if(mode==='crm'){
    // CRM turlarını koru: her grup bir tur, büyük yük büyük araca
    const gs=[...groups.entries()].map(([name,ids])=>({name,ids,kg:ids.reduce((s,i)=>s+kg[i],0)}));
    const va=assignVehicles(gs.map(g=>g.kg),veh,avail), dm=matchDrivers(va.filter(v=>v>=0),veh,avail)||{};
    return finalize(gs.map(g=>({stops:order(g.ids), name:g.name, fixed:false})));
  }

  if(mode==='mix'){
    // Karma (kullanıcı 15.11.2026): CRM turları korunur; araç kapasitesi ve maks. süre aşılmadan başka turlardan durak eklenir.
    // Sabit turlar (Avusturya, Berlin …) değişmez, sadece sıralanır.
    const capMaxM=Math.max(...veh.map(v=>v.cap)), FIXM=fix==null?60:fix, SP=Math.max(10,(tourPen==null?40:tourPen)/2);
    // büyük araç cezası (Köln): küçük araca sığan yük büyük araca çıkarsa
    const BPm=bigPen==null?150:bigPen, BTm=bigTh||2800, smC=veh.map(v=>v.cap).filter(c=>c<BTm), SMm=smC.length?Math.max(...smC):0;
    const bigPm=w=> SMm>0 && w>SMm ? BPm : 0;
    const tkm=pts.map((p,i)=>i? tourKey((p.turs&&p.turs[0])||p.tur)||'(tursuz)' : '');
    const byT=new Map(), fxM=new Map();
    for(let i=1;i<=n;i++){ const m=pts[i].fixed?fxM:byT; if(!m.has(tkm[i])) m.set(tkm[i],[]); m.get(tkm[i]).push(i); }
    let R=[];
    fxM.forEach((ids,name)=>R.push({s:order(ids),name,fixed:true}));
    byT.forEach((ids,name)=>{ const o=order(ids);
      if(load(o)<=capMaxM && (hrs(o)<=lim(o) || o.some(q=>farI[q])) && o.filter(q=>first[q]).length<=1){ R.push({s:o,name}); return; } // uzak CRM turu süre aşsa da bölünmez
      let cur=[]; o.forEach(i=>{ const t=cur.concat(i); if(cur.length && (load(t)>capMaxM || hrs(order(t))>lim(t) || t.filter(q=>first[q]).length>1)){ R.push({s:order(cur),name}); cur=[i]; } else cur=t; });
      if(cur.length) R.push({s:order(cur),name}); });
    const va1=assignVehicles(R.map(r=>load(r.s)),veh,avail); R.forEach((r,j)=>r.v=va1[j]);
    const capOf=r=>r.v>=0?veh[r.v].cap:0;
    for(let it=0; it<400; it++){
      let best=null;
      for(const B of R){ if(B.fixed) continue;
        // a) turun tamamını, yer olan başka bir araca ekle (bir araç/şoför boşa çıkar)
        for(const A of R){ if(A===B || A.fixed || A.v<0) continue;
          const ids=A.s.concat(B.s); if(ids.filter(q=>first[q]).length>1) continue;
          const w=load(ids); if(w>Math.max(capOf(A),capOf(B)) || (mixBad(ids) && !mixBad(A.s) && !mixBad(B.s))) continue;
          const m=order(ids); if(hrs(m)>lim(m) || late(m)>late(A.s)+late(B.s)+1e-6) continue;
          const g=len(A.s)+len(B.s)-len(m)+FIXM+(B.v<0?1000:0) - bigPm(w)+bigPm(load(A.s))+bigPm(load(B.s));
          if(g>0 && (!best||g>best.g)) best={g,A,B,m,whole:true}; }
        // b) tek durak: aracında yer olan tura, en ucuz yere
        for(const s of B.s){ if(first[s]) continue; const rest=B.s.filter(x=>x!==s);
          for(const A of R){ if(A===B || A.fixed || A.v<0 || load(A.s)+kg[s]>capOf(A)) continue;
            const q0=A.s.length&&first[A.s[0]]?1:0;
            if(mixBad(A.s.concat(s)) && !mixBad(A.s)) continue;
            for(let q=q0;q<=A.s.length;q++){ const t=A.s.slice(); t.splice(q,0,s); if(hrs(t)>lim(t)) continue;
              if(late(t)+late(rest)>late(A.s)+late(B.s)+1e-6) continue;
              const g=len(A.s)+len(B.s)-len(t)-len(rest)-SP+(rest.length?0:FIXM+(B.v<0?1000:0)) - bigPm(load(A.s)+kg[s])+bigPm(load(A.s)) - bigPm(load(rest))+bigPm(load(B.s));
              if(g>0 && (!best||g>best.g)) best={g,A,B,t,rest,s}; } } } }
      if(!best) break;
      if(best.whole){ const {A,B}=best; if(capOf(B)>capOf(A)) A.v=B.v; A.s=best.m; R.splice(R.indexOf(B),1); }
      else { best.A.s=best.t; best.B.s=best.rest; if(!best.rest.length) R.splice(R.indexOf(best.B),1); }
    }
    R=R.map(r=>({...r,s:r.fixed?r.s:twoOpt(r.s)}));
    const vaM=assignVehicles(R.map(r=>load(r.s)),veh,avail), dmM=matchDrivers(vaM.filter(v=>v>=0),veh,avail)||{};
    return finalize(R.map(r=>({stops:r.s,name:r.fixed?r.name:'',fixed:!!r.fixed})));
  }

  // Serbest / korumalı mod (9.12.2026): birkaç başlangıç planı kurulur (eski yöntem, ERP turlarından, yön dilimlerinden),
  // her biri aynı iyileştirmeden geçer (tek durak taşıma + turlar arası takas/blok değişimi), en ucuzu seçilir.
  // İlk başlangıç eski yöntemin aynısıdır ve iyileştirme yalnız maliyeti düşüren hamleleri kabul eder: sonuç eskisinden kötü olamaz.
  const capMax=Math.max(...veh.map(v=>v.cap));
  // Sabit turlar (uzun mesafe vb.) kendi grubunda kalır, sadece sıraları optimize edilir
  const fx=new Map(), freeIds=[];
  for(let i=1;i<=n;i++){ if(pts[i].fixed){ const k=tourKey((pts[i].turs&&pts[i].turs[0])||pts[i].tur)||'(sabit)'; if(!fx.has(k)) fx.set(k,[]); fx.get(k).push(i); } else freeIds.push(i); }
  const fixedRoutes=[...fx.entries()].map(([name,ids])=>({name,s:order(ids),kg:ids.reduce((a,i)=>a+kg[i],0),fixed:true}));
  const Kauto=Math.max(1,Kmax-fixedRoutes.length);
  // her ek tur bir araç + şoför demek: tur başına sabit maliyet (km cinsinden) ekleyerek gereksiz küçük turları birleştir
  const FIX=fix==null?60:fix;
  // Kısa turlar: bölünen turlar iyileştirmede yeniden birleşmez (tur boşaltılmaz), boşta şoför/araç kaldıkça kullanılır (kullanıcı 10.12.2026)
  const KEEP=FIX<=5;
  // Büyük araç sayısını azalt: küçük araca sığmayan (en büyük küçük araç kapasitesini aşan) her tur için ceza (km cinsinden)
  const BIGPEN=bigPen==null?150:bigPen, TOL=1.0, BT=bigTh||2800;
  const smallCaps=veh.map(v=>v.cap).filter(c=>c<BT), SM=smallCaps.length?Math.max(...smallCaps)*TOL:0;
  const bigP=w=> SM>0 && w>SM ? BIGPEN : 0;
  // CRM tur bütünlüğü: bir CRM turunun müşterileri dağıldıkça ceza (her turda bulunan farklı CRM turu sayısı × TP)
  const TP=tourPen==null?40:tourPen;
  const tk=pts.map((p,i)=>i? tourKey((p.turs&&p.turs[0])||p.tur) : '');
  const frag=r=>new Set(r.map(i=>tk[i])).size;
  const shared=(a,b)=>{ const A=new Set(a.map(i=>tk[i])), B=new Set(b.map(i=>tk[i])); let n=0; A.forEach(x=>{ if(B.has(x)) n++; }); return n; };
  const fixOk=m=>{ const fx=m.filter(x=>first[x]); if(fx.length>1) return null; if(!fx.length||m[0]===fx[0]) return m; const r=m.slice().reverse(); return r[0]===fx[0]? r : null; };
  const t0=Date.now(), BUDGET=budgetMs!=null? budgetMs : n>300? 1500 : 4000, overBudget=()=>Date.now()-t0>BUDGET;   // ms; ek başlangıçlar ve takaslar bu süreyle sınırlı (uygulama günün tamamı için tek bütçe verir)

  // Başlangıç A: CRM turları tek parça (sığıyorsa), sonra en çok tasarruf eden iki tur birleştirilir (tpw: ortak CRM turu ödülü)
  const startGrouped=tpw=>{
    const byT=new Map(); freeIds.forEach(i=>{ if(!byT.has(tk[i])) byT.set(tk[i],[]); byT.get(tk[i]).push(i); });
    const routes=[]; byT.forEach(ids=>{ const o=order(ids), w=load(o); if(w<=capMax && hrs(o)<=lim(o) && ids.filter(q=>first[q]).length<=1) routes.push({s:o,kg:w}); else ids.forEach(i=>routes.push({s:[i],kg:kg[i]})); });
    return mergeGreedy(routes,tpw); };
  const mergeGreedy=(routes,tpw)=>{
    for(let it=0; it<200; it++){
      let best=null;
      for(let x=0;x<routes.length;x++) for(let y=x+1;y<routes.length;y++){
        const A=routes[x], B=routes[y]; if(A.kg+B.kg>capMax) continue;
        const ids=A.s.concat(B.s); if(ids.filter(q=>first[q]).length>1) continue;
        const m=order(ids); if(hrs(m)>lim(m) || late(m)>late(A.s)+late(B.s)+1e-6) continue;
        const g=len(A.s)+len(B.s)-len(m)+FIX - bigP(A.kg+B.kg)+bigP(A.kg)+bigP(B.kg) + tpw*shared(A.s,B.s);
        if(g>0 && (!best||g>best.g)) best={g,x,y,m};
      }
      if(!best) break;
      const w=routes[best.x].kg+routes[best.y].kg; routes.splice(best.y,1); routes[best.x]={s:best.m,kg:w};
    }
    return routes; };
  // Başlangıç B: Clarke-Wright tasarruf algoritması (yakın durakları uçlarından birleştirir)
  const startSavings=()=>{
    const routes=freeIds.map(i=>({s:[i],kg:kg[i]}));
    const sav=[]; for(const i of freeIds) for(const j of freeIds) if(i<j) sav.push([Ds[0][i]+Ds[0][j]-Ds[i][j]+FIX,i,j]);
    sav.sort((a,b)=>b[0]-a[0]);
    for(const [sv,i,j] of sav){
      if(sv<=0) break;
      const A=routes.find(r=>r.s.includes(i)), B=routes.find(r=>r.s.includes(j));
      if(A===B || A.kg+B.kg>capMax || mixBad(A.s.concat(B.s))) continue;
      if(sv - bigP(A.kg+B.kg) + bigP(A.kg) + bigP(B.kg) + TP*shared(A.s,B.s) <= 0) continue;
      const endA=[A.s[0],A.s[A.s.length-1]], endB=[B.s[0],B.s[B.s.length-1]];
      if(!endA.includes(i)||!endB.includes(j)) continue;
      const a=A.s.slice(), b=B.s.slice(); if(a[a.length-1]!==i) a.reverse(); if(b[0]!==j) b.reverse();
      let m=fixOk(a.concat(b)); if(!m) continue;
      if(late(m)>1e-6){ const o=fixOk(order(m)); if(o && late(o)<late(m)) m=o; }
      if(hrs(m)>lim(m) || late(m)>late(A.s)+late(B.s)+1e-6) continue;
      A.s=m; A.kg+=B.kg; routes.splice(routes.indexOf(B),1);
    }
    return routes; };
  // Başlangıç C: yön dilimleri (depodan bakış açısına göre sırala, araç dolana ya da süre bitene kadar doldur)
  const hasXY=pts[0] && pts[0].lat!=null && freeIds.every(i=>pts[i].lat!=null);
  const ang=hasXY? pts.map(p=>Math.atan2(p.lat-pts[0].lat,(p.lng-pts[0].lng)*Math.cos(pts[0].lat*Math.PI/180))) : null;
  const startSweep=(off,cap)=>{
    const ids=freeIds.slice().sort((a,b)=>((ang[a]-off+4*Math.PI)%(2*Math.PI))-((ang[b]-off+4*Math.PI)%(2*Math.PI)));
    const routes=[]; let cur=[];
    for(const i of ids){ const t=cur.concat(i);
      if(cur.length && (load(t)>cap || hrs(t)>lim(t) || t.filter(q=>first[q]).length>1)){ routes.push(cur); cur=[i]; } else cur=t; }
    if(cur.length) routes.push(cur);
    return routes.map(r=>{ const o=order(r); return {s:o,kg:load(o)}; }); };

  // Bir başlangıç planını tamamla: araç sayısına indir, gerekirse böl, araç ata, iyileştir. obj: seçim için toplam maliyet
  const cost=(r,v)=> len(r) + (mixBad(r)?1e4:0) + 10*Math.max(0,load(r)-veh[v].cap*TOL) + 300*Math.max(0,hrs(r,v)-lim(r)) + 500*late(r,v) + (r.length? bigP(load(r)) + TP*frag(r) : 0);
  const NB=Math.min(10,Math.max(0,freeIds.length-1));
  const near=[]; if(NB) for(const i of freeIds) near[i]=freeIds.filter(j=>j!==i).sort((a,b)=>Ds[i][a]-Ds[i][b]).slice(0,NB);
  function finish(routes0,deep){
    let routes=routes0.map(r=>({s:r.s.slice(),kg:r.kg}));
    // 2) Araç sayısından fazla tur varsa en az maliyetle birleştir
    while(routes.length>Kauto){
      let best=null;
      for(let x=0;x<routes.length;x++) for(let y=x+1;y<routes.length;y++){
        const ids=routes[x].s.concat(routes[y].s); if(ids.filter(q=>first[q]).length>1) continue;
        const m=order(ids), inc=len(m)-len(routes[x].s)-len(routes[y].s), okCap=routes[x].kg+routes[y].kg<=capMax;
        const c=inc+500*late(m)+(okCap?0:1e6)+(mixBad(m)?1e4:0) + bigP(routes[x].kg+routes[y].kg)-bigP(routes[x].kg)-bigP(routes[y].kg) - TP*shared(routes[x].s,routes[y].s); if(!best||c<best.c) best={c,x,y,m};
      }
      if(!best) break;
      const kgSum=routes[best.x].kg+routes[best.y].kg; routes.splice(best.y,1); routes[best.x]={s:best.m,kg:kgSum};
    }
    // 3) "Kısa turlar" hedefi: boşta şoför varken en uzun turu ikiye böl (bölgesel, daha kısa turlar)
    // Dengeli: sadece uzun turlar (maks. sürenin %75'inden uzun) bölünür; Kısa turlar: boşta şoför kaldıkça bölünür
    if(FIX<=25){ routes=routes.map(r=>({...r,s:order(r.s)})); const splitAbove = FIX<=5 ? 0 : maxH*0.75;
      const noSplit=new Set();
      while(routes.length<Kauto){
        let li=-1,lh=0; routes.forEach((r,i)=>{ const h=hrs(r.s); if(r.s.length>1 && !noSplit.has(r) && h>lh){lh=h;li=i;} }); if(li<0 || lh<=splitAbove) break;
        const src=routes[li].s; let best=null;
        // CRM turunu bölen kesimler atlanır (tur bütünlüğü açıksa); turlar arasındaki sınırdan bölünebilir
        const srt=src.slice().sort((x,y)=>tk[x]<tk[y]?-1:tk[x]>tk[y]?1:0);
        for(const cand of [src,srt]) for(let k=1;k<cand.length;k++){ const a=order(cand.slice(0,k)), b=order(cand.slice(k)); if(TP>0 && frag(a)+frag(b)>frag(src)) continue; const m=Math.max(hrs(a),hrs(b)); if(!best||m<best.m) best={m,a,b}; }
        if(!best || best.m>lh-0.5){ if(KEEP){ noSplit.add(routes[li]); continue; } break; }
        routes.splice(li,1,{s:best.a,kg:load(best.a)},{s:best.b,kg:load(best.b)});
      } }
    // 4) Araç ataması: yükü taşıyan en küçük araç, şoför uygunluğuyla
    const allR=fixedRoutes.concat(routes.map(r=>({...r,s:order(r.s)})));
    const va0=assignVehicles(allR.map(r=>r.kg),veh,avail);
    let rs=veh.map(()=>[]); const fixedV=new Set(), lost=[];
    allR.forEach((r,k)=>{ if(va0[k]>=0){ rs[va0[k]]=r.s; if(r.fixed) fixedV.add(va0[k]); } else lost.push(r); });
    const usedV=new Set(rs.map((r,i)=>r.length&&!fixedV.has(i)?i:-1).filter(i=>i>=0));
    // 5) İyileştirme a) bir durağı başka tura taşımak toplam maliyeti düşürüyorsa taşı
    const relocate=()=>{ let any=false;
      for(let a=0;a<K;a++){ if(fixedV.has(a)) continue; for(let pi=0;pi<rs[a].length;pi++){
        const s=rs[a][pi]; if(first[s]) continue;
        const ra=rs[a].slice(); ra.splice(pi,1); if(KEEP && !ra.length) continue; const baseA=cost(rs[a],a), newA=cost(ra,a);
        let bestMove=null;
        for(let b=0;b<K;b++){ if(b===a || !usedV.has(b)) continue; const rb=rs[b]; const baseB=cost(rb,b);
          const q0 = rb.length && first[rb[0]] ? 1 : 0;
          for(let q=q0;q<=rb.length;q++){ const t=rb.slice(); t.splice(q,0,s); const d=newA+cost(t,b)-baseA-baseB; if(d<-1e-6 && (!bestMove||d<bestMove.d)) bestMove={d,b,t}; } }
        if(bestMove){ rs[a]=ra; rs[bestMove.b]=bestMove.t; any=true; pi--; }
      } }
      return any; };
    // b) takas: iki turdan birer parça (1-3 durak) karşılıklı değiştirilir ya da bir blok (2-3 durak) başka tura taşınır.
    //    Tek taşıma kapasite yüzünden yapılamıyorsa (dolu araçta yer açmak gerekir) bunu çözer. Yalnız yakın duraklar denenir.
    const bestIns=(r,seg,v)=>{ if(!seg.length) return {r,c:cost(r,v)}; const q0=r.length&&first[r[0]]?1:0; let best=null;
      for(const sg of seg.length>1? [seg,seg.slice().reverse()] : [seg]) for(let q=q0;q<=r.length;q++){ const t=r.slice(0,q).concat(sg,r.slice(q)); const c=cost(t,v); if(!best||c<best.c) best={r:t,c}; }
      return best; };
    const exchange=()=>{ if(!NB) return false;
      const where=[]; rs.forEach((r,v)=>r.forEach(i=>{ where[i]=v; }));
      for(let a=0;a<K;a++){ if(fixedV.has(a) || !usedV.has(a)) continue;
        for(let p=0;p<rs[a].length;p++) for(let la=1;la<=3 && p+la<=rs[a].length;la++){
          if(overBudget()) return false;
          const segA=rs[a].slice(p,p+la); if(segA.some(x=>first[x])) break;
          const restA=rs[a].slice(0,p).concat(rs[a].slice(p+la)), baseA=cost(rs[a],a);
          const cand=new Set(); for(const x of [segA[0],segA[la-1]]) for(const u of near[x]) cand.add(u);
          for(const u of cand){ const b=where[u]; if(b==null || b===a || fixedV.has(b) || !usedV.has(b)) continue;
            const rb=rs[b], qu=rb.indexOf(u), baseB=cost(rb,b);
            for(let lb=0;lb<=3;lb++){ if(lb===0 && la===1) continue;   // tek durak taşıma relocate'te
              for(let q=lb? Math.max(0,qu-lb+1) : qu; q<=(lb? qu : qu); q++){ if(q+lb>rb.length) continue;
                const segB=rb.slice(q,q+lb); if(segB.some(x=>first[x])) continue;
                const restB=rb.slice(0,q).concat(rb.slice(q+lb));
                if(load(restA)+load(segB)>veh[a].cap*TOL+1e-6 && load(rs[a])<=veh[a].cap*TOL) continue;   // hızlı ön eleme: kapasiteyi yeni aşacak hamle
                if(load(restB)+load(segA)>veh[b].cap*TOL+1e-6 && load(rb)<=veh[b].cap*TOL) continue;
                const nA=bestIns(restA,segB,a), nB=bestIns(restB,segA,b); if(KEEP && (!nA.r.length || !nB.r.length)) continue;
                if(TP>0 && frag(nA.r)+frag(nB.r)>frag(rs[a])+frag(rb)) continue;   // ERP turlarını koru: takas grupları daha fazla bölmez
                if(nA.c+nB.c-baseA-baseB<-1e-6){ rs[a]=nA.r; rs[b]=nB.r; return true; } } } } } }
      return false; };
    let guard=0;
    while(guard++<60){
      let moved=relocate();
      if(!moved && deep) moved=exchange();
      rs=rs.map((r,i)=>fixedV.has(i)?r:twoOpt(r));
      if(!moved) break;
    }
    let obj=lost.length*1e5; rs.forEach((r,v)=>{ if(r.length && !fixedV.has(v)) obj+=cost(r,v)+FIX; });
    const feas=!lost.length && rs.every((r,v)=>fixedV.has(v) || load(r)<=veh[v].cap*TOL+1e-6);   // hiçbir araç kapasiteyi aşmıyor
    return {rs,fixedV,lost,obj,feas};
  }

  // Başlangıçlar: ilki eski yöntem. Yalnız ERP turları serbestken (kullanıcı 9.12.2026: "ERP gruplarını koru"da en ucuz diye gruplar bozulmaz)
  // ek başlangıçlar denenir: ERP turlarından, yön dilimlerinden. Önce hepsi hızlı iyileştirmeyle (tek taşıma) kıyaslanır,
  // en iyi üçü (ilki her zaman dahil) takaslarla derinleştirilir.
  const starts=[()=>TP>0? startGrouped(TP) : startSavings()];
  if(TP===0){
    if(new Set(freeIds.map(i=>tk[i])).size>1) starts.push(()=>startGrouped(0));
    if(hasXY && freeIds.length>3){ const caps=[capMax]; if(SM>0 && SM<capMax) caps.push(SM);
      for(const c of caps) for(let k=0;k<6;k++) starts.push(()=>startSweep(k*Math.PI/3,c)); }
  }
  const sig=routes=>routes.map(r=>r.s.slice().sort((a,b)=>a-b).join(',')).sort().join('|');
  const quick=[], seen=new Set();
  // Kapasiteyi aşan plan asla seçilmez (9.12.2026): süre dolsa da kapasiteye uyan bir aday bulunana kadar başlangıçlar denenir
  const better=(a,b)=>!b || (a.feas&&!b.feas) || (a.feas===b.feas && a.obj<b.obj-1e-6);
  for(let si=0; si<starts.length; si++){ if(si && overBudget() && quick.some(q=>q.feas)) break;
    const r0=starts[si](), k=sig(r0); if(seen.has(k)) continue; seen.add(k);
    const f=finish(r0,false); quick.push({si,r0,obj:f.obj,feas:f.feas,res:f}); }
  const anyFeas=quick.some(q=>q.feas), pool=anyFeas? quick.filter(q=>q.feas) : quick;
  const deepSet=(pool.includes(quick[0])? [quick[0]] : []).concat(pool.filter(q=>q!==quick[0]).sort((a,b)=>a.obj-b.obj)).slice(0,3);
  let best=null;
  for(const q of deepSet){ if(best && overBudget()) break; let r=finish(q.r0,true); if(better(q.res,r)) r=q.res; if(better(r,best)) best=r; }
  const {rs,fixedV,lost}=best;
  // 6) Son yüklere göre araçları yeniden seç ve şoförleri eşleştir
  const fin=rs.map((r,i)=>({stops:r,name:fixedV.has(i)?(fixedRoutes.find(f=>f.s===r)||{}).name||'':'',fixed:fixedV.has(i)})).filter(r=>r.stops.length)
    .concat(lost.map(r=>({stops:r.s,name:r.name||'',fixed:!!r.fixed})));
  return finalize(fin);
}
/* Tur–Depo listesi satırları. Her satır kendi ayırıcısıyla okunur (Tab, ; ya da ,); hiçbiri yoksa boşlukla yazılmış sayılır:
   "AVUSTURYA FRISCH KÖLN FEST" → sondaki FEST/SABIT ayrılır, kalan sondan bilinen depo adıyla (depots) eşleştirilir.
   Başlık satırı (TOUR DEPOT …) atlanır. bad: anlaşılamayan satırlar. */
const FIX_RE=/^(x|evet|sabit|ja|fest|1|✓)/i;
function tourRows(text, depots){
  const rows=[], bad=[], dk=(depots||[]).map(d=>({key:String(d).trim().toUpperCase(), t:String(d).trim().split(/\s+/).map(norm)})).filter(d=>d.t.length&&d.t[0]).sort((a,b)=>b.t.length-a.t.length);
  String(text||'').replace(/\r/g,'').split('\n').forEach(line=>{ const l=line.trim(); if(!l) return;
    let tour, dep, fx=false;
    const sep=['\t',';',','].find(s=>l.includes(s));
    if(sep){ const r=splitText(l)[0]; tour=(r[0]||'').trim(); dep=(r[1]||'').trim(); fx=!!(r[2] && FIX_RE.test(r[2].trim())); }
    else { const w=l.split(/\s+/); if(w.length>2 && /^(fest|sabit|fix|x)$/i.test(w[w.length-1])){ fx=true; w.pop(); }
      const wn=w.map(norm), m=dk.find(d=>d.t.length<w.length && d.t.every((x,i)=>wn[w.length-d.t.length+i]===x));
      if(m){ dep=m.key; tour=w.slice(0,w.length-m.t.length).join(' '); } else if(w.length>1 && !dk.length){ dep=w.pop(); tour=w.join(' '); } else { tour=l; dep=''; } }
    if(/^(tur|tour)$/i.test(tour) || (/^(tur|tour)\b/i.test(l) && /depo/i.test(l) && !dep)) return;   // başlık
    if(/^(tur|tour)\s+(depo|depot)$/i.test(tour+' '+dep) ) return;
    if(!tour || !dep){ bad.push(l); return; }
    rows.push({tour, depot:dep.toUpperCase(), fixed:fx}); });
  return {rows, bad}; }
function parseFixed(text, depots){ const f=new Set(); tourRows(text,depots).rows.forEach(r=>{ if(r.fixed) f.add(norm(r.tour)); }); return f; }
function parseTours(text, depots){ const m={}; tourRows(text,depots).rows.forEach(r=>{ m[norm(r.tour)]=r.depot; }); return m; }
/* Gerçek çıkış saatlerine göre teslim saati kaçan durakları düzelt: önce tur içi sıra, sonra daha uygun tura taşıma */
function repair({routes,pts,T,D,veh,svcH,openH,maxH,maxHFar}){
  const lim=r=>r.some(q=>pts[q]&&pts[q].far)? Math.max(maxH,maxHFar||maxH) : maxH;
  const dist=r=>{ if(!r.length) return 0; let x=D[0][r[0]]; for(let i=1;i<r.length;i++) x+=D[r[i-1]][r[i]]; return x+D[r[r.length-1]][0]; };
  const VT=v=>{ const x=veh&&v!=null&&v>=0? veh[v] : null; return [x&&x.tf>0? x.tf : 1, (x&&x.sd)||0]; };   // araç sınıfı: yol çarpanı, durak farkı
  const late=(r,dep,v)=>{ const [f,sd]=VT(v); let t=dep,prev=0,L=0; for(const i of r){ t+=T[prev][i]*f; const x=twStep(pts[i],t,openH); t=x[0]; L+=x[1]; t+=svcH[i]+sd; prev=i; } return L; };
  const hrs=(r,v)=>{ if(!r.length) return 0; const [f,sd]=VT(v); let s=T[0][r[0]]; for(let i=1;i<r.length;i++) s+=T[r[i-1]][r[i]]; return (s+T[r[r.length-1]][0])*f+r.reduce((a,i)=>a+svcH[i]+sd,0); };
  const load=r=>r.reduce((s,i)=>s+pts[i].kg,0);
  const reorder=(r,dep,rv)=>{ // saat sırası önce, kalan en yakın komşu
    const dl=r.filter(i=>pts[i].deadline!=null).sort((a,b)=>pts[a].deadline-pts[b].deadline);
    const out=dl.slice(), left=new Set(r.filter(i=>!dl.includes(i))); let cur=out.length?out[out.length-1]:0;
    while(left.size){ let b=null,bd=Infinity; for(const j of left){ if(T[cur][j]<bd){bd=T[cur][j];b=j;} } out.push(b); left.delete(b); cur=b; }
    // saatli durakları mümkün olduğunca geriye kaydır (yol üstündeki duraklar önce)
    return late(out,dep,rv)*500+dist(out) < late(r,dep,rv)*500+dist(r)-1e-6? out : r; };
  let changed=false;
  for(let it=0; it<40; it++){
    let improved=false;
    for(const a of routes){ if(a.fixed) continue; const r2=reorder(a.stops,a.dep,a.v); if(r2!==a.stops && hrs(r2,a.v)<=Math.max(lim(r2),hrs(a.stops,a.v))){ a.stops=r2; improved=changed=true; } }
    const lateR=routes.filter(r=>!r.fixed && late(r.stops,r.dep,r.v)>1e-6);
    let best=null;
    for(const a of lateR) for(const s of a.stops){ if(pts[s].deadline==null && pts[s].open==null && a.stops.length>1) continue;
      const ra=a.stops.filter(x=>x!==s); const base=late(a.stops,a.dep,a.v);
      for(const b of routes){ if(b===a || b.fixed || b.v<0) continue; if(load(b.stops)+pts[s].kg>veh[b.v].cap) continue;
        if(pts[s].near && b.stops.some(q=>pts[q].far)) continue; const bb=late(b.stops,b.dep,b.v);
        for(let q=0;q<=b.stops.length;q++){ const rb=b.stops.slice(); rb.splice(q,0,s); if(hrs(rb,b.v)>lim(rb)) continue;
          const gain=(base+bb)-(late(ra,a.dep,a.v)+late(rb,b.dep,b.v)); if(gain<=1e-6) continue; const sc=gain*500-(dist(ra)+dist(rb)-dist(a.stops)-dist(b.stops)); if(sc<=1e-6) continue; if(!best||sc>best.sc) best={sc,a,b,ra,rb}; } } }
    if(best){ best.a.stops=best.ra; best.b.stops=best.rb; improved=changed=true; }
    if(!improved) break;
  }
  return changed;
}
/* Son düzeltme: gerçek çıkış saatiyle, teslim saatini bozmadan km'yi azalt (aynı adresteki duraklar yan yana) */
function polish({routes,pts,T,D,svcH,openH,veh}){
  let F=1, SD=0;   // turun aracının yol çarpanı ve durak farkı (her tur için aşağıda)
  const late=(r,dep)=>{ let t=dep,prev=0,L=0; for(const i of r){ t+=T[prev][i]*F; const x=twStep(pts[i],t,openH); t=x[0]; L+=x[1]; t+=svcH[i]+SD; prev=i; } return L; };
  const dist=r=>{ if(!r.length) return 0; let x=D[0][r[0]]; for(let i=1;i<r.length;i++) x+=D[r[i-1]][r[i]]; return x+D[r[r.length-1]][0]; };
  for(const R of routes){ if(R.fixed || R.stops.length<3) continue; { const x=veh&&R.v>=0? veh[R.v] : null; F=x&&x.tf>0? x.tf : 1; SD=(x&&x.sd)||0; }
    const depOf=q=>R.slot!=null? Math.max(R.slot, openH-T[0][q[0]]*F) : R.dep; const late2=q=>late(q,depOf(q));
    let r=R.stops.slice(), L=late2(r), d=dist(r), imp=true, g=0; const lock=pts[r[0]].first?1:0;
    while(imp && g++<100){ imp=false;
      for(let i=lock;i<r.length;i++) for(let j=lock;j<r.length;j++){ if(i===j) continue; // tek durak taşıma
        const q=r.slice(); const [x]=q.splice(i,1); q.splice(j,0,x); const nd=dist(q); if(nd<d-1e-6){ const nl=late2(q); if(nl<=L+1e-6){ r=q; d=nd; L=nl; imp=true; } } }
      for(let i=lock;i<r.length-1;i++) for(let k=i+1;k<r.length;k++){ // 2-opt
        const q=r.slice(); q.splice(i,k-i+1,...r.slice(i,k+1).reverse()); const nd=dist(q); if(nd<d-1e-6){ const nl=late2(q); if(nl<=L+1e-6){ r=q; d=nd; L=nl; imp=true; } } } }
    R.stops=r; }
}
/* Sadece sıralama (kullanıcı 15.11.2026): turların içeriği ve aracı değişmez; ilk durak kuralı, teslim/açılış saatleri gözetilir */
function resequence({routes,pts,T,D,svcH,openH,veh}){
  let F=1, SD=0;   // turun aracının yol çarpanı ve durak farkı (her tur için aşağıda)
  const late=(r,dep)=>{ let t=dep,prev=0,L=0; for(const i of r){ t+=T[prev][i]*F; const x=twStep(pts[i],t,openH); t=x[0]; L+=x[1]; t+=svcH[i]+SD; prev=i; } return L; };
  const dist=r=>{ if(!r.length) return 0; let x=D[0][r[0]]; for(let i=1;i<r.length;i++) x+=D[r[i-1]][r[i]]; return x+D[r[r.length-1]][0]; };
  for(const R of routes){ if(R.stops.length<2) continue; { const x=veh&&R.v>=0? veh[R.v] : null; F=x&&x.tf>0? x.tf : 1; SD=(x&&x.sd)||0; }
    // Kilitli duraklar (kullanıcı 9.12.2026: "bir müşterinin sırasını sabitleyip kalanını sıralat") yerinde kalır; diğerleri boş yerlere sıralanır
    const lk=(R.lock||[]).filter(k=>R.stops.includes(k));
    if(lk.length){ const pos=new Map(lk.map(k=>[R.stops.indexOf(k),k])), n0=R.stops.length;
      const build=f=>{ const out=[]; let fi=0; for(let x=0;x<n0;x++) out.push(pos.has(x)? pos.get(x) : f[fi++]); return out; };
      const dep=R.dep!=null?R.dep:(openH||7), sc=f=>{ const q=build(f); return late(q,dep)*1000+dist(q); };
      let f=R.stops.filter(k=>!lk.includes(k)), best=sc(f), imp=true, g=0;
      while(imp && g++<150){ imp=false;
        for(let i=0;i<f.length;i++) for(let j=0;j<f.length;j++){ if(i===j) continue; const q=f.slice(); const [x]=q.splice(i,1); q.splice(j,0,x); const c=sc(q); if(c<best-1e-6){ f=q; best=c; imp=true; } }
        for(let i=0;i<f.length-1;i++) for(let k=i+1;k<f.length;k++){ const q=f.slice(); q.splice(i,k-i+1,...f.slice(i,k+1).reverse()); const c=sc(q); if(c<best-1e-6){ f=q; best=c; imp=true; } } }
      R.stops=build(f); continue; }
    // aynı adres (50 m içi) blok: birlikte kalır, iç sırası korunur (kullanıcı, 19.11.2026)
    const B=[]; R.stops.forEach(i=>{ const b=B.find(b=>hav(pts[b[0]],pts[i])<0.05); if(b) b.push(i); else B.push([i]); });
    if(B.length<2){ R.stops=B[0]; continue; }
    const flat=bo=>bo.flatMap(b=>B[b]);
    const dep=R.dep!=null?R.dep:(openH||7); const sc=bo=>{ const q=flat(bo); return late(q,dep)*1000+dist(q); };
    const all=B.map((_,k)=>k), fb=all.find(k=>B[k].some(i=>pts[i].first)); const head=fb!=null?[fb]:[];
    const c0=b=>B[b][0], dB=(a,b)=>(D[a<0?0:c0(a)][b<0?0:c0(b)]+D[b<0?0:c0(b)][a<0?0:c0(a)])/2;
    const nn=pre=>{ const out=pre.slice(), left=new Set(all.filter(k=>!pre.includes(k))); let cur=out.length?out[out.length-1]:-1;
      while(left.size){ let b=null,bd=Infinity; for(const j of left){ const d=dB(cur,j); if(d<bd){bd=d;b=j;} } out.push(b); left.delete(b); cur=b; } return out; };
    const mdl=b=>Math.min(...B[b].map(i=>pts[i].deadline??99));
    const dl=all.filter(k=>k!==fb && mdl(k)<99).sort((a,b)=>mdl(a)-mdl(b));
    let cur=all.slice(); if(fb!=null && cur[0]!==fb) cur=[fb,...cur.filter(k=>k!==fb)];
    let r=[cur,nn(head),nn(head.concat(dl))].sort((a,b)=>sc(a)-sc(b))[0].slice();
    const lock=fb!=null?1:0; let L=late(flat(r),dep), d=dist(flat(r)), imp=true, g=0;
    const tryQ=q=>{ const f=flat(q), nd=dist(f); if(nd<d-1e-6){ const nl=late(f,dep); if(nl<=L+1e-6){ r=q; d=nd; L=nl; return true; } } return false; };
    while(imp && g++<150){ imp=false;
      for(let i=lock;i<r.length;i++) for(let j=lock;j<r.length;j++){ if(i===j) continue; const q=r.slice(); const [x]=q.splice(i,1); q.splice(j,0,x); if(tryQ(q)) imp=true; }
      for(let i=lock;i<r.length-1;i++) for(let k=i+1;k<r.length;k++){ const q=r.slice(); q.splice(i,k-i+1,...r.slice(i,k+1).reverse()); if(tryQ(q)) imp=true; } }
    R.stops=flat(r); }
}
function tourKey(t){ const s=String(t||''); return (RULES.tourStrip? s.replace(RULES.tourStrip,' ') : s).replace(/\s+/g,' ').trim() || s; }
/* Firmaya özel kg raporu (profil > features.kgReport): {total, rows:[[anahtar,etiket]], rules:[{tour?,depot?,add:[anahtar]}]}.
   Kurallar sırayla denenir, ilk eşleşen uygulanır; koşulsuz kural varsayılandır. Geçersizse null döner. */
function kgReport(stops, K){
  if(!K||typeof K!=='object'||!Array.isArray(K.rows)||!Array.isArray(K.rules)) return null;
  const c={}; K.rows.forEach(([k])=>c[k]=0);
  const rules=K.rules.map(r=>{ let re=null; try{ re=r.tour? new RegExp(r.tour) : null; }catch(e){ re=/(?!)/; } return {re, dep:r.depot!=null? norm(r.depot) : null, add:Array.isArray(r.add)? r.add : []}; });
  (stops||[]).forEach(s=>{ const tn=norm((s.turs&&s.turs[0])||s.tur||''), kg=+s.kg||0, dep=norm(s.depo||'');
    if(K.total && K.total in c) c[K.total]+=kg;
    const m=rules.find(r=>(!r.re||r.re.test(tn)) && (r.dep==null||r.dep===dep));
    if(m) m.add.forEach(k=>{ if(k in c) c[k]+=kg; }); });
  return K.rows.map(([k,label])=>[String(label==null?k:label), c[k]||0]);
}
// Adres servisinin bulduğu yer, aranan adresle uyuşuyor mu? (sokak adı + posta kodu ya da şehir)
// "Hagenauerstr." = "Hagenauer Straße", "Bahnhof Str." = "Bahnhofstraße"; yazım ve boşluk farkı sayılmaz
const umlaut=s=>String(s||'').toLowerCase().replace(/ß/g,'ss').replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue');
const ABBR=t=>t.replace(/\bst\.?(?=[\s-])/g,'sankt').replace(/\bdr\.?(?=[\s-])/g,'doktor').replace(/\bprof\.?(?=[\s-])/g,'professor');
// Sokak türü (Straße, Weg, Platz…) ayrı tutulur: Bahnhofstraße ≠ Bahnhofsplatz
const TYPES=['strasse','str','weg','platz','allee','ring','damm','gasse','ufer','chaussee','pfad','steig','markt','wall','graben','hof','berg','feld'];
function streetParts(s){ let t=ABBR(umlaut(s)).replace(/\d.*$/,'').trim();
  t=t.replace(/str\.(?=\s|$)/g,'strasse').replace(/str(?=\s|$)/g,'strasse');
  const flat=t.replace(/[^a-z]/g,''); let type='';
  for(const ty of TYPES){ if(flat.endsWith(ty) && flat.length>ty.length+2){ type= ty==='str'?'strasse':ty; break; } }
  let base=type? flat.slice(0,flat.length-type.length) : flat; base=base.replace(/s$/,'');   // Bahnhofs- = Bahnhof-
  return {base, type}; }
function streetKey(s){ const p=streetParts(s); return p.base+(p.type?'|'+p.type:''); }
const PREFIX=/^(bad|sankt|neu|bergisch|alt|gross|klein|hohen|nieder|ober|unter|markt|stadt)$/;
function placeKey(s){ const w=ABBR(umlaut(s)).split(/[\s\/,(]+/).map(x=>x.replace(/[^a-z-]/g,'')).filter(Boolean);
  if(!w.length) return ''; const f=w[0].split('-')[0]; return (PREFIX.test(f) && (w[1]||w[0].includes('-'))) ? w.slice(0,2).join('').replace(/-/g,'') : f; }
function addrMatch(want, got, cc){
  // Ev/iş yeri sonuçlarında 'name' firma ya da bina adıdır, sokak değil: sokak yalnız 'street' alanından ya da sokak sonucunun adından okunur
  const A=streetParts(want.street), B=streetParts(got.street || (got.type==='street' || got.osm_key==='highway' ? got.name : ''));
  const street=!B.base ? true : !A.base ? false : ((A.base===B.base || (A.base.length>=5 && B.base.length>=5 && (A.base.includes(B.base)||B.base.includes(A.base)))) && (!A.type || !B.type || A.type===B.type));
  const nl=(cc||'')==='nl' || /^\d{4}[A-Z]{0,2}$/.test(String(want.pk||'').replace(/\s/g,'').toUpperCase());
  const norm=v=>{ const x=String(v||'').replace(/\s/g,'').toUpperCase(); return nl? x.slice(0,4) : x; };
  const pa=norm(want.pk), pb=norm(got.postcode);
  const ca=placeKey(want.city), cands=[got.city,got.locality,got.district,got.county].map(placeKey).filter(Boolean);
  const place=(!!pa && !!pb && pa===pb) || (!!ca && cands.some(c=>c===ca||(c.length>=5&&ca.length>=5&&(c.startsWith(ca)||ca.startsWith(c)))));
  return {street, place: (pb || cands.length) ? place : true, pkExact: !!pa && pa===pb}; }
// Bulunan nokta posta kodu bölgesinin dışında mı? Bölge sınırı yok, posta kodu merkezleri var:
// nokta kendi PK merkezine 3 km'den uzak ve başka bir PK merkezine 2,5 kat daha yakınsa dışarıda sayılır (kırsal büyük PK'larda yanlış alarm vermez)
function pkOutside(pt, pk, table){
  const own=table && table[pk]; if(!own) return null;
  const d0=hav(pt,{lat:own[0],lng:own[1]}); if(d0<=3) return {out:false, km:d0};
  let dn=Infinity, near=null; for(const k in table){ if(k===pk) continue; const e=table[k]; if(Math.abs(e[0]-pt.lat)>0.3) continue; const d=hav(pt,{lat:e[0],lng:e[1]}); if(d<dn){ dn=d; near=k; } }
  return {out: d0>2.5*dn, km:d0, near, nearKm:dn}; }
/* Yapıştırılan konum (kullanıcı 10.12.2026): Google Maps linki, "50.93, 6.95" ya da 50°56'10"N 6°57'12"E.
   Kısa link (maps.app.goo.gl) → {short:true}: sunucu yönlendirmeyi çözer. Konum okunamazsa null. */
function parseLoc(text){
  const t=String(text||'').trim(); if(!t) return null;
  const ok=(a,b)=>{ const lat=+a, lng=+b; return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180&&!(lat===0&&lng===0)? {lat,lng} : null; };
  if(/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl|g\.co)\//i.test(t)) return {short:true};
  let s=t; try{ s=decodeURIComponent(t); }catch(e){}
  const D='(-?\\d{1,3}\\.\\d+)';
  // iğnenin kendisi (!3d/!4d) haritanın ortasından (@) önce gelir
  let m=s.match(new RegExp('!3d'+D+'!4d'+D)); if(m) return ok(m[1],m[2]);
  m=s.match(new RegExp('[?&](?:q|query|ll|daddr|destination|center)=(?:loc:)?'+D+'\\s*,\\s*'+D)); if(m) return ok(m[1],m[2]);
  m=s.match(new RegExp('/@'+D+','+D)); if(m) return ok(m[1],m[2]);
  m=s.match(new RegExp('/(?:place|search|dir)/(?:[^/]*/)?'+D+',\\s*\\+?'+D)); if(m) return ok(m[1],m[2]);
  if(/^https?:/i.test(s)) return null;
  m=s.match(/(\d{1,3})°\s*(\d{1,2})['′]\s*([\d.,]+)\s*["″]?\s*([NS])[\s,;]+(\d{1,3})°\s*(\d{1,2})['′]\s*([\d.,]+)\s*["″]?\s*([EOW])/i);
  if(m){ const dd=(d,mi,se,h)=>(+d + +mi/60 + parseFloat(se.replace(',','.'))/3600)*(/[SW]/i.test(h)?-1:1); return ok(dd(m[1],m[2],m[3],m[4]), dd(m[5],m[6],m[7],m[8])); }
  m=s.match(/^\s*(-?\d{1,2}\.\d+)\s*[,; ]\s*(-?\d{1,3}\.\d+)\s*$/); if(m) return ok(m[1],m[2]);
  m=s.match(/^\s*(-?\d{1,2},\d+)\s*[; ]\s*(-?\d{1,3},\d+)\s*$/); if(m) return ok(m[1].replace(',','.'),m[2].replace(',','.'));
  return null; }
return {parseLoc,detectCols,missingFields,twStep,twMiss,TW_TOL,addrMatch,pkOutside,streetKey,kgReport,FIELDS,checkStop,guessCc,PK_RE,setRules,tourKey,parseNote,tourDep,polish,repair,resequence,parseFixed,tourRows,matchDrivers,assignVehicles,maxTours,parseTours,cc,COUNTRY_NAME,num,norm,splitText,decodeText,gridToRows,groupStops,hav,solve};
})();
if(typeof module!=='undefined') module.exports=Core;
