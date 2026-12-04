// Home: the 3D stage drives the phase panel (no scroll-driven changes).
import { bootStage } from './stage-boot.js';
import { fillCover, fillCare } from './panel.js';
import { resetSlides, initSlides } from './slides.js';
import { loadJobData } from './job-data.js';
import { jobPhotoNode, openHint } from './job-slides.js';

const $ = (s, r = document) => r.querySelector(s);
const frame = $('[data-stage]');
const root = $('[data-tour-root]');
const panel = $('[data-phase-panel]');
if (frame && root && panel) {
  const data = await (await fetch('/am-concept-d15/data/tour.json')).json();
  const els = {
    kicker: $('[data-pp-kicker]', panel), n: $('[data-pp-n]', panel), title: $('[data-pp-title]', panel), text: $('[data-pp-text]', panel),
    cover: $('[data-pp-cover]', panel), hot: $('[data-pp-hot]', panel), hotList: $('[data-pp-hotlist]', panel), tour: $('[data-pp-tour]', panel),
  };
  const jobs = await loadJobData().catch(() => null);   // job photos for the panel; without them the nmboc.com photos stay
  const plain = new Map();   // phase box -> its nmboc.com photos, kept while job photos are shown instead
  const shown = new Map();   // phase box -> what it shows now ("plain" or "A4")
  const jobFigs = new Map();   // "A4" -> the job photo figure for that building + phase (null: none)
  function jobFigure(building, phase) {
    const k = `${building}${phase}`;
    if (!jobFigs.has(k)) {
      const jp = jobs ? jobPhotoNode(jobs.index, building, phase) : null;
      let fig = null;
      if (jp) {
        fig = document.createElement('figure');
        fig.className = 'fig';
        const frameEl = document.createElement('div');
        frameEl.className = 'frame';
        frameEl.style.setProperty('--ratio', '4/3');
        frameEl.append(jp.node);
        const cap = document.createElement('figcaption');
        cap.textContent = jp.caption;
        if (jp.count > 1) cap.setAttribute('data-slides-cap', '');
        fig.append(frameEl, cap, openHint());
      }
      jobFigs.set(k, fig);
    }
    return jobFigs.get(k);
  }
  // the box for this phase shows job photos of the chosen building type, or the nmboc.com photos when no job has one
  function fillPhotos(f, building, phase) {
    if (!plain.has(f)) plain.set(f, [...f.childNodes]);
    const fig = jobFigure(building, phase);
    const want = fig ? `${building}${phase}` : 'plain';
    if (shown.get(f) === want) return;
    shown.set(f, want);
    f.replaceChildren(...(fig ? [fig] : plain.get(f)));
    if (fig) initSlides(f);
  }
  // first paint: the panel photos wait (hidden) until the job photos are in, so the nmboc.com photos never flash and swap (refine-2 4.6)
  const ppPhoto = $('.pp-photo', panel), pf6 = ppPhoto?.querySelector('[data-pf="6"]');
  if (pf6) fillPhotos(pf6, 'A', 6);   // the panel opens on phase 6 of the Anchor store; render() keeps whatever is already shown
  ppPhoto?.setAttribute('data-ready', '');
  const jump7 = $('[data-jump7]');
  const textEl = $('.stage-text');
  let tour = null;

  // refine-2 8.2 / jury call 4: the stage opens on the Ivyland HQ model; the phases section below is about the Anchor
  // store, and the first phase press loads it at that phase.
  const PHASE_BUILDING = 'A';
  function render({ building, phase, asBuilt }) {
    if (asBuilt) building = PHASE_BUILDING;
    const b = data.buildings.find((x) => x.id === building);
    const ph = data.phases[phase - 1];
    els.kicker.textContent = data.ui.phaseOf.replace('{n}', phase).replace('{total}', data.phases.length);
    els.n.textContent = String(phase);
    els.title.textContent = ph.title;
    els.text.textContent = b.phases[String(phase)] || '';
    fillCover(els.cover, phase);
    fillCare(els.hot, els.hotList, b, phase, data.ui.requestService);
    els.tour.href = `/am-concept-d15/tour.html?phase=${phase}`;
    for (const f of panel.querySelectorAll('[data-pf]')) {
      const on = Number(f.dataset.pf) === phase;
      if (on) fillPhotos(f, building, phase);
      if (on && f.hidden) { f.hidden = false; resetSlides(f); } else f.hidden = !on;   // a phase that becomes active starts again at slide 1
    }
    if (jump7) jump7.hidden = phase === 7;
  }

  const slot = (n) => $(`[data-slot="${n}"]`);
  tour = await bootStage({
    frame, root, data, text: $('[data-load-text]'),
    opts: {
      compact: true, building: 'D', phase: 6, hash: false, autoRotate: true, phaseBuilding: PHASE_BUILDING,
      slots: { picker: slot('picker'), pause: slot('pause'), under: slot('under'), phasebar: slot('phasebar'), card: slot('card') },
      // the headline panel covers the stage's left side from 1100px: centre the model in the rest (AD1 ruling 1)
      stageShift: () => {
        if (innerWidth < 1100 || !textEl) return 0;
        const f = frame.getBoundingClientRect(), p = textEl.getBoundingClientRect();
        return f.width ? Math.max(0, Math.min(0.4, (p.right - f.left) / f.width / 2)) : 0;
      },
      onChange: render,
    },
  });
  if (frame.dataset.state === 'fallback') {   // no model to pick on (W6 review 2)
    const lede = document.querySelector('#phases .sec-lede');
    if (lede) lede.textContent = 'Every store goes through the same seven phases, from the empty site to the care that follows.';
  }
  if (tour && jump7) {
    const pn = $('.tour-prevnext');   // the third control joins Previous / Next in one row
    if (pn) { const row = jump7.parentElement; pn.append(jump7); row.remove(); }
    jump7.hidden = tour.getState().phase === 7;
    jump7.addEventListener('click', () => {
      tour.setPhase(7);
      els.title.focus({ preventScroll: true });
    });
  }
}
