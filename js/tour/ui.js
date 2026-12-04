// Builds the tour's HTML controls. Everything is a real radio or button with a visible or accessible label.
let uid = 0;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const ICON = {
  prev: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  left: '<path d="M20 12a8 8 0 1 0-2.3 5.6"/><path d="M20 19v-5h-5" transform="translate(0 -1)"/>',
  right: '<path d="M4 12a8 8 0 1 1 2.3 5.6"/><path d="M4 19v-5h5" transform="translate(0 -1)"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};
// 16px outline glyphs for the building picker (refine-2 8.3): HQ long box + low front box, Anchor wide box with a taller
// centre bay, Strip center three joined boxes, Pad one small box.
const GLYPH = {
  D: '<path d="M1.5 13.5V6h13v7.5"/><path d="M2.5 13.5V10h6v3.5"/><path d="M.75 13.5h14.5"/>',
  A: '<path d="M1.5 13.5V7h4V4.5h5V7h4v6.5"/><path d="M5.5 7v6.5M10.5 7v6.5"/><path d="M.75 13.5h14.5"/>',
  B: '<path d="M1.5 13.5V7.5h13v6"/><path d="M5.8 7.5v6M10.2 7.5v6"/><path d="M.75 13.5h14.5"/>',
  C: '<path d="M4.5 13.5V8.5h7v5"/><path d="M.75 13.5h14.5"/>',
};
const glyph = (id) => (GLYPH[id] ? `<svg class="tour-glyph" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">${GLYPH[id]}</svg>` : '');

export const icon = (n) =>
  `<svg class="tour-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[n]}</svg>`;

// slots (all optional): elements the page gives the parts to, so a page can lay them out around the stage:
//   picker (building fieldset) · pause (Pause rotation button) · under (hint + no-WebGL line) · phasebar (Previous/Next row) · card (hotspot card)
// The phase stepper itself is a band along the top edge of the stage (W6 review 1, owner: "more on the model").
export function renderUI(root, data, { compact, playAll = false, lockBuilding = false, hideAsBuilt = false, slots = {} }) {
  const id = `tour${++uid}`;
  const t = data.ui;
  const fallback = root.querySelector('[data-tour-fallback]');
  if (fallback) fallback.remove();

  // picker order from tour.json (HQ first); a short visible label with the full name as the radio's accessible name
  // (the visible words stay inside the name: "Strip center" -> "Strip center store")
  const order = t.pickerOrder || data.buildings.map((b) => b.id);
  const buildings = order
    .map((bid) => data.buildings.find((b) => b.id === bid))
    .filter((b) => b && !(hideAsBuilt && b.asBuilt))   // a page locked to some phases (service pages) offers the stores only
    .map((b) => {
      const full = b.name.replace(/-/g, ' ');
      const aria = b.short && b.short !== full ? ` aria-label="${esc(full)}"` : '';
      return `<label class="tour-seg" data-b="${esc(b.id)}"><input type="radio" name="${id}-b" value="${esc(b.id)}"${aria}><span>${glyph(b.id)}${esc(b.short || b.name)}</span></label>`;
    })
    .join('');
  const steps = data.phases
    .map((p) => `<label class="tour-step"><input type="radio" name="${id}-p" value="${p.n}"><span class="tour-step-n" aria-hidden="true">${String(p.n).padStart(2, '0')}</span><span class="tour-step-t">${esc(p.short)}</span><span class="tour-vh">, ${esc(p.title)}</span></label>`)
    .join('');

  // visible "Previous" / "Next" fit two to a row at 320px; the screen-reader name stays "Previous phase" / "Next phase"
  const short = (s) => (s.endsWith(" phase") ? `${esc(s.slice(0, -6))}<span class="tour-vh"> phase</span>` : esc(s));
  const pauseBtn = `<button type="button" class="tour-btn tour-pause" aria-pressed="false" hidden>${icon('pause')}<span>${esc(t.pause)}</span></button>`;
  root.classList.add('tour');
  root.toggleAttribute('data-compact', !!compact);
  root.innerHTML = `
  ${lockBuilding ? '' : `<fieldset class="tour-buildings"><legend class="tour-legend">${esc(t.building)}</legend><div class="tour-segs">${buildings}</div></fieldset>`}
  <div class="tour-stagebox">
  <div class="tour-stage">
    <canvas class="tour-canvas" tabindex="0" role="img" aria-label="" aria-describedby="${id}-keys"></canvas>
    <div class="tour-band" data-band>
      <fieldset class="tour-steps"><legend class="tour-vh">${esc(t.phase)}</legend><div class="tour-rule">${steps}</div></fieldset>
      <p class="tour-band-hq" hidden>${esc(t.bandHq || '')}</p>
    </div>
    <p class="tour-phase-flag" aria-hidden="true"><span class="tour-phase-flag-n"></span> · <span class="tour-phase-flag-t"></span></p>
    <div class="tour-hotspots"></div>
    <div class="tour-card" id="${id}-card" role="group" aria-labelledby="${id}-card-t" tabindex="-1" hidden>
      <p class="tour-card-t" id="${id}-card-t"></p><p class="tour-card-b"></p>
      <a class="tour-btn tour-card-a" hidden></a>
      <button type="button" class="tour-btn tour-icon-btn tour-card-x" aria-label="${esc(t.close)}">${icon('close')}</button>
    </div>
  </div>
    ${compact ? '' : `
    <div class="tour-tools">
      <fieldset class="tour-views"><legend class="tour-vh">${esc(t.view)}</legend>
        <label class="tour-seg"><input type="radio" name="${id}-v" value="orbit" checked><span>${esc(t.orbit)}</span></label>
        <label class="tour-seg"><input type="radio" name="${id}-v" value="walk"><span>${esc(t.walk)}</span></label>
      </fieldset>
      <button type="button" class="tour-btn tour-icon-btn" data-act="zoomin" aria-label="${esc(t.zoomIn)}">${icon('plus')}</button>
      <button type="button" class="tour-btn tour-icon-btn" data-act="zoomout" aria-label="${esc(t.zoomOut)}">${icon('minus')}</button>
      <button type="button" class="tour-btn" data-act="reset">${icon('reset')}<span>${esc(t.reset)}</span></button>
      ${pauseBtn}
    </div>
    <div class="tour-pad" role="group" aria-label="${esc(t.padLabel)}" hidden>
      <button type="button" class="tour-btn tour-icon-btn" data-move="tl" aria-label="${esc(t.turnLeft)}">${icon('left')}</button>
      <button type="button" class="tour-btn tour-icon-btn" data-move="f" aria-label="${esc(t.forward)}">${icon('up')}</button>
      <button type="button" class="tour-btn tour-icon-btn" data-move="tr" aria-label="${esc(t.turnRight)}">${icon('right')}</button>
      <button type="button" class="tour-btn tour-icon-btn" data-move="b" aria-label="${esc(t.back)}">${icon('down')}</button>
    </div>`}
  </div>
  <div class="tour-under">
    ${compact ? pauseBtn : ''}
    <p class="tour-hint" id="${id}-keys"></p>
    <p class="tour-nogl" hidden>${esc(t.noWebgl)}</p>
  </div>
  <div class="tour-phasebar">
    <div class="tour-prevnext">
      ${playAll ? `<button type="button" class="tour-btn" data-act="play" aria-pressed="false" hidden>${icon('play')}<span>${esc(t.playAll)}</span></button>` : ''}
      <button type="button" class="tour-btn" data-act="prev">${icon('prev')}<span>${short(t.prev)}</span></button>
      <button type="button" class="tour-btn" data-act="next"><span>${short(t.next)}</span>${icon('next')}</button>
    </div>
  </div>
  <div class="tour-info">
    <p class="tour-kicker"></p>
    <p class="tour-title"></p>
    ${compact ? '' : '<p class="tour-desc"></p>'}
  </div>
  <p class="tour-vh tour-live" aria-live="polite" aria-atomic="true"></p>`;

  const q = (s) => root.querySelector(s);
  const stage = q('.tour-stagebox');
  if (fallback) { fallback.classList.add('tour-fallback'); fallback.hidden = true; q('.tour-nogl').after(fallback); }
  const refs = {
    root, stage, fallback,
    canvas: q('.tour-canvas'),
    hotspots: q('.tour-hotspots'),
    card: q('.tour-card'),
    cardTitle: q('.tour-card-t'),
    cardBody: q('.tour-card-b'),
    cardClose: q('.tour-card-x'),
    cardLink: q('.tour-card-a'),
    play: q('[data-act="play"]'),
    pause: q('.tour-pause'),
    tools: q('.tour-tools'),
    pad: q('.tour-pad'),
    hint: q('.tour-hint'),
    cardHosted: !!slots.card,
    nogl: q('.tour-nogl'),
    kicker: q('.tour-kicker'),
    title: q('.tour-title'),
    desc: q('.tour-desc'),
    live: q('.tour-live'),
    bRadios: [...root.querySelectorAll(`input[name="${id}-b"]`)],
    pRadios: [...root.querySelectorAll(`input[name="${id}-p"]`)],
    vRadios: [...root.querySelectorAll(`input[name="${id}-v"]`)],
    prev: q('[data-act="prev"]'),
    steps: q('.tour-steps'),
    band: q('.tour-band'),
    bandHq: q('.tour-band-hq'),
    stageEl: q('.tour-stage'),
    phasebar: q('.tour-phasebar'),
    prevnext: q('.tour-prevnext'),
    flag: q('.tour-phase-flag'),
    flagN: q('.tour-phase-flag-n'),
    flagT: q('.tour-phase-flag-t'),
    next: q('[data-act="next"]'),
  };
  // every ref above is taken before the parts move to the page's slots
  const put = (node, host) => { if (host && node) host.append(node); };
  put(q('.tour-buildings'), slots.picker);
  put(q('.tour-pause'), slots.pause);
  put(q('.tour-under'), slots.under);
  put(q('.tour-phasebar'), slots.phasebar);
  put(q('.tour-card'), slots.card);
  return refs;
}
