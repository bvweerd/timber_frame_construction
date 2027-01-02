// Something of the plan in augmented reality. Android (Chrome with ARCore) draws it live over the camera with WebXR: in true size or as a
// model on the table. Lines show where it comes, one tap puts it down, and then it goes along with the fingers; two corners of something that is
// really there line it up. An iPhone has no WebXR: it gets a still model (USDZ) for its own viewer. The picture of the camera stays in the
// device: the page never gets to see it. What is laid down is up to the app (a class that extends Ar).
// This file is the same in every app that has it (npm run common).
import * as THREE from 'three';
import { inFront, onPoints, onTable, inRoom, moved, dragged } from './align.js';
import { t } from './i18n.js';
import { host } from './host.js';
import { tell } from './install.js';

const esc = (/** @type {any} */ s) => String(s ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** 'live', 'model' or null: what this device can do. */
export async function arKind() {
  try { if (await /** @type {any} */ (navigator).xr?.isSessionSupported('immersive-ar')) return 'live'; } catch { /* not allowed here */ }
  return document.createElement('a').relList?.supports?.('ar') ? 'model' : null;
}
/** A button that stays away tells nobody why: where it cannot be done, it says what can. Not in Nextcloud, where the page is in a frame. @param {HTMLElement} button */
export function noAr(button) {
  if (host) return;
  button.hidden = false;
  button.onclick = () => tell(t('Augmented reality'), [t('Android: Chrome, on a phone with Google Play Services for AR.'), t('iPhone or iPad: Safari.')], t('This device or browser cannot show it. Share a link to your plan, and open it on a device that can.'), 'ul');
}
/** @type {Record<string, () => string>} the same in every app; the rest says the app (hints) */
const HINT = {
  look: () => t('Point the camera at the ground and move it slowly.'), lost: () => t('The phone does not know yet where it is. Move it slowly and point at something with a pattern.'),
  one: () => t('Aim at corner 1 of the drawing and tap.'), two: () => t('Now aim at corner 2 and tap.'), pick: () => t('Choose something that is really there. You then point at two of its corners.'),
};
const STIR = Math.cos((1.2 * Math.PI) / 180); // a finger that only rests on the screen moves nothing
const WAIT = 3000, HOLD = 1.4; // ms before guessing where the ground is; metres a phone is held above it
const FAR = 40; // metres: where a finger points at the horizon the ground is nowhere

/**
 * What is laid in the room. The app says by a class of its own (extends Ar) what there is to lay down and how it is called.
 * view: { renderer, scene, camera, world, dom, dress(), shade(scale), breathe(now) }. `world` is a group in metres with the plan level: x to
 * the right, z down the plan, y up; dress() shows what belongs to this moment (`ar.bare`: only the lines), shade() sets the light for a scale.
 */
export class Ar {
  /** @param {any} view @param {any} o onReady: the session runs, onEnd: it is over, and what the class of the app wants to know */
  constructor(view, o) {
    /** @type {any} */ this.view = view; /** @type {any} */ this.o = o; this.onReady = o.onReady; this.onEnd = o.onEnd; /** @type {string} 'real' or 'table' */ this.mode = 'real';
    /** @type {any} the first corner */ this.first = null; /** @type {any} */ this.points = null; /** @type {any} { x, z, turn, scale } */ this.place = null; this.y = 0; this.placed = false; this.over = false; this.stopping = false; this.ready = false;
    /** @type {any} the hint that is shown */ this.hint = ''; /** @type {any} */ this.hand = null; /** @type {any} */ this.grip = null; /** @type {any} */ this.rest = null; /** @type {any} how it stood */ this.old = null; /** @type {Map<any, boolean>} */ this.warmed = new Map();
    /** @type {any} */ this.session = null; /** @type {any} */ this.source = null; /** @type {any} */ this.eyes = null; /** @type {any} */ this.spot = null; /** @type {number | null} */ this.floor = null; /** @type {number | null} */ this.since = null; this.guessed = false; this.picking = false; this.onPanel = false;
    /** @type {any} */ this.ring = null; /** @type {any} */ this.corner = null; /** @type {any} */ this.edge = null; /** @type {any} */ this.turning = 0; /** @type {any} */ this.lost = null;
    this.panel();
  }

  // --- what the app says -------------------------------------------------------------------------------------------------
  /** The size of the plan in metres. @returns {{ w: number, h: number }} */ get size() { return this.view.size; }
  /** The texts of this app: real, table, placed, sized, guess (and edge). @returns {Record<string, () => string>} */ get hints() { return {}; }
  /** What can be pointed at to line up. @returns {{ id: string, name: string }[]} */ targets() { return []; }
  /** Its two corners; edge: the second is anywhere along that line. @param {string} _id @returns {{ p: number[], q: number[], edge: boolean }} */ side(_id) { return { p: [0, this.size.h], q: [this.size.w, this.size.h], edge: true }; }
  /** The small drawing that goes with it, as svg. @param {string} _id */ drawing(_id) { return ''; }
  /** The point of the plan that comes where one aims. @returns {number[]} */ near() { return [this.size.w / 2, this.size.h]; }
  /** Rectangles that show as lines while aiming: middle, size and turn in degrees. @returns {{ x: number, y: number, w: number, h: number, rot?: number }[]} */ outlines() { return []; }
  /** More under More, as html, and what makes it work. */ more() { return ''; }
  /** @param {HTMLElement} _el */ wire(_el) {}
  /** @param {string} text */ tell(text) { console.warn(text); }
  /** Which light there is: the phone prepares each once. @returns {any} */ get light() { return this.mode === 'real'; }

  // --- the panel over the camera -----------------------------------------------------------------------------------------
  panel() {
    const el = this.el = document.createElement('div'), b = (/** @type {string} */ act, /** @type {string} */ text, /** @type {boolean} */ on = undefined) => `<button type="button" class="btn" data-ar="${act}"${on == null ? '' : ` aria-pressed="${on}"`}>${esc(text)}</button>`, fine = (/** @type {string} */ act, /** @type {string} */ sign, /** @type {string} */ text) => `<button type="button" class="btn" data-by="${act}" title="${esc(text)}" aria-label="${esc(text)}">${sign}</button>`; el.id = 'ar';
    // no <select>: the list of the browser does not open over the camera
    el.innerHTML = `<div class="arhint"><p role="status"></p><svg hidden></svg></div><div class="arbar">
      <div class="row arfine" hidden>${fine('left', '⟲', t('Turn left'))}${fine('right', '⟳', t('Turn right'))}${fine('up', '↑', t('Higher'))}${fine('down', '↓', t('Lower'))}${fine('small', '−', t('Smaller'))}${fine('big', '+', t('Larger'))}${b('line', t('Line up exactly'))}</div>
      <div class="row arback" hidden>${b('again', t('Place again'))}${b('undo', t('Undo'))}</div>
      <div class="row arpick" hidden>${this.targets().map((o) => `<button type="button" class="btn" data-on="${esc(o.id)}">${esc(o.name)}</button>`).join('')}</div>
      <div class="row">${b('real', t('True size'), true)}${b('table', t('On the table'), false)}${b('stop', t('Stop'))}</div>
      <details><summary>${esc(t('More'))}</summary>${this.more()}</details></div>`;
    // a touch on the panel is not a touch on the ground
    el.querySelector('.arbar').addEventListener('beforexrselect', (e) => e.preventDefault());
    for (const k of 'pointerdown pointerup pointercancel'.split(' ')) el.querySelector('.arbar').addEventListener(k, () => { this.onPanel = k === 'pointerdown'; }); // a second finger there reports itself as one on the ground
    el.addEventListener('click', (e) => {
      const { ar: act, on } = /** @type {any} */ (e.target).closest('button')?.dataset ?? {};
      if (act === 'stop') this.stop(); else if (act === 'again') this.again(); else if (act === 'undo') this.undo(); else if (act === 'line') this.choose(); else if (on != null) this.lineUp(on);
      else if (act) { this.mode = act; this.floor = null; for (const x of /** @type {NodeListOf<HTMLElement>} */ (el.querySelectorAll('[aria-pressed]'))) x.setAttribute('aria-pressed', String(x.dataset.ar === act)); this.again(); }
    });
    // a little at a time, for as long as the finger stays
    const stop = () => { clearInterval(this.turning); };
    for (const x of /** @type {NodeListOf<HTMLElement>} */ (el.querySelectorAll('[data-by]'))) { x.addEventListener('pointerdown', () => { stop(); this.keep(); this.nudge(x.dataset.by); this.turning = setInterval(() => this.nudge(x.dataset.by), 60); }); for (const k of 'pointerup pointercancel pointerleave'.split(' ')) x.addEventListener(k, stop); }
    this.wire(el); document.body.append(el);
  }
  /** @param {string} s @returns {any} */ $(s) { return this.el.querySelector(s); }
  say(k) { if (this.hint !== k) { this.hint = k; this.$('p').textContent = ({ ...HINT, ...this.hints }[k] ?? HINT.look)(); } }
  /** Show what goes with this moment: the fine tuning once it stands, the drawing while pointing at corners. */
  tools(pick = false) { this.picking = pick; this.$('.arfine').hidden = !this.placed || pick; this.$('.arpick').hidden = !pick; this.$('[data-ar=line]').hidden = this.mode === 'table'; for (const k of ['small', 'big']) this.$(`[data-by=${k}]`).hidden = this.mode !== 'table'; this.$('.arback').hidden = pick || !(this.placed || this.points); this.$('[data-ar=undo]').hidden = !this.old; this.$('svg').toggleAttribute('hidden', !this.points); }
  /** Remember how it stood, for Undo. */
  keep() { this.old = this.placed ? { place: this.place, y: this.y, guessed: this.guessed } : null; this.tools(); }
  undo() { const o = this.old; if (!o) return; this.first = this.points = this.hand = this.old = null; this.placed = true; this.guessed = o.guessed; this.view.dress(); this.lie(o.place, o.y); this.tools(); }
  again() { this.first = this.points = this.place = this.hand = this.old = null; this.placed = false; this.view.world.visible = false; this.view.dress(); this.tools(); }
  choose() { this.hand = null; this.tools(true); }
  /** Point at two corners of something that is there. @param {string} id */
  lineUp(id) {
    const { p, q, edge } = this.side(id), { w, h } = this.size;
    this.keep(); const { old } = this; this.again(); this.old = old; this.points = { p, q, edge };
    const m = Math.max(w, h) * 0.09, svg = this.$('svg'), dot = (/** @type {number[]} */ [x, y], /** @type {number} */ n) => `<circle cx="${x}" cy="${y}" r="${m * 0.75}"/><text x="${x}" y="${y}" font-size="${m * 1.1}" dy=".35em" text-anchor="middle">${n}</text>`;
    svg.setAttribute('viewBox', `${-m} ${-m} ${w + 2 * m} ${h + 2 * m}`); svg.innerHTML = `${this.drawing(id)}${dot(p, 1)}${dot(q, 2)}`;
    this.tools();
  }

  // --- the session ---------------------------------------------------------------------------------------------------------
  async start() {
    const { renderer: r, scene } = this.view;
    try {
      const s = this.session = await /** @type {any} */ (navigator).xr.requestSession('immersive-ar', { requiredFeatures: 'hit-test dom-overlay'.split(' '), domOverlay: { root: this.el } });
      if (this.stopping) { await s.end().catch(() => {}); this.end(); return; } // Stop was pressed while the phone still asked for the camera
      r.setAnimationLoop((now, frame) => {
        if (frame && this.ready) try { this.frame(now, frame); } catch (e) { if (this.hint !== e) { console.warn(e); this.hint = e; this.$('p').textContent = t('Something goes wrong here: {what}', { what: e.message }); } } // else there is only the camera, and nobody knows why
      }); // before the session: three.js then stops the loop of the page itself
      r.xr.setFramebufferScaleFactor(0.8); r.xr.enabled = true; r.xr.setReferenceSpaceType('local'); await r.xr.setSession(s);
      s.addEventListener('end', () => this.end()); // after three.js, which gives the canvas back first
      this.lost = () => { this.tell(t('The phone has too little memory for this in augmented reality.')); this.stop(); }; this.view.dom.addEventListener('webglcontextlost', this.lost);
      const ring = (color) => { const x = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.09, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, depthTest: false, toneMapped: false })); x.visible = false; x.renderOrder = 9; scene.add(x); return x; };
      this.fence();
      this.ring = ring('#ffffff'); this.corner = ring('#ff5a1f');
      s.addEventListener('select', () => this.tap());
      s.addEventListener('selectstart', (e) => { if (this.placed && !this.picking) { this.hand = e.inputSource; this.grip = this.rest = null; } }); // only for the first finger: Chrome tells of the others in inputSources
      s.addEventListener('selectend', (e) => { if (this.hand === e.inputSource) this.hand = null; });
      this.again(); this.say('look'); this.since = null; this.onReady(); this.ready = true; // the light things first: the search for the ground may take long to come
      this.eyes = await s.requestReferenceSpace('viewer'); const source = await s.requestHitTestSource({ space: this.eyes }); if (this.stopping || this.over) try { source.cancel(); } catch { /* gone already */ } else this.source = source;
    } catch (e) { if (this.over || (this.stopping && this.lost)) return; if (this.session) await this.session.end().catch(() => {}); this.end(); if (!this.stopping) throw e; } // stopped while starting: the event 'end' does the rest
  }
  /** The search for the ground goes first: on a session that is over Chrome may refuse to cancel it. */
  stop() { if (this.stopping) return; this.stopping = true; const { source } = this; this.source = null; try { source?.cancel(); } catch { /* gone already */ } this.session?.end().catch((e) => console.warn(e)); } // the event 'end' cleans up: three.js draws in the session until then
  end() {
    if (this.over) return;
    this.over = true; clearInterval(this.turning); const { renderer: r, scene } = this.view;
    r.setAnimationLoop(null); r.xr.enabled = false; this.source = null; if (this.lost) this.view.dom.removeEventListener('webglcontextlost', this.lost);
    for (const x of [this.ring, this.corner]) if (x) { scene.remove(x); x.material.dispose(); x.geometry.dispose(); }
    if (this.edge) { this.view.world.remove(this.edge); this.edge.traverse((x) => { x.geometry?.dispose(); x.material?.dispose(); }); }
    this.el.remove(); this.onEnd();
  }
  /** The edge of the plan and what is in it as lines on the ground. While aiming there is only this: all of it is too much for the first pictures of a phone. */
  fence() {
    const { w, h } = this.size, m = new THREE.MeshBasicMaterial({ color: '#ff5a1f', toneMapped: false }), bar = (W, H, x, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(W, 0.03, H), m); b.position.set(x, 0.015, z); return b; }, t_ = Math.max(0.04, Math.max(w, h) * 0.003);
    const box = (W, H) => [bar(W, t_, 0, -H / 2), bar(W, t_, 0, H / 2), bar(t_, H, -W / 2, 0), bar(t_, H, W / 2, 0)], plot = new THREE.Group().add(...box(w, h)); plot.position.set(w / 2, 0, h / 2); this.edge = new THREE.Group().add(plot);
    for (const o of this.outlines()) { const g = new THREE.Group().add(...box(o.w, o.h)); g.position.set(o.x, 0, o.y); g.rotation.y = (-(o.rot || 0) * Math.PI) / 180; this.edge.add(g); }
    this.view.world.add(this.edge);
  }
  /** Level ground where one aims, as { x, y, z }; the nearest of what the phone found, so not a wall. */
  ground(frame, space) { if (!this.source) return null; for (const r of frame.getHitTestResults(this.source)) { const x = r.getPose(space)?.transform; if (x && x.matrix[5] > 0.8) return x.position; } return null; }
  /** Grass, shade or dusk: the phone may take long to find the ground. Then about where it must be, ahead of who looks. */
  guess(frame, space) {
    const m = frame.getViewerPose(space)?.transform.matrix; if (!m) return null;
    const table = this.mode === 'table', y = this.floor ?? (table ? m[13] - 0.5 : -HOLD), l = Math.hypot(m[8], m[10]) || 1, down = m[9], far = Math.min(table ? 1.5 : 5, Math.max(table ? 0.6 : 1.5, down > 0.05 ? ((m[13] - y) / down) * l : Infinity));
    return { x: m[12] - (m[8] / l) * far, y, z: m[14] - (m[10] / l) * far };
  }
  frame(now, frame) {
    const { view, points, first } = this, { renderer: r } = view, space = r.xr.getReferenceSpace(), found = !this.placed || this.guessed ? this.ground(frame, space) : null;
    if (found && !this.placed) this.floor = found.y; // where it was found last is a better guess
    if (found || this.placed) this.since = now; else this.since ??= now;
    if (this.placed && found && this.guessed) { if (!this.hand) { const under = frame.getViewerPose(space)?.transform.position.y - found.y, [least, most] = this.mode === 'real' ? [0.7, 2.3] : [0.15, 2.3]; if (under > least && under < most) { this.guessed = false; this.floor = found.y; if (this.old?.guessed) Object.assign(this.old, { y: found.y, guessed: false }); this.lie(this.place, found.y); } } }
    this.spot = this.placed ? null : found ?? (!points && now - this.since > WAIT ? this.guess(frame, space) : null); if (!this.placed) this.guessed = !found;
    this.ring.visible = !!this.spot; this.corner.visible = !!first && !this.placed; if (first) this.corner.position.copy(first);
    if (this.spot) {
      this.ring.position.copy(this.spot); const at = [this.spot.x, this.spot.z], e = r.xr.getCamera().position, eye = [e.x, e.z];
      this.lie(points ? first && onPoints(points.p, points.q, [first.x, first.z], at, points.edge) : this.mode === 'table' ? onTable(this.size, at, eye) : inFront(this.near(), at, eye), first?.y ?? this.spot.y);
    } else if (this.placed && this.hand) this.drag(frame, space);
    this.say(this.picking ? 'pick' : this.placed ? (this.mode === 'table' ? 'sized' : 'placed') : points && first ? (points.edge ? 'edge' : 'two') : !this.spot ? (now - this.since > WAIT + 1500 && !frame.getViewerPose(space) ? 'lost' : 'look') : points ? 'one' : this.guessed ? 'guess' : this.mode);
    if (this.spot && view.world.visible) this.warm();
    view.breathe(now); r.render(view.scene, view.camera);
  }
  /** Have the phone prepare the real thing while aiming; else the picture stands still at the tap. The model on the table has other light, so that once more. */
  warm() {
    const { view } = this, kind = this.light; if (this.warmed.has(kind)) return;
    const ready = () => { if (this.warmed.get(kind) === true || this.over) return; this.warmed.set(kind, true); view.dress(); };
    this.warmed.set(kind, false); setTimeout(ready, 6000); view.renderer.compileAsync(view.scene, view.camera).then(ready, ready);
  }
  /** Only lines: while aiming, and until the rest is prepared. */
  get bare() { return !this.placed || this.warmed.get(this.light) === false; }
  /** It goes along with the fingers: where each points at the ground, against where it did when it came down. */
  drag(frame, space) {
    const others = this.onPanel ? [] : [...this.session.inputSources].filter((x) => x !== this.hand && x.targetRayMode === 'screen'), hands = [this.hand, ...others.slice(0, 1)], now = [];
    if (hands.length === 1 && !this.grip) { // on the screen, so that walking with a thumb on it is no movement
      const m = frame.getPose(this.hand.targetRaySpace, this.eyes)?.transform.matrix; if (!m) return;
      const way = [m[8], m[9], m[10]]; this.rest ??= way; if (way.reduce((n, v, i) => n + v * this.rest[i], 0) > STIR) return;
    }
    for (const source of hands) {
      const m = frame.getPose(source.targetRaySpace, space)?.transform.matrix; if (!m) return;
      const far = -(m[13] - this.y) / -m[9]; // the ray goes along -z of the finger, down to the height where it lies
      if (!(m[9] > 0.02) || !(far > 0) || far > FAR) return;
      now.push([m[12] - m[8] * far, m[14] - m[10] * far]);
    }
    if (!this.grip) this.keep();
    if (!this.grip || this.grip.hands.length !== hands.length || hands.some((x, i) => x !== this.grip.hands[i])) { this.grip = { hands, at: now, place: this.place }; return; }
    this.lie(dragged(this.grip.place, this.grip.at, now, this.mode === 'table' ? this.limits : null), this.y);
  }
  /** The model is 0.2 to 3 m. */
  get limits() { const { w, h } = this.size; return [0.2, 3].map((v) => v / Math.max(w, h)); }
  nudge(k) {
    if (!this.placed) return;
    const { w, h } = this.size, mid = inRoom(this.place, [w / 2, h / 2]), by = (0.4 * Math.PI) / 180;
    if (k === 'up' || k === 'down') this.guessed = false; // by hand is not a guess
    if (k === 'up' || k === 'down') this.lie(this.place, this.y + (k === 'up' ? 0.01 : -0.01));
    else if (k === 'small' || k === 'big') { const [least, most] = this.limits, s = this.place.scale; this.lie(moved(this.place, mid, mid, 0, Math.min(most, Math.max(least, s * (k === 'big' ? 1.02 : 0.98))) / s), this.y); } else this.lie(moved(this.place, mid, mid, k === 'left' ? by : -by), this.y);
  }
  /** Lay it down; before the tap it follows where you aim. */
  lie(p, y) {
    const w = this.view.world; w.visible = !!p; if (!p) return;
    this.place = p; this.y = y; w.position.set(p.x, y, p.z); w.rotation.y = p.turn; if (Math.abs(w.scale.x / p.scale - 1) > 1e-6) { w.scale.setScalar(p.scale); this.view.shade(p.scale); }
    if (this.placed) this.view.renderer.shadowMap.needsUpdate = true;
  }
  tap() {
    if (this.picking) { this.tools(); return; } // rather not
    if (this.placed || !this.spot) return;
    if (this.points && !this.first) { this.first = new THREE.Vector3().copy(this.spot); return; }
    if (this.view.world.visible) { this.placed = true; this.first = this.points = this.old = null; this.view.dress(); this.tools(); }
  }
}

/** A file for the viewer of an iPhone. What is in the scene is gone afterwards. @param {any} scene @param {any} exporter USDZExporter of three.js: every app has it in another place */
export async function usdz(scene, exporter) {
  try { return new Blob([await new exporter().parseAsync(scene, { quickLookCompatible: true, maxTextureSize: 256 })], { type: 'model/vnd.usdz+zip' }); } finally { scene.traverse((/** @type {any} */ o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
