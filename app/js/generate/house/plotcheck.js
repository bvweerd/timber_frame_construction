// The boundary points of the plot as the user typed them (core/plot.js): what is wrong with them, and a house that does not
// stand on the plot with them.
import { inPlot, plotOf } from '../../core/plot.js';

/** @param {any} h house context (index.js) */
export function plotMessages(h) {
  const Q = plotOf(h.outline, h.project);
  if (Q.problem) h.b.message('warning', Q.problem === 'few' ? 'Plot: fewer than three boundary points could be read – one point on a line: east, north and, where known, the level, in metres. The plot is drawn as a rectangle until then.' : 'Plot: the sides between the boundary points cross each other – enter the points in the order of the boundary, going round. The plot is drawn as a rectangle until then.', 'site.plot');
  else if (Q.poly && !h.outline.every((p) => inPlot(Q, p))) h.b.message('warning', 'Plot: the house does not stand on the plot with all its corners – check the middle of the house on the map and the direction of north.', 'site.plot');
}
