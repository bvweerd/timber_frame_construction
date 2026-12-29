// Roof details where water gets in first (sheets D, "Details"): the valley, the hip, the lean-to roof against the upper
// wall of a smaller upper storey, the roof window, the gable under an insulated roof, and the eaves and the verge of an
// unheated building. Crops of the generated model with the membranes and flashings the model holds as quantities only
// drawn on it as lines. The measures of laps and upstands are practice (roofing guides, the abutment detail of an
// extension); the instructions of the maker of the covering, the window and the flashing decide. Pure.
import { cut, project, bbox } from './project2d.js';
import { ROLE, STUDS, TRUSS } from '../core/roles.js';
import { WOOD, BLUE, RED, GREEN, mapped, dot, pl, area, rect, frameAcross, clearCut, layerAt, wallOn } from './detailkit.js';

const ALONG_ROOF = new Set([ROLE.roofLadder, ROLE.snowGuard, ROLE.ridgeCap, ROLE.ridgeBatten, ROLE.gutter, ROLE.downpipe, ROLE.solarPanel, ROLE.roofHood]);
const things = (model) => [...model.parts, ...model.shapes];
/** The cuts of the parts of a role at depth c. */
const cuts = (model, role, F, c) => things(model).filter((d) => d.role === role).map((d) => cut(d, F, c)).filter((q) => q.length);
const isTiles = (model) => !model.quantities.has('roof_sheet');
/** The height of the lower (k 1) or upper (k -1) edge of a convex polygon at x, or null. */
function edgeAt(poly, x, k) {
  const zs = poly.flatMap((p, i) => { const q = poly[(i + 1) % poly.length]; return (p[0] - x) * (q[0] - x) > 0 || p[0] === q[0] ? [] : [p[1] + ((x - p[0]) / (q[0] - p[0])) * (q[1] - p[1])]; });
  return zs.length ? (k > 0 ? Math.min(...zs) : Math.max(...zs)) : null;
}
/** The top of the boarding at x in the cut (the highest of the pieces there). */
const topAt = (polys, x) => { const z = polys.map((p) => edgeAt(p, x, -1)).filter((v) => v != null); return z.length ? Math.max(...z) : null; };

/** A fold of the roof (a valley or a hip), cut square to its line in plan, halfway along the longest. */
function fold(model, role) {
  const all = model.shapes.filter((d) => d.role === role).map((d) => {
    const p = d.bottom, mid = (a, b) => a.map((v, i) => (v + b[i]) / 2), A = mid(p[0], p[3]), B = mid(p[1], p[2]), n = Math.hypot(B[0] - A[0], B[1] - A[1]);
    return { A, B, n };
  }).sort((a, b) => b.n - a.n);
  const x = all[0]; if (!x || x.n < 600) return null;
  const u = [(x.B[0] - x.A[0]) / x.n, (x.B[1] - x.A[1]) / x.n, 0], F = { r: [u[1], -u[0], 0], up: [0, 0, 1], n: u }, m = [0, 1, 2].map((i) => (x.A[i] + x.B[i]) / 2), x0 = dot(m, F.r);
  // clear of a truss that runs along the cut
  for (const du of [0, 60, -60, 120, -120, 200, -200, 300, -300]) {
    const c = dot(m, F.n) + du, B = cuts(model, ROLE.roofBoarding, F, c), z = topAt(B, x0), zl = topAt(B, x0 - 400), zr = topAt(B, x0 + 400);
    if (z != null && zl != null && zr != null) return { F, c, x: x0, z, tan: Math.abs((zl + zr) / 2 - z) / 400, build: Math.max(40, ...cuts(model, ROLE.roofCovering, F, c).map((q) => { const a = edgeAt(q, x0 + 300, -1), b = edgeAt(q, x0 + 300, 1); return a == null || b == null || Math.abs(b - zr) > 400 ? 0 : a - b; })) };
  }
  return null;
}

/** The valley (ränndal) between two roof planes. */
export function valley(model, t) {
  const V = fold(model, ROLE.valleyFlashing), tv = mapped(t); if (!V) return null;
  const { F, c, x, z, tan, build } = V, tiles = isTiles(model), Z = (d, off = 0) => z + Math.abs(d) * tan + off, free = 60, turn = 230, colour = model.shapes.find((d) => d.role === ROLE.roofCovering)?.colour ?? '#5b4a43';
  const under = Math.min(38, build * 0.4), side = (k, a, b, lo, hi) => [[x + k * a, Z(a, lo)], [x + k * b, Z(b, lo)], [x + k * b, Z(b, hi)], [x + k * a, Z(a, hi)]];
  // a truss under the råspont in the cut, the nearest to the right of the valley (else the left)
  const tr = things(model).filter((d) => TRUSS.has(d.role)).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[0] > x - 600 && q[2] < x + 600 && q[3] > z - 330 && Math.abs((q[0] + q[2]) / 2 - x) > 60).sort((a, b) => b[0] - a[0])[0], under0 = tr ? [(tr[0] + tr[2]) / 2, (Math.max(tr[1], z - 330) + tr[3]) / 2] : [x + 480, Z(480, -60)];
  return { title: t('Valley (ränndal), cut square to it'), s: 0.35, scales: [10, 20], F, c, minW: 600, box: [x - 620, z - 330, x + 620, z + 620 * tan + build + 130],
    hide: (d) => d.role === ROLE.valleyFlashing || d.role === ROLE.roofCovering || ALONG_ROOF.has(d.role),
    marks: (g) => [1, -1].map((k) => [
      // the counter battens (cut along) end beside the flashing, one more along the valley; battens and covering on them
      area(g, side(k, turn + 20, 640, 2, under), '#ead9b0'), area(g, side(k, turn - 32, turn + 13, 2, under), WOOD),
      area(g, side(k, free + 35, 640, under, build), colour),
      pl(g, [[x, Z(0, 8)], [x + k * 630, Z(630, 8)]], GREEN, 1.6),
      pl(g, [[x + k * 2, Z(0, 14)], [x + k * (turn - 34), Z(turn - 34, 14)], [x + k * (turn - 34), Z(turn - 34, 14) + 13], [x + k * (turn - 48), Z(turn - 48, 14) + 13]], RED, 2.6),
    ].join('')).join('') + pl(g, [[x - 400, Z(400, 2)], [x, Z(0, 2)], [x + 400, Z(400, 2)]], GREEN, 1.4, '6 3'),
    notes: [
      { at: [x + 90, Z(90, 14)], to: [x + 60, z + 330 * tan + build + 60], text: t('valley flashing (ränndalsplåt, red): folded sheet metal, its edges turned back so that no water runs over them; laps of 150 mm down the slope, from the eaves up') },
      { at: [x, z - 10], to: [x - 130, z - 200], text: t('valley board (ränndalsbräda) or råspont fitted tight in the bottom of the valley: the flashing lies on wood over its whole width') },
      { at: [x - 330, Z(330, 7)], to: [x - 540, z - 110], text: t('underlay (green): first a strip along the valley (dashed), then the underlay of both roof planes over it, each past the bottom of the valley') },
      { at: [x + turn - 10, Z(turn - 10, under / 2)], to: [x + 400, z - 60], text: t('a counter batten along each edge of the flashing; the counter battens and battens of the planes end against it, no nail or screw through the flashing') },
      { at: [x - free - 40, Z(free + 40, under + 30)], to: [x - 130, z + 330 * tan + build + 60], text: tiles ? tv('tiles cut along the valley, every cut tile fixed on its own; about {n} mm of the flashing free between them, so that leaves and snow slide out', { n: 2 * free }) : tv('the sheets cut along the valley, a profile filler under them; about {n} mm of the flashing free between them, so that leaves and snow slide out', { n: 2 * free }) },
      { at: under0, to: [x + 520, z - 220], text: t('under the råspont the trusses, cut at an angle: the main roof and the lay-on trusses (påstolar) of the wing on it, as the truss maker divides them') },
    ] };
}

/** The hip (grat) between two roof planes. */
export function hip(model, t) {
  const V = fold(model, ROLE.hipCap); if (!V) return null;
  const { F, c, x, z, tan, build } = V, tiles = isTiles(model), Z = (d, off = 0) => z - Math.abs(d) * tan + off, up = Z(0, build), colour = model.shapes.find((d) => d.role === ROLE.roofCovering)?.colour ?? '#5b4a43';
  const low = z - 420, rafter = things(model).filter((d) => d.role === ROLE.hipRafter).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).find((q) => Math.abs((q[0] + q[2]) / 2 - x) < 120);
  return { title: t('Hip (grat, nockpannor), cut square to it'), s: 0.4, scales: [10], F, c, minW: 600, box: [x - 520, low, x + 520, up + 190],
    hide: (d) => d.role === ROLE.hipCap || ALONG_ROOF.has(d.role),
    marks: (g) => [rect(g, x - 30, z, x + 30, up + 12, '#fff', 'none'), rect(g, x - 22, z + 2, x + 22, up + 28, WOOD),
      pl(g, [[x - 520, Z(520, 4)], [x, Z(0, 4)], [x + 520, Z(520, 4)]], GREEN, 1.6), pl(g, [[x - 200, Z(200, 9)], [x, Z(0, 9)], [x + 200, Z(200, 9)]], GREEN, 1.4, '6 3'),
      ...[1, -1].map((k) => pl(g, [[x + k * 24, up + 14], [x + k * 135, Z(135, build) + 5]], '#222', 2, '2 2')),
      tiles ? `<path d="M ${g.P([x - 120, Z(120, build) + 14])} Q ${g.P([x, up + 105])} ${g.P([x + 120, Z(120, build) + 14])}" fill="none" stroke="${colour}" stroke-width="5"/>` : pl(g, [[x - 150, Z(150, build) + 6], [x - 14, up + 40], [x + 14, up + 40], [x + 150, Z(150, build) + 6]], RED, 2.8)].join(''),
    notes: [
      { at: [x + 60, up + (tiles ? 40 : 14)], to: [x + 260, up + 130], text: t(tiles ? 'hip tile (nockpanna på graten), every tile screwed to the hip batten, a starting tile at the eaves' : 'hip cap (nockplåt) screwed to the sheets, laps of 150 mm down the slope, with a profile filler') },
      { at: [x, up - 20], to: [x - 60, up + 150], text: t('hip batten on edge along the hip, as high as the covering asks for') },
      { at: [x - 90, Z(90, build) + 8], to: [x - 330, up + 110], text: t('ventilated hip strip on both sides: air out, snow and rain kept out; the covering cut along the hip, every cut tile fixed on its own') },
      { at: [x + 180, Z(180, 9)], to: [x + 430, up + 20], text: t('underlay (green) of both planes over the hip, over it a strip along the hip (dashed) that covers at least 200 mm on each side') },
      { at: [x - 330, Z(330, -12)], to: [x - 440, low + 90], text: t('råspont of both planes cut along the hip, its ends nailed on the hip rafter or on noggins between the jack trusses') },
      ...(rafter ? [{ at: [x, (rafter[1] + rafter[3]) / 2], to: [x + 280, low + 90], text: t('hip rafter (gradsparre) from the girder truss to the corner of the walls: part of the truss order, the truss maker designs it and its fixing') }] : []),
    ] };
}

/** The lean-to roof against the upper wall of a smaller upper storey (setback.js): ledger, rafter, flashing. */
export function leanUpper(model, t) {
  const L = model.layout, X = (L.leans ?? []).find((q) => q.wall && q.ledger), A = X && L.wallAxes[X.wall], tv = mapped(t); if (!A) return null;
  const F = frameAcross(A), c = clearCut(model, X.wall, F, 2400); if (c == null) return null;
  const o = dot(A.o, F.r), ledger = model.parts.filter((d) => d.element?.includes('/lean/') || /ledger/i.test(d.name)).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[2] <= o + 5 && q[2] > o - 80 && q[3] - q[1] > 90).sort((a, b) => b[3] - a[3])[0]; if (!ledger) return null;
  const near = (role) => cuts(model, role, F, c).filter((q) => bbox([q])[2] > o - 150 && bbox([q])[2] < o + 20 && Math.abs(bbox([q])[3] - ledger[3]) < 500), cov = near(ROLE.roofCovering), brd = near(ROLE.roofBoarding); if (!cov.length || !brd.length) return null;
  const xe = Math.max(...cov.map((q) => bbox([q])[2])), zc = Math.max(...cov.map((q) => bbox([q])[3])), tan = Math.tan((X.pitch * Math.PI) / 180), zf = zc + 6, up = 150, top = (x) => zf - (xe - x) * tan, zb = topAt(brd, xe - 60) + 60 * tan;
  const cl = layerAt(model, F, c, zf + 330, ROLE.cladding, o)?.[0] ?? o - 59, wb = o - 9, vb = layerAt(model, F, c, zf + 330, ROLE.vapourBarrier, o)?.[0], bottom = Math.min(A.o[2] - 60, ledger[1] - 120);
  const m = model.parts.filter((d) => d.role === ROLE.rafter).map((d) => ({ d, q: project(d, F) })).filter((q) => q.q.mid > c && Math.max(...q.q.poly.map((p) => p[0])) < o + 20 && Math.max(...q.q.poly.map((p) => p[0])) > o - 200).sort((a, b) => a.q.mid - b.q.mid)[0];
  const fill = model.shapes.find((d) => d.role === ROLE.looseFill && /lean-to attic/.test(d.name)), fq = fill && bbox([cut(fill, F, c)]);
  const warm = cuts(model, ROLE.insulation, F, c).some((q) => { const k = bbox([q]); return k[0] < o - 400 && k[3] > ledger[1]; });
  return { title: t('Lean-to roof against the upper wall (pulpettak mot vägg)'), s: 0.35, scales: [10, 20], F, c, minW: 640, box: [o - 950, bottom, o + 400, zf + 480],
    hide: (d) => ALONG_ROOF.has(d.role) || d === fill || d.name.startsWith('Abutment flashing'), beyond: (d) => d === m?.d,
    // the loose-fill ends at the upper wall; under it only between the joists
    under: (g) => (fq ? area(g, [[fq[0], fq[1]], [o - 9, fq[1]], [o - 9, fq[3]], [fq[0], fq[3]]], '#f8e6b0', '#222', 0.4) : ''),
    marks: (g) => [pl(g, [[xe - 200, top(xe - 200)], [wb - 5, top(wb - 5)], [wb - 5, zf + up]], RED, 2.6),
      pl(g, [[xe - 500, zb - 500 * tan + 4], [wb - 2, zb + 4], [wb - 2, zb + 160]], GREEN, 2), pl(g, [[wb - 9, zf + 480], [wb - 9, zf + 40]], GREEN, 1.8, '6 3'),
      vb == null ? '' : pl(g, [[vb, bottom], [vb, zf + 500]], BLUE, 2.2)].join(''),
    notes: [
      { at: [xe - 120, top(xe - 120)], to: [o - 860, zf + 330], text: tv('abutment flashing (vägganslutningsplåt, red): at least 150 mm over the covering and up the wall at least {u} mm, laps of 150 mm', { u: up }) },
      { at: [wb - 9, zf + 110], to: [o - 860, zf + 220], text: t('the wind barrier of the upper wall (green, dashed) laps over the upstand of the flashing: water behind the cladding runs out onto the roof') },
      { at: [cl + 11, zf + 210], to: [o - 520, zf + 430], text: t('cladding and its battens end clear of the flashing, the cavity open at the bottom behind an insect mesh') },
      { at: [wb - 2, zb + 60], to: [o - 860, zf + 110], text: t('underlay (green) of the lean-to turned up the upper wall behind the flashing and taped to its wind barrier') },
      { at: [(ledger[0] + ledger[2]) / 2, (ledger[1] + ledger[3]) / 2], to: [o - 300, ledger[1] - 70], text: tv('ledger (bärlina) {s} on the wind barrier, screwed into every stud of the upper wall by calculation; the rafters hang on it in hangers', { s: X.ledgerSection.replace('x', ' × ') }) },
      ...(m ? [{ at: [o - 600, ledger[3] - 600 * tan + 60], to: [o - 800, ledger[1] - 60], text: tv('rafter {s} c/c {c} behind the cut (dashed), with the snow that drifts against the upper wall', { s: X.rafter.replace('x', ' × '), c: X.spacing }) }] : []),
      ...(vb == null ? [] : [{ at: [vb, zf + 60], to: [o + 330, zf + 330], text: t('vapour barrier (ångspärr, blue) of the upper wall unbroken behind the ledger: its screws stop in the studs') }]),
      { at: [xe - 420, topAt(brd, xe - 420) - 45], to: [o - 560, zf - 420 * tan + 190], text: warm ? t('ventilation gap under the råspont over the wool, open from the eaves to the abutment flashing, which is a ventilated one') : t('cold attic under the råspont: air in along the eaves, out through grilles high in the triangles at both ends') },
    ] };
}

/** A roof window: a cut up the slope through its middle, the headers under and over it. */
export function roofWindow(model, t) {
  const w = model.shapes.find((d) => d.role === ROLE.window && d.name.startsWith('Roof window')), tv = mapped(t); if (!w) return null;
  const slope = [w.n[0], w.n[1]], k = Math.hypot(...slope), r = [-slope[0] / k, -slope[1] / k, 0], F = { r, up: [0, 0, 1], n: [-r[1], r[0], 0] };
  const P = [...w.bottom, ...w.top], c = P.reduce((a, p) => a + dot(p, F.n), 0) / P.length + 1, q = cut(w, F, c); if (q.length < 3) return null;
  const lo = q.reduce((a, p) => (p[0] < a[0] ? p : a)), hi = q.reduce((a, p) => (p[0] > a[0] ? p : a)), tan = k / w.n[2], ca = Math.cos(Math.atan(tan)), sa = tan * ca;
  const heads = things(model).filter((d) => d.element?.startsWith('roof/roofwindow/')).map((d) => cut(d, F, c)).filter((p) => p.length).map((p) => bbox([p])).filter((p) => p[0] > lo[0] - 200 && p[2] < hi[0] + 200).sort((a, b) => a[0] - b[0]);
  // along the slope s and square to it h, from the lower edge of the window
  const S = (s, h) => [lo[0] + s * ca - h * sa, lo[1] + s * sa + h * ca], len = Math.hypot(hi[0] - lo[0], hi[1] - lo[1]), quad = (a, b, h0, h1) => [S(a, h0), S(b, h0), S(b, h1), S(a, h1)];
  const SKIN = [ROLE.roofBoarding, ROLE.roofCovering, ROLE.insulation, ROLE.looseFill, ROLE.windDeflector, ROLE.ceiling, ROLE.vapourBarrier, ROLE.plasterboard], inSlope = (d) => { const p = cut(d, F, c); if (p.length < 3) return null; const b = bbox([p]), m = (lo[0] + hi[0]) / 2; return b[0] < m && b[2] > m ? p : null; };
  const skin = things(model).filter((d) => d !== w && SKIN.includes(d.role)).map((d) => ({ d, p: inSlope(d) })).filter((x) => x.p), off = (p) => (p[0] - lo[0]) * -sa + (p[1] - lo[1]) * ca;
  // a layer of the slope: its lower and upper face, square to it
  const at = (p) => { const x = (lo[0] + hi[0]) / 2, a = edgeAt(p, x, 1), b = edgeAt(p, x, -1); return [off([x, a]), off([x, b])]; };
  const layers = skin.map((x) => ({ ...x, h: at(x.p) })).filter((x) => Math.abs(x.h[0]) < 700), brd = layers.find((x) => x.d.role === ROLE.roofBoarding)?.h, cov = layers.find((x) => x.d.role === ROLE.roofCovering)?.h; if (!brd || !cov || heads.length < 2) return null;
  const inner = Math.min(...layers.map((x) => x.h[0])), wool = layers.filter((x) => x.d.role === ROLE.insulation || x.d.role === ROLE.looseFill).sort((a, b) => a.h[0] - b.h[0]), hIn = (wool[0]?.h[0] ?? inner + 40) - 2, gap = 25, x0 = lo[0] - 480, x1 = hi[0] + 480;
  const colour = (d) => ({ [ROLE.roofBoarding]: '#e3c590', [ROLE.roofCovering]: d.colour ?? '#5b4a43', [ROLE.insulation]: '#f8e6b0', [ROLE.looseFill]: '#f8e6b0', [ROLE.windDeflector]: '#8fa3b8' }[d.role] ?? '#fff');
  const hidden = new Set(layers.map((x) => x.d));
  const lin = (s, h, z) => { const p = S(s, h); return [p[0], z ?? p[1]]; };     // the lining at right angles: level over, plumb under
  return { title: t('Roof window (takfönster), cut up the slope through its middle'), s: 0.25, scales: [10, 20], F, c, minW: 640, box: [x0, S(-400, inner)[1] - 330, x1, S(len + 300, cov[1])[1] + 120],
    hide: (d) => d === w || hidden.has(d) || ALONG_ROOF.has(d.role),
    under: (g) => layers.map((x) => { const a = x.d.role === ROLE.roofCovering ? 60 : gap, e = x.d.role === ROLE.insulation || x.d.role === ROLE.looseFill ? 72 : a; return area(g, quad(-900, -e, ...x.h), colour(x.d), '#222', 0.5) + area(g, quad(len + (x.d.role === ROLE.roofCovering ? 90 : e), len + 900, ...x.h), colour(x.d), '#222', 0.5); }).join(''),
    marks: (g) => [
      // the frame, the sash and the glass
      area(g, quad(0, 55, brd[0] - 25, cov[1] + 5), WOOD), area(g, quad(len - 55, len, brd[0] - 25, cov[1] + 5), WOOD), area(g, quad(55, 105, cov[1] - 45, cov[1] + 25), WOOD), area(g, quad(len - 105, len - 55, cov[1] - 45, cov[1] + 25), WOOD),
      area(g, quad(80, len - 80, cov[1] - 5, cov[1] + 15), '#cfe6f5'),
      // flashings: apron over the covering below, gutter behind the window above
      pl(g, [S(20, cov[1] + 30), S(-4, cov[1] + 30), S(-4, cov[1] + 6), S(-220, cov[1] + 6)], RED, 2.6), pl(g, [S(len - 20, cov[1] + 30), S(len + 4, cov[1] + 30), S(len + 4, brd[1] + 22), S(len + 200, brd[1] + 22), S(len + 200, brd[1] + 38)], RED, 2.6),
      // the underlay: turned up all round the frame; above the window a drain channel over it
      pl(g, [S(-900, brd[1] + 3), S(-4, brd[1] + 3), S(-4, cov[1] - 10)], GREEN, 1.8), pl(g, [S(len + 900, brd[1] + 3), S(len + 4, brd[1] + 3), S(len + 4, cov[1] - 10)], GREEN, 1.8), pl(g, [S(len + 230, brd[1] + 20), S(len + 230, brd[1] + 7), S(len + 290, brd[1] + 7), S(len + 290, brd[1] + 20)], GREEN, 2.4),
      // insulation round the frame, the vapour barrier collar and the lining: plumb under the window, level over it
      area(g, quad(-gap, 0, brd[0] - 25, brd[1]), '#f3d36b'), area(g, quad(len, len + gap, brd[0] - 25, brd[1]), '#f3d36b'),
      pl(g, [S(-900, hIn), lin(-20, hIn), S(4, brd[0] - 50)], BLUE, 2.2), pl(g, [S(len + 900, hIn), S(len + 20, hIn), S(len - 4, brd[0] - 50)], BLUE, 2.2),
    ].join(''),
    notes: [
      { at: S(-140, cov[1] + 6), to: [x0 + 60, S(len * 0.45, cov[1])[1]], text: t('flashing set of the window for this covering (red): the apron below over the covering, the soakers up the sides, the gutter above behind the window; no sealant instead of a flashing') },
      { at: S(len + 150, brd[1] + 22), to: [S(len * 0.62, 0)[0], S(len + 300, cov[1])[1] + 70], text: t('gutter part above the window: the covering ends 60–150 mm over it so that snow and leaves get past') },
      { at: S(-4, brd[1] + 20), to: [x0 + 60, S(len * 0.25, cov[1])[1]], text: t('underlay (green) cut in the opening and turned up against the frame all round, taped to the underlay collar of the window') },
      { at: S(len + 260, brd[1] + 10), to: [x1 - 60, S(len + 40, inner)[1] + 60], text: t('drain channel in the underlay above the window, with a fall to both sides into the next bays: water on the underlay runs round it') },
      { at: [(heads[0][0] + heads[0][2]) / 2, (heads[0][1] + heads[0][3]) / 2], to: [heads[0][0] - 40, S(-400, inner)[1] - 260], text: t('header (växel) between the two rafters under and over the window, clear of the frame, screwed through the rafters; no rafter is cut') },
      { at: S(-gap / 2, brd[0] - 20), to: [heads[0][2] + 180, S(-400, inner)[1] - 200], text: t('insulation collar round the frame, tight against the wool of the roof: no cold gap at the frame') },
      { at: S(len + 12, (hIn + brd[0] - 50) / 2), to: [x1 - 60, S(len * 0.7, inner)[1] + 10], text: t('vapour barrier (blue) of the roof taped to the vapour barrier collar of the window all round') },
      { at: S(len * 0.5, cov[1] + 5), to: [S(len * 0.35, 0)[0] - 60, S(len + 120, cov[1])[1]], text: `${tv('roof window {n} of the plan', { n: w.name.match(/^Roof window (\S+)/)?.[1] ?? '' })}, ${w.name.match(/\((.+)\)/)?.[1] ?? ''}: ${t('frame on the brackets of the maker on battens and råspont; its installation guide decides')}` },
      { at: S(len + 12, inner + 6), to: [x1 - 60, S(len * 0.42, inner)[1] - 40], text: t('lining: level above the window and plumb under it, so that warm air washes the glass; a radiator under it helps') },
    ] };
}


/**
 * A gable end of the roof that the detail of the cold attic (details.js gable) does not show: the wall whose roof edge
 * climbs along it, cut near its low end between two studs.
 */
function gableCut(model) {
  const L = model.layout, tops = Math.max(...Object.keys(L.wallAxes).filter((k) => L.exterior[k]).map((k) => L.wallAxes[k].o[2]));
  for (const w of Object.keys(L.wallAxes).filter((k) => L.exterior[k] && L.wallAxes[k].o[2] === tops)) {
    const A = L.wallAxes[w], F = frameAcross(A), o = dot(A.o, F.r), n0 = dot(A.o, F.n), len = L.lengths?.[w] ?? 0, zb = (u) => { const b = cuts(model, ROLE.roofBoarding, F, n0 + u).filter((q) => bbox([q])[0] < o - 60 && bbox([q])[0] > o - 450 && bbox([q])[2] > o + 60).map((q) => edgeAt(q, o, 1)).filter((v) => v != null); return b.length ? Math.max(...b) : null; };
    if (len < 2400) continue;
    const p = zb(500), p2 = zb(900), q = zb(len - 500), q2 = zb(len - 900), low = p != null && p2 != null && p2 - p > 60, high = q != null && q2 != null && q2 - q > 60; if (!low && !high) continue;
    const frame = things(model).filter((d) => STUDS.has(d.role) || d.role === ROLE.header || d.role === ROLE.gableHeader || d.role === ROLE.trimmer || [ROLE.trussWeb, ROLE.trussHeelPost, ROLE.trussHeelDiagonal, ROLE.purlin, ROLE.ridgeBeam].includes(d.role));
    for (let s = 1000; s < len / 2 - 200; s += 25) for (const u of [...(low ? [s] : []), ...(high ? [len - s] : [])]) {
      if ((L.openings[w] ?? []).some((x) => u > x.u0 - 150 && u < x.u1 + 150)) continue;
      const c = n0 + u, z = zb(u);
      if (z == null || frame.some((d) => cut(d, F, c).some((v) => v[0] > o - 100 && v[0] < o + 650 && v[1] > z - 900))) continue;
      return { w, A, F, o, c, z };
    }
  }
  return null;
}

/** The gable wall and the verge under an insulated roof, a mono-pitch roof, a roof on an L or an unheated building. */
export function verge(model, t) {
  const L = model.layout, G = gableCut(model), E = L.eavesDetail, tv = mapped(t); if (!G) return null;
  const { F, o, c, z } = G, warm = !!E?.sloping, cold = !E;
  const boxed = !!L.eavesFinish?.boxed, brd = cuts(model, ROLE.roofBoarding, F, c).map((q) => bbox([q])).filter((q) => q[0] < o && q[2] > o), xv = Math.min(...brd.map((q) => q[0])), zb = z + 25;
  const cov = Math.max(...cuts(model, ROLE.roofCovering, F, c).filter((q) => bbox([q])[0] < o && bbox([q])[2] > o).map((q) => bbox([q])[3])), H = E?.H ?? L.zTop, tiles = isTiles(model);
  const cl = layerAt(model, F, c, z - 120, ROLE.cladding, o)?.[0] ?? layerAt(model, F, c, z - 420, ROLE.cladding, o)?.[0] ?? o - 59, raf = things(model).filter((d) => d.role === ROLE.rafter || TRUSS.has(d.role)).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[0] > o - 5 && q[0] < o + 60 && q[3] > z - 40).sort((a, b) => a[1] - b[1])[0] ?? [o, z - 220, o + 45, z];
  const zr = warm ? raf[1] : null, wool = warm ? cuts(model, ROLE.insulation, F, c).map((q) => bbox([q])).filter((q) => q[0] < o + 60 && q[1] < zr - 200 && q[3] > zr - 260) : [], xw = warm && wool.length ? Math.max(...wool.map((q) => q[2])) : null, lined = warm && layerAt(model, F, c, zr - 250, ROLE.plasterboard, o) != null;
  // the vapour barrier: on the inside of the load-bearing frame where the wall has a service cavity, else inside the wool
  const vb = E?.attic ? o + 95 + E.attic.D2 : warm ? layerAt(model, F, c, zr - 250, ROLE.vapourBarrier, o)?.[0] ?? xw : E ? layerAt(model, F, c, H - 200, ROLE.vapourBarrier, o)?.[0] ?? o + E.hi : null, inn = E?.hi ? o + E.hi : null, bottom = warm ? zr - 420 - (E.attic?.D2 ?? 0) : E ? H - 330 : z - 700;
  // a storage attic has its membrane under the cross battens below the rafters
  const ga = E?.attic ? o + 95 + E.attic.D2 : null, zv = warm ? zr - (E.attic ? E.attic.D2 / E.ca : 0) : null;
  return { title: t(warm ? 'Gable wall and verge under the insulated roof (gavel, vindskiva)' : 'Gable wall and verge (gavel, vindskiva)'), s: z - bottom > 1200 ? 0.25 : 0.35, scales: [10, 20], F, c, minW: 640, box: [o - 480, bottom, o + 900, cov + 170],
    hide: (d) => ALONG_ROOF.has(d.role) || d.role === ROLE.windDeflector || d.role === ROLE.wallVent,
    under: (g) => (ga ? area(g, [[o, bottom], [o + 95, bottom], [o + 95, zr], [o, zr]], '#f8e6b0', '#222', 0.4) + area(g, [[o + 95, bottom], [ga, bottom], [ga, zv], [o + 95, zv]], '#f8e6b0', '#222', 0.4) + rect(g, ga, bottom, ga + 13, zv - 13, '#fff') : ''),
    marks: (g) => [pl(g, [[xv + 20, cov + 5], [xv - 30, cov + 5], [xv - 30, z - 10]], RED, 2.2), pl(g, [[xv, zb], [o + 900, zb]], GREEN, 1.6),
      pl(g, [[o - 9, bottom], [o - 9, z]], GREEN, 1.8),
      ...(warm && vb != null ? [pl(g, [[vb, bottom], [vb, zv - 3], [o + 900, zv - 3]], BLUE, 2.2), pl(g, [[vb + 7, zv - 210], [vb + 7, zv - 10], [vb + 210, zv - 10]], BLUE, 1.2, '4 2'),
        // the lining of the gable and the slope where the model has it as a quantity
        ...(ga || lined || inn == null ? [] : [rect(g, inn - 13, bottom, inn, zv - 41, '#fff')]), ...(cuts(model, ROLE.ceiling, F, c).some((q) => { const k = bbox([q]); return k[3] > zv - 80 && k[1] < zr && k[0] < o + 700 && k[2] > o + 700; }) ? [] : [rect(g, vb + 20, zv - 41, o + 900, zv - 28, '#fff')])] : []),
      ...(!warm && vb != null ? [pl(g, [[vb, bottom], [vb, H], [o + 900, H]], BLUE, 2.2), pl(g, [[vb + 6, H - 206], [vb + 6, H - 7], [vb + 206, H - 7]], BLUE, 1.2, '4 2')] : [])].join(''),
    notes: [
      { at: [o + 420, cov - 25], to: [o + 330, cov + 120], text: tiles ? t('roof covering on battens and counter battens over the underlay (green) on råspont 23, out over the gable as the verge') : t('sheet metal on battens and counter battens over the underlay (green) on råspont 23, out over the gable as the verge') },
      { at: [xv - 11, z - 60], to: [xv - 110, z - 250], text: boxed ? t('barge board (vindskiva) 22 × 145 with the drip edge over it, on a batten 45 × 70 under the råspont; boards 22 × 120 under the overhang to a second batten, 20 mm ventilation gap with mesh at the cladding') : t('barge board (vindskiva) 22 × 145 with the drip edge over it, on a batten 45 × 70 under the råspont; the råspont in sight under the overhang, painted') },
      { at: [xv - 28, cov + 3], to: [xv - 70, cov + 110], text: t('verge flashing (red) over the edge of the covering and down over the barge board; the underlay runs out under it onto the board') },
      { at: [(raf[0] + raf[2]) / 2, (Math.max(raf[1], z - 200) + raf[3]) / 2], to: [o + 300, z + 45], text: cold || !warm ? t('gable truss with studs c/c 600 on the top plate') : t('end rafter over the gable wall, screwed to its top plate or studs: it holds the råspont and the overhang at the verge') },
      { at: [cl + 11, z - 230], to: [o - 330, z - 380], text: t('cladding and wind barrier (green) carried up past the end rafter to the råspont: no air into the wool, the cavity open at the top behind the batten') },
      ...(warm ? [
        { at: [o + 520, z - 45], to: [o + 640, z + 60], text: t('ventilation gap 50 mm under the råspont in every bay, from the eaves to the ridge') },
        { at: [o + 25, zr - 120], to: [o - 260, zr - 330], text: t('mineral wool of the gable tight up against the end rafter and the wool of the roof: no cold strip along the slope') },
        ...(vb == null ? [] : [{ at: [vb + 100, zv - 3], to: [vb + 220, zv - 270], text: t('vapour barrier (ångspärr, blue) of the gable lapped at least 200 mm with that of the sloping ceiling and taped; no joint in the corner itself') }]),
        E.attic ? { at: [o + 700, (zr + zv) / 2], to: [o + 760, zv - 200], text: tv('cross battens 45 × {d} under the rafters with mineral wool between them, plasterboard 13 inside', { d: E.attic.D2 }) } : { at: [o + 700, zr - 34], to: [o + 760, zr - 200], text: t('ceiling battens 28 × 70 c/c 300, plasterboard 13') },
      ] : E ? [
        { at: [o + 420, H + 90], to: [o + 640, H + 250], text: tv('loose-fill {ins} mm out over the top plate to the wind barrier of the gable', { ins: E.ins }) },
        { at: [vb + 120, H], to: [vb + 330, H - 130], text: t('vapour barrier (ångspärr, blue) of the wall lapped at least 200 mm with that of the ceiling and taped, unbroken behind the service cavity') },
      ] : [{ at: [o + 400, z - 330], to: [o + 560, z - 200], text: t('unheated building: no insulation and no membrane on the inside; the space under the roof is open to the outside air at the eaves') }]),
    ] };
}

/** The geometry of the roof of an unheated building (it has no layout.eavesDetail), from its roof rectangle and boarding. */
export function coldRoof(model) {
  const L = model.layout, R = L.roofRects?.[0], b = model.shapes.find((d) => d.role === ROLE.roofBoarding), chord = Number(String(L.roofFrame?.[0]?.chord ?? L.roofFrame?.[0]?.rafter ?? '').split('x')[1]);
  if (L.eavesDetail || !R?.frame || !b || !(chord > 0)) return null;
  const x = Math.abs(R.ridge[0][0] - R.ridge[1][0]) > 1, i = x ? 0 : 1, [p, q] = R.frame, tan = Math.hypot(b.n[0], b.n[1]) / b.n[2], ca = 1 / Math.hypot(1, tan);
  return { along: x ? [1, 0, 0] : [0, 1, 0], across: x ? [0, 1, 0] : [1, 0, 0], a0: p[i], a1: q[i], c0: p[1 - i], ov: p[1 - i] - (x ? R.y0 : R.x0), tan, ca, hT: chord, H: L.zTop };
}

/** The eaves of an unheated building: the top of the wall, the truss behind the cut, the way of the air. */
export function coldEaves(model, t, finish) {
  const L = model.layout, E = coldRoof(model), w = E && wallOn(L, E.across, E.c0); if (!w) return null;
  const F = frameAcross(L.wallAxes[w]), c = clearCut(model, w, F, 2400); if (c == null) return null;
  const { H, c0, tan, ca, hT, ov } = E, B = cuts(model, ROLE.roofBoarding, F, c), at0 = B.map((q) => edgeAt(q, c0, 1)).filter((v) => v != null); if (!at0.length) return null;
  const zT = (x) => Math.min(...at0) + (x - c0) * tan, cl = layerAt(model, F, c, H - 200, ROLE.cladding, c0)?.[0] ?? c0 - 59, x1 = c0 + 700;
  const m = things(model).filter((d) => TRUSS.has(d.role) || d.role === ROLE.rafter).map((d) => project(d, F).mid).filter((v) => v > c).sort((a, b) => a - b)[0], fin = finish(model, t, { E, zT, end: hT / ca, cl, low: H - 290 });
  return { title: t('Eaves (takfot)'), F, c, minW: 700, box: [c0 - ov - 90, H - 330, x1, zT(x1) + 170], hide: (d) => d.role === ROLE.roofLadder || d.role === ROLE.snowGuard,
    beyond: (d) => (TRUSS.has(d.role) || d.role === ROLE.rafter) && m != null && Math.abs(project(d, F).mid - m) < 60,
    marks: (g) => [pl(g, [[c0 - ov - 20, zT(c0 - ov - 20) + 25 / ca], [x1, zT(x1) + 25 / ca]], GREEN, 1.4), pl(g, [[c0 - 9, H - 330], [c0 - 9, H]], GREEN, 1.8), fin.marks(g), fin.boxed ? '' : pl(g, [[cl, H], [cl, zT(cl)]], RED, 2, '2 2')].join(''),
    notes: [
      { at: [c0 + 300, zT(c0 + 300) + 80], to: [c0 + 200, zT(c0 + 200) + 250], text: t('roof covering on battens and counter battens, underlay (green) on råspont 23') }, ...fin.notes,
      ...(fin.boxed ? [] : [{ at: [cl, (H + zT(cl)) / 2], to: [cl - 190, H - 40], text: t('eaves ventilation strip with insect mesh between the trusses (red: the air into the attic)') }]),
      { at: [c0 + 50, H - 22], to: [c0 + 260, H - 200], text: t('top plate; a truss anchor at every truss (dashed: the truss behind the cut)') },
      { at: [cl + 11, H - 200], to: [cl - 190, H - 260], text: t('cladding on battens over the wind barrier (green), up to the underside of the trusses') },
    ] };
}

export const roofDetails = [['verge', verge], ['valley', valley], ['hip', hip], ['leanUpper', leanUpper], ['roofWindow', roofWindow]];
