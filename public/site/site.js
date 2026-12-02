/* Tanıtım sitesi hareketleri: kaydırınca belirme, canlı harita, otomatik ilerleyen adımlar. Hareket azaltma tercihine uyar. */
(() => {
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const all = (s, r = document) => [...r.querySelectorAll(s)];

  // başlık gölgesi
  const head = document.querySelector('header.top');
  const onScroll = () => head && head.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // kaydırınca belirme, kardeşler arasında kademeli
  const rev = all('.reveal');
  rev.forEach(el => { const sib = all(':scope > .reveal', el.parentElement); const i = sib.indexOf(el); if (i > 0) el.style.setProperty('--rd', Math.min(i, 6) * 0.08 + 's'); });
  if (RM || !('IntersectionObserver' in window)) rev.forEach(el => el.classList.add('in'));
  else {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    rev.forEach(el => io.observe(el));
  }

  // canlı harita: çizim bitince durum ve kapasite çubukları; fareyle hafif eğim
  const map = document.getElementById('karte');
  if (map) {
    const svg = map.querySelector('svg');
    if (RM) { map.classList.add('done'); try { svg.pauseAnimations(); } catch (e) {} }
    else setTimeout(() => map.classList.add('done'), 3400);
    if (!RM && matchMedia('(hover: hover)').matches) {
      map.addEventListener('mousemove', e => { const r = map.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        map.style.setProperty('--ry', (x * 6).toFixed(2) + 'deg'); map.style.setProperty('--rx', (-y * 6).toFixed(2) + 'deg'); });
      map.addEventListener('mouseleave', () => { map.style.removeProperty('--ry'); map.style.removeProperty('--rx'); });
    }
  }

  // kartlarda imleci izleyen ışık
  all('.card').forEach(c => c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px'); }));

  // adımlar: sekmeler, kendiliğinden ilerler; üzerine gelince durur
  all('[data-stepper]').forEach(st => {
    const tabs = all('[role=tab]', st), DUR = 5200; let cur = 0, timer = null, visible = false, hover = false;
    st.style.setProperty('--dur', DUR + 'ms');
    const schedule = () => { clearTimeout(timer); st.classList.toggle('paused', hover || !visible || RM); if (!RM && visible && !hover) timer = setTimeout(() => show(cur + 1), DUR); };
    const show = (i, focus) => {
      cur = (i + tabs.length) % tabs.length;
      tabs.forEach((t, k) => { const on = k === cur, p = document.getElementById(t.getAttribute('aria-controls'));
        t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; p.hidden = !on; p.classList.toggle('on', on);
        const bar = t.querySelector('.prog'); if (bar) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; } });
      if (focus) tabs[cur].focus();
      schedule();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(i));
      t.addEventListener('keydown', e => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); show(cur + d, true); } });
    });
    st.addEventListener('mouseenter', () => { hover = true; schedule(); });
    st.addEventListener('mouseleave', () => { hover = false; show(cur); });
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { const v = es[0].isIntersecting; if (v !== visible) { visible = v; v ? show(cur) : schedule(); } }, { threshold: 0.3 }).observe(st);
    else visible = true;
    show(0);
  });
})();
