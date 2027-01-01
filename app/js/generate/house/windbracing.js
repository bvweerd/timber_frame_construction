// The wind bracing of a roof without a ceiling (a garage, a workshop): crosses of perforated steel strap on the top plates,
// under the bottom chords of the trusses, with timber runners along the ridge between the gables, level with the top plates.
// Together a lying lattice that carries the wind on the long walls to the gables and the wind on the gables to the long walls;
// without it a top plate has to span the whole wall sideways. The generator chooses the grid that holds.
import { nailRk } from '../../structure/nailplate.js';
import { stud } from '../../structure/timber.js';
import { LOWEST_CLASS } from '../../core/catalog.js';
import { ROLE } from '../../core/roles.js';
import { result } from './bracing.js';
import { frameOf } from './roofplan.js';
import { refOf } from './plan.js';
import { clsOf } from '../common.js';

const r2 = (x) => Math.round(x * 100) / 100;
const PAST = 150;            // mm, a joint of a runner past the chord before it
const HELP = 'an insulated building with a plasterboard ceiling, a smaller building or a lower wall; or let the structural engineer design the bracing of the roof.';

/** Why the straps do not fit this roof, or null. */
function unfit(h) {
  const roof = h.project.building.roof, s = h.strips;
  if (!['trusses', 'site_truss', 'attic_truss'].includes(roof.structure) && !h.ceilingTie) return 'rafters without a tie at the top of the walls';
  if (s.some((x) => x.hip) || s.length > 1) return s.some((x) => x.hip) ? 'a hip roof' : 'a roof in more than one part';
  if (s[0].lean || h.existing?.length) return 'a building against an existing one';
  return null;
}

/**
 * Choose the grid, check it, draw it and put it on the list.
 * @param {any} h top storey @param {Record<string, any>} flow the shear per wind direction (diaphragm.js shearFlow)
 */
export function windBracing(h, flow) {
  const { b, rules } = h, no = unfit(h);
  if (no) {
    b.strength.push({ kind: 'diaphragm', member: 'Roof bracing against the wind', section: `no ceiling, ${no}`, ok: false, utilisation: 9, governs: 'not calculated', checks: [{ check: 'not calculated: nothing in this building holds the tops of the walls', ref: 'EN 1995-1-1 9.2.3', value: 0, limit: 1, u: 9, unit: '' }] });
    b.message('error', `Strength: the tops of the walls have no ceiling that holds them against the wind, and the bracing of the roof is not calculated for ${no}; choose trusses on a gable or mono-pitch roof, or an insulated building with a plasterboard ceiling, or let the structural engineer design the bracing.`, 'strength.diaphragm');
    return;
  }
  const g = geometry(h);
  let best = null;
  for (let k = 2; k <= rules.structure.roof_bracing.max_across && !best?.ok; k++) for (let n = 1; n <= 12; n++) {
    const t = grid(h, g, flow, k, n);
    if (t && (!best || (t.ok && !best.ok) || (!best.ok && t.u < best.u))) best = t;
    if (best?.ok) break;
  }
  if (!best) return;
  const P = rules.structure.roof_bracing, crosses = (best.as.length - 1) * (best.cs.length - 1), runners = best.cs.length - 2;
  result(b, 'diaphragm', 'Roof bracing against the wind', `${crosses} crosses of steel strap ${P.strap_mm.join(' × ')}, ${runners} ${runners > 1 ? 'runners' : 'runner'} ${P.runner.replace('x', ' × ')} from gable to gable, bays of at most ${Math.round(best.p * 1000)} × ${Math.round(best.d * 1000)} mm`, best.rows, HELP, 'strength.diaphragm');
  draw(h, g, best);
}

/** The strip in its own frame (a along the ridge, c across), the places of the chords, and the plates of the walls. */
function geometry(h) {
  const F = frameOf(h.project.building.roof.ridge ?? 'x'), s = h.strips[0], ridge = h.project.building.roof.ridge ?? 'x';
  const ext = h.walls.filter((w) => w.exterior), depth = (along) => Math.min(...ext.filter((w) => ((Math.abs(w.u[0]) >= 0.5) === (ridge === 'x')) === along).map((w) => Number(refOf(w).stud.split('x')[1])));
  const chord = [...h.b.shapes, ...h.b.parts].filter((x) => x.role === ROLE.trussBottomChord || x.role === ROLE.ceilingJoist);
  const xs = [...new Set(chord.map((x) => { const P = [...x.bottom, ...(x.top ?? [])], v = P.map((p) => F.ac(p)[0]); return Math.round((Math.min(...v) + Math.max(...v)) / 2); }))].filter((a) => a > s.a0 + 200 && a < s.a1 - 200).sort((p, q) => p - q);
  // interior walls along the ridge, as tall as the top plates: [c0, c1] over all their layers, for a runner goes beside them
  const beside = h.walls.filter((w) => !w.exterior && !w.top && (Math.abs(w.u[0]) >= 0.5) === (ridge === 'x')).map((w) => { const c = F.ac(w.a)[1], half = Math.max(...w.layers.map((l) => Math.max(Math.abs(l.p), Math.abs(l.q)))); return [c - half, c + half]; });
  return { F, s, ridge, xs, beside, eaves: depth(true), gable: depth(false), z: (h.z ?? 0) + h.H };
}

/** The place of a runner w wide nearest to c that stands clear of the interior walls along it. */
function clearOf(walls, c, w) {
  const hit = (x) => walls.some(([p, q]) => x + w / 2 > p + 1 && x - w / 2 < q - 1);
  return [c, ...walls.flatMap(([p, q]) => [p - w / 2 - 5, q + w / 2 + 5])].filter((x) => !hit(x)).sort((x, y) => Math.abs(x - c) - Math.abs(y - c))[0] ?? c;
}

/**
 * Where a runner between two plates ends: an insulated wall has battens and noggins on the inside of its studs, level with the
 * top plate and tight against it. The runner stops at the innermost of them, and pushes through them on the plate.
 */
function between(h, g, c, w, [p, q]) {
  const box = (x) => { const V = [...x.bottom, ...x.top], ac = V.map((v) => g.F.ac(v)), r = (v) => [Math.min(...v), Math.max(...v)]; return [r(ac.map((v) => v[0])), r(ac.map((v) => v[1])), r(V.map((v) => v[2]))]; };
  const near = h.b.parts.map(box).filter(([a, k, z]) => a[1] - a[0] < 300 && k[0] < c + w / 2 - 1 && k[1] > c - w / 2 + 1 && z[0] < g.z - 1 && z[1] > g.z - 44);
  const reach = (from, to) => near.filter(([a]) => a[1] > from + 1 && a[0] < to - 1);
  return [Math.max(p, ...reach(p, p + 400).map(([a]) => a[1])), Math.min(q, ...reach(q - 400, q).map(([a]) => a[0]))];
}

/** One grid: k bays across, n along the ridge; its checks. */
function grid(h, g, flow, k, n) {
  const { rules } = h, S = rules.structure, P = S.roof_bracing, T = S.timber, { s, xs } = g, sc = h.loads.serviceClass, km = T.kmod[sc][S.wind.duration];
  const near = (a) => xs.reduce((p, x) => (Math.abs(x - a) < Math.abs(p - a) ? x : p), xs[0]);
  const as = [...new Set([s.a0 + g.gable / 2, ...Array.from({ length: n - 1 }, (_, i) => near(s.a0 + ((s.a1 - s.a0) * (i + 1)) / n)), s.a1 - g.gable / 2])], y0 = s.c0 + g.eaves / 2, y1 = s.c1 - g.eaves / 2;
  if (as.length !== n + 1 || !xs.length) return null;
  const rw = Number(P.runner.split('x')[1]), cs = Array.from({ length: k + 1 }, (_, i) => (i % k ? clearOf(g.beside, y0 + ((y1 - y0) * i) / k, rw) : i ? y1 : y0)), p = Math.max(...as.slice(1).map((a, i) => a - as[i])) / 1000, d = Math.max(...cs.slice(1).map((c, i) => c - cs[i])) / 1000;
  const along = flow[g.ridge], over = flow[g.ridge === 'x' ? 'y' : 'x'], v = Math.max(along.v, over.v), L = Math.hypot(p, d), F = v * L;
  // the strap: its nails at an end (two rows across a plate or runner), and its net section
  const one = (nailRk(S, clsOf(h, g.eaves, g.gable, rw)) * km) / S.connections.nail_gamma_M / 1000, room = 2 * Math.floor(Math.min(g.eaves, g.gable, rw) / 40), nails = Math.min(room, Math.max(3, Math.ceil(F / one - 1e-9)));
  const cls = clsOf(h, g.eaves, g.gable, rw), m = T[cls], fm = (depth) => (km * Math.min(m.kh_max, Math.max(1, (m.kh_ref / depth) ** m.kh_exp)) * m.f_m_k) / m.gamma_M, ft = (km * m.f_t_0_k) / m.gamma_M;
  const plate = (depth, w, span, N) => ((w * span ** 2) / 8) * 1e6 / ((45 * depth ** 2) / 6) / fm(depth) + (N * 1000) / (45 * depth) / ft;
  // wind on one gable: half the wall and half the triangle on it, at its highest; the pressure inside with it
  const W = S.wind, q = S.safety.gamma_d[h.loads.safetyClass] * S.combination.q * h.loads.wind.qp, high = (h.H + (h.loads.wind.hr ?? 0)) / 2000;
  const push = q * (W.cpe.D + Math.abs(W.cpi.suction)) * high, suck = q * (Math.abs(W.cpe.E) + W.cpi.pressure) * high, N = push * d, [t, w] = P.runner.split('x').map(Number);
  const free = Math.max(...[s.a0, ...xs, s.a1].slice(1).map((x, i) => x - [s.a0, ...xs, s.a1][i])), st = stud(S, { cls, b: w, h: t, L: free, serviceClass: sc, combos: [{ name: 'wind', N, q: 0, duration: W.duration }] });
  const tie = P.joint_nails * one, node = v * p, screws = Math.max(1, Math.ceil(node / S.anchors.floor_screw_shear - 1e-9));
  const rows = [
    { check: `pull in a strap, ${nails} anchor nails at each end`, ref: 'EN 1995-1-1 8.2.3', value: F, limit: nails * one, unit: 'kN' },
    { check: 'pull in a strap, its section through the holes', ref: 'EN 1993-1-1 6.2.3, product data', value: F, limit: P.strap_Rk / P.gamma_M2, unit: 'kN' },
    { check: 'top plate of a gable between the runners, bent sideways, with its share as a chord', ref: 'EN 1995-1-1 6.2.3', value: plate(g.gable, push, d, along.M / along.D), limit: 1, unit: '' },
    { check: 'top plate of a long wall between the crosses, bent sideways, with its share as a chord', ref: 'EN 1995-1-1 6.2.3', value: plate(g.eaves, over.w / 2, p, over.M / over.D), limit: 1, unit: '' },
    ...st.checks.map((c) => ({ check: /bearing/.test(c.check) ? 'end of a runner on the side of the top plate' : 'runner pressed between the gables', ref: c.ref, value: c.value, limit: c.limit, unit: /bearing/.test(c.check) ? 'N/mm²' : '' })),
    // an insulated wall: through the battens on the inside of its studs, of the lowest class, pressed across the grain
    ...(h.walls.some((x) => x.exterior && x.layers.some((l) => l.kind === 'frame' && l.role !== 'loadbearing')) ? [{ check: 'end of a runner on the battens before the top plate', ref: 'EN 1995-1-1 6.1.5', value: (N * 1000) / (t * w), limit: (km * T[LOWEST_CLASS].f_c_90_k) / T[LOWEST_CLASS].gamma_M, unit: 'N/mm²' }] : []),
    { check: `suction on a gable: the strap over the end of a runner, ${P.joint_nails} anchor nails on each side`, ref: 'EN 1995-1-1 8.2.3', value: suck * d, limit: tie, unit: 'kN' },
    { check: `runner to the chord at a cross on ${screws} screws`, ref: 'EN 1995-1-1 8.7.1', value: node, limit: screws * S.anchors.floor_screw_shear, unit: 'kN' },
  ].map((x) => ({ ...x, u: x.value / x.limit, value: r2(x.value), limit: r2(x.limit) }));
  const u = Math.max(...rows.map((x) => x.u));
  return { ok: u <= 1 && screws <= 3, u, rows, as, cs, p, d, nails, screws };
}

/** The runners as timber parts, the straps as thin shapes; both on the list with their fasteners. */
function draw(h, g, t) {
  const { b, rules } = h, P = rules.structure.roof_bracing, { F, s, xs, z } = g, [th, w] = P.runner.split('x').map(Number), max = b.cat.maxLengthOf('structural', P.runner) - 20, at = F.p3;
  let metres = 0, nails = 0, packs = 0;
  for (const [i, c] of t.cs.slice(1, -1).entries()) {
    // level with the top plates: an interior wall across it interrupts it
    const cuts = h.walls.filter((x) => !x.exterior && !x.top).flatMap((x) => { const A = F.ac(x.a), B = F.ac(x.b), half = Number(refOf(x).stud.split('x')[1]) / 2; return Math.abs(A[0] - B[0]) < 1 && Math.min(A[1], B[1]) < c + w / 2 && Math.max(A[1], B[1]) > c - w / 2 ? [[A[0] - half, A[0] + half]] : []; }).sort((p, q) => p[0] - q[0]);
    const bays = [], ends = [s.a0 + g.gable, ...cuts.flat(), s.a1 - g.gable];
    for (let k = 0; k < ends.length; k += 2) if (ends[k + 1] - ends[k] > 50) bays.push([ends[k], ends[k + 1]]);
    let joints = 0;
    // a joint just past a chord: a block under it, screwed up into both pieces, keeps them in line
    const splice = (a) => {
      const lo = at(a - 300, c - w / 2, z - 2 * th), hi = at(a + 300, c + w / 2, z - th);
      b.box({ name: 'Block under a runner joint', role: ROLE.bracingRunner, section: P.runner, min: lo.map((v, k) => Math.min(v, hi[k])), max: lo.map((v, k) => Math.max(v, hi[k])), groups: ['structural'], origin: 'rule:roof.windBracing', element: `roof/bracing/${i}/block${Math.round(a)}` });
      for (const da of [-220, -100, 100, 220]) for (const dc of [-24, 24]) b.screw({ pos: at(a + da, c + dc, z - 2 * th), dir: [0, 0, 1], through: th, receive: th, penetration: 35, type: 'structural_screw_6', label: 'block – wind bracing runner' });
    };
    for (const bay of bays) {
      const [p, q] = between(h, g, c, w, bay);
      packs += p - bay[0] + bay[1] - q;
      let from = p;
      while (from < q - 1) {
        const to = q - from <= max ? q : Math.max(...xs.filter((x) => x > from + 100 && x + PAST <= from + max)) + PAST, lo = at(from, c - w / 2, z - th), hi = at(to, c + w / 2, z);
        b.box({ name: 'Wind bracing runner', role: ROLE.bracingRunner, section: P.runner, min: lo.map((v, k) => Math.min(v, hi[k])), max: lo.map((v, k) => Math.max(v, hi[k])), groups: ['structural'], origin: 'rule:roof.windBracing', element: `roof/bracing/${i}/${Math.round(from)}` });
        for (const x of xs.filter((y) => y > from && y < to)) {
          const k = t.as.includes(x) ? t.screws : 1;                     // (a cross hands its force to the chord here)
          for (let j = 0; j < k; j++) b.screw({ pos: at(x, c + (j - (k - 1) / 2) * 32, z - th), dir: [0, 0, 1], through: th, receive: 95, penetration: 70, type: 'structural_screw_6', label: 'wind bracing runner – bottom chord' });
        }
        if (to < q) splice(to);
        joints++; from = to;
      }
      // the ends stand against the top plates or the battens on them, with a bracket in the corner beside each
      for (const [a, sg] of [[p, 1], [q, -1]]) b.angleBracket({ c: at(a, c + w / 2, z - th / 2), nA: at(0, 1, 0), nB: F.along.map((x) => x * sg), note: 'beside the end of a wind bracing runner, to the top plate or the batten on it' });
    }
    joints++;                                                           // one more place than pieces: both ends and every joint
    metres += (joints * P.joint_mm) / 1000; nails += joints * 2 * P.joint_nails;
  }
  for (let i = 0; i + 1 < t.as.length; i++) for (let k = 0; k + 1 < t.cs.length; k++) for (const [c0, c1] of [[t.cs[k], t.cs[k + 1]], [t.cs[k + 1], t.cs[k]]]) {
    const A = [t.as[i], c0], B = [t.as[i + 1], c1], L = Math.hypot(B[0] - A[0], B[1] - A[1]), e = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], o = [-e[1] * P.strap_mm[0] / 2, e[0] * P.strap_mm[0] / 2];
    const poly = /** @type {[number[], number][]} */ ([[A, 1], [B, 1], [B, -1], [A, -1]]).map(([q, m]) => at(q[0] + o[0] * m, q[1] + o[1] * m, z));
    b.shape({ name: 'Wind bracing strap', role: ROLE.windStrap, poly, n: [0, 0, 1], axis: g.F.p3(e[0], e[1], 0), t: P.strap_mm[1], colour: '#9aa3a8', kg: 0 });
    metres += (L + P.joint_mm / 2) / 1000; nails += 2 * t.nails;
  }
  metres += (2 * packs) / 1000;                                         // the piece over an end reaches over the battens, as far on the runner
  b.quantity(P.item, metres, `crosses on the top plates under the bottom chords, and over the ends and joints of the runners`);
  b.item('anchor_nail_40', nails, 'in the straps of the wind bracing');
  h.b.roofBracing = { nails: t.nails, screws: t.screws, crosses: (t.as.length - 1) * (t.cs.length - 1), runners: t.cs.length - 2 };
}
