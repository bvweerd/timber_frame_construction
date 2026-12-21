// Rafters with the floor as tie (*sparrtak med bjälklaget som dragband*) over a storey and a half: the rafter foot
// sits on the end of the floor joist of the upper storey, in its plane, like the heel of a truss – the joist end cut
// along the underside of the rafter, a nail plate on each side – so the joist takes the outward thrust of the rafter
// pair as a tie and no ridge beam is needed. The rafter pairs are a three-hinged frame: thrust H = (W1 + W2) · D / 8r
// (W1, W2 the loads on the two halves, D the span, r the rise), the rafter a strut under bending (EN 1995-1-1 6.3.2),
// the joist in tension and bending (6.2.3), the nail plates at the heel and the butt joints in tension, at the ridge
// in shear under unbalanced snow (EN 1991-1-3 5.3.3: one side half the snow). The eaves walls of the upper storey
// move in as knee walls (partitions, not load-bearing) where the sloping ceiling is at the knee height; the gables
// of the upper storey are walls up to the rafters. Generated for a rectangular plan (one roof strip). Practice:
// Svenskt Trä (Träguiden, sparrtak), AMA Hus; the structural engineer checks the rafter foot and the floor as tie.
import { lineLoad } from '../../structure/loads.js';
import { stud } from '../../structure/timber.js';
import { sizeMember } from '../../structure/members.js';
import { frameOf } from './roofplan.js';
import { positions } from './storey.js';
import { rad } from '../../core/geometry.js';

const TIE = 'rafter_tie';

/**
 * A rafter pair as a three-hinged frame (feet and ridge hinged, the feet tied): W1, W2 the loads on the two halves
 * (uniform over each half, kN), D the span and r the rise (any one unit). H the thrust (the force in the tie), VA and
 * VB the vertical reactions, Vc the shear at the ridge.
 */
export function threeHinged({ W1, W2, D, r }) {
  return { H: ((W1 + W2) * D) / (8 * r), VA: (3 * W1 + W2) / 4, VB: (W1 + 3 * W2) / 4, Vc: (W2 - W1) / 4 };
}
export const isTie = (project) => project.building.roof.structure === TIE;

/**
 * The walls of the upper storey under a tie roof: the eaves walls move inwards as knee walls (interior, not
 * load-bearing) to where the sloping ceiling is at their height; interior walls across the ridge end on them; the
 * windows of the gables become ordinary windows of the gable walls (which run up to the rafters). Returns the
 * storey with its walls changed, or null when the plan is not one rectangle (reported).
 * @param {any} S upper storey of the project @param {any} h ground storey context @param {number} k knee height
 */
export function tieStorey(S, h, k) {
  const { b, project, rules } = h, B = project.building, F = frameOf(B.roof.ridge ?? 'x');
  if (h.strips.length !== 1 || h.outline.length !== 4) { b.message('error', 'Rafters with the floor as tie: generated for a rectangular plan (one roof strip) so far; choose the ridge beam for this plan.', 'roof.tie'); return null; }
  const s = h.strips[0], tan = Math.tan(rad(B.roof.pitch));
  // the sloping ceiling (rafter − battens 28 − plasterboard 13) reaches the knee height above the floor here
  const board = rules.framing.house.storey.floor_board, inset = Math.ceil((k + board + 41) / tan / 5) * 5;
  const lo = s.c0 + inset, hi = s.c1 - inset, xy = (a, c) => F.xy(a, c);
  const walls = [], knee = new Set();
  for (const w of S.walls) {
    const A = F.ac(w.a), C = F.ac(w.b), along = Math.abs(A[1] - C[1]) < 1;
    if (w.exterior && along) {
      const c = Math.abs(A[1] - s.c0) < 1 ? lo : hi;
      walls.push({ ...w, exterior: false, knee: true, loadBearing: false, buildUp: w.kneeBuildUp ?? B.buildUps.interior, a: xy(A[0], c), b: xy(C[0], c) });
      knee.add(w.id);
      continue;
    }
    // a gable wall runs up to the rafters; it stops where they come down to 200 mm above the floor
    if (w.exterior) { walls.push({ ...w, trim: Math.ceil((200 + board) / tan / 5) * 5 }); continue; }
    if (along) {
      if (A[1] < lo - 1 || A[1] > hi + 1) { b.message('error', `Wall ${w.id} of the upper storey stands behind the knee wall (the sloping ceiling is lower than ${k} mm there); move it or choose the ridge beam.`, 'roof.tie'); continue; }
      walls.push(w); continue;
    }
    const clamp = (P) => { const [a, c] = F.ac(P); return xy(a, Math.min(hi, Math.max(lo, c))); };
    walls.push({ ...w, a: clamp(w.a), b: clamp(w.b) });
  }
  const openings = [];
  for (const o of S.openings ?? []) {
    if (knee.has(o.wall) && o.kind === 'window') { b.message('error', `Window ${o.id}: wall ${o.wall} is a knee wall under the tie roof; a window there needs a dormer or a roof window (not generated yet) – put it in a gable.`, 'roof.tie'); continue; }
    const { gable: _g, ...rest } = o;
    openings.push(rest);
  }
  return { ...S, walls, openings, inset };
}

/**
 * The rafters, the joist as tie and the connections by calculation. h: the roof context (H = top of the joists);
 * fl: the floor of the upper storey. Fills R.tieInfo.
 */
export function prepareTie(h, R, fl) {
  const { b, rules, loads } = h, S = rules.structure, NP = S.connections, roof = R.roof;
  const s = h.strips[0];
  if (!s || !fl) return;
  if (fl.F.alongY !== ((roof.ridge ?? 'x') === 'x')) { b.message('error', 'Rafters with the floor as tie: the floor joists run along the ridge here (they span the short side of the plan); turn the ridge or choose the ridge beam.', 'roof.tie'); R.ok = false; return; }
  const e = fl.depth / R.tan;                                      // the joist end under the rafter foot
  if (R.ov < e + 50) b.message('error', `Rafters with the floor as tie: the rafter foot needs the joist to run ${Math.round(e)} mm past the wall; make the eaves overhang at least ${Math.ceil((e + 50) / 10) * 10} mm.`, 'roof.tie');
  const D = s.c1 - s.c0, r = (D / 2) * R.tan, sp = fl.spacing, c2 = R.ca * R.ca, sa = Math.sin(rad(R.pitch));
  const common = { S, cat: b.cat, snow: loads.snow, serviceClass: loads.serviceClass, safetyClass: loads.safetyClass };
  const full = lineLoad(S, { g: loads.gRoof, q: loads.snow.s, width: sp, safetyClass: loads.safetyClass });
  const half = lineLoad(S, { g: loads.gRoof, q: loads.snow.s / 2, width: sp, safetyClass: loads.safetyClass });
  const W = (q) => (q * D) / 2 / 1000;                             // kN on one half of the span
  const Hd = threeHinged({ W1: W(full.uls), W2: W(full.uls), D, r }).H;   // thrust, balanced snow (governs)
  const V = W(full.uls) + (full.uls * R.ov) / 1000;                // at the foot, with the overhang
  const N = Hd * R.ca + V * sa;                                    // compression at the rafter foot
  const Vr = Math.abs(threeHinged({ W1: W(full.uls), W2: W(half.uls), D, r }).Vc);   // at the ridge, unbalanced snow
  const T = S.timber, m = T.C24, kmod = T.kmod[loads.serviceClass][S.snow.duration];
  const choice = roof.rafter ? [Number(String(roof.rafter).split('x')[1])] : R.HR.rafter_depths;
  let rafter = null;
  for (const d of choice) {
    const cand = { kind: 'solid', width: 45, depth: d, section: `45x${d}`, groups: ['structural'], cls: 'C24' };
    const r1 = sizeMember({ ...common, candidates: [cand], L: D / 2 / R.ca, load: { g: loads.gRoof * c2, q: loads.snow.s * c2, width: sp }, limit: S.deflection.rafter, bearing: 45, support: 'the joist end (heel)' });
    const r2 = stud(S, { cls: 'C24', b: 45, h: d, L: D / 2 / R.ca, serviceClass: loads.serviceClass, combos: [{ name: 'snow', N, q: full.uls * c2, duration: S.snow.duration }] });
    const checks = [...r1.result.checks.filter((c) => !c.check.startsWith('bearing')), ...r2.checks.filter((c) => c.check.startsWith('stud: compression')).map((c) => ({ ...c, check: 'rafter: compression with buckling + bending (snow)' }))];
    const top = checks.reduce((a, c) => (c.u > a.u ? c : a));
    rafter = { depth: d, checks, ok: top.u <= 1, utilisation: top.u, governs: top.check, L: D / 2 / R.ca };
    if (rafter.ok) break;
  }
  // a rafter in one piece from the eaves to the ridge
  const rL = (D / 2 + R.ov) / R.ca + rafter.depth * R.tan, rMax = b.cat.maxLengthOf('structural', `45x${rafter.depth}`);
  if (rL > rMax) b.message('error', `Rafters with the floor as tie: ${Math.round(rL)} mm from the eaves to the ridge – longer than the longest stock length (${rMax} mm); a smaller overhang, a lower pitch or a narrower house.`, 'roof.rafterLength');
  // the joist as tie: tension from the thrust with the bending of the floor (EN 1995-1-1 6.2.3), and over the wall
  // plate the bending from the rafter foot (its reaction at the middle of the heel, e/2 outside the plate)
  const g = fl.groups.find((x) => x.c0 <= s.c0 + 1 && x.c1 >= s.c1 - 1) ?? fl.groups[0], d = fl.depth;
  const A = 45 * d, Wm = (45 * d * d) / 6, kh = Math.min(m.kh_max, Math.max(1, (m.kh_ref / d) ** m.kh_exp));
  const ft = (kmod * kh * m.f_t_0_k) / m.gamma_M, fm = (kmod * kh * m.f_m_k) / m.gamma_M, sigT = (Hd * 1000) / A;
  const Mf = ((g.joist.load?.uls ?? 0) * g.L ** 2) / 8, Me = V * 1000 * (e / 2);
  const tie = [
    { check: 'joist as tie: tension + bending of the floor', ref: 'EN 1995-1-1 6.2.3 (6.17)', value: sigT / ft + Mf / Wm / fm, limit: 1, u: sigT / ft + Mf / Wm / fm, unit: '' },
    { check: 'joist as tie: tension + bending from the rafter foot over the wall plate', ref: 'EN 1995-1-1 6.2.3 (6.17)', value: sigT / ft + Me / Wm / fm, limit: 1, u: sigT / ft + Me / Wm / fm, unit: '' },
    { check: 'nail plates at the heel (one each side), tension', ref: 'EN 1995-1-1 8.8, product data', value: Hd, limit: 2 * NP.nail_plate_tension, u: Hd / (2 * NP.nail_plate_tension), unit: 'kN' },
    { check: 'nail plates at the ridge (one each side), shear under unbalanced snow', ref: 'EN 1991-1-3 5.3.3, product data', value: Vr, limit: 2 * NP.nail_plate_shear, u: Vr / (2 * NP.nail_plate_shear), unit: 'kN' },
  ];
  // the rafters over the stairs opening stand on tail joists: their thrust bends the headers sideways (between the
  // trimmers, which run on to the eaves as ties); the headers get as many plies as that needs (2…4)
  const st = fl.stairs?.g === g ? fl.stairs : null;
  if (st) {
    const nT = positions(fl, g).filter((a) => a >= st.sa0 + 5 && a + 45 <= st.sa1 - 5).length, L = st.sa1 - st.sa0, M = (nT * Hd * 1000 * L) / 8;
    const u = (n) => M / ((d * (45 * n) ** 2) / 6) / ((kmod * Math.min(m.kh_max, Math.max(1, (m.kh_ref / (45 * n)) ** m.kh_exp)) * m.f_m_k) / m.gamma_M);
    const n = [st.nh, 3, 4].filter((x) => x >= st.nh).find((x) => u(x) <= 1) ?? 4;
    if (n > st.nh) st.nh = n;
    tie.push({ check: `stairs opening: headers (${st.nh} × 45 × ${d}) bent sideways by the thrust of ${nT} rafter pairs on the tail joists`, ref: 'EN 1995-1-1 6.1.6', value: u(st.nh), limit: 1, u: u(st.nh), unit: '' });
  }
  if (g.sup.length > 2) tie.push({ check: 'nail plates at the butt joints of the joists (one each side), tension', ref: 'EN 1995-1-1 8.8, product data', value: Hd, limit: 2 * NP.nail_plate_tension, u: Hd / (2 * NP.nail_plate_tension), unit: 'kN' });
  const r2 = (x) => Math.round(x * 100) / 100, round = (cs) => cs.map((c) => ({ ...c, value: r2(c.value), limit: r2(c.limit) }));
  push(b, 'Rafters with the floor as tie', `45 × ${rafter.depth} C24 c/c ${sp} on the joist ends, N = ${N.toFixed(1)} kN at the foot`, round(rafter.checks), roof.rafter ? `the chosen rafter ${roof.rafter} does not pass` : `no rafter up to 45 × ${rafter.depth} passes – a steeper roof, a closer spacing or the ridge beam`);
  push(b, 'Floor joists as tie, rafter foot and ridge', `thrust H = ${Hd.toFixed(1)} kN per rafter pair (design, balanced snow), joist 45 × ${d} c/c ${sp}`, round(tie), 'a deeper joist, a closer spacing or larger nail plates – ask the engineer');
  R.tieInfo = { e, rafter, H: Hd, V, N, Vr, spacing: sp, group: g, fl };
  b.message('info', `Rafters with the floor as tie: each rafter pair pushes ${Hd.toFixed(1)} kN (design) outwards at its feet; the floor joists take it as ties, so the floor must be complete before the roof is loaded, and a joist may not be cut later. The structural engineer checks the rafter foot.`, 'roof.tie');
  if (st) b.message('info', `Rafters with the floor as tie: the rafters over the stairs opening stand on tail joists; their thrust goes through the headers (${st.nh} × 45, checked for it sideways) into the trimmers, which tie the eaves together. Glue and screw the floor boards to the headers and trimmers too.`, 'roof.tie');
}

/** b.strength and a message. */
function push(b, member, section, checks, help) {
  const top = checks.reduce((a, c) => (c.u > a.u ? c : a));
  b.strength.push({ kind: 'beam', member, section, ok: top.u <= 1, utilisation: top.u, governs: top.check, checks });
  if (top.u <= 1) b.message('info', `${member}: ${section}, utilisation ${Math.round(top.u * 100)} % (${top.check}).`, 'strength.roof');
  else b.message('error', `Strength: ${member} – ${section} reaches ${Math.round(top.u * 100)} % in ${top.check}; ${help}.`, 'strength.roof');
}

/** The rafters of the tie roof on the joist ends, the gable rafters on the gable walls, nail plates, anchors. */
export function tieRafters(h, R, geo) {
  const { b } = h, { s, zU, cm } = geo, A = R.A, info = R.tieInfo, hr = info.rafter.depth, fl = info.fl;
  const STRUCT = { groups: ['structural'] }, c0 = s.c0, c1 = s.c1, e = info.e;
  const xs = positions(fl, info.group).map((a) => R.F.ac(fl.F.xy(a, 0))[0]);
  const gable = [s.ends[0] ? null : s.a0, s.ends[1] ? null : s.a1 - 45].filter((x) => x != null);
  for (const a of [...gable, ...xs]) for (const sd of [-1, 1]) {
    const ce = sd < 0 ? c0 - R.ov : c1 + R.ov, lo = (c) => zU(c), up = (c) => zU(c) + hr / R.ca, onGable = gable.includes(a);
    A.part('Rafter', `45x${hr}`, [[a, ce, lo(ce)], [a, cm, lo(cm)], [a, cm, up(cm)], [a, ce, up(ce)]], [1, 0, 0], [0, -sd * R.ca, R.tan * R.ca], { ...STRUCT, origin: 'rule:roof.tieRafter', element: `roof/${s.id}/rafter/${Math.round(a)}/${sd}`, length: Math.abs(cm - ce) / R.ca + hr * R.tan, angleA: R.pitch, angleB: 90 - R.pitch, note: onGable ? 'on the sloping top plate of the gable wall; plumb cut at the ridge' : 'foot on the bevelled joist end (heel), plumb cut at the ridge' });
    if (onGable) {
      for (let c = Math.min(c0, c1) + 300; c < cm - 100; c += 600) {
        const cc = sd < 0 ? c : c0 + c1 - c;
        A.screw([a + 22.5, cc, up(cc)], [0, 0, -1], { through: hr / R.ca, receive: 45, penetration: 40, type: 'structural_screw_8', label: 'gable rafter – top plate of the gable wall' });
      }
      continue;
    }
    // the heel: a nail plate on each side over the joist end and the rafter foot, a screw from above holds it in place
    const ch = sd < 0 ? c0 - e / 2 : c1 + e / 2, zh = zU(ch) + 20;
    A.screw([a + 22.5, ch, up(ch)], [0, 0, -1], { through: hr / R.ca, receive: zU(ch) - (h.H - fl.depth), penetration: 40, type: 'structural_screw_8', label: 'rafter foot – joist end (with the nail plates)' });
    if (sd < 0) A.screw([a + 22.5, cm - 80, zU(cm - 80) + hr / R.ca / 2], [0, 1, 0], { through: 80, receive: 150, penetration: 60, type: 'structural_screw_8', label: 'rafter – rafter at the ridge (with the nail plates)' });
    for (const side of [0, 1]) b.hardware({ id: 'nail_plate', pos: A.p(a + side * 45, ch, zh), n: R.F.along.map((x) => (side ? x : -x)), axis: A.d(0, -sd * R.ca, R.tan * R.ca), size: [160, 100, 1.5], label: 'nail plate', note: 'heel: rafter foot – joist end (the joist is the tie)' });
    b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, sd < 0 ? c0 + 60 : c1 - 60, h.H - fl.depth + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'joist anchor', note: 'each joist to the top plate at both eaves (uplift)' });
    if (sd > 0) for (const side of [0, 1]) b.hardware({ id: 'nail_plate', pos: A.p(a + side * 45, cm, zU(cm) + hr / R.ca / 2), n: R.F.along.map((x) => (side ? x : -x)), axis: [0, 0, 1], size: [160, 100, 1.5], label: 'nail plate', note: 'ridge joint of the rafter pair' });
  }
  b.infoLine(`Rafters, roof strip ${s.id + 1}`, `45 × ${hr} C24 c/c ${info.spacing} with the floor joists as ties (sparrtak), ${xs.length} pairs + gable rafters; thrust ${info.H.toFixed(1)} kN per pair (design)`);
}
