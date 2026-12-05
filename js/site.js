// Shared behaviour: theme button and switch, Colors panel, header menu, services panel, action bar, service-page rail.
import { cleanTheme, cleanScheme, effectiveTheme, nextTheme, fabLabel, readPref, writePref } from './prefs.js';
import './viewer.js';   // job photo viewer: opens on a click on any job photo (loads its data on first use)
import './ba.js';       // before / after slider on job pages with both photos (round 3 N-R1)
import './reveal.js';   // rule draw-on and photo clip-in on scroll (round 3 B-R4)

const root = document.documentElement;
const dark = matchMedia('(prefers-color-scheme: dark)');

const fab = document.querySelector('[data-theme-fab]');
function paintTheme() {
  const saved = readPref(localStorage, 'nmboc-theme');
  const now = effectiveTheme(saved, dark.matches);
  for (const sw of document.querySelectorAll('[data-theme-switch]')) {
    for (const b of sw.querySelectorAll('[data-theme-set]')) b.setAttribute('aria-checked', String(b.dataset.themeSet === now));
  }
  fab?.setAttribute('aria-label', fabLabel(saved, dark.matches));   // the icon follows the CSS; the label follows the theme in force
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const metas = [...document.querySelectorAll('meta[name="theme-color"]')];
const paintMeta = () => { const bg = getComputedStyle(root).getPropertyValue('--bg').trim(); if (bg) for (const m of metas) m.content = bg; };
function setTheme(v) {
  v = cleanTheme(v);
  if (v) root.dataset.theme = v;
  writePref(localStorage, 'nmboc-theme', v);
  paintTheme();
  paintMeta();
}
for (const sw of document.querySelectorAll('[data-theme-switch]')) {
  const btns = [...sw.querySelectorAll('[data-theme-set]')];
  btns.forEach((b) => b.addEventListener('click', () => setTheme(b.dataset.themeSet)));
  sw.addEventListener('keydown', (e) => {
    const i = btns.indexOf(document.activeElement);
    if (i < 0 || !/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
    e.preventDefault();
    const n = btns[(i + (/Right|Down/.test(e.key) ? 1 : btns.length - 1)) % btns.length];
    n.focus(); setTheme(n.dataset.themeSet);
  });
}
// the round theme button: one press flips the theme in force (a 200 ms crossfade when motion is allowed)
fab?.addEventListener('click', () => {
  const next = nextTheme(readPref(localStorage, 'nmboc-theme'), dark.matches);
  if (document.startViewTransition && !reduced.matches) document.startViewTransition(() => setTheme(next)); else setTheme(next);
});
paintTheme();
dark.addEventListener('change', () => { paintTheme(); if (!readPref(localStorage, 'nmboc-theme')) paintMeta(); });

// Colors: ten color sets (D19). The pick is saved in this browser and applied before first paint by theme-init.js.
const colorLists = [...document.querySelectorAll('[data-colors-list]')];
function setScheme(v) {
  v = cleanScheme(v);
  writePref(localStorage, 'nmboc-scheme', v);
  for (const r of document.querySelectorAll('[data-colors-list] input')) r.checked = r.value === (v || 'navy');
  const apply = () => { if (v) root.dataset.scheme = v; else delete root.dataset.scheme; paintMeta(); };
  if (document.startViewTransition && !reduced.matches) document.startViewTransition(apply); else apply();   // a 200 ms crossfade, nothing moves
}
colorLists.forEach((list, i) => {
  for (const r of list.querySelectorAll('input[type="radio"]')) {
    r.name = `pal${i}`;
    r.checked = r.value === (root.dataset.scheme || 'navy');
    r.addEventListener('change', () => setScheme(r.value));
  }
});
if (root.dataset.scheme || root.dataset.theme) paintMeta();

const cPanel = document.getElementById('colors-panel');
const cBtns = [...document.querySelectorAll('[data-colors-open]')];
const siteHead = document.querySelector('.site-head');
// header shadow only after the page scrolls: one IntersectionObserver on a 1px sentinel, no scroll listener, no layout reads
const sentinel = document.querySelector('.head-sentinel');
if (siteHead && sentinel && 'IntersectionObserver' in window) new IntersectionObserver(([e]) => siteHead.classList.toggle('is-scrolled', !e.isIntersecting)).observe(sentinel);
let closeSvc = () => {};   // set by the Services panel below, so only one header popover is open at a time
let lastTrigger = null;   // the button that opened the panel (header or footer): focus returns there
const closeColors = (back = true) => {
  if (!cPanel || cPanel.hidden) return;
  const had = cPanel.contains(document.activeElement);
  cPanel.hidden = true;
  for (const b of cBtns) b.setAttribute('aria-expanded', 'false');
  cPanel.classList.remove('is-foot');
  if (back && had) (lastTrigger && lastTrigger.offsetParent ? lastTrigger : cBtns.find((b) => b.offsetParent) || cBtns[0])?.focus();
};
if (cPanel && cBtns.length) {
  const openColors = (trigger) => {
    closeSvc();
    lastTrigger = trigger;
    cPanel.classList.toggle('is-foot', !!trigger?.closest('.foot'));   // from the footer the panel is a fixed popover above the theme button
    cPanel.style.setProperty('--hdr', `${Math.round(siteHead.getBoundingClientRect().bottom)}px`);
    cPanel.hidden = false;
    for (const b of cBtns) b.setAttribute('aria-expanded', 'true');
    (cPanel.querySelector('input:checked') || cPanel.querySelector('input'))?.focus();
  };
  for (const b of cBtns) b.addEventListener('click', () => (cPanel.hidden ? openColors(b) : closeColors()));
  cPanel.querySelector('[data-colors-close]').addEventListener('click', () => closeColors());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !cPanel.hidden) closeColors(); });
  document.addEventListener('click', (e) => { if (!cPanel.hidden && !cPanel.contains(e.target) && !e.target.closest('[data-colors-open]')) closeColors(false); });
  document.addEventListener('focusout', (e) => { const t = e.relatedTarget; if (!cPanel.hidden && t && !cPanel.contains(t) && !cBtns.includes(t)) closeColors(false); });
}

// header menu (native dialog: focus is trapped and Esc closes; focus returns to the Menu button)
const dlg = document.getElementById('menu-dialog');
const openBtn = document.querySelector('[data-menu-open]');
if (dlg && openBtn && typeof dlg.showModal === 'function') {
  openBtn.addEventListener('click', () => { closeColors(false); dlg.showModal(); openBtn.setAttribute('aria-expanded', 'true'); });
  dlg.querySelector('[data-menu-close]').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { openBtn.setAttribute('aria-expanded', 'false'); openBtn.focus(); });
  dlg.addEventListener('click', (e) => { if (e.target.closest('a')) dlg.close(); });
  matchMedia('(min-width: 68.75em)').addEventListener('change', (e) => { if (e.matches && dlg.open) dlg.close(); });
}

// services disclosure
const sub = document.querySelector('.sub-btn');
const panel = document.getElementById('svc-panel');
if (sub && panel) {
  const set = (open) => { if (open) closeColors(false); sub.setAttribute('aria-expanded', String(open)); panel.hidden = !open; };
  closeSvc = () => set(false);
  sub.addEventListener('click', () => set(panel.hidden));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { set(false); sub.focus(); } });
  document.addEventListener('click', (e) => { if (!panel.hidden && !e.target.closest('.has-sub')) set(false); });
  panel.closest('.has-sub').addEventListener('focusout', (e) => { if (!e.relatedTarget || !e.currentTarget.contains(e.relatedTarget)) set(false); });
}

// phone action bar: mark the current page's cell
const here = location.pathname.replace(/\/$/, '/am-concept-d15/index.html');
document.querySelectorAll('.actionbar a').forEach((a) => {
  const u = new URL(a.href, location.href);
  if (!u.hash && u.pathname === here) a.setAttribute('aria-current', 'page');
  else if (u.hash === '#apply' && here.endsWith('/am-concept-d15/careers.html') && location.hash === '#apply') a.setAttribute('aria-current', 'page');
});

// service pages: the left rail marks the section at the top of the screen (no motion)
const railLinks = [...document.querySelectorAll('.sticky-nav a[href^="#"]')];
if (railLinks.length && 'IntersectionObserver' in window) {
  const byId = new Map(railLinks.map((a) => [a.hash.slice(1), a]));
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      for (const a of railLinks) a.removeAttribute('aria-current');
      byId.get(en.target.id)?.setAttribute('aria-current', 'true');
    }
  }, { rootMargin: '-30% 0px -60% 0px' });
  for (const id of byId.keys()) { const el = document.getElementById(id); if (el) io.observe(el); }
}
// photo slideshows load their own script only on pages that have one
if (document.querySelector('[data-slides]')) import('./slides.js');
if (document.querySelector('.logo-btn[data-brand]')) import('./brand-viewer.js');   // the brand viewer: a click on a logo tile opens that brand's work (refine-2 6.2)
