// The walk through the house in the 3D view: at the height of the eyes, with the keys, the mouse or two thumbs. An own layer
// lies over the 3D view (#walk), so its keys and pointers never reach the plan editor, undo or the selection in 3D. Where one can
// go is output/walkspace.js, what one sees more is output/walkscene.js; here are the controls and the clock. Nothing is
// drawn or counted while nothing moves.
import { canStand, eyeLimit, furnitureOf, nearest, placesOf, roomAt, standIn, startOf, walk, walkSpace } from '../output/walkspace.js';
import { FINISHED, aim, dress, walkCamera } from '../output/walkscene.js';
import { insidePoly } from '../core/furnishplan.js';
import { drawIcons } from './common/icons.js';
import { key } from './common/host.js';

const ENDS = 'pointerup pointercancel'.split(' ');
const SPEED = 1700, TURN = 1.7, UP = 1.2, EYE = { least: 1200, most: 1900, usual: 1600 };   // mm/s, radians/s, radians
/** The keys: [forward, right, turn left, look up]. WASD by their place on the keyboard. @type {Record<string, number[]>} */
const KEYS = { KeyW: [1, 0, 0, 0], KeyS: [-1, 0, 0, 0], KeyA: [0, -1, 0, 0], KeyD: [0, 1, 0, 0], ArrowUp: [1, 0, 0, 0], ArrowDown: [-1, 0, 0, 0], ArrowLeft: [0, 0, 1, 0], ArrowRight: [0, 0, -1, 0], KeyQ: [0, 0, 1, 0], KeyE: [0, 0, -1, 0], PageUp: [0, 0, 0, 1], PageDown: [0, 0, 0, -1] };
const NARROW = '(max-width: 899px)';   // here the walk covers the page (app.css)
const APPLE = /Mac|iPhone|iPad/.test(navigator.platform);
const esc = (/** @type {string} */ s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** What Esc closes before it ends the walk. */
const OVER = 'dialog[open], :popover-open';

export class Walk {
  /** @param {{ box: HTMLElement, button: HTMLElement, viewer: any, t: (s: string, v?: any) => string }} o */
  constructor({ box, button, viewer, t }) {
    /** @type {HTMLElement} */ this.box = box; /** @type {HTMLElement} */ this.button = button; /** @type {any} */ this.viewer = viewer; this.t = t;
    this.on = false; this.camera = walkCamera(); this.yaw = 0; this.pitch = 0; this.eye = EYE.usual; this.furnished = true;
    /** @type {any} the result of the last run */ this.res = null; /** @type {any} */ this.space = null; /** @type {any} */ this.extra = null; /** @type {any} where the feet are */ this.at = null;
    /** @type {number | null} the height of the camera, following the feet */ this.lens = null; this.now = 0; this.frame = 0; this.ticking = false; this.wired = false;
    /** @type {Set<string>} */ this.keys = new Set(); /** @type {number[]} the pad: forward, right */ this.pad = [0, 0];
    /** @type {any[]} what cannot be reached while the walk covers the page */ this.behind = []; this.scroll = 0; /** @type {string | null} the last key in the list of rooms; null: a pointer */ this.chose = null; this.waits = false;
    try { const k = JSON.parse(localStorage.getItem(key('tfc-walk')) ?? '{}'); if (k.eye >= EYE.least && k.eye <= EYE.most) this.eye = k.eye; if (k.furniture === false) this.furnished = false; } catch { /* the usual ones */ }
    button.addEventListener('click', () => this.enter());
  }

  /** A new result: the button shows when there is something to walk in; during a walk the house changes around the walker. @param {any} res @param {boolean} fresh another project */
  update(res, fresh) {
    this.res = res;
    const name = this.button.querySelector('span'); if (name) name.textContent = res.project.kind === 'house' && res.project.heated !== false ? this.t('Walk through the house') : this.t('Walk through the building');
    if (!this.on) { this.button.hidden = !walkSpace({ ...res, model: { ...res.model, parts: [], shapes: [] } }); return; }
    if (!this.build()) { this.leave(); this.button.hidden = true; return; }
    this.places();
    if (fresh) this.go('start'); else this.settle();
  }

  /** The space and what the walk adds to the view, for the result there is. */
  build() {
    const F = this.furnished ? furnitureOf(this.res.model.layout) : [];
    this.space = walkSpace(this.res, { furniture: F });
    this.strip();
    if (!this.space) return false;
    this.extra = dress(this.res, this.space, F, this.viewer.glass); this.viewer.scene.add(this.extra.group); this.viewer.shade();
    this.box.dataset.furniture = String(F.length);
    return true;
  }

  strip() { if (this.extra) { this.viewer.scene.remove(this.extra.group); this.extra.dispose(); this.extra = null; } }

  /** After a change: where one stood, or the nearest place that is free. */
  settle() {
    if (!canStand(this.space, this.at)) { const p = nearest(this.space, this.at); if (!p) { this.go('start'); return; } this.at = p; }
    this.look();
  }

  enter() {
    if (this.on || !this.res) return;
    this.page();
    if (!this.build()) return;
    this.scroll = window.scrollY; this.on = true; this.box.hidden = false; this.cover(); this.places();
    this.viewer.stroll({ camera: this.camera, look: FINISHED });
    this.go('start'); this.stage().focus({ preventScroll: true });
  }

  leave() {
    if (!this.on) return;
    this.on = false; this.rest(); this.strip(); cancelAnimationFrame(this.frame); this.frame = 0;
    const mine = this.box.contains(document.activeElement);
    this.box.hidden = true; this.box.innerHTML = ''; this.cover();
    this.viewer.stroll(null);
    if (mine) this.button.focus({ preventScroll: true });
  }

  /** On a narrow window the walk covers the page: what lies behind it cannot be reached, and afterwards the page is where it was. */
  cover() {
    const full = this.on && matchMedia(NARROW).matches, was = this.behind.length > 0; if (full === was) return;
    if (full) {
      for (let e = /** @type {HTMLElement} */ (this.box.parentElement); e !== document.body && e.parentElement; e = e.parentElement) this.behind.push(...[.../** @type {any} */ (e.parentElement).children].filter((x) => x !== e && !x.inert && x.id !== 'toast' && !/SCRIPT|STYLE|DIALOG/.test(x.tagName)));
      for (const x of this.behind) x.inert = true;
    } else { for (const x of this.behind) x.inert = false; this.behind = []; window.scrollTo({ top: this.scroll, behavior: 'instant' }); }
  }

  /** Nothing is pressed any more. */
  rest() { this.keys.clear(); this.pad = [0, 0]; const knob = /** @type {HTMLElement | null} */ (this.box.querySelector('.walk-pad i')); if (knob) knob.style.transform = ''; }
  stage() { return /** @type {HTMLElement} */ (this.box.querySelector('.walk-stage')); }

  /** The controls, made when the walk begins. */
  page() {
    const { t, box } = this;
    box.innerHTML = `<div class="walk-stage" tabindex="0" role="application" aria-label="${esc(t('Walk through the building in 3D'))}" aria-describedby="walk-help"></div>
      <div class="walk-bar"><button type="button" class="walk-out" data-icon="close"><span>${esc(t('Leave the walk'))}</span></button>
        <select aria-label="${esc(t('Stand in'))}"></select>
        <details class="walk-more"><summary data-icon="settings" aria-label="${esc(t('Settings of the walk'))}"></summary><div>
          <label><input type="checkbox" ${this.furnished ? 'checked' : ''}> ${esc(t('Show furniture'))}</label>
          <p class="small">${esc(t('A proposal to see the size of the rooms: no part of the design, the lists or the costs. The floor finish, the open doors and steps outside a high door are only drawn here too.'))}</p>
          <label>${esc(t('Eye height'))} <output></output><input type="range" min="${EYE.least}" max="${EYE.most}" step="50" value="${this.eye}"></label></div></details></div>
      <div class="walk-pad" aria-hidden="true"><i></i></div>
      <p class="walk-help" id="walk-help">${esc(matchMedia('(pointer: coarse)').matches ? t('Pad: walk. Drag: look around.') : t('Arrow keys or W A S D: walk and turn. Drag: look around. Page Up and Page Down: look up and down. Shift: faster. Esc: leave.'))}</p>
      <span class="sr" role="status"></span>`;
    drawIcons(box);
    const eye = /** @type {HTMLInputElement} */ (box.querySelector('[type=range]')), out = /** @type {HTMLElement} */ (box.querySelector('output')), said = () => { out.textContent = `${(this.eye / 1000).toLocaleString(document.documentElement.lang || 'en', { minimumFractionDigits: 2 })} m`; eye.setAttribute('aria-valuetext', out.textContent); };
    said();
    eye.addEventListener('input', () => { this.eye = Number(eye.value); said(); this.save(); this.look(); });
    box.querySelector('[type=checkbox]')?.addEventListener('change', (e) => { this.furnished = /** @type {HTMLInputElement} */ (e.target).checked; this.save(); if (this.build()) this.settle(); });
    box.querySelector('.walk-out')?.addEventListener('click', () => this.leave());
    const sel = /** @type {HTMLSelectElement} */ (box.querySelector('select')); this.choice(sel);
    if (!this.wired) { this.wired = true; box.addEventListener('keydown', (e) => this.down(e)); box.addEventListener('keyup', (e) => { this.keys.delete(e.code); this.keys.delete(e.key); }); box.addEventListener('focusout', () => this.keys.clear()); window.addEventListener('blur', () => this.rest());
      matchMedia(NARROW).addEventListener('change', () => this.cover());
      document.addEventListener('keydown', (e) => { if (this.on && e.key === 'Escape' && !e.defaultPrevented && !document.querySelector(OVER)) { e.preventDefault(); this.leave(); } }); }
    this.pointers();
  }

  /** The room chosen: at once with a pointer or from the opened list, after which the keys walk again. Where the arrow keys change a closed list, only with Enter, or on going on to something else. @param {HTMLSelectElement} sel */
  choice(sel) {
    const help = /** @type {HTMLElement} */ (this.box.querySelector('.walk-help')), usual = help.textContent, go = (/** @type {boolean} */ on) => { this.waits = false; help.textContent = usual; this.go(sel.value); if (on) this.stage().focus({ preventScroll: true }); };
    this.waits = false; this.chose = null;
    sel.addEventListener('pointerdown', () => { this.chose = null; });
    sel.addEventListener('keydown', (e) => { if (e.key === 'Enter' && this.waits) { e.preventDefault(); go(true); } else if (!/^(Shift|Alt|Control|Meta|Tab)/.test(e.key)) this.chose = e.altKey ? null : e.key; });
    sel.addEventListener('change', () => { if (APPLE || this.chose == null || /^(Enter| |F4)$/.test(this.chose)) go(true); else { this.waits = true; help.textContent = this.t('Enter: stand there.'); /** @type {HTMLElement} */ (this.box.querySelector('[role=status]')).textContent = help.textContent; } });
    sel.addEventListener('blur', () => { if (this.on && this.waits) go(false); });
  }

  save() { try { localStorage.setItem(key('tfc-walk'), JSON.stringify({ eye: this.eye, furniture: this.furnished })); } catch { /* no room: for this time only */ } }

  /** The rooms to choose from, by storey. */
  places() {
    const { t } = this, P = placesOf(this.space), sel = /** @type {HTMLSelectElement} */ (this.box.querySelector('select')), storeys = [...new Set(P.map((p) => p.storey))];
    const zero = Math.max(0, this.space.levels.findIndex((l) => l.z >= -10)), name = (k) => (k < zero ? t('Basement') : k === zero ? t('Ground storey') : t('Upper storey')), options = (k) => P.filter((p) => p.storey === k).map((p) => `<option value="${esc(p.id)}">${esc(p.name ? t(p.name) : t('Inside'))}</option>`).join('');
    sel.innerHTML = `<option value="" hidden>${esc(t('Stand in'))} …</option><option value="start">${esc(t('At the entrance'))}</option>${storeys.length > 1 ? storeys.map((k) => `<optgroup label="${esc(name(k))}">${options(k)}</optgroup>`).join('') : options(storeys[0])}`;
  }

  /** Stand somewhere else at once. @param {string} id 'start' or one of placesOf */
  go(id) {
    const p = id === 'start' ? startOf(this.space) : standIn(this.space, id);
    if (p) { this.at = { x: p.x, y: p.y, z: p.z }; this.yaw = p.yaw; this.pitch = id === 'start' ? 0 : -0.12; }
    this.lens = null; this.look();
  }

  /** @param {KeyboardEvent} e */
  down(e) {
    if (e.key === 'Escape') { if (document.querySelector(OVER)) return; e.preventDefault(); e.stopPropagation(); this.leave(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) { this.keys.clear(); return; }   // (a Mac tells nothing of a key let go while Cmd is down)
    const on = /** @type {HTMLInputElement} */ (e.target); if (on.tagName === 'SELECT' || (on.type === 'range' && !/^Key/.test(e.code))) return;
    const k = KEYS[e.code] ? e.code : KEYS[e.key] ? e.key : null;
    if (e.key === 'Shift') this.keys.add(e.code);
    if (!k) return;
    e.preventDefault(); e.stopPropagation();
    if (this.calm() && KEYS[k][2]) { if (!e.repeat) { this.yaw += (KEYS[k][2] * Math.PI) / 8; this.look(); } return; }   // turned in steps, not in a sweep
    this.keys.add(k); this.run();
  }

  calm() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }

  /** Dragging looks around; the pad walks. Each has its own pointer, so two thumbs work together. */
  pointers() {
    const stage = this.stage(), pad = /** @type {HTMLElement} */ (this.box.querySelector('.walk-pad')), knob = /** @type {HTMLElement} */ (pad.firstElementChild);
    /** @type {number | null} */ let looks = null, walks = null; let x = 0, y = 0;
    stage.addEventListener('pointerdown', (e) => { if (looks != null) return; looks = e.pointerId; x = e.clientX; y = e.clientY; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', (e) => {
      if (e.pointerId !== looks) return;
      const k = (this.camera.fov * Math.PI) / 180 / Math.max(1, stage.clientHeight) * 1.3;   // the room follows the finger
      this.yaw += (e.clientX - x) * k; this.pitch = Math.max(-UP, Math.min(UP, this.pitch + (e.clientY - y) * k)); x = e.clientX; y = e.clientY; this.look();
    });
    for (const n of ENDS) stage.addEventListener(n, (e) => { if (/** @type {PointerEvent} */ (e).pointerId === looks) looks = null; });
    const to = (/** @type {PointerEvent} */ e) => {
      const r = pad.getBoundingClientRect(), R = r.width / 2, dx = (e.clientX - r.left - R) / R, dy = (e.clientY - r.top - R) / R, l = Math.hypot(dx, dy), k = l > 1 ? 1 / l : 1, dead = l < 0.12;
      this.pad = dead ? [0, 0] : [-dy * k, dx * k]; knob.style.transform = `translate(${dx * k * R * 0.65}px, ${dy * k * R * 0.65}px)`; this.run();
    };
    pad.addEventListener('pointerdown', (e) => { if (walks != null) return; walks = e.pointerId; pad.setPointerCapture(e.pointerId); e.preventDefault(); this.stage().focus({ preventScroll: true }); to(e); });
    pad.addEventListener('pointermove', (e) => { if (e.pointerId === walks) to(e); });
    for (const n of ENDS) pad.addEventListener(n, (e) => { if (/** @type {PointerEvent} */ (e).pointerId === walks) { walks = null; this.pad = [0, 0]; knob.style.transform = ''; } });
  }

  /** What is asked for now: [forward, right, turn left, look up]. */
  asked() {
    const a = [this.pad[0], this.pad[1], 0, 0];
    for (const k of this.keys) (KEYS[k] ?? []).forEach((v, i) => { a[i] += v; });
    const l = Math.hypot(a[0], a[1]); if (l > 1) { a[0] /= l; a[1] /= l; }
    return a;
  }

  /** The clock runs while something is pressed or the eye still rises or sinks. */
  run() {
    if (this.frame || this.ticking || !this.on) return;
    this.now = performance.now();
    const tick = (/** @type {number} */ now) => {
      this.frame = 0; if (!this.on) return;
      const dt = Math.max(0, Math.min(0.25, (now - this.now) / 1000)), [f, r, turn, up] = this.asked(), v = SPEED * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1.9 : 1) * dt;
      this.now = now; this.yaw += turn * TURN * dt; this.pitch = Math.max(-UP, Math.min(UP, this.pitch + up * dt));
      if (f || r) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.at = walk(this.space, this.at, (f * c + r * s) * v, (f * s - r * c) * v); }
      this.ticking = true; const still = this.look(dt); this.ticking = false;
      if (f || r || turn || up || still) this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  /** Put the camera where the walker is and draw. The eye follows a step smoothly, or at once with reduced motion. @param {number} [dt] @returns {boolean} the eye still moves */
  look(dt = 0) {
    const want = this.at.z + Math.min(this.eye, Math.max(900, eyeLimit(this.space, this.at) - this.at.z));
    const far = this.lens == null ? 0 : want - this.lens, moving = Math.abs(far) > 2 && !this.calm();
    this.lens = moving ? /** @type {number} */ (this.lens) + far * (1 - Math.exp(-9 * dt)) : want;
    const { x, y } = this.at; aim(this.camera, [x, y, this.lens], this.yaw, this.pitch); this.extra?.lamp.position.set(x, y, this.lens + 500);
    this.box.dataset.at = [x, y, this.at.z].map(Math.round).join(' '); this.box.dataset.yaw = this.yaw.toFixed(3);
    this.viewer.redraw(); this.where();
    if (moving) this.run();
    return moving;
  }

  /** The room one is in: in the choice and, for who does not see it, said. */
  where() {
    const l = [...this.space.levels].reverse().find((q) => q.z <= this.at.z + 260), r = roomAt(this.space, this.at), inside = l && Math.abs(l.z - this.at.z) < 5 && insidePoly([this.at.x, this.at.y], l.outline), id = r && l ? `${l.k}:${r.id}` : inside && !this.space.levels.some((q) => q.rooms.length) ? '0:' : '';
    const sel = /** @type {HTMLSelectElement} */ (this.box.querySelector('select')); if (sel.value === id && this.box.dataset.room === id) return;
    this.box.dataset.room = id; sel.value = id;
    const said = this.box.querySelector('[role=status]'); if (said) said.textContent = r ? this.t(r.name) : '';
  }
}
