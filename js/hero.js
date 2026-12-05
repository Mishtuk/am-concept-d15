// Home hero: Build-as-you-scroll (docs/design/hero-r3.md). Native sticky scroll only: this file reads scrollY, never moves it,
// except when a timeline dot is pressed (a smooth scroll to that card). One damped number, phi 0..7, drives the dots, the
// fill, the phone photo and the 3D stage (three.js loads lazily after first paint; stills flipbook when WebGL is out).
import { HERO_K, phiFromScroll, heroMode } from './hero-core.js';
import { dampPhi, phaseAt, cameraAt } from './tour/transition.js';
import { careSpots } from './hero-care.js';

const root = document.querySelector('.build');
if (root) init(root);

function init(root) {
  const html = document.documentElement;
  const $ = (s) => root.querySelector(s);
  const stage = $('.build__stage'), canvas = $('.build__canvas'), panel = $('.build__panel'), frame = $('.build__frame');
  const dots = [...root.querySelectorAll('.build__dot')];
  const steps = [...root.querySelectorAll('.build__step')];
  const cards = steps.map((s) => s.querySelector('.build__card'));
  const names = dots.map((d) => d.getAttribute('aria-label').replace(/^Phase \d: /, ''));
  const now = $('.build__now'), stepBtns = $('.build__steps'), inset = $('.build__inset');
  const head = document.querySelector('.site-head');
  const rmq = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => rmq.matches || html.dataset.motion === 'off';
  const desk = () => innerWidth >= 1100;
  let mode = '', marks = null, shift = 0;
  let phiT = 0, phiD = 0, cur = -1;
  let raf = 0, last = 0, inView = true;
  let gl = null, flip = null;
  // phase 7: the care circles and their popover (the dots and, on desktop, the phase card are never covered)
  const care = careSpots({ root, stage, reduced,
    obstacles: () => [$('.build__timeline'), ...(desk() && cur >= 1 ? [cards[cur - 1]] : [])],
    bottomInset: () => parseFloat(getComputedStyle(document.body).paddingBottom) || 0 });

  // ---------- layout: header height, reading-line marks, model offset (measured on load and resize, never per frame) ----------
  function measure() {
    const note = document.querySelector('.concept-bar');   // the concept note above the sticky header scrolls away: the first screen is that much shorter
    const strip = note ? note.offsetHeight : 0;
    const hh = head ? Math.round(head.getBoundingClientRect().height) : 0;
    root.style.setProperty('--head-h', `${hh}px`);
    root.style.setProperty('--strip-h', `${Math.round(strip)}px`);
    // the model centres in the area right of the text column (its right edge, not its width: on wide screens the column
    // starts well in from the left, and the phase card sat over the roof's care circle)
    shift = mode === 'scroll' && desk() && stage.clientWidth ? (panel.getBoundingClientRect().right - stage.getBoundingClientRect().left + 40) / 2 / stage.clientWidth : 0;
    if (gl) gl.s.resize();
    if (mode !== 'scroll') { marks = null; return; }
    const sy = scrollY, fh = frame.offsetHeight;
    const bar = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    const line = desk() ? hh + fh / 2 : hh + fh + (innerHeight - hh - fh - bar) / 2;
    const start = root.getBoundingClientRect().top + sy - hh;   // phones too: the frame leads, so the build starts on the first scroll
    marks = [Math.max(0, start), ...cards.map((c) => { const r = c.getBoundingClientRect(); return r.top + sy + r.height / 2 - line; })];
  }

  function setMode() {
    const m = heroMode({ reduced: reduced(), height: innerHeight });
    if (m !== mode) {
      mode = m;
      html.classList.toggle('build-scroll', m === 'scroll');
      html.classList.toggle('build-tap', m === 'tap');
      stepBtns.hidden = m !== 'tap';
      if (m === 'tap') { const n = cur >= 1 ? cur : 6; phiT = phiD = n; cur = -1; }   // reduced motion mid-visit: stay where the reader is
    }
    measure();
    if (m === 'scroll') { phiT = phiFromScroll(scrollY, marks); if (!last) phiD = phiT; }
    if (gl) configureGL();
    render(true);
  }

  // ---------- state -> page ----------
  function setCurrent(n) {
    if (n === cur) return;
    cur = n;
    dots.forEach((d, i) => {
      d.classList.toggle('is-done', i + 1 < n);
      if (i + 1 === n) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current');
    });
    now.innerHTML = '';
    if (n >= 1) { const b = document.createElement('b'); b.textContent = `Phase ${n}`; now.append(b, ` · ${names[n - 1]}`); }
    else now.textContent = 'Scroll to build it, phase by phase';
    steps.forEach((s, i) => s.classList.toggle('is-current', i + 1 === n));
    if (mode === 'scroll' && !desk()) showInset(n);
    if (!gl) flipTo(n);
  }

  const small = (n) => cards[n - 1]?.querySelector('.fig img')?.getAttribute('src')?.replace(/-\d+\.webp$/, '-480.webp');
  function showInset(n) {
    inset.hidden = n < 1;
    if (n < 1) return;
    const [a, b] = inset.children, on = a.classList.contains('is-on') ? a : b.classList.contains('is-on') ? b : null;
    const next = on === a ? b : a, src = small(n);
    if (!src) return;
    next.src = src;
    next.classList.add('is-on');
    on?.classList.remove('is-on');
    for (const k of [n - 1, n + 1]) if (small(k)) new Image().src = small(k);   // current +- 1 ready
  }

  // stills flipbook (no WebGL yet, or none at all): the 3D stills per phase crossfade; phase 0 is the drawing itself
  const still = (n) => `/am-concept-d15/media/model-a-${n}-${stage.clientWidth > 900 ? 1600 : 960}.webp`;
  function flipTo(n) {
    if (!flip) {
      flip = document.createElement('div');
      flip.className = 'build__flip';
      flip.setAttribute('aria-hidden', 'true');
      flip.innerHTML = '<img alt="" decoding="async"><img alt="" decoding="async">';
      canvas.before(flip);
    }
    const [a, b] = flip.children, on = flip.querySelector('.is-on');
    if (mode === 'tap' && n === 6 && !on) return;   // the page's own phase-6 still is already showing
    if (n < 1) { on?.classList.remove('is-on'); return; }
    const next = on === a ? b : a;
    next.src = still(n);
    next.classList.add('is-on');
    on?.classList.remove('is-on');
    for (const k of [n - 1, n + 1]) if (k >= 1 && k <= 7) new Image().src = still(k);
  }

  // ---------- one loop: damped phi -> CSS var, dots, stage (runs only while something moves and the hero is on screen) ----------
  const frames = [];
  function render(force = false) {
    root.style.setProperty('--phi', phiD.toFixed(3));
    setCurrent(phaseAt(Math.max(cur, 0), phiD));
    care.set(cur === 7 && (!gl || phiD >= 6.65), !gl);   // with WebGL, once the rings are half in
    if (gl) { gl.s.setProgress(phiD, { cam: mode === 'scroll' }); gl.s.render(force); }
  }
  function wake() { if (!raf && inView) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(t) {
    raf = 0;
    const dt = Math.min(0.1, Math.max(0.001, (t - last) / 1000));
    last = t;
    if (mode === 'scroll') {
      phiT = phiFromScroll(scrollY, marks);
      phiD = dampPhi(phiD, phiT, dt);   // frame-rate independent; pieces, camera, light and shadows all follow this one value
    } else phiD = phiT;
    const moving = Math.abs(phiT - phiD) > 5e-4;
    if (gl && moving) watch(dt);
    render(!moving);
    if (moving) raf = requestAnimationFrame(tick);
  }
  function setDpr(max) {
    const r = Math.min(devicePixelRatio || 1, max, gl.cap || 9);
    if (gl.s.renderer.getPixelRatio() !== r) { gl.s.renderer.setPixelRatio(r); gl.s.resize(); }
  }
  // watchdog (section 12): p90 frame over 22 ms for about 2 s -> pixel ratio 1 -> shadows off -> stills (sharpness goes
  // before the shadows: a shadow switching off mid-scroll is a visible lighting jump)
  function watch(dt) {
    frames.push(dt * 1000);
    if (frames.length < 120) return;
    const p90 = frames.sort((x, y) => x - y)[Math.floor(frames.length * 0.9)];
    frames.length = 0;
    if (p90 <= 22) return;
    gl.level = (gl.level || 0) + 1;
    if (gl.level === 1) { gl.cap = 1; setDpr(1); }
    else if (gl.level === 2) { gl.s.sun.castShadow = false; gl.s.render(true); }
    else dropGL();
  }

  // ---------- dots and Previous / Next ----------
  function goTo(n, e) {
    n = Math.min(7, Math.max(1, n));
    if (mode === 'scroll' && marks) {
      e?.preventDefault();
      scrollTo({ top: marks[n], behavior: reduced() ? 'auto' : 'smooth' });   // native scroll; the build plays at its capped speed
    } else if (mode === 'tap') {
      e?.preventDefault();
      phiT = phiD = n;
      render(true);
      if (gl) poseOrbit();
    } else return;
    history.replaceState(null, '', `#phase-${n}`);
  }
  dots.forEach((d, i) => d.addEventListener('click', (e) => goTo(i + 1, e)));
  stepBtns.addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b) goTo(Math.max(1, cur) + Number(b.dataset.step)); });

  // ---------- 3D stage: loads after first paint on the first scroll, pointer, key or idle moment ----------
  function webgl2() {
    const c = navigator.connection;
    if ((c && c.saveData) || (navigator.deviceMemory && navigator.deviceMemory < 4)) return false;
    try { const x = document.createElement('canvas').getContext('webgl2'); x?.getExtension('WEBGL_lose_context')?.loseContext(); return !!x; } catch { return false; }
  }
  let drawn = null, loading = false;
  async function loadGL() {
    if (gl || loading || !webgl2()) return;
    loading = true;
    try {
      const [{ Stage }, { readPalette, watchTheme }] = await Promise.all([import('./tour/stage.js'), import('./tour/theme.js')]);
      canvas.hidden = false;
      // MSAA on phones too (was desktop only): without it every 1 px edge crawled as the camera moved (flicker meter at
      // 390x844: p90 2497 -> 991); the phone canvas is small, so it cost about nothing (hero-perf 390, 4x CPU: 87 -> 82 fps)
      const s = new Stage(canvas, { reduced: reduced(), compact: true, antialias: true, shift: () => shift, onFail: dropGL,
        onFrame: (cam) => { if (gl) care.frame(cam, gl.s.ringAt); } });
      s.applyPalette(readPalette());
      s.setBuilding('A', 6, true);
      s.enableProgress({ k: HERO_K });
      s.controls.enableZoom = false;   // the wheel always scrolls the page (never trapped)
      s.controls.enablePan = false;
      // warm-up while the drawing still shows: every shader variant, shadow pass and contact-shadow bake the build will
      // need, so scrolling never stalls on a first-time compile (one state per macrotask, the page stays responsive)
      for (let p = 0; p <= 7.01; p += 0.5) {
        s.setProgress(p);
        s.render(true);
        await new Promise((r) => setTimeout(r, 0));
      }
      s.prog.last = null;
      gl = { s, unwatch: watchTheme((p) => { s.applyPalette(p); s.render(true); }) };
      setDpr(1.5);   // one pixel ratio, scrolling or still (sharpening 250 ms after each wheel pause read as a flicker)
      s.setActive(inView && !document.hidden);
      configureGL();
      render(true);
      await drawn;
      requestAnimationFrame(() => { if (gl) { root.setAttribute('data-gl', ''); flip?.querySelector('.is-on')?.classList.remove('is-on'); } });
    } catch (err) {
      console.warn('[hero] 3D view unavailable:', err);
      dropGL();
    }
  }
  function configureGL() {
    const c = gl.s.controls;
    c.enabled = mode === 'tap';
    canvas.style.pointerEvents = mode === 'tap' ? 'auto' : 'none';
    gl.s.reduced = reduced();
    c.enableDamping = !reduced();
    if (mode === 'tap') poseOrbit();
  }
  function poseOrbit() {   // tap mode: the phase's camera, then the reader may drag to turn it
    const c = gl.s.controls, k = cameraAt(phiD).tgt;
    gl.s.prog.last = null;
    gl.s.setProgress(phiD, { cam: true });
    c.target.set(k[0], k[1], k[2]);
    c.update();
    gl.s.render(true);
  }
  function dropGL() {
    const g = gl;
    gl = null;
    root.removeAttribute('data-gl');
    canvas.hidden = true;
    if (g) { g.unwatch?.(); try { g.s.dispose(); } catch { /* already gone */ } }
    const n = cur; cur = -1; setCurrent(n);   // the flipbook takes over at the current phase
    render(true);
  }
  function armGL() {
    const go = () => { off(); loadGL(); };
    const evs = ['scroll', 'pointerdown', 'keydown'];
    const off = () => { evs.forEach((ev) => removeEventListener(ev, go)); window.cancelIdleCallback?.(idle); };
    evs.forEach((ev) => addEventListener(ev, go, { once: true, passive: true }));
    const idle = (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(go, { timeout: 1500 });
  }

  // ---------- wiring ----------
  addEventListener('scroll', () => { if (mode === 'scroll') wake(); }, { passive: true });
  let rz = 0;
  const relayout = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { setMode(); wake(); }); };
  addEventListener('resize', relayout);
  new ResizeObserver(relayout).observe(root);
  rmq.addEventListener('change', relayout);
  addEventListener('motionchange', relayout);
  document.fonts?.ready.then(relayout);
  new IntersectionObserver((es) => {
    inView = es[es.length - 1].isIntersecting;
    gl?.s.setActive(inView && !document.hidden);
    if (inView) wake(); else { cancelAnimationFrame(raf); raf = 0; care.close(false); }
  }).observe(root);
  document.addEventListener('visibilitychange', () => gl?.s.setActive(inView && !document.hidden));

  setMode();
  drawn = new Promise((r) => setTimeout(r, mode === 'scroll' && !reduced() ? Math.max(0, 1650 - performance.now()) : 0));   // the drawing finishes first
  const h = /^#phase-([1-7])$/.exec(location.hash);
  if (h && mode === 'tap') goTo(Number(h[1]));
  root.__stage = () => gl?.s;   // QA only (tools/qa/hero-perf.mjs)
  root.setAttribute('data-ready', '');
  if (document.readyState === 'complete') armGL(); else addEventListener('load', armGL, { once: true });
}
