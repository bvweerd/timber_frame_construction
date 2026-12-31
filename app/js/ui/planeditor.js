// The floor plan editor: draw and change the walls, doors, windows and rooms of a house in an SVG view (mm, y up).
// Modes: select (a click selects one object, which the panel beside the plan edits; drag a corner, a wall sideways, an
// opening along its wall, or a handle to resize), exterior wall, interior wall (click, click, …; Esc or a double click
// ends), door, window, room (click inside walls). A shed shows the same plan, with its four walls fixed. The editing itself is in
// core/planedit.js; this module only turns pointer events into those operations. After the canvas editor of
// home_electrical_plans (docs/provenance.md), in SVG and much smaller.
import * as E from '../core/planedit.js';
import { normals, wallSpan, views, gaps, setGap, startIsLeft, clearances, find, setHatch, setPoint, setStove, serviceName } from '../core/objects.js';
import { stoveBoxes } from '../generate/house/stove.js';
import { roomAt } from '../import/rooms.js';
import { toFloor } from '../import/electrical.js';
import { esc } from '../output/svgkit.js';
import { icon } from './common/icons.js';
import { dragOut, placeBar } from './common/onplan.js';
import { ViewPort, snapOpening, snapWall } from './planview.js';

export const MODES = [['select', 'Select'], ['exterior', 'Exterior wall'], ['interior', 'Interior wall'], ['door', 'Door'], ['window', 'Window'], ['room', 'Room'], ['stairs', 'Stairs opening']];

/** The colours of the points of the services. */
const COLOUR = { stack: '#7a4a2c', drain: '#7a4a2c', hood: '#8c6d46', unit: '#444', manifold: '#2f6fb0', intake: '#3a9383', vent: '#3a9383', supply: '#2b78ad', exhaust: '#c97a18', riser: '#8c6d46', cooker: '#7d6b8a', radiator: '#c0392b', towel: '#c0392b', heater: '#c0392b', heatmanifold: '#c0392b' };

export class PlanEditor {
  /**
   * @param {HTMLElement} el container
   * @param {{ project: () => any, layout: () => any, rules: any, change: (label: string) => void, commit: () => void, select: (sel: any) => void, t: (s: string) => string, said?: (text: string) => void }} o
   *   change: called before an edit (undo snapshot); commit: after it (regenerate); select: the user selected an object (or null);
   *   said: tell what was removed, with Undo
   */
  constructor(el, o) {
    this.project = o.project; this.layout = o.layout; this.rules = o.rules; this.change = o.change; this.commit = o.commit; this.select = o.select; this.t = o.t; this.said = o.said ?? (() => {});
    this.el = el; this.storey = 0; this.mode = 'select'; this.sel = null; this.draft = null; this.drag = null; this.background = null;
    /** The guide lines while something is dragged, and where a door or window would come. @type {number[][][]} */ this.guides = []; /** @type {any} */ this.ghost = null;
    const say = (text) => `title="${esc(o.t(text))}" aria-label="${esc(o.t(text))}"`;
    el.innerHTML = `<div class="ed-tools">${MODES.map(([k, v]) => `<button type="button" data-mode="${k}">${icon(k)}<span>${o.t(v)}</span></button>`).join('')}<span class="ed-storeys seg"></span></div>
      <div class="ed-box"><svg class="ed-svg" xmlns="http://www.w3.org/2000/svg" tabindex="0" role="group" aria-label="${esc(o.t('Floor plan'))}"></svg>
      <div class="ed-zoom"><button type="button" data-act="in" ${say('Zoom in')}>${icon('add')}</button><button type="button" data-act="out" ${say('Zoom out')}>${icon('less')}</button><button type="button" data-act="fit" ${say('Fit')}>${icon('fit')}</button></div>
      <div class="ed-bar" role="toolbar" ${say('What is selected')} hidden></div></div><p class="ed-info" role="status"></p>`;
    this.svg = /** @type {SVGSVGElement} */ (el.querySelector('.ed-svg'));
    this.port = new ViewPort(this.svg, { draw: () => this.render(), stop: () => this.cancel() });
    this.bar = /** @type {HTMLElement} */ (el.querySelector('.ed-bar'));
    el.addEventListener('click', (e) => { const b = /** @type {HTMLElement} */ (e.target).closest('button'); if (b) this.tool(b); });
    el.querySelector('.ed-tools').addEventListener('pointerdown', (e) => this.fromTools(/** @type {PointerEvent} */ (e)));
    this.svg.addEventListener('pointerleave', () => { if (this.ghost) { this.ghost = null; this.render(); } });
    this.svg.addEventListener('pointerdown', (e) => this.down(e));
    this.svg.addEventListener('pointermove', (e) => this.move(e));
    this.svg.addEventListener('pointerup', () => this.up());
    this.svg.addEventListener('pointercancel', () => this.cancel());
    this.svg.addEventListener('dblclick', () => { this.draft = null; this.render(); });
    this.keys = (e) => {
      if (!this.el.offsetParent || /INPUT|SELECT|TEXTAREA/.test(/** @type {HTMLElement} */ (e.target).tagName)) return;
      if (e.key === 'Escape') { if (this.draft || this.mode !== 'select') { e.preventDefault(); if (this.draft) this.draft = null; else this.mode = 'select'; this.render(); } else if (this.sel) this.select(null); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel && document.activeElement === this.svg) { e.preventDefault(); this.remove(); }
      const step = /** @type {Record<string, number[]>} */ ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] })[e.key];
      if (step && this.sel && document.activeElement === this.svg) { e.preventDefault(); this.nudge(step.map((v) => v * (e.shiftKey ? 100 : 10))); }
    };
    document.addEventListener('keydown', this.keys);
  }

  /** The plan being edited: the ground storey or an upper one (core/planedit.js storeyView). */
  get B() { const all = views(this.project()); return all[this.storey] ?? all[0]; }

  tool(b) {
    if (b.dataset.storey) { this.storey = Number(b.dataset.storey); this.draft = null; this.port.view = null; if (this.sel) this.select(null); this.render(); return; }
    if (b.dataset.mode) { this.mode = b.dataset.mode; this.draft = null; this.render(); }
    else if (b.dataset.act === 'delete') this.remove();
    else if (b.dataset.act === 'fit') { this.port.view = null; this.render(); }
    else if (b.dataset.act === 'in' || b.dataset.act === 'out') this.port.zoom(b.dataset.act === 'in' ? 1.3 : 1 / 1.3);
    else if (b.dataset.act === 'copy' || b.dataset.act === 'centre') this.quick(b.dataset.act);
  }

  /** A button of the bar at the selected object: a copy beside it, or in the middle of the space it has. @param {string} act */
  quick(act) {
    const f = find(this.project(), this.sel);
    if (!f || (f.kind !== 'opening' && f.kind !== 'dormer')) return;
    if (act === 'copy') { this.change('copy'); const c = E.duplicateOpening(f.view, f.obj); this.select({ kind: 'opening', id: c.id }); this.commit(); return; }
    const g = gaps(this.project(), this.rules, f);
    if (!g) return;
    this.change('move'); setGap(this.project(), this.rules, f, 'left', (g.left + g.right) / 2); this.commit();
  }

  /** A door or window dragged out of the tools onto the plan. @param {PointerEvent} e */
  fromTools(e) {
    const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-mode]')), mode = b?.dataset.mode ?? '';
    if (!/^(door|window)$/.test(mode)) return;
    const stop = () => { this.mode = 'select'; this.ghost = null; this.render(); };
    dragOut(e, { over: (ev) => { this.mode = mode; this.hover(this.at(ev)); }, drop: (ev) => { if (this.ghost) this.place(this.at(ev)); else stop(); }, stop });
  }

  /** Where a door or window would come, in outline. @param {number[]} p */
  hover(p) {
    const B = structuredClone({ walls: this.B.walls, openings: this.B.openings, rooms: [], storeys: [] }), had = !!this.ghost;
    this.ghost = E.addOpening(B, this.mode, p, this.size()) ?? null;
    if (this.ghost) { this.ghost.centre = E.snapGrid([this.ghost.centre, 0], 10)[0]; snapOpening(this, this.ghost); }
    if (had || this.ghost) this.render();
  }
  /** The size of a new door or window: a shed has its own. */
  size() { return this.B.fixed ? (this.mode === 'door' ? { width: 900, height: null } : { width: 700, height: 800 }) : {}; }

  /** Put the door or window of the mode in the wall at a point. @param {number[]} p */
  place(p) {
    if (!E.wallNear(this.B, p, 400)) { this.info(this.t('Click on a wall.')); return; }
    this.change(this.mode);
    const o = E.addOpening(this.B, this.mode, p, this.size());
    if (o && this.ghost?.wall === o.wall) o.centre = this.ghost.centre;
    this.mode = 'select'; this.ghost = null; this.guides = []; this.select({ kind: 'opening', id: o?.id }); this.commit();
  }

  /** A second finger, or the browser took the pointer: what was being dragged goes back. */
  cancel() {
    const d = this.drag; this.drag = null; this.guides = [];
    if (d?.moved) this.project().building = JSON.parse(d.snap);
    if (this.draft?.rect) this.draft = null;
    this.render();
  }

  /** Show a selection made elsewhere (3D, the list, the panel): its storey opens and it is highlighted. */
  show(sel) {
    this.sel = sel; const f = find(this.project(), sel);
    if (f && f.storey !== this.storey) { this.storey = f.storey; this.port.view = null; }
    if (f && this.mode !== 'select') { this.mode = 'select'; this.draft = null; }
    this.render();
  }

  remove() {
    if (!this.sel || (this.sel.kind === 'wall' && this.B.fixed)) return;
    this.change('delete'); if (this.sel.kind === 'hatch') this.project().building.roof.loft = false; else if (this.sel.kind === 'stove') delete this.project().building.stove; else if (this.sel.kind === 'service') setPoint(this.project().building, this.sel.id, /^(supply|exhaust|vent|radiator|towel):/.test(this.sel.id) ? { off: true, on: undefined } : { at: undefined }); else if (this.sel.kind === 'stairs') this.B.stairs = null; else E.deleteIds(this.B, [this.sel.id]);
    this.select(null); this.commit(); this.said(this.t('Removed.'));
  }

  /** Move the selected object by the arrow keys (10 mm; 100 mm with Shift). @param {number[]} d */
  nudge(d) {
    const f = find(this.project(), this.sel);
    if (!f || f.kind === 'room' || (f.kind === 'wall' && f.view.fixed)) return;
    this.change('move');
    if (f.kind === 'wall') E.moveWall(f.view, f.obj, d);
    else if (f.kind === 'stairs') E.moveStairs(f.view, d);
    else if (f.kind === 'hatch') { const q = this.hatch(); if (q) setHatch(f.obj, [q.at[0] + d[0], q.at[1] + d[1]]); }
    else if (f.kind === 'service') { const p = this.point(f.id); if (p) setPoint(f.obj, f.id, { at: [p[0] + d[0], p[1] + d[1]] }); }
    else if (f.kind === 'stove') { const q = this.stove(); if (q) setStove(f.obj, [q.at[0] + d[0], q.at[1] + d[1]], q.dir); }
    else { const w = f.view.walls.find((x) => x.id === f.obj.wall), v = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(v[0], v[1]) || 1; f.obj.centre = Math.round((f.obj.centre ?? 0) + (v[0] * d[0] + v[1] * d[1]) / L); f.obj.pinned = true; }
    this.commit();
  }

  /** World point (mm, y up) of a pointer event. */
  at(e) {
    return this.port.at(e.clientX, e.clientY);
  }

  down(e) {
    if (this.port.pinching || e.button > 1) return;
    const p = this.at(e), B = this.B, tag = /** @type {Element} */ (e.target);
    if (this.mode === 'select') {
      const kind = tag.getAttribute('data-k'), id = tag.getAttribute('data-id');
      if (!kind || e.button === 1) { this.port.pan(e, () => { if (!e.button) this.select(null); }); return; }   // a drag of the background moves the view, a click selects nothing
      this.drag = { kind, id, from: p, at: tag.hasAttribute('data-p') ? JSON.parse(tag.getAttribute('data-p')) : null, snap: JSON.stringify(this.project().building), moved: false, hatch: this.hatch()?.at, stove: this.stove(), point: kind === 'service' ? this.point(id) : null };
      this.svg.setPointerCapture(e.pointerId);
      // a corner or a handle keeps the selection
      if (kind !== 'joint' && kind !== 'size' && kind !== 'corner' && (this.sel?.id !== id || this.sel?.kind !== kind)) this.select({ kind, id }); else this.render();
      return;
    }
    if (this.mode === 'exterior' || this.mode === 'interior') {
      const q = E.snapDraw(B, p, this.draft?.a ?? null);
      if (!this.draft) { this.draft = { a: q, start: q, b: q }; this.render(); return; }
      if (q[0] === this.draft.a[0] && q[1] === this.draft.a[1]) return;
      this.change('wall'); E.addWall(B, this.draft.a, q, { exterior: this.mode === 'exterior' });
      // an exterior loop ends where it started; an interior wall ends on a wall
      const closed = q[0] === this.draft.start[0] && q[1] === this.draft.start[1];
      this.draft = closed || this.mode === 'interior' ? null : { a: q, start: this.draft.start, b: q };
      this.commit();
      return;
    }
    if (this.mode === 'door' || this.mode === 'window') {
      this.place(p);
      return;
    }
    if (this.mode === 'stairs') {
      if (!this.storey) { this.info(this.t('The stairs opening is drawn in the plan of the upper storey.')); return; }
      const q = E.snapGrid(p, 50);
      this.draft = { a: q, start: q, b: q, rect: true }; this.svg.setPointerCapture(e.pointerId); this.render();
      return;
    }
    if (this.mode === 'room') {
      const floor = toFloor(this.project(), this.rules.buildUps);
      const poly = roomAt(floor, { x: p[0] / 1000, y: -p[1] / 1000 });
      if (!poly) { this.info(this.t('No closed room here: the walls around this point do not close.')); return; }
      this.change('room'); const r = E.addRoom(B, poly.map((q) => [q.x * 1000, -q.y * 1000]), `${this.t('Room')} ${B.rooms.length + 1}`);
      this.mode = 'select'; this.select({ kind: 'room', id: r.id }); this.commit();
    }
  }

  move(e) {
    if (this.port.busy) return;
    const p = this.at(e);
    if (!this.draft && !this.drag && (this.mode === 'door' || this.mode === 'window')) { this.hover(p); return; }
    if (this.draft) { this.draft.b = this.draft.rect ? E.snapGrid(p, 50) : E.snapDraw(this.B, p, this.draft.a); this.render(); return; }
    if (!this.drag) return;
    const d = this.drag, P = this.project();
    const delta = E.snapGrid([p[0] - d.from[0], p[1] - d.from[1]], 50);
    if (!delta[0] && !delta[1] && !d.moved) return;
    d.moved = true;
    P.building = JSON.parse(d.snap);
    const B0 = this.B, free = e.altKey;   // Alt: no snapping
    this.guides = [];
    if (d.kind === 'joint' && !B0.fixed) E.moveJoint(B0, d.at, [d.at[0] + delta[0], d.at[1] + delta[1]]);
    if (d.kind === 'wall' && !B0.fixed) { const w = B0.walls.find((x) => x.id === d.id); E.moveWall(B0, w, free ? delta : snapWall(this, w, delta)); }
    if (d.kind === 'opening') { const o = B0.openings.find((x) => x.id === d.id); E.moveOpening(B0, o, E.snapGrid(p, 10)); if (!free) snapOpening(this, o); }
    if (d.kind === 'dormer') E.moveOpening(B0, B0.dormers.find((o) => o.id === d.id), E.snapGrid(p, 10));
    if (d.kind === 'size') E.resizeOpening(B0, B0.openings.find((o) => o.id === this.sel.id) ?? B0.dormers.find((o) => o.id === this.sel.id), d.at, p);
    if (d.kind === 'stairs') E.moveStairs(B0, delta);
    if (d.kind === 'corner') E.moveStairs(B0, delta, d.at);
    if (d.kind === 'hatch' && d.hatch) setHatch(P.building.roof, [d.hatch[0] + delta[0], d.hatch[1] + delta[1]]);
    if (d.kind === 'service' && d.point) setPoint(P.building, d.id, { at: [d.point[0] + delta[0], d.point[1] + delta[1]] });
    if (d.kind === 'stove' && d.stove) setStove(P.building, [d.stove.at[0] + delta[0], d.stove.at[1] + delta[1]], d.stove.dir);
    this.render();
  }

  up() {
    const r = this.draft?.rect ? this.draft : null;
    if (r) {
      this.draft = null;
      if (Math.abs(r.b[0] - r.a[0]) < 300 || Math.abs(r.b[1] - r.a[1]) < 300) { this.render(); return; }
      this.change('stairs'); E.setStairs(this.B, r.a, r.b); this.mode = 'select'; this.select({ kind: 'stairs', id: 'stairs' }); this.commit();
      return;
    }
    const d = this.drag; this.drag = null; this.guides = [];
    if (!d?.moved) { if (d) this.render(); return; }
    // the undo snapshot is the building before the drag
    const now = this.project().building; this.project().building = JSON.parse(d.snap);
    this.change('move'); this.project().building = now; this.commit();
  }

  info(text) { const s = this.el.querySelector('.ed-info'); if (s) s.textContent = text; }

  /** The tools: which mode is on, the storeys, and what fits this building. */
  tools(B) {
    const t = this.t, n = this.project().building.storeys?.length ?? 0;
    if (this.storey > n) this.storey = 0;
    this.el.querySelector('.ed-storeys').innerHTML = n ? [t('Ground floor'), ...Array.from({ length: n }, () => t('Upper floor'))].map((x, k) => `<button type="button" data-storey="${k}" class="${k === this.storey ? 'on' : ''}" aria-pressed="${k === this.storey}">${esc(x)}</button>`).join('') : '';
    for (const b of /** @type {NodeListOf<HTMLElement>} */ (this.el.querySelectorAll('[data-mode]'))) {
      const m = b.dataset.mode ?? '', on = m === this.mode;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
      b.hidden = (m === 'stairs' && !this.storey) || (B.fixed && !(B.walls.length ? ['select', 'door', 'window'] : ['select']).includes(m));
    }
    if (B.fixed && !['select', 'door', 'window'].includes(this.mode)) this.mode = 'select';
  }

  /** The part of the plan in view, and the mm of one pixel. */
  frame(B) {
    const roof = this.project().kind === 'carport' ? this.layout()?.roofOutline : null, pts = roof ? [roof.slice(0, 2), roof.slice(2)] : B.walls.flatMap((w) => [w.a, w.b]);
    if (this.port.auto && (!this.port.view || (!this.drag && !this.draft && this.mode === 'select'))) {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), pad = B.fixed ? 700 : 1300;
      const box = pts.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [-6000, -5000, 6000, 5000];
      const W = Math.max(200, this.svg.clientWidth || 700), room = matchMedia('(max-width: 899px)').matches ? 0 : ((box[2] - box[0] + 2 * pad) * 46) / (W - 46); // the zoom buttons stand beside the building; on a phone in a row above it
      this.port.fit([box[0] - pad, box[1] - pad, box[2] + pad + room, box[3] + pad]);
    }
    return this.port.apply();
  }

  render() {
    const B = this.B, t = this.t, out = [];
    this.tools(B);
    const k = this.frame(B), [x0, y0, x1, y1] = this.port.shown(), on = (kind, id) => this.sel?.kind === kind && this.sel.id === id;
    if (this.background) { const g = this.background; out.push(`<image href="${g.src}" x="0" y="0" width="${(g.w / g.scale) * 1000}" height="${(g.h / g.scale) * 1000}" opacity="0.3"/>`); }
    // grid every metre
    for (let x = Math.ceil(x0 / 1000) * 1000; x < x1; x += 1000) out.push(`<line x1="${x}" y1="${-y1}" x2="${x}" y2="${-y0}" stroke="#eee" stroke-width="${k}"/>`);
    for (let y = Math.ceil(y0 / 1000) * 1000; y < y1; y += 1000) out.push(`<line x1="${x0}" y1="${-y}" x2="${x1}" y2="${-y}" stroke="#eee" stroke-width="${k}"/>`);
    // an upper storey: the walls of the storey below in grey, to draw on
    for (const w of B.below ?? []) out.push(`<line x1="${w.a[0]}" y1="${-w.a[1]}" x2="${w.b[0]}" y2="${-w.b[1]}" stroke="#bbb" stroke-width="${3 * k}" stroke-dasharray="${8 * k} ${5 * k}" pointer-events="none"/>`);
    for (const r of B.rooms) {
      out.push(`<polygon points="${r.poly.map(P).join(' ')}" fill="${on('room', r.id) ? '#fde9b8' : '#f6f1e4'}" stroke="none" data-k="room" data-id="${esc(r.id)}"/>`);
      const [x, y, w] = labelPlace(r.poly), name = t(r.name), size = Math.min(12 * k, (w * 0.9) / (0.55 * Math.max(name.length, 1)));
      // a long name in a narrow room: on two lines, broken at the space nearest to the middle
      const cut = [...name.matchAll(/ /g)].map((m) => m.index).sort((a, b) => Math.abs(a - name.length / 2) - Math.abs(b - name.length / 2))[0], two = size < 9 * k && cut > 0;
      const lines = two ? [name.slice(0, cut), name.slice(cut + 1)] : [name], font = two ? Math.min(12 * k, (w * 0.9) / (0.55 * Math.max(...lines.map((s) => s.length)))) : size;
      lines.forEach((line, i) => out.push(`<text x="${x}" y="${-y + (i - (lines.length - 1) / 2) * 1.15 * font}" text-anchor="middle" font-size="${font}" fill="#555" pointer-events="none">${esc(line)}</text>`));
    }
    if (this.project().kind === 'carport') this.drawCarport(k, out);
    this.drawStairs(B, k, out);
    this.drawWalls(B, k, out, on);
    if (this.mode === 'select' && !B.fixed) for (const p of [...new Map(B.walls.flatMap((w) => [w.a, w.b]).map((p) => [p.join(','), p])).values()]) out.push(handle(p, k, `data-k="joint" data-p="${JSON.stringify(p)}"`, 'move'));
    this.drawHatch(k, out);
    this.drawStove(k, out);
    this.drawServices(k, out);
    this.drawSelection(B, k, out);
    if (this.ghost) { const w = B.walls.find((x) => x.id === this.ghost.wall), { at, L, lo, hi } = this.along(w, normals(B)), m = L / 2 + this.ghost.centre, h = this.ghost.width / 2; out.push(`<polygon points="${[at(m - h, lo), at(m + h, lo), at(m + h, hi), at(m - h, hi)].map(P).join(' ')}" fill="#1a73e8" fill-opacity="0.35" stroke="#1a73e8" stroke-width="${2 * k}" pointer-events="none"/>`, dimension(at(0, lo - 26 * k), at(m - h, lo - 26 * k), m - h, k), dimension(at(m + h, lo - 26 * k), at(L, lo - 26 * k), L - m - h, k)); }
    for (const [a, b] of this.guides) out.push(`<line class="guide" x1="${a[0]}" y1="${-a[1]}" x2="${b[0]}" y2="${-b[1]}" stroke="#1a73e8" stroke-width="${1.5 * k}" stroke-dasharray="${5 * k} ${4 * k}" pointer-events="none"/>`);
    const a = this.draft?.a, b = this.draft?.b;
    if (this.draft && !this.draft.rect) out.push(`<line x1="${a[0]}" y1="${-a[1]}" x2="${b[0]}" y2="${-b[1]}" stroke="#d0461b" stroke-width="${2 * k}" stroke-dasharray="${6 * k} ${4 * k}"/><text x="${(a[0] + b[0]) / 2}" y="${-(a[1] + b[1]) / 2 - 8 * k}" font-size="${11 * k}" text-anchor="middle" fill="#b3390f">${Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))}</text>`);
    this.svg.innerHTML = out.join('');
    this.quickBar(B);
    if (!this.drag) this.info(t(this.project().kind === 'carport' ? 'The posts and beams follow from the sizes in the panel and the calculation.' : { select: 'Click an object to change it. Drag it to move it, drag a handle to resize it; the arrow keys move it by 10 mm.', exterior: 'Click the corners of the outline; click the first corner again to close it.', interior: 'Click the start and the end of the wall, on or near other walls.', door: 'Click on a wall, or drag the button onto it.', window: 'Click on a wall, or drag the button onto it.', room: 'Click inside a room.', stairs: 'Drag a rectangle: the opening in the floor for the stairs.' }[this.mode]));
  }

  /** The buttons at the selected object. */
  quickBar(B) {
    const kind = this.sel?.kind ?? '', bar = this.bar, el = this.drag?.moved || this.mode !== 'select' ? null : this.svg.querySelector(`polygon[data-k="${kind}"][data-id="${CSS.escape(this.sel?.id ?? '')}"]`);
    const acts = !el ? [] : [...(kind === 'opening' || kind === 'dormer' ? [['centre', 'In the middle']] : []), ...(kind === 'opening' ? [['copy', 'Duplicate']] : []), ...(/^(opening|dormer|room)$/.test(kind) || (kind === 'wall' && !B.fixed) ? [['delete', 'Delete']] : [])];
    bar.innerHTML = acts.map(([act, name]) => `<button type="button" data-act="${act}" title="${esc(this.t(name))}" aria-label="${esc(this.t(name))}">${icon(act === 'delete' ? 'remove' : act)}</button>`).join('');
    placeBar(bar, el && acts.length ? el.getBoundingClientRect() : null, this.svg, 26);
  }

  /** A carport: the edge of its roof, the beams and the posts where the calculation put them (they are set by the sizes in the panel). */
  drawCarport(k, out) {
    const L = this.layout(), C = L?.carport;
    if (!C) return;
    const box = (x0, y0, x1, y1, style) => out.push(`<rect x="${x0}" y="${-y1}" width="${x1 - x0}" height="${y1 - y0}" stroke="#5b4a2e" stroke-width="${k}" ${style}/>`), [x0, y0, x1, y1] = L.roofOutline;
    box(x0, y0, x1, y1, `fill="#f6f1e4" stroke-dasharray="${6 * k} ${4 * k}"`);
    for (const r of C.rows) { box(r.x0, C.yE[0], r.x1, C.yE[1], 'fill="#efdcb0"'); for (const y of C.ys) box(r.x0, y - C.d / 2, r.x1, y + C.d / 2, 'fill="#a9793f"'); }
    out.push(`<text x="0" y="${-y1 - 10 * k}" text-anchor="middle" font-size="${12 * k}" fill="#555">${Math.round(C.X * 2)} × ${Math.round(C.Y * 2)}</text>`);
  }

  /** The stairs opening, or the rectangle being drawn for it. */
  drawStairs(B, k, out) {
    const d = this.draft?.rect ? this.draft : null;
    const st = d ? { x0: Math.min(d.a[0], d.b[0]), x1: Math.max(d.a[0], d.b[0]), y0: Math.min(d.a[1], d.b[1]), y1: Math.max(d.a[1], d.b[1]) } : B.stairs;
    if (!st) return;
    out.push(`<rect x="${st.x0}" y="${-st.y1}" width="${st.x1 - st.x0}" height="${st.y1 - st.y0}" fill="${this.sel?.kind === 'stairs' ? '#fde9b8' : '#fff'}" stroke="#d0461b" stroke-width="${1.5 * k}" stroke-dasharray="${6 * k} ${3 * k}" data-k="stairs" data-id="stairs"/><text x="${(st.x0 + st.x1) / 2}" y="${-(st.y0 + st.y1) / 2}" text-anchor="middle" font-size="${11 * k}" fill="#b3390f" pointer-events="none">${esc(this.t('stairs'))} ${Math.round(st.x1 - st.x0)} × ${Math.round(st.y1 - st.y0)}</text>`);
  }

  /** The loft hatch as generated: { at: its middle, hatch, ladder } (rectangles in mm), or null without a loft. */
  hatch() {
    const q = find(this.project(), { kind: 'hatch', id: 'hatch' }) ? this.layout()?.loftHatch : null;
    return q ? { ...q, at: [0, 1].map((i) => (q.hatch[0][i] + q.hatch[2][i]) / 2) } : null;
  }

  /** The loft hatch in the ceiling with its ladder folded out; while it is dragged where the pointer puts it. */
  drawHatch(k, out) {
    const q = this.hatch();
    if (!q || q.storey !== this.storey) return;
    const own = this.drag?.kind === 'hatch' && this.drag.moved ? this.project().building.roof.loft.hatch : q.at, d = [own[0] - q.at[0], own[1] - q.at[1]], on = this.sel?.kind === 'hatch';
    const at = (list) => list.map((p) => P([p[0] + d[0], p[1] + d[1]])).join(' '), data = 'data-k="hatch" data-id="hatch"', [a, b, c, e] = q.ladder;
    const tread = (f) => [[a, e], [b, c]].map(([p, r]) => P([p[0] + (r[0] - p[0]) * f + d[0], p[1] + (r[1] - p[1]) * f + d[1]])).join(' ');
    out.push(`<polygon points="${at(q.ladder)}" fill="${on ? '#fde9b8' : '#fff'}" stroke="#7a5ea8" stroke-width="${k}" ${data}/>`, ...[1, 2, 3, 4, 5].map((i) => `<polyline points="${tread(i / 6)}" stroke="#7a5ea8" stroke-width="${0.8 * k}" pointer-events="none"/>`),
      `<polygon points="${at(q.hatch)}" fill="transparent" stroke="${on ? '#d0461b' : '#7a5ea8'}" stroke-width="${(on ? 2.5 : 1.2) * k}" stroke-dasharray="${5 * k} ${3 * k}" ${data}><title>${esc(this.t('Loft hatch with ladder'))}</title></polygon>`);
  }

  /** A point of the services: where the project puts it, else where the generator did. @param {string} id */
  point(id) { const own = this.project().building.services?.points?.[id]?.at; return Array.isArray(own) ? own.map(Number) : this.layout()?.services?.points.find((x) => x.id === id)?.at ?? null; }

  /** The pipe shafts and every point of the water, sewage and ventilation on this storey. */
  drawServices(k, out) {
    const S = this.project().building.installations === false ? null : this.layout()?.services; if (!S) return;
    for (const x of S.shafts) if (x.storey === this.storey) { const [a, b, c, d] = x.box; out.push(`<rect x="${a}" y="${-d}" width="${c - a}" height="${d - b}" fill="#efe9dc" stroke="#7a4a2c" stroke-width="${k}" pointer-events="none"/>`); }
    for (const x of S.points) {
      if (x.storey !== this.storey && !(x.id === 'stack' && this.storey < 2)) continue;
      const at = this.point(x.id), on = this.sel?.kind === 'service' && this.sel.id === x.id, kind = x.id.split(':')[0], colour = COLOUR[kind] ?? '#555', big = ['unit', 'manifold', 'heatmanifold', 'heater'].includes(kind), r = kind === 'drain' ? 55 : 85, look = `fill="${on ? '#f7c86a' : kind === 'drain' ? colour : '#fff'}" stroke="${on ? '#d0461b' : colour}" stroke-width="${(on ? 3 : 2) * k}" data-k="service" data-id="${esc(x.id)}"`, name = `<title>${esc(this.t(serviceName(x.id)))}${x.room ? ` – ${esc(this.t(x.room))}` : ''}${x.q ? ` – ${Math.round(x.q)} l/s` : ''}</title>`;
      out.push(big ? `<rect x="${at[0] - (kind === 'unit' ? 200 : 130)}" y="${-at[1] - (kind === 'unit' ? 200 : 80)}" width="${kind === 'unit' ? 400 : 260}" height="${kind === 'unit' ? 400 : 160}" ${look}>${name}</rect>` : `<circle cx="${at[0]}" cy="${-at[1]}" r="${r}" ${look}>${name}</circle>`);
    }
  }

  /** The wood stove: where the project puts it, else where the generator found a place. */
  stove() {
    const f = find(this.project(), { kind: 'stove', id: 'stove' }), own = f?.obj.stove, q = this.layout()?.stove;
    return !f ? null : Array.isArray(own.at) ? { at: own.at.map(Number), dir: own.dir ?? 's' } : q ? { at: q.at, dir: q.dir } : null;
  }

  /** The stove on its hearth plate with the chimney in it. */
  drawStove(k, out) {
    const q = this.stove();
    if (!q || this.storey) return;
    const V = this.rules.framing.house_roof.stove, x = stoveBoxes(V, q.at, q.dir), on = this.sel?.kind === 'stove', data = 'data-k="stove" data-id="stove"', ring = (r) => `<circle cx="${q.at[0]}" cy="${-q.at[1]}" r="${r}" fill="none" stroke="#333" stroke-width="${k}" pointer-events="none"/>`;
    out.push(`<polygon points="${x.plate.map(P).join(' ')}" fill="${on ? '#fde9b8' : '#eee'}" stroke="#8a4b2a" stroke-width="${k}" ${data}/>`,
      `<polygon points="${x.body.map(P).join(' ')}" fill="${on ? '#f7c86a' : '#cbb'}" stroke="${on ? '#d0461b' : '#8a4b2a'}" stroke-width="${(on ? 2.5 : 1.2) * k}" ${data}><title>${esc(this.t('Wood stove with chimney'))}</title></polygon>`, ring(V.pipe.inner_mm / 2), ring(V.pipe.outer_mm / 2));
  }

  /** An exterior wall: its doors and windows are named outside the building, away from the names of the rooms. */
  outside(id) { return !!this.B.walls.find((w) => w.id === id)?.exterior; }

  /** Walls, openings and dormers. */
  drawWalls(B, k, out, on) {
    const nrm = normals(B), f = (id) => { const w = B.walls.find((x) => x.id === id); return w ? this.along(w, nrm) : null; };
    for (const w of B.walls) {
      const { at, L, lo, hi } = this.along(w, nrm), sel = on('wall', w.id);
      out.push(`<line x1="${w.a[0]}" y1="${-w.a[1]}" x2="${w.b[0]}" y2="${-w.b[1]}" stroke="transparent" stroke-width="${18 * k}" data-k="wall" data-id="${esc(w.id)}"/>`
        + `<polygon points="${[at(0, lo), at(L, lo), at(L, hi), at(0, hi)].map(P).join(' ')}" fill="${w.exterior ? '#c9a66b' : w.beam ? 'none' : '#dfc69a'}"${w.beam ? ` stroke-dasharray="${6 * k} ${4 * k}"` : ''} stroke="${sel ? '#d0461b' : '#5b4a2e'}" stroke-width="${(sel ? 2.5 : 0.8) * k}" data-k="wall" data-id="${esc(w.id)}"><title>${esc(w.id)} ${Math.round(L)} mm</title></polygon>`);
    }
    for (const o of B.openings) {
      const w = f(o.wall);
      if (!w) continue;
      const { at, L, lo, hi } = w, sel = on('opening', o.id), h = o.width / 2, m = L / 2 + o.centre, id = `data-k="opening" data-id="${esc(o.id)}"`, [p, q, c] = [at(m - h, (lo + hi) / 2), at(m + h, (lo + hi) / 2), at(m, this.outside(o.wall) ? lo - 12 * k : hi + 11 * k)];
      out.push(`<line x1="${p[0]}" y1="${-p[1]}" x2="${q[0]}" y2="${-q[1]}" stroke="transparent" stroke-width="${Math.max(24 * k, hi - lo)}" ${id}/>`
        + `<polygon points="${[at(m - h, lo), at(m + h, lo), at(m + h, hi), at(m - h, hi)].map(P).join(' ')}" fill="${o.kind === 'door' ? '#fff' : '#d8ecf7'}" stroke="${sel ? '#d0461b' : '#3d6f8f'}" stroke-width="${(sel ? 2.5 : 1) * k}" ${id}/>`
        + `<text x="${c[0]}" y="${-c[1]}" text-anchor="middle" dominant-baseline="middle" font-size="${10 * k}" fill="#2f5f7d" pointer-events="none">${esc(o.id)}</text>`);
    }
    for (const d of B.dormers ?? []) {
      const w = f(d.wall);
      if (!w) continue;
      const { at, L, lo } = w, m = L / 2 + (d.centre ?? 0), h = (d.type === 'roofWindow' ? (this.rules.framing.house_roof.roof_window.sizes[d.size]?.[0] ?? 550) : d.width ?? this.rules.framing.house_roof.dormer.width_mm) / 2, c = at(m, 750);
      out.push(`<polygon points="${[at(m - h, lo), at(m + h, lo), at(m + h, 1200), at(m - h, 1200)].map(P).join(' ')}" fill="#fff" fill-opacity="0.55" stroke="${on('dormer', d.id) ? '#d0461b' : '#7a5ea8'}" stroke-width="${(on('dormer', d.id) ? 2.5 : 1.2) * k}" stroke-dasharray="${5 * k} ${3 * k}" data-k="dormer" data-id="${esc(d.id)}"/><text x="${c[0]}" y="${-c[1]}" text-anchor="middle" font-size="${10 * k}" fill="#5d4390" pointer-events="none">${esc(d.id)}</text>`);
    }
  }

  /** Along a wall: at(u, v) is the point u mm from its start and v mm inwards of its line. */
  along(w, nrm) {
    const [lo, hi] = wallSpan(this.project(), this.rules, w), n = nrm.get(w.id), d = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(d[0], d[1]) || 1, u = [d[0] / L, d[1] / L];
    return { L, lo, hi, at: (s, v) => [w.a[0] + u[0] * s + n[0] * v, w.a[1] + u[1] * s + n[1] * v] };
  }

  /** The dimensions and handles of the selected object. */
  drawSelection(B, k, out) {
    const f = this.sel && find(this.project(), this.sel);
    if (!f || f.view !== B && f.storey !== this.storey) return;
    const nrm = normals(B), P0 = this.project(), o = f.obj;
    if (f.kind === 'opening' || f.kind === 'dormer') {
      const g = gaps(P0, this.rules, f);
      if (!g) return;
      const { at, L, lo, hi } = this.along(g.wall, nrm), width = o.width ?? this.rules.framing.house_roof.dormer.width_mm, m = L / 2 + (o.centre ?? 0), [a, b] = [m - width / 2, m + width / 2];
      const v = g.wall.exterior ? lo - 26 * k : hi + 26 * k, [ga, gb] = startIsLeft(B, g.wall) ? [g.left, g.right] : [g.right, g.left];
      out.push(dimension(at(a - ga, v), at(a, v), ga, k), dimension(at(a, v), at(b, v), width, k), dimension(at(b, v), at(b + gb, v), gb, k));
      for (const [end, u] of /** @type {[string, number][]} */ ([['a', a], ['b', b]])) out.push(handle(at(u, (lo + hi) / 2), k, `data-k="size" data-p='${JSON.stringify(end)}'`, 'ew-resize'));
    } else if (f.kind === 'wall') {
      const { at, L, lo, hi } = this.along(o, nrm), v = o.exterior ? lo - 26 * k : hi + 14 * k;
      out.push(dimension(at(0, v), at(L, v), L, k));
      const lie = Math.abs(o.b[0] - o.a[0]) >= Math.abs(o.b[1] - o.a[1]), c = at(L / 4, 0), half = Math.max(Math.abs(lo), Math.abs(hi));
      for (const x of clearances(P0, this.rules, f)) { const e = (s) => (lie ? [c[0], c[1] + x.dir * s] : [c[0] + x.dir * s, c[1]]); out.push(dimension(e(half), e(half + x.mm), x.mm, k)); }
    } else if (f.kind === 'stairs') [[o.x0, o.y0], [o.x1, o.y0], [o.x1, o.y1], [o.x0, o.y1]].forEach((p, i) => out.push(handle(p, k, `data-k="corner" data-p="${i}"`, 'move')));
  }
}

/** The middle and the width of the largest rectangle in an orthogonal room: where its name fits. */
function labelPlace(poly) {
  const uniq = (i) => [...new Set(poly.map((p) => p[i]))].sort((a, b) => a - b), xs = uniq(0), ys = uniq(1);
  const inside = (x, y) => { let s = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) s = !s; } return s; };
  let best = [xs[0], ys[0], 0], area = -1;
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) for (let m = 0; m < ys.length; m++) for (let n = m + 1; n < ys.length; n++) {
    let ok = true;
    for (let u = i; ok && u < j; u++) for (let v = m; ok && v < n; v++) ok = inside((xs[u] + xs[u + 1]) / 2, (ys[v] + ys[v + 1]) / 2);
    const A = (xs[j] - xs[i]) * (ys[n] - ys[m]);
    if (ok && A > area) { area = A; best = [(xs[i] + xs[j]) / 2, (ys[m] + ys[n]) / 2, xs[j] - xs[i]]; }
  }
  return best;
}
const P = (p) => `${p[0]},${-p[1]}`;
/** A handle to drag, with a wider area around it for a finger. */
const handle = (p, k, data, cursor) => `<circle cx="${p[0]}" cy="${-p[1]}" r="${5 * k}" fill="#fff" stroke="#d0461b" stroke-width="${1.5 * k}" pointer-events="none"/><circle cx="${p[0]}" cy="${-p[1]}" r="${11 * k}" fill="transparent" ${data} style="cursor:${cursor}"/>`;
/** A dimension line with its number beside it. */
function dimension(a, b, mm, k) {
  const up = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]), m = [(a[0] + b[0]) / 2, -(a[1] + b[1]) / 2], tick = 4 * k;
  const end = (p) => (up ? `M${p[0] - tick} ${-p[1]}H${p[0] + tick}` : `M${p[0]} ${-p[1] - tick}V${-p[1] + tick}`);
  return `<g class="dim" pointer-events="none"><path d="M${a[0]} ${-a[1]}L${b[0]} ${-b[1]}${end(a)}${end(b)}" stroke="#d0461b" stroke-width="${k}" fill="none"/><text x="${m[0]}" y="${m[1] - 4 * k}" ${up ? `transform="rotate(-90 ${m[0]} ${m[1]})"` : ''} text-anchor="middle" font-size="${11 * k}" fill="#b3390f" stroke="#fff" stroke-width="${3 * k}" paint-order="stroke">${Math.round(mm)}</text></g>`;
}
