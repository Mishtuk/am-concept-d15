// D. "Ivyland HQ": a stylized massing model of the real office-and-warehouse building, as built (no phases).
// Round 3 (owner): massing, heights and colours follow public map views (docs/research/hq-reference.md); hand-built,
// nothing copied from any map. Still never add signs, text, logos, an address, real door or entrance positions,
// cameras, fences, gates, vehicles, neighbours or roads. Dock doors are generic panels at even spacing; the roof units
// sit on a seeded grid, not the real layout.
// The whole model is yawed 20 degrees off the world axes (stage.js turns the root), so it carries no real orientation.
// Local frame: one-storey hall 73 x 28 m along x, the office front (18 m deep) on its front (+z) side, lot in front,
// yard behind (-z).
import { rng } from './common.js';

const YAW = (20 * Math.PI) / 180;
const rot = ([x, y, z]) => [x * Math.cos(YAW) + z * Math.sin(YAW), y, -x * Math.sin(YAW) + z * Math.cos(YAW)];

// Home first view (8.2): azimuth 35 deg (front-right), elevation 24 deg, distance = bounding radius x 1.35.
const CENTRE = [9, 2, 0];
const RADIUS = 96;   // hall, office front, lot, yard and trees
const AZ = (35 * Math.PI) / 180, EL = (24 * Math.PI) / 180, DIST = RADIUS * 1.35;
const camLocal = [CENTRE[0] + Math.sin(AZ) * Math.cos(EL) * DIST, CENTRE[1] + Math.sin(EL) * DIST, CENTRE[2] + Math.cos(AZ) * Math.cos(EL) * DIST];
const walk = rot([10, 0, 40]);

export const config = {
  asBuilt: true,          // no build phases: the stepper hides (or hands over to another building on Home)
  yaw: YAW,
  target: rot(CENTRE),
  cam: rot(camLocal),
  fitW: 46,               // phone: half-width kept in frame (whole hall and lot at any turn; review 1 #3)
  fitTilt: 0.3,           // phone: camera higher so roof and lot fill the frame top (art review r2-3 S1); other buildings keep NARROW.fitTilt
  targetCompact: rot([0, 3, 2]),
  minD: 22,
  maxD: 190,
  spin: 1,                // auto-rotate speed: one turn per 60 s
  walk: { x: walk[0], z: walk[2], yaw: YAW },
  bounds: [-72, 72, -62, 62],
  shadow: { r: 66, cx: rot([0, 0, -2])[0], cz: rot([0, 0, -2])[2] },
};

export function build(b) {
  const p = 0;   // shown in every phase (as built)
  const H = 6.8;                                  // one storey, flat roof, office front and hall share the roof line
  const hx0 = -36.5, hx1 = 36.5, hz0 = -22, hz1 = 6;  // hall 73 x 28 m
  const ox0 = -16.5, ox1 = 18.5, oz1 = 24;          // office front 35 x 18 m on the hall's front

  // display board: a lawn plinth with drawn edges, like an architect's massing model
  b.box({ p, m: 'ground', s: false, a: 'fade' }, 124, 0.3, 114, 0, -0.3, -1);

  // hall: blue panel walls; office front: tan; one dark membrane roof over both with a thin light coping
  b.box({ p, m: 'clad', solid: true }, hx1 - hx0, H, hz1 - hz0, (hx0 + hx1) / 2, 0, (hz0 + hz1) / 2);
  b.box({ p, m: 'stucco', solid: true }, ox1 - ox0, H, oz1 - hz1, (ox0 + ox1) / 2, 0, (hz1 + oz1) / 2);
  const roof = { p, m: 'tar', e: false, s: false, a: 'drop' };
  b.box(roof, hx1 - hx0 - 0.3, 0.06, hz1 - hz0 - 0.3, (hx0 + hx1) / 2, H, (hz0 + hz1) / 2);
  b.box(roof, ox1 - ox0 - 0.3, 0.06, oz1 - hz1 + 0.3, (ox0 + ox1) / 2, H, (hz1 + oz1) / 2 - 0.15);
  const cap = { p, m: 'concrete', e: false, a: 'drop' };
  const t = 0.2, c = 0.3;   // coping thickness, height
  for (const [x0, z0, x1, z1] of [[hx0, hz0, hx1, hz0], [hx0, hz0, hx0, hz1], [hx1, hz0, hx1, hz1], [hx0, hz1, ox0, hz1], [ox1, hz1, hx1, hz1],
    [ox0, hz1, ox0, oz1], [ox1, hz1, ox1, oz1], [ox0, oz1, ox1, oz1]]) b.wall(cap, x0, z0, x1, z1, c, t, H);
  // office front: a few plain panel joints (no openings drawn)
  const jt = { p, m: 'concrete', e: false, s: false };
  for (const x of [-9.5, -2.5, 4.5, 11.5]) b.box(jt, 0.25, H - 0.4, 0.08, x, 0, oz1 + 0.04);

  // rear (yard) wall: generic overhead doors as flat panels at even spacing
  const door = { p, m: 'wall', e: false, s: false };
  for (let i = 0; i < 6; i++) b.box(door, 3.6, 4, 0.1, -27.5 + i * 11, 0, hz0 - 0.05);

  // rooftop units: small light boxes on a seeded, jittered grid (not the real layout)
  const r = rng(7);
  const unit = { p, m: 'wall', a: 'drop' };
  for (const x of [-30, -20, -10, 0, 10, 20, 30]) {
    for (const z of [-16, -6]) b.box(unit, 1.6, 0.9, 1.2, x + (r() - 0.5) * 4, H, z + (r() - 0.5) * 3);
  }
  for (const x of [-9, 3, 13]) b.box(unit, 1.6, 0.9, 1.2, x + (r() - 0.5) * 3, H, 14 + (r() - 0.5) * 4);

  // lot in front (two rows of stalls, nothing else painted) and the paved yard behind
  const lz0 = 28, lz1 = 48;
  b.box({ p, m: 'asphalt', s: false, a: 'fade' }, 96, 0.04, lz1 - lz0, 0, 0, (lz0 + lz1) / 2);
  const st = { p, m: 'stripe', e: false, s: false, a: 'fade' };
  for (let x = -46.2; x <= 46.21; x += 2.8) b.box(st, 0.12, 0.012, 5, x, 0.04, lz0 + 3).box(st, 0.12, 0.012, 5, x, 0.04, lz1 - 3);
  b.box({ p, m: 'asphalt', s: false, a: 'fade' }, 80, 0.04, 28, -2, 0, hz0 - 16);

  // trees: big ones by the office front's corners, a few on the lot's far edge, a stand on the side lawn
  const tree = (x, z, s) => {
    b.cyl({ p, m: 'steel', e: false }, 0.18 * s, 1.6 * s, x, 0, z, 'y', 6);
    b.ico({ p, m: 'foliage' }, 2.2 * s, x, (1.6 + 1.8) * s, z);
  };
  for (const [x, z, s] of [[-24, 16, 1.8], [-31, 21, 1.5], [26, 13, 1.7], [-20, 52, 1], [0, 52, 1], [20, 52, 1],
    [-52, -30, 1.4], [-54, -18, 1.2], [-51, -6, 1.5], [-55, 6, 1.2]]) tree(x, z, s);

  b.contact(p, (hx0 + hx1) / 2, (hz0 + hz1) / 2, hx1 - hx0, hz1 - hz0, 0, 3).contact(p, (ox0 + ox1) / 2, (hz1 + oz1) / 2, ox1 - ox0, oz1 - hz1, 0, 2);
}
