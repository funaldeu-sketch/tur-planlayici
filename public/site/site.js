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
