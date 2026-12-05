// D. "Ivyland HQ": a stylized model of the real site, as built (no phases). Massing, layout and colours follow the owner's
// reference photos (2026-12-05: one aerial, five street views; docs/research/hq-reference.md, D24). Hand-built boxes;
// nothing from any map is in the site.
// Local frame (metres, measured off the aerial at 0.152 m/px): +x east, +z south (the street), origin on the main
// building's centre line. Main building: a 73 x 30 m bar (blue metal, dock doors on the rear) with a 36 x 16 m tan block
// front between two courtyards; the blue gable building 2.3 m east of it; visitor lot in front (one-way aisle, angled
// stalls), fenced work yard with the fleet behind. stage.js turns the root by `yaw`.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, lightPole } from './common.js';

const YAW = (20 * Math.PI) / 180;
const rot = ([x, y, z]) => [x * Math.cos(YAW) + z * Math.sin(YAW), y, -x * Math.sin(YAW) + z * Math.cos(YAW)];

// Home first view (8.2): azimuth 35 deg (front-right), elevation 24 deg, distance = bounding radius x 1.35.
const CENTRE = [11, 2, 2];
const RADIUS = 98;   // buildings, lot, yard and the two streets
const AZ = (35 * Math.PI) / 180, EL = (24 * Math.PI) / 180, DIST = RADIUS * 1.35;
const camLocal = [CENTRE[0] + Math.sin(AZ) * Math.cos(EL) * DIST, CENTRE[1] + Math.sin(EL) * DIST, CENTRE[2] + Math.cos(AZ) * Math.cos(EL) * DIST];
const walk = rot([2, 0, 50]);

export const config = {
  asBuilt: true,          // no build phases: the stepper hides (or hands over to another building on Home)
  yaw: YAW,
  target: rot(CENTRE),
  cam: rot(camLocal),
  fitW: 52,               // phone: half-width kept in frame (both buildings and the lot at any turn)
  fitTilt: 0.3,           // phone: camera higher so roof and lot fill the frame top (art review r2-3 S1)
  targetCompact: rot([14, 3, 2]),
  minD: 22,
  maxD: 215,
  spin: 1,                // auto-rotate speed: one turn per 60 s
  walk: { x: walk[0], z: walk[2], yaw: YAW },
  bounds: [-60, 82, -68, 68],
  shadow: { r: 78, cx: rot([12, 0, -2])[0], cz: rot([12, 0, -2])[2] },
};

// ---------- local helpers (kit has boxes and cylinders only) ----------
// Extruded 2D profile [[u,v],...] (u across, v up), depth d along local z, turned ry and moved to (x,y,z). Indexed and
// uv-free so it merges with the kit's boxes.
function prism(b, o, pts, d, x, y, z, ry = 0) {
  const s = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v)));
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.deleteAttribute('uv');
  const m = mergeVertices(g.translate(0, 0, -d / 2));
  m.rotateY(ry).translate(x, y, z);
  b.push(o, m);
}
const archPts = (w, spring) => {
  const pts = [[-w / 2, 0], [w / 2, 0]];
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; pts.push([(w / 2) * Math.cos(a), spring + (w / 2) * Math.sin(a)]); }
  return pts;
};
// A point on a wall: dir is the wall's outward side ('S','N','E','W'), wall its z (S/N) or x (E/W), u the position along
// it, off the distance out from it. Returns [x, z, ry] with the piece's width running along the wall.
function on(dir, wall, u, off) {
  if (dir === 'S') return [u, wall + off, 0];
  if (dir === 'N') return [u, wall - off, 0];
  if (dir === 'E') return [wall + off, u, Math.PI / 2];
  return [wall - off, u, Math.PI / 2];
}

// One shared texture, four 1024 x 512 cells top to bottom: 0 the NMBOC logo (rear wall sign), 1 the wordmark (truck
// boxes), 2 the corner monument's cream face (logo and street address), 3 the flag. Logos are drawn from the site's own
// SVGs at cell size, so they stay sharp at the tour's closest zoom; one texture and one draw call for all of them.
let logoTex = null;
function logoTexture() {
  if (logoTex) return logoTex;
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 2048;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 1024, 1536);
  ctx.fillStyle = '#efe6cf';   // monument: cream panel
  ctx.fillRect(0, 1024, 1024, 512);
  ctx.fillStyle = '#1d3566';
  ctx.font = 'bold 72px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('1044 Pulinski Rd', 512, 1024 + 478);
  for (let i = 0; i < 13; i++) { ctx.fillStyle = i % 2 ? '#ffffff' : '#b5333a'; ctx.fillRect(0, 1536 + (i * 512) / 13, 1024, 512 / 13 + 1); }   // flag
  ctx.fillStyle = '#2b3a6b';
  ctx.fillRect(0, 1536, 410, (512 * 7) / 13);
  logoTex = new THREE.CanvasTexture(c);
  logoTex.colorSpace = THREE.SRGBColorSpace;
  logoTex.anisotropy = 8;
  for (const [n, x, y, w, h] of [['nmboc-logo-blue', 87, 22, 850, 467], ['nmboc-wordmark-blue', 87, 534, 850, 467], ['nmboc-logo-blue', 172, 1024 + 8, 680, 373]]) {
    const img = new Image();
    img.onload = () => { ctx.drawImage(img, x, y, w, h); logoTex.needsUpdate = true; };
    img.src = `/am-concept-d15/media/brand/${n}.svg`;
  }
  return logoTex;
}

export function build(b) {
  const p = 0;   // shown in every phase (as built)
  const r = rng(11);
  const decals = [];   // logo planes: one merged mesh, added after finish()
  const decal = (w, h, x, y, z, ry, cell) => {   // plane facing +z before ry; cell 0 logo, 1 wordmark, 2 monument, 3 flag
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, (3 - cell + uv.getY(i)) / 4);
    decals.push(g.rotateY(ry).translate(x, y, z));
  };

  // display board: a lawn plinth with drawn edges, like an architect's massing model
  b.box({ p, m: 'lawn', s: false, a: 'fade' }, 146, 0.3, 140, 11, -0.3, 0);   // grass; paving sits on it

  // ===== main building =====
  const H = 6.8;
  const bx0 = -36.5, bx1 = 36.5, bz0 = -22.5, bz1 = 7.5;   // bar 73 x 30 m
  const px0 = -17, px1 = 19, pz1 = 23.8;                   // tan block front 36 x 16.3 m
  b.box({ p, m: 'clad', solid: true }, bx1 - bx0, H, bz1 - bz0, (bx0 + bx1) / 2, 0, (bz0 + bz1) / 2);
  b.box({ p, m: 'stucco', solid: true }, px1 - px0, H, pz1 - bz1, (px0 + px1) / 2, 0, (bz1 + pz1) / 2);
  const tan = { p, m: 'stucco' };
  b.box(tan, px0 - bx0 + 0.1, H, 0.2, (bx0 + px0) / 2 - 0.05, 0, bz1 + 0.1);   // split-face block skin on the wings' fronts
  b.box(tan, bx1 - px1 + 0.1, H, 0.2, (px1 + bx1) / 2 + 0.05, 0, bz1 + 0.1);
  const roof = { p, m: 'tar', e: false, s: false, a: 'drop' };
  b.box(roof, bx1 - bx0 - 0.3, 0.06, bz1 - bz0 - 0.3, (bx0 + bx1) / 2, H, (bz0 + bz1) / 2);
  b.box(roof, px1 - px0 - 0.3, 0.06, pz1 - bz1 + 0.3, (px0 + px1) / 2, H, (bz1 + pz1) / 2 - 0.15);
  const cap = { p, m: 'concrete', e: false, a: 'drop' };
  for (const [x0, z0, x1, z1] of [[bx0, bz0, bx1, bz0], [bx0, bz0, bx0, bz1], [bx1, bz0, bx1, bz1], [bx0, bz1, px0, bz1], [px1, bz1, bx1, bz1],
    [px0, bz1, px0, pz1], [px1, bz1, px1, pz1], [px0, pz1, px1, pz1]]) b.wall(cap, x0, z0, x1, z1, 0.3, 0.3, H);

  // arched recessed entries: block surround, dark recess, glass double door (the paths in the courtyards lead to them)
  const arch = (dir, wall, u) => {
    const [x, z, ry] = on(dir, wall, u, 0.06);
    prism(b, tan, archPts(4.3, 2.7), 0.12, x, 0, z, ry);
    const [x2, z2] = on(dir, wall, u, 0.12);
    prism(b, { p, m: 'steel' }, archPts(3.5, 2.7), 0.12, x2, 0, z2, ry);
    const [x3, z3] = on(dir, wall, u, 0.2);
    b.box({ p, m: 'glass' }, 2, 2.4, 0.1, x3, 0, z3, ry);
    b.box({ p, m: 'wall', e: false }, 0.08, 2.4, 0.14, x3, 0, z3, ry);
  };
  arch('S', bz1 + 0.2, -26.8); arch('S', bz1 + 0.2, 27.4); arch('S', pz1, 2.8); arch('W', px0, 16.3); arch('E', px1, 14.7);

  // tall narrow windows, downspouts at even spacing, small wall lights under the parapet
  const glass = { p, m: 'glass' };
  const win = (dir, wall, u) => { const [x, z, ry] = on(dir, wall, u, 0.05); b.box(glass, 0.8, 1.7, 0.1, x, 0.9, z, ry); };
  for (const u of [-33.3, -30.6, -21]) win('S', bz1 + 0.2, u);
  for (const u of [23, 31.5, 33.6]) win('S', bz1 + 0.2, u);
  for (const u of [-4, -1.5, 6.8, 8.9]) win('S', pz1, u);
  for (const u of [11, 21]) { win('W', px0, u); win('E', px1, u - 1); }
  const pipe = { p, m: 'wall', e: false };
  const spout = (dir, wall, u) => { const [x, z, ry] = on(dir, wall, u, 0.1); b.box(pipe, 0.18, H - 0.1, 0.16, x, 0, z, ry); };
  for (const u of [-36.2, -17.4]) spout('S', bz1 + 0.2, u);
  for (const u of [19.4, 36.2]) spout('S', bz1 + 0.2, u);
  for (const u of [-7.3, 11, 16.5]) spout('S', pz1, u);
  const lamp = { p, m: 'steel', e: false, s: false };
  for (const u of [-34, -24, 24, 34]) { const [x, z, ry] = on('S', bz1 + 0.2, u, 0.12); b.box(lamp, 0.4, 0.3, 0.22, x, 5.4, z, ry); }
  for (const u of [-12, -3, 8, 15]) { const [x, z, ry] = on('S', pz1, u, 0.12); b.box(lamp, 0.4, 0.3, 0.22, x, 5.4, z, ry); }

  // rear (yard) wall: dock doors at truck-bed height with dark seals, two drive-in doors, downspouts, the NMBOC sign
  const door = { p, m: 'wall' };
  for (const u of [19, 11, -4.4, -8, -16.8, -21.2, -24.1]) {
    b.box({ p, m: 'steel', e: false }, 3.3, 3.8, 0.12, u, 0.8, bz0 - 0.06);
    b.box(door, 2.7, 3, 0.16, u, 1.1, bz0 - 0.08);
  }
  for (const u of [32.1, -32.9]) b.box(door, 3.6, 4.3, 0.16, u, 0, bz0 - 0.08);
  for (const u of [24.8, 2.2, -13.1, -30.7]) spout('N', bz0, u);
  b.box({ p, m: 'wall' }, 4.4, 2.4, 0.1, -5.1, 4.1, bz0 - 0.05);
  decal(4, 2, -5.1, 5.3, bz0 - 0.11, Math.PI, 0);

  // rooftop units where the aerial shows them
  for (const [x, z] of [[-30, -18], [-12, -15], [-3, -14], [5, -14], [14, -14], [19, -16], [-22, -7], [-26, -8], [-9, -8], [-1, -8],
    [9, -9], [20, -9], [26, -5], [35, -6], [-28, -1], [13, -3], [34, 1], [-9, 6], [-27, 6], [12, 13], [-15, 16], [-3, 15], [2, 21],
    [30, -19], [23, -21]]) b.rtu({ p, m: 'wall', a: 'drop' }, x, H, z, r() < 0.5 ? 0 : Math.PI / 2);

  // ===== blue gable building: ribbed metal, stone wainscot, white trim, light grey metal roof =====
  const gx0 = 38.8, gx1 = 59.8, gz0 = -23.7, gz1 = 23;
  const gc = (gx0 + gx1) / 2, gw = gx1 - gx0, gl = gz1 - gz0, gzc = (gz0 + gz1) / 2;
  const EAVE = 5.3, RIDGE = 8.5, slope = (RIDGE - EAVE) / (gw / 2);
  prism(b, { p, m: 'clad' }, [[-gw / 2, 0], [gw / 2, 0], [gw / 2, EAVE], [0, RIDGE], [-gw / 2, EAVE]], gl, gc, 0, gzc, 0);
  b.box({ p, m: 'stone', solid: true }, gw + 0.16, 0.9, gl + 0.16, gc, 0, gzc);
  const rib = { p, m: 'clad', e: false, s: false };
  for (let z = gz0 + 0.6; z < gz1 - 0.3; z += 0.9) for (const x of [gx0 - 0.03, gx1 + 0.03]) b.box(rib, 0.06, EAVE - 0.9, 0.07, x, 0.9, z);
  for (let x = gx0 + 0.5; x < gx1 - 0.3; x += 0.9) {
    const h = EAVE + (gw / 2 - Math.abs(x - gc)) * slope - 0.9;
    for (const z of [gz0 - 0.03, gz1 + 0.03]) b.box(rib, 0.07, h, 0.06, x, 0.9, z);
  }
  const ov = 0.5, t = 0.18;   // roof overhang and sheet thickness
  const ye = EAVE - ov * slope;
  prism(b, { p, m: 'roof', a: 'drop' }, [[-gw / 2 - ov, ye], [0, RIDGE], [gw / 2 + ov, ye], [gw / 2 + ov, ye + t], [0, RIDGE + t], [-gw / 2 - ov, ye + t]], gl + 2 * ov, gc, 0, gzc, 0);
  const trim = { p, m: 'wall', e: false };
  for (const x of [gx0, gx1]) for (const z of [gz0, gz1]) b.box(trim, 0.22, EAVE - 0.9, 0.22, x, 0.9, z);
  for (const x of [gx0 - ov + 0.1, gx1 + ov - 0.1]) b.box(trim, 0.2, 0.22, gl + 2 * ov, x, ye - 0.22, gzc);   // gutters
  for (const z of [gz0 - 0.06, gz1 + 0.06]) b.box(trim, gw, 0.14, 0.06, gc, EAVE - 0.07, z);   // eave-line band across each gable
  for (const f of [0, 0.38, 0.72, 1]) for (const x of [gx0 - 0.15, gx1 + 0.15]) b.box(pipe, 0.14, EAVE - 0.3, 0.14, x, 0, gz1 - f * gl + (f === 0 ? -0.3 : f === 1 ? 0.3 : 0));
  // high band of small horizontal windows on the long sides
  const frame = { p, m: 'wall' };
  for (const f of [0.09, 0.21, 0.32, 0.43, 0.54, 0.65, 0.76, 0.86, 0.95]) for (const [x, s] of [[gx1, 1], [gx0, -1]]) {
    const z = gz1 - f * gl;
    b.box(frame, 0.08, 0.7, 1.6, x + s * 0.06, 3.2, z);
    b.box(glass, 0.08, 0.5, 1.4, x + s * 0.09, 3.3, z);
  }
  // south gable: four 6-light windows and a small gabled entry portico with glass doors
  for (const f of [0.13, 0.29, 0.63, 0.81]) {
    const x = gx0 + f * gw;
    b.box(frame, 1.1, 1.6, 0.08, x, 1.3, gz1 + 0.06);
    b.box(glass, 0.9, 1.4, 0.1, x, 1.4, gz1 + 0.08);
    b.box(trim, 0.05, 1.4, 0.14, x, 1.4, gz1 + 0.08).box(trim, 0.9, 0.05, 0.14, x, 2.08, gz1 + 0.08);
  }
  const pd = 2.4, pzc = gz1 + pd / 2;
  b.box(frame, 2.2, 2.6, 0.1, gc, 0, gz1 + 0.06);
  b.box(glass, 1.8, 2.3, 0.12, gc, 0, gz1 + 0.1);
  for (const x of [gc - 1.7, gc + 1.7]) b.cyl({ p, m: 'wall', e: false }, 0.12, 3, x, 0, gz1 + pd - 0.2, 'y', 8);
  prism(b, { p, m: 'wall' }, [[-1.95, 0], [1.95, 0], [0, 1.1]], 0.1, gc, 3, gz1 + pd - 0.1, 0);   // pediment
  prism(b, { p, m: 'roof', a: 'drop' }, [[-2.2, -0.08], [0, 1.18], [2.2, -0.08], [2.2, 0.06], [0, 1.32], [-2.2, 0.06]], pd + 0.3, gc, 3, pzc, 0);
  b.box({ p, m: 'concrete', e: false, s: false }, 4.4, 0.12, pd, gc, 0, pzc);
  // north gable: two overhead doors onto the yard
  for (const dx of [-4.5, 4.5]) {
    b.box(door, 3.6, 3.9, 0.12, gc + dx, 0, gz0 - 0.07);
    b.box(glass, 3.2, 0.4, 0.14, gc + dx, 2.7, gz0 - 0.08);
  }

  // ===== ground: streets, lot, walks, curbs =====
  const asphalt = { p, m: 'asphalt', s: false, a: 'fade' };
  const slab = (m, x0, z0, x1, z1, h = 0.04) => b.box({ p, m, s: false, e: m !== 'asphalt', a: 'fade' }, x1 - x0, h, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2);
  const RX0 = 70.4, RX1 = 80.3, RZ0 = 57, RZ1 = 66, CR = 11;   // east and south streets, curved corner
  slab('asphalt', -62, RZ0, RX1, RZ1);
  slab('asphalt', RX0, -70, RX1, RZ0);
  slab('asphalt', RX0 - CR, RZ0 - CR, RX0, RZ0);
  b.push({ p, m: 'lawn', s: false, a: 'fade' }, new THREE.CylinderGeometry(CR, CR, 0.06, 18, 1, false, 0, Math.PI / 2).deleteAttribute('uv').translate(RX0 - CR, 0.03, RZ0 - CR));
  // visitor lot: angled stalls either side of a one-way aisle (in from the east street, out by the west drive)
  const L0 = -41.3, L1 = 47.6, NZ = 26, AZ0 = 32, AZ1 = 37.5, SZ = 43.5;
  slab('asphalt', L0, NZ, L1, SZ);
  slab('asphalt', L1, 29.5, RX0, AZ1);           // entry drive
  slab('asphalt', L0, SZ, -34.4, RZ0);           // exit drive
  // the yard and its drive
  const Y0 = -47, Y1 = 59.8, YZ0 = -55.5;
  slab('asphalt', Y0, YZ0, Y1, bz0);
  slab('asphalt', Y1, -47, RX0, -38);
  slab('asphalt', Y0, bz0, bx0, -8);
  // walks
  slab('concrete', px0, pz1, px1, NZ, 0.06);
  slab('concrete', -27.6, bz1, -26, NZ, 0.06); slab('concrete', bx0, 15.5, px0, 17.1, 0.06);
  slab('concrete', 26.6, bz1, 28.2, NZ, 0.06); slab('concrete', px1, 13.9, bx1, 15.5, 0.06);
  slab('concrete', gc - 1.1, gz1 + pd, gc + 1.1, 29.5, 0.06);
  slab('concrete', 0.5, SZ, 2.1, RZ0, 0.06);
  // curbs
  const curb = { p, m: 'concrete', s: false, e: false };
  const run = (x0, z0, x1, z1) => b.wall(curb, x0, z0, x1, z1, 0.15, 0.25);
  run(L0, NZ, L1, NZ); run(-34.4, SZ, L1, SZ); run(L0, NZ, L0, RZ0); run(-34.4, SZ, -34.4, RZ0);
  run(L1, NZ, L1, 29.5); run(L1, AZ1, L1, SZ); run(L1, 29.5, RX0, 29.5); run(L1, AZ1, RX0, AZ1);
  run(-62, RZ0, L0, RZ0); run(-34.4, RZ0, RX0 - CR, RZ0); run(RX0, -70, RX0, -47); run(RX0, -38, RX0, 29.5); run(RX0, AZ1, RX0, RZ0 - CR);
  for (let i = 0; i < 6; i++) {   // the corner's curb in six chords
    const a = ((i + 0.5) / 6) * (Math.PI / 2);
    b.box(curb, 0.25, 0.15, 2 * CR * Math.sin(Math.PI / 24) + 0.1, RX0 - CR + CR * Math.sin(a), 0, RZ0 - CR + CR * Math.cos(a), a + Math.PI / 2);
  }

  // paint: 60-degree stalls (both rows lean with the westbound aisle), hatched access aisles, arrows, the exit stop bar
  const paint = { p, m: 'stripe' };
  const W = 2.75 / Math.sin(Math.PI / 3), TAN = Math.tan(Math.PI / 6), LEN = 6 / Math.cos(Math.PI / 6) - 0.5;
  const rows = [{ z: (NZ + AZ0) / 2, ry: Math.PI / 6, s: 1, head: NZ, from: -39.5 }, { z: (AZ1 + SZ) / 2, ry: -Math.PI / 6, s: -1, head: SZ, from: -32 }];
  const slots = [];
  for (const R of rows) {
    let i = 0;
    for (let x = R.from; x + W <= L1 - 0.5; x += W, i++) {
      b.box(paint, 0.12, 0.01, LEN, x, 0.04, R.z, R.ry);
      const zc = R.head + (R.s > 0 ? 1 : -1) * 2.6 * Math.cos(Math.PI / 6);   // car centre: nose 0.4 m from the head
      slots.push({ x: x + W / 2 + (zc - R.z) * TAN * R.s, z: zc, ry: R.ry, mid: x + W / 2, row: R, i });
    }
    b.box(paint, 0.12, 0.01, LEN, R.from + i * W, 0.04, R.z, R.ry);
  }
  const blue = { p, m: 'clad', e: false, s: false };
  const ada = new Set();
  for (const s of slots) {
    const n = s.row === rows[0] ? [12, 13, 14, 16, 17, 18] : [10, 11, 12];   // nearest the centre entry
    const k = n.indexOf(s.i);
    if (k < 0) continue;
    ada.add(s);
    if (k % 3 === 1) {   // shared access aisle: hatched
      for (let h = -2; h <= 2; h++) { const z = s.row.z + h * 1.1; b.box(paint, 2.2, 0.01, 0.12, s.mid + (z - s.row.z) * TAN * s.row.s, 0.04, z, 0.5); }
      s.taken = true;
    } else b.box(blue, 1.1, 0.02, 1.1, s.x, 0.04, s.z, s.ry);
  }
  const arrow = (x, z) => {
    b.box(paint, 3, 0.01, 0.3, x, 0.04, z);
    b.box(paint, 1.4, 0.01, 0.3, x - 1.05, 0.04, z + 0.45, -Math.PI / 4).box(paint, 1.4, 0.01, 0.3, x - 1.05, 0.04, z - 0.45, Math.PI / 4);
  };
  arrow(6, (AZ0 + AZ1) / 2); arrow(-24, (AZ0 + AZ1) / 2); arrow(60, 33.5);
  b.box(paint, 6.4, 0.01, 0.45, -37.85, 0.04, RZ0 - 1.4);

  // visitors' and staff cars: fuller nearer the entry; ADA stalls mostly free
  const bodies = ['wall', 'wall', 'steel', 'steel', 'concrete'];
  for (const s of slots) {
    if (s.taken || (ada.has(s) && r() < 0.7)) continue;
    if (r() > 0.75 - Math.abs(s.x - 2) / 120) continue;
    b.car({ p, a: 'drop' }, s.x, s.z, s.ry, bodies[Math.floor(r() * bodies.length)]);
  }

  // ===== work yard: chain-link fence line, the fleet nose-in along the north edge, storage on the west =====
  const post = { p, m: 'steel', e: false };
  const fence = (x0, z0, x1, z1) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 3));
    for (let i = 0; i <= n; i++) b.cyl(post, 0.05, 1.9, x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 'y', 5);
    b.wall({ p, m: 'steel', e: false, s: false }, x0, z0, x1, z1, 0.05, 0.05, 1.85);
    b.wall({ p, m: 'steel', e: false, s: false }, x0, z0, x1, z1, 0.04, 0.04, 0.1);
  };
  const FZ = YZ0 - 0.4;
  fence(Y0 - 0.3, FZ, Y1 + 0.4, FZ); fence(Y1 + 0.4, FZ, Y1 + 0.4, -47); fence(Y1 + 0.4, -38, Y1 + 0.4, gz0);
  fence(Y0 - 0.3, FZ, Y0 - 0.3, -8); fence(Y0 - 0.3, -8, bx0, -8);
  const truck = (x, z, ry, box = 'wall') => {   // box truck: cab, raised box, the wordmark on both sides
    const c = Math.cos(ry), s = Math.sin(ry);
    b.contact(p, x, z, 2.6, 7.6, ry, 0.8);
    b.box({ p, m: 'steel', e: false, a: 'drop' }, 1.8, 0.6, 7, x, 0.3, z, ry);
    b.box({ p, m: box, a: 'drop' }, 2.4, 2.6, 5, x + s * 1, 0.9, z + c * 1, ry);
    b.box({ p, m: 'wall', a: 'drop' }, 2.2, 2.1, 1.9, x - s * 2.6, 0.5, z - c * 2.6, ry);
    b.box({ p, m: 'glass', e: false, a: 'drop' }, 2.1, 0.8, 0.9, x - s * 3.1, 1.6, z - c * 3.1, ry);
    for (const sd of [-1, 1]) decal(3.6, 1.8, x + s * 1 + c * sd * 1.22, 2.3, z + c * 1 - s * sd * 1.22, ry + sd * Math.PI / 2, 1);
  };
  const van = (x, z, ry) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    b.contact(p, x, z, 2.3, 6, ry, 0.7);
    b.box({ p, m: 'wall', a: 'drop' }, 2.05, 2.2, 4.3, x + s * 0.6, 0.35, z + c * 0.6, ry);
    b.box({ p, m: 'wall', a: 'drop' }, 2.05, 1.1, 1.2, x - s * 2.1, 0.35, z - c * 2.1, ry);
    b.box({ p, m: 'glass', e: false, a: 'drop' }, 1.9, 0.75, 0.5, x - s * 1.55, 1.5, z - c * 1.55, ry);
  };
  // nose north (ry = 0: the cab end points to -z)
  const FR = YZ0 + 3.9;
  truck(-21.5, FR, 0); truck(-18, FR, 0); truck(-14.5, FR, 0, 'clad');
  for (const x of [-11, -8, -5, -2, 1, 4.5, 7.5]) van(x, FR + 0.6, 0);
  for (const x of [15, 18, 23, 26, 29, 35, 38, 44, 47.5, 51, 54.5]) b.car({ p, a: 'drop' }, x, FR + 1, Math.PI, bodies[Math.floor(r() * bodies.length)]);
  // more of the fleet backed up to the building, and generic equipment
  truck(-27, bz0 - 6, 0); truck(-23.5, bz0 - 6, 0); van(-19.5, bz0 - 5.5, 0);
  for (const [x, z] of [[-4, -26.5], [-1, -27], [2.5, -26], [6, -27.5], [9, -26.5]]) b.box({ p, m: 'steel', a: 'drop' }, 1.8, 1.1, 2.6, x, 0, z);
  // storage on the yard's west edge: containers and material stacks; sheds outside the fence's north-west corner
  const store = (m, w, h, d, x, z) => { b.box({ p, m, a: 'drop' }, w, h, d, x, 0, z); b.contact(p, x, z, w + 0.4, d + 0.4, 0, 0.6); };
  store('wood', 2.4, 2.6, 6.1, -44.5, -42); store('clad', 2.4, 2.6, 6.1, -44.5, -34.5); store('concrete', 2.4, 2.6, 6.1, -44.5, -27);
  store('wood', 2.4, 2.6, 12, -44.5, -15);
  for (const [x, z, h] of [[-40, -46, 1.2], [-40, -40, 0.8], [-40.5, -31, 1.4], [-40, -24, 0.9]]) store('duct', 2.6, h, 4, x, z);
  store('wood', 3, 3, 9, -34, -61); store('wood', 3, 3, 9, -26, -61); store('concrete', 4, 1.2, 6, -30, -61);

  // light poles on the lot's south edge and along the yard fence
  for (const x of [-20, 14, 42]) lightPole(b, p, x, SZ + 1, 8);
  for (const x of [-10, 30]) lightPole(b, p, x, FZ - 1, 8);

  // trees: three big ones by the front courtyards, young staked ones on the lawns, an evergreen belt to the west
  const big = (x, z, s) => {
    b.cyl({ p, m: 'steel', e: false }, 0.22 * s, 2.4 * s, x, 0, z, 'y', 6);
    b.ico({ p, m: 'foliage' }, 2.3 * s, x, 4.3 * s, z, 1);
  };
  big(-36, 13.7, 1.9); big(-22.3, 24.3, 2); big(23.3, 24.3, 1.8);
  const young = (x, z) => {
    b.cyl({ p, m: 'steel', e: false }, 0.06, 2.6, x, 0, z, 'y', 5);
    b.ico({ p, m: 'foliage' }, 1.1, x, 3.1, z);
    b.cyl({ p, m: 'tar', e: false, s: false, a: 'fade' }, 0.8, 0.04, x, 0, z, 'y', 10);
    for (const d of [-0.5, 0.5]) b.cyl({ p, m: 'wood', e: false, s: false }, 0.03, 1.5, x + d, 0, z, 'y', 4);
  };
  [-30, -18, -6, 8, 20, 32, 44, 56].forEach((x, i) => young(x, i % 2 ? 52 : 48.5));
  for (const z of [-19, -10, -1, 8, 17]) young(65, z);
  young(56.5, 41); young(61, 47.5);

  // corner monument sign on the lawn by the entry drive (owner photo 112834): cream face, dark blue frame and posts
  const navy = { p, m: 'navy' };
  const MX = 63.5, MZ = 40.5;
  for (const dx of [-1.35, 1.35]) b.box(navy, 0.16, 1.9, 0.16, MX + dx, 0, MZ);
  b.box(navy, 2.7, 1.38, 0.12, MX, 0.46, MZ);
  for (const sd of [1, -1]) decal(2.5, 1.25, MX, 1.15, MZ + sd * 0.065, sd > 0 ? 0 : Math.PI, 2);
  for (const z of [38.6, 40.2, 41.8, 43.4]) b.cyl(post, 0.04, 1.2, 67.6, 0, z, 'y', 5);   // a short line of fence posts by the road

  // flagpole on the lawn by the west (left) arched entry, a plain flag on it
  const FX = -32.5, FZ2 = 22.5, FH = 9;
  b.cyl({ p, m: 'concrete', e: false }, 0.45, 0.25, FX, 0, FZ2, 'y', 10);
  b.cyl({ p, m: 'wall', e: false }, 0.09, FH, FX, 0, FZ2, 'y', 8, 0.05);
  b.cyl({ p, m: 'wall', e: false }, 0.13, 0.22, FX, FH, FZ2, 'y', 8);   // finial
  for (const sd of [1, -1]) decal(2.3, 1.2, FX - 1.25, FH - 0.75, FZ2 + sd * 0.01, sd > 0 ? 0 : Math.PI, 3);
  for (const [x, z, h] of [[-55, -30, 9], [-57, -22, 11], [-54, -14, 8], [-58, -6, 10], [-55, 2, 9], [-57, 10, 11], [-54, 18, 8]]) b.tree({ p, a: 'drop' }, x, z, h);

  b.contact(p, (bx0 + bx1) / 2, (bz0 + bz1) / 2, bx1 - bx0, bz1 - bz0, 0, 3).contact(p, (px0 + px1) / 2, (bz1 + pz1) / 2, px1 - px0, pz1 - bz1, 0, 2)
    .contact(p, gc, gzc, gw, gl, 0, 3);

  // logos: one mesh with the shared texture, riding on the wall group (its phase, motion and fade); tinted like the walls
  const finish = b.finish.bind(b);
  b.finish = () => {
    const res = finish();
    const host = res.groups.find((g) => g.mat === 'wall' && g.anim === 'grow' && g.lines);
    if (!host || !decals.length) return res;
    const mat = new THREE.MeshStandardMaterial({ map: logoTexture(), roughness: 0.7, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new THREE.Mesh(mergeGeometries(decals, false), mat);
    mesh.onBeforeRender = () => {
      const m = host.mesh.material;
      if (m) { mat.color.copy(m.color); mat.opacity = m.opacity; }
    };
    host.mesh.add(mesh);
    return res;
  };
}
