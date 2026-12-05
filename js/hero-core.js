// Pure helpers for the Home hero (tests/hero.test.mjs). No DOM.

/** Camera distance scale for the hero: one value for every layout, so the SVG drawing and the canvas share a projection. */
export const HERO_K = 1.12;

/**
 * Phase position from the scroll position (hero-r3 section 4). marks[k] = scrollY at which card k's centre meets the
 * reading line (k = 1..7); marks[0] = scrollY at which the section's top meets the header. Linear between marks, 0..7.
 */
export function phiFromScroll(y, marks) {
  if (!marks || marks.length < 2 || !(y > marks[0])) return 0;
  for (let k = 0; k < marks.length - 1; k++) {
    const a = marks[k], b = marks[k + 1];
    if (y < b) return b > a ? k + (y - a) / (b - a) : k + 1;
  }
  return marks.length - 1;
}

/** Which hero mode applies: 'scroll' (motion allowed, at least 560 px tall) or 'tap'. */
export const heroMode = ({ reduced, height }) => (!reduced && height >= 560 ? 'scroll' : 'tap');
