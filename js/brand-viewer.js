// Brand viewer (refine-2 6.2): one <dialog class="bv"> per page, built on the first open. A click on a logo tile (data-brand)
// shows NMBOC's job photos for that brand and a link to the brand's own site. All text goes in with textContent.
// A tile that is a link (the brand has a program page) still goes to the page for a modified or middle click and with no script.
import { loadJobData } from './job-data.js';
import { srcsetOf, midSrc } from './viewer-core.js';
import { brandView } from './brand-viewer-core.js';
import { openViewer } from './viewer.js';

const ALL = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';
let ui = null, data = null, opener = null;
// hrefs come from same-origin JSON; only an https URL or a site path is ever set (security review F4)
const safeHref = (u) => (/^(https:\/\/|\/(?!\/))/.test(String(u)) ? String(u) : '');
const cards = new Map();   // brand slug -> its card list, built once so its hover slideshows are set up once

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

async function load() {
  const get = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
  data ||= Promise.all([get('/am-concept-d15/data/brands.json'), get('/am-concept-d15/data/brand-work.json'), loadJobData(), import('./slides.js')])
    .then(([brands, work, jobs, slides]) => ({ brands, work, index: jobs.index, initSlides: slides.initSlides }))
    .catch((e) => { data = null; throw e; });
  return data;
}

function build() {
  const dlg = el('dialog', 'bv');
  dlg.setAttribute('aria-labelledby', 'bv-title');
  const inner = el('div', 'bv-in');
  const top = el('div', 'bv-top');
  const tile = el('span', 'bv-logo');
  const logo = new Image();
  logo.alt = ''; logo.decoding = 'async';
  const name = el('span', 'logo-name'); name.hidden = true;
  tile.append(logo, name);
  const title = el('h2', 'bv-title'); title.id = 'bv-title'; title.tabIndex = -1;
  const close = el('button', 'btn pv-close', 'Close'); close.type = 'button';
  const page = el('a', 'arrow-link bv-page'); page.hidden = true;
  top.append(tile, title, close);
  const label = el('p', 'label bv-label');
  const body = el('div', 'bv-body');
  const foot = el('p', 'bv-foot');
  const visit = el('a', 'btn btn-2'); visit.target = '_blank'; visit.rel = 'noopener noreferrer';
  const hint = el('span', 'vh', ' (opens in a new tab)');
  visit.append(el('span'), hint);
  foot.append(visit);
  inner.append(top, page, label, body, foot);
  dlg.append(inner);
  document.body.append(dlg);
  ui = { dlg, logo, name, title, page, label, body, visit, foot };
  close.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });   // only the backdrop: the content sits in .bv-in
  dlg.addEventListener('close', onClose);
  dlg.addEventListener('keydown', onKey);
}

function jobCards(v, d) {
  const ul = el('ul', 'bv-grid');
  for (const j of v.cards) {
    const photos = j.slugs.map((s) => d.index.photos.get(s)).filter(Boolean);
    if (!photos.length) continue;
    const li = el('li', 'bv-card fig slides slides--hover');
    li.dataset.slides = ''; li.dataset.play = 'hover';
    const frame = el('div', 'frame');
    frame.style.setProperty('--ratio', '4/3');
    const vp = el('div', 'slides-vp');
    const track = el('ul', 'slides-track');
    track.setAttribute('aria-live', 'off');
    photos.forEach((p, i) => {
      const s = el('li', i ? 'slide' : 'slide is-on');   // no data-slug: a click here is the card's, not the photo viewer's
      s.setAttribute('role', 'group'); s.setAttribute('aria-roledescription', 'slide'); s.setAttribute('aria-label', `${i + 1} of ${photos.length}`);
      s.style.setProperty('--fx', `${p.fx ?? 50}%`); s.style.setProperty('--fy', `${p.fy ?? 50}%`);
      const im = new Image();
      im.alt = p.alt || ''; im.draggable = false; im.decoding = 'async'; im.loading = 'lazy';
      im.sizes = '(min-width: 820px) 15rem, 45vw'; im.srcset = srcsetOf(p); im.src = midSrc(p);
      if (p.width && p.height) { im.width = p.width; im.height = p.height; }
      if (i) { s.setAttribute('aria-hidden', 'true'); s.inert = true; const t = document.createElement('template'); t.content.append(im); s.append(t); } else s.append(im);
      track.append(s);
    });
    vp.append(track); frame.append(vp);
    const h3 = el('h3', 'bv-card-t'); if (j.href) { const a = el('a'); a.href = safeHref(j.href); a.textContent = j.name; h3.append(a); } else h3.textContent = j.name;   // the gallery card has no job page
    const line = el('p', 'label', j.line);
    const many = photos.length > 1;
    const view = el('button', 'btn btn-2 bv-view', many ? 'View photos' : 'View photo'); view.type = 'button';
    view.setAttribute('aria-label', `${many ? 'View photos' : 'View photo'}: ${j.name}`);
    view.addEventListener('click', () => openViewer(j.slugs[0], view));
    li.append(frame, h3, line, view);
    ul.append(li);
  }
  return ul;
}

function paint(slug, d) {
  const v = brandView(slug, d.brands, d.work, d.index.photos);
  if (!v) return false;
  ui.title.textContent = v.name;
  if (v.logo) { ui.logo.hidden = false; ui.logo.src = v.logo; ui.logo.width = v.width; ui.logo.height = v.height; } else ui.logo.hidden = true;
  ui.name.hidden = !v.nameLabel; ui.name.textContent = v.nameLabel ? v.name : '';
  ui.page.hidden = !safeHref(v.page);
  if (safeHref(v.page)) { ui.page.href = safeHref(v.page); ui.page.textContent = `Open the ${v.name} page`; }
  ui.label.hidden = !!v.empty;
  ui.label.textContent = `Our work for ${v.name}`;
  ui.body.textContent = '';
  if (v.empty) ui.body.append(el('p', 'pg-empty', v.empty));
  else {
    if (!cards.has(slug)) { cards.set(slug, jobCards(v, d)); }
    ui.body.append(cards.get(slug));
    d.initSlides(ui.body);
  }
  ui.visit.hidden = !safeHref(v.url);
  if (safeHref(v.url)) { ui.visit.href = safeHref(v.url); ui.visit.firstElementChild.textContent = `Visit the ${v.name} website`; }
  return true;
}

function onKey(e) {
  if (e.key !== 'Tab') return;   // wrap Tab inside the dialog (older engines)
  const list = [...ui.dlg.querySelectorAll(ALL)].filter((x) => !x.hidden && x.getClientRects().length);
  if (!list.length) return;
  const first = list[0], last = list[list.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}
function onClose() {
  document.documentElement.classList.remove('bv-open');
  const back = opener && opener.isConnected && opener.getClientRects().length ? opener : document.querySelector('main');
  opener = null;
  if (back && !back.matches('a, button') && !back.hasAttribute('tabindex')) back.tabIndex = -1;
  back?.focus?.({ preventScroll: true });
}

/** Open the dialog for a brand slug. Resolves false when nothing opens (data missing, unknown brand). */
export async function openBrand(slug, from) {
  let d;
  try { d = await load(); } catch { return false; }
  if (!ui) build();
  if (!paint(slug, d)) return false;
  opener = from || document.activeElement;
  if (!ui.dlg.open) ui.dlg.showModal();
  document.documentElement.classList.add('bv-open');
  ui.dlg.scrollTop = 0;
  ui.title.focus({ preventScroll: true });
  return true;
}

document.addEventListener('click', async (e) => {
  if (e.defaultPrevented || e.button > 0 || !(e.target instanceof Element)) return;
  const t = e.target.closest('.logo-btn[data-brand]');
  if (!t) return;
  if (t.tagName === 'A' && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;   // open the page as a normal link
  e.preventDefault();
  if (!(await openBrand(t.dataset.brand, t)) && t.tagName === 'A') location.assign(t.href);   // data missing: go to the page
});
