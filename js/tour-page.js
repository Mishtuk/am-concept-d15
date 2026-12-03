// Virtual tour page: stage + side panel. The side panel follows the model; the hotspot card lives in the panel.
import { bootStage } from './stage-boot.js';
import { phaseFromQuery, phaseCaption, firstSentence } from './home-core.js';
import { fillCover, fillCare } from './panel.js';
import { initSlides } from './slides.js';
import { loadJobData } from './job-data.js';
import { jobPhotoNode, openHint } from './job-slides.js';

const $ = (s, r = document) => r.querySelector(s);
const frame = $('[data-stage]');
const root = $('[data-tour-root]');
const panel = $('[data-tour-panel]');
if (frame && root && panel) {
  const data = await (await fetch('/am-concept-d15/data/tour.json')).json();
  const jobs = await loadJobData().catch(() => null);   // job photos for the panel; without them the nmboc.com photos stay
  const jobNodes = new Map();   // "A4" -> the panel photo for that building + phase (null when no job has one)
  const jobPhoto = (building, phase) => {
    const k = `${building}${phase}`;
    if (!jobNodes.has(k)) jobNodes.set(k, jobs ? jobPhotoNode(jobs.index, building, phase) : null);
    return jobNodes.get(k);
  };
  // the 7 no-JS photos double as the panel photos: copy them (the slideshow, else the single picture) before the tour rebuilds the root
  const pics = new Map([...root.querySelectorAll('[data-tour-fallback] figure[data-phase]')].map((f) => [Number(f.dataset.phase), (f.querySelector('[data-slides]') || f.querySelector('picture'))?.cloneNode(true)]));
  const els = { kicker: $('[data-tp-kicker]', panel), n: $('[data-tp-n]', panel), title: $('[data-tp-title]', panel), text: $('[data-tp-text]', panel), photo: $('[data-tp-photo]', panel), cover: $('[data-tp-cover]', panel), hot: $('[data-tp-hot]', panel), hotList: $('[data-tp-hotlist]', panel) };
  const index = $('[data-phase-index]');
  const piList = $('[data-pi-list]');
  let tour = null;
  let photoKey = '';   // what the panel photo shows (job photos for a building + phase, or the nmboc.com photos for a phase): the same key keeps the slideshow where it is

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
    const pic = pics.get(phase);
    const jp = jobPhoto(building, phase);
    const key = jp ? `job-${building}${phase}` : `phase-${phase}`;
    if (key !== photoKey || !els.photo.firstChild) {
      photoKey = key;
      els.photo.textContent = '';
      if (jp) {
        const frameEl = document.createElement('div');
        frameEl.className = 'frame';
        frameEl.style.setProperty('--ratio', '4/3');
        frameEl.append(jp.node);
        const cap = document.createElement('figcaption');
        cap.textContent = jp.caption;
        if (jp.count > 1) cap.setAttribute('data-slides-cap', '');
        els.photo.append(frameEl, cap, openHint());
        initSlides(els.photo);
      } else if (pic) {
        const frameEl = document.createElement('div');
        frameEl.className = 'frame';
        frameEl.style.setProperty('--ratio', '4/3');
        frameEl.append(pic.cloneNode(true));
        const cap = document.createElement('figcaption');
        cap.textContent = phaseCaption(phase, ph.short);   // a slideshow rewrites this per slide (data-slides-cap)
        if (pic.matches?.('[data-slides]')) cap.setAttribute('data-slides-cap', '');
        els.photo.append(frameEl, cap);
        initSlides(els.photo);
      }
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
