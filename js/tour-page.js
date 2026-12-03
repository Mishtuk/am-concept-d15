// Virtual tour page: stage + side panel. The side panel follows the model; the hotspot card lives in the panel.
import { bootStage } from './stage-boot.js';
import { phaseFromQuery, phaseCaption, firstSentence } from './home-core.js';
import { fillCover, fillCare } from './panel.js';

const $ = (s, r = document) => r.querySelector(s);
const frame = $('[data-stage]');
const root = $('[data-tour-root]');
const panel = $('[data-tour-panel]');
if (frame && root && panel) {
  const data = await (await fetch('/am-concept-d15/data/tour.json')).json();
  // the 7 no-JS photos double as the panel photos: copy them before the tour rebuilds the root
  const pics = new Map([...root.querySelectorAll('[data-tour-fallback] figure[data-phase]')].map((f) => [Number(f.dataset.phase), f.querySelector('picture')?.cloneNode(true)]));
  const els = { kicker: $('[data-tp-kicker]', panel), n: $('[data-tp-n]', panel), title: $('[data-tp-title]', panel), text: $('[data-tp-text]', panel), photo: $('[data-tp-photo]', panel), cover: $('[data-tp-cover]', panel), hot: $('[data-tp-hot]', panel), hotList: $('[data-tp-hotlist]', panel) };
  const index = $('[data-phase-index]');
  const piList = $('[data-pi-list]');
  let tour = null;

  function render({ building, phase }) {
    const b = data.buildings.find((x) => x.id === building);
    const ph = data.phases[phase - 1];
    els.kicker.textContent = `${b.name} · ${data.ui.phaseOf.replace('{n}', phase).replace('{total}', data.phases.length)}`;
    els.n.textContent = String(phase);
    els.title.textContent = ph.title;
    els.text.textContent = b.phases[String(phase)] || '';
    fillCover(els.cover, phase);
    fillCare(els.hot, els.hotList, b, phase, data.ui.requestService);
    renderIndex(b, phase);
    els.photo.textContent = '';
    const pic = pics.get(phase);
    if (pic) {
      const frameEl = document.createElement('div');
      frameEl.className = 'frame';
      frameEl.style.setProperty('--ratio', '4/3');
      frameEl.append(pic.cloneNode(true));
      const cap = document.createElement('figcaption');
      cap.textContent = phaseCaption(phase, ph.short);
      els.photo.append(frameEl, cap);
    }
  }

  // 7-column phase index under the stepper: numeral, name, first sentence of the phase text; a click jumps the stage to that phase
  function renderIndex(b, current) {
    piList.textContent = '';
    for (const ph of data.phases) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      if (ph.n === current) btn.setAttribute('aria-current', 'true');
      const n = document.createElement('span');
      n.className = 'numeral';
      n.setAttribute('aria-hidden', 'true');
      n.textContent = String(ph.n);
      const name = document.createElement('strong');
      name.textContent = ph.short;
      const line = document.createElement('span');
      line.className = 'pi-line';
      line.textContent = firstSentence(b.phases[String(ph.n)] || '');
      const vh = document.createElement('span');
      vh.className = 'vh';
      vh.textContent = `Phase ${ph.n}: `;
      btn.append(n, vh, name, line);
      btn.addEventListener('click', () => {
        tour?.setPhase(ph.n);
        frame.scrollIntoView({ block: 'start' });   // instant: nothing scrolls on its own
        els.title.focus({ preventScroll: true });
      });
      li.append(btn);
      piList.append(li);
    }
    index.hidden = false;
  }

  const slot = (n) => $(`[data-slot="${n}"]`);
  tour = await bootStage({
    frame, root, data, text: $('[data-load-text]'),
    opts: {
      phase: phaseFromQuery(location.search), playAll: true, autoRotate: true,
      slots: { picker: slot('picker'), card: slot('card') },
      onChange: render,
    },
  });
}
