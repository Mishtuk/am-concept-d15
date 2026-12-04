// Job photo viewer rules with no DOM, so tests can run them (owner request 2026-12-03, loop-plan-r1 "Queued before loop 1").
// A "photo" is { slug, phase (0 = none), cat, job (id or ''), alt, w: [sizes], fx, fy, width, height }; a "job" is a jobs.json entry.
export const MAX_RELATED = 8;
export const TOTAL_PHASES = 7;
export const MIN_JOB_HOVER = 1;   // a card whose photo belongs to a job cycles that job's own photos on hover (one photo: it only zooms)
export const MAX_HOVER_STEPS = 6;

const CAT_LABEL = Object.freeze({ completed: 'Completed store', buildout: 'Build-out', construction: 'Construction', maintenance: 'Maintenance', facility: 'Facility', team: 'Our team' });
export const categoryLabel = (cat) => CAT_LABEL[cat] || 'Project photo';

/** "Bridgeville, PA" -> "Bridgeville PA" (the owner's example reads "Anchor store, Bridgeville PA"). */
export const placeName = (town) => String(town).replace(/,\s*([A-Z]{2})$/, ' $1');

/** "Sierra, Bridgeville PA" (the brand from jobs.json `client`, which comes from job-meta.json); without one, "Anchor store, Bridgeville PA". */
export const jobLine = (job) => `${job.client || job.storeType}, ${placeName(job.town)}`;   // brand from jobs.json `client` (job-meta.json), else the building type

/** "Phase 2 · Structure and framing" (the name is optional). */
export const phaseLine = (n, total, name) => `Phase ${n}${name ? ` · ${name}` : ''}`;

/** Viewer caption for a photo: its phase, else its category. */
export const captionOf = (photo, phases = []) =>
  photo.phase >= 1 ? phaseLine(photo.phase, phases.length || TOTAL_PHASES, phases[photo.phase - 1]?.short) : categoryLabel(photo.cat);

/** "1 photo from this job" / "6 photos from this job". */
export const jobCount = (n) => `${n} ${n === 1 ? 'photo' : 'photos'} from this job`;

/** Photos in phase order (stable: the order within a phase stays as listed). */
export const byPhase = (list) => list.map((p, i) => ({ p, i })).sort((a, b) => (a.p.phase - b.p.phase) || (a.i - b.i)).map((x) => x.p);

/** { photos: Map slug -> photo, jobs: Map id -> job, byJob: Map id -> photos in phase order }. Bad entries are ignored. */
export function makeIndex(photos, jobs) {
  const pm = new Map(), jm = new Map(), byJob = new Map();
  for (const p of Array.isArray(photos) ? photos : []) {
    if (p && typeof p.slug === 'string') pm.set(p.slug, { phase: 0, cat: '', job: '', alt: '', w: [], ...p, phase: Number(p.phase) >= 1 ? Number(p.phase) : 0 });
  }
  for (const j of Array.isArray(jobs) ? jobs : []) {
    if (!j || typeof j.id !== 'string') continue;
    jm.set(j.id, j);
    byJob.set(j.id, byPhase((j.photos || []).map((x) => pm.get(x.slug)).filter(Boolean)));
  }
  return { photos: pm, jobs: jm, byJob };
}

/** The job a photo belongs to, or null (old nmboc.com photos have none). */
export function jobOf(index, slug) {
  const p = index.photos.get(slug);
  return (p && p.job && index.jobs.get(p.job)) || null;
}

/** Take one from each group in turn (groups in first-seen order), so one job cannot fill the whole row. */
export function spread(list, keyOf, cap) {
  const groups = new Map();
  for (const x of list) { const k = keyOf(x); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
  const queues = [...groups.values()];
  const out = [];
  for (let round = 0; out.length < cap && queues.some((q) => q.length > round); round++) {
    for (const q of queues) { if (q[round] && out.length < cap) out.push(q[round]); }
  }
  return out;
}

/**
 * Related work for a photo, at most `cap`. Never the same job, never the photo itself.
 * A job photo: same building type + same phase from other jobs first, then the same phase from anything else.
 * A photo with no job: same category + same phase first, then the same phase from anything else.
 * (A photo with no phase uses its category alone.) Within a step the photos are spread across jobs.
 */
export function relatedWork(index, slug, cap = MAX_RELATED) {
  const p = index.photos.get(slug);
  if (!p) return [];
  const job = jobOf(index, slug);
  const all = [...index.photos.values()].filter((q) => q.slug !== slug && !(p.job && q.job === p.job));
  const building = (q) => index.jobs.get(q.job)?.building;
  const samePhase = (q) => !p.phase || q.phase === p.phase;
  const steps = [
    job ? (q) => q.job && building(q) === job.building && samePhase(q) : (q) => q.cat === p.cat && samePhase(q),
    (q) => p.phase > 0 && q.phase === p.phase,
  ];
  const out = [], seen = new Set();
  for (const ok of steps) {
    if (out.length >= cap) break;
    const pool = all.filter((q) => !seen.has(q.slug) && ok(q));
    for (const q of spread(pool, (x) => x.job || x.slug, cap - out.length)) { out.push(q); seen.add(q.slug); }
  }
  return out;
}

/** What the viewer shows for a photo: heading, the job's photos in phase order (or just this photo), the position, related work. */
export function viewModel(index, slug, phases = []) {
  const photo = index.photos.get(slug);
  if (!photo) return null;
  const job = jobOf(index, slug);
  const items = job ? index.byJob.get(job.id) : [photo];
  return {
    heading: job ? jobLine(job) : categoryLabel(photo.cat),
    sub: job ? jobCount(items.length) : 'From NMBOC job sites',
    items: items.map((p) => ({ slug: p.slug, caption: captionOf(p, phases) })),
    at: Math.max(0, items.findIndex((p) => p.slug === slug)),
    related: relatedWork(index, slug).map((q) => {
      const qj = jobOf(index, q.slug);
      const ph = q.phase >= 1 ? `phase ${q.phase}` : '';
      const where = qj ? jobLine(qj) : categoryLabel(q.cat);
      return { slug: q.slug, label: where, phase: q.phase, name: [where, ph].filter(Boolean).join(', ') };
    }),
  };
}

/** The job photos for a building type + phase (tour side panel), spread across jobs, at most `cap`. */
export function tourPhotos(index, building, phase, cap = 8) {
  const pool = [];
  for (const [id, job] of index.jobs) {
    if (job.building !== building) continue;
    for (const p of index.byJob.get(id)) if (p.phase === phase) pool.push(p);
  }
  return spread(pool, (p) => p.job, cap);
}

/** Evenly spaced picks from a list, at most `max`, keeping the order. */
export function sample(list, max) {
  if (list.length <= max) return list.slice();
  return Array.from({ length: max }, (_, i) => list[Math.round((i * (list.length - 1)) / (max - 1))]);
}

/**
 * Photos for a Projects card to cycle through on hover. A card whose photo belongs to a job steps through that job's own photos
 * in phase order (never the card's own photo, which the card settles back to; a job with one photo gives an empty sequence,
 * so the card only zooms; refine-2 4.1). Any other card keeps the mixed behaviour: `mixed` is the caller's one-photo-per-phase pick from other jobs.
 * Returns { mode: 'job' | 'mixed', seq }.
 */
export function hoverPlan(ownSlug, jobPhotos, mixed) {
  if (jobPhotos.length >= MIN_JOB_HOVER) {
    return { mode: 'job', seq: sample(byPhase(jobPhotos).filter((p) => p.slug !== ownSlug), MAX_HOVER_STEPS) };
  }
  return { mode: 'mixed', seq: mixed };
}

/** Latest-phase photo of a job (the first one listed at that phase): a job card's cover. */
export function coverOf(photos) {
  let best = null;
  for (const p of photos) if (!best || p.phase > best.phase) best = p;
  return best;
}

/** "/am-concept-d15/media/x-480.webp 480w, ..." for a photo's size variants. */
export const srcsetOf = (photo) => photo.w.map((w) => `/am-concept-d15/media/${photo.slug}-${w}.webp ${w}w`).join(', ');

/** The size used as the plain src: 960 when there is one, else the largest. */
export const midSrc = (photo) => `/am-concept-d15/media/${photo.slug}-${photo.w.includes(960) ? 960 : photo.w[photo.w.length - 1]}.webp`;
