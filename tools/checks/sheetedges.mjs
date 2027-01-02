// The sheets on the walls (layers.js, sheetframe.js) as they are built: every edge that is nailed or screwed lies on
// timber, and no board is larger than the one that is bought. Measured on the finished 3D model – the outline of every
// sheet against the timber behind it – and not on the plan the generator made, over all templates and all wall build-ups.
import { cat, rules, project, run, purlinHouse, monoRafterHouse, tieTwoStorey, steppedTieHouse, halfTieL } from './shared.mjs';
import { SKIN } from '../../app/js/core/roles.js';
import { inside, partBounds, cellKey } from '../../app/js/core/geometry.js';

const SHEET = new Set(['plasterboard', 'bracingSheet', 'windBarrier']);
/** The timber has to begin within NEAR of the edge and reach at least BEARING into the sheet (Derome, product sheet OSB3 ContiZero 2022: every edge on a stud, at least 20 mm in on the sheet). */
const NEAR = 5, BEARING = 20;
/** The longest piece of an edge that may hang free: less than the spacing of the edge fasteners (rules/structure.yaml racking). */
const FREE = 120, STEP = 20;
/** Over and under an opening, out to its king studs, no panel braces: the spacing of the fasteners in the field, between the head and the plate. */
const FREE_OPENING = 340;
/** The outer sheet of a wall over a floor zone ends level with the floor board: the thickness of that board over the rim joist. */
const OVER_RIM = 25;
/** Under the eaves a gable sheet runs on past the end of its wall over the end of the roof: a triangle this wide, held at the end stud. */
const EAVES = 320;

/** The timber of a model on a grid, for the question "is there timber at p?". @param {any} model */
function timber(model) {
  const CELL = 300, grid = new Map(), C = (x) => Math.floor(x / CELL);
  // (the chipboard of an upper floor stands flush with the rim joist under it: the outer sheet runs up to its top)
  // (not the battens of the ventilated cavity, on the other side of the outer sheet)
  for (const d of [...model.parts.filter((x) => x.role !== 'cavityBatten' && !SKIN.has(x.role)), ...model.shapes.filter((x) => x.role === 'floorSheet')]) {
    const [x, y, z] = partBounds(d);
    for (let i = C(x[0]); i <= C(x[1]); i++) for (let j = C(y[0]); j <= C(y[1]); j++) for (let k = C(z[0]); k <= C(z[1]); k++) { const q = cellKey(i, j, k); if (!grid.has(q)) grid.set(q, []); grid.get(q).push(d); }
  }
  return (p) => (grid.get(cellKey(C(p[0]), C(p[1]), C(p[2]))) ?? []).some((d) => inside(d, p, 0.6));
}

/**
 * The faults of the wall sheets of a model: edges without timber behind them and boards larger than the catalogue sells.
 * @param {any} model @returns {{ kind: 'edge' | 'size', text: string, wall: string }[]}
 */
export function sheetFaults(model) {
  const at = timber(model), out = [], walls = new Map(model.assemblies.map((a) => [a.id, a.name]));
  const sheets = model.shapes.filter((s) => s.outward && SHEET.has(s.role) && s.t > 2);
  const osb = Math.max(0, ...sheets.filter((s) => s.role === 'bracingSheet').map((s) => s.t));
  // the pieces of one board round an opening are one sheet: no joint between them, and one size
  const uz = (s) => { const k = Math.abs(s.n[1]) > 0.5 ? 0 : 1; return (p) => [p[k], p[2]]; }, box = (s) => { const q = s.bottom.map(uz(s)); return [0, 1].flatMap((k) => [Math.min(...q.map((x) => x[k])), Math.max(...q.map((x) => x[k]))]); };
  const boards = new Map();
  for (const s of sheets) if (s.sheet) boards.set(s.sheet, [...(boards.get(s.sheet) ?? []), { s, b: box(s) }]);
  // the ends of the sheets of each wall, per side
  const ends = new Map(); for (const s of sheets) { const U = Math.abs(s.n[1]) > 0.5 ? 0 : 1, key = `${walls.get(s.assembly?.[0]) ?? '?'}/${Math.round(s.bottom[0][1 - U])}`, b = box(s), o = ends.get(key) ?? [Infinity, -Infinity]; ends.set(key, [Math.min(o[0], b[0]), Math.max(o[1], b[1])]); }
  const seen = new Set();
  for (const s of sheets) {
    const wall = walls.get(s.assembly?.[0]) ?? '?', P = s.bottom, name = `${wall}: ${s.name}`, all = boards.get(s.sheet) ?? [{ s, b: box(s) }];
    const [w, h] = [0, 2].map((k) => Math.max(...all.map((x) => x.b[k + 1])) - Math.min(...all.map((x) => x.b[k]))), size = cat.material(s.material)?.size_mm;
    if (!s.sheet || !seen.has(s.sheet)) {
      seen.add(s.sheet);
      if (!size) out.push({ kind: 'size', wall, text: `${name}: no board of the catalogue` });
      else if (w > size[0] + 1 || h > size[1] + 1) out.push({ kind: 'size', wall, text: `${name}: ${Math.round(w)} × ${Math.round(h)} out of a board of ${size.join(' × ')}` });
    }
    const sibling = (p) => { const [u, z] = uz(s)(p); return all.some((x) => x.s !== s && u > x.b[0] && u < x.b[1] && z > x.b[2] && z < x.b[3]); };
    // into the timber behind either face; through a sheet of OSB under it as well (plasterboard on OSB on the studs)
    const depths = [-8, s.t + 8, ...(s.role === 'bracingSheet' ? [] : [-8 - osb, s.t + 8 + osb])], mid = P.reduce((a, p) => a.map((v, i) => v + p[i] / P.length), [0, 0, 0]);
    P.forEach((a, i) => {
      const c = P[(i + 1) % P.length], d = c.map((v, k) => v - a[k]), L = Math.hypot(...d); if (L < FREE) return;
      const e = d.map((v) => v / L), n = s.n; let into = [e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]];
      if (into.reduce((t, v, k) => t + v * (mid[k] - a[k]), 0) < 0) into = into.map((v) => -v);
      const vert = Math.abs(e[2]) > 0.99; let free = 0, worst = 0;
      const top = into[2] < -0.99, U = Math.abs(s.n[1]) > 0.5 ? 0 : 1, eaves = P.some((p, k) => { const r = P[(k + 1) % P.length]; return Math.abs(p[2] - r[2]) > 1 && Math.abs(p[U] - r[U]) > 1; }) ? ends.get(`${wall}/${Math.round(mid[1 - U])}`) : null;
      for (let k = 0; k < Math.floor(L / STEP); k++) {
        const q0 = (m) => a.map((v, j) => v + e[j] * (k + 0.5) * STEP + into[j] * m);
        const behind = (from) => depths.some((q) => [from + NEAR, from + BEARING - 1].every((m) => at(q0(m).map((v, j) => v + n[j] * q)))), x = q0(0)[U];
        const on = sibling(q0(-3)) || behind(0) || (top && behind(OVER_RIM - NEAR)) || (eaves && (x < eaves[0] + EAVES || x > eaves[1] - EAVES) && !vert);
        free = on ? 0 : free + STEP; worst = Math.max(worst, free);
      }
      const id = wall.replace(/^Wall /, ''), axis = model.layout.wallAxes?.[id];
      const u = axis && (a[0] - axis.o[0]) * axis.u[0] + (a[1] - axis.o[1]) * axis.u[1], over = vert && (model.layout.openings?.[id] ?? []).some((o) => u > o.u0 - (o.k ?? 90) - 1 && u < o.u1 + (o.k ?? 90) + 1);
      if (worst <= (over ? FREE_OPENING : FREE)) return;
      const where = vert ? `the edge at ${Math.round(a[0])}, ${Math.round(a[1])}` : `the edge at z ${Math.round(a[2])}${Math.abs(a[2] - c[2]) > 1 ? `–${Math.round(c[2])}` : ''} from ${Math.round(a[0])}, ${Math.round(a[1])} to ${Math.round(c[0])}, ${Math.round(c[1])}`;
      out.push({ kind: 'edge', wall, text: `${name} ${Math.round(w)} × ${Math.round(h)}: ${where} hangs free over ${worst} mm` });
    });
  }
  return out;
}

const TEMPLATES = Object.entries(project).filter(([, f]) => typeof f === 'function' && f.length === 0).flatMap(([k, f]) => { try { return f()?.building?.walls ? [[k, f]] : []; } catch { return []; } });
const report = (fail, name, model) => { const f = sheetFaults(model); if (f.length) fail(`${name}: ${f.length} faults of the wall sheets: ${f.slice(0, 4).map((x) => x.text).join(' | ')}`); };
const groups = [0, 1, 2, 3].map((k) => TEMPLATES.filter((_, i) => i % 4 === k));
const HEATED = Object.entries(rules.buildUps).filter(([, b]) => b.layers).map(([id]) => id);
/** The reference house with a build-up, with and without OSB on the studs. @param {string} id @param {boolean} osb */
const withBuildUp = (id, osb) => { const p = id === 'wall_unheated_95' ? project.garage() : project.referenceHouse(); p.building.buildUps[id.startsWith('interior') ? 'interior' : 'exterior'] = id; if (osb) p.building.sheathing = 'osb'; else delete p.building.sheathing; return p; };

/** The stud under a sheet joint between the openings of the north wall, by its grid. @param {any} model */
function jointStud(model) {
  const s = model.shapes.filter((x) => x.role === 'windBarrier' && x.sheet?.startsWith('north/')), xs = s.flatMap((x) => x.bottom.map((p) => p[0])), { o, u } = model.layout.wallAxes.north;
  const joints = new Set(xs.map((x) => Math.round((x - o[0]) * u[0])).filter((c) => s.filter((x) => x.bottom.some((p) => Math.abs((p[0] - o[0]) * u[0] - c) < 1)).length > 1));
  return model.members.get('north').find((m) => m.name === 'Stud' && joints.has(Math.round(m.u0 + 22.5)));
}

export { TEMPLATES };
/** @type {[string, (fail: (text: string) => void) => void][]} */
export const checks = [
  ...groups.map((list, k) => /** @type {[string, (fail: (text: string) => void) => void]} */ ([`sheet edges on timber: templates ${k + 1}`, (fail) => { for (const [name, make] of list) report(fail, name, run(make(), cat, rules).model); }])),
  ['sheet edges on timber: other roofs and storeys', (fail) => {
    for (const make of [purlinHouse, monoRafterHouse, tieTwoStorey, steppedTieHouse, halfTieL]) report(fail, make.name, run(make(), cat, rules).model);
  }],
  ...[0, 1].map((k) => /** @type {[string, (fail: (text: string) => void) => void]} */ ([`sheet edges on timber: every wall build-up${k ? ', OSB on the studs' : ''}`, (fail) => {
    for (const id of HEATED) report(fail, `${id}${k ? ' + OSB' : ''}`, run(withBuildUp(id, !!k), cat, rules).model);
  }])),
  ['sheet edges on timber: gables under a sloping ceiling with loose service studs', (fail) => {
    for (const id of ['wall_double_crossed', 'wall_passive_460']) { const p = project.storeyAndHalfTie(); p.building.buildUps.exterior = id; report(fail, `storeyAndHalfTie, ${id}`, run(p, cat, rules).model); }
  }],
  ['sheet edges on timber: walls of other heights', (fail) => {
    for (const H of [2300, 2600, 2700, 2900, 3100]) { const p = project.referenceHouse(); p.building.wallHeight = H; p.building.sheathing = 'osb'; report(fail, `wall height ${H}`, run(p, cat, rules).model); }
  }],
  ['a stud of a sheet joint that the user moves stands in its new place, or stays with an error', (fail) => {
    const base = run(project.referenceHouse(), cat, rules).model;
    for (const [wall, list] of base.members) for (const s of list.filter((m) => m.name === 'Stud at a sheet joint')) for (const d of [-180, 180]) {
      const p = project.referenceHouse(), to = Math.round(s.u0 + d);
      p.pins = [{ id: 'x1', kind: 'stud.move', wall, layer: base.layout.refLayer[wall], u: s.u0, to }];
      const m = run(p, cat, rules).model, at = (/** @type {number} */ u) => m.members.get(wall).some((x) => x.role === 'stud' && Math.abs(x.u0 - u) < 1), is = m.pinReport.x1;
      if (is === 'applied' ? !at(to) : !(is === 'rejected' && at(s.u0) && m.messages.some((x) => x.code === 'pin.rejected' && x.type === 'error'))) fail(`${wall} ${s.u0} to ${to}: ${is}, ${at(to) ? 'there' : 'not there'}`);
    }
  }],
  ['sheet edges on timber: a pinned edit that takes the stud away is reported, and kept', (fail) => {
    const base = run(project.referenceHouse(), cat, rules).model, s = jointStud(base);
    if (!s) { fail('no sheet joint on a stud in the north wall'); return; }
    for (const pin of [{ id: 'x1', kind: 'stud.remove' }, { id: 'x1', kind: 'stud.move', to: s.u0 + 150 }]) {
      const p = project.referenceHouse(); p.pins = [{ ...pin, wall: 'north', layer: base.layout.refLayer.north, u: s.u0 }];
      const m = run(p, cat, rules).model;
      if (!m.messages.some((x) => x.type === 'warning' && x.code === 'pin.sheetJoint' && x.text.includes('x1'))) fail(`${pin.kind}: no warning about the sheet joint`);
      if (m.members.get('north').some((x) => Math.abs(x.u0 - s.u0) < 1 && x.role === 'stud')) fail(`${pin.kind}: the stud came back`);
      if (m.pinReport?.x1 !== 'applied') fail(`${pin.kind}: the pin is ${m.pinReport?.x1}`);
      if (!sheetFaults(m).some((x) => x.kind === 'edge' && x.wall === 'Wall north')) fail(`${pin.kind}: the check does not see the free edge`);
    }
  }],
];
