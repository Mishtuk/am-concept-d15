// Home: the 3D stage drives the phase panel (no scroll-driven changes).
import { bootStage } from './stage-boot.js';
import { fillCover, fillCare } from './panel.js';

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
  const jump7 = $('[data-jump7]');
  const textEl = $('.stage-text');
  let tour = null;

  function render({ building, phase }) {
    const b = data.buildings.find((x) => x.id === building);
    const ph = data.phases[phase - 1];
    els.kicker.textContent = data.ui.phaseOf.replace('{n}', phase).replace('{total}', data.phases.length);
    els.n.textContent = String(phase);
    els.title.textContent = ph.title;
    els.text.textContent = b.phases[String(phase)] || '';
    fillCover(els.cover, phase);
    fillCare(els.hot, els.hotList, b, phase, data.ui.requestService);
    els.tour.href = `/am-concept-d15/tour.html?phase=${phase}`;
    for (const f of panel.querySelectorAll('[data-pf]')) f.hidden = Number(f.dataset.pf) !== phase;
    if (jump7) jump7.hidden = phase === 7;
  }

  const slot = (n) => $(`[data-slot="${n}"]`);
  tour = await bootStage({
    frame, root, data, text: $('[data-load-text]'),
    opts: {
      compact: true, building: 'A', phase: 6, hash: false, autoRotate: true,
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
