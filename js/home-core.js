// Pure helpers for the Home phase panel and the Virtual tour panel (tested in tests/home-core.test.mjs).

/** "Covered by" links for a phase: 1-2 Retail construction, 3-6 Retail build-outs and Retail construction, 7 Facility maintenance. */
export function coveredBy(n) {
  const retail = { href: '/am-concept-d15/retail-build-outs.html', text: 'Retail build-outs' };
  const construction = { href: '/am-concept-d15/commercial-construction.html', text: 'Retail construction' };
  const maintenance = { href: '/am-concept-d15/facility-maintenance.html', text: 'Facility maintenance' };
  if (n === 7) return [maintenance];
  return n <= 2 ? [construction] : [retail, construction];
}

/** Request service link for a phase-7 hotspot; the form re-checks the id against its own fixed list. */
export function hotspotHref(id) {
  return /^[a-c]-[a-z0-9]+$/.test(String(id)) ? `/am-concept-d15/request-service.html?issue=${encodeURIComponent(id)}` : null;
}

/** The chosen building's phase-7 hotspots (id, label, text, 3D anchor name, link), in tour.json order. */
export function careHotspots(building) {
  return (building?.hotspots || []).filter((h) => h.phases?.includes(7) && hotspotHref(h.id)).map((h) => ({ id: h.id, label: h.label, text: h.text, anchor: h.anchor, href: hotspotHref(h.id) }));
}

/** ?phase=N from a query string: 1-7 or undefined. */
export function phaseFromQuery(search) {
  const n = Number(new URLSearchParams(search).get('phase'));
  return Number.isInteger(n) && n >= 1 && n <= 7 ? n : undefined;
}

/** Phase from a tour hash (#b=A&p=3): an integer 1 to 7, anything else is ignored (same rule as ?phase=). */
export function phaseFromHash(hash) {
  const n = Number(new URLSearchParams(String(hash).replace(/^#/, '')).get('p'));
  return Number.isInteger(n) && n >= 1 && n <= 7 ? n : undefined;
}

export const phaseCaption = (n, short) => `Phase ${n} · ${short}`;

/** First sentence of a phase text (the one-line version for the phase index). */
export const firstSentence = (text) => (/^.*?[.!?](?=\s|$)/.exec(String(text).trim()) || [String(text).trim()])[0];
