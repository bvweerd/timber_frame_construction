// Construction details at 1:10 (sheets D-02 and D-03): the eaves, the gable at the roof, the foot of the wall on the
// slab and the window. Each is a crop of the generated model, cut between two studs and two trusses, so it shows what is
// built; the membranes, tapes and seals that the model holds as quantities only are drawn on it as lines, and numbered
// balloons with a list under the detail name every part. Practice where the rules name no source (docs/variants.md,
// Details); the engineer and the makers' instructions decide. Pure; SVG strings with data-s for the sheets.
import { existingDetails } from './existingdetails.js';
import { loftDetails } from './loftdetails.js';
import { cut, project, bbox } from './project2d.js';
import { ROLE, STUDS, TRUSS } from '../core/roles.js';
import { WOOD, WARM, BLUE, RED, GREEN, mapped, dot, crop, pl, area, rect, frameAcross, clearCut, layerAt, wallOn } from './detailkit.js';
import { structureDetails } from './structuredetails.js';
import { junctionDetails } from './junctiondetails.js';
import { foundationDetails } from './foundationdetails.js';
import { kneeWall } from './kneedetail.js';
import { roofDetails, coldEaves } from './roofdetails.js';
import { carportDetails } from './carportdrawing.js';
import { shedDetails } from './sheddetails.js';
import { wallDetails } from './walldetails.js';

const ON_ROOF = new Set([ROLE.roofLadder, ROLE.snowGuard, ROLE.ridgeCap, ROLE.ridgeBatten]);      // further along the roof: not part of a detail

/** Eaves (takfot) of a cold attic over trusses. */
function eaves(model, t) {
  const L = model.layout, E = L.eavesDetail, tv = mapped(t);
  if (E?.sloping) return slopingEaves(model, t);
  if (!E) return coldEaves(model, t, finish);
  const w = E && wallOn(L, E.across, E.c0); if (!w) return null;
  const F = frameAcross(L.wallAxes[w]), c = clearCut(model, w, F, 2400); if (c == null) return null;
  const { H, c0, hi, tan, ca, lift, hT, gap } = E, zU = (x) => H + lift + (x - c0) * tan, zT = (x) => zU(x) + hT / ca, zI = (x) => zT(x) - gap / ca;
  const vb = layerAt(model, F, c, H - 200, ROLE.vapourBarrier, c0)?.[0] ?? c0 + hi, cl = layerAt(model, F, c, H - 200, ROLE.cladding, c0)?.[0] ?? c0 - 59;
  const post = (L.roofFrame ?? []).some((f) => f.cold?.post), tie = !!E.tie, ROOF = tie ? new Set([ROLE.rafter, ROLE.ceilingJoist, ROLE.heelBlock, ROLE.collar]) : TRUSS;      // rafter pairs on ceiling joists, or trusses
  const truss = [...model.shapes, ...model.parts].filter((d) => ROOF.has(d.role)).map((d) => ({ d, m: project(d, F).mid })).filter((x) => x.m > c).sort((a, b) => a.m - b.m), near = truss[0]?.m;
  const x1 = c0 + (lift > 200 ? 620 : 1050), zTop = Math.max(zT(x1) + 160, H + E.ins + 120), zc = H + lift;
  const cx = Math.min(c0 + 620, x1 - 420);
  const fin = finish(model, t, { E, zT, end: hT / ca, cl, low: H - 290 });
  return { title: `${t('Eaves (takfot)')}`, F, c, minW: 700, box: [c0 - E.ov - 90, H - 330, x1, zTop], hide: (d) => ON_ROOF.has(d.role), beyond: (d) => ROOF.has(d.role) && near != null && Math.abs(project(d, F).mid - near) < (tie ? 130 : 60),
    marks: (g) => [
      lift > 0 ? rect(g, c0 - 37, H, c0 - 9, zc, '#fff') + rect(g, c0 - 9, H, c0, zc, '#e9e4da') : '',
      pl(g, [[vb, H - 600], [vb, H], [x1 + 10, H]], BLUE, 2.2), pl(g, [[vb + 6, H - 206], [vb + 6, H - 7], [vb + 206, H - 7]], BLUE, 1.2, '4 2'),
      pl(g, [[c0 - E.ov - 20, zT(c0 - E.ov - 20) + 30], [x1 + 10, zT(x1 + 10) + 30]], GREEN, 1.4),
      fin.marks(g), fin.boxed ? '' : pl(g, [[cl, zc], [cl, zT(cl)]], RED, 2, '2 2'),
      `<line x1="${g.X(cl - 90)}" y1="${g.Z(zT(cl - 90) - 40)}" x2="${g.X(c0 + 520)}" y2="${g.Z(zT(c0 + 520) - 26)}" stroke="${RED}" stroke-width="1" stroke-dasharray="6 3"/><path d="M ${g.P([c0 + 520, zT(c0 + 520) - 26])} l -8 0 l 5 7 z" fill="${RED}"/>`,
      // the depth of the loose-fill over the inside of the wall
      `<line x1="${g.X(c0 + hi)}" y1="${g.Z(H)}" x2="${g.X(c0 + hi)}" y2="${g.Z(Math.min(H + E.ins, zI(c0 + hi)))}" stroke="#222" stroke-width="0.7"/><text x="${g.X(c0 + hi) + 4}" y="${g.Z(H + 60)}" paint-order="stroke" stroke="#fff" stroke-width="3">${Math.round(Math.min(E.ins, zI(c0 + hi) - H))}</text>`,
      `<line x1="${g.X(cx + 330)}" y1="${g.Z(H)}" x2="${g.X(cx + 330)}" y2="${g.Z(Math.min(H + E.ins, zI(cx + 330)))}" stroke="#222" stroke-width="0.7"/><text x="${g.X(cx + 330) + 4}" y="${g.Z(H + 60)}" paint-order="stroke" stroke="#fff" stroke-width="3">${Math.round(Math.min(E.ins, zI(cx + 330) - H))}</text>`,
    ].join(''),
    notes: [
      { at: [c0 + 400, zT(c0 + 400) + 80], to: [c0 + 330, zT(c0 + 330) + 250], text: tv('roof covering on battens and counter battens c/c 600 (also between trusses c/c 1200), underlay (green) on råspont 23') },
      { at: [c0 + 140, zI(c0 + 140)], to: [c0 + 30, zT(c0 + 30) + 270], text: tie ? tv('wind deflector (vindavledare) between the rafters, {gap} mm ventilation gap to the råspont, to {a} mm over the loose-fill', { gap, a: E.above }) : tv('wind deflector (vindavledare) between the trusses, {gap} mm ventilation gap to the råspont, to {a} mm over the loose-fill', { gap, a: E.above }) },
      { at: [c0 - 2, H + lift + 40], to: [c0 - 230, zT(c0 - 230) + 220], text: lift > 0 && tie && post ? t('wind barrier and cladding carried up over the blocking between the ceiling joists and the stub posts; the deflector folded down to it and taped – no air into the wool') : lift > 0 && tie ? t('wind barrier and cladding carried up over the blocking between the ceiling joists and the heel blocks; the deflector folded down to it and taped – no air into the wool') : lift > 0 ? t('wind barrier and cladding carried up over the heel posts; the deflector folded down to it and taped – no air into the wool') : t('the deflector folded down to the wind barrier of the wall and taped to it – no air into the wool') },
      ...(fin.boxed ? [] : [{ at: [cl, (zc + zT(cl)) / 2], to: [cl - 190, H - 40], text: tie ? t('eaves ventilation strip with insect mesh between the rafters (red: the air into the attic)') : t('eaves ventilation strip with insect mesh between the trusses (red: the air into the attic)') }]), ...fin.notes,
      { at: [Math.min(c0 + hi + 330, x1 - 190), H + 110], to: [Math.min(c0 + hi + 420, x1 - 100), H + 230], text: tv('loose-fill mineral wool {ins} mm, out over the wall plate to the deflector', { ins: E.ins }) },
      { at: [vb + 120, H], to: [Math.min(vb + 330, x1 - 170), H - 130], text: t('vapour barrier (ångspärr, blue) of the wall lapped at least 200 mm with that of the ceiling and taped, unbroken behind the service cavity') },
      { at: [Math.min(c0 + hi + 480, x1 - 60), H - 35], to: [Math.min(c0 + hi + 480, x1 - 60), H - 200], text: t('ceiling battens 28 × 70 c/c 300, plasterboard 13') },
      { at: [c0 + 60, H - 22], to: [c0 - 190, H - 220], text: tie && post ? t('top plate; an anchor at every ceiling joist (dashed: the joist, the stub post with its gussets and the rafter behind the cut)') : tie ? t('top plate; an anchor at every ceiling joist (dashed: the joist, the heel block and the rafter behind the cut)') : t('top plate; a truss anchor at every truss (dashed: the truss behind the cut)') },
    ] };
}

/** The outside finish of the eaves (eavesfinish.js): the flashing on the råspont, the mesh, and what the note says.
 * @param {any} model @param {any} t @param {any} o the detail E, the top of the rafters zT(x), the height of their plumb end, the outside of the cladding cl, the lowest place of a note */
function finish(model, t, { E, zT, end, cl, low }) {
  const X = model.layout.eavesFinish, tv = mapped(t), ce = E.c0 - E.ov;
  if (!X) return { marks: () => '', notes: [] };
  const zb = (x) => (X.level ?? zT(x) - end) - 11;
  return { boxed: X.boxed,
    marks: (g) => (X.flashed ? pl(g, [[ce + 90, zT(ce + 90) + 30], [ce - 24, zT(ce - 24) + 30], [ce - 24, zT(ce) - 40]], '#111', 2.4) : '') + (X.boxed ? pl(g, [[cl - X.gap - 12, zb(cl - X.gap)], [cl, zb(cl)]], RED, 2.4, '2 2') : ''),
    notes: [
      ...(X.flashed ? [{ at: [ce - 24, zT(ce) - 10], to: [ce - 45, zT(ce) + 190], text: t('eaves flashing (fotplåt, black) on the råspont under the edge of the underlay, down into the gutter; fascia board 22 × 145') }] : []),
      X.boxed ? { at: [ce + E.ov * 0.4, zb(ce + E.ov * 0.4)], to: [ce + 30, Math.max(low, zT(ce) - end - 200)], text: X.level != null ? tv('boxed-in eaves, level: boards 22 × 120 on a frame 45 × 70 under the joist ends that stick out past the wall, the fascia down to them, {gap} mm ventilation gap with mesh at the cladding', { gap: X.gap }) : tv('boxed-in eaves: boards 22 × 120 under the rafter ends, fitted round what sticks out under them, {gap} mm ventilation gap with mesh at the cladding', { gap: X.gap }) }
        : { at: [ce + E.ov * 0.4, zT(ce + E.ov * 0.4)], to: [ce + 30, Math.max(low, zT(ce) - end - 200)], text: t('open eaves: the råspont in sight, planed side down, painted with the rafter ends') },
    ] };
}

/** What the eaves detail of a sloping ceiling is not cut through. */
const SLOPE_FRAMING = new Set([...STUDS, ROLE.rafter, ROLE.dormerRafter, ROLE.dormerCovering, ROLE.purlin, ROLE.purlinPost, ROLE.collar, ROLE.collarBrace, ROLE.trimmer, ROLE.trimmerJoist, ROLE.header, ROLE.headerJoist, ROLE.joist, ROLE.ceilingJoist, ROLE.heelBlock, ROLE.tailJoist, ...TRUSS]);

/** Eaves of a roof insulated between the rafters (a ridge beam or the floor as tie), cut between two rafters. */
function slopingEaves(model, t) {
  const L = model.layout, E = L.eavesDetail, tv = mapped(t), { H, c0, hi, tan, ca, lift, hT, sloping: th, gap } = E;
  const w = wallOn(L, E.across, c0) ?? wallOn(L, E.across, c0 + hi); if (!w) return null;
  const F = frameAcross(L.wallAxes[w]), o = dot(L.wallAxes[w].o, F.n);
  const busy = [...model.parts, ...model.shapes].filter((d) => SLOPE_FRAMING.has(d.role));
  const faces = [...model.shapes].filter((d) => d.layer === 'cladding');      // the front of a dormer: not through it (the far side of the house – a knee wall – does not count)
  let c = null;
  for (let u = 900; u < (L.lengths?.[w] ?? 0) - 900 && c == null; u += 25) if (!busy.some((d) => cut(d, F, o + u).some((p) => p[0] > c0 - 200 && p[0] < c0 + 700 && p[1] > H - 330)) && !faces.some((d) => cut(d, F, o + u).some((p) => p[1] > H + 700 && p[0] < c0 + 3000))) c = o + u;
  if (c == null) return null;
  // the top of the wall: under the floor when that is the tie of the rafters
  const Hw = Math.max(...model.parts.filter((d) => d.role === ROLE.topPlate).map((d) => cut(d, F, c)).filter((p) => p.length).map((p) => bbox([p])).filter((b) => b[0] > c0 - 100 && b[0] < c0 + 100 && b[3] < H + 5).map((b) => b[3]), H - 600);
  const zU = (x) => H + lift + (x - c0) * tan, zT = (x) => zU(x) + hT / ca, x1 = c0 + (E.attic ? 760 : 900), vb = layerAt(model, F, c, Hw - 100, ROLE.vapourBarrier, c0)?.[0] ?? c0 + hi, inn = layerAt(model, F, c, Hw - 100, ROLE.plasterboard, c0)?.[1] ?? c0 + hi, cl = layerAt(model, F, c, Hw - 100, ROLE.cladding, c0)?.[0] ?? c0 - 59;
  const sl = (d, a, b) => [[a, zU(a) - d / ca], [b, zU(b) - d / ca]];
  const chord = new Set([ROLE.rafter, ROLE.trussTopChord]), rafter = [...model.parts, ...model.shapes].filter((d) => chord.has(d.role)).map((d) => ({ d, m: project(d, F).mid })).filter((x) => x.m > c).sort((a, b) => a.m - b.m)[0]?.m;
  // an insulated attic: the barrier lies under the cross-battened layer; where that comes down on the floor, on its sheet
  const at = E.attic, zV = (x) => zU(x) - (at?.D2 ?? 0) / ca, xK = at ? c0 + at.edge : 0, xL = Math.max(vb, c0 + (22 + 41 / ca - lift) / tan);      // the lining of the slope, inside the barrier, over the floor sheet
  const wrapVb = at && zV(vb) < H ? [[vb, Hw - 600], [vb, H], [c0 + (at.D2 / ca - lift) / tan, H], [x1 + 10, zV(x1 + 10)]] : [[vb, Hw - 600], [vb, zV(vb)], [x1 + 10, zV(x1 + 10)]];
  const fin = finish(model, t, { E, zT, end: hT / ca, cl, low: Hw - (at ? 190 : 290) });
  return { title: t('Eaves of the insulated roof (takfot)'), F, c, minW: 700, box: [c0 - E.ov - 90, Hw - (at ? 230 : 330), x1, zT(x1) + (at ? 80 : 130)], hide: (d) => ON_ROOF.has(d.role), beyond: (d) => (chord.has(d.role) || d.role === ROLE.heelBlock || (E.tie && (d.role === ROLE.joist || d.role === ROLE.ceilingJoist || d.role === ROLE.trussBottomChord))) && rafter != null && Math.abs(project(d, F).mid - rafter) < (E.tie ? 60 : 30),
    marks: (g) => [
      at ? area(g, [[c0 + 45, H], [vb, H], [vb, zU(vb)], [c0 + 45, zU(c0 + 45)]], WARM, '#222', 0.4) + rect(g, xK, H, x1 + 10, H + at.floor, '#d8c29a') : E.tie ? rect(g, c0 + 45, Hw, vb, H, WARM) + area(g, [[c0, H], [vb, H], [vb, zU(vb)]], WARM, '#222', 0.4) + area(g, [...sl(28, xL, x1 + 10), ...sl(41, xL, x1 + 10).reverse()], '#f2f2ee') + (zU(xL) - 41 / ca > H + 60 ? rect(g, xL, H + 22, xL + 13, zU(xL) - 41 / ca, '#f2f2ee') : '') : area(g, [...sl(28, inn, x1 + 10), ...sl(41, inn, x1 + 10).reverse()], '#f2f2ee'),
      pl(g, wrapVb, BLUE, 2.2),
      pl(g, [[c0 - 4, Hw - 60], [c0 - 4, zU(c0) + (th + 2) / ca]], GREEN, 3), pl(g, [[c0 - 4, zU(c0) + (th + 2) / ca], [x1 + 10, zU(x1 + 10) + (th + 2) / ca]], GREEN, 1.6),
      fin.marks(g), fin.boxed ? '' : pl(g, [[cl, E.tie ? zU(cl) : H + lift], [cl, zT(cl)]], RED, 2, '2 2'),
      `<line x1="${g.X(cl - 90)}" y1="${g.Z(zT(cl - 90) - 22)}" x2="${g.X(c0 + 520)}" y2="${g.Z(zT(c0 + 520) - 22)}" stroke="${RED}" stroke-width="1" stroke-dasharray="6 3"/><path d="M ${g.P([c0 + 520, zT(c0 + 520) - 22])} l -8 0 l 5 7 z" fill="${RED}"/>`,
    ].join(''),
    notes: [
      { at: [c0 + 330, zT(c0 + 330) + 80], to: [c0 + 230, zT(c0 + 230) + 280], text: t('roof covering on battens and counter battens c/c 600 (also between trusses c/c 1200), underlay on råspont 23') },
      { at: [c0 + 420, zU(c0 + 420) + (th + 2) / ca], to: [c0 + 40, zT(c0 + 40) + 260], text: tv('wind-tight board or deflector (vindavledare, green) between the rafters over the wool, {gap} mm ventilation gap to the råspont, folded down to the wind barrier of the wall and taped', { gap }) },
      { at: [c0 + 560, zU(c0 + 560) + th / 2 / ca], to: at ? [c0 + 470, zU(c0 + 470) - 215] : [c0 + 690, zU(c0 + 690) - 170], text: tv('mineral wool {th} mm between the rafters, over the wall plate to the wind barrier', { th }) },
      { at: at ? [vb, H + 90] : [vb + 130, zU(vb + 130)], to: [vb + 210, Hw - (at ? 90 : 170)], text: at ? t('vapour barrier (ångspärr, blue) of the wall in strips between the joists, inside the wool at their ends, taped to the joists and the heel blocks; from there up under the cross-battened layer') : E.tie ? t('vapour barrier (ångspärr, blue) under the rafters, strips between the joists at the end of the floor, inside the insulation there, taped to the joists, the wall and the roof') : t('vapour barrier (ångspärr, blue) of the wall lapped at least 200 mm with that of the sloping ceiling and taped, unbroken behind the service cavity') },
      ...(fin.boxed ? [] : [{ at: [cl, (zU(cl) + zT(cl)) / 2], to: [cl - 190, Hw - 40], text: t('eaves ventilation strip with insect mesh between the rafters (red: the air to the ridge)') }]), ...fin.notes,
      ...(at ? [
        { at: [x1 - 130, zU(x1 - 130) - at.D2 / 2 / ca], to: [x1 - 60, zU(x1 - 60) - at.D2 / ca - 170], text: tv('cross battens 45 × {d} under the rafters with mineral wool between them, plasterboard 13 inside', { d: at.D2 }) },
        { at: [c0 + 110, H - at.depth / 2], to: [c0 + 330, Hw - 185], text: t('mineral wool between the joist ends, from the eaves blocking to the inside of the wall: no cold strip over the wall plate') },
        { at: [x1 - 60, H + at.floor / 2], to: [x1 - 40, H - 120], text: tv('floor chipboard {t} on the ceiling joists of the storage attic; the ceiling of the room under them without insulation', { t: at.floor }) },
        ...(at.knee > 20 ? [{ at: [xK + 6, H + at.floor + at.knee / 2], to: [Math.min(xK + 150, x1 - 45), H + at.floor + 60], text: tv('low lining {k} mm high (fotskiva) on battens on the ends of the heel blocks: the floor starts there, warm air behind it', { k: Math.round(at.knee) }) }] : []),
      ] : [{ at: [x1 - 130, zU(x1 - 130) - 35 / ca], to: [x1 - 90, zU(x1 - 90) - 190], text: t('ceiling battens 28 × 70 c/c 300, plasterboard 13') }]),
      { at: [c0 + 60, Hw - 22], to: [c0 - 190, Hw - (at ? 185 : 230)], text: E.tie ? t('top plate; a joist anchor at every joist (dashed: the joist and the rafter foot on its end, behind the cut); the cladding fitted round the joist ends up to the rafters') : E.notch ? t('top plate; every rafter notched (hak) on it, with a rafter anchor (drawn on its own under Construction details); the cladding fitted round the rafters') : t('top plate; at every rafter a bevelled seat and a rafter anchor (dashed: behind the cut; drawn on its own under Construction details)') },
    ] };
}

/** Gable wall and verge at the roof over a cold attic. */
function gable(model, t) {
  const L = model.layout, E = L.eavesDetail, tv = mapped(t);
  if (!E?.open || E.sloping) return null;
  const w = wallOn(L, E.along, E.a0); if (!w) return null;
  const A = L.wallAxes[w], F = frameAcross(A), o = dot(A.o, F.n), sgn = 1;
  // about 1.5 m in from the eaves: the roof is still low enough for the detail
  const len = L.lengths?.[w] ?? 0, up = (c) => { const p = Math.min(Math.abs(c - o), Math.abs(o + len - c)); return p * E.tan; };
  let c = null;
  for (let u = 900; u < Math.min(len / 2, 2600); u += 25) {
    if ((L.openings[w] ?? []).some((x) => u > x.u0 - 200 && u < x.u1 + 200)) continue;
    if (model.parts.concat(model.shapes).some((d) => (STUDS.has(d.role) || [ROLE.trussWeb, ROLE.trussHeelPost, ROLE.trussHeelDiagonal].includes(d.role)) && cut(d, F, o + sgn * u).some((p) => p[0] < E.a0 + 700 && p[0] > E.a0 - 100))) continue;
    c = o + u; break;
  }
  if (c == null) return null;
  const { H, hi, ins, lift, hT, ca } = E, x0 = E.a0, zR = H + lift + up(c), vb = layerAt(model, F, c, H - 200, ROLE.vapourBarrier, x0)?.[0] ?? x0 + hi, cl = layerAt(model, F, c, H - 200, ROLE.cladding, x0)?.[0] ?? x0 - 59;
  const top = Math.max(zR + hT / ca + 170, H + ins + 120), zv = zR + hT / ca, verge = Math.min(...[...model.shapes].filter((d) => d.role === ROLE.roofBoarding).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])[0]));
  return { title: t('Gable wall and verge (gavel, vindskiva)'), F, c, box: [x0 - 480, H - 330, x0 + 1050, top], hide: (d) => d.role === ROLE.windDeflector || ON_ROOF.has(d.role),
    marks: (g) => [rect(g, x0 - 37, H, x0 - 9, zv, '#fff'), rect(g, x0 - 9, H, x0, zv, '#e9e4da'), rect(g, verge - 22, zv - 122 / ca, verge, zv + 23 / ca, WOOD), pl(g, [[verge + 20, zv + 30], [verge - 30, zv + 30], [verge - 30, zv - 10]], RED, 2), rect(g, verge, zv - 70 / ca, verge + 45, zv, WOOD), ...(L.eavesFinish?.boxed ? [rect(g, cl - 65, zv - 70 / ca, cl - 20, zv, WOOD), rect(g, verge, zv - 92 / ca, cl - 20, zv - 70 / ca, '#f1ede4')] : []), pl(g, [[vb, H - 600], [vb, H], [x0 + 1100, H]], BLUE, 2.2), pl(g, [[vb + 6, H - 206], [vb + 6, H - 7], [vb + 206, H - 7]], BLUE, 1.2, '4 2')].join(''),
    notes: [
      { at: [x0 + 500, zR + hT / ca + 60], to: [x0 + 500, top - 21], text: t('roof covering on battens and counter battens, underlay on råspont 23, out over the gable as the verge') },
      { at: [x0 + 22, H + 30], to: [x0 + 330, H + ins + 60], text: E.tie ? t('gable rafters on the edge joist, studs c/c 600 between them') : t('gable truss with studs c/c 600 on the top plate') },
      { at: [cl + 11, H + 200], to: [x0 - 300, H + 260], text: t('gable cladding and wind barrier (vindskydd) past the joint, over the edge of the wall below') },
      { at: [x0 + 160, H + 90], to: [x0 + 520, H + 200], text: tv('loose-fill {ins} mm out over the top plate to the wind barrier of the gable', { ins }) },
      { at: [vb + 120, H], to: [vb + 330, H - 130], text: t('vapour barrier (ångspärr, blue) of the wall lapped at least 200 mm with that of the ceiling and taped, unbroken behind the service cavity') },
      { at: [verge - 11, zv - 100], to: [verge - 60, zv - 220], text: L.eavesFinish?.boxed ? t('barge board (vindskiva) 22 × 145 with the drip edge over it, on a batten 45 × 70 under the råspont; boards 22 × 120 under the overhang to a second batten, 20 mm ventilation gap with mesh at the cladding') : t('barge board (vindskiva) 22 × 145 with the drip edge over it, on a batten 45 × 70 under the råspont; the råspont in sight under the overhang, painted') },
      { at: [x0 + 80, H - 22], to: [x0 - 260, H - 180], text: t('top plate and wall as in the detail of the eaves') },
      ...model.shapes.filter((d) => d.role === ROLE.facadeFlashing).map((d) => cut(d, F, c)).filter((q) => q.length && Math.abs(bbox([q])[0] - x0) < 250 && Math.abs(bbox([q])[1] - H) < 400).slice(0, 1).map((q) => { const [bx0, by0, , by1] = bbox([q]); return { at: [bx0 + 4, (by0 + by1) / 2], to: [x0 - 330, H + 140], text: t('drip flashing (droppbleck) over the level joint between the wall and the gable cladding, up behind the boards above') }; }),
    ] };
}

/** Foot of the exterior wall on the slab. */
function foot(model, t) {
  const L = model.layout, S = L.slab;
  if (!S?.edge || !model.shapes.some((d) => d.role === ROLE.slab)) return null;
  // the first exterior wall with a place clear of openings and studs
  const cuts = Object.keys(L.wallAxes).filter((k) => L.exterior[k] && L.wallAxes[k].o[2] === 0).map((k) => ({ k, c: clearCut(model, k, frameAcross(L.wallAxes[k]), 2400) })).filter((x) => x.c != null);
  if (!cuts.length) return null;
  const { k: w, c } = cuts[0], A = L.wallAxes[w], F = frameAcross(A), o = dot(A.o, F.r);
  const tv = mapped(t), [ew, ed] = S.edge, zg = L.groundZ, eps = model.shapes.filter((d) => d.role === ROLE.groundInsulation).map((d) => bbox([cut(d, F, c).length ? cut(d, F, c) : [[0, 0]]])).sort((a, b) => a[1] - b[1])[0], zb = eps?.[1] ?? -400;
  const vb = layerAt(model, F, c, 300, ROLE.vapourBarrier, o)?.[0], bp = bbox(model.parts.filter((d) => d.role === ROLE.bottomPlate).map((d) => cut(d, F, c)).filter((p) => p.length && Math.abs(bbox([p])[0] - o) < 5 && bbox([p])[1] < 5)), td = Number.isFinite(bp[2]) ? bp[2] - o : 195, inn = layerAt(model, F, c, 300, ROLE.plasterboard, o)?.[1] ?? layerAt(model, F, c, 300, ROLE.bracingSheet, o)?.[1] ?? o + td, edge = 100;
  return { title: t('Foot of the wall on the slab (sockel)'), F, c, box: [o - 480, zb - 260, o + 1050, 480],
    under: (g) => rect(g, o - 500, zb - 270, o + 1060, zg, '#e7dfd0', 'none') + rect(g, o - edge - 120, zb - 150, o + 1060, zb, '#d8d0c4') + area(g, [[o - edge, zb], [o, zb], [o, -5], [o - 60, -5], [o - edge, -30]], '#dfe9f7'),
    marks: (g) => [
      rect(g, o, -ed, o + ew, 0, '#c9c9c9'), pl(g, [[o + ew, -100], [o + ew, -1]], '#c9c9c9', 2),
      ...[[o + 50, -ed + 50], [o + ew - 50, -ed + 50], [o + 50, -50], [o + ew - 50, -50]].map((p) => `<circle cx="${g.X(p[0])}" cy="${g.Z(p[1])}" r="2.4" fill="#222"/>`),
      pl(g, [[o + ew + 20, -50], [o + 1060, -50]], '#222', 1, '7 3'),
      pl(g, [[o, 3], [o + td, 3]], GREEN, 3), vb == null ? '' : pl(g, [[vb, 500], [vb, 4], [vb + 60, 4]], BLUE, 2.2),
      pl(g, [[o - 500, zg], [o - edge, zg]], '#222', 2),
      pl(g, [[o + td / 2, 60], [o + td / 2, -90]], '#222', 2.4),
      rect(g, inn, 0, o + 1060, 15, '#fff'),
    ].join(''),
    notes: [
      { at: [o - 45, 120], to: [o - 250, 330], text: t('cladding on battens 28 × 70, open at the bottom behind an insect mesh: the ventilated cavity') },
      { at: [o - 5, 60], to: [o - 330, 200], text: t('wind barrier down over the edge of the bottom plate') },
      { at: [o + td * 0.77, 3], to: [o + 470, 110], text: t('sill seal (syllisolering, green) under the bottom plate') },
      { at: [o + td / 2, 50], to: [o + 480, 230], text: tv('expansion bolt M10 × 120 through the bottom plate, at most {s} c/c (K sheets)', { s: 1200 }) },
      ...(vb == null ? [] : [{ at: [vb, 260], to: [Math.max(vb, inn) + 150, 400], text: t('vapour barrier (ångspärr, blue) folded in and sealed to the slab') }]),
      { at: [o - edge / 2, -200], to: [o - 330, -260 < zg - 60 ? -260 : zg - 90], text: tv('edge element of EPS (kantelement) {e} mm with a rendered face, its top bevelled in front of the cladding so that no water stands on it, the slab edge {w} × {d} in it (product; the engineer decides the reinforcement)', { e: edge, w: ew, d: ed }) },
      { at: [o + 650, -55], to: [o + 800, 120], text: t('concrete slab 100 with mesh, floor finish on it') },
      { at: [o + 700, (zb - 100) / 2], to: [o + 900, (zb - 100) / 2 - 60], text: tv('EPS under the slab {n} mm in staggered layers, {e} under the thickened edge (by calculation)', { n: Math.round(-100 - zb), e: S.edgeEps ?? 'S100' }) },
      { at: [o + 500, zb - 75], to: [o + 760, zb - 190], text: tv('capillary-breaking crushed stone (makadam) {n} on geotextile, drain beside it', { n: S.ground?.stone ?? 150 }) },
      { at: [o - 380, zg], to: [o - 400, zg + 110], text: tv(-zg < 300 ? 'ground {z} mm under the floor, falling away from the house at least 1:20 over 3 m; paving or a deck against the wall splashes: at least 300 mm under the cladding there, or a strip of gravel (practice)' : 'ground {z} mm under the floor, falling away from the house at least 1:20 over 3 m', { z: Math.round(-zg) }) },
    ] };
}

/**
 * Window: sill and head in one vertical section, the glass between them broken out. The joint in the order of the
 * Swedish installation guides (Fönster & Dörrar Montage Underhåll, SP Fönster/branch, 2 stegstätning; Nordiska
 * Fönster monteringsanvisning): outside drained and ventilated, strip insulation, inside airtight; flashings over
 * whatever is under them and behind the wind barrier.
 */
function windowDetail(model, t) {
  const L = model.layout;
  let w = null, o = null;
  for (const k of Object.keys(L.wallAxes)) if (!o && L.exterior[k]) { o = (L.openings[k] ?? []).find((x) => x.kind === 'window' && !x.gable && x.z1 - x.z0 > 500); if (o) w = k; }
  if (!o) return null;
  const cold = !model.quantities.has('window_board'), A = L.wallAxes[w], F = frameAcross(A), out = dot(A.o, F.r), base = A.o[2], mid = (o.u0 + o.u1) / 2;
  // just before a short stud over or under the window, so that it shows behind the cut
  const cu = (model.members?.get(w) ?? []).filter((m) => [ROLE.crippleStud, ROLE.sillCripple].includes(m.role) && m.u0 > o.u0 + 100 && m.u1 < o.u1).map((m) => m.u0 - 40).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0];
  const c = dot(A.o, F.n) + (cu ?? mid + 40);
  const z0 = base + o.z0, z1 = base + o.z1, cl = layerAt(model, F, c, z0 - 60, ROLE.cladding, out)?.[0] ?? out - 59, inn = layerAt(model, F, c, z0 - 60, ROLE.plasterboard, out)?.[1] ?? layerAt(model, F, c, z0 - 60, ROLE.bracingSheet, out)?.[1] ?? out + 195, vb = layerAt(model, F, c, z0 - 60, ROLE.vapourBarrier, out)?.[0] ?? null;
  // the head moved down by `gone` (the glass broken out): the model is cut twice
  const gap = 520, gone = Math.max(0, z1 - z0 - gap), k0 = out - 10, k1 = k0 + 115, zm = z0 + gap / 2;
  // just behind the section: the short studs over and under the window and the battens of the cavity – what holds the
  // members on the flat and the cladding, which would seem to float in a cut between two studs
  const BEHIND = new Set([ROLE.crippleStud, ROLE.sillCripple, ROLE.cavityBatten]), behind = (d) => { if (!BEHIND.has(d.role) || cut(d, F, c).length) return false; const q = project(d, F), x = q.mid - c; const zs = [...d.bottom, ...d.top].map((v) => v[2]); return x > 0 && x < 620 && !(Math.min(...zs) < z0 - 1 && Math.max(...zs) > z1 + 1) && q.poly.every(([u]) => u > cl - 5 && u < inn + 5); };
  const shifted = { ...model, parts: split(model.parts), shapes: split(model.shapes) };
  function split(list) {
    return list.filter((d) => !d.hardware && d.role !== ROLE.casing && d.role !== ROLE.coverBatten && (cut(d, F, c).length || behind(d))).map((d) => {
      const move = (p) => (p[2] > (z0 + z1) / 2 ? [p[0], p[1], p[2] - gone] : p);
      return { ...d, bottom: d.bottom.map(move), top: d.top.map(move) };
    });
  }
  // under a cold attic the vapour barrier of the wall joins that of the ceiling; under an upper floor it goes on up
  const zh = z1 - gone, cap = inn + 12, flat = (L.storeys?.length ?? 1) < 2 && !['ridge_beam', 'rafter_tie', 'attic_truss'].includes(L.roofFrame?.[0]?.kind), top = base + (L.storeys?.[0]?.H ?? 2500) - gone;
  // the cladding (cl … cb), the ventilated cavity (cb … cw) and the drained channel of the joint outside the strip
  // insulation (k0 … kd); cladding and battens end above the head flashing, a casing board closes the joint under it
  const cb = cl + 22, cw = out - 9, kd = k0 + 28, zc = zh + 104;
  // the header as it stands in the cut, and is there wool in this wall?
  const wool = layerAt(model, F, c, z0 - 60, ROLE.insulation, out) != null, hq = bbox(shifted.parts.filter((d) => d.role === ROLE.header).map((d) => cut(d, F, c)).filter((p) => p.length && bbox([p])[1] > zh - 5 && bbox([p])[1] < zh + 700 && Math.abs(bbox([p])[0] - out) < 400).sort((p, q) => bbox([q])[0] - bbox([p])[0]).slice(0, 1));
  const sw = o.header?.sandwich, inner = sw ? 45 * (o.header.plies ?? 2) + sw.core - 22 : 150;
  return { model: shifted, title: t('Window: head and sill'), F, c, minW: 640, beyond: behind, beyondFill: '#f1dfbb', box: [cl - 260, z0 - 200, out + 780, Math.max(zh + 420, top + 60)],
    marks: (g) => [
      rect(g, cl - 3, zh - 40, cw, zc, '#fff', 'none'),
      rect(g, k0, z0 + 10, k1, z0 + 60, WOOD), rect(g, k0, zh - 60, k1, zh - 10, WOOD), rect(g, k0 + 12, z0 + 60, k0 + 72, z0 + 125, WOOD), rect(g, k0 + 12, zh - 125, k0 + 72, zh - 60, WOOD),
      ...[0, 16, 32].map((x) => rect(g, k0 + 22 + x, z0 + 115, k0 + 26 + x, zh - 115, '#cfe6f5')),
      `<path d="M ${g.P([k0 - 30, zm + 12])} L ${g.P([k0 + 30, zm + 30])} L ${g.P([k0 + 50, zm - 30])} L ${g.P([k1 + 30, zm - 8])}" fill="none" stroke="#222" stroke-width="0.9"/>`,
      // head: the casing board on its batten over the joint, the flashing over both, up behind the wind barrier
      rect(g, cl, zh - 22, cb, zh + 66, WOOD), rect(g, cb, zh + 2, cw, zh + 66, WOOD),
      pl(g, [[cw + 2, zh + 170], [cw + 2, zh + 92], [cl - 22, zh + 72], [cl - 22, zh + 54]], RED, 2.2),
      pl(g, [[cb, zc + 3], [cw, zc + 3]], '#222', 1.6, '2 2'),
      pl(g, [[cw - 3, zh + 260], [cw - 3, zh + 98]], GREEN, 1.8), pl(g, [[cw + 5, zh + 85], [cw + 5, zh - 2], [kd - 3, zh - 2], [kd - 3, zh - 10]], GREEN, 1.8),
      // sill: the flashing from the groove in the front of the frame, over the cladding with a gap under it
      pl(g, [[k0 + 9, z0 + 38], [k0 - 2, z0 + 38], [cl - 35, z0 + 38 - 0.27 * (k0 - cl + 33)], [cl - 35, z0 - 2 - 0.27 * (k0 - cl + 33)]], RED, 2.2),
      pl(g, [[cw, z0 - 60], [cw, z0 + 2], [kd - 3, z0 + 2], [kd - 3, z0 + 10]], GREEN, 1.8),
      // the joint: outside open and drained, strip insulation in the middle, backing strip and sealant inside
      rect(g, kd, zh - 9, k1 - 16, zh - 1, '#f3d36b', 'none'), rect(g, kd, z0 + 1, k1 - 16, z0 + 9, '#f3d36b', 'none'), rect(g, k1, zh - 11, inn - 14, zh - 5, '#f3d36b', 'none'),
      rect(g, k1 - 14, zh - 9, k1 - 4, zh, '#8a5fb0', 'none'), rect(g, k1 - 14, z0, k1 - 4, z0 + 9, '#8a5fb0', 'none'),
      rect(g, k1, z0 + 14, cap + 30, z0 + 36, WOOD), rect(g, k1, zh - 26, cap, zh - 12, WOOD), rect(g, inn, zh - 40, inn + 14, zh + 60, WOOD),
      ...(vb == null ? [] : [pl(g, [[vb, z0 - 400], [vb, z0 + 3], [k1 - 2, z0 + 3], [k1 - 2, z0 + 10]], BLUE, 2.2), pl(g, [...(flat ? [[out + 800, top - 3], [vb, top - 3]] : [[vb, zh + 500]]), [vb, zh - 3], [k1 - 2, zh - 3], [k1 - 2, zh - 10]], BLUE, 2.2)]),
    ].join(''),
    notes: [
      { at: Number.isFinite(hq[0]) ? [(hq[0] + hq[2]) / 2, (hq[1] + hq[3]) / 2] : [out + inner, zh + 80], to: [out + 420, zh + 330], text: `${t(sw ? 'header by calculation, a sandwich tight under the top plate' : 'header by calculation, tight under the top plate')}: ${o.header ? `${o.header.kind === 'solid' ? `${o.header.plies ?? 2} × ` : 'limträ '}${String(o.header.section).replace('x', ' × ')}` : ''}` },
      ...(wool && o.header?.kind !== 'flat' && o.header?.depth ? [{ at: [out + (sw ? 45 + sw.core / 2 : 50), top - 45 - o.header.depth * 0.75], to: [cl - 150, Math.max(zh + 420, top + 60) - 40], text: t(sw ? 'yellow, wavy line: mineral wool, put in from the inside. Between the planks of the header it goes in with the header, while the wall lies flat on the slab: press it in without a gap' : 'yellow, wavy line: mineral wool, put in from the inside. Outside the header: before the wind barrier (the wall still flat on the slab), or pushed up behind it from the inside through the gap under it – no space left open') }] : []),
      { at: [out + 60, zh + 22], to: [out + 430, zh + 250], text: t('head on the flat between the jack studs: carries no load, takes the frame, the wind barrier and the linings') },
      { at: [cl + 8, zc + 60], to: [cl - 150, zh + 330], text: t('cladding and battens end at least 10 mm above the flashing, insect mesh across the cavity: it dries and drains out here') },
      { at: [cw + 2, zh + 130], to: [cl - 150, zh + 225], text: t('wind barrier (green) laps over the upstand of the flashing') },
      { at: [cl - 10, zh + 75], to: [cl - 150, zh + 130], text: t('head flashing (droppbleck, red) over the casing, sloping out, with a drip') },
      { at: [cl + 8, zh + 20], to: [cl - 150, zh + 10], text: t('casing (foder) on a batten over the joint') },
      { at: [k0 + 12, zh - 5], to: [cl - 150, zh - 75], text: t('outer part of the joint left open, at least 15 mm deep all round: drained and ventilated, no sealant outside') },
      { at: [k0 + 60, zh - 35], to: [out + 440, zh + 150], text: t('window frame (karm) 20 mm smaller than the opening, on packers, wedged at the hinges and the lock, frame screws; strip insulation (drevremsa) in the middle of the joint; the instructions of the window maker decide') },
      { at: [k1 - 8, zh - 5], to: [out + 430, zh - 60], text: t(vb == null ? 'inside airtight: sealant (purple) on a backing strip (bottningslist)' : 'inside airtight: sealant (purple) on a backing strip (bottningslist), the vapour barrier (blue) unbroken up to the frame') },
      { at: [k0 + 45, zm + 60], to: [cl - 150, zm + 60], text: t(cold ? 'glazing, low point drained outwards (the maker decides)' : 'triple glazing, low point drained outwards (the maker decides)') },
      { at: [cap, z0 + 25], to: [out + 540, z0 + 120], text: t(cold ? 'inside of the opening: left open in an unheated building; a lining and a window board if you want them' : 'window board and lining') },
      { at: [cl - 25, z0 + 18], to: [cl - 150, z0 + 60], text: t('sill flashing (fönsterbleck, red) from the groove in the front of the frame, at least 14° out, 30–40 mm past the cladding, turned up at the ends') },
      { at: [cw, z0 - 20], to: [cl - 150, z0 - 130], text: t('wind barrier tape (green) from the wall round the edge to the frame: a second drained layer under the flashing') },
      { at: [out + 90, z0 - 22], to: [out + 430, z0 - 140], text: t('sill plate on cripple studs') },
      { at: [out + 60, zh + 90], to: [out + 430, zh + 330 - 45], text: t('dashed: the short studs and the battens just behind the section, which the members on the flat and the cladding are fixed to') },
    ] };
}

/** The least px per mm of paper: a text of 10 px is 2.5 mm high. */
const PAPER = 4;

/**
 * The details of a house. @param {any} model @param {(s: string) => string} [t] @param {{ s?: number }} [o]
 * @returns {{ id: string, title: string, svg: string, structure: boolean, scales: number[], draw: (d?: number) => string }[]} draw: the detail for scale 1:d
 */
export function detailDrawings(model, t = (x) => x, { s = 0.4 } = {}) {
  if (model.layout?.kind === 'carport') return carportDetails(model, t);
  if (model.layout?.kind !== 'house') return shedDetails(model, t);
  if (!model.layout.wallAxes) return [];
  return [['eaves', eaves], ['foot', foot], ['gable', gable], ['window', windowDetail], ...junctionDetails, ['knee', kneeWall], ...roofDetails, ...wallDetails, ...existingDetails, ...loftDetails, ...foundationDetails, ...structureDetails].flatMap(([id, f]) => {
    if (id === 'verge' && gable(model, t)) return [];                       // the cold attic has its own
    const D = /** @type {any} */ (f)(model, t);
    if (!D) return [];
    // the texts keep their size on paper at every scale, and are at most 2.5 mm high: a detail that is small on the screen does not outgrow its sheet
    const scales = D.scales ?? [10, 20], own = D.s ?? s, px = Math.max(PAPER, own * scales[0]), draw = (d) => crop(D.model ?? model, D, d ? px / d : own);
    return [{ id: /** @type {string} */ (id), title: D.title, structure: !!D.structure, scales, svg: draw(), draw }];
  });
}
