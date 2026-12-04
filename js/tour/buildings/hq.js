// D. "Ivyland HQ": a stylized massing model of an office-and-warehouse hall, as built (no phases).
// refine-2 8.1: generic sizes, NOT measured or traced from any map. Never add doors, docks, fences, gates, cameras,
// signs, text, logos, an address, neighbours, roads, the real lot shape or parking count, or a roof equipment layout.
// The whole model is yawed 20 degrees off the world axes (stage.js turns the root), so it carries no real orientation.
// Local frame: the hall's long front faces +z; the front wing sits on the left third; the lot lies in front.

const YAW = (20 * Math.PI) / 180;
const rot = ([x, y, z]) => [x * Math.cos(YAW) + z * Math.sin(YAW), y, -x * Math.sin(YAW) + z * Math.cos(YAW)];

// Home first view (8.2): azimuth 35 deg (front-right), elevation 24 deg, distance = bounding radius x 1.35.
const CENTRE = [4, 2, 18];
const RADIUS = 88;   // hall, wing, lot and tree rows (the spec 54 m cropped the hall at 1280; art check 1)
const AZ = (35 * Math.PI) / 180, EL = (24 * Math.PI) / 180, DIST = RADIUS * 1.35;
const camLocal = [CENTRE[0] + Math.sin(AZ) * Math.cos(EL) * DIST, CENTRE[1] + Math.sin(EL) * DIST, CENTRE[2] + Math.cos(AZ) * Math.cos(EL) * DIST];
const walk = rot([10, 0, 47]);

export const config = {
  asBuilt: true,          // no build phases: the stepper hides (or hands over to another building on Home)
  yaw: YAW,
  target: rot(CENTRE),
  cam: rot(camLocal),
  fitW: 46,               // phone: half-width kept in frame (whole hall, wing and lot at any turn; review 1 #3)
  fitTilt: 0.3,           // phone: camera higher so roof and lot fill the frame top (art review r2-3 S1); other buildings keep NARROW.fitTilt
  targetCompact: rot([0, 3, 10]),
  minD: 22,
  maxD: 190,
  spin: 1,                // auto-rotate speed: one turn per 60 s
  walk: { x: walk[0], z: walk[2], yaw: YAW },
  bounds: [-72, 72, -42, 72],
  shadow: { r: 62, cx: rot([0, 0, 14])[0], cz: rot([0, 0, 14])[2] },
};

export function build(b) {
  const p = 0;   // shown in every phase (as built)
  const W = 64, D = 40, H = 8.5;
  const hx = W / 2, hz = D / 2;

  // display board: a lawn plinth with drawn edges, like an architect's massing model
  b.box({ p, m: 'ground', s: false, a: 'fade' }, 120, 0.3, 96, 0, -0.3, 22);

  // main hall, flat roof, parapet
  b.box({ p, m: 'concrete', solid: true }, W, H, D, 0, 0, 0);   // mid-tone walls, so wall and roof part by tone in daylight
  b.box({ p, m: 'roof', e: false, s: false, a: 'drop' }, W - 0.4, 0.06, D - 0.4, 0, H, 0);
  const par = { p, m: 'roof', a: 'drop' };
  b.wall(par, -hx + 0.15, -hz + 0.15, hx - 0.15, -hz + 0.15, 0.6, 0.3, H).wall(par, -hx + 0.15, hz - 0.15, hx - 0.15, hz - 0.15, 0.6, 0.3, H);
  b.wall(par, -hx + 0.15, -hz + 0.15, -hx + 0.15, hz - 0.15, 0.6, 0.3, H).wall(par, hx - 0.15, -hz + 0.15, hx - 0.15, hz - 0.15, 0.6, 0.3, H);
  for (const x of [-12, 0, 12]) b.box({ p, m: 'steel', a: 'drop' }, 2.4, 1.2, 1.6, x, H, 0);

  // front wing on the left third of the long side, flat roof, one glass ribbon round its front and sides (no mullions)
  const wx = -16, wz = hz + 5, ww = 30, wd = 10, wh = 5.5;
  b.box({ p, m: 'accent', solid: true }, ww, wh, wd, wx, 0, wz);
  b.box({ p, m: 'roof', e: false, s: false, a: 'drop' }, ww - 0.3, 0.06, wd - 0.3, wx, wh, wz);
  const gl = { p, m: 'glass', e: false, s: false };
  b.box(gl, ww + 0.16, 0.9, 0.12, wx, 2.2, wz + wd / 2 + 0.02);
  b.box(gl, 0.12, 0.9, wd + 0.1, wx - ww / 2 - 0.02, 2.2, wz + 0.02);
  b.box(gl, 0.12, 0.9, wd + 0.1, wx + ww / 2 + 0.02, 2.2, wz + 0.02);

  // lot in front: asphalt and two rows of stall stripes, nothing else painted
  const lz0 = 35, lz1 = 61;
  b.box({ p, m: 'asphalt', s: false, a: 'fade' }, 70, 0.04, lz1 - lz0, 0, 0, (lz0 + lz1) / 2);
  const st = { p, m: 'stripe', e: false, s: false, a: 'fade' };
  for (let x = -33.6; x <= 33.61; x += 2.8) b.box(st, 0.12, 0.012, 5, x, 0.04, lz0 + 3).box(st, 0.12, 0.012, 5, x, 0.04, lz1 - 3);

  // 10 trees in regular rows along the lot's long edges, 7 m apart
  for (let i = 0; i < 5; i++) {
    for (const [x, z] of [[4 + i * 7, lz0 - 2], [-14 + i * 7, lz1 + 2]]) {
      b.cyl({ p, m: 'steel', e: false }, 0.16, 1.6, x, 0, z, 'y', 6);
      b.ico({ p, m: 'foliage' }, 2.2, x, 1.6 + 1.8, z);
    }
  }

  b.contact(p, 0, 0, W, D, 0, 3).contact(p, wx, wz, ww, wd, 0, 2);
}
