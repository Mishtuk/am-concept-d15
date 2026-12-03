// Projects page rules with no DOM, so tests can run them.
export const TYPES = Object.freeze(['all', 'buildout', 'construction', 'maintenance', 'completed']);

/** "?type=construction" -> a known type, else "all" (anything else is ignored, never echoed). */
export const typeFromQuery = (search) => {
  const t = new URLSearchParams(search).get('type');
  return TYPES.includes(t) ? t : 'all';
};

/** The URL query for a type: "" for all. */
export const queryForType = (t) => (t === 'all' || !TYPES.includes(t) ? '' : `?type=${t}`);

export const matchesType = (type, cat) => type === 'all' || type === cat;

export const INITIAL = 16;   // photos shown before "Show all"
export const countLine = (n, total = n) => (n === total ? `Showing ${n} ${n === 1 ? 'photo' : 'photos'}` : `Showing ${n} of ${total} photos`);
export const moreLabel = (total) => `Show all ${total} photos`;

/** "i of n" for the lightbox (i is 0-based). */
export const position = (i, n) => `${i + 1} of ${n}`;

/** Previous / next index in a ring of n. */
export const step = (i, n, d) => (i + d + n) % n;

/** Where the Recent work band goes in a grid of `visible` photos: after the 8th at every width (when there are more than 8), else after the grid. */
export const bandIndex = (visible) => (visible > 8 ? 8 : visible);
