// Still + "Turn on 3D view" (service pages). The page ships a framed still and a hidden button; WebGL and three.js load
// only when the button is pressed, in the same frame, locked to the page's phases. Starts off on every visit; nothing is stored.
//   <div data-still data-building="B" data-phases="1,3,4,5,6" data-phase="4" [data-lock-building]>
//     <figure data-still-poster>...</figure><div data-still-mount hidden></div>
//     <button type="button" class="btn btn-2" data-3d-toggle hidden>Turn on 3D view</button><p data-still-note hidden></p></div>
//   data-note-on="...": the line shown under the 3D view; box[data-on] is set while the 3D view is on (pages restyle around it)
function init(box) {
  const btn = box.querySelector('[data-3d-toggle]');
  const poster = box.querySelector('[data-still-poster]');
  const mount = box.querySelector('[data-still-mount]');
  const note = box.querySelector('[data-still-note]');
  if (!btn || !poster || !mount) return;
  const offText = btn.textContent;
  const opts = {
    compact: true, autoRotate: false, hash: false,   // service-page stages never auto-rotate (nothing moves on its own)
    building: box.dataset.building,
    phase: Number(box.dataset.phase) || undefined,
    phases: (box.dataset.phases || '').split(',').map(Number).filter(Boolean),
    lockBuilding: box.hasAttribute('data-lock-building'),
  };
  let tour = null;
  let busy = false;

  function turnOff() {
    tour.destroy();
    tour = null;
    box.removeAttribute('data-on');
    if (note) note.hidden = true;
    mount.hidden = true;
    poster.hidden = false;
    btn.textContent = offText;
    btn.setAttribute('aria-pressed', 'false');
  }

  btn.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    try {
      if (tour) { turnOff(); btn.focus(); return; }
      if (note) note.hidden = true;
      btn.setAttribute('aria-disabled', 'true');
      const data = await (await fetch('/am-concept-d15/data/tour.json')).json();
      if (note) { note.textContent = data.ui.loading; note.hidden = false; }
      const { mountTour } = await import('./index.js');   // three.js arrives here, not before
      mount.hidden = false;
      poster.hidden = true;
      tour = await mountTour(mount, { ...opts, data });
      if (mount.getAttribute('data-tour-mode') !== '3d') {   // no WebGL: keep the still, say why
        turnOff();
        if (note) { note.textContent = data.ui.noWebgl; note.hidden = false; }
        return;
      }
      if (note) { note.textContent = box.dataset.noteOn || ''; note.hidden = !box.dataset.noteOn; }
      box.setAttribute('data-on', '');
      btn.textContent = data.ui.view3dOff;
      btn.setAttribute('aria-pressed', 'true');
      mount.querySelector('canvas')?.focus();
    } catch (err) {
      console.warn('[still] 3D view unavailable:', err);
      if (tour) turnOff();
      mount.hidden = true;
      poster.hidden = false;
    } finally {
      btn.removeAttribute('aria-disabled');
      busy = false;
    }
  });
  btn.hidden = false;   // without JS the button stays hidden and the still is the page
}

export function initStills(root = document) {
  root.querySelectorAll('[data-still]').forEach(init);
}
