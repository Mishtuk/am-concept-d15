// Reads the tour's colours from CSS custom properties on <html> and derives the scene palette.
import * as THREE from 'three';

export const SCENE_VARS = {
  sky: ['--tour-sky', '#eef1f4'],
  ground: ['--tour-ground', '#d9dde2'],
  wall: ['--tour-wall', '#f7f7f5'],
  steel: ['--tour-steel', '#5b6673'],
  accent: ['--tour-accent', '#c8742c'],
  glass: ['--tour-glass', '#9fb7c9'],
  line: ['--tour-line', '#2b3440'],
};

let probe;
// Resolve any CSS colour syntax (hex, rgb, hsl, oklch, color-mix...) by painting one pixel.
function cssToColor(str, fallback) {
  if (!probe) {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    probe = c.getContext('2d', { willReadFrequently: true });
  }
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = fallback;
  probe.fillStyle = (str || '').trim() || fallback;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}

const mix = (a, b, t) => a.clone().lerp(b, t);

export function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  const base = {};
  for (const [k, [v, fb]] of Object.entries(SCENE_VARS)) base[k] = cssToColor(cs.getPropertyValue(v), fb);
  const white = new THREE.Color(1, 1, 1);
  const glowVar = cs.getPropertyValue('--tour-glow').trim();
  // Is the scene dark? (designer may ship a dark sky) -> keep derived tones on the right side.
  const dark = base.sky.getHSL({}).l < 0.35;
  const lift = dark ? 0.12 : 0.5;
  return {
    dark,
    sky: base.sky,
    ground: base.ground,
    wall: base.wall,
    steel: base.steel,
    accent: base.accent,
    glass: base.glass,
    line: base.line,
    concrete: mix(base.wall, base.ground, 0.55),
    asphalt: dark ? mix(base.ground, base.sky, 0.45) : mix(base.ground, base.line, 0.38),
    earth: mix(mix(base.ground, base.accent, 0.2), base.line, 0.14),
    ghost: mix(base.wall, base.ground, 0.62),
    ghostGlass: mix(base.glass, base.ground, 0.55),
    floor: mix(base.wall, base.ground, 0.25),
    roof: mix(base.wall, base.ground, 0.42),   // roof reads a step darker than the walls in both themes
    stripe: mix(base.wall, white, lift),
    light: mix(base.wall, white, lift),
    tree: mix(base.wall, base.ground, 0.4),
    foliage: mix(base.ground, new THREE.Color('#6f8a72'), 0.3),   // HQ trees: muted green-grey, still a model
    // HQ walls and roof in the real building's colours (owner r3: from public map views), pulled toward the theme
    clad: mix(base.wall, new THREE.Color('#3556a0'), dark ? 0.6 : 0.85),     // blue metal-panel warehouse walls
    stucco: mix(base.wall, new THREE.Color('#d4c09e'), dark ? 0.6 : 0.75),   // tan office front
    lawn: dark ? mix(base.ground, new THREE.Color('#2f4a2c'), 0.6) : mix(base.ground, new THREE.Color('#93b07a'), 0.72),   // HQ grass: muted green
    navy: mix(base.wall, new THREE.Color('#1d3566'), dark ? 0.55 : 0.92),   // HQ monument sign frame
    stone: mix(base.wall, new THREE.Color('#9c988f'), dark ? 0.5 : 0.75),   // grey fieldstone wainscot on the blue gable building
    tar: dark ? mix(base.ground, base.wall, 0.28) : mix(base.steel, base.ground, 0.12),   // dark flat membrane roof
    duct: mix(base.steel, base.wall, 0.5),
    wood: mix(base.wall, base.accent, 0.28),
    warm: mix(base.accent, white, 0.55),
    // new-piece highlight in daylight: a mid blue that reads on white walls and on navy steel alike (W6 review 2)
    glow: glowVar ? cssToColor(glowVar, '#4a7fc9') : mix(base.accent, new THREE.Color('#6fa8ff'), 0.45),   // --tour-glow if a palette sets one
  };
}

// Calls fn whenever the page theme changes (data-theme / data-scheme / class / style on <html>, or OS scheme).
export function watchTheme(fn) {
  let raf = 0;
  const kick = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => fn(readPalette())); };
  const mo = new MutationObserver(kick);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-scheme', 'class', 'style'] });
  const mq = matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener('change', kick);
  return () => { mo.disconnect(); mq.removeEventListener('change', kick); cancelAnimationFrame(raf); };
}
