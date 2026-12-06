/* Kurulum sihirbazı: yeni firma ilk girişte depo, araç/şoför ve çalışma kurallarını adım adım girer.
   Sonuç planlayıcının kendi ayar anahtarlarına (tp_depots, tp_fleet3, tp_settings, tp_absent) yazılır. */
(function () {
  const B = window.__BOOT || {}, ST = B.state || {}, P = B.profile || {};
  const $ = id => document.getElementById(id);
  const norm = s => String(s ?? '').toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  const splitDrv = t => String(t || '').split(/\s*[,;\/\n]\s*/).map(x => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const curDepots = ST.tp_depots || P.depots || [];
  // örnek veri yalnız tamamen boş hesaba önerilir (müşteri, araç, tur listesi, sipariş yokken)
  const filled = v => v != null && (typeof v === 'string' ? v.trim() !== '' : typeof v === 'object' ? Object.keys(v).length > 0 : true);
  const emptyAccount = !['tp_depots', 'tp_fleet3', 'tp_customers', 'tp_man_orders', 'tp_tours2', 'tp_manual'].some(k => filled(ST[k]))
    && !filled(P.depots) && !filled(P.fleet) && !filled(P.master);
  const curFleet = ST.tp_fleet3 || P.fleet || [];
  const cs = ST.tp_settings || {};
  const data = {
    depots: curDepots.length ? curDepots.map(d => ({ key: d.key, addr: d.addr, plan: d.plan !== false })) : [{ key: '', addr: '', plan: true }],
    fleet: curFleet.length ? curFleet.map(v => ({ plate: v.plate, cap: v.cap, depo: v.depo, drivers: (v.drivers || []).join(', '), on: v.on !== false })) : [{ plate: '', cap: '', depo: '', drivers: '', on: true }],
    rules: {
      depart: cs.depart || '07:00', openT: cs.openT || '07:00', svc: cs.svc ?? 18, maxH: cs.maxH ?? 8, maxHFar: cs.maxHFar ?? 10,
      drivePct: cs.drivePct ?? 15, svcKg: cs.svcKg ?? 0.5,
    },
  };
  const STEPS = ['Depolar', 'Araçlar ve şoförler', 'Çalışma kuralları', 'Hazır'];
  let step = 0;

  const box = document.createElement('div');
  box.className = 'wiz-back';
  box.innerHTML = '<div class="wiz" role="dialog" aria-modal="true" aria-labelledby="wizTitle"><div class="wiz-steps"></div><h2 id="wizTitle"></h2><div class="wiz-body"></div><div class="wiz-err msg err" hidden></div><div class="wiz-nav"><button type="button" class="ghost wiz-later">Sonra yaparım</button><span></span><button type="button" class="wiz-back-btn">Geri</button><button type="button" class="primary wiz-next">İleri</button></div></div>';
  const q = s => box.querySelector(s);

  function depotKeys() { return data.depots.map(d => d.key.trim().toUpperCase()).filter(Boolean); }

  function render() {
    q('.wiz-steps').innerHTML = STEPS.map((s, i) => `<span class="${i === step ? 'on' : i < step ? 'done' : ''}">${i + 1}. ${s}</span>`).join('');
    q('#wizTitle').textContent = STEPS[step];
    q('.wiz-err').hidden = true;
    q('.wiz-back-btn').style.visibility = step === 0 ? 'hidden' : 'visible';
    q('.wiz-next').textContent = step === STEPS.length - 1 ? 'Kaydet ve başla' : 'İleri';
    const body = q('.wiz-body');
    if (step === 0) {
      body.innerHTML = (!emptyAccount ? '' : `<div class="wiz-demo"><p><b>Önce denemek ister misiniz?</b> Uydurma bir firmayla (1 depo, 4 araç, 30 sipariş) hemen rota hesaplayın. Kendi verilerinize sonra tek tıkla geçersiniz.</p>
        <button type="button" class="primary" data-demo>Örnek verilerle dene</button></div>`) + `<p class="hint">Araçlarınızın sabah çıkıp akşam döndüğü depoları girin. Adresi "Sokak No, Posta kodu Şehir, Ülke" şeklinde yazın; program depoyu haritada bu adresle bulur.</p>
        <table class="wiz-t"><thead><tr><th>Depo adı</th><th>Adres</th><th title="Bu depo buradan planlanır">Planla</th><th></th></tr></thead><tbody>${data.depots.map((d, i) => `
        <tr><td><input data-f="key" data-i="${i}" value="${esc(d.key)}" placeholder="ör. KÖLN" maxlength="30"></td>
        <td><input data-f="addr" data-i="${i}" value="${esc(d.addr)}" placeholder="ör. Domstraße 1, 50668 Köln, Deutschland"></td>
        <td style="text-align:center"><input type="checkbox" data-f="plan" data-i="${i}" ${d.plan ? 'checked' : ''}></td>
        <td>${data.depots.length > 1 ? `<button type="button" class="ghost" data-del="${i}" aria-label="Sil">✕</button>` : ''}</td></tr>`).join('')}</tbody></table>
        <button type="button" data-add>+ Depo ekle</button>`;
    } else if (step === 1) {
      const keys = depotKeys();
      const opt = sel => keys.map(k => `<option ${norm(k) === norm(sel) ? 'selected' : ''}>${esc(k)}</option>`).join('');
      body.innerHTML = `<p class="hint">Her araç için plaka, taşıyabileceği en fazla yük (kg) ve o aracı kullanabilen şoförleri yazın. Şoför adlarını virgülle ayırın; bir şoför birden fazla araçta yazılabilir. Program her tura, o aracı kullanabilen ve o gün çalışan bir şoför verir.</p>
        <div style="overflow-x:auto"><table class="wiz-t"><thead><tr><th>Plaka</th><th>Kapasite kg</th>${keys.length > 1 ? '<th>Depo</th>' : ''}<th>Kullanabilen şoförler</th><th></th></tr></thead><tbody>${data.fleet.map((v, i) => `
        <tr><td><input data-f="plate" data-i="${i}" value="${esc(v.plate)}" placeholder="ör. K AB 123" maxlength="20"></td>
        <td><input data-f="cap" data-i="${i}" value="${esc(v.cap)}" type="number" min="1" step="1" placeholder="ör. 3500" style="width:7em"></td>
        ${keys.length > 1 ? `<td><select data-f="depo" data-i="${i}">${opt(v.depo || keys[0])}</select></td>` : ''}
        <td><input data-f="drivers" data-i="${i}" value="${esc(v.drivers)}" placeholder="ör. Thomas Müller, Jan Weber"></td>
        <td>${data.fleet.length > 1 ? `<button type="button" class="ghost" data-del="${i}" aria-label="Sil">✕</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
        <button type="button" data-add>+ Araç ekle</button>`;
    } else if (step === 2) {
      const r = data.rules;
      body.innerHTML = `<p class="hint">Bu değerler her gün kullanılır; sonra Ayarlar'dan değiştirebilirsiniz.</p>
        <div class="wiz-grid">
          <label>İlk araç çıkış saati<input data-r="depart" type="time" value="${esc(r.depart)}"></label>
          <label>Müşteriye en erken teslim<input data-r="openT" type="time" value="${esc(r.openT)}"></label>
          <label>Durakta geçen süre (dk)<input data-r="svc" type="number" min="0" value="${esc(r.svc)}"></label>
          <label>+ her 100 kg için ek süre (dk)<input data-r="svcKg" type="number" min="0" step="0.1" value="${esc(r.svcKg)}"></label>
          <label>En uzun tur süresi (saat)<input data-r="maxH" type="number" min="1" step="0.5" value="${esc(r.maxH)}"></label>
          <label>Uzak turlarda en uzun süre (saat)<input data-r="maxHFar" type="number" min="1" step="0.5" value="${esc(r.maxHFar)}"></label>
          <label>Harita süresine eklenecek pay (%)<input data-r="drivePct" type="number" min="0" value="${esc(r.drivePct)}"></label>
        </div>
        <p class="hint">"Uzak tur": depodan kuş uçuşu 180 km'den uzak durağı olan tur. "Pay": kamyon, trafik ve molalar için harita süresine eklenen yüzde.</p>`;
    } else {
      const keys = depotKeys(), nV = data.fleet.filter(v => v.plate.trim()).length;
      const drv = new Set(); data.fleet.forEach(v => splitDrv(v.drivers).forEach(d => drv.add(norm(d))));
      body.innerHTML = `<p>${esc(I18N.f('Kurulum tamam: {0}, {1}, {2}.', I18N.t(`${keys.length} depo`), I18N.t(`${nV} araç`), I18N.t(`${drv.size} şoför`)))}</p>
        <p>Sonraki adım, günün siparişlerini yüklemek. ERP'nizden günün sipariş ya da irsaliye listesini Excel/CSV olarak indirip "Dosya yükle" ile seçin ya da ekrandan kopyalayıp yapıştırın. Program şu sütunları tanır:</p>
        <p class="hint">Müşteri no, Müşteri adı, Ülke, Posta kodu, Şehir, Sokak (varsa), Tur (varsa), Ağırlık, Belge no, Not (teslim saati notları okunur).</p>
        <p class="hint">Her şeyi sonra Ayarlar'dan değiştirebilirsiniz.</p>`;
    }
    body.querySelectorAll('[data-f]').forEach(el => el.addEventListener('input', () => {
      const list = step === 0 ? data.depots : data.fleet, it = list[+el.dataset.i];
      it[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value;
    }));
    body.querySelectorAll('[data-r]').forEach(el => el.addEventListener('input', () => { data.rules[el.dataset.r] = el.value; }));
    body.querySelectorAll('[data-del]').forEach(el => el.onclick = () => { (step === 0 ? data.depots : data.fleet).splice(+el.dataset.del, 1); render(); });
    const demo = body.querySelector('[data-demo]');
    if (demo) demo.onclick = async () => {
      demo.disabled = true;
      try { await window.loadDemo(); } catch (x) { q('.wiz-err').textContent = x.message; q('.wiz-err').hidden = false; demo.disabled = false; }
    };
    const add = body.querySelector('[data-add]');
    if (add) add.onclick = () => {
      if (step === 0) data.depots.push({ key: '', addr: '', plan: true });
      else data.fleet.push({ plate: '', cap: '', depo: depotKeys()[0] || '', drivers: '', on: true });
      render();
      const ins = body.querySelectorAll('tbody tr:last-child input'); if (ins[0]) ins[0].focus();
    };
    const first = body.querySelector('input'); if (first && step < 3) first.focus();
  }

  function check() {
    if (step === 0) {
      const ds = data.depots.filter(d => d.key.trim() || d.addr.trim());
      if (!ds.length) return 'En az bir depo girin.';
      for (const d of ds) {
        if (!d.key.trim()) return 'Her deponun bir adı olmalı.';
        if (!/\d{4,5}/.test(d.addr) || d.addr.trim().length < 8) return `${d.key.toUpperCase()} deposunun adresinde posta kodu olmalı (ör. "Domstraße 1, 50668 Köln, Deutschland").`;
      }
      const k = ds.map(d => norm(d.key)); if (new Set(k).size !== k.length) return 'İki depo aynı adı taşıyamaz.';
      if (!ds.some(d => d.plan)) return 'En az bir depoda "Planla" işaretli olmalı.';
      data.depots = ds;
    }
    if (step === 1) {
      const vs = data.fleet.filter(v => v.plate.trim() || String(v.cap).trim() || v.drivers.trim());
      if (!vs.length) return 'En az bir araç girin.';
      for (const v of vs) {
        if (!v.plate.trim()) return 'Her aracın plakası olmalı.';
        if (!(+v.cap > 0)) return `${v.plate} için kapasiteyi kg olarak yazın.`;
        if (!v.drivers.trim()) return `${v.plate} aracını kullanabilen en az bir şoför yazın.`;
      }
      data.fleet = vs;
    }
    if (step === 2) {
      const r = data.rules;
      if (!/^\d\d:\d\d$/.test(r.depart) || !/^\d\d:\d\d$/.test(r.openT)) return 'Saatleri girin.';
      if (!(+r.maxH >= 1)) return 'En uzun tur süresi en az 1 saat olmalı.';
      if (+r.maxHFar < +r.maxH) r.maxHFar = r.maxH;
    }
    return '';
  }

  async function save() {
    const keys = depotKeys();
    const depots = data.depots.map((d, i) => ({ key: d.key.trim().toUpperCase(), code: d.key.trim().toUpperCase().slice(0, 2) || 'D' + (i + 1), addr: d.addr.trim(), plan: !!d.plan }));
    const fleet = data.fleet.map(v => ({
      on: v.on !== false, depo: keys.find(k => norm(k) === norm(v.depo)) || keys[0], plate: v.plate.trim().toUpperCase(),
      cap: Math.round(+v.cap), drivers: splitDrv(v.drivers),
    }));
    const r = data.rules;
    const settings = Object.assign({ tourPen: '40', goal: '25', bigTh: '2800', gapBig: '60', gapSmall: '30', mode: 'auto', exZero: true }, cs,
      { v: 6, depart: r.depart, openT: r.openT, svc: +r.svc, svcKg: String(r.svcKg), maxH: +r.maxH, maxHFar: +r.maxHFar, drivePct: String(r.drivePct) });
    const body = { tp_depots: depots, tp_fleet3: fleet, tp_settings: settings, tp_setup_done: new Date().toISOString() };
    if (!ST.tp_absent) body.tp_absent = [];
    const res = await fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'app' }, body: JSON.stringify(body) });
    if (res.status === 401) { location.href = '/anmelden'; return; }
    if (!res.ok) throw new Error('Kaydedilemedi (' + res.status + '). Tekrar deneyin.');
    location.reload();
  }

  q('.wiz-next').onclick = async () => {
    const e = check();
    if (e) { q('.wiz-err').textContent = e; q('.wiz-err').hidden = false; return; }
    if (step < STEPS.length - 1) { step++; render(); return; }
    q('.wiz-next').disabled = true;
    try { await save(); } catch (x) { q('.wiz-err').textContent = x.message; q('.wiz-err').hidden = false; q('.wiz-next').disabled = false; }
  };
  q('.wiz-back-btn').onclick = () => { if (step > 0) { step--; render(); } };
  q('.wiz-later').onclick = () => { box.remove(); };

  function open() { step = 0; render(); document.body.appendChild(box); }
  window.openSetupWizard = open;
  const link = $('wizLink'); if (link) link.onclick = e => { e.preventDefault(); open(); };

  // İlk giriş: depo yoksa ve kurulum yapılmadıysa kendiliğinden açılır
  if (!ST.tp_setup_done && !curDepots.length) open();
})();
