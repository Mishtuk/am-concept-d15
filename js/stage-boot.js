// Boots one 3D stage the polite way: after first paint (window load), once the stage is within 200px of the viewport.
// The poster stays until the model is up; a 2px determinate bar shows the steps (data, three.js, stage); nothing loops.
//   frame  element that carries data-state ("loading" | "3d" | "fallback") and holds .loadbar > i
//   root   the mountTour container     text  element for the "Loading the 3D model" line     data  tour.json (already fetched)
const sleepFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

export async function bootStage({ frame, root, text, data, opts }) {
  if (document.readyState !== 'complete') await new Promise((r) => addEventListener('load', r, { once: true }));
  if ('IntersectionObserver' in window) {
    await new Promise((r) => {
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); r(); } }, { rootMargin: '200px' });
      io.observe(frame);
    });
  }
  const bar = frame.querySelector('.loadbar');
  const fill = bar?.firstElementChild;
  const set = (f) => { if (fill) fill.style.width = `${Math.round(f * 100)}%`; };
  if (bar) bar.hidden = false;
  if (text) text.textContent = data.ui.loading;
  set(0.2);
  let tour = null;
  try {
    const { mountTour } = await import('./tour/index.js');   // three.js arrives here
    set(0.4);
    tour = await mountTour(root, { ...opts, data, onProgress: (f) => set(0.4 + f * 0.6) });
  } catch (err) {
    console.warn('[stage] 3D view unavailable:', err);
  }
  await sleepFrame();
  const ok = root.getAttribute('data-tour-mode') === '3d';
  frame.dataset.state = ok ? '3d' : 'fallback';
  if (bar) bar.hidden = true;
  if (text) text.textContent = '';   // the tour itself says why when there is no WebGL
  return tour;
}
