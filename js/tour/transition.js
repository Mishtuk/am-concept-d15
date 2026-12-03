// Scene transitions (pure helpers, no three.js): which pieces enter or leave, their stagger, easing and pose.
// A piece's pose depends only on its progress t (0 hidden .. 1 shown) and a direction fixed when it starts from rest,
// so a reversed or re-targeted transition continues smoothly and t = 0 / 1 always equals the instant result.

export const ENTER = 0.45;      // s, one piece rising in
export const LEAVE = 0.3;       // s, one piece sinking out
export const STEP = 0.05;       // s between groups (ground, steel, walls, roof, glass, fixtures)
export const LEAD = 0.05;       // s before the first group enters on a phase change (leavers start at once)
export const SWAP_LEAD = 0.2;   // s before the new building starts rising (the old one is mostly gone)
export const SWAP_STEP = 0.04;

const RANK = { earth: 0, asphalt: 0, concrete: 0, stripe: 0, floor: 0, steel: 1, line: 1, wall: 2, ghost: 2, wood: 2, tree: 2,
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

/** Start delay for a group that begins entering from rest. */
export const enterDelay = (mat, swap = false) => (swap ? SWAP_LEAD + rank(mat) * SWAP_STEP : LEAD + rank(mat) * STEP);

/** Move t toward target by dt at the duration for that direction. */
export function stepToward(t, target, dt) {
  if (target > t) return Math.min(target, t + dt / ENTER);
  return Math.max(target, t - dt / LEAVE);
}

/** Pose of a piece: anim 'grow' scales up from the ground, 'drop' settles from above (sinks below on the way out),
 *  'fade' only fades. dir +1 = entering, -1 = leaving. */
export function pose(anim, t, dir = 1) {
  const k = easeInOut(clamp01(t));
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
