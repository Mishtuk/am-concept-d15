// Home news row: it slides on its own, one reel every 6.5 s over 1.2 s (no flashing), and stops while a pointer is over it, focus is inside it,
// the row is off-screen, the tab is hidden or the visitor pressed Pause (WCAG 2.2.2). Reduced motion: nothing moves by itself, and the Pause button is
// not shown; Previous / Next still work. Without JS the row is a plain scrollable list and the controls stay hidden.
const row = document.querySelector('[data-reels]');
if (row) {
  const list = row.querySelector('.reels-scroll'), ctl = row.querySelector('.reels-ctl');
  const prev = row.querySelector('[data-reels-prev]'), next = row.querySelector('[data-reels-next]'), play = row.querySelector('[data-reels-play]');
  const rm = matchMedia('(prefers-reduced-motion: reduce)');
  const STEP_MS = 6500, MOVE_MS = 1200;
  let paused = false, over = false, inside = false, onScreen = false, hold = 0, timer = 0, anim = 0;
  const step = () => (list.firstElementChild ? list.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(list).columnGap || 0) : list.clientWidth);
  const atEnd = () => list.scrollLeft + list.clientWidth >= list.scrollWidth - 1;
  const sync = () => {
    ctl.hidden = list.scrollWidth <= list.clientWidth + 1;
    prev.setAttribute('aria-disabled', String(list.scrollLeft <= 1));
    next.setAttribute('aria-disabled', String(atEnd()));
  };
  // our own eased slide: the native smooth scroll is shorter, and a snap fights a slow move, so snapping is off while it runs
  const slideTo = (x) => {
    cancelAnimationFrame(anim);
    const from = list.scrollLeft, d = x - from, t0 = performance.now();
    list.style.scrollSnapType = 'none';
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / MOVE_MS), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      list.scrollLeft = from + d * e;
      if (k < 1) anim = requestAnimationFrame(tick); else list.style.scrollSnapType = '';
    };
    anim = requestAnimationFrame(tick);
  };
  const advance = () => slideTo(atEnd() ? 0 : Math.min(list.scrollLeft + step(), list.scrollWidth - list.clientWidth));
  const paint = () => {
    if (!play) return;
    play.hidden = rm.matches;
    play.textContent = paused ? 'Play' : 'Pause';
    play.setAttribute('aria-label', paused ? 'Play news row' : 'Pause news row');
    list.setAttribute('aria-live', paused || over || inside ? 'polite' : 'off');
  };
  const schedule = () => {
    clearTimeout(timer);
    const ok = !rm.matches && !paused && !over && !inside && onScreen && !document.hidden && !ctl.hidden;
    if (ok) timer = setTimeout(() => { if (performance.now() < hold) schedule(); else { advance(); schedule(); } }, STEP_MS);
  };
  const manual = (dir) => (e) => {
    if (e.currentTarget.getAttribute('aria-disabled') === 'true') return;
    cancelAnimationFrame(anim); list.style.scrollSnapType = '';
    hold = performance.now() + STEP_MS;   // a press holds the auto-advance for one more step
    list.scrollBy({ left: dir * step(), behavior: rm.matches ? 'auto' : 'smooth' });
    schedule();
  };
  prev.addEventListener('click', manual(-1));
  next.addEventListener('click', manual(1));
  play?.addEventListener('click', () => { paused = !paused; paint(); schedule(); });
  row.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { over = true; schedule(); } });
  row.addEventListener('pointerleave', () => { over = false; schedule(); });
  row.addEventListener('focusin', () => { inside = true; paint(); schedule(); });
  row.addEventListener('focusout', (e) => { if (!row.contains(e.relatedTarget)) { inside = false; paint(); schedule(); } });
  list.addEventListener('touchstart', () => { cancelAnimationFrame(anim); list.style.scrollSnapType = ''; hold = performance.now() + 2 * STEP_MS; }, { passive: true });
  list.addEventListener('scroll', sync, { passive: true });
  new ResizeObserver(() => { sync(); schedule(); }).observe(list);
  new IntersectionObserver((es) => { onScreen = es[es.length - 1].isIntersecting; schedule(); }, { threshold: 0.4 }).observe(row);
  document.addEventListener('visibilitychange', schedule);
  rm.addEventListener('change', () => { paint(); schedule(); });
  sync(); paint();
}
