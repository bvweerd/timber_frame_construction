// The knee wall of a mono-pitch roof on rafters (sheets D, "Details"): the top of the high wall, the knee wall on its
// top plate and the sloping ceiling under the rafters, cut across the wall between two studs. The vapour barrier
// (ångspärr) of the three is drawn as a line with its laps: the airtight layer goes on unbroken (laps of 200 mm, taped:
// practice, as in the eaves and gable details; the makers' instructions decide). Pure.
import { cut, bbox } from './project2d.js';
import { ROLE } from '../core/roles.js';
import { mapped, dot, pl, frameAcross, clearCut, layerAt, BLUE, GREEN } from './detailkit.js';

/** The knee wall of a mono-pitch roof on rafters, cut across the high wall. */
export function kneeWall(model, t) {
  const L = model.layout, E = L.eavesDetail, K = L.roofFrame?.find((f) => f.knee?.wall)?.knee, tv = mapped(t);
  if (!E || !K || !L.wallAxes?.[K.wall]) return null;
  const w = K.wall, A = L.wallAxes[w], F = frameAcross(A), len = L.lengths?.[w] ?? 0, c = clearCut(model, w, F, len / 2); if (c == null) return null;
  const out = dot(A.o, F.r), H = E.H, zK = H + K.height, tan = E.tan;
  const plates = model.parts.filter((d) => d.element?.includes('/knee/')).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q]));
  if (!plates.length) return null;
  const xin = Math.max(...plates.map((q) => q[2])), vb = layerAt(model, F, c, H - 400, ROLE.vapourBarrier, out)?.[0] ?? xin, wind = model.parts.some((d) => d.element?.includes('/windBeam/'));
  const ceil = (x) => zK - (x - xin) * tan, x1 = xin + 900;
  return { title: t('Knee wall of the mono-pitch roof (knävägg)'), s: 0.3, scales: [10, 20, 25, 50], F, c, minW: 740, box: [out - 350, H - 520, x1, zK + 330],
    hide: (d) => d.role === ROLE.gutter || d.role === ROLE.snowGuard || d.role === ROLE.roofLadder,
    marks: (g) => `${pl(g, [[vb, H - 520], [vb, H - 6], [xin + 6, H - 6], [xin + 6, ceil(xin + 6) - 6], [x1, ceil(x1) - 6]], BLUE, 2.2)}`
      + `${pl(g, [[vb + 8, H - 210], [vb + 8, H + 2], [xin + 14, H + 2], [xin + 14, H + 200]], BLUE, 1.2, '4 2')}${pl(g, [[xin + 14, zK - 220], [xin + 14, ceil(xin + 14) - 14], [xin + 220, ceil(xin + 220) - 14]], BLUE, 1.2, '4 2')}`
      + `${pl(g, [[out - 9, H - 520], [out - 9, zK]], GREEN, 2)}`,
    notes: [
      { at: [vb, H - 300], to: [out - 260, H - 420], text: t('vapour barrier (ångspärr, blue) of the wall, behind the service battens') },
      { at: [xin + 6, H + 60], to: [x1 - 80, H - 380], text: t('at the top plate: the vapour barrier of the wall lapped at least 200 mm onto that of the knee wall and taped, clamped by the bottom plate of the knee wall where it lies under it (a strip laid over the top plate before the knee wall goes up)') },
      { at: [xin + 6, (H + zK) / 2], to: [x1 - 80, (H + zK) / 2], text: tv('knee wall {s}, {h} mm on the top plate: insulated between the studs, vapour barrier and plasterboard on the inside', { s: K.section.replace('x', ' × '), h: K.height }) },
      { at: [xin + 40, ceil(xin + 40) - 6], to: [x1 - 80, zK + 250], text: t('at the rafters: the vapour barrier of the knee wall lapped at least 200 mm onto that of the sloping ceiling and taped, over the inner top edge of the plate; no joint in the corner itself') },
      { at: [out - 9, zK - 200], to: [out - 260, zK + 200], text: t('wind barrier (green) and cladding carried up from the wall over the knee wall to the rafters') },
      ...(wind ? [{ at: [vb + 160, H - 50], to: [out - 260, H - 150], text: t('wind beam (vindbalk) on the room side of the service battens: the vapour barrier runs whole behind it, its screws through the battens sealed with tape') }] : []),
    ] };
}
