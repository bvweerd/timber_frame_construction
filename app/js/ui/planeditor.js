// The floor plan editor: draw and change the walls, doors, windows and rooms of a house in an SVG view (mm, y up).
// Modes: select (drag a corner, a wall sideways or an opening along its wall), exterior wall, interior wall (click,
// click, …; Esc or a double click ends), door, window, room (click inside walls). The editing itself is in
// core/planedit.js; this module only turns pointer events into those operations. After the canvas editor of
// home_electrical_plans (docs/provenance.md), in SVG and much smaller.
import * as E from '../core/planedit.js';
import { span, projectBuildUps } from '../core/buildups.js';
import { roomAt } from '../import/rooms.js';
import { toFloor } from '../import/electrical.js';
import { esc } from '../output/svgkit.js';

export const MODES = [['select', 'Select'], ['exterior', 'Exterior wall'], ['interior', 'Interior wall'], ['door', 'Door'], ['window', 'Window'], ['room', 'Room'], ['stairs', 'Stairs opening']];

/** Inward normal of each wall: exterior walls towards the inside of their loop, interior walls their left side. */
function normals(B) {
  const ext = B.walls.filter((w) => w.exterior), loop = [];
  let cur = ext[0], at = cur?.a; const used = new Set();
  while (cur && !used.has(cur)) { used.add(cur); loop.push(at); at = cur.a[0] === at[0] && cur.a[1] === at[1] ? cur.b : cur.a; const p = at; cur = ext.find((w) => !used.has(w) && ((w.a[0] === p[0] && w.a[1] === p[1]) || (w.b[0] === p[0] && w.b[1] === p[1]))); }
  const inside = (p) => { let s = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const a = loop[i], b = loop[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) s = !s; } return s; };
  return new Map(B.walls.map((w) => {
    const d = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(...d) || 1, n = [-d[1] / L, d[0] / L];
    if (!w.exterior || loop.length < 3) return [w.id, n];
    const m = [(w.a[0] + w.b[0]) / 2 + n[0] * 300, (w.a[1] + w.b[1]) / 2 + n[1] * 300];
    return [w.id, inside(m) ? n : [-n[0], -n[1]]];
  }));
}

export class PlanEditor {
  /**
   * @param {HTMLElement} el container
   * @param {{ project: () => any, rules: any, change: (label: string) => void, commit: () => void, t: (s: string) => string }} o
   *   change: called before an edit (undo snapshot); commit: after it (regenerate)
   */
  constructor(el, o) {
    this.project = o.project; this.rules = o.rules; this.change = o.change; this.commit = o.commit; this.t = o.t;
    this.el = el; this.storey = 0; this.mode = 'select'; this.sel = null; this.draft = null; this.drag = null; this.view = null; this.background = null;
    el.innerHTML = `<div class="ed-tools">${MODES.map(([k, v]) => `<button data-mode="${k}">${o.t(v)}</button>`).join('')}
      <span class="sep"></span><button data-act="delete">${o.t('Delete')}</button><button data-act="fit">${o.t('Fit')}</button>
      <span class="sep"></span><span class="ed-storeys"></span><span class="ed-info"></span></div><svg class="ed-svg" xmlns="http://www.w3.org/2000/svg"></svg>
      <p class="small">${o.t('Exterior walls: on the outside of the framing; interior walls: on their centre line. Grid 50 mm; ends snap to walls. Drag a corner or a wall to move it; Delete removes the selection; Esc ends a wall.')}</p>`;
    this.svg = /** @type {SVGSVGElement} */ (el.querySelector('svg'));
    el.querySelector('.ed-tools').addEventListener('click', (e) => this.tool(/** @type {HTMLElement} */ (e.target)));
    this.svg.addEventListener('pointerdown', (e) => this.down(e));
    this.svg.addEventListener('pointermove', (e) => this.move(e));
    this.svg.addEventListener('pointerup', () => this.up());
    this.svg.addEventListener('dblclick', () => { this.draft = null; this.render(); });
    this.keys = (e) => {
      if (!this.el.offsetParent || /INPUT|SELECT|TEXTAREA/.test(/** @type {HTMLElement} */ (e.target).tagName)) return;
      if (e.key === 'Escape') { this.draft = null; this.render(); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel) { e.preventDefault(); this.remove(); }
    };
    document.addEventListener('keydown', this.keys);
  }

  /** The plan being edited: the ground storey or an upper one (core/planedit.js storeyView). */
  get B() { return E.storeyView(this.project().building, this.storey); }

  tool(b) {
    if (b.dataset.storey) { this.storey = Number(b.dataset.storey); this.sel = null; this.draft = null; this.view = null; this.render(); return; }
    if (b.dataset.mode) { this.mode = b.dataset.mode; this.draft = null; this.render(); }
    else if (b.dataset.act === 'delete') this.remove();
    else if (b.dataset.act === 'fit') { this.view = null; this.render(); }
  }

  remove() {
    if (!this.sel) return;
    this.change('delete'); E.deleteIds(this.B, [this.sel.id]); this.sel = null; this.commit();
  }

  /** World point (mm, y up) of a pointer event. */
  at(e) {
    const p = this.svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    const q = p.matrixTransform(this.svg.getScreenCTM().inverse());
    return [q.x, -q.y];
  }

  down(e) {
    const p = this.at(e), B = this.B, tag = /** @type {Element} */ (e.target);
    if (this.mode === 'select') {
      const kind = tag.getAttribute('data-k'), id = tag.getAttribute('data-id');
      if (!kind) { this.sel = null; this.render(); return; }
      if (kind === 'joint') this.sel = null;
      else this.sel = { kind, id };
      this.drag = { kind, id, from: p, at: kind === 'joint' ? JSON.parse(tag.getAttribute('data-p')) : null, snap: JSON.stringify(this.project().building), moved: false };
      this.svg.setPointerCapture(e.pointerId);
      this.render();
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
      if (!E.wallNear(B, p, 400)) return;
      this.change(this.mode); const o = E.addOpening(B, this.mode, p); this.sel = { kind: 'opening', id: o.id }; this.commit();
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
      const name = prompt(this.t('Name of the room'), `${this.t('Room')} ${B.rooms.length + 1}`);
      if (name == null) return;
      this.change('room'); E.addRoom(B, poly.map((q) => [q.x * 1000, -q.y * 1000]), name); this.commit();
    }
  }

  move(e) {
    const p = this.at(e);
    if (this.draft) { this.draft.b = this.draft.rect ? E.snapGrid(p, 50) : E.snapDraw(this.B, p, this.draft.a); this.render(); return; }
    if (!this.drag) return;
    const d = this.drag, P = this.project();
    const delta = E.snapGrid([p[0] - d.from[0], p[1] - d.from[1]], 50);
    if (!delta[0] && !delta[1] && !d.moved) return;
    d.moved = true;
    P.building = JSON.parse(d.snap);
    const B0 = this.B;
    if (d.kind === 'joint') E.moveJoint(B0, d.at, [d.at[0] + delta[0], d.at[1] + delta[1]]);
    if (d.kind === 'wall') E.moveWall(B0, B0.walls.find((w) => w.id === d.id), delta);
    if (d.kind === 'opening') E.moveOpening(B0, B0.openings.find((o) => o.id === d.id), E.snapGrid(p, 10));
    this.render();
  }

  up() {
    const r = this.draft?.rect ? this.draft : null;
    if (r) {
      this.draft = null;
      if (Math.abs(r.b[0] - r.a[0]) < 300 || Math.abs(r.b[1] - r.a[1]) < 300) { this.render(); return; }
      this.change('stairs'); E.setStairs(this.B, r.a, r.b); this.commit();
      return;
    }
    const d = this.drag; this.drag = null;
    if (!d?.moved) return;
    // the undo snapshot is the building before the drag
    const now = this.project().building; this.project().building = JSON.parse(d.snap);
    this.change('move'); this.project().building = now; this.commit();
  }

  info(text) { const s = this.el.querySelector('.ed-info'); if (s) s.textContent = text; }

  render() {
    const B = this.B, t = this.t, out = [];
    const n = this.project().building.storeys?.length ?? 0;
    if (this.storey > n) this.storey = 0;
    this.el.querySelector('.ed-storeys').innerHTML = n ? [t('Ground floor'), ...Array.from({ length: n }, () => t('Upper floor'))].map((x, k) => `<button data-storey="${k}" class="${k === this.storey ? 'on' : ''}">${esc(x)}</button>`).join('') : '';
    for (const b of this.el.querySelectorAll('[data-mode]')) { b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.mode === this.mode); if (/** @type {HTMLElement} */ (b).dataset.mode === 'stairs') /** @type {HTMLElement} */ (b).hidden = !this.storey; }
    const depth = (w) => span(projectBuildUps(this.project(), this.rules.buildUps)[w.buildUp ?? (w.exterior ? B.buildUps.exterior : B.buildUps.interior)] ?? { layers: [] });
    const pts = B.walls.flatMap((w) => [w.a, w.b]);
    if (!this.view || (!this.drag && !this.draft)) {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const box = pts.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [-6000, -5000, 6000, 5000];
      if (!this.view || this.mode === 'select') this.view = [box[0] - 1500, box[1] - 1500, box[2] + 1500, box[3] + 1500];
    }
    const [x0, y0, x1, y1] = this.view;
    this.svg.setAttribute('viewBox', `${x0} ${-y1} ${x1 - x0} ${y1 - y0}`);
    const P = (p) => `${p[0]},${-p[1]}`, k = (x1 - x0) / 900;   // mm per px
    if (this.background) { const g = this.background; out.push(`<image href="${g.src}" x="0" y="0" width="${(g.w / g.scale) * 1000}" height="${(g.h / g.scale) * 1000}" opacity="0.3"/>`); }
    // grid every metre
    for (let x = Math.ceil(x0 / 1000) * 1000; x < x1; x += 1000) out.push(`<line x1="${x}" y1="${-y1}" x2="${x}" y2="${-y0}" stroke="#eee" stroke-width="${k}"/>`);
    for (let y = Math.ceil(y0 / 1000) * 1000; y < y1; y += 1000) out.push(`<line x1="${x0}" y1="${-y}" x2="${x1}" y2="${-y}" stroke="#eee" stroke-width="${k}"/>`);
    // an upper storey: the walls of the storey below in grey, to draw on
    for (const w of B.below ?? []) out.push(`<line x1="${w.a[0]}" y1="${-w.a[1]}" x2="${w.b[0]}" y2="${-w.b[1]}" stroke="#bbb" stroke-width="${3 * k}" stroke-dasharray="${8 * k} ${5 * k}" pointer-events="none"/>`);
    const st = this.draft?.rect ? { x0: Math.min(this.draft.a[0], this.draft.b[0]), x1: Math.max(this.draft.a[0], this.draft.b[0]), y0: Math.min(this.draft.a[1], this.draft.b[1]), y1: Math.max(this.draft.a[1], this.draft.b[1]) } : B.stairs;
    if (st) out.push(`<rect x="${st.x0}" y="${-st.y1}" width="${st.x1 - st.x0}" height="${st.y1 - st.y0}" fill="#fff" stroke="#d0461b" stroke-width="${1.5 * k}" stroke-dasharray="${6 * k} ${3 * k}" pointer-events="none"/><text x="${(st.x0 + st.x1) / 2}" y="${-(st.y0 + st.y1) / 2}" text-anchor="middle" font-size="${11 * k}" fill="#d0461b" pointer-events="none">${esc(t('stairs'))} ${Math.round(st.x1 - st.x0)} × ${Math.round(st.y1 - st.y0)}</text>`);
    for (const r of B.rooms) {
      const sel = this.sel?.id === r.id;
      out.push(`<polygon points="${r.poly.map(P).join(' ')}" fill="${sel ? '#fde9b8' : '#f6f1e4'}" stroke="none" data-k="room" data-id="${esc(r.id)}"/>`);
      const c = r.poly.reduce((s, p) => [s[0] + p[0] / r.poly.length, s[1] + p[1] / r.poly.length], [0, 0]);
      out.push(`<text x="${c[0]}" y="${-c[1]}" text-anchor="middle" font-size="${12 * k}" fill="#666" pointer-events="none">${esc(r.name)}</text>`);
    }
    const nrm = normals(B);
    for (const w of B.walls) {
      const [lo, hi] = depth(w), n = nrm.get(w.id), q = (p, v) => [p[0] + n[0] * v, p[1] + n[1] * v];
      const sel = this.sel?.id === w.id;
      out.push(`<polygon points="${[q(w.a, lo), q(w.b, lo), q(w.b, hi), q(w.a, hi)].map(P).join(' ')}" fill="${w.exterior ? '#c9a66b' : '#dfc69a'}" stroke="${sel ? '#d0461b' : '#5b4a2e'}" stroke-width="${(sel ? 2.5 : 0.8) * k}" data-k="wall" data-id="${esc(w.id)}"><title>${esc(w.id)} ${Math.round(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]))} mm</title></polygon>`);
    }
    for (const o of B.openings) {
      const w = B.walls.find((x) => x.id === o.wall);
      if (!w) continue;
      const [lo, hi] = depth(w), n = nrm.get(w.id), d = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(...d), u = [d[0] / L, d[1] / L];
      const at = (s, v) => [w.a[0] + u[0] * (L / 2 + o.centre + s) + n[0] * v, w.a[1] + u[1] * (L / 2 + o.centre + s) + n[1] * v];
      const sel = this.sel?.id === o.id, h = o.width / 2;
      out.push(`<polygon points="${[at(-h, lo), at(h, lo), at(h, hi), at(-h, hi)].map(P).join(' ')}" fill="${o.kind === 'door' ? '#fff' : '#d8ecf7'}" stroke="${sel ? '#d0461b' : '#3d6f8f'}" stroke-width="${(sel ? 2.5 : 1) * k}" data-k="opening" data-id="${esc(o.id)}"/>`);
      const m = at(0, hi + 250);
      out.push(`<text x="${m[0]}" y="${-m[1]}" text-anchor="middle" dominant-baseline="middle" font-size="${10 * k}" fill="#3d6f8f" pointer-events="none">${esc(o.id)}</text>`);
    }
    if (this.mode === 'select') for (const p of [...new Map(pts.map((p) => [p.join(','), p])).values()]) out.push(`<circle cx="${p[0]}" cy="${-p[1]}" r="${5 * k}" fill="#fff" stroke="#d0461b" stroke-width="${1.5 * k}" data-k="joint" data-p="${JSON.stringify(p)}" style="cursor:move"/>`);
    if (this.draft && !this.draft.rect) out.push(`<line x1="${this.draft.a[0]}" y1="${-this.draft.a[1]}" x2="${this.draft.b[0]}" y2="${-this.draft.b[1]}" stroke="#d0461b" stroke-width="${2 * k}" stroke-dasharray="${6 * k} ${4 * k}"/><text x="${(this.draft.a[0] + this.draft.b[0]) / 2}" y="${-(this.draft.a[1] + this.draft.b[1]) / 2 - 8 * k}" font-size="${11 * k}" text-anchor="middle" fill="#d0461b">${Math.round(Math.hypot(this.draft.b[0] - this.draft.a[0], this.draft.b[1] - this.draft.a[1]))}</text>`);
    this.svg.innerHTML = out.join('');
    const s = this.sel && (B.walls.find((w) => w.id === this.sel.id) ?? B.openings.find((o) => o.id === this.sel.id) ?? B.rooms.find((r) => r.id === this.sel.id));
    if (!this.drag) this.info(s ? (s.a ? `${t('Wall')} ${s.id}: ${Math.round(Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]))} mm, ${(s.exterior ? t('exterior') : t('interior'))}` : s.kind ? `${s.id}: ${s.kind} ${s.width} × ${s.height ?? 'auto'}` : `${s.name}`) : t({ select: 'Click a wall, opening or room; drag a corner or a wall.', exterior: 'Click the corners of the outline; click the first corner again to close it.', interior: 'Click the start and the end of the wall, on or near other walls.', door: 'Click on a wall.', window: 'Click on a wall.', room: 'Click inside a room.', stairs: 'Drag a rectangle: the opening in the floor for the stairs.' }[this.mode]));
  }
}
