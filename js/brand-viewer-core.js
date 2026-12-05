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

/**
 * What the dialog shows for a brand slug: { name, logo, nameLabel, url, page, jobs: [{ name, href, line, slugs }], empty }.
 * `brands` is brands.json, `work` is brand-work.json (jobs per brand slug, cover photo first). Null for an unknown slug.
 */
export function brandView(slug, brands, work) {
  const b = (Array.isArray(brands) ? brands : []).find((x) => x && x.slug === slug && typeof x.name === 'string');
  if (!b) return null;
  const w = (work && work[slug]) || {};
  const jobs = (Array.isArray(w.jobs) ? w.jobs : []).map((j) => ({
    name: String(j.name), href: safeJobPath(j.path), line: jobLine({ month: j.month, photos: Array.isArray(j.photos) ? j.photos : [] }),
    slugs: (Array.isArray(j.photos) ? j.photos : []).filter((s) => typeof s === 'string'),
  })).filter((j) => j.href && j.slugs.length);
  const extra = (Array.isArray(w.extras) ? w.extras : []).filter((s) => typeof s === 'string');
  return {
    extra: extra.length ? { name: `More ${b.name} photos from NMBOC`, slugs: extra, line: `${extra.length} ${extra.length === 1 ? 'photo' : 'photos'}` } : null,
    name: b.name, logo: safeLogo(b.file), width: +b.width || 0, height: +b.height || 0, nameLabel: b.nameLabel === true,
    url: safeUrl(b.url), page: safeBrandPath(w.page), jobs,
    empty: jobs.length || extra.length ? '' : `No job photos for ${b.name} on this site yet.`,
  };
}
