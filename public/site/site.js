/* Tanıtım sitesi hareketleri: kaydırınca belirme, canlı harita, adım sekmeleri. Hareket azaltma tercihine uyar.
   Bu dosya yüklenmezse sayfa tam ve okunur kalır: gizleme sınıfı (.js) yalnız burada eklenir. */
(() => {
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const IO = 'IntersectionObserver' in window;
  const all = (s, r = document) => [...r.querySelectorAll(s)];

  // başlık gölgesi
  const head = document.querySelector('header.top');
  const onScroll = () => head && head.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // kaydırınca belirme: ekranda olanlar hemen görünür (yanıp sönme olmaz), aşağıdakiler kaydırınca kademeli gelir
  const rev = all('.reveal');
  rev.forEach(el => { const sib = all(':scope > .reveal', el.parentElement); const i = sib.indexOf(el); if (i > 0) el.style.setProperty('--rd', Math.min(i, 6) * 0.08 + 's'); });
  if (RM || !IO) rev.forEach(el => el.classList.add('in'));
  else {
    rev.forEach(el => { if (el.getBoundingClientRect().top < innerHeight) el.classList.add('in'); });
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    rev.forEach(el => el.classList.contains('in') || io.observe(el));
  }
  document.documentElement.classList.add('js');

  // canlı harita
  const map = document.getElementById('karte');
  if (map) {
    if (RM) map.classList.add('done');
    else setTimeout(() => map.classList.add('done'), 3400);
    if (!RM && matchMedia('(hover: hover)').matches) {
      map.addEventListener('mousemove', e => { const r = map.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        map.style.setProperty('--ry', (x * 6).toFixed(2) + 'deg'); map.style.setProperty('--rx', (-y * 6).toFixed(2) + 'deg'); });
      map.addEventListener('mouseleave', () => { map.style.removeProperty('--ry'); map.style.removeProperty('--rx'); });
    }
  }

  // sürekli animasyonlar ekran dışındayken ya da sekme arkadayken durur
  if (!RM && IO) {
    const loops = all('.hero, .ticker, .cta-box');
    const state = new Map();
    const apply = () => loops.forEach(el => el.classList.toggle('off', document.hidden || !state.get(el)));
    const lo = new IntersectionObserver(es => { es.forEach(e => state.set(e.target, e.isIntersecting)); apply(); });
    loops.forEach(el => lo.observe(el));
    document.addEventListener('visibilitychange', apply);
  }

  // kartlarda imleci izleyen ışık
  all('.card').forEach(c => c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px'); }));

  // kaydırınca ilerleyen teslimat aracı: rota ilk ekranın ortasından başlar, kenar boşluklarından bölüm bölüm iner.
  // Yalnız transform ve stroke-dashoffset değişir; boyut değişince (pencere, SSS açılması) rota yeniden çizilir.
  const main = document.querySelector('main'), hero = document.querySelector('.hero');
  if (main && hero && window.SVGElement && 'ResizeObserver' in window) {
    const NS = 'http://www.w3.org/2000/svg', el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
    const svg = el('svg', { class: 'route-layer', 'aria-hidden': 'true', focusable: 'false' });
    const base = el('path', { class: 'rl-base' }), lane = el('path', { class: 'rl-lane' }), done = el('path', { class: 'rl-done' });
    const stopsG = el('g', {}), depot = el('g', {});
    // üstten görünüş, genel bir teslimat kamyoneti (marka yok); +x yönüne bakar
    const van = el('g', { class: 'rl-van' });
    van.innerHTML = '<g class="rl-body">'
      + '<rect x="-25" y="-12" width="50" height="24" rx="5" fill="var(--accent)" stroke="#17212b" stroke-width="1.5"/>'
      + '<rect x="-21" y="-8" width="28" height="16" rx="2" fill="none" stroke="#17212b" stroke-opacity=".25"/>'
      + '<path d="M11 -10.5 h7 q5 0 5 5 v11 q0 5 -5 5 h-7 z" fill="#17212b" fill-opacity=".85"/>'
      + '<rect x="9" y="-15" width="4" height="4" rx="1" fill="#17212b"/><rect x="9" y="11" width="4" height="4" rx="1" fill="#17212b"/></g>';
    svg.append(base, lane, done, stopsG, depot, van);
    main.prepend(svg); document.documentElement.classList.add('route');
    let total = 0, samples = [], marks = [], cur = -1, target = 0, raf = 0;
    const top = e => { let y = 0; for (let n = e; n && n !== main; n = n.offsetParent) y += n.offsetTop; return y; };
    function build() {
      const W = main.clientWidth, H = main.offsetHeight, wrapW = Math.min(1120, W), gut = (W - wrapW) / 2;
      // araç ve çizgi yalnız içeriğin solundaki/sağındaki boşlukta kalır: dar ekranda küçülür
      const w0 = main.querySelector(':scope > section .wrap'), padL = w0 ? parseFloat(getComputedStyle(w0).paddingLeft) || 16 : 16;
      const free = Math.max(10, gut + padL - 4), vs = Math.min(1, free / 32), L = free > 100 ? gut - 44 : free / 2, R = W - L;
      svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.style.height = H + 'px';
      van.firstChild.setAttribute('transform', `scale(${vs.toFixed(2)})`);
      base.style.strokeWidth = Math.min(8, Math.max(4, free / 3)); done.style.strokeWidth = Math.min(4, Math.max(2.5, free / 5));
      const hb = top(hero) + hero.offsetHeight, padB = parseFloat(getComputedStyle(hero).paddingBottom) || 40;
      const sx = W / 2, sy = hb - padB * .5;
      const secs = [...main.querySelectorAll(':scope > section')].filter(s => s !== hero && !s.classList.contains('cta'));
      const cta = main.querySelector('.cta-box');
      let x = sx, y = sy, side = L, d = `M${sx} ${sy}`; marks = [];
      const curve = (x2, y2) => { const ym = (y + y2) / 2; d += ` C${x} ${ym} ${x2} ${ym} ${x2} ${y2}`; x = x2; y = y2; };
      curve(L, hb - 6);                                   // ilk ekranın ortasından sol kenara
      secs.forEach((s, i) => {
        const st = top(s), pad = parseFloat(getComputedStyle(s).paddingTop) || 40;
        if (i === 0) { d += ` L${x} ${st + pad * .2}`; y = st + pad * .2; marks.push([x, y]); return; }
        side = side === L ? R : L;
        d += ` L${x} ${st + 6}`; y = st + 6;              // kenardan bölümün üst boşluğuna in
        curve(side, st + pad * .7);                       // boşlukta karşı kenara geç
        marks.push([x, y]);
      });
      if (cta) { const cy = top(cta) - 18; d += ` L${x} ${cy - 60}`; y = cy - 60; curve(W / 2, cy); }
      [base, lane, done].forEach(p => p.setAttribute('d', d));
      total = base.getTotalLength();
      done.style.strokeDasharray = `${total} ${total}`;
      samples = []; for (let l = 0; l <= total; l += 6) { const p = base.getPointAtLength(l); samples.push([l, p.x, p.y]); }
      // durak noktaları ve çıkış deposu
      stopsG.textContent = ''; marks = marks.map(([mx, my]) => { const c = el('circle', { class: 'rl-stop', cx: mx, cy: my, r: Math.min(7, Math.max(3.5, free / 3.4)) }); stopsG.append(c); return [lenAtY(my), c]; });
      depot.innerHTML = `<rect class="rl-depot" x="${sx - 9}" y="${sy - 9}" width="18" height="18" rx="4"/>`;
      cur = -1; update();
    }
    function lenAtY(yy) { let lo = 0, hi = samples.length - 1; if (!hi) return 0;
      while (lo < hi) { const m = (lo + hi) >> 1; if (samples[m][2] < yy) lo = m + 1; else hi = m; } return samples[lo][0]; }
    function place(len) {
      const i = Math.min(samples.length - 1, Math.round(len / 6)), j = Math.min(samples.length - 1, i + 1), k = Math.max(0, i - 1);
      const [, x, y] = samples[i], a = Math.atan2(samples[j][2] - samples[k][2], samples[j][1] - samples[k][1]) * 180 / Math.PI;
      van.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(j === k ? 90 : a).toFixed(1)})`);
      done.style.strokeDashoffset = (total - len).toFixed(1);
      for (const [ml, c] of marks) { const on = len >= ml - 2; if (c.classList.contains('on') !== on) c.classList.toggle('on', on); }
    }
    function update() {
      if (!samples.length) return;
      const mainTop = main.getBoundingClientRect().top;
      target = lenAtY(innerHeight * .62 - mainTop);
      if (RM || cur < 0) { cur = target; place(cur); return; }
      if (!raf) raf = requestAnimationFrame(step);
    }
    function step() { raf = 0; const dl = target - cur; cur = Math.abs(dl) < .5 ? target : cur + dl * .2; place(cur); if (cur !== target) raf = requestAnimationFrame(step); }
    addEventListener('scroll', update, { passive: true });
    let rt = 0; new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(build, 120); }).observe(main);
    build();
  }

  // adım sekmeleri: kendiliğinden ilerler; üzerine gelince, odaklanınca ya da düğmeyle durur (WCAG 2.2.2)
  all('[data-stepper]').forEach(st => {
    const tabs = all('[role=tab]', st), DUR = 5200;
    const btn = st.parentElement.querySelector('[data-play]');
    let cur = 0, timer = null, visible = !IO, hover = false, focus = false, stopped = RM;
    st.style.setProperty('--dur', DUR + 'ms');
    const running = () => !stopped && visible && !hover && !focus && !document.hidden;
    const schedule = () => { clearTimeout(timer); st.classList.toggle('paused', !running()); if (running()) timer = setTimeout(() => show(cur + 1), DUR); };
    const show = (i, moveFocus) => {
      cur = (i + tabs.length) % tabs.length;
      tabs.forEach((t, k) => { const on = k === cur, p = document.getElementById(t.getAttribute('aria-controls'));
        t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; p.hidden = !on; p.classList.toggle('on', on);
        const bar = t.querySelector('.prog'); if (bar) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; } });
      if (moveFocus) tabs[cur].focus();
      schedule();
    };
    const KEYS = { ArrowDown: c => c + 1, ArrowRight: c => c + 1, ArrowUp: c => c - 1, ArrowLeft: c => c - 1, Home: () => 0, End: () => tabs.length - 1 };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(i));
      t.addEventListener('keydown', e => { const f = KEYS[e.key]; if (f) { e.preventDefault(); show(f(cur), true); } });
    });
    st.addEventListener('mouseenter', () => { hover = true; schedule(); });
    st.addEventListener('mouseleave', () => { hover = false; show(cur); });
    st.addEventListener('focusin', () => { focus = true; schedule(); });
    st.addEventListener('focusout', e => { if (!st.contains(e.relatedTarget)) { focus = false; show(cur); } });
    document.addEventListener('visibilitychange', schedule);
    if (btn) {
      const label = () => { btn.textContent = stopped ? 'Automatischen Wechsel starten' : 'Automatischen Wechsel anhalten'; };
      btn.addEventListener('click', () => { stopped = !stopped; label(); stopped ? schedule() : show(cur); });
      label();
    }
    if (IO) new IntersectionObserver(es => { const v = es[0].isIntersecting; if (v !== visible) { visible = v; v ? show(cur) : schedule(); } }, { threshold: 0.3 }).observe(st);
    show(0);
  });
})();
