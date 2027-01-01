// Construction details (sheets D, "Construction details"): the pieces that carry the house and that a carpenter makes on
// site – the header with its studs, a truss on its stud, the hold-down, the stairs opening, the ridge post, the rafter
// seat, the thickening under a load-bearing wall and the pier. Crops of the generated model like the details at 1:10
// (details.js), with the fasteners the model holds (red), the dimensions, and the result of the calculation in words.
// What a detail shows is the hardest loaded one of its kind; a kind the house does not have gives no detail. Pure.
import { cut, project, bbox } from './project2d.js';
import { ROLE, STUDS } from '../core/roles.js';
import { mapped, dot, dim, pl, rect, frameAcross, clearCut, RED, GREEN } from './detailkit.js';
import { sec } from './svgkit.js';
import { chimneyCeiling, chimneyRoof, hoodRoof, chimneyBay } from './stovedetails.js';
import { percentOf } from '../core/rounding.js';

const SHEETS = new Set([ROLE.cladding, ROLE.plasterboard, ROLE.windBarrier, ROLE.vapourBarrier, ROLE.bracingSheet, ROLE.roofLadder, ROLE.snowGuard, ROLE.window, ROLE.door]);
const LANDS = [ROLE.trussBottomChord, ROLE.joist, ROLE.ceilingJoist, ROLE.rafter];
/** The result of a member in the calculation, as the last words of a note. */
const reaches = (x, tv) => (x ? tv(' – {u} % of its capacity ({ref}, planning basis)', { u: percentOf(x.utilisation), ref: x.checks?.find((c) => c.u === x.utilisation)?.ref ?? 'EN 1995-1-1' }) : '');
/** A wall seen from outside, cut along its middle. */
const frameAlong = (A) => ({ r: A.u, up: [0, 0, 1], n: A.v.map((x) => -x) });
const boxOf = (d, F) => bbox([[...d.bottom, ...d.top].map((p) => [dot(p, F.r), dot(p, F.up)])]);
/** The place of a wall member along its wall. */
const along = (d, A) => { const u = [...d.bottom, ...d.top].map((p) => p.reduce((t, v, i) => t + (v - A.o[i]) * A.u[i], 0)); return [Math.min(...u), Math.max(...u)]; };
const near = (F, c, r) => (x) => Math.abs(dot(x, F.n) - c) < r;
const fixNear = (F, c, r, re) => { const ok = near(F, c, r); return (f) => ok(f.pos) && (!re || re.test(f.label)); };
const hardNear = (F, c, r, re) => { const ok = near(F, c, r); return (d) => ok(d.bottom[0]) && (!re || re.test(d.hardware.label)); };

/** Elevation of the header that works hardest, with its king and jack studs, cripples and what lands on it. */
function header(model, t) {
  const L = model.layout, tv = mapped(t);
  const all = Object.entries(L.openings).flatMap(([w, list]) => list.filter((o) => o.header?.section && o.header.result && !o.gable && L.loadBearing[w]).map((o) => ({ w, o })));
  // the widest of those that carry more than half of what they can
  const pick = all.filter((x) => x.o.header.result.utilisation > 0.5).sort((a, b) => (b.o.u1 - b.o.u0) - (a.o.u1 - a.o.u0))[0] ?? all[0];
  if (!pick) return null;
  const { w, o } = pick, H = o.header, A = L.wallAxes[w], F = frameAlong(A), base = A.o[2], o0 = dot(A.o, F.r);
  const mine = model.parts.filter((d) => d.role === ROLE.header && d.element.startsWith(`wall/${w}/`)).filter((d) => { const [a, b] = along(d, A); return a < o.u0 + 100 && b > o.u1 - 100; });
  if (!mine.length) return null;
  // the cut in the innermost plank
  const at = (d) => { const q = [...d.bottom, ...d.top].map((p) => dot(p, A.v)); return (Math.min(...q) + Math.max(...q)) / 2; }, ply = [...mine].sort((a, b) => at(b) - at(a))[0];
  const ds = [...ply.bottom, ...ply.top].map((q) => dot(q, F.n)), c = (Math.min(...ds) + Math.max(...ds)) / 2 + 1, zo = base + o.z1;
  const hb = boxOf(mine[0], F), top = base + (L.storeys.find((s) => s.walls.includes(w))?.H ?? 2500), js = H.jacks ?? 1, x0 = o0 + o.u0, x1 = o0 + o.u1, W = x1 - x0;
  const lands = model.parts.concat(model.shapes).filter((d) => LANDS.includes(d.role)).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[2] - q[0] < 200 && q[1] > top - 5 && q[1] < top + 5 && q[0] > x0 - 150 && q[2] < x1 + 150);
  const kg = lands[0], s = W > 3400 ? 0.16 : 0.2, box = [x0 - 420, zo - 420, x1 + 420, top + 260], mid = (x0 + x1) / 2;
  const cripple = model.parts.filter((d) => d.role === ROLE.crippleStud && d.element.startsWith(`wall/${w}/`)).map((d) => boxOf(d, F)).filter((q) => q[0] > x0 && q[2] < x1 && q[1] > zo - 5).sort((a, b) => Math.abs(a[0] - mid + 200) - Math.abs(b[0] - mid + 200))[0];
  const solid = H.kind === 'solid', R = H.result, head = hb[1] - zo > 20 ? model.parts.filter((d) => d.role === ROLE.head && d.element.startsWith(`wall/${w}/`)).map((d) => boxOf(d, F)).find((q) => q[0] > x0 - 100 && q[2] < x1 + 100 && Math.abs(q[1] - zo) < 5) : null;
  return { structure: true, s, scales: [s === 0.2 ? 20 : 25], title: `${tv('Header over opening {id} ({w} mm), seen from outside', { id: o.id, w: Math.round(W) })}`, F, c, box, hide: (d) => SHEETS.has(d.role) || d.layer === 'insulation',
    fix: fixNear(F, c, 130, /header|king stud|jack stud|cripple|head/),
    marks: (g) => [
      dim(g, [x0, zo - 130], [x1, zo - 130], `${Math.round(W)}`), dim(g, [hb[0], zo - 230], [hb[2], zo - 230], tv('header {l}', { l: Math.round(hb[2] - hb[0]) })), dim(g, [hb[0], zo - 60], [x0, zo - 60], `${Math.round(x0 - hb[0])}`),
      dim(g, [x1 - 60, hb[1]], [x1 - 60, hb[3]], `${Math.round(hb[3] - hb[1])}`), hb[1] - zo > 60 ? dim(g, [x0 + 70, zo], [x0 + 70, hb[1]]) : '',
      ...lands.map((q) => `<path d="M ${g.P([(q[0] + q[2]) / 2, top + 215])} L ${g.P([(q[0] + q[2]) / 2, top + 100])}" stroke="${RED}" stroke-width="1.4"/><path d="M ${g.P([(q[0] + q[2]) / 2, top + 90])} l -3.5 -7 l 7 0 z" fill="${RED}"/>`),
    ].join(''),
    notes: [
      { at: [mid + W * 0.16, (hb[1] + hb[3]) / 2], to: [mid + W * 0.16, zo - 330], text: `${H.sandwich ? tv('header {n} × {s} {c} on edge as a sandwich, tight under the top plate: a plank flush with the outside, {w} mm mineral wool, {i} flush with the inside', { n: H.plies ?? 2, s: sec(H.section), c: H.cls, w: H.sandwich.core, i: (H.plies ?? 2) - 1 }) : solid ? tv('header {n} × {s} {c} on edge, the plies screwed together, its inside flush with the studs', { n: H.plies ?? 2, s: sec(H.section), c: H.cls }) : tv('header of glulam {s} {c}', { s: sec(H.section), c: H.cls })}${tv(' – {u} % of its capacity ({ref}, planning basis)', { u: percentOf(R.utilisation), ref: R.checks?.find((x) => x.u === R.utilisation)?.ref ?? 'EN 1995-1-1' })}` },
      { at: [x0 - 22, zo - 180], to: [x0 - 250, zo - 300], text: tv('jack studs: {n} on each side, from the bottom plate to the underside of the header – they carry it (bearing {l} mm)', { n: js, l: js * 45 }) },
      { at: [hb[0] - 22, zo - 20], to: [x0 - 320, zo + 60], text: t('king stud, one piece from plate to plate, screwed to the jack stud and into the end of the header') },
      ...(cripple && cripple[3] - cripple[1] > 30 ? [{ at: [(cripple[0] + cripple[2]) / 2, (cripple[1] + cripple[3]) / 2], to: [mid - W * 0.2, zo - 330], text: t('short studs c/c 600 between the head and the header: they hold the sheets and carry no load') }] : []),
      ...(head ? [{ at: [x0 + W * 0.12, (head[1] + head[3]) / 2], to: [x0 + W * 0.12, zo - 330], text: t('head on the flat between the jack studs: closes the opening and takes the frame, it carries no load') }] : []),
      ...(kg ? [{ at: [(kg[0] + kg[2]) / 2, Math.min(kg[1] + 60, top + 60)], to: [kg[2] + 170, top + 190], text: tv('what lands on the header (red arrows); together with the wall above {G} + {Q} kN (G + Q, characteristic)', { G: (H.sums?.G ?? 0).toFixed(1), Q: (H.sums?.Q ?? 0).toFixed(1) }) }] : []),
      { at: [x1 + 200, top - 22], to: [x1 + 330, top - 180], text: t('top plate, unbroken over the opening; a joint only over a stud') },
    ] };
}

/** A truss, joist or rafter that lands between the studs of the grid: the stud under it. */
function landing(model, t) {
  const L = model.layout, tv = mapped(t);
  for (const what of ['truss', 'floor joist', 'ceiling joist', 'rafter']) {
    for (const d of model.parts.filter((x) => x.role === ROLE.stud && x.name === `Stud under a ${what}`)) {
      const w = d.element.split('/')[1], A = L.wallAxes[w], F = frameAlong(A), q = boxOf(d, F), m = (q[0] + q[2]) / 2, u = m - dot(A.o, F.r);
      if ((L.openings[w] ?? []).some((o) => u > o.u0 - 700 && u < o.u1 + 700)) continue;
      const c = (Math.min(...d.bottom.concat(d.top).map((p) => dot(p, F.n))) + Math.max(...d.bottom.concat(d.top).map((p) => dot(p, F.n)))) / 2 + 1, top = q[3] + 45;
      const on = model.parts.concat(model.shapes).filter((x) => LANDS.includes(x.role)).map((x) => cut(x, F, c)).filter((p) => p.length).map((p) => bbox([p])).find((p) => Math.abs((p[0] + p[2]) / 2 - m) < 40 && Math.abs(p[1] - top) < 5);
      if (!on) continue;
      const S = model.strength.find((x) => x.member === `Studs, wall ${w}` && x.section.includes(`under a ${what}`)), kN = /\(([\d.]+) \+ ([\d.]+) kN/.exec(S?.section ?? '');
      const anchor = model.shapes.find((x) => x.hardware && hardNear(F, c, 130, /anchor/)(x) && Math.abs(boxOf(x, F)[0] - m) < 60);
      return { structure: true, s: 0.4, scales: [10], title: t('Truss or joist between the studs: a stud under it'), F, c, box: [m - 420, top - 480, m + 420, top + 230], hide: (x) => SHEETS.has(x.role) || x.layer === 'insulation',
        hard: hardNear(F, c, 130, /anchor|nailing plate/), fix: fixNear(F, c, 130, /stud|joist – top plate/),
        marks: (g) => `<path d="M ${g.P([m, top + 215])} L ${g.P([m, top + 120])}" stroke="${RED}" stroke-width="2"/><path d="M ${g.P([m, top + 108])} l -4.5 -9 l 9 0 z" fill="${RED}"/>`,
        notes: [
          { at: [m, top + 70], to: [m + 210, top + 170], text: kN ? tv('the {what} brings {G} + {Q} kN (G + Q, characteristic) to one spot', { what: t(what), G: kN[1], Q: kN[2] }) : tv('the {what} brings its whole load to one spot', { what: t(what) }) },
          { at: [m + 6, top - 220], to: [m - 170, top - 400], text: `${tv('stud {s} right under it, besides the studs c/c 600: a single top plate would bend and crush between two studs', { s: sec(d.section) })}${reaches(S, tv)}` },
          { at: [m - 150, top - 22], to: [m - 280, top - 170], text: t('top plate 45 on the flat; the plate alone carries a landing only where the calculation passes it') },
          ...(anchor ? [{ at: [boxOf(anchor, F)[0], top + 25], to: [m + 300, top + 60], text: t('anchor (förankringsbeslag) from the truss or joist to the top plate, all nail holes filled: the uplift of the wind') }] : []),
        ] };
    }
  }
  return null;
}

/** What a hold-down can stand on: any stud, also the one that trims an opening. */
const HOLDS = new Set([...STUDS, ROLE.trimmer]);

/** The end of a braced panel with its hold-down. */
function holdDownDetail(model, t) {
  const L = model.layout, tv = mapped(t), list = L.holdDowns ?? [];
  const slab = L.slab?.kind !== 'crawl', ground = list.filter((x) => L.wallAxes[x.wall]?.o[2] === 0).sort((a, b) => b.T - a.T)[0];
  if (!ground || !slab) return null;
  const A = L.wallAxes[ground.wall], F = frameAlong(A);
  const studs = model.parts.filter((d) => HOLDS.has(d.role) && d.element.startsWith(`wall/${ground.wall}/`) && /\/(loadbearing|partition)\//.test(d.element)).map((d) => ({ d, q: boxOf(d, F), u: along(d, A) })).filter((x) => x.q[1] < 60);
  // the end at an opening shows the panel best
  const end = (L.openings[ground.wall] ?? []).some((x) => Math.abs(x.u1 - ground.u0) < 200) ? ground.u0 : ground.u1, dir = end === ground.u0 ? 1 : -1;
  // the stud the fitting is on: its free face where holddowns.js put it
  const on = dot(A.o, F.r) + (ground.at?.[end === ground.u0 ? 0 : 1] ?? end);
  const st = studs.sort((a, b) => Math.abs((dir > 0 ? a.q[2] : a.q[0]) - on) - Math.abs((dir > 0 ? b.q[2] : b.q[0]) - on))[0]; if (!st) return null;
  const ds = [...st.d.bottom, ...st.d.top].map((p) => dot(p, F.n)), c = (Math.min(...ds) + Math.max(...ds)) / 2 + 1, x = (st.q[0] + st.q[2]) / 2, face = dir > 0 ? st.q[2] : st.q[0];
  const by = new Map(); for (const h of list) by.set(h.wall, [...(by.get(h.wall) ?? []), h]);
  const edge = L.slab.edge?.[1] ?? 300, ext = L.exterior[ground.wall];
  return { structure: true, s: 0.4, scales: [10], title: t('Hold-down at the end of a braced panel (förankring)'), F, c, box: [x - 420, -edge - 60, x + 420, 480], hide: (d) => SHEETS.has(d.role) || d.layer === 'insulation',
        marks: (g) => [
      ext ? rect(g, x - 430, -edge, x + 430, 0, '#c9c9c9') : '', pl(g, [[x - 430, 3], [x + 430, 3]], GREEN, 2.5),
      // the angle on the side of the stud, its anchor into the concrete beside it
      rect(g, face, 48, face + dir * 4, 390, '#444'), rect(g, face, 45, face + dir * 75, 50, '#444'), pl(g, [[face + dir * 42, 75], [face + dir * 42, -110]], '#222', 3),
      ...[110, 160, 210, 260, 310, 360].map((z) => pl(g, [[face + dir * 6, z], [face - dir * 40, z]], RED, 1.2)),
      `<path d="M ${g.P([x, 415])} L ${g.P([x, 455])}" stroke="${RED}" stroke-width="2"/><path d="M ${g.P([x, 468])} l -4.5 9 l 9 0 z" fill="${RED}"/>`,
    ].join(''),
    notes: [
      { at: [x, 440], to: [x - dir * 220, 430], text: tv('the wind pulls the end of the panel up: {T} kN here (design, EN 1995-1-1 9.2.4.2), the storey above counted', { T: ground.T.toFixed(1) }) },
      { at: [face + dir * 2, 330], to: [face + dir * 230, 380], text: tv('hold-down (förankringsbeslag) on the side of the end stud, {n} at each end of this panel, all nail holes filled – type and capacity by the maker', { n: ground.n }) },
      { at: [face + dir * 42, -60], to: [face + dir * 230, -170], text: ext ? t('its own anchor bolt into the thickened edge, beside the bolts of the bottom plate; depth and distance to the edge by the maker') : t('its own anchor bolt into a thickening of the slab (foundation plan), beside the bolts of the bottom plate; depth by the maker of the anchor') },
      { at: [x + dir * 330, 22], to: [x - dir * 250, 160], text: t('bottom plate on the sill seal; the sheet is fixed to the end stud and the plate along its whole edge') },
      { at: [face + dir * 2, 130], to: [face + dir * 270, 130], text: `${t('where')}: ${[...by].map(([w, hs]) => `${tv('wall {w}', { w })} ${hs.map((h) => `${Math.max(0, Math.round(h.u0))}–${Math.round(h.u1)}${h.n > 1 ? ` (${h.n}×)` : ''}`).join(', ')}`).join('; ')} ${t('(mm from the start of the wall, both ends of each panel)')}` },
    ] };
}

/** The end of a braced panel over a crawl space: the pull goes through the floor into the foundation wall. */
function holdDownCrawl(model, t) {
  const L = model.layout, tv = mapped(t), list = (L.holdDowns ?? []).filter((x) => L.wallAxes[x.wall]?.o[2] === 0); if (L.slab?.kind !== 'crawl' || !list.length) return null;
  const K = L.slab.basement;
  const outer = list.filter((x) => L.exterior[x.wall]), ground = (outer.length ? outer : list).sort((a, b) => b.T - a.T)[0], ext = L.exterior[ground.wall], A = L.wallAxes[ground.wall], F = frameAlong(A);
  const end = ground.at?.[0] ?? ground.u0, x = dot(A.o, F.r) + end;
  // the anchor stands in the middle of the wall's load-bearing frame, the cut through it
  const st = model.parts.filter((d) => HOLDS.has(d.role) && d.element.startsWith(`wall/${ground.wall}/`)).map((d) => ({ d, q: boxOf(d, F) })).filter((s) => s.q[1] < 60 && Math.min(Math.abs(s.q[0] - x), Math.abs(s.q[2] - x)) < 4)[0]; if (!st) return null;
  const ds = [...st.d.bottom, ...st.d.top].map((p) => dot(p, F.n)), c = (Math.min(...ds) + Math.max(...ds)) / 2 + 1, k = Math.abs(st.q[2] - x) < 4 ? 1 : -1, rod = x + k * 42;
  const at = (r) => model.shapes.concat(model.parts).filter((d) => d.role === r).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[0] < rod && q[2] > rod).sort((a, b) => b[3] - a[3])[0], fw = at(ROLE.foundationWall), ft = at(ROLE.footing), sill = at(ROLE.sillPlate), low = K && fw ? Math.max(fw[3] - 600, fw[1] + 60) : ft ? ft[1] + 70 : fw ? fw[1] + 100 : -600;
  return { structure: true, s: 0.25, scales: [20], title: t(K ? 'Hold-down over the basement (förankring)' : 'Hold-down over the crawl space (förankring)'), F, c, minW: 600, box: [x - 620, (ft && !K ? ft[1] : low) - 70, x + 620, 520], hide: (d) => SHEETS.has(d.role) || d.layer === 'insulation' || d.role === ROLE.groundInsulation,
    marks: (g) => [rect(g, x, 48, x + k * 4, 390, '#444'), rect(g, x, 45, x + k * 75, 50, '#444'), pl(g, [[rod, 90], [rod, low]], '#222', 3), rect(g, rod - 40, low, rod + 40, low + 8, '#222'), sill ? pl(g, [[sill[0], sill[1]], [sill[2], sill[1]]], GREEN, 2.5) : '',
      ...[110, 160, 210, 260, 310, 360].map((z) => pl(g, [[x + k * 6, z], [x - k * 40, z]], RED, 1.2)),
      `<path d="M ${g.P([x - k * 22, 425])} L ${g.P([x - k * 22, 475])}" stroke="${RED}" stroke-width="2"/><path d="M ${g.P([x - k * 22, 490])} l -4.5 9 l 9 0 z" fill="${RED}"/>`].join(''),
    notes: [
      { at: [x - k * 22, 450], to: [x - k * 260, 440], text: tv('the wind pulls the end of the panel up: {T} kN here (design, EN 1995-1-1 9.2.4.2), the storey above counted', { T: ground.T.toFixed(1) }) },
      { at: [x + k * 2, 330], to: [x + k * 280, 400], text: tv('hold-down (förankringsbeslag) on the side of the end stud, {n} at each end of this panel, all nail holes filled – type and capacity by the maker', { n: ground.n }) },
      { at: [rod, -90], to: [rod + k * 330, 140], text: t('threaded rod straight down through the bottom plate, the floor and the sill, clear of the joists: the floor boards and screws do not carry the pull') },
      { at: [rod, low + 30], to: [rod + k * 330, low + 200], text: K && ext ? t('cast into the concrete wall between its bars, or a bonded anchor by the maker; the structural engineer decides') : K ? t('anchored to the beam or a column of its own under this end; the structural engineer decides how the pull gets into the ground') : ext ? t('anchored low in the foundation: a plate in the strip footing, or an anchor in a core of the block wall filled with concrete. An anchor in the lightweight blocks alone is not enough proof; the structural engineer decides') : t('anchored in the pier, the inner wall or a pad of its own under this end; the structural engineer decides how the pull gets into the ground') },
      ...(sill ? [{ at: [x - k * 330, (sill[1] + sill[3]) / 2], to: [x - k * 430, sill[1] - 170], text: t('sill on the sill seal (green); its own anchors at most 1200 c/c hold it against sliding, not against this pull') }] : []),
    ] };
}

/** The stairs opening in the floor, from above: trimmers, headers, tail joists and hangers. */
function stairsOpening(model, t) {
  const tv = mapped(t), P = (r) => model.parts.filter((d) => d.role === r), trim = P(ROLE.trimmerJoist).filter((d) => d.element.startsWith('storey/')), heads = [...P(ROLE.headerJoist), ...P(ROLE.edgeHeader)].filter((d) => !d.element?.startsWith('stove/'));
  if (!trim.length || !heads.length) return null;
  const F = { r: [1, 0, 0], up: [0, 1, 0], n: [0, 0, 1] }, z = heads[0].bottom.concat(heads[0].top).map((p) => p[2]), c = (Math.min(...z) + Math.max(...z)) / 2;
  const hb = bbox(heads.map((d) => { const q = boxOf(d, F); return [[q[0], q[1]], [q[2], q[3]]]; })), X = hb[2] - hb[0], Y = hb[3] - hb[1];
  const lo = heads.map((d) => boxOf(d, F)), alongX = lo[0][2] - lo[0][0] > lo[0][3] - lo[0][1];
  // the clear opening: between the inner faces of the headers and of the trimmers
  const side = (k) => { const m = (hb[k] + hb[k + 2]) / 2; return [Math.max(...lo.filter((q) => q[k + 2] < m).map((q) => q[k + 2])), Math.min(...lo.filter((q) => q[k] > m).map((q) => q[k]))]; };
  const o = alongX ? [hb[0], side(1)[0], hb[2], side(1)[1]] : [side(0)[0], hb[1], side(0)[1], hb[3]];
  const T = model.strength.find((x) => x.member === 'Stairs opening: trimmers'), H = model.strength.find((x) => x.member.startsWith('Stairs opening: headers'));
  const tq = trim.map((d) => boxOf(d, F)), tail = P(ROLE.tailJoist).map((d) => boxOf(d, F)).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0], mid = [(o[0] + o[2]) / 2, (o[1] + o[3]) / 2];
  const M = Math.max(X, Y), s = M > 3000 ? 0.16 : 0.2, hd = P(ROLE.headerJoist).map((d) => boxOf(d, F))[0] ?? lo[0], ed = P(ROLE.edgeHeader).map((d) => boxOf(d, F))[0], tr = tq.filter((q) => (alongX ? q[0] > mid[0] : q[1] > mid[1])).sort((a, b) => (alongX ? a[0] - b[0] : a[1] - b[1]))[0] ?? tq[0];
  const on = (q) => [Math.min(Math.max((q[0] + q[2]) / 2, o[0] - 300), o[2] + 300), Math.min(Math.max((q[1] + q[3]) / 2, o[1] - 300), o[3] + 300)];
  const hAt = on(hd), tAt = on(tr), cx = [mid[0], mid[1]];
  return { structure: true, s, scales: [Math.round(4 / s)], title: t('Stairs opening in the floor (trapphål), from above'), F, c, box: [hb[0] - 520, hb[1] - 520, hb[2] + 520, hb[3] + 520], hide: (d) => d.role === ROLE.floorSheet || d.layer === 'insulation' || SHEETS.has(d.role) || /^stairs\//.test(d.element ?? ''),
    hard: (d) => d.hardware.label === 'joist hanger' && Math.abs(d.bottom[0][2] - c) < 200, fix: fixNear(F, c, 60, /trimmer|header – tail/),
    marks: (g) => `${pl(g, [[o[0], o[1]], [o[2], o[3]]], '#999', 0.8, '6 4')}${pl(g, [[o[0], o[3]], [o[2], o[1]]], '#999', 0.8, '6 4')}${dim(g, [o[0], o[1] + 130], [o[2], o[1] + 130])}${dim(g, [o[0] + 130, o[1]], [o[0] + 130, o[3]])}`,
    notes: [
      { at: tAt, to: [cx[0] + (o[2] - o[0]) * 0.22, cx[1] + (o[3] - o[1]) * 0.27], text: `${tv('trimmers (avväxlingsbjälkar) {s}, screwed together: they carry the headers and half of the stair', { s: T?.section.split(',')[0] ?? sec(trim[0].section) })}${reaches(T, tv)}` },
      { at: hAt, to: [cx[0] - (o[2] - o[0]) * 0.16, cx[1] + (o[3] - o[1]) * 0.27], text: `${tv('header (växel) {s} in joist hangers on the trimmers', { s: H?.section.split(',')[0] ?? sec(heads[0].section) })}${reaches(H, tv)}` },
      ...(tail ? [{ at: on(tail), to: [on(tail)[0] + 160, on(tail)[1] + (on(tail)[1] > mid[1] ? 130 : -130)], text: t('tail joists in joist hangers on the header, at the places of the ordinary joists') }] : []),
      ...(ed ? [{ at: on(ed), to: [cx[0] + (o[2] - o[0]) * 0.1, cx[1] - (o[3] - o[1]) * 0.24], text: t('edge board on the side of the wall: it closes the opening and carries no joists') }] : []),
      { at: [hd[2], hAt[1]].map((v, i) => (alongX ? v : [hAt[0], hd[3]][i])), to: alongX ? [hd[2] - 330, hAt[1] + (hAt[1] > mid[1] ? -330 : 330)] : [hAt[0] + 330, hd[3] - 330], text: t('joist hanger (balksko) by the maker for the whole width of the header, every nail hole filled; screws alone do not carry it') },
    ] };
}

/** The hardest loaded post under a ridge beam or purlin: the line of the load down to the slab, and its head. */
function postOf(model) {
  const f = (model.layout.roofFrame ?? []).filter((x) => x.beam && x.posts?.length); if (!f.length) return null;
  const N = (p) => { const s = model.strength.filter((x) => /^Studs under (ridge|purlin) post/.test(x.member) && x.member.includes(`post ${p.no} on wall ${p.wall}`)).map((x) => Number(/N = ([\d.]+) kN/.exec(x.section)?.[1] ?? 0)); return s.length ? Math.max(...s) : 0; };
  return f.flatMap((x) => x.posts.map((p) => ({ f: x, p, N: N(p) }))).sort((a, b) => b.N - a.N)[0];
}
function ridgePost(model, t) {
  const L = model.layout, tv = mapped(t), k = postOf(model); if (!k) return null;
  const { f, p, N } = k, on = (l) => Math.abs((l[1][0] - l[0][0]) * (p.at[1] - l[0][1]) - (l[1][1] - l[0][1]) * (p.at[0] - l[0][0])) < 1000 * Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]) * 0.05;
  const beam = [f.beam, ...(f.purlins ?? [])].find((b) => on(b.line)) ?? f.beam, r = [Math.sign(Math.round(beam.line[1][0] - beam.line[0][0])), Math.sign(Math.round(beam.line[1][1] - beam.line[0][1])), 0].map(Math.abs);
  const F = { r, up: [0, 0, 1], n: [-r[1], r[0], 0] }, c = dot([p.at[0], p.at[1], 0], F.n) + 1, a = dot([p.at[0], p.at[1], 0], F.r);
  const beams = model.parts.filter((d) => [ROLE.ridgeBeam, ROLE.purlin].includes(d.role)).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[0] < a + 60 && q[2] > a - 60);
  if (!beams.length) return null;
  const zb = Math.min(...beams.map((q) => q[1])), zt = Math.max(...beams.map((q) => q[3])), joint = beams.length > 1, z0 = L.slab?.kind === 'crawl' ? (L.groundZ ?? -600) - 600 : -520, H = zt + 120 - z0;
  const s = H > 5600 ? 0.08 : 0.16, scale = s === 0.08 ? 50 : 25, half = s === 0.08 ? 1900 : 1100;
  const S = model.strength.filter((x) => /^Studs under/.test(x.member) && x.member.includes(`post ${p.no} on wall ${p.wall}`)).sort((x, y) => y.utilisation - x.utilisation)[0], B = model.strength.find((x) => /^(Ridge beam|Purlin)/.test(x.member) && x.section.includes(beam.section));
  const pad = L.slab?.pads?.find((x) => x.post.includes(`post ${p.no} on wall ${p.wall}`)), base = L.wallAxes[p.wall].o[2], up = base > 0, seat = model.shapes.find((d) => /^bearing_plate_seat/.test(d.hardware?.id ?? '') && Math.abs((boxOf(d, F)[0] + boxOf(d, F)[2]) / 2 - a) < 200), plate = model.shapes.some((d) => d.hardware?.id === 'bearing_plate' && Math.abs(boxOf(d, F)[0] - a) < 200);
  const zS = up ? base + 700 : 900;
  return { structure: true, s, scales: scale === 25 ? [25, 50] : [50], title: `${/^[A-Z]/.test(p.no) ? tv('The load line under purlin post {n}', { n: p.no }) : tv('The load line under ridge post {n}', { n: p.no })}`, F, c, box: [a - half, z0, a + half, zt + 120], hide: (d) => SHEETS.has(d.role) || d.layer === 'insulation' || (d.layer === 'roof' && d.role !== ROLE.ridgeBeam),
    marks: (g) => `<path d="M ${g.P([a, zb - 60])} L ${g.P([a, 80])}" stroke="${RED}" stroke-width="1.2" stroke-dasharray="8 4"/><path d="M ${g.P([a, 20])} l -4 -8 l 8 0 z" fill="${RED}"/>${joint ? pl(g, [[a, zb], [a, zt]], '#222', 1.6) : ''}`,
    notes: [
      { at: [a - half * 0.6, (zb + zt) / 2], to: [a - half * 0.55, zb - 300], text: `${tv('glulam beam {s} {c}', { s: sec(beam.section), c: beam.cls })}${joint ? t(', two pieces meet over the post: each has half of the bearing') : ''}${reaches(B, tv)}` },
      { at: [a, zb - 25], to: [a + half * 0.6, zb - 260], text: `${plate ? t('steel bearing plate (upplagsplåt) 10 mm between the beam and the post') : seat && !p.post ? tv('a steel plate {t} mm on the top plate, as long as all the studs, under the beam', { t: seat.t }) : t('the beam rests on the end grain of the post or the studs over their whole width; angle brackets hold it')}` },
      { at: [a + 60, zS], to: [a + half * 0.6, zS + 150], text: `${p.post ? tv('glulam post {s} on the top plate, {n} studs {d} under it', { s: sec(p.post), n: p.studs, d: sec(p.stud) }) : tv('{n} studs {d} side by side across the ridge, screwed together, from the plate up to the beam', { n: p.studs, d: sec(p.stud) })}, N = ${N.toFixed(1)} kN${reaches(S, tv)}` },
      ...(up ? [{ at: [a - 60, base - 130], to: [a - half * 0.6, base - 330], text: t('squash blocks (short studs) through the floor right under the post: the joists and the boards do not carry it') }, { at: [a - 60, 700], to: [a - half * 0.6, 900], text: t('as many studs in the wall below, on the same line') }] : []),
      ...(pad ? [{ at: [a + pad.size * 0.25, -200], to: [a + half * 0.75, 330], text: tv('pad {b} × {b} × {h} cast with the slab, on the EPS of the calculation', { b: pad.size, h: L.slab.thickening ?? 200 }) }] : []),
    ] };
}

/** The foot of a notched rafter (hak) on the top plate, cut through the rafter. */
function rafterNotch(model, t) {
  const L = model.layout, E = L.eavesDetail, tv = mapped(t); if (!E?.notch) return null;
  const F = { r: E.across, up: [0, 0, 1], n: E.along }, N = E.notch, all = model.parts.filter((d) => d.role === ROLE.rafter).map((d) => project(d, F).mid).sort((a, b) => a - b), c = all[Math.floor(all.length / 2)] + 1;
  const c0 = E.c0, z = E.H, end = c0 + N.len, zr = (v) => z - N.dv + (v - c0) * E.tan, R = model.strength.find((y) => y.member.startsWith('Rafters, roof strip')), cut1 = R?.checks.filter((x) => /notch/.test(x.check)).sort((x, y) => y.u - x.u)[0];
  return { structure: true, s: 0.4, scales: [10], title: t('Rafter on the wall: the notch (hak)'), F, c, box: [c0 - 330, z - 330, c0 + 620, zr(c0 + 420) + E.hT / E.ca + 60], hide: (d) => d.layer === 'insulation' || [ROLE.roofLadder, ROLE.snowGuard, ROLE.windDeflector, ROLE.plasterboard, ROLE.vapourBarrier, ROLE.gutter, ROLE.downpipe].includes(d.role),
    front: (d) => d.role === ROLE.rafter, hard: hardNear(F, c, 60, /rafter anchor/), fix: fixNear(F, c, 40, /rafter – top plate/),
    marks: (g) => `${dim(g, [c0, z - 75], [end, z - 75])}${dim(g, [c0 - 60, z - N.dv], [c0 - 60, z], `${Math.round(N.dv)}`)}${pl(g, [[c0, z - N.dv], [c0, z], [end, z]], RED, 1.6)}`,
    notes: [
      { at: [c0 + N.len / 2, z], to: [c0 + 420, z - 60], text: tv('notch (hak): a level seat of {l} mm and a plumb cut of {v} mm, {d} mm deep square to the rafter; saw no further than the corner', { l: Math.round(N.len), v: Math.round(N.dv), d: Math.round(N.deep) }) },
      { at: [c0 + 330, zr(c0 + 330) + E.hT / E.ca / 2], to: [c0 + 470, zr(c0 + 330) - 130], text: `${tv('rafter {s} c/c {c}', { s: sec(L.roofFrame?.[0]?.rafter ?? ''), c: L.roofFrame?.[0]?.spacing ?? 600 })}${reaches(R, tv)}${cut1 ? tv('; the notch itself {u} %', { u: percentOf(cut1.u) }) : ''}` },
      { at: [c0 + 60, zr(c0 + 60) + E.hT / E.ca * 0.8], to: [c0 - 40, zr(c0) + E.hT / E.ca + 170], text: t('against the uplift of the wind: a screw from above through the rafter into the top plate, and the rafter anchor on its side') },
      { at: [c0 + 40, z - 22], to: [c0 - 200, z - 170], text: t('top plate; the cladding fitted round the rafters, which lie lower than on a seat block') },
    ] };
}

/** The foot of a rafter of a ridge-beam roof on its bevelled seat, cut through the rafter. */
function rafterSeat(model, t) {
  const L = model.layout, E = L.eavesDetail, tv = mapped(t); if (!E) return null;
  const F0 = { r: E.across, up: [0, 0, 1], n: E.along }, seats = model.parts.filter((d) => /^Rafter seat/.test(d.name)).map((d) => ({ d, m: project(d, F0).mid, q: boxOf(d, F0) })).filter((x) => x.q[0] < E.c0 + 400).sort((a, b) => a.m - b.m), x = seats[Math.floor(seats.length / 2)];
  if (!x) return null;
  const c = x.m + 1, q = x.q, z = q[1], c0 = q[0], R = model.strength.find((y) => y.member.startsWith('Rafters, roof strip')), sp = L.roofFrame?.[0]?.spacing ?? 600;
  const F = F0, zr = (v) => E.H + E.lift + (v - E.c0) * E.tan;
  return { structure: true, s: 0.4, scales: [10], title: t('Rafter on the wall: the bevelled seat'), F, c, box: [c0 - 330, z - 330, c0 + 620, zr(c0 + 420) + E.hT / E.ca + 60], hide: (d) => d.layer === 'insulation' || [ROLE.roofLadder, ROLE.snowGuard, ROLE.windDeflector, ROLE.plasterboard, ROLE.vapourBarrier, ROLE.gutter, ROLE.downpipe].includes(d.role),
    hard: hardNear(F, c, 60, /rafter anchor|nailing plate/), fix: fixNear(F, c, 40, /rafter – seat|rafter seat/),
    marks: (g) => `${dim(g, [q[0], z - 75], [q[2], z - 75])}${dim(g, [q[0] - 25, z], [q[0] - 25, zr(q[0])], `${Math.round(zr(q[0]) - z)}`)}${dim(g, [q[2] + 25, z], [q[2] + 25, zr(q[2])], `${Math.round(zr(q[2]) - z)}`)}`,
    notes: [
      { at: [(q[0] + q[2]) / 2, z + (zr(q[0]) - z) / 2 + 10], to: [c0 + 420, z + 40], text: tv('seat {s}, the top bevelled along the rafter: the whole load of the rafter goes through it into the plate; toe screws hold it', { s: sec(x.d.section) }) },
      { at: [c0 + 330, zr(c0 + 330) + E.hT / E.ca / 2], to: [c0 + 470, zr(c0 + 330) - 130], text: `${tv('rafter {s} c/c {c}, not notched', { s: sec(L.roofFrame?.[0]?.rafter ?? ''), c: sp })}${reaches(R, tv)}` },
      { at: [q[2] - 60, zr(q[2] - 60) + E.hT / E.ca * 0.8], to: [c0 - 40, zr(c0) + E.hT / E.ca + 170], text: t('against the uplift of the wind: a screw from above through the rafter into the seat, the rafter anchor from the plate over the seat, and nailing plates from the seat to the rafter where the anchor does not reach it') },
      { at: [c0 + 40, z - 22], to: [c0 - 200, z - 170], text: t('top plate; the underside of the rafter clears the cladding, so without the seat there is a gap under it') },
    ] };
}

/** The slab under a load-bearing interior wall. */
function innerStrip(model, t) {
  const L = model.layout, S = L.slab, tv = mapped(t), st = S?.strips?.[0]; if (!st) return null;
  const A = L.wallAxes[st.wall]; if (!A) return null;
  const F = frameAcross(A), c = clearCut(model, st.wall, F, (L.lengths?.[st.wall] ?? 4000) / 2) ?? dot(A.o, F.n) + (L.lengths?.[st.wall] ?? 4000) / 2 + 40, sb = model.shapes.filter((d) => d.role === ROLE.thickenedStrip).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).find((q) => Math.abs(q[0] - dot(A.o, F.r)) < st.width); if (!sb) return null;
  const m = (sb[0] + sb[2]) / 2, h = S.thickening ?? 200, low = sb[1], res = model.strength.find((x) => x.member === `Slab: thickened strip under wall ${st.wall}`), eps = model.shapes.filter((d) => d.role === ROLE.groundInsulation).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])[1]), zb = eps.length ? Math.min(...eps) : -400;
  return { structure: true, s: 0.4, scales: [10], title: tv('Thickened slab under the load-bearing wall {w}', { w: st.wall }), F, c, box: [m - 480, zb - 60, m + 480, 330],
    marks: (g) => `${pl(g, [[m - 500, -50], [m + 500, -50]], '#222', 1, '7 3')}${[-1, 1].map((k) => `<circle cx="${g.X(m + k * (st.width / 2 - 50))}" cy="${g.Z(low + 50)}" r="2.4" fill="#222"/>`).join('')}${dim(g, [m - st.width / 2, low - 40], [m + st.width / 2, low - 40])}${dim(g, [m + st.width / 2 + 110, 0], [m + st.width / 2 + 110, low])}${pl(g, [[m - 60, 3], [m + 60, 3]], GREEN, 2.5)}`,
    notes: [
      { at: [m, 120], to: [m + 220, 260], text: tv('the wall brings {G} + {Q} kN/m (G + Q, characteristic) from the floor above', { G: st.G.toFixed(1), Q: st.Q.toFixed(1) }) },
      { at: [m - 90, (low - 100) / 2], to: [m - 330, 140], text: `${tv('strip {w} × {h} under the slab, cast in one with it', { w: st.width, h })}${res ? tv(' – {u} % of the long-term pressure the EPS takes', { u: percentOf(res.utilisation) }) : ''}` },
      { at: [m + st.width / 2 - 50, low + 50], to: [m + 330, 140], text: t(st.bars ? 'bars along and across the strip under the mesh: those across it are needed by the calculation' : 'bars along the strip under the mesh: the engineer decides them') },
      { at: [m + 300, (zb - 100) / 2], to: [m + 400, zb + 60], text: t('EPS under the slab, the upper layers cut out along the strip') },
    ] };
}

/** The EPS on the ground of the crawl space in a cut, [x0, z0, x1, z1]. */
const groundEps = (model, F, c) => model.shapes.filter((d) => d.role === ROLE.groundInsulation).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q]))[0];

/** A pier of the crawl space with its pad, bracket and beam, cut along the beam. */
function pier(model, t) {
  const L = model.layout, tv = mapped(t); if (L.slab?.kind !== 'crawl' || L.slab.basement) return null;
  const F0 = { r: [1, 0, 0], up: [0, 0, 1], n: [0, 1, 0] }, beam = model.parts.filter((d) => d.role === ROLE.beam).sort((a, b) => b.length - a.length)[0], piers = model.shapes.filter((d) => d.role === ROLE.pier); if (!beam || !piers.length) return null;
  const b0 = boxOf(beam, F0), alongX = b0[2] - b0[0] > 400, F = alongX ? { r: [1, 0, 0], up: [0, 0, 1], n: [0, -1, 0] } : { r: [0, 1, 0], up: [0, 0, 1], n: [1, 0, 0] };
  const ps = piers.map((d) => ({ d, q: boxOf(d, F), m: project(d, F).mid })), x = ps[Math.floor(ps.length / 2)], c = x.m + 1, m = (x.q[0] + x.q[2]) / 2;
  const pad = model.shapes.filter((d) => d.name === 'Pad under a pier').map((d) => ({ q: boxOf(d, F), m: project(d, F).mid })).find((y) => Math.abs(y.m - x.m) < 5 && Math.abs((y.q[0] + y.q[2]) / 2 - m) < 5)?.q; if (!pad) return null;
  const top = x.q[3] + 420, R = model.strength.find((y) => /pads under the piers/.test(y.member)), B = model.strength.find((y) => /^Floor beams/.test(y.member)), zg = L.groundZ ?? -600, half = Math.max(800, (pad[2] - pad[0]) / 2 + 250), N = /([\d.]+) kN/.exec(R?.section ?? '')?.[1];
  const ge = groundEps(model, F, c);
  return { structure: true, s: 0.2, scales: [20], title: t('Pier under the floor beam of the crawl space (plint)'), F, c, box: [m - half, pad[1] - 90, m + half, top], hide: (d) => d.role === ROLE.foundationWall || d.role === ROLE.groundInsulation,
    under: (g) => rect(g, m - half, pad[1] - 100, m + half, zg, '#e7dfd0', 'none') + (ge ? rect(g, m - half, ge[1], m + half, ge[3], '#ececec') : ''),
    hard: hardNear(F, c, 130, /pier bracket/), marks: (g) => `${dim(g, [pad[0], pad[1] - 35], [pad[2], pad[1] - 35])}${dim(g, [pad[2] + 40, pad[1]], [pad[2] + 40, pad[3]])}${dim(g, [x.q[0], x.q[1] + 60], [x.q[2], x.q[1] + 60])}`,
    notes: [
      { at: [m - 300, x.q[3] + 90], to: [m - half + 90, x.q[3] - 90], text: `${tv('floor beam (bärlina) of glulam {s}, a joint only over a pier', { s: sec(beam.section) })}${reaches(B, tv)}` },
      { at: [m + 60, x.q[3]], to: [m + 330, x.q[3] - 110], text: t('pier bracket (stolpsko) cast or bolted to the pier, a damp-proof layer between timber and concrete') },
      { at: [m - 60, (x.q[1] + x.q[3]) / 2 + 40], to: [m - 360, (x.q[1] + x.q[3]) / 2 + 60], text: t('concrete pier 200, its foot under the ground at a frost-free depth or on frost insulation') },
      { at: [pad[2] - 60, (pad[1] + pad[3]) / 2], to: [m + half - 90, pad[3] + 130], text: `${tv('cast pad {b} × {b} × {h} on compacted, drained ground', { b: Math.round(pad[2] - pad[0]), h: Math.round(pad[3] - pad[1]) })}${N ? tv(': {N} kN (design) – {u} % of an assumed bearing capacity of the ground; the engineer checks it on site', { N, u: percentOf(R.utilisation) }) : ''}` },
    ] };
}

/** The wall of blocks under the middle of a crawl space, cut across it at a joist. */
function crawlInner(model, t) {
  const L = model.layout, tv = mapped(t), K = L.slab?.kind === 'crawl' ? L.slab.inner?.[0] : null; if (!K) return null;
  const k = Math.abs(K.b[0] - K.a[0]) > 1 ? 0 : 1, F = k ? { r: [1, 0, 0], up: [0, 0, 1], n: [0, 1, 0] } : { r: [0, 1, 0], up: [0, 0, 1], n: [-1, 0, 0] }, m = K.a[1 - k];
  const want = K.a[k] + (K.b[k] - K.a[k]) * 0.3, J = model.parts.filter((d) => d.origin === 'rule:crawl.joist').sort((a, b) => Math.abs(a.mid[k] - want) - Math.abs(b.mid[k] - want))[0]; if (!J) return null;
  const c = J.mid[k] * F.n[k], at = (r) => model.shapes.concat(model.parts).filter((d) => d.role === r).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).find((q) => q[0] < m && q[2] > m);
  const fw = at(ROLE.foundationWall), ft = at(ROLE.footing), sill = at(ROLE.sillPlate); if (!fw || !ft || !sill) return null;
  const S = model.strength.find((x) => /footing of the inner foundation wall K1\b/.test(x.member)), ge = groundEps(model, F, c), zg = L.slab.zGround;
  return { structure: true, s: 0.2, scales: [20], title: t('Foundation wall under the middle of the crawl space (hjärtmur)'), F, c, box: [m - 900, ft[1] - 110, m + 900, 250], hide: (d) => d.role === ROLE.groundInsulation,
    under: (g) => rect(g, m - 1400, ft[1] - 120, m + 1400, zg, '#e7dfd0', 'none') + (ge ? rect(g, m - 1400, ge[1], fw[0], ge[3], '#ececec') + rect(g, fw[2], ge[1], m + 1400, ge[3], '#ececec') : ''),
    fix: fixNear(F, c, 330, /inner wall/), marks: (g) => `${pl(g, [[sill[0], sill[1]], [sill[2], sill[1]]], GREEN, 3)}${pl(g, [[m, sill[3] - 8], [m, sill[1] - 150]], '#222', 2.4)}${dim(g, [ft[0], ft[1] - 45], [ft[2], ft[1] - 45])}${dim(g, [fw[0], ft[3] + 60], [fw[2], ft[3] + 60])}`,
    notes: [
      { at: [m - 250, -120], to: [m - 420, 110], text: t('joists meet on the sill, a nailing plate on both sides, each end screwed to the sill') },
      { at: [sill[2] - 20, (sill[1] + sill[3]) / 2], to: [m + 420, sill[1] - 90], text: t('the same sill on a sill seal (green) as on the wall around the house, anchor bolts at most 1200 c/c and beside the opening') },
      { at: [fw[2] - 40, (fw[1] + fw[3]) / 2], to: [m + 440, (fw[1] + fw[3]) / 2 + 40], text: `${t('blocks of light clinker (lättklinker) 290, bonded into the wall around the house; vents through it')}${K.opening ? tv('; one opening {w} wide to crawl through, between two joists and up to the sill, {h} high', { w: K.gap, h: Math.round(K.clear) }) : ''}` },
      { at: [ft[0] + 70, (ft[1] + ft[3]) / 2], to: [m - 480, ft[3] + 180], text: `${tv('strip footing {b} × {h} on compacted, drained ground', { b: Math.round(ft[2] - ft[0]), h: Math.round(ft[3] - ft[1]) })}${S ? tv(' – {u} % (assumed bearing capacity of the ground)', { u: percentOf(S.utilisation) }) : ''}` },
    ] };
}

/** The foot of the exterior wall over a crawl space. */
function crawlFoot(model, t) {
  const L = model.layout, tv = mapped(t); if (L.slab?.kind !== 'crawl' || L.slab.basement) return null;
  const w = Object.keys(L.wallAxes).filter((k) => L.exterior[k] && L.wallAxes[k].o[2] === 0).map((k) => ({ k, c: clearCut(model, k, frameAcross(L.wallAxes[k]), 2400) })).find((x) => x.c != null); if (!w) return null;
  const A = L.wallAxes[w.k], F = frameAcross(A), c = w.c, o = dot(A.o, F.r), at = (r) => model.shapes.concat(model.parts).filter((d) => d.role === r).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[0] < o + 400 && q[2] > o - 200).sort((a, b) => a[0] - b[0])[0];
  const fw = at(ROLE.foundationWall), ft = at(ROLE.footing), sill = at(ROLE.sillPlate), rim = at(ROLE.rimJoist) ?? at(ROLE.joist); if (!fw || !ft || !sill) return null;
  const S = model.strength.find((x) => /strip footing/.test(x.member)), ge = groundEps(model, F, c), zg = L.slab.zGround ?? L.groundZ, out = L.groundZ ?? zg;
  return { structure: true, s: 0.2, scales: [20], title: t('Foot of the wall over the crawl space (krypgrund)'), F, c, box: [Math.min(o - 700, ft[0] - 150), ft[1] - 110, o + 1500, 330], hide: (d) => d.role === ROLE.groundInsulation,
    under: (g) => (ge ? rect(g, fw[2], ge[1], o + 2000, ge[3], '#ececec') : '') + rect(g, o - 2000, ft[1] - 120, fw[0], out, '#e7dfd0', 'none') + rect(g, fw[0], ft[1] - 120, o + 2000, Math.min(zg, out), '#e7dfd0', 'none'),
    fix: fixNear(F, c, 330, /sill|rim joist/), marks: (g) => `${pl(g, [[sill[0], sill[1]], [sill[2], sill[1]]], GREEN, 3)}${pl(g, [[(sill[0] + sill[2]) / 2, sill[3] + 12], [(sill[0] + sill[2]) / 2, sill[1] - 150]], '#222', 2.4)}${pl(g, [[o - 2000, out], [fw[0], out]], '#222', 2)}${dim(g, [ft[0], ft[1] - 45], [ft[2], ft[1] - 45])}${dim(g, [ft[2] + 40, ft[1]], [ft[2] + 40, ft[3]])}`,
    notes: [
      { at: [o + 90, 22], to: [o + 420, 200], text: t('bottom plate on the floor boards, screwed through them into the rim joist and the joists') },
      { at: rim ? [(rim[0] + rim[2]) / 2, (rim[1] + rim[3]) / 2] : [o + 22, -100], to: [o - 300, -60], text: t('rim joist (kantbjälke) along the wall, the joists on the sill right under the studs or beside them') },
      { at: [sill[2] - 20, (sill[1] + sill[3]) / 2], to: [o + 480, sill[1] - 130], text: t('sill (syll) of preservative-treated timber on a sill seal (green), anchor bolts into the foundation wall at most 1200 c/c') },
      { at: [(fw[0] + fw[2]) / 2, (fw[1] + fw[3]) / 2], to: [o + 560, (fw[1] + fw[3]) / 2], text: t('foundation wall of light clinker blocks (lättklinker) 290, vents through it, rendered outside') },
      { at: [ft[0] + 70, (ft[1] + ft[3]) / 2], to: [ft[0] - 80, ft[3] + 160], text: `${tv('strip footing {b} × {h} on compacted, drained ground', { b: Math.round(ft[2] - ft[0]), h: Math.round(ft[3] - ft[1]) })}${S ? tv(' – {u} % (assumed bearing capacity of the ground)', { u: percentOf(S.utilisation) }) : ''}` },
    ] };
}

/** id and builder of every construction detail. @type {[string, (model: any, t: (s: string) => string) => any][]} */
/** A post of the railing round the stairs opening or beside the loft hatch, bolted to the joist at the edge. */
function railingPost(model, t) {
  const Q = model.layout.railingPost, tv = mapped(t); if (!Q) return null;
  const F = { r: [Q.n[0], Q.n[1], 0], up: [0, 0, 1], n: [Q.e[0], Q.e[1], 0] }, P = [Q.at[0], Q.at[1], 0], o = dot(P, F.r), c = dot(P, F.n) + 1;
  const X = (d) => o + d, d1 = Q.d1, zb = Q.zT - Q.depth, top = Q.zF + Q.height, S = model.strength.find((x) => x.member.startsWith(`Railing posts, ${Q.where}`));
  const bolt = (g, z) => `${pl(g, [[X(Q.d0 - 14), z], [X(d1 + 59), z]], '#222', 2.6)}${[[Q.d0 - 3, Q.d0], [d1 + 45, d1 + 48]].map(([a, b]) => rect(g, X(a), z - 18, X(b), z + 18, '#222')).join('')}`;
  return { structure: true, s: 0.4, scales: [10], title: t('Post of the railing on the joist at the edge'), F, c, minW: 700, box: [X(-330), zb - 110, X(Math.max(d1 + 420, Math.min((Q.next ?? 0) + 90, 780))), top + 130], hide: (d) => d.layer === 'insulation' || d.layer === 'roof' || (SHEETS.has(d.role) && d.role !== ROLE.ceiling) || /^stairs\//.test(d.element ?? ''),
    beyond: (d) => d.element?.startsWith('railing/') && Math.abs(project(d, F).mid - c) < 90, beyondFill: '#ead9b0',
    marks: (g) => [bolt(g, Q.zT - 45), bolt(g, zb + 45), `<path d="M ${g.P([X(d1 + 170), top - 22])} L ${g.P([X(d1 + 62), top - 22])}" stroke="${RED}" stroke-width="2"/><path d="M ${g.P([X(d1 + 48), top - 22])} l 9 -4.5 l 0 9 z" fill="${RED}"/>`,
      dim(g, [X(-120), Q.zF], [X(-120), top]), dim(g, [X(-60), zb + 45], [X(-60), Q.zT - 45])].join(''),
    notes: [
      { at: [X(d1 + 120), top - 22], to: [X(d1 + 230), top - 120], text: tv('someone leans on the handrail: 0.5 kN/m (BFS 2024:6 18 §, tabell 4:2), outwards or inwards, {F} kN on a post (design)', { F: Q.F.toFixed(2) }) },
      { at: [X(d1 + 22), Q.zF + 450], to: [X(d1 + 200), Q.zF + 560], text: `${tv('post 45 × 95 {c}, 95 along the edge, at most {s} apart, on the floor side of the joist; the floor sheet fitted round it', { c: Q.cls, s: Q.s })}${reaches(S, tv)}` },
      { at: [X(d1 + 54), zb + 45], to: [X(d1 + 190), zb - 60], text: tv('two bolts M12 through post and joist, a washer 37 mm on both sides, 45 mm from the edges of the joist; the pull on one is {T} kN (design). Screws alone do not hold it', { T: Q.T.toFixed(1) }) },
      { at: [X((Q.d0 + d1) / 2), Q.zT - 100], to: [X(-210), Q.zT - 160], text: tv('the joist, trimmer or header at the edge, {t} × {h}', { t: Math.round(d1 - Q.d0), h: Math.round(Q.depth) }) },
      { at: [X(d1 + 170), Q.zT + 11], to: [X(d1 + 290), Q.zF + 160], text: t('floor sheet glued and screwed c/c 75 to this joist: it holds the top of the joist when it wants to twist') },
      ...(Q.next ? [{ at: [X(Math.min(d1 + 230, (d1 + Q.next) / 2 + 40)), Q.zT - 110], to: [X(d1 + 330), zb - 50], text: t('noggin beside the post to the next joist, two screws in each end: the joist cannot twist') }] : []),
    ] };
}

export const structureDetails = [['crawlFoot', crawlFoot], ['pier', pier], ['crawlInner', crawlInner], ['header', header], ['landing', landing], ['rafterSeat', rafterSeat], ['rafterNotch', rafterNotch], ['ridgePost', ridgePost], ['stairsOpening', stairsOpening], ['railingPost', railingPost], ['innerStrip', innerStrip], ['holdDown', holdDownDetail], ['holdDownCrawl', holdDownCrawl], ['chimneyBay', chimneyBay], ['chimneyCeiling', chimneyCeiling], ['chimneyRoof', chimneyRoof], ['hoodRoof', hoodRoof]];
