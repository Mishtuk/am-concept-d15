// Projects: filter (radios, ?type=), photo count, hover phases, Recent work band placement. A click on a card opens the shared photo viewer (viewer.js).
// Text comes from the page's own markup; nothing from the URL is ever shown.
import { typeFromQuery, queryForType, matchesType, countLine, bandIndex, INITIAL, moreLabel, phaseSequence, HOVER_START_MS, HOVER_FIRST_MS, HOVER_STEP_MS } from './projects-core.js';
import { loadJobData } from './job-data.js';
import { hoverPlan, jobOf, phaseLine } from './viewer-core.js';

const items = [...document.querySelectorAll('.gallery > li[data-cat]')];
const countEl = document.querySelector('[data-count]');
const empty = document.querySelector('[data-empty]');
const band = document.querySelector('[data-recent]');
const grid = document.querySelector('.gallery');
const radios = [...document.querySelectorAll('.filter input[name="type"]')];
const more = document.querySelector('[data-more]');
let expanded = false;   // "Show all" pressed for the current group
const visible = () => items.filter((li) => !li.hidden);

const home = document.querySelector('[data-recent-home]');
const slot = Object.assign(document.createElement('li'), { className: 'recent' });
function placeBand() {   // after the 8th photo, else after the grid (DOM order = visual order)
  if (!band) return;
  const vis = visible();
  const at = bandIndex(vis.length);
  if (at < vis.length) { vis[at - 1].after(slot); slot.append(band); } else { slot.remove(); home.append(band); }
}

function apply(type, push) {
  const match = items.filter((li) => matchesType(type, li.dataset.cat));
  const n = expanded ? match.length : Math.min(INITIAL, match.length);
  const show = new Set(match.slice(0, n));
  for (const li of items) li.hidden = !show.has(li);
  countEl.textContent = countLine(n, match.length);
  more.hidden = n >= match.length;
  more.textContent = moreLabel(match.length);
  empty.hidden = match.length > 0;
  grid.hidden = match.length === 0;
  for (const r of radios) r.checked = r.value === type;
  if (push) history.replaceState(null, '', location.pathname + queryForType(type));
  placeBand();
}
radios.forEach((r) => r.addEventListener('change', () => { expanded = false; apply(r.value, true); }));
more.addEventListener('click', () => {   // reveal the rest; focus moves to the first new photo so keyboard and screen reader users land there
  const first = items.find((li) => li.hidden && matchesType(radios.find((r) => r.checked).value, li.dataset.cat));
  expanded = true; apply(radios.find((r) => r.checked).value, false);
  first?.querySelector('a.thumb').focus();
});
document.querySelector('[data-show-all]')?.addEventListener('click', () => { expanded = false; apply('all', true); radios[0].focus(); });
apply(typeFromQuery(location.search), false);

// ---- hover class (refine-2 4.1): hovering (or keyboard-focusing) a card zooms out slightly and cross-fades (900 ms) through photos, one per 2.5 s ----
// A card whose photo belongs to a job steps through that job's own photos in phase order (a job with one photo only zooms). A loose photo
// shows one photo per phase 1 to 5 from other jobs. Touch has no hover, so a tap only opens the viewer. Reduced motion: no zoom, no cycling.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const plainItems = items.filter((li) => !li.dataset.job);   // the job cards repeat a photo that already has its own card
const bank = plainItems.map((li) => ({ slug: li.dataset.slug, phase: Number(li.dataset.phase) || 0, li }));
const liBySlug = new Map(bank.map((b) => [b.slug, b.li]));
const cards = new WeakMap();
const loadData = () => loadJobData().catch(() => ({ index: null, phases: [] }));   // without the job data every card keeps the mixed behaviour

function cardOf(li) {
  let c = cards.get(li);
  if (!c) {
    const tag = li.querySelector('figcaption .tag');
    c = { li, frame: li.querySelector('.frame'), tag, saved: [...tag.childNodes].map((n) => n.cloneNode(true)), layers: null, active: false, run: 0, timer: 0 };
    cards.set(li, c);
  }
  return c;
}
function build(c, { index, phases }) {   // first hover: the photos for this card load now (nothing earlier)
  const host = document.createElement('span');
  host.className = 'hv';
  host.setAttribute('aria-hidden', 'true');
  const own = c.li.dataset.slug;
  const job = index ? jobOf(index, own) : null;
  const plan = hoverPlan(own, job ? index.byJob.get(job.id) : [], phaseSequence(items.indexOf(c.li), bank, own));
  c.layers = plan.seq.map((b) => ({ ...b, li: liBySlug.get(b.slug) })).filter((b) => b.li).map((b) => {
    const layer = document.createElement('span');
    layer.className = 'hv-l';
    const pic = b.li.querySelector('picture').cloneNode(true);
    const img = pic.querySelector('img');
    img.loading = 'eager'; img.alt = ''; img.draggable = false; img.removeAttribute('fetchpriority');
    const fx = b.li.querySelector('.frame').style;
    layer.style.setProperty('--fx', fx.getPropertyValue('--fx') || '50%');
    layer.style.setProperty('--fy', fx.getPropertyValue('--fy') || '50%');
    layer.append(pic);
    host.append(layer);
    return { layer, line: phaseLine(b.phase, phases.length || 7, phases[b.phase - 1]?.short) };
  });
  c.frame.append(host);
}
function settle(c) {   // ease back (the CSS fade) to the card's own photo and caption
  clearTimeout(c.timer);
  c.li.classList.remove('is-hov');
  for (const l of c.layers || []) l.layer.classList.remove('on');
  c.tag.replaceChildren(...c.saved.map((n) => n.cloneNode(true)));
}
function startCycle(li) {
  if (reducedMotion.matches) return;
  const c = cardOf(li);
  if (c.active) return;
  c.active = true;
  const run = ++c.run;
  const live = () => c.active && c.run === run;
  c.timer = setTimeout(async () => {   // the guard: sweeping the pointer across the grid starts nothing
    li.classList.add('is-hov');   // zoom out (CSS, 600 ms)
    const data = await loadData();
    if (!live()) return;
    if (!c.layers) build(c, data);
    let k = 0;
    const tick = () => {
      if (!live() || !c.layers.length) return;   // one photo: zoom only
      if (k < c.layers.length) {
        c.layers[k].layer.classList.add('on');
        c.tag.textContent = c.layers[k].line;
        k++;
      } else {   // back to the card's own photo, then round again while the pointer stays
        for (const l of c.layers) l.layer.classList.remove('on');
        c.tag.replaceChildren(...c.saved.map((n) => n.cloneNode(true)));
        k = 0;
      }
      c.timer = setTimeout(tick, HOVER_STEP_MS);
    };
    c.timer = setTimeout(tick, HOVER_FIRST_MS);
  }, HOVER_START_MS);
}
function stopCycle(li) {
  const c = cards.get(li);
  if (!c || !c.active) return;
  c.active = false;
  c.run++;
  settle(c);
}
for (const li of items) {
  li.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') startCycle(li); });
  li.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') stopCycle(li); });
  li.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) startCycle(li); });
  li.addEventListener('focusout', () => stopCycle(li));
}
