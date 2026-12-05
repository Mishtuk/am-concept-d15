// Projects page rules with no DOM, so tests can run them.
// Four filters by the kind of work (photo category): "Completed" is not a filter, it is each card's Finished / In progress tag (refine-2 call 1, owner item 22).
export const TYPES = Object.freeze(['all', 'buildout', 'groundup', 'maintenance']);
const OLD = Object.freeze({ construction: 'groundup', completed: 'all' });   // old links keep working
const CAT = Object.freeze({ groundup: 'construction' });   // a filter value -> the photo category it shows

/** "?type=groundup" (or an old "construction" / "completed") -> a known type, else "all" (anything else is ignored, never echoed). */
export const typeFromQuery = (search) => {
  const t = new URLSearchParams(search).get('type');
  return TYPES.includes(t) ? t : Object.hasOwn(OLD, t) ? OLD[t] : 'all';
};

/** The URL query for a type: "" for all. */
export const queryForType = (t) => (t === 'all' || !TYPES.includes(t) ? '' : `?type=${t}`);

export const matchesType = (type, cat) => type === 'all' || (CAT[type] || type) === cat;

export const INITIAL = 17;   // photos shown before "Show all" (17 + a 2x2 lead card = five full rows of four)
/** Four-up grids with no short last row (round 3 N-R2, B-R2): n % 4 == 1 gives the first card 2x2, 2 gives cards 1 and 4 two columns, 3 gives card 1 two columns. */
export const gridLead = (i, n) => { if (n < 5) return ''; const r = n % 4; return r === 1 && i === 0 ? 'g-2x2' : (r === 2 && (i === 0 || i === 3)) || (r === 3 && i === 0) ? 'g-w2' : ''; };
export const countLine = (n, total = n) => (n === total ? `Showing ${n} ${n === 1 ? 'photo' : 'photos'}` : `Showing ${n} of ${total} photos`);
export const moreLabel = (total) => `Show all ${total} photos`;

/** "i of n" for the lightbox (i is 0-based). */
export const position = (i, n) => `${i + 1} of ${n}`;

/** Previous / next index in a ring of n. */
export const step = (i, n, d) => (i + d + n) % n;

// ---- hover: a card zooms out and cycles (its job's own photos, or the build phases for a loose photo) ----
export const PHASE_STEPS = Object.freeze([1, 2, 3, 4, 5]);
export { HOVER_START_MS, HOVER_FIRST_MS, HOVER_STEP_MS, HOVER_FADE_MS, HOVER_OUT_MS, ZOOM_REST, ZOOM_MS } from './slides-core.js';   // one set of timings: 250 ms guard, first change 1.2 s, then 2.5 s, 900 ms fade (refine-2 4.1)

/**
 * One photo per phase 1 to 5 from the bank ([{ slug, phase }]), never the card's own photo. The pick shifts with the card's
 * position in the grid, so neighbouring cards show different photos. A phase with no photo is left out.
 */
export function phaseSequence(index, bank, ownSlug) {
  const out = [];
  for (const p of PHASE_STEPS) {
    const pool = bank.filter((b) => b.phase === p && b.slug !== ownSlug);
    if (pool.length) out.push(pool[(index + p * 2) % pool.length]);
  }
  return out;
}

/** "Phase 2 · Structure and framing" (the name is optional). */
export const phaseLine = (n, total, name) => `Phase ${n}${name ? ` · ${name}` : ''}`;
