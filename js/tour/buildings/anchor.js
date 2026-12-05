// A. Anchor store in a shopping centre: ~25,000 sq ft box (50 x 46 m), tall parapet entry, dimmed neighbours, parking.
// Units are metres. The storefront faces +z; the box spans x -25..25, z -46..0.
import { rng, bay, park, reserve, lightPole } from './common.js';

export const config = {
  target: [0, 1, -12],
  cam: [60, 46, 70],
  fitW: 32,   // half-width (m) kept in frame on a phone
  minD: 18,
  maxD: 190,
  walk: { x: 0, z: 24, yaw: 0 },
  bounds: [-68, 68, -58, 60],
  shadow: { r: 78, cx: 0, cz: -6 },
};

export function build(b) {
  const W = 25, D = -46, H = 8.9;
  const ctx = { e: false, s: false };

  // ---- existing context (p 0) ----
  b.box({ p: 0, m: 'asphalt', ...ctx, a: 'fade' }, 136, 0.04, 56, 0, 0, 33);
  b.box({ p: 0, m: 'asphalt', ...ctx, a: 'fade' }, 136, 0.04, 14, 0, 0, -53);
  b.box({ p: 0, m: 'concrete', s: false }, 136, 0.15, 5, 0, 0, 2.5);
  for (const sx of [-1, 1]) {
    const cx = sx * 45;
    b.box({ p: 0, m: 'ghost' }, 38, 7, 40, cx, 0, -20);
    b.box({ p: 0, m: 'ghost' }, 14, 1.6, 1.2, cx + sx * 4, 7, -0.4);
    b.box({ p: 0, m: 'ghostGlass', e: false }, 28, 3.2, 0.1, cx, 0.15, 0.05);
    b.box({ p: 0, m: 'ghost' }, 34, 0.3, 2.6, cx, 3.7, 1.3);
  }
  // the centre's lot (existing): storefront sidewalk z 0..5, fire lane z 5..12, three head-to-head bays with 7.3 m aisles,
  // a 10 m spine aisle from the door (x -5..5); curbed islands at every row end and mid-run; poles on the head line at the
  // spine-side caps and the mid islands (27.6 m apart), trees in the outer caps and along the far edge (phase 6)
  const BAYS = [17.5, 35.8, 54.1], SIDES = [[-61.6, -34, -6.4], [6.4, 34, 61.6]];
  const lot = [];
  for (const zc of BAYS) for (const [x0, mid, x1] of SIDES) {
    lot.push(bay(b, 6, 0, x0, x1, zc, { islands: [mid], ada: zc === BAYS[0] ? 2 : 0, adaAt: Math.abs(x0) < Math.abs(x1) ? x0 : x1 }));
    for (const x of [mid, Math.abs(x0) < Math.abs(x1) ? x0 : x1]) lightPole(b, 0, x, zc);
  }
  for (const sx of [-1, 1]) b.box({ p: 0, m: 'concrete', s: false }, 59, 0.15, 0.4, sx * 34.5, 0, 60.6);   // far curb, open at the spine

  // ---- 1 Site and demolition ----
  b.box({ p: [1, 1], m: 'earth', e: false, s: false, a: 'fade' }, 52, 0.06, 48, 0, 0, -23);
  b.wall({ p: [1, 1], m: 'concrete' }, -W, D, W, D, 0.45, 0.6);
  b.wall({ p: [1, 1], m: 'concrete' }, -W, D, -W, 0, 0.45, 0.6);
  b.wall({ p: [1, 1], m: 'concrete' }, W, D, W, 0, 0.45, 0.6);
  b.wall({ p: [1, 1], m: 'concrete' }, -W, 0, W, 0, 0.45, 0.6);
  for (const x of [-15, -5, 5, 15]) for (const z of [-10, -19, -28, -37]) b.box({ p: [1, 1], m: 'concrete' }, 1.8, 0.4, 1.8, x, 0, z);
  const r = rng(11);
  for (const [x, z, s] of [[-14, -31, 3.2], [9, -13, 2.4], [17, -36, 2.8], [-6, -7, 1.6], [2, -40, 2]]) {
    b.cyl({ p: [1, 1], m: 'concrete', e: false }, s, s * 0.7, x, 0, z, 'y', 7, s * 0.25);
    b.box({ p: [1, 1], m: 'steel', e: false }, 1.4 + r() * 2, 0.4, 0.5, x + s * 0.6, 0, z + 1, r() * 3);
  }
  // excavator
  b.box({ p: [1, 1], m: 'line' }, 3.4, 0.8, 0.7, 6, 0, -24.9).box({ p: [1, 1], m: 'line' }, 3.4, 0.8, 0.7, 6, 0, -22.7);
  b.box({ p: [1, 1], m: 'steel' }, 3, 1.6, 2.6, 6, 0.8, -23.8);
  b.box({ p: [1, 1], m: 'glass', e: false }, 1.2, 1.1, 1.2, 5.2, 2.4, -23.2);
  b.box({ p: [1, 1], m: 'steel' }, 4.2, 0.45, 0.45, 9.2, 2.4, -23.8);
  b.box({ p: [1, 1], m: 'steel' }, 0.45, 2.4, 0.45, 11.1, 0.3, -23.8);
  b.box({ p: [1, 1], m: 'steel' }, 1.1, 0.8, 1.2, 11.4, 0, -23.8);
  // site fence (until the storefront goes in) and dumpster
  for (const [x0, z0, x1, z1] of [[-27, -48, 27, -48], [-27, -48, -27, 4], [27, -48, 27, 4], [-27, 4, -6, 4], [6, 4, 27, 4]])
    b.wall({ p: [1, 4], m: 'duct', e: false, s: false, a: 'fade' }, x0, z0, x1, z1, 1.8, 0.05);
  b.box({ p: [1, 4], m: 'steel' }, 2.6, 1.8, 6.8, 33, 0, 8.5, Math.PI / 2);   // dumpster in the staging lane, clear of the stalls

  // ---- 2 Structure and framing ----
  b.box({ p: 2, m: 'concrete', s: false }, 50, 0.15, 46, 0, 0, -23);
  const wo = { p: 2, m: 'wall', solid: true };
  b.wall(wo, -W, D, W, D, H, 0.35);
  b.wall(wo, -W, D, -W, 0, H, 0.35);
  b.wall(wo, W, D, W, 0, H, 0.35);
  b.wall(wo, -W, 0, -9.6, 0, H, 0.35);
  b.wall(wo, 9.6, 0, W, 0, H, 0.35);
  b.box({ p: 2, m: 'wall' }, 19.2, H - 5.4, 0.35, 0, 5.4, 0);
  for (const x of [-15, -5, 5, 15]) for (const z of [-10, -19, -28, -37]) b.box({ p: 2, m: 'steel' }, 0.35, 7.3, 0.35, x, 0.15, z);
  for (const z of [-10, -19, -28, -37]) b.box({ p: 2, m: 'steel', a: 'drop' }, 49.6, 0.55, 0.3, 0, 7.0, z);
  for (let x = -22.5; x <= 22.6; x += 2.5) b.box({ p: 2, m: 'steel', e: false, a: 'drop' }, 0.12, 0.35, 45.6, x, 7.55, -23);
  // entry tower frame
  for (const x of [-9.6, 9.6]) b.box({ p: 2, m: 'steel' }, 0.4, 12, 0.4, x, 0, 0.9);
  b.box({ p: 2, m: 'steel', a: 'drop' }, 19.6, 0.5, 0.4, 0, 11.5, 0.9);
  b.box({ p: 2, m: 'steel', a: 'drop' }, 19.6, 0.4, 0.4, 0, 8.6, 0.9);
  // scissor lift
  b.box({ p: [2, 4], m: 'accent' }, 1.2, 0.6, 2.6, -12, 0.15, -16).box({ p: [2, 4], m: 'steel', e: false }, 0.2, 4.2, 0.2, -12, 0.75, -16);
  b.box({ p: [2, 4], m: 'accent' }, 1.3, 0.15, 2.8, -12, 4.95, -16);

  // ---- 3 MEP rough-in ----
  const rtus = [[-15, -38], [0, -38], [15, -38], [-8, -30], [8, -30]];
  for (const [x, z] of rtus) {
    b.rtu({ p: 3, m: 'steel', a: 'drop' }, x, 8.05, z);
    b.box({ p: 3, m: 'duct', a: 'drop' }, 0.9, 1.5, 0.9, x, 6.4, z);
  }
  for (const x of [-15, 0, 15]) b.box({ p: 3, m: 'duct', a: 'drop' }, 1.1, 0.65, 30, x, 6.2, -23);
  for (const z of [-12, -22]) b.box({ p: 3, m: 'duct', a: 'drop' }, 44, 0.45, 0.65, 0, 6.3, z);
  for (const x of [-20, -10, 10, 20]) for (const z of [-12, -22]) b.box({ p: 3, m: 'duct', e: false, a: 'drop' }, 0.7, 0.3, 0.7, x, 6.0, z);
  for (const z of [-6, -15, -24, -33, -42]) b.cyl({ p: 3, m: 'line', e: false, a: 'drop', s: false }, 0.09, 49, 0, 7.15, z, 'x', 6);
  b.cyl({ p: 3, m: 'line', e: false, a: 'drop', s: false }, 0.14, 45, 23.6, 7.15, -23, 'z', 6);
  b.box({ p: 3, m: 'line' }, 1.4, 2.1, 0.35, -20, 0.15, -45.6);
  b.box({ p: 3, m: 'line', e: false, a: 'drop', s: false }, 40, 0.08, 0.08, 0, 6.0, -45.6);
  for (const x of [-21, -19.5]) b.box({ p: 3, m: 'line', e: false, s: false }, 0.08, 5.8, 0.08, x, 0.3, -45.6);
  for (const x of [19, 20.2, 21.4]) b.cyl({ p: 3, m: 'line', e: false, s: false }, 0.09, 8.6, x, 0.15, -45.5, 'y', 6);
  b.cyl({ p: 3, m: 'steel' }, 0.4, 1.7, 23.4, 0.15, -44.8, 'y', 12);

  // ---- 4 Close-in and finishes ----
  b.box({ p: 4, m: 'floor', e: false, s: false, a: 'fade' }, 49.3, 0.03, 45.3, 0, 0.15, -23);
  b.box({ p: [4, 5], m: 'roof', v: 'orbit', a: 'drop' }, 50.3, 0.25, 20, 0, 7.85, -36);
  b.box({ p: [4, 5], m: 'roof', v: 'orbit', a: 'drop' }, 50.3, 0.25, 4, 0, 7.85, -2);
  b.box({ p: [4, 5], m: 'roof', v: 'walk', a: 'fade' }, 50.3, 0.25, 46, 0, 7.85, -23);
  b.box({ p: 6, m: 'roof', a: 'fade' }, 50.3, 0.25, 46, 0, 7.85, -23);
  b.wall({ p: 4, m: 'wall', solid: true }, -W, -36, -2.5, -36, 5.2, 0.2);
  b.wall({ p: 4, m: 'wall', solid: true }, 2.5, -36, W, -36, 5.2, 0.2);
  b.wall({ p: 4, m: 'wall', solid: true }, 14, -46, 14, -40, 3.2, 0.15);
  b.wall({ p: 4, m: 'wall', solid: true }, 14, -40, 23, -40, 3.2, 0.15);
  // tower cladding, canopy, coping
  b.box({ p: 4, m: 'wall', a: 'drop' }, 20.2, 6.6, 1.6, 0, 5.4, 1.0);
  for (const x of [-9.6, 9.6]) b.box({ p: 4, m: 'wall' }, 1.4, 12, 1.8, x, 0, 0.9);
  b.box({ p: 4, m: 'roof', a: 'drop' }, 20.8, 0.4, 2.2, 0, 12, 0.9);
  b.box({ p: [4, 4], m: 'wall', a: 'drop' }, 17.6, 0.35, 3.4, 0, 4.9, 2.4);
  b.box({ p: 5, m: 'accent', a: 'fade' }, 17.6, 0.35, 3.4, 0, 4.9, 2.4);   // canopy takes the accent with the storefront
  b.box({ p: 4, m: 'roof', e: false, a: 'drop' }, 50.8, 0.3, 0.6, 0, H, 0.1);
  for (const x of [-17.5, 17.5]) b.box({ p: 4, m: 'roof' }, 12, 0.2, 0.2, x, 5.6, 0.25);

  // ---- 5 Fixtures and storefront ----
  b.box({ p: 5, m: 'glass', e: false, a: 'fade' }, 17.6, 4.6, 0.12, 0, 0.15, 0.25);
  for (let x = -8.8; x <= 8.81; x += 2.2) b.box({ p: 5, m: 'line', e: false }, 0.12, 4.6, 0.2, x, 0.15, 0.3);
  b.box({ p: 5, m: 'line', e: false }, 17.6, 0.18, 0.22, 0, 4.6, 0.3);
  b.box({ p: 5, m: 'accent', a: 'drop' }, 13, 1.7, 0.22, 0, 8.9, 1.85);   // storefront band: the one accent (no name, no logo)
  for (let x = -19.5; x <= 19.6; x += 3) {
    if (Math.abs(x) < 3) continue;
    b.box({ p: 5, m: 'wall', solid: true }, 1.0, 1.8, 20, x, 0.15, -22);
    b.box({ p: 5, m: 'steel', e: false }, 1.05, 1.8, 0.5, x, 0.15, -12);
  }
  for (const x of [-14, -10.5, -7, 7, 10.5, 14]) b.box({ p: 5, m: 'steel', solid: true }, 0.9, 1.05, 3, x, 0.15, -6);
  for (const z of [-8, -14, -20, -26, -32]) b.box({ p: 5, m: 'light', e: false, s: false, a: 'drop' }, 44, 0.1, 0.35, 0, 6.7, z);
  b.box({ p: 5, m: 'wall' }, 3.4, 1.1, 1.6, -16, 0.15, 7.5);

  // ---- 6 Opening day ----
  const paint = { p: 6, m: 'stripe' };
  for (const [z, d] of [[8.5, 6], [26.65, 6.8], [44.95, 6.8]])   // zebra crossings on the walk line: fire lane and both aisles
    for (let x = -3.5; x <= 3.6; x += 1) b.box(paint, 0.5, 0.01, d, x, 0.04, z);
  for (const sx of [-1, 1]) b.box(paint, 58, 0.01, 0.12, sx * 33, 0.04, 5.4);   // fire-lane line along the curb
  const slots = lot.flatMap((l) => l.slots);
  reserve(slots, 9.2, 20.15);   // phase 7: the service van's stall
  park(b, 6, rng(4), slots, [0, 3], 10, 62);
  for (const x of [-61.6, 61.6]) for (const z of BAYS) b.tree({ p: 6, a: 'grow' }, x, z, 6.5);   // outer end caps
  for (const x of [-59, -47, -35, -23, -11, 11, 23, 35, 47, 59]) b.tree({ p: 6, a: 'grow' }, x, 63, 6);   // far landscape strip
  for (const x of [-26, 26]) b.tree({ p: 6 }, x, 3.6, 5);

  // ---- 7 Ongoing care: the service van comes in down the spine and parks in the free stall nearest the door (never the
  // fire lane); the handyman walks down the row, over the crossing and in through the doors ----
  b.careVisit([[2.5, 66], [2.5, 36], [3.6, 29.8], [6.2, 27.6], [8.6, 25.6], [9.2, 23.4], [9.2, 20.4]],
    [[7.9, 18.6], [7.75, 16], [7.75, 13], [4.2, 11.2], [2, 9.5], [1.6, 5.2], [1.3, 1.2], [1.1, -2.5]]);

  // contact shadows: store (from the frame), entry tower, dimmed neighbours
  b.contact(2, 0, -23, 50, 46, 0, 3).contact(2, 0, 1, 21, 3, 0, 1.6).contact(0, -45, -20, 38, 40, 0, 3).contact(0, 45, -20, 38, 40, 0, 3);

  b.anchor('site', 0, 1.5, -24).anchor('steel', -15, 8.2, -19).anchor('rtu', 0, 10.2, -38)
    .anchor('interior', 0, 3.5, -36).anchor('storefront', 0, 3, 0.6).anchor('lot', -30, 1, 30)
    .anchor('roof', -18, 8.2, -40).anchor('lighting', 34, 9.6, 17.5).anchor('plumbing', 20.2, 8.9, -45.5)
    .anchor('fixtures', -10, 2.2, -20);
}
