// The view of the plan editor (zoom, pan, two fingers) and the snapping of what is dragged: an opening to the middle of
// its space or in line with the openings of another wall, a wall in line with other walls. Lengths in mm, y up.
import { gaps, startIsLeft } from '../core/objects.js';
import { whileDown } from './common/onplan.js';

const PULL = 9;   // px: so near, a guide takes over

export class ViewPort {
  /** @param {SVGSVGElement} svg @param {{ draw: () => void, stop: () => void }} o draw: show the new view; stop: a second finger ends a drag */
  constructor(svg, { draw, stop }) {
    this.svg = svg; this.draw = draw; this.stop = stop;
    /** @type {number[] | null} */ this.box = null; this.auto = true; this.moving = false;
    /** @type {Map<number, number[]>} */ this.fingers = new Map(); /** @type {any} */ this.pinch = null;
    svg.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), [e.clientX, e.clientY]); }, { passive: false });
    svg.addEventListener('pointerdown', (e) => { this.fingers.set(e.pointerId, [e.clientX, e.clientY]); if (this.fingers.size === 2) { this.stop(); this.pinch = this.span(); } }, true);
    svg.addEventListener('pointermove', (e) => {
      if (!this.fingers.has(e.pointerId)) return;
      this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (!this.pinch || this.fingers.size !== 2) return;
      const n = this.span(), o = this.pinch;
      this.zoom(n.d / o.d, o.at, false); this.move([n.at[0] - o.at[0], n.at[1] - o.at[1]]); this.pinch = n; this.draw();
    }, true);
    const off = (/** @type {PointerEvent} */ e) => { this.fingers.delete(e.pointerId); if (!this.fingers.size) this.pinch = null; };
    window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off);
  }

  /** What is in view, [x0, y0, x1, y1]; null: the whole plan again. */
  get view() { return this.box; }
  set view(v) { this.box = v; this.auto = true; }
  get pinching() { return !!this.pinch; }
  get busy() { return this.moving || !!this.pinch; }
  fit(box) { this.box = box; }

  /** Set the view on the drawing; the mm of one pixel. */
  apply() {
    const [x0, y0, x1, y1] = this.box ?? [0, 0, 1, 1];
    this.svg.setAttribute('viewBox', `${x0} ${-y1} ${x1 - x0} ${y1 - y0}`);
    return this.scale();
  }
  scale() { const [x0, y0, x1, y1] = this.box ?? [0, 0, 1, 1]; return Math.max((x1 - x0) / (this.svg.clientWidth || 700), (y1 - y0) / (this.svg.clientHeight || 500)); }
  /** The view as wide and high as the drawing on the screen, for the grid. */
  shown() {
    const [x0, y0, x1, y1] = this.box ?? [0, 0, 1, 1], k = this.scale(), w = (this.svg.clientWidth || 700) * k, h = (this.svg.clientHeight || 500) * k, x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    return [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
  }
  /** The place on the plan of a point of the screen. @param {number} x @param {number} y */
  at(x, y) { const r = this.svg.getBoundingClientRect(), [x0, , , y1] = this.shown(), k = this.scale(); return [x0 + (x - r.left) * k, y1 - (y - r.top) * k]; }

  /** @param {number} f @param {number[]} [at] the point of the screen that stays @param {boolean} [draw] */
  zoom(f, at, draw = true) {
    if (!this.box) return;
    const r = this.svg.getBoundingClientRect(), p = at ? this.at(at[0], at[1]) : this.at(r.left + r.width / 2, r.top + r.height / 2), k = this.scale(), g = Math.max(0.3 / k, Math.min(60 / k, 1 / f)), b = this.shown();
    this.box = b.map((v, i) => p[i % 2] + (v - p[i % 2]) * g); this.auto = false;
    if (draw) this.draw();
  }
  /** @param {number[]} d px */
  move(d) { if (!this.box) return; const k = this.scale(); this.box = this.box.map((v, i) => v + (i % 2 ? d[1] : -d[0]) * k); this.auto = false; }
  span() { const [a, b] = [...this.fingers.values()]; return { d: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }

  /** Move the view with the pointer; a press without a move is a click. @param {PointerEvent} e @param {() => void} click */
  pan(e, click) {
    let at = [e.clientX, e.clientY], moved = false; const from = at;
    /** @param {PointerEvent} ev */
    const move = (ev) => {
      if (this.pinch || (!moved && Math.hypot(ev.clientX - from[0], ev.clientY - from[1]) < 5)) return;
      moved = this.moving = true; this.move([ev.clientX - at[0], ev.clientY - at[1]]); at = [ev.clientX, ev.clientY]; this.draw();
    };
    whileDown(move, () => { this.moving = false; if (!moved && !this.pinch) click(); });
  }
}

const mid = (w) => [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];
/** 0: the wall runs along x, 1: along y, null: at an angle. */
const axis = (w) => (Math.abs(w.a[1] - w.b[1]) < 1 ? 0 : Math.abs(w.a[0] - w.b[0]) < 1 ? 1 : null);

/** Pull an opening to the middle of the space it has, or in line with an opening of a wall along the same axis. @param {any} ed the editor @param {any} o */
export function snapOpening(ed, o) {
  const B = ed.B, w = B.walls.find((x) => x.id === o?.wall), pull = PULL * ed.port.scale(); ed.guides = [];
  if (!w) return;
  const g = gaps(ed.project(), ed.rules, { kind: 'opening', obj: o, view: B }), ax = axis(w);
  const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1, u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], at = (c) => mid(w).map((v, i) => v + u[i] * c);
  if (g) {   // the free length beside it the same on both sides
    const c = o.centre + ((g.right - g.left) / 2) * (startIsLeft(B, w) ? 1 : -1);
    if (Math.abs(c - o.centre) < pull) { o.centre = Math.round(c); const p = at(o.centre), n = [-u[1] * 700, u[0] * 700]; ed.guides = [[[p[0] - n[0], p[1] - n[1]], [p[0] + n[0], p[1] + n[1]]]]; return; }
  }
  if (ax == null) return;
  const here = at(o.centre)[ax]; let best = null;
  for (const x of B.openings) {
    const v = B.walls.find((q) => q.id === x.wall);
    if (!v || v.id === w.id || axis(v) !== ax) continue;
    const l = Math.hypot(v.b[0] - v.a[0], v.b[1] - v.a[1]) || 1, p = mid(v).map((m, i) => m + ((v.b[i] - v.a[i]) / l) * x.centre), d = p[ax] - here;
    if (Math.abs(d) < pull && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, p };
  }
  if (best) { o.centre = Math.round(o.centre + best.d * Math.sign(u[ax])); ed.guides = [[at(o.centre), best.p]]; }
}

/** Pull a wall that is moved sideways in line with another wall along the same axis. @param {any} ed @param {any} w @param {number[]} delta */
export function snapWall(ed, w, delta) {
  const ax = axis(w), pull = PULL * ed.port.scale(); ed.guides = [];
  if (ax == null) return delta;
  const across = 1 - ax, to = w.a[across] + delta[across]; let best = null;
  for (const v of ed.B.walls) { if (v.id === w.id || axis(v) !== ax || Math.abs(v.a[across] - w.a[across]) < 1) continue; const d = v.a[across] - to; if (Math.abs(d) < pull && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, v }; }
  if (!best) return delta;
  const line = best.v.a[across], ends = [w.a[ax], w.b[ax], best.v.a[ax], best.v.b[ax]], P = (x) => (ax ? [line, x] : [x, line]);
  ed.guides = [[P(Math.min(...ends)), P(Math.max(...ends))]];
  return ax ? [delta[0] + best.d, delta[1]] : [delta[0], delta[1] + best.d];
}
