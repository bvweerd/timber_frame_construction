// One storey with rafters on the ceiling joists (*sparrtak med bindbjälkar*, `roof.structure: 'rafter_tie'` without an
// upper storey): the ceiling joists of the storey are the ties of the rafter pairs, as the floor joists are under a
// storey and a half (tieroof.js). They run across the house in the plane of the rafter pairs, c/c the rafter spacing,
// on the top plates of the eaves walls and of the interior walls along the ridge under them (those walls become
// load-bearing), in stock lengths with butt joints over a wall (nailing plates on both faces: the joist is a tie). The attic
// above is cold and ventilated: the loose-fill lies on the ceiling between and over the joists, not in the slope.
// The rafter foot on the joist end leaves little height over the eaves wall; a raised foot (*förhöjd sparrfot*) puts a
// heel block (*fotklack*) on each joist end, in its plane, so the rafters stand higher and the insulation keeps its
// depth there – or a stub post (*kortling*) on each joist over the wall plate (footpost.js), free of the overhang. Sizing: the joists for the ceiling, the insulation and a storage loft (EN 1995-1-1 6.1, deflection),
// with the thrust of the rafters in tension and bending (6.2.3, in tieroof.js). Practice: Svenskt Trä Träguiden
// (sparrtak, kallvind), AMA Hus; the engineer checks the heel and the joists as ties.
import { joistWeight } from './loadpath.js';
import { beamParts } from './floorbeam.js';
import { flatCeiling } from './loftladder.js';
import { sizeMember } from '../../structure/members.js';
import { lineLoad } from '../../structure/loads.js';
import { spacedPositions, struct, clsOf, plateOn } from '../common.js';
import { frameOf, tributary as roofTributary, ofStrip, stripRoof, endClear } from './roofplan.js';
import { widenForHatch, loftBays, loftConfig, loftKind } from './loft.js';
import { carryUp } from './eavescladding.js';
import { rad, norm } from '../../core/geometry.js';
import { ROLE } from '../../core/roles.js';
import { placePlate, share } from './nailplates.js';
import { buildFootPost, gussetArea } from './footpost.js';
import { percentOf } from '../../core/rounding.js';

/** The longest joist piece of 45 × d between butt joints: the usual stock, or the long lengths where they exist. */
const jointLength = (cat, d) => {
  const sec = `45x${d}`, long = cat.findSection(sec, ['structural_long']) ? cat.maxLengthOf('structural_long', sec) : 0;
  return Math.max(cat.maxLengthOf('structural', sec), long) - 2 * cat.endTrim - cat.kerf;
};

/** The inside face of the exterior walls: how far in from the outline (mm). */
const insideFace = (h) => Math.max(0, ...h.walls.filter((w) => w.exterior).flatMap((w) => w.layers.map((l) => l.q)));

/**
 * The floor of a storage loft (or, without one, the top of the insulation) above the top of the ceiling joists: the
 * loft stands on risers on the joists, as deep as keeps the floor at the top of the loose-fill (loft.js).
 * @returns {{ rel: number, riser: number|null, warm?: boolean }}
 */
export function atticFloor(h, d) {
  const HR = h.rules.framing.house_roof, L = HR.loft, ins = HR.ceiling.insulation_mm, jd = Number(L.joist.split('x')[1]);
  if (loftKind(h.project.building.roof.loft) === 'warm') return h.warmHere === false ? { rel: Math.max(0, ins - d), riser: null } : { rel: L.floor_mm, riser: null, warm: true };   // the floor on the joists; a strip beside it: cold, no floor
  const riser = h.project.building.roof.loft ? [...L.riser_depths].reverse().find((r) => d + r + jd <= ins) ?? null : null;
  return riser ? { rel: riser + jd + L.floor_mm, riser } : { rel: Math.max(0, ins - d), riser: null };
}

/**
 * The ceiling joists of a one-storey tie roof. On a plan with more than one roof strip each strip is sized on its own
 * (its span, its walls), all with the deepest joist any of them needs: the roof starts at one height. The result is
 * that of the widest strip, with those of all strips in `parts`. @param {any} h ground storey context (index.js)
 */
export function sizeCeiling(h) {
  const { b, project } = h, B = project.building;
  if (h.stripError) { b.message('error', 'Rafters with the ceiling as tie (sparrtak): generated for a plan of rectangular roof strips along the ridge; choose trusses, or another ridge direction, for this plan.', 'roof.tie'); return null; }
  if (h.strips.length === 1) return sizeStrip(h);
  // first without messages and on copies of the walls: which joist does each strip need?
  const quiet = Object.assign(Object.create(b), { message() {}, strength: [] });
  const ds = h.strips.map((s) => sizeStrip({ ...ofStrip(h, s), b: quiet, walls: h.walls.map((w) => ({ ...w })) }).depth);
  const one = { ...project, building: { ...B, roof: { ...B.roof, ceilingJoist: `45x${Math.max(...ds)}` } } }, loads = [];
  const parts = h.strips.map((s) => {
    const n = `roof strip ${s.id + 1}`, own = Object.assign(Object.create(b), { message: (type, text, code) => b.message(type, `R${n.slice(1)} – ${text}`, code), strength: { push: (x) => b.strength.push({ ...x, member: `${x.member}, ${n}` }) } });
    const hs = { ...ofStrip(h, s), project: one, b: own }, fl = sizeStrip(hs);
    loads.push(hs.lineLoads);
    if (hs.hatchPlace) h.hatchPlace = hs.hatchPlace;
    return { ...fl, strip: s.id };
  });
  h.lineLoads = (w) => loads.map((f) => f(w)).reduce((p, q) => ({ G: Math.max(p.G, q.G), Q: Math.max(p.Q, q.Q), solar: Math.max(p.solar ?? 0, q.solar ?? 0), roof: Math.max(p.roof, q.roof), own: Math.max(p.own, q.own), floor: p.floor || q.floor }));
  const span = (s) => s.c1 - s.c0, wide = h.strips.reduce((p, q) => (span(q) > span(p) ? q : p));
  return { ...parts.find((x) => x.strip === wide.id), parts };
}

/** Half of the longest end span (m) of the joists on eaves wall w: of all of them, and of those with the storage floor on them. */
function endSpans(F, s, joists, w) {
  const c = F.ac(w.a)[1], i = Math.abs(c - s.c0) < 1 ? 0 : Math.abs(c - s.c1) < 1 ? 1 : -1; if (i < 0 || Math.abs(F.ac(w.b)[1] - c) > 1) return [0, 0];
  return [joists, joists.filter((j) => j.loft)].map((l) => Math.max(0, ...l.map(({ sup }) => (i ? sup.at(-1) - sup.at(-2) : sup[1] - sup[0]) / 2000)));
}

/**
 * The ceiling joists of one roof strip by calculation, and the raised foot. Sets h.lineLoads (the walls under
 * the joists carry the ceiling, the eaves walls the roof). Returns the joist layout in the form tieroof.js takes (the
 * floor of storey.js). @param {any} h storey context with one roof strip
 */
function sizeStrip(h) {
  const { b, rules, project, outline, loads } = h, B = project.building, roof = B.roof, S = rules.structure, HR = rules.framing.house_roof;
  const CT = HR.ceiling_tie, I = S.imposed.loft, cat = b.cat;
  const ridge = roof.ridge ?? 'x', R0 = frameOf(ridge), s = h.strips[0];
  const F = ridge === 'x' ? { alongY: true, ac: (p) => [p[0], p[1]], xy: (a, c, z) => [a, c, z] } : { alongY: false, ac: (p) => [p[1], p[0]], xy: (a, c, z) => [c, a, z] };
  const P = outline.map(F.ac), tan = Math.tan(rad(roof.pitch)), ca = Math.cos(rad(roof.pitch)), sp = CT.joist_spacing_mm;
  // the joists: c/c the rafter spacing between the edge joists on the gable walls; the bay of a loft hatch widened
  // (at a step to the next roof strip no gable wall all along: the last joist, with its rafter pair, close to the step)
  const xs = spacedPositions(s.a0 + endClear(s, 0), s.a1 - endClear(s, 1), 45, sp);
  // the walls along the ridge that can carry a joist: interior, not marked "not load-bearing", clear of the eaves
  // (on a full upper storey, h.lower the ground storey: only where an interior wall of the ground storey runs under it)
  const seg = (w) => { const A = F.ac(w.a), C = F.ac(w.b); return Math.abs(A[1] - C[1]) < 1 ? { w, c: A[1], a0: Math.min(A[0], C[0]), a1: Math.max(A[0], C[0]) } : null; };
  const below = h.lower ? h.lower.walls.filter((w) => !w.exterior && w.userLoadBearing !== false).map(seg).filter(Boolean) : null;
  // (and the beams on posts instead of a wall, floorbeam.js)
  const lines = [...h.walls.filter((w) => !w.exterior), ...(h.lower ? [] : h.beams ?? [])].map(seg).filter((l) => l && l.c > s.c0 + 300 && l.c < s.c1 - 300 && l.w.userLoadBearing !== false)
    .flatMap((l) => (!below ? [l] : below.filter((x) => Math.abs(x.c - l.c) < 1).map((x) => ({ ...l, a0: Math.max(l.a0, x.a0), a1: Math.min(l.a1, x.a1), under: x.w })).filter((x) => x.a1 - x.a0 > 600)));
  const supports = (a) => { const on = lines.filter((l) => l.a0 <= a + 1 && l.a1 >= a + 44); return { on, sup: [s.c0, ...[...new Set(on.map((l) => Math.round(l.c)))].sort((p, q) => p - q), s.c1] }; };
  const span = (j) => Math.max(...j.sup.slice(1).map((c, i) => c - j.sup[i]));
  // a hatch the app places itself: where the joists under the storage floor beside it span least
  const under = (a) => { const k = loftBays({ F: R0, coldTie: true }, s, xs, { ...(typeof roof.loft === 'object' ? roof.loft : {}), hatch: F.xy(a, 0, 0) }, rules, true); return k.k0 < 0 || k.k1 >= xs.length ? 1e5 : 2 * Math.max(...xs.slice(k.k0, k.k1 + 1).map((x) => span(supports(x)))); };
  // an insulated attic is floored on the joists that can carry it: the hatch beside one of those, to step off the ladder
  const beside = (a) => { const [x, y] = [xs.filter((q) => q < a).at(-1), xs.find((q) => q > a)].map((q) => (q == null ? 1e5 : span(supports(q)))); return 2 * Math.min(x, y) + Math.max(x, y); };
  const loft = roof.loft && project.heated && h.loftHere !== false ? loftConfig(h, F, h.strips[0], roof.loft, xs, loftKind(roof.loft) === 'warm' ? beside : under) : null;
  if (loft && HR.loft && xs.length > 3) widenForHatch({ F: R0 }, s, xs, loft, HR.loft);
  const trib = Math.ceil(Math.max(sp, ...xs.map((a, i) => (i === 0 || i === xs.length - 1 ? 0 : (xs[i + 1] - xs[i - 1]) / 2))) / 10) * 10;
  const joists = /** @type {{ a: number, sup: number[], on: any[], joints?: number[], loft?: boolean }[]} */ (xs.map((a) => {
    return { a, ...supports(a) };
  }));
  // the joists under the storage loft (its risers stand on them: loft.js) carry its floor and imposed load too; under
  // an insulated storage attic (warmattic.js) every joist whose span a joist of the deepest section carries with the
  // storage load gets the floor (the others are not floored), and the ceiling has no loose-fill on it
  const warm = loftKind(roof.loft) === 'warm' && project.heated && h.warmHere !== false, gC = warm ? S.dead_loads.ceiling.collar : S.dead_loads.ceiling.insulated;
  const common = { S, cat, snow: loads.snow, serviceClass: loads.serviceClass, safetyClass: loads.safetyClass };
  const lb = loft && !warm && HR.loft && xs.length > 3 ? loftBays({ F: R0, coldTie: true }, s, xs, loft, rules, true) : null;
  const cap = (L) => sizeMember({ ...common, duration: I.duration, psi2: I.psi2, candidates: [struct(Math.max(...CT.joist_depths))], L, load: { g: gC + I.g, q: I.q, width: trib }, limit: S.deflection.joist, bearing: 45, support: 'the top plate' }).ok;
  joists.forEach((j, k) => { j.loft = warm ? cap(span(j)) : !!lb && k >= lb.k0 && k <= lb.k1; });
  const cases = [false, true].map((lf) => {
    const js = joists.filter((j) => j.loft === lf), L = js.length ? Math.max(...js.map(span)) : 0;
    return { lf, js, L, worst: js.find((j) => span(j) === L), load: { g: gC + (lf ? I.g : 0), q: lf ? I.q : 0, width: trib } };
  }).filter((x) => x.js.length);
  const Lmax = Math.max(...joists.map(span)), worst = joists.find((j) => span(j) === Lmax);
  const opts = (x) => ({ ...common, duration: x.lf ? I.duration : 'permanent', psi2: x.lf ? I.psi2 : 0 });
  // a rough thrust of the rafter pairs (three-hinged, full snow; with a collar a third more) for the choice of depth –
  // the joist as tie is checked with the real thrust in tieroof.js
  const D = s.c1 - s.c0, full = lineLoad(S, { g: loads.gRoof, q: loads.snow.s, width: trib, safetyClass: loads.safetyClass });
  const Hd = ((full.uls * D) / 1000) * D / (8 * (D / 2) * tan) * (roof.collar ? 1.4 : 1);
  const kmod = S.timber.kmod[loads.serviceClass][S.snow.duration];
  // the raised foot: the heel block that gives the full loose-fill over the inside face of the eaves walls (it depends
  // on the joist depth: a deeper joist needs a lower block)
  // on stub posts (footpost.js) the rafter tail runs on by itself: the overhang does not limit the rise
  const post = roof.footKind === 'post', list = post ? CT.foot_posts : CT.foot_blocks;
  const ins = HR.ceiling.insulation_mm, hi = insideFace(h), fits = (x) => post || x / tan + 50 <= roof.overhang, chosen = roof.raisedFoot;
  const footFor = (d) => {
    const need = ins + 50 / ca - d - hi * tan;
    if (chosen != null && chosen !== 'auto') return Number(chosen) || 0;
    return need > 0 ? list.find((x) => x >= need && fits(x)) ?? [...list].reverse().find(fits) ?? 0 : 0;
  };
  // the joist as tie in tension + bending, at mid-span (the ceiling) and over the wall (the rafter foot: its reaction
  // outside the plate, with a heel block the thrust at the top of the joist) – as tieroof.js checks it
  const V = (full.uls * (D / 2 + roof.overhang)) / 1000;
  const tieU = (d, r, L) => {
    const m = S.timber[clsOf(h, d)], kh = Math.min(m.kh_max, Math.max(1, (m.kh_ref / d) ** m.kh_exp)), ft = (kmod * kh * m.f_t_0_k) / m.gamma_M, fm = (kmod * kh * m.f_m_k) / m.gamma_M, Wm = (45 * d * d) / 6, t = (Hd * 1000) / (45 * d) / ft;
    const f = footFor(d), e = f ? f / tan : d / tan, Me = V * 1000 * (e / 2), We = (45 * (d + f) ** 2) / 6, xb = CT.block_inside_mm, q = r.load?.uls ?? 0;
    // on stub posts: the couple of the thrust over the tie along its whole length (the widest post: its half bevel; a
    // fifth more, as the thrust here is rough)
    if (post && f) { const Mp = 1.2 * Hd * 1000 * (f + (Math.max(...CT.post_depths) / 2) * tan + d / 2); return t + Math.max(Mp, Math.abs((q * L ** 2) / 8 - Mp)) / Wm / fm; }
    return Math.max(t + (q * L ** 2) / 8 / Wm / fm, (f ? (Hd * 1000) / (45 * (d + f)) / ft : t) + Me / We / fm, f ? t + (Hd * 1000 * (d / 2) + ((q * xb) / 2) * (L - xb)) / Wm / fm : 0);
  };
  // the pieces of each joist: from end to end (past the walls: to the rafter, bevelled; under a heel block to just
  // short of the point of its bevel, square), butt joints over the walls under it, each piece in a stock length
  const endOf = (d, f) => (f > 0 ? (post ? 0 : Math.floor((f / tan - 20) / 10) * 10) : d / tan);
  const cut = (d, f, keep) => {
    const ej = endOf(d, f), lo = s.c0 - ej, hi2 = s.c1 + ej, maxL = jointLength(cat, d), bad = [];
    for (const j of joists) {
      const joints = [];
      let start = lo;
      while (hi2 - start > maxL) {
        const c = j.sup.slice(1, -1).filter((x) => x > start + 1 && x - start <= maxL).pop();
        // no wall for the joint: reported (roof.ceilingTie); drawn with a joint where the stock length ends
        if (c == null && !bad.includes(j)) bad.push(j);
        joints.push(c ?? start + maxL); start = c ?? start + maxL;
      }
      if (keep) j.joints = joints;
    }
    return bad;
  };
  // one depth for the whole ceiling: the first that passes in every case (the worst case is the one reported) and
  // whose joists come in stock lengths between the walls, where a deeper one does
  const pieces = (dd) => !cut(dd, footFor(dd), false).length;
  let pick = null;
  for (const d of roof.ceilingJoist ? [Number(String(roof.ceilingJoist).split('x')[1])] : CT.joist_depths) {
    const rs = cases.map((x) => ({ x, r: sizeMember({ ...opts(x), candidates: [struct(d)], L: x.L, load: x.load, limit: S.deflection.joist, bearing: 45, onto: plateOn(h, F.ac, x.worst.sup), support: 'the top plate' }) }));
    const bad = rs.find((y) => !y.r.ok) ?? null, top = bad ?? rs.reduce((p, q) => (q.r.result.utilisation > p.r.result.utilisation ? q : p));
    const tie = rs.reduce((p, q) => ((q.r.load?.uls ?? 0) * q.x.L ** 2 > (p.r.load?.uls ?? 0) * p.x.L ** 2 ? q : p));
    pick = { d, r: top.r, x: top.x, tie };
    // (a deeper joist where it lets the raised foot give the full loose-fill over the eaves walls)
    const fullIns = (dd) => { const f = footFor(dd); return f >= ins + 50 / ca - dd - hi * tan && fits(f); };
    const deeper = CT.joist_depths.filter((dd) => dd > d);
    if (!bad && rs.every((y) => tieU(d, y.r, y.x.L) <= 1) && (pieces(d) || !deeper.some(pieces)) && (fullIns(d) || !deeper.some((dd) => fullIns(dd) && (pieces(dd) || !pieces(d))))) break;
  }
  // a joist piece in the usual stock length, or where the section comes in long lengths (45 × 220 in 6 m) in those
  const d = pick.d, maxL = jointLength(cat, d);
  const need = ins + 50 / ca - d - hi * tan;
  let foot = footFor(d);
  if (chosen != null && chosen !== 'auto') {
    if (foot && post && !CT.foot_posts.includes(foot)) { b.message('error', `Raised foot: ${foot} mm is not a rise of the stub posts (${CT.foot_posts.join(', ')} mm, or 0 for none).`, 'roof.foot'); foot = 0; }
    else if (foot && !post && !CT.foot_blocks.includes(foot)) { b.message('error', `Raised foot: ${foot} mm is not a heel block of a stock section (${CT.foot_blocks.join(', ')} mm, or 0 for none).`, 'roof.foot'); foot = 0; }
    else if (foot && !fits(foot)) b.message('error', `Raised foot: a heel block of ${foot} mm runs ${Math.round(foot / tan)} mm past the wall – more than the eaves overhang of ${roof.overhang} mm allows (50 mm to spare); a lower block or a larger overhang.`, 'roof.foot');
  }
  // how far the joist runs past the wall line (e: to the point of the rafter foot; ej: the joist end)
  // (on stub posts the joist ends square at the wall line, the post on it)
  const fp = post && foot > 0, e = fp ? 0 : foot > 0 ? foot / tan : d / tan, ej = fp ? 0 : endOf(d, foot), bad = cut(d, foot, true);
  if (bad.length) b.message('error', `Ceiling joists: ${bad.length} joist${bad.length > 1 ? 's' : ''} (at ${bad.slice(0, 4).map((j) => Math.round(F.xy(j.a + 22.5, 0, 0)[ridge === 'x' ? 0 : 1])).join(', ')}${bad.length > 4 ? ' …' : ''}) span${bad.length > 1 ? '' : 's'} from eaves to eaves without a wall under ${bad.length > 1 ? 'them' : 'it'} for a butt joint – a joist is at most ${Math.round(maxL)} mm (stock length) and longer spans than ${Math.round(Lmax)} mm need a wall: put a load-bearing wall along the ridge under them.`, 'roof.ceilingTie');
  if (!pick.r.ok) b.message('error', `Strength: ceiling joists – no joist up to 45 × ${d} c/c ${trib} passes over ${Math.round(pick.x.L)} mm${pick.x.lf ? ' under the storage loft' : ''} (${percentOf(pick.r.result.utilisation)} % in ${pick.r.result.governs}); a load-bearing wall along the ridge under them, or a beam on posts (panel of a wall: "Beam instead of a wall").`, 'strength.roof');
  // the walls that carry the joists are load-bearing from now on; their width of ceiling
  const width = new Map(), widthQ = new Map();
  for (const j of joists) for (const [i, c] of j.sup.entries()) {
    if (i === 0 || i === j.sup.length - 1) continue;
    for (const l of j.on.filter((x) => Math.abs(x.c - c) < 1)) {
      width.set(l.w, Math.max(width.get(l.w) ?? 0, (j.sup[i + 1] - j.sup[i - 1]) / 2));
      if (j.loft) widthQ.set(l.w, Math.max(widthQ.get(l.w) ?? 0, (j.sup[i + 1] - j.sup[i - 1]) / 2));
    }
  }
  for (const w of width.keys()) {
    if (!w.loadBearing && !w.beam) b.message('info', `Interior wall ${w.id} carries the ceiling joists (the ties of the rafter pairs): it is load-bearing – its headers and studs are checked with the ceiling${loft ? ' and the storage loft' : ''}.`, 'roof.ceilingTie');
    w.loadBearing = true; w.carriesCeiling = true;
  }
  const gJ = joistWeight(cat, d, sp);     // the joists themselves
  h.lineLoads = (w) => {
    if (w.exterior) { const t = roofTributary(w, h.strips, roof, rules.framing.roof) / 1000, [we, wl] = endSpans(F, s, joists, w); return { G: loads.gRoof * t + gJ * we + I.g * wl, Q: loads.snow.s * t + I.q * wl, solar: loads.gSolar * t, roof: t, own: t, floor: wl > 0, loft: wl }; }
    const wf = (width.get(w) ?? 0) / 1000, wq = (widthQ.get(w) ?? 0) / 1000;
    return { G: (gC + gJ) * wf + I.g * wq, Q: I.q * wq, roof: 0, own: 0, floor: wq > 0 };
  };
  // what tieroof.js checks the joist as tie with: the case with the largest moment of the ceiling
  const g = { a0: s.a0, a1: s.a1, c0: s.c0, c1: s.c1, sup: worst.sup.length > 2 || !joists.some((j) => j.joints.length) ? worst.sup : [s.c0, joists.find((j) => j.joints.length).joints[0], s.c1], joist: pick.tie.r, L: pick.tie.x.L, fits: !bad.length };
  const res = pick.r.result;
  b.strength.push({ kind: 'beam', member: 'Ceiling joists (ties)', section: `45 × ${d} ${pick.r.cls} c/c ${sp}${pick.x.lf ? ', under the storage loft' : ''}`, span: pick.x.L, load: pick.r.load, ok: pick.r.ok, utilisation: res.utilisation, governs: res.governs, checks: res.checks });
  if (pick.r.ok) b.message('info', `Ceiling joists (ties): 45 × ${d} ${pick.r.cls} c/c ${sp}, longest span ${Math.round(Lmax)} mm, utilisation ${percentOf(res.utilisation)} % (${res.governs}${pick.x.lf ? `, ${Math.round(pick.x.L)} mm under the storage loft` : ''}); ceiling ${gC.toFixed(2)} kN/m²${lb ? `, under the loft (joists ${lb.k0 + 1}–${lb.k1 + 1}) + ${I.g} kN/m² and qk ${I.q} kN/m²` : warm ? `, under the floor of the storage attic (${joists.filter((j) => j.loft).length} of ${joists.length} joists) + ${I.g} kN/m² and qk ${I.q} kN/m²` : ''}.`, 'strength.roof');
  return { F, P, groups: [g], depth: d, spacing: sp, trib, gC, xs, joists, z0: h.H, board: 0, tie: { e }, ej, foot, footPost: fp, need, insideFace: hi, stairs: null, dormers: [], cuts: [], ceiling: true, loft: !!loft };
}

/**
 * Build the ceiling joists: the joists (heel at the eaves, butt joints over the walls), heel blocks of a raised foot,
 * edge joists on the gable walls, eaves blocking between the joists, the cladding over the joist ends.
 * @param {any} h ground storey (H at the top plate) @param {any} fl sizeCeiling @param {any} R the roof (prepareRoof)
 */
export function buildCeiling(h, fl, R) {
  beamParts(h, fl);
  if (fl.parts) for (const p of fl.parts) { const s = h.strips.find((x) => x.id === p.strip); buildStrip(ofStrip(h, s), p, stripRoof(R, s)); }
  else buildStrip(h, fl, R);
}

/** The ceiling joists of one roof strip. */
function buildStrip(h, fl, R) {
  const { b, rules } = h, { F } = fl, z0 = h.H, d = fl.depth, zT = z0 + d, foot = fl.foot, s = h.strips[0];
  const CT = rules.framing.house_roof.ceiling_tie, cat = b.cat, maxL = cat.maxLengthOf('structural', `45x${d}`) - 2 * cat.endTrim - cat.kerf;
  const lo = s.c0 - fl.ej, hi = s.c1 + fl.ej;
  b.begin(`Ceiling joists (ties)${fl.strip == null ? '' : `, roof strip ${fl.strip + 1}`}`, `45 × ${d} c/c ${fl.spacing}${foot ? `, raised foot ${foot}` : ''}`);
  for (const j of fl.joists) {
    const cuts = [lo, ...j.joints, hi], a = j.a;
    for (let k = 0; k + 1 < cuts.length; k++) {
      const c0 = cuts[k], c1 = cuts[k + 1], first = k === 0, last = k === cuts.length - 2;
      // the ends at the eaves: bevelled along the underside of the rafter (heel), or square under a heel block
      const poly = [[c0, z0], [c1, z0], [last && !foot ? s.c1 : c1, zT], [first && !foot ? s.c0 : c0, zT]];
      b.part({ name: 'Ceiling joist (tie)', role: ROLE.ceilingJoist, section: `45x${d}`, poly: poly.map(([c, z]) => F.xy(a, c, z)), n: F.xy(1, 0, 0), axis: F.xy(0, 1, 0), length: c1 - c0, groups: [c1 - c0 > maxL ? 'structural_long' : 'structural'], origin: 'rule:roof.ceilingJoist', element: `ceiling/joist/${Math.round(a)}/${k}`, note: [first || last ? (foot ? 'square end under the heel block' : 'end past the wall cut along the rafter foot (heel), nailing plates on both faces') : '', !first || !last ? 'butt joint over a wall: nailing plates on both faces (the joist is a tie)' : ''].filter(Boolean).join('; ') });
    }
    for (const c of j.joints) for (const side of [0, 1]) for (const z of R.plates.splice.at) placePlate(b, { pos: F.xy(a + side * 45, c, z0 + z), n: F.xy(side ? 1 : -1, 0, 0), axis: F.xy(0, 1, 0), nails: share(R.plates.splice.nails, 2 * R.plates.splice.n, side), note: 'butt joint of the ceiling joists over the wall (the joist is a tie: plates checked in tension)' });
    // a toe screw into each top plate it bears on
    for (const [i, c] of j.sup.entries()) {
      const cc = i === 0 ? c + 40 : i === j.sup.length - 1 ? c - 40 : c + 20;
      b.screw({ pos: F.xy(a + 44, cc, z0 + 35), dir: norm(F.xy(-0.35, 0, -0.94)), through: 37, receive: 200, penetration: 40, type: 'structural_screw_5', label: 'ceiling joist – top plate (toe screw)' });
    }
    if (foot) for (const sd of [-1, 1]) (fl.footPost ? buildFootPost : heelBlock)(h, fl, R, a, sd);
  }
  edgeJoists(h, fl, maxL);
  eavesBlocking(h, fl);
  if (fl.footPost) {
    const ply = gussetArea(R.footPost, 2 * fl.joists.length), ST = rules.structure.site_truss;
    b.quantity(ST.plywood, ply, 'gussets of the stub posts (kortlingar) at the eaves');
    b.item('wood_glue_pu', Math.max(1, Math.ceil(ply / 4)), 'glue on every gusset of the stub posts (the nails carry the joint)');
  }
  carryUp(h, R, h.strips[0], { name: 'Eaves cladding (over the joist ends)', z0: h.H, z1: h.H + fl.depth + fl.foot, note: 'over the ceiling joist ends along the eaves' });
  b.end();
  b.infoLine(`Ceiling joists (ties)${fl.strip == null ? '' : `, roof strip ${fl.strip + 1}`}`, `45 × ${d} ${clsOf(h, d)} c/c ${fl.spacing}, ${fl.joists.length} joists across the house on the eaves walls${fl.joists.some((j) => j.sup.length > 2) ? ' and the walls along the ridge' : ''}, ${fl.joists.reduce((x, j) => x + j.joints.length, 0)} butt joints over walls; ${foot ? (fl.footPost ? `raised foot: a stub post (kortling) ${R.footPost.section.replace('x', ' × ')} with plywood gussets on each joist over the wall plate (the rafters ${foot} mm higher over the wall)` : `raised foot: heel block 45 × ${foot} on each joist end (the rafters ${foot} mm higher over the wall)`) : 'the rafter feet on the bevelled joist ends'}`);
  void CT;
}

/** A heel block (*fotklack*) on the end of joist a at the eaves of side sd: the rafter foot bears on its bevel. */
function heelBlock(h, fl, R, a, sd) {
  const { b, rules } = h, { F } = fl, s = h.strips[0], zT = h.H + fl.depth, f = fl.foot, CT = rules.framing.house_roof.ceiling_tie;
  const cw = sd < 0 ? s.c0 : s.c1, out = cw + sd * (f / R.tan), inn = cw - sd * CT.block_inside_mm;
  const poly = [[out, zT], [inn, zT], [inn, zT + f], [cw, zT + f]];
  b.part({ name: 'Heel block (fotklack)', role: ROLE.heelBlock, section: `45x${f}`, poly: poly.map(([c, z]) => F.xy(a, c, z)), n: F.xy(1, 0, 0), axis: F.xy(0, 1, 0), length: Math.abs(inn - out), groups: ['structural'], origin: 'rule:roof.heelBlock', element: `ceiling/heel/${Math.round(a)}/${sd}`, note: `on the joist end, in its plane: the rafter foot bears on its bevel; nailing plates on both faces to the joist, ${CT.block_inside_mm} mm in past the outside of the framing` });
  for (const side of [0, 1]) for (const { x, v } of R.plates.block.at) placePlate(b, { pos: F.xy(a + side * 45, cw - sd * x, zT + v), n: F.xy(side ? 1 : -1, 0, 0), axis: [0, 0, 1], nails: share(R.plates.block.nails, 2 * R.plates.block.n, side), note: `heel block – ceiling joist, ${R.plates.block.n} on each face, upright (the thrust goes from the block into the joist)` });
  for (const c of [cw - sd * 150, inn + sd * 60]) b.screw({ pos: F.xy(a + 22.5, c, zT + f), dir: [0, 0, -1], through: f, receive: fl.depth, penetration: 60, type: 'structural_screw_8', label: 'heel block – ceiling joist (from above)' });
}

/** Edge joists on the top plates of the gable walls, from eaves to eaves – at a step to a narrower strip only over the wall beside it; joined anywhere (they lie on the plate). */
function edgeJoists(h, fl, maxL) {
  const { b } = h, { F } = fl, s = h.strips[0], z0 = h.H, d = fl.depth;
  const runs = [[0, s.a0], [1, s.a1 - 45]].flatMap(([e, a]) => (s.ends[e]?.strip == null ? [[s.c0, s.c1]] : [[s.c0, s.ends[e].c0], [s.ends[e].c1, s.c1]].filter(([p, q]) => q - p > 100)).map((r, i) => ({ e, a, r, id: `${e}${i ? 'b' : ''}` })));
  for (const { e, a, r, id } of runs) for (let L = r[1] - r[0], n = Math.max(1, Math.ceil(L / maxL)), k = 0; k < n; k++) {
    const c0 = r[0] + (k * L) / n, c1 = r[0] + ((k + 1) * L) / n, p = F.xy(a, c0, z0), q = F.xy(a + 45, c1, z0 + d);
    b.box({ name: 'Edge joist (gable wall)', role: ROLE.edgeJoist, section: `45x${d}`, min: p.map((x, i) => Math.min(x, q[i])), max: p.map((x, i) => Math.max(x, q[i])), groups: ['structural'], origin: 'rule:roof.edgeJoist', element: `ceiling/edge/${fl.strip ? `${fl.strip}/` : ''}${id}/${k}`, note: 'on the top plate of the gable wall: carries the edge of the ceiling and the gable studs' });
    for (let c = c0 + 150; c < c1 - 100; c += 600) b.screw({ pos: F.xy(a + (e ? 1 : 44), c, z0 + 35), dir: norm(F.xy(e ? 0.35 : -0.35, 0, -0.94)), through: 37, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'edge joist – top plate (toe screws)' });
  }
}

/** Blocking between the joists on the top plate of each eaves wall (with a raised foot a second row between the heel blocks). */
function eavesBlocking(h, fl) {
  const { b } = h, { F } = fl, s = h.strips[0], z0 = h.H, d = fl.depth, f = fl.foot;
  // (at a step to the next roof strip there is no edge joist: the blocking ends on the last joist)
  const step = s.ends.map((x) => x?.strip != null), js = fl.joists.map((j) => [j.a, j.a + 45]), occ = [...(step[0] ? [] : [[s.a0 - 1, s.a0 + 45]]), ...js, ...(step[1] ? [] : [[s.a1 - 45, s.a1 + 1]])];
  for (const [side, c] of [[0, s.c0], [1, s.c1 - 45]]) for (let i = 0; i + 1 < occ.length; i++) {
    const g = fl.footPost ? h.rules.structure.site_truss.gusset_t : 0, a0 = occ[i][1] + (i > 0 || step[0] ? g : 0), a1 = occ[i + 1][0] - (i + 1 < occ.length - 1 || step[1] ? g : 0);
    if (a1 - a0 < 50) continue;
    // (between stub posts one stock depth up to their rise: it holds them sideways; the wind deflector closes above it)
    const fr = fl.footPost ? [...h.rules.framing.house_roof.ceiling_tie.foot_blocks].reverse().find((x) => x <= f) ?? f : f;
    for (const [z, hgt, name] of [[z0, d, 'Eaves blocking'], ...(f ? [[z0 + d, fr, 'Eaves blocking (raised foot)']] : [])]) {
      const p = F.xy(a0, c, z), q = F.xy(a1, c + 45, z + hgt);
      b.box({ name, role: ROLE.eavesBlocking, section: `45x${hgt}`, min: p.map((x, k) => Math.min(x, q[k])), max: p.map((x, k) => Math.max(x, q[k])), groups: ['structural'], origin: 'rule:roof.eavesBlocking', element: `ceiling/blocking/${side}/${Math.round(a0)}/${z - z0}`, note: name === 'Eaves blocking' ? 'between the ceiling joists on the top plate of the eaves wall' : 'between the heel blocks, on the eaves blocking, up to the rafters' });
      for (const [x, dir] of [[a0, 1], [a1, -1]]) b.screw({ pos: F.xy(x - dir * 45, c + 22.5, z + hgt / 2), dir: F.xy(dir, 0, 0), through: 45, receive: a1 - a0, penetration: 60, type: 'structural_screw_6', label: 'joist – eaves blocking (through the joist)', pair: true });
    }
  }
}

/**
 * The ceiling of the cold attic over the ceiling joists: plasterboard under the joists, the loose-fill on the ceiling up
 * to 50 mm under the rafters at the eaves; the depth over the inside face of the eaves walls reported (a warning
 * when it is less than the full depth). Fills out.chord / out.trussSpacing for the energy calculation. Returns the
 * inside area (m²). @param {any} h the roof context (H at the top of the joists)
 */
export function coldCeiling(h, R, out, inside) {
  const { b } = h, fl = R.tieInfo.fl, C = R.HR.ceiling, d = fl.depth, H0 = h.H - d, ins = C.insulation_mm, hi = fl.insideFace;
  // the loose-fill itself (shape, volume, wind deflectors, eaves detail): eavesInsulation in roof.js
  for (const s of h.strips) {
    const a0 = s.a0 + (s.ends[0] ? 0 : hi), a1 = s.a1 - (s.ends[1] ? 0 : hi), c0 = s.c0 + hi, c1 = s.c1 - hi;
    flatCeiling(b, R, [a0, a1, c0, c1], H0 - 28 - 13, out.hatch);
  }
  const under = out.loft && !out.loft.warm ? out.loft.floor * (ins - out.loft.insulation) / 1000 : 0;
  b.quantity('loose_fill_wool', (out.looseFill ?? 0) / 1e9 - under, `ceiling ${inside.toFixed(1)} m² × ${ins} mm between the ceiling joists and out over the wall plates (cold attic)${out.loft ? `, ${Math.round(out.loft.insulation)} mm under the loft floor` : ''}`);
  // the depth over the inside face of the eaves walls, 50 mm under the rafters (the ventilated gap)
  const at = (f) => Math.round(Math.max(0, Math.min(ins, d + f + hi * R.tan - 50 / R.ca)));
  const full = Math.round(Math.max(0, (ins - d - R.lift + 50 / R.ca) / R.tan));
  if (at(R.lift) < ins) {
    const post = R.roof.footKind === 'post', CT = h.rules.framing.house_roof.ceiling_tie, need = (post ? CT.foot_posts : CT.foot_blocks).find((x) => at(x) >= ins);
    b.message('warning', `Insulation at the eaves: ${at(R.lift)} mm of ${ins} mm loose-fill over the inside face of the eaves walls (50 mm under the rafters)${R.lift ? ` with the raised foot of ${R.lift} mm` : ''}; ${need && need > R.lift ? `a raised foot (${post ? 'stub posts' : 'heel block'}) of ${need} mm gives the full depth${!post && need / R.tan + 50 > R.roof.overhang ? ` with an eaves overhang of at least ${Math.ceil((need / R.tan + 50) / 10) * 10} mm` : ''}` : 'a larger raised foot would need more overhang'} – or accept the thinner insulation at the eaves (the energy rules count the average U).`, 'roof.eaves');
  }
  b.infoLine('Insulation at the eaves', `${at(R.lift)} mm of ${ins} mm over the inside face of the eaves walls${R.lift ? ` with the raised foot of ${R.lift} mm (${at(0)} mm without it)` : ''}; full depth ${full} mm in from the outside of the framing`);
  out.chord = d; out.chordName = 'ceiling joists'; out.trussSpacing = fl.spacing; out.eavesInsulation = at(R.lift);
  // the strip inside the eaves walls where the loose-fill is thinner than full depth: an element of its own (physics.js)
  const wS = Math.max(0, full - hi), lE = h.strips.reduce((x, st) => x + 2 * (st.a1 - st.a0), 0);
  if (wS > 0) out.eavesStrip = { A: (lE * wS) / 1e6, d0: at(R.lift), w: Math.round(wS) };
}
