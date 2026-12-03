// Runs before first paint (external file: the CSP forbids inline scripts). Applies the saved theme and color set.
try {
  const t = localStorage.getItem('nmboc-theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  const s = localStorage.getItem('nmboc-scheme'); if (/^(slate|spruce|cyanotype|teal|blueprint|olive|terracotta|graphite|hivis)$/.test(s || '')) document.documentElement.dataset.scheme = s;
} catch { /* storage blocked: the page follows the device setting */ }
document.documentElement.classList.add('js');   // pages style the with-script and no-script states apart
