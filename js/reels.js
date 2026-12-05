// Home news slider: a drag slider that loops, with one dot per slide and no buttons and no scrollbar.
// Looping: every slide is placed at (index * step - pos) wrapped modulo (slides * step), so after the last slide comes the first, in the same direction, and the only
//   slide that wraps does so while it is out of sight (the row is always wider than the visible part). No clones, no rewind, at any speed.
// It moves on its own, one slide every 6.5 s over 1.2 s (no flashing). There is no Pause button, so WCAG 2.2.2 is met this way: the auto-advance pauses while the
//   pointer is over the slider or focus is inside it, it STOPS for good as soon as the visitor takes control (drag, wheel, arrow key or a dot), and it is off while the
//   slider is off-screen or the tab is hidden. prefers-reduced-motion: no auto-advance and every move is instant. aria-live is "off" while it plays by itself, "polite" once
//   the visitor drives. Without script the row is a plain scrollable row and the dots stay hidden.
const row = document.querySelector('[data-reels]');
if (row) {
  const view = row.querySelector('.reels-view'), track = row.querySelector('.reels-scroll'), dotBox = row.querySelector('.reels-dots');
  const slides = [...track.children], n = slides.length, dots = [...dotBox.children];
  const rm = matchMedia('(prefers-reduced-motion: reduce)');
  const STEP_MS = 6500, MOVE_MS = 1200, DRAG_PX = 6;
  const mod = (a, b) => ((a % b) + b) % b;
  let step = 0, pos = 0, cur = -1, took = false, over = false, inside = false, onScreen = false, timer = 0, raf = 0, wheelT = 0;
  const measure = () => { step = slides[0].getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 0); return step; };   // card width + gap (the slides share one grid cell, so their layout positions can't be compared)
  const render = () => {
    const total = n * step;
    const vw = view.clientWidth;
    slides.forEach((s, i) => {
      const x = mod(i * step - pos + step, total) - step;
      s.style.transform = `translate3d(${x}px,0,0)`;
      s.style.visibility = x + s.offsetWidth <= 0 || x >= vw ? 'hidden' : '';   // fully out of view: not readable, not tabbable (dots reach it)
    });
    const c = Math.round(mod(pos, total) / step) % n;
    if (c !== cur) { cur = c; dots.forEach((d, i) => (i === c ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current'))); }
  };
  const live = () => track.setAttribute('aria-live', took || over || inside ? 'polite' : 'off');
  const glide = (to, ms, ease) => {
    cancelAnimationFrame(raf);
    if (rm.matches || ms <= 0) { pos = to; render(); return; }
    const from = pos, t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      pos = from + (to - from) * ease(k); render();
      if (k < 1) raf = requestAnimationFrame(tick); else pos = mod(pos, n * step);
    };
    raf = requestAnimationFrame(tick);
  };
  const inOut = (k) => (k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2), out = (k) => 1 - Math.pow(1 - k, 3);
  const snap = () => Math.round(pos / step) * step;
  const take = () => { if (!took) { took = true; clearTimeout(timer); live(); } };
  const by = (d) => glide(snap() + d * step, 600, out);
  const to = (i, ms = 800) => { const base = i * step; glide(base + Math.round((pos - base) / (n * step)) * n * step, ms, out); };   // shortest way round

  const schedule = () => {
    clearTimeout(timer);
    if (!rm.matches && !took && !over && !inside && onScreen && !document.hidden) timer = setTimeout(() => { glide(snap() + step, MOVE_MS, inOut); schedule(); }, STEP_MS);
  };

  // pointer drag (mouse and touch). Capture starts only once the pointer has really moved, so a plain click still reaches the card's link.
  let down = null, dragged = false;
  view.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || !e.isPrimary) return;
    dragged = false; cancelAnimationFrame(raf);
    down = { id: e.pointerId, x: e.clientX, p: pos, s: [[e.timeStamp, e.clientX]], on: false };
  });
  view.addEventListener('pointermove', (e) => {
    if (!down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x;
    if (!down.on) {
      if (Math.abs(dx) < DRAG_PX) return;
      down.on = dragged = true; take(); view.setPointerCapture(e.pointerId); view.classList.add('is-dragging');
    }
    pos = down.p - dx; render();
    down.s.push([e.timeStamp, e.clientX]); if (down.s.length > 6) down.s.shift();
  });
  const release = (e) => {
    if (!down || e.pointerId !== down.id) return;
    const d = down; down = null; view.classList.remove('is-dragging');
    if (!d.on) return;
    const a = d.s[0], b = d.s[d.s.length - 1], v = b[0] > a[0] ? (a[1] - b[1]) / (b[0] - a[0]) : 0;   // px per ms, positive = towards the next slide
    const near = Math.round(d.p / step) * step, t = Math.round((pos + v * 220) / step) * step;
    glide(Math.max(near - 3 * step, Math.min(near + 3 * step, t)), 500 + Math.min(500, Math.abs(v) * 300), out);
  };
  view.addEventListener('pointerup', release);
  view.addEventListener('pointercancel', release);
  view.addEventListener('click', (e) => {
    if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; return; }   // a drag never opens a card
    const card = e.target.closest('.reel');   // a plain click anywhere on the card opens its link (the CSS overlay only covers the text strip)
    if (card && !e.target.closest('a')) card.querySelector('.reel-link')?.click();
  }, true);
  view.addEventListener('dragstart', (e) => e.preventDefault());

  // horizontal trackpad wheel (a vertical wheel still scrolls the page)
  view.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault(); take(); cancelAnimationFrame(raf);
    pos += e.deltaX; render();
    clearTimeout(wheelT); wheelT = setTimeout(() => glide(snap(), 400, out), 120);
  }, { passive: false });

  view.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); take(); by(e.key === 'ArrowRight' ? 1 : -1);
  });
  dots.forEach((d, i) => d.addEventListener('click', () => { take(); to(i); }));

  // focus: a card's link can be tabbed to while it is off to the side; bring it in (instantly, the browser's own scroll of the clipped box is undone)
  view.addEventListener('focusin', (e) => {
    inside = true; live(); schedule(); view.scrollLeft = 0;
    const i = slides.findIndex((s) => s.contains(e.target));
    if (i < 0) return;
    const r = slides[i].getBoundingClientRect(), v = view.getBoundingClientRect();
    if (r.left < v.left || r.right > v.right) { take(); to(i, 0); }
  });
  view.addEventListener('scroll', () => { view.scrollLeft = 0; });
  row.addEventListener('focusout', (e) => { if (!row.contains(e.relatedTarget)) { inside = false; live(); schedule(); } });
  row.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { over = true; live(); schedule(); } });
  row.addEventListener('pointerleave', () => { over = false; live(); schedule(); });

  new ResizeObserver(() => { const old = step; if (!measure()) return; if (old) pos = pos / old * step; render(); schedule(); }).observe(view);
  new IntersectionObserver((es) => { onScreen = es[es.length - 1].isIntersecting; schedule(); }, { threshold: 0.4 }).observe(row);
  document.addEventListener('visibilitychange', schedule);
  rm.addEventListener('change', schedule);
  dotBox.hidden = false; live();
}
