// Scene transitions (pure helpers, no three.js): which pieces enter or leave, their stagger, easing and pose.
// A piece's pose depends only on its progress t (0 hidden .. 1 shown) and a direction fixed when it starts from rest,
// so a reversed or re-targeted transition continues smoothly and t = 0 / 1 always equals the instant result.

// W6 review 1 (owner: "easier to see the phases"): a slower, staged build. Leavers sink first, then each changing rank
// rises in turn; a phase change never takes more than MAX_PHASE seconds. Building swaps keep their quicker timing.
export const ENTER = 0.55;      // s, one piece rising in
export const LEAVE = 0.5;       // s, one piece sinking out
export const STEP = 0.14;       // s between the ranks that change (ground, steel, walls, roof, glass, fixtures)
export const LEAD = 0.3;        // s before the first group enters on a phase change (leavers start at once)
export const MAX_PHASE = 1.6;   // s, the whole staged entry at most
export const SWAP_LEAD = 0.05;  // s before the new building starts rising: it crossfades with the old one, so the frame never empties (owner 2026-12-04: no exposure dip)
export const SWAP_STEP = 0.04;

const RANK = { ground: 0, lawn: 0, earth: 0, asphalt: 0, concrete: 0, stripe: 0, floor: 0, steel: 1, line: 1, wall: 2, ghost: 2, wood: 2, tree: 2, foliage: 2,
  roof: 3, duct: 3, accent: 3, glass: 4, ghostGlass: 4, light: 5 };
export const rank = (mat) => RANK[mat] ?? 5;

export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t) => Math.min(1, Math.max(0, t));

/** Shown in this phase and view? g: { from, to, view } */
export const shownIn = (g, phase, mode) => g.from <= phase && phase <= g.to && (!g.view || g.view === mode);

/** Groups that change between two phases: { enter:[...], leave:[...] } (one combined set however many steps apart). */
export function phaseDiff(groups, from, to, mode = 'orbit') {
  const enter = [], leave = [];
  for (const g of groups) {
    const a = shownIn(g, from, mode), b = shownIn(g, to, mode);
    if (b && !a) enter.push(g); else if (a && !b) leave.push(g);
  }
  return { enter, leave };
}

/** The ranks that change in this transition, in build order (the stagger counts only these, so no empty steps). */
export function stagger(enter) {
  return [...new Set(enter.map((g) => rank(g.mat)))].sort((a, b) => a - b);
}

/** Start delay for a group that begins entering from rest. order: stagger() of the groups entering with it. */
export function enterDelay(mat, swap = false, order = null) {
  if (swap) return SWAP_LEAD + rank(mat) * SWAP_STEP;
  const i = order ? Math.max(0, order.indexOf(rank(mat))) : rank(mat);
  return Math.min(MAX_PHASE - ENTER, LEAD + i * STEP);
}

// New-piece highlight: once a group has landed its accent glow rises briefly, then eases out. One rise and one fall per
// piece (well under 3 changes a second, no flashing); none under reduced motion.
export const GLOW_RISE = 0.35;   // s (a gentle rise: the highlight is a tint, never a flash)
export const GLOW_DUR = 1.2;     // s, the ease-out
export const GLOW_PEAK = { light: 0.55, dark: 0.7 };

/** Glow strength s seconds after a group landed (0 before and after). */
export function glowAt(s, peak) {
  if (!(s > 0) || s >= GLOW_RISE + GLOW_DUR) return 0;
  if (s < GLOW_RISE) return peak * easeInOut(s / GLOW_RISE);
  const k = 1 - (s - GLOW_RISE) / GLOW_DUR;
  return peak * k * k;   // ease out
}

/** Move t toward target by dt at the duration for that direction. */
export function stepToward(t, target, dt) {
  if (target > t) return Math.min(target, t + dt / ENTER);
  return Math.max(target, t - dt / LEAVE);
}

/** Pose of a piece: anim 'grow' scales up from the ground, 'drop' settles from above (sinks below on the way out),
 *  'fade' only fades, 'spread' (flat ground pieces: slab, pad, floor, paving) stays opaque and spreads out from its middle.
 *  dir +1 = entering, -1 = leaving. */
export function pose(anim, t, dir = 1) {
  const k = easeInOut(clamp01(t));
  if (anim === 'spread') return { opacity: 1, scaleY: 1, y: 0, spread: 0.03 + 0.97 * k };
  const p = { opacity: k, scaleY: 1, y: 0 };
  if (k >= 1) return p;
  if (anim === 'grow') p.scaleY = 0.03 + 0.97 * k;
  else if (anim === 'drop') p.y = (1 - k) * (dir > 0 ? 1.6 : -1.2);
  return p;
}

// Auto-return: after the viewer lets go of the model, wait, then ease back to the framing.
export const RETURN_WAIT = 3000;   // ms with no input
export const RETURN_DUR = 2;       // s, slow ease-in-out

/** Interpolate angles the short way round. */
export function lerpAngle(a, b, k) {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  else if (d < -Math.PI) d += 2 * Math.PI;
  return a + d * k;
}

// ---------- Build-as-you-scroll (Home hero, docs/design/hero-r3.md sections 4-6 and 11) ----------
// phi 0..7 = phase position: phi = k when card k is centred (phase k complete and still). Pure, so Node tests cover them.
export const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

/** Solid share of a group at phase position phi: rises over the last three quarters before its phase (lower ranks first),
 *  fades out once the next phase's base pieces are in (a crossfade, never a gap: owner 2026-12-04). Context (from 0) is
 *  always 1; walk-only pieces never show on the hero. */
export function groupT(g, phi) {
  if (g.view === 'walk') return 0;
  if (g.from === 0) return 1;
  let t = smooth((phi - (g.from - 0.75 + 0.08 * rank(g.mat))) / 0.3);
  if (g.to < 7) t *= 1 - smooth((phi - (g.to + 0.5)) / 0.3);
  return t;
}

/** Accent tint of a group's own phase: up while it is built, gone by the middle of the next step (phases 1-5 only). */
export function groupHL(g, phi) {
  if (!(g.from >= 1 && g.from <= 5) || g.view === 'walk') return 0;
  return smooth((phi - (g.from - 0.75)) / 0.4) * (1 - smooth((phi - (g.from + 0.3)) / 0.5));
}

// Camera keys per phase: azimuth from the storefront (+z) toward +x, elevation, distance (m), target. Section 6 table.
export const CAM_KEYS = [
  { az: 30, el: 55, dist: 135, tgt: [0, 0, -20] },
  { az: 34, el: 40, dist: 125, tgt: [0, 0, -20] },
  { az: 38, el: 26, dist: 112, tgt: [0, 3, -18] },
  { az: 28, el: 44, dist: 100, tgt: [0, 6, -26] },
  { az: 20, el: 28, dist: 108, tgt: [0, 3, -16] },
  { az: 2, el: 14, dist: 90, tgt: [0, 3.5, -2] },   // was 8/12/72: the swing out to 6 ran at twice any other step's speed (striped lot strobed)
  { az: -14, el: 18, dist: 125, tgt: [0, 2, 4] },
  { az: -28, el: 24, dist: 105, tgt: [8, 2, 0] },
];

/** Monotone cubic (Fritsch-Carlson) through ys at x = 0, 1, 2 ...: no overshoot between keys. */
export function monotone(ys) {
  const n = ys.length;
  const d = ys.slice(1).map((y, i) => y - ys[i]);
  const m = ys.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return (x) => {
    x = Math.min(n - 1, Math.max(0, x));
    const i = Math.min(n - 2, Math.floor(x)), t = x - i, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * m[i + 1];
  };
}
const camCh = ['az', 'el', 'dist'].map((k) => monotone(CAM_KEYS.map((c) => c[k])));
const tgtCh = [0, 1, 2].map((j) => monotone(CAM_KEYS.map((c) => c.tgt[j])));

/** Camera at phi: { az, el (degrees), dist (m), tgt [x,y,z] }. */
export function cameraAt(phi) {
  const [az, el, dist] = camCh.map((f) => f(phi));
  return { az, el, dist, tgt: tgtCh.map((f) => f(phi)) };
}

/** Spherical camera -> position [x,y,z] (azimuth from +z toward +x); k scales the distance. */
export function camPos({ az, el, dist, tgt }, k = 1) {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, r = dist * k;
  return [tgt[0] + r * Math.cos(e) * Math.sin(a), tgt[1] + r * Math.sin(e), tgt[2] + r * Math.cos(e) * Math.cos(a)];
}

/** Light at phi. Owner 2026-12-04: one steady rig for every phase (no time-of-day ramp), so only two values move:
 *  draw (flat drawing light until about 0.2, the daylight rig by 1) and lit (a soft interior glow from opening day). */
export function lightAt(phi) {
  return { draw: 1 - smooth((phi - 0.2) / 0.8), lit: smooth((phi - 5.5) / 0.8) };
}

/** One damped step of the scroll position (0.12 s time constant, at most 3 phases a second). */
export const DAMP_TAU = 0.12, MAX_RATE = 3;
export function dampPhi(cur, target, dt) {
  const next = cur + (target - cur) * (1 - Math.exp(-dt / DAMP_TAU));
  const lim = MAX_RATE * dt;
  return cur + Math.max(-lim, Math.min(lim, next - cur));
}

/** Current phase (0-7) with hysteresis: it changes only 0.05 past the half-way point, so a reader resting there sees no flicker. */
export function phaseAt(prev, phi, h = 0.05) {
  const r = Math.round(phi);
  if (r === prev) return prev;
  if (Math.abs(r - prev) > 1) return r;
  return Math.abs(phi - (prev + (r - prev) * 0.5)) >= h ? r : prev;
}
