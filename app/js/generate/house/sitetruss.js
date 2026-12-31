// Site-built trusses (*egenbyggda takstolar*): the same W (Fink) truss as the truss maker's, built on site in a jig
// with plywood gussets nailed and glued on both faces instead of nail plates. The app designs them as a planning
// basis: a plane truss analysis (structure/truss.js, pinned joints – the W truss is statically determinate, so the
// forces follow from the geometry; the joint slip of the nails counts in the deflection), full snow and snow on one
// side (EN 1991-1-3 5.3.3), the top chord in compression with buckling in the truss plane and bending between its
// panel points and over the eaves (EN 1995-1-1 6.3.2), the bottom chord in tension and bending from the ceiling
// (6.2.3), the webs in compression with buckling out of the truss plane or in tension, the nails per member end
// (8.2.2, the glue not counted) and the gusset across a member end. Members within the stock lengths: a top chord
// that is too long is spliced at its quarter point, a bottom chord at its third points – both under a gusset.
// A gable truss at an exposed gable stands on the gable wall all along and has studs for the cladding instead of
// webs. The structural engineer (*konstruktör*) designs or checks the trusses, as the truss maker does for his.
import { solveTruss } from '../../structure/truss.js';
import { stud } from '../../structure/timber.js';
import { trussSpacing, ofStrip } from './roofplan.js';
import { refOf } from './plan.js';
import { withWind } from '../../structure/loads.js';
import { loftSection, trussPositions } from './loft.js';
import { clip, polygonArea, rad } from '../../core/geometry.js';
import { carryUp } from './eavescladding.js';
import { ROLE } from '../../core/roles.js';
import { hull } from '../../core/geom2d.js';
import { percentOf } from '../../core/rounding.js';
import { clsOf } from '../common.js';
import { sheetNail } from '../../structure/screws.js';

export const SITE = 'site_truss';

/**
 * The W truss in its plane, c from the outside of the framing at the left eaves (0) to D, z from the underside of
 * the bottom chord (0). Nodes on the centre lines: 0 heel L, 1 quarter point L, 2 ridge, 3 quarter point R, 4 heel R,
 * 5 and 6 the third points of the bottom chord. Members 0–3 top chord, 4–6 bottom chord, 7–10 webs.
 * With a raised heel (heel: { e, hp, ratio, minRun }, e the underside of the top chord above the top plate at the
 * outside of the framing) the top chord rests on a heel post (*klack*) at each end, 45 × hp with its outside flush
 * with the framing, and a heel diagonal from the top of the post down to the bottom chord closes the triangle (a
 * post alone would leave the heel a mechanism, the thrust of the top chord bending the post): nodes 0/4 the foot of
 * the post on the bottom chord, 7/8 its top on the top chord, 9/10 the foot of the diagonal, run ratio × its rise
 * and at least minRun; a web from 9/10 to the quarter point triangulates the end panel. Members 0–3 top chord (from
 * 7/8), 4–6 and 11–12 bottom chord, 7–10 and 17–18 webs, 13–14 posts, 15–16 heel diagonals.
 */
export function finkGeometry({ D, tan, ca, ht, hb, heel, mid = null }) {
  if (heel?.e > 0) return onSupport(raisedHeel({ D, tan, ca, ht, hb, heel }), mid, D);
  const zt = (c) => Math.min(c, D - c) * tan + ht / (2 * ca);      // centre line of the top chord
  const zb = hb / 2, ch = (hb / 2 - ht / (2 * ca)) / tan;         // the heel: where the centre lines meet
  const nodes = [[ch, zb], [D / 4, zt(D / 4)], [D / 2, zt(D / 2)], [(3 * D) / 4, zt(D / 4)], [D - ch, zb], [D / 3, zb], [(2 * D) / 3, zb]];
  const members = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 4], [5, 1], [5, 2], [6, 2], [6, 3]].map(([i, j]) => ({ i, j }));
  return onSupport({ nodes, members, ch, kinds: [...KINDS], ...W(D) }, mid, D);
}

/**
 * A truss on an interior support (*mellanstöd*, the wall at mid from the left eaves, in the middle half of the span): the
 * bottom chord bears on it at a node. Near the middle (within D / 12) a king post (*hängstolpe*) from a new node of the
 * bottom chord up to the ridge is the extra web over it; else the nearer third point of the bottom chord moves over the
 * wall. The support takes a part of the roof, so the webs carry forces of the other sign than on two supports: every web
 * is checked in compression with buckling and in tension in every load case (analyse). g.support: the node on the wall.
 */
function onSupport(g, mid, D) {
  if (mid == null) return g;
  const k56 = g.members.findIndex(({ i, j }) => i === 5 && j === 6);
  if (Math.abs(mid - D / 2) > D / 12) {
    const n = mid < D / 2 ? 5 : 6;
    g.nodes[n] = [mid, g.nodes[n][1]];
    return { ...g, support: n };
  }
  const m = g.nodes.length, kB = g.members.length, kK = kB + 1;
  g.nodes.push([mid, g.nodes[5][1]]);
  g.members[k56] = { i: 5, j: m };
  g.members.push({ i: m, j: 6 }, { i: m, j: g.ridge });
  return {
    ...g, support: m, king: kK, kinds: [...g.kinds, 'bottom', 'web'], ridgeEnds: [...g.ridgeEnds, kK],
    botAt: [...g.botAt.map(([n, kk, ws]) => (n === 6 ? [n, [kB, kk[1]], ws] : [n, kk, ws])), [m, [k56, kB], [kK]]],
    webs: [...g.webs, [m, g.ridge, 6, 0, null, true]],
  };
}
/**
 * What runs where in a truss: its heels and ridge, the panel lengths of the chords in plan (lp, lb), the top chord panels
 * from left to right, per panel point its two chord panels and its webs, the webs as [foot, head, head of the other web of
 * that foot, side], and where a chord too long for the stock is spliced (topCut, botCut: nodes).
 */
/** @returns {any} */
const W = (D) => ({ type: 'W', heels: [0, 4], ridge: 2, lp: D / 4, lb: D / 3, tops: [0, 1, 2, 3], ridgeEnds: [1, 2, 8, 9],
  topAt: [[1, [0, 1], [7]], [3, [3, 2], [10]]], botAt: [[5, [4, 5], [7, 8]], [6, [5, 6], [9, 10]]], heelEnds: [[0, 0], [0, 4], [4, 3], [4, 6]],
  webs: [[5, 1, 2, 0], [5, 2, 1, 0], [6, 3, 2, 1], [6, 2, 3, 1]], topCut: [1, 3], botCut: [5, 6], topPlace: 'at the quarter point', botPlace: 'at the third points' });

/**
 * The double W truss for a longer span: the top chord on its sixth points, the bottom chord on its fifth points, eight webs;
 * statically determinate as the W truss. Nodes 0 heel L, 1 and 2 the panel points of the left slope, 3 ridge, 4 and 5 of the
 * right slope, 6 heel R, 7–10 the fifth points of the bottom chord. Members 0–5 top chord, 6–10 bottom chord, 11–18 webs.
 * @returns {any}
 */
export function doubleWGeometry({ D, tan, ca, ht, hb, ov = 0, maxLen = Infinity }) {
  const zt = (c) => Math.min(c, D - c) * tan + ht / (2 * ca), zb = hb / 2, ch = (hb / 2 - ht / (2 * ca)) / tan, x = [1, 2, 3, 4, 5].map((k) => (k * D) / 6);
  const nodes = [[ch, zb], ...x.map((c) => [c, zt(c)]), [D - ch, zb], ...[1, 2, 3, 4].map((k) => [(k * D) / 5, zb])];
  const members = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [0, 7], [7, 8], [8, 9], [9, 10], [10, 6], [7, 1], [7, 2], [8, 2], [8, 3], [9, 3], [9, 4], [10, 4], [10, 5]].map(([i, j]) => ({ i, j }));
  const longest = (k) => Math.max((k * D) / 6 + ov, ((3 - k) * D) / 6), k = longest(1) < longest(2) ? 1 : 2, both = longest(k) / ca + ht * tan > maxLen, all = (2 * D) / 5 > maxLen;
  return { nodes, members, ch, kinds: [...Array(6).fill('top'), ...Array(5).fill('bottom'), ...Array(8).fill('web')], type: 'WW', heels: [0, 6], ridge: 3, lp: D / 6, lb: D / 5, tops: [0, 1, 2, 3, 4, 5], ridgeEnds: [2, 3, 14, 15],
    topAt: [[1, [0, 1], [11]], [2, [1, 2], [12, 13]], [4, [4, 3], [16, 17]], [5, [5, 4], [18]]], botAt: [[7, [6, 7], [11, 12]], [8, [7, 8], [13, 14]], [9, [8, 9], [15, 16]], [10, [9, 10], [17, 18]]], heelEnds: [[0, 0], [0, 6], [6, 5], [6, 10]],
    webs: [[7, 1, 2, 0], [7, 2, 1, 0, 8], [8, 2, 3, 0, 7], [8, 3, 2, 0], [9, 3, 4, 1], [9, 4, 3, 1, 10], [10, 4, 5, 1, 9], [10, 5, 4, 1]], topCut: both ? [1, 2, 4, 5] : k === 1 ? [1, 5] : [2, 4], botCut: all ? [7, 8, 9, 10] : [8, 9], topPlace: both ? 'at both panel points' : k === 1 ? 'at the first panel point' : 'at the second panel point', botPlace: all ? 'at every panel point' : 'at the inner panel points' };
}
const KINDS = ['top', 'top', 'top', 'top', 'bottom', 'bottom', 'bottom', 'web', 'web', 'web', 'web'];

function raisedHeel({ D, tan, ca, ht, hb, heel }) {
  const { e, hp, ratio, minRun } = heel, zt = (c) => Math.min(c, D - c) * tan + e + ht / (2 * ca), zb = hb / 2, cp = hp / 2;
  const z7 = zt(cp), c9 = cp + Math.max(ratio * (z7 - zb), minRun);
  const nodes = [[cp, zb], [D / 4, zt(D / 4)], [D / 2, zt(D / 2)], [(3 * D) / 4, zt(D / 4)], [D - cp, zb], [D / 3, zb], [(2 * D) / 3, zb], [cp, z7], [D - cp, z7], [c9, zb], [D - c9, zb]];
  const members = [[7, 1], [1, 2], [2, 3], [3, 8], [9, 5], [5, 6], [6, 10], [5, 1], [5, 2], [6, 2], [6, 3], [0, 9], [10, 4], [0, 7], [4, 8], [7, 9], [10, 8], [9, 1], [10, 3]].map(([i, j]) => ({ i, j }));
  return { ...W(D), nodes, members, ch: cp, c9, kinds: [...KINDS, 'bottom', 'bottom', 'post', 'post', 'diagonal', 'diagonal', 'web', 'web'] };
}

/** The raised heel of the project in the form finkGeometry takes (null: none). */
export function heelOf(h, R) {
  const e = R.heel ?? 0, HL = h.rules.structure.site_truss.heel;
  return e > 0 ? { e, ratio: HL.diagonal_run, minRun: HL.diagonal_min_run_mm } : null;
}

/**
 * Size the site-built trusses of every strip (R.site: strip id → design) and report them in b.strength. Called from
 * prepareRoof before the walls are framed.
 */
export function prepareSiteTruss(h, R) {
  const { b, rules } = h, ST = rules.structure.site_truss, HL = ST.heel, e = R.heel ?? 0;
  if (e > 0 && (e < HL.min_mm || e > HL.max_mm)) { b.message('error', `Site-built trusses: a raised heel of ${e} mm – choose 0 (none) or ${HL.min_mm}–${HL.max_mm} mm (the heel post needs ${HL.min_post_mm} mm over the bottom chord; higher heels need bracing of the posts out of the truss plane).`, 'roof.heel'); R.ok = false; }
  R.site = new Map();
  for (const s of h.strips) {
    const mw = s.mid != null ? h.walls.find((w) => w.id === s.midWall) : null;
    const d = design(h.strips.length > 1 ? ofStrip(h, s) : h, R, s.c1 - s.c0, mw ? { mid: s.mid - s.c0, midT: refOf(mw).t } : {});
    R.site.set(s.id, d);
    // every member in one stock length (the chords spliced at the panel points); a longer web is another truss type
    const long = tooLong(h, d), tried = d.bigger ? 'W or double W truss' : 'W truss', way = d.bigger ? '' : 'without a raised heel and a storage loft a double W truss carries more; ';
    if (long.length) {
      b.message('error', `Site-built trusses, roof strip ${s.id + 1}: ${long.map((x) => `${x.name} ${Math.round(x.length)} mm`).join(', ')} – longer than the longest stock length (${b.cat.maxLengthOf('structural', long[0].section)} mm) in a ${tried} over ${Math.round(s.c1 - s.c0)} mm; ${way}factory trusses, or a load-bearing wall under the ridge.`, 'roof.siteTruss');
      R.ok = false;
    }
    const top = d.checks.reduce((a, c) => (c.u > a.u ? c : a));
    if (e > 0 && e - d.hb < HL.min_post_mm) { b.message('error', `Site-built trusses, roof strip ${s.id + 1}: a raised heel of ${e} mm leaves no room for a heel post over the bottom chord 45 × ${d.hb} (${HL.min_post_mm} mm at least); raise the heel.`, 'roof.heel'); R.ok = false; }
    if (e > 0 && d.g.c9 > Math.min(d.g.nodes[5][0], (s.c1 - s.c0) / 3) - HL.min_post_mm) { b.message('error', `Site-built trusses, roof strip ${s.id + 1}: the heel diagonal of a ${e} mm heel reaches past the third point of the bottom chord (span ${Math.round(s.c1 - s.c0)} mm); a lower heel or a longer span.`, 'roof.heel'); R.ok = false; }
    const name = `${d.g.type === 'WW' ? 'double W, ' : ''}chords 45 × ${d.ht} ${clsOf(h, d.ht, d.hb)}, webs 45 × ${d.hw} ${clsOf(h, d.hw)},${e > 0 ? ` raised heel ${e} mm (heel posts 45 × ${d.hb}, heel diagonals 45 × ${d.hw}),` : ''} gussets plywood ${ST.gusset_t} both faces, span ${Math.round(s.c1 - s.c0)} mm c/c ${trussSpacing(rules.framing.roof, R.roof)}`;
    const member = `Site-built trusses, roof strip ${s.id + 1}`;
    b.strength.push({ kind: 'beam', member, section: name, ok: top.u <= 1, utilisation: top.u, governs: top.check, checks: d.checks.map((c) => ({ ...c, value: Math.round(c.value * 100) / 100, limit: Math.round(c.limit * 100) / 100 })) });
    if (top.u <= 1) b.message('info', `${member}: ${name}, utilisation ${percentOf(top.u)} % (${top.check}).`, 'strength.roof');
    else b.message('error', `Strength: ${member} – no ${tried} with chords up to 45 × ${d.ht} and webs up to 45 × ${d.hw} passes: ${percentOf(top.u)} % in ${top.check}; ${way}a load-bearing wall under the ridge, a closer spacing or factory trusses.`, 'strength.roof');
  }
  R.hT = Math.max(...[...R.site.values()].map((d) => d.ht));
  b.message('warning', 'Site-built trusses (egenbyggda takstolar): a structural engineer (konstruktör) designs or checks them before they are built – the app gives the geometry, the members, the gussets and the nails as a planning basis. Factory trusses with nail plates are usually cheaper and faster in Sweden.', 'roof.siteTruss');
}

/** A storage loft over the site-built trusses of a one-strip plan (loft.js reports the other cases). */
const loftOn = (h, R) => Boolean(h.project?.building?.roof?.loft && R.HR?.loft && h.strips?.length === 1 && h.loftHere !== false);

/** The pieces of a design that no stock length is long enough for. */
const tooLong = (h, d) => d.pieces.filter((x) => x.length > h.b.cat.maxLengthOf('structural', x.section));

/** The W truss, or where none passes the double W with its shorter panels (not under a raised heel or a storage loft: those need the W). */
function design(h, R, D, sup = {}) {
  const w = smallest(h, R, D, sup), ok = (d) => !tooLong(h, d).length && d.checks.every((c) => c.u <= 1);
  if (ok(w) || R.heel > 0 || loftOn(h, R) || sup.mid != null) return w;
  // without a brace first, then with the compression webs braced at their middle
  const free = smallest(h, R, D, { double: true });
  return { ...(ok(free) ? free : smallest(h, R, D, { double: true, brace: true })), bigger: true };
}

/** The smallest chords, then webs, that pass every check. */
function smallest(h, R, D, o = {}) {
  const ST = h.rules.structure.site_truss;
  let last = null;
  const e = R.heel ?? 0, chords = ST.chord_depths.filter((x) => !(e > 0) || e - x >= ST.heel.min_post_mm);
  for (const ht of chords.length ? chords : ST.chord_depths.slice(0, 1)) for (const hw of ST.web_depths) {
    last = analyse(h, R, D, ht, ht, hw, o);
    if (last.checks.every((c) => c.u <= 1)) return last;
  }
  return last;
}

/** One truss: forces, member checks, nails per member end, deflection. */
export function analyse(h, R, D, ht, hb, hw, { double = false, brace = false, mid = null, midT = 95 } = {}) {
  const { rules, loads, b } = h, S = rules.structure, ST = S.site_truss, T = S.timber, sc = loads.serviceClass;
  const lf = loftOn(h, R) ? loftSection(h, R, h.strips[0], hb, hw) : null;
  // with a storage loft the widest bay (the hatch's) sets the load of a truss
  const sp = lf ? trussPositions(h, R, h.strips[0]).trib : trussSpacing(rules.framing.roof, R.roof), ov = R.ov, heel = heelOf(h, R), maxLen = (d) => b.cat.maxLengthOf('structural', `45x${d}`);
  const g = double ? doubleWGeometry({ D, tan: R.tan, ca: R.ca, ht, hb, ov, maxLen: maxLen(hb) }) : finkGeometry({ D, tan: R.tan, ca: R.ca, ht, hb, heel: heel && { ...heel, hp: hb }, mid });
  // a chord longer than the stock is spliced under the gusset at a panel point
  const topSplice = (D / 2 + ov) / R.ca + ht * R.tan > maxLen(ht), botSplice = D > maxLen(hb);
  // loads per mm of plan (N/mm): the roof on the top chord, the ceiling on the bottom chord
  const GT = (loads.gRoof * sp) / 1000, QT = (loads.snow.s * sp) / 1000, GB = ((h.project.heated ? S.dead_loads.ceiling.insulated : 0) * sp) / 1000;
  const gd = S.safety.gamma_d[loads.safetyClass], C = S.combination, sd = S.snow.duration;
  // a storage loft (loft.js): the floor on risers over the middle panel of the bottom chord, per truss (N, total) –
  // G its weight, Q the imposed load of a storage loft (category A); c the length of the risers on the chord
  const IL = S.imposed.loft, aL = lf?.riser ? sp * (lf.hi - lf.lo) * 1e-3 : 0, GL = (IL?.g ?? 0) * aL, QL = (IL?.q ?? 0) * aL, cL = lf?.riser ? lf.rHi - lf.rLo : 0;
  const FS = gd * (C.g_610b * GL + C.q * (IL?.psi0 ?? 0) * QL);   // the loft beside a leading snow load
  const cases = [
    { name: 'full snow', dur: sd, L: gd * (C.g_610b * GT + C.q * QT), R: gd * (C.g_610b * GT + C.q * QT), B: gd * C.g_610b * GB, F: FS },
    { name: 'snow on one side', dur: sd, L: gd * (C.g_610b * GT + C.q * QT), R: gd * (C.g_610b * GT + (C.q * QT) / 2), B: gd * C.g_610b * GB, F: FS },
    { name: 'snow on the other side', dur: sd, L: gd * (C.g_610b * GT + (C.q * QT) / 2), R: gd * (C.g_610b * GT + C.q * QT), B: gd * C.g_610b * GB, F: FS },
    { name: 'permanent', dur: 'permanent', L: gd * C.g_610a * GT, R: gd * C.g_610a * GT, B: gd * C.g_610a * GB, F: gd * C.g_610a * GL },
    ...(aL ? [{ name: 'storage loft leading', dur: IL.duration, L: gd * (C.g_610b * GT + C.q * loads.snow.psi0 * QT), R: gd * (C.g_610b * GT + C.q * loads.snow.psi0 * QT), B: gd * C.g_610b * GB, F: gd * (C.g_610b * GL + C.q * QL) }] : []),
  ];
  const nodeLoads = ({ L, R: Rr, B, F = 0 }) => [...(heel ? heelLoads(g, D, ov, { L, R: Rr, B }) : [
    ...g.heels.map((n, i) => [n, 0, -(i ? Rr : L) * (ov + g.lp / 2)]), ...g.topAt.map(([n], i) => [n, 0, -(i < g.topAt.length / 2 ? L : Rr) * g.lp]),
    [g.ridge, 0, -((L + Rr) * g.lp) / 2], ...ceilingLoads(g, D, B),
  ]), ...(F ? [[5, 0, -F / 2], [6, 0, -F / 2]] : [])];
  const midPanel = (k) => { const { i, j } = g.members[k]; return (i === 5 && j === 6) || (i === 6 && j === 5); };
  const K = g.kinds, sec = (k) => (K[k] === 'top' ? ht : K[k] === 'bottom' || K[k] === 'post' ? hb : hw), A = (k) => 45 * sec(k);
  const supports = [{ node: g.heels[0], x: true, z: true }, { node: g.heels[1], x: false, z: true }, ...(g.support != null ? [{ node: g.support, x: false, z: true }] : [])], last = g.tops.length - 1;
  const of = (/** @type {number} */ d) => T[clsOf(h, d)], solve = (w, /** @type {number} */ fE = 1, slip = (/** @type {number} */ k) => 0) => solveTruss({ nodes: g.nodes, members: g.members.map((mm, k) => ({ ...mm, EA: (of(sec(k)).E_0_mean / fE) * A(k), slip: slip(k) })), supports, loads: nodeLoads(w) });
  const res = cases.map((c) => ({ c, N: solve(c).N }));
  const Lm = g.members.map(({ i, j }) => Math.hypot(g.nodes[j][0] - g.nodes[i][0], g.nodes[j][1] - g.nodes[i][1]));
  const checks = [], worst = (list) => list.reduce((a, x) => (x.u > a.u ? x : a));
  const kh = (d) => { const m = of(d); return Math.min(m.kh_max, Math.max(1, (m.kh_ref / d) ** m.kh_exp)); }, mb = of(hb);
  // top chord panels: compression with buckling in the truss plane over the panel (out of it the boarding holds the
  // chord) + bending between the panel points, at the heel panel the cantilever of the eaves
  const top = [], bot = [], web = [], hl = [];
  // webs in compression, braced at their middle out of the truss plane (webBraces): half the buckling length
  const braced = new Map();
  // (on an interior support the king post or the web over it is pushed up by the wall: braced as well)
  if (brace || g.support != null) for (const [, , ws] of g.botAt) for (const k of ws) { const C0 = Math.max(0, ...res.map(({ N }) => -N[k])); if (C0 > 0 && Lm[k] > 1500) braced.set(k, C0 / 1000); }
  for (const { c, N } of res) {
    const kmod = T.kmod[sc][c.dur];
    for (const k of g.tops) {
      const w = k <= last / 2 ? c.L : c.R, lp = g.lp, M = Math.max((w * lp * lp) / 8, k === 0 || k === last ? (w * (ov + g.ch) ** 2) / 2 : 0);
      const r = stud(S, { cls: clsOf(h, ht), b: 45, h: ht, L: Lm[k], serviceClass: sc, combos: [{ name: c.name, N: Math.max(0, -N[k]) / 1000, q: (8 * M) / Lm[k] ** 2, duration: c.dur }] });
      top.push({ ...r.checks[0], check: `top chord: compression with buckling + bending (${c.name})`, panel: k });
    }
    for (const k of K.flatMap((x, i) => (x === 'bottom' ? [i] : []))) {
      // the middle panel also carries the loft: its risers as a load of length cL in the middle of the panel
      const lb = Math.max(g.lb, Math.abs(g.nodes[g.members[k].j][0] - g.nodes[g.members[k].i][0])), M = (c.B * lb * lb) / 8 + (midPanel(k) && c.F ? (c.F * (2 * lb - Math.min(cL, lb))) / 8 : 0), ft = (kmod * kh(hb) * mb.f_t_0_k) / mb.gamma_M, fm = (kmod * kh(hb) * mb.f_m_k) / mb.gamma_M;
      const u = Math.abs(N[k]) / A(k) / ft + M / ((45 * hb * hb) / 6) / fm;
      bot.push({ check: `bottom chord: tension + bending from the ceiling${aL && midPanel(k) ? ' and the storage loft' : ''} (${c.name})`, ref: 'EN 1995-1-1 6.2.3 (6.17)', value: u, limit: 1, u, unit: '' });
    }
    for (const k of K.flatMap((x, i) => (x === 'web' || x === 'post' || x === 'diagonal' ? [i] : []))) {
      const list = K[k] === 'web' ? web : hl, what = K[k] === 'web' ? 'webs' : `heel ${K[k]}s`;
      if (N[k] < 0) {
        const r = stud(S, { cls: clsOf(h, sec(k)), b: sec(k), h: 45, L: braced.has(k) ? Lm[k] / 2 : Lm[k], serviceClass: sc, combos: [{ name: c.name, N: -N[k] / 1000, q: 0, duration: c.dur }] });
        list.push({ ...r.checks[0], check: `${what}: compression with buckling out of the truss plane${braced.has(k) ? ', braced at the middle' : ''} (${c.name})` });
      } else {
        const ft = (kmod * kh(sec(k)) * of(sec(k)).f_t_0_k) / of(sec(k)).gamma_M, u = N[k] / A(k) / ft;
        list.push({ check: `${what}: tension (${c.name})`, ref: 'EN 1995-1-1 6.1.2', value: u, limit: 1, u, unit: '' });
      }
    }
  }
  checks.push(worst(top), worst(bot), worst(web), ...(hl.length ? [worst(hl)] : []), ...withWind(top, R.windK), ...chordShear(h, { cases, D, ov, ht, lp: g.lp }));
  const midR = g.support != null ? supportCheck(h, g, res, nodeLoads, Lm, midT, mb) : null;
  if (midR) checks.push(midR.check);
  // nails: per member end and face, for the largest force over the cases (the design value of a nail with the kmod
  // of the case); at a chord that runs through a joint the gusset gives the chord what all its webs bring together: their
  // vector sum (the step in the chord force there), more than one web alone where both push it the same way
  const ends = (heel ? heelJoints : joints)(g, topSplice, botSplice), Rd = (dur) => (sheetNail(S, clsOf(h, ht, hb, hw), ST.nail_in) * T.kmod[sc][dur] * ST.nail_F_v_Rk) / ST.nail_gamma_M;
  const fGT = (dur) => (T.kmod[sc][dur] * ST.gusset_f_t_k) / ST.gusset_gamma_M;
  let gus = null;
  for (const e of ends) {
    e.n = ST.min_nails;
    // the foot of a heel post bears on the bottom chord over the wall plate (contact, checked below): nails to hold it
    if (!e.contact) for (const { c, N } of res) {
      const F = (e.webs ? Math.max(webSum(g, e, N), ...e.webs.map((k) => Math.abs(N[k]))) : Math.abs(N[e.k])) / 1000;
      e.n = Math.max(e.n, Math.ceil(F / (2 * Rd(c.dur)) - 1e-9));
      const u = (F * 1000) / (2 * ST.gusset_t * sec(e.k)) / fGT(c.dur);
      if (!gus || u > gus.u) gus = { check: `gusset across a member end (${c.name})`, ref: 'EN 1995-1-1 6.1.2, plywood', value: u, limit: 1, u, unit: '' };
    }
    const rows = Math.floor((sec(e.k) - 2 * ST.edge) / ST.a2) + 1, cols = Math.ceil(e.n / (e.both ? 2 : 1) / rows);
    e.leg = ST.end + (cols - 1) * ST.a1 + ST.edge;
  }
  checks.push(gus);
  // a raised heel: the bottom chord under the foot of the post in compression perpendicular to the grain (it lies on
  // the wall plate: continuous support; the post at the end of the chord, 30 mm extra on the inner side only); the
  // nails of both ends of a post and of a heel diagonal fit on it between the faces of the chords
  if (heel) {
    let c90 = null;
    for (const { c, N } of res) {
      const sig = Math.max(0, -N[13], -N[14]) / (45 * (hb + T.bearing_extra_mm)), f = (T.k_c_90.continuous.solid * T.kmod[sc][c.dur] * mb.f_c_90_k) / mb.gamma_M;
      if (!c90 || sig / f > c90.u) c90 = { check: `heel post: bearing on the bottom chord (${c.name})`, ref: 'EN 1995-1-1 6.1.5', value: sig, limit: f, u: sig / f, unit: 'MPa' };
    }
    checks.push(c90);
  }
  if (heel) for (const k of [13, 15]) {
    const legs = ends.filter((x) => x.k === k).reduce((a, x) => a + x.leg - ST.edge, 0), clear = clearLength(g, k, R, ht, hb);
    checks.push({ check: `heel ${K[k]}: the nails of both ends fit on it`, ref: 'EN 1995-1-1 8.3.1.3, table 8.2', value: legs, limit: clear, u: legs / clear, unit: 'mm' });
  }
  const longest = Math.max(...ends.map((e) => e.leg));
  checks.push({ check: 'gusset: the nails fit (longest leg along a member)', ref: 'EN 1995-1-1 8.3.1.3, table 8.2', value: longest, limit: ST.max_gusset_mm, u: longest / ST.max_gusset_mm, unit: 'mm' });
  // deflection of the bottom chord: final, with creep and the slip of the nails (Kser per nail and shear plane)
  const kser = (ST.rho_mean ** 1.5 * ST.nail_d ** 0.8) / 30, kdef = T.kdef[sc], psi2 = loads.snow.psi2;
  const slipOf = (f) => (k) => ends.filter((e) => e.k === k && !e.webs).reduce((s, e) => s + f / (2 * e.n * kser), 0);
  const dz = (w, fE, fK) => Math.max(...g.botAt.map(([i]) => -solve(w, fE, slipOf(fK)).u[i][1]));
  const wFin = dz({ L: GT, R: GT, B: GB, F: GL }, 1 + kdef, 1 + 2 * kdef) + dz({ L: QT, R: QT, B: 0 }, 1 + psi2 * kdef, 1 + 2 * psi2 * kdef)
    + (QL ? dz({ L: 0, R: 0, B: 0, F: QL }, 1 + IL.psi2 * kdef, 1 + 2 * IL.psi2 * kdef) : 0), wMax = D / ST.deflection;
  checks.push({ check: 'final deflection of the bottom chord, with the slip of the nails', ref: 'EN 1995-1-1 2.2.3, 7.1', value: wFin, limit: wMax, u: wFin / wMax, unit: 'mm' });
  const forces = g.members.map((_, k) => Math.max(...res.map((r) => Math.abs(r.N[k]))) / 1000);
  // the longest pieces to cut: a top chord (to the splice or the ridge), a bottom chord piece, a web between the nodes
  const pieces = [
    { name: 'Truss top chord', section: `45x${ht}`, length: topSplice ? Math.max((g.nodes[g.topCut[0]][0] + ov) / R.ca, (D / 2 - g.nodes[g.topCut[g.topCut.length / 2 - 1]][0]) / R.ca + ht * R.tan) : (D / 2 + ov) / R.ca + ht * R.tan },
    { name: 'Truss bottom chord', section: `45x${hb}`, length: botSplice ? g.nodes[g.botCut[0]][0] : D },
    { name: 'Truss web', section: `45x${hw}`, length: Math.max(...g.botAt.flatMap(([, , ws]) => ws.map((k) => Lm[k]))) },
  ];
  return { D, ht, hb, hw, g, braced, heel: heel?.e ?? 0, ends, checks, midR: midR?.R ?? null, topSplice, botSplice, forces, pieces, nails: ends.reduce((s, e) => s + 2 * e.n, 0) };
}

/**
 * The bottom chord on the interior support: the reaction from the equilibrium of its node (loads and member forces, the
 * largest over the cases), its bearing across the grain on the top plate of the wall (EN 1995-1-1 6.1.5, a discrete
 * support with 30 mm on each side). @returns {{ R: number, check: any }} R in kN (design)
 */
function supportCheck(h, g, res, nodeLoads, Lm, t, m) {
  const S = h.rules.structure, T = S.timber, n = g.support, sc = h.loads.serviceClass;
  let best = null;
  for (const { c, N } of res) {
    let Rz = -nodeLoads(c).filter(([k]) => k === n).reduce((x, [, , fz]) => x + fz, 0);
    g.members.forEach((mm, k) => { if (mm.i === n || mm.j === n) Rz -= (N[k] * (g.nodes[mm.i === n ? mm.j : mm.i][1] - g.nodes[n][1])) / Lm[k]; });
    const sig = Rz / (45 * (t + 2 * T.bearing_extra_mm)), f = (T.k_c_90.discrete.solid * T.kmod[sc][c.dur] * m.f_c_90_k) / m.gamma_M;
    if (!best || sig / f > best.check.u) best = { R: Rz / 1000, check: { check: `bearing of the bottom chord on the interior support (${c.name})`, ref: 'EN 1995-1-1 6.1.5', value: sig, limit: f, u: sig / f, unit: 'MPa' } };
  }
  return best;
}

/**
 * The top chord in shear beside a panel point (a continuous beam: 5/8 of a panel; at the heel the cantilever of the eaves),
 * and the truss on the top plate of the wall: the grain of both across the force.
 */
function chordShear(h, { cases, D, ov, ht, lp }) {
  const S = h.rules.structure, T = S.timber, m = T[clsOf(h, ht)], sc = h.loads.serviceClass, t = refOf(h.walls.find((w) => w.exterior)).t, rows = [[], []];
  for (const c of cases) {
    const k = T.kmod[sc][c.dur] / m.gamma_M, q = Math.max(c.L, c.R), V = Math.max(0.625 * q * lp, q * ov), tau = (1.5 * V) / (T.k_cr * 45 * ht), N = q * (D / 2 + ov) + (c.B * D + c.F) / 2, s = N / (45 * (t + T.bearing_extra_mm)), f = T.k_c_90.discrete.solid * k * m.f_c_90_k;
    rows[0].push({ check: `top chord: shear (${c.name})`, ref: 'EN 1995-1-1 6.1.7', value: tau, limit: k * m.f_v_k, u: tau / (k * m.f_v_k) });
    rows[1].push({ check: `bearing of the truss on the top plate (${c.name})`, ref: 'EN 1995-1-1 6.1.5', value: s, limit: f, u: s / f });
  }
  return rows.map((r) => r.reduce((a, x) => (x.u > a.u ? x : a)));
}

/** The force (N) the gusset brings into a chord running through at e.node: the vector sum of the forces of its webs. */
function webSum(g, e, N) {
  const [x0, z0] = g.nodes[e.node], sum = e.webs.reduce((t, k) => {
    const { i, j } = g.members[k], [x, z] = g.nodes[i === e.node ? j : i], L = Math.hypot(x - x0, z - z0);
    return [t[0] + (N[k] * (x - x0)) / L, t[1] + (N[k] * (z - z0)) / L];
  }, [0, 0]);
  return Math.hypot(...sum);
}

/**
 * The member ends under a gusset: { node, k (member), dir (+1 from node i to j, −1 back), webs (a chord running
 * through: the webs whose forces it takes), both (legs both ways along a chord running through) }.
 */
function joints(g, topSplice, botSplice) {
  const out = /** @type {any[]} */ ([]), end = (node, k, webs) => out.push({ node, k, webs, dir: g.members[k].i === node ? 1 : -1 });
  g.heelEnds.forEach(([node, k]) => end(node, k));
  g.ridgeEnds.forEach((k) => end(g.ridge, k));
  for (const [node, kk, ws] of g.topAt) {                           // panel points of the top chord
    ws.forEach((w) => end(node, w));
    if (topSplice && g.topCut.includes(node)) kk.forEach((k) => end(node, k));
    else out.push({ node, k: kk[1], webs: ws, both: true, dir: g.members[kk[1]].i === node ? 1 : -1 });
  }
  for (const [node, kk, ws] of g.botAt) {                           // of the bottom chord
    ws.forEach((w) => end(node, w));
    if (botSplice && g.botCut.includes(node)) kk.forEach((k) => end(node, k));
    else out.push({ node, k: kk[1], webs: ws, both: true, dir: g.members[kk[1]].i === node ? 1 : -1 });
  }
  return out;
}

/** The member ends under the gussets of a truss with a raised heel (finkGeometry): as joints(), the heel nodes added. */
function heelJoints(g, topSplice, botSplice) {
  const out = [], end = (node, k, webs) => out.push({ node, k, webs, dir: g.members[k].i === node ? 1 : -1 });
  const through = (node, k, webs) => out.push({ node, k, webs, both: true, dir: g.members[k].i === node ? 1 : -1 });
  for (const [b, t, f, bc, post, tc, dg, bc2, w] of [[0, 7, 9, 11, 13, 0, 15, 4, 17], [4, 8, 10, 12, 14, 3, 16, 6, 18]]) {
    end(b, bc); end(b, post); out.at(-1).contact = true;            // foot of the post: bears on the bottom chord
    end(t, tc); end(t, post); end(t, dg);                           // top of the post under the top chord
    end(f, dg); end(f, w); through(f, bc2, [dg, w]);                // foot of the diagonal on the bottom chord
  }
  end(2, 1); end(2, 2); end(2, 8); end(2, 9);                       // ridge (the king post below)
  for (const [node, kk, ws] of /** @type {[number, number[], number[]][]} */ ([[1, [0, 1], [7, 17]], [3, [3, 2], [10, 18]]])) {   // quarter points
    ws.forEach((w) => end(node, w));
    if (topSplice) kk.forEach((k) => end(node, k)); else through(node, kk[1], ws);
  }
  for (const [node, kk, ws] of /** @type {[number, number[], number[]][]} */ (g.botAt)) {   // third points (and the king post's foot)
    ws.forEach((w) => end(node, w));
    if (botSplice && g.botCut.includes(node)) kk.forEach((k) => end(node, k)); else through(node, kk[1], ws);
  }
  if (g.king != null) end(2, g.king);
  return out;
}

/** Node loads with a raised heel: the top chord as before (the heel node is the top of the post), the ceiling by tributary length. */
function heelLoads(g, D, ov, { L, R, B }) {
  return [[7, 0, -L * (ov + D / 8)], [1, 0, -L * D / 4], [2, 0, -(L + R) * D / 8], [3, 0, -R * D / 4], [8, 0, -R * (ov + D / 8)], ...ceilingLoads(g, D, B, [0, 9], [10, 4])];
}

/**
 * The ceiling on the nodes of the bottom chord (N, B per mm of plan): each node half the panels beside it, the end nodes
 * to the outside of the framing. @param {number[]} [left] @param {number[]} [right] the nodes at the heels
 */
function ceilingLoads(g, D, B, left = null, right = null) {
  // the ordinary heel: the heel nodes taken at the outside of the framing
  const bot = [...(left ?? [g.heels[0]]), ...g.botAt.map(([n]) => n).sort((p, q) => g.nodes[p][0] - g.nodes[q][0]), ...(right ?? [g.heels[1]])].map((n) => [n, g.nodes[n][0]]);
  if (!left) { bot[0][1] = 0; bot[bot.length - 1][1] = D; }
  const mid = (i) => (i < 0 ? 0 : i >= bot.length - 1 ? D : (bot[i][1] + bot[i + 1][1]) / 2);
  return bot.map(([n], i) => [n, 0, -B * (mid(i) - mid(i - 1))]);
}

/** The length of member k of a raised heel between the faces of the chords it meets (a post: plumb; a diagonal). */
function clearLength(g, k, R, ht, hb) {
  const { i, j } = g.members[k], [x0, z0] = g.nodes[i], [x1, z1] = g.nodes[j], L = Math.hypot(x1 - x0, z1 - z0);
  const b = Math.abs(Math.atan2(z1 - z0, x1 - x0)), a = Math.atan(R.tan);   // angle to the bottom chord, the pitch
  return L - hb / 2 / Math.sin(b) - ht / 2 / Math.abs(Math.sin(b + a));
}

/** The site-built trusses of one strip: chords, webs (studs in a gable truss), gussets, nails, anchors. */
export function siteTrusses(h, R, geo) {
  const { b, H, rules } = h, ST = rules.structure.site_truss, { s, zU, cm } = geo, d = R.site.get(s.id), A = R.A;
  const { ht, hb, hw } = d, c0 = s.c0, c1 = s.c1, D = c1 - c0, tg = ST.gusset_t, STRUCT = { groups: ['structural'] };
  const { xs } = trussPositions(h, R, s), sp = trussSpacing(rules.framing.roof, R.roof);
  const zTop = (c) => zU(c) + ht / R.ca, mir = (c, side) => (side ? c0 + c1 - c : c);
  const exposed = [0, 1].map((e) => geo.exposed[e]);
  let ply = 0, nails = 0;
  // one ordinary truss is recorded for the truss drawing (K sheet): members, gussets and nails in its plane
  const recAt = Math.max(0, xs.findIndex((_, i) => !((i === 0 && exposed[0]) || (i === xs.length - 1 && exposed[1]))));
  const rel = (pts) => pts.map(([c, z]) => [c - c0, z - H]);
  const e = d.heel, rec = { strip: s.id + 1, D, ht, hb, hw, heel: e, ov: R.ov, pitch: R.pitch, spacing: sp, count: xs.length, topSplice: d.topSplice, botSplice: d.botSplice, members: [], gussets: [], type: d.g.type, panels: { top: d.g.topAt.map(([n]) => d.g.nodes[n][0]), bottom: d.g.botAt.map(([n]) => d.g.nodes[n][0]).sort((p, q) => p - q) }, nodes: d.g.nodes, braces: xs.length > 5 ? [...d.braced.keys()].map((k) => { const { i, j } = d.g.members[k], P = d.g.nodes[i], Q = d.g.nodes[j]; return [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2]; }) : [], forces: d.forces, gusset: tg, ...(s.mid != null ? { support: s.mid - c0, supportR: Math.round((d.midR ?? 0) * 10) / 10, king: d.g.king != null } : {}) };
  let recording = false;
  const record = (d, pts) => { if (recording) rec.members.push({ name: d.name, role: d.role, section: d.section, cls: h.b.cat.calcClass(d.section), poly: rel(pts), length: Math.round(d.length) }); return d; };
  const part = ([name, role], section, a, pts, dir, note, el) => record(A.part(name, section, pts.map(([c, z]) => [a, c, z]), [1, 0, 0], [0, dir[0], dir[1]], { ...STRUCT, role, origin: 'rule:roof.siteTruss', element: el, note }), pts);
  // the region of the truss: above the underside of the bottom chord, under the top of the top chords, inside the walls
  const env = (poly) => [[[0, -1], -H], [[-R.tan, 1], H + R.lift - c0 * R.tan + ht / R.ca], [[R.tan, 1], H + R.lift + c1 * R.tan + ht / R.ca], [[-1, 0], -c0], [[1, 0], c1]].reduce((q, [n, k]) => clip(q, n, k), poly);
  // where a web meets a chord: from the top of the bottom chord at the third point to the underside of the top chord
  const topCuts = d.g.topCut.slice(0, d.g.topCut.length / 2).map((n) => c0 + d.g.nodes[n][0]), N = (n) => [c0 + d.g.nodes[n][0], H + d.g.nodes[n][1]];
  const webs = d.g.webs;                    // [from, to, the far node of the other web, side, the foot of the other web at its head]
  // a raised heel: the diagonal and the web of the end panel from the foot of the diagonal; at the quarter point the
  // web of the end panel and the first web of the W meet, cut to each other on their bisector (to: the other web's foot)
  const heelWebs = e > 0 ? [[9, 7, 1, 0, 'Truss heel diagonal', ROLE.trussHeelDiagonal, 'hd'], [9, 1, 7, 0, 'Truss web', ROLE.trussWeb, 'we', 5], [10, 8, 3, 1, 'Truss heel diagonal', ROLE.trussHeelDiagonal, 'hd'], [10, 3, 8, 1, 'Truss web', ROLE.trussWeb, 'we', 6]] : [];
  const atQ = { '5-1': 9, '6-3': 10 };
  xs.forEach((a, i) => {
    recording = i === recAt;
    const gable = (i === 0 && exposed[0]) || (i === xs.length - 1 && exposed[1]);
    const inner = i === 0 ? 1 : i === xs.length - 1 ? 0 : null, el = (x) => `roof/${s.id}/siteTruss/${Math.round(a)}/${x}`;
    // bottom chord: bevelled under the top chords at the heels; spliced at the third points when it is too long
    const cuts = d.botSplice ? [c0, ...d.g.botCut.map((n) => c0 + d.g.nodes[n][0]), c1] : [c0, c1];
    cuts.slice(1).forEach((x1, j) => {
      const x0 = cuts[j], l = x0 === c0 && !e ? hb / R.tan : 0, r = x1 === c1 && !e ? hb / R.tan : 0;
      part(['Truss bottom chord', ROLE.trussBottomChord], `45x${hb}`, a, [[x0, H], [x1, H], [x1 - r, H + hb], [x0 + l, H + hb]], [1, 0], e ? 'square end under the heel post' : 'bevelled under the top chord at the heel', el(`bc${j}`));
    });
    // top chords: from the eaves to the ridge (plumb cuts), spliced square at the quarter point when too long
    for (const side of [0, 1]) {
      const ce = mir(c0 - R.ov, side), sa = Math.sin(rad(R.pitch)), sd = side ? -1 : 1;
      const at = (c) => { const qc = mir(c, side), zc = zU(qc) + ht / (2 * R.ca); return [[qc + sd * sa * ht / 2, zc - R.ca * ht / 2], [qc - sd * sa * ht / 2, zc + R.ca * ht / 2]]; };
      const edges = [[[ce, zU(ce)], [ce, zTop(ce)]], ...(d.topSplice ? topCuts.map(at) : []), [[cm, zU(cm)], [cm, zTop(cm)]]];
      const pieces = edges.slice(1).map((q, j) => [edges[j][0], q[0], q[1], edges[j][1]]);
      pieces.forEach((pts, j) => part(['Truss top chord', ROLE.trussTopChord], `45x${ht}`, a, pts, [sd * R.ca, sa], j === pieces.length - 1 ? 'plumb cut at the ridge' : j ? 'square at both splices' : 'plumb cut at the eaves, square at the splice', el(`tc${side}${j}`)));
    }
    // raised heel: a post (klack) at each end on the bottom chord, its outside flush with the framing, the top cut
    // along the underside of the top chord
    if (e > 0) for (const side of [0, 1]) {
      const x0 = mir(c0, side), x1 = mir(c0 + hb, side);
      part(['Truss heel post', ROLE.trussHeelPost], `45x${hb}`, a, [[x0, H + hb], [x1, H + hb], [x1, zU(x1)], [x0, zU(x0)]], [0, 1], 'on the bottom chord at the heel, top cut along the top chord', el(`hp${side}`));
    }
    if (gable) gableStuds(h, R, geo, a, ht, hb, el);
    else {
      for (const [p, q, o, side, meets, king] of webs) {
        const other = e > 0 ? atQ[`${p}-${q}`] : meets, clips = other ? [bisector(N(q), N(p), N(other))] : [];
        if (d.g.king != null && !king && q === d.g.ridge) clips.push(beside(N(d.g.support), N(d.g.ridge), side, hw));
        const w = webPart(h, R, geo, a, hw, N(p), N(q), N(o), side, el, king ? { king, tag: 'king', name: 'Truss king post', note: 'over the interior support, from the bottom chord to the ridge; cut to both top chords' } : { clips, tag: d.g.type === 'WW' ? `w${p}-${q}` : undefined }); record(w.part, w.poly);
      }
      for (const [p, q, o, side, name, role, tag, other] of heelWebs) {
        const post = side ? [[1, 0], c1 - hb] : [[-1, 0], -(c0 + hb)];
        const clips = [post, ...(other ? [bisector(N(q), N(p), N(other))] : [])];
        const w = webPart(h, R, geo, a, hw, N(p), N(q), N(o), side, el, { clips, name, role, tag: `${tag}${side}`, note: role === ROLE.trussWeb ? undefined : 'from the top of the heel post to the bottom chord; cut to the post, the top chord and the web' });
        record(w.part, w.poly);
      }
    }
    // gussets: on both faces (a gable truss on its inside face only); nails as many on each face
    const faces = gable ? [inner] : [0, 1], K = d.g.kinds;
    // one gusset per joint; at a raised heel one plate over the post, the end of the diagonal and the chords
    for (const group of e > 0 ? [[0, 7, 9], [1], [2], [3], [4, 8, 10], [5], [6], ...(d.g.king != null ? [[d.g.support]] : [])] : d.g.nodes.map((_, n) => [n])) {
      const node = group[0], legs = d.ends.filter((x) => group.includes(x.node) && (!gable || (['top', 'bottom', 'post'].includes(K[x.k]) && !x.webs)));
      if (!legs.length) continue;
      const pts = [], marks = [];
      for (const e of legs) for (const sgn of e.both ? [1, -1] : [1]) {
        const leg = legGeometry(h, R, geo, d, e, sgn);
        pts.push(...leg.rect);
        marks.push({ at: rel([leg.mid])[0], n: gable ? ST.min_nails : Math.ceil(e.n / (e.both ? 2 : 1)) });
        for (const f of faces) {
          const n = gable ? ST.min_nails : Math.ceil(e.n / (e.both ? 2 : 1));
          b.nail({ pos: A.p(a + (f ? 45 : 0), leg.mid[0], leg.mid[1]), dir: A.d(f ? -1 : 1, 0, 0), type: ST.nail, count: n, label: 'truss gusset (kamspik, staggered from the two faces, + glue)' });
          nails += n;
        }
      }
      const poly = env(hull(pts));
      if (poly.length < 3) continue;
      if (recording) rec.gussets.push({ node, poly: rel(poly), nails: marks });
      for (const f of faces) b.shape({ name: 'Truss gusset (plywood)', role: ROLE.gusset, poly: poly.map(([c, z]) => A.p(f ? a + 45 : a - tg, c, z)), n: R.F.along, axis: A.d(0, 1, 0), t: tg, colour: '#d9b87a', layer: 'framing', kg: (polygonArea(poly) / 1e6) * tg * 0.46 });
      ply += (polygonArea(poly) / 1e6) * faces.length;
    }
    for (const c of [c0 + 60, c1 - 60]) b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, c, H + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'truss anchor', note: 'each truss to the top plate, both bearings' });
    if (s.mid != null && !gable) b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, s.mid, H + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'truss anchor', note: 'each truss to the top plate of the interior support (mellanstöd)' });
  });
  if (e > 0) heelCladding(h, R, geo, e, xs.length);
  if (d.braced.size) webBraces(h, R, geo, d, xs);
  b.quantity(ST.plywood, ply, `truss gussets, roof strip ${s.id + 1}`);
  b.item('wood_glue_pu', Math.max(1, Math.ceil(ply / 4)), 'glue on every gusset (the nails carry the joint)');
  b.infoLine(`Site-built trusses, roof strip ${s.id + 1}`, `${xs.length} ${d.g.type === 'WW' ? 'double W' : 'W'} trusses${exposed.some(Boolean) ? ' (gable trusses with studs at the exposed gables)' : ''}, span ${Math.round(D)} mm, pitch ${R.pitch}°, c/c ${sp}: chords 45 × ${ht} ${clsOf(h, ht, hb)}${d.topSplice ? ` (top chord spliced ${d.g.topPlace})` : ''}${d.botSplice ? ` (bottom chord spliced ${d.g.botPlace})` : ''}, webs 45 × ${hw} ${clsOf(h, hw)}, plywood gussets ${tg} mm on both faces, ${nails} ring-shank nails 2.8 × 50 in all, glued${s.mid != null ? `; on an interior support (mellanstöd), wall ${s.midWall}, ${Math.round(s.mid - c0)} mm from the eaves (${d.g.king != null ? 'a king post over it up to the ridge' : 'a node of the bottom chord over it'}; ${(d.midR ?? 0).toFixed(1)} kN per truss, design)` : ''}`);
  R.siteNails = (R.siteNails ?? 0) + nails;
  (R.siteDrawings ??= []).push({ ...rec, nailsPerTruss: rec.gussets.reduce((t, g) => t + g.nails.reduce((u, x) => u + x.n, 0), 0) * 2 });
}

/**
 * The braces of the webs in compression (*knäckningsstöd*): a board along the house on the edge of the web, at its middle, over every
 * truss (joints over a truss), and at each end a diagonal from it down to the foot of the web two bays on, which holds the
 * board. Each web pushes with N / 50 (EN 1995-1-1 9.2.5.2).
 */
function webBraces(h, R, geo, d, xs) {
  const { b, H, rules } = h, { s } = geo, A = R.A, sec = rules.structure.site_truss.web_brace, [t, w] = sec.split('x').map(Number), max = b.cat.maxLengthOf('structural', sec);
  const inner = xs.slice(1, -1), centre = (a) => a + 22.5;
  if (inner.length < 4) { b.message('error', `Site-built trusses, roof strip ${s.id + 1}: too few trusses to brace the compression webs with diagonals; factory trusses, or a load-bearing wall under the ridge.`, 'roof.siteTruss'); return; }
  let force = 0;
  for (const k of d.braced.keys()) {
    const m = d.g.members[k], P = d.g.nodes[m.i], Q = d.g.nodes[m.j], L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), u = [(Q[0] - P[0]) / L, (Q[1] - P[1]) / L];
    // the edge of the web that looks to the middle of the house: away from the web beside it at the same foot
    const n = [-u[1], u[0]].map((v) => v * (d.g.webs.some(([p, q, o]) => p === m.i && q === m.j && (d.g.nodes[o][0] - Q[0]) * -u[1] > 0) ? -1 : 1));
    const at = (x, off) => [s.c0 + P[0] + u[0] * x + n[0] * (d.hw / 2 + off), H + P[1] + u[1] * x + n[1] * (d.hw / 2 + off)], el = (x) => `roof/${s.id}/webBrace/${k}/${x}`;
    const line = (x0, x1, a00, a11, name, tag, over = 0) => {          // a board flat on the edges of the webs, from (a00, x0) to (a11, x1), over: past both
      const dl = Math.hypot(a11 - a00, x1 - x0), dir = [(a11 - a00) / dl, (x1 - x0) / dl], a0 = a00 - dir[0] * over, a1 = a11 + dir[0] * over; x0 -= dir[1] * over; x1 += dir[1] * over;
      const q = [-dir[1] * w / 2, dir[0] * w / 2];
      const poly = [[a0 + q[0], x0 + q[1]], [a1 + q[0], x1 + q[1]], [a1 - q[0], x1 - q[1]], [a0 - q[0], x0 - q[1]]].map(([a, x]) => [a, ...at(x, 0)]);
      A.part(name, sec, poly, [0, n[0], n[1]], [dir[0], u[0] * dir[1], u[1] * dir[1]], { groups: ['structural'], role: ROLE.trussWebBrace, origin: 'rule:roof.siteTruss', element: el(tag), note: 'flat on the edge of the webs, holds them against buckling' });
    };
    const screw = (a, x, count, label) => { for (let i = 0; i < count; i++) { const [c, z] = at(x + (i - (count - 1) / 2) * 45, t); A.screw([a, c, z], [0, -n[0], -n[1]], { through: t, receive: d.hw, penetration: 55, type: 'structural_screw_6', label }); } };
    const joints = [inner[0]];
    for (let i = 1; i < inner.length; i++) if (inner[i] + 45 - joints.at(-1) > max || i === inner.length - 1) joints.push(i === inner.length - 1 && inner[i] + 45 - joints.at(-1) <= max ? inner[i] : inner[i - 1]);
    if (joints.at(-1) !== inner.at(-1)) joints.push(inner.at(-1));
    joints.slice(1).forEach((a1, i) => line(L / 2, L / 2, i ? centre(joints[i]) : joints[i], a1 === inner.at(-1) ? a1 + 45 : centre(a1), 'Web brace', `b${i}`));
    for (const a of inner) screw(centre(a), L / 2, 2, 'web brace – truss web');
    for (const [e, a, a2] of [[0, inner[0], inner[2]], [1, inner.at(-1), inner.at(-3)]]) {
      const lo = Math.max(...d.ends.filter((q) => q.k === k && q.node === m.i).map((q) => q.leg)) + d.hb + 40, hi = L / 2 - w - 50;
      if (hi - lo < 200) continue;
      line(hi, lo, centre(a), centre(a2), 'Web brace, diagonal', `d${e}`, 45);
      for (const [i, y] of [[0, hi], [1, (hi + lo) / 2], [2, lo]]) screw(centre(a) + ((centre(a2) - centre(a)) * i) / 2, y, 2, 'diagonal of the web brace – truss web');
    }
    force = Math.max(force, (d.braced.get(k) / 50) * inner.length / 2);
  }
  b.message('info', `Site-built trusses, roof strip ${s.id + 1}: the compression webs are held at their middle by a brace ${sec.replace('x', ' × ')} along the house, ${d.braced.size} rows, with a diagonal at each end; a row collects at most ${force.toFixed(1)} kN per end (N / 50 per web, EN 1995-1-1 9.2.5.2). The engineer takes it on into the roof boarding or the ceiling.`, 'roof.siteTruss');
}

/**
 * The raised heel along the eaves: the wall's wind barrier, cavity battens and cladding go on up over the heel posts
 * to the underside of the top chords (the gap above them stays open for the ventilation of the attic, behind a wind
 * deflector – *vindavledare* – on the inside); per eaves side of the strip.
 */
export function heelCladding(h, R, geo, e, n) {
  const { b, H } = h, { s } = geo;
  const m2 = carryUp(h, R, s, { name: 'Heel cladding (raised heel)', z0: H, z1: H + e, note: `over the raised heel along the eaves, roof strip ${s.id + 1}` });
  b.infoLine(`Raised heel, roof strip ${s.id + 1}`, `${n} trusses with a heel post and a heel diagonal at each end; the underside of the top chord ${e} mm above the top plate at the outside of the framing; wind barrier and cladding of the walls carried up over the posts (${m2.toFixed(1)} m²)`);
}

/** A leg of a gusset along a member end: the rectangle it covers (2D, c/z of the strip) and its middle. */
function legGeometry(h, R, geo, d, e, sgn) {
  const { H } = h, { s } = geo, g = d.g, k = e.k, m = g.members[k];
  const P = (n) => [s.c0 + g.nodes[n][0], H + g.nodes[n][1]];
  const from = P(e.node), to = P(e.node === m.i ? m.j : m.i), L = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const K = g.kinds[k], u = [((to[0] - from[0]) / L) * sgn, ((to[1] - from[1]) / L) * sgn], p = [-u[1], u[0]], hh = (K === 'top' ? d.ht : K === 'bottom' || K === 'post' ? d.hb : d.hw) / 2;
  const onBottom = from[1] < H + d.hb;
  // a web starts at the face of the chord; the bottom chord at a heel where the bevel under the top chord ends
  let start = from;
  if (K !== 'top' && K !== 'bottom') {
    // from the centre line of the chord to its face: below every top chord the node is in (both at the ridge)
    const sa = Math.sin(rad(R.pitch)), cm = (s.c0 + s.c1) / 2;
    const nrm = onBottom ? [[0, 1]] : [...(from[0] <= cm + 1 ? [[-sa, R.ca]] : []), ...(from[0] >= cm - 1 ? [[sa, R.ca]] : [])];
    const half = onBottom ? d.hb / 2 : d.ht / 2;
    const t = Math.max(0, ...nrm.map((n) => { const rate = -(u[0] * n[0] + u[1] * n[1]); return rate > 1e-6 ? half / rate : 0; }));
    start = [from[0] + u[0] * t, from[1] + u[1] * t];
  } else if (!d.heel && K === 'bottom' && g.heels.includes(e.node)) start = [e.node === g.heels[0] ? s.c0 + d.hb / R.tan : s.c1 - d.hb / R.tan, from[1]];
  const len = e.leg, end = [start[0] + u[0] * len, start[1] + u[1] * len];
  const rect = [[start[0] + p[0] * hh, start[1] + p[1] * hh], [start[0] - p[0] * hh, start[1] - p[1] * hh], [end[0] + p[0] * hh, end[1] + p[1] * hh], [end[0] - p[0] * hh, end[1] - p[1] * hh]];
  return { rect, mid: [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2] };
}

/**
 * A web on its system line from node P (a third point of the bottom chord) to node Q (a quarter point or the ridge),
 * cut to the faces of the chords, to the other web of P along the bisector of their directions and, at the ridge, to
 * the plumb line. o: the far node of the other web of P.
 */
function webPart(h, R, geo, a, hw, P, Q, o, side, el, { clips = [], name = 'Truss web', role = ROLE.trussWeb, tag, note = 'on the system lines; cut to the faces of the chords', king = false } = /** @type {any} */ ({})) {
  const { H } = h, { s, zU, cm } = geo, A = R.A, hb = R.site.get(s.id).hb;
  const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), u = [(Q[0] - P[0]) / L, (Q[1] - P[1]) / L], p = [-u[1] * hw / 2, u[0] * hw / 2];
  const ext = 400;   // the bar runs past both nodes and is cut back to the faces
  let poly = [[P[0] - u[0] * ext + p[0], P[1] - u[1] * ext + p[1]], [Q[0] + u[0] * ext + p[0], Q[1] + u[1] * ext + p[1]], [Q[0] + u[0] * ext - p[0], Q[1] + u[1] * ext - p[1]], [P[0] - u[0] * ext - p[0], P[1] - u[1] * ext - p[1]]];
  poly = clip(poly, [0, -1], -(H + hb));                                         // on the bottom chord
  poly = clip(poly, [-R.tan, 1], zU(s.c0) - s.c0 * R.tan);                       // under the left top chord
  poly = clip(poly, [R.tan, 1], zU(s.c1) + s.c1 * R.tan);                        // under the right top chord
  const lo = Math.hypot(o[0] - P[0], o[1] - P[1]), bis = [u[0] - (o[0] - P[0]) / lo, u[1] - (o[1] - P[1]) / lo];
  poly = clip(poly, [-bis[0], -bis[1]], -(bis[0] * P[0] + bis[1] * P[1]));
  const toRidge = Math.abs(Q[0] - cm) < 1;
  if (toRidge && !king) poly = clip(poly, [side ? -1 : 1, 0], side ? -cm : cm);          // the two webs at the ridge meet on the plumb line
  for (const [n, k] of clips) poly = clip(poly, n, k);
  const part = A.part(name, `45x${hw}`, poly.map(([c, z]) => [a, c, z]), [1, 0, 0], [0, u[0], u[1]], { groups: ['structural'], role, origin: 'rule:roof.siteTruss', element: el(tag ?? `w${side}${toRidge ? 'r' : 'q'}`), note });
  return { part, poly };
}

/** The half-plane of the c side `side` (0 left) beside a king post from P to Q, hw wide: [n, k] for clip. */
function beside(P, Q, side, hw) {
  const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), n = [(Q[1] - P[1]) / L, -(Q[0] - P[0]) / L], k = n[0] * P[0] + n[1] * P[1];
  return side ? [[-n[0], -n[1]], -k - hw / 2] : [n, k - hw / 2];
}

/** The half-plane on the side of the member Q→P of two members that meet at Q (the other towards O): [n, k] for clip. */
function bisector(Q, P, O) {
  const l1 = Math.hypot(P[0] - Q[0], P[1] - Q[1]), l2 = Math.hypot(O[0] - Q[0], O[1] - Q[1]);
  const bis = [(P[0] - Q[0]) / l1 - (O[0] - Q[0]) / l2, (P[1] - Q[1]) / l1 - (O[1] - Q[1]) / l2];
  return [[-bis[0], -bis[1]], -(bis[0] * Q[0] + bis[1] * Q[1])];
}

/** Studs of a gable truss (it stands on the gable wall): c/c 600, toe screwed to the bottom chord, screwed through the top chord. */
function gableStuds(h, R, geo, a, ht, hb, el) {
  const { H } = h, { s, zU, cm } = geo, A = R.A;
  for (let c = s.c0 + 600; c < s.c1 - 300; c += 600) {
    if (zU(c) - H - hb < 150 || Math.abs(c - cm) < 60) continue;
    const x0 = c - 47.5, x1 = c + 47.5, poly = [[x0, H + hb], [x1, H + hb], [x1, zU(x1)], ...(x0 < cm && x1 > cm ? [[cm, zU(cm)]] : []), [x0, zU(x0)]];
    A.part('Gable truss stud', '45x95', poly.map(([cc, z]) => [a, cc, z]), [1, 0, 0], [0, 0, 1], { groups: ['structural'], role: ROLE.gableTrussStud, origin: 'rule:roof.siteTruss', element: el(`st${Math.round(c)}`), note: 'top cut sloping under the top chord; carries the gable cladding' });
    A.screw([a + 22.5, c, H + hb + 40], [0, 0, -1], { through: 40, receive: hb, penetration: 35, type: 'structural_screw_6', label: 'gable truss stud – bottom chord (toe screws)' });
    A.screw([a + 22.5, c, zU(c) + ht / R.ca], [0, 0, -1], { through: ht / R.ca, receive: 200, penetration: 60, type: 'structural_screw_8', label: 'top chord – gable truss stud (from above)' });
  }
}
