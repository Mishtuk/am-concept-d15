// Virtual tour page: stage + side panel. The side panel follows the model; the hotspot card lives in the panel.
import { bootStage } from './stage-boot.js';
import { phaseFromQuery, phaseCaption, firstSentence } from './home-core.js';
import { fillCover, fillCare } from './panel.js';
import { initSlides } from './slides.js';
import { loadJobData } from './job-data.js';
import { jobPhotoNode, openHint } from './job-slides.js';

const $ = (s, r = document) => r.querySelector(s);
const buildingFromQuery = (search, data) => {
  const id = (new URLSearchParams(search).get('building') || '').toUpperCase();
  return data.buildings.some((b) => b.id === id) ? id : undefined;
};
const motionOK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && document.documentElement.dataset.motion !== 'off';

// Project models (refine-2 8.6): a placeholder card per job in jobs.json, grouped by store type (each type's name and
// button words are said once, at group level). A card shows the line drawing of its store type and the job's town;
// pressing it opens that store type on the stage. Every text goes in with textContent.
function renderModels(host, jobs, data, open) {
  const box = host.querySelector('[data-models-list]');
  if (!box || !jobs?.length) return;
  const line = { A: 'a', B: 'b', C: 'c' };
  box.textContent = '';
  for (const b of data.buildings) {
    const mine = jobs.filter((j) => j.building === b.id);
    if (!mine.length || !line[b.id]) continue;
    const group = document.createElement('div');
    group.className = 'model-group';
    const h = document.createElement('h3');
    h.id = `models-${b.id}`;
    h.textContent = b.name;
    const count = document.createElement('span');
    count.className = 'model-meta';
    count.textContent = mine.length === 1 ? '1 job' : `${mine.length} jobs`;
    h.append(' ', count);
    const list = document.createElement('ul');
    list.className = 'models-grid';
    const seen = new Map();
    mine.forEach((job, i) => {
      const n = (seen.get(job.town) || 0) + 1;
      seen.set(job.town, n);
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'model-card';
      btn.setAttribute('aria-describedby', h.id);
      const frameEl = document.createElement('span');
      frameEl.className = 'model-frame';
      const img = document.createElement('img');   // black lines on clear: the theme recolours them (tour.css)
      const base = `/am-concept-d15/media/model-line-${line[b.id]}-${((i + Math.floor(i / 4)) % 4) + 1}`;   // 4 views per type, stepping diagonally: no column repeats
      img.src = `${base}-480.webp`;
      img.srcset = `${base}-480.webp 480w, ${base}-960.webp 960w`;
      img.sizes = '(min-width: 1200px) 18rem, (min-width: 900px) 30vw, 45vw';
      img.width = 960; img.height = 720;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      frameEl.append(img);
      const name = document.createElement('span');
      name.className = 'model-town';
      name.textContent = job.client ? `${job.client}, ${job.town}` : (n > 1 ? `${job.town}, job ${n}` : job.town);   // brand from jobs.json (AD r2-final F2)
      btn.append(frameEl, name);
      btn.addEventListener('click', () => open(b.id));
      li.append(btn);
      list.append(li);
    });
    const act = document.createElement('p');
    act.className = 'model-act';
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn btn-2';
    openBtn.textContent = (data.ui.modelsOpen || 'Open the {type} model').replace('{type}', b.name.toLowerCase());
    openBtn.addEventListener('click', () => open(b.id));
    act.append(openBtn);
    group.append(h, list, act);
    box.append(group);
  }
  host.hidden = !box.children.length;
}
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

  const covered = els.cover.closest('.covered');
  const hqBox = $('[data-tp-hq]', panel);   // HQ selected: "See a store built" + the three store types (review 1 #4)
  function render({ building, phase, asBuilt }) {
    const b = data.buildings.find((x) => x.id === building);
    const ph = data.phases[phase - 1];
    panel.toggleAttribute('data-as-built', !!asBuilt);
    if (hqBox) hqBox.hidden = true;
    if (covered) covered.hidden = !!asBuilt;
    if (asBuilt) {   // Ivyland HQ (refine-2 8.1): as built only, no phase, no photo, no hotspots
      els.kicker.textContent = '';   // the title already names it
      els.n.textContent = '';
      els.title.textContent = b.name;
      els.text.textContent = b.note || '';
      els.hot.hidden = true;
      if (hqBox) hqBox.hidden = false;
      els.photo.textContent = '';
      photoKey = '';
      renderIndex(data.buildings.find((x) => !x.asBuilt), 0);
      return;
    }
    els.kicker.textContent = `${b.name} · ${data.ui.phaseOf.replace('{n}', phase).replace('{total}', data.phases.length)}`;
    els.n.textContent = String(phase).padStart(2, '0');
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
    els.photo.setAttribute('data-ready', '');   // first photo is in: the panel photo may paint (refine-2 4.6)
  }

  // 7-column phase index under the stepper: numeral, name, first sentence of the phase text; a click jumps the stage to that phase
  function renderIndex(b, current) {
    piList.textContent = '';
    for (const ph of data.phases) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      if (ph.n === current) btn.setAttribute('aria-current', 'true');   // current 0 (HQ): none
      const n = document.createElement('span');
      n.className = 'numeral';
      n.setAttribute('aria-hidden', 'true');
      n.textContent = String(ph.n).padStart(2, '0');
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
      phase: phaseFromQuery(location.search) ?? 6, playAll: true, autoRotate: true,
      building: buildingFromQuery(location.search, data),   // ?building=D opens the Ivyland HQ model
      phaseBuilding: 'A',   // from HQ a phase press opens the Anchor store (call 4, both pages)
      slots: { picker: slot('picker'), card: slot('card') },
      onChange: render,
    },
  });

  els.photo.setAttribute('data-ready', '');   // also when the model never mounted (no render ran)
  const openBuilding = (id) => {
    const api = tour || root.__tour;
    if (api) api.setBuilding(id);
    frame.scrollIntoView({ block: 'start', behavior: motionOK() ? 'smooth' : 'auto' });
    els.title.focus({ preventScroll: true });
  };
  for (const btn of panel.querySelectorAll('[data-open-b]')) btn.addEventListener('click', () => openBuilding(btn.dataset.openB));
  const models = $('[data-models]');
  if (models) {
    const jobList = await fetch('/am-concept-d15/data/jobs.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    renderModels(models, jobList, data, openBuilding);
  }
}
