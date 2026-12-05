// Renderer, scene, lights, camera, orbit + walk controls and the phase build-up animation.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Builder } from './kit.js';
import * as anchor from './buildings/anchor.js';
import * as inline from './buildings/inline.js';
import * as pad from './buildings/pad.js';
import * as hq from './buildings/hq.js';
import { easeInOut, shownIn, enterDelay, stepToward, pose, stagger, glowAt, ENTER, GLOW_PEAK, GLOW_RISE, GLOW_DUR, RETURN_WAIT, RETURN_DUR, lerpAngle,
  groupT, groupHL, cameraAt, camPos, lightAt, smooth, rank } from './transition.js';

export const BUILDINGS = { A: anchor, B: inline, C: pad, D: hq };

const EYE = 1.65;
// How strongly pieces new in the current phase are tinted toward the accent (big surfaces stay subtle).
const HL = { ground: 0, accent: 0, wall: 0.2, floor: 0.12, roof: 0.14, concrete: 0.18, asphalt: 0.1, earth: 0, stripe: 0.3, tree: 0.2, foliage: 0.2, steel: 0.72, line: 0.7, duct: 0.6, glass: 0.4, light: 0.5 };
const RADIUS = 0.3;
// Camera framing knobs: phone (aspect < 0.9) and a stage with a page panel over its left side.
const NARROW = { turn: 0.45, drop: 0.12, dist: 0.95, fitTilt: 0.15 };   // fitTilt: art review r1-2 S1, camera higher on a phone so the first screen shows roof and lot, not sky
const SHIFT_DIST = 1.24;
const WIDE = 1.6, WIDE_MAX = 1.4;   // the views are framed for about 1.6:1; below that the camera backs off by 1.6 / aspect, at most 1.4x
const PAD = 8;   // metres of contact-shadow texture around a building's bounds
// refine-2 8.5: physically based materials (one look for every building), a soft room environment, a low warm sun.
// Owner 2026-12-04 ("keep the lighting consistent and clean looking, even when it's fast and slow"): this one rig lights
// every building and every phase, on the tour and the Home hero alike; only the theme changes its intensities.
const SURF = { glass: { roughness: 0.15, metalness: 0.1 }, steel: { roughness: 0.45, metalness: 0.6 } };
const SURF_DEFAULT = { roughness: 0.85, metalness: 0 };
// Faces always sit a hair behind their own edge lines (no edge z-fighting while the camera moves).
const OFFSET = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
// Draw order, fixed so it never depends on camera distance (a re-sort as the camera moved swapped overlapping pieces):
// opaque pass, then lot paint, contact shadows, edge lines, drawing lines, pieces fading out, pieces fading in, rings.
const ORDER = { paint: 0.9, contact: 1, lines: 1.1, ghost: 1.2, out: 2, in: 3, ring: 5 };
// A fading piece writes its depth in a colourless pre-pass right before its own colour pass: it hides its own back
// pieces at every opacity, and everything drawn before it (lines, other fading pieces) shows through by its opacity.
// (Was: depth on only past half opacity, a one-frame pop of everything behind the piece.)
const PREPASS = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, ...OFFSET });
const SUN_EL = (32 * Math.PI) / 180, SUN_AZ = (225 * Math.PI) / 180;   // compass azimuth, north = -z: low from the front-left
const SUN_DIR = [Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL), -Math.cos(SUN_AZ) * Math.cos(SUN_EL)];
const SUN_DAY = 0xfff4e5, SUN_DUSK = 0xc9d6ea;
const SLOW_MS = 20, SLOW_FRAMES = 60;   // budget: steady frames slower than this drop to shadow map 1024 and pixel ratio 1
const smallScreen = () => (window.innerWidth || 1280) < 820;

// Baked contact shadow: one blurred alpha texture per phase range of footprints (a layer), so each layer fades in with its
// own walls instead of the whole set swapping at once. Baked on first use and kept.
function bakeContact([x0, x1, z0, z1], pads) {
  x0 -= PAD; x1 += PAD; z0 -= PAD; z1 += PAD;
  const k = Math.min(6, 1024 / Math.max(x1 - x0, z1 - z0));
  const c = document.createElement('canvas');
  c.width = Math.ceil((x1 - x0) * k); c.height = Math.ceil((z1 - z0) * k);
  const g = c.getContext('2d');
  const off = c.width + 64;   // draw the shape off canvas, keep only its blurred shadow (works without ctx.filter)
  g.shadowOffsetX = off;
  g.shadowColor = '#000';
  for (const p of pads) {
    g.shadowBlur = p.blur * k;
    g.setTransform(1, 0, 0, 1, -off, 0);
    g.translate((p.x - x0) * k, (p.z - z0) * k);
    g.rotate(-p.ry);
    g.fillRect((-p.w * k) / 2, (-p.d * k) / 2, p.w * k, p.d * k);
  }
  return new THREE.CanvasTexture(c);
}

// Lot markings: white rectangles on black (an alpha map), mipmapped and anisotropic so thin lines stay steady in motion.
function bakePaint({ rects, bounds: [x0, x1, z0, z1] }, aniso) {
  const k = Math.min(16, 4096 / Math.max(x1 - x0, z1 - z0));
  const c = document.createElement('canvas');
  c.width = Math.ceil((x1 - x0) * k); c.height = Math.ceil((z1 - z0) * k);
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff';
  for (const r of rects) {
    g.setTransform(k, 0, 0, k, (r.x - x0) * k, (r.z - z0) * k);
    g.rotate(-r.ry);
    g.fillRect(-r.w / 2, -r.d / 2, r.w, r.d);
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = aniso;
  return t;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Shadow-pass material whose coverage follows the piece's opacity (hashed alpha, stable per surface point): a half-faded
// piece casts a half-dense shadow, so shadows never pop in or out at full strength while pieces fade.
function shadowDepth() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaHash: true });
  m.onBeforeCompile = (sh) => {   // three declares `opacity` only for basic packing; shadow maps use RGBA packing
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', 'uniform float opacity;\n#include <common>')
      .replace('#include <alphahash_fragment>', 'diffuseColor.a = opacity;\n#include <alphahash_fragment>');
  };
  return m;
}

// Inverse of three's Neutral tone mapping (exposure 1), so an emissive surface renders exactly as a CSS colour: the hero's
// "paper" matches the page behind the blueprint drawing. Fixed-point iteration converges in a few steps for these tones.
function neutral([r, g, b]) {
  const x = Math.min(r, g, b), off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  let c = [r - off, g - off, b - off];
  const peak = Math.max(...c), S = 0.76;
  if (peak < S) return c;
  const d = 1 - S, np = 1 - (d * d) / (peak + d - S);
  c = c.map((v) => (v * np) / peak);
  const k = 1 - 1 / (0.15 * (peak - np) + 1);
  return c.map((v) => v + (np - v) * k);
}
function unToneMap(col) {
  const t = [col.r, col.g, col.b];
  let c = [...t];
  for (let i = 0; i < 40; i++) { const o = neutral(c); c = c.map((v, j) => Math.max(0, v + (t[j] - o[j]))); }
  return new THREE.Color(c[0], c[1], c[2]);
}
const PROG_GHOST = { day: 0.12, draw: 0.9 };
// Phase 7 care visit (owner 2026-12-05: "a little guy in a truck ... a little handyman that will come and fix the store,
// just walking in"). Hero: driven by phi (van 6.3-6.7, walk 6.7-6.97, so scrolling back reverses it); tour: plays once.
const CARE_DUR = 7;   // s on the tour
const careHero = (phi) => ({ van: smooth((phi - 6.3) / 0.4), man: clamp((phi - 6.7) / 0.27, 0, 1), vanIn: smooth((phi - 6.24) / 0.1), manIn: smooth((phi - 6.66) / 0.05) });
const careTour = (k) => ({ van: smooth(k / 0.55), man: clamp((k - 0.62) / 0.38, 0, 1), vanIn: 1, manIn: smooth((k - 0.6) / 0.03) });

// The NMBOC wordmark for the van's sides: the site's own SVG drawn once into a canvas (blue on a light van, white on dark).
function wordmark(dark, done) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 562;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => { c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); t.needsUpdate = true; done(); };
  img.src = `/am-concept-d15/media/brand/nmboc-wordmark-${dark ? 'white' : 'blue'}.svg`;
  return t;
}   // hero: line strength of the finished-store drawing (drawing -> ghost)

export class Stage {
  constructor(canvas, { reduced = false, compact = false, shift, onFrame, onFail, antialias = true } = {}) {
    this.canvas = canvas;
    this.shift = shift;   // () => share of the width to move the model right (a page panel covers the left)
    this.reduced = reduced;
    this.compact = compact;
    this.onFrame = onFrame || (() => {});
    this.phase = 1;
    this.mode = 'orbit';
    this.cache = new Map();
    this.cur = null;
    this.leaving = new Set();   // buildings sinking out after a swap
    this.litK = this.litTarget = 0;
    this.draw = 0;              // Home hero: share of the flat drawing light (contact shadows fade with it)
    this.onSettle = null;       // called once when a transition has finished
    this.settleFns = [];        // whenSettled() callbacks (the page's phase label)
    this.insetTop = 0;          // px of the stage covered at the top (the phase band): the framing moves down by half
    this.ret = null; this.retT = 0;   // ease back to the framing a few seconds after the viewer lets go
    this.dirty = true;
    this.shadowDirty = true;
    this.active = false;
    this.paused = false;
    this.keys = new Set();
    this.pad = new Set();
    this.look = { yaw: 0, pitch: -0.04 };

    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 820 ? 1.5 : 2));   // DESIGN 6: low pixel ratio on phones
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.shadowMap.autoUpdate = false;
    this.slow = { n: 0, sum: 0, done: false };
    this.onLost = (e) => { e.preventDefault(); onFail && onFail(); };
    canvas.addEventListener('webglcontextlost', this.onLost);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xffffff, 200, 600);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.3, 1600);
    try {   // soft reflections from a neutral studio room (self-hosted addon); without it the lights alone still work
      const pm = new THREE.PMREMGenerator(r);
      const room = new RoomEnvironment();
      this.envTex = pm.fromScene(room, 0.04).texture;
      room.dispose();
      pm.dispose();
      this.scene.environment = this.envTex;
      this.scene.environmentIntensity = 0.35;
    } catch (err) { console.warn('[tour] no environment map:', err); }

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 2.1);
    this.sun = new THREE.DirectionalLight(SUN_DAY, 2.6);
    const sm = smallScreen() ? 1024 : 2048;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(sm, sm);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.amb = new THREE.AmbientLight(0xffffff, 0.35);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.amb);

    this.groundMat = new THREE.MeshStandardMaterial({ ...SURF_DEFAULT, ...OFFSET });   // same offset as the pieces on it
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.contactGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

    const c = (this.controls = new OrbitControls(this.camera, canvas));
    c.enableDamping = !reduced;
    c.dampingFactor = 0.08;
    c.minPolarAngle = 0.12;
    c.maxPolarAngle = 1.36;
    c.screenSpacePanning = false;
    c.enablePan = !compact;
    c.rotateSpeed = 0.7;
    c.zoomSpeed = 0.8;
    c.addEventListener('change', () => { this.clampTarget(); this.dirty = true; this.kick(); });
    c.addEventListener('start', () => { this.tween = null; this.cancelReturn(); c.autoRotate = false; this.kick(); });
    // A drag glides back to the framing; a wheel/pinch zoom keeps the viewer's zoom and only resumes rotation.
    canvas.addEventListener('pointerdown', () => { this.dragged = true; });
    c.addEventListener('end', () => {
      if (this.dragged) { this.dragged = false; this.scheduleReturn(); return; }
      this.cancelReturn();
      if (!this.reduced) this.retT = setTimeout(() => { this.retT = 0; this.setAutoRotate(this.autoRotate); }, RETURN_WAIT);
    });

    this.bindWalk();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
    this.clock = new THREE.Clock();
    this.tick = this.tick.bind(this);
  }

  // ---------- building and phase ----------
  load(id) {
    if (!this.cache.has(id)) {
      const mod = BUILDINGS[id];
      const b = new Builder();
      mod.build(b);
      const res = b.finish();
      const root = new THREE.Group();
      root.rotation.y = mod.config.yaw || 0;   // HQ: yawed off the world axes (no real orientation)
      res.groups.forEach((g, i) => { g.order = (rank(g.mat) * 100 + i) / 1e4; });   // within a pass: build rank, then build order
      for (const g of res.groups) {
        g.material = new THREE.MeshStandardMaterial({ ...(SURF[g.mat] || SURF_DEFAULT), ...OFFSET });
        g.mesh.material = g.material;
        if (g.paint) {   // always blended, never writes depth, drawn just over the asphalt
          Object.assign(g.material, { alphaMap: bakePaint(g.paint, this.renderer.capabilities.getMaxAnisotropy()), transparent: true, depthWrite: false, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
          g.mesh.renderOrder = ORDER.paint;
        } else {
          g.pre = new THREE.Mesh(g.mesh.geometry, PREPASS);
          g.pre.visible = false;
          g.mesh.add(g.pre);
        }
        // edges write depth, so a fading piece drawn after them covers only the edges behind it (and by its opacity), never
        // one in front of it (that covering lifted the moment the piece turned opaque: a visible jump)
        if (g.lines) { g.lines.material = new THREE.LineBasicMaterial({ transparent: true }); g.lines.renderOrder = ORDER.lines; }
        if (g.mesh.castShadow) g.mesh.customDepthMaterial = shadowDepth();   // a fading piece casts a fading shadow
        g.t = 0; g.target = 0; g.hl = 0; g.hlTarget = 0; g.delay = 0; g.dir = 1;
        g.mesh.visible = false;
        root.add(g.mesh);
      }
      const layers = new Map();
      for (const p of res.pads) { const k = `${p.from}-${p.to}`; if (!layers.has(k)) layers.set(k, { from: p.from, to: p.to, pads: [] }); layers.get(k).pads.push(p); }
      const [x0, x1, z0, z1] = mod.config.bounds;
      const contact = [...layers.values()].map((l) => {   // in the building's own frame (the root carries the yaw)
        const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        const mesh = new THREE.Mesh(this.contactGeo, mat);
        mesh.position.set((x0 + x1) / 2, 0.07, (z0 + z1) / 2);
        mesh.scale.set(x1 - x0 + 2 * PAD, 1, z1 - z0 + 2 * PAD);
        mesh.renderOrder = ORDER.contact;
        mesh.visible = false;
        root.add(mesh);
        return { ...l, mesh, mat, k: 0, target: 0, delay: 0 };
      });
      const curves = {};
      for (const [k, pts] of Object.entries(res.paths || {})) curves[k] = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
      const van = res.groups.find((g) => g.move === 'van' && g.mat === 'wall' && g.lines);
      if (van) {   // wordmark on both sides, a child of the body so it moves and grows with it
        van.logo = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
        const geo = new THREE.PlaneGeometry(2.4, 2.4 * 562 / 1024);
        for (const sx of [-1, 1]) {
          const m = new THREE.Mesh(geo, van.logo);
          m.position.set(sx * 1.012, 1.62, -0.55);
          m.rotation.y = sx * Math.PI / 2;
          m.renderOrder = ORDER.in + 0.5;
          van.mesh.add(m);
        }
      }
      this.cache.set(id, { id, config: mod.config, root, contact, curves, careK: 0, ...res });
    }
    return this.cache.get(id);
  }

  /** Swap buildings: the old one sinks out while the camera eases over and the new one rises in (instant when reduced). */
  setBuilding(id, phase = this.phase, instant = false) {
    instant = instant || this.reduced || !this.cur;
    const old = this.cur;
    this.cur = this.load(id);
    this.leaving.delete(this.cur);
    if (old && old !== this.cur) {
      if (instant) this.drop(old);
      else {
        this.leaving.add(old);
        for (const g of old.groups) { g.target = 0; g.hlTarget = 0; g.delay = 0; if (g.t === 1) g.dir = -1; }
        for (const l of old.contact) { l.target = 0; l.delay = 0; }
      }
    }
    for (const o of [...this.leaving]) if (instant) this.drop(o);
    if (!this.cur.root.parent) this.scene.add(this.cur.root);
    const cf = this.cur.config;
    // one sun direction for every building; while the old one sinks out, the shadow frame covers both (no shadow vanishes)
    this.frameSun(Math.max(cf.shadow.r, ...[...this.leaving].map((o) => o.config.shadow.r)));
    this.fogTo = [cf.maxD * 1.1, cf.maxD * 3.2];   // eased in tick: an instant fog jump changed the whole frame's exposure
    if (instant) { this.scene.fog.near = this.fogTo[0]; this.scene.fog.far = this.fogTo[1]; this.fogTo = null; }
    this.controls.minDistance = cf.minD;
    this.controls.maxDistance = cf.maxD;
    this.phase = phase;
    this.applyPalette(this.palette);
    this.updateTargets(instant, true);
    if (this.mode === 'walk') this.enterWalk(instant);
    else this.resetView(instant);
    if (this.tween) this.tween.dur = 0.8;
    this.kick();
  }

  frameSun(r) {
    const cf = this.cur.config, s = this.sun, sd = r * 2;
    s.position.set(cf.shadow.cx + SUN_DIR[0] * sd, SUN_DIR[1] * sd, cf.shadow.cz + SUN_DIR[2] * sd);
    s.target.position.set(cf.shadow.cx, 0, cf.shadow.cz);
    const sc = s.shadow.camera;
    sc.left = sc.bottom = -r;
    sc.right = sc.top = r;
    sc.near = 1;
    sc.far = r * 5;
    sc.updateProjectionMatrix();
    this.shadowDirty = true;
  }

  /** Take a building that has finished leaving (or is cut short) out of the scene, all pieces hidden. */
  drop(b) {
    this.leaving.delete(b);
    for (const g of b.groups) { g.t = g.target = g.hl = g.hlTarget = 0; g.delay = 0; g.dir = 1; g.glowArm = false; g.glowS = null; this.applyGroup(g); }
    for (const l of b.contact) { l.k = l.target = 0; l.delay = 0; }
    this.applyContact();
    this.scene.remove(b.root);
  }

  setPhase(n, instant = false) {
    this.phase = n;
    this.updateTargets(instant || this.reduced);
    this.kick();
  }

  /** True while pieces or the camera are still moving. */
  busy() { return !!(this.anim || this.tween); }

  bakeLayer(b, l) {
    if (l.mat.map) return;
    l.mat.map = bakeContact(b.config.bounds, l.pads);
    l.mat.needsUpdate = true;
  }

  applyContact() {
    const k = (this.palette && this.palette.dark ? 0.62 : 0.34) * (1 - this.draw);
    for (const b of this.cache.values()) for (const l of b.contact) {
      const o = k * easeInOut(l.k);
      l.mat.opacity = o;
      l.mesh.visible = !this.lineArt && !!l.mat.map && o > 0.002;
    }
  }

  visibleFor(g) {
    return shownIn(g, this.phase, this.mode);
  }

  // Phase change: pieces new to this phase rise in, a group (ground, steel, walls, roof, glass, fixtures) at a time;
  // pieces gone in this phase sink out at once. Any jump is one combined transition. Interrupted pieces carry on
  // from where they are, so rapid clicks never stack, and the settled state equals the instant one.
  updateTargets(instant, swap = false) {
    if (!this.cur) return;
    // W6 review 1: stagger by the ranks that actually change, so the build reads step by step with no empty pauses
    const order = stagger(this.cur.groups.filter((g) => g.t === 0 && this.visibleFor(g)));
    const glow = !instant && !swap && !this.reduced;   // reduced motion: instant swap, no highlight
    for (const g of this.cur.groups) {
      const tgt = this.visibleFor(g) ? 1 : 0;
      const hl = this.phase <= 5 && g.from === this.phase && g.from > 0 ? 1 : 0;
      if (tgt !== g.target || g.t !== tgt) {
        if (g.t === 0 || g.t === 1) g.dir = tgt ? 1 : -1;   // direction is fixed only from rest: reversals stay smooth
        g.delay = tgt && g.t === 0 ? enterDelay(g.mat, swap, order) : 0;
        g.glowArm = glow && tgt === 1 && g.t < 1 && g.from > 0;   // glows once it has landed
        if (!tgt) g.glowS = null;
      }
      if (instant || this.reduced) { g.glowArm = false; g.glowS = null; }
      g.target = tgt;
      g.hlTarget = hl;
      if (instant) { g.t = tgt; g.hl = hl; g.delay = 0; }
      this.applyGroup(g);
    }
    for (const l of this.cur.contact) {   // contact shadows fade in with their walls and out with them
      const tgt = l.from <= this.phase && this.phase <= l.to ? 1 : 0;
      if (tgt) this.bakeLayer(this.cur, l);
      if (tgt !== l.target) l.delay = tgt && l.k === 0 ? enterDelay('wall', swap, order) : 0;
      l.target = tgt;
      if (instant) { l.k = tgt; l.delay = 0; }
    }
    this.litTarget = this.phase >= 6 ? 1 : 0;
    if (instant) this.litK = this.litTarget;
    if (this.cur.curves.van && (instant || this.reduced)) { this.cur.careK = this.phase === 7 ? 1 : 0; this.placeCare(this.cur, careTour(this.cur.careK)); }
    this.applyContact();
    this.applyLit();
    this.anim = !instant || this.leaving.size > 0 || (this.phase === 7 && this.cur.careK < 1);
    this.dirty = this.shadowDirty = true;
  }

  /** Van and handyman along their paths. c: { van, man } path shares 0..1, vanIn / manIn: how far each has appeared. */
  placeCare(b, c) {
    for (const g of b.groups) {
      if (!g.move) continue;
      const curve = b.curves[g.move], u = easeInOut(c[g.move]);
      const p = curve.getPointAt(u), d = curve.getTangentAt(Math.min(u, 0.999));
      g.mesh.position.x = p.x; g.mesh.position.z = p.z;
      g.mesh.rotation.y = Math.atan2(d.x, d.z);
      const appear = g.move === 'van' ? c.vanIn : c.manIn;
      const ps = pose(g.anim, g.t, g.dir);
      g.mesh.scale.y = Math.max(0.03, (g.t < 0.999 ? ps.scaleY : 1) * appear);
      g.mesh.visible = g.t > 0.002 && appear > 0.002;
      if (g.logo) g.logo.opacity = ps.opacity * appear;
    }
    this.dirty = this.shadowDirty = true;
  }

  applyGroup(g) {
    const t = g.t;
    const ps = pose(g.anim, t, g.dir);
    const k = ps.opacity;
    g.mesh.visible = t > 0.002;
    const mid = t < 0.999 && k < 1;   // a spreading piece stays opaque
    g.material.opacity = k;
    if (g.pre) {
      if (g.material.transparent !== mid) { g.material.transparent = mid; g.material.needsUpdate = true; }
      if (g.mesh.customDepthMaterial) g.mesh.customDepthMaterial.opacity = k;
      // A fading piece: depth from its pre-pass only. Pieces on their way out draw before pieces coming in, so a nearly
      // invisible roof coming in never blanks out what is still fading out below it.
      const out = mid && (this.prog ? g.dir < 0 : g.target < g.t);
      g.material.depthWrite = !mid;
      g.pre.visible = mid;
      g.mesh.renderOrder = (out ? ORDER.out : ORDER.in) + g.order;
      g.pre.renderOrder = g.mesh.renderOrder - 5e-5;
    }
    const gk = this.glowK(g);   // 0..1 share of the new-piece highlight
    if (g.lines && !this.lineArt) {   // --tour-line edges: drawn-model look; a landing group's edges take the accent briefly
      g.lines.material.opacity = Math.max((this.palette && this.palette.dark ? 0.4 : 0.5), 0.8 * gk) * k;
      if (this.palette) g.lines.material.color.copy(this.palette.line).lerp(this.palette.accent, gk);
    }
    g.mesh.scale.y = mid ? ps.scaleY : 1;
    g.mesh.position.y = mid ? ps.y : 0;
    if (g.mid) {   // spread about its own middle
      const s = ps.spread;
      g.mesh.scale.x = g.mesh.scale.z = s;
      g.mesh.position.x = g.mid[0] * (1 - s); g.mesh.position.z = g.mid[1] * (1 - s);
    }
    if (this.palette) {
      const base = this.palette[g.mat] || this.palette.wall;
      g.material.color.copy(base).lerp(this.palette.accent, (HL[g.mat] ?? 0.42) * g.hl);
      // a landed group's highlight is a soft colour tint (mid blue in daylight, the accent in the dark theme), never added
      // light, so the scene's exposure holds while pieces land (owner 2026-12-04)
      if (gk > 0) g.material.color.lerp(this.palette.dark ? this.palette.accent : this.palette.glow, 0.3 * gk);
      this.applyEmissive(g);
    }
  }

  glowK(g) {
    if (g.glowS == null || !this.palette) return 0;
    const peak = this.palette.dark ? GLOW_PEAK.dark : GLOW_PEAK.light;
    return glowAt(g.glowS, peak) / peak;
  }

  // Emissive = the only accent light: a soft interior glow from opening day (light rows, storefront glass) and, in the dark
  // theme, windows in the accent. Small surfaces at low strength, the same on the tour and the hero, so the exposure holds.
  applyEmissive(g) {
    const p = this.palette;
    const m = g.material;
    const lit = easeInOut(this.litK);
    let r = 0, gg = 0, bb = 0;
    const add = (c, i) => { r += c.r * i; gg += c.g * i; bb += c.b * i; };
    if (g.mat === 'light') add(p.warm, 0.9 * lit);
    if (g.mat === 'glass' && p.dark) add(p.accent, 0.35);
    if (g.mat === 'glass' && g.from === 5) add(p.warm, 0.25 * lit);   // storefront lit from inside
    m.emissive.setRGB(r, gg, bb);
    m.emissiveIntensity = 1;
  }

  stepAnim(dt) {
    if (!this.anim || !this.cur) return false;
    let busy = false;
    const step = (g) => {
      if (g.glowS != null) {   // the landed group's accent glow: one rise, one ease-out
        g.glowS += dt;
        if (g.glowS >= GLOW_RISE + GLOW_DUR) g.glowS = null;
        this.applyGroup(g);
        busy = true;
      }
      if (g.t === g.target && g.hl === g.hlTarget) return;
      busy = true;
      if (g.delay > 0) { g.delay -= dt; return; }
      g.t = stepToward(g.t, g.target, dt);
      if (g.t === 1 && g.glowArm) { g.glowArm = false; g.glowS = 0; }
      g.hl = g.hlTarget > g.hl ? Math.min(g.hlTarget, g.hl + dt / ENTER) : Math.max(g.hlTarget, g.hl - dt / ENTER);   // slow tint, never a flash
      this.applyGroup(g);
    };
    const fade = (b) => {   // contact-shadow layers, at the walls' pace
      for (const l of b.contact) {
        if (l.k === l.target) continue;
        busy = true;
        if (l.delay > 0) { l.delay -= dt; continue; }
        l.k = stepToward(l.k, l.target, dt);
        this.applyContact();
      }
    };
    this.cur.groups.forEach(step);
    fade(this.cur);
    for (const b of [...this.leaving]) {
      const was = busy;
      busy = false;
      b.groups.forEach(step);
      fade(b);
      if (!busy) { this.drop(b); if (!this.leaving.size) this.frameSun(this.cur.config.shadow.r); }
      busy = busy || was;
    }
    const cb = this.cur;
    if (cb.curves.van) {   // the care visit plays once while phase 7 shows; it rewinds only once the van has faded out
      const on = this.phase === 7, van = cb.groups.find((g) => g.move === 'van');
      const k = on ? (this.reduced ? 1 : Math.min(1, cb.careK + dt / CARE_DUR)) : van.t > 0 ? cb.careK : 0;
      if (k !== cb.careK || busy) { cb.careK = k; this.placeCare(cb, careTour(k)); }
      if (on && k < 1) busy = true;
    }
    if (this.litK !== this.litTarget) {
      this.litK = this.litTarget > this.litK ? Math.min(1, this.litK + dt / ENTER) : Math.max(0, this.litK - dt / ENTER);
      this.applyLit();
      busy = true;
    }
    if (!busy) this.anim = false;
    return busy;
  }

  // ---------- build-as-you-scroll (Home hero, hero-r3): one number drives the pieces, the camera and the light ----------
  /** Page-driven mode on the Anchor store: no orbit, no timed transitions. k scales the camera distances. */
  enableProgress({ k = 1 } = {}) {
    if (this.prog) return;
    if (!this.cur || this.cur.id !== 'A') this.setBuilding('A', 6, true);
    this.prog = { k, phi: 0, last: null };
    this.anim = false; this.tween = null;
    this.cancelReturn();
    this.setAutoRotate(false);
    this.controls.enabled = false;
    const cur = this.cur;
    for (const g of cur.groups) {
      g.glowArm = false; g.glowS = null; g.delay = 0;
      if (g.lines && g.from > 0 && shownIn(g, 6, 'orbit')) {   // the finished store as a drawing: each group's own edges, a second material
        g.ghost = new THREE.LineSegments(g.lines.geometry, new THREE.LineBasicMaterial({ transparent: true }));   // writes depth, as the edges do
        g.ghost.renderOrder = ORDER.ghost;
        cur.root.add(g.ghost);
      }
    }
    this.grid = new THREE.GridHelper(240, 48);   // 5 m drawing grid
    this.grid.material.vertexColors = false;
    this.grid.material.transparent = true;
    this.grid.material.depthWrite = false;
    this.grid.position.set(0, 0.03, -10);
    this.scene.add(this.grid);
    this.rings = [];   // phase 7: steady accent rings on what we look after (no pulse, no blink)
    const ringGeo = new THREE.RingGeometry(1.45, 1.95, 48);
    this.ringMat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    // one ring per phase-7 care hotspot anchor; the Home hero's buttons sit on ringAt. The roof ring moves in from the
    // roof's left end (the tour's anchor) so the phase card on the left never hides it.
    this.ringAt = {};
    for (const id of ['rtu', 'roof', 'lighting', 'plumbing', 'storefront']) {
      const a = id === 'roof' ? new THREE.Vector3(-8, 8.2, -28) : cur.anchors[id];
      if (!a) continue;
      this.ringAt[id] = a;
      const m = new THREE.Mesh(ringGeo, this.ringMat);
      m.position.copy(a);
      m.renderOrder = ORDER.ring;
      m.visible = false;
      this.scene.add(m);
      this.rings.push(m);
    }
    this.applyPalette(this.palette);
  }

  /** phi 0..7, already damped by the page: pieces, camera, light accents and contact shadows all follow this one value. */
  setProgress(phi, { cam = true } = {}) {
    const P = this.prog, pal = this.palette;
    if (!P || !this.cur || !pal) return;
    const key = `${phi.toFixed(4)}|${cam}`;
    if (key === P.last) return;
    P.last = key; P.phi = phi;
    const L = lightAt(phi), draw = L.draw;
    this.litK = L.lit;
    this.draw = draw;
    this.phase = clamp(Math.floor(phi + 0.3), 1, 7);
    for (const l of this.cur.contact) {   // each contact layer fades with its own walls
      l.k = l.target = groupT({ from: l.from, to: l.to, mat: 'wall' }, phi);
      if (l.k > 0) this.bakeLayer(this.cur, l);
    }
    const gb = PROG_GHOST.day + (PROG_GHOST.draw - PROG_GHOST.day) * (1 - smooth((phi - 0.2) / 0.8));
    const base = pal.dark ? 0.4 : 0.5;
    const care = careHero(phi);
    for (const g of this.cur.groups) {
      const t = g.move ? (g.move === 'van' ? care.vanIn : care.manIn) : groupT(g, phi);
      g.t = g.target = t;
      g.dir = g.to < 7 && phi > g.to + 0.45 ? -1 : 1;
      g.hl = g.hlTarget = groupHL(g, phi);
      this.applyGroup(g);
      if (draw > 0) {   // drawing: every surface is the paper (exact page colour), edges stronger, light flat
        g.material.color.multiplyScalar(1 - draw);
        g.material.emissive.lerp(this.paperIn, draw);
        if (g.lines) g.lines.material.opacity = (base + (0.85 - base) * draw) * pose(g.anim, t, g.dir).opacity;
      }
      if (g.ghost) {
        const o = gb * (1 - t);
        g.ghost.material.opacity = o;
        g.ghost.visible = o > 0.004;
      }
    }
    if (this.cur.curves.van) this.placeCare(this.cur, { ...care, vanIn: 1, manIn: 1 });   // t already carries the appearing
    this.groundMat.color.copy(pal.ground).multiplyScalar(1 - draw);
    this.groundMat.emissive.copy(this.paperIn).multiplyScalar(draw);
    this.applyContact();
    this.grid.material.opacity = (pal.dark ? 0.16 : 0.12) * draw;
    this.grid.visible = draw > 0.004;
    // the tour's rig (applyPalette, setBuilding: sky, hemisphere, ambient, sun direction); only the drawing crossfade moves it
    if (this.envTex) this.scene.environmentIntensity = 0.35 * (1 - draw);
    this.sun.intensity = (pal.dark ? 0.9 : 2.6) * (1 - draw);
    const rk = smooth((phi - 6.5) / 0.3);
    if (cam) {
      const c = cameraAt(phi), p = camPos(c, P.k);
      this.camera.position.set(p[0], p[1], p[2]);
      this.camera.lookAt(c.tgt[0], c.tgt[1], c.tgt[2]);
      if (this.camera.fov !== 36) { this.camera.fov = 36; this.camera.updateProjectionMatrix(); }
    }
    for (const m of this.rings) {
      m.visible = rk > 0.01;
      m.scale.setScalar(0.4 + 0.6 * rk);
    }
    this.ringMat.opacity = rk;
    this.shadowDirty = this.dirty = true;   // shadows move with the pieces every frame (a throttled map stepped visibly)
  }

  // ---------- theme ----------
  applyPalette(p) {
    if (!p) return;
    this.palette = p;
    this.scene.background = p.sky.clone();
    this.scene.fog.color.copy(p.sky);
    this.groundMat.color.copy(p.ground);
    this.hemi.color.copy(p.sky).lerp(new THREE.Color(1, 1, 1), 0.6);
    this.hemi.groundColor.copy(p.ground).multiplyScalar(0.85);
    this.hemi.intensity = p.dark ? 1.2 : 1.8;
    this.sun.color.setHex(p.dark ? SUN_DUSK : SUN_DAY);   // dark theme reads as dusk
    this.sun.intensity = p.dark ? 0.9 : 2.6;
    this.applyContact();
    this.applyAmbient();
    for (const c of this.cache.values()) for (const g of c.groups) {
      if (g.lines && !this.lineArt) g.lines.material.color.copy(p.line);
      this.applyGroup(g);
    }
    this.applyLit();
    for (const c of this.cache.values()) for (const g of c.groups) if (g.logo && g.logo.dark !== p.dark) {
      g.logo.map?.dispose();
      g.logo.dark = p.dark;
      g.logo.map = wordmark(p.dark, () => { this.dirty = true; this.kick(); });
      g.logo.needsUpdate = true;
    }
    if (this.prog) {
      this.paperIn = unToneMap(p.sky);
      this.grid.material.color.copy(p.line);
      this.ringMat.color.copy(p.accent);
      for (const g of this.cur.groups) if (g.ghost) g.ghost.material.color.copy(p.line);
      this.prog.last = null;
      this.setProgress(this.prog.phi, { cam: !this.controls.enabled });
    }
    this.dirty = true;
    this.kick();
  }

  applyAmbient() {
    const d = this.palette && this.palette.dark;
    this.amb.intensity = (d ? 0.25 : 0.35) + (this.mode === 'walk' ? (d ? 0.5 : 0.9) : 0);
  }

  applyLit() {
    if (!this.cur || !this.palette) return;
    for (const g of this.cur.groups) if (g.mat === 'light' || g.mat === 'glass') this.applyEmissive(g);
    this.dirty = true;
  }

  // ---------- camera ----------
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const s = this.shift ? this.shift() : 0;
    const oy = -Math.round(this.insetTop / 2);   // the phase band covers the top: frame the model in the rest
    if (s || oy) this.camera.setViewOffset(w, h, -w * s, oy, w, h); else this.camera.clearViewOffset();
    this.canvas.parentElement?.style.setProperty('--stage-shift-px', `${Math.round(w * s)}px`);   // the page's band and label follow the model
    this.camera.updateProjectionMatrix();
    // art review r1-2 S1: the stage can be posed before it has a size (aspect 1); once it is a phone-shaped stage, pose it again
    if (this.cur && this.mode !== 'walk' && this.poseNarrow !== undefined && this.poseNarrow !== (this.camera.aspect < 0.9)) this.resetView(true);
    this.dirty = true;
    this.kick();
  }

  /** Part of the stage covered by page UI (px). top: the phase band. */
  setInsets({ top = 0 } = {}) {
    if (top === this.insetTop) return;
    this.insetTop = top;
    this.resize();
  }

  /** fn runs once when nothing is moving any more (pieces, glow, camera). */
  whenSettled(fn) { this.settleFns.push(fn); this.kick(); }

  clampTarget() {
    if (!this.cur) return;
    const [x0, x1, z0, z1] = this.cur.config.bounds;
    const t = this.controls.target;
    t.x = clamp(t.x, x0, x1); t.z = clamp(t.z, z0, z1); t.y = clamp(t.y, 0, 12);
  }

  orbitPose() {
    const cf = this.cur.config;
    const narrow = this.camera.aspect < 0.9;
    this.poseNarrow = narrow;
    const pos = new THREE.Vector3(...cf.cam);
    const tgt = new THREE.Vector3(...cf.target);
    if (narrow && cf.targetCompact) tgt.set(...cf.targetCompact);   // HQ on a phone: aim nearer the hall so the model sits mid-frame
    if (narrow) {   // phone: swing toward the storefront, drop lower and come closer so the store fills the frame
      const s = new THREE.Spherical().setFromVector3(pos.clone().sub(tgt));
      s.theta *= NARROW.turn; s.phi = Math.min(s.phi + NARROW.drop, 1.3); s.radius *= NARROW.dist;
      // art review r1-1 #7: fit by width, so the whole store reads across a 4:5 stage (half-width `fitW` metres plus 12%), aimed at the store's centre
      if (cf.fitW) s.radius = Math.min(cf.maxD * 0.95, (cf.fitW * 1.12) / (Math.tan(THREE.MathUtils.degToRad(18)) * this.camera.aspect));
      if (cf.fitW) s.phi = Math.max(0.7, s.phi - (cf.fitTilt ?? NARROW.fitTilt));
      pos.setFromSpherical(s).add(tgt);
    } else if (this.shift && this.shift() > 0) pos.sub(tgt).multiplyScalar(SHIFT_DIST).add(tgt);   // a page panel covers part of the width: frame the rest
    else if (this.camera.aspect < WIDE) pos.sub(tgt).multiplyScalar(Math.min(WIDE_MAX, WIDE / this.camera.aspect)).add(tgt);   // squarer stage (Tour at 1280): back off so the store's left side is not cropped
    if (this.phase <= 2 && !cf.asBuilt) pos.sub(tgt).multiplyScalar(0.8).add(tgt);   // AD2 12: phases 1-2 are a bare lot, so dolly in 20% and the pad fills the canvas
    return { pos, tgt, fov: 36 };
  }

  flyTo(pos, look, fov, done, instant) {
    const cam = this.camera;
    const m = new THREE.Matrix4().lookAt(pos, look, cam.up);
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    if (instant || this.reduced) {
      cam.position.copy(pos); cam.quaternion.copy(q); cam.fov = fov; cam.updateProjectionMatrix();
      this.tween = null; done && done(); this.dirty = true; return;
    }
    this.tween = { p0: cam.position.clone(), q0: cam.quaternion.clone(), f0: cam.fov, p1: pos, q1: q, f1: fov, t: 0, dur: 0.7, done };
    this.kick();
  }

  resetView(instant = false) {
    if (!this.cur) return;
    this.cancelReturn();
    if (this.mode === 'walk') { this.enterWalk(instant); return; }
    const { pos, tgt, fov } = this.orbitPose();
    this.controls.enabled = false;
    this.flyTo(pos, tgt, fov, () => { this.controls.target.copy(tgt); this.controls.enabled = true; this.controls.update(); }, instant);
  }

  zoom(dir) {
    this.cancelReturn();
    if (this.mode === 'walk') { this.moveBy(dir > 0 ? 1.5 : -1.5, 0); return; }
    const c = this.controls;
    const off = this.camera.position.clone().sub(c.target);
    const d = clamp(off.length() * (dir > 0 ? 0.78 : 1.28), c.minDistance, c.maxDistance);
    const pos = c.target.clone().add(off.setLength(d));
    const tgt = c.target.clone();
    c.enabled = false;
    this.flyTo(pos, tgt, this.camera.fov, () => { c.enabled = true; c.update(); });
    if (this.tween) this.tween.dur = 0.35;
  }

  orbitKey(dTheta, dPhi) {
    const c = this.controls;
    const off = this.camera.position.clone().sub(c.target);
    const s = new THREE.Spherical().setFromVector3(off);
    s.theta += dTheta;
    s.phi = clamp(s.phi + dPhi, c.minPolarAngle, c.maxPolarAngle);
    this.camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(s));
    c.update();
    this.dirty = true;
    this.scheduleReturn();
  }

  // ---------- auto-return: ~3 s after the viewer lets go, ease slowly back to the framing, then resume rotation ----------
  scheduleReturn() {
    this.cancelReturn();
    if (this.reduced || this.mode !== 'orbit' || !this.cur) return;
    this.retT = setTimeout(() => this.startReturn(), RETURN_WAIT);
  }

  cancelReturn() {
    clearTimeout(this.retT);
    this.retT = 0;
    if (this.ret) { this.ret = null; this.setAutoRotate(this.autoRotate); }
  }

  startReturn() {
    this.retT = 0;
    if (this.reduced || this.mode !== 'orbit' || !this.cur || this.tween || !this.controls.enabled) return;
    const { pos, tgt } = this.orbitPose();
    const c = this.controls;
    const s0 = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(c.target));
    const s1 = new THREE.Spherical().setFromVector3(pos.clone().sub(tgt));
    c.autoRotate = false;
    this.ret = { s0, s1, t0: c.target.clone(), t1: tgt, t: 0 };
    this.kick();
  }

  // Moves the orbit target and the camera's spherical offset together, so the controls stay consistent at every step
  // and a touch mid-way simply takes over from there.
  stepReturn(dt) {
    const r = this.ret;
    if (!r) return false;
    r.t = Math.min(1, r.t + dt / RETURN_DUR);
    const k = easeInOut(r.t);
    const c = this.controls;
    c.target.lerpVectors(r.t0, r.t1, k);
    const s = new THREE.Spherical(r.s0.radius + (r.s1.radius - r.s0.radius) * k, r.s0.phi + (r.s1.phi - r.s0.phi) * k, lerpAngle(r.s0.theta, r.s1.theta, k));
    this.camera.position.setFromSpherical(s).add(c.target);
    this.camera.lookAt(c.target);
    if (r.t >= 1) { this.ret = null; this.setAutoRotate(this.autoRotate); }   // the viewer's Pause still holds (setAutoRotate checks it)
    this.dirty = true;
    return true;
  }

  setMode(mode, instant = false) {
    if (mode === this.mode || !this.cur) return;
    this.cancelReturn();
    if (mode === 'walk') {
      this.savedOrbit = { pos: this.camera.position.clone(), tgt: this.controls.target.clone() };
      this.mode = 'walk';
      this.controls.enabled = false;
      this.controls.autoRotate = false;
      this.updateTargets(true);
      this.applyAmbient();
      this.enterWalk(instant);
    } else {
      this.mode = 'orbit';
      this.updateTargets(true);
      this.applyAmbient();
      const o = this.savedOrbit || this.orbitPose();
      this.flyTo(o.pos, o.tgt, 36, () => { this.controls.target.copy(o.tgt); this.controls.enabled = true; this.controls.update(); this.setAutoRotate(this.autoRotate); }, instant);
    }
    this.dirty = true;
  }

  enterWalk(instant) {
    const w = this.cur.config.walk;
    this.look.yaw = w.yaw; this.look.pitch = -0.04;
    this.walkPos = new THREE.Vector3(w.x, EYE, w.z);
    const fwd = new THREE.Vector3(-Math.sin(w.yaw), Math.sin(this.look.pitch), -Math.cos(w.yaw));
    this.flyTo(this.walkPos.clone(), this.walkPos.clone().add(fwd), this.camera.aspect < 1 ? 80 : 64, () => this.applyLook(), instant);
  }

  applyLook() {
    this.camera.near = this.mode === 'walk' ? 0.05 : 0.3;
    this.camera.updateProjectionMatrix();
    if (this.mode !== 'walk' || !this.walkPos) return;
    this.camera.position.copy(this.walkPos);
    this.camera.rotation.set(this.look.pitch, this.look.yaw, 0, 'YXZ');
    this.dirty = true;
    this.kick();
  }

  setAutoRotate(on) {
    this.autoRotate = on;
    this.controls.autoRotate = on && !this.reduced && !this.paused && this.mode === 'orbit' && !this.ret;
    this.controls.autoRotateSpeed = (this.cur && this.cur.config.spin) || 0.55;   // HQ: one turn per 60 s
    this.dirty = true;
    this.kick();
  }

  // ---------- walk ----------
  bindWalk() {
    const cv = this.canvas;
    let drag = null;
    cv.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'walk') return;
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId || this.mode !== 'walk') return;
      this.look.yaw += (e.clientX - drag.x) * 0.005;
      this.look.pitch = clamp(this.look.pitch + (e.clientY - drag.y) * 0.004, -1.1, 1.1);
      drag.x = e.clientX; drag.y = e.clientY;
      this.tween = null;
      this.applyLook();
    });
    const end = () => { drag = null; };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    const KEYS = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'sl', d: 'sr', arrowleft: 'tl', arrowright: 'tr', q: 'tl', e: 'tr' };
    cv.addEventListener('keydown', (e) => {
      if (this.ret || this.retT) this.cancelReturn();
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      if (this.mode === 'walk' && KEYS[k]) { this.keys.add(KEYS[k]); e.preventDefault(); this.kick(); return; }
      if (this.mode === 'orbit') {
        const step = 0.12;
        const map = { arrowleft: [step, 0], arrowright: [-step, 0], arrowup: [0, -step * 0.6], arrowdown: [0, step * 0.6] };
        if (map[k]) { e.preventDefault(); this.tween = null; this.orbitKey(...map[k]); this.kick(); }
        else if (k === '+' || k === '=') { e.preventDefault(); this.zoom(1); this.kick(); }
        else if (k === '-' || k === '_') { e.preventDefault(); this.zoom(-1); this.kick(); }
      }
    });
    cv.addEventListener('keyup', (e) => this.keys.delete(KEYS[e.key.toLowerCase()]));
    cv.addEventListener('blur', () => this.keys.clear());
  }

  collides(x, z) {
    const yaw = this.cur.config.yaw;
    if (yaw) [x, z] = [x * Math.cos(yaw) - z * Math.sin(yaw), x * Math.sin(yaw) + z * Math.cos(yaw)];   // colliders are in the building's own frame
    for (const c of this.cur.colliders) {
      if (c.from > this.phase || c.to < this.phase) continue;
      if (c.v && c.v !== this.mode) continue;
      if (x > c.x0 - RADIUS && x < c.x1 + RADIUS && z > c.z0 - RADIUS && z < c.z1 + RADIUS) return true;
    }
    return false;
  }

  moveBy(fwd, strafe) {
    if (!this.walkPos) return;
    const y = this.look.yaw;
    const dx = -Math.sin(y) * fwd + Math.cos(y) * strafe;
    const dz = -Math.cos(y) * fwd - Math.sin(y) * strafe;
    const [x0, x1, z0, z1] = this.cur.config.bounds;
    const p = this.walkPos;
    const inside = this.collides(p.x, p.z);
    const nx = clamp(p.x + dx, x0, x1);
    if (inside || !this.collides(nx, p.z)) p.x = nx;
    const nz = clamp(p.z + dz, z0, z1);
    if (inside || !this.collides(p.x, nz)) p.z = nz;
    this.tween = null;
    this.applyLook();
  }

  turn(a) { this.look.yaw += a; this.tween = null; this.applyLook(); }

  stepWalk(dt) {
    if (this.mode !== 'walk') return false;
    const act = new Set([...this.keys, ...this.pad]);
    if (!act.size) return false;
    const sp = 3.2 * dt, tr = 1.7 * dt;
    let f = 0, s = 0;
    if (act.has('f')) f += sp;
    if (act.has('b')) f -= sp;
    if (act.has('sl')) s -= sp;
    if (act.has('sr')) s += sp;
    if (act.has('tl')) this.look.yaw += tr;
    if (act.has('tr')) this.look.yaw -= tr;
    if (f || s) this.moveBy(f, s); else this.applyLook();
    return true;
  }

  // ---------- loop ----------
  setActive(on) {
    if (on === this.active) return;
    this.active = on;
    if (on) { this.clock.getDelta(); this.kick(); }
  }

  kick() {
    if (this.active && !this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  tick() {
    this.raf = 0;
    if (!this.active) return;
    const raw = this.clock.getDelta();
    const dt = Math.min(raw, 0.05);
    this.watchBudget(raw);
    let busy = false;
    if (this.tween) {
      const tw = this.tween;
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      const k = easeInOut(tw.t);
      this.camera.position.lerpVectors(tw.p0, tw.p1, k);
      this.camera.quaternion.slerpQuaternions(tw.q0, tw.q1, k);
      this.camera.fov = tw.f0 + (tw.f1 - tw.f0) * k;
      this.camera.updateProjectionMatrix();
      if (tw.t >= 1) { this.tween = null; tw.done && tw.done(); }
      busy = this.dirty = true;
    }
    if (this.stepAnim(dt)) busy = this.dirty = this.shadowDirty = true;
    if (this.fogTo) {   // fog distance eases to the new building's (frame-rate independent)
      const f = this.scene.fog, a = 1 - Math.exp(-dt / 0.3);
      f.near += (this.fogTo[0] - f.near) * a;
      f.far += (this.fogTo[1] - f.far) * a;
      if (Math.abs(f.far - this.fogTo[1]) < 0.5) { f.near = this.fogTo[0]; f.far = this.fogTo[1]; this.fogTo = null; }
      busy = this.dirty = true;
    }
    if (this.stepWalk(dt)) busy = true;
    if (this.stepReturn(dt)) busy = true;
    if (this.controls.enabled && this.controls.update(dt)) busy = this.dirty = true;
    if (this.controls.autoRotate) busy = true;
    if (this.dirty) this.render();
    if (!this.busy() && this.onSettle) { const f = this.onSettle; this.onSettle = null; f(); }
    if (!this.busy() && this.settleFns.length) { const fs = this.settleFns; this.settleFns = []; fs.forEach((f) => f()); }
    this.lastBusy = busy;
    if ((busy || this.dirty) && !this.raf) this.raf = requestAnimationFrame(this.tick);   // one frame queued at most; idle: the loop stops; input and changes kick() it
  }

  // Budget (8.5): over 60 back-to-back frames, an average above 20 ms drops to shadow map 1024 and pixel ratio 1 (once).
  watchBudget(raw) {
    const s = this.slow;
    if (s.done || this.prog) return;   // the Home hero runs its own watchdog (a shadow map swap mid-scroll was a lighting jump)
    if (!this.lastBusy || raw > 0.25) { s.n = 0; s.sum = 0; return; }   // only frames that follow a moving frame count (idle gaps are not slowness)
    s.n++; s.sum += raw * 1000;
    if (s.n < SLOW_FRAMES) return;
    if (s.sum / s.n > SLOW_MS) {
      s.done = true;
      if (this.sun.shadow.mapSize.x > 1024) { this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
      this.renderer.setPixelRatio(1);
      this.resize();
      this.shadowDirty = true;
    }
    s.n = 0; s.sum = 0;
  }

  /** Line drawing for stills: fills write depth only (hidden lines stay hidden), edges in --tour-line on a flat background. */
  setLineArt(bg) {
    this.lineArt = bg ? new THREE.Color(bg) : null;
    const on = !!this.lineArt;
    for (const c of this.cache.values()) for (const g of c.groups) {
      g.material.colorWrite = !on;   // faces sit just behind their own edges (OFFSET), so no edge is half hidden
      if (g.lines) g.lines.material.opacity = on ? 1 : (this.palette && this.palette.dark ? 0.4 : 0.5);
    }
    this.groundMat.colorWrite = !on;
    this.applyContact();
    this.sun.castShadow = !on;
    this.scene.background = on ? this.lineArt : this.palette.sky.clone();
    this.scene.fog.color.copy(on ? this.lineArt : this.palette.sky);
    this.shadowDirty = this.dirty = true;
    this.kick();
  }

  render() {
    if (this.prog) for (const m of this.rings) m.quaternion.copy(this.camera.quaternion);
    if (this.shadowDirty) { this.renderer.shadowMap.needsUpdate = true; this.shadowDirty = false; }
    this.renderer.render(this.scene, this.camera);
    this.dirty = false;
    this.onFrame(this.camera);
  }

  /** Draw calls of the last frame, including the shadow pass when it ran. */
  stats() {
    this.shadowDirty = true;
    this.renderer.info.autoReset = true;
    this.render();
    const all = this.renderer.info.render.calls;
    this.render();
    return { withShadowPass: all, steady: this.renderer.info.render.calls };
  }

  dispose() {
    this.active = false;
    clearTimeout(this.retT);
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.controls.dispose();
    for (const c of this.cache.values()) {
      c.root.traverse((o) => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); });
      for (const l of c.contact) l.mat.map?.dispose();
      for (const g of c.groups) { g.material.alphaMap?.dispose(); g.logo?.map?.dispose(); }
    }
    if (this.envTex) this.envTex.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onLost);
    this.renderer.dispose();
    this.renderer.forceContextLoss();   // one WebGL context per page: free it when the stage goes away
  }
}
