// Form rules with no DOM, so tests can run them. Nothing here sends anything (concept site).
// A field spec: { name, rule: 'text'|'email'|'phone'|'zip'|'count'|'choice'|'files'|'resume', required, min, message, step? }
// Values: a string, or for 'files' an array of { name, type, size }.

export const MAX_PHOTOS = 5;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const RESUME_TYPES = /^application\/(pdf|msword|vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/i;
const RESUME_EXT = /\.(pdf|docx?)$/i;
const PHOTO_TYPES = /^image\/(jpeg|png|heic|heif|webp)$/i;
const PHOTO_EXT = /\.(jpe?g|png|heic|heif|webp)$/i;

export const isEmail = (v) => v.length <= 254 && /^[^\s@<>"',;:()[\]\\]+@[^\s@<>"',;:()[\]\\]+\.[^\s@<>"',;:()[\]\\]{2,}$/.test(v);
export const phoneDigits = (v) => v.replace(/\D/g, '').length;
export const isPhone = (v) => /^[\d\s+().x-]+$/i.test(v) && phoneDigits(v) >= 10 && phoneDigits(v) <= 15;
export const isZip = (v) => /^\d{5}(-\d{4})?$/.test(v);
export const isCount = (v) => /^\d{1,5}$/.test(v);
export const photosOk = (files) =>
  files.length <= MAX_PHOTOS && files.every((f) => f.size <= MAX_PHOTO_BYTES && (PHOTO_TYPES.test(f.type) || (!f.type && PHOTO_EXT.test(f.name))));

/** One resume: PDF or Word, 10 MB at most (or none). */
export const resumeOk = (files) =>
  files.length <= 1 && files.every((f) => f.size <= MAX_PHOTO_BYTES && (RESUME_TYPES.test(f.type) || (!f.type && RESUME_EXT.test(f.name))) && RESUME_EXT.test(f.name));

/** One field -> error message, or '' when fine. Optional and empty is always fine. */
export function checkField(spec, value) {
  if (spec.rule === 'files') return photosOk(Array.isArray(value) ? value : []) ? '' : spec.message;
  if (spec.rule === 'resume') return resumeOk(Array.isArray(value) ? value : []) ? '' : spec.message;
  const v = String(value ?? '').trim();
  if (!v) return spec.required ? spec.message : '';
  switch (spec.rule) {
    case 'email': return isEmail(v) ? '' : spec.message;
    case 'phone': return isPhone(v) ? '' : spec.message;
    case 'zip': return isZip(v) ? '' : spec.message;
    case 'count': return isCount(v) ? '' : spec.message;
    default: return v.length >= (spec.min || 1) ? '' : spec.message;   // text, choice
  }
}

/** specs + values -> { fieldName: message } for the fields that fail (empty object = valid). */
export function validate(specs, values) {
  const out = {};
  for (const s of specs) {
    const m = checkField(s, values[s.name]);
    if (m) out[s.name] = m;
  }
  return out;
}

// Tour hotspot id -> the "Type of problem" it selects on Request service (COPY.md Site-wide). Exact match only.
export const ISSUE_TYPES = Object.freeze({
  'a-hvac': 'Heating or cooling', 'b-hvac': 'Heating or cooling', 'c-hvac': 'Heating or cooling',
  'a-roof': 'Roof or leak', 'b-roof': 'Roof or leak', 'c-roof': 'Roof or leak',
  'a-light': 'Electrical or lighting', 'b-light': 'Electrical or lighting', 'c-light': 'Electrical or lighting',
  'a-doors': 'Doors, locks or storefront', 'b-front': 'Doors, locks or storefront', 'c-doors': 'Doors, locks or storefront',
  'a-plumb': 'Plumbing or water', 'b-plumb': 'Plumbing or water', 'c-plumb': 'Plumbing or water',
  'c-kitchen': 'Something else',
});

/** "?issue=a-hvac" -> { id, type } when the id is on the fixed list, else null. The raw value is never returned or shown. */
export function issueFromSearch(search) {
  const id = new URLSearchParams(search).get('issue');
  return id !== null && Object.prototype.hasOwnProperty.call(ISSUE_TYPES, id) ? { id, type: ISSUE_TYPES[id] } : null;
}

// ---- Step form (Request a bid): steps 1..BID_STEPS are fields, REVIEW is the answers page. Pure, so tests can run them. ----
export const BID_STEPS = 4;
export const REVIEW = BID_STEPS + 1;
export const stepTitle = (n, name) => `Step ${n} of ${BID_STEPS}: ${name}`;

/** Errors for the fields of one step only (specs carry `step`). */
export const stepErrors = (specs, values, step) => validate(specs.filter((s) => s.step === step), values);

/** Next: stay when the step has errors; else the next step, or straight back to the review after a "Change". Never past REVIEW. */
export const advance = (step, errors, backToReview = false) =>
  Object.keys(errors).length ? step : backToReview ? REVIEW : Math.min(step + 1, REVIEW);

export const goBack = (step) => Math.max(1, step - 1);

/** Progress buttons and "Change" only go to an earlier step, never ahead of the one being filled in. */
export const canGo = (target, current) => Number.isInteger(target) && target >= 1 && target < current;

/** First step with a failing field (0 when all fine): the check before the final send. */
export function firstBadStep(specs, values) {
  const bad = validate(specs, values);
  const steps = specs.filter((s) => bad[s.name]).map((s) => s.step);
  return steps.length ? Math.min(...steps) : 0;
}
