// The floor heating plan of a storey: the loops as they are laid, the way from the manifold through the doorways, and
// the list the installer sets the manifold by. From layout.heating (generate/house/floorheating.js).
import { esc, template } from './svgkit.js';
import { line, patch, planFrame } from './planframe.js';

const COLOURS = ['#c0392b', '#1f5fbf', '#2e7d32', '#8e44ad', '#b9770e', '#117a8b', '#7b241c', '#4a5568'];

/** @param {any} model @param {any} H one entry of layout.heating @param {(s: string) => string} [t] */
export function heatingPlan(model, H, t = (x) => x, { s = 0.05 } = {}) {
  const L = model.layout, tv = (k, v = {}) => template(t, k, v), W = H.water, cover = H.type === 'slab';
  const legend = [
    [line('#c0392b', 1.6), t(cover ? 'pipe 17 × 2.0 tied under the mesh, one colour per loop; each loop in one piece' : 'pipe 17 × 2.0 in the grooves of the chipboard with aluminium plates, across the joists; each loop in one piece')],
    [line('#666', 3, '2 2'), t('supply and return of the loops on their way to the manifold, through the doorways only')],
    [patch('#222'), tv('manifold (fördelare) with mixing unit in a cabinet, in {r}', { r: H.manifold.room })],
    [patch('#d2cfc8'), t('walls: no pipe under them, and at least 100 mm clear of them – the bolts and plugs of the bottom plates meet no pipe')],
    ['', tv(W.down > 50 ? 'water {a} / {b} °C at {te} °C outside; {kw} kW, of which {d} kW downwards' : 'water {a} / {b} °C at {te} °C outside; {kw} kW', { a: Math.round(W.supply), b: Math.round(W.supply - W.drop), te: H.Te, kw: ((W.need + W.down) / 1000).toFixed(1), d: (W.down / 1000).toFixed(1) })],
  ];
  const table = (x, y) => {
    const cols = [0, 34, 176, 232, 292, 350], head = ['loop', 'room', 'pipe', 'spacing', 'flow', 'floor'], room = (l) => H.rooms.find((r) => r.id === l.room);
    const out = [`<text x="${x}" y="${y}" font-size="11" font-weight="bold">${esc(t('Loops'))}</text>`, ...head.map((h, i) => `<text x="${x + cols[i]}" y="${y + 16}" font-size="9" font-style="italic">${esc(t(h))}</text>`)];
    H.loops.forEach((l, i) => {
      const yy = y + 31 + i * 14, r = room(l);
      [String(l.no), l.name, `${Math.round(l.length / 1000)} m`, `c/c ${l.spacing}`, `${l.flow.toFixed(1)} l/min`, `${r.surface.toFixed(0)} °C`].forEach((v, k) => out.push(`<text x="${x + cols[k]}" y="${yy}" font-size="10"${k ? '' : ` font-weight="bold" fill="${COLOURS[(l.no - 1) % COLOURS.length]}"`}>${esc(v)}</text>`));
      out.push(`<line x1="${x}" y1="${yy + 4}" x2="${x + 390}" y2="${yy + 4}" stroke="#ccc" stroke-width="0.4"/>`);
    });
    return { svg: out.join(''), h: 44 + H.loops.length * 14, w: 400 };
  };
  const title = t(H.storey ? 'Floor heating, upper storey' : 'Floor heating, ground storey');
  return planFrame({ title, cls: 'heating-plan', around: L.outline, margin: 300, s, legend, extra: table,
    foot: t('Checked: every loop at most 100 m, the floor surface against EN 1264, no pipe under a wall. Flows for a drop of 5 °C at the design winter temperature. No pipes under a fixed kitchen or a bath: shift them on site. The installer designs, balances and pressure-tests the system.'),
    draw: (g) => {
      const out = [`<polygon points="${g.pts(L.outline)}" fill="#fff" stroke="#222" stroke-width="1"/>`];
      const St = H.storey ? H.hole : null;
      if (St) { const [a, b, c, d] = St; out.push(`<polygon points="${g.pts([[a, c], [b, c], [b, d], [a, d]])}" fill="#f2f0eb" stroke="#777" stroke-width="0.6" stroke-dasharray="4 3"/>`); const [x, y] = g.P([(a + b) / 2, (c + d) / 2]); out.push(`<text x="${x}" y="${y}" text-anchor="middle" font-size="10" fill="#555">${esc(t('stairs'))}</text>`); }
      for (const id of L.storeys[H.storey].walls) {
        const A = L.wallAxes[id], [p, q] = L.spans[id], at = (u, v) => [0, 1].map((k) => A.o[k] + A.u[k] * u + A.v[k] * v), box = (a, b) => [at(a, p), at(b, p), at(b, q), at(a, q)], len = L.lengths[id];
        const doors = (L.openings[id] ?? []).filter((o) => o.kind === 'door').sort((a, b) => a.u0 - b.u0), cuts = [0, ...doors.flatMap((o) => [o.u0, o.u1]), len];
        for (let i = 0; i < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > 1) out.push(`<polygon points="${g.pts(box(cuts[i], cuts[i + 1]))}" fill="#d2cfc8" stroke="#777" stroke-width="0.5"/>`);
      }
      const path = (pts, colour, w, dash = '') => `<polyline points="${g.pts(pts)}" fill="none" stroke="${colour}" stroke-width="${w}" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
      for (const l of H.loops) out.push(path(l.pts, COLOURS[(l.no - 1) % COLOURS.length], 1.2));
      const seen = new Set(); for (const l of H.loops) { const k = JSON.stringify(l.feed); if (!seen.has(k) && l.feed.length > 1) { seen.add(k); out.push(path(l.feed, '#666', 3, '2 2')); } }
      for (const l of H.loops) {
        const xs = l.pts.map((p) => p[0]), ys = l.pts.map((p) => p[1]), [x, y] = g.P([(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]);
        out.push(`<rect x="${x - 24}" y="${y - 9}" width="48" height="18" rx="4" fill="#fff" stroke="${COLOURS[(l.no - 1) % COLOURS.length]}"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="10"><tspan font-weight="bold">${l.no}</tspan> · ${Math.round(l.length / 1000)} m</text>`);
      }
      const [mx, my] = g.P(H.manifold.at); out.push(`<rect x="${mx - 9}" y="${my - 5}" width="18" height="10" fill="#222"/>`);
      return out;
    } });
}
