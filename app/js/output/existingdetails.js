// The joint of an extension with the existing building (sheets D, "Details"): the roof that ends against the existing
// wall (vägganslutning). The existing building is not part of the work; only what the new work does to it is drawn.
import { cut, bbox } from './project2d.js';
import { ROLE } from '../core/roles.js';
import { mapped, dot, pl, rect, WOOD, RED, GREEN, BLUE } from './detailkit.js';

/** The roof against the existing wall, cut parallel to the ridge halfway up the slope. */
export function abutment(model, t) {
  const L = model.layout, E = L.eavesDetail, tv = mapped(t), ex = model.shapes.find((d) => d.role === ROLE.existing); if (!ex || !E || !L.roofRects?.length || model.parts.some((d) => d.element?.includes('/lean/ledger') || d.element?.includes('/lean/beam') || d.element?.includes('/lean/wall/'))) return null;
  const n = ex.n, along = [n[1], -n[0], 0], F = { r: n, up: [0, 0, 1], n: along }, y0 = dot(ex.bottom[0], n);
  // halfway between the eaves and the ridge, measured along the existing wall
  const R = L.roofRects[0].ridge, rc = dot([R[0][0], R[0][1], 0], along), cov = model.shapes.filter((d) => d.role === ROLE.roofCovering);
  const span = cov.flatMap((d) => [...d.bottom, ...d.top].map((p) => dot(p, along))), lo = Math.min(...span), hi = Math.max(...span);
  if (Math.abs(R[0][0] - R[1][0]) > 1 && Math.abs(R[0][1] - R[1][1]) > 1) return null;
  const c = rc - 0.45 * (rc - lo > hi - rc ? rc - lo : rc - hi);
  const cv = cov.map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[2] > y0 - 50 && q[0] < y0 + 10); if (!cv.length) return null;
  const zTop = Math.max(...cv.map((q) => q[3])), zBot = Math.min(...cv.map((q) => q[1])), H = E.H, x0 = y0 - 950, x1 = y0 + 380;
  const up = 150, zf = zTop + 4;
  return { title: t('Roof against the existing building (vägganslutning)'), s: 0.35, scales: [10, 20], F, c, box: [x0, H - 330, x1, zTop + 360],
    hide: (d) => d.role === ROLE.gutter || d.role === ROLE.snowGuard || d.role === ROLE.roofLadder,
    marks: (g) => `${rect(g, y0, H - 330, y0 + 22, zTop + 360, '#d9cfbf')}${rect(g, y0 + 22, H - 330, y0 + 31, zTop + 360, '#8a7356')}`
      + `${pl(g, [[y0 - 160, zf], [y0 - 4, zf], [y0 - 4, zf + up], [y0 + 14, zf + up + 18]], RED, 2.6)}${pl(g, [[y0 - 60, zf + up + 40], [y0 + 22, zf + up + 40]], '#555', 1, '4 3')}`
      + `${pl(g, [[y0 - 300, zBot + 3], [y0 - 9, zBot + 3], [y0 - 9, zBot + 103]], GREEN, 2.2)}${pl(g, [[y0 - 700, H - 4], [y0 - 3, H - 4], [y0 - 3, H + 80]], BLUE, 2.2)}`,
    notes: [
      { at: [y0 - 90, zf], to: [x0 + 120, zTop + 300], text: tv('abutment flashing (vägganslutningsplåt, red): at least 150 mm over the covering, up the existing wall at least {u} mm, its top under the existing cladding or in a sawn groove with a sealing strip – never sealant alone', { u: up }) },
      { at: [y0 - 9, zBot + 60], to: [x0 + 120, zTop + 120], text: t('underlay (green) turned up the existing wall at least 100 mm and taped, behind the flashing') },
      { at: [y0 + 15, H + 200], to: [x1 - 30, H - 260], text: t('the existing building, not part of the work: its cladding opened along the roof line, the wind barrier behind it whole; the new roof does not bear on it, the trusses rest on the new walls') },
      { at: [y0 - 3, H + 40], to: [x0 + 120, H - 200], text: t('vapour barrier (blue) of the ceiling taped to the existing wall with a sealing strip: an airtight joint; the loose-fill against the existing wall') },
      { at: [y0 - 400, zTop - 20], to: [x0 + 320, zTop + 240], text: t(model.messages?.some((x) => x.code === 'roof.drift') ? 'snow drifts against a higher existing wall (EN 1991-1-3 5.3.6): enter how much higher it is (Roof) and the app counts it' : 'snow drifts against a higher existing wall: counted in the snow load of this roof (EN 1991-1-3 5.3.6)') },
    ] };
}

/** A lean-to roof against the existing wall: cut across the wall halfway along it, the ledger, the trusses and the flashing. */
export function leanAbutment(model, t) {
  const L = model.layout, E = L.eavesDetail, tv = mapped(t), ex = model.shapes.find((d) => d.role === ROLE.existing), ledger = model.parts.find((d) => d.element?.includes('/lean/ledger') || d.element?.includes('/lean/beam') || d.element?.includes('/lean/wall/top/1'));
  const own = ledger?.element?.includes('/lean/beam'), wall = ledger?.element?.includes('/lean/wall');   // roof.leanSupport: posts – a beam on posts of its own
  if (!ex || !E || !ledger) return null;
  const n = ex.n, along = [n[1], -n[0], 0], F = { r: n, up: [0, 0, 1], n: along }, y0 = dot(ex.bottom[0], n);
  const c = [...ledger.bottom, ...ledger.top].reduce((a, p) => a + dot(p, along), 0) / (ledger.bottom.length + ledger.top.length);
  const cv = model.shapes.filter((d) => d.role === ROLE.roofCovering).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[2] > y0 - 400); if (!cv.length) return null;
  const zTop = Math.max(...cv.map((q) => q[3])), H = E.H, x0 = y0 - 1150, x1 = y0 + 380, up = 150, zf = zTop + 4;
  const lz = Math.min(...ledger.bottom.map((p) => p[2]), ...ledger.top.map((p) => p[2]));
  return { title: t('Lean-to roof against the existing building (vägganslutning)'), s: 0.35, scales: [10, 20], F, c, box: [x0, lz - 250, x1, zTop + 380],
    hide: (d) => d.role === ROLE.gutter || d.role === ROLE.snowGuard || d.role === ROLE.roofLadder,
    marks: (g) => `${rect(g, y0, lz - 250, y0 + 22, zTop + 380, '#d9cfbf')}${rect(g, y0 + 22, lz - 250, y0 + 31, zTop + 380, '#8a7356')}`
      + `${pl(g, [[y0 - 220, zf - 20], [y0 - 4, zf], [y0 - 4, zf + up], [y0 + 14, zf + up + 18]], RED, 2.6)}${pl(g, [[y0 - 60, zf + up + 40], [y0 + 22, zf + up + 40]], '#555', 1, '4 3')}`
      + `${pl(g, [[y0 - 400, zTop - 70], [y0 - 9, zTop - 40], [y0 - 9, zTop + 60]], GREEN, 2.2)}${pl(g, [[y0 - 700, H - 4], [y0 - 3, H - 4], [y0 - 3, H + 80]], BLUE, 2.2)}`,
    notes: [
      { at: [y0 - 90, zf + 10], to: [x0 + 120, zTop + 330], text: tv('abutment flashing (vägganslutningsplåt, red): over the top of the covering, up the existing wall at least {u} mm, its top under the existing cladding or in a sawn groove with a sealing strip – never sealant alone', { u: up }) },
      { at: [y0 - 9, zTop + 20], to: [x0 + 120, zTop + 200], text: t('underlay (green) turned up the existing wall at least 100 mm and taped, behind the flashing') },
      wall ? { at: [y0 - 60, lz + 100], to: [x0 + 120, lz - 150], text: t('stud wall of its own, clear of the existing wall, a double top plate at the top plates of the extension; the trusses stand on it with a truss anchor each (see the shopping list)') }
        : own ? { at: [y0 - 60, lz + 100], to: [x0 + 120, lz - 150], text: t('glulam beam on posts of its own, clear of the existing wall, its top at the top plates; the trusses stand on it with a truss anchor each (see the shopping list for the posts and their bases)') }
        : { at: [y0 - 22, lz + 100], to: [x0 + 120, lz - 150], text: t('ledger (bärregel) on the existing wall, its top at the top plates: the existing cladding removed along it, screwed through the wind barrier into every stud (see the shopping list); the trusses stand on it with a truss anchor each') },
      own || wall ? { at: [y0 + 15, H + 300], to: [x1 - 30, lz - 200], text: t('the existing building, not part of the work: it carries none of the roof; only the flashing and the underlay meet it') }
        : { at: [y0 + 15, H + 300], to: [x1 - 30, lz - 200], text: t('the existing building, not part of the work: it carries the high side of the roof – the structural engineer checks the wall, its studs and its foundation') },
      { at: [y0 - 3, H + 40], to: [x0 + 120, H + 260], text: t('vapour barrier (blue) of the ceiling taped to the existing wall with a sealing strip: an airtight joint; the loose-fill against the existing wall') },
    ] };
}

/** Where a new wall meets the existing wall, a plan section at half the height of the wall. */
export function wallJoint(model, t) {
  const ex = model.shapes.find((d) => d.role === ROLE.existing); if (!ex) return null;
  const n = ex.n, along = [n[1], -n[0], 0], y0 = dot(ex.bottom[0], n), F = { r: along, up: n, n: [0, 0, 1] }, c = 1200;
  // the end stud of a new wall against the existing one, the last along it (the outside then lies beyond it)
  const ends = model.parts.filter((d) => d.role === ROLE.endStud && Math.abs(Math.max(...[...d.bottom, ...d.top].map((p) => dot(p, n))) - y0) < 2).map((d) => bbox([[...d.bottom, ...d.top].map((p) => [dot(p, along), dot(p, n)])])).sort((a, b) => b[2] - a[2]);
  const e = ends[0]; if (!e) return null;
  const clad = model.shapes.filter((d) => d.role === ROLE.cladding).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[0] > e[2] - 5 && q[0] < e[2] + 200 && q[3] > y0 - 400);
  const out = clad.length ? Math.max(...clad.map((q) => q[2])) : e[2] + 60, x0 = e[0] - 190, x1 = out + 190, inner = e[0] - 90;
  return { title: t('New wall against the existing building, seen from above'), s: 0.5, scales: [5, 10], F, c, box: [x0, y0 - 380, x1, y0 + 140],
    hide: (d) => d.layer === 'roof' || d.role === ROLE.batten,
    marks: (g) => `${rect(g, out + 26, y0, x1, y0 + 22, '#d9cfbf')}${rect(g, x0, y0 + 22, x1, y0 + 31, '#8a7356')}${rect(g, e[2] + 4, y0 - 12, out + 26, y0 - 2, '#6b4fa0', 'none')}`
      + `${rect(g, out, y0 - 90, out + 22, y0 + 40, WOOD)}${pl(g, [[e[2] + 9, y0 - 300], [e[2] + 9, y0 - 4], [e[2] + 90, y0 - 4]], GREEN, 2.2)}${pl(g, [[inner + 75, y0 - 300], [inner + 75, y0 - 4], [inner - 40, y0 - 4]], BLUE, 2.2)}`,
    notes: [
      { at: [(e[0] + e[2]) / 2, y0 - 25], to: [x0 + 60, y0 - 380], text: t('end stud of the new wall against the existing wall, screwed to its studs c/c 600 only to hold it in line: the extension is braced by its own walls and stands on its own foundation') },
      { at: [e[2] + 60, y0 - 7], to: [x1 - 40, y0 - 380], text: t('expanding sealing strip (fogband, purple) in the joint over the whole height: the two buildings may move a little against each other') },
      { at: [e[2] + 9, y0 - 150], to: [x1 - 40, y0 - 250], text: t('wind barrier (green) of the new wall lapped and taped onto the wind barrier of the existing wall; the existing cladding cut back to the new wall') },
      { at: [out + 11, y0 - 40], to: [x1 - 40, y0 + 120], text: t('outside: a cover board over the joint, its edge free of the existing cladding by a few mm, painted') },
      { at: [inner + 75, y0 - 120], to: [x0 + 60, y0 - 230], text: t('inside: the vapour barrier (blue) taped to the existing wall with a sealing strip; the plasterboard with a flexible joint at the existing wall') },
      { at: [x0 + 200, y0 + 80], to: [x0 + 60, y0 + 120], text: t('the existing building, not part of the work; inside the extension its cladding comes off, its wind barrier stays') },
    ] };
}

export const existingDetails = [['abutment', abutment], ['leanAbutment', leanAbutment], ['wallJoint', wallJoint]];
