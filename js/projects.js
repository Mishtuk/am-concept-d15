// Projects: filter (radios, ?type=), photo count, accessible lightbox (native dialog: focus stays inside, Esc closes), Recent work band placement.
// Text comes from the page's own markup; nothing from the URL is ever shown.
import { typeFromQuery, queryForType, matchesType, countLine, position, step, bandIndex, INITIAL, moreLabel } from './projects-core.js';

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

// ---- lightbox ----
const dlg = document.querySelector('dialog.lb');
if (dlg && typeof dlg.showModal === 'function') {
  const img = dlg.querySelector('img');
  const msg = dlg.querySelector('.msg');
  const cap = dlg.querySelector('[data-lb-cap]');
  const cnt = dlg.querySelector('[data-lb-count]');
  let list = [], at = 0, from = null;

  function show(i) {
    at = i;
    const a = list[i].querySelector('a.thumb');
    const alt = a.querySelector('img').alt;
    img.hidden = true;
    msg.hidden = false;
    msg.textContent = 'Loading photo';
    img.onload = () => { img.hidden = false; msg.hidden = true; };
    img.onerror = () => { img.hidden = true; msg.textContent = alt; };   // the alt text stands in for a photo that will not load
    img.alt = alt;
    img.src = a.href;
    cap.textContent = list[i].querySelector('figcaption').textContent;
    cnt.textContent = position(i, list.length);
  }
  const go = (d) => show(step(at, list.length, d));

  grid.addEventListener('click', (e) => {
    const a = e.target.closest('a.thumb');
    if (!a) return;
    e.preventDefault();
    from = a;
    list = visible();
    show(list.indexOf(a.closest('li')));
    dlg.showModal();
  });
  dlg.querySelector('[data-lb-prev]').addEventListener('click', () => go(-1));
  dlg.querySelector('[data-lb-next]').addEventListener('click', () => go(1));
  dlg.querySelector('[data-lb-close]').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { img.removeAttribute('src'); (from?.isConnected && !from.closest('[hidden]') ? from : document.querySelector('.filter input:checked'))?.focus(); });
  dlg.addEventListener('keydown', (e) => {   // Esc is native; arrows move through the photos
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
  });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  let x0 = null;   // swipe
  dlg.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  dlg.addEventListener('touchend', (e) => { if (x0 !== null && Math.abs(e.changedTouches[0].clientX - x0) > 50) go(e.changedTouches[0].clientX < x0 ? 1 : -1); x0 = null; });
}
