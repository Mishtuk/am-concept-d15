// Shared site pieces: seeded random, parking bays (stalls, islands, parked cars), light poles.
// Lot rules from docs/research/parking-lots.md: 2.75 x 5.5 m stalls in head-to-head rows, aisles parallel to the
// storefront, curbed islands at every row end and between runs, poles on the islands between head-to-head rows, trees in
// end caps and the perimeter (never under a pole), cars centred nose-in, fuller near the door.

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const STALL = 2.75, DEPTH = 5.5;
const ISLAND = 2.75;   // one stall wide

/** A parking bay along x between end caps at x0 and x1 (island centres), head line at z = zc. rows: 'both' (head to head),
 *  'n' (one row on +z) or 's' (one row on -z). islands: interior island centres. Paint and the stall runs come in phase p;
 *  the curbed islands are part of the lot (phase isl). Returns { slots, islands }: slots [{ x, z, ry, row, run }] where a
 *  car sits centred and nose-in (row -1 / +1, run = stall run index); islands [{ x, z, end }]. */
export function bay(b, p, isl, x0, x1, zc, { rows = 'both', islands = [], ada = 0, adaAt = x0 } = {}) {
  const paint = { p, m: 'stripe' };
  const curb = { p: isl, m: 'concrete', s: false, e: false };
  const sides = rows === 'both' ? [-1, 1] : rows === 'n' ? [1] : [-1];
  const zl = rows === 'n' ? zc : zc - DEPTH, zh = rows === 's' ? zc : zc + DEPTH;
  const stops = [x0, ...islands, x1];
  const slots = [], isles = [];
  stops.forEach((x, i) => {
    isles.push({ x, z: (zl + zh) / 2, end: i === 0 || i === stops.length - 1 });
    b.box(curb, ISLAND - 0.5, 0.15, zh - zl - 0.6, x, 0, (zl + zh) / 2);
  });
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i] + ISLAND / 2, c = stops[i + 1] - ISLAND / 2;
    const n = Math.floor((c - a) / STALL + 1e-6);
    const s0 = (a + c) / 2 - (n * STALL) / 2;
    for (let k = 0; k <= n; k++) b.box(paint, 0.1, 0.01, zh - zl - 0.4, s0 + k * STALL, 0.04, (zl + zh) / 2);   // stall lines
    if (rows === 'both') b.box(paint, n * STALL, 0.01, 0.1, (a + c) / 2, 0.04, zc);   // head line between the rows
    for (let k = 0; k < n; k++) for (const sd of sides) {
      const x = s0 + (k + 0.5) * STALL;
      slots.push({ x, z: zc + sd * 2.65, ry: sd > 0 ? Math.PI : 0, row: sd, run: i });   // nose 0.45 m short of the head
    }
  }
  // accessible stalls: `ada` pairs in the -z row nearest the door (x = adaAt), each pair sharing a hatched access aisle
  const near = slots.filter((s) => s.row === sides[0]).sort((u, v) => Math.abs(u.x - adaAt) - Math.abs(v.x - adaAt));
  for (let j = 0; j < ada; j++) {
    const hatch = near[j * 3 + 1];
    if (!hatch) break;
    hatch.taken = true;
    for (let h = -1; h <= 1; h += 0.5) b.box(paint, 0.08, 0.01, 1.8, hatch.x + h * 0.9, 0.04, zc + sides[0] * 2.75, Math.PI / 4);
  }
  return { slots, islands: isles };
}

/** Park cars in slots: share full by each slot's distance from the door (near 80 %, far 15 %). seed: rng.
 *  door [x, z]; near / far: distances (m) for those shares. Body colours mostly white, dark and grey. */
export function park(b, p, r, slots, door, near = 12, far = 60) {
  const bodies = ['wall', 'wall', 'wall', 'steel', 'steel', 'concrete'];
  for (const s of slots) {
    if (s.taken) continue;
    const d = Math.hypot(s.x - door[0], s.z - door[1]);
    const k = Math.min(1, Math.max(0, (d - near) / (far - near)));
    if (r() > 0.8 - 0.65 * k) continue;
    b.car({ p, a: 'drop' }, s.x, s.z, s.ry, bodies[Math.floor(r() * bodies.length)]);
  }
}

/** Keep the stall at (x, z) free (the care visit's van parks there). */
export function reserve(slots, x, z) {
  const s = slots.find((q) => Math.abs(q.x - x) < 0.2 && Math.abs(q.z - z) < 0.3);
  if (!s) throw new Error(`no stall at ${x}, ${z}`);
  s.taken = true;
}

export function lightPole(b, p, x, z, h = 9) {
  b.cyl({ p, m: 'steel', e: false }, 0.12, h, x, 0, z, 'y', 6);
  b.box({ p, m: 'concrete', e: false }, 0.7, 0.6, 0.7, x, 0, z);
  b.box({ p, m: 'light', e: false, s: false }, 1.4, 0.22, 0.55, x, h, z);
}
