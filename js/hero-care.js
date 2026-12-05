// Home hero, phase 7 "Ongoing care 24/7": one real <button> per care hotspot (tour.json, building A, via careHotspots),
// over the 3D rings, and one non-modal popover that grows out of the circle it belongs to. With WebGL the buttons follow
// the rings' projected positions; without it (stills flipbook) they become a labelled row of chips on the still.
// Text only goes in with textContent. Opens on hover (120 ms intent), focus + Enter/Space, or tap; Esc, an outside
// press, or leaving phase 7 closes it. The popover follows its circle while the camera settles (it moves only a few px
// at phase 7, so closing would just make the card vanish mid-read).
import { careHotspots } from './home-core.js';
import { icon } from './tour/ui.js';

const PHONE = '888-340-6900';

export function careSpots({ root, stage, obstacles, bottomInset, reduced }) {
  const wrap = document.createElement('div');
  wrap.className = 'build__hots';
  wrap.hidden = true;
  stage.append(wrap);
  const pop = document.createElement('div');
  pop.className = 'build__pop';
  pop.id = 'build-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-labelledby', 'build-pop-t');
  pop.hidden = true;
  pop.innerHTML = `<span class="build__pop-tail" aria-hidden="true"></span><p class="build__pop-t" id="build-pop-t"></p><p class="build__pop-b"></p>
<p class="build__pop-a"><a class="btn"></a></p><p class="build__pop-e">Store emergency? Call <a href="tel:+18883406900">${PHONE}</a>, answered 24/7.</p>
<button type="button" class="build__pop-x" aria-label="Close">${icon('close')}</button>`;
  const [title, body] = pop.querySelectorAll('p');
  const link = pop.querySelector('.btn');
  let items = [], open = null, pinned = false, active = false, list = true, tIn = 0, tOut = 0;

  fetch('/am-concept-d15/data/tour.json').then((r) => r.json()).then((d) => {
    items = careHotspots(d.buildings.find((b) => b.id === 'A')).map((h) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'build__hot';
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', pop.id);
      btn.innerHTML = '<span class="build__hot-ring" aria-hidden="true"></span><span class="build__hot-l"></span>';
      btn.lastChild.textContent = h.label;
      btn.addEventListener('click', () => (open?.btn === btn && pinned ? close(false) : show(it, true)));
      btn.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse') return; clearTimeout(tOut); clearTimeout(tIn); if (open?.btn !== btn) tIn = setTimeout(() => show(it, false), 120); });
      btn.addEventListener('pointerleave', leave);
      const it = { h, btn };
      wrap.append(btn);
      return it;
    });
    sync();
  }).catch(() => { /* the phase-7 card keeps its own list of the same links */ });

  function leave(e) {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(tIn);
    if (open && !pinned) tOut = setTimeout(() => close(false), 200);
  }
  pop.addEventListener('pointerenter', () => clearTimeout(tOut));
  pop.addEventListener('pointerleave', leave);
  pop.querySelector('.build__pop-x').addEventListener('click', () => close(true));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); close(wrap.contains(document.activeElement) || pop.contains(document.activeElement)); } });
  document.addEventListener('pointerdown', (e) => { if (open && !pop.contains(e.target) && !open.btn.contains(e.target)) close(false); });
  addEventListener('scroll', () => { if (open) place(); }, { passive: true });
  addEventListener('resize', () => { if (open) place(); });

  function show(it, pin) {
    clearTimeout(tIn); clearTimeout(tOut);
    pinned = pin || (open?.btn === it.btn && pinned);
    if (open?.btn === it.btn) return;
    if (open) open.btn.setAttribute('aria-expanded', 'false');
    open = it;
    const { h, btn } = it;
    title.textContent = h.label;
    body.textContent = h.text;
    link.href = h.href;
    link.textContent = 'Request service for this';
    const vh = document.createElement('span');
    vh.className = 'vh';
    vh.textContent = `: ${h.label}`;
    link.append(vh);
    btn.setAttribute('aria-expanded', 'true');
    btn.after(pop);   // next in tab order after its circle
    pop.hidden = false;
    place();
    if (!reduced()) pop.animate([{ opacity: 0, transform: 'scale(.55)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }

  function close(focus) {
    clearTimeout(tIn); clearTimeout(tOut);
    if (!open) return;
    const { btn } = open;
    open = null; pinned = false;
    btn.setAttribute('aria-expanded', 'false');
    pop.hidden = true;
    if (focus && !btn.hidden) btn.focus({ preventScroll: true });
  }

  // fixed position next to the circle: above, below, right or left, whichever fits first inside the viewport and off
  // the obstacles (the timeline dots; on desktop the phase card; if it can, the other circles), then shifted along that side to stay in view
  function place() {
    const b = open.btn.getBoundingClientRect(), g = 6;   // the 48 px circle target (or chip)
    if (!b.width) return close(false);
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const m = 8, head = document.querySelector('.site-head')?.getBoundingClientRect().bottom || 0;
    const vw = document.documentElement.clientWidth, vb = innerHeight - bottomInset() - m, top = Math.max(m, head + m);
    const hits = obstacles().map((o) => o.getBoundingClientRect()).filter((o) => o.width);
    const dots = items.filter((it) => it !== open && !it.btn.hidden).map((it) => it.btn.getBoundingClientRect());
    const clear = (avoid, x, y, w, h) => x >= m && y >= top && x + w <= vw - m && y + h <= vb && !avoid.some((o) => x < o.right && x + w > o.left && y < o.bottom && y + h > o.top);
    // above, below, then beside (narrowed to the room there, down to 11rem: phones); first leaving the other circles
    // uncovered too, then only the dots and the card, which are never covered
    pop.style.width = '';
    const full = pop.offsetWidth, fullH = pop.offsetHeight, minW = 11 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    const sized = (w) => { if (w === full) return fullH; pop.style.width = `${w}px`; const h = pop.offsetHeight; pop.style.width = ''; return h; };
    const cands = [];
    const at = (side) => {
      const room = side === 'right' ? vw - m - (b.right + g) : side === 'left' ? b.left - g - m : full;
      const w = Math.min(full, Math.floor(room));
      if (w < Math.min(full, minW)) return null;
      const h = sized(w), clampY = (y) => Math.min(Math.max(y, top), vb - h), clampX = (x) => Math.min(Math.max(x, m), vw - m - w);
      return side === 'top' ? [side, clampX(cx - w / 2), b.top - g - h, w, h] : side === 'bottom' ? [side, clampX(cx - w / 2), b.bottom + g, w, h]
        : side === 'right' ? [side, b.right + g, clampY(cy - h / 2), w, h] : [side, b.left - g - w, clampY(cy - h / 2), w, h];
    };
    for (const sd of ['top', 'bottom', 'right', 'left']) { const c = at(sd); if (c) cands.push(c); }
    const pick = (avoid) => cands.find(([, x, y, w, h]) => clear(avoid, x, y, w, h));
    // nothing fits (a short phone stage): kept in view, the one that covers least of the dots, the card and its own circle
    const cover = ([, x, y, w, h]) => [...hits, b].reduce((s, o) => s + Math.max(0, Math.min(x + w, o.right) - Math.max(x, o.left)) * Math.max(0, Math.min(y + h, o.bottom) - Math.max(y, o.top)), 0);
    const last = () => cands.map(([sd, x, y, w, h]) => [sd, x, Math.min(Math.max(y, top), vb - h), w, h]).sort((p, q) => cover(p) - cover(q))[0];
    const [side, x, y, pw, ph] = pick([...hits, ...dots]) || pick(hits) || last();
    pop.style.width = pw === full ? '' : `${pw}px`;
    pop.dataset.side = side;
    pop.style.left = `${Math.round(x)}px`;
    pop.style.top = `${Math.round(y)}px`;
    pop.style.setProperty('--tx', `${Math.round(Math.min(Math.max(cx - x, 16), pw - 16))}px`);
    pop.style.setProperty('--ty', `${Math.round(Math.min(Math.max(cy - y, 16), ph - 16))}px`);
    pop.style.transformOrigin = `${Math.round(cx - x)}px ${Math.round(cy - y)}px`;
  }

  function sync() {
    wrap.hidden = !active || !items.length;
    wrap.classList.toggle('is-list', list);
    if (wrap.hidden) close(false);
  }

  return {
    /** on: phase 7 is current and its rings show; asList: no WebGL, so a row of labelled chips on the still */
    set(on, asList) {
      if (on === active && asList === list) return;
      active = on; list = asList;
      if (list) for (const it of items) { it.btn.hidden = false; it.btn.style.transform = ''; }
      sync();
      if (open) place();
    },
    /** after every 3D frame: buttons follow the rings (anchors: the stage's named 3D points) */
    frame(camera, anchors) {
      if (!active || list) return;
      const w = stage.clientWidth, hgt = stage.clientHeight;
      for (const it of items) {
        const a = anchors[it.h.anchor];
        const v = a && a.clone().project(camera);
        const vis = !!v && v.z < 1 && Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.97;
        if (it.btn.hidden === vis) it.btn.hidden = !vis;
        if (vis) it.btn.style.transform = `translate(${(((v.x + 1) / 2) * w).toFixed(1)}px, ${(((1 - v.y) / 2) * hgt).toFixed(1)}px)`;
        if (!vis && open === it) close(false);
      }
      if (open) place();
    },
    close,
  };
}
