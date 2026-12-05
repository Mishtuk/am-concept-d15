// C. Ground-up retail pad building with a drive-thru lane. Building 18 x 11 m (x -9..9, z -6..5),
// front faces +z toward the road; the drive-thru lane wraps the rear and right side to a pickup window.
import { rng, bay, park, reserve, lightPole } from './common.js';

export const config = {
  target: [1, 1.5, -1],
  cam: [31, 24, 36],
  fitW: 17,
  minD: 8,
  maxD: 120,
  walk: { x: -4, z: 18, yaw: 0 },
  bounds: [-32, 32, -24, 35],
  shadow: { r: 44, cx: 0, cz: 2 },
};

export function build(b) {
  const X0 = -9, X1 = 9, Z0 = -6, Z1 = 5, H = 4.6;

  // ---- context (p 0): road and two dimmed neighbour pads ----
  b.box({ p: 0, m: 'asphalt', e: false, s: false, a: 'fade' }, 140, 0.04, 10, 0, 0, 38.5);
  b.box({ p: 0, m: 'concrete', s: false }, 140, 0.15, 2.5, 0, 0, 32.7);
  b.box({ p: 0, m: 'ghost' }, 18, 5.5, 14, -52, 0, -2);
  b.box({ p: 0, m: 'ghost' }, 24, 6.5, 16, 54, 0, -6);
  b.box({ p: 0, m: 'asphalt', e: false, s: false, a: 'fade' }, 30, 0.04, 26, -52, 0, 16);
  b.box({ p: 0, m: 'asphalt', e: false, s: false, a: 'fade' }, 30, 0.04, 22, 54, 0, 18);

  // ---- 1 Site work ----
  b.box({ p: [1, 3], m: 'earth', e: false, s: false, a: 'fade' }, 64, 0.06, 54, 0, 0, 3);
  b.wall({ p: [1, 1], m: 'concrete' }, X0, Z0, X1, Z0, 0.45, 0.6).wall({ p: [1, 1], m: 'concrete' }, X0, Z1, X1, Z1, 0.45, 0.6);
  b.wall({ p: [1, 1], m: 'concrete' }, X0, Z0, X0, Z1, 0.45, 0.6).wall({ p: [1, 1], m: 'concrete' }, X1, Z0, X1, Z1, 0.45, 0.6);
  b.box({ p: [1, 2], m: 'line', e: false, s: false, a: 'fade' }, 0.9, 0.08, 26, -14, 0, 17);
  b.cyl({ p: [1, 2], m: 'steel', e: false }, 0.2, 26, -14, 0.3, 17, 'z', 8);
  const r = rng(3);
  for (const [x, z, s] of [[18, -14, 3.2], [22, 8, 2.4], [-22, -12, 2.6]]) b.cyl({ p: [1, 1], m: 'earth', e: false }, s, s * 0.8, x, 0, z, 'y', 7, s * 0.25);
  for (let i = 0; i < 14; i++) b.box({ p: [1, 1], m: 'accent', e: false, s: false }, 0.06, 0.7, 0.06, -28 + r() * 56, 0, -20 + r() * 46);
  b.box({ p: [1, 1], m: 'line' }, 3.4, 0.8, 0.7, 14, 0, -1.1).box({ p: [1, 1], m: 'line' }, 3.4, 0.8, 0.7, 14, 0, 1.1);
  b.box({ p: [1, 1], m: 'steel' }, 3, 1.6, 2.6, 14, 0.8, 0);
  b.box({ p: [1, 1], m: 'glass', e: false }, 1.2, 1.1, 1.2, 13.2, 2.4, 0.6);
  b.box({ p: [1, 1], m: 'steel' }, 4.2, 0.45, 0.45, 11, 2.4, 0, Math.PI);
  b.box({ p: [1, 1], m: 'steel' }, 0.45, 2.4, 0.45, 9.1, 0.3, 0);
  for (const [x0, z0, x1, z1] of [[-31, -23, 31, -23], [-31, -23, -31, 29], [31, -23, 31, 29], [-31, 29, -8, 29], [0, 29, 31, 29]])
    b.wall({ p: [1, 3], m: 'duct', e: false, s: false, a: 'fade' }, x0, z0, x1, z1, 0.6, 0.04);

  // ---- 2 Structure and framing ----
  b.box({ p: 2, m: 'concrete', s: false }, 18, 0.15, 11, 0, 0, -0.5);
  const so = { p: [2, 3], m: 'steel' };
  b.studs(so, X0, Z0, X1, Z0, H, [[5.5, 6.6]]);
  b.studs(so, X0, Z0, X0, Z1, H, []);
  b.studs(so, X1, Z0, X1, Z1, H, [[-0.8, 0.8], [3, 4]]);
  b.studs(so, X0, Z1, X1, Z1, H, [[-3, 8]]);
  for (let x = -8.5; x <= 8.51; x += 1) b.box({ p: 2, m: 'steel', e: false, a: 'drop' }, 0.08, 0.3, 11, x, H - 0.3, -0.5);
  for (const [x, z] of [[-9.4, 3.4], [-3.4, 3.4], [-9.4, 5.6], [-3.4, 5.6]]) b.box({ p: 2, m: 'steel' }, 0.22, 7.2, 0.22, x, 0, z);
  b.box({ p: 2, m: 'steel', a: 'drop' }, 6.2, 0.25, 2.4, -6.4, 6.95, 4.5);
  // walk colliders around the framed shell (doorways left open)
  b.colliders.push({ x0: X0 - 0.1, x1: X1 + 0.1, z0: Z0 - 0.1, z1: Z0 + 0.1, from: 2, to: 7 });
  b.colliders.push({ x0: X0 - 0.1, x1: X0 + 0.1, z0: Z0, z1: Z1, from: 2, to: 7 });
  b.colliders.push({ x0: X1 - 0.1, x1: X1 + 0.1, z0: Z0, z1: Z1, from: 2, to: 7 });
  b.colliders.push({ x0: X0, x1: -3, z0: Z1 - 0.1, z1: Z1 + 0.1, from: 2, to: 7 });

  // ---- 3 MEP rough-in ----
  b.rtu({ p: 3, m: 'steel', a: 'drop' }, -4.5, H + 0.25, -3.8);
  b.rtu({ p: 3, m: 'steel', a: 'drop' }, 0.5, H + 0.25, -3.8);
  b.cyl({ p: 3, m: 'steel', a: 'drop' }, 0.4, 2.6, 5, 3.0, -5.1, 'y', 12);
  b.cyl({ p: 3, m: 'steel', a: 'drop' }, 0.7, 0.5, 5, 5.6, -5.1, 'y', 12, 0.5);
  b.box({ p: 3, m: 'duct', a: 'drop' }, 14, 0.45, 0.6, -1.5, 3.7, -2.2);
  b.box({ p: 3, m: 'duct', a: 'drop' }, 0.6, 0.45, 5, -6, 3.7, 1.2);
  for (const [x, z] of [[2, -5.4], [3, -5.4], [4, -5.4], [6.5, -3], [-7.5, -5]]) b.cyl({ p: 3, m: 'line', e: false, s: false }, 0.06, 1.0, x, 0.15, z, 'y', 6);
  b.box({ p: 3, m: 'concrete' }, 3, 0.3, 1.8, 6, 0, -9.2);
  b.box({ p: 3, m: 'concrete' }, 2, 0.25, 2, -12.5, 0, -8).box({ p: 3, m: 'steel' }, 1.5, 1.4, 1.5, -12.5, 0.25, -8);
  b.box({ p: 3, m: 'line' }, 0.3, 1.9, 1.0, -8.7, 0.15, -5);

  // ---- 4 Close-in, finishes and paving ----
  const wo = { p: 4, m: 'wall', solid: true };
  b.wall(wo, X0, Z0, 5.5, Z0, H + 0.6, 0.3).wall(wo, 6.6, Z0, X1, Z0, H + 0.6, 0.3);
  b.box({ p: 4, m: 'wall' }, 1.1, H + 0.6 - 2.2, 0.3, 6.05, 2.2, Z0);
  b.wall(wo, X0, Z0, X0, Z1, H + 0.6, 0.3);
  b.wall(wo, X1, Z0, X1, -0.8, H + 0.6, 0.3).wall(wo, X1, 0.8, X1, 3, H + 0.6, 0.3).wall(wo, X1, 4, X1, Z1, H + 0.6, 0.3);
  b.box({ p: 4, m: 'wall' }, 0.3, 1.0, 1.6, X1, 0.15, 0).box({ p: 4, m: 'wall' }, 0.3, H + 0.6 - 2.3, 1.6, X1, 2.3, 0);
  b.box({ p: 4, m: 'wall' }, 0.3, H + 0.6 - 2.2, 1, X1, 2.2, 3.5);
  b.wall(wo, X0, Z1, -3, Z1, H + 0.6, 0.3);
  b.box({ p: 4, m: 'wall', a: 'drop' }, 11, 1.4, 0.3, 2.5, H - 0.8, Z1);
  b.box({ p: 4, m: 'steel', solid: true }, 6.4, 7.4, 2.6, -6.4, 0, 4.5);
  b.box({ p: 4, m: 'roof', a: 'drop' }, 6.8, 0.3, 3.0, -6.4, 7.4, 4.5);
  const cope = { p: 4, m: 'roof', e: false, a: 'drop' };
  b.wall(cope, X0, Z0, X1, Z0, 0.25, 0.5, H + 0.6).wall(cope, X0, Z1, X1, Z1, 0.25, 0.5, H + 0.6);
  b.wall(cope, X0, Z0, X0, Z1, 0.25, 0.5, H + 0.6).wall(cope, X1, Z0, X1, Z1, 0.25, 0.5, H + 0.6);
  b.box({ p: [4, 5], m: 'roof', v: 'orbit', a: 'drop' }, 18, 0.2, 4.6, 0, H - 0.05, -3.7);
  b.box({ p: [4, 5], m: 'roof', v: 'walk', a: 'fade' }, 18, 0.2, 11, 0, H - 0.05, -0.5);
  b.box({ p: 6, m: 'roof', a: 'fade' }, 18, 0.2, 11, 0, H - 0.05, -0.5);
  b.box({ p: 4, m: 'floor', e: false, s: false, a: 'fade' }, 17.4, 0.03, 10.4, 0, 0.15, -0.5);
  b.wall({ p: 4, m: 'wall', solid: true }, -1.5, -1, 4.5, -1, 3, 0.15).wall({ p: 4, m: 'wall', solid: true }, 6, -1, X1, -1, 3, 0.15);
  b.wall({ p: 4, m: 'wall', solid: true }, -1.5, Z0, -1.5, -1, 3, 0.15);
  b.wall({ p: 4, m: 'wall', solid: true }, X0, -2.5, -5, -2.5, 3, 0.15).wall({ p: 4, m: 'wall', solid: true }, -5, Z0, -5, -3.6, 3, 0.15);
  // paving and curbs
  b.box({ p: 4, m: 'asphalt', e: false, s: false, a: 'fade' }, 62, 0.05, 53.5, 0, 0, 4.25);
  const curb = { p: 4, m: 'concrete', s: false };
  b.box(curb, 21, 0.15, 3.2, -0.5, 0, 6.6).box(curb, 2.4, 0.15, 13.5, -10.2, 0, -0.5);
  b.box(curb, 0.6, 0.2, 20, 15.4, 0, -0.5).box(curb, 30, 0.2, 0.6, 0, 0, -18.2);
  b.box(curb, 21, 0.15, 1.6, -0.5, 0, -7.6);
  b.box({ p: 4, m: 'tree', e: false, s: false }, 6, 0.3, 4, 22, 0, -10);

  // ---- 5 Fixtures, storefront and drive-thru ----
  b.box({ p: 5, m: 'glass', e: false, a: 'fade' }, 11, 3.0, 0.1, 2.5, 0.15, Z1 + 0.1);
  for (let x = -3; x <= 8.01; x += 1.375) b.box({ p: 5, m: 'line', e: false }, 0.1, 3.0, 0.16, x, 0.15, Z1 + 0.12);
  b.box({ p: 5, m: 'glass', e: false, a: 'fade' }, 0.1, 2.2, 4.6, X0 - 0.12, 0.8, -0.2);
  b.box({ p: 5, m: 'glass', e: false }, 0.1, 1.2, 1.5, X1 + 0.1, 1.1, 0);
  b.box({ p: 5, m: 'steel', a: 'drop' }, 1.8, 0.18, 3.4, X1 + 0.9, 3.0, 0);
  b.box({ p: 5, m: 'accent', a: 'drop' }, 4.8, 1.5, 0.14, -6.4, 4.9, 5.86);
  b.box({ p: 5, m: 'accent', a: 'drop' }, 10, 0.55, 0.12, 2.5, 3.55, Z1 + 0.2);
  b.box({ p: 5, m: 'line' }, 0.3, 2.0, 2.4, 16.6, 0.4, -6.5).cyl({ p: 5, m: 'steel', e: false }, 0.06, 0.5, 16.6, 0, -6.5, 'y', 6);
  b.cyl({ p: 5, m: 'steel', e: false }, 0.12, 1.3, 16.2, 0, -10.5, 'y', 8);
  // kitchen line, hood, walk-in, counter, dining
  b.box({ p: 5, m: 'steel', a: 'drop' }, 4.6, 0.7, 1.3, 3.2, 2.2, -5.2);
  b.box({ p: 5, m: 'steel', solid: true }, 4.4, 0.95, 0.9, 3.2, 0.15, -5.3);
  b.box({ p: 5, m: 'wall', solid: true }, 3.2, 0.95, 0.75, 1.6, 0.15, -2.2);
  b.box({ p: 5, m: 'wall', solid: true }, 2.4, 2.8, 2.8, 7.4, 0.15, -3.4);
  b.box({ p: 5, m: 'steel', solid: true }, 6, 1.05, 0.8, 1.5, 0.15, 0.3);
  for (const [x, z] of [[-7.4, 3.2], [-7.4, 0.8], [-7.4, -1.4], [-4.6, 1.2], [-2.4, 3.2]]) {
    b.box({ p: 5, m: 'wall' }, 0.9, 0.75, 0.9, x, 0.15, z);
    b.box({ p: 5, m: 'steel', e: false }, 1.4, 0.45, 0.4, x, 0.15, z + 0.75);
  }
  for (const x of [-6, -1, 4]) b.box({ p: 5, m: 'light', e: false, s: false, a: 'fade' }, 1.2, 0.04, 0.6, x, 2.95, 2.2);
  // poles: on the lot's head line (mid island, door-side cap) and at the paving edge facing in; never in a lane or a stall
  for (const [x, z] of [[-11.6, 19.8], [6.4, 19.8], [-30.4, -8], [30.4, 20], [30.4, -16]]) lightPole(b, 5, x, z, 8);

  // ---- 6 Opening day ----
  // one head-to-head bay between a 6.1 m front aisle and a 5.7 m back aisle; islands and curbs come with the paving
  const lot = bay(b, 6, 4, -29.6, 6.4, 19.8, { islands: [-11.6], ada: 1, adaAt: 6.4 });
  const lane = { p: 6, m: 'stripe', e: false, s: false, a: 'fade' };
  b.box(lane, 0.12, 0.012, 22, 12.0 - 2.4, 0.06, -3.5);
  b.box(lane, 26, 0.012, 0.12, 0, 0.06, -13.8);
  for (const z of [-8, -2, 4]) b.box(lane, 0.5, 0.012, 1.6, 12.6, 0.06, z).box(lane, 1.3, 0.012, 0.4, 12.6, 0.06, z + 0.9);
  // drive-thru queue: along the back lane toward +x, then up the right lane to the window (x 9.9, z 0)
  for (const [x, z, ry] of [[12.4, 8.5, 0], [12.4, 0.6, 0], [12.4, -8, 0], [-6, -16, Math.PI / 2]]) b.car({ p: 6, a: 'drop' }, x, z, ry);
  reserve(lot.slots, -5.35, 17.15);   // phase 7: the service van's stall
  park(b, 6, rng(5), lot.slots, [2.5, 5], 8, 36);
  for (const [x, z] of [[22, -10], [-29.6, 19.8], [-32.5, 4], [32.5, 28], [-32.5, -18]]) b.tree({ p: 6 }, x, z, 5.5);

  // ---- 7 Ongoing care ----
  b.careVisit([[-38, 12.3], [-14, 12.3], [-8.2, 12.6], [-5.8, 14.2], [-5.35, 15.8], [-5.35, 17]],
    [[-4.1, 18.6], [-4, 15.6], [-3.98, 14.3], [-2.5, 11], [1, 8.6], [2.2, 6.2], [2.4, 4.6], [2.5, 2.8]]);

  // contact shadows: the pad building (from the frame) and the neighbour pads
  b.contact(2, 0, -0.5, 18, 11, 0, 1.8).contact(0, -52, -2, 18, 14, 0, 2.2).contact(0, 54, -6, 24, 16, 0, 2.2);

  b.anchor('site', -14, 0.6, 12).anchor('framing', -6.4, 7.2, 4.5).anchor('rtu', -4.5, H + 2.3, -3.8)
    .anchor('paving', -20, 0.4, 2).anchor('drivethru', X1 + 0.9, 2.2, 0).anchor('storefront', 2.5, 2, Z1 + 0.3)
    .anchor('lot', -12, 0.5, 17.5).anchor('kitchen', 3.2, 2.4, -5.2).anchor('roof', 3, H + 0.8, 1.5)
    .anchor('lighting', 20, 8.3, 22).anchor('plumbing', 6, 0.5, -9.2);
}
