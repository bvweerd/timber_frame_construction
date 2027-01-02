// Timber between the floor board and what carries the floor over a crawl space, right under the walls (*kortlingar* and
// *stående klossar*): over a beam or an inner foundation wall a row of blocking between the joists under the whole wall; under
// a pack of studs that is too much for it (a post, the studs beside a wide opening) short studs on end; the same behind the
// rim joist over the sill of the foundation wall. A joist in their way moves beside them. Without them such a wall
// stands on the chipboard alone, between two joists. Along the joists the wall stands on joists; the pressure is checked.
import { norm } from '../../core/geometry.js';
import { ROLE } from '../../core/roles.js';
import { percentOf } from '../../core/rounding.js';
import { studGroups } from './crawlload.js';

/** The design value across the grain, N/mm². @param {any} h @param {string} cls @param {'solid' | 'glulam'} kind */
const across = (h, cls, kind = 'solid') => { const T = h.rules.structure.timber; return (T.k_c_90.continuous[kind] * T.kmod[h.loads.serviceClass][h.rules.structure.imposed.floor.duration] * T[cls].f_c_90_k) / T[cls].gamma_M; };
const classOf = (h, sec) => h.b.cat.calcClass(sec);

/** The deepest section 45 × … of the catalogue that is at most `most` deep. */
const blockOf = (h, most) => Math.max(45, ...h.b.cat.sections(['structural']).map((s) => s.split('x').map(Number)).filter(([t, d]) => t === 45 && d <= most).map(([, d]) => d));

/**
 * Plans the timber under the walls of one band: g.blocks, the spots (a0..a1 along the beam, at c) with blocks on end, and
 * g.rows, the rows of blocking. After the beams and the packs are sized, before the joists are placed.
 * @param {any} h @param {any} F crawl frame @param {any} g band @param {number} hj depth of the joists
 */
export function planBlocks(h, F, g, hj) {
  const { b, rules } = h, S = rules.structure, C = rules.framing.house.crawl, e = S.timber.bearing_extra_mm, sill = Number(C.sill.split('x')[1]), cls = classOf(h, `45x${hj}`), fj = across(h, cls), fs = across(h, classOf(h, C.sill));
  g.blocks = []; g.rows = []; g.edges = [0, 0];
  const say = (w, name, checks) => { const u = Math.max(...checks.map((c) => c.u)), r = { ok: u <= 1, result: { checks, utilisation: u, governs: checks.find((c) => c.u === u)?.check } }; b.strengthResult('beam', `Floor over the crawl space under wall ${w.id}`, r, name, { code: 'strength.floor', ok: (top, x) => x.ok, error: (top) => `Strength: the floor over the crawl space under wall ${w.id} – ${name} reaches ${percentOf(top.u)} % in ${top.check}; ask the engineer (a post on a pier of its own, or steel).` }); };
  const press = (check, N, A, f) => ({ check, ref: 'EN 1995-1-1 6.1.5', value: (N * 1000) / A, limit: f, u: (N * 1000) / A / f, unit: 'N/mm²' });
  for (const w of h.walls.filter((x) => x.exterior || x.loadBearing)) {
    const A = F.ac(w.a), B = F.ac(w.b), groups = studGroups(h, w), at = (u) => F.ac([w.a[0] + w.u[0] * u, w.a[1] + w.u[1] * u])[0];
    if (Math.abs(A[1] - B[1]) > 1) {
      // along the joists: on the pack under it (its plies), at the edge on the rim joist and the joist beside it. Every band says it once
      const p = g.packs?.find((x) => x.wall.id.split(' + ').includes(w.id)), edge = w.exterior && [g.a0, g.a1].some((a) => Math.abs(a - A[0]) < 1) && Math.min(Math.max(A[1], B[1]), g.c1) - Math.max(Math.min(A[1], B[1]), g.c0) > 100;
      if ((!p && !edge) || !groups.length) continue;
      const x = groups.reduce((s, y) => (y.N / (y.u1 - y.u0 + 2 * e) > s.N / (s.u1 - s.u0 + 2 * e) ? y : s)), need = Math.ceil((x.N * 1000) / fj / (x.u1 - x.u0 + 2 * e) / 45 - 1e-9);
      // at the edge as many joists beside the rim joist as the studs ask for, as far as they stand under the studs
      const n = p ? p.n : Math.max(2, Math.min(4, need)); if (!p) { const s = Math.abs(g.a0 - A[0]) < 1 ? 0 : 1; g.edges[s] = Math.max(g.edges[s], n - 2); }
      if (x.N > 1) say(w, `${n} × 45 × ${hj} ${cls} under ${x.what}, ${x.N.toFixed(1)} kN (design)${p ? '' : `, the rim joist and ${n - 1} beside it`}`, [press('compression across the grain of the joists', x.N, n * 45 * (x.u1 - x.u0 + 2 * e), fj)]);
      continue;
    }
    const lo = Math.max(g.a0, Math.min(A[0], B[0])), hi = Math.min(g.a1, Math.max(A[0], B[0])); if (hi - lo < 100) continue;
    const line = w.exterior ? null : g.lines?.find((l) => l.wall?.ids.includes(w.id)), end = w.exterior ? [g.c0, g.c1].findIndex((c) => Math.abs(c - A[1]) < 1) : -1; if (!line && end < 0) continue;
    const bw = line ? (line.inner ? sill : line.beam.width) : 45, d = blockOf(h, line ? bw + 5 : sill - 45), dir = end ? -1 : 1, checks = [], cap = (n, x) => (n * 45 * (x.u1 - x.u0 + 2 * e) * fj) / 1000;
    const singles = groups.filter((x) => x.single), one = Math.max(0, ...singles.map((x) => x.N / cap(1, x))), n = line ? (one > 1 && bw >= 90 ? 2 : 1) : 1;
    const own = [];
    for (const x of groups) {
      const p = Math.min(at(x.u0), at(x.u1)), q = Math.max(at(x.u0), at(x.u1)); if (q < lo - 1 || p > hi + 1) continue;
      if (x.N > cap(n, x)) own.push(x); else if (x.N > 0) checks.push(press(line ? 'compression across the grain of the blocking' : 'compression across the grain of the rim joist', x.N, n * 45 * (x.u1 - x.u0 + 2 * e), fj));
    }
    // short studs on end over the width of the pack; one more on each side where the timber under them asks for it
    const under = line && !line.inner ? { f: across(h, line.beam.cls, 'glulam'), w: Math.min(d, bw), what: 'the beam' } : { f: fs, w: line ? d : 45 + d, what: 'the sill' };
    const spot = (x) => {
      const k0 = Math.max(1, Math.round((x.u1 - x.u0) / 45)), u = (k) => press(`compression across the grain of ${under.what} under the blocks on end`, x.N, under.w * (k * 45 + 2 * e), under.f);
      let k = k0; while (k < k0 + 2 && u(k).u > 1) k++;
      const m = Math.max(g.a0 + (k * 45) / 2 + 45, Math.min(g.a1 - (k * 45) / 2 - 45, (at(x.u0) + at(x.u1)) / 2));
      return { x, k, a0: m - k * 22.5, a1: m + k * 22.5, check: u(k) };
    };
    // blocks that would stand in each other (two studs side by side at the edge of a band): one row for both, under both loads
    const spots = own.map(spot);
    for (let i = 1; i < spots.length; i++) {
      const [s, r] = [spots[i - 1], spots[i]]; if (s.a0 > r.a1 - 1 || r.a0 > s.a1 - 1) continue;
      spots.splice(i - 1, 2, spot({ u0: Math.min(s.x.u0, r.x.u0), u1: Math.max(s.x.u1, r.x.u1), N: s.x.N + r.x.N, what: s.x.what === r.x.what ? s.x.what.replace(/^a stud$/, 'studs side by side') : `${s.x.what}, ${r.x.what}` })); i = Math.max(0, i - 2);
    }
    for (const { x, k, a0, a1, check } of spots) { g.blocks.push({ wall: w.id, a0, a1, n: k, d, c: line ? line.c : (end ? g.c1 : g.c0) + dir * (45 + d / 2), what: x.what, end }); checks.push(check); }
    const top = spots.reduce((s, r) => (!s || r.x.N > s.x.N ? r : s), /** @type {any} */ (null)), most = top && { ...top.x, k: top.k };
    if (line) { const gaps = (h.openings?.get(w.id) ?? []).map((o) => [at(o.u0), at(o.u1)].sort((s, t) => s - t)); g.rows.push({ wall: w.id, c: line.c, a0: lo, a1: hi, n, gaps }); }
    if (checks.length) say(w, `${line ? `blocking ${n > 1 ? `${n} × ` : ''}45 × ${hj} between the joists over ${line.inner ? 'the inner wall' : 'the beam'}` : `rim joist 45 × ${hj}`}${most ? `, blocks 45 × ${d} on end under ${most.what} (${most.N.toFixed(1)} kN design, number ${most.k})` : ''}`, checks);
  }
}

/** The places of the joists of a band, clear of the blocks on end: one that is in their way goes beside them, one on each side. @param {number[]} places @param {any} g */
export function clearOfBlocks(places, g, lo, hi) {
  const zones = [...(g.blocks ?? [])].sort((p, q) => p.a0 - q.a0), hit = (a, z) => a < z.a1 - 1 && a + 45 > z.a0 + 1;
  // the joists that double the edge joist under a wall along them
  const edge = [0, 1].flatMap((s) => Array.from({ length: g.edges?.[s] ?? 0 }, (_, i) => (s ? hi - 90 - i * 45 : lo + 45 + i * 45)));
  places = [...places.filter((a) => !edge.some((x) => Math.abs(x - a) < 45)), ...edge];
  const keep = places.filter((a) => !zones.some((z) => hit(a, z)));
  for (const z of zones) if (places.some((a) => hit(a, z))) for (const a of [z.a0 - 45, z.a1]) if (a > lo - 1 && a + 45 < hi + 1 && !zones.some((y) => hit(a, y)) && !keep.some((x) => Math.abs(x - a) < 45)) keep.push(a);
  return keep.sort((p, q) => p - q);
}

/** The blocks on end and the rows of blocking of a band as parts. places: the joists; zJ, zU: top and underside of the joists */
export function addBlocks(h, F, g, { places, zJ, zU, lo, hi }) {
  const { b } = h, hj = zJ - zU, box = (o, a0, a1, c0, c1) => { const p = F.xy(a0, c0, zU), q = F.xy(a1, c1, zJ); b.box({ ...o, min: p.map((x, i) => Math.min(x, q[i])), max: p.map((x, i) => Math.max(x, q[i])), groups: ['structural'] }); };
  // packs of joists under a wall along them are in the way as well
  const packs = (g.packs ?? []).map((p) => [p.a0, p.a1, p.c0, p.c1]);
  const onPack = (x, a0) => packs.some((p) => a0 < p[1] - 1 && a0 + 45 > p[0] + 1 && x.c > p[2] - 60 && x.c < p[3] + 60);
  for (const x of g.blocks ?? []) for (let i = 0; i < x.n; i++) {
    const a0 = x.a0 + i * 45, c0 = x.c - x.d / 2; if (onPack(x, a0)) continue;
    box({ name: 'Squash block', role: ROLE.squashBlock, section: `45x${x.d}`, origin: 'rule:crawl.squashBlock', element: `crawl/squash/${x.wall}/${Math.round(x.a0)}/${i}`, note: `grain vertical, under ${x.what} in wall ${x.wall}: from the floor board down to ${x.end < 0 ? 'the beam' : 'the sill, against the rim joist'}` }, a0, a0 + 45, c0, c0 + x.d);
    if (x.end >= 0) b.screw({ pos: F.xy(a0 + 22.5, x.end ? g.c1 : g.c0, zU + hj / 2), dir: F.xy(0, x.end ? -1 : 1, 0), through: 45, receive: x.d, penetration: 35, type: 'structural_screw_6', label: 'rim joist – squash block' });
    else b.screw({ pos: F.xy(a0 + 22.5, c0, zU + 45), dir: norm(F.xy(0, 0.5, -0.87)), through: 52, receive: 60, penetration: 28, type: 'structural_screw_5', label: 'squash block – beam (toe screw)' });
  }
  for (const r of g.rows ?? []) {
    const taken = [[lo - 45, lo], [hi, hi + 45], ...places.map((a) => [a, a + 45]), ...(g.blocks ?? []).filter((x) => Math.abs(x.c - r.c) < 1).flatMap((x) => Array.from({ length: x.n }, (_, i) => x.a0 + i * 45).filter((a) => !onPack(x, a)).map((a) => [a, a + 45])), ...packs.filter((p) => r.c > p[2] - 60 && r.c < p[3] + 60)].sort((p, q) => p[0] - q[0]);
    // from joist to joist, wherever the wall stands over the gap between them
    let from = taken[0][1]; const spans = [];
    for (const [p, q] of taken.slice(1)) { if (p - from >= 60 && p > r.a0 + 10 && from < r.a1 - 10) spans.push([from, p]); from = Math.max(from, q); }
    for (const [p, q] of spans) {
      if (r.gaps.some(([x, y]) => p > x && q < y)) continue;                       // under a door nothing stands
      for (let j = 0; j < r.n; j++) {
        const c0 = r.c - (r.n * 45) / 2 + j * 45;
        box({ name: 'Blocking under a wall', role: ROLE.floorBlocking, section: `45x${hj}`, origin: 'rule:crawl.blocking', element: `crawl/blocking/${r.wall}/${Math.round(p)}/${j}`, note: `between the joists under load-bearing wall ${r.wall}, 2 toe screws at each end` }, p, q, c0, c0 + 45);
        // from its free face into the joist beside it
        const s = j ? 1 : -1; for (const [a, k] of q - p > 120 ? [[p + 30, -1], [q - 30, 1]] : [[p + 30, -1]]) for (const z of [0.25, 0.75]) b.screw({ pos: F.xy(a, r.c + s * (r.n * 45) / 2, zU + hj * z), dir: norm(F.xy(k * 0.8, -s * 0.6, 0)), through: 38, receive: 45, penetration: 30, type: 'structural_screw_5', label: 'blocking – joist (toe screw)' });
      }
    }
  }
}
