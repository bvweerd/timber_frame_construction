// The way down of the loads, one by one (docs/structural-review.md): what a wall brings to what it stands on (footOf) – the
// studs under its trusses and joists, the jack studs beside its openings with the reaction of their header, the rest as a
// line load. The storey below, the slab, the beams and piers of a crawl space and the blocks in the floors read it.
import { tributary } from './roofplan.js';
import { refOf } from './plan.js';

/** The own weight of joists 45 × depth c/c spacing, kN/m² of plan. */
export const joistWeight = (cat, depth, spacing, plies = 1) => (plies * 45 * depth * 1e-6 * cat.density('structural') * 9.81) / spacing;

/** The dead load of the floor between the storeys with its joists, kN/m² of plan (tiles come on top: floorload.js). */
export const floorDead = (h, fl) => h.rules.structure.dead_loads.floor_intermediate + (fl.attic ? 0 : joistWeight(h.b.cat, fl.depth, fl.spacing, fl.plies));

/** The width along the line that each member of xs (left edges, sorted) carries: half the gap to each neighbour. */
export const widths = (xs) => xs.map((a, i) => ((xs[i + 1] ?? a) - (xs[i - 1] ?? a)) / 2);

/** Loads that come down closer together than a stud is wide stand on one stud: one landing at their middle. */
export function gather(list) {
  const out = [];
  for (const x of [...list].sort((p, q) => p.u - q.u)) {
    const l = out.at(-1);
    if (!l || x.u - l.first > 44) { out.push({ ...x, first: x.u, most: x.G + x.Q }); continue; }
    const p = l.G + l.Q, q = x.G + x.Q, sum = p + q || 1; l.u = (l.u * p + x.u * q) / sum; l.G += x.G; l.Q += x.Q; l.floor = l.floor || x.floor;
    if (x.stair) l.stair = { G: (l.stair?.G ?? 0) + x.stair.G, Q: (l.stair?.Q ?? 0) + x.stair.Q };
    if (q > l.most) { l.what = x.what; l.most = q; }
  }
  return out.map(({ first: _f, most: _m, ...x }) => x);
}

/** The line load on a wall between u0 and u1, the largest of its stretches there (kN/m). @param {any} w */
export function restOver(w, u0, u1) {
  const on = (w.restSegs ?? []).filter((s) => s.u1 > u0 + 1 && s.u0 < u1 - 1);
  return on.length ? { G: Math.max(...on.map((s) => s.G)), Q: Math.max(...on.map((s) => s.Q)) } : w.rest ?? { G: 0, Q: 0 };
}

/**
 * What a load-bearing wall brings to what it stands on, along u: every landing on a stud, over an opening the reactions of
 * its header at the jack studs, the line load outside the openings. Without its own weight and without its posts (w.posts).
 * After resolveOpenings of its storey.
 * @param {any} h storey @param {any} w wall
 * @returns {{ points: { u: number, G: number, Q: number, what: string, floor?: boolean, opening?: string }[], segs: { u0: number, u1: number, G: number, Q: number }[] }}
 */
export function footOf(h, w) {
  if (!(w.exterior || w.loadBearing)) return { points: [], segs: [] };
  const trib = tributary(w, h.strips ?? [], h.project.building.roof, h.rules.framing.roof) / 1000, line = w.landings ? w.rest : h.lineLoads?.(w) ?? { G: h.loads.gRoof * trib, Q: h.loads.snow.s * trib };
  let segs = w.restSegs ?? [{ u0: 0, u1: w.len, G: line.G, Q: line.Q }], lands = w.landings ?? [];
  const points = [], ts = Number((refOf(w)?.stud ?? '45x95').split('x')[0]);
  for (const o of h.openings?.get(w.id) ?? []) {
    if (!o.header.result) continue;
    const n = o.header.jacks, uL = o.u0 - (n * ts) / 2, L = o.header.L, a = o.u0 - n * ts, e = o.u1 + n * ts;
    const on = [...lands.filter((x) => x.u > o.u0 - ts && x.u < o.u1 + ts), ...segs.filter((s) => s.u1 > a && s.u0 < e).map((s) => { const p = Math.max(s.u0, a), q = Math.min(s.u1, e); return { u: (p + q) / 2, G: (s.G * (q - p)) / 1000, Q: (s.Q * (q - p)) / 1000 }; })];
    lands = lands.filter((x) => !(x.u > o.u0 - ts && x.u < o.u1 + ts));
    segs = segs.flatMap((s) => (s.u1 <= a || s.u0 >= e ? [s] : [{ ...s, u1: a }, { ...s, u0: e }].filter((x) => x.u1 - x.u0 > 1)));
    for (const end of [0, 1]) {
      const R = on.reduce((s, x) => { const f = Math.max(0, Math.min(1, (end ? x.u - uL : uL + L - x.u) / L)); return { G: s.G + x.G * f, Q: s.Q + x.Q * f }; }, { G: 0, Q: 0 });
      for (let j = 0; j < n; j++) points.push({ u: end ? o.u1 + (j + 0.5) * ts : o.u0 - (j + 0.5) * ts, G: R.G / n, Q: R.Q / n, what: 'jack stud', opening: o.id, floor: on.some((x) => x.floor) });
    }
  }
  return { points: [...lands.map((x) => ({ ...x })), ...points].filter((x) => x.G + x.Q > 0.005).sort((p, q) => p.u - q.u), segs };
}
