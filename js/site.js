// Shared behaviour: theme switch, palette chooser, header menu, services panel, action bar.
import { cleanTheme, cleanScheme, effectiveTheme, readPref, writePref } from './prefs.js';

const root = document.documentElement;
const dark = matchMedia('(prefers-color-scheme: dark)');

function paintTheme() {
  const now = effectiveTheme(readPref(localStorage, 'nmboc-theme'), dark.matches);
  for (const sw of document.querySelectorAll('[data-theme-switch]')) {
    for (const b of sw.querySelectorAll('[data-theme-set]')) b.setAttribute('aria-checked', String(b.dataset.themeSet === now));
  }
}
function setTheme(v) {
  v = cleanTheme(v);
  if (v) root.dataset.theme = v;
  writePref(localStorage, 'nmboc-theme', v);
  paintTheme();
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
paintTheme();
dark.addEventListener('change', paintTheme);

// palette chooser (features.html only; previews on that page, nothing is stored)
document.querySelectorAll('[data-scheme-chooser]').forEach((fs, i) => {
  const radios = [...fs.querySelectorAll('input[type="radio"]')];
  radios.forEach((r) => {
    r.name = `scheme${i}`;
    r.addEventListener('change', () => {
      const v = cleanScheme(r.value);
      if (v) root.dataset.scheme = v; else delete root.dataset.scheme;
      document.querySelectorAll('[data-scheme-chooser] input').forEach((o) => { o.checked = o.value === v; });
    });
  });
});

// header menu (native dialog: focus is trapped and Esc closes; focus returns to the Menu button)
const dlg = document.getElementById('menu-dialog');
const openBtn = document.querySelector('[data-menu-open]');
if (dlg && openBtn && typeof dlg.showModal === 'function') {
  openBtn.addEventListener('click', () => { dlg.showModal(); openBtn.setAttribute('aria-expanded', 'true'); });
  dlg.querySelector('[data-menu-close]').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { openBtn.setAttribute('aria-expanded', 'false'); openBtn.focus(); });
  dlg.addEventListener('click', (e) => { if (e.target.closest('a')) dlg.close(); });
  matchMedia('(min-width: 1100px)').addEventListener('change', (e) => { if (e.matches && dlg.open) dlg.close(); });
}

// services disclosure
const sub = document.querySelector('.sub-btn');
const panel = document.getElementById('svc-panel');
if (sub && panel) {
  const set = (open) => { sub.setAttribute('aria-expanded', String(open)); panel.hidden = !open; };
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
