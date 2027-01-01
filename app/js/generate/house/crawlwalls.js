// Load-bearing interior walls along the joists of a crawl space: a pack of two or three joists right under the wall over
// every bay it stands on, sized with its line load, on piers of its own where the bay is too long for it or a post
// stands on it. A wall on the line where two bands of the plan meet (it goes on where the foundation wall turns off, as at
// the step of an L) has its pack beside that line and one joist more on the other side of it, screwed to the pack; close to a foundation wall
// the pack stands against its rim joist. Where a pack ends on a beam line that beam gets a pier; on the foundation wall the footing is checked.
import { sizeMember } from '../../structure/members.js';
import { struct, clsOf } from '../common.js';
import { roofLine } from './slab.js';
import { GROUND, pierHeight, pierPad, piers } from './piers.js';
import { screw } from './planks.js';
import { ROLE } from '../../core/roles.js';

/** The load-bearing interior walls along the joists: their place a, their extent along c, G and Q (kN/m), the posts in them. */
export function wallsAlong(h, F) {
  const S = h.rules.structure;
  return h.walls.filter((w) => !w.exterior && w.loadBearing).map((w) => {
    const A = F.ac(w.a), B = F.ac(w.b), line = h.lineLoads?.(w) ?? roofLine(h, w); if (Math.abs(A[1] - B[1]) <= 1) return null;
    const standing = (w.posts ?? []).filter((p) => !p.header);
    return { id: w.id, a: A[0], c0: Math.min(A[1], B[1]), c1: Math.max(A[1], B[1]), G: line.G + (S.dead_loads.wall * h.H) / 1000, Q: line.Q, posts: standing.map((p) => F.ac([w.a[0] + w.u[0] * p.u, w.a[1] + w.u[1] * p.u])[1]), postLoad: Math.max(0, ...standing.map((p) => p.N ?? 0)), postG: Math.max(0, ...standing.map((p) => p.G ?? 0)), postQ: Math.max(0, ...standing.map((p) => p.Q ?? 0)) };
  }).filter(Boolean);
}

/** Supports inside a bay c0..c1: under every post, the rest at most L/m apart, none within 300 of another. */
function supports(c0, c1, posts, m) {
  const own = posts.filter((c) => c > c0 + 300 && c < c1 - 300).sort((x, y) => x - y), fixed = [c0, ...own, c1], step = (c1 - c0) / m + 1, out = [];
  for (let i = 0; i + 1 < fixed.length; i++) { const n = Math.ceil((fixed[i + 1] - fixed[i]) / step); for (let j = 1; j < n; j++) out.push(fixed[i] + (j * (fixed[i + 1] - fixed[i])) / n); }
  return [...own, ...out].sort((x, y) => x - y);
}

/**
 * Sizes the packs of every band (g.packs) and puts their reactions on the beam lines (line.extra).
 * @param {(g: any) => number[]} inside where the joists of a band may stand: [from, to] along a, clear of the rim joists
 * @returns {{ c: number, width: number, G: number, Q: number }[]} the reactions (kN, characteristic) on the foundation walls
 */
export function packs(h, groups, along, hj, inside) {
  const { b, rules, loads } = h, S = rules.structure, C = rules.framing.house.crawl, I = S.imposed.floor, out = [];
  // walls on one line share their joists
  const walls = along.reduce((/** @type {any[]} */ all, w) => { const o = all.find((x) => Math.abs(x.a - w.a) < 100); if (!o) return [...all, { ...w, spans: [[w.c0, w.c1]] }]; Object.assign(o, { id: `${o.id} + ${w.id}`, G: Math.max(o.G, w.G), Q: Math.max(o.Q, w.Q), posts: [...o.posts, ...w.posts], postLoad: Math.max(o.postLoad, w.postLoad), postG: Math.max(o.postG, w.postG), postQ: Math.max(o.postQ, w.postQ) }); o.spans.push([w.c0, w.c1]); return all; }, []);
  for (const w of walls) {
    let placed = false;
    const under = (x) => !x.error && w.spans.some(([p, q]) => Math.min(q, x.c1) - Math.max(p, x.c0) > 100), clear = groups.filter((x) => under(x) && w.a > x.a0 + 110 && w.a < x.a1 - 110);
    // (on the edge of a band: in the one the wall runs over longest)
    const run = (x) => w.spans.reduce((s, [p, q]) => s + Math.max(0, Math.min(q, x.c1) - Math.max(p, x.c0)), 0);
    const on = clear.length ? clear : groups.filter((x) => under(x) && w.a > x.a0 - 1 && w.a < x.a1 + 1).sort((x, y) => run(y) - run(x)).slice(0, 1);
    for (const g of on) for (let k = 0; k < g.n; k++) {
      const c0 = g.sup[k], c1 = k === g.n - 1 ? g.c1 : g.sup[k + 1]; if (!w.spans.some(([p, q]) => Math.min(q, c1) - Math.max(p, c0) > 100)) continue;
      let pick = null;
      for (let m = 1; m <= 5 && !pick; m++) for (const n of [2, 3]) {
        const at = supports(c0, c1, w.posts, m), all = [c0, ...at, c1], L = Math.max(...all.slice(1).map((c, i) => c - all[i]));
        const r = sizeMember({ S, cat: b.cat, snow: loads.snow, serviceClass: loads.serviceClass, safetyClass: loads.safetyClass, duration: I.duration, psi2: I.psi2, candidates: [struct(hj, n)], L, load: { g: S.dead_loads.floor, q: I.q + I.partitions, width: C.joist_spacing_mm, gLine: w.G, qLine: w.Q }, limit: S.deflection.joist, bearing: at.length ? 100 : 45, support: at.length ? 'the pier' : 'its support', ...(at.length ? { shear: 0.625, reaction: 1.25 } : {}) });
        const [lo, hi] = inside(g), from = Math.min(Math.max(w.a - n * 22.5, lo), hi - n * 45);
        // the gap across the line, where the joists of the other band keep clear of the rim joist: a joist there under the other half of the wall
        const fill = clear.length ? 0 : from + n * 45 > g.a1 - 1 ? 1 : from < g.a0 + 1 ? -1 : 0;
        pick = { wall: w, k, n, fill, a: from + n * 22.5, a0: from, a1: from + n * 45, c0, c1, piers: at, L, member: r, ok: r.ok }; if (r.ok) break;
        pick = m === 5 && n === 3 ? pick : null;
      }
      (g.packs ??= []).push(pick); placed = true;
      // the ends: half the last span on each
      const all = [c0, ...pick.piers, c1], half = (i) => (all[i + 1] - all[i]) / 2000, line = { G: S.dead_loads.floor * C.joist_spacing_mm / 1000 + w.G, Q: (I.q + I.partitions) * C.joist_spacing_mm / 1000 + w.Q };
      for (const [c, m, first] of [[c0, half(0), k === 0], [c1, half(all.length - 2), k === g.n - 1]]) {
        // a post this close to the support has no pier of its own (supports): its load goes down here
        const near = w.posts.some((q) => Math.abs(q - c) <= 300);
        if (first) { out.push({ c, width: pick.n * 45, G: line.G * m + (near ? w.postG : 0), Q: line.Q * m + (near ? w.postQ : 0) }); continue; }
        const beam = g.lines.find((x) => Math.abs(x.c - c) < 1), post = near ? w.postLoad : 0; if (!beam) continue;
        const N = (pick.member.load.uls * m) + post, e = (beam.extra ??= []).find((x) => Math.abs(x.a - pick.a) < 1);
        if (e) e.N += N; else beam.extra.push({ a: pick.a, N });
      }
    }
    if (!placed) b.message('warning', h.cellar ? `Basement: load-bearing wall ${w.id} along the joists stands on no joists of the floor over it – ask the engineer, or move the wall.` : `Crawl space: load-bearing wall ${w.id} along the joists stands on no joists of this floor – ask the engineer, or move the wall.`, 'crawl.wallAlong');
  }
  return out;
}

/** The joists, screws and piers of one pack. */
export function addPack(h, F, g, p, { zJ, zU }) {
  const { b } = h, c0 = p.k === 0 ? g.c0 + 45 : p.c0, c1 = p.k === g.n - 1 ? g.c1 - 45 : p.c1, id = `${p.wall.id}/${p.k}`, hj = zJ - zU;
  for (let j = 0; j < p.n; j++) {
    const a = p.a0 + j * 45, lo = F.xy(a, c0, zU), hi = F.xy(a + 45, c1, zJ);
    b.box({ name: 'Joist under a load-bearing wall', role: ROLE.joist, section: `45x${hj}`, min: lo.map((x, i) => Math.min(x, hi[i])), max: lo.map((x, i) => Math.max(x, hi[i])), groups: ['structural'], origin: 'rule:crawl.wallAlong', element: `crawl/joist/wall-${id}/${j}`, note: `one of ${p.n}, screwed together c/c 300, ${Math.abs(p.a - p.wall.a) < 1 ? 'right under' : `beside the line of`} wall ${p.wall.id}` });
    for (const [end, cc, dir] of [[p.k === 0, g.c0, 1], [p.k === g.n - 1, g.c1, -1]]) if (end) b.screw({ pos: F.xy(a + 22.5, cc, zU + hj / 2), dir: F.xy(0, dir, 0), through: 45, receive: 300, penetration: 80, type: 'structural_screw_6', label: 'rim joist – floor joist', pair: true });
  }
  for (let j = 0; j + 1 < p.n; j++) for (let c = c0 + 150, i = 0; c < c1 - 100; c += 300, i++) {
    // the third ply from the other side; the rows staggered
    const from = j ? p.a1 : p.a0;
    b.screw({ pos: F.xy(from, c + (j ? 75 : 0), zU + hj * (i % 2 ? 0.3 : 0.7)), dir: F.xy(j ? -1 : 1, 0, 0), through: 45, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'joist – joist (pack under a wall)' });
  }
  if (p.fill) {
    const a = p.fill > 0 ? p.a1 : p.a0 - 45, lo = F.xy(a, c0, zU), hi = F.xy(a + 45, c1, zJ), S = h.rules.structure;
    b.box({ name: 'Joist under a load-bearing wall', role: ROLE.joist, section: `45x${hj}`, min: lo.map((x, i) => Math.min(x, hi[i])), max: lo.map((x, i) => Math.max(x, hi[i])), groups: ['structural'], origin: 'rule:crawl.wallAlong', element: `crawl/joist/wall-${id}/fill`, note: `under the other half of wall ${p.wall.id}, screwed to the ${p.n} joists beside it: 2 screws c/c 300` });
    for (let c = c0 + 100; c < c1 - 60; c += 300) for (const q of [0.25, 0.75]) b.screw({ pos: F.xy(p.fill > 0 ? a + 45 : a, c, zU + hj * q), dir: F.xy(-p.fill, 0, 0), through: 45, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'joist – joist (pack under a wall)' });
    // half of the wall goes over into the pack
    const Fv = screw(S, 'structural_screw_6', clsOf(h, hj), 45, S.fasteners.structural_screw_6.L - 45, h, S.imposed.floor.duration), q = (p.member.load.uls / 2) * 0.3 / 2;
    b.strengthResult('beam', `Joist across the line of wall ${p.wall.id}, bay ${p.k + 1}`, { ok: q <= Fv, checks: [{ check: 'its screws to the joists beside it: half of the wall', ref: 'EN 1995-1-1 8.2.2', value: q, limit: Fv, u: q / Fv, unit: 'kN' }] }, `45 × ${hj} ${clsOf(h, hj)}, 2 screws 6 × 80 c/c 300`, { code: 'strength.floor', ok: (top, r) => r.ok && top.u <= 1 });
  }
  const N = p.piers.length ? (1.25 * p.member.load.uls * p.L) / 1000 + (p.wall.posts.length ? p.wall.postLoad : 0) : 0;
  b.strengthResult('beam', `Joists under wall ${p.wall.id}, bay ${p.k + 1}`, p.member, `${p.n} × 45 × ${hj} ${p.member.cls}, span ${Math.round(p.L)} mm${p.piers.length ? `, ${p.piers.length} pier(s) under them` : ''}, with the wall's ${p.wall.G.toFixed(1)} + ${p.wall.Q.toFixed(1)} kN/m (G + Q)`, { code: 'strength.floor', ok: (top, r) => r.ok && top.u <= 1 });
  if (!p.piers.length) return;
  const pad = pierPad(h, N, Math.max(...p.piers.map((c) => pierHeight(h, F, [p.a, c], zU))));
  b.strengthResult('foundation', h.cellar ? `Basement: pads under the joists of wall ${p.wall.id}, bay ${p.k + 1}` : `Crawl space: pads under the joists of wall ${p.wall.id}, bay ${p.k + 1}`, pad, `${pad.B} × ${pad.B} × ${pad.t} mm, ${pad.load.toFixed(1)} kN (design) with the weight of the pier`, GROUND);
  piers(h, F, p.piers.map((c) => [p.a, c]), { pad, zTop: zU, width: p.n * 45, acrossA: true, note: 'joists on pier', what: `under the joists of wall ${p.wall.id}`, N });
}
