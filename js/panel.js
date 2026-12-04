// DOM bits shared by the Home phase panel and the Virtual tour side panel (text only goes in with textContent).
import { coveredBy, careHotspots } from './home-core.js';

/** "Covered by" links for a phase, joined with a middle dot. */
export function fillCover(el, phase) {
  el.textContent = '';
  coveredBy(phase).forEach((c, i) => {
    if (i) { const s = document.createElement('span'); s.className = 'sep'; s.setAttribute('aria-hidden', 'true'); s.textContent = '·'; el.append(' ', s, ' '); }
    const a = document.createElement('a');
    a.href = c.href;
    a.textContent = c.text;
    el.append(a);
  });
}

/** Phase-7 hotspot list: label + "Request service for this" per row. Hides `wrap` when there is nothing to list. */
export function fillCare(wrap, list, building, phase, requestService) {
  const care = phase === 7 ? careHotspots(building) : [];
  wrap.hidden = !care.length;
  list.textContent = '';
  for (const h of care) {
    const li = document.createElement('li');
    const name = document.createElement('b');
    name.textContent = h.label;
    const a = document.createElement('a');
    a.href = h.href;
    a.className = 'arrow-link';
    a.append(requestService);
    const vh = document.createElement('span');
    vh.className = 'vh';
    vh.textContent = `: ${h.label}`;
    a.append(vh);
    li.append(name, a);
    list.append(li);
  }
}
