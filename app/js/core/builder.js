// The builder: the generators place parts, fasteners and hardware through this API; lists, checks and outputs only
// read from it. Ported from Buildplans kern/model.js (the Bouwer) with English names (docs/provenance.md).
//
// A part is a convex polygon extruded over a thickness. `parts` holds timber only (it is cut, fixed, counted and
// checked); everything else (piers, roofing, flashing, hardware) is a `shape`: drawn and weighed, not cut.
import { minTip } from './catalog.js';
import { stepRank } from './steporder.js';
import { add, sub, mul, dot, cross, norm, centroid, inside, partBounds, cellKey } from './geometry.js';
import { parseSize } from './catalog.js';
import { ROLE } from './roles.js';
import { percentOf } from './rounding.js';

const EPS = 0.01;
/** @typedef {(top: any, r: any, member: string, section: string) => string} Say the text of a strength result */

/**
 * Make a part from a polygon (bottom face), its normal n (extrusion direction), length axis `axis` and thickness t.
 * @param {any} o
 */
export function makePart(o) {
  const n = norm(o.n), U = norm(o.axis), V = cross(n, U);
  const bottom = o.poly.map((p) => [...p]);
  const top = bottom.map((p) => add(p, mul(n, o.t)));
  const p0 = bottom[0];
  let prof = bottom.map((p) => [dot(sub(p, p0), U), dot(sub(p, p0), V)]);
  const umin = Math.min(...prof.map((q) => q[0])), vmin = Math.min(...prof.map((q) => q[1]));
  const umax = Math.max(...prof.map((q) => q[0])), vmax = Math.max(...prof.map((q) => q[1]));
  prof = prof.map(([u, v]) => [u - umin, v - vmin]);
  const part = {
    name: o.name,
    role: o.role,
    kind: o.kind ?? 'member',
    section: o.section,
    group: o.group,
    t: o.t,
    w: o.w ?? vmax - vmin,
    length: o.length ?? umax - umin,
    angleA: o.angleA ?? 0,
    angleB: o.angleB ?? 0,
    n, U, V,
    profile: prof,
    bottom, top,
    note: o.note,
    faces: /** @type {any[]} */ ([]),
    mid: /** @type {number[]} */ ([]),
  };
  part.faces = makeFaces(part);
  part.mid = centroid([...bottom, ...top]);
  return part;
}

function makeFaces(d) {
  const k = d.bottom.length;
  const faces = [d.bottom.slice().reverse(), d.top.slice()];
  for (let i = 0; i < k; i++) { const j = (i + 1) % k; faces.push([d.bottom[i], d.bottom[j], d.top[j], d.top[i]]); }
  const c = centroid([...d.bottom, ...d.top]);
  return faces.map((pts) => {
    let nn = newell(pts);
    const fc = centroid(pts);
    if (dot(nn, sub(fc, c)) < 0) { pts = pts.slice().reverse(); nn = mul(nn, -1); }
    return { pts, n: nn, c: fc };
  });
}

function newell(pts) {
  let n = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    n = add(n, [(a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])]);
  }
  return norm(n);
}

/** Local axes: u along a wall, v into the building, z up. Returns helpers that place parts in local coordinates. */
export function axes(b, { o = [0, 0, 0], u = [1, 0, 0], v = [0, 1, 0] }) {
  const p = (a, c, z) => [0, 1, 2].map((i) => o[i] + a * u[i] + c * v[i] + z * (i === 2 ? 1 : 0));
  const d = (a, c, z) => [0, 1, 2].map((i) => a * u[i] + c * v[i] + z * (i === 2 ? 1 : 0));
  return {
    b, p, d,
    /** axis-aligned box between two local corners */
    box(name, section, a, c, extra = {}) {
      const P1 = p(...a), P2 = p(...c);
      return b.box({ name, section, min: P1.map((x, i) => Math.min(x, P2[i])), max: P1.map((x, i) => Math.max(x, P2[i])), ...extra });
    },
    part(name, section, poly, n, axis, extra = {}) {
      return b.part({ name, section, poly: poly.map((q) => p(...q)), n: d(...n), axis: norm(d(...axis)), ...extra });
    },
    screw(pos, dir, o2) { return b.screw({ pos: p(...pos), dir: norm(d(...dir)), ...o2 }); },
  };
}

export class Builder {
  /**
   * @param {import('./catalog.js').Catalog} cat
   * @param {{ groups: string[], fastenerMaterial: string }} opts
   */
  constructor(cat, { groups, fastenerMaterial }) {
    this.cat = cat;
    this.groups = groups;
    this.fastenerMaterial = fastenerMaterial;
    /** @type {any[]} timber */
    this.parts = [];
    /** @type {any[]} piers, roofing, flashing, hardware (drawn and weighed, not cut) */
    this.shapes = [];
    /** @type {any[]} screws and bolts */
    this.fixings = [];
    /** @type {Map<string, string[]>} what the nails and staples on the list fix (generate/fixings.js) */
    this.fastens = new Map();
    /** @type {any[]} loose items and bought units: { id, name, nameSv, count, priceEach, note } */
    this.items = [];
    /** @type {{ type: 'error'|'warning'|'info', text: string, code: string }[]} */
    this.messages = [];
    /** @type {string[]} */
    this.steps = [];
    /** the id of each step (core/steporder.js) @type {string[]} */
    this.stepIds = [];
    /** @type {{ label: string, value: string }[]} */
    this.info = [];
    /** @type {any[]} */
    this.dimensions = [];
    /** @type {any[]} structural checks (bending) */
    /** @type {Map<string, { id: string, amount: number, notes: Set<string> }>} materials by quantity */
    this.quantities = new Map();
    /** @type {{ id: string, amount: number, note: string }[]} */ this._less = [];   // deduct()
    this.strength = [];
    /** the roof asked for is refused and not built (an error says why): what it holds and is held by is not fixed yet */
    this.roofless = false;
    /** @type {{ id: number, name: string, note: string, depth: number }[]} closed assemblies in order of making */
    this.assemblies = [];
    /** @type {any[]} open assemblies */
    this._open = [];
    this._count = 0;
  }

  // ---------- assemblies ----------
  /** Start an assembly (a wall, a rafter pair): its own drawing and step. @param {string} name @param {string} [note] */
  begin(name, note = '') {
    const id = ++this._count;
    this._open.push({ id, name, note });
    return id;
  }
  end() {
    const s = this._open.pop();
    if (s) this.assemblies.push({ id: s.id, name: s.name, note: s.note, depth: this._open.length });
  }
  _path() { return this._open.length ? this._open.map((x) => x.id) : undefined; }

  // ---------- parts ----------
  _group(section, groups) {
    const g = groups ?? this.groups;
    const r = this.cat.findSection(section, g);
    if (!r) {
      this.message('error', `Section ${section.replace('x', '×')} is not a standard size in ${g.map((x) => this.cat.groupName(x)).join(' / ')}.`, 'material.section');
      return g[0];
    }
    if (r.item.confidence === 'low') this.message('warning', `Section ${section} (${this.cat.groupName(r.group)}) may not be available – check in the store.`, 'material.uncertain');
    return r.group;
  }

  _add(d, o) {
    const path = this._path();
    if (path) d.assembly = path;
    if (o.origin) d.origin = o.origin;
    if (o.element) d.element = o.element;
    if (o.rip) { d.rip = o.rip; d.w = o.rip; }
    if (o.works) d.works = true;
    if (o.of) d.of = o.of;                // a piece of another part's board (a tooth of a cut stringer): not cut or weighed again          // tongue-and-groove cladding or boarding: one fixing per crossing on purpose
    this.parts.push(d);
    const maxL = d.group ? this.cat.maxLengthOf(d.group, d.section) : this.cat.maxLength;
    if (d.length > maxL + EPS) this.message('error', `${d.name} is ${Math.round(d.length)} mm – longer than the longest stock length (${maxL} mm).`, 'material.length');
    return d;
  }

  /**
   * A timber part from a polygon. o: { name, role, section, poly, n, axis, length?, angleA?, angleB?, groups?, rip? };
   * `role` from core/roles.js says what the part is, `name` is its label.
   */
  part(o) {
    // across: the polygon is the side of the member (thickness × length) and it is extruded over its width – a
    // sloping top plate or a stud with a sloping top cut, drawn in the plane of its wall
    const s = parseSize(o.section), [t, w] = o.across ? [s.w, s.t] : [s.t, s.w];
    const group = o.group ?? this._group(o.section, o.groups);
    return this._add(makePart({ ...o, t, w: o.rip ?? w, group }), o);
  }

  /** An axis-aligned timber part between min and max; the section decides which axis is thickness and width. */
  box(o) {
    const { t, w: w0 } = parseSize(o.section);
    const w = o.rip ?? w0;
    const m = sub(o.max, o.min).map(Math.abs);
    let [iT, iW, iL] = [0, 1, 2].sort((a, b) => m[a] - m[b]);
    if (Math.abs(m[iT] - t) > EPS && Math.abs(m[iW] - t) < EPS) [iT, iW] = [iW, iT];
    if (Math.abs(m[iT] - t) > EPS || Math.abs(m[iW] - w) > EPS) {
      const a = [0, 1, 2].find((i) => Math.abs(m[i] - t) < EPS);
      const aw = [0, 1, 2].find((i) => i !== a && Math.abs(m[i] - w) < EPS);
      if (a === undefined || aw === undefined) throw new Error(`Box ${o.name}: size ${m.map(Math.round)} does not match ${o.section}`);
      iT = a; iW = aw; iL = 3 - iT - iW;
    }
    const e = (i) => { const v = [0, 0, 0]; v[i] = 1; return v; };
    const lo = o.min.map((x, i) => Math.min(x, o.max[i])), hi = o.min.map((x, i) => Math.max(x, o.max[i]));
    const P = (a, b) => { const p = [...lo]; p[iL] = a ? hi[iL] : lo[iL]; p[iW] = b ? hi[iW] : lo[iW]; return p; };
    return this.part({ ...o, poly: [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], n: e(iT), axis: e(iL), length: o.length ?? m[iL] });
  }

  /** A shape that is not cut from timber: pier, roofing, flashing. o: { name, role, poly, n, axis, t, colour, kg, layer? } */
  shape(o) {
    const d = makePart({ ...o, kind: 'shape', group: 'shape' });
    Object.assign(d, { colour: o.colour ?? '#333333', kg: o.kg ?? 0 });
    if (o.layer) d.layer = o.layer;
    if (o.opacity != null) d.opacity = o.opacity;
    if (o.hardware) d.hardware = o.hardware;
    if (o.cast) d.cast = true;   // concrete cast on the site (ifcclasses.js)
    const path = this._path();
    if (path) d.assembly = path;
    this.shapes.push(d);
    return d;
  }

  // ---------- fixings ----------
  /** Carriage bolt through `grip` mm of timber. */
  bolt({ pos, dir, grip, d = 10, label }) {
    const c = this.cat.chooseBolt(d, grip);
    if (c.tooShort) this.message('error', `No carriage bolt M${d} long enough for ${grip} mm.`, 'material.bolt');
    this._fixing({ kind: 'bolt', d, L: c.L, grip, pos, dir: norm(dir), mat: this.fastenerMaterial, label, hole: d + this.cat.fasteners.bolts.carriage_bolt.hole_clearance_mm });
  }

  /**
   * Screw: through = thickness of the first part, receive = available depth in the second part, penetration =
   * wanted depth in the second part. pair: two screws side by side (rule: 2 per crossing), both inside both parts.
   */
  screw(o) {
    if (o.pair) {
      const { pair, ...r } = o, n = norm(o.dir);
      const at = (p, k) => p.map((v, i) => v + n[i] * k);
      const head = this.partWithin(at(o.pos, 1), 0.3);
      const L = (o.through ?? 0) + (o.penetration ?? 20);
      const recv = head && this.partWithin(at(o.pos, L - 2), 0.3, (d) => d !== head);
      const ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].filter((a) => Math.abs(dot(a, n)) < 0.5);
      const mv = (a, k) => o.pos.map((v, i) => v + a[i] * k);
      const cand = [];
      for (const d of [15, 12, 20, 10, 8]) for (const a of ax) cand.push([mv(a, -d), mv(a, d)]);
      for (const d of [20, 16]) for (const a of ax) cand.push([o.pos, mv(a, d)], [o.pos, mv(a, -d)]);
      if (head && recv) for (const [pa, pc] of cand) {
        if ([pa, pc].every((p) => inside(head, at(p, (o.through ?? 2) / 2), -2.5) && inside(recv, at(p, ((o.through ?? 0) + L) / 2), -2.5) && inside(recv, at(p, L - 2), 0.3))) {
          this.screw({ ...r, pos: pa }); this.screw({ ...r, pos: pc }); return;
        }
      }
      this.screw(r);
      return;
    }
    const { pos, dir, through, receive = Infinity, type, label, penetration, existing } = o;
    // more types to choose from: the first with a length that holds in the second part
    if (Array.isArray(type)) { const f = this.cat.fitScrew(through, receive, type, penetration); this.screw({ ...o, type: f?.type ?? type[0], penetration: f?.penetration ?? penetration }); return; }
    const s0 = this.cat.fasteners.screws[type];
    const wanted = through + Math.max(minTip(s0.diameter), penetration ?? Math.max(8 * s0.diameter, through));
    const maxL = through + receive - 5;
    let s = this.cat.chooseScrew(type, Math.min(wanted, maxL));
    if (s.L > maxL) {
      const shorter = [...s0.lengths].reverse().find((l) => l <= maxL);
      if (shorter) s = { ...s, L: shorter };
      else this.message('warning', `${label}: no ${s0.name} short enough (max ${Math.round(maxL)} mm).`, 'material.screw');
    }
    // existing: the tip goes into the existing building, not into a part of the model
    this._fixing({ kind: 'screw', type, d: s.d, L: s.L, pos, dir: norm(dir), mat: this.fastenerMaterial, label, predrill: s0.predrill_mm, ...(existing ? { existing: true } : {}) });
  }

  /** Nails through a sheet into the member under it (a gusset): pos on the face of the member, dir into it; one fixing stands for `count` nails. */
  nail({ pos, dir, type, count = 1, label }) {
    const s0 = this.cat.fasteners.screws[type];
    this._fixing({ kind: 'nail', type, d: s0.diameter, L: s0.lengths[0], pos, dir: norm(dir), mat: this.fastenerMaterial, label, count });
  }

  _fixing(f) {
    const path = this._path();
    if (path) f.assembly = path;
    this.fixings.push(f);
  }

  // ---------- items ----------
  /** A loose item or bought unit from the catalogue (roofing, piers, a window). @param {string} id @param {number} count @param {string} [note] */
  item(id, count, note = '', { placed = false } = {}) {
    const a = this.cat.item(id);
    if (!a) { this.message('error', `Item ${id} is not in the catalogue.`, 'material.item'); return; }
    if (a.placed && !placed) this.message('error', `Check: ${id} is hardware with a fixed position – place it with b.hardware.`, 'check.hardwarePlace');
    const found = this.items.find((x) => x.id === id);
    if (found) { found.count += count; return; }
    this.items.push({ id, name: a.name, nameSv: a.name_sv, count, priceEach: a.price_each, note: note || a.note || '', verify: !!a.verify });
  }

  /**
   * A material bought by area, volume or length (sheets, insulation, membrane, concrete): the amount in the
   * catalogue's unit, added up per material; the shopping list rounds up to packs with the waste factor.
   * @param {string} id @param {number} amount @param {string} [note]
   */
  quantity(id, amount, note = '') {
    const m = this.cat.material(id);
    if (!m) { this.message('error', `Material ${id} is not in the catalogue.`, 'material.item'); return; }
    if (!(amount > 0)) return;
    const q = this.quantities.get(id) ?? { id, amount: 0, notes: new Set() };
    q.amount += amount; if (note) q.notes.add(note);
    this.quantities.set(id, q);
  }

  /** Less of a material: what another part takes the place of. Taken off at the end (settle), whatever was added first. @param {string} id @param {number} amount @param {string} note */
  deduct(id, amount, note) { if (amount > 0) this._less.push({ id, amount, note }); }

  /** Take the deductions off the quantities; never below nothing. */
  settle() {
    for (const { id, amount, note } of this._less) {
      const q = this.quantities.get(id); if (!q) continue;
      q.amount -= amount; q.notes.add(note);
      if (!(q.amount > 1e-9)) this.quantities.delete(id);
    }
    this._less = [];
  }

  /**
   * A bought unit of its own size, priced per m² (a house window or door; a roof truss by its span with h = 1000).
   * @param {string} id @param {number} w @param {number} h @param {string} note @param {string} [label] instead of "w × h" in the name
   */
  unit(id, w, h, note, label) {
    const price = this.cat.unitPrice(id, (w * h) / 1e6), u = this.cat.materials.units?.[id];
    if (price == null) { this.message('error', `Unit ${id} is not in the catalogue.`, 'material.item'); return; }
    const key = `${id}:${w}x${h}`, found = this.items.find((x) => x.id === key);
    if (found) { found.count++; if (!found.notes.includes(note)) { found.notes.push(note); found.note = found.notes.join(', '); } return; }
    this.items.push({ id: key, unit: true, name: `${u.name} ${label ?? `${w} × ${h}`}`, nameSv: u.name_sv, count: 1, priceEach: price, note, notes: [note], verify: !!u.verify });
  }

  /** Hardware with a position: drawn as a thin plate, counted in the shopping list. */
  hardware({ id, pos, n, axis, size = [60, 30, 3], label = '', count = 1, note }) {
    this.item(id, count, note ?? label, { placed: true });
    const N = norm(n), A = norm(axis), B = cross(N, A), [l, w, t] = size;
    const c = (a, b) => add(pos, add(mul(A, (a * l) / 2), mul(B, (b * w) / 2)));
    const name = label || this.cat.item(id)?.name || id;
    return this.shape({ name, role: ROLE.hardware, poly: [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)], n: N, axis: A, t, colour: '#3b3b3b', kg: 0, hardware: { id, label: name } });
  }

  /** Angle bracket: two legs, normals nA and nB, corner c; legB: the leg on face B where it is another length. */
  angleBracket({ c, nA, nB, note = '', leg = 70, legB = leg, width = 40, id = 'angle_bracket_70', label = 'angle bracket 70' }) {
    const A = norm(nA), B = norm(nB);
    this.hardware({ id, pos: add(c, mul(B, leg / 2)), n: A, axis: B, size: [leg, width, 3], label, note });
    this.hardware({ id, count: 0, pos: add(c, mul(A, legB / 2)), n: B, axis: A, size: [legB, width, 3], label, note });
  }

  // ---------- messages and annotations ----------
  /** @param {'error'|'warning'|'info'} type @param {string} text @param {string} [code] */
  message(type, text, code = 'design') { if (!this.messages.some((m) => m.text === text)) this.messages.push({ type, text, code }); }
  /** The generator changed a setting that did not fit: a warning, never a silent change. @param {string} text */
  adjusted(text) { this.message('warning', text, 'adjusted'); }
  /** @param {string} label @param {string} value */
  infoLine(label, value) { this.info.push({ label, value }); }
  /** A step of the build sequence, put at its place (core/steporder.js) whenever it is written. @param {string} id @param {string} text */
  step(id, text) {
    const r = stepRank(id); let i = this.stepIds.length;
    while (i && stepRank(this.stepIds[i - 1]) > r) i--;
    this.stepIds.splice(i, 0, id); this.steps.splice(i, 0, text);
  }
  /** Dimension line. view: front|side|top ; dir: h|v ; side: top|bottom|left|right */
  dimension(view, p1, p2, dir, side, level = 0, text = undefined) { this.dimensions.push({ view, p1, p2, dir, side, level, text }); }

  /**
   * Simple bending check (point-load equivalent, as in Buildplans): stress ≤ fmd and deflection ≤ L/200.
   * Replaced by the Eurocode checks of phase 4 (`structure/`).
   */
  bending({ name, L, t, w, n = 1, P = 1000, E = 9000, fmd = 12, g = 1.5 }) {
    if (!(L > 0)) return null;
    const I = (n * w * t ** 3) / 12, W = (n * w * t ** 2) / 6;
    const defl = (P * L ** 3) / (48 * E * I), M = (P * L) / 4, sigma = (g * M) / W, max = Math.max(2, L / 200);
    const r = { name, L, P, n, deflection: defl, max, sigma, fmd, ok: sigma <= fmd && defl <= max };
    this.strength.push(r);
    const kg = Math.round(P / 10);
    if (sigma > fmd) this.message('error', `Strength: ${name} is too weak – span ${Math.round(L)} mm, ${kg} kg gives ${sigma.toFixed(1)} N/mm² (max ${fmd}).`, 'strength.bending');
    else if (defl > max) this.message('warning', `Strength: ${name} deflects ${defl.toFixed(1)} mm under ${kg} kg (limit ${max.toFixed(1)} mm).`, 'strength.deflection');
    return r;
  }

  /**
   * A member checked by calculation: its entry in `strength` (what the report and the structure tab show) and one
   * message, info when it passes and an error when not. kind 'beam': r is a result of structure/members.js
   * ({ L, load, ok, result: { utilisation, governs, checks } }); 'foundation': r is { ok, checks }. The texts (and
   * `ok`, which decides the type of the message; r.ok by default) are functions of the governing check top { u, check }, r, member and section;
   * by default "member: section, utilisation n % (check)."
   * Nothing without a result. @returns the governing check
   * @param {'beam'|'foundation'} kind @param {string} member @param {any} r @param {string} section
   * @param {{ code: string, ok?: (top: any, r: any) => boolean, text?: Say, info?: Say, error?: Say }} o
   */
  strengthResult(kind, member, r, section, { code, ok = () => r.ok, text = (top) => `${member}: ${section}, utilisation ${percentOf(top.u)} % (${top.check}).`, info = text, error = text }) {
    if (!r) return undefined;
    let top;
    if (kind === 'foundation') {
      const u = Math.max(...r.checks.map((c) => c.u));
      top = { u, check: r.checks.find((c) => c.u === u)?.check };
      this.strength.push({ kind, member, section, ok: r.ok, utilisation: u, governs: top.check, checks: r.checks });
    } else {
      const checks = r.result?.checks ?? [];
      top = checks.reduce((a, c) => (c.u > a.u ? c : a), { u: 0 });
      this.strength.push({ kind, member, section, span: r.L, load: r.load, ok: r.ok, utilisation: r.result?.utilisation, governs: r.result?.governs, checks });
    }
    const pass = ok(top, r);
    this.message(pass ? 'info' : 'error', (pass ? info : error)(top, r, member, section), code);
    return top;
  }

  /** Parts and shapes of an assembly (by id). @param {number} id */
  partsOf(id) { return this.parts.filter((d) => d.assembly?.includes(id)); }
  /**
   * Timber parts whose bounds (plus 20 mm) hold point p, in order of making. The grid index grows with the parts
   * (parts are only ever appended), so a query costs a cell lookup instead of a scan or a rebuild.
   */
  _near(p) {
    const CELL = 300, M = 20;
    if (!this._grid) { this._grid = new Map(); this._gridCount = 0; }
    for (; this._gridCount < this.parts.length; this._gridCount++) {
      const i = this._gridCount, bb = partBounds(this.parts[i]);
      const lo = bb.map(([a]) => Math.floor((a - M) / CELL)), hi = bb.map(([, c]) => Math.floor((c + M) / CELL));
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
        const k = cellKey(x, y, z), l = this._grid.get(k); if (l) l.push(i); else this._grid.set(k, [i]);
      }
    }
    return this._grid.get(cellKey(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL), Math.floor(p[2] / CELL))) ?? [];
  }
  /** The first timber part (in order of making) with p inside it within tol, optionally filtered. */
  partWithin(p, tol, filter = null) {
    for (const i of this._near(p)) { const d = this.parts[i]; if ((!filter || filter(d)) && inside(d, p, tol)) return d; }
    return undefined;
  }
  /** Timber part that contains point p (strictly inside), optionally filtered; the first one in order of making. */
  partAt(p, filter = null) { return this.partWithin(p, -2, filter); }
}
