// The joint of an extension with the existing building (sheets D, "Details"): the roof that ends against the existing
// wall (vägganslutning). The existing building is not part of the work; only what the new work does to it is drawn.
import { cut, bbox } from './project2d.js';
import { ROLE } from '../core/roles.js';
import { mapped, dot, pl, rect, RED, GREEN, BLUE } from './detailkit.js';

/** The roof against the existing wall, cut parallel to the ridge halfway up the slope. */
export function abutment(model, t) {
  const L = model.layout, E = L.eavesDetail, tv = mapped(t), ex = model.shapes.find((d) => d.role === ROLE.existing); if (!ex || !E || !L.roofRects?.length) return null;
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

export const existingDetails = [['abutment', abutment]];
