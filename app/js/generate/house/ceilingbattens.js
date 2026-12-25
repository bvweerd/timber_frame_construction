// The ceiling battens (*glespanel*) of every flat ceiling as a plan: across the joists of the floor above or the bottom chords of the
// trusses, the first against the inside of the exterior wall and then c/c of the rules (the grid electrical.js checks the ceiling
// boxes against), cut at the interior walls, whose top plates reach the joists. Beside a wall that runs along the battens
// one more on each side where the grid leaves the edge of the plasterboard without support. Result: layout.ceilings, the metres of the
// extra edges on the shopping list (the grid itself is counted by the area, rooflayers.js and floorparts.js).
import { frameOf } from './roofplan.js';
import { refOf } from './plan.js';
import { storeyCeiling } from './floorceiling.js';

/** Are the ceilings of the top storey sloping (no flat battens)? @param {any} roof */
const sloping = (roof) => ['ridge_beam', 'rafter_tie', 'attic_truss'].includes(roof.structure);

/** The parts of the line c = const inside the outline (in the frame ac), sorted. */
function inside(poly, c) {
  const xs = [];
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; if ((p[1] <= c) !== (q[1] <= c)) xs.push(p[0] + ((c - p[1]) / (q[1] - p[1])) * (q[0] - p[0])); });
  xs.sort((a, b) => a - b);
  return Array.from({ length: xs.length >> 1 }, (_, i) => [xs[2 * i], xs[2 * i + 1]]);
}

/**
 * @param {any} h ground storey, everything drawn @param {number[][]} [hatch] corners of the loft hatch in the top ceiling
 * @returns {any[]} per flat ceiling { storey, size, spacing, under, rows: { p, q, edge }[], hole: [x0, y0, x1, y1] | null }
 */
export function ceilingBattens(h, hatch) {
  const { b, project, rules } = h, levels = h.levels ?? [h], roof = project.building.roof, out = [];
  if (!project.heated) return out;
  levels.forEach((lv, k) => {
    const top = k === levels.length - 1;
    if ((top && sloping(roof) && !(h.ceilingTie ?? lv.ceilingTie)) || !lv.walls.some((w) => w.exterior)) return;
    const C = top ? { ...rules.framing.house_roof.ceiling, item: `batten_${rules.framing.house_roof.ceiling.batten}`, name: 'ceiling battens' } : storeyCeiling(rules, project);
    const bw = Number(C.batten.split('x')[1]), sp = C.batten_spacing_mm, F = top ? frameOf(roof.ridge ?? 'x') : h.floor.F, O = h.outline.map(F.ac);
    const D = Math.max(...lv.walls.find((w) => w.exterior).layers.filter((l) => l.kind === 'frame').map((l) => l.q)), cs = O.map((p) => p[1]), c0 = Math.min(...cs) + D, c1 = Math.max(...cs) - D;
    const walls = lv.walls.filter((w) => !w.exterior || w.dormerFront).map((w) => { const A = F.ac(w.a), B = F.ac(w.b), t = refOf(w).t / 2; return { along: Math.abs(A[1] - B[1]) < 1, a: [Math.min(A[0], B[0]) - (Math.abs(A[1] - B[1]) < 1 ? 0 : t), Math.max(A[0], B[0]) + (Math.abs(A[1] - B[1]) < 1 ? 0 : t)], c: [Math.min(A[1], B[1]) - (Math.abs(A[1] - B[1]) < 1 ? t : 0), Math.max(A[1], B[1]) + (Math.abs(A[1] - B[1]) < 1 ? t : 0)] }; });
    const up = h.floor?.stairs?.rect, hx = hatch?.map((p) => p[0]) ?? [], hy = hatch?.map((p) => p[1]) ?? [];
    const st = top ? (hatch ? [Math.min(...hx), Math.min(...hy), Math.max(...hx), Math.max(...hy)] : null) : up ?? null;
    const [p0, q0] = st ? [F.ac([st[0], st[1]]), F.ac([st[2], st[3]])] : [], hole = st ? { a: [Math.min(p0[0], q0[0]), Math.max(p0[0], q0[0])], c: [Math.min(p0[1], q0[1]), Math.max(p0[1], q0[1])] } : null;
    // the chimney of a wood stove: the battens stop beside it
    const K = h.stove && F.ac(h.stove.at), flue = K ? { a: [K[0] - h.stove.need, K[0] + h.stove.need], c: [K[1] - h.stove.need, K[1] + h.stove.need] } : null;
    const rows = [], add = (c, from, to, edge) => {
      let parts = inside(O, c).map(([p, q]) => [Math.max(p + D, from), Math.min(q - D, to)]);
      for (const x of [...walls, ...(hole ? [hole] : []), ...(flue ? [flue] : [])]) if (c + bw / 2 > x.c[0] + 1 && c - bw / 2 < x.c[1] - 1) parts = parts.flatMap(([p, q]) => (p < x.a[1] && q > x.a[0] ? [[p, x.a[0]], [x.a[1], q]] : [[p, q]]));
      if (edge) for (const r of rows.filter((x) => !x.edge && Math.abs(x.c - c) < bw + 30)) parts = parts.flatMap(([p, q]) => (p < r.a1 && q > r.a0 ? [[p, r.a0], [r.a1, q]] : [[p, q]]));
      for (const [p, q] of parts) if (q - p > 100) rows.push({ c, a0: p, a1: q, edge });
    };
    for (let c = c0 + bw / 2; c < c1 - bw / 2; c += sp) add(c, -Infinity, Infinity, false);
    add(c1 - bw / 2, -Infinity, Infinity, false);
    for (const w of walls.filter((x) => x.along)) for (const c of [w.c[0] - bw / 2, w.c[1] + bw / 2]) if (c > c0 && c < c1) add(c, w.a[0], w.a[1], true);
    if (hole) for (const c of [hole.c[0] - bw / 2, hole.c[1] + bw / 2]) if (c > c0 && c < c1) add(c, hole.a[0] - sp, hole.a[1] + sp, true);
    const extra = rows.filter((r) => r.edge).reduce((s, r) => s + r.a1 - r.a0, 0) / 1000;
    if (extra > 0.1) b.quantity(C.item, extra, `${C.name} beside the interior walls and openings, behind the edges of the plasterboard`);
    out.push({ storey: k, size: C.batten, spacing: sp, under: top ? 'roof' : 'floor', rows: rows.map((r) => ({ p: F.xy(r.a0, r.c, 0).slice(0, 2), q: F.xy(r.a1, r.c, 0).slice(0, 2), edge: r.edge })), hole: st });
  });
  return out;
}
