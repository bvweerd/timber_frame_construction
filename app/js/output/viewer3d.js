// 3D viewer (three.js): timber parts coloured by group, shapes (piers, roofing, windows) in their own colour; layers
// can be hidden by role. The only output module that needs the DOM (a canvas); loaded by the UI only.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const LAYERS = {
  framing: (d) => d.kind === 'member' && !/^(Cladding|Corner board|Roof boarding|Fascia|Barge|Floor board)/.test(d.name),
  cladding: (d) => /^(Cladding|Corner board|Fascia|Barge)/.test(d.name),
  roof: (d) => /^(Roof boarding|Shingles|Drip edge)/.test(d.name),
  floor: (d) => /^Floor board/.test(d.name),
  other: () => true,
};
const layerOf = (d) => d.layer ?? Object.keys(LAYERS).find((k) => LAYERS[k](d));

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
    new ResizeObserver(() => this.resize()).observe(el);
    const loop = () => { this.controls.update(); this.renderer.render(this.scene, this.camera); requestAnimationFrame(loop); };
    loop();
  }

  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight || 400;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  /** @param {any} res result of run() @param {boolean} [keepView] */
  show(res, keepView = false) {
    for (const m of this.group.children) { /** @type {any} */ (m).geometry.dispose(); }
    this.group.clear();
    const mats = new Map(), mat = (c, o = 1) => { const k = `${c}|${o}`; if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o >= 1 })); return mats.get(k); };
    for (const d of [...res.model.parts, ...res.model.shapes]) {
      const g = new THREE.BufferGeometry(), pos = [];
      for (const f of d.faces) for (let i = 1; i < f.pts.length - 1; i++) pos.push(...f.pts[0], ...f.pts[i], ...f.pts[i + 1]);
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
      const colour = d.kind === 'shape' ? d.colour : res.model.cat.colour(d.group);
      const m = new THREE.Mesh(g, mat(colour, d.opacity ?? 1));
      m.userData = { layer: layerOf(d), name: d.name };
      m.visible = !this.hidden.has(m.userData.layer);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: '#6b5a3e', transparent: true, opacity: 0.35 }));
      m.add(e);
      this.group.add(m);
    }
    if (!keepView) {
      const { min, max } = res.bounds, c = min.map((v, i) => (v + max[i]) / 2), r = Math.hypot(...max.map((v, i) => v - min[i]));
      this.controls.target.set(c[0], c[1], c[2]);
      this.camera.position.set(c[0] - r * 0.8, c[1] - r * 1.1, c[2] + r * 0.6);
    }
    this.resize();
  }

  /** @param {string} layer @param {boolean} visible */
  setLayer(layer, visible) {
    if (visible) this.hidden.delete(layer); else this.hidden.add(layer);
    for (const m of this.group.children) m.visible = !this.hidden.has(m.userData.layer);
  }
}
