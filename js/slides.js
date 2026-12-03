// Photo slideshows (D19): side arrows, drag/swipe, keys, Pause/Play, position count. Auto-advance only when motion is welcome.
// Markup comes from tools/fill-photos.mjs ([[slides ...]]). Slides 2+ ship inside <template>; only the current slide and its two neighbours load.
import { AUTO_MS, HOLD_MS, wrapIndex, stepIndex, countText, pickIndex, axisOf, commitDrag, dragSpeed, firstDelay, fadeFor, canAutoAdvance } from './slides-core.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const ctls = new WeakMap();
const live = new Set();
let started = 0;

const shown = (root) => root.getClientRects().length > 0;
const takenSlugs = (except) => new Set([...live].filter((c) => c !== except && shown(c.root)).map((c) => c.slug()));

const near = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) ctls.get(e.target)?.warm(); }, { rootMargin: '200px' });
const seen = new IntersectionObserver((es) => { for (const e of es) ctls.get(e.target)?.setOnScreen(e.isIntersecting); }, { threshold: 0.5 });

function make(root) {
  const vp = root.querySelector('.slides-vp');
  const slides = [...root.querySelectorAll('.slides-track > .slide')];
  const n = slides.length;
  const slugs = slides.map((s) => s.dataset.slug || '');
  const prev = root.querySelector('.slides-prev'), next = root.querySelector('.slides-next');
  const play = root.querySelector('.slides-play'), count = root.querySelector('.slides-count');
  const track = root.querySelector('.slides-track');
  const cap = (root.closest('figure') || root).querySelector('[data-slides-cap]');
  const k = started++;
  let cur = 0, paused = false, onScreen = false, hover = false, focus = false, firstDone = false, holdUntil = 0, timer = 0, dragSt = null, swallow = false;

  const hydrate = (i) => {
    const li = slides[wrapIndex(i, n)];
    const t = li.querySelector(':scope > template');
    if (t) { li.append(t.content.cloneNode(true)); t.remove(); }
  };
  const warm = () => { hydrate(cur); hydrate(cur + 1); hydrate(cur - 1); };

  function show(i, warmUp = true) {
    cur = i;
    slides.forEach((s, j) => {
      s.classList.toggle('is-on', j === i);
      s.classList.remove('is-peek');
      s.style.transform = '';
      s.toggleAttribute('inert', j !== i);
      s.setAttribute('aria-hidden', String(j !== i));
    });
    if (count) count.textContent = countText(i, n);
    if (cap && slides[i].dataset.cap) cap.textContent = slides[i].dataset.cap;
    if (warmUp) warm();
  }
  function go(dir, how) {
    const i = pickIndex(cur, n, dir, slugs, takenSlugs(ctl));
    if (i === cur) return;
    hydrate(i);
    root.style.setProperty('--fade', `${fadeFor(how, reduced.matches)}ms`);
    show(i);
  }
  const hold = () => { holdUntil = Date.now() + HOLD_MS; schedule(); };
  const manual = (dir, how) => { go(dir, how); hold(); };

  function schedule() {
    clearTimeout(timer);
    const ok = canAutoAdvance({ motionOk: !reduced.matches, paused, onScreen, tabVisible: !document.hidden, inside: hover || focus });
    if (!ok || dragSt) return;
    const base = firstDone ? AUTO_MS : firstDelay(k);
    const wait = Math.max(base, holdUntil - Date.now());
    timer = setTimeout(() => { firstDone = true; go(1, 'auto'); schedule(); }, wait);
  }
  function paintPlay() {
    if (!play) return;
    play.hidden = reduced.matches;
    play.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow');
    play.firstElementChild?.firstElementChild?.setAttribute('d', paused ? 'M8 5l11 7-11 7z' : 'M8 5v14M16 5v14');
    track.setAttribute('aria-live', paused ? 'polite' : 'off');
  }

  // ---- drag / swipe (pointer events: mouse, touch and pen) ----
  function peekOf(dx) {
    const dir = dx < 0 ? 1 : -1;
    if (dragSt.dir !== dir) {
      if (dragSt.peek) { dragSt.peek.classList.remove('is-peek'); dragSt.peek.style.transform = ''; }
      dragSt.dir = dir;
      dragSt.to = pickIndex(cur, n, dir, slugs, takenSlugs(ctl));
      hydrate(dragSt.to);
      dragSt.peek = slides[dragSt.to];
      dragSt.peek.classList.add('is-peek');
    }
  }
  vp.addEventListener('pointerdown', (e) => {
    if (n < 2 || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('button')) return;
    dragSt = { id: e.pointerId, x0: e.clientX, y0: e.clientY, W: vp.clientWidth || 1, drag: false, dir: 0, peek: null, to: cur, samples: [{ x: e.clientX, t: performance.now() }] };
    clearTimeout(timer);
  });
  vp.addEventListener('pointermove', (e) => {
    if (!dragSt || e.pointerId !== dragSt.id) return;
    const dx = e.clientX - dragSt.x0, dy = e.clientY - dragSt.y0;
    dragSt.samples.push({ x: e.clientX, t: performance.now() });
    if (!dragSt.drag) {
      const axis = axisOf(dx, dy);
      if (!axis) return;
      if (axis === 'scroll') { dragSt = null; schedule(); return; }
      dragSt.drag = true;
      vp.setPointerCapture(e.pointerId);
      root.classList.add('is-dragging');
    }
    peekOf(dx);
    slides[cur].style.transform = `translateX(${dx}px)`;
    dragSt.peek.style.transform = `translateX(calc(${dx < 0 ? 100 : -100}% + ${dx}px))`;
  });
  function release(e, cancelled) {
    if (!dragSt || e.pointerId !== dragSt.id) return;
    const st = dragSt;
    dragSt = null;
    if (!st.drag) { schedule(); return; }
    swallow = true; setTimeout(() => { swallow = false; }, 60);
    const dx = e.clientX - st.x0;
    const go1 = !cancelled && commitDrag(dx, st.W, dragSpeed(st.samples));
    const done = () => {
      root.classList.remove('is-snapping', 'is-dragging');
      root.style.setProperty('--fade', '0ms');
      if (go1) show(st.to); else show(cur);
      hold();
    };
    root.classList.remove('is-dragging');
    root.classList.add('is-snapping');
    slides[cur].style.transform = go1 ? `translateX(${st.dir < 0 ? 100 : -100}%)` : 'translateX(0)';
    st.peek.style.transform = go1 ? 'translateX(0)' : `translateX(${st.dir > 0 ? 100 : -100}%)`;
    reduced.matches ? done() : setTimeout(done, 270);
  }
  vp.addEventListener('pointerup', (e) => release(e, false));
  vp.addEventListener('pointercancel', (e) => release(e, true));
  vp.addEventListener('click', (e) => { if (swallow) { e.preventDefault(); e.stopPropagation(); } }, true);
  vp.addEventListener('dragstart', (e) => e.preventDefault());

  // ---- controls ----
  prev?.addEventListener('click', () => manual(-1, 'arrow'));
  next?.addEventListener('click', () => manual(1, 'arrow'));
  play?.addEventListener('click', () => { paused = !paused; paintPlay(); schedule(); });
  vp.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') manual(-1, 'key');
    else if (e.key === 'ArrowRight') manual(1, 'key');
    else if (e.key === 'Home' || e.key === 'End') {
      const i = e.key === 'Home' ? 0 : n - 1;
      if (i !== cur) { hydrate(i); root.style.setProperty('--fade', `${fadeFor('key', reduced.matches)}ms`); show(i); hold(); }
    } else return;
    e.preventDefault();
  });
  // hover (mouse only, so a tap does not pause for good) or keyboard focus inside pauses for that long only
  root.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hover = true; schedule(); } });
  root.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { hover = false; schedule(); } });
  const focusNow = () => { focus = root.matches(':has(:focus-visible)'); schedule(); };
  root.addEventListener('focusin', focusNow);
  root.addEventListener('focusout', () => setTimeout(focusNow, 0));

  const ctl = {
    root, slug: () => slugs[cur], warm,
    setOnScreen(v) { onScreen = v; schedule(); },
    reset() { root.style.setProperty('--fade', '0ms'); show(0); holdUntil = 0; firstDone = false; schedule(); },
    refresh() { paintPlay(); schedule(); },
  };
  // start: controls on, the first neighbours wait until the slideshow is near the screen
  if (prev) prev.hidden = false;
  if (next) next.hidden = false;
  if (count) count.hidden = false;
  vp.classList.add('can-drag');
  paintPlay();
  show(0, false);
  return ctl;
}

export function initSlides(scope = document) {
  for (const root of scope.querySelectorAll('[data-slides]')) {
    if (ctls.has(root) || root.closest('[data-tour-fallback]')) continue;
    if (root.querySelectorAll('.slides-track > .slide').length < 2) continue;
    const c = make(root);
    ctls.set(root, c); live.add(c);
    near.observe(root); seen.observe(root);
  }
}
/** A phase panel became active: its slideshow goes back to slide 1 with no fade and its timer restarts. */
export function resetSlides(scope) { for (const root of scope.querySelectorAll('[data-slides]')) ctls.get(root)?.reset(); }

reduced.addEventListener('change', () => { for (const c of live) c.refresh(); });
document.addEventListener('visibilitychange', () => { for (const c of live) c.refresh(); });   // restarts from a fresh 6 s on return
initSlides();
