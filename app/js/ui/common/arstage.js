// A model in mm with z up (a house, a cupboard) for augmented reality: what the 3D view shows, in a scene of its own for the camera of the
// phone (common/ar.js), and as a file for an iPhone. With a renderer of its own, so the 3D view stays as it is.
// This file is the same in every app that has it (npm run common).
import * as THREE from 'three';
import { Ar, arKind, noAr, usdz } from './ar.js';
import { t } from './i18n.js';

const esc = (/** @type {any} */ s) => String(s ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/**
 * What the app gives.
 * @typedef {object} Thing
 * @property {{ geometry: any, material: any, matrix?: any, layer?: string }[]} items the meshes of the 3D view
 * @property {{ min: number[], max: number[] }} box @property {number[][]} [outline] the walls in the plan, to line up by; else the box
 * @property {number} [ground] the height that lies on the ground, else the lowest point @property {number} [low] in true size nothing shows below this: it is in the ground
 * @property {string[]} [frame] the layers that stay with "Only the frame" @property {string[]} [spare] the layers an iPhone can do without when there is too much
 */
const MOST = 50_000; // triangles for an iPhone: the file is text, and the phone has to read it

/** The meshes as a few, one per material and layer, in metres with y up: x to the right of the plan, z down it. @param {Thing} thing @param {{ still?: boolean, without?: string[], flat?: number | null }} [o] flat: nothing below this height */
export function bake({ items, box, ground = box.min[2] }, { still = false, without = [], flat = null } = {}) {
  const out = new THREE.Group(), to = new THREE.Matrix4().makeRotationX(-Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(0.001, 0.001, 0.001)).multiply(new THREE.Matrix4().makeTranslation(-box.min[0], -box.max[1], -ground));
  /** @type {Map<string, any>} */ const piles = new Map(), v = new THREE.Vector3(), N = new THREE.Matrix3();
  for (const { geometry, material: m, matrix, layer = '' } of items) {
    if (without.includes(layer)) continue;
    const both = m.side === THREE.DoubleSide, key = [m.color.getHexString(), m.opacity, m.map?.uuid, layer, both].join('|'), at = matrix ? to.clone().multiply(matrix) : to, g = geometry.index ? geometry.toNonIndexed() : geometry, a = g.attributes;
    if (!piles.has(key)) piles.set(key, { m, both, layer, pos: [], nor: [], uv: [], col: [] });
    const p = piles.get(key); N.getNormalMatrix(at); if (!a.normal) g.computeVertexNormals();
    const add = (/** @type {number} */ i, /** @type {number} */ s) => {
      v.fromBufferAttribute(a.position, i).applyMatrix4(at); p.pos.push(v.x, flat == null ? v.y : Math.max(flat, v.y), v.z);
      v.fromBufferAttribute(a.normal, i).applyMatrix3(N).normalize(); p.nor.push(v.x * s, v.y * s, v.z * s);
      if (m.map) p.uv.push(a.uv?.getX(i) ?? 0, a.uv?.getY(i) ?? 0); if (!still) { const c = m.vertexColors && a.color ? a.color.getX(i) : 1; p.col.push(c, c, c); }
    };
    for (let i = 0; i < a.position.count; i += 3) { for (const k of [i, i + 1, i + 2]) add(k, 1); if (still && both) for (const k of [i, i + 2, i + 1]) add(k, -1); } // the viewer of an iPhone shows only the front of a face
    if (g !== geometry) g.dispose();
  }
  for (const { m, both, layer, pos, nor, uv, col } of piles.values()) {
    const g = new THREE.BufferGeometry(); for (const [k, list, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) if (list.length) g.setAttribute(k, new THREE.Float32BufferAttribute(list, n));
    const look = { color: m.color, map: m.map ?? null, transparent: m.opacity < 1, opacity: m.opacity };
    const x = new THREE.Mesh(g, still ? new THREE.MeshStandardMaterial({ ...look, roughness: 1, metalness: 0 }) : new THREE.MeshLambertMaterial({ ...look, vertexColors: true, side: both ? THREE.DoubleSide : THREE.FrontSide, depthWrite: m.opacity >= 1 }));
    x.castShadow = m.opacity >= 1; x.receiveShadow = true; x.userData.layer = layer; out.add(x);
  }
  return out;
}

/** The sides of an outline in metres on the plan of the box (y down): the ends of what lies furthest to the front, the back, the left and the right. @param {number[][]} outline mm, y up @param {{ min: number[], max: number[] }} box @returns {Record<string, number[][]>} */
export function sidesOf(outline, box) {
  const P = outline.map(([x, y]) => [(x - box.min[0]) / 1000, (box.max[1] - y) / 1000]), side = (/** @type {number} */ k, /** @type {1 | -1} */ way) => {
    const far = Math.max(...P.map((p) => p[k] * way)), on = P.filter((p) => p[k] * way > far - 0.002).sort((a, b) => a[1 - k] - b[1 - k]); return [on[0], on[on.length - 1]];
  };
  return { front: side(1, 1), back: side(1, -1), left: side(0, -1), right: side(0, 1) };
}

/** The lowest point that shows, in the metres of the model. @param {any} model what bake() gives */
function lowest(model) {
  let y = Infinity;
  for (const m of model.children) if (m.visible) { m.geometry.boundingBox ?? m.geometry.computeBoundingBox(); y = Math.min(y, m.geometry.boundingBox.min.y); }
  return Number.isFinite(y) ? y : 0;
}

/** The model in the room, as common/ar.js wants it. */
export class Stage {
  /** @param {Thing} thing */
  constructor(thing) {
    const { box, ground = box.min[2], low = null } = thing, [w, d, h] = [0, 1, 2].map((i) => (box.max[i] - box.min[i]) / 1000);
    this.thing = thing; this.size = { w, h: d }; this.tall = h; this.low = low == null ? null : (low - ground) / 1000 - 0.005;
    this.outline = (thing.outline ?? [[box.min[0], box.min[1]], [box.max[0], box.min[1]], [box.max[0], box.max[1]], [box.min[0], box.max[1]]]); this.sides = sidesOf(this.outline, box);
    /** @type {any} */ this.ar = null; this.bones = false;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); this.dom = this.renderer.domElement; this.renderer.localClippingEnabled = true; this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(60, 1, 0.03, 500); this.scene.add(new THREE.HemisphereLight('#f2f7ff', '#a79c86', 1.75));
    this.world = new THREE.Group(); this.world.visible = false; this.scene.add(this.world);
    this.model = bake(thing); this.world.add(this.model);
    this.r = Math.hypot(w, d, h) * 0.6 + 0.2; this.sun = new THREE.DirectionalLight('#fff1da', 2.6); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.bias = -0.0006;
    this.sun.position.set(w / 2 + this.r, h / 2 + 1.4 * this.r, d / 2 + this.r); this.sun.target.position.set(w / 2, h / 2, d / 2); this.world.add(this.sun, this.sun.target);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(w + 2 * h, d + 2 * h).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.3 })); this.floor.position.set(w / 2, 0.002, d / 2); this.floor.receiveShadow = true; this.world.add(this.floor);
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); this.shade(1);
  }
  /** What goes with this moment. */
  dress() {
    const { ar } = this, real = ar.mode === 'real'; this.model.visible = this.floor.visible = !ar.bare; if (ar.edge) ar.edge.visible = ar.bare;
    for (const m of this.model.children) m.visible = !this.bones || !this.thing.frame || this.thing.frame.includes(m.userData.layer);
    this.model.position.y = real ? 0 : -lowest(this.model); // on a table it stands on its lowest point that shows
    for (const m of this.model.children) m.material.clippingPlanes = real && this.low != null ? [this.plane] : null; // only the model: the ring one aims with can be lower
    this.renderer.shadowMap.needsUpdate = true;
  }
  /** The model lies at this height: what is below the ground does not show. @param {number} y */
  level(y) { this.plane.constant = -(y + (this.low ?? 0)); }
  /** The light for this scale. @param {number} scale */
  shade(scale) {
    const c = this.sun.shadow.camera, r = this.r * scale; Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 0.1 * r, far: 4 * r }); c.updateProjectionMatrix();
    this.sun.shadow.normalBias = 0.025 * scale; this.renderer.shadowMap.needsUpdate = true;
  }
  breathe() {}
  dispose() { this.scene.traverse((/** @type {any} */ o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.sun.shadow.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}

/** @type {Record<string, () => string>} */
const HINTS = {
  real: () => t('The lines show where it comes. Tap to put it down; you can still move it after that.'), table: () => t('Aim at a table or the floor and tap to put it there.'),
  placed: () => t('Drag to move it, turn it with two fingers.'), sized: () => t('Drag to move it; with two fingers you turn it and change its size.'),
  guess: () => t('The ground is not found yet, so the height is a guess. Tap to put it down; it corrects itself when the ground is found.'),
};
export class ModelAr extends Ar {
  get hints() { return HINTS; }
  targets() { return [{ id: 'front', name: t('Front side') }, { id: 'back', name: t('Back side') }, { id: 'left', name: t('Left side') }, { id: 'right', name: t('Right side') }].filter(({ id }) => { const [p, q] = this.view.sides[id]; return Math.hypot(q[0] - p[0], q[1] - p[1]) >= 0.3; }); } // smaller gives no direction
  /** @param {string} id */ side(id) { const [p, q] = this.view.sides[id]; return { p, q, edge: false }; }
  drawing() { const { box } = this.view.thing, { w, h } = this.size; return `<rect class="plot" width="${w}" height="${h}"/><polygon points="${this.view.outline.map((/** @type {number[]} */ [x, y]) => `${(x - box.min[0]) / 1000},${(box.max[1] - y) / 1000}`).join(' ')}"/>`; }
  outlines() { const { left: [a], right: [b], front: [c], back: [e] } = this.view.sides, w = b[0] - a[0], h = c[1] - e[1]; return [{ x: a[0] + w / 2, y: e[1] + h / 2, w, h }]; }
  more() { return `${this.view.thing.frame ? `<label><input type="checkbox"> ${esc(t('Only the frame'))}</label>` : ''}<p class="small">${esc(t('For a first look: a phone is easily some centimetres off. Do not measure or set out with it.'))}</p>`; }
  /** @param {HTMLElement} el */ wire(el) { el.querySelector('[type=checkbox]')?.addEventListener('change', (e) => { this.view.bones = /** @type {any} */ (e.target).checked; this.view.dress(); }); }
  /** @param {any} p @param {number} y */ lie(p, y) { this.view.level(y); super.lie(p, y); }
  /** @param {string} text */ tell(text) { this.o.tell(text); }
}

/** The model as one still group for an iPhone, its middle (on a table) or its front (in true size) in the origin. @param {Thing} thing @param {number | null} size metres, or null for true size */
export function still(thing, size) {
  const { box, ground = box.min[2], low } = thing, w = (box.max[0] - box.min[0]) / 1000, d = (box.max[1] - box.min[1]) / 1000, flat = !size && low != null ? (low - ground) / 1000 - 0.01 : null;
  const many = thing.items.reduce((n, { geometry: g }) => n + (g.index ?? g.attributes.position).count / 3, 0) > MOST, root = bake(thing, { still: true, without: many ? thing.spare : [], flat });
  const scale = size ? size / Math.max(w, d) : 1; root.scale.setScalar(scale); root.position.set((-w / 2) * scale, size ? -lowest(root) * scale : 0, (size ? -d / 2 : -d) * scale);
  const out = new THREE.Group().add(root); out.updateMatrixWorld(true); // the exporter reads the matrices, and does not make them
  return out;
}

/** The choice of a size on an iPhone, which opens the model only from a link that is pressed itself. @param {Thing} thing @param {{ exporter: () => Promise<any>, icon: string, name: string }} o */
function offerStill(thing, { exporter, icon, name }) {
  const box = document.createElement('dialog'); box.className = 'ar-still'; /** @type {string | null} */ let url = null;
  box.innerHTML = `<h2>${esc(t('Augmented reality'))}</h2><p>${esc(t('A still model for the viewer of your iPhone or iPad. Choose a size:'))}</p><div class="row"><button type="button" data-size="0.8">${esc(t('On the table'))}</button> <button type="button" data-size="0">${esc(t('True size'))}</button></div><p class="armodel" role="status"></p><div class="row"><button type="button" data-close>${esc(t('Close'))}</button></div>`;
  const out = /** @type {HTMLElement} */ (box.querySelector('.armodel')), sizes = /** @type {HTMLButtonElement[]} */ ([...box.querySelectorAll('[data-size]')]), drop = (/** @type {string | null} */ u) => { if (u) setTimeout(() => URL.revokeObjectURL(u), 60_000); }; // the viewer may still be reading
  const make = async (/** @type {number} */ size) => {
    for (const b of sizes) b.disabled = true; out.textContent = t('The model is being made…'); await new Promise((ok) => setTimeout(ok, 30));
    try {
      const file = await usdz(still(thing, size || null), await exporter()); drop(url); url = null; if (!box.isConnected) return;
      url = URL.createObjectURL(file); out.innerHTML = `<a rel="ar" href="${url}#allowsContentScaling=${size ? 1 : 0}" download="${esc(name)}.usdz" aria-label="${esc(t('Augmented reality'))}"><img src="${esc(icon)}" alt="" width="48" height="48"></a> <span>${esc(t('Tap the picture to open the camera.'))}</span>`;
    } catch (e) { console.warn(e); out.textContent = t('The model could not be made.'); }
    for (const b of sizes) b.disabled = false;
  };
  for (const b of sizes) b.addEventListener('click', () => make(Number(b.dataset.size)));
  box.querySelector('[data-close]')?.addEventListener('click', () => box.close()); box.addEventListener('close', () => { drop(url); box.remove(); });
  document.body.append(box); box.showModal();
}

/**
 * The button for augmented reality. Where a device cannot do it, it says which can.
 * @param {HTMLButtonElement} button @param {{ thing: () => Thing | null, tell: (text: string) => void, exporter: () => Promise<any>, icon: string, name: string }} o
 */
export async function offerAr(button, o) {
  const kind = await arKind(); if (!kind) { noAr(button); return; }
  /** @type {any} */ let busy = null;
  button.hidden = false; button.addEventListener('click', async () => {
    if (busy) return;
    const thing = o.thing(); if (!thing?.items.length) return;
    if (kind === 'model') { offerStill(thing, o); return; }
    busy = true;
    try { const stage = new Stage(thing); stage.ar = new ModelAr(stage, { tell: o.tell, onReady: () => stage.dress(), onEnd: () => { busy = null; stage.dispose(); } }); await stage.ar.start(); }
    catch (e) { console.warn(e); busy = null; o.tell(t('Augmented reality does not start. Allow the camera, and check that the phone has Google Play Services for AR.')); }
  });
}
