// 3D viewer (three.js): timber parts coloured by group, shapes (piers, roofing, windows) in their own colour, each with
// the grain of its surface (surfaces3d.js), on the ground and in the sun, with shadows; layers
// can be hidden by role. Parts are merged per layer and colour (a few dozen draw calls) and drawn on demand. The only
// output module that needs the DOM (a canvas); loaded by the UI only.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { layerOf } from '../core/roles.js';   // the layer of a part: its own, else its role's (core/roles.js)
import { colourOf } from '../core/model.js';
import { finishedAt } from '../core/ground.js';
import { grain, layout, painted, picture, surfaceOf } from './surfaces3d.js';

/** Unit normal of a polygon (Newell). @param {number[][]} P */
function faceNormal(P) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/** A corner of a board moved out along the board, so it covers the joint beside it. @param {any} d @param {number[]} p @param {number} mm */
function spread(d, p, mm) {
  const r = [0, 1, 2].map((i) => p[i] - d.mid[i]), k = r[0] * d.n[0] + r[1] * d.n[1] + r[2] * d.n[2], q = r.map((x, i) => x - k * d.n[i]);
  const a = q[0] * d.U[0] + q[1] * d.U[1] + q[2] * d.U[2], b = q[0] * d.V[0] + q[1] * d.V[1] + q[2] * d.V[2];
  return p.map((x, i) => x + mm * (Math.sign(Math.round(a)) * d.U[i] + Math.sign(Math.round(b)) * d.V[i]));
}

const COS_EDGE = Math.cos((30 * Math.PI) / 180);
/**
 * The visible edges of one part, as EdgesGeometry(30°) draws them: every side of a face, once, unless the two faces
 * that share it meet at less than 30° (a polygon split in coplanar pieces). Appended to `out` as segment endpoints.
 * @param {{ pts: number[][] }[]} faces @param {number[]} out
 */
function partEdges(faces, out) {
  /** @type {Map<string, { a: number[], b: number[], n: number[], hide: boolean }>} */
  const seen = new Map(), key = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)},${Math.round(p[2] * 10)}`;
  for (const f of faces) {
    const P = f.pts, n = faceNormal(P);
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], ka = key(a), kb = key(b);
      if (ka === kb) continue;
      const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`, e = seen.get(k);
      if (!e) seen.set(k, { a, b, n, hide: false });
      else if (e.n[0] * n[0] + e.n[1] * n[1] + e.n[2] * n[2] >= COS_EDGE) e.hide = true;
    }
  }
  for (const e of seen.values()) if (!e.hide) out.push(e.a[0], e.a[1], e.a[2], e.b[0], e.b[1], e.b[2]);
}

/**
 * The frame round a pane, as boxes: triangles appended to `out`. A wide window has a bar in the middle.
 * @param {number[][]} L the four corners @param {number} w width of the frame (mm) @param {boolean} split @param {number[]} out
 */
function frame(L, w, split, out) {
  const at = (/** @type {number} */ u, /** @type {number} */ v) => [0, 1, 2].map((i) => L[0][i] + (L[1][i] - L[0][i]) * u + (L[3][i] - L[0][i]) * v), n = faceNormal(L), deep = 35;
  const W = Math.hypot(...L[1].map((x, i) => x - L[0][i])), H = Math.hypot(...L[3].map((x, i) => x - L[0][i])), a = w / W, b = w / H;
  if (!(W > 3 * w) || !(H > 3 * w)) return;   // nothing left between the bars
  const box = (/** @type {number} */ u0, /** @type {number} */ v0, /** @type {number} */ u1, /** @type {number} */ v1) => {
    const c = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], F = c.map((p) => p.map((x, i) => x + n[i] * deep)), B = c.map((p) => p.map((x, i) => x - n[i] * deep));
    for (const q of [F, [...B].reverse(), ...[0, 1, 2, 3].map((i) => [F[i], B[i], B[(i + 1) % 4], F[(i + 1) % 4]])]) for (const p of [q[0], q[1], q[2], q[0], q[2], q[3]]) out.push(p[0], p[1], p[2]);
  };
  box(0, 0, a, 1); box(1 - a, 0, 1, 1); box(a, 0, 1 - a, b); box(a, 1 - b, 1 - a, 1);
  const along = Math.abs(L[1][2] - L[0][2]) < 1;   // the first edge is level
  if (split && (along ? W : H) > 1000) { if (along) box(0.5 - a / 2, b, 0.5 + a / 2, 1 - b); else box(a, 0.5 - b / 2, 1 - a, 0.5 + b / 2); }
}

export class Viewer {
  /** @param {HTMLElement} el */
  constructor(el) {
    this.el = el;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio)); this.renderer.setClearColor('#ffffff', 0);   // the sky is the background of the element (app.css)
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    el.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.orbit = new THREE.PerspectiveCamera(36, 1, 100, 400000);
    this.orbit.up.set(0, 0, 1);
    /** @type {any} the camera that draws: the one of the controls, or that of a walk */ this.camera = this.orbit;
    /** @type {any} how the parts look during a walk (walkscene.js FINISHED), else null */ this.look = null;
    this.controls = new OrbitControls(this.orbit, this.renderer.domElement);
    this.controls.zoomToCursor = true;
    this.scene.add(new THREE.HemisphereLight('#f2f7ff', '#a79c86', 1.75));
    this.sun = new THREE.DirectionalLight('#fff1da', 2.6); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 25;
    this.scene.add(this.sun, this.sun.target);
    /** @type {any} */ this.ground = null; /** @type {any} */ this.groundMat = null; this.facade = 'wood';
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.hidden = new Set();
    /** @type {any} what a walk puts back (stroll) */ this.before = null; /** @type {any} */ this.paned = null;
    // materials shared per colour and opacity, kept between models (a few dozen at most); one for every edge
    /** @type {Map<string, any>} */ this.mats = new Map();
    this.edgeMat = new THREE.LineBasicMaterial({ color: '#6b5a3e', transparent: true, opacity: 0.22 });
    /** @type {any[]} the parts and shapes shown, in order: a picked triangle maps back through the ranges of its mesh */
    this.items = [];
    // render on demand: after a new model, a resize, a layer switch or a camera move
    this.dirty = true;
    this.controls.addEventListener('change', () => this.redraw());
    new ResizeObserver(() => this.resize()).observe(el);
    // the selected object: its outline drawn over the model
    this.markMat = new THREE.LineBasicMaterial({ color: '#d0461b', depthTest: false, transparent: true });
    this.fillMat = new THREE.MeshBasicMaterial({ color: '#f08a3c', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthTest: false });
    this.glass = new THREE.MeshStandardMaterial({ color: '#8fb6c9', roughness: 0.08, metalness: 0.35, envMap: this.sky(), envMapIntensity: 1.3, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    this.leaf = new THREE.MeshLambertMaterial({ color: '#4b6062', side: THREE.DoubleSide }); this.sash = new THREE.MeshLambertMaterial({ color: '#f4f1ea' });
    this.marks = new THREE.Group(); this.panes = new THREE.Group(); this.scene.add(this.marks, this.panes);
    const loop = () => {
      if (this.dirty) { this.dirty = false; this.renderer.render(this.scene, this.camera); el.dataset.calls = String(this.renderer.info.render.calls); }
      requestAnimationFrame(loop);
    };
    loop();
  }

  /** The meshes that show now, glass and doors too, for augmented reality (ui/common/arstage.js). */
  shown() {
    const list = [...this.group.children, ...(this.panes.visible ? this.panes.children : [])].filter((/** @type {any} */ m) => m.isMesh && m.visible);
    return list.map((/** @type {any} */ m) => ({ geometry: m.geometry, material: m.material, layer: m.userData.layer ?? 'other' }));
  }
  redraw() { this.dirty = true; }
  /** The shadows again: after a new model, a layer or a cut. */
  shade() { this.renderer.shadowMap.needsUpdate = true; this.redraw(); }

  /** A sky to mirror in the glass. */
  sky() {
    const c = document.createElement('canvas'); c.width = 16; c.height = 64;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')), f = g.createLinearGradient(0, 0, 0, 64);
    f.addColorStop(0, '#6fa3cf'); f.addColorStop(0.48, '#eef4f8'); f.addColorStop(0.52, '#8c9a76'); f.addColorStop(1, '#55603f'); g.fillStyle = f; g.fillRect(0, 0, 16, 64);
    const t = new THREE.CanvasTexture(c), pm = new THREE.PMREMGenerator(this.renderer); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    const env = pm.fromEquirectangular(t).texture; t.dispose(); pm.dispose();
    return env;
  }

  /** The ground round the building, fading out; from below it is not there, so foundation and drains can be seen. @param {any} res */
  lay(res) {
    if (this.ground) { this.scene.remove(this.ground); this.ground.geometry.dispose(); }
    if (!res.bounds.min.every(Number.isFinite)) { this.ground = null; return; }   // an empty plan
    const { min, max } = res.bounds, c = min.map((v, i) => (v + max[i]) / 2), r = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]), z = res.model.layout?.groundZ ?? 0;
    // on a sloping plot (layout.ground) a finer sheet that follows the finished ground, else a level one
    const T = res.model.layout?.ground, g = T ? new THREE.RingGeometry(0.01, r * 2.6, 96, 72) : new THREE.RingGeometry(0.01, r * 2.6, 64, 12), pos = g.attributes.position, uv = g.attributes.uv, col = [];
    if (T) { for (let i = 0; i < pos.count; i++) pos.setZ(i, finishedAt(T, [pos.getX(i) + c[0], pos.getY(i) + c[1]]) - z); g.computeVertexNormals(); }
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), d = Math.hypot(x, y) / (r * 2.6); uv.setXY(i, x / 3500, y / 3500); col.push(1, 1, 1, Math.max(0, Math.min(1, (0.95 - d) / 0.5))); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    this.groundMat ??= new THREE.MeshLambertMaterial({ color: '#93a771', map: picture('grass'), vertexColors: true, transparent: true });
    this.ground = new THREE.Mesh(g, this.groundMat); this.ground.position.set(c[0], c[1], z); this.ground.receiveShadow = true; this.ground.renderOrder = -1; this.ground.visible = !this.hidden.has('ground'); this.ground.raycast = () => {};
    this.scene.add(this.ground);
    // the sun, from the front right, with its shadows round the whole building
    const cam = this.sun.shadow.camera, k = r * 0.75; this.sun.position.set(c[0] + r * 0.85, c[1] - r * 1.15, c[2] + r * 1.05); this.sun.target.position.set(c[0], c[1], c[2]); this.sun.target.updateMatrixWorld();
    Object.assign(cam, { left: -k, right: k, top: k, bottom: -k, near: r * 0.3, far: r * 4 }); cam.updateProjectionMatrix();
  }

  /** The paint of the facade, only to look at. @param {string} name */
  paint(name) { this.facade = name; if (this.last) this.show(this.last, true); }

  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;   // the 3D view is hidden (only the plan shows)
    this.renderer.setSize(w, h); if (this.look) this.camera.fov = w > h ? 62 : 78; for (const cam of new Set([this.orbit, this.camera])) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
    this.redraw();
  }

  /** @param {string} c @param {number} o @param {string} surface @param {boolean} [back] drawn a little further away, the more the steeper it is seen */
  mat(c, o = 1, surface = 'plain', back = false) {
    const k = `${c}|${o}|${surface}${back ? '|back' : ''}`;
    if (!this.mats.has(k)) this.mats.set(k, new THREE.MeshLambertMaterial({ color: c, map: picture(surface), vertexColors: true, transparent: o < 1, opacity: o, depthWrite: o >= 1, polygonOffset: back, polygonOffsetFactor: back ? 1 : 0, polygonOffsetUnits: back ? 1 : 0 }));
    return /** @type {any} */ (this.mats.get(k));
  }

  /**
   * One mesh (and one set of edges) per layer, colour and opacity: a house of ~1 700 parts is drawn in a few dozen
   * calls. Each mesh keeps the triangle ranges of its parts (userData.ranges: [first triangle, count, item index]),
   * so a picked face still names its part (`partAt`).
   * @param {any} res result of run() @param {boolean} [keepView]
   */
  show(res, keepView = false) {
    for (const m of this.group.children) { /** @type {any} */ (m).geometry.dispose(); }
    this.group.clear(); this.last = res;
    const covering = res.project?.building?.roof?.covering ?? 'plain';
    this.items = [...res.model.parts, ...res.model.shapes, ...(res.model.layout?.services?.shapes ?? [])];
    // first pass: the batch of each part and the number of triangles, so every batch fills typed arrays once
    /** @type {Map<string, { layer: string, colour: string, opacity: number, surface: string, tris: number, members: number[] }>} */
    const batches = new Map();
    this.items.forEach((d, idx) => {
      let tris = 0;
      const faces = this.look?.grow(d) ? d.faces.filter((/** @type {any} */ f) => Math.abs(faceNormal(f.pts).reduce((s, x, i) => s + x * d.n[i], 0)) > 0.9) : d.faces;   // joints closed: no edges in them
      for (const f of faces) tris += Math.max(0, f.pts.length - 2);
      if (!tris) return;
      if (this.look?.hide(d)) return;
      const plain = painted(d, colourOf(res.model, d), this.facade), colour = this.look?.colour(d, plain) ?? plain, opacity = this.look?.opacity(d, d.opacity ?? 1) ?? d.opacity ?? 1, layer = layerOf(d), surface = surfaceOf(d, covering);
      const key = `${layer}|${colour}|${opacity}|${surface}`;
      if (!batches.has(key)) batches.set(key, { layer, colour, opacity, surface, tris: 0, members: [] });
      const b = /** @type {any} */ (batches.get(key));
      b.tris += tris; b.members.push(idx);
    });
    for (const b of batches.values()) {
      const pos = new Float32Array(b.tris * 9), nor = new Float32Array(b.tris * 9), uv = new Float32Array(b.tris * 6), col = new Float32Array(b.tris * 9), edges = [], ranges = [];
      let k = 0;
      for (const idx of b.members) {
        const d = this.items[idx], first = k / 9, along = b.surface === 'wood' ? grain(d.faces) : [1, 0, 0], off = b.surface === 'wood' ? (idx * 0.618) % 1 : 0;
        const tone = b.surface === 'wood' ? 0.9 + 0.1 * ((idx * 0.381) % 1) : 1;   // no two boards are quite the same
        const wider = this.look?.grow(d) ?? 0;
        for (const f of d.faces) {
          if (wider && Math.abs(faceNormal(f.pts).reduce((s, x, i) => s + x * d.n[i], 0)) <= 0.9) continue;
          const P = wider ? f.pts.map((p) => spread(d, p, wider)) : f.pts, n = faceNormal(P), place = b.surface === 'plain' ? null : layout(b.surface, n, along);
          for (let i = 1; i < P.length - 1; i++) for (const q of [P[0], P[i], P[i + 1]]) { pos[k] = q[0]; pos[k + 1] = q[1]; pos[k + 2] = q[2]; nor[k] = n[0]; nor[k + 1] = n[1]; nor[k + 2] = n[2]; col[k] = col[k + 1] = col[k + 2] = tone; if (place) { const [x, y] = place(q), at = (k / 3) * 2; uv[at] = x + off; uv[at + 1] = y + off * 5; } k += 3; }
        }
        ranges.push([first, k / 9 - first, idx]);
        if (!this.look) partEdges(d.faces, edges);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(g, this.mat(b.colour, b.opacity, b.surface, this.look?.back(b.layer) ?? false));
      m.castShadow = b.opacity >= 1; m.receiveShadow = true;
      m.userData = { layer: b.layer, ranges };
      m.visible = !this.hidden.has(b.layer);
      this.group.add(m); if (this.look) continue;
      const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(edges, 3));
      const lines = new THREE.LineSegments(eg, this.edgeMat); lines.userData = { layer: b.layer };
      lines.visible = m.visible;
      this.group.add(lines);
    }
    if (!keepView) {
      const { min, max } = res.bounds, c = min.map((v, i) => (v + max[i]) / 2), r = Math.hypot(...max.map((v, i) => v - min[i]));
      this.controls.target.set(c[0], c[1], c[2]);
      const far = 0.86 / Math.min(1, this.orbit.aspect * 0.8);
      this.orbit.position.set(c[0] - r * far, c[1] - r * 1.3 * far, c[2] + r * 0.62 * far);
      this.controls.update();
    }
    this.lay(res); this.shade(); this.resize();
  }

  /**
   * The part under a point of the canvas (client coordinates), or null: a ray through the merged meshes, and the
   * triangle hit mapped back to its part.
   * @param {number} x @param {number} y
   */
  partAt(x, y) {
    const hit = this.hit(this.ray(x, y));
    return hit ? this.itemOf(hit) : null;
  }

  /** @param {number} x @param {number} y */
  ray(x, y) {
    const r = this.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    return ray;
  }

  /** @param {any} ray */
  hit(ray) {
    const cut = this.renderer.clippingPlanes[0], hit = ray.intersectObjects(this.group.children.filter((m) => m.visible && /** @type {any} */ (m).isMesh), false).find((x) => !cut || cut.distanceToPoint(x.point) >= 0);
    return hit && hit.faceIndex != null ? hit : null;
  }

  /** @param {any} hit */
  itemOf(hit) {
    const range = hit.object.userData.ranges.find(([s, n]) => hit.faceIndex >= s && hit.faceIndex < s + n);
    return range ? this.items[range[2]] : null;
  }

  /** A flat polygon (convex, or a plan outline drawn as a line only). @param {number[][]} P @param {any} mat */
  face(P, mat) {
    const g = new THREE.BufferGeometry(), pos = [];
    for (let i = 1; i < P.length - 1; i++) pos.push(...P[0], ...P[i], ...P[i + 1]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return new THREE.Mesh(g, mat);
  }

  /** Outline the selected object over the model. @param {number[][][]} loops */
  mark(loops) {
    for (const m of this.marks.children) /** @type {any} */ (m).geometry.dispose();
    this.marks.clear();
    for (const P of loops) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3));
      const line = new THREE.LineLoop(g, this.markMat); line.renderOrder = 3; this.marks.add(line);
      if (P.length === 4) { const f = this.face(P, this.fillMat); f.renderOrder = 2; this.marks.add(f); }
    }
    this.el.dataset.marked = String(loops.length);
    this.redraw();
  }

  /**
   * Turn the camera to an object, far enough to see what is around it. @param {number[][][]} loops its outline
   * @param {{ from: number[], cut: number | null }} look the direction to the eye, and the height above which nothing is drawn
   */
  focus(loops, { from, cut }) {
    const P = loops.flat(); if (!P.length) return;
    const lo = [0, 1, 2].map((k) => Math.min(...P.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...P.map((p) => p[k]))), c = lo.map((v, k) => (v + hi[k]) / 2);
    const far = Math.max(8500, Math.hypot(...hi.map((v, k) => v - lo[k])) * 1.7) / Math.hypot(...from) / Math.min(1, this.orbit.aspect);
    this.controls.target.set(c[0], c[1], c[2]);
    this.orbit.position.set(c[0] + from[0] * far, c[1] + from[1] * far, c[2] + from[2] * far);
    this.controls.update();
    this.el.dataset.eye = this.orbit.position.toArray().map(Math.round).join(' ');
    this.cutAt(cut);
  }

  /** Leave out everything above z (mm), or show the whole house (null). @param {number | null} z */
  cutAt(z) {
    const planes = z == null ? [] : [new THREE.Plane(new THREE.Vector3(0, 0, -1), z)];
    this.el.dataset.cut = z == null ? '' : String(Math.round(z));
    if (this.look) { Object.assign(this.before, { planes, sun: z == null }); return; }   // after the walk
    this.renderer.clippingPlanes = planes; this.sun.castShadow = z == null; this.shade();
  }

  /** Glass with its frame in every window and a leaf in every door, so they can be seen and picked. @param {{ ref: any, loop: number[][], door?: boolean }[]} list */
  setPanes(list) {
    for (const m of this.panes.children) /** @type {any} */ (m).geometry.dispose();
    this.panes.clear(); this.paned = list;
    /** @type {number[]} */ const sash = [];
    for (const { ref, loop, door } of list) {
      if (door && this.look) continue;   // the leaves stand open (walkscene.js)
      const m = this.face(loop, door ? this.leaf : this.glass); m.geometry.computeVertexNormals(); m.userData = { ref }; m.receiveShadow = !!door; this.panes.add(m);
      if (loop.length === 4) frame(loop, door ? 40 : 65, !door, sash);
    }
    if (sash.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sash, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.sash); m.raycast = () => {}; this.panes.add(m); }
    this.panes.visible = !this.hidden.has('other');
    this.redraw();
  }

  /**
   * A walk through the building: its own camera and looks, every layer on, nothing cut; null puts back the camera, the layers and
   * the cut there were. What the walk adds stands in `extra`. @param {{ camera: any, look: any } | null} walk
   */
  stroll(walk) {
    if (!!walk === !!this.look) return;
    if (walk) {
      this.before = { hidden: this.hidden, planes: this.renderer.clippingPlanes, sun: this.sun.castShadow };
      this.hidden = new Set(); this.renderer.clippingPlanes = []; this.sun.castShadow = true;
    } else if (this.before) { this.hidden = this.before.hidden; this.renderer.clippingPlanes = this.before.planes; this.sun.castShadow = this.before.sun; }
    this.look = walk?.look ?? null; this.camera = walk?.camera ?? this.orbit; this.controls.enabled = !walk; this.marks.visible = !walk;
    Object.assign(this.glass, walk ? { roughness: 1, opacity: 0.22 } : { roughness: 0.08, opacity: 0.5 });   // no glare of the lamps
    if (this.last) this.show(this.last, true);
    this.setPanes(this.paned ?? []); this.resize();
    this.el.dataset.eye = this.camera.position.toArray().map(Math.round).join(' ');
  }

  /** The opening (its ref) or the part under a point of the canvas, whichever is nearest. @param {number} x @param {number} y */
  pick(x, y) {
    const ray = this.ray(x, y), pane = this.panes.visible ? ray.intersectObjects(this.panes.children, false)[0] : null;
    const hit = this.hit(ray);
    // a pane lies on the line of the framing: the cladding and frame parts right in front of it still count as the opening
    if (pane && (!hit || pane.distance < hit.distance + 400)) return { ref: pane.object.userData.ref };
    return hit ? { part: this.itemOf(hit) } : null;
  }

  /** @param {string} layer @param {boolean} visible */
  setLayer(layer, visible) {
    if (visible) this.hidden.delete(layer); else this.hidden.add(layer);
    for (const m of this.group.children) m.visible = !this.hidden.has(m.userData.layer);
    this.panes.visible = !this.hidden.has('other');
    if (this.ground) this.ground.visible = !this.hidden.has('ground');
    this.shade();
  }
}
