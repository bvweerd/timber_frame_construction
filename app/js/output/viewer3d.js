// 3D viewer (three.js): timber parts coloured by group, shapes (piers, roofing, windows) in their own colour; layers
// can be hidden by role. Parts are merged per layer and colour (a few dozen draw calls) and drawn on demand. The only
// output module that needs the DOM (a canvas); loaded by the UI only.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { layerOf } from '../core/roles.js';   // the layer of a part: its own, else its role's (core/roles.js)
import { colourOf } from '../core/model.js';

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

export class Viewer {
  /** @param {HTMLElement} el */
  constructor(el) {
    this.el = el;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    el.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#eef1f4');
    this.camera = new THREE.PerspectiveCamera(40, 1, 10, 200000);
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#8a8a8a', 2.2));
    const sun = new THREE.DirectionalLight('#ffffff', 1.6); sun.position.set(-4000, -6000, 9000); this.scene.add(sun);
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.hidden = new Set();
    // materials shared per colour and opacity, kept between models (a few dozen at most); one for every edge
    /** @type {Map<string, any>} */ this.mats = new Map();
    this.edgeMat = new THREE.LineBasicMaterial({ color: '#6b5a3e', transparent: true, opacity: 0.35 });
    /** @type {any[]} the parts and shapes shown, in order: a picked triangle maps back through the ranges of its mesh */
    this.items = [];
    // render on demand: after a new model, a resize, a layer switch or a camera move
    this.dirty = true;
    this.controls.addEventListener('change', () => this.redraw());
    new ResizeObserver(() => this.resize()).observe(el);
    // the selected object: its outline drawn over the model
    this.markMat = new THREE.LineBasicMaterial({ color: '#d0461b', depthTest: false, transparent: true });
    this.fillMat = new THREE.MeshBasicMaterial({ color: '#f08a3c', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthTest: false });
    this.paneMat = new THREE.MeshBasicMaterial({ color: '#a9d3ea', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
    this.marks = new THREE.Group(); this.panes = new THREE.Group(); this.scene.add(this.marks, this.panes);
    const loop = () => {
      if (this.dirty) { this.dirty = false; this.renderer.render(this.scene, this.camera); el.dataset.calls = String(this.renderer.info.render.calls); }
      requestAnimationFrame(loop);
    };
    loop();
  }

  redraw() { this.dirty = true; }

  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;   // the 3D view is hidden (only the plan shows)
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.redraw();
  }

  /** @param {string} c @param {number} o */
  mat(c, o = 1) {
    const k = `${c}|${o}`;
    if (!this.mats.has(k)) this.mats.set(k, new THREE.MeshLambertMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o >= 1 }));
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
    this.group.clear();
    this.items = [...res.model.parts, ...res.model.shapes, ...(res.model.layout?.services?.shapes ?? [])];
    // first pass: the batch of each part and the number of triangles, so every batch fills typed arrays once
    /** @type {Map<string, { layer: string, colour: string, opacity: number, tris: number, members: number[] }>} */
    const batches = new Map();
    this.items.forEach((d, idx) => {
      let tris = 0;
      for (const f of d.faces) tris += Math.max(0, f.pts.length - 2);
      if (!tris) return;
      const colour = colourOf(res.model, d), opacity = d.opacity ?? 1, layer = layerOf(d);
      const key = `${layer}|${colour}|${opacity}`;
      if (!batches.has(key)) batches.set(key, { layer, colour, opacity, tris: 0, members: [] });
      const b = /** @type {any} */ (batches.get(key));
      b.tris += tris; b.members.push(idx);
    });
    for (const b of batches.values()) {
      const pos = new Float32Array(b.tris * 9), nor = new Float32Array(b.tris * 9), edges = [], ranges = [];
      let k = 0;
      for (const idx of b.members) {
        const d = this.items[idx], first = k / 9;
        for (const f of d.faces) {
          const P = f.pts, n = faceNormal(P);
          for (let i = 1; i < P.length - 1; i++) for (const q of [P[0], P[i], P[i + 1]]) { pos[k] = q[0]; pos[k + 1] = q[1]; pos[k + 2] = q[2]; nor[k] = n[0]; nor[k + 1] = n[1]; nor[k + 2] = n[2]; k += 3; }
        }
        ranges.push([first, k / 9 - first, idx]);
        partEdges(d.faces, edges);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      const m = new THREE.Mesh(g, this.mat(b.colour, b.opacity));
      m.userData = { layer: b.layer, ranges };
      m.visible = !this.hidden.has(b.layer);
      const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(edges, 3));
      const lines = new THREE.LineSegments(eg, this.edgeMat); lines.userData = { layer: b.layer };
      lines.visible = m.visible;
      this.group.add(m, lines);
    }
    if (!keepView) {
      const { min, max } = res.bounds, c = min.map((v, i) => (v + max[i]) / 2), r = Math.hypot(...max.map((v, i) => v - min[i]));
      this.controls.target.set(c[0], c[1], c[2]);
      this.camera.position.set(c[0] - r * 0.8, c[1] - r * 1.1, c[2] + r * 0.6);
      this.controls.update();
    }
    this.resize();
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
    const far = Math.max(8500, Math.hypot(...hi.map((v, k) => v - lo[k])) * 1.7) / Math.hypot(...from) / Math.min(1, this.camera.aspect);
    this.controls.target.set(c[0], c[1], c[2]);
    this.camera.position.set(c[0] + from[0] * far, c[1] + from[1] * far, c[2] + from[2] * far);
    this.controls.update();
    this.el.dataset.eye = this.camera.position.toArray().map(Math.round).join(' ');
    this.cutAt(cut);
  }

  /** Leave out everything above z (mm), or show the whole house (null). @param {number | null} z */
  cutAt(z) {
    this.renderer.clippingPlanes = z == null ? [] : [new THREE.Plane(new THREE.Vector3(0, 0, -1), z)];
    this.el.dataset.cut = z == null ? '' : String(Math.round(z));
    this.redraw();
  }

  /** A pane in every opening, so doors and windows can be seen and picked. @param {{ ref: any, loop: number[][] }[]} list */
  setPanes(list) {
    for (const m of this.panes.children) /** @type {any} */ (m).geometry.dispose();
    this.panes.clear();
    for (const { ref, loop } of list) { const m = this.face(loop, this.paneMat); m.userData = { ref }; this.panes.add(m); }
    this.panes.visible = !this.hidden.has('other');
    this.redraw();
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
    this.redraw();
  }
}
