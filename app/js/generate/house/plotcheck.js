// The boundary points of the plot as the user typed them (core/plot.js): what is wrong with them, and a house that does not
// stand on the plot with them or stands near its boundary.
import { grow } from '../../core/geometry.js';
import { inPlot, plotCorners, plotOf, toSide } from '../../core/plot.js';

/** @param {any} h house context (index.js) */
export function plotMessages(h) {
  const Q = plotOf(h.outline, h.project);
  if (Q.problem) h.b.message('warning', Q.problem === 'few' ? 'Plot: fewer than three boundary points could be read – one point on a line: east, north and, where known, the level, in metres. The plot is drawn as a rectangle until then.' : 'Plot: the sides between the boundary points cross each other – enter the points in the order of the boundary, going round. The plot is drawn as a rectangle until then.', 'site.plot');
  else if (Q.poly && !h.outline.every((p) => inPlot(Q, p))) h.b.message('warning', 'Plot: the house does not stand on the plot with all its corners – check the middle of the house on the map and the direction of north.', 'site.plot');
  else if (!Q.assumed) {
    // from the outside of the cladding to the nearest side
    const F = grow(h.outline, Math.max(0, ...h.walls.filter((w) => w.exterior).flatMap((w) => w.layers.map((l) => -l.p)))), C = plotCorners(Q), lim = h.rules.permit.boundary_mm, d = Math.min(...C.map((a, i) => toSide(F, [a, C[(i + 1) % C.length]]).d));
    if (d < lim && F.every((p) => inPlot(Q, p))) h.b.message('info', `Plot: the house stands ${(Math.floor(d / 100) / 10).toFixed(1)} m from the boundary, nearer than ${(lim / 1000).toFixed(1)} m. The detailed plan often forbids that: check it and ask the neighbours for their consent in writing. Think of the building on the other side too: ${h.rules.buildingTypes.fire_distance.free_mm / 1000} m between buildings, or protection against fire.`, 'site.boundary');
  }
}
