/* Analiz (Auswertung) ekranı: /api/analiz verisinden göstergeler, uyarılar, gidişat grafikleri, depo/tur tabloları.
   Veri gün arşivinin adressiz özet katmanından gelir (2 yıl). Planlama motoruna dokunmaz. */
(function () {
  const $ = id => document.getElementById(id);
  const view = $('viewStats'); if (!view) return;
  const t = s => (window.I18N ? I18N.t(s) : s);
  const f = (k, ...a) => (window.I18N ? I18N.f(k, ...a) : k.replace(/\{(\d)\}/g, (_, i) => (a[+i] == null ? '' : a[+i])));
  const fmt = (v, d = 0) => (v == null || !Number.isFinite(+v) ? '–' : Number(v).toLocaleString('de-DE', { maximumFractionDigits: d, minimumFractionDigits: d }));
  const DE = !(window.I18N && I18N.lang === 'tr');
  const dshort = iso => { try { return new Intl.DateTimeFormat(DE ? 'de-DE' : 'tr-TR', { day: 'numeric', month: 'numeric' }).format(new Date(iso + 'T12:00:00')); } catch (e) { return iso; } };
  const dlong = iso => { try { return new Intl.DateTimeFormat(DE ? 'de-DE' : 'tr-TR', { day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(iso + 'T12:00:00')); } catch (e) { return iso; } };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const NS = 'http://www.w3.org/2000/svg', svg = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };

  let tage = 7, data = null, loading = false, note = '';
  try { const v = +localStorage.getItem('tp_ana_tage'); if ([7, 30, 365].includes(v)) tage = v; } catch (e) {}
  const seg = [...view.querySelectorAll('.seg button')];
  const mark = () => seg.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.tage === tage)));
  seg.forEach(b => b.onclick = () => { tage = +b.dataset.tage; mark(); try { localStorage.setItem('tp_ana_tage', String(tage)); } catch (e) {} load(); });
  mark();

  function msg(text, cls) { const m = $('anaMsg'); m.hidden = !text; m.className = 'msg ' + (cls || ''); m.textContent = text || ''; }

  async function load() {
    if (loading) return; loading = true; msg(t('Yükleniyor…'));
    try {
      const r = await fetch('/api/analiz?tage=' + tage); const j = await r.json().catch(() => ({}));
      if (r.status === 403 && j.locked) { tage = 7; mark(); loading = false; note = t('30 gün ve 12 ay Standard paketinde. Start paketinde son 7 gün görünür.'); return load(); }
      if (!r.ok) throw new Error(j.error || r.status);
      data = j; msg(''); render(); if (note) { msg(note, 'warn'); note = ''; }
    } catch (e) { msg(t('Analiz yüklenemedi.') + ' ' + (e.message || ''), 'err'); }
    loading = false;
  }

  /* ---------- göstergeler ---------- */
  const KPIS = [
    { k: 'eurKg', label: 'Maliyet / kg', unit: '€', d: 3, better: -1, hint: 'Tahmini tur maliyeti bölü teslim edilen kg' },
    { k: 'kmT', label: 'km / ton', unit: 'km', d: 1, better: -1, hint: 'Bir ton mal için sürülen km' },
    { k: 'kgStop', label: 'kg / durak', unit: 'kg', d: 0, better: 1, hint: 'Durak başına ortalama teslimat' },
    { k: 'util', label: 'Doluluk', unit: '%', d: 0, better: 1, hint: 'Yük / araç kapasitesi' },
    { k: 'stopsTour', label: 'Durak / tur', unit: '', d: 1, better: 1, hint: 'Tur başına durak' },
  ];
  function delta(now, prev, better) {
    if (now == null || prev == null || !prev) return null;
    const p = (now / prev - 1) * 100; if (!Number.isFinite(p)) return null;
    const good = Math.abs(p) < 1 ? 'flat' : (p > 0) === (better > 0) ? 'good' : 'bad';
    return { p, good };
  }
  function renderKpis() {
    const box = $('anaKpis'); box.textContent = ''; const N = data.now, P = data.prev;
    KPIS.forEach(o => {
      const c = el('div', 'ana-kpi'); c.title = t(o.hint);
      c.appendChild(el('span', 'label', t(o.label)));
      const v = el('b', null, N[o.k] == null ? '–' : fmt(N[o.k], o.d) + (o.unit ? ' ' + o.unit : '')); c.appendChild(v);
      const dl = delta(N[o.k], P && P[o.k], o.better);
      const s = el('span', 'ana-delta ' + (dl ? dl.good : 'none'));
      s.textContent = dl ? (dl.p > 0 ? '▲ +' : dl.p < 0 ? '▼ ' : '● ') + fmt(dl.p, 0) + ' % ' + t('önceki döneme göre') : t('karşılaştırma yok');
      c.appendChild(s);
      if (o.k === 'eurKg' && data.target) c.appendChild(el('span', 'ana-target', f('Hedef (son 90 gün ort.): {0} €', fmt(data.target, 3))));
      box.appendChild(c);
    });
    const tot = el('div', 'ana-kpi ana-tot');
    [['Turlar', fmt(N.tours)], ['Duraklar', fmt(N.stops)], ['kg', fmt(N.kg)], ['km', fmt(N.km)], ['Maliyet', fmt(N.cost) + ' €'], ['Planlanan gün', fmt(N.days)]]
      .forEach(([a, b]) => { const r = el('div'); r.append(el('span', 'label', t(a)), el('b', null, b)); tot.appendChild(r); });
    box.appendChild(tot);
  }

  /* ---------- uyarılar ---------- */
  function card(title, sub, items, empty, row) {
    const c = el('div', 'ana-alert' + (items.length ? ' has' : '')); const h = el('div', 'ana-alert-h');
    h.append(el('b', null, title), el('span', 'ana-count', String(items.length))); c.appendChild(h);
    if (sub) c.appendChild(el('p', 'hint', sub));
    if (!items.length) { c.appendChild(el('p', 'ana-ok', '✓ ' + empty)); return c; }
    const ul = el('ul'); items.slice(0, 8).forEach(x => ul.appendChild(row(x))); c.appendChild(ul);
    if (items.length > 8) { const more = el('details'); more.appendChild(el('summary', null, f('{0} tane daha', items.length - 8))); const u2 = el('ul'); items.slice(8).forEach(x => u2.appendChild(row(x))); more.appendChild(u2); c.appendChild(more); }
    return c;
  }
  const li = (main, side) => { const l = el('li'); l.append(el('span', 'ana-li-main', main), el('span', 'ana-li-side', side)); return l; };
  function renderAlerts() {
    const box = $('anaAlerts'); box.textContent = ''; const A = data.alerts;
    // geçmiş henüz yetmiyorsa kontrolün neden boş olduğu söylenir
    const histDays = data.firstDay ? Math.round((new Date(data.to + 'T12:00:00Z') - new Date(data.firstDay + 'T12:00:00Z')) / 864e5) + 1 : 0;
    const need = w => f('Bu kontrol için {0} haftalık veri gerekir (şu an {1} gün).', w, histDays);
    box.appendChild(card(t('Sipariş vermeyen düzenli müşteriler'), t('Son 4 haftanın en az 3\'ünde sipariş verdi, son 7 günde vermedi.'), A.missing, histDays < 28 ? need(4) : A.quiet ? t('Son 7 günde normalden çok az teslimat günü var (tatil?); bu kontrol atlandı.') : t('Düzenli müşterilerin hepsi sipariş verdi.'),
      x => li(x.name || x.cust, f('son: {0} · ort. {1} kg', dshort(x.last), fmt(x.avgKg)))));
    box.appendChild(card(t('Hacmi düşen müşteriler'), t('Son 4 hafta, önceki 8 haftanın 4 haftalık ortalamasından en az %30 az.'), A.falling, histDays < 84 ? need(12) : t('Belirgin düşüş yok.'),
      x => li(x.name || x.cust, f('{0} kg → {1} kg ({2} %)', fmt(x.before), fmt(x.now), fmt(x.pct)))));
    box.appendChild(card(t('Pahalı turlar'), data.target ? f('Maliyet / kg hedefin 1,5 katından fazla (hedef {0} €).', fmt(data.target, 3)) : t('Hedef için en az 10 günlük veri gerekir.'), A.expensive, data.target ? t('Hedefin çok üstünde tur yok.') : t('Henüz hedef yok.'),
      x => li(`${dshort(x.day)} · ${x.depot} · ${x.tour}`, f('{0} €/kg · {1} kg', fmt(x.eurKg, 3), fmt(x.kg)))));
    box.appendChild(card(t('Birleştirilebilecek turlar'), f('Aynı gün aynı depodan, ikisi de yarıdan az dolu; toplam yük büyük araca, toplam süre {0} saate sığıyor.', fmt(A.maxH, 1)), A.merge, t('Birleştirme adayı yok.'),
      x => li(`${dshort(x.day)} · ${x.depot} · ${x.tours.join(' + ')}`, f('{0} / {1} kg · küçük tur {2} €', fmt(x.kg), fmt(x.cap), fmt(x.cost)))));
  }

  /* ---------- gidişat: iki ayrı küçük grafik (iki ayrı ölçek, tek eksen) ---------- */
  function chart(points, key, title, unit, d, target) {
    const wrap = el('figure', 'ana-chart'); wrap.appendChild(el('figcaption', null, title));
    const pts = points.filter(p => p[key] != null);
    if (pts.length < 2) { wrap.appendChild(el('p', 'hint', t('Grafik için en az 2 gün veri gerekir.'))); return wrap; }
    const W = 520, H = 180, L = 46, R = 12, T = 12, B = 26;
    const vals = pts.map(p => p[key]).concat(target ? [target] : []);
    let lo = Math.min(...vals), hi = Math.max(...vals); if (lo === hi) { lo *= 0.9; hi = hi * 1.1 || 1; }
    const pad = (hi - lo) * 0.12; lo = Math.max(0, lo - pad); hi += pad;
    const X = i => L + (pts.length === 1 ? 0 : i * (W - L - R) / (pts.length - 1)), Y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ana-svg', role: 'img', 'aria-label': title });
    for (let g = 0; g <= 3; g++) { const v = lo + (hi - lo) * g / 3, y = Y(v);
      s.appendChild(svg('line', { x1: L, x2: W - R, y1: y, y2: y, class: 'ana-grid' }));
      const tx = svg('text', { x: L - 6, y: y + 4, class: 'ana-ax', 'text-anchor': 'end' }); tx.textContent = fmt(v, d); s.appendChild(tx); }
    const step = Math.max(1, Math.ceil(pts.length / 6));
    pts.forEach((p, i) => { if (i % step && i !== pts.length - 1) return; const tx = svg('text', { x: X(i), y: H - 8, class: 'ana-ax', 'text-anchor': 'middle' }); tx.textContent = dshort(p.x); s.appendChild(tx); });
    if (target) { const y = Y(target); s.appendChild(svg('line', { x1: L, x2: W - R, y1: y, y2: y, class: 'ana-target-line' }));
      const tx = svg('text', { x: W - R, y: y - 5, class: 'ana-ax', 'text-anchor': 'end' }); tx.textContent = t('hedef'); s.appendChild(tx); }
    s.appendChild(svg('path', { d: pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p[key]).toFixed(1)).join(' '), class: 'ana-line' }));
    pts.forEach((p, i) => s.appendChild(svg('circle', { cx: X(i), cy: Y(p[key]), r: pts.length > 40 ? 2 : 4, class: 'ana-dot' })));
    // üzerine gelince dikey çizgi + değer kutusu
    const cross = svg('line', { y1: T, y2: H - B, class: 'ana-cross', visibility: 'hidden' }); s.appendChild(cross);
    const tip = el('div', 'ana-tip'); tip.hidden = true;
    const hit = svg('rect', { x: L, y: 0, width: W - L - R, height: H, fill: 'transparent' }); s.appendChild(hit);
    const move = e => { const b = s.getBoundingClientRect(), x = (e.clientX - b.left) * W / b.width;
      let i = Math.round((x - L) / ((W - L - R) / Math.max(1, pts.length - 1))); i = Math.max(0, Math.min(pts.length - 1, i)); const p = pts[i];
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
      tip.hidden = false; tip.textContent = `${dlong(p.x)}${data.days > 60 ? ' (' + t('hafta') + ')' : ''}: ${fmt(p[key], d)} ${unit} · ${fmt(p.kg)} kg`;
      tip.style.left = Math.min(b.width - 10, Math.max(10, X(i) * b.width / W)) + 'px'; };
    hit.addEventListener('pointermove', move); hit.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; });
    const box = el('div', 'ana-plot'); box.append(s, tip); wrap.appendChild(box);
    return wrap;
  }
  function renderCharts() {
    const box = $('anaCharts'); box.textContent = ''; const w = data.days > 60;
    box.appendChild(chart(data.trend, 'eurKg', t(w ? 'Maliyet / kg (haftalık)' : 'Maliyet / kg (günlük)'), '€/kg', 3, data.target));
    box.appendChild(chart(data.trend, 'kmT', t(w ? 'km / ton (haftalık)' : 'km / ton (günlük)'), 'km/t', 1, null));
  }

  /* ---------- tablolar (sütun başlığına tıklayınca sıralanır) ---------- */
  function table(id, title, rows) {
    const tb = $(id); tb.textContent = '';
    const cols = [[title, 'name', 0], [t('Turlar'), 'tours', 0], ['kg', 'kg', 0], ['km', 'km', 0], [t('Maliyet') + ' €', 'cost', 0], ['€/kg', 'eurKg', 3], ['km/t', 'kmT', 1], [t('Doluluk') + ' %', 'util', 0]];
    let sk = tb.dataset.sort || 'cost', dir = +(tb.dataset.dir || -1);
    const draw = () => {
      tb.textContent = ''; const th = el('thead'), hr = el('tr');
      cols.forEach(([h, k], i) => { const c = el('th', i ? 'kg' : '', h + (k === sk ? (dir < 0 ? ' ↓' : ' ↑') : '')); c.style.cursor = 'pointer'; c.tabIndex = 0;
        const go = () => { if (sk === k) dir = -dir; else { sk = k; dir = k === 'name' ? 1 : -1; } tb.dataset.sort = sk; tb.dataset.dir = dir; draw(); };
        c.onclick = go; c.onkeydown = e => { if (e.key === 'Enter') go(); }; hr.appendChild(c); });
      th.appendChild(hr); tb.appendChild(th);
      const body = el('tbody');
      if (!rows.length) { const r = el('tr'), c = el('td', 'hint', t('Bu dönemde veri yok.')); c.colSpan = cols.length; r.appendChild(c); body.appendChild(r); }
      rows.slice().sort((a, b) => { const x = a[sk], y = b[sk]; if (typeof x === 'string') return dir * x.localeCompare(y, 'de'); return dir * ((x ?? -1) - (y ?? -1)); })
        .forEach(o => { const r = el('tr'); cols.forEach(([, k, d], i) => r.appendChild(el('td', i ? 'kg' : '', i ? fmt(o[k], d) : o[k]))); body.appendChild(r); });
      tb.appendChild(body); };
    draw();
  }

  function render() {
    const has = data.now.tours > 0;
    $('anaRange').textContent = f('{0} – {1}', dlong(data.from), dlong(data.to)) + (data.firstDay ? ' · ' + f('veri {0} tarihinden beri', dlong(data.firstDay)) : '');
    if (!data.firstDay) { msg(t('Veriler toplanıyor. Rotaları hesapladığınız her gün buraya otomatik eklenir; ilk rakamlar birkaç gün sonra anlamlı olur.'), 'warn'); }
    else if (!has) msg(data.days < 365 ? t('Bu dönemde planlanmış gün yok. Daha uzun bir dönem seçin.') : t('Bu dönemde planlanmış gün yok.'), 'warn');
    renderKpis(); renderAlerts(); renderCharts();
    table('anaDepots', t('Depo'), data.depots); table('anaTours', t('Tur'), data.tours);
  }

  let first = true;
  addEventListener('tp-view', e => { if (e.detail === 'stats' && (first || !data)) { first = false; load(); } else if (e.detail === 'stats') load(); });
})();
