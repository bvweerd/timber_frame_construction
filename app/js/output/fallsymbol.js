// The falls of the wet rooms on the floor plan (generate/house/wetrooms.js, GVK Säkra Våtrum 2026 6.4): arrows from the
// corners of the floor and of the shower towards the floor drain, with the fall in mm/m. Pure; SVG strings.
import { esc } from './svgkit.js';

/** An arrow from p to q (plan mm), its head at q. */
function arrow(p, q, { X, Y }, w = 0.7) {
  const a = [X(p[0]), Y(p[1])], b = [X(q[0]), Y(q[1])], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 8) return '';
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1], u[0]], hd = Math.min(5, L / 3);
  const h1 = [b[0] - u[0] * hd + n[0] * hd * 0.45, b[1] - u[1] * hd + n[1] * hd * 0.45], h2 = [b[0] - u[0] * hd - n[0] * hd * 0.45, b[1] - u[1] * hd - n[1] * hd * 0.45];
  return `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="#1f5fa8" stroke-width="${w}"/><polygon points="${b[0].toFixed(1)},${b[1].toFixed(1)} ${h1[0].toFixed(1)},${h1[1].toFixed(1)} ${h2[0].toFixed(1)},${h2[1].toFixed(1)}" fill="#1f5fa8"/>`;
}

/** A point a share f of the way from p to q. */
const towards = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];

/**
 * The fall arrows of the wet rooms of a storey. @param {any} L layout @param {number} storey
 * @param {{ X: (x: number) => number, Y: (y: number) => number }} V @param {(s: string, v?: any) => string} t
 * @returns {string[]}
 */
export function fallSymbols(L, storey, V, t) {
  const out = [];
  for (const r of (L.wetRooms ?? []).filter((x) => x.storey === storey && x.falls && x.drainAt && x.net)) {
    const d = r.drainAt, F = r.falls, g = [];
    // the floor outside the shower: from its corners towards the drain, the arrow stopping short of the shower
    const rest = r.net.filter((p) => !r.showerBox || !inBox(p, r.showerBox, 30));
    for (const p of rest) g.push(arrow(towards(p, d, 0.12), towards(p, d, r.showerBox ? 0.45 : 0.75), V));
    if (rest.length) {
      const far = rest.reduce((a, p) => (Math.hypot(p[0] - d[0], p[1] - d[1]) > Math.hypot(a[0] - d[0], a[1] - d[1]) ? p : a)), m = towards(far, d, 0.3);
      g.push(label(m, `${F.rest} mm/m`, V));
    }
    // the shower: from its corners towards the drain (the middle of a linear drain)
    if (r.showerBox && F.shower) {
      const [x0, y0, x1, y1] = r.showerBox, cs = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      for (const p of cs) g.push(arrow(towards(p, d, 0.15), towards(p, d, 0.7), V, 0.6));
      g.push(label([(x0 + x1) / 2, y0 + (y1 - y0) * 0.22], `${F.shower} mm/m`, V));
    }
    out.push(`<g class="falls" data-room="${esc(r.id)}"><title>${esc(t('The floor falls to the floor drain (GVK Säkra Våtrum 2026, 6.4)'))}</title>${g.join('')}</g>`);
  }
  return out;
}

const inBox = (p, b, e) => p[0] >= b[0] - e && p[0] <= b[2] + e && p[1] >= b[1] - e && p[1] <= b[3] + e;
const label = (p, s, { X, Y }) => `<text x="${X(p[0]).toFixed(1)}" y="${(Y(p[1]) + 3).toFixed(1)}" text-anchor="middle" font-size="7.5" fill="#1f5fa8" stroke="#fff" stroke-width="2.5" paint-order="stroke">${esc(s)}</text>`;

/** The fixed screens on the open sides of a shower beside its front (wetrooms.js openSides): thick lines. */
export function sideScreens(L, storey, { X, Y }) {
  return (L.wetRooms ?? []).filter((x) => x.storey === storey).flatMap((x) => (x.screens ?? []).map(([p, q]) => `<line class="side-screen" x1="${X(p[0]).toFixed(1)}" y1="${Y(p[1]).toFixed(1)}" x2="${X(q[0]).toFixed(1)}" y2="${Y(q[1]).toFixed(1)}" stroke="#555" stroke-width="2.2"/>`));
}
