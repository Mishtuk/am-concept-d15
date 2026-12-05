// Procedural geometry kit. Every piece is tagged with the phases it is visible in, a palette material and an
// entry animation; pieces sharing those tags are merged into one mesh so a whole building stays ~50 draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3(1, 1, 1);
const _p = new THREE.Vector3();
const FLAT = new Set(['ground', 'earth', 'asphalt', 'concrete', 'floor']);

function place(geo, x, y, z, ry = 0, rx = 0, rz = 0) {
  geo.deleteAttribute('uv');
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  geo.applyMatrix4(_m.compose(_p, _q, _s));
  return geo;
}

/** Phase range: 0 = existing context (always shown, never highlighted); n = from phase n on; [a,b] = a..b. */
export function range(p) {
  if (Array.isArray(p)) return p;
  if (p === 0) return [0, 7];
  return [p, 7];
}

export class Builder {
  constructor() {
    this.groups = new Map();
    this.colliders = [];
    this.anchors = {};
    this.pads = [];   // baked contact-shadow footprints (drawn into one texture by the stage)
    this.paint = new Map();   // lot markings per phase range: drawn into one mipmapped texture by the stage
    this.paths = {};          // phase 7 care visit: { van: [[x,z],...], man: [[x,z],...] } (the stage moves the 'move' groups)
  }

  push(o, geo) {
    const [a, b] = range(o.p);
    const anim = o.a || 'grow';
    const k = `${a}|${b}|${o.m}|${anim}|${o.v || ''}|${o.e === false ? 0 : 1}|${o.s === false ? 0 : 1}|${o.move || ''}`;
    let g = this.groups.get(k);
    if (!g) {
      g = { from: a, to: b, mat: o.m, anim, view: o.v || null, edges: o.e !== false, shadow: o.s !== false, move: o.move || null, geos: [] };
      this.groups.set(k, g);
    }
    g.geos.push(geo);
  }

  /** Axis-aligned-ish box sitting on y (its base). ry in radians. o.solid registers a walk collider. */
  box(o, w, h, d, x, y, z, ry = 0) {
    if (o.m === 'stripe') return this.mark(o, w, d, x, z, ry);
    this.push(o, place(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, ry));
    if (o.solid) {
      const quarter = Math.abs(Math.round(ry / (Math.PI / 2))) % 2 === 1;
      const hw = (quarter ? d : w) / 2, hd = (quarter ? w : d) / 2;
      const [a, b] = range(o.p);
      this.colliders.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd, from: a, to: b, v: o.v || null });
    }
    return this;
  }

  /** Cylinder. axis 'y': (x,y,z) is the base centre; 'x' / 'z': (x,y,z) is the centre. */
  cyl(o, r, len, x, y, z, axis = 'y', seg = 10, rTop = r) {
    const g = new THREE.CylinderGeometry(rTop, r, len, seg);
    if (axis === 'y') place(g, x, y + len / 2, z);
    else if (axis === 'x') place(g, x, y, z, 0, 0, Math.PI / 2);
    else place(g, x, y, z, 0, Math.PI / 2, 0);
    this.push(o, g);
    return this;
  }

  /** Thin wall between two points on the floor (axis-aligned runs). */
  wall(o, x0, z0, x1, z1, h, t = 0.25, y = 0) {
    const dx = x1 - x0, dz = z1 - z0;
    if (Math.abs(dx) >= Math.abs(dz)) this.box(o, Math.abs(dx) + t, h, t, (x0 + x1) / 2, y, z0);
    else this.box(o, t, h, Math.abs(dz) + t, x0, y, (z0 + z1) / 2);
    return this;
  }

  /** Metal-stud partition: track top and bottom, studs at ~0.6 m centres, optional door gaps [[from,to],...]. */
  studs(o, x0, z0, x1, z1, h, gaps = []) {
    const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
    const len = alongX ? x1 - x0 : z1 - z0;
    const n = Math.max(1, Math.round(Math.abs(len) / 0.6));
    const inGap = (t) => gaps.some(([g0, g1]) => t > Math.min(g0, g1) - 0.05 && t < Math.max(g0, g1) + 0.05);
    const o2 = { ...o, e: false };
    for (let i = 0; i <= n; i++) {
      const t = (alongX ? x0 : z0) + (len * i) / n;
      if (inGap(t)) continue;
      if (alongX) this.box(o2, 0.06, h, 0.1, t, 0, z0);
      else this.box(o2, 0.1, h, 0.06, x0, 0, t);
    }
    this.wall(o2, x0, z0, x1, z1, 0.06, 0.12, h - 0.06);
    // bottom track broken at gaps
    const pts = [alongX ? x0 : z0, ...gaps.flat(), alongX ? x1 : z1].sort((a, b) => a - b);
    for (let i = 0; i < pts.length; i += 2) {
      const a = pts[i], b = pts[i + 1];
      if (b - a < 0.05) continue;
      if (alongX) this.wall(o2, a, z0, b, z0, 0.06, 0.12);
      else this.wall(o2, x0, a, x0, b, 0.06, 0.12);
    }
    return this;
  }

  /** Painted marking w x d centred on (x,z). Paint lives in a filtered texture, not as geometry: 12 cm lines thinner than
   *  a pixel shimmered as the camera moved. */
  mark(o, w, d, x, z, ry = 0) {
    const [a, b] = range(o.p);
    const k = `${a}|${b}|${o.v || ''}`;
    if (!this.paint.has(k)) this.paint.set(k, { from: a, to: b, view: o.v || null, rects: [] });
    this.paint.get(k).rects.push({ x, z, w, d, ry });
    return this;
  }

  /** Contact-shadow footprint w x d centred on (x,z), shown in phase range p; blur in metres. */
  contact(p, x, z, w, d, ry = 0, blur = 2.2) {
    const [a, b] = range(p);
    this.pads.push({ x, z, w, d, ry, blur, from: a, to: b });
    return this;
  }

  /** Simple car block facing ry. */
  car(o, x, z, ry = 0, body = 'wall') {
    const c = Math.cos(ry), s = Math.sin(ry);
    this.contact(o.p, x, z, 2.1, 4.6, ry, 0.7);
    this.box({ ...o, m: body, e: false }, 1.9, 0.8, 4.4, x, 0.25, z, ry);   // no edge lines: dozens of small outlined boxes shimmered in motion
    this.box({ ...o, m: 'glass', e: false }, 1.6, 0.55, 2.2, x - s * 0.25, 1.05, z - c * 0.25, ry);
    return this;
  }

  tree(o, x, z, h = 6) {
    this.cyl({ ...o, m: 'tree', e: false }, 0.15, h * 0.35, x, 0, z, 'y', 6);
    this.cyl({ ...o, m: 'tree', e: false }, h * 0.32, h * 0.7, x, h * 0.3, z, 'y', 7, 0);
    return this;
  }

  /** Phase 7 care visit: a service van (built at the origin, nose +z) and a handyman, each moved along its path by the
   *  stage. van: [[x,z],...] from the lot entrance to a stall near the door; man: from the van's door into the store. */
  careVisit(van, man) {
    const v = { p: [7, 7], a: 'grow', move: 'van' }, w = { p: [7, 7], a: 'grow', move: 'man', e: false };
    this.box({ ...v, m: 'wall' }, 2.0, 2.2, 5.2, 0, 0.3, 0);                       // body (the wordmark goes on its sides)
    this.box({ ...v, m: 'wall', e: false }, 1.9, 0.5, 1.0, 0, 0.3, 3.0);           // low nose
    this.box({ ...v, m: 'glass', e: false }, 1.8, 0.75, 0.08, 0, 1.45, 2.62);      // windshield
    for (const sx of [-1, 1]) {
      this.box({ ...v, m: 'glass', e: false }, 0.06, 0.6, 1.0, sx * 1.0, 1.55, 1.85);   // cab windows
      this.box({ ...v, m: 'accent', e: false }, 0.05, 0.22, 5.0, sx * 1.0, 0.85, 0);    // accent stripe
    }
    this.box({ ...w, m: 'line' }, 0.36, 0.85, 0.24, 0, 0, 0);          // legs
    this.box({ ...w, m: 'steel' }, 0.48, 0.62, 0.3, 0, 0.85, 0);       // work shirt
    this.box({ ...w, m: 'wall' }, 0.22, 0.24, 0.22, 0, 1.5, 0);        // head
    this.cyl({ ...w, m: 'accent' }, 0.17, 0.12, 0, 1.72, 0, 'y', 10, 0.12);   // hard hat
    this.box({ ...w, m: 'accent' }, 0.12, 0.22, 0.42, 0.32, 0.38, 0.05);     // toolbox in the right hand
    this.paths = { van, man };
    return this;
  }

  /** Low-poly ball (icosahedron) centred at (x,y,z): stylized tree crowns. */
  ico(o, r, x, y, z, detail = 0) {
    this.push(o, place(new THREE.IcosahedronGeometry(r, detail), x, y, z));
    return this;
  }

  /** Rooftop unit with curb and fan. */
  rtu(o, x, y, z, ry = 0) {
    this.box(o, 2.4, 0.3, 1.6, x, y, z, ry);
    this.box(o, 2.2, 1.2, 1.4, x, y + 0.3, z, ry);
    this.cyl({ ...o, e: false }, 0.45, 0.12, x + Math.cos(ry) * 0.5, y + 1.5, z - Math.sin(ry) * 0.5, 'y', 12);
    return this;
  }

  anchor(id, x, y, z) {
    this.anchors[id] = new THREE.Vector3(x, y, z);
    return this;
  }

  /** Merge into meshes + edge lines. Returns { groups:[{mesh,lines,from,to,mat,anim,view}], colliders, anchors, pads }. */
  finish() {
    const out = [];
    for (const g of this.groups.values()) {
      const geo = mergeGeometries(g.geos, false);
      g.geos.forEach((x) => x.dispose());
      geo.computeBoundingSphere();
      // flat ground pieces never go see-through while they build: a see-through slab under the edge lines changed how every
      // line over it looked the moment it turned solid (a visible jump); they spread out from their middle instead
      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      if (FLAT.has(g.mat) && bb.max.y - bb.min.y <= 0.2 && g.anim !== 'drop' && !g.move)
        Object.assign(g, { anim: 'spread', mid: [(bb.min.x + bb.max.x) / 2, (bb.min.z + bb.max.z) / 2] });
      const mesh = new THREE.Mesh(geo);
      mesh.castShadow = g.shadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = true;
      let lines = null;
      if (g.edges) {
        lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25));
        mesh.add(lines);
      }
      out.push({ mesh, lines, from: g.from, to: g.to, mat: g.mat, anim: g.anim, view: g.view, mid: g.mid, move: g.move });
    }
    for (const p of this.paint.values()) {   // one plane per phase range, just above the asphalt; the stage bakes p.rects
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const r of p.rects) { const e = Math.max(r.w, r.d) / 2; x0 = Math.min(x0, r.x - e); x1 = Math.max(x1, r.x + e); z0 = Math.min(z0, r.z - e); z1 = Math.max(z1, r.z + e); }
      x0 -= 1; x1 += 1; z0 -= 1; z1 += 1;
      const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0.053, (z0 + z1) / 2);
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo);
      mesh.receiveShadow = true;
      out.push({ mesh, lines: null, from: p.from, to: p.to, mat: 'stripe', anim: 'fade', view: p.view, paint: { rects: p.rects, bounds: [x0, x1, z0, z1] } });
    }
    return { groups: out, colliders: this.colliders, anchors: this.anchors, pads: this.pads, paths: this.paths };
  }
}
