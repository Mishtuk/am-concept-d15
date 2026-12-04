// NMBOC concept site: 3D build-phase tour.
//   const tour = await mountTour(el, { building:'A', phase:1, view:'orbit', compact:false, hash:true })
// Words live in /data/tour.json; colours come from CSS custom properties (see theme.js).
import { renderUI, icon } from './ui.js';
import { readPalette, watchTheme } from './theme.js';
import { Hotspots } from './hotspots.js';
import { phaseFromHash } from '../home-core.js';

function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch { return false; }
}

const PLAY_MS = 4500;   // DESIGN 7: no faster than one phase every 4 s

function parseHash() {
  const h = location.hash.replace(/^#/, '');
  if (!/(^|&)(b|p|v)=/.test(h)) return {};
  const q = new URLSearchParams(h);
  const out = { building: q.get('b') || undefined, phase: phaseFromHash(h), view: q.get('v') || undefined };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));   // an ignored value keeps the page's own default
}

/**
 * @param {HTMLElement} rootEl  container; may hold a [data-tour-fallback] element with <figure data-phase="N"> children
 * @param {object} [opts]
 *   data / dataUrl   tour content (default fetch '/am-concept-d15/data/tour.json')
 *   building 'A'|'B'|'C'|'D', phase 1-7, view 'orbit'|'walk'   initial state (a #b=A&p=7&v=walk hash wins when hash !== false)
 *   phases           [n, ...] lock the stage to these phases (the others are disabled; Previous/Next skip them)
 *   lockBuilding     hide the building picker (the page picks the building)
 *   playAll          add "Play all phases" (user-started, Stop, one step per PLAY_MS, none under reduced motion)
 *   compact          teaser: building picker + phase stepper only, orbit only, slow auto-rotate with a pause button
 *   autoRotate       override auto-rotate (default: compact)
 *   hash             read and write the URL hash (default: !compact)
 *   forceFallback    skip WebGL (testing)
 *   slots            { picker, pause, under, phasebar, card }: elements the page lays those parts out in (see ui.js)
 *   stageShift       () => 0..0.4, shifts the model right by that share of the stage width (room for a panel)
 *   onProgress(f)    0..1 while the stage is being made (drives the page's determinate loading bar)
 *   onChange(state)  called after every change with { building, phase, view, asBuilt }
 *   phaseBuilding    as-built buildings (Ivyland HQ) have no phases: a phase press switches to this building (default: the first with phases)
 *   (as built, the phase band stays on the model with no phase checked and a one-line caption; a press switches: call 4)
 */
export async function mountTour(rootEl, opts = {}) {
  const data = opts.data || (await (await fetch(opts.dataUrl || '/am-concept-d15/data/tour.json')).json());
  const compact = !!opts.compact;
  const useHash = opts.hash ?? !compact;
  const t = data.ui;
  const progress = opts.onProgress || (() => {});
  const ui = renderUI(rootEl, data, { compact, playAll: !!opts.playAll, lockBuilding: !!opts.lockBuilding, hideAsBuilt: Array.isArray(opts.phases) && opts.phases.length > 0, slots: opts.slots });
  progress(0.5);
  const allowed = Array.isArray(opts.phases) && opts.phases.length
    ? [...new Set(opts.phases.map(Number).filter((n) => n >= 1 && n <= 7))].sort((a, b) => a - b)
    : [1, 2, 3, 4, 5, 6, 7];
  const nearest = (n) => allowed.reduce((best, p) => (Math.abs(p - n) < Math.abs(best - n) ? p : best), allowed[0]);
  ui.pRadios.forEach((r) => { r.disabled = !allowed.includes(Number(r.value)); });
  if (allowed.length === 1) { ui.phasebar.hidden = true; ui.band.hidden = true; }   // one phase to show (Facility maintenance): no stepper
  const ids = data.buildings.map((b) => b.id);
  const isAsBuilt = (bid) => !!data.buildings.find((b) => b.id === bid)?.asBuilt;
  const phaseBuilding = ids.includes(opts.phaseBuilding) && !isAsBuilt(opts.phaseBuilding) ? opts.phaseBuilding : ids.find((x) => !isAsBuilt(x));
  const init = { ...opts, ...(useHash ? parseHash() : {}) };
  const state = {
    building: ids.includes(init.building) ? init.building : ids[0],
    phase: nearest(Math.round(init.phase) || allowed[0]),
    view: !compact && init.view === 'walk' ? 'walk' : 'orbit',
  };
  const rmq = matchMedia('(prefers-reduced-motion: reduce)');
  // Reduced motion: the OS setting, or the site's Motion switch (html[data-motion="off"]) if the page has one.
  const rm = { get matches() { return rmq.matches || document.documentElement.dataset.motion === 'off'; },
    addEventListener(ev, fn) { rmq.addEventListener(ev, fn); addEventListener('motionchange', fn); },
    removeEventListener(ev, fn) { rmq.removeEventListener(ev, fn); removeEventListener('motionchange', fn); } };
  const cleanups = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); cleanups.push(() => el.removeEventListener(ev, fn, o)); };

  const hot = new Hotspots(ui, t);
  let stage = null;

  function fail() {
    if (stage) { try { stage.setActive(false); } catch {} }
    stage = null;
    ui.stage.hidden = true;
    ui.nogl.hidden = false;
    ui.hint.hidden = true;   // no model to drag (review 1 #7)
    if (!ui.band.hidden) { ui.band.classList.add('is-flat'); ui.phasebar.prepend(ui.band); }   // the stepper leaves the hidden stage and still drives the photos
    if (ui.fallback) ui.fallback.hidden = false;
    rootEl.setAttribute('data-tour-mode', 'fallback');
    sync(false);
  }

  if (!opts.forceFallback && webglOK()) {
    try {
      const { Stage } = await import('./stage.js');
      progress(0.7);
      stage = new Stage(ui.canvas, {
        reduced: rm.matches,
        compact,
        shift: opts.stageShift,
        onFrame: (cam) => hot.update(cam, ui.canvas.clientWidth, ui.canvas.clientHeight),
        onFail: fail,
      });
      stage.applyPalette(readPalette());
      stage.setBuilding(state.building, state.phase);
      stage.setPhase(state.phase, true);
      if (state.view === 'walk') stage.setMode('walk', true);
      stage.setAutoRotate(opts.autoRotate ?? compact);
      progress(0.9);
      rootEl.setAttribute('data-tour-mode', '3d');
    } catch (err) {
      console.warn('[tour] 3D view unavailable:', err);
      stage = null;
    }
  }
  if (!stage) fail();

  // ---------- state -> UI ----------
  // a declaration (hoisted): fail() runs sync() before this line when there is no WebGL
  function setHint() { ui.hint.textContent = compact && allowed.length > 1 ? t.hintCompact : state.view === 'walk' ? t.hintWalk : t.hintOrbit; }
  function sync(announce = true) {
    const b = data.buildings.find((x) => x.id === state.building);
    const ph = data.phases[state.phase - 1];
    const asBuilt = !!b.asBuilt;
    rootEl.toggleAttribute('data-as-built', asBuilt);
    ui.bRadios.forEach((r) => (r.checked = r.value === state.building));
    ui.pRadios.forEach((r) => {
      r.checked = !asBuilt && Number(r.value) === state.phase;   // as built: no phase is "current" (a press picks one)
      r.closest('label').toggleAttribute('data-done', !asBuilt && Number(r.value) < state.phase);
    });
    ui.bandHq.hidden = !asBuilt || ui.band.classList.contains('is-flat');   // no model (no WebGL): no "pick a phase" caption   // HQ: no phase checked, one line under the steps; a press loads the phase building
    ui.vRadios.forEach((r) => (r.checked = r.value === state.view));
    ui.prev.setAttribute('aria-disabled', String(!asBuilt && state.phase === allowed[0]));
    ui.next.setAttribute('aria-disabled', String(!asBuilt && state.phase === allowed[allowed.length - 1]));
    if (ui.play) ui.play.hidden = !stage || rm.matches || asBuilt;   // under reduced motion the Next phase button does the job
    const kicker = t.phaseOf.replace('{n}', state.phase).replace('{total}', data.phases.length);
    if (asBuilt) {
      ui.kicker.textContent = b.name;
      ui.title.textContent = b.name;
      if (ui.desc) ui.desc.textContent = b.note || '';
      ui.canvas.setAttribute('aria-label', `${t.canvasLabel} ${b.name}. ${b.note || ''}`);
      if (announce) ui.live.textContent = `${b.name}. ${b.note || ''}`;
    } else {
      ui.kicker.textContent = `${b.name} · ${kicker}`;
      ui.title.textContent = ph.title;
      const desc = b.phases[String(state.phase)] || '';
      if (ui.desc) ui.desc.textContent = desc;
      ui.canvas.setAttribute('aria-label', `${t.canvasLabel} ${b.name}, ${kicker}: ${ph.title}. ${desc}`);
      if (announce) ui.live.textContent = `${b.name}. ${kicker}: ${ph.title}.`;
    }
    setHint();
    if (ui.pad) ui.pad.hidden = state.view !== 'walk';
    rootEl.setAttribute('data-view', state.view);
    if (ui.fallback) {
      for (const f of ui.fallback.querySelectorAll('figure[data-phase]')) {
        const fb = f.getAttribute('data-building');
        f.hidden = Number(f.dataset.phase) !== state.phase || (fb && fb !== state.building);
      }
    }
    if (stage) {
      const anchors = stage.cur.anchors;
      const list = (state.phase === 7 && !asBuilt ? b.hotspots || [] : [])   // DESIGN 8: hotspots belong to phase 7 (ongoing care) only
        .filter((h) => h.phases.includes(7) && anchors[h.anchor])
        .map((h) => ({ ...h, anchor: anchors[h.anchor] }));
      if (stage.anim && list.length) {   // they appear only once the transition has settled (the latest call wins)
        hot.set([]);
        stage.onSettle = () => { hot.set(list); stage.dirty = true; stage.kick(); };
      } else {
        stage.onSettle = null;
        hot.set(list);
      }
      stage.dirty = true;
      stage.kick();
    }
    if (useHash) history.replaceState(null, '', `#b=${state.building}${asBuilt ? '' : `&p=${state.phase}`}${state.view === 'walk' ? '&v=walk' : ''}`);
    opts.onChange && opts.onChange({ ...state, asBuilt });
  }

  // On-model label "Phase N · name" (review 1, owner: see the phases change). Shows when a change starts, holds until
  // the build has settled, then fades. Reduced motion: shown at once, gone after 4 s or at the next change, no fade.
  let flagT = 0, flagGen = 0;
  function showFlag() {
    const b = data.buildings.find((x) => x.id === state.building);
    clearTimeout(flagT);
    const gen = ++flagGen;
    const f = ui.flag;
    if (!stage || b.asBuilt) { f.classList.remove('is-on'); return; }
    ui.flagN.textContent = t.phaseShort ? t.phaseShort.replace('{n}', state.phase) : `Phase ${state.phase}`;
    ui.flagT.textContent = data.phases[state.phase - 1].short;
    if (rm.matches) {
      f.style.transition = 'none';
      f.classList.add('is-on');
      flagT = setTimeout(() => f.classList.remove('is-on'), 4000);
      return;
    }
    f.style.transition = '';
    f.classList.add('is-on');
    stage.whenSettled(() => { if (gen === flagGen) flagT = setTimeout(() => f.classList.remove('is-on'), 200); });
  }

  const api = {
    setBuilding(id) {
      if (!ids.includes(id) || id === state.building) return;
      state.building = id;
      if (stage) stage.setBuilding(id, state.phase);
      sync();
      showFlag();
    },
    setPhase(n) {
      n = nearest(Math.min(7, Math.max(1, n)));
      if (isAsBuilt(state.building)) {   // HQ has no phases: a phase press opens the phase building at that phase
        state.building = phaseBuilding;
        state.phase = n;
        if (stage) stage.setBuilding(phaseBuilding, n);
        sync();
        showFlag();
        return;
      }
      if (n === state.phase) return;
      state.phase = n;
      if (stage) stage.setPhase(n);
      sync();
      showFlag();
    },
    setView(v) {
      if (compact || !stage || v === state.view) return;
      state.view = v === 'walk' ? 'walk' : 'orbit';
      stage.setMode(state.view);
      sync(false);
      ui.live.textContent = state.view === 'walk' ? t.walkOn : t.orbitOn;
    },
    step(dir) {   // previous or next allowed phase
      if (isAsBuilt(state.building)) return api.setPhase(state.phase);   // from HQ: Previous / Next open the phase building where the stepper stands
      const i = allowed.indexOf(state.phase) + dir;
      if (i >= 0 && i < allowed.length) api.setPhase(allowed[i]);
    },
    stopPlay,
    getState: () => ({ ...state, asBuilt: isAsBuilt(state.building) }),
    lineArt: (bg) => stage && stage.setLineArt(bg),   // dev tools (stills): line drawing on a flat background
    _stage: () => stage,   // dev tools and QA only
    stats: () => (stage ? stage.stats() : null),
    destroy() {
      clearInterval(playT);
      cleanups.forEach((f) => f());
      const s = stage;
      stage = null;
      if (s) s.dispose();
      rootEl.innerHTML = '';
    },
  };

  // ---------- Play all phases: user-started, Stop, any other input stops it ----------
  let playT = 0;
  const playLabel = (on) => { ui.play.innerHTML = `${icon(on ? 'close' : 'play')}<span>${on ? t.stop : t.playAll}</span>`; ui.play.setAttribute('aria-pressed', String(on)); };
  const say = () => { ui.live.textContent = t.playing.replace('{n}', state.phase); };
  function stopPlay(msg) {
    if (!playT) return;
    clearInterval(playT);
    playT = 0;
    if (ui.play) playLabel(false);
    if (msg) ui.live.textContent = msg;
  }
  function startPlay() {
    if (rm.matches || !stage) return;
    api.setPhase(allowed[0]);
    playLabel(true);
    say();
    playT = setInterval(() => {
      const i = allowed.indexOf(state.phase);
      if (i >= allowed.length - 1) return stopPlay(t.playDone);
      api.setPhase(allowed[i + 1]);
      if (i + 1 >= allowed.length - 1) stopPlay(t.playDone); else say();
    }, PLAY_MS);
  }
  if (ui.play) {
    on(ui.play, 'click', () => (playT ? stopPlay() : startPlay()));
    on(rm, 'change', () => { if (rm.matches) stopPlay(); sync(false); });
  }

  // ---------- events ----------
  ui.bRadios.forEach((r) => on(r, 'change', () => { if (r.checked) { stopPlay(); api.setBuilding(r.value); } }));
  ui.pRadios.forEach((r) => on(r, 'change', () => { if (r.checked) { stopPlay(); api.setPhase(Number(r.value)); } }));
  ui.vRadios.forEach((r) => on(r, 'change', () => r.checked && api.setView(r.value)));
  on(ui.prev, 'click', () => { stopPlay(); api.step(-1); });
  on(ui.next, 'click', () => { stopPlay(); api.step(1); });

  if (stage) {
    if (ui.tools) {
      on(ui.tools, 'click', (e) => {
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'zoomin') stage.zoom(1);
        else if (a === 'zoomout') stage.zoom(-1);
        else if (a === 'reset') stage.resetView();
        stage.kick();
      });
    }
    if (ui.pad) {
      for (const btn of ui.pad.querySelectorAll('[data-move]')) {
        const m = btn.dataset.move;
        const stop = () => stage.pad.delete(m);
        on(btn, 'pointerdown', (e) => { e.preventDefault(); stage.pad.add(m); stage.kick(); });
        ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((ev) => on(btn, ev, stop));
        on(btn, 'contextmenu', (e) => e.preventDefault());
        on(btn, 'click', (e) => {
          if (e.detail !== 0) return; // keyboard activation: one step
          if (m === 'f') stage.moveBy(1.2, 0);
          else if (m === 'b') stage.moveBy(-1.2, 0);
          else stage.turn(m === 'tl' ? 0.3 : -0.3);
          stage.kick();
        });
      }
    }
    // Owner (D19): scrolling over the model zooms it (up = in, down = out). At the zoom limit the wheel
    // passes through to the page, so the page never traps scrolling (Home hero, phones with a mouse).
    on(ui.stage, 'wheel', (e) => {
      if (e.target !== ui.canvas || !e.deltaY) return;
      if (state.view === 'walk') { e.preventDefault(); e.stopPropagation(); stage.moveBy(e.deltaY < 0 ? 0.8 : -0.8, 0); stage.kick(); return; }
      const c = stage.controls;
      const d = stage.camera.position.distanceTo(c.target);
      const atLimit = e.deltaY > 0 ? d >= c.maxDistance * 0.995 : d <= c.minDistance * 1.005;
      if (atLimit) e.stopPropagation();   // OrbitControls never sees it, so the page scrolls
    }, { capture: true, passive: false });

    if (ui.pause) {
      const setPaused = (p) => {
        stage.paused = p;
        stage.setAutoRotate(stage.autoRotate);
        ui.pause.setAttribute('aria-pressed', String(p));
        ui.pause.innerHTML = `${icon(p ? 'play' : 'pause')}<span>${p ? t.play : t.pause}</span>`;
        stage.kick();
      };
      const showPause = () => { ui.pause.hidden = !(stage.autoRotate && !rm.matches); };
      on(ui.pause, 'click', () => setPaused(!stage.paused));
      showPause();
      on(rm, 'change', showPause);
    }

    stage.controls.addEventListener('start', () => stopPlay());   // a drag on the model stops Play all phases
    on(rm, 'change', () => { stage.reduced = rm.matches; stage.controls.enableDamping = !rm.matches; if (rm.matches) stage.cancelReturn(); stage.setAutoRotate(stage.autoRotate); });
    cleanups.push(watchTheme((p) => stage && stage.applyPalette(p)));

    // the band covers the top of the stage: tell the framing (and the label) how much
    const fitBand = () => {
      const hpx = ui.band.hidden || ui.band.classList.contains('is-flat') ? 0 : Math.round(ui.band.offsetTop + ui.band.offsetHeight);
      ui.stageEl.style.setProperty('--band-h', `${hpx}px`);
      if (stage) stage.setInsets({ top: hpx });
    };
    const bro = new ResizeObserver(fitBand);
    bro.observe(ui.band);
    bro.observe(ui.stageEl);
    cleanups.push(() => bro.disconnect());

    let inView = false;
    const io = new IntersectionObserver((es) => { inView = es[es.length - 1].isIntersecting; stage && stage.setActive(inView && !document.hidden); }, { rootMargin: '120px' });
    io.observe(rootEl);
    cleanups.push(() => io.disconnect());
    on(document, 'visibilitychange', () => { if (document.hidden) stopPlay(); stage && stage.setActive(inView && !document.hidden); });
  }

  sync(false);
  progress(1);
  rootEl.__tour = api;
  return api;
}
