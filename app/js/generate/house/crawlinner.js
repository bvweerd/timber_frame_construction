// A foundation wall under the middle of a crawl space (*hjärtmur*), the user's other choice beside glulam beams on piers
// (building.foundation.support: 'wall'): the same blocks, courses and sill as the wall around the house, on a strip
// footing of its own, the narrowest that passes. One opening to crawl through between two joists, up to the sill, so
// that no lintel is needed; vents let the air through. Under a post the top course is a cast block.
import { lineLoad } from '../../structure/loads.js';
import { ROLE } from '../../core/roles.js';
import { GROUND, groundChecks } from './piers.js';
import { norm } from '../../core/geometry.js';

/** Does the user want a wall in the middle of the crawl space? @param {any} h */
export const wantsWall = (h) => !h.cellar && h.project.building.foundation?.support === 'wall';

/** The narrowest strip footing that carries `q` kN/m, and the masonry under `N` kN on a cast block. */
function sizeFooting(h, q, N, wallHeight) {
  const { rules, loads } = h, S = rules.structure, C = rules.framing.house.crawl, D = S.foundation, W = C.block.width, M = D.block_masonry;
  // a post spreads at 45° through the wall under its cast block, one block long
  const at = q + (N ? N / ((C.block.length + 2 * wallHeight) / 1000) : 0), fd = M.f_k / M.gamma_M, sigma = Math.max(q / W, N ? (N * 1000) / (C.block.length * W) + q / W : 0);
  let r;
  for (const t of C.pier_pad_thickness_mm) for (const B of C.inner_footings_mm) {
    const own = lineLoad(S, { g: (D.concrete_kn_m3 * t) / 1000, q: 0, width: B, safetyClass: loads.safetyClass }).uls;
    const checks = [...groundChecks(h, (at + own) / (B / 1000), (B - W) / 2, t, B), { check: 'block wall in compression', ref: 'SS-EN 1996-1-1 6.1.2 (f_k of the block maker)', value: sigma, limit: fd, u: sigma / fd, unit: 'N/mm²' }];
    r = { B, t, q: at, checks, ok: checks.every((x) => x.u <= 1) };
    if (r.ok) return r;
  }
  return r;
}

/** Where one can crawl through: between two joists, as near to the middle of the wall as it goes, at most `width` and at least `least` wide. */
function openingAt(taken, a0, a1, width, least, clear) {
  const T = [...taken].sort((x, y) => x[0] - y[0]), mid = (a0 + a1) / 2, out = [];
  let end = a0 + 400;                                   // a piece of wall stays at both ends
  for (const [s, e] of [...T, [a1 - 400, a1]]) { const w = Math.min(width, s - end - 2 * clear); if (w >= least) out.push([(s + end) / 2, w]); end = Math.max(end, e); }
  return out.sort((x, y) => Math.abs(x[0] - mid) - Math.abs(y[0] - mid))[0] ?? null;
}

/**
 * One wall under a line of joist ends.
 * @param {any} h @param {any} F crawl frame @param {any} line { c, load, wall, extra } from sizeBand and packs
 * @param {{ a0: number, a1: number, ends: boolean[], joists: number[][], zS: number, zU: number, zF: number, zG: number }} o
 *   ends: does it end on the wall around the house; joists: their places along the wall
 * @returns {{ name: string, a: number[], b: number[], width: number, t: number, opening: number[] | null, gap: number, clear: number }}
 */
export function innerWall(h, F, line, { a0, a1, ends, joists, zS, zU, zF, zG }) {
  const { b, rules } = h, S = rules.structure, C = rules.framing.house.crawl, W = C.block.width, { c, wall, extra = [] } = line, course = C.block.height + 10;
  const no = (h.innerWalls = (h.innerWalls ?? 0) + 1), name = `K${no}`, sillW = Number(C.sill.split('x')[1]), sillT = Number(C.sill.split('x')[0]);
  const w0 = a0 + (ends[0] ? W : 0), w1 = a1 - (ends[1] ? W : 0), proj = (C.footing[0] + W) / 2, f0 = a0 + (ends[0] ? proj : 0), f1 = a1 - (ends[1] ? proj : 0);
  const own = lineLoad(S, { g: (S.foundation.block_wall_kn_m2 * (zS - zF)) / 1000, q: 0, width: 1000, safetyClass: h.loads.safetyClass }).uls;
  const points = [...(wall?.posts ?? []).map((a) => ({ a, N: wall.postLoad })), ...extra].filter((x) => x.a > w0 && x.a < w1);
  const at = [...new Set(points.map((x) => x.a))].map((a) => ({ a, N: points.filter((x) => x.a === a).reduce((s, x) => s + x.N, 0) })), N = Math.max(0, ...at.map((x) => x.N));
  const r = sizeFooting(h, line.load.uls + own, N, zS - zF);
  b.strengthResult('foundation', `Crawl space: footing of the inner foundation wall ${name}${wall ? ` under wall ${wall.id}` : ''}`, r, `${r.B} × ${r.t} mm, ${r.q.toFixed(1)} kN/m (design)`, GROUND);
  // the opening: clear of joists, posts and packs of joists
  const half = C.block.length / 2, [most, least] = C.inner_opening_mm, found = openingAt([...joists, ...at.map((x) => [x.a - half, x.a + half])], w0, w1, most, least, 20), gapW = found ? Math.floor(found[1] / 10) * 10 : 0, m = found?.[0];
  const gap = m == null ? null : [m - gapW / 2, m + gapW / 2], floor = zF + Math.max(0, Math.floor((zG + C.ground_eps_mm - zF) / course)) * course, clear = zS - (zG + C.ground_eps_mm);
  if (!gap) b.message('warning', `Crawl space: no free width of ${least} mm between the joists for an opening in the inner foundation wall ${name}: make a way in on both sides of it, or choose beams on piers.`, 'crawl.innerOpening');
  const poly = (p, q, k, z) => [[p, -k], [q, -k], [q, k], [p, k]].map(([a, d]) => F.xy(a, c + d, z));
  const shape = (label, role, p, q, k, z0, z1, colour) => { if (q - p > 1 && z1 - z0 > 1) b.shape({ name: label, role, poly: poly(p, q, k, z0), n: [0, 0, 1], axis: F.xy(1, 0, 0), t: z1 - z0, colour, layer: 'floor' }); };
  // the wall: whole height, low under the opening; its top course interrupted by the cast blocks under posts
  const cast = at.map((x) => [Math.max(w0, x.a - half), Math.min(w1, x.a + half)]).sort((x, y) => x[0] - y[0]).reduce((/** @type {number[][]} */ o, x) => { const l = o.at(-1); if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else o.push([...x]); return o; }, []);
  const label = 'Inner foundation wall (lättklinker 290)', top = cast.length ? zS - course : zS;
  for (const [p, q] of gap ? [[w0, gap[0]], [gap[1], w1]] : [[w0, w1]]) {
    shape(label, ROLE.foundationWall, p, q, W / 2, zF, top, '#9d9a92');
    if (!cast.length) continue;
    let u = p; for (const [x, y] of cast.filter(([x]) => x >= p && x < q)) { shape(label, ROLE.foundationWall, u, x, W / 2, top, zS, '#9d9a92'); u = y; }
    shape(label, ROLE.foundationWall, u, q, W / 2, top, zS, '#9d9a92');
  }
  if (gap) shape(label, ROLE.foundationWall, gap[0], gap[1], W / 2, zF, floor, '#9d9a92');
  for (const [x, y] of cast) shape('Cast block under a post', ROLE.foundationWall, x, y, W / 2, top, zS, '#bdbdbd');
  shape('Strip footing', ROLE.footing, f0, f1, r.B / 2, zF - r.t, zF, '#bdbdbd');
  sill(h, F, { c, a0: a0 + (ends[0] ? sillW : 0), a1: a1 - (ends[1] ? sillW : 0), gap, zS, zU, sillW, sillT, no });
  const L = w1 - w0, castL = cast.reduce((s, [x, y]) => s + y - x, 0);
  b.quantity('lightweight_block_290', (L * (zS - zF) - (gap ? gapW * (zS - floor) : 0) - castL * course) / 1e6, `inner foundation wall ${name}`);
  b.quantity('concrete_c25', ((f1 - f0) * r.B * r.t + castL * W * course) / 1e9, `strip footing ${r.B} × ${r.t} of the inner foundation wall ${name}${cast.length ? ' and the cast blocks under posts' : ''}`);
  b.quantity('sill_seal', L / 1000, `under the sill on the inner foundation wall ${name}`);
  b.item('chemical_anchor', Math.ceil(L / rules.framing.house.anchor_spacing_mm) + (gap ? 3 : 1), `sill to the inner foundation wall ${name}, at most ${rules.framing.house.anchor_spacing_mm} c/c and on both sides of the opening`);
  b.item('foundation_vent', Math.max(2, Math.ceil(L / C.vent_spacing_mm)), `through the inner foundation wall ${name}: the air passes between both halves`);
  return { name, a: F.xy(f0, c, 0), b: F.xy(f1, c, 0), width: r.B, t: r.t, opening: gap ? F.xy(m, c, 0) : null, gap: gapW, clear };
}

/** The sill on the wall in stock lengths, a joint never over the opening, and it runs on over the opening. */
function sill(h, F, { c, a0, a1, gap, zS, zU, sillW, sillT, no }) {
  const { b, rules } = h, C = rules.framing.house.crawl, maxL = b.cat.maxLengthOf('structural', C.sill) - 50, cuts = [a0];
  while (a1 - cuts[cuts.length - 1] > maxL) { let a = Math.min(cuts[cuts.length - 1] + maxL, a1 - 600); if (gap && a > gap[0] - 300 && a < gap[1] + 300) a = gap[0] - 300; cuts.push(a); }
  cuts.push(a1);
  for (let k = 0; k + 1 < cuts.length; k++) {
    const lo = F.xy(cuts[k], c - sillW / 2, zS), hi = F.xy(cuts[k + 1], c + sillW / 2, zU);
    b.box({ name: 'Sill on the inner foundation wall', role: ROLE.sillPlate, section: `${sillT}x${sillW}`, min: lo.map((x, j) => Math.min(x, hi[j])), max: lo.map((x, j) => Math.max(x, hi[j])), groups: ['structural'], origin: 'rule:crawl.innerWall', element: `crawl/innersill/${no}/${k}`, note: 'on sill seal, anchor bolts ≤ 1200 c/c and beside the opening' });
  }
}

/** The toe screw of a joist end into the sill of the inner wall. */
export const toeScrew = (F, a, cc, zU) => ({ pos: F.xy(a + 44, cc, zU + 28), dir: norm(F.xy(-0.35, 0, -0.94)), through: 30, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'floor joist – sill on the inner wall (toe screw)' });
