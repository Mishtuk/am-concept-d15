// Renderer, scene, lights, camera, orbit + walk controls and the phase build-up animation.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Builder } from './kit.js';
import * as anchor from './buildings/anchor.js';
import * as inline from './buildings/inline.js';
import * as pad from './buildings/pad.js';
import { easeInOut, shownIn, enterDelay, stepToward, pose, ENTER, RETURN_WAIT, RETURN_DUR, lerpAngle } from './transition.js';

export const BUILDINGS = { A: anchor, B: inline, C: pad };

const EYE = 1.65;
// How strongly pieces new in the current phase are tinted toward the accent (big surfaces stay subtle).
const HL = { accent: 0, wall: 0.2, floor: 0.12, roof: 0.14, concrete: 0.18, asphalt: 0.1, earth: 0, stripe: 0.3, tree: 0.2, steel: 0.72, line: 0.7, duct: 0.6, glass: 0.4, light: 0.5 };
const RADIUS = 0.3;
// Camera framing knobs: phone (aspect < 0.9) and a stage with a page panel over its left side.
const NARROW = { turn: 0.45, drop: 0.12, dist: 0.95 };
const SHIFT_DIST = 1.24;
const WIDE = 1.6, WIDE_MAX = 1.4;   // the views are framed for about 1.6:1; below that the camera backs off by 1.6 / aspect, at most 1.4x
const PAD = 8;   // metres of contact-shadow texture around a building's bounds

// Baked contact shadow: every footprint shown in this phase, blurred into one alpha texture (no shadow map).
// ponytail: re-baked once per phase-set and cached; fine for <10 footprints a building.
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

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Stage {
  constructor(canvas, { reduced = false, compact = false, shift, onFrame, onFail } = {}) {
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
    this.contactK = 1; this.contactDelay = 0;
    this.onSettle = null;       // called once when a transition has finished
    this.ret = null; this.retT = 0;   // ease back to the framing a few seconds after the viewer lets go
    this.dirty = true;
    this.shadowDirty = true;
    this.active = false;
    this.paused = false;
    this.keys = new Set();
    this.pad = new Set();
    this.look = { yaw: 0, pitch: -0.04 };

    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 820 ? 1.5 : 2));   // DESIGN 6: low pixel ratio on phones
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.shadowMap.autoUpdate = false;
    this.onLost = (e) => { e.preventDefault(); onFail && onFail(); };
    canvas.addEventListener('webglcontextlost', this.onLost);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xffffff, 200, 600);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.3, 1600);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 2.1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5);
    const sm = Math.min(canvas.clientWidth || 800, 1400) < 700 ? 1024 : 2048;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(sm, sm);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.amb = new THREE.AmbientLight(0xffffff, 0.35);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.amb);

    this.groundMat = new THREE.MeshLambertMaterial();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.contactMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.contactMat);
    this.contact.position.y = 0.07;
    this.contact.renderOrder = 1;
    this.contact.visible = false;
    this.scene.add(this.contact);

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
      for (const g of res.groups) {
        g.material = new THREE.MeshLambertMaterial();
        g.mesh.material = g.material;
        if (g.lines) g.lines.material = new THREE.LineBasicMaterial({ transparent: true, depthWrite: false });
        g.t = 0; g.target = 0; g.hl = 0; g.hlTarget = 0; g.delay = 0; g.dir = 1;
        g.mesh.visible = false;
        root.add(g.mesh);
      }
      this.cache.set(id, { id, config: mod.config, root, contactTex: new Map(), ...res });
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
      else { this.leaving.add(old); for (const g of old.groups) { g.target = 0; g.hlTarget = 0; g.delay = 0; if (g.t === 1) g.dir = -1; } }
    }
    for (const o of [...this.leaving]) if (instant) this.drop(o);
    if (!this.cur.root.parent) this.scene.add(this.cur.root);
    this.contactK = instant ? 1 : 0;
    this.contactDelay = instant ? 0 : 0.25;
    const cf = this.cur.config;
    const s = this.sun;
    s.position.set(cf.shadow.cx - 0.55 * cf.shadow.r * 1.6, cf.shadow.r * 1.5, cf.shadow.cz + 0.7 * cf.shadow.r * 1.6);
    s.target.position.set(cf.shadow.cx, 0, cf.shadow.cz);
    const sc = s.shadow.camera;
    sc.left = sc.bottom = -cf.shadow.r;
    sc.right = sc.top = cf.shadow.r;
    sc.near = 1;
    sc.far = cf.shadow.r * 5;
    sc.updateProjectionMatrix();
    this.scene.fog.near = cf.maxD * 1.1;
    this.scene.fog.far = cf.maxD * 3.2;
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

  /** Take a building that has finished leaving (or is cut short) out of the scene, all pieces hidden. */
  drop(b) {
    this.leaving.delete(b);
    for (const g of b.groups) { g.t = g.target = g.hl = g.hlTarget = 0; g.delay = 0; g.dir = 1; this.applyGroup(g); }
    this.scene.remove(b.root);
  }

  setPhase(n, instant = false) {
    this.phase = n;
    this.updateTargets(instant || this.reduced);
    this.kick();
  }

  /** True while pieces or the camera are still moving. */
  busy() { return !!(this.anim || this.tween); }

  updateContact() {
    const cur = this.cur;
    if (!cur) return;
    const on = cur.pads.filter((p) => p.from <= this.phase && this.phase <= p.to);
    const key = on.map((p) => cur.pads.indexOf(p)).join();
    let tex = cur.contactTex.get(key);
    if (!tex && on.length) cur.contactTex.set(key, (tex = bakeContact(cur.config.bounds, on)));
    const [x0, x1, z0, z1] = cur.config.bounds;
    this.contact.scale.set(x1 - x0 + 2 * PAD, 1, z1 - z0 + 2 * PAD);
    this.contact.position.x = (x0 + x1) / 2;
    this.contact.position.z = (z0 + z1) / 2;
    if (this.contactMat.map !== tex) { this.contactMat.map = tex || null; this.contactMat.needsUpdate = true; }
    this.contact.visible = !!tex;
    this.applyContact();
  }

  applyContact() {
    this.contactMat.opacity = (this.palette && this.palette.dark ? 0.62 : 0.34) * easeInOut(this.contactK);
  }

  visibleFor(g) {
    return shownIn(g, this.phase, this.mode);
  }

  // Phase change: pieces new to this phase rise in, a group (ground, steel, walls, roof, glass, fixtures) at a time;
  // pieces gone in this phase sink out at once. Any jump is one combined transition. Interrupted pieces carry on
  // from where they are, so rapid clicks never stack, and the settled state equals the instant one.
  updateTargets(instant, swap = false) {
    if (!this.cur) return;
    for (const g of this.cur.groups) {
      const tgt = this.visibleFor(g) ? 1 : 0;
      const hl = this.phase <= 5 && g.from === this.phase && g.from > 0 ? 1 : 0;
      if (tgt !== g.target || g.t !== tgt) {
        if (g.t === 0 || g.t === 1) g.dir = tgt ? 1 : -1;   // direction is fixed only from rest: reversals stay smooth
        g.delay = tgt && g.t === 0 ? enterDelay(g.mat, swap) : 0;
      }
      g.target = tgt;
      g.hlTarget = hl;
      if (instant) { g.t = tgt; g.hl = hl; g.delay = 0; }
      this.applyGroup(g);
    }
    this.litTarget = this.phase >= 6 ? 1 : 0;
    if (instant) { this.litK = this.litTarget; this.contactK = 1; this.contactDelay = 0; }
    this.updateContact();
    this.applyLit();
    this.anim = !instant || this.leaving.size > 0;
    this.dirty = this.shadowDirty = true;
  }

  applyGroup(g) {
    const t = g.t;
    const ps = pose(g.anim, t, g.dir);
    const k = ps.opacity;
    g.mesh.visible = t > 0.002;
    const mid = t < 0.999;
    if (g.material.transparent !== mid) { g.material.transparent = mid; g.material.needsUpdate = true; }
    g.material.opacity = k;
    g.material.depthWrite = !mid || k > 0.6;
    if (g.lines) g.lines.material.opacity = (this.palette && this.palette.dark ? 0.4 : 0.5) * k;   // --tour-line edges: drawn-model look
    g.mesh.scale.y = mid ? ps.scaleY : 1;
    g.mesh.position.y = mid ? ps.y : 0;
    if (this.palette) {
      const base = this.palette[g.mat] || this.palette.wall;
      g.material.color.copy(base).lerp(this.palette.accent, (HL[g.mat] ?? 0.42) * g.hl);
    }
  }

  stepAnim(dt) {
    if (!this.anim || !this.cur) return false;
    let busy = false;
    const step = (g) => {
      if (g.t === g.target && g.hl === g.hlTarget) return;
      busy = true;
      if (g.delay > 0) { g.delay -= dt; return; }
      g.t = stepToward(g.t, g.target, dt);
      g.hl = g.hlTarget > g.hl ? Math.min(g.hlTarget, g.hl + dt / ENTER) : Math.max(g.hlTarget, g.hl - dt / ENTER);   // slow tint, never a flash
      this.applyGroup(g);
    };
    this.cur.groups.forEach(step);
    for (const b of [...this.leaving]) {
      const was = busy;
      busy = false;
      b.groups.forEach(step);
      if (!busy) this.drop(b);
      busy = busy || was;
    }
    if (this.litK !== this.litTarget) {
      this.litK = this.litTarget > this.litK ? Math.min(1, this.litK + dt / ENTER) : Math.max(0, this.litK - dt / ENTER);
      this.applyLit();
      busy = true;
    }
    if (this.contactK < 1) {
      if (this.contactDelay > 0) this.contactDelay -= dt;
      else { this.contactK = Math.min(1, this.contactK + dt / ENTER); this.applyContact(); }
      busy = true;
    }
    if (!busy) this.anim = false;
    return busy;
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
    this.hemi.intensity = p.dark ? 2.1 : 1.8;
    this.sun.intensity = p.dark ? 2.6 : 2.8;
    this.applyContact();
    this.applyAmbient();
    for (const c of this.cache.values()) for (const g of c.groups) {
      if (g.lines) g.lines.material.color.copy(p.line);
      this.applyGroup(g);
    }
    this.applyLit();
    this.dirty = true;
    this.kick();
  }

  applyAmbient() {
    const d = this.palette && this.palette.dark;
    this.amb.intensity = (d ? 0.25 : 0.35) + (this.mode === 'walk' ? (d ? 0.5 : 0.9) : 0);
  }

  applyLit() {
    if (!this.cur || !this.palette) return;
    const k = easeInOut(this.litK);   // phase 6+ lights come up gently with the transition
    for (const g of this.cur.groups) {
      if (g.mat === 'light') { g.material.emissive.copy(this.palette.warm); g.material.emissiveIntensity = 0.9 * k; }
      if (g.mat === 'glass') { g.material.emissive.copy(this.palette.warm); g.material.emissiveIntensity = 0.28 * k; }
    }
    this.dirty = true;
  }

  // ---------- camera ----------
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const s = this.shift ? this.shift() : 0;
    if (s) this.camera.setViewOffset(w, h, -w * s, 0, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.dirty = true;
    this.kick();
  }

  clampTarget() {
    if (!this.cur) return;
    const [x0, x1, z0, z1] = this.cur.config.bounds;
    const t = this.controls.target;
    t.x = clamp(t.x, x0, x1); t.z = clamp(t.z, z0, z1); t.y = clamp(t.y, 0, 12);
  }

  orbitPose() {
    const cf = this.cur.config;
    const narrow = this.camera.aspect < 0.9;
    const pos = new THREE.Vector3(...cf.cam);
    const tgt = new THREE.Vector3(...cf.target);
    if (narrow) {   // phone: swing toward the storefront, drop lower and come closer so the store fills the frame
      const s = new THREE.Spherical().setFromVector3(pos.clone().sub(tgt));
      s.theta *= NARROW.turn; s.phi = Math.min(s.phi + NARROW.drop, 1.3); s.radius *= NARROW.dist;
      // art review r1-1 #7: fit by width, so the whole store reads across a 4:5 stage (half-width `fitW` metres plus 12%), aimed at the store's centre
      if (cf.fitW) s.radius = Math.min(cf.maxD * 0.95, (cf.fitW * 1.12) / (Math.tan(THREE.MathUtils.degToRad(18)) * this.camera.aspect));
      pos.setFromSpherical(s).add(tgt);
    } else if (this.shift && this.shift() > 0) pos.sub(tgt).multiplyScalar(SHIFT_DIST).add(tgt);   // a page panel covers part of the width: frame the rest
    else if (this.camera.aspect < WIDE) pos.sub(tgt).multiplyScalar(Math.min(WIDE_MAX, WIDE / this.camera.aspect)).add(tgt);   // squarer stage (Tour at 1280): back off so the store's left side is not cropped
    if (this.phase <= 2) pos.sub(tgt).multiplyScalar(0.8).add(tgt);   // AD2 12: phases 1-2 are a bare lot, so dolly in 20% and the pad fills the canvas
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
    this.controls.autoRotateSpeed = 0.55;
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
    const dt = Math.min(this.clock.getDelta(), 0.05);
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
    if (this.stepWalk(dt)) busy = true;
    if (this.stepReturn(dt)) busy = true;
    if (this.controls.enabled && this.controls.update(dt)) busy = this.dirty = true;
    if (this.controls.autoRotate) busy = true;
    if (this.dirty) this.render();
    if (!this.busy() && this.onSettle) { const f = this.onSettle; this.onSettle = null; f(); }
    if ((busy || this.dirty) && !this.raf) this.raf = requestAnimationFrame(this.tick);   // one frame queued at most; idle: the loop stops; input and changes kick() it
  }

  render() {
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
      for (const t of c.contactTex.values()) t.dispose();
    }
    this.contact.geometry.dispose(); this.contactMat.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onLost);
    this.renderer.dispose();
    this.renderer.forceContextLoss();   // one WebGL context per page: free it when the stage goes away
  }
}
