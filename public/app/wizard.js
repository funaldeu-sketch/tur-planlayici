/* Kurulum sihirbazı: yeni firma ilk girişte depo, araç/şoför ve çalışma kurallarını adım adım girer.
   Sonuç planlayıcının kendi ayar anahtarlarına (tp_depots, tp_fleet3, tp_settings, tp_absent) yazılır. */
(function () {
  const B = window.__BOOT || {}, ST = B.state || {}, P = B.profile || {};
  const $ = id => document.getElementById(id);
  const norm = s => String(s ?? '').toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  const splitDrv = t => String(t || '').split(/\s*[,;\/\n]\s*/).map(x => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Veriler sihirbaz her açıldığında güncel durumdan kurulur (ST, planlayıcının LS.set ettiği nesnenin kendisi): ayarlarda yapılan değişiklikler kaybolmaz
  let curDepots, curFleet, cs, data, emptyAccount;
  // örnek veri yalnız tamamen boş hesaba önerilir (müşteri, araç, tur listesi, sipariş yokken)
  const filled = v => v != null && (typeof v === 'string' ? v.trim() !== '' : typeof v === 'object' ? Object.keys(v).length > 0 : true);
  function build() {
  curDepots = ST.tp_depots || P.depots || [];
  emptyAccount = !['tp_depots', 'tp_fleet3', 'tp_customers', 'tp_man_orders', 'tp_tours2', 'tp_manual'].some(k => filled(ST[k]))
    && !filled(P.depots) && !filled(P.fleet) && !filled(P.master);
  curFleet = ST.tp_fleet3 || P.fleet || [];
  cs = ST.tp_settings || {};
  data = {
    depots: curDepots.length ? curDepots.map(d => ({ key: d.key, addr: d.addr, plan: d.plan !== false, orig: d.key })) : [{ key: '', addr: '', plan: true }],
    fleet: curFleet.length ? curFleet.map(v => ({ plate: v.plate, cap: v.cap, depo: v.depo, drivers: (v.drivers || []).join(', '), on: v.on !== false })) : [{ plate: '', cap: '', depo: '', drivers: '', on: true }],
    rules: {
      depart: cs.depart || '07:00', openT: cs.openT || '07:00', svc: cs.svc ?? 18, maxH: cs.maxH ?? 8, maxHFar: cs.maxHFar ?? 10,
      drivePct: cs.drivePct ?? 15, svcKg: cs.svcKg ?? 0.5,
    },
  };
  /* Turlar: ERP'deki her tur bir depoya bağlanır (tp_tours2). Mevcut liste varsa ondan başlar; anlaşılamayan satırlar da korunur. */
  const tr = (typeof Core !== 'undefined' && ST.tp_tours2) ? Core.tourRows(ST.tp_tours2, [...curDepots.map(d => d.key), 'SPEDITION']) : { rows: [], bad: [] };
  data.tours = tr.rows.map(r => ({ tour: r.tour, depot: r.depot, fixed: r.fixed, n: 0, sug: '' }));
  data.badTours = tr.bad;
  data.noTours = false;
  }
  build();
  const STEPS = ['Depolar', 'Turlar', 'Araçlar ve şoförler', 'Çalışma kuralları', 'Hazır'];
  const S_DEP = 0, S_TOUR = 1, S_FLEET = 2, S_RULES = 3;
  let step = 0;
  // Tek depoda bütün turlar zaten o depodan çıkar: adım atlanır
  const skipTours = () => depotKeys().length <= 1;

  const box = document.createElement('div');
  box.className = 'wiz-back';
  box.innerHTML = '<div class="wiz" role="dialog" aria-modal="true" aria-labelledby="wizTitle"><div class="wiz-steps"></div><h2 id="wizTitle"></h2><div class="wiz-body"></div><div class="wiz-err msg err" hidden></div><div class="wiz-nav"><button type="button" class="ghost wiz-later">Sonra yaparım</button><span></span><button type="button" class="wiz-back-btn">Geri</button><button type="button" class="primary wiz-next">İleri</button></div></div>';
  const q = s => box.querySelector(s);

  function depotKeys() { return data.depots.map(d => d.key.trim().toUpperCase()).filter(Boolean); }

  /* ---- Turlar adımı ---- */
  const plzCache = {};
  const loadPlz = cc => plzCache[cc] || (plzCache[cc] = fetch('/app/plz/' + cc + '.json').then(r => r.ok ? r.json() : null).catch(() => null));
  const posOf = (tab, pk) => { if (!tab) return null; const k = String(pk || '').replace(/\s+/g, '').toUpperCase(); const v = tab[k] || (/^\d{4}$/.test(k) && tab['0' + k]) || tab[k.slice(0, 4)] || tab[k.slice(0, 5)]; return v ? { lat: v[0], lng: v[1] } : null; };
  // Depo konumu: adresteki posta kodu + ülke (yaklaşık; öneri için yeter)
  async function depotPos() { const out = {};
    for (const d of data.depots) { const m = String(d.addr).match(/\b(\d{4,5})\b/); if (!m) continue;
      const cc = Core.cc((String(d.addr).split(',').pop() || '').trim()) || Core.guessCc(m[1]) || 'de'; const p = posOf(await loadPlz(cc), m[1]); if (p) out[d.key.trim().toUpperCase()] = p; }
    return out; }
  // Sipariş tablosundan turları bul; her tur için duraklarının çoğunluğunun en yakın olduğu depo önerilir
  async function toursFromGrid(grid) {
    const g = Core.gridToRows(grid, null);
    if (g.map == null || g.map.tur == null) throw new Error(I18N.t('Dosyada "Tur" sütunu bulunamadı. Başlık satırında Tour ya da Tur yazan bir sütun olmalı.'));
    const dp = await depotPos(), keys = Object.keys(dp), by = new Map();
    for (const r of g.rows) { const t = String(r.tur || '').trim(); if (!t) continue; const k = norm(t); if (!by.has(k)) by.set(k, { tour: t, n: 0, votes: {} }); const e = by.get(k); e.n++;
      if (!keys.length) continue; const cc = Core.cc(r.country) || Core.guessCc(r.pk) || 'de', p = posOf(await loadPlz(cc), r.pk); if (!p) continue;
      let best = null, bd = Infinity; for (const key of keys) { const x = Core.hav(p, dp[key]); if (x < bd) { bd = x; best = key; } } e.votes[best] = (e.votes[best] || 0) + 1; }
    let added = 0;
    for (const e of by.values()) { const sug = Object.entries(e.votes).sort((a, b) => b[1] - a[1])[0]; const cur = data.tours.find(t => norm(t.tour) === norm(e.tour));
      if (cur) { cur.n = e.n; cur.sug = sug ? sug[0] : ''; if (!cur.depot && cur.sug) cur.depot = cur.sug; }
      else { data.tours.push({ tour: e.tour, depot: sug ? sug[0] : '', fixed: false, n: e.n, sug: sug ? sug[0] : '' }); added++; } }
    data.tours.sort((a, b) => a.tour.localeCompare(b.tour, 'de'));
    return added; }
  function readFile(f) { return new Promise((ok, no) => { const rd = new FileReader();
    if (/\.xlsx?$/i.test(f.name)) { rd.onload = () => { try { const wb = XLSX.read(rd.result, { type: 'array' }); ok(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }).map(r => r.map(c => typeof c === 'number' ? c : String(c).trim()))); } catch (e) { no(e); } }; rd.readAsArrayBuffer(f); }
    else { rd.onload = () => ok(Core.splitText(rd.result)); rd.readAsText(f); } }); }
  function renderTours(body) {
    const keys = depotKeys();
    const opt = sel => `<option value="">${esc(I18N.t('— depo seçin —'))}</option>` + [...keys, 'SPEDITION', ...(sel && !keys.concat('SPEDITION').some(k => norm(k) === norm(sel)) ? [sel] : [])].map(k => `<option data-noi18n value="${esc(k)}" ${norm(k) === norm(sel) ? 'selected' : ''}>${esc(k)}</option>`).join('');
    body.innerHTML = `<p class="hint">Siparişlerinizde ERP'den gelen bir tur adı varsa (ör. "NORD 1"), her turun hangi depodan çıktığını burada bir kez belirleyin. Program bunu her gün kullanır; listede olmayan yeni bir tur en yakın depodan çıkar.</p>
      <div class="wiz-demo"><p><b>Turları dosyadan bulun:</b> ERP'nizden birkaç günlük sipariş listesini (Excel/CSV, tur sütunuyla) seçin. Program bütün turları listeler ve adreslere göre bir depo önerir; siz yalnız kontrol edersiniz.</p>
        <input type="file" accept=".xlsx,.xls,.csv,.txt" data-tfile aria-label="Sipariş dosyası"><span class="hint" data-tmsg></span></div>
      ${data.tours.length ? `<div style="overflow-x:auto"><table class="wiz-t"><thead><tr><th>Tur</th><th>Depo</th><th title="Sabit tur: bölünmez, yalnız sırası optimize edilir">Sabit</th><th></th></tr></thead><tbody>${data.tours.map((t, i) => `
        <tr><td data-noi18n>${esc(t.tour)}${t.n ? ` <span class="hint">(${t.n})</span>` : ''}</td>
        <td><select data-tdep="${i}">${opt(t.depot)}</select>${t.sug && norm(t.sug) === norm(t.depot) ? ` <span class="hint">${esc(I18N.t('öneri'))}</span>` : ''}</td>
        <td style="text-align:center"><input type="checkbox" data-tfix="${i}" ${t.fixed ? 'checked' : ''}></td>
        <td><button type="button" class="ghost" data-del="${i}" aria-label="Sil">✕</button></td></tr>`).join('')}</tbody></table></div>` : ''}
      <div class="row"><input data-tnew placeholder="${esc(I18N.t('Tur adı elle ekle'))}" maxlength="60" style="max-width:240px"><button type="button" data-tadd>+ Tur ekle</button></div>
      <label class="chk"><input type="checkbox" data-notours ${data.noTours ? 'checked' : ''}> Siparişlerimde tur adı yok (program turları kendisi oluşturur)</label>`;
    body.querySelectorAll('[data-tdep]').forEach(el => el.onchange = () => { data.tours[+el.dataset.tdep].depot = el.value; render(); });
    body.querySelectorAll('[data-tfix]').forEach(el => el.onchange = () => { data.tours[+el.dataset.tfix].fixed = el.checked; });
    body.querySelector('[data-notours]').onchange = e => { data.noTours = e.target.checked; };
    const addT = () => { const inp = body.querySelector('[data-tnew]'), v = inp.value.trim().replace(/\s+/g, ' '); if (!v) return;
      if (!data.tours.some(t => norm(t.tour) === norm(v))) data.tours.push({ tour: v, depot: '', fixed: false, n: 0, sug: '' }); render();
      const n = q('[data-tnew]'); if (n) n.focus(); };
    body.querySelector('[data-tadd]').onclick = addT;
    body.querySelector('[data-tnew]').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addT(); } };
    body.querySelector('[data-tfile]').onchange = async e => { const f = e.target.files[0]; if (!f) return; const msg = body.querySelector('[data-tmsg]'); msg.textContent = ' ' + I18N.t('Okunuyor…');
      try { const n = await toursFromGrid(await readFile(f)); data.noTours = false; render(); const m = q('[data-tmsg]'); if (m) m.textContent = ' ' + I18N.f('{0} yeni tur bulundu.', n); }
      catch (x) { msg.textContent = ''; q('.wiz-err').textContent = x.message; q('.wiz-err').hidden = false; } };
  }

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
    } else if (step === S_TOUR) {
      renderTours(body);
    } else if (step === S_FLEET) {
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
    } else if (step === S_RULES) {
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
      if (step === S_TOUR) return;
      const list = step === 0 ? data.depots : data.fleet, it = list[+el.dataset.i];
      it[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value;
    }));
    body.querySelectorAll('[data-r]').forEach(el => el.addEventListener('input', () => { data.rules[el.dataset.r] = el.value; }));
    body.querySelectorAll('[data-del]').forEach(el => el.onclick = () => { (step === 0 ? data.depots : step === S_TOUR ? data.tours : data.fleet).splice(+el.dataset.del, 1); render(); });
    const demo = body.querySelector('[data-demo]');
    if (demo) demo.onclick = async () => {
      demo.disabled = true;
      try { await window.loadDemo(); } catch (x) { q('.wiz-err').textContent = x.message; q('.wiz-err').hidden = false; demo.disabled = false; }
    };
    const add = step === S_TOUR ? null : body.querySelector('[data-add]');
    if (add) add.onclick = () => {
      if (step === 0) data.depots.push({ key: '', addr: '', plan: true });
      else data.fleet.push({ plate: '', cap: '', depo: depotKeys()[0] || '', drivers: '', on: true });
      render();
      const ins = body.querySelectorAll('tbody tr:last-child input'); if (ins[0]) ins[0].focus();
    };
    const first = body.querySelector('input'); if (first && step < S_RULES + 1 && step !== S_TOUR) first.focus();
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
      // depo adı değiştiyse turlar ve araçlar yeni adı alır (satırın ilk adı orig'de)
      // önce eşleme kurulur, sonra tek geçişte uygulanır (A↔B yer değiştirmesi de doğru çalışır)
      const ren = new Map(); ds.forEach(d => { const nk = d.key.trim().toUpperCase(); if (d.orig && norm(d.orig) !== norm(nk)) ren.set(norm(d.orig), nk); d.orig = nk; });
      if (ren.size) { data.tours.forEach(t => { const x = ren.get(norm(t.depot)); if (x) t.depot = x; }); data.fleet.forEach(v => { const x = ren.get(norm(v.depo)); if (x) v.depo = x; }); }
    }
    if (step === S_TOUR && !data.noTours) {
      const ok = [...depotKeys(), 'SPEDITION'].map(norm), miss = data.tours.filter(t => !t.depot || !ok.includes(norm(t.depot)));
      if (miss.length) return I18N.f('Her tura bir depo seçin. Depo seçilmemiş tur: {0}', miss.map(t => t.tour).join(', '));
    }
    if (step === S_FLEET) {
      const vs = data.fleet.filter(v => v.plate.trim() || String(v.cap).trim() || v.drivers.trim());
      if (!vs.length) return 'En az bir araç girin.';
      for (const v of vs) {
        if (!v.plate.trim()) return 'Her aracın plakası olmalı.';
        if (!(+v.cap > 0)) return `${v.plate} için kapasiteyi kg olarak yazın.`;
        if (!v.drivers.trim()) return `${v.plate} aracını kullanabilen en az bir şoför yazın.`;
      }
      data.fleet = vs;
    }
    if (step === S_RULES) {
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
    if (!skipTours() && !data.noTours && data.tours.length) {
      const head = document.documentElement.dataset.dil === 'tr' ? 'TUR\tDEPO\tSABİT' : 'TOUR\tDEPOT\tFEST';
      body.tp_tours2 = [head, ...data.tours.map(t => [t.tour, keys.find(k => norm(k) === norm(t.depot)) || t.depot, t.fixed ? 'x' : ''].join('\t').replace(/\t$/, '')), ...(data.badTours || [])].join('\n');
    }
    if (!ST.tp_absent) body.tp_absent = [];
    const res = await fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'app' }, body: JSON.stringify(body) });
    if (res.status === 401) { location.href = '/anmelden'; return; }
    if (!res.ok) throw new Error('Kaydedilemedi (' + res.status + '). Tekrar deneyin.');
    location.reload();
  }

  q('.wiz-next').onclick = async () => {
    const e = check();
    if (e) { q('.wiz-err').textContent = e; q('.wiz-err').hidden = false; return; }
    if (step < STEPS.length - 1) { step++; if (step === S_TOUR && skipTours()) step++; render(); return; }
    q('.wiz-next').disabled = true;
    try { await save(); } catch (x) { q('.wiz-err').textContent = x.message; q('.wiz-err').hidden = false; q('.wiz-next').disabled = false; }
  };
  q('.wiz-back-btn').onclick = () => { if (step > 0) { step--; if (step === S_TOUR && skipTours()) step--; render(); } };
  q('.wiz-later').onclick = () => { box.remove(); };

  function open() { build(); step = 0; render(); document.body.appendChild(box); }
  window.openSetupWizard = open;
  const link = $('wizLink'); if (link) link.onclick = e => { e.preventDefault(); open(); };

  // İlk giriş: depo yoksa ve kurulum yapılmadıysa kendiliğinden açılır
  if (!ST.tp_setup_done && !curDepots.length) open();
})();
