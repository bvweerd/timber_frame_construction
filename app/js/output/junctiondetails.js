// The junctions between the parts at 1:10: the ridge, the exterior wall at the intermediate floor and the sill of an
// outside door. Crops of the generated model like details.js; lines and pieces the model holds as quantities only are
// drawn on it. Practice (Svenskt Trä, Lathunden; Boverket on accessible entrances); the engineer and the makers decide.
import { cut, project, bbox } from './project2d.js';
import { ROLE, STUDS, TRUSS } from '../core/roles.js';
import { WOOD, WARM, BLUE, RED, GREEN, mapped, dot, dim, pl, area, rect, frameAcross, layerAt } from './detailkit.js';

const ROOF_FRAME = new Set([...TRUSS, ROLE.rafter, ROLE.collar, ROLE.collarBrace, ROLE.purlinPost, ROLE.ridgePost]);
const ON_ROOF = new Set([ROLE.roofLadder, ROLE.snowGuard]);
const things = (model) => [...model.parts, ...model.shapes];
/** The first place from `from` on where nothing of `list` is cut near [x, z], or null. */
function clear(list, F, from, to, near) {
  for (let c = from; c <= to; c += 25) if (!list.some((d) => { const q = cut(d, F, c); return q.length && near(bbox([q])); })) return c;
  return null;
}
/** The nearest member of `list` behind the cut. */
const behind = (list, F, c) => list.map((d) => project(d, F).mid).filter((m) => m > c).sort((a, b) => a - b)[0];

/** The ridge (nock): trusses or rafters, råspont, underlay over the ridge, battens and the ridge tile or cap. */
function ridge(model, t) {
  const L = model.layout, E = L.eavesDetail, tv = mapped(t); if (!E || !(L.roofFrame ?? []).length) return null;
  const F = { r: E.across, up: [0, 0, 1], n: E.along }, frame = things(model).filter((d) => ROOF_FRAME.has(d.role)), top = Math.max(...things(model).filter((d) => d.role === ROLE.roofBoarding).flatMap((d) => [...d.bottom, ...d.top].map((p) => p[2])));
  if (!Number.isFinite(top)) return null;
  const c = clear([...frame, ...things(model).filter((d) => ON_ROOF.has(d.role))], F, E.a0 + 1500, E.a1 - 900, (b) => b[3] > top - 700); if (c == null) return null;
  const board = things(model).filter((d) => d.role === ROLE.roofBoarding).map((d) => cut(d, F, c)).filter((q) => q.length && bbox([q])[3] > top - 5), tops = board.map((q) => q.reduce((a, p) => (p[1] > a[1] ? p : a)));
  if (!tops.length) return null;
  const x = tops.reduce((a, p) => a + p[0], 0) / tops.length, zb = Math.max(...tops.map((p) => p[1])), tan = E.tan, tiles = !/sheet/.test(model.quantities.has('roof_sheet') ? 'sheet' : 'tile'), m = behind(frame, F, c), beam = things(model).some((d) => d.role === ROLE.ridgeBeam || (d.role === ROLE.purlin && cut(d, F, c).some((p) => Math.abs(p[0] - x) < 60)));
  const warm = !!E.sloping, kind = L.roofFrame[0]?.kind, on = (d) => [[x - 700, zb + d - 700 * tan], [x, zb + d], [x + 700, zb + d - 700 * tan]], up = zb + 78 / E.ca, gapMid = (23 + (E.gap ?? 50) / 2) / E.ca;
  return { title: t('Ridge (nock)'), F, c, box: [x - 560, zb - (beam ? 620 : 430), x + 560, zb + 250], hide: (d) => ON_ROOF.has(d.role), beyond: (d) => ROOF_FRAME.has(d.role) && m != null && Math.abs(project(d, F).mid - m) < 60,
    marks: (g) => [
      pl(g, on(4), GREEN, 2), pl(g, [[x + 260, zb + 12 - 260 * tan], [x, zb + 12], [x - 40, zb + 12 - 40 * tan]], GREEN, 1.4, '5 3'),
      rect(g, x - 22, zb + 8, x + 22, up + 8, WOOD),
      tiles ? `<path d="M ${g.P([x - 118, up - 28])} Q ${g.P([x, up + 118])} ${g.P([x + 118, up - 28])}" fill="none" stroke="#7a3b2a" stroke-width="5"/>` : pl(g, [[x - 160, up + 14 - 160 * tan], [x, up + 14], [x + 160, up + 14 - 160 * tan]], RED, 3),
      pl(g, [[x - 125, up - 34], [x - 22, up + 6]], '#222', 2, '2 2'), pl(g, [[x + 125, up - 34], [x + 22, up + 6]], '#222', 2, '2 2'),
      ...(warm ? [pl(g, on(-gapMid), RED, 1.2, '6 3')] : []),
    ].join(''),
    notes: [
      { at: [x + 60, up + (tiles ? 22 : 0)], to: [x + 260, zb + 200], text: t(tiles ? 'ridge tile (nockpanna) screwed to the ridge batten' : 'ridge cap (nockplåt) screwed to the sheets, with a profile filler') },
      { at: [x, zb + 45], to: [x - 90, zb + 215], text: t('ridge batten on edge, on the counter battens') },
      { at: [x - 90, up - 20], to: [x - 330, zb + 190], text: t('ventilated ridge strip (nockband): the air under the covering gets out, snow and birds stay out') },
      { at: [x + 200, zb + 12 - 200 * tan], to: [x + 480, zb + 60], text: t('underlay (green) of one side at least 200 mm over the ridge, lapped over the other side') },
      { at: [x - 330, zb - 330 * tan - 12], to: [x - 490, zb - 40], text: t('råspont 23, both sides nailed to every truss or rafter') },
      ...(beam ? [{ at: [x, zb - 330], to: [x + 330, zb - 520], text: t('beam under the ridge by calculation; the rafters are fixed to it with brackets on both sides') }] : [{ at: [x + 60, zb - 120], to: [x + 330, zb - 390], text: kind === 'trusses' || kind == null || E.open && !warm && !E.tie ? t('top of the truss behind the cut (dashed), as made by the truss maker or as in the truss drawing') : t('the rafters behind the cut (dashed), joined at the ridge with a gusset or a board between them') }]),
      ...(warm ? [{ at: [x - 200, zb - 200 * tan - gapMid], to: [x - 470, zb - (beam ? 560 : 390)], text: tv('ventilation gap {gap} mm under the råspont, open from one side of the ridge to the other (red); no nogging closes it', { gap: E.gap }) }] : []),
    ] };
}

/** The exterior wall at the intermediate floor. */
function storeyJunction(model, t) {
  const L = model.layout, fl = L.floor, tv = mapped(t); if (!fl || L.storeys.length < 2) return null;
  const joists = model.parts.filter((d) => d.role === ROLE.joist && Math.min(...[...d.bottom, ...d.top].map((p) => p[2])) > 1000); if (!joists.length) return null;
  for (const w of L.storeys[0].walls.filter((k) => L.exterior[k])) {
    const A = L.wallAxes[w], F = frameAcross(A), o = dot(A.o, F.r), long = (d) => { const xs = [...d.bottom, ...d.top].map((p) => dot(p, F.r)); return Math.max(...xs) - Math.min(...xs); };
    const land = joists.filter((d) => long(d) > 1000 && [...d.bottom, ...d.top].some((p) => Math.abs(dot(p, F.r) - o) < 160)); if (!land.length) continue;
    const base = dot(A.o, F.n), opens = (L.openings[w] ?? []), len = L.lengths[w], block = things(model).filter((d) => STUDS.has(d.role) || d.role === ROLE.header || d.role === ROLE.joist || ROOF_FRAME.has(d.role) || d.role === ROLE.trimmerJoist || d.role === ROLE.window);
    let c = null;
    for (let u = 900; u < len - 900 && c == null; u += 100) if (!opens.some((q) => u > q.u0 - 400 && u < q.u1 + 400)) c = clear(block, F, base + u, base + u + 75, (b) => b[0] < o + 700 && b[2] > o - 100 && b[3] > fl.z - 330 && b[1] < fl.z + fl.depth + 400);
    if (c == null) continue;
    const zt = fl.z + fl.depth, zf = zt + (fl.board ?? 22), upper = L.storeys[1], tie = L.eavesDetail?.tie || upper.knee && !L.storeys[1].walls.some((k) => L.exterior[k] && Math.abs(dot(L.wallAxes[k].o, F.r) - o) < 60);
    if (tie) return null;                     // the eaves detail shows the floor of a tie roof
    const lay = (z, role) => layerAt(model, F, c, z, role, o), vb = lay(fl.z - 200, ROLE.vapourBarrier)?.[0], vu = lay(zf + 250, ROLE.vapourBarrier)?.[0] ?? vb, cl = lay(fl.z - 200, ROLE.cladding)?.[0] ?? o - 59, m = behind(land, F, c);
    return { title: t('Exterior wall at the intermediate floor (bjälklagskant)'), F, c, box: [o - 260, fl.z - 330, o + 820, zf + 420], beyond: (d) => land.includes(d) && Math.abs(project(d, F).mid - m) < 30,
      marks: (g) => [
        ...(vb == null ? [] : [area(g, [[o + 45, fl.z], [vb, fl.z], [vb, zt], [o + 45, zt]], WARM, '#222', 0.4), pl(g, [[vb, fl.z - 400], [vb, fl.z - 4], [vb, zt], [vu, zf + 2], [vu, zf + 460]], BLUE, 2.2)]),
        pl(g, [[o - 5, fl.z - 90], [o - 5, zf + 90]], GREEN, 3),
        dim(g, [o + 640, fl.z], [o + 640, zf], `${Math.round(zf - fl.z)}`),
      ].join(''),
      notes: [
        { at: [cl + 11, zf + 200], to: [cl - 110, zf + 350], text: t('cladding and cavity run on past the floor; a joint in boards over two storeys gets a flashing or a bevelled lap') },
        { at: [o - 5, fl.z + 60], to: [cl - 110, fl.z + 130], text: t('wind barrier (green) unbroken past the edge of the floor, its joints taped on wood') },
        { at: [o + 22, fl.z + fl.depth / 2], to: [cl - 110, fl.z - 60], text: t('rim joist on the outside of the wall plate, wind and heat line of the floor edge') },
        { at: [o + 420, fl.z + fl.depth * 0.6], to: [o + 560, zf + 160], text: tv('floor joists 45 × {d} c/c {s} behind the cut (dashed), over a stud or on the plate as calculated', { d: fl.depth, s: fl.spacing }) },
        ...(vb == null ? [] : [{ at: [vb, fl.z + fl.depth * 0.45], to: [o + 330, fl.z - 200], text: t('mineral wool against the rim joist between the joist ends, as thick as the wall; on its warm side pieces of vapour barrier (blue), taped to the joists, the floor sheet and the plate and so to the barrier of both walls') }]),
        { at: [o + 100, zf + 22], to: [o + 420, zf + 390], text: t('bottom plate of the upper wall on the floor sheets, screwed through them into the rim joist and the joists') },
        { at: [o + 330, zf - 11], to: [o + 740, zf + 110], text: t('floor chipboard 22 glued and screwed, out to the outside of the rim joist: the floor is a stiff plate') },
        { at: [o + 90, fl.z - 22], to: [cl - 110, fl.z - 230], text: t('top plate of the lower wall') },
      ] };
  }
  return null;
}

/** The sill of an outside door on the slab: no step, water kept out. */
function doorSill(model, t) {
  const L = model.layout, S = L.slab, tv = mapped(t); if (!S?.edge || !model.shapes.some((d) => d.role === ROLE.slab)) return null;
  const doors = L.storeys[0].walls.filter((k) => L.exterior[k]).flatMap((k) => (L.openings[k] ?? []).filter((o) => o.kind === 'door' && o.product !== 'garage_door').map((o) => ({ k, o }))), { k: w, o: d } = doors.sort((a, b) => (a.o.u1 - a.o.u0) - (b.o.u1 - b.o.u0))[0] ?? {};
  if (!w) return null;
  const A = L.wallAxes[w], F = frameAcross(A), o = dot(A.o, F.r), c = dot(A.o, F.n) + (d.u0 + d.u1) / 2 + 40, [ew, ed] = S.edge, zg = L.groundZ, k0 = o - 10, k1 = k0 + 105, floor = 15, e = 100;
  const HIDE = new Set([ROLE.door, ROLE.cladding, ROLE.cavityBatten, ROLE.window, ROLE.groundInsulation]);
  return { title: t('Sill of an outside door (tröskel) on the slab'), F, c, box: [o - 620, -430, o + 620, 330], hide: (q) => HIDE.has(q.role) || ON_ROOF.has(q.role),
    under: (g) => rect(g, o - 640, -440, o + 640, zg, '#e7dfd0', 'none') + rect(g, o - e, -440, o, -5, '#dfe9f7'),
    marks: (g) => [
      rect(g, o, -ed, o + ew, 0, '#c9c9c9'), rect(g, o + ew, -100, o + 640, 0, '#c9c9c9'), area(g, [[o + ew, -100], [o + ew, -430], [o + 640, -430], [o + 640, -100]], '#dfe9f7'),
      rect(g, k1 + 2, 0, o + 640, floor, '#efe3c8'),
      // the sill of the frame on packers and a bed of sealant, its top at most 15 above the floor; the leaf on it
      rect(g, k0, 8, k1, floor + 13, '#b9a27a'), rect(g, k0 + 30, floor + 17, k0 + 85, 340, WOOD), rect(g, k0 + 48, floor + 40, k0 + 68, 340, WARM, 'none'),
      pl(g, [[k0 + 8, 4], [k1 - 8, 4]], '#8a5fb0', 4), pl(g, [[k0 + 20, floor + 15], [k0 + 95, floor + 15]], '#222', 1.6),
      pl(g, [[k1 + 40, 2], [k0 - 3, 2], [k0 - 3, -90]], GREEN, 2.4),
      pl(g, [[k0 + 4, 8], [o - e - 30, -6], [o - e - 30, -28]], RED, 2.2),
      // the grating before the door, its trench with crushed stone
      rect(g, o - 600, -28, o - e - 40, -6, '#9aa0a6'), area(g, [[o - 600, -230], [o - e, -230], [o - e, -32], [o - 600, -32]], '#d8d0c4', '#999', 0.5),
      dim(g, [k1 + 130, floor], [k1 + 130, floor + 13], '13'),
    ].join(''),
    notes: [
      { at: [k0 + 55, 250], to: [o + 260, 285], text: t('door leaf, opening outwards; seals and lock by the maker') },
      { at: [k0 + 60, floor + 6], to: [o + 330, 190], text: tv('sill of the frame on packers over the whole width, level, screwed as the maker says; at most {n} mm above the finished floor (practice for an accessible entrance), bevelled', { n: 15 }) },
      { at: [k0 + 80, 4], to: [o + 420, 95], text: t('two beads of sealant (purple) under the sill: airtight to the slab, joined to the vapour barrier at both sides') },
      { at: [k0 - 3, -60], to: [o - 330, 110], text: t('waterproof strip (green) under the sill and down over the edge, up at both ends: no water gets under the frame') },
      { at: [o - 60, 0], to: [o - 230, 210], text: t('sill flashing (tröskelplåt, red) sloping out, over the edge element with its rendered face') },
      { at: [o - 420, -17], to: [o - 500, 90], text: t('grating level with the threshold over a drained trench of crushed stone: no step, no splash water or snow against the sill') },
      { at: [o - 300, zg], to: [o - 480, -330], text: tv('the ground {z} mm under the floor beside it; a ramp of at most 1:12 falls away from the grating', { z: Math.round(-zg) }) },
      { at: [o + 420, 7], to: [o + 540, -60], text: t('floor finish') },
      { at: [o + ew / 2, -200], to: [o + ew - 90, -360], text: t('the thickened edge runs on under the door; no bottom plate here') },
    ] };
}

export const junctionDetails = [['ridge', ridge], ['storeyJunction', storeyJunction], ['doorSill', doorSill]];
