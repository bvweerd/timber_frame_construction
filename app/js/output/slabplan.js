// The foundation plan of a house: the slab with its thickenings and pads, or the crawl space. SVG string with data-s (px
// per mm) for the sheets.
import { bbox } from './project2d.js';
import { esc, template } from './svgkit.js';

/** A dimension line between two plan points with its length, offset to the left of a→b. */
function dim(out, a, b, P, label) {
  const [x1, y1] = P(a), [x2, y2] = P(b), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI, up = ang > 90 || ang < -90 ? ang + 180 : ang;
  out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#333" stroke-width="0.6"/>${[[x1, y1], [x2, y2]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8" fill="#333"/>`).join('')}`
    + `<text transform="translate(${mx.toFixed(1)},${my.toFixed(1)}) rotate(${up.toFixed(1)})" y="-3" text-anchor="middle" font-size="10">${label}</text>`);
}

/**
 * Foundation plan of a slab on ground: the outline with the thickened edge in its edge elements, the thickened strips
 * under load-bearing interior walls and the pads under posts (sized by calculation), the anchor bolts and the main
 * dimensions. @param {any} model @param {(s: string) => string} [t] @param {{ s?: number }} [o]
 */
export function slabPlan(model, t = (x) => x, { s = 0.05 } = {}) {
  const L = model.layout, F = L?.slab;
  if (!L?.outline?.length || !F || F.kind === 'crawl' || !F.edge) return '';
  const tv = (k, v) => template(t, k, v);
  const [x0, y0, x1, y1] = bbox([L.outline]), strips = F.strips ?? [], all = F.pads ?? [], pads = all.filter((x) => !x.holdDown), holds = all.filter((x) => x.holdDown);
  const bolts = (F.anchors ?? []).filter((x) => x.kind === 'bolt'), plugs = (F.anchors ?? []).filter((x) => x.kind === 'plug'), held = (L.holdDowns ?? []).filter((x) => L.wallAxes[x.wall]?.o[2] === 0).flatMap((x) => (x.at ?? []).map((u, i) => { const A = L.wallAxes[x.wall], v = (L.spans[x.wall][0] + L.spans[x.wall][1]) / 2, m = x.v ?? v, e = u + (i ? -42 : 42); return { at: [0, 1].map((k) => A.o[k] + A.u[k] * e + A.v[k] * m), n: x.n }; }));
  const legend = [
    tv('Thickened edge {w} × {d} in the edge elements, on EPS {e}', { w: F.edge[0], d: F.edge[1], e: F.edgeEps ?? 'S100' }),
    tv('Strips and pads {d} deeper than the slab:', { d: F.thickening }),
    ...strips.map((x) => (x.eps ? tv('strip under wall {wall}, {w} wide, on EPS {e}', { wall: x.wall, w: x.width, e: x.eps }) : tv('strip under wall {wall}, {w} wide', { wall: x.wall, w: x.width }))),
    ...(F.runs?.length ? [tv('the edge run on into the slab at the inward corner, {w} wide', { w: F.runs[0].width })] : []),
    ...pads.map((x, i) => tv('{no}: pad {w} × {w}, {post}', { no: `P${i + 1}`, w: x.size, post: t(x.post.replace(/ \(from the upper storey\)/, '')) })),
    ...(holds.length ? [tv('{no}: {n} × {w} × {w} under the anchor of a hold-down', { no: 'H', n: holds.length, w: holds[0].size })] : []),
    ...(L.stove ? [tv(L.stove.air ? 'K: the wood stove, about {k} kg; outside air to it in a duct Ø{d} under the slab, laid before the pour' : 'K: the wood stove, about {k} kg', { k: Math.round(L.stove.kg), d: L.stove.duct })] : []),
    tv('●: {n} anchor bolts in the bottom plates, at the places in the wall drawings', { n: bolts.length }),
    ...(plugs.length ? [tv('○: {n} hammer-in plugs in the other interior walls', { n: plugs.length })] : []),
    ...(L.holdDowns?.length ? [tv('Red: the {n} hold-downs with their own anchors', { n: held.length })] : []),
  ];
  const lw = Math.max(...legend.map((l) => l.length)) * 5.4 + 20;
  const pad = 40, W = (x1 - x0) * s + 2 * pad + 50 + lw, H = Math.max((y1 - y0) * s, 13 * (legend.length + 1)) + 2 * pad + 60;
  const X = (x) => pad + (x - x0) * s, Y = (y) => pad + 20 + (y1 - y) * s, P = (p) => [Number(X(p[0]).toFixed(1)), Number(Y(p[1]).toFixed(1))];
  const pts = (poly) => poly.map((p) => P(p).join(',')).join(' ');
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="slab-plan" data-s="${s}" font-family="sans-serif" font-size="11">`];
  out.push(`<text x="12" y="18" font-size="14" font-weight="bold">${esc(t('Foundation plan (slab on ground)'))}</text>`);
  out.push(`<defs><clipPath id="slab-in"><polygon points="${pts(L.outline)}"/></clipPath><pattern id="slab-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#666" stroke-width="0.8"/></pattern></defs>`);
  out.push(`<polygon points="${pts(L.outline)}" fill="#e6e6e3" stroke="none"/>`);
  // the thickened edge: the outline stroked twice its width, clipped to the inside
  out.push(`<polygon points="${pts(L.outline)}" fill="none" stroke="#b9b9b4" stroke-width="${(2 * F.edge[0] * s).toFixed(1)}" clip-path="url(#slab-in)"/>`);
  for (const x of [...strips, ...(F.runs ?? [])]) {
    const u = [x.b[0] - x.a[0], x.b[1] - x.a[1]], l = Math.hypot(...u), n = [-u[1] / l * x.width / 2, u[0] / l * x.width / 2];
    out.push(`<polygon points="${pts([[x.a[0] - n[0], x.a[1] - n[1]], [x.b[0] - n[0], x.b[1] - n[1]], [x.b[0] + n[0], x.b[1] + n[1]], [x.a[0] + n[0], x.a[1] + n[1]]])}" fill="url(#slab-hatch)" stroke="#444" stroke-width="0.8" stroke-dasharray="5 3"/>`);
    if (x.run) continue;
    const m = P([(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2]);
    out.push(`<text x="${m[0]}" y="${m[1] - x.width * s / 2 - 4}" text-anchor="middle" font-size="10" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(x.wall)}: ${x.width}</text>`);
  }
  [...pads, ...holds].forEach((x, i) => {
    const k = x.size / 2, c = x.at;
    out.push(`<polygon points="${pts([[c[0] - k, c[1] - k], [c[0] + k, c[1] - k], [c[0] + k, c[1] + k], [c[0] - k, c[1] + k]])}" fill="url(#slab-hatch)" stroke="#444" stroke-width="0.8" stroke-dasharray="5 3"/>`);
    const [cx, cy] = P(c);
    out.push(`<circle cx="${cx}" cy="${cy}" r="8" fill="#fff" stroke="#333"/><text x="${cx}" y="${cy + 3.5}" text-anchor="middle" font-size="9">${x.holdDown ? 'H' : `P${i + 1}`}</text>`);
  });
  if (L.stove) { const [kx, ky] = P(L.stove.at); out.push(`<polygon points="${pts(L.stove.plate)}" fill="#fff" stroke="#8a4b2a" stroke-width="1"/><circle cx="${kx}" cy="${ky}" r="8" fill="#fff" stroke="#8a4b2a"/><text x="${kx}" y="${ky + 3.5}" text-anchor="middle" font-size="9">K</text>`); }
  for (const a of bolts) { const [ax, ay] = P(a.at); out.push(`<circle class="anchor-bolt" cx="${ax}" cy="${ay}" r="2.2" fill="#222"/>`); }
  for (const a of plugs) { const [ax, ay] = P(a.at); out.push(`<circle class="anchor-plug" cx="${ax}" cy="${ay}" r="1.7" fill="#fff" stroke="#222" stroke-width="0.7"/>`); }
  // on a pad the ring goes around its letter
  for (const a of held) {
    const [ax, ay] = P(a.at), pad = holds.map((x) => P(x.at)).find((c) => Math.hypot(c[0] - ax, c[1] - ay) < 8);
    out.push(pad ? `<circle class="hold-down" cx="${pad[0]}" cy="${pad[1]}" r="10" fill="none" stroke="#c0392b" stroke-width="2"/>` : `<rect class="hold-down" x="${(ax - 2.6).toFixed(1)}" y="${(ay - 2.6).toFixed(1)}" width="5.2" height="5.2" fill="#c0392b"/>`);
  }
  out.push(`<polygon points="${pts(L.outline)}" fill="none" stroke="#222" stroke-width="1.4"/>`);
  dim(out, [x0, y0 - 800], [x1, y0 - 800], P, `${Math.round(x1 - x0)}`);
  dim(out, [x1 + 800, y0], [x1 + 800, y1], P, `${Math.round(y1 - y0)}`);
  const lx = X(x1) + 90, ly = Y(y1) + 10;
  out.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="10" font-weight="bold">${esc(t('Foundation'))}</text>`);
  legend.forEach((l, i) => out.push(`<text x="${lx.toFixed(1)}" y="${(ly + 13 * (i + 1)).toFixed(1)}" font-size="10">${esc(l)}</text>`));
  out.push(`<text x="12" y="${H - 8}" font-size="10">${esc(t('Seen from above; outside of the wall frames. Strips and pads sized by calculation (Structure tab); the engineer decides the reinforcement.'))}</text>`);
  out.push('</svg>');
  return out.join('');
}
