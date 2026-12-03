// Job photo viewer: one shared dialog for every job photo on the site (slideshow slides, Projects cards, tour panel photos).
// It shows that job's photos in phase order and a "Related work" row. Built on first use; all text goes in with textContent.
// Native <dialog>: Esc closes, the page behind is inert, focus stays inside; Tab is also wrapped by hand for older engines.
import { loadJobData } from './job-data.js';
import { viewModel, srcsetOf, midSrc } from './viewer-core.js';
import { axisOf, commitDrag, dragSpeed, wrapIndex } from './slides-core.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const ARROW = { prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7' };
const SIZES = '(min-width: 1100px) 70vw, 100vw';
const ALL = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

let ui = null;        // built on first open
let data = null;      // { index, phases }
let view = null;      // the current view model
let at = 0, opener = null, token = 0;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
function arrow(dir) {
  const b = el('button', `pv-${dir}`);
  b.type = 'button';
  b.setAttribute('aria-label', dir === 'prev' ? 'Previous photo' : 'Next photo');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ARROW[dir]);
  svg.append(p); b.append(svg);
  return b;
}

function build() {
  const dlg = el('dialog', 'lb pv');
  dlg.setAttribute('aria-labelledby', 'pv-title');
  const top = el('div', 'pv-top');
  const head = el('div', 'pv-head');
  const title = el('h2', 'pv-title');
  title.id = 'pv-title'; title.tabIndex = -1;
  const sub = el('p', 'pv-sub');
  head.append(title, sub);
  const close = el('button', 'btn pv-close', 'Close');
  close.type = 'button';
  top.append(head, close);

  const stage = el('div', 'pv-stage');
  const img = el('img', 'pv-img');
  img.draggable = false; img.decoding = 'async';
  const msg = el('p', 'msg pv-msg');
  msg.hidden = true;
  const prev = arrow('prev'), next = arrow('next');
  stage.append(prev, img, msg, next);

  const cap = el('p', 'pv-cap');
  cap.setAttribute('aria-live', 'polite');
  const capText = el('span'), count = el('span', 'label');
  cap.append(capText, ' ', count);

  const rel = el('section', 'pv-rel');
  rel.setAttribute('aria-labelledby', 'pv-rel-h');
  const relH = el('h3', 'pv-rel-h', 'Related work');
  relH.id = 'pv-rel-h';
  const relList = el('ul', 'pv-rel-list');
  rel.append(relH, relList);

  dlg.append(top, stage, cap, rel);
  document.body.append(dlg);
  ui = { dlg, title, sub, close, stage, img, msg, prev, next, capText, count, rel, relList };

  close.addEventListener('click', () => dlg.close());
  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', onClose);
  dlg.addEventListener('keydown', onKey);
  drag(stage);
}

// ---- showing a photo ----
function paintImage(item) {
  const photo = data.index.photos.get(item.slug);
  const mine = ++token;
  const { img, msg } = ui;
  img.classList.remove('is-in');
  msg.hidden = false; msg.textContent = 'Loading photo';
  img.onload = () => { if (mine !== token) return; msg.hidden = true; img.classList.add('is-in'); };
  img.onerror = () => { if (mine !== token) return; msg.textContent = photo.alt || 'This photo could not be loaded.'; };   // the alt text stands in for a photo that will not load
  img.alt = photo.alt || '';
  img.sizes = SIZES;
  img.srcset = srcsetOf(photo);   // lazy: only the photo on screen is requested, at the size this screen needs
  img.src = midSrc(photo);
}

function paintRelated() {
  const { relList, rel } = ui;
  relList.textContent = '';
  rel.hidden = view.related.length === 0;
  for (const r of view.related) {
    const photo = data.index.photos.get(r.slug);
    const li = el('li');
    const b = el('button', 'pv-thumb');
    b.type = 'button';
    b.dataset.slug = r.slug;
    b.setAttribute('aria-label', `${r.name}: ${photo.alt}`.trim());
    const im = new Image();
    im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.draggable = false;
    im.srcset = srcsetOf(photo); im.sizes = '160px'; im.src = `/am-concept-d15/media/${photo.slug}-${photo.w[0]}.webp`;
    if (photo.width && photo.height) { im.width = photo.width; im.height = photo.height; }
    const fx = photo.fx ?? 50, fy = photo.fy ?? 50;
    im.style.objectPosition = `${fx}% ${fy}%`;
    const name = el('span', 'pv-thumb-name', r.label);
    const ph = el('span', 'label', r.phase ? `Phase ${r.phase}` : '');
    b.append(im, name, ph);
    b.addEventListener('click', () => { show(r.slug); ui.title.focus({ preventScroll: true }); });
    li.append(b);
    relList.append(li);
  }
}

function showItem(i) {
  at = wrapIndex(i, view.items.length);
  const item = view.items[at];
  ui.capText.textContent = item.caption;
  ui.count.textContent = view.items.length > 1 ? `${at + 1} of ${view.items.length}` : '';
  paintImage(item);
}

function show(slug) {
  view = viewModel(data.index, slug, data.phases);
  if (!view) return false;
  ui.title.textContent = view.heading;
  ui.sub.textContent = view.sub;
  const many = view.items.length > 1;
  ui.prev.hidden = ui.next.hidden = !many;
  paintRelated();
  showItem(view.at);
  ui.relList.scrollLeft = 0;
  return true;
}
const go = (d) => { if (view && view.items.length > 1) showItem(at + d); };

// ---- keys, focus ----
function onKey(e) {
  if (e.key === 'Tab') {   // wrap focus inside the dialog
    const list = [...ui.dlg.querySelectorAll(ALL)].filter((x) => !x.hidden && x.getClientRects().length);
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    return;
  }
  if (e.target.closest?.('.pv-rel-list')) return;   // arrows scroll the thumbnail row there
  if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
  else if ((e.key === 'Home' || e.key === 'End') && view.items.length > 1) { e.preventDefault(); showItem(e.key === 'Home' ? 0 : view.items.length - 1); }
}
function onClose() {
  token++;
  ui.img.removeAttribute('src'); ui.img.removeAttribute('srcset');
  document.documentElement.classList.remove('pv-open');
  const back = opener && opener.isConnected && opener.getClientRects().length ? opener : null;
  opener = null;
  const m = document.querySelector('main');
  if (!back && m && !m.hasAttribute('tabindex')) m.tabIndex = -1;
  (back || m)?.focus?.({ preventScroll: true });
}

// ---- drag / swipe on the photo (mouse, touch, pen): the photo follows the pointer; far or fast enough goes to the next one ----
function drag(stage) {
  let st = null, swallow = false;
  stage.addEventListener('pointerdown', (e) => {
    if (!view || view.items.length < 2 || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('button')) return;
    st = { id: e.pointerId, x0: e.clientX, y0: e.clientY, drag: false, samples: [{ x: e.clientX, t: performance.now() }] };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!st || e.pointerId !== st.id) return;
    const dx = e.clientX - st.x0, dy = e.clientY - st.y0;
    st.samples.push({ x: e.clientX, t: performance.now() });
    if (!st.drag) {
      const axis = axisOf(dx, dy);
      if (!axis) return;
      if (axis === 'scroll') { st = null; return; }
      st.drag = true;
      stage.setPointerCapture(e.pointerId);
    }
    ui.img.style.transform = `translateX(${dx}px)`;
  });
  const end = (e, cancelled) => {
    if (!st || e.pointerId !== st.id) return;
    const s = st; st = null;
    if (!s.drag) return;
    const dx = e.clientX - s.x0;
    ui.img.style.transform = '';
    swallow = true; setTimeout(() => { swallow = false; }, 60);
    if (!cancelled && commitDrag(dx, stage.clientWidth || 1, dragSpeed(s.samples))) go(dx < 0 ? 1 : -1);
  };
  stage.addEventListener('pointerup', (e) => end(e, false));
  stage.addEventListener('pointercancel', (e) => end(e, true));
  stage.addEventListener('click', (e) => { if (swallow) { e.preventDefault(); e.stopPropagation(); } }, true);
}

// ---- opening ----
/** Open the viewer on a photo. Resolves false when the photo is not one the site knows (nothing opens). */
export async function openViewer(slug, from) {
  try { data ||= await loadJobData(); } catch { return false; }
  if (!data.index.photos.has(slug)) return false;
  if (!ui) build();
  opener = from || document.activeElement;
  if (!show(slug)) return false;
  if (!ui.dlg.open) ui.dlg.showModal();
  document.documentElement.classList.add('pv-open');
  ui.close.focus({ preventScroll: true });
  return true;
}

// ---- what a click (or Enter on a slideshow) opens ----
function targetOf(t) {
  const btn = t.closest('button.photo-open[data-slug]');
  if (btn) return { slug: btn.dataset.slug, from: btn };
  const slide = t.closest('.slide[data-slug]');
  if (slide && !t.closest('button, .slides-bar')) return { slug: slide.dataset.slug, from: slide.closest('.slides-vp') || slide };   // the slide images ignore the pointer, so the slide itself is the target
  const card = t.closest('.gallery > li[data-slug]');
  const a = card && t.closest('a.thumb');
  if (a) return { slug: card.dataset.slug, from: a };
  return null;
}
document.addEventListener('click', async (e) => {
  if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || !(e.target instanceof Element)) return;
  const hit = targetOf(e.target);
  if (!hit) return;
  const link = e.target.closest('a.thumb');
  if (!link && !hit.from.matches('button.photo-open') && !(await probe(hit.slug))) return;
  e.preventDefault();
  if (!(await openViewer(hit.slug, hit.from)) && link) location.assign(link.href);   // viewer data missing: show the plain photo
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !(e.target instanceof Element) || !e.target.matches('.slides-vp')) return;
  const slug = e.target.querySelector('.slide.is-on')?.dataset.slug;
  if (slug && !e.defaultPrevented) { e.preventDefault(); openViewer(slug, e.target); }
});
// a slideshow that holds real photos says it opens the viewer (the 3D stills do not count)
for (const vp of document.querySelectorAll('.slides-vp')) {
  if ([...vp.querySelectorAll('.slide[data-slug]')].some((s) => !s.dataset.slug.startsWith('model-'))) vp.setAttribute('aria-description', 'Press Enter to open the photo viewer.');
}
async function probe(slug) { try { return (data ||= await loadJobData()).index.photos.has(slug); } catch { return false; } }
