/* Tarayıcı testi (Playwright). Sunucu açıkken: node test/e2e/veri-girisi.e2e.js  (BASE_URL ile adres değişir) */
const { chromium } = require('playwright');
const B=process.env.BASE_URL||'http://localhost:3000';
(async()=>{
  const br=await chromium.launch(); const ctx=await br.newContext(); const p=await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error') errs.push('console: '+m.text()); });
  const email='test'+Date.now()+'@ornek.de';
  const r=await p.request.post(B+'/api/kayit',{data:{company:'Test GmbH',email,password:'sifre123456',agb:true},headers:{'X-Requested-With':'app'}}); await require('./_turkce')(email);
  console.log('kayit',r.status());
  await p.goto(B+'/uygulama'); await p.waitForTimeout(800);
  const later=p.locator('.wiz-later'); if(await later.count()) await later.click();
  const step=async(name,text)=>{ await p.fill('#orderText',text); await p.click('#loadOrders'); await p.waitForTimeout(700);
    const msg=await p.locator('#orderMsg').innerText().catch(()=>'' );
    const cm=await p.locator('#colMap').isVisible(); const ck=await p.locator('#checkBox').isVisible()? await p.locator('#checkBox').innerText():'(gizli)';
    console.log('\n=== '+name+'\nMSG: '+msg+'\nCOLMAP açık: '+cm+'\nCHECK: '+ck.replace(/\n+/g,' | ').slice(0,600));
    await p.screenshot({path:'/tmp/'+name+'.png',fullPage:false}); };
  // 1) alışılmadık başlıklar -> eşleştirme ekranı
  const t1=['Beleg\tKd\tFirma\tStaat\tPostleitz.\tStadt\tMenge kg','B1\t100\tMarket A\tDeutschland\t50667\tKöln\t300','B2\t101\tMarket B\tDeutschland\t4021\tDüsseldorf\t200','B3\t102\tMarket C\tAlmanyaa\t80331\tMünchen\t500','B4\t103\tMarket D\tNiederlande\t5154 AP\tElshout\t340'].join('\n');
  await step('1-alisilmadik',t1);
  // eşleştir
  const sel=(k,v)=>p.selectOption(`#colMap select[data-k=${k}]`,String(v));
  await p.selectOption('#colMap select[data-h]','0').catch(()=>{});
  await p.selectOption('#colMap select[data-k=tur]',''); for(const [k,v] of [['belge',0],['cust',1],['name',2],['country',3],['pk',4],['city',5],['kg',6]]) await sel(k,v);
  await p.click('#colMap [data-s]'); await p.waitForTimeout(800);
  console.log('\n=== 2-kaydet sonrası MSG:', await p.locator('#orderMsg').innerText(), '\nCHECK:', (await p.locator('#checkBox').innerText()).replace(/\n+/g,' | '));
  await p.screenshot({path:'/tmp/2-kaydet.png',fullPage:true});
  // 3) Düzelt: Market B posta kodu
  const row=p.locator('.chk-row').filter({hasText:'Market B'}); await row.locator('[data-f=pk]').fill('40210'); await row.locator('[data-ok]').click(); await p.waitForTimeout(900);
  console.log('\n=== 3-duzelt CHECK:', (await p.locator('#checkBox').innerText()).replace(/\n+/g,' | '));
  // 4) sütun sırası karışık yeni dosya
  const t4=['Menge kg\tStadt\tPostleitz.\tStaat\tFirma\tKd\tBeleg','120\tDüsseldorf\t4021\tDeutschland\tMarket B\t101\tB9','80\tBonn\t53111\tDeutschland\tMarket E\t104\tB10'].join('\n');
  await step('4-karisik',t4);
  // 5) ertesi gün CRM'den başlıksız yapıştırma (kayıtlı eşleştirme var)
  const t5=['100\tMarket A\tDeutschland\t50667\tKöln\tT1\t\t\t\t\t\t300\tB1\t','101\tMarket B\tDeutschland\t40210\tDüsseldorf\tT1\t\t\t\t\t\t200\tB2\t','105\tMarket F\tDeutschland\t50825\tKöln\tT1\t\t\t\t\t\t150\tB3\t'].join('\n');
  await step('5-crm-baslıksiz',t5);
  // 6) yeniden yükle: kalıcılık
  await p.waitForTimeout(1000); await p.reload(); await p.waitForTimeout(800);
  const st=await p.evaluate(()=>({colmap:!!(window.__BOOT.state||{}).tp_colmap, fix:Object.keys((window.__BOOT.state||{}).tp_addrfix||{})}));
  console.log('\n=== 6-reload state', JSON.stringify(st));
  console.log('\nJS HATALARI:', errs.length? errs.join('\n'):'yok');
  await br.close();
})();
