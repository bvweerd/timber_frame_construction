// Snow drifted into the valleys of a roof with wings (*ränndalar*, hipl.js). EN 1991-1-3 has no load case of its own for
// the valley where a wing meets the main roof at a right angle: 5.3.4 is written for multi-span roofs, two slopes that
// fall towards each other. The app takes it by analogy, as it does beside a gable dormer (loads.js valleySnow): μ2 on
// the line of the valley, falling in a straight line to μ1 at the ridges beside it. Cautious (part of the snow slides or
// melts off down the valley) and for the structural engineer to confirm; docs/roofs.md.
import { valleySnow } from '../../structure/loads.js';

/**
 * The valleys of the roof in its main frame: from the eaves at the inner corner p up to the ridge of the wing q; the
 * distance across the valley over which the drift falls to the snow of the plain roof: to the ridge of the wing on its
 * side, to the ridge of the main roof on the other. None where a side of the wing runs on in line with the main roof.
 * @param {any} M the main roof (h.strips[0]) @param {number} ov eaves overhang @returns {any[]}
 */
export function valleysOf(M, ov) {
  const D = M.c1 - M.c0;
  return (M.hipL?.wings ?? []).flatMap(({ wing: w, k }) => {
    const half = (w.a1 - w.a0) / 2, cw = k > 0 ? M.c1 : M.c0;
    return [[w.a0, 1, M.a0], [w.a1, -1, M.a1]].filter(([a, , end]) => Math.abs(a - end) > 1).map(([a, dir]) => (
      { p: [a - dir * ov, cw + k * ov], q: [a + dir * half, cw - k * half], a, dir, cw, k, wing: half / Math.SQRT2, main: D / 2 / Math.SQRT2 }));
  });
}

/** Snow on top of that of the plain roof (kN/m² of plan) at a point of the main frame; null when the roof has no valley. */
export function valleyField(h) {
  const M = h.strips[0], roof = h.project.building.roof, sn = h.loads.snow, V = M?.hipL ? valleysOf(M, roof.overhang) : [];
  const v = valleySnow(h.rules.structure, sn.sk, roof.pitch, roof.pitch), more = v.s - sn.s;
  if (!V.length || more <= 0) return null;
  const at = (a, c) => V.reduce((top, { p, q, a: a0, dir, cw, k, wing, main }) => {
    const u = [q[0] - p[0], q[1] - p[1]], L2 = u[0] ** 2 + u[1] ** 2, t = Math.min(1, Math.max(0, ((a - p[0]) * u[0] + (c - p[1]) * u[1]) / L2));
    const d = Math.hypot(a - p[0] - t * u[0], c - p[1] - t * u[1]), inWing = dir * (a - a0) > k * (cw - c);
    return Math.max(top, more * Math.max(0, 1 - d / (inWing ? wing : main)));
  }, 0);
  return { ...v, more, at };
}

/** The reaction (kN) of the field over a rectangle, each spot with its share w(c) at the support looked at. */
export function fieldReaction(at, [a0, a1], [c0, c1], w = (_c) => 1) {
  const nA = 8, nC = 40, da = (a1 - a0) / nA, dc = (c1 - c0) / nC;
  let sum = 0;
  for (let i = 0; i < nA; i++) for (let j = 0; j < nC; j++) { const c = c0 + (j + 0.5) * dc; sum += at(a0 + (i + 0.5) * da, c) * w(c); }
  return (sum * da * dc) / 1e6;
}

/** What the drift in the valleys is and where it counts, for the reader and the structural engineer. */
export function valleyMessage(h) {
  const f = valleyField(h);
  if (f) h.b.message('info', `Snow in the valleys of the wings: ${f.s.toFixed(2)} kN/m² on the line of the valley (μ2 = ${f.mu.toFixed(2)}), falling evenly to ${h.loads.snow.s.toFixed(2)} at the ridges beside it; in the reactions of the trusses and the girder on the walls and in the truss order. EN 1991-1-3 names no load for the valley of a wing across a roof: the app takes that of multi-span roofs (5.3.4), on the safe side; the structural engineer confirms it.`, 'roof.valley');
}
