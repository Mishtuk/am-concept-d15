// B. Inline store in a strip centre: a tenant build-out inside an existing shell. The bay is 12 x 24 m
// (x -6..6, z -24..0); four dimmed neighbour bays share the walkway canopy. The interior is the point.
import { rng, bay, park, reserve, lightPole } from './common.js';

export const config = {
  target: [0, 0.5, -10],
  cam: [16, 32, 21],
  fitW: 17,
  minD: 6,
  maxD: 95,
  walk: { x: 0, z: -1.6, yaw: 0 },
  bounds: [-34, 34, -31, 36],
  shadow: { r: 42, cx: 0, cz: -2 },
};

const CEIL = 3.3;

// Split a run [a,b] around door gaps -> solid segments.
function segs(a, b, gaps) {
  const out = [];
  let s = a;
  for (const [g0, g1] of gaps.slice().sort((p, q) => p[0] - q[0])) { if (g0 > s) out.push([s, g0]); s = g1; }
  if (b > s) out.push([s, b]);
  return out;
}

// Partition: metal studs in phase 2-3, drywall from phase 4. Colliders follow both.
function partition(b, x0, z0, x1, z1, gaps = [], h = CEIL + 0.3) {
  b.studs({ p: [2, 3], m: 'steel' }, x0, z0, x1, z1, h, gaps);
  const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
  for (const [a, c] of segs(alongX ? x0 : z0, alongX ? x1 : z1, gaps)) {
    if (alongX) {
      b.wall({ p: 4, m: 'wall', solid: true }, a, z0, c, z0, h, 0.14);
      b.colliders.push({ x0: a, x1: c, z0: z0 - 0.07, z1: z0 + 0.07, from: 2, to: 3, v: null });
    } else {
      b.wall({ p: 4, m: 'wall', solid: true }, x0, a, x0, c, h, 0.14);
      b.colliders.push({ x0: x0 - 0.07, x1: x0 + 0.07, z0: a, z1: c, from: 2, to: 3, v: null });
    }
  }
  // header over door gaps once drywalled
  for (const [g0, g1] of gaps) {
    if (alongX) b.box({ p: 4, m: 'wall' }, g1 - g0, h - 2.2, 0.14, (g0 + g1) / 2, 2.2, z0);
    else b.box({ p: 4, m: 'wall' }, 0.14, h - 2.2, g1 - g0, x0, 2.2, (g0 + g1) / 2);
  }
}

export function build(b) {
  const X = 5.875, Z = -24, SH = 6.0;
  const ctx = { e: false, s: false };

  // ---- existing centre and shell (p 0) ----
  b.box({ p: 0, m: 'asphalt', ...ctx, a: 'fade' }, 72, 0.04, 31.5, 0, 0, 19.75);
  b.box({ p: 0, m: 'asphalt', ...ctx, a: 'fade' }, 72, 0.04, 8, 0, 0, -28.5);
  b.box({ p: 0, m: 'concrete', s: false }, 64, 0.15, 4, 0, 0, 2);
  for (const sx of [-1, 1]) {
    b.box({ p: 0, m: 'ghost' }, 23.85, 6.8, 24, sx * 18.075, 0, -12);
    for (const cx of [12, 24]) {
      b.box({ p: 0, m: 'ghostGlass', e: false }, 10, 3, 0.1, sx * cx, 0.15, 0.05);
      b.box({ p: 0, m: 'ghostGlass', e: false }, 7, 0.9, 0.1, sx * cx, 4.9, 0.05);
    }
  }
  b.box({ p: 0, m: 'roof' }, 60.4, 0.35, 3, 0, 4.0, 1.5);
  for (let x = -30; x <= 30; x += 6) b.cyl({ p: 0, m: 'wall', e: false }, 0.16, 4.0, x, 0.15, 2.8, 'y', 8);
  b.box({ p: 0, m: 'concrete', s: false }, 11.75, 0.15, 23.75, 0, 0, -12);
  const so = { p: 0, m: 'wall', solid: true };
  b.wall(so, -6, Z, 6, Z, 6.8, 0.25);
  b.wall(so, -6, Z, -6, 0, 6.8, 0.25);
  b.wall(so, 6, Z, 6, 0, 6.8, 0.25);
  b.box({ p: 0, m: 'wall' }, 12.25, 2.3, 0.3, 0, 4.5, 0);
  for (let x = -4.5; x <= 4.51; x += 1.5) b.box({ p: 0, m: 'duct', e: false }, 0.1, 0.45, 23.7, x, SH - 0.45, -12);
  b.box({ p: [0, 5], m: 'roof', v: 'orbit', a: 'drop' }, 12.2, 0.25, 9, 0, SH, -19.5);
  b.box({ p: [0, 5], m: 'roof', v: 'walk', a: 'fade' }, 12.2, 0.25, 24, 0, SH, -12);
  b.box({ p: 6, m: 'roof', a: 'fade' }, 12.2, 0.25, 24, 0, SH, -12);
  // the centre's lot (existing): sidewalk z 0..4, fire lane z 4..11, a head-to-head bay (11..22), a 7.3 m aisle and a
  // single row along the far edge, nose to the edge; curbed islands at the row ends and x +-11, poles on those islands
  const lot = [bay(b, 6, 0, -32.4, 32.4, 16.5, { islands: [-11, 11], ada: 1, adaAt: 0 }), bay(b, 6, 0, -32.4, 32.4, 34.8, { rows: 's', islands: [-11, 11] })];
  for (const x of [-11, 11]) for (const z of [16.5, 32]) lightPole(b, 0, x, z, 8);

  // ---- 1 Interior demolition ----
  const r = rng(7);
  for (const [x, z, s] of [[-2.2, -8, 1.6], [2.8, -13, 1.3], [-3.4, -20, 1.4], [1.5, -4, 1.0], [3.6, -21, 1.0]]) {
    b.cyl({ p: [1, 1], m: 'wood', e: false }, s, s * 0.75, x, 0.15, z, 'y', 7, s * 0.2);
    for (let i = 0; i < 3; i++) b.box({ p: [1, 1], m: 'wood', e: false }, 0.6 + r(), 0.06, 0.12, x + r() * 2 - 1, 0.15 + s * 0.4 * r(), z + r() * 2 - 1, r() * 3);
  }
  for (const [x, h] of [[-5.4, 1.4], [-4.2, 0.6], [-3.1, 1.9], [-1.6, 0.9], [1.2, 1.2], [2.4, 2.4], [4.6, 0.8]]) b.box({ p: [1, 1], m: 'concrete' }, 1.0, h, 0.14, x, 0.15, -15);
  for (let z = -23.4; z <= -13; z += 1.2) b.box({ p: [1, 1], m: 'line', e: false, s: false, a: 'drop' }, 5.5, 0.04, 0.04, 2.8, CEIL, z);
  for (let x = 0.4; x <= 5.6; x += 0.6) b.box({ p: [1, 1], m: 'line', e: false, s: false, a: 'drop' }, 0.03, 0.03, 10.4, x, CEIL, -18.2);
  for (const [x, z] of [[4.2, -6], [4.2, -7]]) b.box({ p: [1, 1], m: 'wall' }, 1.2, 0.8, 0.7, x, 0.15, z);
  // ceiling fragments hanging on from the old fit-out
  for (const z of [-21, -18.5]) b.box({ p: [1, 1], m: 'line', e: false, s: false, a: 'drop' }, 6, 0.04, 0.04, -2, CEIL, z);
  const ply = { p: [1, 4], m: 'wood' };
  b.box(ply, 4.6, 4.3, 0.08, -3.3, 0.15, 0.05).box(ply, 4.6, 4.3, 0.08, 3.3, 0.15, 0.05).box(ply, 2, 2.1, 0.08, 0, 2.35, 0.05);
  b.box({ p: [1, 4], m: 'steel' }, 2.4, 1.6, 6.5, 9, 0, 10);
  b.box({ p: [1, 1], m: 'concrete', e: false }, 2.0, 0.8, 4.8, 9, 1.4, 10);

  // ---- 2 Metal-stud framing ----
  partition(b, -X, -16, X, -16, [[-1, 1]]);
  partition(b, 2, Z, 2, -19.5);
  partition(b, 2, -19.5, X, -19.5, [[3.2, 4.2]]);
  partition(b, 4, Z, 4, -19.5, [], 2.6);
  partition(b, -2, Z, -2, -19.5);
  partition(b, -X, -19.5, -2, -19.5, [[-4.2, -3.2]]);
  b.studs({ p: [2, 3], m: 'steel' }, -X, -0.5, X, -0.5, 1.3, []);
  b.box({ p: [2, 4], m: 'accent' }, 0.9, 0.5, 1.9, 4.2, 0.15, -11).box({ p: [2, 4], m: 'steel', e: false }, 0.14, 2.5, 0.14, 4.2, 0.65, -11);
  b.box({ p: [2, 4], m: 'accent' }, 1.0, 0.1, 2.0, 4.2, 3.15, -11);

  // ---- 3 MEP rough-in ----
  b.rtu({ p: 3, m: 'steel', a: 'drop' }, 0, SH + 0.25, -19.5);
  b.cyl({ p: 3, m: 'steel', a: 'drop' }, 0.35, 0.6, 3.6, SH + 0.25, -22, 'y', 10);
  b.box({ p: 3, m: 'duct', a: 'drop' }, 0.85, 1.6, 0.85, 0, 4.45, -19.4);
  b.box({ p: 3, m: 'duct', a: 'drop' }, 0.9, 0.55, 18.8, 0, 4.3, -10.4);
  for (const z of [-4, -10, -15]) {
    b.box({ p: 3, m: 'duct', a: 'drop' }, 9.4, 0.35, 0.5, 0, 4.4, z);
    for (const x of [-4.2, 4.2]) b.box({ p: 3, m: 'duct', e: false, a: 'drop' }, 0.3, 0.75, 0.3, x, 3.65, z);
  }
  b.cyl({ p: 3, m: 'line', e: false, s: false, a: 'drop' }, 0.07, 23.4, -3, 5.2, -12, 'z', 6);
  for (let z = -22; z <= -1; z += 3) b.cyl({ p: 3, m: 'line', e: false, s: false, a: 'drop' }, 0.04, 11.4, 0, 5.1, z, 'x', 5);
  for (const x of [-5.75, 5.75]) b.box({ p: 3, m: 'line', e: false, s: false, a: 'drop' }, 0.06, 0.06, 23, x, 4.8, -12.3);
  b.box({ p: 3, m: 'line' }, 0.3, 1.9, 1.0, -5.65, 0.15, -22.8);
  b.box({ p: 3, m: 'line', e: false, s: false }, 0.06, 2.8, 0.06, -5.7, 2.05, -22.6);
  for (const x of [2.6, 3.4, 4.6, 5.4]) b.cyl({ p: 3, m: 'line', e: false, s: false }, 0.06, 5.6, x, 0.15, -23.65, 'y', 6);
  b.cyl({ p: 3, m: 'steel' }, 0.3, 1.5, 5.3, 0.15, -20.4, 'y', 10);

  // ---- 4 Close-in and finishes ----
  b.box({ p: 4, m: 'floor', e: false, s: false, a: 'fade' }, 11.7, 0.03, 23.7, 0, 0.15, -12);
  b.box({ p: 4, m: 'accent', e: false }, 4.85, CEIL - 0.2, 0.03, -3.43, 0.18, -15.91);
  b.box({ p: 4, m: 'accent', e: false }, 4.85, CEIL - 0.2, 0.03, 3.43, 0.18, -15.91);
  b.box({ p: 4, m: 'wall', a: 'drop' }, 11.75, 1.3, 0.6, 0, CEIL - 0.15, -0.6);
  const grid = { p: 4, m: 'roof', e: false, s: false, a: 'drop' };
  for (let z = -15.8; z <= -1.0; z += 1.2) b.box(grid, 11.7, 0.035, 0.035, 0, CEIL, z);
  for (let x = -5.4; x <= 5.41; x += 0.6) b.box(grid, 0.03, 0.03, 15, x, CEIL, -8.4);
  b.box({ p: 4, m: 'wall', e: false, s: false, v: 'walk', a: 'fade' }, 11.7, 0.02, 15.1, 0, CEIL + 0.04, -8.4);
  b.box({ p: 4, m: 'wall', e: false, s: false, v: 'walk', a: 'fade' }, 11.7, 0.02, 7.9, 0, CEIL + 0.3, -20);
  b.box({ p: 4, m: 'wall', e: false, s: false, v: 'orbit', a: 'drop' }, 11.7, 0.02, 3.6, 0, CEIL + 0.04, -14.1);

  // ---- 5 Fixtures and storefront ----
  b.box({ p: 5, m: 'glass', e: false, a: 'fade' }, 11.2, 4.1, 0.1, 0, 0.15, 0.05);
  for (let x = -5.6; x <= 5.61; x += 1.4) b.box({ p: 5, m: 'line', e: false }, 0.1, 4.1, 0.16, x, 0.15, 0.08);
  b.box({ p: 5, m: 'line', e: false }, 11.2, 0.12, 0.16, 0, 2.3, 0.08);
  b.box({ p: 5, m: 'accent', a: 'drop' }, 8.6, 1.1, 0.14, 0, 4.95, 0.24);
  for (const sx of [-1, 1]) b.box({ p: 5, m: 'wall', solid: true }, 0.5, 2.2, 13.5, sx * 5.55, 0.15, -8.6);
  for (const x of [-2.4, 2.4]) {
    b.box({ p: 5, m: 'wall', solid: true }, 0.95, 1.6, 7.5, x, 0.15, -9.5);
    b.box({ p: 5, m: 'steel', e: false }, 1.0, 1.6, 0.4, x, 0.15, -5.6);
  }
  b.box({ p: 5, m: 'steel', solid: true }, 3, 1.0, 0.8, 3.2, 0.15, -2.8);
  b.box({ p: 5, m: 'wall', e: false }, 3.1, 0.05, 0.9, 3.2, 1.15, -2.8);
  b.box({ p: 5, m: 'wall', solid: true }, 1.6, 0.8, 1.0, -2.8, 0.15, -2.8);
  for (let x = -4.2; x <= 4.21; x += 2.8) for (let z = -14.2; z <= -2; z += 3.6)
    b.box({ p: 5, m: 'light', e: false, s: false, a: 'fade' }, 0.6, 0.04, 1.2, x, CEIL - 0.05, z);
  b.box({ p: 5, m: 'steel' }, 3.6, 2.4, 0.6, 0, 0.15, -23.4);

  // ---- 6 Opening day ----
  const slots = lot.flatMap((l) => l.slots);
  reserve(slots, 2.75, 19.15);   // phase 7: the service van's stall
  park(b, 6, rng(9), slots, [0, 2], 8, 40);
  for (const x of [-32.4, 32.4]) b.tree({ p: 6 }, x, 16.5, 5.5);   // end caps (the far row's caps keep the poles' light clear)
  for (const x of [-9, 9]) b.box({ p: 6, m: 'concrete' }, 1.2, 0.7, 1.2, x, 0.15, 3.4);

  // ---- 7 Ongoing care ----
  b.careVisit([[44, 23.9], [14, 23.9], [5.5, 23.7], [3.2, 22.2], [2.75, 20.6], [2.75, 19.4]],
    [[1.5, 17.6], [1.375, 14], [1.375, 10.6], [1, 6], [0.6, 2], [0.4, -1.8]]);

  // contact shadow: the strip
  b.contact(0, 0, -12, 60, 24, 0, 2.6);

  b.anchor('demo', 0, 1.4, -10).anchor('framing', -3.5, 2.6, -16).anchor('rtu', 0, SH + 2.2, -19.5)
    .anchor('ceiling', -2, CEIL, -7).anchor('fixtures', 2.4, 1.9, -9.5).anchor('storefront', 0, 2.5, 0.4)
    .anchor('lighting', -1.4, CEIL - 0.1, -7.4).anchor('plumbing', 4, 1.6, -21.8).anchor('roof', -4, SH + 0.4, -6)
    .anchor('lot', -12, 0.5, 14);
}
