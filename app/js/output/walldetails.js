// Wall details (sheets D, "Details"): the outer corner and the joint of an interior wall with an exterior wall, both
// seen from above, and the exterior wall over an overhang of the upper storey. Crops of the generated model; the laps of
// the membranes are drawn on it as lines (practice, as in the other details: laps of 200 mm, taped). Pure.
import { cut, project, bbox } from './project2d.js';
import { ROLE, STUDS } from '../core/roles.js';
import { BLUE, GREEN, RED, mapped, dot, pl, frameAcross, clearCut, layerAt } from './detailkit.js';

const things = (model) => [...model.parts, ...model.shapes];
const cuts = (model, role, F, c) => things(model).filter((d) => d.role === role).map((d) => cut(d, F, c)).filter((q) => q.length);
/** A level between the horizontal members (noggins, battens, plates, sills) that would cut box in plan. */
function levelIn(model, F, box) {
  const flat = things(model).filter((d) => !d.hardware && ![ROLE.vapourBarrier].includes(d.role)).filter((d) => { const z = [...d.bottom, ...d.top].map((p) => p[2]); return Math.max(...z) - Math.min(...z) < 200; });
  for (let z = 700; z < 1900; z += 20) if (!flat.some((d) => { const q = cut(d, F, z); if (!q.length) return false; const b = bbox([q]); return b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1]; })) return z;
  return 1000;
}
/** Clear of openings within `a` mm of u along wall w. */
const free = (L, w, u, a) => !(L.openings[w] ?? []).some((x) => x.u0 < u + a && x.u1 > u - a);
/** The outside and inside of a layer of the wall that stands across the view, at height y in the plan. */
const across = (model, F, c, role, y, k = 0) => { const b = things(model).filter((d) => d.role === role).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[1 - k] <= y && q[3 - k] >= y && q[2 + k] > -200 && q[k] < 500 && q[2 + k] - q[k] < 150); return b.length ? [Math.min(...b.map((q) => q[k])), Math.max(...b.map((q) => q[2 + k]))] : null; };

/** The outer corner of two exterior walls, seen from above. */
export function corner(model, t) {
  const tv = mapped(t), L = model.layout, W = Object.keys(L.wallAxes).filter((k) => L.exterior[k] && L.wallAxes[k].o[2] === 0);
  for (const w1 of W) for (const w2 of W) {
    const A = L.wallAxes[w1], B = L.wallAxes[w2], len = L.lengths?.[w1] ?? 0, end = A.o.map((v, i) => v + A.u[i] * len);
    // B starts where A ends, and turns into the building (an outer corner)
    if (w1 === w2 || Math.hypot(end[0] - B.o[0], end[1] - B.o[1]) > 5 || dot(B.u, A.v) < 0.99 || !free(L, w1, len, 900) || !free(L, w2, 0, 900)) continue;
    const F = { r: A.v, up: B.v, n: [0, 0, 1] }, M = shift(model, B.o);
    const c = levelIn(M, F, [-100, -100, 700, 700]), vx = across(M, F, c, ROLE.vapourBarrier, 600, 0)?.[0], vy = across(M, F, c, ROLE.vapourBarrier, 600, 1)?.[0];
    const in1 = across(M, F, c, ROLE.plasterboard, 600, 0)?.[1] ?? across(M, F, c, ROLE.bracingSheet, 600, 0)?.[1] ?? 195, osb = things(M).some((d) => d.role === ROLE.bracingSheet && cut(d, F, c).length && bbox([cut(d, F, c)])[0] < 500), frame = things(M).filter((d) => d.role === ROLE.endStud).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[0] < 400 && q[1] < 400).sort((p, q) => p[1] - q[1] || p[0] - q[0]);
    const e0 = frame[0] ?? [0, 0, 195, 45], e1 = frame.find((q) => q !== e0 && q[0] >= e0[2] - 5) ?? e0, mid = (q) => [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2];
    return { model: M, title: t('Outer corner of the exterior walls (ytterhörn), seen from above'), s: 0.45, scales: [10, 20], F, c, minW: 640, box: [-190, -190, 760, 760], hide: (d) => d.role === ROLE.gutter || d.role === ROLE.downpipe || d.layer === 'roof',
      marks: (g) => [pl(g, [[-11, 760], [-11, -11], [760, -11]], GREEN, 2.4), pl(g, [[-17, 200], [-17, -17], [200, -17]], GREEN, 1.4, '6 3'),
        pl(g, [[mid(e1)[0] + 40, (e0[1] + e0[3]) / 2 + 60], [mid(e0)[0] + 45, (e0[1] + e0[3]) / 2]], RED, 1.8),
        ...(vx == null || vy == null ? [] : [pl(g, [[vx, 760], [vx, vy], [760, vy]], BLUE, 2.2), pl(g, [[vx + 7, vy + 207], [vx + 7, vy + 7], [vx + 207, vy + 7]], BLUE, 1.2, '4 2')])].join(''),
      notes: [
        { at: mid(e0), to: [330, 420], text: t('end stud of one wall on the corner, the other wall butts against it') },
        { at: [mid(e1)[0] + 20, (e0[1] + e0[3]) / 2 + 45], to: [430, 330], text: tv('the two end studs screwed together from the inside over their whole height (red, {n} screws); the top plates tie over the corner', { n: model.fixings.filter((f) => f.label?.startsWith('corner: ') && f.label.includes(`wall ${w1} `) !== f.label.endsWith(`wall ${w1}`) && (f.label.includes(`wall ${w2} `) || f.label.endsWith(`wall ${w2}`))).length }) },
        { at: [-11, 330], to: [-150, 430], text: t('wind barrier (green) round the corner without a gap: the sheets meet on the end stud, a strip of tape or foil at least 200 mm over both sides (dashed)') },
        { at: [-120 + 60, -60], to: [120, -150], text: t('corner boards screwed to each other and to the cladding; the cavity behind the cladding stays open from bottom to top on both sides') },
        ...(vx == null || vy == null ? [] : [{ at: [80, 260], to: [330, 560], text: t('mineral wool into the corner before the wind barrier or the inner sheets close it: a corner that nobody can reach later stays cold') },
          { at: [vx + 7, vy + 160], to: [in1 + 260, vy + 270], text: t('vapour barrier (ångspärr, blue) lapped at least 200 mm round the inner corner and taped on a stud or a sheet, in a loose fold: not stretched over the corner') }]),
        ...(osb ? [{ at: [420, across(M, F, c, ROLE.bracingSheet, 420, 1)?.[0] ?? 150], to: [560, 640], text: t('OSB of both walls nailed to the end studs along its whole edge: the end of the braced panel') }] : []),
      ] };
  }
  return null;
}

/** The model moved so that p is the origin (plan only). */
const shift = (model, p) => { const m = (d) => ({ ...d, bottom: d.bottom.map((q) => [q[0] - p[0], q[1] - p[1], q[2]]), top: d.top.map((q) => [q[0] - p[0], q[1] - p[1], q[2]]) }); return { ...model, parts: model.parts.map(m), shapes: model.shapes.map(m) }; };

/** An interior wall against an exterior wall, seen from above. */
export function wallTee(model, t) {
  const L = model.layout, ids = Object.keys(L.wallAxes).filter((k) => L.wallAxes[k].o[2] === 0);
  for (const i of ids.filter((k) => !L.exterior[k])) for (const w of ids.filter((k) => L.exterior[k])) {
    const I = L.wallAxes[i], A = L.wallAxes[w], len = L.lengths?.[i] ?? 0, end = I.o.map((v, k) => v + I.u[k] * len);
    if (Math.abs(dot(I.u, A.u)) > 0.01) continue;
    for (const [p, u] of [[I.o, 0], [end, len]]) {
      const d = p.map((v, k) => v - A.o[k]), a = dot(d, A.u); if (Math.abs(dot(d, A.v)) > 30 || a < 900 || a > (L.lengths?.[w] ?? 0) - 900 || !free(L, w, a, 520) || !free(L, i, u, 900)) continue;
      const P = A.o.map((v, k) => v + A.u[k] * a), M = shift(model, P), F = { r: A.u, up: A.v, n: [0, 0, 1] }, c = levelIn(M, F, [-420, -80, 420, 600]);
      const y = across(M, F, c, ROLE.vapourBarrier, 400, 1)?.[0], lin = across(M, F, c, ROLE.plasterboard, 400, 1) ?? across(M, F, c, ROLE.bracingSheet, 400, 1) ?? [195, 208], st = M.parts.filter((q) => STUDS.has(q.role)).map((q) => cut(q, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => Math.abs(q[0] + q[2]) < 160 && q[1] > lin[1] - 40).sort((p, q) => p[1] - q[1])[0]; if (!st) continue;
      const load = !!L.loadBearing?.[i];
      return { model: M, title: t('Interior wall against the exterior wall, seen from above'), s: 0.45, scales: [10, 20], F, c, minW: 640, box: [-520, -130, 520, 700], hide: (q) => q.role === ROLE.gutter || q.role === ROLE.downpipe || q.layer === 'roof',
        marks: (g) => (y == null ? '' : pl(g, [[-520, y], [520, y]], BLUE, 2.4)) + pl(g, [[(st[0] + st[2]) / 2, st[3] - 5], [(st[0] + st[2]) / 2, lin[0] - 45]], RED, 1.8),
        notes: [
          { at: [(st[0] + st[2]) / 2 + 15, (st[1] + st[3]) / 2], to: [270, 480], text: t('end stud of the interior wall against the lining, screwed (red) into the noggins or battens of the exterior wall behind it, top, middle and bottom at least') },
          ...(y == null ? [] : [{ at: [-200, y], to: [-330, 400], text: t(load ? 'vapour barrier (ångspärr, blue) unbroken behind the interior wall: this wall stands before the roof, so the barrier, the battens and the board of the exterior wall go through the gap at its end, before the air leak test' : 'vapour barrier (ångspärr, blue) unbroken behind the interior wall: the exterior wall is closed and tested for air leaks before the interior walls go up') },
            { at: [220, (y + lin[0]) / 2], to: [400, 360], text: t('service cavity runs on behind the interior wall: cables pass here without a hole in the vapour barrier; the screws of the interior wall stop in it') }]),
          { at: [-60, lin[1] + 40], to: [-300, 560], text: t('plasterboard of the interior wall against that of the exterior wall, the inner corner with paper tape; mineral wool in the interior wall for the sound') },
          { at: [-300, 90], to: [-400, 250], text: t('wool of the exterior wall whole behind the joint: no extra studs through it, no thermal bridge') },
          ...(load ? [{ at: [st[2] + 60, lin[1] + 5], to: [450, 560], text: t('a load-bearing or bracing interior wall: its top plate joined to that of the exterior wall with a nailing plate over the joint') }] : []),
        ] };
    }
  }
  return null;
}

/** The exterior wall of an upper storey that overhangs the ground storey, over the wall below. */
export function overhang(model, t) {
  const L = model.layout, fl = L.floor, tv = mapped(t); if (!fl || (L.storeys?.length ?? 1) < 2) return null;
  const E = Object.keys(L.wallAxes).filter((k) => L.exterior[k]), up = E.filter((k) => L.wallAxes[k].o[2] > 1000);
  for (const w of up) {
    const A = L.wallAxes[w], F = frameAcross(A), o = dot(A.o, F.r), g = E.filter((k) => L.wallAxes[k].o[2] === 0 && dot(L.wallAxes[k].v, A.v) > 0.99).map((k) => ({ k, d: dot(L.wallAxes[k].o, F.r) - o })).filter((q) => q.d > 60 && q.d < 1500).sort((a, b) => a.d - b.d)[0];
    if (!g) continue;
    const c = clearCut(model, w, F, 2400); if (c == null) continue;
    const zt = fl.z + fl.depth, zf = zt + (fl.board ?? 22), og = o + g.d, vb = layerAt(model, F, c, zf + 250, ROLE.vapourBarrier, o)?.[0], vl = layerAt(model, F, c, fl.z - 200, ROLE.vapourBarrier, og)?.[0], cl = layerAt(model, F, c, zf + 200, ROLE.cladding, o)?.[0] ?? o - 59;
    const block = things(model).filter((d) => d.role === ROLE.eavesBlocking || d.role === ROLE.squashBlock || d.role === ROLE.rimJoist).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[0] > og - 5 && q[0] < og + 200)[0], board = cuts(model, ROLE.windBarrierBoard, F, c)[0], sof = cuts(model, ROLE.soffit, F, c).sort((p, q) => p[1] - q[1])[0];
    const joist = model.parts.filter((d) => d.role === ROLE.joist || d.role === ROLE.tailJoist).map((d) => ({ d, q: project(d, F) })).filter((x) => x.q.mid > c && x.q.poly.some((p) => p[0] < o + 60) && x.q.poly.some((p) => p[0] > og + 100)).sort((p, q) => p.q.mid - q.q.mid)[0];
    return { title: tv('Overhang of the upper storey (utkragning), {d} mm', { d: Math.round(g.d) }), s: 0.35, scales: [10, 20], F, c, minW: 640, box: [o - 200, fl.z - 380, og + 700, zt + 400], beyond: (d) => d === joist?.d,
      marks: (m) => [pl(m, [[o - 11, zt + 400], [o - 11, fl.z - 8], [og - 11, fl.z - 8], [og - 11, fl.z - 380]], GREEN, 2.2),
        ...(vb == null || vl == null ? [] : [pl(m, [[vb, zt + 400], [vb, zf + 2]], BLUE, 2.2), pl(m, [[vb, zf - 2], [vb, zt - 4], [(block?.[2] ?? og + 45) + 4, zt - 4], [(block?.[2] ?? og + 45) + 4, fl.z + 3], [vl, fl.z - 3], [vl, fl.z - 380]], BLUE, 2.2)])].join(''),
      notes: [
        { at: [o + 22, fl.z + fl.depth / 2], to: [o - 140, fl.z - 60], text: t('rim joist on the ends of the joists: it carries the upper wall and holds the joists upright') },
        { at: [(o + og) / 2 + 30, fl.z + fl.depth * 0.3], to: [(o + og) / 2 - 60, fl.z - 230], text: t('mineral wool over the whole depth between the joists, tight against the rim joist and the blocking: the floor over the overhang is an outside floor') },
        ...(block ? [{ at: [(block[0] + block[2]) / 2, (block[1] + block[3]) / 2], to: [og + 250, zf + 150], text: t('blocking between the joists over the lower wall: it closes the floor zone and holds the joists upright there') }] : []),
        ...(board ? [{ at: [(bbox([board])[0] + bbox([board])[2]) / 2, (bbox([board])[1] + bbox([board])[3]) / 2], to: [o - 140, fl.z - 170], text: t('wind barrier board under the joists, taped (green) to the wind barrier of the wall above and of the wall below: one unbroken line') }] : []),
        ...(sof ? [{ at: [bbox([sof])[0] + 60, (bbox([sof])[1] + bbox([sof])[3]) / 2], to: [o - 140, fl.z - 290], text: t('soffit boards on battens with a ventilated gap, insect mesh at the wall and at the outer edge; the cladding above runs down past them as a drip edge') }] : []),
        ...(joist ? [{ at: [og + 330, fl.z + fl.depth * 0.75], to: [og + 480, zf + 260], text: tv('floor joists 45 × {d} behind the cut (dashed), unbroken over the lower wall: the overhang hangs on their part inside, checked as a cantilever', { d: fl.depth }) }] : []),
        ...(vb == null || vl == null ? [] : [{ at: [(block?.[2] ?? og + 45) + 4, fl.z + fl.depth * 0.6], to: [og + 480, fl.z - 170], text: t('vapour barrier (ångspärr, blue): pieces between the joists on the warm side of the wool, taped to the joists, the floor sheet and the barriers of both walls') }]),
        { at: [cl + 11, zt + 250], to: [o - 140, zt + 350], text: t('cladding of the upper wall, the cavity open at the bottom behind an insect mesh') },
      ] };
  }
  return null;
}

export const wallDetails = [['corner', corner], ['wallTee', wallTee], ['overhang', overhang]];
