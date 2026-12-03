// Photo slideshow rules with no DOM, so tests can run them (D19, docs/design/refine-1.md section 3.5).
export const AUTO_MS = 6000;      // one change every 6 s
export const HOLD_MS = 10000;     // a manual change holds auto-advance this long
export const DRAG_START_PX = 8;   // travel before the axis is decided
export const COMMIT_FRACTION = 0.2;
export const FLICK_SPEED = 0.5;   // px per ms
export const FLICK_MIN_PX = 24;

/** Wrap any integer into 0..n-1. */
export const wrapIndex = (i, n) => ((i % n) + n) % n;

/** The index one step away (dir is 1 or -1), wrapping. */
export const stepIndex = (i, n, dir) => wrapIndex(i + dir, n);

/** "2 / 6" for the position indicator (i is 0-based). */
export const countText = (i, n) => `${i + 1} / ${n}`;

/**
 * The slide to show after moving from `from` in direction `dir`: skip any slide whose slug another slideshow on the page
 * is showing right now. If every candidate is taken, use the plain next one.
 */
export function pickIndex(from, n, dir, slugs, taken) {
  const plain = stepIndex(from, n, dir);
  for (let k = 1; k < n; k++) {
    const i = wrapIndex(from + dir * k, n);
    if (!taken.has(slugs[i])) return i;
  }
  return plain;
}

/** First move of a pointer: 'drag' (horizontal), 'scroll' (vertical, let the page scroll) or '' (not decided yet). */
export function axisOf(dx, dy) {
  if (Math.hypot(dx, dy) < DRAG_START_PX) return '';
  return Math.abs(dx) >= DRAG_START_PX && Math.abs(dx) > 1.2 * Math.abs(dy) ? 'drag' : 'scroll';
}

/** On release: go to the next slide when the drag was far enough, or fast enough over the last 100 ms. */
export const commitDrag = (dx, width, speed) =>
  Math.abs(dx) > COMMIT_FRACTION * width || (Math.abs(speed) > FLICK_SPEED && Math.abs(dx) > FLICK_MIN_PX);

/** Speed in px/ms over the last `windowMs` of [{x, t}] pointer samples (0 with fewer than two). */
export function dragSpeed(samples, windowMs = 100) {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  const first = samples.find((s) => last.t - s.t <= windowMs) || samples[0];
  const dt = last.t - first.t;
  return dt > 0 ? (last.x - first.x) / dt : 0;
}

/** Wait before the first auto change of the k-th slideshow on the page, so slots never change in sync. */
export const firstDelay = (k) => AUTO_MS + (k % 4) * 1500;

/** Fade time in ms for a kind of change. */
export const fadeFor = (how, reducedMotion) => (reducedMotion ? 0 : how === 'auto' ? 800 : 350);

/** Auto-advance runs only when all of these hold. */
export const canAutoAdvance = ({ motionOk, paused, onScreen, tabVisible, inside }) => !!(motionOk && !paused && onScreen && tabVisible && !inside);
