// Brand viewer rules with no DOM, so tests can run them (refine-2 6.2). The viewer sets every string with textContent;
// the only strings that become attributes (hrefs, image paths) are checked here and dropped when they do not match.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-10" -> "October 2026"; anything else -> ''. */
export const monthLabel = (ym) => { const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(ym)); return m ? `${MONTHS[+m[2] - 1]} ${m[1]}` : ''; };

/** The brand's own website: https only, no spaces or quote characters; else null (the link is not rendered). */
export const safeUrl = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'<>\\]+$/i.test(u) ? u : null);
export const safeJobPath = (p) => (typeof p === 'string' && /^\/projects\/[a-z0-9-]+\.html$/.test(p) ? p : null);
export const safeBrandPath = (p) => (typeof p === 'string' && /^\/brands\/[a-z0-9-]+\.html$/.test(p) ? p : null);
export const safeLogo = (f) => (typeof f === 'string' && /^media\/brands-color\/[a-z0-9-]+\.webp$/.test(f) ? `/${f}` : null);

/** "October 2026 · 3 photos". */
export const jobLine = (job) => [monthLabel(job.month), `${job.photos.length} ${job.photos.length === 1 ? 'photo' : 'photos'}`].filter(Boolean).join(' · ');

/** The most cards one brand shows: a small, ordered set rather than every photo ever posted. */
export const MAX_CARDS = 6;
const clean = (t) => (typeof t === 'string' ? t : '');

/**
 * What the dialog shows for a brand slug: { name, logo, nameLabel, url, page, cards: [{ name, href, line, slugs, finished }], empty }.
 * `brands` is brands.json, `work` is brand-work.json (jobs per brand slug, cover photo first), `photos` is an optional
 * Map slug -> photos.json entry (`cap`, `finish`). Order: finished-store photos first, then notable in-progress work;
 * each loose gallery photo is its own card, named by its caption (store, town) when known. Null for an unknown slug.
 */
export function brandView(slug, brands, work, photos) {
  const b = (Array.isArray(brands) ? brands : []).find((x) => x && x.slug === slug && typeof x.name === 'string');
  if (!b) return null;
  const w = (work && work[slug]) || {};
  const jobs = (Array.isArray(w.jobs) ? w.jobs : []).map((j) => {
    const slugs = (Array.isArray(j.photos) ? j.photos : []).filter((s) => typeof s === 'string');
    const finished = j.finished === true;
    return { name: String(j.name), href: safeJobPath(j.path), finished, slugs, line: [finished ? 'Finished store' : 'In construction', jobLine({ month: j.month, photos: slugs })].join(' · ') };
  }).filter((j) => j.href && j.slugs.length);
  const get = (s) => (photos && typeof photos.get === 'function' ? photos.get(s) : null);
  const loose = (Array.isArray(w.extras) ? w.extras : []).filter((s) => typeof s === 'string').map((s) => {
    const p = get(s), finished = !p || p.finish !== 'progress';
    return { name: clean(p && p.cap) || `${b.name} store`, href: null, finished, slugs: [s], line: finished ? 'Finished store' : 'In construction' };
  });
  const cards = [...loose.filter((c) => c.finished), ...jobs.filter((c) => c.finished), ...loose.filter((c) => !c.finished), ...jobs.filter((c) => !c.finished)].slice(0, MAX_CARDS);
  return {
    name: b.name, logo: safeLogo(b.file), width: +b.width || 0, height: +b.height || 0, nameLabel: b.nameLabel === true,
    url: safeUrl(b.url), page: safeBrandPath(w.page), cards,
    empty: cards.length ? '' : `We have no photos of ${b.name} stores on this site yet.`,
  };
}
