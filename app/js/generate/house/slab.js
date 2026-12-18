// Slab on ground (*platta på mark*) under the exterior loop: concrete on EPS, with edge elements and a thickened
// edge, reinforcement mesh and a moisture/radon membrane; drawn as shapes, counted by volume, area and length. An
// orthogonal plan of any shape is split into rectangles (the shapes must be convex). docs/plan.md §7.

/** Orthogonal polygon → non-overlapping rectangles [x0, y0, x1, y1] (cells of its own coordinates, merged per row). */
export function rectangles(poly) {
  const xs = [...new Set(poly.map((p) => p[0]))].sort((a, b) => a - b), ys = [...new Set(poly.map((p) => p[1]))].sort((a, b) => a - b);
  const inside = (x, y) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  const out = [];
  for (let j = 0; j < ys.length - 1; j++) {
    let start = null;
    for (let i = 0; i < xs.length; i++) {
      const isIn = i < xs.length - 1 && inside((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2);
      if (isIn && start == null) start = xs[i];
      if (!isIn && start != null) { out.push([start, ys[j], xs[i], ys[j + 1]]); start = null; }
    }
  }
  return out;
}

/** @param {any} h house context */
export function slab(h) {
  const { b, outline, rules } = h, S = rules.framing.house.slab;
  if (outline.length < 4) return;
  const rects = rectangles(outline);
  const A = rects.reduce((s, [x0, y0, x1, y1]) => s + (x1 - x0) * (y1 - y0), 0) / 1e6;
  const P = outline.reduce((s, p, i) => s + Math.hypot(...[0, 1].map((k) => outline[(i + 1) % outline.length][k] - p[k])), 0) / 1000;
  b.begin('Slab on ground', 'edge elements and EPS on compacted crushed stone, membrane, mesh, concrete');
  const concrete = b.cat.material('concrete_c25'), eps = b.cat.material('eps_s100_100');
  for (const [x0, y0, x1, y1] of rects) {
    for (const [z0, z1, m, name] of [[-S.concrete_mm, 0, concrete, 'Concrete slab'], [-S.concrete_mm - S.eps_mm, -S.concrete_mm, eps, 'EPS under the slab']]) {
      b.shape({ name, poly: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], n: [0, 0, 1], axis: [1, 0, 0], t: z1 - z0, colour: m.colour, layer: 'floor', kg: name.startsWith('Concrete') ? ((x1 - x0) * (y1 - y0) * (z1 - z0) * 2.4e-6) : 0 });
    }
  }
  const [bw, bd] = S.edge_beam;
  b.quantity('concrete_c25', A * (S.concrete_mm / 1000) + P * (bw / 1000) * (bd / 1000), `slab ${S.concrete_mm} mm + thickened edge ${bw} × ${bd}`);
  b.quantity('eps_s100_100', A * (S.eps_mm / 100), `${S.eps_mm / 100} layers of 100 mm, joints staggered`);
  b.quantity('edge_element', P, 'around the slab, corner elements at the corners');
  b.quantity('reinforcement_mesh', A, 'one layer in the slab, extra bars in the edge');
  b.quantity('radon_membrane', A, 'under the EPS, laps taped');
  b.end();
  b.infoLine('Slab', `${A.toFixed(1)} m², perimeter ${P.toFixed(1)} m, ${S.concrete_mm} mm concrete on ${S.eps_mm} mm EPS`);
  b.step('Slab: excavate, compact crushed stone, set out the edge elements, lay EPS and the membrane, reinforcement, cast and level; cure before the walls go on.');
  return { area: A, perimeter: P };
}
