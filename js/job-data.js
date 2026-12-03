// Loads the job photo data once (photos.json, jobs.json, tour.json) and shares it: the viewer, Projects hover and the tour panels all read it.
import { makeIndex } from './viewer-core.js';

let pending = null;

/** { index, phases } or a rejected promise (callers fall back to their plain behaviour). Fetched on first use, then cached. */
export function loadJobData() {
  pending ||= Promise.all(['/am-concept-d15/data/photos.json', '/am-concept-d15/data/jobs.json', '/am-concept-d15/data/tour.json'].map((u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); })))
    .then(([photos, jobs, tour]) => ({ index: makeIndex(photos, jobs), phases: Array.isArray(tour?.phases) ? tour.phases : [] }))
    .catch((err) => { pending = null; throw err; });
  return pending;
}
