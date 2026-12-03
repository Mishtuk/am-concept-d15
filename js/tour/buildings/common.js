// Shared site pieces: seeded random, lot striping, parked cars, light poles.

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

const STALL = 2.7;
const skip = (x, gap) => gap && x > gap[0] - 1 && x < gap[1] + 1;

/** Double-loaded parking rows. bands: [[z0,z1],...] each split into two rows of stalls. */
export function lotStripes(b, p, [x0, x1], bands, gap) {
  const o = { p, m: 'stripe', e: false, s: false, a: 'fade' };
  for (const [z0, z1] of bands) {
    const mid = (z0 + z1) / 2, half = (z1 - z0) / 2;
    for (let x = x0; x <= x1 + 0.01; x += STALL) {
      if (skip(x, gap)) continue;
      b.box(o, 0.12, 0.012, half * 2 - 0.4, x, 0.04, mid);
    }
    b.box(o, x1 - x0, 0.012, 0.12, (x0 + x1) / 2, 0.04, mid);
  }
}

export function lotCars(b, p, r, [x0, x1], bands, gap, n) {
  const taken = new Set();
  let tries = 0;
  while (n > 0 && tries++ < 500) {
    const bi = Math.floor(r() * bands.length);
    const [z0, z1] = bands[bi];
    const side = r() < 0.5 ? 0 : 1;
    const slots = Math.floor((x1 - x0) / STALL);
    const si = Math.floor(r() * slots);
    const x = x0 + STALL * (si + 0.5);
    if (skip(x, gap)) continue;
    const key = `${bi}-${side}-${si}`;
    if (taken.has(key)) continue;
    taken.add(key);
    const mid = (z0 + z1) / 2, q = (z1 - z0) / 4;
    const z = side ? mid + q : mid - q;
    b.car({ p, a: 'drop' }, x, z, side ? 0 : Math.PI);
    n--;
  }
}

export function lightPole(b, p, x, z, h = 9) {
  b.cyl({ p, m: 'steel', e: false }, 0.12, h, x, 0, z, 'y', 6);
  b.box({ p, m: 'concrete', e: false }, 0.7, 0.6, 0.7, x, 0, z);
  b.box({ p, m: 'light', e: false, s: false }, 1.4, 0.22, 0.55, x, h, z);
}
