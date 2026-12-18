// Floor plan (*planritning*): a horizontal section through the model at the cut height (1.1 m above the floor), as a
// builder reads it: every part that is cut (studs, plates of openings, cladding, corner boards) with its true shape,
// windows and doors with their symbol (doors swing outwards, as Swedish exterior doors do), the roof outline dashed,
// and dimension chains per wall: openings and the overall size. Generic: it cuts the parts, so it shows any wall
// build-up and any plan the generators make. Returns SVG as a string.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const CUT = 1100;   // mm above the top of the floor

/** Points where the edges of a part (convex prism) cross the plane z = c, as [x, y]. */
function section(part, c) {
  const B = part.bottom, T = part.top, n = B.length, pts = [];
  const edge = (p, q) => {
    if ((p[2] - c) * (q[2] - c) > 0 || p[2] === q[2]) return;
    const k = (c - p[2]) / (q[2] - p[2]);
    pts.push([p[0] + k * (q[0] - p[0]), p[1] + k * (q[1] - p[1])]);
  };
  for (let i = 0; i < n; i++) { edge(B[i], B[(i + 1) % n]); edge(T[i], T[(i + 1) % n]); edge(B[i], T[i]); }
  return hull(pts);
}

/** Convex hull (monotone chain) of 2D points. */
function hull(pts) {
  if (pts.length < 3) return [];
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  const h = [...lo.slice(0, -1), ...up.slice(0, -1)];
  return h.length >= 3 ? h : [];
}

/**
 * @param {any} model the builder after generation
 * @param {(s: string) => string} [t] translation
 * @param {{ width?: number }} [o] width of the drawing in px
 */
export function planDrawing(model, t = (s) => s, { width = 900 } = {}) {
  const L = model.layout;
  if (!L?.wallAxes) return '';
  const z = L.zF + CUT;
  const cuts = model.parts.map((d) => ({ d, poly: section(d, z) })).filter((x) => x.poly.length);
  if (!cuts.length) return '';
  // extent: the roof outline (overhang) or the cut parts, whichever is larger
  const xs = cuts.flatMap((x) => x.poly.map((p) => p[0])), ys = cuts.flatMap((x) => x.poly.map((p) => p[1]));
  const roof = L.roofOutline;
  const x0 = Math.min(...xs, roof?.[0] ?? Infinity), x1 = Math.max(...xs, roof?.[2] ?? -Infinity);
  const y0 = Math.min(...ys, roof?.[1] ?? Infinity), y1 = Math.max(...ys, roof?.[3] ?? -Infinity);
  const pad = 110, s = (width - 2 * pad) / (x1 - x0);
  // plan seen from above: x to the right, y up (front wall at the bottom of the sheet)
  const X = (x) => pad + (x - x0) * s, Y = (y) => pad + (y1 - y) * s;
  const P = (p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`;
  const H = (y1 - y0) * s + 2 * pad + 30;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${H.toFixed(0)}" style="max-width:${width}px" class="plan-drawing" font-family="sans-serif" font-size="11">`];
  out.push(`<text x="12" y="20" font-size="14" font-weight="bold">${esc(t('Floor plan'))} – ${esc(t('section at'))} ${CUT} mm ${esc(t('above the floor'))}</text>`);
  if (roof) out.push(`<rect x="${X(roof[0])}" y="${Y(roof[3])}" width="${(roof[2] - roof[0]) * s}" height="${(roof[3] - roof[1]) * s}" fill="none" stroke="#777" stroke-dasharray="8 5"><title>${esc(t('roof outline'))}</title></rect>`);
  // the cut parts, cladding lighter than framing
  for (const { d, poly } of cuts) {
    const clad = /cladding|board|corner/i.test(d.group === 'boards' ? 'board' : d.name);
    out.push(`<polygon points="${poly.map(P).join(' ')}" fill="${clad ? '#f0dfbd' : model.cat.colour(d.group)}" stroke="#4a3b22" stroke-width="${clad ? 0.4 : 0.7}"><title>${esc(t(d.name))} ${esc(d.section ?? '')}</title></polygon>`);
  }
  // openings: windows as three thin lines across the wall, doors with leaf and swing (outwards, hinge side from the project)
  for (const [wall, list] of Object.entries(L.openings)) {
    const A = L.wallAxes[wall];
    const w = (u, v) => [A.o[0] + u * A.u[0] + v * A.v[0], A.o[1] + u * A.u[1] + v * A.v[1]];
    const depth = L.wallDepth;
    for (const o of list) {
      if (o.kind === 'window') {
        for (const v of [0.35, 0.5, 0.65]) out.push(`<line x1="${X(w(o.u0, v * depth)[0])}" y1="${Y(w(o.u0, v * depth)[1])}" x2="${X(w(o.u1, v * depth)[0])}" y2="${Y(w(o.u1, v * depth)[1])}" stroke="#3d6f8f" stroke-width="${v === 0.5 ? 1.2 : 0.6}"/>`);
      } else {
        const hingeU = o.hinge === 'right' ? o.u1 : o.u0, free = o.hinge === 'right' ? o.u0 : o.u1, r = o.u1 - o.u0;
        const pivot = w(hingeU, 0), tip = w(hingeU, -r), end = w(free, 0);
        out.push(`<line x1="${X(pivot[0])}" y1="${Y(pivot[1])}" x2="${X(tip[0])}" y2="${Y(tip[1])}" stroke="#333" stroke-width="1.4"/>`);
        // SVG arc from the open leaf back to the closed position
        const sweep = (() => { const a = [tip[0] - pivot[0], tip[1] - pivot[1]], b = [end[0] - pivot[0], end[1] - pivot[1]]; return a[0] * b[1] - a[1] * b[0] > 0 ? 0 : 1; })();
        out.push(`<path d="M ${P(tip)} A ${r * s} ${r * s} 0 0 ${sweep} ${P(end)}" fill="none" stroke="#333" stroke-width="0.6" stroke-dasharray="3 2"/>`);
      }
      const m = w((o.u0 + o.u1) / 2, depth + 140);
      out.push(`<text x="${X(m[0])}" y="${Y(m[1]) + 4}" text-anchor="middle" font-size="10" fill="#3d6f8f">${esc(o.id)}</text>`);
    }
  }
  // dimension chains outside each wall: openings (first line) and the overall frame (second line)
  const dim = (a, b, off, labels) => {
    const n = [-(b[1] - a[1]), b[0] - a[0]], l = Math.hypot(...n) || 1, k = [(n[0] / l) * off, (n[1] / l) * off];
    const A2 = [a[0] + k[0], a[1] + k[1]], B2 = [b[0] + k[0], b[1] + k[1]];
    out.push(`<line x1="${X(A2[0])}" y1="${Y(A2[1])}" x2="${X(B2[0])}" y2="${Y(B2[1])}" stroke="#333" stroke-width="0.6"/>`);
    for (const p of [A2, B2]) out.push(`<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="1.6" fill="#333"/>`);
    if (labels) {
      const m = [(A2[0] + B2[0]) / 2, (A2[1] + B2[1]) / 2], ang = (Math.atan2(-(B2[1] - A2[1]), B2[0] - A2[0]) * 180) / Math.PI;
      const up = ang > 90 || ang < -90 ? ang + 180 : ang;
      out.push(`<text transform="translate(${X(m[0]).toFixed(1)},${Y(m[1]).toFixed(1)}) rotate(${up.toFixed(1)})" y="-3" text-anchor="middle" font-size="10">${Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))}</text>`);
    }
  };
  for (const [wall, A] of Object.entries(L.wallAxes)) {
    const [f0, f1] = L.frames[wall];
    const w = (u) => [A.o[0] + u * A.u[0], A.o[1] + u * A.u[1]];
    // outside = −v; the normal of dim() points left of a→b, so order the ends so that left is outside
    const left = (u0, u1) => (A.u[0] * -A.v[1] - A.u[1] * -A.v[0] > 0 ? [w(u0), w(u1)] : [w(u1), w(u0)]);
    const stops = [f0, ...L.openings[wall].flatMap((o) => [o.u0, o.u1]), f1];
    const off1 = L.cladding + 380, off2 = L.cladding + 560;
    if (stops.length > 2) for (let i = 0; i < stops.length - 1; i++) dim(...left(stops[i], stops[i + 1]), off1, true);
    dim(...left(f0, f1), off2, true);
  }
  out.push(`<text x="12" y="${(H - 10).toFixed(0)}" font-size="10">${esc(t('Dimensions in mm: outside of the wall frames and rough openings. Doors open outwards. Dashed: roof outline.'))}</text>`);
  out.push('</svg>');
  return out.join('');
}
