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
import { spacedPositions } from '../layout.js';
import { trussSpacing } from './roofplan.js';
import { clip, polygonArea, rad } from '../../core/geometry.js';

export const SITE = 'site_truss';
const TIMBER = '#d8b878';

/**
 * The W truss in its plane, c from the outside of the framing at the left eaves (0) to D, z from the underside of
 * the bottom chord (0). Nodes on the centre lines: 0 heel L, 1 quarter point L, 2 ridge, 3 quarter point R, 4 heel R,
 * 5 and 6 the third points of the bottom chord. Members 0–3 top chord, 4–6 bottom chord, 7–10 webs.
 */
export function finkGeometry({ D, tan, ca, ht, hb }) {
  const zt = (c) => Math.min(c, D - c) * tan + ht / (2 * ca);      // centre line of the top chord
  const zb = hb / 2, ch = (hb / 2 - ht / (2 * ca)) / tan;         // the heel: where the centre lines meet
  const nodes = [[ch, zb], [D / 4, zt(D / 4)], [D / 2, zt(D / 2)], [(3 * D) / 4, zt(D / 4)], [D - ch, zb], [D / 3, zb], [(2 * D) / 3, zb]];
  const members = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 4], [5, 1], [5, 2], [6, 2], [6, 3]].map(([i, j]) => ({ i, j }));
  return { nodes, members, ch };
}

/**
 * Size the site-built trusses of every strip (R.site: strip id → design) and report them in b.strength. Called from
 * prepareRoof before the walls are framed.
 */
export function prepareSiteTruss(h, R) {
  const { b, rules } = h, ST = rules.structure.site_truss;
  R.site = new Map();
  for (const s of h.strips) {
    const d = design(h, R, s.c1 - s.c0);
    R.site.set(s.id, d);
    // every member in one stock length (the chords spliced at the panel points); a longer web is another truss type
    const long = d.pieces.filter((x) => x.length > b.cat.maxLengthOf('structural', x.section));
    if (long.length) {
      b.message('error', `Site-built trusses, roof strip ${s.id + 1}: ${long.map((x) => `${x.name} ${Math.round(x.length)} mm`).join(', ')} – longer than the longest stock length (${b.cat.maxLengthOf('structural', long[0].section)} mm); a W truss over ${Math.round(s.c1 - s.c0)} mm needs more panels – factory trusses, or a load-bearing wall under the ridge.`, 'roof.siteTruss');
      R.ok = false;
    }
    const top = d.checks.reduce((a, c) => (c.u > a.u ? c : a));
    const name = `chords 45 × ${d.ht} C24, webs 45 × ${d.hw} C24, gussets plywood ${ST.gusset_t} both faces, span ${Math.round(s.c1 - s.c0)} mm c/c ${trussSpacing(rules.framing.roof, R.roof)}`;
    const member = `Site-built trusses, roof strip ${s.id + 1}`;
    b.strength.push({ kind: 'beam', member, section: name, ok: top.u <= 1, utilisation: top.u, governs: top.check, checks: d.checks.map((c) => ({ ...c, value: Math.round(c.value * 100) / 100, limit: Math.round(c.limit * 100) / 100 })) });
    if (top.u <= 1) b.message('info', `${member}: ${name}, utilisation ${Math.round(top.u * 100)} % (${top.check}).`, 'strength.roof');
    else b.message('error', `Strength: ${member} – no W truss with chords up to 45 × ${d.ht} and webs up to 45 × ${d.hw} passes: ${Math.round(top.u * 100)} % in ${top.check}; a load-bearing wall under the ridge, a closer spacing or factory trusses.`, 'strength.roof');
  }
  R.hT = Math.max(...[...R.site.values()].map((d) => d.ht));
  b.message('warning', 'Site-built trusses (egenbyggda takstolar): a structural engineer (konstruktör) designs or checks them before they are built – the app gives the geometry, the members, the gussets and the nails as a planning basis. Factory trusses with nail plates are usually cheaper and faster in Sweden.', 'roof.siteTruss');
}

/** The smallest chords, then webs, that pass every check. */
function design(h, R, D) {
  const ST = h.rules.structure.site_truss;
  let last = null;
  for (const ht of ST.chord_depths) for (const hw of ST.web_depths) {
    last = analyse(h, R, D, ht, ht, hw);
    if (last.checks.every((c) => c.u <= 1)) return last;
  }
  return last;
}

/** One truss: forces, member checks, nails per member end, deflection. */
export function analyse(h, R, D, ht, hb, hw) {
  const { rules, loads, b } = h, S = rules.structure, ST = S.site_truss, T = S.timber, m = T.C24, sc = loads.serviceClass;
  const sp = trussSpacing(rules.framing.roof, R.roof), ov = R.ov, g = finkGeometry({ D, tan: R.tan, ca: R.ca, ht, hb });
  const maxLen = (d) => b.cat.maxLengthOf('structural', `45x${d}`);
  // a chord longer than the stock is spliced under the gusset at a panel point
  const topSplice = (D / 2 + ov) / R.ca + ht * R.tan > maxLen(ht), botSplice = D > maxLen(hb);
  // loads per mm of plan (N/mm): the roof on the top chord, the ceiling on the bottom chord
  const GT = (loads.gRoof * sp) / 1000, QT = (loads.snow.s * sp) / 1000, GB = ((h.project.heated ? S.dead_loads.ceiling.insulated : 0) * sp) / 1000;
  const gd = S.safety.gamma_d[loads.safetyClass], C = S.combination, sd = S.snow.duration;
  const cases = [
    { name: 'full snow', dur: sd, L: gd * (C.g_610b * GT + C.q * QT), R: gd * (C.g_610b * GT + C.q * QT), B: gd * C.g_610b * GB },
    { name: 'snow on one side', dur: sd, L: gd * (C.g_610b * GT + C.q * QT), R: gd * (C.g_610b * GT + (C.q * QT) / 2), B: gd * C.g_610b * GB },
    { name: 'snow on the other side', dur: sd, L: gd * (C.g_610b * GT + (C.q * QT) / 2), R: gd * (C.g_610b * GT + C.q * QT), B: gd * C.g_610b * GB },
    { name: 'permanent', dur: 'permanent', L: gd * C.g_610a * GT, R: gd * C.g_610a * GT, B: gd * C.g_610a * GB },
  ];
  const nodeLoads = ({ L, R: Rr, B }) => [
    [0, 0, -(L * (ov + D / 8) + (B * D) / 6)], [1, 0, -L * D / 4], [2, 0, -(L + Rr) * D / 8], [3, 0, -Rr * D / 4], [4, 0, -(Rr * (ov + D / 8) + (B * D) / 6)],
    [5, 0, -B * D / 3], [6, 0, -B * D / 3],
  ];
  const sec = (k) => (k <= 3 ? ht : k <= 6 ? hb : hw), A = (k) => 45 * sec(k);
  const supports = [{ node: 0, x: true, z: true }, { node: 4, x: false, z: true }];
  const solve = (w, E = m.E_0_mean, slip = () => 0) => solveTruss({ nodes: g.nodes, members: g.members.map((mm, k) => ({ ...mm, EA: E * A(k), slip: slip(k) })), supports, loads: nodeLoads(w) });
  const res = cases.map((c) => ({ c, N: solve(c).N }));
  const Lm = g.members.map(({ i, j }) => Math.hypot(g.nodes[j][0] - g.nodes[i][0], g.nodes[j][1] - g.nodes[i][1]));
  const checks = [], worst = (list) => list.reduce((a, x) => (x.u > a.u ? x : a));
  const kh = (d) => Math.min(m.kh_max, Math.max(1, (m.kh_ref / d) ** m.kh_exp));
  // top chord panels: compression with buckling in the truss plane over the panel (out of it the boarding holds the
  // chord) + bending between the panel points, at the heel panel the cantilever of the eaves
  const top = [], bot = [], web = [];
  for (const { c, N } of res) {
    const kmod = T.kmod[sc][c.dur];
    for (const k of [0, 1, 2, 3]) {
      const w = k < 2 ? c.L : c.R, lp = D / 4, M = Math.max((w * lp * lp) / 8, k === 0 || k === 3 ? (w * (ov + g.ch) ** 2) / 2 : 0);
      const r = stud(S, { cls: 'C24', b: 45, h: ht, L: Lm[k], serviceClass: sc, combos: [{ name: c.name, N: Math.max(0, -N[k]) / 1000, q: (8 * M) / Lm[k] ** 2, duration: c.dur }] });
      top.push({ ...r.checks[0], check: `top chord: compression with buckling + bending (${c.name})`, panel: k });
    }
    for (const k of [4, 5, 6]) {
      const lb = D / 3, M = (c.B * lb * lb) / 8, ft = (kmod * kh(hb) * m.f_t_0_k) / m.gamma_M, fm = (kmod * kh(hb) * m.f_m_k) / m.gamma_M;
      const u = Math.abs(N[k]) / A(k) / ft + M / ((45 * hb * hb) / 6) / fm;
      bot.push({ check: `bottom chord: tension + bending from the ceiling (${c.name})`, ref: 'EN 1995-1-1 6.2.3 (6.17)', value: u, limit: 1, u, unit: '' });
    }
    for (const k of [7, 8, 9, 10]) {
      if (N[k] < 0) {
        const r = stud(S, { cls: 'C24', b: hw, h: 45, L: Lm[k], serviceClass: sc, combos: [{ name: c.name, N: -N[k] / 1000, q: 0, duration: c.dur }] });
        web.push({ ...r.checks[0], check: `webs: compression with buckling out of the truss plane (${c.name})` });
      } else {
        const ft = (kmod * kh(hw) * m.f_t_0_k) / m.gamma_M, u = N[k] / A(k) / ft;
        web.push({ check: `webs: tension (${c.name})`, ref: 'EN 1995-1-1 6.1.2', value: u, limit: 1, u, unit: '' });
      }
    }
  }
  checks.push(worst(top), worst(bot), worst(web));
  // nails: per member end and face, for the largest force over the cases (the design value of a nail with the kmod
  // of the case); at a chord that runs through a joint the gusset takes the forces of the webs only
  const ends = joints(g, topSplice, botSplice), Rd = (dur) => (T.kmod[sc][dur] * ST.nail_F_v_Rk) / ST.nail_gamma_M;
  const fGT = (dur) => (T.kmod[sc][dur] * ST.gusset_f_t_k) / ST.gusset_gamma_M;
  let gus = null;
  for (const e of ends) {
    e.n = ST.min_nails;
    for (const { c, N } of res) {
      const F = (e.webs ? Math.max(...e.webs.map((k) => Math.abs(N[k]))) : Math.abs(N[e.k])) / 1000;
      e.n = Math.max(e.n, Math.ceil(F / (2 * Rd(c.dur)) - 1e-9));
      const u = (F * 1000) / (2 * ST.gusset_t * sec(e.k)) / fGT(c.dur);
      if (!gus || u > gus.u) gus = { check: `gusset across a member end (${c.name})`, ref: 'EN 1995-1-1 6.1.2, plywood', value: u, limit: 1, u, unit: '' };
    }
    const rows = Math.floor((sec(e.k) - 2 * ST.edge) / ST.a2) + 1, cols = Math.ceil(e.n / (e.both ? 2 : 1) / rows);
    e.leg = ST.end + (cols - 1) * ST.a1 + ST.edge;
  }
  checks.push(gus);
  const longest = Math.max(...ends.map((e) => e.leg));
  checks.push({ check: 'gusset: the nails fit (longest leg along a member)', ref: 'EN 1995-1-1 8.3.1.3, table 8.2', value: longest, limit: ST.max_gusset_mm, u: longest / ST.max_gusset_mm, unit: 'mm' });
  // deflection of the bottom chord: final, with creep and the slip of the nails (Kser per nail and shear plane)
  const kser = (ST.rho_mean ** 1.5 * ST.nail_d ** 0.8) / 30, kdef = T.kdef[sc], psi2 = loads.snow.psi2;
  const slipOf = (f) => (k) => ends.filter((e) => e.k === k && !e.webs).reduce((s, e) => s + f / (2 * e.n * kser), 0);
  const dz = (w, fE, fK) => Math.max(...[5, 6].map((i) => -solve(w, m.E_0_mean / fE, slipOf(fK)).u[i][1]));
  const wFin = dz({ L: GT, R: GT, B: GB }, 1 + kdef, 1 + 2 * kdef) + dz({ L: QT, R: QT, B: 0 }, 1 + psi2 * kdef, 1 + 2 * psi2 * kdef), wMax = D / ST.deflection;
  checks.push({ check: 'final deflection of the bottom chord, with the slip of the nails', ref: 'EN 1995-1-1 2.2.3, 7.1', value: wFin, limit: wMax, u: wFin / wMax, unit: 'mm' });
  const forces = g.members.map((_, k) => Math.max(...res.map((r) => Math.abs(r.N[k]))) / 1000);
  // the longest pieces to cut: a top chord (to the splice or the ridge), a bottom chord piece, a web between the nodes
  const pieces = [
    { name: 'Truss top chord', section: `45x${ht}`, length: topSplice ? Math.max((D / 4 + ov) / R.ca, D / 4 / R.ca + ht * R.tan) : (D / 2 + ov) / R.ca + ht * R.tan },
    { name: 'Truss bottom chord', section: `45x${hb}`, length: botSplice ? D / 3 : D },
    { name: 'Truss web', section: `45x${hw}`, length: Math.max(...[7, 8].map((k) => Lm[k])) },
  ];
  return { D, ht, hb, hw, g, ends, checks, topSplice, botSplice, forces, pieces, nails: ends.reduce((s, e) => s + 2 * e.n, 0) };
}

/**
 * The member ends under a gusset: { node, k (member), dir (+1 from node i to j, −1 back), webs (a chord running
 * through: the webs whose forces it takes), both (legs both ways along a chord running through) }.
 */
function joints(g, topSplice, botSplice) {
  const out = [], end = (node, k, webs) => out.push({ node, k, webs, dir: g.members[k].i === node ? 1 : -1 });
  end(0, 0); end(0, 4); end(4, 3); end(4, 6);                       // heels
  end(2, 1); end(2, 2); end(2, 8); end(2, 9);                       // ridge
  for (const [node, kk, w] of [[1, [0, 1], 7], [3, [3, 2], 10]]) {   // quarter points
    end(node, w);
    if (topSplice) kk.forEach((k) => end(node, k));
    else out.push({ node, k: kk[1], webs: [w], both: true, dir: g.members[kk[1]].i === node ? 1 : -1 });
  }
  for (const [node, kk, ws] of [[5, [4, 5], [7, 8]], [6, [5, 6], [9, 10]]]) {   // third points
    ws.forEach((w) => end(node, w));
    if (botSplice) kk.forEach((k) => end(node, k));
    else out.push({ node, k: kk[1], webs: ws, both: true, dir: g.members[kk[1]].i === node ? 1 : -1 });
  }
  return out;
}

/** Convex hull of 2D points (monotone chain). */
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo.at(-2), lo.at(-1), q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up.at(-2), up.at(-1), q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}

/** The site-built trusses of one strip: chords, webs (studs in a gable truss), gussets, nails, anchors. */
export function siteTrusses(h, R, geo) {
  const { b, H, rules } = h, ST = rules.structure.site_truss, { s, zU, cm } = geo, d = R.site.get(s.id), A = R.A;
  const { ht, hb, hw } = d, c0 = s.c0, c1 = s.c1, D = c1 - c0, tg = ST.gusset_t, STRUCT = { groups: ['structural'] };
  const sp = trussSpacing(rules.framing.roof, R.roof), xs = spacedPositions(s.a0, s.a1, 45, sp);
  const zTop = (c) => zU(c) + ht / R.ca, mir = (c, side) => (side ? c0 + c1 - c : c);
  const exposed = [0, 1].map((e) => geo.exposed[e]);
  let ply = 0, nails = 0;
  // one ordinary truss is recorded for the truss drawing (K sheet): members, gussets and nails in its plane
  const recAt = Math.max(0, xs.findIndex((_, i) => !((i === 0 && exposed[0]) || (i === xs.length - 1 && exposed[1]))));
  const rel = (pts) => pts.map(([c, z]) => [c - c0, z - H]);
  const rec = { strip: s.id + 1, D, ht, hb, hw, ov: R.ov, pitch: R.pitch, spacing: sp, count: xs.length, topSplice: d.topSplice, botSplice: d.botSplice, members: [], gussets: [], nodes: d.g.nodes, forces: d.forces, gusset: tg };
  let recording = false;
  const record = (d, pts) => { if (recording) rec.members.push({ name: d.name, section: d.section, poly: rel(pts), length: Math.round(d.length) }); return d; };
  const part = (name, section, a, pts, dir, note, el) => record(A.part(name, section, pts.map(([c, z]) => [a, c, z]), [1, 0, 0], [0, dir[0], dir[1]], { ...STRUCT, origin: 'rule:roof.siteTruss', element: el, note }), pts);
  // the region of the truss: above the underside of the bottom chord, under the top of the top chords, inside the walls
  const env = (poly) => [[[0, -1], -H], [[-R.tan, 1], H - c0 * R.tan + ht / R.ca], [[R.tan, 1], H + c1 * R.tan + ht / R.ca], [[-1, 0], -c0], [[1, 0], c1]].reduce((q, [n, k]) => clip(q, n, k), poly);
  // where a web meets a chord: from the top of the bottom chord at the third point to the underside of the top chord
  const t1 = c0 + D / 3, q1 = c0 + D / 4, N = (n) => [c0 + d.g.nodes[n][0], H + d.g.nodes[n][1]];
  const webs = [[5, 1, 2], [5, 2, 1], [6, 3, 2], [6, 2, 3]];                    // [from, to, the far node of the other web]
  xs.forEach((a, i) => {
    recording = i === recAt;
    const gable = (i === 0 && exposed[0]) || (i === xs.length - 1 && exposed[1]);
    const inner = i === 0 ? 1 : i === xs.length - 1 ? 0 : null, el = (x) => `roof/${s.id}/siteTruss/${Math.round(a)}/${x}`;
    // bottom chord: bevelled under the top chords at the heels; spliced at the third points when it is too long
    const cuts = d.botSplice ? [c0, t1, c1 - D / 3, c1] : [c0, c1];
    cuts.slice(1).forEach((x1, j) => {
      const x0 = cuts[j], l = x0 === c0 ? hb / R.tan : 0, r = x1 === c1 ? hb / R.tan : 0;
      part('Truss bottom chord', `45x${hb}`, a, [[x0, H], [x1, H], [x1 - r, H + hb], [x0 + l, H + hb]], [1, 0], 'bevelled under the top chord at the heel', el(`bc${j}`));
    });
    // top chords: from the eaves to the ridge (plumb cuts), spliced square at the quarter point when too long
    for (const side of [0, 1]) {
      const ce = mir(c0 - R.ov, side), sa = Math.sin(rad(R.pitch)), sd = side ? -1 : 1;
      const qc = mir(q1, side), zc = zU(qc) + ht / (2 * R.ca), under = [qc + sd * sa * ht / 2, zc - R.ca * ht / 2], over = [qc - sd * sa * ht / 2, zc + R.ca * ht / 2];
      const pieces = d.topSplice ? [[[ce, zU(ce)], under, over, [ce, zTop(ce)]], [under, [cm, zU(cm)], [cm, zTop(cm)], over]] : [[[ce, zU(ce)], [cm, zU(cm)], [cm, zTop(cm)], [ce, zTop(ce)]]];
      pieces.forEach((pts, j) => part('Truss top chord', `45x${ht}`, a, pts, [sd * R.ca, sa], j === pieces.length - 1 ? 'plumb cut at the ridge' : 'plumb cut at the eaves, square at the splice', el(`tc${side}${j}`)));
    }
    if (gable) gableStuds(h, R, geo, a, ht, hb, el);
    else for (const [p, q, o] of webs) { const w = webPart(h, R, geo, a, hw, N(p), N(q), N(o), p === 6 ? 1 : 0, el); record(w.part, w.poly); }
    // gussets: on both faces (a gable truss on its inside face only); nails as many on each face
    const faces = gable ? [inner] : [0, 1];
    for (const node of [0, 1, 2, 3, 4, 5, 6]) {
      const legs = d.ends.filter((e) => e.node === node && (!gable || (e.k <= 6 && !e.webs)));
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
      for (const f of faces) b.shape({ name: 'Truss gusset (plywood)', poly: poly.map(([c, z]) => A.p(f ? a + 45 : a - tg, c, z)), n: R.F.along, axis: A.d(0, 1, 0), t: tg, colour: '#d9b87a', layer: 'framing', kg: (polygonArea(poly) / 1e6) * tg * 0.46 });
      ply += (polygonArea(poly) / 1e6) * faces.length;
    }
    for (const c of [c0 + 60, c1 - 60]) b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, c, H + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'truss anchor', note: 'each truss to the top plate, both bearings' });
  });
  b.quantity(ST.plywood, ply, `truss gussets, roof strip ${s.id + 1}`);
  b.item('wood_glue_pu', Math.max(1, Math.ceil(ply / 4)), 'glue on every gusset (the nails carry the joint)');
  b.infoLine(`Site-built trusses, roof strip ${s.id + 1}`, `${xs.length} W trusses${exposed.some(Boolean) ? ' (gable trusses with studs at the exposed gables)' : ''}, span ${Math.round(D)} mm, pitch ${R.pitch}°, c/c ${sp}: chords 45 × ${ht} C24${d.topSplice ? ' (top chord spliced at the quarter point)' : ''}${d.botSplice ? ' (bottom chord spliced at the third points)' : ''}, webs 45 × ${hw} C24, plywood gussets ${tg} mm on both faces, ${nails} ring-shank nails 2.8 × 50 in all, glued`);
  R.siteNails = (R.siteNails ?? 0) + nails;
  (R.siteDrawings ??= []).push({ ...rec, nailsPerTruss: rec.gussets.reduce((t, g) => t + g.nails.reduce((u, x) => u + x.n, 0), 0) * 2 });
}

/** A leg of a gusset along a member end: the rectangle it covers (2D, c/z of the strip) and its middle. */
function legGeometry(h, R, geo, d, e, sgn) {
  const { H } = h, { s } = geo, g = d.g, k = e.k, m = g.members[k];
  const P = (n) => [s.c0 + g.nodes[n][0], H + g.nodes[n][1]];
  const from = P(e.node), to = P(e.node === m.i ? m.j : m.i), L = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const u = [((to[0] - from[0]) / L) * sgn, ((to[1] - from[1]) / L) * sgn], p = [-u[1], u[0]], hh = (k <= 3 ? d.ht : k <= 6 ? d.hb : d.hw) / 2;
  // a web starts at the face of the chord; the bottom chord at a heel where the bevel under the top chord ends
  let start = from;
  if (k >= 7) {
    // from the centre line of the chord to its face: below every top chord the node is in (both at the ridge)
    const sa = Math.sin(rad(R.pitch)), cm = (s.c0 + s.c1) / 2;
    const nrm = e.node >= 5 ? [[0, 1]] : [...(from[0] <= cm + 1 ? [[-sa, R.ca]] : []), ...(from[0] >= cm - 1 ? [[sa, R.ca]] : [])];
    const half = e.node >= 5 ? d.hb / 2 : d.ht / 2;
    const t = Math.max(0, ...nrm.map((n) => { const rate = -(u[0] * n[0] + u[1] * n[1]); return rate > 1e-6 ? half / rate : 0; }));
    start = [from[0] + u[0] * t, from[1] + u[1] * t];
  } else if ((k === 4 || k === 6) && (e.node === 0 || e.node === 4)) start = [e.node === 0 ? s.c0 + d.hb / R.tan : s.c1 - d.hb / R.tan, from[1]];
  const len = e.leg, end = [start[0] + u[0] * len, start[1] + u[1] * len];
  const rect = [[start[0] + p[0] * hh, start[1] + p[1] * hh], [start[0] - p[0] * hh, start[1] - p[1] * hh], [end[0] + p[0] * hh, end[1] + p[1] * hh], [end[0] - p[0] * hh, end[1] - p[1] * hh]];
  return { rect, mid: [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2] };
}

/**
 * A web on its system line from node P (a third point of the bottom chord) to node Q (a quarter point or the ridge),
 * cut to the faces of the chords, to the other web of P along the bisector of their directions and, at the ridge, to
 * the plumb line. o: the far node of the other web of P.
 */
function webPart(h, R, geo, a, hw, P, Q, o, side, el) {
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
  if (toRidge) poly = clip(poly, [side ? -1 : 1, 0], side ? -cm : cm);          // the two webs at the ridge meet on the plumb line
  const part = A.part('Truss web', `45x${hw}`, poly.map(([c, z]) => [a, c, z]), [1, 0, 0], [0, u[0], u[1]], { groups: ['structural'], origin: 'rule:roof.siteTruss', element: el(`w${side}${toRidge ? 'r' : 'q'}`), note: 'on the system lines; cut to the faces of the chords' });
  return { part, poly };
}

/** Studs of a gable truss (it stands on the gable wall): c/c 600, toe screwed to the bottom chord, screwed through the top chord. */
function gableStuds(h, R, geo, a, ht, hb, el) {
  const { H } = h, { s, zU, cm } = geo, A = R.A;
  for (let c = s.c0 + 600; c < s.c1 - 300; c += 600) {
    if (zU(c) - H - hb < 150 || Math.abs(c - cm) < 60) continue;
    const x0 = c - 22.5, x1 = c + 22.5, poly = [[x0, H + hb], [x1, H + hb], [x1, zU(x1)], ...(x0 < cm && x1 > cm ? [[cm, zU(cm)]] : []), [x0, zU(x0)]];
    A.part('Gable truss stud', '45x95', poly.map(([cc, z]) => [a, cc, z]), [1, 0, 0], [0, 0, 1], { groups: ['structural'], origin: 'rule:roof.siteTruss', element: el(`st${Math.round(c)}`), note: 'top cut sloping under the top chord; carries the gable cladding' });
    A.screw([a + 22.5, c, H + hb + 40], [0, 0, -1], { through: 40, receive: hb, penetration: 35, type: 'structural_screw_6', label: 'gable truss stud – bottom chord (toe screws)' });
    A.screw([a + 22.5, c, zU(c) + ht / R.ca], [0, 0, -1], { through: ht / R.ca, receive: 200, penetration: 60, type: 'structural_screw_8', label: 'top chord – gable truss stud (from above)' });
  }
}
