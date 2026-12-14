(function(){
if(typeof document==='undefined') return;
const $=id=>document.getElementById(id);
const COLORS=['#2563c9','#d9480f','#2b8a3e','#9c36b5','#0b8a8a','#c2255c','#5c7cfa','#a87900','#495057','#e8590c','#1098ad','#7048e8'];
/* Firma profili ve kayıtlı ayarlar sunucudan gelir (window.__BOOT). Değişiklikler sunucuya yazılır. */
const BOOT=window.__BOOT||{profile:{},state:{}}; const SV=BOOT.services||{}; const P=BOOT.profile||{}; const RL=P.rules||{}; const FT=P.features||{};
Core.setRules(RL);
const LS=(()=>{ const st=BOOT.state||{}, dirty=new Set(); let tm=null;
  const flush=(keepalive)=>{ if(!dirty.size) return; const body={}; dirty.forEach(k=>body[k]=st[k]===undefined?null:st[k]); dirty.clear();
    fetch('/api/state',{method:'PUT',headers:{'Content-Type':'application/json','X-Requested-With':'app'},body:JSON.stringify(body),keepalive:!!keepalive})
      .then(r=>{ if(r.status===401) location.href='/anmelden'; else if(!r.ok) throw new Error(r.status); })
      .catch(()=>{ Object.keys(body).forEach(k=>dirty.add(k)); const b=document.getElementById('saveWarn'); if(b) b.hidden=false; }); };
  addEventListener('pagehide',()=>flush(true));
  const q=k=>{ dirty.add(k); clearTimeout(tm); tm=setTimeout(flush,600); };
  return { get(k,d){ const v=st[k]; return v===undefined||v===null? d : v; }, set(k,v){ st[k]=v; q(k); }, del(k){ delete st[k]; q(k); }, flush(){ clearTimeout(tm); flush(true); } }; })();
const MAIN=()=> (P.mainDepot && depots.some(d=>N(d.key)===N(P.mainDepot))) ? P.mainDepot : (depots[0]?depots[0].key:'');
const ADV=k=> !P.advancedDepots || P.advancedDepots.some(x=>N(x)===N(k));
const N=Core.norm;
const fmt=(v,d=0)=>Number(v).toLocaleString('de-DE',{maximumFractionDigits:d,minimumFractionDigits:d});
function esc(s){ return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
/* dil: t_(metin), f_(kalıp, değerler…). Değerler (müşteri verisi) çevrilmez. */
const t_=s=>window.I18N?I18N.t(s):s, f_=(k,...a)=>window.I18N?I18N.f(k,...a):k.replace(/\{(\d)\}/g,(_,i)=>a[+i]==null?'':a[+i]);
/* Araç sınıfına göre yol süresi payı ve durak süresi (Geotab ölçümü, kullanıcı 10.12.2026): taşıma kapasitesi ≤1,5 t / ≤4 t / ≤8 t / üstü.
   1,5 t'a kadar araçta durak 4 dk kısa. Durak farkı, duraktan çıkan yol parçasına eklenir (varış saatleri ve tur süresi doğru kalır). */
const DP_DEF=[23,35,42,36], vCls=cap=>cap<=1500?0:cap<=4000?1:cap<=8000?2:3;
const dpOf=i=>{ const x=$('dp'+i), n=x? +x.value : NaN; return x && x.value!=='' && isFinite(n) && n>=0? n : DP_DEF[i]; };
const vTF=v=>1+dpOf(v? vCls(+v.cap||0) : 0)/100, vSD=v=>(!v || vCls(+v.cap||0)===0)? -Math.min(4,Math.max(0,+$('svc').value||0))/60 : 0;
const vehX=veh=>veh.map(v=>({...v, tf:vTF(v), sd:vSD(v)}));
const rVeh=(g,r)=> r.v>=0? g.veh[r.v] : (g.veh.filter(v=>v.cap>=(r.kg||0)).sort((a,b)=>a.cap-b.cap)[0]||null);

/* ---------- depolar ---------- */
let depots=LS.get('tp_depots',null)||(P.depots||[]).map(d=>({...d}));
const depotByKey=k=>depots.find(d=>N(d.key)===N(k));
const plannedKeys=()=>depots.filter(d=>d.plan).map(d=>d.key);
function saveDepots(){ LS.set('tp_depots',depots); try{ tourMap=Core.parseTours(tourText,depKeys()); fixedSet=Core.parseFixed(tourText,depKeys()); $('tourCount').textContent=Object.keys(tourMap).length; tourBad(); renderTourTable(); }catch(e){} /* ilk yüklemede tur listesi henüz yok */ renderDepots(); renderFleet(); if(stops.length) readOrders(true); }
function renderDepots(){
  const tb=$('depotRows'); tb.innerHTML='';
  depots.forEach((d,i)=>{ const tr=document.createElement('tr');
    tr.innerHTML=`<td><input type="checkbox" id="dpl${i}"></td><td class="mono"><input id="dky${i}" style="width:9em"></td><td><input id="dad${i}"></td><td><button class="ghost" type="button" aria-label="Depoyu sil">✕</button></td>`;
    tr.querySelector('#dky'+i).value=d.key; tr.querySelector('#dpl'+i).checked=d.plan; tr.querySelector('#dad'+i).value=d.addr;
    tr.querySelector('#dky'+i).onchange=e=>{ const nk=e.target.value.trim().toUpperCase(); if(!nk || depots.some(x=>x!==d && N(x.key)===N(nk))){ e.target.value=d.key; return; }
      fleet.forEach(v=>{ if(N(v.depo)===N(d.key)) v.depo=nk; }); LS.set('tp_fleet3',fleet);
      const tr=Core.tourRows(tourText,depKeys()), old=d.key; d.key=nk; d.code=nk.slice(0,2);   // tur listesi de yeni depo adını alır
      if(tr.rows.some(r=>N(r.depot)===N(old))){ tr.rows.forEach(r=>{ if(N(r.depot)===N(old)) r.depot=nk; }); setTours(toursFromRows(tr.rows,tr.bad)); }
      saveDepots(); };
    tr.querySelector('button').onclick=()=>{ if(fleet.some(v=>N(v.depo)===N(d.key)) && !confirm(d.key+' deposunun araçları var. Depo yine de silinsin mi?')) return; depots.splice(i,1); saveDepots(); };
    tr.querySelector('#dpl'+i).onchange=e=>{ d.plan=e.target.checked; saveDepots(); };
    tr.querySelector('#dad'+i).onchange=e=>{ d.addr=e.target.value.trim(); saveDepots(); };
    tb.appendChild(tr); });
  $('plannedList').textContent=plannedKeys().join(', ')||'hiçbiri';
  $('noDepot').hidden=depots.length>0;
}
$('addDepot').onclick=()=>{ const dp=DE_UI?'DEPOT ':'DEPO '; let n=depots.length+1, k=dp+n; while(depots.some(d=>N(d.key)===N(k))) k=dp+(++n); depots.push({key:k,code:'D'+n,addr:'',plan:true}); saveDepots(); };

/* ---------- genel ayarlar ---------- */
let geo=LS.get('tp_geo',{}), manual=LS.get('tp_manual',{});
/* Müşteri konum düzeltmeleri (kullanıcı 10.12.2026): firma genelinde, müşteri başına (sunucuda customer_locations; örnek veride tp_locs_demo).
   Anahtar müşteri no, yoksa ad + posta kodu; depo anahtarda yok. ERP adresi sonradan değişirse düzeltme uygulanmaz. */
const LOC_DEMO=!!LS.get('tp_demo',false);
let LOCS=new Map((LOC_DEMO? LS.get('tp_locs_demo',[]) : (BOOT.locs||[])).map(l=>[l.key,l]));
// aynı müşteri no ile birden çok teslim adresi (şube) olabilir: anahtarda ERP'deki posta kodu da var (tester bulgusu PR 59)
const locKey=s=>{ const o=s.orig||s, pk=N(String(o.pk||'').replace(/\s+/g,'')); return String(s.cust||'').trim()? 'c|'+N(s.cust)+'|'+pk : 'n|'+N(s.name)+'|'+pk; };
const sameOrig=(a,b)=>!!a && !!b && N(a.street||'')===N(b.street||'') && N(String(a.pk||'').replace(/\s+/g,''))===N(String(b.pk||'').replace(/\s+/g,''));
async function saveLoc(rec){
  if(LOC_DEMO){ LOCS.set(rec.key,{...rec, at:new Date().toISOString()}); LS.set('tp_locs_demo',[...LOCS.values()]); return LOCS.get(rec.key); }
  const r=await fetch('/api/konum',{method:'PUT',headers:{'Content-Type':'application/json','X-Requested-With':'app'},body:JSON.stringify(rec)});
  if(r.status===401){ location.href='/anmelden'; throw new Error('401'); } if(!r.ok) throw new Error(f_('Kaydedilemedi ({0}). Tekrar deneyin.',r.status));
  const out=await r.json(); LOCS.set(out.key,out); return out; }
async function delLoc(key){
  if(LOC_DEMO){ LOCS.delete(key); LS.set('tp_locs_demo',[...LOCS.values()]); return; }
  const r=await fetch('/api/konum',{method:'DELETE',headers:{'Content-Type':'application/json','X-Requested-With':'app'},body:JSON.stringify({key})});
  if(!r.ok) throw new Error(f_('Kaydedilemedi ({0}). Tekrar deneyin.',r.status)); LOCS.delete(key); }
/* dosya okunduktan sonra: kayıtlı düzeltme varsa konum oradan; eski elle konumlar (tp_manual, depo anahtarlı) yeni kayda taşınır */
function applyLocs(){
  const moved=[];
  stops.forEach(s=>{ s.orig={street:s.street, pk:s.pk, city:s.city}; s.fix=null; s.locStale=null; const L=LOCS.get(locKey(s));
    if(L){ if(sameOrig(L.orig,s.orig)){ s.lat=L.lat; s.lng=L.lng; s.geo='manuel'; s.fix=L; } else s.locStale=L; }
    else if(manual[s.key]){ const m=manual[s.key]; s.lat=m.lat; s.lng=m.lng; s.geo='manuel'; moved.push(s); } });
  moved.forEach(s=>{ const k=s.key; saveLoc({key:locKey(s), name:s.name, orig:s.orig, street:s.street, pk:s.pk, city:s.city, cc:s.cc, lat:s.lat, lng:s.lng, src:'karte'})
    .then(L=>{ s.fix=L; delete manual[k]; LS.set('tp_manual',manual); renderLocs(); }).catch(e=>console.warn('Konum taşınamadı', e)); }); }
function setStopLoc(key, L){ stops.forEach(x=>{ if(locKey(x)!==key || (L && !sameOrig(L.orig, x.orig||x))) return; x.locStale=null;
  if(L){ x.lat=L.lat; x.lng=L.lng; x.geo='manuel'; x.fix=L; } else { x.lat=x.lng=undefined; x.geo=''; x.fix=null; } }); }
let stops=[], plan=null, map, layer, busy=false, lastGrid=null, lastDetect=null, mapPending=false;
const st=LS.get('tp_settings',{});
if(st.depart) $('depart').value=st.depart; /* yol süresi payı araç sınıfına göre (Geotab ölçümü, kullanıcı 10.12.2026); v7 öncesi firmalar yeni varsayılanlara geçer */ if(st.v>=7 && Array.isArray(st.drivePcts)) st.drivePcts.forEach((x,i)=>{ if($('dp'+i) && x!=null && x!=='') $('dp'+i).value=x; }); if(st.v>=5){ if(st.svc!=null) $('svc').value=st.svc; if(st.svcKg!=null) $('svcKg').value=st.svcKg; } if(st.v>=3 && st.v<6 && String(st.bigTh)==='3500') st.bigTh='2800'; // kullanıcı kararı: 2,8 t ve üstü büyük araç
  if(st.v>=3){ if(st.maxH) $('maxH').value=st.maxH; if(st.maxHFar) $('maxHFar').value=st.maxHFar; ['openT','bigTh','gapBig','gapSmall','goal','tourPen'].forEach(k=>{ if(st[k]!=null && st[k]!=='') $(k).value=st[k]; }); }
if(st.mode) document.querySelector(`input[name=mode][value=${st.mode}]`).checked=true;
/* Sade ayarlar (kullanıcı 10.12.2026): "Dengeli" ve "Korumalı (~40 km)" kalktı; eski seçimler Az araç + Serbest olur */
if(!['60','5'].includes(String($('goal').value))) $('goal').value='60';
if(document.querySelector('input[name=mode]:checked').value==='auto') $('tourPen').value='0';
const SEL_HINT={ goal:{ '60':'Turlar araç kapasitesine ve tur süresine kadar doldurulur; toplam km en az olur.', '5':'Her uygun araç ve şoför bir tur alır; turlar kısalır, toplam km artar.' },
  erpMode:{ auto0:'ERP turları da denenir, en kısa plan seçilir.', mix:'ERP turları kalır, boş yer yakın duraklarla doldurulur.', crm:'Turlarınızı kendiniz kurduysanız: program yalnız sırayı belirler.' } };
const selHint=()=>{ for(const [s,h] of [['goal','goalHint'],['erpMode','erpHint']]){ const e=$(h); if(e && $(s)) e.textContent=t_(SEL_HINT[s][$(s).value]||''); } };
$('goal').addEventListener('change',selHint);
/* Tek ERP tur seçimi → gizli mode + tourPen; tek bekleme alanı → gapSmall, gapBig = 2× (eski değerler, alan değişene kadar aynen kalır) */
const erpSync=()=>{ const m=mode(); $('erpMode').value= m==='crm'?'crm' : m==='mix'?'mix' : 'auto0'; selHint(); };
$('erpMode').onchange=()=>{ const v=$('erpMode').value, m=v.startsWith('auto')?'auto':v; document.querySelector(`input[name=mode][value=${m}]`).checked=true;
  if(v==='auto0') $('tourPen').value='0'; else if(+$('tourPen').value===0) $('tourPen').value='40'; saveSettings(); selHint(); };
$('gapOne').value=$('gapSmall').value;
$('gapOne').onchange=()=>{ const g=Math.max(0,+$('gapOne').value||0); $('gapSmall').value=g; $('gapBig').value=g*2; saveSettings(); };
if(st.exZero===false) $('exZero').checked=false;
/* bugünün tarihi yerel saatle (UTC'ye göre gece 00-01/02 arası bir gün geride kalıyordu) */
const todayIso=()=>{ const d=new Date(); return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10); };
// varsayılan teslim günü yarın (kullanıcı 11.12.2026: planlama ertesi gün için yapılır); pazar atlanır
const nextDayIso=()=>{ const d=new Date(); d.setDate(d.getDate()+1); if(d.getDay()===0) d.setDate(d.getDate()+1); return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10); };
$('date').value=nextDayIso();
const mode=()=>document.querySelector('input[name=mode]:checked').value;
erpSync();
function saveSettings(){ LS.set('tp_settings',{v:7,tourPen:$('tourPen').value,drivePcts:[0,1,2,3].map(i=>$('dp'+i).value),svcKg:$('svcKg').value,goal:$('goal').value,openT:$('openT').value,bigTh:$('bigTh').value,gapBig:$('gapBig').value,gapSmall:$('gapSmall').value,depart:$('depart').value,svc:+$('svc').value,maxH:+$('maxH').value,maxHFar:+$('maxHFar').value,mode:mode(),exZero:$('exZero').checked}); }
$('dpReset').onclick=e=>{ e.preventDefault(); DP_DEF.forEach((x,i)=>{ $('dp'+i).value=x; }); saveSettings(); };
document.querySelectorAll('#tourPen,#dp0,#dp1,#dp2,#dp3,#svcKg,#goal,#depart,#openT,#bigTh,#gapBig,#gapSmall,#svc,#maxH,#maxHFar,input[name=mode],#exZero').forEach(e=>e.addEventListener('change',()=>{ saveSettings(); if(e.id==='exZero') readOrders(true); }));

/* yeni ayarlar (HTL, maliyet) */
const SET2=['driveUrl','driveToken','htlOn','htlName','htlTime','htlDriver','cDiesel','cDriver','cL1','cL2','cL3','cL4','cW1','cW2','cW3','cW4'];
(()=>{ const v=LS.get('tp_set2',{}); SET2.forEach(id=>{ const el=$(id); if(!el||v[id]==null) return; if(el.type==='checkbox') el.checked=!!v[id]; else el.value=v[id]; });
  SET2.forEach(id=>$(id).addEventListener('change',()=>{ const o={}; SET2.forEach(k=>{ const e=$(k); o[k]=e.type==='checkbox'?e.checked:e.value; }); LS.set('tp_set2',o); if(plan) renderReport(); })); })();
// WSC alımı o gün var mı (tarihe göre hatırlanır; kullanıcı, 23.11.2026)
let wscDays=LS.get('tp_wsc',{});
const wscOn=()=>!!(plan && wscDays[plan.date]);
$('wscToday').addEventListener('change',()=>{ if(!plan) return; if($('wscToday').checked) wscDays[plan.date]=1; else delete wscDays[plan.date];
  const k={}; Object.keys(wscDays).sort().slice(-30).forEach(d=>k[d]=1); wscDays=k; LS.set('tp_wsc',wscDays); renderReport(); });
/* ---------- tur listesi ---------- */
const DE_UI=(window.I18N&&I18N.lang)==='de';
const TOURS_HEAD_TR='TUR\tDEPO\tSABİT', TOURS_HEAD_DE='TOUR\tDEPOT\tFEST';
// Almanca arayüzde Türkçe başlık satırı (eski profil/kayıt) gösterilmez; ayrıştırıcı ikisini de tanır
const deHead=t=>{ if(!DE_UI||typeof t!=='string') return t; const n=t.indexOf('\n'), h=(n<0?t:t.slice(0,n)).trim(), m=h.match(/^tur\s*([\t;,])\s*depo(\s*[\t;,]\s*sab[iİı]t)?$/i);
  return m? 'TOUR'+m[1]+'DEPOT'+(m[2]?m[1]+'FEST':'')+(n<0?'':t.slice(n)) : t; };
const DEFAULT_TOURS=deHead(P.toursText||(DE_UI?TOURS_HEAD_DE:TOURS_HEAD_TR));
/* Haftalık tur günleri: tur gününde olmayan müşteri uyarılır, istenirse plandan çıkarılır. */
const DEFAULT_WEEK=P.weekText||'';
const WEEK_DAYS={pazar:0,pazartesi:1,sali:2,carsamba:3,persembe:4,cuma:5,cumartesi:6};
const DAY_TR=['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];
const KASAP_CUST=new Set((RL.butcherCustomers||[]).map(String));
const wTok=x=>String(x||'').toLowerCase().replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').split(/[^a-z0-9]+/).filter(Boolean);
let weekText=LS.get('tp_week',null)||DEFAULT_WEEK;
function parseWeek(t){ const out={}; String(t).split(/\n/).forEach(l=>{ const m=l.match(/^\s*([^:]+):(.*)$/); if(!m) return; const d=WEEK_DAYS[wTok(m[1]).join('')]; if(d==null) return;
  out[d]=(out[d]||[]).concat(m[2].split(',').map(x=>x.trim()).filter(Boolean).map(x=>({text:x,tok:wTok(x)}))); }); return out; }
function weekHit(s,e){ const tk=new Set([...wTok(s.city),...wTok(s.tur),...wTok(s.name)]);
  if(/metzger|kasap|schlacht/i.test(s.name) || KASAP_CUST.has(String(s.cust))) tk.add('kasap');
  const words=e.tok.filter(w=>w!=='bayi'); if(!words.length) return false;
  if(words.includes('kasap') && !tk.has('kasap')) return false;
  const cityTok=new Set(wTok(s.city)), tourTok=new Set(wTok(s.tur));
  // şehir girişleri şehirle veya CRM turuyla, müşteri girişleri adla eşleşir
  return words.every(w=>tk.has(w)) && (words.some(w=>cityTok.has(w)||tourTok.has(w)) || words.every(w=>wTok(s.name).includes(w))); }
function weekCheck(){ const W=parseWeek(weekText); const wd=$('date').value? new Date($('date').value+'T12:00:00').getDay() : -1;
  stops.forEach(s=>{ s.offDay=null; if(wd<0 || !W[wd] || (P.weekDepots? !P.weekDepots.some(x=>N(x)===N(s.depo)) : false) || s.reason || /expres/i.test(N(s.tur))) return; // ekspres teslimler her gün olabilir
    if(W[wd].some(e=>weekHit(s,e))) return;
    const other=Object.keys(W).map(Number).filter(d=>d!==wd && W[d].some(e=>weekHit(s,e)));
    if(other.length) s.offDay=other.map(d=>DAY_TR[d]).join(', '); });
  const n=stops.filter(s=>s.offDay && s.include).length; $('offDayBtn').hidden=!n; $('offDayBtn').textContent=`Tur gününde olmayanları çıkar (${n})`; }
$('offDayBtn').onclick=()=>{ stops.forEach(s=>{ if(s.offDay) s.include=false; }); plan=null; renderStops(); renderPlan(); };
/* Sipariş hatırlatma: düzenli sipariş veren müşteri o gün dosyada yoksa uyarı */
const DEFAULT_REMIND=P.remindText||'';
let remindText=LS.get('tp_remind',null)||DEFAULT_REMIND;
const DAY_ALIAS={pazartesi:1,pzt:1,sali:2,sal:2,carsamba:3,car:3,persembe:4,per:4,cuma:5,cum:5,cumartesi:6,cmt:6};
function parseRemind(t){ return String(t).split(/\n/).map(l=>{ const m=l.match(/^\s*([^:]+):\s*([^|]+?)\s*(?:\|\s*(.*))?$/); if(!m) return null;
  const days=m[1].split(/[,;\/ ]+/).map(x=>DAY_ALIAS[wTok(x).join('')]).filter(x=>x!=null); return days.length? {days,name:m[2].trim(),key:N(m[2]),label:(m[3]||'').trim()} : null; }).filter(Boolean); }
let remindDone=LS.get('tp_remind_done',{});
function remindCheck(rows){ const box=$('remindBox'); const iso=$('date').value; const wd=iso? new Date(iso+'T12:00:00').getDay() : -1;
  const L=parseRemind(remindText).filter(e=>e.days.includes(wd)); if(!L.length || !rows){ box.hidden=true; return; }
  const names=rows.map(r=>N(r.name||'')).filter(Boolean);
  const has=e=>names.some(n=>n.startsWith(e.key) || (n.length>=10 && e.key.startsWith(n)));
  const miss=L.filter(e=>!has(e)); const done=remindDone[iso]||{};
  box.hidden=false; box.innerHTML='';
  if(!miss.length){ box.className='msg ok'; box.textContent=`Sipariş hatırlatma: bugün beklenen ${L.length} müşterinin hepsinin siparişi dosyada var.`; return; }
  const open=miss.filter(e=>!done[e.key]);
  box.className='msg '+(open.length?'err':'ok');
  const h=document.createElement('div'); h.style.fontWeight='600';
  h.textContent=open.length? f_('Siparişi beklenen ama dosyada olmayan {0} müşteri ({1}):', open.length, t_(DAY_TR[wd])) : f_('Sipariş hatırlatma: eksikler kontrol edildi ({0}).', miss.length); h.setAttribute('data-noi18n',''); box.appendChild(h);
  miss.forEach(e=>{ const lb=document.createElement('label'); lb.className='chk'; lb.style.display='block';
    const cb=document.createElement('input'); cb.type='checkbox'; cb.checked=!!done[e.key];
    cb.onchange=()=>{ const d=remindDone[iso]=remindDone[iso]||{}; if(cb.checked) d[e.key]=1; else delete d[e.key];
      const keep={}; Object.keys(remindDone).sort().slice(-14).forEach(k=>keep[k]=remindDone[k]); remindDone=keep; LS.set('tp_remind_done',remindDone); remindCheck(rows); };
    lb.append(cb,' ',e.name+(e.label?' — '+e.label:''),' '); const sp=document.createElement('span'); sp.className='hint'; sp.textContent=cb.checked?'(arandı / bu hafta yok)':'(arandı / bu hafta yok işaretle)'; lb.append(sp); box.appendChild(lb); });
}
let lastRows=null;
let tourText=deHead(LS.get('tp_tours2',null))||DEFAULT_TOURS;
const depKeys=()=>[...depots.map(d=>d.key),'SPEDITION'];   // boşlukla yazılmış satırda sondaki depo adı bunlarla eşleşir
let  tourMap=Core.parseTours(tourText,depKeys()), fixedSet=Core.parseFixed(tourText,depKeys());
function tourBad(){ const tr=Core.tourRows(tourText,depKeys()), b=tr.bad, e=$('tourBad'); if(!e) return;
  const K=new Set(depKeys().map(N)), u=[...new Set(tr.rows.filter(r=>!K.has(N(r.depot))).map(r=>r.depot))];   // Tab/;/, ile yazılmış ama depo adı tabloda yok
  const t=[]; if(b.length) t.push(f_('Anlaşılamayan satırlar ({0}): {1}. Her satır: tur adı, sonra Depolar tablosundaki depo adı.', b.length, b.slice(0,5).join(' · ')+(b.length>5?' …':'')));
  if(u.length) t.push(f_('Depolar tablosunda olmayan depo: {0}. Bu turların siparişleri planlanmaz.', u.join(', ')));
  e.hidden=!t.length; e.textContent=t.join(' '); }
/* Ayarlardaki tur tablosu: tur listesinin (tp_tours2) satırları; değişiklikler metne geri yazılır */
function toursFromRows(rows,bad){ const head=DE_UI? TOURS_HEAD_DE : TOURS_HEAD_TR; return [head,...rows.map(r=>[r.tour,r.depot,r.fixed?'x':''].join('\t').replace(/\t$/,'')),...(bad||[])].join('\n'); }  // anlaşılamayan satırlar silinmez
function renderTourTable(){ const tb=$('tourRows'); if(!tb) return; const TR=Core.tourRows(tourText,depKeys()), rows=TR.rows, bad=TR.bad, keys=depKeys(); tb.textContent='';
  const sel=(cur,s)=>{ const known=keys.some(k=>N(k)===N(cur)); [...keys,...(cur&&!known?[cur]:[])].forEach(k=>{ const o=document.createElement('option'); o.value=k; o.textContent=k; o.setAttribute('data-noi18n',''); s.appendChild(o); }); s.value=keys.find(k=>N(k)===N(cur))||cur; };
  rows.forEach((r,i)=>{ const tr=document.createElement('tr'); if(newTours.has(N(r.tour))) tr.className='tour-new'; tr.innerHTML='<td class="tn"></td><td><select></select></td><td style="text-align:center"><input type="checkbox"></td><td><button type="button" class="ghost" aria-label="Sil">✕</button></td>';
    tr.querySelector('.tn').textContent=r.tour; tr.querySelector('.tn').setAttribute('data-noi18n','');
    if(newTours.has(N(r.tour))){ const b=document.createElement('span'); b.className='tag first'; b.textContent=t_('yeni'); tr.querySelector('.tn').append(' ',b); }
    const s=tr.querySelector('select'); s.setAttribute('aria-label',t_('Depo')); sel(r.depot,s); s.onchange=()=>{ rows[i].depot=s.value; setTours(toursFromRows(rows,bad)); };
    const c=tr.querySelector('input'); c.checked=r.fixed; c.setAttribute('aria-label',t_('Sabit')); c.onchange=()=>{ rows[i].fixed=c.checked; setTours(toursFromRows(rows,bad)); };
    tr.querySelector('button').onclick=()=>{ rows.splice(i,1); setTours(toursFromRows(rows,bad)); };
    tb.appendChild(tr); });
  if(!rows.length){ const tr=document.createElement('tr'); const td=document.createElement('td'); td.colSpan=4; td.className='hint'; td.textContent=t_('Henüz tur yok. Siparişlerinizde tur adı yoksa bu listeye gerek yok.'); tr.appendChild(td); tb.appendChild(tr); }
  const nd=$('tourNewDep'); if(nd){ const v=nd.value; nd.textContent=''; keys.forEach(k=>{ const o=document.createElement('option'); o.value=k; o.textContent=k; o.setAttribute('data-noi18n',''); nd.appendChild(o); }); if(v && keys.includes(v)) nd.value=v; } }
/* "Turları dosyadan yükle": dosyadaki, listede olmayan turlar önerilen depoyla eklenir; mevcut eşleşmelere dokunulmaz */
const newTours=new Set();
$('tourFile').onchange=async e=>{ const f=e.target.files[0]; e.target.value=''; if(!f) return; const msg=$('tourFileMsg'); msg.textContent=t_('Okunuyor…');
  try{ const found=await TourSuggest.fromGrid(await TourSuggest.readFile(f), depots), TR=Core.tourRows(tourText,depKeys()); let n=0, noSug=0, ch=0; const unk=new Set();
    found.forEach(x=>{ if(x.depUnknown) unk.add(x.depUnknown);
      // dosyada açıkça yazan depo (ayarlarda olmasa da: depo eklenene kadar planlanmaz, uyarı görünür) mevcut eşleşmeyi değiştirir; adres önerisi mevcut eşleşmeye dokunmaz
      const fileDep=x.dep||x.depUnknown, cur=TR.rows.find(r=>N(r.tour)===N(x.tour));
      if(cur){ let c=false; if(fileDep && N(cur.depot)!==N(fileDep)){ cur.depot=fileDep.toUpperCase(); c=true; } if(x.fixed!==undefined && !!cur.fixed!==!!x.fixed){ cur.fixed=!!x.fixed; c=true; }
        if(c){ newTours.add(N(x.tour)); ch++; } return; }
      if(Core.tourDep(tourMap,x.tour)) return; const d=fileDep? fileDep.toUpperCase() : (x.sug||MAIN()); if(!d) return; if(!fileDep && !x.sug) noSug++;
      TR.rows.push({tour:x.tour,depot:d,fixed:!!x.fixed}); newTours.add(N(x.tour)); n++; });
    TR.rows.sort((a,b)=>a.tour.localeCompare(b.tour,'de'));
    const parts=[]; if(n) parts.push(f_('{0} yeni tur eklendi (işaretli). Depoyu kontrol edin.', n)); if(ch) parts.push(f_('{0} tur dosyaya göre değişti (işaretli).', ch));
    if(noSug) parts.push(f_('{0} tur için adres bulunamadı, ana depo seçildi.', noSug));
    if(unk.size) parts.push(f_('Dosyadaki şu depolar ayarlarda yok: {0}. Bu turlar depo eklenene kadar planlanmaz; depoyu Einstellungen → Depots altında ekleyin.', [...unk].join(', ')));
    if(!n && !ch) parts.unshift(f_('Dosyadaki {0} turun hepsi zaten listede.', found.length));
    msg.textContent=parts.join(' ');
    if(n||ch) setTours(toursFromRows(TR.rows,TR.bad)); }
  catch(x){ msg.textContent=x.message; } };
/* ERP tur seçimi: tur listesi, siparişlerde tur sütunu ya da kayıtlı varsayılan dışı bir seçim varsa görünür */
const erpVis=()=>{ const f=$('erpField'); if(!f) return; f.hidden=!(Object.keys(tourMap||{}).length || stops.some(s=>s.tur||(s.turs&&s.turs.length)) || $('erpMode').value!=='auto0'); };
function setTours(t){ tourText=t; tourMap=Core.parseTours(t,depKeys()); fixedSet=Core.parseFixed(t,depKeys()); LS.set('tp_tours2',t); $('tourList').value=t; $('tourCount').textContent=Object.keys(tourMap).length; tourBad(); renderTourTable(); erpVis();
  if(stops.length){ const had=!!plan; readOrders(true); if(had) status('Tur listesi değişti; plan silindi. Lütfen yeniden planlayın.',null,'warn'); } }
$('tourList').value=tourText; $('tourCount').textContent=Object.keys(tourMap).length; tourBad(); renderTourTable(); erpVis();
$('tourAdd').onclick=()=>{ const v=$('tourNew').value.trim().replace(/\s+/g,' '), d=$('tourNewDep').value; if(!v||!d) return; const TR=Core.tourRows(tourText,depKeys()), rows=TR.rows.filter(r=>N(r.tour)!==N(v)); rows.push({tour:v,depot:d,fixed:false}); $('tourNew').value=''; setTours(toursFromRows(rows,TR.bad)); $('tourNew').focus(); };
$('tourNew').addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); $('tourAdd').click(); } });
// listede Tab tuşu sütun ayırır (alan değiştirmez)
$('tourList').addEventListener('keydown',e=>{ if(e.key!=='Tab'||e.shiftKey||e.ctrlKey||e.altKey||e.metaKey) return; e.preventDefault(); const a=e.target, i=a.selectionStart; a.setRangeText('\t',i,a.selectionEnd,'end'); });
$('tourSave').onclick=()=>{ setTours($('tourList').value); $('tourSave').textContent='Kaydedildi'; setTimeout(()=>$('tourSave').textContent='Listeyi kaydet',1500); };
$('remindList').value=remindText;
$('remindList').addEventListener('change',()=>{ remindText=$('remindList').value; LS.set('tp_remind',remindText===DEFAULT_REMIND?null:remindText); remindCheck(lastRows); });
$('remindReset').onclick=()=>{ remindText=DEFAULT_REMIND; $('remindList').value=remindText; LS.del('tp_remind'); remindCheck(lastRows); };
$('weekList').value=weekText;
$('weekList').addEventListener('change',()=>{ weekText=$('weekList').value; LS.set('tp_week',weekText===DEFAULT_WEEK?null:weekText); if(stops.length){ weekCheck(); renderStops(); } });
$('weekReset').onclick=()=>{ weekText=DEFAULT_WEEK; $('weekList').value=weekText; LS.del('tp_week'); if(stops.length){ weekCheck(); renderStops(); } };
$('tourReset').onclick=()=>{ LS.del('tp_tours2'); setTours(DEFAULT_TOURS); };

/* ---------- araçlar ve şoförler ---------- */
/* şoför adları virgül, noktalı virgül ya da / ile ayrılır; "Thomas Müller" tek şoför. Virgül yoksa ve satırda sekme varsa (eski liste) boşluk da ayırır. */
function splitDrivers(t){ t=String(t||''); return t.split(/\s*[,;\/\n]\s*/).map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean); }
function parseFleet(text){
  const nf=[];
  Core.splitText(text).forEach(r=>{
    if(r.length<2 && r[0]){ const m=r[0].match(/^(.+?)\s+(\d[\d.,]*)\s+(.*)$/); if(m) r=[m[1],m[2],m[3]]; }
    if(!r[0]||/^(araç|arac|plaka|kennz)/i.test(r[0].trim())) return;
    let rest=r.slice(2).join(', '), depo=MAIN();
    const pm=rest.match(/\(([^)]+)\)/); if(pm){ const d=depotByKey(pm[1].trim()); if(d) depo=d.key; rest=rest.replace(/\([^)]*\)/g,' '); }
    const drivers=splitDrivers(rest).filter(x=>!depotByKey(x));
    rest.split(/[\s,;\/]+/).forEach(x=>{ const d=x&&depotByKey(x); if(d) depo=d.key; });
    nf.push({on:true,depo,plate:r[0].trim(),cap:Core.num(r[1])||0,drivers});
  });
  return nf;
}
let fleet=LS.get('tp_fleet3',null)||(P.fleet||[]).map(v=>({...v,drivers:(v.drivers||[]).slice()}));
let absent=new Set(LS.get('tp_absent',null)||P.absent||[]);
const allDrivers=()=>{ const m=new Map(); fleet.forEach(v=>(v.drivers||[]).forEach(d=>{ const k=N(d); if(!m.has(k)) m.set(k,{name:d,depos:new Set()}); m.get(k).depos.add(v.depo); })); return [...m.values()]; };
const availSet=()=>new Set(allDrivers().map(d=>N(d.name)).filter(k=>!absent.has(k)));
function renderDrivers(){
  const box=$('driverChips'); box.innerHTML='';
  allDrivers().forEach((d,i)=>{ const k=N(d.name); const l=document.createElement('label'); if(absent.has(k)) l.className='off';
    l.innerHTML=`<input type="checkbox" id="drv${i}"><span></span><span class="dk"></span>`;
    l.querySelector('input').checked=!absent.has(k); l.children[1].textContent=d.name; l.children[2].textContent=[...d.depos].filter(x=>N(x)!==N(MAIN())).join('/');
    l.querySelector('input').onchange=e=>{ if(e.target.checked) absent.delete(k); else absent.add(k); LS.set('tp_absent',[...absent]); renderDrivers(); renderFleetSum(); };
    box.appendChild(l); });
}
function renderFleetSum(){
  const av=availSet();
  $('fleetSum').textContent=depots.map(d=>{ const vs=fleet.filter(v=>v.on && N(v.depo)===N(d.key)); if(!vs.length) return '';
    const dr=new Set(); vs.forEach(v=>(v.drivers||[]).forEach(x=>{ if(av.has(N(x))) dr.add(N(x)); }));
    return `${d.key}: `+f_('{0} araç',vs.length)+', '+f_('{0} şoför',dr.size); }).filter(Boolean).join(' · ');
}
function renderFleet(){ dpCounts();
  const tb=$('fleetRows'); tb.innerHTML='';
  fleet.forEach((v,i)=>{
    const tr=document.createElement('tr'); if(!v.on) tr.className='off';
    tr.innerHTML=`<td><input type="checkbox" id="von${i}"></td><td><select id="vdp${i}" style="width:auto"></select></td><td><input id="vpl${i}"></td><td class="num"><input class="cap" type="number" min="0" id="vcp${i}"></td><td><input class="drv" id="vdr${i}" placeholder="Şoför adları, virgülle"></td><td><button class="ghost" type="button" aria-label="Aracı sil">✕</button></td>`;
    const sel=tr.querySelector('#vdp'+i); depots.forEach(d=>{ const o=document.createElement('option'); o.value=d.key; o.textContent=d.key; sel.appendChild(o); }); sel.value=(depotByKey(v.depo)||depots[0]||{key:""}).key;
    tr.querySelector('#von'+i).checked=v.on; tr.querySelector('#vpl'+i).value=v.plate; tr.querySelector('#vdr'+i).value=(v.drivers||[]).join(', '); tr.querySelector('#vcp'+i).value=v.cap;
    tr.querySelector('#von'+i).onchange=e=>{v.on=e.target.checked; saveFleet();};
    sel.onchange=e=>{v.depo=e.target.value; saveFleet();};
    tr.querySelector('#vpl'+i).onchange=e=>{v.plate=e.target.value; saveFleet();};
    tr.querySelector('#vdr'+i).onchange=e=>{v.drivers=splitDrivers(e.target.value); saveFleet();};
    tr.querySelector('#vcp'+i).onchange=e=>{v.cap=Math.max(0,Core.num(e.target.value)); saveFleet();};
    tr.querySelector('button').onclick=()=>{ fleet.splice(i,1); saveFleet(); };
    tb.appendChild(tr);
  });
  renderDrivers(); renderFleetSum();
}
function saveFleet(){ LS.set('tp_fleet3',fleet); renderFleet(); }
$('addVeh').onclick=()=>{ if(!depots.length){ alert('Önce bir depo ekleyin.'); return; } fleet.push({on:true,depo:MAIN(),plate:'Yeni araç',cap:1000,drivers:[]}); saveFleet(); };
$('fleetPasteBtn').onclick=()=>{ const nf=parseFleet($('fleetPaste').value); if(nf.length){ fleet=nf; saveFleet(); $('fleetPaste').value='';
  // kaç şoför bulunduğu görünsün: şoförler virgülle ayrılır, boşluklu ad tek şoför sayılır
  const ds=new Set(nf.flatMap(v=>v.drivers.map(N))); alert(f_('{0} araç ve {1} şoför okundu: {2}. Birden fazla şoförü virgülle ayırın.', nf.length, ds.size, nf.map(v=>v.plate+': '+(v.drivers.join(', ')||'–')).join(' · '))); } };

/* ---------- elle sipariş girişi (Excel'siz): müşteri listesi + ada göre arama ---------- */
/* ERP (Hanware) bağlantısı müşteriye özel: Pro ve pilot paketlerinde ya da profilde açıksa görünür */
const ERP_ON=FT.hanware===true || ['pro','pilot'].includes(((BOOT.account||{}).plan)||'');
if(!ERP_ON && $('srcHanware')){ $('srcHanware').hidden=true; $('srcHanware').style.display='none'; }
let src=['manual',...(ERP_ON?['hanware']:[])].includes(LS.get('tp_src','file'))?LS.get('tp_src','file'):'file';
let custList=LS.get('tp_customers',{});           // {anahtar:{cust,name,street,pk,city,country,tur}}
let manOrders=LS.get('tp_man_orders',{});          // {tarih:[{k,kg,note}]}
// numarasız müşteride ad + posta kodu: aynı adlı farklı şubeler (Köln, Bonn) ayrı kalır
const custKey=r=>String(r.cust??'').trim()||('n:'+N(r.name)+'|'+N(String(r.pk??'').replace(/\s+/g,'')));
const CUST_F=['cust','name','street','pk','city','country','tur'];
/* depoyu hangi kural verdi: firmaya özel müşteri kuralı / Tur–Depo listesi / en yakın depo */
const SRC_LABEL={kunde:'(müşteriye sabit)', tour:'(tur listesine göre)', auto:'(en yakın depo)'};
function learnCustomers(rows){
  let n=0;
  rows.forEach(r=>{ if(!String(r.name??'').trim() || !String(r.pk??'').trim()) return; const k=custKey(r), old=custList[k]||{}, c={};
    CUST_F.forEach(f=>{ const v=String(r[f]??'').trim(); c[f]= v!==''? v : (old[f]||''); });
    if(CUST_F.some(f=>c[f]!==(old[f]||''))){ custList[k]=c; n++; } });
  if(n){ LS.set('tp_customers',custList); $('custCount').textContent=fmt(Object.keys(custList).length); }
  return n;
}
const manDay=()=>$('date').value||'';
const manItems=()=>manOrders[manDay()]||[];
function saveMan(items){ const d=manDay(); if(items.length) manOrders[d]=items; else delete manOrders[d];
  const keep=Object.keys(manOrders).sort().slice(-30); for(const k in manOrders) if(!keep.includes(k)) delete manOrders[k];
  LS.set('tp_man_orders',manOrders); renderMan(); }
function manualRows(){ return manItems().map(it=>{ const c=custList[it.k]; if(!c) return null;
  return {cust:c.cust||'', name:c.name, street:c.street||'', pk:c.pk, city:c.city, country:c.country||'', tur:c.tur||'', kg:String(it.kg).replace('.',','), note:it.note||''}; }).filter(Boolean); }
/* tarih ya da giriş yolu değişince önceki günün durakları ve planı ekranda kalmasın */
function clearOrders(){ fileRows=null; if(!stops.length && !plan) return; stops=[]; plan=null; lastRows=null; renderStops(); renderPlan(); $('orderMsg').hidden=true; $('checkBox').hidden=true; }
let fileRows=null, restoringDay=false;   // dosya/Hanware'den okunan satırlar: elle eklenen siparişler bunlara eklenir, yerine geçmez
const grids={file:null,hanware:null};   // dosya ve Hanware tabloları ayrı tutulur
const cmKey=()=>src==='hanware'?'tp_colmap_hw':'tp_colmap';   // sütun eşleştirmesi de ayrı
function setSrc(m){ if(m!==src){ if(m!=='manual' && src!=='manual') clearOrders(); if(src!=='manual') grids[src]=lastGrid; lastGrid=m==='manual'?null:(grids[m]||lastGrid); lastDetect=null; $('colMap').hidden=true; }
  src=m; if(LS.get('tp_src','file')!==m) LS.set('tp_src',m);
  $('srcFile').setAttribute('aria-selected',m==='file'); $('srcManual').setAttribute('aria-selected',m==='manual'); $('srcHanware').setAttribute('aria-selected',m==='hanware');
  $('fileArea').hidden=m!=='file'; $('manualArea').hidden=m!=='manual'; $('hwArea').hidden=m!=='hanware'; if(m==='manual') renderMan(); if(m==='hanware') hwLoad(); }
$('srcFile').onclick=()=>setSrc('file'); $('srcManual').onclick=()=>setSrc('manual'); $('srcHanware').onclick=()=>setSrc('hanware');
function manErr(t){ const e=$('manErr'); e.textContent=t||''; e.hidden=!t; }
function renderMan(){
  $('custCount').textContent=fmt(Object.keys(custList).length);
  const items=manItems(), tb=$('manRows'); tb.innerHTML='';
  items.forEach((it,i)=>{ const c=custList[it.k]||{name:'(silinmiş müşteri)',pk:'',city:''}; const tr=document.createElement('tr');
    tr.innerHTML=`<td data-noi18n>${esc(c.name)}${c.cust?` <span class="hint mono">${esc(c.cust)}</span>`:''}</td><td data-noi18n>${esc(c.pk)} ${esc(c.city)}</td><td><input data-kg inputmode="decimal" aria-label="kg"></td><td><input data-note aria-label="Not" placeholder="Not"></td><td><button type="button" class="ghost" aria-label="Siparişi sil">✕</button></td>`;
    tr.querySelector('[data-kg]').value=String(it.kg).replace('.',','); tr.querySelector('[data-note]').value=it.note||'';
    tr.querySelector('[data-kg]').onchange=e=>{ const v=Core.num(e.target.value); if(!(v>0)){ e.target.value=String(it.kg).replace('.',','); manErr('kg sıfırdan büyük olmalı.'); return; } manErr(''); const a=manItems().slice(); a[i]={...it,kg:v}; saveMan(a); };
    tr.querySelector('[data-note]').onchange=e=>{ const a=manItems().slice(); a[i]={...it,note:e.target.value.trim()}; saveMan(a); };
    tr.querySelector('button').onclick=()=>{ const a=manItems().slice(); a.splice(i,1); saveMan(a); };
    tb.appendChild(tr); });
  $('manEmpty').hidden=items.length>0; tb.closest('.scroll').hidden=!items.length;
  const tot=items.reduce((a,it)=>a+(+it.kg||0),0);
  $('manPlan').textContent=items.length? `Planlamaya al (${items.length} sipariş, ${fmt(tot)} kg)` : 'Planlamaya al';
  const prev=Object.keys(manOrders).filter(d=>d<manDay() && manOrders[d].length).sort().pop();
  $('manLast').disabled=!prev; $('manLast').textContent=prev? `Geçen seferkileri ekle (${prev.split('-').reverse().join('.')})` : 'Geçen seferkileri ekle';
}
// arama
let pick=null, sugList=[], sugIdx=-1;
function findCust(q){ const nq=N(q); if(!nq) return [];
  const out=[]; for(const k in custList){ const c=custList[k], nn=N(c.name), nc=N(c.cust);
    let sc=0; if(nc && nc===nq) sc=5; else if(nn.startsWith(nq)||nc.startsWith(nq)) sc=4; else if(nn.includes(nq)) sc=3; else if(N(c.city).startsWith(nq)||N(c.pk).startsWith(nq)) sc=1;
    if(sc) out.push([sc,k,c]); }
  return out.sort((a,b)=>b[0]-a[0]||a[2].name.localeCompare(b[2].name,'de')).slice(0,8); }
function showSug(){ const box=$('manSug'), q=$('manQ');
  if(!sugList.length){ box.hidden=true; q.setAttribute('aria-expanded','false'); return; }
  box.innerHTML=sugList.map(([,k,c],i)=>`<div role="option" id="sug${i}" data-i="${i}" aria-selected="${i===sugIdx}"><span data-noi18n>${esc(c.name)}</span><small data-noi18n>${esc([c.cust,c.street,c.pk+' '+c.city].filter(x=>String(x||'').trim()).join(' · '))}</small></div>`).join('');
  box.hidden=false; q.setAttribute('aria-expanded','true'); if(sugIdx>=0) q.setAttribute('aria-activedescendant','sug'+sugIdx); else q.removeAttribute('aria-activedescendant');
  box.querySelectorAll('[role=option]').forEach(el=>el.onmousedown=e=>{ e.preventDefault(); choose(+el.dataset.i); }); }
function choose(i){ const s=sugList[i]; if(!s) return; pick=s[1]; $('manQ').value=s[2].name; sugList=[]; showSug(); $('manKg').focus(); }
$('manQ').addEventListener('input',e=>{ pick=null; manErr(''); sugList=findCust(e.target.value); sugIdx=sugList.length?0:-1;
  if(!sugList.length && e.target.value.trim()){ $('manSug').innerHTML=`<div class="hint" style="padding:8px">Bulunamadı. Aşağıdan "Yeni müşteri ekle"yi kullanın.</div>`; $('manSug').hidden=false; return; } showSug(); });
$('manQ').addEventListener('keydown',e=>{ if(e.key==='ArrowDown'||e.key==='ArrowUp'){ if(!sugList.length) return; e.preventDefault(); sugIdx=(sugIdx+(e.key==='ArrowDown'?1:-1)+sugList.length)%sugList.length; showSug(); }
  else if(e.key==='Enter'){ e.preventDefault(); if(sugList.length) choose(Math.max(0,sugIdx)); else if(pick) $('manKg').focus(); }
  else if(e.key==='Escape'){ sugList=[]; showSug(); } });
$('manQ').addEventListener('blur',()=>setTimeout(()=>{ sugList=[]; showSug(); if(!pick) $('manSug').hidden=true; },150));
function manAdd(){
  if(!pick){ const m=findCust($('manQ').value); if(m.length===1) pick=m[0][1]; }
  if(!pick){ manErr('Listeden bir müşteri seçin ya da "Yeni müşteri ekle" ile müşteriyi kaydedin.'); $('manQ').focus(); return; }
  const kg=Core.num($('manKg').value); if(!(kg>0)){ manErr('Ağırlığı (kg) girin.'); $('manKg').focus(); return; }
  manErr(''); const a=manItems().slice(), i=a.findIndex(x=>x.k===pick);
  if(i>=0) a[i]={...a[i],kg:+(a[i].kg+kg).toFixed(2)}; else a.push({k:pick,kg,note:''});
  saveMan(a); pick=null; $('manQ').value=''; $('manKg').value=''; $('manQ').focus(); }
$('manAdd').onclick=manAdd;
$('manKg').addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); manAdd(); } });
$('manLast').onclick=()=>{ const prev=Object.keys(manOrders).filter(d=>d<manDay() && manOrders[d].length).sort().pop(); if(!prev) return;
  const a=manItems().slice(); let n=0; manOrders[prev].forEach(it=>{ if(custList[it.k] && !a.some(x=>x.k===it.k)){ a.push({k:it.k,kg:it.kg,note:''}); n++; } });
  saveMan(a); manErr(n?'':'Geçen seferkilerin hepsi zaten listede.'); };
$('manClear').onclick=()=>{ if(manItems().length && confirm('Bu tarihin elle girilen siparişleri silinsin mi?')) saveMan([]); };
$('manPlan').onclick=()=>readOrders();
// yeni müşteri
const CC_TR={de:'Almanya',nl:'Hollanda',fr:'Fransa',be:'Belçika',at:'Avusturya',ch:'İsviçre',no:'Norveç',dk:'Danimarka',lu:'Lüksemburg',pl:'Polonya',it:'İtalya',cz:'Çekya',se:'İsveç',es:'İspanya'}; // görünen ad (DE'de i18n çevirir); değer Almanca kalır
$('mnCountry').innerHTML=Object.entries(Core.COUNTRY_NAME).map(([k,v])=>`<option value="${esc(v)}" ${k==='de'?'selected':''}>${esc(CC_TR[k]||v)}</option>`).join('');
$('mnSave').onclick=()=>{
  const r={name:$('mnName').value.trim(), cust:$('mnCust').value.trim(), street:$('mnStreet').value.trim(), pk:$('mnPk').value.trim(), city:$('mnCity').value.trim(), country:$('mnCountry').value, tur:$('mnTur').value.trim()};
  if(!r.name||!r.pk||!r.city){ manErr('Yeni müşteri için ad, posta kodu ve şehir gerekli.'); return; }
  const s=Core.groupStops([{...r,kg:'1'}],{planned:[],weekday:-1})[0]; const iss=Core.checkStop(s,PLZ).filter(x=>x.code!=='city');
  if(iss.length){ manErr(iss.map(x=>x.text).join('; ')); return; }
  const k=custKey(r), old=custList[k];
  if(old && CUST_F.some(f=>(old[f]||'')!==(r[f]||'')) && !confirm(`"${old.name}" (${[old.cust,old.street,old.pk+' '+old.city].filter(x=>String(x||'').trim()).join(', ')}) zaten kayıtlı. Bilgileri yeni girdiklerinizle güncellensin mi?`)) return;
  manErr(''); custList[k]={...r}; LS.set('tp_customers',custList);
  ['mnName','mnCust','mnStreet','mnPk','mnCity','mnTur'].forEach(id=>$(id).value='');
  $('manNewBox').open=false; pick=k; $('manQ').value=r.name; renderMan(); $('manKg').focus(); };
// müşteri listesi dosyası
$('custFile').onchange=e=>{ const f=e.target.files[0]; e.target.value=''; if(!f) return;
  readGridFile(f,(err,grid)=>{ if(err){ manErr('Dosya okunamadı: '+err.message); return; }
    const g=Core.gridToRows(grid,null);
    if(g.via!=='başlık' || g.map.pk==null || g.map.city==null){ manErr('Başlık satırı tanınamadı. İlk satırda en az müşteri adı, posta kodu ve şehir başlıkları olmalı (ör. Name, PLZ, Ort).'); return; }
    const n=learnCustomers(g.rows); manErr(''); renderMan();
    const m=$('orderMsg'); m.className='msg ok'; m.hidden=false; m.textContent=`${g.rows.length} müşteri satırı okundu; ${n} müşteri eklendi ya da güncellendi. Toplam ${fmt(Object.keys(custList).length)} müşteri.`; }); };

/* ---------- Hanware bağlantısı ---------- */
const HW_KIND={auftraege:'Satış siparişleri (Aufträge)',lieferscheine:'İrsaliyeler (Lieferscheine)',rechnungen:'Faturalar (Rechnungen)'};
let hwCfg=null;
const isOwner=(BOOT.user||{}).role==='owner';
function hwErr(t){ const e=$('hwErr'); e.textContent=t||''; e.hidden=!t; }
async function hwApi(method,url,body){
  const r=await fetch(url,{method,headers:{'Content-Type':'application/json','X-Requested-With':'app'},body:body?JSON.stringify(body):undefined});
  let j={}; try{ j=await r.json(); }catch(e){}
  if(!r.ok) throw new Error(j.error||'Bir hata oluştu.'); return j; }
function hwShow(edit){
  const on=!!(hwCfg&&hwCfg.configured);
  $('hwOn').hidden=!on||edit; $('hwForm').hidden=!isOwner||(on&&!edit); $('hwEdit').hidden=!isOwner; $('hwOwnerNote').hidden=isOwner||on;
  if(on){ $('hwInfo').textContent=hwCfg.baseUrl+' ('+hwCfg.username+')'; $('hwKindTxt').textContent=t_(HW_KIND[hwCfg.belegart]||hwCfg.belegart); }
  if(edit||!on){ $('hwUrl').value=on?hwCfg.baseUrl:''; $('hwUser').value=on?hwCfg.username:''; $('hwPass').value=''; $('hwPass').placeholder=on?t_('(değişmeyecekse boş bırakın)'):''; $('hwKind').value=on?hwCfg.belegart:'auftraege'; }
  $('hwCancel').hidden=!(on&&edit); $('hwRemove').hidden=!(on&&edit);
}
async function hwLoad(){ if(hwCfg) return hwShow(false); try{ hwCfg=await hwApi('GET','/api/hanware'); hwErr(''); }catch(e){ hwErr(e.message); hwCfg={configured:false}; } hwShow(false); }
$('hwForm').onsubmit=async e=>{ e.preventDefault(); const b=$('hwSave'); b.disabled=true; hwErr('');
  try{ const r=await hwApi('PUT','/api/hanware',{baseUrl:$('hwUrl').value,username:$('hwUser').value,password:$('hwPass').value,belegart:$('hwKind').value});
    hwCfg={configured:true,baseUrl:r.baseUrl,username:r.username,belegart:r.belegart,hasSecret:true}; $('hwPass').value=''; hwShow(false);
    status(t_('Hanware bağlantısı kuruldu.'),null,'ok'); }
  catch(err){ hwErr(err.message); } finally{ b.disabled=false; } };
$('hwEdit').onclick=()=>hwShow(true); $('hwCancel').onclick=()=>{ hwErr(''); hwShow(false); };
$('hwRemove').onclick=async()=>{ if(!confirm('Hanware bağlantısı ve kayıtlı şifre silinsin mi?')) return;
  try{ await hwApi('DELETE','/api/hanware'); hwCfg={configured:false}; lastGrid=null; clearOrders(); hwErr(''); hwShow(false); }catch(e){ hwErr(e.message); } };
$('hwFetch').onclick=async()=>{ const b=$('hwFetch'), d=$('date').value; if(!d){ hwErr(t_('Önce teslim tarihini seçin.')); return; }
  b.disabled=true; hwErr(''); clearOrders(); lastGrid=null; lastDetect=null;
  try{ const r=await hwApi('GET','/api/hanware/belege?datum='+encodeURIComponent(d));
    if(!r.rows.length){ hwErr(f_('{0} tarihli belge Hanware\'de yok.', d.split('-').reverse().join('.'))); return; }
    const head=[]; r.rows.forEach(o=>Object.keys(o).forEach(k=>{ if(!head.includes(k)) head.push(k); }));
    lastGrid=[head,...r.rows.map(o=>head.map(k=>o[k]==null?'':String(o[k])))];
    readOrders();
    if(r.kgCalc) status(t_('Belgelerde toplam ağırlık yok; ağırlık ürün satırlarından (artikel ağırlığı × miktar) hesaplandı. Kontrol edin.')+(r.kgMissing?' '+f_('{0} belgede bazı ürünlerin ağırlığı bilinmiyor; bu belgelerin kg değeri eksik olabilir (durak listesinde kontrol edin).', r.kgMissing):''),null,'warn');
    if(r.truncated) hwErr(f_('Hanware\'de {0} belge var, ilk {1} tanesi alındı.', r.total, r.rows.length)); }
  catch(e){ hwErr(e.message); } finally{ b.disabled=false; } };
$('hwMap').onclick=()=>{ if(!lastGrid){ hwErr(t_('Önce "Siparişleri Hanware\'den al"a basın.')); return; } if(!lastDetect) lastDetect=Core.gridToRows(lastGrid, LS.get(cmKey(),null)); openColMap(); };

/* ---------- siparişler ---------- */
function readOrders(silent){
  const box=$('orderMsg');
  try{
    let via, rows, missF=[];
    const man=manualRows();
    if(src==='manual'){ mapPending=false; rows=[...(fileRows||[]),...man]; via=fileRows&&fileRows.length?'dosya + elle giriş':'elle giriş'; if(!rows.length) throw new Error('Bu tarih için elle girilmiş sipariş yok. Müşteri arayıp kg girerek ekleyin.'); }
    else {
    if(!lastGrid && src==='hanware') throw new Error('Önce "Siparişleri Hanware\'den al"a basın.');
    if(!lastGrid){ const t=$('orderText').value.trim(); if(!t) throw new Error('Önce CRM tablosunu yapıştırın veya dosya yükleyin.'); lastGrid=Core.splitText(t); }
    const gr=Core.gridToRows(lastGrid, LS.get(cmKey(),null)); ({via,rows}=gr); lastDetect=gr; fileRows=rows;
    missF=Core.missingFields(gr.map);
    // firma bu formatı henüz onaylamadıysa (ilk dosya ya da başlıklar değişti): önizleme açılır, onaylanana kadar planlanmaz
    mapPending= gr.via!=='kayıtlı eşleştirme';
    if(mapPending || missF.length) openColMap(); else $('colMap').hidden=true;
    if(!rows.length){ stops=[]; renderStops(); throw new Error(f_('Sütunlar tanınamadı. Aşağıdaki önizlemede her sütunun üstünden ne olduğunu seçin. Eksik: {0}.', missF.map(t_).join(', ')||t_('Müşteri adı'))); }
    }
    if(src!=='manual' && !missF.length) learnCustomers(applyAddrFix(rows));
    if(src!=='manual' && man.length){ rows=[...rows,...man]; via='dosya + elle giriş'; }
    rows=applyAddrFix(rows);
    // Teslim tarihi sütunu varsa: tek tarihse planlama tarihini ona ayarla, birden fazlaysa seçili tarihi al
    const toIso=v=>{ if(v==null||v==='') return ''; if(typeof v==='number'){ const d=new Date(Math.round((v-25569)*864e5)); return d.toISOString().slice(0,10); } const m=String(v).match(/(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})/); if(m){ const y=m[3].length===2?'20'+m[3]:m[3]; return `${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`; } const m2=String(v).match(/\d{4}-\d{2}-\d{2}/); return m2?m2[0]:''; };
    const dates=[...new Set(rows.map(r=>toIso(r.date)).filter(Boolean))].sort();
    // elle eklenen satırların tarihi yok: her zaman seçili güne aittir
    let dateNote='';
    if(dates.length===1){ $('date').value=dates[0]; }
    else if(dates.length>1){ const sel=dates.includes($('date').value)? $('date').value : dates[0]; $('date').value=sel; rows=rows.filter(r=>!toIso(r.date)||toIso(r.date)===sel); dateNote=' '+f_('Dosyada {0} teslim tarihi var; {1} alındı (üstteki tarihten değiştirebilirsiniz).', dates.length, sel.split('-').reverse().join('.')); }
    if(!rows.length) throw new Error('Satırlar okunamadı. Tabloyu başlık satırıyla birlikte (MüsteriNo, Irsaliye Ismi1, Teslim PK …) kopyalamayı deneyin.');
    const wd=$('date').value? new Date($('date').value+'T12:00:00').getDay() : -1;
    lastRows=rows; remindCheck(rows); if(!restoringDay && LS.get(PLAN_KEY,null)){ LS.del(PLAN_KEY); LS.del(MAT_KEY); }
    if(src!=='manual' && lastGrid){ try{ const day={date:$('date').value,src,grid:lastGrid}; if(JSON.stringify(day).length<1.5e6) LS.set('tp_day_grid',day); }catch(e){} }
    stops=Core.groupStops(rows,{tours:tourMap,fixed:fixedSet,exZero:$('exZero').checked,planned:plannedKeys(),weekday:wd});
    applyLocs();
    { const rm=removedKeys(); stops.forEach(s=>{ if(rm.has(s.key)){ s.removed=true; s.include=false; } }); }
    weekCheck(); renderStops(); plan=null; renderPlan();
    const inc=stops.filter(s=>s.include), unk=[...new Set(stops.filter(s=>s.unknown && String(s.tur||'').trim()).map(s=>s.tur))];
    const perL=plannedKeys().map(k=>{ const c=inc.filter(s=>N(s.depo)===N(k)).length; return c?`${k} ${c}`:''; }).filter(Boolean);
    const noDep=inc.filter(s=>!plannedKeys().some(k=>N(s.depo)===N(k))).length; if(perL.length && noDep) perL.push(f_('depo atanmamış {0}',noDep));
    const per=perL.join(', ');
    if(missF.length) unk.length=0;
    const cur=stops;
    const show=()=>{ if(cur!==stops) return; const nBad=stops.filter(s=>s.include && s.issues && s.issues.length).length;
    const noStops=!inc.length, allZero=stops.length>0 && stops.every(s=>!(s.kg>0));
    if(!silent || unk.length || nBad || noStops || mapPending){ box.className='msg '+(noStops||missF.length? 'err' : mapPending? 'warn' : 'ok'); box.hidden=false;
      const kgT=fmt(inc.reduce((a,s)=>a+s.kg,0));
      const msg=f_('{0} satır okundu ({1})', rows.length, t_(via))+dateNote+' → '+f_('{0} müşteri.', stops.length)+' '+(per? f_('Planlanacak: {0} durak, {1} kg ({2}).', inc.length, kgT, per) : f_('Planlanacak: {0} durak, {1} kg.', inc.length, kgT))
        +(stops.some(s=>s.offDay)?' '+f_('Tur gününde olmayan {0} müşteri var (durak listesinde işaretli).', stops.filter(s=>s.offDay).length):'')
        +(unk.length?' '+f_('Listede olmayan turlar ({0}) adrese göre en yakın depoya verilecek.', unk.join(', ')):'')
        +(missF.length?' '+f_('Bulunamayan sütunlar: {0} (eşleştirme ekranına bakın).', missF.map(t_).join(', ')):'')
        +(nBad?' '+f_('{0} durağın adres verisinde sorun var (Veri kontrolü kutusuna bakın).', nBad):'')
        +(noStops? ' '+t_('Planlanabilir durak yok.')+(allZero? ' '+t_('Bütün satırlar 0 kg: ağırlık sütunu bulunamamış ya da yanlış seçilmiş olabilir.') : '') : '')
        +(mapPending? ' '+t_('Lütfen aşağıdaki önizlemede sütunları kontrol edip "Eşleştirmeyi onayla"ya basın; onaydan sonra planlanabilir.') : '');
      box.textContent=''; const sp=document.createElement('span'); sp.setAttribute('data-noi18n',''); sp.textContent=msg; box.appendChild(sp); if(unk.length) box.appendChild(unkTourForm(unk)); }
    else if(box.querySelector('.unk-tours')) { box.hidden=true; box.textContent=''; }
    if(!busy) $('planBtn').disabled=!planReady(); };  // turlar listeye eklendi: eski uyarı kalmasın
    show(); runChecks().then(show);
  }catch(e){ box.className='msg err'; box.hidden=false; box.textContent=e.message; }
}
$('loadOrders').onclick=()=>{ lastGrid=null; readOrders(); };
$('date').addEventListener('change',()=>{ if(src==='manual'){ clearOrders(); renderMan(); } else if(src==='hanware'){ clearOrders(); lastGrid=null; lastDetect=null; } else if(lastGrid){ // gün değişince kayıtlı plan silinmez; aynı güne dönülünce elle değişikliklerle geri gelir
  restoringDay=true; try{ readOrders(); }finally{ restoringDay=false; } restorePlan(); } });
$('orderText').addEventListener('input',()=>{ lastGrid=null; if(!busy) $('planBtn').disabled=!planReady(); });
function readGridFile(f,cb){ const rd=new FileReader();
  if(/\.xlsx?$/i.test(f.name)){ rd.onload=()=>{ try{ const wb=XLSX.read(rd.result,{type:'array'}); const ws=wb.Sheets[wb.SheetNames[0]]; cb(null, XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''}).map(r=>r.map(c=>typeof c==='number'?c:String(c).trim())), null); }catch(err){ cb(err); } }; rd.readAsArrayBuffer(f); }
  else { rd.onload=()=>{ const txt=Core.decodeText(rd.result); cb(null, Core.splitText(txt), txt); }; rd.readAsArrayBuffer(f); } }
$('fileIn').onchange=e=>{
  const f=e.target.files[0]; if(!f) return; e.target.value='';
  readGridFile(f,(err,grid,text)=>{ if(err){ $('orderMsg').className='msg err'; $('orderMsg').hidden=false; $('orderMsg').textContent='Excel dosyası okunamadı: '+err.message; return; }
    $('orderText').value= text!=null? text : f_('[{0} yüklendi]', f.name); lastGrid=grid; readOrders(); });
};

/* ---------- sütun eşleştirme (firma başına bir kez; ERP çıktısının başlıklarına göre kaydedilir) ---------- */
function colName(i){ let s=''; i++; while(i>0){ const m=(i-1)%26; s=String.fromCharCode(65+m)+s; i=Math.floor((i-1)/26); } return s; }
function openColMap(){
  const box=$('colMap'); if(!lastGrid || !lastGrid.length){ box.hidden=false; box.innerHTML='<div class="msg warn">Önce siparişleri yapıştırın ya da dosya yükleyin.</div>'; return; }
  const G=lastGrid, width=Math.max(...G.slice(0,30).map(r=>r.length));
  const det=lastDetect||{}; const looksHead=r=>!!r && r.some(c=>String(c).trim()) && !r.some(c=>typeof c==='number' || /^\s*-?\d[\d.,]*\s*$/.test(String(c)));
  let hr=det.headerRow!=null && det.headerRow>=-1? det.headerRow : (looksHead(G[0])? 0 : -1);
  const cur={...(det.map||{})}, how={...(det.how||{})};
  const LBL=Object.fromEntries(Core.FIELDS.map(([k,l])=>[k,l]));
  const draw=()=>{
    const head=hr>=0? G[hr]||[] : [], body=G.slice(hr+1).filter(r=>r.some(c=>String(c??'').trim()!=='')).slice(0,5);
    const fieldAt=i=>Object.keys(cur).find(k=>cur[k]===i)||'';
    const miss=Core.missingFields(cur);
    const sel=i=>{ const f=fieldAt(i); return `<select data-c="${i}" class="${f?'on':''}"><option value="">— ${t_('kullanılmıyor')} —</option>${Core.FIELDS.map(([k,l,req])=>`<option value="${k}" ${f===k?'selected':''}>${esc(t_(l))}${req?' *':''}</option>`).join('')}</select>`; };
    const cell=v=>esc(String(v??'').slice(0,40));
    box.innerHTML=`<div class="colmap"><div class="row" style="justify-content:space-between;align-items:center"><b>Sütunları kontrol edin</b><button type="button" class="ghost" data-x aria-label="Kapat">✕</button></div>
      <p class="hint" style="margin:0">Dosyanızın ilk 5 satırı. Her sütunun üstünde programın o sütunu ne olarak okuduğu yazıyor; yanlışsa açılır listeden düzeltin. Onaylayınca eşleştirme firmanız için kaydedilir; aynı formattaki dosyalar sonra kendiliğinden okunur. * zorunlu.</p>
      <label class="field" style="max-width:260px"><span class="label">Başlık satırı</span><select data-h>${[-1,0,1,2,3,4].filter(h=>h<G.length).map(h=>`<option value="${h}" ${h===hr?'selected':''}>${h<0?'Başlık satırı yok':(h+1)+'. satır'}</option>`).join('')}</select></label>
      <div class="scroll colmap-prev"><table><thead><tr>${Array.from({length:width},(_,i)=>`<th>${sel(i)}</th>`).join('')}</tr>
        <tr class="colmap-head">${Array.from({length:width},(_,i)=>`<th data-noi18n><span class="mono">${colName(i)}</span> ${cell(head[i])}</th>`).join('')}</tr></thead>
        <tbody data-noi18n>${body.map(r=>`<tr>${Array.from({length:width},(_,i)=>`<td class="${fieldAt(i)?'on':''}">${cell(r[i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="msg err" data-m ${miss.length?'':'hidden'}></div>
      <div class="msg err" data-e hidden></div>
      <div class="row"><button type="button" class="primary" data-s style="font-size:16px">Eşleştirmeyi onayla</button>${LS.get(cmKey(),null)?'<button type="button" data-r>Kayıtlı eşleştirmeyi sil</button>':''}</div></div>`;
    if(miss.length) box.querySelector('[data-m]').textContent=f_('Bulunamayan zorunlu alanlar: {0}. Hangi sütunda olduklarını yukarıdan seçin.', miss.map(t_).join(', '));
    box.hidden=false;
    box.querySelector('[data-x]').onclick=()=>{ box.hidden=true; };
    box.querySelector('[data-h]').onchange=e=>{ hr=+e.target.value; draw(); };
    box.querySelectorAll('[data-c]').forEach(el=>el.onchange=()=>{ const i=+el.dataset.c, old=fieldAt(i); if(old) delete cur[old];
      if(el.value){ cur[el.value]=i; how[el.value]='user';
        // "PLZ + Ort" tek sütun ile ayrı PLZ/Ort birlikte seçilmez
        if(el.value==='pkcity'){ delete cur.pk; delete cur.city; } else if(el.value==='pk'||el.value==='city') delete cur.pkcity; }
      draw(); });
    const rb=box.querySelector('[data-r]'); if(rb) rb.onclick=()=>{ LS.del(cmKey()); box.hidden=true; lastDetect=null; readOrders(); };
    box.querySelector('[data-s]').onclick=()=>{ const er=box.querySelector('[data-e]');
      const m2=Core.missingFields(cur); if(m2.length){ er.textContent=f_('Seçilmesi gereken: {0}', m2.map(t_).join(', ')); er.hidden=false; return; }
      const heads={}; if(hr>=0){ for(const k in cur){ const h=N(head[cur[k]]); if(!h){ for(const kk in heads) delete heads[kk]; break; } heads[k]=h; } }
      if(new Set(Object.values(heads)).size!==Object.keys(heads).length) for(const kk in heads) delete heads[kk];
      LS.set(cmKey(),{headerRow:hr,cols:{...cur},heads}); box.hidden=true; mapPending=false; readOrders(); };
  };
  draw();
}
$('mapBtn').onclick=()=>{ if(!lastGrid){ const t=$('orderText').value.trim(); if(t) lastGrid=Core.splitText(t); } if(lastGrid && !lastDetect) lastDetect=Core.gridToRows(lastGrid, LS.get(cmKey(),null)); openColMap(); };

/* ---------- adres veri kontrolü ve düzeltmeleri (müşteri + eski posta kodu başına hatırlanır) ---------- */
let addrFix=LS.get('tp_addrfix',{});
const fixKey=r=>(String(r.cust||'').trim()||N(r.name))+'|'+N(r.pk);
function applyAddrFix(rows){ return rows.map(r=>{ const f=addrFix[fixKey(r)]; return f? {...r, country:f.country??r.country, pk:f.pk??r.pk, city:f.city??r.city, _orig:r} : r; }); }
const PLZ={}; const plzWait={};
function loadPlz(cc){ if(PLZ[cc]!==undefined) return Promise.resolve(PLZ[cc]); if(plzWait[cc]) return plzWait[cc];
  return plzWait[cc]=fetch('/app/plz/'+cc+'.json').then(r=>r.ok?r.json():null).catch(()=>null).then(j=>{ PLZ[cc]=j; return j; }); }
async function runChecks(){
  const ccs=[...new Set(stops.map(s=>s.cc))]; await Promise.all(ccs.map(loadPlz));
  stops.forEach(s=>{ s.issues=Core.checkStop(s,PLZ); }); renderChecks(); renderStops();
}
function renderChecks(){
  const box=$('checkBox'); const bad=stops.filter(s=>s.include && s.issues && s.issues.length);
  const nFix=Object.keys(addrFix).length;
  if(!bad.length && !nFix){ box.hidden=true; return; }
  box.hidden=false; box.className='msg '+(bad.length?'err':'ok');
  const ccOpts=sel=>Object.entries(Core.COUNTRY_NAME).map(([k,v])=>`<option value="${v}" ${k===sel?'selected':''}>${CC_TR[k]||v}</option>`).join('');
  box.innerHTML=`<div style="font-weight:600">${bad.length?`Veri kontrolü: ${bad.length} durağın adresinde sorun var`:'Veri kontrolü: sorun yok'}</div>
    ${bad.length?'<p class="hint" style="margin:4px 0 8px">Düzeltip "Düzelt"e basın. Düzeltme bu müşteri için hatırlanır; sonraki günlerde aynı hatalı veri gelirse kendiliğinden uygulanır. Asıl kaydı ERP\'de de düzeltmenizi öneririz.</p>':''}
    <div class="checks">${bad.map((s,i)=>`<div class="chk-row" data-i="${stops.indexOf(s)}"><div><b></b> <span class="hint"></span><div class="iss"></div></div>
      <div class="row"><select data-f="country">${ccOpts((s.issues.find(x=>x.code==='country'&&x.guess)||{}).guess || s.cc)}</select><input data-f="pk" style="width:7em"><input data-f="city" style="width:10em"><button type="button" data-ok>Düzelt</button></div></div>`).join('')}</div>
    ${nFix?`<p class="hint" style="margin:8px 0 0">${nFix} kayıtlı adres düzeltmesi uygulanıyor. <button type="button" class="ghost" data-clear>Hepsini sil</button></p>`:''}`;
  box.querySelectorAll('.chk-row').forEach(el=>{ const s=stops[+el.dataset.i];
    el.querySelector('b').textContent=s.name; el.querySelector('b').setAttribute('data-noi18n',''); el.querySelector('.hint').textContent=`${s.pk} ${s.city} · ${s.country||'ülke yok'}`;
    el.querySelector('.iss').textContent=s.issues.map(x=>x.text).join(' · ');
    el.querySelector('[data-f=pk]').value=s.pk; el.querySelector('[data-f=city]').value=s.city;
    el.querySelector('[data-ok]').onclick=()=>{ const v=k=>el.querySelector(`[data-f=${k}]`).value.trim();
      const src=(lastRows||[]).filter(r=>(String(r.cust||'').trim()||N(r.name))===(s.cust||N(s.name)));
      const keys=new Set((src.length?src:[s]).map(r=>fixKey(r._orig||r)));
      keys.forEach(k=>{ addrFix[k]={country:v('country'),pk:v('pk'),city:v('city')}; });
      LS.set('tp_addrfix',addrFix); readOrders(true); }; });
  const c=box.querySelector('[data-clear]'); if(c) c.onclick=()=>{ addrFix={}; LS.set('tp_addrfix',addrFix); readOrders(true); };
}

/* Listede olmayan turlar: plandan önce tek tıkla Tur–Depo listesine eklenir (en yakın depoya düşmesin) */
function unkTourForm(unk){
  const f=document.createElement('div'); f.className='unk-tours';
  const h=document.createElement('div'); h.className='hint'; h.textContent=t_('Bu turlar hangi depodan çıkıyor? Seçin, listeye eklensin:'); f.appendChild(h);
  const sels=unk.map(t=>{ const row=document.createElement('label'); row.className='unk-row'; const n=document.createElement('span'); n.textContent=t; n.setAttribute('data-noi18n','');
    const sel=document.createElement('select'); const o0=document.createElement('option'); o0.value=''; o0.textContent=t_('en yakın depo'); sel.appendChild(o0);
    depots.forEach(d=>{ const o=document.createElement('option'); o.value=d.key; o.textContent=d.key; o.setAttribute('data-noi18n',''); sel.appendChild(o); });
    row.append(n,' ',sel); f.appendChild(row); return [t,sel]; });
  const b=document.createElement('button'); b.type='button'; b.className='btn sm'; b.textContent=t_('Tur listesine ekle');
  b.onclick=()=>{ let txt=tourText.replace(/\s+$/,''); if(!txt) txt=DE_UI? 'TOUR\tDEPOT' : 'TUR\tDEPO';
    const first=txt.split('\n').find(l=>l.trim())||'', sep=first.includes('\t')? '\t' : [';',','].sort((a,c)=>first.split(c).length-first.split(a).length)[0];
    const add=sels.filter(([,x])=>x.value).map(([t,x])=>t+sep+x.value); if(!add.length) return; setTours(txt+'\n'+add.join('\n')); };
  f.appendChild(b); return f; }
/* Durak listesinde depo ve onu hangi kuralın verdiği */
function depotCell(td, s){
  td.textContent=''; const sl=SRC_LABEL[s.autoDepo?'auto':s.depoSrc];
  if(!s.depo){ if(s.unknown) td.textContent=t_('en yakın depo'); return; }
  const a=document.createElement('span'); a.textContent=s.depo; a.setAttribute('data-noi18n',''); td.appendChild(a);
  if(sl){ const b=document.createElement('span'); b.className='dsrc'+(s.depoSrc==='kunde'?' fix':''); b.textContent=' '+t_(sl); td.appendChild(b); } }
/* "Adresi düzelt" paneli (kullanıcı 10.12.2026; haritada iğne sürükleme yok):
   1) sokak/no + posta kodu + şehir yazılıp yeniden aranır, 2) Google Maps linki ya da koordinat yapıştırılır. */
let fixOpen=null;
const GEO_TXT={ok:'Adres bulundu.', sokak:'Sokak bulundu, ev numarası bulunamadı (nokta sokak ortasında olabilir).', 'şüpheli':'Adres tam eşleşmedi, sonucu kontrol edin.', PK:'Yalnız posta kodu bölgesi bulundu.', 'şehir':'Yalnız şehir bulundu.', 'kayıt':'Adres bulundu.'};
function pkCenter(cc,pk){ const T=PLZ[cc]; if(!T) return null; const k=cc==='nl'? String(pk||'').replace(/\s+/g,'').slice(0,4) : String(pk||'').replace(/\s+/g,''); const e=T[k]; return e? {lat:e[0],lng:e[1]} : null; }
function fixPanel(s){
  const w=document.createElement('div'); w.className='fix-panel'; const F=s.fix&&s.fix.src==='adresse'? s.fix : s;
  w.innerHTML=`<div class="fix-head"><b data-noi18n></b> <span class="hint">Konum yanlışsa iki yoldan biriyle düzeltin. Düzeltme bu müşteri için firma genelinde saklanır ve sonraki dosyalarda da kullanılır.</span></div>
    <div class="fix-way"><div class="fix-t">1) Adresi düzeltip yeniden arayın</div><div class="row">
      <div class="field" style="flex:2 1 220px"><span class="label">Sokak ve no</span><input data-f="street" autocomplete="off"></div>
      <div class="field" style="flex:0 0 110px"><span class="label">Posta kodu</span><input data-f="pk" autocomplete="off"></div>
      <div class="field" style="flex:1 1 140px"><span class="label">Şehir</span><input data-f="city" autocomplete="off"></div>
      <button type="button" class="btn sm" data-search>Ara</button></div></div>
    <div class="fix-way"><div class="fix-t">2) ya da Google Maps linki veya koordinat yapıştırın</div><div class="row">
      <input data-f="link" style="flex:1 1 300px" autocomplete="off"><button type="button" class="btn sm" data-read>Oku</button></div>
      <div class="hint">Google Maps'te müşterinin yerine dokunun, "Paylaş" ile linki kopyalayın ya da görünen koordinatları kopyalayın.</div></div>
    <div class="fix-res" aria-live="polite"></div>
    <div class="row fix-act"><button type="button" class="btn sm primary" data-ok disabled>Bu konumu kaydet</button><button type="button" class="btn sm ghost" data-close>Kapat</button>${s.fix?'<button type="button" class="btn sm ghost" data-del>Kayıtlı düzeltmeyi sil</button>':''}</div>`;
  w.querySelector('b').textContent=s.name;
  const $f=k=>w.querySelector(`[data-f=${k}]`), res=w.querySelector('.fix-res'), ok=w.querySelector('[data-ok]');
  $f('street').value=F.street||''; $f('pk').value=F.pk||''; $f('city').value=F.city||''; $f('link').placeholder='https://maps.app.goo.gl/…  ·  50.93752, 6.96012';
  let cand=null;
  const show=(c,msg,bad)=>{ cand=c; ok.disabled=!c; res.textContent=''; res.className='fix-res '+(bad?'bad':c?'ok':'');
    const line=document.createElement('div'); line.textContent=msg; res.appendChild(line);
    if(!c) return;
    const info=[]; if(s.lat!=null && s.geo!=='yok') info.push(f_('Önceki konuma uzaklık: {0} km', fmt(Core.hav(s,c),1)));
    const pc=pkCenter(s.cc, c.pk||s.pk), lim=s.cc==='de'?15:20;
    if(pc){ const d=Core.hav(pc,c); if(d>lim){ const wv=document.createElement('div'); wv.className='bad'; wv.textContent=f_('Konum {0} posta kodu bölgesinden {1} km uzakta. Lütfen kontrol edin.', c.pk||s.pk, fmt(d,0)); res.appendChild(wv); } }
    const i2=document.createElement('div'); i2.className='hint'; i2.textContent=info.join(' · '); const a=document.createElement('a'); a.href=`https://www.google.com/maps?q=${c.lat.toFixed(6)},${c.lng.toFixed(6)}`; a.target='_blank'; a.rel='noopener noreferrer'; a.textContent=t_("Google Maps'te kontrol et");
    if(info.length) i2.append(' · '); i2.appendChild(a); res.appendChild(i2); };
  w.querySelector('[data-search]').onclick=async()=>{ const q={name:s.name, cc:s.cc, street:$f('street').value.trim(), pk:$f('pk').value.trim(), city:$f('city').value.trim(), altAddr:true};
    if(!q.pk && !q.city){ show(null, t_('Posta kodu ya da şehir girin.'), true); return; }
    show(null, t_('Aranıyor…')); await loadPlz(q.cc);
    let r=null; try{ r=await geocodeStop(q, false); }catch(e){ show(null, t_('Adres servisi şu an yanıt vermiyor. Google Maps linki ya da koordinat yapıştırın.'), true); return; }
    if(!r){ show(null, t_('Adres bulunamadı. Yazımı kontrol edin ya da Google Maps linki yapıştırın.'), true); return; }
    const lv=r.level==='adres'? 'ok' : r.level;
    show({lat:r.lat, lng:r.lng, src:'adresse', street:q.street, pk:q.pk, city:q.city}, t_(GEO_TXT[lv]||GEO_TXT.ok), lv!=='ok'&&lv!=='kayıt'); };
  w.querySelector('[data-read]').onclick=async()=>{ const txt=$f('link').value.trim(); let L=Core.parseLoc(txt);
    if(L && L.short){ show(null, t_('Link çözülüyor…'));
      try{ const r=await fetch('/api/konum/link',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'app'},body:JSON.stringify({url:txt})}); L=r.ok? Core.parseLoc((await r.json()).url) : null; }catch(e){ L=null; } }
    if(!L || L.short){ show(null, t_('Linkte ya da metinde koordinat bulunamadı. Google Maps\'te yere dokunun ve görünen koordinatları (ör. 50.93752, 6.96012) kopyalayın.'), true); return; }
    show({lat:L.lat, lng:L.lng, src:'link', street:s.orig?s.orig.street:s.street, pk:s.orig?s.orig.pk:s.pk, city:s.orig?s.orig.city:s.city}, t_('Konum okundu.')); };
  $f('link').addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); w.querySelector('[data-read]').click(); } });
  ['street','pk','city'].forEach(k=>$f(k).addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); w.querySelector('[data-search]').click(); } }));
  ok.onclick=async()=>{ if(!cand) return; ok.disabled=true; const key=locKey(s);
    try{ const L=await saveLoc({key, name:s.name, orig:s.orig||{street:s.street,pk:s.pk,city:s.city}, street:cand.street||'', pk:cand.pk||'', city:cand.city||'', cc:s.cc, lat:cand.lat, lng:cand.lng, src:cand.src});
      setStopLoc(key, L); fixOpen=null; renderStops(); renderLocs(); if(map) drawMap();
      status(f_('{0}: konum kaydedildi. Bu müşteri sonraki dosyalarda da bu konumla gelir.', s.name)+(plan? ' '+t_('Rotayı güncellemek için yeniden planlayın.') : ''), null, 'ok');
    }catch(e){ ok.disabled=false; show(cand, e.message, true); } };
  w.querySelector('[data-close]').onclick=()=>{ fixOpen=null; renderStops(); };
  const del=w.querySelector('[data-del]'); if(del) del.onclick=async()=>{ const key=locKey(s);
    try{ await delLoc(key); setStopLoc(key, null); fixOpen=null; renderStops(); renderLocs(); if(map) drawMap(); status(f_('{0}: kayıtlı düzeltme silindi; konum bir sonraki planlamada adresten bulunur.', s.name), null, 'ok'); }catch(e){ show(null, e.message, true); } };
  return w; }
/* Ayarlar → Kayıtlı adres düzeltmeleri */
function renderLocs(){ const box=$('locRows'); if(!box) return; const q=N(($('locQ')||{}).value||'');
  const all=[...LOCS.values()].sort((a,b)=>String(a.name).localeCompare(String(b.name),'de')), list=all.filter(l=>!q || N(l.name+' '+l.pk+' '+l.city+' '+l.street+' '+l.key).includes(q));
  $('locCount').textContent=all.length; box.textContent='';
  if(!list.length){ const tr=document.createElement('tr'); const td=document.createElement('td'); td.colSpan=5; td.className='hint'; td.textContent=t_(all.length? 'Aramaya uyan kayıt yok.' : 'Henüz kayıtlı adres düzeltmesi yok. Durak listesinde "Adresi düzelt" ile eklenir.'); tr.appendChild(td); box.appendChild(tr); return; }
  const SRC_T={adresse:'Adres', link:'Link / koordinat', karte:'Harita (eski)'};
  list.slice(0,500).forEach(l=>{ const tr=document.createElement('tr');
    const cells=[l.name+(l.key.startsWith('c|')? ' · '+l.key.slice(2) : ''), [l.street,[l.pk,l.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')+` (${l.lat.toFixed(5)}, ${l.lng.toFixed(5)})`, null, l.at? new Date(l.at).toLocaleDateString('de-DE') : ''];
    cells.forEach((c,i)=>{ const td=document.createElement('td'); if(i===2) td.textContent=t_(SRC_T[l.src]||l.src); else { td.textContent=c; td.setAttribute('data-noi18n',''); } tr.appendChild(td); });
    const td=document.createElement('td'); const b=document.createElement('button'); b.type='button'; b.className='ghost'; b.textContent=t_('Sil'); b.title=t_('Kayıtlı düzeltmeyi sil');
    b.onclick=async()=>{ try{ await delLoc(l.key); setStopLoc(l.key,null); renderLocs(); renderStops(); }catch(e){ status(e.message,null,'err'); } }; td.appendChild(b); tr.appendChild(td); box.appendChild(tr); });
}
function renderStops(){ try{ erpVis(); }catch(e){}
  try{ weekCheck(); }catch(e){}
  const tb=$('stopRows'); tb.innerHTML='';
  const inc=stops.filter(s=>s.include);
  $('stopSum').textContent=`· ${inc.length}/${stops.length} durak · ${fmt(inc.reduce((a,s)=>a+s.kg,0))} kg`;
  tb.closest('table').classList.toggle('no-erp', !stops.some(s=>String(s.tur||'').trim()));
  const shown=new Set();
  stops.forEach((s,i)=>{
    const tr=document.createElement('tr'); if(!s.include) tr.className='off';
    tr.innerHTML=`<td><input type="checkbox" id="inc${i}"></td><td><div class="nm"></div><div class="hint nt"></div></td><td class="loc"></td><td class="tr hint"></td><td class="dp mono"></td><td class="num">${fmt(s.kg,1)}</td><td class="stt"></td><td class="geo-cell"><button type="button" class="btn sm show-pin"></button> <button type="button" class="btn sm fix-btn">Adresi düzelt</button></td>`;
    tr.querySelector('.nm').textContent=s.name; tr.querySelector('.nt').textContent=s.notes.join(' · '); ['.nm','.nt','.loc','.tr'].forEach(q=>tr.querySelector(q).setAttribute('data-noi18n',''));
    tr.querySelector('.loc').textContent=`${s.pk} ${s.city}${s.cc!=='de'?' ('+s.cc.toUpperCase()+')':''}`;
    tr.querySelector('.tr').textContent=s.tur;
    depotCell(tr.querySelector('.dp'), s);
    const stt=tr.querySelector('.stt'); const tags=[];
    if(s.unknown && String(s.tur||'').trim() && Object.keys(tourMap||{}).length) tags.push(['first','Tur listede yok']);
    if(s.issues&&s.issues.length) tags.push(['bad','Adres: '+s.issues.map(x=>x.text).join(', ')]);
    if(s.removed) tags.push(['ex','Plandan çıkarıldı']); if(s.reason) tags.push(['ex',s.reason]); if(s.first) tags.push(['first','İlk durak']); if(s.offDay) tags.push(['bad','Tur günü değil (normal günü: '+s.offDay+')']); if(s.noteInfo&&s.noteInfo.length) tags.push(['first',f_('Not: {0}',s.noteInfo.map(t_).join(', '))]); else { if(s.deadline!=null) tags.push(['first','En geç '+clock(s.deadline)]); if(s.open!=null) tags.push(['first','Açılış '+clock(s.open)]); } if(s.svcMin!=null) tags.push(['','Durak süresi '+s.svcMin+' dk']); if(s.noteIgnored&&s.noteIgnored.length) tags.push(['','Ödeme notu: planlamada yok sayıldı']); if(s.altAddr) tags.push(['first','Teslim adresi nottan: '+s.pk+' '+s.city]); if(s.fixed && s.include) tags.push(['','Sabit tur']);
    if(s.geo==='yok') tags.push(['bad','Konum yok']); else if(s.geo==='manuel') tags.push(['', s.fix && s.fix.src==='adresse' && (s.fix.street||s.fix.pk)? f_('Düzeltilmiş adres: {0}', [s.fix.street, [s.fix.pk, s.fix.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')) : t_('Düzeltilmiş konum')]); else if(s.geo==='şehir') tags.push(['bad','Şehir merkezi (adres bulunamadı)']); else if(s.geo==='PK') tags.push(['first','Posta kodu merkezi (adres bulunamadı)']); else if(s.geo==='sokak') tags.push(['first','Ev numarası bulunamadı, konumu kontrol edin']); else if(s.geo==='şüpheli') tags.push(['bad','Adres tam eşleşmedi, konumu kontrol edin']); else if(s.geo==='kayıt') tags.push(['','Kayıtlı konum']);
    if(s.locStale) tags.push(['bad','ERP adresi değişti: kayıtlı konum düzeltmesi kullanılmadı']);
    tags.forEach(([c,t])=>{ const sp=document.createElement('span'); sp.className='tag '+c; sp.textContent=t; stt.appendChild(sp); stt.append(' '); });
    const cb=tr.querySelector('#inc'+i); cb.checked=s.include; cb.onchange=()=>{ s.include=cb.checked; if(cb.checked && s.removed){ s.removed=false; saveRemoved(); } renderStops(); if(!busy) $('planBtn').disabled=!planReady(); };
    const sp=tr.querySelector('.show-pin'); sp.hidden=s.lat==null; sp.textContent=t_('Haritada göster'); sp.onclick=()=>focusStop(s);
    const fb=tr.querySelector('.fix-btn'), k=locKey(s), unsure=['yok','şehir','PK','sokak','şüpheli'].includes(s.geo) || !!s.locStale;
    fb.classList.toggle('warn', unsure); fb.setAttribute('aria-expanded', fixOpen===k);
    fb.onclick=()=>{ fixOpen= fixOpen===k? null : k; renderStops(); };
    tb.appendChild(tr);
    if(fixOpen===k && !shown.has(k)){ shown.add(k); const pr=document.createElement('tr'); pr.className='fix-tr'; const td=document.createElement('td'); td.colSpan=8; td.appendChild(fixPanel(s)); pr.appendChild(td); tb.appendChild(pr); }
  });
}

const clock=h=>{ const m=Math.round(h*60); return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`; };
/* ---------- ağ servisleri ---------- */
function status(text,pct,cls){ const b=$('status'); b.hidden=!text; b.className='msg '+(cls||''); $('statusText').textContent=text||''; $('prog').style.width=(pct==null?0:pct)+'%'; $('prog').parentNode.hidden=pct==null; }
let lastNom=0;
async function nominatim(params){
  if(SV.geocode) return photon(params);   // kendi adres sunucumuz varsa adresler dışarı gitmez
  if(SV.strict) return null;              // üretimde dış servise asla düşülmez; posta kodu tablosu ve kayıtlı konumlar kullanılır
  const wait=1100-(Date.now()-lastNom); if(wait>0) await new Promise(r=>setTimeout(r,wait)); lastNom=Date.now();
  const u=new URL('https://nominatim.openstreetmap.org/search'); u.searchParams.set('format','jsonv2'); u.searchParams.set('limit','1');
  for(const k in params) if(params[k]) u.searchParams.set(k,params[k]);
  // 20.11.2026: OpenStreetMap servisleri bilgisayardan açılan dosyalardan (referer yok) gelen istekleri engelleyebiliyor → Photon yedeği
  if(!geoState.nomDown){ try{ const r=await fetch(u,{headers:{'Accept-Language':'de'}}); if(r.ok){ const j=await r.json(); return j[0]? {lat:+j[0].lat,lng:+j[0].lon} : null; } }catch(e){} geoState.nomDown=true; }
  return photon(params);
}
const geoState={nomDown:false, down:false};
async function photon(params){
  if(SV.strict && !SV.geocode) return null;
  const q=params.q || [params.street, [params.postalcode, params.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const u=new URL(SV.geocode? '/api/geocode' : 'https://photon.komoot.io/api/', location.href); u.searchParams.set('q',q); u.searchParams.set('limit',params.countrycodes?'5':'1'); u.searchParams.set('lang','de');
  let res; try{ res=await fetch(u); }catch(e){}
  if(res){ failIfExpired(res);                                   // deneme süresi doldu: plan durur, mesaj gösterilir
    if(res.status===401){ location.href='/anmelden'; const e=new Error(t_('Oturum sona erdi, yeniden giriş yapın.')); e.expired=true; throw e; } }
  try{ const r=res; if(!r) throw 0; if(r.status>=400 && r.status<500 && r.status!==429) return null;   // bu sorgu reddedildi; servis çalışıyor
    if(r.ok){ const j=await r.json(); const cc=String(params.countrycodes||'').toLowerCase();
      // Sunucuda birden çok ülke var: istenen ülkedeki ilk sonuç alınır (ör. aynı sokak adı DE ve NL'de)
      const f=(j.features||[]).find(x=>!cc || !(x.properties&&x.properties.countrycode) || x.properties.countrycode.toLowerCase()===cc); if(!f) return null;
      const pr=f.properties||{};
      // house=false: servis sokağı buldu ama ev numarasını bulamadı (nokta sokak ortasında olabilir)
      return {lat:f.geometry.coordinates[1], lng:f.geometry.coordinates[0], house: pr.type? (pr.type==='house' || !!pr.housenumber) : undefined, props:pr}; } }catch(e){}
  geoState.down=true; throw new Error('GEO_DOWN');
}
async function geocodeStop(s, offline){
  // 1) Kayıtlı müşteri: aynı ad + aynı posta kodu → kayıtlı konum
  if(!s.altAddr){ const m=(P.master||{})[N(s.name)]||[]; const p4=String(s.pk).replace(/\s/g,'').slice(0,4);
    // ERP'de teslim yeri yerine firmanın kendi posta kodu (profil: rules.ownPk) yazılmışsa kayıtlı gerçek adres geçerli
    const ownPk=!!RL.ownPk && String(s.pk).trim().startsWith(RL.ownPk);
    const hit=m.find(e=>e.lat!=null && e.pk && p4 && e.pk.replace(/\s/g,'').slice(0,4)===p4) || (ownPk ? m.find(e=>e.lat!=null && !String(e.pk||'').startsWith(RL.ownPk)) : null);
    const st=hit || m.find(e=>e.pk && p4 && e.pk.replace(/\s/g,'').slice(0,4)===p4) || (m.length===1?m[0]:null);
    if(st && !s.street) s.street=st.s;
    if(hit){ if(ownPk && hit.pk){ s.pk=hit.pk; s.city=hit.c||s.city; s.cc=hit.cc||s.cc; s.street=hit.s; } return {lat:hit.lat,lng:hit.lng,level:'kayıt'}; } }
  let pk=String(s.pk).trim(), city=s.city.replace(/hasenbergl\s*/i,'').trim();
  // Hollanda: CRM "5154" + "AP Elshout" gibi böler → "5154 AP" + "Elshout"
  const nlm=city.match(/^([A-Z]{2})\s+(.+)$/); if(/^\d{4}$/.test(pk) && nlm){ pk=pk+' '+nlm[1]; city=nlm[2]; }
  if(s.cc==='nl'){ const m=pk.replace(/\s+/g,'').match(/^(\d{4})([A-Za-z]{2})?/); if(m) pk=m[1]+(m[2]?' '+m[2].toUpperCase():''); }
  else pk=pk.replace(/[^0-9A-Za-z-]/g,' ').trim().split(/\s+/)[0];
  const pk4=pk.split(' ')[0];
  // Posta kodu tablosu (sunucudaki yerel liste): sokak yoksa ağ servisine hiç gitmeden posta kodu merkezi kullanılır
  const PT=PLZ[s.cc], pte=PT && PT[s.cc==='nl'? pk.replace(/\s+/g,'').slice(0,4) : pk.replace(/\s+/g,'')];
  const ptHit=pte? {lat:pte[0],lng:pte[1],level:'PK'} : null;
  if(ptHit && !String(s.street||'').trim()) return ptHit;
  // 19.11.2026: önbellek sürümü v2 (adres temizliği + posta kodu kontrolü; eski hatalı konumlar yeniden aranır)
  const key=[s.cc,pk,N(city),N(s.street)].join('|');
  // Kendi adres sunucumuzda ev numarası bilgisi olmayan eski 'adres' kayıtları bayat sayılır (işaret alabilmeleri için yeniden aranır)
  if(geo[key] && !(SV.geocode && geo[key].level==='adres' && (geo[key].house===undefined || geo[key].m===undefined))) return geo[key];
  const city0=city.split(/\s*[\/,]\s*/)[0].trim()||city;           // "Köln/Mülheim", "Köln / Ehrenfeld" → "Köln"
  const tries=[];
  for(const st of streetVariants(s.street)) tries.push([{street:st,postalcode:pk,city:city0,countrycodes:s.cc},'adres'],[{street:st,city:city0,countrycodes:s.cc},'adres'],[{q:`${st}, ${pk} ${city}`,countrycodes:s.cc},'adres']);
  tries.push([{postalcode:pk,city,countrycodes:s.cc},'PK'],[{q:`${pk} ${city}`,countrycodes:s.cc},'PK'],[{postalcode:pk,countrycodes:s.cc},'PK']);
  if(pk4!==pk) tries.push([{postalcode:pk4,countrycodes:s.cc},'PK']);
  tries.push([{city,countrycodes:s.cc},'şehir'],[{q:`${pk} ${city}`},'PK'],[{q:city},'şehir']); // son çare: ülke kodu yanlış girilmiş olabilir
  // posta kodu merkezi: adres sonucu bundan çok uzaksa (DE 12 km, diğer 20 km) yanlış yer sayılır
  if(offline) return ptHit;
  const pkKey=['pkc',s.cc,pk].join('|'), maxKm=s.cc==='de'?12:20;
  const pcOf=async()=>{ if(ptHit) return ptHit; if(geo[pkKey]===undefined){ geo[pkKey]=(await nominatim({postalcode:pk,countrycodes:s.cc}))||null; } return geo[pkKey]; };
  let streetHit=null, weakHit=null; const keep=r=>{ geo[key]=r; LS.set('tp_geo',geo); return r; };
  for(const [p,level] of tries){
    if(level!=='adres' && (streetHit||weakHit)) return keep(streetHit||weakHit);   // sokak ortası, posta kodu merkezinden iyidir
    if(ptHit && level!=='adres') break; const r=await nominatim(p);
    if(r){ if(level==='adres'){ const pc=await pcOf(); if(pc && Core.hav(r,pc)>maxKm) continue;
        // sokak adı ya da yer (PK/şehir) uyuşmuyorsa başka bir yer bulunmuş olabilir: diğer yazımlar denenir, en son işaretli kullanılır
        if(r.props){ const mt=Core.addrMatch({street:p.street||s.street, pk, city}, r.props, s.cc); r.m=mt.street&&mt.place;
          let po=null; if(r.m && !mt.pkExact && PT && s.cc==='de'){ const x=Core.pkOutside(r, pk, PT); if(x && x.out){ po=x; r.m=false; } }   // posta kodu bölgesinin dışına düştü
          if(!r.m){ delete r.props;
            // uyuşmayan sonuç 12 km'ye kadar uzakta olabilir; posta kodu merkezinin hatası 1-3 km ile sınırlı → varsa o kullanılır, işaret kalır
            // yer (PK/şehir) tutuyor ama sokak farklıysa servis noktası genelde doğru bölgede: o kullanılır. Yer tutmuyorsa ya da bölge dışıysa posta kodu merkezi
            if(!weakHit) weakHit= (ptHit && !(mt.place && !po)) ? {lat:ptHit.lat, lng:ptHit.lng, level:'şüpheli', house:false, m:false} : Object.assign(r,{level:'şüpheli'}); continue; } }
        delete r.props;
        if(r.house===false){ if(!streetHit){ r.level='sokak'; streetHit=r; } continue; } }
      delete r.props; r.level=level; return keep(r); } }
  if(!streetHit && weakHit) streetHit=weakHit;
  if(streetHit) return keep(streetHit);
  return ptHit;
}
// CRM'deki düzensiz yazımlar: "Friedens str.116" → "Friedensstr. 116" / "Friedens Str. 116", "Schiller Str.28" → "Schiller Str. 28"
function streetVariants(st){ st=String(st||'').trim(); if(!st) return [];
  const a=st.replace(/(str|straße|strasse|weg|allee|platz)\.?(\d)/gi,(m,w,d)=>w+(w.length===3?'. ':' ')+d);
  const out=[a];
  const m=a.match(/^(.*?[A-Za-zÄÖÜäöüß]{3,})\s+(str|straße|strasse)\b\.?\s*(.*)$/i);
  if(m){ out.push(`${m[1]}str. ${m[3]}`.trim(), `${m[1]} Str. ${m[3]}`.trim()); }
  const m2=a.match(/^(.*?[a-zäöüß])str\.?\s*(\d.*)$/); if(m2) out.push(`${m2[1]}straße ${m2[2]}`);
  const m3=a.match(/^(.*?[a-zäöüß]er)str(?:\.|aße|asse)?\s*(\d.*)$/i); if(m3) out.push(`${m3[1]} Straße ${m3[2]}`);   // "Hagenauerstr. 57" → "Hagenauer Straße 57"
  // "82-86", "12/14", "12 a" → ilk numara (servis aralığı tanımıyor)
  for(const v of [...out]){ const r=v.replace(/(\d+)\s*(?:[-–\/]\s*\d+[a-zA-Z]?|\s+[a-zA-Z]\b)\s*$/,'$1'); if(r!==v) out.push(r); }
  return [...new Set(out.filter(Boolean))]; }
async function geocodeAddr(addr){
  const key='depot|'+N(addr); if(geo[key]) return geo[key];
  let r=null; try{ r=await nominatim({q:addr});
  if(!r){ const m=addr.match(/(\d{4,5})\s*([A-Za-zÄÖÜäöüß .-]+)/); if(m) r=await nominatim({q:m[1]+' '+m[2]}); } }catch(e){ if(e.expired) throw e; r=null; }
  // adres sunucusu yoksa ya da bulamazsa: posta kodu tablosundaki merkez
  if(!r){ const m=addr.match(/\b(\d{4}(?:\s?[A-Za-z]{2})?|\d{5})\b/); const cc=m&&(Core.cc((addr.split(',').pop()||'').trim())||Core.guessCc(m[1])||'de');
    const T=m? await loadPlz(cc) : null; const e=T&&T[cc==='nl'? m[1].replace(/\s+/g,'').slice(0,4) : m[1].replace(/\s+/g,'')]; if(e) return {lat:e[0],lng:e[1]}; }   // yaklaşık konum; önbelleğe alınmaz, adres sunucusu gelince düzelir
  if(!r) return null;
  geo[key]=r; LS.set('tp_geo',geo); return r;
}
const OSRM=SV.route? '/api/osrm' : SV.strict? '' : 'https://router.project-osrm.org';
/* Deneme süresi dolduysa sunucu 402 döner: tahmini mesafeye düşmeden planlama durur */
const EXPIRED_MSG='Deneme süreniz doldu. Planlamaya devam etmek için bir paket seçin.';
function failIfExpired(r){ if(r.status===402){ const e=new Error(EXPIRED_MSG); e.expired=true; throw e; } }
async function osrmTable(pts){
  if(!OSRM) throw new Error('Rota servisi ayarlı değil (sunucu yöneticisine bildirin).');
  const c=pts.map(p=>`${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  const r=await fetch(`${OSRM}/table/v1/driving/${c}?annotations=distance,duration`); failIfExpired(r); if(!r.ok) throw new Error('Yol servisi '+r.status);
  const j=await r.json(); if(j.code!=='Ok') throw new Error(j.message||j.code); return j;
}
async function osrmRoute(pts){
  if(!OSRM) throw new Error('Rota servisi ayarlı değil (sunucu yöneticisine bildirin).');
  const c=pts.map(p=>`${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  const r=await fetch(`${OSRM}/route/v1/driving/${c}?overview=simplified&geometries=geojson`); failIfExpired(r); if(!r.ok) throw new Error('Rota servisi '+r.status);
  const j=await r.json(); if(j.code!=='Ok') throw new Error(j.message||j.code); return j.routes[0];
}

/* ---------- planlama ---------- */
/* Deneme süresi: kalan gün ya da süre dolduysa uyarı; süre dolunca planlama kapalı (sunucu da 402 döner) */
const AC=BOOT.account||null, EXPIRED=!!(AC&&AC.active===false);
(()=>{ const el=$('trialBar'); if(!el||!AC||AC.plan!=='deneme') return;
  const lang=(window.I18N&&I18N.lang)==='de'?'de-DE':'tr-TR', day=d=>d?new Date(d).toLocaleDateString(lang):'';
  const txt=document.createElement('span'), a=document.createElement('a'); a.href='/konto#abonelik'; a.textContent='Paket seçin';
  txt.textContent=EXPIRED? f_('Deneme süreniz doldu. Verileriniz {0} tarihine kadar saklanır.',day(AC.deleteAt)) : f_('Deneme sürümü: {0} gün kaldı.',AC.daysLeft);
  el.className='msg '+(EXPIRED?'err':AC.daysLeft<=3?'warn':''); el.append(txt,' ',a); el.hidden=false; })();
const expiredStop=()=>{ if(!EXPIRED) return false; status(EXPIRED_MSG,null,'err'); return true; };
$('planBtn').onclick=runPlan;
async function runPlan(){
  if(busy || expiredStop()) return;
  if(!stops.length) readOrders(true);
  if(src!=='manual' && mapPending){ status(t_('Önce sütun eşleştirmesini onaylayın (siparişlerin altındaki önizleme).'),null,'err'); openColMap(); return; }
  if(!plannedKeys().length){ status('Hiçbir depo planlamaya açık değil. Depolar tablosunda en az birini işaretleyin.',null,'err'); return; }
  if(!stops.some(s=>s.include)){ status('Planlanacak durak yok. Siparişleri okuyun ve listede en az bir durağı işaretleyin.',null,'err'); return; }
  busy=true; $('planBtn').disabled=true;
  const warn=[]; geoState.down=false; geoState.nomDown=false;
  try{
    // 1) depo konumları (en yakın depo hesabı için hepsi)
    status('Depo konumları bulunuyor…',2);
    const KNOWN=P.knownCoords||{};
    for(const d of depots){ d.pos = KNOWN[N(d.addr)] || (d.addr? await geocodeAddr(d.addr) : null); if(!d.pos && d.plan) warn.push(f_('{0} deposunun adresi bulunamadı; adresi "Sokak No, PK Şehir, Ülke" şeklinde yazın.',d.key)); }
    // 2) durak konumları
    const todo=stops.filter(s=>s.include);
    await Promise.all([...new Set(todo.map(s=>s.cc))].map(loadPlz));
    const need=todo.filter(s=>s.geo!=='manuel');
    for(let i=0;i<need.length;i++){
      const s=need[i]; status(f_('Adresler bulunuyor: {0}/{1} · {2}',i+1,need.length,s.name), 5+i/Math.max(1,need.length)*50);
      let r=null; try{ r=await geocodeStop(s, geoState.down); }catch(e){ if(e.message!=='GEO_DOWN') throw e; r=await geocodeStop(s, true); }
      if(r){ s.lat=r.lat; s.lng=r.lng; s.geo = r.level==='şehir'?'şehir': r.level==='kayıt'?'kayıt': r.level==='PK'?'PK': r.level==='sokak'?'sokak': r.level==='şüpheli'?'şüpheli':'ok'; } else { s.lat=s.lng=undefined; s.geo='yok'; }
    }
    if(geoState.down){ const n=todo.filter(s=>s.geo==='yok').length; warn.push(t_('Adres servisleri şu an yanıt vermiyor. Kayıtlı müşteriler kayıtlı konumla planlandı.')+(n?' '+f_('{0} yeni adres bulunamadı (durak listesinde koordinat girin).',n):'')); }
    // 3) depo ataması
    const all=depots.filter(d=>d.pos), plannedD=all.filter(d=>d.plan);
    const nearest=(s,list)=>list.reduce((b,d)=>{ const k=Core.hav(s,d.pos); return !b||k<b.k?{d,k}:b; },null);
    let movedAway=[];
    todo.forEach(s=>{ if(s.lat==null) return;
      if(!s.depo){ const n=nearest(s,all); if(!n) return; s.depo=n.d.key; s.autoDepo=true; s.depoSrc='auto';
        if(!n.d.plan){ s.include=false; s.reason=`En yakın depo: ${n.d.key} (merkez planlamıyor)`; movedAway.push(s.name); } }
      else if(!depotByKey(s.depo)||!depotByKey(s.depo).plan){ const n=nearest(s,plannedD); if(n){ s.depo=n.d.key; s.autoDepo=true; s.depoSrc='auto'; } } // elle işaretlenmiş durak
    });
    renderStops();
    // 4) her depo ayrı planlanır
    const svcMin=Math.max(0,+$('svc').value||0), svcKg=Math.max(0,+$('svcKg').value||0), maxH=Math.max(1,+$('maxH').value||8), maxHFar=Math.max(maxH,+$('maxHFar').value||10);
    const groups=[]; let missing=0;
    const active=plannedD.filter(d=>stops.some(s=>s.include && s.lat!=null && N(s.depo)===N(d.key)));
    missing=stops.filter(s=>s.include && s.lat==null).length;
    // çözücünün ek arama süresi tüm gün için tek bütçe (tarayıcı bu sürede meşgul): depolara kalan süre bölünür
    const DAY_BUDGET=4000; let solveUsed=0;
    for(let gi=0; gi<active.length; gi++){
      const d=active[gi], base=55+gi/active.length*40;
      const ok=stops.filter(s=>s.include && s.lat!=null && N(s.depo)===N(d.key));
      // Kısa turlar (kullanıcı 10.12.2026): tur sayısı = bugünkü şoför ya da Aktif araç sayısı, hangisi azsa (Aktif işareti kaldırılan araç sayılmaz)
      const SHORT=String($('goal').value)==='5';
      let veh=fleet.filter(v=>v.on && v.cap>0 && N(v.depo)===N(d.key)), avail=availSet();
      // HTL alımı: şoför (ve çarşamba–cuma tır) teslimat turlarından ayrılır
      let htl=null;
      if(FT.htl && N(d.key)===N(FT.htl.depot||MAIN()) && $('htlOn').checked){
        const wd=$('date').value? new Date($('date').value+'T12:00:00').getDay() : -1;
        const tir=FT.htl.truckPlate? veh.find(v=>N(v.plate)===N(FT.htl.truckPlate)) : null;
        const want=N($('htlDriver').value||'');
        const can=dr=>avail.has(N(dr));
        if(!want){ // otomatik: şoför turlardan sonra boştakilerden seçilir (çarşamba–cuma tır HTL'ye ayrılır)
          htl={name:($('htlName').value||'HTL').trim(), driver:'', time:clockOf($('htlTime').value,11), vehicle:null, auto:true};
          if(wd>=3 && wd<=5 && tir){ htl.vehicle=tir; veh=veh.filter(v=>v!==tir); } }
        let drv=want? fleet.flatMap(v=>v.drivers||[]).find(x=>N(x)===want && can(x)) : null;
        if(want && !drv && tir) drv=(tir.drivers||[]).find(can);
        if(htl){}
        else if(drv){ htl={name:($('htlName').value||'HTL').trim(), driver:drv, time:clockOf($('htlTime').value,11), vehicle:null};
          avail=new Set([...avail].filter(k=>k!==N(drv)));
          if(wd>=3 && wd<=5 && tir && (tir.drivers||[]).some(x=>N(x)===N(drv))){ htl.vehicle=tir; veh=veh.filter(v=>v!==tir); } }
        else warn.push(t_('HTL alımı için uygun şoför yok.'));
      }
      if(!veh.length){ warn.push(f_('{0} deposunda aktif araç yok; {1} durak planlanamadı. Araç listesine {2} aracı ekleyin.',d.key,ok.length,d.key)); continue; }
      if(!Core.maxTours(veh,avail)){ warn.push(f_('{0} deposunda bugün çalışan şoför yok; {1} durak planlanamadı.',d.key,ok.length)); continue; }
      if(SHORT){ const drv=new Set(veh.flatMap(v=>(v.drivers||[]).map(N)).filter(k=>avail.has(k))), mt=Core.maxTours(veh,avail); if(drv.size>mt) warn.push(f_('{0}: {1} şoför için araç yok.',d.key,drv.size-mt)); }
      const dp={...d.pos,name:d.key+' depo'}; ok.forEach(x=>{ const km=Core.hav(dp,x); x.far=km>180; x.near=km<50; });   // uzak tur / depoya yakın müşteri
      // Aynı adres (50 m içi) = tek durak (kullanıcı, 19.11.2026): planlama boyunca bölünmez; ek her müşteri +10 dk
      const SAME_EXTRA=10/60, cl=[];
      ok.forEach(x=>{ const c=cl.find(c=>c.fixed===!!x.fixed && Core.hav(c.m[0],x)<0.05); if(c) c.m.push(x); else cl.push({fixed:!!x.fixed,m:[x]}); });
      cl.forEach(c=>c.m.sort((a,b)=>(b.first-a.first)||((a.deadline??99)-(b.deadline??99))||((a.open??0)-(b.open??0))||(b.kg-a.kg)));
      const pts=[dp,...cl.map(c=>{ const a=c.m[0]; if(c.m.length===1) return a; const dl=c.m.map(x=>x.deadline).filter(x=>x!=null), op=c.m.map(x=>x.open).filter(x=>x!=null);
        return {...a, kg:c.m.reduce((s,x)=>s+x.kg,0), first:c.m.some(x=>x.first), far:c.m.some(x=>x.far), near:c.m.some(x=>x.near), deadline:dl.length?Math.min(...dl):null, open:op.length?Math.max(...op):null, members:c.m,
          // esnek/kesin saat: belirleyici müşteriden (en geç teslim, en geç açılış); firma kuralı açılışı en büyüğü
          twSoft:dl.length? c.m.filter(x=>x.deadline===Math.min(...dl)).every(x=>x.twSoft) : false, openSoft:op.length? c.m.filter(x=>x.open===Math.max(...op)).every(x=>x.openSoft) : false,
          openHard:(h=>h.length?Math.max(...h):null)(c.m.map(x=>x.openHard).filter(x=>x!=null))}; })];
      // Durak süresi: sabit + yüke göre. araç takip verisine göre turda sürüş dışı süre durak başına ~20 dk
      const svcH=pts.map((p,i)=>i? (p.svcMin!=null? p.svcMin : Math.min(60, svcMin + svcKg*p.kg/100))/60 + (p.members? SAME_EXTRA*(p.members.length-1) : 0) : 0);
      status(`${d.key}: yol mesafeleri hesaplanıyor…`, base);
      let D,T,road=true;
      try{ const t=await osrmTable(pts);
        D=t.distances.map((r,i)=>r.map((v,j)=>v==null? Core.hav(pts[i],pts[j])*1.3 : v/1000));
        T=t.durations.map((r,i)=>r.map((v,j)=>v==null? Core.hav(pts[i],pts[j])*1.3/70 : v/3600));
      }catch(e){ if(e.expired) throw e; road=false; D=pts.map(a=>pts.map(b=>Core.hav(a,b)*1.3)); T=D.map(r=>r.map(v=>v/70)); warn.push(f_('{0}: yol servisine ulaşılamadı, mesafeler tahmini.',d.key)); }
      // T: harita süresi; araç sınıfının payı (vTF) ve durak farkı (vSD) çözücüde ve yol sürelerinde tur başına uygulanır
      const kg=pts.map((p,i)=>i?p.kg:0), first=pts.map((p,i)=>i?p.first:false);
      const tg=new Map(); pts.forEach((s,k)=>{ if(!k) return; const g=Core.tourKey(s.turs&&s.turs[0]||s.tur)||'(tursuz)'; if(!tg.has(g)) tg.set(g,[]); tg.get(g).push(k); });
      status(f_('{0}: turlar oluşturuluyor…',d.key), base+20/active.length);
      await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));   // mesaj ekrana çizilsin
      const dpt=($('depart').value||'05:00').split(':').map(Number), budgetMs=Math.max(300,(DAY_BUDGET-solveUsed)/(active.length-gi)), sT0=Date.now();
      const routes=Core.solve({maxHFar,pts,D,T,kg,first,veh:vehX(veh),maxH,svcH,mode:(mode()==='mix' && !ADV(d.key))?'auto':mode(),groups:tg,avail,fix:+($('goal').value||25),bigTh:Core.num($('bigTh').value)||2800, // 10.11.2026: tur bütünlüğü ve büyük araç cezası şimdilik sadece Köln'de (SÜD ve Hollanda'ya dokunulmuyor)
        tourPen:ADV(d.key)? +($('tourPen').value||0) : 0, bigPen:ADV(d.key)? 50 : 0 /* 23.11.2026: 150→50, iki 3 t araç bir tur/şoför kazandırıyorsa kullanılsın */,departH:dpt[0]+(dpt[1]||0)/60,openH:clockOf($('openT').value,7),budgetMs,
        smallDepH: veh.some(v=>v.cap>=(Core.num($('bigTh').value)||2800))? (+$('gapBig').value||0)/60 : 0});
      solveUsed+=Date.now()-sT0;
      const setLegs=r=>legsM(grp,r);
      const grp={depot:d, dp, pts, veh, routes, svc:svcH, htl, D, T};
      routes.forEach(setLegs); schedule(grp, svcH);
      // gerçek çıkış saatlerine göre teslim saatlerini düzelt
      for(let pass=0; pass<3; pass++){ if(!Core.repair({routes,pts,T,D,veh:vehX(veh),svcH,openH:clockOf($('openT').value,7),maxH,maxHFar})) break; routes.forEach(setLegs); schedule(grp, svcH); }
      Core.polish({routes,pts,T,D,svcH,openH:clockOf($('openT').value,7),veh:vehX(veh)});
      // aynı adres noktalarını müşterilere aç (arka arkaya; ilk müşteri normal süre, diğerleri +10 dk)
      if(pts.some(p=>p.members)){ const ex=[dp], src=[0], sv=[0], nodeOf={};
        pts.forEach((p,k)=>{ if(!k) return; const mm=p.members||[p]; const ids=mm.map((x,j)=>{ ex.push(x); src.push(k); sv.push(j? SAME_EXTRA : svcH[k]-SAME_EXTRA*(mm.length-1)); return ex.length-1; }); nodeOf[k]=ids; });
        const D2=src.map(a=>src.map(b=>D[a][b])), T2=src.map(a=>src.map(b=>T[a][b]));
        routes.forEach(r=>{ r.stops=r.stops.flatMap(k=>nodeOf[k]); });
        pts.length=0; ex.forEach(x=>pts.push(x)); svcH.length=0; sv.forEach(x=>svcH.push(x));
        D.length=0; D2.forEach(x=>D.push(x)); T.length=0; T2.forEach(x=>T.push(x)); }
      routes.forEach(setLegs); schedule(grp, svcH);
      for(let i=routes.length-1;i>=0;i--) if(!routes[i].stops.length) routes.splice(i,1);
      for(let i=0;i<routes.length;i++){
        const r=routes[i]; status(`${d.key}: rota çiziliyor ${i+1}/${routes.length}`, base+(i+1)/routes.length*(40/active.length));
        const seq=[dp,...r.stops.map(k=>pts[k]),dp];
        try{ const rt=await osrmRoute(seq); r.geom=rt.geometry.coordinates.map(c=>[c[1],c[0]]); r.legsKm=rt.legs.map(l=>l.distance/1000); r.km=rt.distance/1000; finLegs(grp,r,rt.legs.map(l=>l.duration/3600)); }catch(e){ if(e.expired) throw e; r.geom=null; }
      }
      schedule(grp, svcH);
      routes.forEach((r,i)=>{ r.label=`${d.code||d.key.slice(0,2)}${i+1}`; });
      if(htl && htl.auto){ const busy=new Set(routes.map(r=>N(r.driver||'')).filter(Boolean)), usedV=new Set(routes.map(r=>r.v));
        const freeDr=v=>(v.drivers||[]).find(x=>avail.has(N(x)) && !busy.has(N(x)));
        if(htl.vehicle){ htl.driver=freeDr(htl.vehicle)||''; }
        else { const cand=veh.map((v,i)=>({v,i})).filter(o=>!usedV.has(o.i) && freeDr(o.v)).sort((a,b)=>b.v.cap-a.v.cap)[0]; if(cand){ htl.vehicle=cand.v; htl.driver=freeDr(cand.v); } }
        if(!htl.driver) warn.push(t_('HTL için boşta şoför kalmadı; tur listesindeki HTL satırına şoförü yazın.')); }
      if(htl && !htl.vehicle && !htl.auto){ const used=new Set(routes.map(r=>r.v)); const free=veh.filter((v,i)=>!used.has(i) && (v.drivers||[]).some(x=>N(x)===N(htl.driver))).sort((a,b)=>b.cap-a.cap); htl.vehicle=free[0]||null; if(!htl.vehicle) warn.push(t_('HTL alımı için boş araç kalmadı.')); }
      groups.push(grp);
    }
    let ci=0; groups.forEach(g=>g.routes.forEach(r=>{ r.color=COLORS[ci++%COLORS.length]; r.g=g; }));
    plan={groups,maxH,maxHFar,openH:clockOf($('openT').value,7),date:$('date').value,depart:$('depart').value};
    renderPlan();
    if(missing) warn.push(f_('{0} durağın konumu bulunamadı ve plana alınmadı. Durak listesinde koordinat girin.',missing));
    if(movedAway.length) warn.push(f_('Listede olmayan turdan {0} müşteri, en yakın depo planlamaya kapalı olduğu için alınmadı: {1}.',movedAway.length,movedAway.join(', ')));
    const nT=groups.reduce((s,g)=>s+g.routes.length,0);
    const bad=planProblems(); if(bad.length) warn.unshift(f_('Dikkat: {0} turda sorun var ({1}); tur kartlarına bakın.', bad.length, bad.map(x=>x.label+': '+x.why).join('; ')));
    status(warn.length? warn.join(' ') : f_('Plan hazır: {0}', groups.map(g=>f_('{0} {1} tur', g.depot.key, g.routes.length)).join(', '))+'.', null, warn.length?'warn':'ok');
    if(!nT && !warn.length) status('Planlanacak tur çıkmadı.',null,'warn');
  }catch(e){ status(String(e.message).includes('Failed to fetch')? 'İnternet bağlantısı yok ya da servis engellendi. Bağlantıyı kontrol edip tekrar deneyin.' : e.message, null, 'err'); }
  finally{ busy=false; $('planBtn').disabled=!planReady(); }
}

/* ---------- çıkış sırası: önce büyük araçlar, araçlar arası bekleme ---------- */
function clockOf(v,def){ if(!v) return def; const [h,m]=String(v).split(':').map(Number); return isFinite(h)? h+(m||0)/60 : def; }
function routeTimes(r,svcH,openH,P){ P=P||(r.g&&r.g.pts)||[]; let t=r.dep; const arr=[]; r.stops.forEach((k,j)=>{ t+=r.legsH[j]; if(t<openH) t=openH; t=Core.twStep(P[k],t,openH)[0]; arr.push(t); t+=svcH[k]; }); t+=r.legsH[r.legsH.length-1]; return {dep:r.dep,arr,back:t}; }
function schedule(g, svcH){
  const base=clockOf($('depart').value,5), openH=clockOf($('openT').value,7);
  const bigTh=Core.num($('bigTh').value)||2800, gB=(+$('gapBig').value||0)/60, gS=(+$('gapSmall').value||0)/60;
  const isBig=r=>{ const v=r.v>=0?g.veh[r.v]:null; return !!v && v.cap>=bigTh; };
  const hasV=r=>r.v>=0;
  // aynı sınıfta, teslim saati sıkışık olan tur önce çıkar
  const slack=r=>{ let t=0,m=99; r.stops.forEach((k,j)=>{ t+=r.legsH[j]; const p=g.pts[k]; if(p.deadline!=null) m=Math.min(m,p.deadline-t); t+=svcH[k]; }); return m; };
  g.routes.forEach(r=>{ if(r.second && !r.manualV){ r.v=-1; r.driver=''; } r.hasSecond=false; });
  // Firma kuralı: belirli günlerde belirli posta kodlarına giden tur ilk çıkar
  const fo=(RL.firstOutPk||[]).map(x=>({wd:x.weekday,re:new RegExp(x.pk)}));
  const wd=$('date').value? new Date($('date').value+'T12:00:00').getDay() : -1;
  // Uzak turlar (depodan kuş uçuşu 180 km'den uzak durak) her gün önce çıkar (planlamacı listesi 12.11.2026: GÜNEY EXPRESS ilk)
  const far=r=> r.stops.some(k=>Core.hav(g.pts[0],g.pts[k])>180);
  const prio=r=> fo.some(x=>(x.wd==null||x.wd===wd) && r.stops.some(k=>x.re.test(String(g.pts[k].pk).trim()))) ? 2 : far(r) ? 1 : 0;
  g.routes.sort((a,b)=>(hasV(b)-hasV(a))||(prio(b)-prio(a))||(isBig(b)-isBig(a))||(slack(a)-slack(b))||(b.h-a.h));
  let t=base; const vUsed=new Map(), again=[];
  g.routes.forEach(r=>{ r.second=null; if(r.v<0) return; if(vUsed.has(r.v)){ again.push(r); return; } vUsed.set(r.v,r); r.big=isBig(r); r.slot=t; const f0=g.pts[r.stops[0]], o0=Math.max(openH, (f0&&f0.open!=null)? (f0.openSoft? Math.max(f0.open-Core.TW_TOL, f0.openHard!=null?f0.openHard:-1) : f0.open) : 0); r.dep=Math.max(t, o0-(r.legsH[0]||0)); const e=routeTimes(r,svcH,openH,g.pts); r.h=e.back-r.dep; t=r.slot+(r.big?gB:gS); });
  // elle aynı araç iki tura verildiyse: ikincisi, o aracın dönüşünden sonra 2. sefer
  again.forEach(r=>{ const x=vUsed.get(r.v); r.big=isBig(r); r.dep=routeTimes(x,svcH,openH,g.pts).back+gS; r.second=x; x.hasSecond=true; r.h=routeTimes(r,svcH,openH,g.pts).back-r.dep; vUsed.set(r.v,r); });
  // Araç/şoför kalmayan kısa turlar: erken dönen aracın 2. seferi olur (şoför günü en fazla 10 saat)
  const DAY=10;
  g.routes.filter(r=>r.v<0).sort((a,b)=>a.h-b.h).forEach(r=>{
    let best=null;
    g.routes.forEach(x=>{ if(x.v<0 || x.second || x.hasSecond || g.veh[x.v].cap<r.kg) return;
      const back=routeTimes(x,svcH,openH,g.pts).back, dep=back+gS, e2=routeTimes({...r,dep},svcH,openH,g.pts);
      if(e2.back-x.dep>DAY) return; if(!best||e2.back<best.end) best={x,dep,end:e2.back}; });
    if(best){ r.v=best.x.v; r.driver=best.x.driver; r.dep=best.dep; r.second=best.x; best.x.hasSecond=true; r.h=routeTimes(r,svcH,openH,g.pts).back-r.dep; }
    else { r.dep=t; r.h=routeTimes(r,svcH,openH,g.pts).back-r.dep; }
  });
  g.routes.sort((a,b)=>(b.v>=0)-(a.v>=0)||a.dep-b.dep);
}
/* ---------- çıktı ---------- */
function hhmm(startStr, addH){ const [h,m]=(startStr||'05:00').split(':').map(Number); let t=Math.round(h*60+m+addH*60); const day=Math.floor(t/1440); t%=1440; return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}${day?' (+'+day+')':''}`; }
const durStr=h=>f_('{0} sa {1} dk', Math.floor(h), String(Math.round((h%1)*60)).padStart(2,'0'));
function etas(r){ return routeTimes(r,r.g.svc,plan.openH); }
const fc=h=>{ const d=Math.floor(h/24); return clock(h-24*d)+(d?' (+'+d+')':''); };
/* düzeltilmiş konumlu müşteri Google Maps rotasına koordinatla girer (ERP adresi yanlış yere götürmesin) */
const fixAddr=p=>p.fix && p.fix.src==='adresse'? {...p, street:p.fix.street||p.street, pk:p.fix.pk||p.pk, city:p.fix.city||p.city} : p;
function gaddr(p){ if(p.geo==='manuel' && p.lat!=null) return `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`; const c=Core.COUNTRY_NAME[p.cc]||p.country; return p.street? `${p.street}, ${p.pk} ${p.city}, ${c}` : `${p.name}, ${p.pk} ${p.city}, ${c}`; }
function mapsLinks(r){
  const dep=r.g.depot.addr; const seq=[dep,...r.stops.map(k=>gaddr(r.g.pts[k])),dep]; const links=[];
  for(let i=0;i<seq.length-1;i+=10){ const part=seq.slice(i,Math.min(i+11,seq.length)); const wp=part.slice(1,-1);
    links.push('https://www.google.com/maps/dir/?api=1&travelmode=driving&origin='+encodeURIComponent(part[0])+'&destination='+encodeURIComponent(part[part.length-1])+(wp.length?'&waypoints='+encodeURIComponent(wp.join('|')):'')); }
  return links;
}
const vehOf=r=> r.v>=0? r.g.veh[r.v] : null;
function driverText(r){
  const v=vehOf(r), e=etas(r), d=plan.date? plan.date.split('-').reverse().join('.') : '';
  const NA=t_('ATANMADI');
  let t=f_('TUR {0} — {1} deposu — {2}', r.label+(r.name?' ('+r.name+')':''), r.g.depot.key, d)+'\n'+f_('Araç: {0} · Şoför: {1}', v?v.plate:NA, r.driver||NA)+(r.second?' · '+f_('2. SEFER (Tur {0} dönüşünden sonra)', r.second.label):'')+'\n'+f_('Çıkış: {0} {1} depo', fc(e.dep), r.g.depot.key)+'\n';
  const hedef=kg=>kg<=150?8:kg<=600?12:kg<=1500?20:25; // şoför hedef boşaltma süresi (dk)
  r.stops.forEach((k,j)=>{ const p=r.g.pts[k]; t+=`${j+1}) ~${fc(e.arr[j])}  [${f_('hedef {0} dk', hedef(p.kg))}]  ${p.name} — ${fixAddr(p).pk} ${fixAddr(p).city}${p.cc!=='de'?' ('+p.cc.toUpperCase()+')':''} — ${fmt(p.kg,1)} kg — ${f_('Belge: {0}', p.belge.join(', '))}${p.notes.length?'\n   '+f_('NOT: {0}', p.notes.join(' / ')):''}\n`; });
  t+=f_('Dönüş: ~{0} · {1} km · {2} kg', fc(e.back), fmt(r.km), fmt(r.kg))+'\n'+f_('Rota: {0}', mapsLinks(r).join('\n'))+'\n';
  return t;
}
/* şoför listesi: yazdırılabilir sayfa (tarayıcının yazdır penceresinden PDF de kaydedilir) */
/* şoför listesi (A4 yatay): tek tur ya da tüm turlar, her tur ayrı sayfada */
function tourSheet(r){
  const v=vehOf(r), e=etas(r), d=plan.date? plan.date.split('-').reverse().join('.') : '', NA=t_('ATANMADI');
  const rows=r.stops.map((k,j)=>{ const p=r.g.pts[k];
    return `<tr><td>${j+1}</td><td>${esc(fc(e.arr[j]))}${p.deadline!=null?`<br><small>${esc(f_('en geç {0}',clock(p.deadline)))}</small>`:''}</td><td><b>${esc(p.name)}</b>${p.cust?` <small>${esc(p.cust)}</small>`:''}</td><td>${esc((a=>[a.street,`${a.pk} ${a.city}`].filter(Boolean).join(', '))(fixAddr(p)))}${p.cc!=='de'?' ('+esc(p.cc.toUpperCase())+')':''}</td><td class="n">${esc(fmt(p.kg,1))}</td><td>${esc(p.belge.join(', '))}</td><td>${esc(p.notes.join(' / '))}</td><td class="ok"></td></tr>`; }).join('');
  const H=[t_('Sıra'),t_('Varış'),t_('Müşteri'),t_('Adres'),'kg',t_('Belge'),t_('Not'),'✓'];
  return `<section><h1>${esc(tourTitle(r))} · ${esc(d)}</h1><p>${esc(f_('Araç: {0} · Şoför: {1}', v?v.plate:NA, r.driver||NA))} · ${esc(f_('Çıkış: {0} {1} depo', fc(e.dep), r.g.depot.key))} · ${esc(f_('Dönüş: ~{0} · {1} km · {2} kg', fc(e.back), fmt(r.km), fmt(r.kg)))}</p>
${routeProblem(r)?`<p class="warn">${esc(f_('Dikkat: {0}', routeProblem(r)))}</p>`:''}<table><thead><tr>${H.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></section>`;
}
function printTours(rs){
  if(!rs.length) return;
  const d=plan.date? plan.date.split('-').reverse().join('.') : '';
  const title=rs.length===1? `${tourTitle(rs[0])} · ${d}` : `${t_('Şoför listeleri')} · ${d}`;
  const html=`<!doctype html><html lang="${document.documentElement.lang}"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font:12px/1.4 "IBM Plex Sans",Arial,sans-serif;color:#111;margin:16mm 12mm}h1{font-size:18px;margin:0 0 4px}p{margin:0 0 10px}p.warn{color:#b3361f;font-weight:600}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:5px 6px;text-align:left;vertical-align:top}th{background:#eee}td.n{text-align:right;white-space:nowrap}td.ok{width:28px}small{color:#555}section+section{break-before:page;page-break-before:always}thead{display:table-header-group}tr{break-inside:avoid}@page{size:A4 landscape;margin:10mm}</style></head>
<body>${rs.map(tourSheet).join('')}</body></html>`;
  const w=window.open('','_blank'); if(!w){ status(t_('Yazdırma penceresi açılamadı. Tarayıcının açılır pencere engelini bu site için kapatın.'),null,'err'); return; }
  w.document.open(); w.document.write(html); w.document.close(); w.focus(); setTimeout(()=>{ try{ w.print(); }catch(e){} },300);
}
function printTour(r){ printTours([r]); }
/* "Rotaları hesapla" yalnız planlanacak sipariş varken (ya da yapıştırılmış ama henüz okunmamış tablo) */
function planReady(){ if(src!=='manual' && mapPending) return false; if(src!=='manual' && lastGrid && stops.length && !stops.some(s=>s.include)) return false; return stops.some(s=>s.include) || (src!=='manual' && (!!lastGrid || !!$('orderText').value.trim())) || (src==='manual' && manItems().length>0); }
/* turda kapasite / süre sorunu: üst durum çubuğu ve şoför listesi için */
function routeProblem(r){ const g=r.g, v=vehOf(r), cap=v?v.cap:0, limH=r.stops.some(k=>g.pts[k].far)? (plan.maxHFar||plan.maxH) : plan.maxH;
  const w=[]; if(!v) w.push(t_('araç yok')); else if(r.kg>cap+0.5) w.push(f_('{0} kg fazla', fmt(r.kg-cap)));
  if(!r.fixed && r.h>limH) w.push(f_('{0} saati aşıyor', fmt(limH,1))); return w.join(', '); }
function planProblems(){ return allRoutes().map(r=>({label:r.label, why:routeProblem(r)})).filter(x=>x.why); }
/* örnek veri çubuğu: plan çıktıktan sonra "Rotaları hesapla" demesin */
function demoHint(has){ const el=$('demoBar'); if(!el || el.hidden) return; const sp=el.querySelector('span'); if(!sp) return;
  sp.textContent= has? t_('Örnek verilerle çalışıyorsunuz (uydurma firma, Köln çevresi).') : t_('Örnek verilerle çalışıyorsunuz (uydurma firma, Köln çevresi). Siparişler hazır: "Rotaları hesapla"ya basın.'); }
/* ---------- günün planı: sayfa yenilenince elle düzeltmelerle birlikte geri gelir ---------- */
const PLAN_KEY='tp_day_plan', MAT_KEY='tp_day_mat', matSaved=new WeakSet();
let planSaveT=null;
function savePlan(){ clearTimeout(planSaveT); planSaveT=setTimeout(savePlanNow, 400); }
// sayfa kapanırken/yenilenirken bekleyen plan kaydı hemen yazılıp gönderilir (elle değişiklik kaybolmasın)
addEventListener('pagehide',()=>{ if(planSaveT){ clearTimeout(planSaveT); planSaveT=null; savePlanNow(); LS.flush(); } });
function savePlanNow(){ planSaveT=null; try{
  if(!plan || !allRoutes().length) return;
  const R=x=>typeof x==='number'? Math.round(x*1e4)/1e4 : x;
  const sp={v:2, date:plan.date, at:new Date().toISOString(), maxH:plan.maxH, maxHFar:plan.maxHFar, openH:plan.openH, depart:plan.depart,
    groups:plan.groups.map(g=>({ depot:{key:g.depot.key, addr:g.depot.addr, code:g.depot.code, plan:g.depot.plan}, dp:g.dp,
      pts:g.pts.map((p,i)=>i? {key:p.key, lat:p.lat, lng:p.lng, geo:p.geo, depo:p.depo, autoDepo:p.autoDepo, depoSrc:p.depoSrc, far:p.far, near:p.near} : null),
      veh:g.veh.map(v=>v.plate), svc:g.svc.map(R),
      htl:g.htl? {...g.htl, vehicle:g.htl.vehicle? g.htl.vehicle.plate : null} : null,
      routes:g.routes.map(r=>{ const o={}; for(const k in r){ if(k!=='g' && k!=='second') o[k]=r[k]; } o.second=r.second? g.routes.indexOf(r.second) : -1; return o; }) }))};
  // mesafe/süre matrisleri büyük ve elle düzeltmelerde değişmez: yalnız plan hesaplanınca ayrı anahtara yazılır
  if(!matSaved.has(plan)){ const R3=x=>Math.round(x*1e3)/1e3, mat={date:plan.date, groups:plan.groups.map(g=>({D:g.D.map(r=>r.map(R3)), T:g.T.map(r=>r.map(R3))}))};
    if(JSON.stringify(mat).length<4e6){ LS.set(MAT_KEY, mat); matSaved.add(plan); } else { LS.del(MAT_KEY); LS.del(PLAN_KEY); return; } }
  LS.set(PLAN_KEY, sp); archiveDay(); }catch(e){ console.warn('Plan kaydedilemedi', e); } }
/* ---------- gün arşivi: plan her kaydedildiğinde gün sunucuya yazılır (ayrıntı 90 gün, adressiz özet 2 yıl) ---------- */
let archT=null;
function archiveDay(){ clearTimeout(archT); archT=setTimeout(()=>{ try{
  if(IS_DEMO || !plan || !allRoutes().length) return;
  const day=plan.date||$('date').value; if(!/^\d{4}-\d{2}-\d{2}$/.test(day||'')) return;
  const cr=costRows(); let i=0; const tours=[];
  plan.groups.forEach(g=>g.routes.forEach(r=>{ const v=vehOf(r), c=cr[i++]||{};
    tours.push({depot:g.depot.key, tour:c.tur||r.label, plate:v?v.plate:'', cap:v?v.cap:0, stops:r.stops.length, kg:r.kg, km:r.km, hours:r.h, cost:c.tot||0}); }));
  const customers=stops.filter(s=>(s.kg||0)>0 || s.include).map(s=>({cust:String(s.cust||s.name||'').trim(), name:s.name||'', depot:s.depo||'', tour:(s.turs&&s.turs[0])||s.tur||'', kg:s.kg||0}));
  const T=tours.reduce((a,t)=>({kg:a.kg+t.kg, km:a.km+t.km, cost:a.cost+t.cost, stops:a.stops+t.stops}),{kg:0,km:0,cost:0,stops:0});
  const detail={v:1, date:day, at:new Date().toISOString(), sum:{tours:tours.length, ...T}, report:reportSheets(), plan:planSheets()};
  fetch('/api/gun/'+day,{method:'PUT',headers:{'Content-Type':'application/json','X-Requested-With':'app'},body:JSON.stringify({detail,tours,customers})})
    .then(r=>{ if(!r.ok) console.warn('Gün arşivlenemedi', r.status); }).catch(e=>console.warn('Gün arşivlenemedi', e));
}catch(e){ console.warn('Gün arşivlenemedi', e); } }, 2500); }
function restorePlan(){ try{
  const sp=LS.get(PLAN_KEY,null); if(!sp || sp.v!==2 || sp.date!==$('date').value || !stops.length) return false;
  const mat=LS.get(MAT_KEY,null); if(!mat || mat.date!==sp.date || !mat.groups || mat.groups.length!==sp.groups.length) return false;
  const byKey=new Map(stops.map(s=>[s.key,s])), groups=[];
  for(let gi=0; gi<sp.groups.length; gi++){ const sg=sp.groups[gi], mg=mat.groups[gi];
    const pts=[sg.dp]; for(let i=1;i<sg.pts.length;i++){ const q=sg.pts[i], s=q && byKey.get(q.key); if(!s || (q.geo==='manuel') !== (s.geo==='manuel') || (s.geo==='manuel' && (s.lat!==q.lat || s.lng!==q.lng))) return false; if(s.geo==='manuel') Object.assign(s,{depo:q.depo, autoDepo:q.autoDepo, depoSrc:q.depoSrc, far:q.far}); else Object.assign(s,q); pts.push(s); }  // kayıtlı konum düzeltmesi her zaman kazanır; değiştiyse plan yeniden hesaplanır
    const veh=sg.veh.map(pl=>fleet.find(v=>N(v.plate)===N(pl))); if(veh.some(v=>!v)) return false;
    const d=depotByKey(sg.depot.key), grp={depot:d? d : sg.depot, dp:sg.dp, pts, veh, svc:sg.svc, D:mg.D, T:mg.T, routes:[],
      htl:sg.htl? {...sg.htl, vehicle:sg.htl.vehicle? fleet.find(v=>N(v.plate)===N(sg.htl.vehicle))||null : null} : null};
    grp.routes=sg.routes.map(o=>({...o, g:grp})); grp.routes.forEach((r,i)=>{ const k=sg.routes[i].second; r.second=k>=0? grp.routes[k] : null; });
    groups.push(grp); }
  plan={groups, maxH:sp.maxH, maxHFar:sp.maxHFar, openH:sp.openH, date:sp.date, depart:sp.depart}; matSaved.add(plan);
  renderStops(); renderPlan();
  const tm=sp.at? new Date(sp.at).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}) : '';
  status(f_('{0} tarihli plan geri yüklendi (son değişiklik {1}).', sp.date.split('-').reverse().join('.'), tm), null, 'ok');
  return true; }catch(e){ console.warn('Plan geri yüklenemedi', e); plan=null; return false; } }
function copy(txt,btn){ const done=()=>{const o=btn.textContent;btn.textContent='Kopyalandı';setTimeout(()=>btn.textContent=o,1500)}; const fb=()=>{const ta=document.createElement('textarea');ta.value=txt;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');done()}catch(e){}ta.remove()}; try{navigator.clipboard.writeText(txt).then(done,fb)}catch(e){fb()} }
const allRoutes=()=>plan? plan.groups.flatMap(g=>g.routes) : [];

/* ---------- elle düzenleme (kullanıcı 15.11.2026): araç, şoför, durak taşıma; "Sıralamaları yap" ---------- */
function legsM(g,r){ const raw=[]; r.legsKm=[]; for(let j=0;j<=r.stops.length;j++){ const a=j? r.stops[j-1]:0, b=j<r.stops.length? r.stops[j]:0; raw.push(g.T[a][b]); r.legsKm.push(g.D[a][b]); }
  r.km=r.legsKm.reduce((x,y)=>x+y,0); finLegs(g,r,raw); }
function finLegs(g,r,raw){ r.legsRaw=raw; r.kg=r.stops.reduce((x,k)=>x+g.pts[k].kg,0); const v=rVeh(g,r), f=vTF(v), sd=vSD(v);
  r.legsH=raw.map((h,j)=>h*f+(j? sd:0)); r.h=r.legsH.reduce((x,y)=>x+y,0)+r.stops.reduce((x,k)=>x+g.svc[k],0); }
function dpCounts(){ const n=[0,0,0,0]; fleet.forEach(v=>{ if(v.cap>0) n[vCls(+v.cap)]++; }); n.forEach((x,i)=>{ const e=$('dpN'+i); if(e) e.textContent=x; }); }
function keepVehicles(g){ g.routes.forEach(r=>{ if(r.second) r.manualV=true; }); }
function manualChange(g, dirty){
  const nBefore=tourLines().length;
  dirty.forEach(r=>{ r.geom=null; });
  for(let i=g.routes.length-1;i>=0;i--) if(!g.routes[i].stops.length) g.routes.splice(i,1);
  g.routes.forEach(r=>{ if(dirty.includes(r)) legsM(g,r); });
  keepVehicles(g); schedule(g, g.svc);
  if(tourLines().length!==nBefore) plan.edits={};
  plan.manual=true; renderPlan();
  status('Elle değişiklik uygulandı. Taşınan durak bırakıldığı sırada duruyor; en iyi sıra için "Sıralamaları yap"a basın.',null,'ok');
}
/* Sıra kilidi (kullanıcı 9.12.2026): kilitli durak "Sıralamaları yap"ta yerinde kalır. Yeniden planlayınca kilitler kalkar. */
function lockBtn(b, g, r, k){ const on=(r.lock||[]).includes(k);
  b.textContent=on? '🔒' : '🔓'; b.title=on? t_('Sıra sabit: "Sıralamaları yap" bu durağı yerinde bırakır. Kaldırmak için tıklayın.') : t_('Sırayı sabitle'); b.setAttribute('aria-pressed', on?'true':'false');
  b.onclick=e=>{ e.stopPropagation(); r.lock=on? (r.lock||[]).filter(x=>x!==k) : [...(r.lock||[]),k]; renderPlan(); }; }
/* Yanlış siparişi plandan çıkarma (geri alınabilir); sipariş listesinde işaretsiz ve "Plandan çıkarıldı" kalır, gün boyunca hatırlanır */
const RM_KEY='tp_removed';
function removedKeys(){ const x=LS.get(RM_KEY,null); return new Set(x && x.date===$('date').value? x.keys : []); }
function saveRemoved(){ LS.set(RM_KEY,{date:$('date').value, keys:stops.filter(s=>s.removed).map(s=>s.key)}); }
function removeStop(g, r, k){
  const idx=r.stops.indexOf(k); if(idx<0) return; const ri=g.routes.indexOf(r), wasLock=(r.lock||[]).includes(k), p=g.pts[k];
  const keys=new Set((p.members||[p]).map(x=>x.key)), ss=stops.filter(s=>keys.has(s.key));
  r.stops.splice(idx,1); r.lock=(r.lock||[]).filter(x=>x!==k); ss.forEach(s=>{ s.removed=true; s.include=false; }); saveRemoved();
  manualChange(g,[r]); renderStops();
  status(f_('{0} plandan çıkarıldı.', p.name), null, 'ok');
  const u=document.createElement('button'); u.type='button'; u.className='btn sm'; u.style.marginLeft='8px'; u.textContent=t_('Geri al');
  u.onclick=()=>{ if(!g.routes.includes(r)) g.routes.splice(Math.min(ri,g.routes.length),0,r); r.stops.splice(Math.min(idx,r.stops.length),0,k); if(wasLock) r.lock=[...(r.lock||[]),k];
    ss.forEach(s=>{ s.removed=false; s.include=true; }); saveRemoved(); manualChange(g,[r]); renderStops(); status(f_('{0} plana geri alındı.', p.name), null, 'ok'); };
  $('statusText').appendChild(u); }
function moveStops(g, from, ks, to, beforeK, lockIt){
  if(to===from && ks.includes(beforeK)) return;
  if(to==='new'){ const code=g.depot.code||g.depot.key.slice(0,2); const nums=g.routes.map(x=>parseInt(String(x.label).replace(/^\D+/,''))||0);
    to={stops:[], v:-1, driver:'', name:'', g, color:COLORS[allRoutes().length%COLORS.length], label:code+(Math.max(0,...nums)+1), legsH:[0], legsKm:[0], km:0, kg:0, h:0}; g.routes.push(to); }
  from.stops=from.stops.filter(x=>!ks.includes(x));
  let pos=beforeK!=null? to.stops.indexOf(beforeK) : -1; if(pos<0) pos=to.stops.length;
  to.stops.splice(pos,0,...ks);
  // sürükleyip bırakılan durak yerinde kilitlenir ("Sıralamaları yap" onu değiştirmez); başka tura giden durağın eski kilidi kalkar
  if(from!==to) from.lock=(from.lock||[]).filter(x=>!ks.includes(x));
  if(lockIt) to.lock=[...new Set((to.lock||[]).concat(ks))]; else if(from!==to) to.lock=(to.lock||[]).filter(x=>!ks.includes(x));
  manualChange(g, from===to? [from] : [from,to]);
}
function vehControls(box, g, r){
  box.innerHTML=''; const av=availSet();
  const vs=document.createElement('select'); vs.title='Araç';
  vs.innerHTML='<option value="-1">— araç yok —</option>'+g.veh.map((x,i)=>`<option value="${i}">${esc(x.plate)} (${fmt(x.cap)} kg)</option>`).join('');
  vs.value=String(r.v);
  const names=[...new Set(g.veh.flatMap(x=>x.drivers||[]).concat(r.driver?[r.driver]:[]))];
  const ds=document.createElement('select'); ds.title='Şoför';
  const v=r.v>=0? g.veh[r.v] : null;
  ds.innerHTML='<option value="">— şoför yok —</option>'+names.map(d=>{ const ok=!v||(v.drivers||[]).some(x=>N(x)===N(d)); return `<option value="${esc(d)}">${esc(d)}${av.has(N(d))?'':' ('+esc(t_('bugün yok'))+')'}${ok?'':' ('+esc(t_('bu araçta yetkisiz'))+')'}</option>`; }).join('');
  ds.value=r.driver||'';
  vs.onchange=()=>{ r.v=+vs.value; r.manualV=true;
    if(r.v>=0){ const vv=g.veh[r.v]; const host=g.routes.find(x=>x!==r && x.v===r.v);
      if(host){ r.driver=host.driver; }
      else if(!(vv.drivers||[]).some(x=>N(x)===N(r.driver))){ const used=new Set(g.routes.filter(x=>x!==r).map(x=>N(x.driver||''))); r.driver=(vv.drivers||[]).find(x=>av.has(N(x)) && !used.has(N(x)))||''; } }
    else r.driver='';
    if(r.legsRaw && r.legsRaw.length===r.stops.length+1) finLegs(g,r,r.legsRaw); else legsM(g,r);
    manualChange(g,[]); };
  ds.onchange=()=>{ r.driver=ds.value; g.routes.forEach(x=>{ if(x.second===r || r.second===x) x.driver=ds.value; }); manualChange(g,[]); };
  box.append(vs,' · ',ds);
  if(r.second){ const sp=document.createElement('span'); sp.className='hint'; sp.textContent=` · 2. sefer (Tur ${r.second.label} dönüşünden sonra)`; box.append(sp); }
  if(!v){ const sp=document.createElement('span'); sp.style.color='var(--danger)'; sp.textContent=' Araç / şoför atanmadı'; box.append(sp); }
}
function moveSelect(sel, g, r, k){
  sel.innerHTML='<option value="">Taşı…</option>'+g.routes.filter(x=>x!==r).map(x=>`<option value="${esc(x.label)}">${esc(tourTitle(x))}</option>`).join('')+'<option value="__new">Yeni tur</option><option value="__del">Plandan çıkar</option>';
  sel.onchange=()=>{ const t=sel.value; if(!t) return; if(t==='__del') return removeStop(g, r, k); moveStops(g, r, [k], t==='__new'?'new':g.routes.find(x=>x.label===t), null); };
}
let dragSrc=null;
function dragRow(tr, g, r, k){
  tr.addEventListener('dragstart',e=>{ dragSrc={g,r,k}; tr.classList.add('dragging'); try{ e.dataTransfer.setData('text/plain',String(k)); e.dataTransfer.effectAllowed='move'; }catch(x){} });
  tr.addEventListener('dragend',()=>{ tr.classList.remove('dragging'); dragSrc=null; document.querySelectorAll('.drop,.dropbefore').forEach(x=>x.classList.remove('drop','dropbefore')); });
}
function dropTour(el, g, r){
  el.addEventListener('dragover',e=>{ if(!dragSrc || dragSrc.g!==g) return; e.preventDefault(); el.classList.add('drop');
    el.querySelectorAll('.dropbefore').forEach(x=>x.classList.remove('dropbefore')); const row=e.target.closest&&e.target.closest('tr[data-k]'); if(row) row.classList.add('dropbefore'); });
  el.addEventListener('dragleave',e=>{ if(!el.contains(e.relatedTarget)){ el.classList.remove('drop'); el.querySelectorAll('.dropbefore').forEach(x=>x.classList.remove('dropbefore')); } });
  el.addEventListener('drop',e=>{ if(!dragSrc || dragSrc.g!==g) return; e.preventDefault(); const row=e.target.closest&&e.target.closest('tr[data-k]');
    const src=dragSrc; dragSrc=null; moveStops(g, src.r, [src.k], r, row? +row.dataset.k : null, true); });
}
$('seqBtn').onclick=async()=>{
  if(!plan || busy || expiredStop()) return; busy=true; $('seqBtn').disabled=true; $('planBtn').disabled=true;
  try{
    plan.groups.forEach(g=>{ for(let pass=0;pass<2;pass++){ Core.resequence({routes:g.routes,pts:g.pts,T:g.T,D:g.D,svcH:g.svc,openH:plan.openH,veh:vehX(g.veh)}); g.routes.forEach(r=>legsM(g,r)); keepVehicles(g); schedule(g,g.svc); } });
    const R=allRoutes(); let i=0;
    for(const r of R){ const g=r.g; status(`Yol çizgileri güncelleniyor ${++i}/${R.length}`, i/R.length*100);
      try{ const rt=await osrmRoute([g.dp,...r.stops.map(k=>g.pts[k]),g.dp]); r.geom=rt.geometry.coordinates.map(c=>[c[1],c[0]]); r.legsKm=rt.legs.map(l=>l.distance/1000); r.km=rt.distance/1000; finLegs(g,r,rt.legs.map(l=>l.duration/3600)); }catch(e){ if(e.expired) throw e; r.geom=null; } }
    plan.groups.forEach(g=>{ keepVehicles(g); schedule(g,g.svc); });
    renderPlan(); status('Sıralamalar yapıldı. Turların içeriği, araçları ve şoförleri değişmedi.',null,'ok');
  }catch(e){ status(e.message,null,'err'); }
  finally{ busy=false; $('planBtn').disabled=!planReady(); $('seqBtn').disabled=!allRoutes().length; }
};

function renderPlan(){
  try{ renderReport(); }catch(e){}
  const wrap=$('tours'), R=allRoutes(), has=R.length>0;
  $('xlsxBtn').disabled=!has; $('copyAllBtn').disabled=!has; $('printAllBtn').disabled=!has; $('seqBtn').disabled=!has; $('seqBtn').hidden=!has; $('summary').hidden=!has;
  if(!busy) $('planBtn').disabled=!planReady();
  try{ demoHint(has); }catch(e){}
  if(has) savePlan();
  try{ drawMap(); }catch(e){ console.warn('Harita çizilemedi', e); }   // harita sorunu planı ve tur föylerini durdurmamalı
  if(!has){ wrap.innerHTML=`<div class="empty">${stops.length? 'Siparişler okundu. Turları ve rotaları oluşturmak için <b>Rotaları hesapla</b>\'ya basın.' : 'Önce günün siparişlerini yapıştırın.'}</div>`; return; }
  const tk=R.reduce((s,r)=>s+r.km,0), tkg=R.reduce((s,r)=>s+r.kg,0);
  $('summary').innerHTML=`<div><span class="label">Tur</span><b>${R.length}</b></div><div><span class="label">Toplam yol</span><b>${fmt(tk)} km</b></div><div><span class="label">Toplam yük</span><b>${fmt(tkg)} kg</b></div>`+
    plan.groups.map(g=>`<div><span class="label">${esc(g.depot.key)}</span><b>${g.routes.length} tur</b></div>`).join('');
  wrap.innerHTML='';
  plan.groups.forEach(g=>{
    const h=document.createElement('div'); h.className='depot-head';
    const gk=g.routes.reduce((s,r)=>s+r.kg,0), gkm=g.routes.reduce((s,r)=>s+r.km,0);
    h.innerHTML=`<h2></h2><span class="hint mono">${g.routes.length} tur · ${fmt(gkm)} km · ${fmt(gk)} kg</span>`; h.querySelector('h2').textContent=g.depot.key+' deposu';
    wrap.appendChild(h);
    g.routes.forEach(r=>{
      const v=vehOf(r), c=r.color, e=etas(r), cap=v?v.cap:0, over=v && r.kg>cap+0.5, near=false, limH=r.stops.some(k=>g.pts[k].far)? (plan.maxHFar||plan.maxH) : plan.maxH, late=!r.fixed && r.h>limH;
      const el=document.createElement('article'); el.className='tour'; el.style.setProperty('--c',c); el.id='tour-'+plan.groups.indexOf(g)+'-'+g.routes.indexOf(r);
      const tnm=tourExtra(r);
      el.innerHTML=`<div class="tour-head"><h3>Tur ${esc(r.label)}${tnm?' · '+esc(tnm):''}${r.fixed?' <span class="tag">sabit</span>':''}</h3><span class="veh"></span></div>
      <div class="stats"><div><span class="label">Yük</span><b style="${over?'color:var(--danger)':''}">${fmt(r.kg)} / ${v?fmt(cap):'–'} kg</b></div><div><span class="label">Yol</span><b>${fmt(r.km)} km</b></div><div><span class="label">Süre</span><b style="${late?'color:var(--danger)':''}">${durStr(r.h)}</b></div><div><span class="label">Çıkış → dönüş</span><b>${fc(e.dep)} → ${fc(e.back)}</b></div></div>
      <div class="bar${over?' over':''}"><i style="width:${v?Math.min(100,r.kg/cap*100):0}%"></i></div>
      <div style="overflow-x:auto"><table class="${r.stops.some(k=>String(g.pts[k].tur||'').trim())?'':'no-erp'}"><thead><tr><th>#</th><th>Varış</th><th>Müşteri</th><th>PK / Şehir</th><th>CRM Tur</th><th class="num">kg</th><th>Belge</th><th title="Durağı başka tura taşı (ya da satırı sürükleyip başka turun üzerine bırakın)">Taşı</th></tr></thead><tbody></tbody></table></div>
      <div class="actions"></div>`;
      vehControls(el.querySelector('.veh'), g, r);
      const tb=el.querySelector('tbody');
      r.stops.forEach((k,j)=>{ const p=g.pts[k]; const tr=document.createElement('tr');
        const arrClock=e.arr[j], isLate=Core.twMiss(p,arrClock)>0;
        tr.draggable=true; tr.dataset.k=k;
        tr.innerHTML=`<td class="seq" title="Sürükleyip başka tura ya da bu turda başka sıraya bırakın">⠿ ${j+1} <button type="button" class="lk${(r.lock||[]).includes(k)?' on':''}"></button></td><td class="mono" style="${isLate?'color:var(--danger);font-weight:600':''}">${fc(e.arr[j])}${p.open!=null && p.open===p.deadline?`<div class="hint">${clock(p.open)} civarı</div>`:`${p.deadline!=null?`<div class="hint">en geç ${clock(p.deadline)}</div>`:''}${p.open!=null?`<div class="hint">açılış ${clock(p.open)}</div>`:''}`}</td><td><div class="nm"></div><div class="note"></div></td><td class="loc"></td><td class="hint tr"></td><td class="num">${fmt(p.kg,1)}</td><td class="mono hint">${esc(p.belge.join(', '))}</td><td><select class="mv"></select></td>`;
        moveSelect(tr.querySelector('.mv'), g, r, k); dragRow(tr, g, r, k); lockBtn(tr.querySelector('.lk'), g, r, k);
        tr.querySelector('.nm').textContent=p.name; tr.querySelector('.nm').setAttribute('data-noi18n',''); tr.querySelector('.loc').setAttribute('data-noi18n',''); { const nt=tr.querySelector('.note'); nt.textContent=p.notes.join(' / '); nt.setAttribute('data-noi18n',''); const ni=(p.noteInfo||[]).filter(x=>!isTimeInfo(x)); if(ni.length){ const i=document.createElement('span'); i.textContent=' → '+ni.map(t_).join(', '); nt.after(i); } }
        { const c=tr.querySelector('.tr'); c.textContent=''; const a=document.createElement('span'); a.textContent=p.tur; a.setAttribute('data-noi18n',''); c.appendChild(a); const sl=SRC_LABEL[p.autoDepo?'auto':p.depoSrc]; if(sl){ const b=document.createElement('span'); b.className='dsrc'+(p.depoSrc==='kunde'?' fix':''); b.textContent=' '+t_(sl); c.appendChild(b); } }
        tr.querySelector('.loc').textContent=`${p.pk} ${p.city}${p.cc!=='de'?' ('+p.cc.toUpperCase()+')':''}`; tb.appendChild(tr); });
      const act=el.querySelector('.actions');
      mapsLinks(r).forEach((u,k,arr)=>{ const a=document.createElement('a'); a.className='btn'; a.href=u; a.target='_blank'; a.rel='noopener'; a.textContent=arr.length>1?`Google Maps ${k+1}. kısım`:'Google Maps\'te aç'; act.appendChild(a); });
      const cp=document.createElement('button'); cp.type='button'; cp.textContent='Şoför için kopyala'; cp.onclick=()=>copy(driverText(r),cp); act.appendChild(cp);
      const pr=document.createElement('button'); pr.type='button'; pr.textContent='Şoför listesini yazdır'; pr.onclick=()=>printTour(r); act.appendChild(pr);
      const lateStops=r.stops.map((k,j)=>[g.pts[k],e.arr[j]]).filter(([p,a])=>Core.twMiss(p,a)>0).map(([p,a])=>p.name+' ('+f_('{0} isteniyor, varış {1}',(p.open!=null&&p.open===p.deadline)?clock(p.open):(p.open!=null?clock(p.open)+'–':'')+clock(p.deadline),fc(a))+')');
      const notes=[]; if(lateStops.length) notes.push(`Teslim saati kaçıyor: ${lateStops.join(', ')}. Bu turu daha erken çıkacak bir araca verin ya da ilk çıkış saatini öne alın.`); if(near){ const m=document.createElement('div'); m.className='hint'; m.textContent=`Kapasite sınırında: +${fmt(r.kg-cap)} kg (%5 tolerans içinde).`; el.insertBefore(m,el.querySelector('.actions')); }
      const dup=r.driver? g.routes.find(x=>x!==r && x.driver && N(x.driver)===N(r.driver) && x.second!==r && r.second!==x && !(x.v===r.v && x.v>=0)) : null;
      if(dup) notes.push(`${r.driver} aynı saatlerde Tur ${dup.label} için de seçili.`);
      if(r.second){ const day=e.back-etas(r.second).dep; if(day>10) notes.push(`2. sefer: şoförün günü ${durStr(day)} oluyor (10 saati aşıyor).`); }
      if(v && r.driver && !(v.drivers||[]).some(x=>N(x)===N(r.driver))) notes.push(`${r.driver}, araç listesinde ${v.plate} için yetkili görünmüyor.`);
      if(over) notes.push(`Kapasite ${fmt(r.kg-cap)} kg aşılıyor.`); if(late) notes.push(`Tur süresi ${limH} saati aşıyor${limH>plan.maxH?' (uzak tur sınırı)':''}.`); if(!v) notes.push(`${g.depot.key} deposunda bu tur için boş araç veya uygun şoför kalmadı.`);
      if(notes.length){ const m=document.createElement('div'); m.className='msg err'; m.textContent=notes.join(' '); el.insertBefore(m,act); }
      dropTour(el, g, r);
      wrap.appendChild(el);
    });
    const freeV=g.veh.filter((v,i)=>!g.routes.some(r=>r.v===i));
    if(freeV.length){ const m=document.createElement('div'); m.className='hint'; const usedDr=new Set(g.routes.map(r=>N(r.driver||''))); const freeD=[...availSet()].filter(k=>!usedDr.has(k) && g.veh.some(v=>(v.drivers||[]).some(x=>N(x)===k))).map(k=>allDrivers().find(d=>N(d.name)===k).name);
      m.textContent=f_('{0}: boş kalan araçlar {1}',g.depot.key,freeV.map(v=>v.plate).join(', '))+(freeD.length?f_(' · boşta şoförler {0}',freeD.join(', ')):''); wrap.appendChild(m); }
  });
}

// Emin olunamayan konum: ev numarası yok, posta kodu ya da şehir merkezi
const geoFlag=p=>(p.members||[p]).some(x=>['sokak','şüpheli','PK','şehir'].includes(x.geo));
// İğneler sürüklenmez (kullanıcı 10.12.2026): konum yalnız durak listesindeki "Adresi düzelt" ile değişir
function pinDrag(mk, members){ members.forEach(x=>pinByKey.set(x.key,mk)); return mk; }
/* teslim saati notu tur kartında saat sütununda zaten görünüyor; not satırında tekrar yazılmaz */
const isTimeInfo=x=>/ arası$| civarı$|'dan sonra$|^en geç /.test(String(x));
/* durak listesinden haritaya: konumu olan durağın iğnesine yakınlaş; konumu olmayan için haritaya tıklayarak yer seç */
let pinByKey=new Map();
function focusStop(s){
  if(!map) drawMap(); if(!map || s.lat==null) return;
  const mc=$('map'); mc.scrollIntoView({behavior:'smooth',block:'center'});
  map.setView([s.lat,s.lng],Math.max(map.getZoom(),16));
  const mk=pinByKey.get(s.key);
  if(mk){ mk.openTooltip(); const el=mk.getElement(); if(el){ el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); } }
  status(f_('{0}: konum yanlışsa durak listesinde "Adresi düzelt"e basın.', s.name), null, 'ok');
}
function drawMap(){
  if(typeof L==='undefined'){ $('map').innerHTML='<div class="empty" style="border:0">Harita yüklenemedi (internet bağlantısı gerekli).</div>'; return; }
  if(!map){ map=L.map('map',{scrollWheelZoom:true}).setView([51.0,8.5],6); map.attributionControl.setPrefix(false);
    // 20.11.2026: CARTO artık API anahtarı istiyor; OSM döşemeleri bilgisayardan açılan dosyayı engelliyor → Esri sokak haritası
    // Aşama 4: kendi Protomaps harita dosyamız (PMTILES_FILE); yoksa geliştirme için Esri
    if(SV.tiles && window.protomapsL) protomapsL.leafletLayer({url:SV.tiles, flavor:'light', lang:'de', attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, Protomaps'}).addTo(map);
    // harita dosyası yalnız kendi bölgemizi kapsar: dışına kaydırılamaz, kapsamın tamamını gösterecek kadar uzaklaşılabilir (gri alan görünmez)
    if(SV.tiles && Array.isArray(SV.tilesBbox)){ const [w,s_,e,n]=SV.tilesBbox, B=L.latLngBounds([s_,w],[n,e]);
      map.setMaxBounds(B.pad(0.02)); map.options.maxBoundsViscosity=1;
      const fit=()=>{ const z=map.getBoundsZoom(B,true); map.setMinZoom(Math.max(3,z)); if(map.getZoom()<map.getMinZoom()) map.setZoom(map.getMinZoom()); };
      fit(); map.on('resize',fit); $('map').classList.add('pm'); $('map').lmap=map; }
    else if(SV.strict) map.attributionControl.addAttribution('Harita dosyası yüklenmedi');
    else L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',{maxZoom:18,attribution:'Tiles &copy; Esri'}).addTo(map);
    layer=L.layerGroup().addTo(map); }
  layer.clearLayers(); pinByKey=new Map(); const b=[];
  if(plan && allRoutes().length){
    plan.groups.forEach(g=>{ const d=g.dp; b.push([d.lat,d.lng]);
      g.routes.forEach(r=>{ const c=r.color;
        const line=r.geom || [[d.lat,d.lng],...r.stops.map(k=>[g.pts[k].lat,g.pts[k].lng]),[d.lat,d.lng]];
        L.polyline(line,{color:c,weight:4,opacity:.85,dashArray:r.geom?null:'6 6'}).addTo(layer).bindTooltip(`Tur ${esc(r.label)}`);
        r.stops.forEach((k,j)=>{ const p=g.pts[k]; b.push([p.lat,p.lng]);
          pinDrag(L.marker([p.lat,p.lng],{icon:L.divIcon({className:'',html:`<div class="pin${geoFlag(p)?' warn':''}" style="background:${c}">${j+1}</div>`,iconSize:[22,22],iconAnchor:[11,11]})}), p.members||[p])
            .addTo(layer).bindTooltip(`Tur ${esc(r.label)} · ${j+1}. durak<br>${esc(p.name)}<br>${esc(p.pk+' '+p.city)} · ${fmt(p.kg,1)} kg`); });
      });
    });
  } else {
    stops.filter(s=>s.include && s.lat!=null).forEach(s=>{ b.push([s.lat,s.lng]);
      pinDrag(L.marker([s.lat,s.lng],{icon:L.divIcon({className:'',html:`<div class="pin dot${geoFlag(s)?' warn':''}"></div>`,iconSize:[14,14],iconAnchor:[7,7]})}),[s]).addTo(layer).bindTooltip(esc(s.name)); });
  }
  depots.filter(d=>d.pos).forEach(d=>{ b.push([d.pos.lat,d.pos.lng]);
    L.marker([d.pos.lat,d.pos.lng],{icon:L.divIcon({className:'',html:`<div class="pin depot-pin" style="${d.plan?'':'opacity:.45'}"></div>`,iconSize:[20,20],iconAnchor:[10,10]}),zIndexOffset:1000}).addTo(layer).bindTooltip(esc(d.key)+' depo'+(d.plan?'':' (planlanmıyor)')); });
  if(b.length>1) map.fitBounds(b,{padding:[30,30]}); else if(b.length) map.setView(b[0],10);
}


/* ---------- günlük rapor (eski planlama formatı) ---------- */
function tourName(r){ // CRM'de bu turda en çok geçen tur adı
  const cnt=new Map(); r.stops.forEach(k=>{ const p=r.g.pts[k]; const ts=(p.turs&&p.turs.length)?p.turs:[p.tur||'']; const w=ts.length===1? Math.max(1,(p.belge||[]).length) : 1; ts.forEach(t=>{ t=String(t||'').trim(); if(t) cnt.set(t,(cnt.get(t)||0)+w); }); });
  let best='',bn=-1; cnt.forEach((n,t)=>{ if(n>bn){ bn=n; best=t; } }); return String(best||r.name||'').toUpperCase() || f_('Tur {0}', r.label); }
/* ekranda: "Tur HA1 · MITTE"; ERP tur adı yoksa yalnız "Tur HA1" (genel TOUR/TUR adı tekrarlanmaz) */
function tourExtra(r){ const t=String(r.name||tourName(r)||'').trim(); return t && !/^(tour|tur)$/i.test(t) && !N(t).includes(N(r.label))? t : ''; }
function tourTitle(r){ const x=tourExtra(r); return f_('Tur {0}', r.label)+(x?' · '+x:''); }
const shortPlate=pl=>String(pl||'').replace(/^(K|MN)\s+(?=TN)/,'');
function dateLong(iso){ try{ return new Intl.DateTimeFormat('de-DE',{weekday:'short',day:'numeric',month:'long',year:'numeric'}).format(new Date(iso+'T12:00:00')); }catch(e){ return iso; } }
const halfHour=h=>clock(Math.round(h*2)/2).replace(':','.'); // planlama listesinde saatler yarım saate yuvarlanır
function tourLines(){
  if(!plan) return [];
  const out=[]; let no=0;
  const order=depots.map(d=>d.key);
  const gs=order.map(k=>plan.groups.find(g=>g.depot.key===k)).filter(Boolean).concat(plan.groups.filter(g=>!order.includes(g.depot.key)));
  let htlLine=null;
  gs.forEach(g=>{
    // aynı araç + şoför (2. sefer) tek satır; adlar ortak ilk kelimeyle (ör. SÜD) ya da + ile birleşir
    const lines=new Map();
    g.routes.slice().sort((a,b)=>(a.dep||0)-(b.dep||0)).forEach(r=>{ const v=vehOf(r); const key=v? v.plate+'|'+(r.driver||'') : 'x'+Math.random(); if(!lines.has(key)) lines.set(key,{v,driver:r.driver||'',dep:r.dep,names:[],kg:0,km:0}); const L=lines.get(key); const n=tourName(r); if(!L.names.includes(n)) L.names.push(n); L.kg+=r.kg||0; L.km+=r.km||0; });
    // depoda tek şoför varsa araçsız kalan turlar da onun satırına yazılır (ör. SÜD: tek şoför tüm SÜD turları)
    const LV=[...lines.values()], assigned=LV.filter(L=>L.v);
    if(assigned.length===1 && LV.length>1){ LV.filter(L=>!L.v).forEach(L=>{ L.names.forEach(n=>{ if(!assigned[0].names.includes(n)) assigned[0].names.push(n); }); assigned[0].kg+=L.kg; assigned[0].km+=L.km; lines.forEach((x,k)=>{ if(x===L) lines.delete(k); }); }); }
    [...lines.values()].sort((a,b)=>(!!b.v-!!a.v)).forEach(L=>{ const fw=L.names.map(n=>n.split(/\s+/)[0]); const name=L.names.length>1 && fw.every(w=>w===fw[0]) ? fw[0] : L.names.join('+');
      out.push({no:++no,name,driver:L.driver||'',plate:L.v?shortPlate(L.v.plate):'',time:L.dep!=null?halfHour(L.dep):'',cap:L.v?L.v.cap:'',kg:Math.round(L.kg),km:Math.round(L.km)}); });
    if(g.htl){ const h=g.htl;
      htlLine={no:'',name:h.name+(wscOn()&&!/wsc/i.test(h.name)?' +WSC+HTL':''),driver:String(h.driver||''),plate:h.vehicle?shortPlate(h.vehicle.plate):'',time:halfHour(h.time),cap:h.vehicle?h.vehicle.cap:'',kg:'',km:'',htl:true}; }
  });
  if(htlLine) out.push(htlLine); // HTL satırı en sona
  // planlamacının tabloda yaptığı düzeltmeler (ad, şoför, plaka, saat)
  const E=plan.edits||{}; out.forEach((L,i)=>{ const e=E[i]; if(!e) return; Object.assign(L,e); if(e.plate!=null){ const v=fleet.find(x=>N(shortPlate(x.plate))===N(e.plate)||N(x.plate)===N(e.plate)); if(v) L.cap=v.cap; } });
  return out;
}
function tourRows(){ if(!plan) return []; const d=dateLong(plan.date); return tourLines().map(L=>[L.htl?'':d,L.no,L.name,L.driver,L.plate,L.time]); }
/* ---------- Drive tablosu (özlük): Tarih, YIL, AY, HAFTA, GÜN, No, TUR ROTASI, TUR SÜRÜCÜ, PLAKA, SAAT, KAPASİTE, TONAJ, Top Km ---------- */
const DRIVE_HEAD=['Tarih','YIL','AY','HAFTA','GÜN','No','TUR ROTASI','TUR SÜRÜCÜ','PLAKA','SAAT','KAPASİTE','TONAJ','Top Km'];
function isoWeek(dt){ const d=new Date(Date.UTC(dt.getFullYear(),dt.getMonth(),dt.getDate())); const day=d.getUTCDay()||7; d.setUTCDate(d.getUTCDate()+4-day); const y0=new Date(Date.UTC(d.getUTCFullYear(),0,1)); return Math.ceil(((d-y0)/864e5+1)/7); }
function driveRows(){
  if(!plan) return [];
  const dt=new Date(plan.date+'T12:00:00'); const tr=plan.date.split('-').reverse().join('.');
  const gun=t_(['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'][dt.getDay()]);
  const LS=tourLines(); let n=LS.filter(L=>!L.htl).length; // HTL satırı da sıra no alır (özlük tablosundaki gibi)
  return LS.map(L=>[tr,dt.getFullYear(),dt.getMonth()+1,isoWeek(dt),gun,L.htl?(L.no!==''&&L.no!=null?L.no:++n):L.no,L.name,L.driver,L.plate,L.time,L.cap,L.kg,L.km]);
}
/* ---------- tur maliyetleri ---------- */
function costClass(cap){ return cap>=12000?4: cap>=6000?3: cap>=2800?2:1; }
function costRows(){
  if(!plan) return [];
  const diesel=+$('cDiesel').value||0, drv=+$('cDriver').value||0; const rows=[];
  plan.groups.forEach(g=>g.routes.forEach(r=>{ const v=vehOf(r); const c=costClass(v?v.cap:1000); const L=+$('cL'+c).value||0, W=+$('cW'+c).value||0;
    const veh=r.km*(L/100*diesel+W), dr=r.h*drv, tot=veh+dr;
    rows.push({tur:tourExtra(r)?`${r.label} ${tourExtra(r)}`:r.label, arac:v?shortPlate(v.plate):'-', sofor:r.driver||'', kg:r.kg, km:r.km, h:r.h, veh, dr, tot, perKg:r.kg>0? tot/r.kg : 0}); }));
  return rows;
}
function costTable(){
  const rs=costRows(); if(!rs.length) return null;
  const T={kg:0,km:0,h:0,veh:0,dr:0,tot:0}; rs.forEach(r=>{ for(const k in T) T[k]+=r[k]; });
  const head=['Tur','Araç','Şoför','kg','km','Süre (sa)','Yakıt+aşınma €','Şoför €','Toplam €','€/kg'];
  const body=rs.map(r=>[r.tur,r.arac,r.sofor,fmt(r.kg),fmt(r.km),fmt(r.h,1),fmt(r.veh),fmt(r.dr),fmt(r.tot),fmt(r.perKg,2)]);
  const total=['TOPLAM','','',fmt(T.kg),fmt(T.km),fmt(T.h,1),fmt(T.veh),fmt(T.dr),fmt(T.tot),fmt(T.kg?T.tot/T.kg:0,2)];
  return {head,body,total,raw:rs,T};
}
let kgWarned=false;
function kgRows(){
  const r=Core.kgReport(stops, FT.kgReport);   // firmaya özel rapor profilde; etiketleri firma verisidir
  if(!r){ if(FT.kgReport && !kgWarned){ kgWarned=true; status('Firma profilindeki özel kg raporu tanımı geçersiz; genel kg raporu gösteriliyor.',null,'warn'); } return kgRowsGeneric(); }
  const iso=$('date').value, d=iso? iso.split('-').reverse().join('.') : '';
  return r.map(([a,b])=>[d,a,Math.round(b)]);
}
function kgRowsGeneric(){
  const per=new Map(depots.map(d=>[d.key,0])); let top=0,selbst=0,sped=0,other=0;
  const planDep=new Map(); if(plan) plan.groups.forEach(g=>g.routes.forEach(r=>r.stops.forEach(k=>{ const p=g.pts[k]; (p.members||[p]).forEach(m=>planDep.set(m.key,g.depot.key)); })));
  stops.forEach(s=>{ const tn=N((s.turs&&s.turs[0])||s.tur||''), kg=s.kg||0; top+=kg;
    if(/abholung|selbst/.test(tn)) selbst+=kg; else if(/^sp/.test(tn) || N(s.depo)==='spedition') sped+=kg;
    else { const d=depotByKey(s.depo)||depotByKey(planDep.get(s.key)); if(d) per.set(d.key,per.get(d.key)+kg); else other+=kg; } });
  const iso=$('date').value, d=iso? iso.split('-').reverse().join('.') : '';
  const out=[[t_('TOPLAM'),top],...[...per.entries()].map(([k,v])=>[f_('{0} DEPO',k),v])];
  if(other) out.push([t_('DEPOSU BELİRSİZ'),other]); out.push([t_('MÜŞTERİ KENDİSİ ALIYOR'),selbst],[t_('SPEDİSYON'),sped]);
  return out.map(([a,b])=>[d,a,Math.round(b)]);
}
/* "Heute prüfen": günün sorunları tek satırda; etikete tıklayınca ilgili tura gidilir */
function dayIssues(){
  const out=[]; if(!plan) return out; const add=(key,text,ids,cls)=>{ const x=out.find(o=>o.key===key); if(x){ x.ids.push(...ids); x.n++; } else out.push({key,text,ids:[...ids],cls:cls||'bad',n:1}); };
  plan.groups.forEach((g,gi)=>g.routes.forEach((r,ri)=>{ const id='tour-'+gi+'-'+ri, v=vehOf(r), e=etas(r);
    const limH=r.stops.some(k=>g.pts[k].far)? (plan.maxHFar||plan.maxH) : plan.maxH;
    if(!v) add('noveh','',[id]); else if(!r.driver) add('nodrv','',[id]);
    if(v && r.kg>v.cap+0.5) add('over','',[id]);
    if(!r.fixed && r.h>limH) add('long','',[id],'warn');
    const late=r.stops.filter((k,j)=>Core.twMiss(g.pts[k],e.arr[j])>0).length;
    if(late) for(let i=0;i<late;i++) add('late','',[id],'warn'); }));
  // €/kg: günün ortalamasının 2 katından pahalı tur
  const ct=costTable(); if(ct && ct.raw.length>1 && ct.T.kg>0){ const avg=ct.T.tot/ct.T.kg; let k=0;
    plan.groups.forEach((g,gi)=>g.routes.forEach((r,ri)=>{ const c=ct.raw[k++]; if(c && c.perKg>2*avg) add('cost:'+gi+'-'+ri, f_('Tur {0}: {1} €/kg (ort. {2})', r.label, fmt(c.perKg,2), fmt(avg,2)), ['tour-'+gi+'-'+ri], 'warn'); })); }
  const nAddr=stops.filter(s=>s.include && s.issues && s.issues.length).length; if(nAddr) out.push({key:'addr',n:nAddr,ids:[],cls:'bad',el:'checkBox'});
  const unk=new Set(stops.filter(s=>s.unknown && String(s.tur||'').trim()).map(s=>N(s.tur))); if(unk.size) out.push({key:'unk',n:unk.size,ids:[],cls:'warn',stops:true});
  const nSp=stops.filter(s=>{ const tn=String((s.turs&&s.turs[0])||s.tur||'').trim(); return /^sp[\.\s_]/i.test(tn) || N(s.depo)==='spedition'; }).length; if(nSp) out.push({key:'sped',n:nSp,ids:[],cls:'info',stops:true});
  const noPos=stops.filter(s=>s.include && s.lat==null).length; if(noPos) out.push({key:'nopos',n:noPos,ids:[],cls:'bad',stops:true});
  const T={ noveh:n=>f_('{0} tur araçsız',n), nodrv:n=>f_('{0} tur şoförsüz',n), over:n=>f_('{0} tur aşırı yüklü',n), long:n=>f_('{0} tur çok uzun',n), late:n=>f_('{0} durak gecikiyor',n), nopos:n=>f_('{0} durağın konumu yok (planlanmadı)',n), addr:n=>f_('{0} durağın adresinde sorun var',n), unk:n=>f_('{0} tur listede yok',n), sped:n=>f_('{0} sipariş spedisyonla',n) };
  out.forEach(o=>{ if(T[o.key]) o.text=T[o.key](o.n); }); return out; }
function renderDayCheck(){ const box=$('dayCheck'); if(!box) return; const has=!!(plan && allRoutes().length); box.hidden=!has; if(!has) return;
  const is=dayIssues(); box.textContent=''; const h=document.createElement('span'); h.className='dc-title'; h.textContent=t_('Bugün kontrol et'); box.appendChild(h);
  if(!is.length){ const ok=document.createElement('span'); ok.className='dc-chip ok'; ok.textContent='✓ '+t_('Her şey yolunda'); box.appendChild(ok); return; }
  is.forEach(o=>{ const b=document.createElement('button'); b.type='button'; b.className='dc-chip '+o.cls; b.textContent=o.text; b.setAttribute('data-noi18n','');
    b.onclick=()=>{ const ids=[...new Set(o.ids)]; const el=o.el? $(o.el) : o.stops? $('stopsBox') : ids.length? $(ids[0]) : null; if(!el) return; el.scrollIntoView({behavior:'smooth',block:'start'});
      ids.forEach(id=>{ const t=$(id); if(t){ t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash'); } }); };
    box.appendChild(b); }); }
/* Rapor bölümleri: açılır/kapanır, durum hatırlanır */
const repOpen=Object.assign({tours:true,kg:false,cost:false}, LS.get('tp_rep_open',{}));
document.querySelectorAll('.rep-sec').forEach(sec=>{ const k=sec.dataset.sec, b=sec.querySelector('.rep-tog');
  const set=o=>{ sec.classList.toggle('closed',!o); b.setAttribute('aria-expanded',String(o)); }; set(repOpen[k]!==false);
  b.onclick=()=>{ repOpen[k]=sec.classList.contains('closed'); set(repOpen[k]); LS.set('tp_rep_open',repOpen); }; });
function renderReport(){
  try{ renderDayCheck(); }catch(e){ console.warn(e); }
  try{ $('wscToday').checked=wscOn(); }catch(e){}
  const tr=tourRows(), kr=kgRows();
  $('repTours').innerHTML='<thead><tr><th>Tarih</th><th>No</th><th>TUR ROTASI</th><th>TUR SÜRÜCÜ</th><th>PLAKA</th><th>SAAT</th></tr></thead><tbody></tbody>';
  const tb=$('repTours').querySelector('tbody');
  if(!tr.length){ tb.innerHTML='<tr><td colspan="6" class="hint">Rotaları hesaplayınca tur listesi burada oluşur.</td></tr>'; }
  const F={2:'name',3:'driver',4:'plate',5:'time'};
  tr.forEach((r,ri)=>{ const t=document.createElement('tr'); r.forEach((x,i)=>{ const td=document.createElement('td'); td.textContent=x; if(i===1||i===5) td.className='mono';
      if(F[i]){ td.contentEditable='true'; td.title='Düzeltmek için tıklayın'; td.classList.add('editable'); td.addEventListener('blur',()=>{ const v=td.textContent.trim(); if(v===String(x)) return; plan.edits=plan.edits||{}; (plan.edits[ri]=plan.edits[ri]||{})[F[i]]=v; renderReport(); }); td.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); td.blur(); } }); }
      t.appendChild(td); }); tb.appendChild(t); });
  const ct=costTable(); const cEl=$('repCost');
  if(!ct){ cEl.innerHTML='<tbody><tr><td class="hint">Rotaları hesaplayınca tur maliyetleri burada oluşur.</td></tr></tbody>'; }
  else { cEl.innerHTML='<thead><tr></tr></thead><tbody></tbody><tfoot><tr></tr></tfoot>';
    ct.head.forEach((h,i)=>{ const th=document.createElement('th'); th.textContent=h; if(i>=3) th.className='kg'; cEl.querySelector('thead tr').appendChild(th); });
    ct.body.concat([ct.total]).forEach((r,ri)=>{ const tr=document.createElement('tr'); r.forEach((x,i)=>{ const td=document.createElement('td'); td.textContent=x; if(i>=3) td.className='kg'; tr.appendChild(td); }); if(ri===ct.body.length){ tr.style.fontWeight='700'; cEl.querySelector('tfoot').appendChild(tr); cEl.querySelector('tfoot tr').remove(); } else cEl.querySelector('tbody').appendChild(tr); });
    // en pahalı €/kg turu vurgula
    let mi=-1,mv=0; ct.raw.forEach((r,i)=>{ if(r.perKg>mv){ mv=r.perKg; mi=i; } }); if(mi>=0 && ct.raw.length>1) cEl.querySelectorAll('tbody tr')[mi].lastChild.classList.add('rep-red'); }
  $('repKg').innerHTML='<tbody></tbody>'; const kb=$('repKg').querySelector('tbody');
  kr.forEach(([d,a,b],i)=>{ const t=document.createElement('tr'); t.innerHTML='<td class="mono"></td><td></td><td class="kg"></td>'; t.children[0].textContent=d; t.children[1].textContent=a; t.children[2].textContent=fmt(b)+' KG';
    if(FT.kgReport){ if(i===1){ t.children[2].classList.add('rep-red'); t.children[2].style.fontSize='1.25em'; } if(i===0) t.children[2].style.color='var(--ok)'; if(i===5) t.children[2].style.color='var(--accent-ink)'; }  // firmanın eski rapor biçimi
    else { if(i===0) t.style.fontWeight='600'; if(a===t_('DEPOSU BELİRSİZ')) t.children[2].classList.add('rep-red'); }
    kb.appendChild(t); });
  { const nT=allRoutes().length; $('repToursMeta').textContent= nT? f_('{0} tur',nT) : ''; }
  { const tot=stops.reduce((a,s)=>a+(s.kg||0),0); $('repKgMeta').textContent= kr.length? fmt(Math.round(tot))+' kg' : ''; }
  $('repCostMeta').textContent= ct? fmt(ct.T.tot)+' € · Ø '+fmt(ct.T.kg?ct.T.tot/ct.T.kg:0,2)+' €/kg' : '';
}
const tsv=rows=>rows.map(r=>r.join('\t')).join('\n');
$('repCopyTours').onclick=()=>copy(tsv([['Tarih','No','TUR ROTASI','TUR SÜRÜCÜ','PLAKA','SAAT'].map(t_),...tourRows()]),$('repCopyTours'));
$('repDriveCopy').onclick=()=>{ const r=driveRows(); if(r.length) copy(tsv([DRIVE_HEAD.map(t_),...r]),$('repDriveCopy')); };
$('repDrive').onclick=async()=>{
  const rows=driveRows(), btn=$('repDrive');
  if(!rows.length){ status('Önce rotaları hesaplayın.',null,'warn'); return; }
  const url=($('driveUrl').value||'').trim();
  if(!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(url)){ status('Drive bağlantısı kurulmamış: Ayarlar → "Drive bağlantısı" alanına Apps Script adresini girin. O zamana kadar "Drive satırlarını kopyala" ile tabloya yapıştırabilirsiniz.',null,'warn'); return; }
  if(!($('driveToken').value||'').trim()){ status('Drive anahtarı girilmemiş: Ayarlar → "Drive bağlantısı" → Anahtar alanına Apps Script kodundaki TOKEN değerini yapıştırın.',null,'warn'); return; }
  btn.disabled=true; const old=btn.textContent; btn.textContent='Kaydediliyor…';
  const body=JSON.stringify({token:$('driveToken').value, iso:plan.date, date:rows[0][0], dateLong:dateLong(plan.date), head:DRIVE_HEAD, rows});
  try{
    const r=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body});
    const j=await r.json().catch(()=>({ok:r.ok}));
    if(j.ok){ status(`Drive'a kaydedildi: ${rows.length} satır (${rows[0][0]}).`+(j.replaced?` Bu tarihin eski ${j.replaced} satırı değiştirildi.`:''),null,'ok'); }
    else status('Drive kaydı reddedildi: '+(j.error||r.status)+'. Anahtarın Apps Script\'teki ile aynı olduğunu kontrol edin.',null,'err');
  }catch(e){
    // bazı tarayıcılar yanıtı okumaya izin vermez; kayıt yine de gitmiş olabilir
    try{ await fetch(url,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain;charset=utf-8'},body}); status('Drive\'a gönderildi (onay okunamadı). Tabloyu açıp bugünün satırlarını kontrol edin.',null,'warn'); }
    catch(e2){ status('Drive\'a bağlanılamadı: '+e2.message,null,'err'); }
  }finally{ btn.disabled=false; btn.textContent=old; }
};
$('repCopyCost').onclick=()=>{ const ct=costTable(); if(ct) copy(tsv([ct.head.map(t_),...ct.body,[t_(ct.total[0]),...ct.total.slice(1)]]),$('repCopyCost')); };
$('repCopyKg').onclick=()=>copy(t_('GÜNLÜK MAL CIKIS DETAYLI KG RAPORU')+'\n'+tsv(kgRows().map(([d,a,b])=>[d,a,fmt(b)+' KG'])),$('repCopyKg'));
/* Excel sayfaları: rapor ve durak listesi. Gün arşivi aynı sayfaları saklar; arşivden Excel aynı biçimde iner. */
function reportSheets(){
  const out=[{name:t_('Tur Listesi'), rows:[['Tarih','No','TUR ROTASI','TUR SÜRÜCÜ','PLAKA','SAAT'].map(t_),...tourRows()], cols:[24,4,34,16,10,7]},
    {name:t_('KG Raporu'), rows:[[t_('GÜNLÜK MAL CIKIS DETAYLI KG RAPORU')],...kgRows().map(([d,a,b])=>[d,a,b,'KG'])], cols:[12,24,10,4]},
    {name:'Drive', rows:[DRIVE_HEAD.map(t_),...driveRows()], cols:[11,5,4,6,10,4,24,14,9,6,9,8,7]}];
  const ct=costTable(); if(ct) out.push({name:t_('Maliyet'), rows:[ct.head.map(t_),...ct.raw.map(r=>[r.tur,r.arac,r.sofor,Math.round(r.kg),Math.round(r.km),+r.h.toFixed(1),Math.round(r.veh),Math.round(r.dr),Math.round(r.tot),+r.perKg.toFixed(2)]),[t_('TOPLAM'),'','',Math.round(ct.T.kg),Math.round(ct.T.km),+ct.T.h.toFixed(1),Math.round(ct.T.veh),Math.round(ct.T.dr),Math.round(ct.T.tot),ct.T.kg?+(ct.T.tot/ct.T.kg).toFixed(2):0]], cols:[30,10,12,8,7,9,14,10,10,7]});
  return out; }
function planSheets(){ if(!plan) return [];
  const head=['Depo','Tur','CRM Tur','Plaka','Şoför','Sıra','Varış','MüsteriNo','Müşteri','PK','Şehir','Ülke','kg','BelgeNo','Not'].map(t_);
  return plan.groups.map(g=>{ const rows=[head];
    g.routes.forEach(r=>{ const v=vehOf(r), e=etas(r), dk=g.depot.key;
      rows.push([dk,r.label,r.name||'',v?v.plate:'',r.driver||'',0,fc(e.dep),'',t_('DEPO çıkış'),'','','','','','']);
      r.stops.forEach((k,j)=>{ const p=g.pts[k]; rows.push([dk,r.label,p.tur,v?v.plate:'',r.driver||'',j+1,fc(e.arr[j]),p.cust,p.name,p.pk,p.city,p.country,p.kg,p.belge.join(', '),p.notes.join(' / ')]); });
      rows.push([dk,r.label,'',v?v.plate:'',r.driver||'','',fc(e.back),'',t_('DEPO dönüş'),'','','',r.kg,'',`${fmt(r.km)} km`]); });
    return {name:g.depot.key.slice(0,31), rows, cols:[11,6,16,12,16,5,9,10,38,8,20,12,9,18,40]}; }); }
function writeXlsx(sheets,file){ const wb=XLSX.utils.book_new(), used=new Set();
  sheets.forEach(sh=>{ const ws=XLSX.utils.aoa_to_sheet(sh.rows); ws['!cols']=(sh.cols||[]).map(w=>({wch:w})); let n=String(sh.name||'Sheet').replace(/[\\\/?*\[\]:]/g,' ').slice(0,31)||'Sheet', i=2; while(used.has(n)) n=n.slice(0,28)+' '+(i++); used.add(n); XLSX.utils.book_append_sheet(wb,ws,n); });
  XLSX.writeFile(wb,file); }
$('repXlsx').onclick=()=>{
  if(typeof XLSX==='undefined'){ status('Excel kütüphanesi yüklenemedi; "kopyala" düğmeleriyle Excel\'e yapıştırabilirsiniz.',null,'warn'); return; }
  writeXlsx(reportSheets(),`${DE_UI?'tagesbericht':'gunluk-rapor'}-${$('date').value||(DE_UI?'tag':'gun')}.xlsx`);
};

$('printAllBtn').onclick=()=>{ if(plan) printTours(allRoutes()); };
$('copyAllBtn').onclick=()=>{ if(plan) copy(allRoutes().map(driverText).join('\n-----------------\n'),$('copyAllBtn')); };
$('xlsxBtn').onclick=()=>{
  if(!plan||typeof XLSX==='undefined') return;
  writeXlsx(planSheets(),`${DE_UI?'tourenplan':'tur-plani'}-${plan.date||(DE_UI?'tag':'gun')}.xlsx`);
};

/* ---------- Geçmiş günler: arşivdeki günün raporu ve durak listeleri (salt okunur), Excel yeniden indirilebilir ---------- */
(()=>{ const dlg=$('pastDlg'), btn=$('pastBtn'); if(!dlg||!btn) return;
  const L=$('pastList'), D=$('pastDetail'); let days=[], cur=null;
  const el=(tag,cls,txt)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(txt!=null) e.textContent=txt; return e; };
  const short=iso=>{ try{ return new Intl.DateTimeFormat(DE_UI?'de-DE':'tr-TR',{weekday:'short',day:'numeric',month:'numeric',year:'numeric'}).format(new Date(iso+'T12:00:00')); }catch(e){ return iso; } };
  const meta=d=>[f_('{0} tur',d.tours), fmt(d.kg)+' kg', fmt(d.km)+' km'].join(' · ');
  function table(rows,numFrom){ const w=el('div','rep-wrap'), t=el('table','rep'); if(!rows.length) return w;
    const th=el('thead'), hr=el('tr'); rows[0].forEach((h,i)=>{ const c=el('th',i>=numFrom?'kg':'',h); hr.appendChild(c); }); th.appendChild(hr); t.appendChild(th);
    const tb=el('tbody'); rows.slice(1).forEach(r=>{ const tr=el('tr'); r.forEach((x,i)=>{ const c=el('td',typeof x==='number'&&i>=numFrom?'kg':'', typeof x==='number'? fmt(x,Number.isInteger(x)?0:2) : (x==null?'':String(x))); tr.appendChild(c); }); tb.appendChild(tr); }); t.appendChild(tb); w.appendChild(t); return w; }
  function sec(title,sub,body,open){ const d=el('details','past-sec'); d.open=!!open; const s=el('summary'); s.appendChild(el('span','rep-title',title)); if(sub) s.appendChild(el('span','rep-meta',sub)); d.append(s,body); return d; }
  function renderList(){ L.textContent='';
    if(!days.length){ L.appendChild(el('p','hint',t_('Henüz arşivlenmiş gün yok. Rotaları hesapladığınız her gün burada otomatik saklanır.'))); return; }
    days.forEach(d=>{ const b=el('button','past-day'+(cur===d.day?' on':'')); b.type='button'; b.dataset.day=d.day;
      b.append(el('b',null,short(d.day)), el('span','rep-meta', meta(d)+(d.detail?'':' · '+t_('yalnız özet')))); b.onclick=()=>show(d); L.appendChild(b); }); }
  async function show(d){ cur=d.day; renderList(); D.textContent='';
    D.appendChild(el('h3',null,dateLong(d.day)));
    const k=el('div','past-kpi'); [[t_('Turlar'),fmt(d.tours)],[t_('Duraklar'),fmt(d.stops)],['kg',fmt(d.kg)],['km',fmt(d.km)],[t_('Maliyet'),fmt(d.cost)+' €'],['€/kg',d.kg?fmt(d.cost/d.kg,2):'–']].forEach(([a,b])=>{ const c=el('div'); c.append(el('span','label',a), el('b',null,b)); k.appendChild(c); }); D.appendChild(k);
    if(!d.detail){ D.appendChild(el('p','hint',f_('Bu günün ayrıntıları {0} gün sonra silindi; yalnız özet rakamlar duruyor.', detN))); return; }
    const wait=el('p','hint',t_('Yükleniyor…')); D.appendChild(wait);
    let data; try{ const r=await fetch('/api/gun/'+d.day); if(!r.ok) throw new Error(r.status); data=(await r.json()).data; }catch(e){ wait.textContent=t_('Arşiv okunamadı.'); return; }
    if(cur!==d.day) return; wait.remove();
    const acts=el('div','actions'); const x1=el('button','btn sm',t_('Günlük rapor (Excel)')), x2=el('button','btn sm',t_('Tur planı (Excel)')); x1.type=x2.type='button';
    x1.onclick=()=>{ if(typeof XLSX!=='undefined') writeXlsx(data.report||[],`${DE_UI?'tagesbericht':'gunluk-rapor'}-${d.day}.xlsx`); };
    x2.onclick=()=>{ if(typeof XLSX!=='undefined') writeXlsx(data.plan||[],`${DE_UI?'tourenplan':'tur-plani'}-${d.day}.xlsx`); };
    acts.append(x1,x2); if(data.at) acts.appendChild(el('span','hint',f_('kayıt: {0}', new Date(data.at).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})))); D.appendChild(acts);
    (data.report||[]).filter(sh=>sh.name!=='Drive').forEach((sh,i)=>{ const kg=/kg/i.test(sh.name) && sh.rows.length && sh.rows[0].length===1;
      const rows=kg? [['','', '', ''],...sh.rows.slice(1)] : sh.rows; const tb=table(rows, kg?2:(i===0?99:3)); if(kg) tb.querySelector('thead').remove();
      D.appendChild(sec(kg? sh.rows[0][0] : sh.name, '', tb, i===0)); });
    (data.plan||[]).forEach(sh=>{ const n=sh.rows.length-1; D.appendChild(sec(sh.name, f_('{0} satır',n), table(sh.rows,12), false)); }); }
  let detN=90;
  btn.onclick=async()=>{ D.textContent=''; L.textContent=''; L.appendChild(el('p','hint',t_('Yükleniyor…'))); if(dlg.showModal) dlg.showModal(); else dlg.setAttribute('open','');
    try{ const r=await fetch('/api/gunler'); if(!r.ok) throw new Error(r.status); const j=await r.json(); days=j.days||[]; detN=j.detailDays||90;
      $('pastHint').textContent=f_('Ayrıntılar {0} gün, özet rakamlar {1} gün saklanır.', detN, j.summaryDays||730); }
    catch(e){ L.textContent=''; L.appendChild(el('p','hint',t_('Arşiv okunamadı.'))); return; }
    renderList(); const first=days.find(d=>d.detail)||days[0]; if(first) show(first); };
  $('pastClose').onclick=()=>dlg.close? dlg.close() : dlg.removeAttribute('open');
  dlg.addEventListener('click',e=>{ if(e.target===dlg) $('pastClose').onclick(); });
})();

/* ---------- firmaya özel bölümleri göster/gizle ---------- */
function applyFeatures(){
  // firmaya özel bölümler sayfada gizli gelir; yalnız profilde açık olan firmada gösterilir
  const hide=(sel,on)=>document.querySelectorAll(sel).forEach(e=>{ e.hidden=!on; e.style.display= on? '' : 'none'; });
  hide('[data-ft=htl]',!!FT.htl); if(FT.htl) document.querySelectorAll('details[data-ft=htl]').forEach(e=>{ e.open=true; }); hide('[data-ft=wsc]',!!FT.wsc); hide('[data-ft=drive]',!!FT.drive);
  if(!FT.htl && $('htlOn')) $('htlOn').checked=false;
}
/* dil: ekranda müşteri/ERP verisi çevrilmesin (ad, şehir, tur adı, plaka, şoför, not…) */
if(window.I18N) I18N.setData(()=>{ const a=[]; const add=v=>{ if(Array.isArray(v)) v.forEach(add); else if(v!=null&&v!=='') a.push(String(v)); };
  stops.forEach(s=>{ add([s.name,s.cust,s.city,s.street,s.pk,s.country,s.tur,s.turs,s.notes,s.belge]); });
  Object.values(custList).forEach(c=>add([c.name,c.cust,c.city,c.street,c.tur]));
  fleet.forEach(v=>add([v.plate,v.drivers,v.depo])); depots.forEach(d=>add([d.key,d.addr,d.code])); try{ parseRemind(remindText).forEach(e=>add([e.name,e.label])); }catch(e){} add(Object.keys(tourMap));
  if(FT.kgReport&&Array.isArray(FT.kgReport.rows)) FT.kgReport.rows.forEach(r=>add(r[1]));
  if(plan) plan.groups.forEach(g=>g.routes.forEach(r=>add([r.label,r.name,r.driver,tourName(r)])));
  return a; });
/* ---------- örnek veri (deneme): uydurma firma, Köln çevresinde gerçek posta kodları, sokaklar uydurma ----------
   Konumlar önbelleğe önceden yazılır: adres servisine gidilmez, gerçek işletmeyle karışmaz. */
const DEMO_PLZ=[['50667','Köln',50.9400,6.9550],['50672','Köln',50.9450,6.9400],['50674','Köln',50.9300,6.9400],['50733','Köln',50.9630,6.9530],
  ['50739','Köln',50.9900,6.9100],['50823','Köln',50.9500,6.9150],['50858','Köln',50.9350,6.8300],['50937','Köln',50.9200,6.9200],['50968','Köln',50.9100,6.9650],
  ['50999','Köln',50.8800,6.9900],['51063','Köln',50.9650,7.0100],['51103','Köln',50.9400,7.0100],['51147','Köln',50.8800,7.0600],['51373','Leverkusen',51.0300,6.9900],
  ['50226','Frechen',50.9100,6.8100],['50354','Hürth',50.8800,6.8700],['50321','Brühl',50.8300,6.9000],['51465','Bergisch Gladbach',50.9900,7.1300]];
const DEMO_NAMES=['Beispielmarkt','Frischmarkt Muster','Bistro Muster','Café Beispiel','Feinkost Muster','Imbiss Beispiel','Kiosk Muster','Hotel Beispiel','Kantine Muster','Bäckerei Beispiel'];
const DEMO_DEPOT='Musterweg 1, 50829 Köln, Deutschland';
function demoState(day){
  let seed=11; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const tourOf=lng=>lng<6.9?'WEST':lng<6.97?'MITTE':lng<7.03?'OST':'BERG';
  const customers={}, orders=[], geoAdd={};
  for(let k=1;k<=30;k++){ const [pk,city,la,ln]=DEMO_PLZ[(k*7)%DEMO_PLZ.length];
    const lat=+(la+(rnd()-0.5)*0.016).toFixed(5), lng=+(ln+(rnd()-0.5)*0.024).toFixed(5);
    const r={cust:String(9000+k), name:`${DEMO_NAMES[k%DEMO_NAMES.length]} ${k}`, street:`Musterstraße ${k}`, pk, city, country:'Deutschland', tur:tourOf(ln)};
    customers[custKey(r)]=r; orders.push({k:custKey(r), kg:Math.round(60+rnd()*540)});
    geoAdd[['de',pk,N(city),N(r.street)].join('|')]={lat,lng,level:'adres',house:true,m:true}; }
  geoAdd['depot|'+N(DEMO_DEPOT)]={lat:50.9790,lng:6.8890,level:'adres'};
  return { tp_demo:true, tp_setup_done:'demo', tp_src:'manual',
    tp_depots:[{key:'LAGER KÖLN',code:'LK',addr:DEMO_DEPOT,plan:true}],
    tp_fleet3:[{depo:'LAGER KÖLN',plate:'K-XX 101',cap:3500,drivers:['FAHRER A'],on:true},{depo:'LAGER KÖLN',plate:'K-XX 102',cap:3500,drivers:['FAHRER B'],on:true},
               {depo:'LAGER KÖLN',plate:'K-XX 103',cap:7500,drivers:['FAHRER C'],on:true},{depo:'LAGER KÖLN',plate:'K-XX 104',cap:7500,drivers:['FAHRER D'],on:true}],
    tp_tours2:(DE_UI?'TOUR\tDEPOT\n':'TUR\tDEPO\n')+['WEST','MITTE','OST','BERG'].map(t=>t+'\tLAGER KÖLN').join('\n'),
    tp_customers:customers, tp_man_orders:{[day]:orders}, tp_geo:Object.assign({},geo,geoAdd) };
}
const DEMO_KEYS=['tp_demo','tp_setup_done','tp_src','tp_depots','tp_fleet3','tp_tours2','tp_customers','tp_man_orders','tp_geo','tp_manual','tp_locs_demo'];
async function putState(body){
  const r=await fetch('/api/state',{method:'PUT',headers:{'Content-Type':'application/json','X-Requested-With':'app'},body:JSON.stringify(body)});
  if(r.status===401){ location.href='/anmelden'; return; } if(!r.ok) throw new Error(f_('Kaydedilemedi ({0}). Tekrar deneyin.',r.status)); location.reload(); }
// örnek veri yüklenirken mevcut değerler yedeklenir, "kendi verilerimle başla" bunları geri yükler (hesap boş değilse veri kaybolmasın)
window.loadDemo=()=>{ if(LS.get('tp_demo',false)) return Promise.resolve();
  const backup=Object.fromEntries(DEMO_KEYS.filter(k=>k!=='tp_demo').map(k=>[k,LS.get(k,null)]));
  return putState({...demoState(nextDayIso()), tp_demo_backup:backup}); };
window.clearDemo=()=>{ const b=LS.get('tp_demo_backup',null)||{};
  return putState({...Object.fromEntries(DEMO_KEYS.map(k=>[k, b[k]===undefined? null : b[k]])), tp_demo:null, tp_demo_backup:null}); };
const IS_DEMO=!!LS.get('tp_demo',false);
if($('locQ')){ $('locQ').placeholder=t_('Müşteri, posta kodu ya da şehir ara'); $('locQ').addEventListener('input',renderLocs); } renderLocs();
if(IS_DEMO && $('demoBar')){ const el=$('demoBar'), t=document.createElement('span'), b=document.createElement('button');
  t.textContent='Örnek verilerle çalışıyorsunuz (uydurma firma, Köln çevresi). Siparişler hazır: "Rotaları hesapla"ya basın.';
  b.type='button'; b.textContent='Kendi verilerimle başla'; b.onclick=async()=>{ if(!confirm(t_('Örnek veriler ve örnek verilerde yaptığınız tüm değişiklikler silinecek, ardından kurulum sihirbazı açılacak. Devam edilsin mi?'))) return; b.disabled=true; try{ await clearDemo(); }catch(e){ b.disabled=false; alert(e.message); } };
  el.append(t,' ',b); el.hidden=false; }
/* ---------- açılış ---------- */
renderDepots(); renderFleet();
applyFeatures(); setSrc(src);
if(src==='manual' && manItems().length && (IS_DEMO || LS.get(PLAN_KEY,null))){ restoringDay=true; try{ readOrders(true); }finally{ restoringDay=false; } restorePlan(); }
else if(P.sampleData && depots.length){
  $('orderText').value=P.sampleData; lastGrid=null; readOrders(true);
  $('orderMsg').className='msg warn'; $('orderMsg').hidden=false; $('orderMsg').textContent=(P.sampleNote||'Örnek veriler yüklü.')+' '+$('orderMsg').textContent+' Kendi verinizi yapıştırıp "Verileri oku"ya basın.';
} else if((()=>{ const d=LS.get('tp_day_grid',null); const today=todayIso();
    if(!d || !d.grid || !d.date || d.date<today || d.src!==src) return false;
    $('date').value=d.date; lastGrid=d.grid; restoringDay=true; try{ readOrders(true); }finally{ restoringDay=false; } if(!stops.length) return false;
    if(!restorePlan()) status(f_('{0} tarihli siparişler geri yüklendi. Turlar için "Rotaları hesapla"ya basın.', d.date.split('-').reverse().join('.')),null,'ok'); return true; })()){
} else { renderPlan(); $('orderMsg').className='msg warn'; $('orderMsg').hidden=false;
  $('orderMsg').textContent= depots.length? 'Günün siparişlerini (Excel/CSV ya da ERP ekranından kopyala-yapıştır) yükleyip "Verileri oku"ya basın.' : 'Başlamak için Ayarlar\'da deponuzu ve araçlarınızı girin, sonra günün siparişlerini yükleyin.'; }
})();
