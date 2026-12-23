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
    [patch('#f3cfae'), t('supply and return of the loops on their way to the manifold, through the doorways only: they heat the floor they pass, so spread them over the whole strip')],
    [patch('#222'), tv('manifold (fördelare) with mixing unit in a cabinet, in {r}', { r: t(H.manifold.room) })],
    [patch('#d2cfc8'), t('walls: no pipe under them, and at least 100 mm clear of them – the bolts and plugs of the bottom plates meet no pipe')],
    ...(H.fixed.length ? [[patch('#efe6f5'), t('kitchen units, fridge and bathtub at the place of the furnishing proposal: no pipes under them')]] : []),
    ...(H.zones.some((z) => z.rooms.length > 1) ? [['', tv('one thermostat for: {z}', { z: H.zones.filter((z) => z.rooms.length > 1).map((z) => `${t(z.main.name)} + ${z.rooms.filter((r) => r !== z.main).map((r) => t(r.name)).join(' + ')}`).join('; ') })]] : []),
    ['', tv('pump: {q} l/min against {p} kPa; close the valves of the short loops until every loop gets its flow', { q: H.pump.flow.toFixed(1), p: Math.round(H.pump.head) })],
    ['', tv(W.down > 50 ? 'water {a} / {b} °C at {te} °C outside; {kw} kW, of which {d} kW downwards' : 'water {a} / {b} °C at {te} °C outside; {kw} kW', { a: Math.round(W.supply), b: Math.round(W.supply - W.drop), te: H.Te, kw: ((W.need + W.down) / 1000).toFixed(1), d: (W.down / 1000).toFixed(1) })],
  ];
  const table = (x, y) => {
    const cols = [0, 34, 168, 212, 262, 322, 368], head = ['loop', 'room', 'pipe', 'spacing', 'flow', 'loss', 'floor'], room = (l) => H.rooms.find((r) => r.id === l.room);
    const out = [`<text x="${x}" y="${y}" font-size="11" font-weight="bold">${esc(t('Loops'))}</text>`, ...head.map((h, i) => `<text x="${x + cols[i]}" y="${y + 16}" font-size="9" font-style="italic">${esc(t(h))}</text>`)];
    H.loops.forEach((l, i) => {
      const yy = y + 31 + i * 14, r = room(l);
      [String(l.no), l.name, `${Math.round(l.length / 1000)} m`, `c/c ${l.spacing}`, `${l.flow.toFixed(1)} l/min`, `${l.loss.toFixed(1)} kPa`, `${r.surface.toFixed(0)} °C`].forEach((v, k) => out.push(`<text x="${x + cols[k]}" y="${yy}" font-size="10"${k ? '' : ` font-weight="bold" fill="${COLOURS[(l.no - 1) % COLOURS.length]}"`}>${esc(v)}</text>`));
      out.push(`<line x1="${x}" y1="${yy + 4}" x2="${x + 402}" y2="${yy + 4}" stroke="#ccc" stroke-width="0.4"/>`);
    });
    return { svg: out.join(''), h: 44 + H.loops.length * 14, w: 412 };
  };
  const title = t(H.storey ? 'Floor heating, upper storey' : 'Floor heating, ground storey');
  return planFrame({ title, cls: 'heating-plan', around: L.outline, margin: 300, s, legend, extra: table,
    foot: t('Checked: every loop at most 100 m, the floor surface against EN 1264, no pipe under a wall. Flows for a drop of 5 °C at the design winter temperature. Under a shower cabinet: shift the pipes on site. The installer designs, balances and pressure-tests the system.'),
    draw: (g) => {
      const out = [`<polygon points="${g.pts(L.outline)}" fill="#fff" stroke="#222" stroke-width="1"/>`];
      const St = H.storey ? H.hole : null;
      if (St) { const [a, b, c, d] = St; out.push(`<polygon points="${g.pts([[a, c], [b, c], [b, d], [a, d]])}" fill="#f2f0eb" stroke="#777" stroke-width="0.6" stroke-dasharray="4 3"/>`); const [x, y] = g.P([(a + b) / 2, (c + d) / 2]); out.push(`<text x="${x}" y="${y}" text-anchor="middle" font-size="10" fill="#555">${esc(t('stairs'))}</text>`); }
      for (const { box: [a, b, c, d] } of H.fixed) out.push(`<polygon points="${g.pts([[a, c], [b, c], [b, d], [a, d]])}" fill="#efe6f5" stroke="#8a5fb0" stroke-width="0.6"/>`);
      for (const id of L.storeys[H.storey].walls) {
        const A = L.wallAxes[id], [p, q] = L.spans[id], at = (u, v) => [0, 1].map((k) => A.o[k] + A.u[k] * u + A.v[k] * v), box = (a, b) => [at(a, p), at(b, p), at(b, q), at(a, q)], len = L.lengths[id];
        const doors = (L.openings[id] ?? []).filter((o) => o.kind === 'door').sort((a, b) => a.u0 - b.u0), cuts = [0, ...doors.flatMap((o) => [o.u0, o.u1]), len];
        for (let i = 0; i < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > 1) out.push(`<polygon points="${g.pts(box(cuts[i], cuts[i + 1]))}" fill="#d2cfc8" stroke="#777" stroke-width="0.5"/>`);
      }
      const path = (pts, colour, w, dash = '') => `<polyline points="${g.pts(pts)}" fill="none" stroke="${colour}" stroke-width="${w}" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
      for (const l of H.loops) out.push(path(l.pts, COLOURS[(l.no - 1) % COLOURS.length], 1.2));
      const strips = (H.bands ?? []).map(({ box: [a, b, c, d], axis, pipes }) => { const p = g.P([a, d]), q = g.P([b, c]), n = Math.max(1, pipes), x = axis === 'x', step = (x ? q[1] - p[1] : q[0] - p[0]) / n; return `<rect x="${p[0]}" y="${p[1]}" width="${q[0] - p[0]}" height="${q[1] - p[1]}" fill="#fbeee0"/>${Array.from({ length: n }, (_, i) => (x ? `<line x1="${p[0]}" x2="${q[0]}" y1="${p[1] + (i + 0.5) * step}" y2="${p[1] + (i + 0.5) * step}"` : `<line y1="${p[1]}" y2="${q[1]}" x1="${p[0] + (i + 0.5) * step}" x2="${p[0] + (i + 0.5) * step}"`) + ` stroke="${i % 2 ? '#4a7ab5' : '#c8643c'}" stroke-width="0.6"/>`).join('')}`; });
      out.splice(1, 0, ...strips);
      const labels = [];
      for (const l of H.loops) {
        const xs = l.pts.map((p) => p[0]), ys = l.pts.map((p) => p[1]), [x, y0] = g.P([(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]);
        let y = y0; while (labels.some((q) => Math.abs(q[0] - x) < 50 && Math.abs(q[1] - y) < 20)) y += 21;
        labels.push([x, y]);
        out.push(`<rect x="${x - 24}" y="${y - 9}" width="48" height="18" rx="4" fill="#fff" stroke="${COLOURS[(l.no - 1) % COLOURS.length]}"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="10"><tspan font-weight="bold">${l.no}</tspan> · ${Math.round(l.length / 1000)} m</text>`);
      }
      const [mx, my] = g.P(H.manifold.at); out.push(`<rect x="${mx - 9}" y="${my - 5}" width="18" height="10" fill="#222"/>`);
      return out;
    } });
}
