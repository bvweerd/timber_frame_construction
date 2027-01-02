// The sauna in the drawings (generate/house/sauna.js): the face of its lining and its vents in the floor plan, its lining,
// benches and vents in the drawing of a wall, and the layers of its lining for the build-up sheet. Strings of SVG.
import { esc } from './svgkit.js';

const NAMES = { intake: 'Sauna intake', exhaust: 'Sauna exhaust', gapLow: 'Air gap of the sauna, low', gapHigh: 'Air gap of the sauna, high' };

/** The face of the panel and the vents with the way of the air, in the plan of a storey. */
export function saunaSymbols(L, storey, { P, X, Y }, t) {
  return (L.saunas ?? []).filter((x) => x.storey === storey && x.inner.length).flatMap((r) => [
    `<polygon class="sauna-lining" points="${r.inner.map(P).join(' ')}" fill="none" stroke="#a0662b" stroke-width="0.8"><title>${esc(t('the panel of the sauna, in front of its own insulation'))}</title></polygon>`,
    ...[...r.vents.holes, ...r.gapHoles].map((v) => {
      const [x, y] = [X(v.at[0]), Y(v.at[1])], d = [v.dir[0], -v.dir[1]].map((c) => c * (/^(intake|gapLow)$/.test(v.kind) ? 1 : -1)), a = [x - d[0] * 9, y - d[1] * 9], b = [x + d[0] * 9, y + d[1] * 9], n = [-d[1] * 3, d[0] * 3], q = [b[0] - d[0] * 6, b[1] - d[1] * 6], f = (p) => p.map((c) => c.toFixed(1)).join(',');
      return `<g class="${/^gap/.test(v.kind) ? 'sauna-gap' : 'sauna-vent'}" stroke="#a0662b" fill="#a0662b"${/^gap/.test(v.kind) ? ' opacity="0.5"' : ''}><title>${esc(t(NAMES[v.kind]))} Ø ${v.d}, ${v.z} mm</title><path d="M ${f(a)} L ${f(b)}" stroke-width="1.6"/><path d="M ${f(b)} L ${f([q[0] + n[0], q[1] + n[1]])} L ${f([q[0] - n[0], q[1] - n[1]])} Z" stroke="none"/></g>`;
    }),
  ]);
}

/** The notes under the plan. */
export const saunaNotes = (L, storey, t) => ((L.saunas ?? []).some((x) => x.storey === storey && x.inner.length) ? [t('BA: the sauna heater (bastuaggregat). Brown: the panel of the sauna and its vents, the arrow is the way of the air.')] : []);

/** The height the legend of saunaOnWall takes under the drawing. */
export const saunaLegend = (L, wall) => { const on = (L.saunas ?? []).filter((r) => r.on.some((x) => x.wall === wall)); return on.length ? 15 + 13 * on.reduce((n, r) => n + [...r.vents.holes, ...r.gapHoles].filter((v) => v.wall === wall).length, 0) : 0; };

/** The lining, the benches and the vents of a sauna on one wall. @returns {{ shapes: string[], legend: string }} */
export function saunaOnWall(L, wall, { X, Z, s, zF, f0, x: xt, y }, t) {
  const list = (L.saunas ?? []).filter((r) => r.on.some((o) => o.wall === wall));
  if (!list.length) return { shapes: [], legend: '' };
  const shapes = list.flatMap((r) => [
    ...r.on.filter((o) => o.wall === wall).map((o) => `<rect class="sauna-wall" x="${X(o.u0).toFixed(1)}" y="${Z(zF + r.height).toFixed(1)}" width="${((o.u1 - o.u0) * s).toFixed(1)}" height="${(r.height * s).toFixed(1)}" fill="#d9a15b" fill-opacity="0.1" stroke="#a0662b" stroke-width="0.8" stroke-dasharray="6 3"><title>${esc(t('the lining of the sauna, on its own frame in front of this wall'))} · ${esc(t(r.name))}</title></rect>`),
    ...[...r.vents.holes, ...r.gapHoles].filter((v) => v.wall === wall).map((v) => `<circle class="sauna-hole" cx="${X(v.u).toFixed(1)}" cy="${Z(zF + v.z).toFixed(1)}" r="${((v.d * s) / 2).toFixed(1)}" fill="#fff" fill-opacity="0.8" stroke="#a0662b" stroke-width="1.4"><title>${esc(t(NAMES[v.kind]))} Ø ${v.d}, ${v.z} mm</title></circle>`),
  ]);
  const holes = list.flatMap((r) => [...r.vents.holes, ...r.gapHoles].filter((v) => v.wall === wall)).map((v) => `${t(NAMES[v.kind])} Ø ${v.d}: ${Math.round(v.u - f0)} / ${v.z} mm`);
  return { shapes, legend: `<text x="${xt}" y="${y}" font-size="10" fill="#8a5420">${esc(t('Brown: the lining of the sauna, on its own frame in front of this wall'))}</text>${holes.map((x, i) => `<text x="${xt}" y="${y + 13 * (i + 1)}" font-size="10" fill="#8a5420">${esc(x)}</text>`).join('')}` };
}

/** The linings of the saunas of a house from its wall inwards, for buildUpDrawing: one for each way they are built. @param {any} L layout @returns {{ names: string[], layers: any[] }[]} */
export function saunaLayers(L) {
  const Q = L?.sauna?.lining, ways = new Map();
  for (const r of (L?.saunas ?? []).filter((x) => x.inner.length)) { const k = `${r.gap}|${r.foil}`; if (ways.has(k)) ways.get(k).names.push(r.name); else ways.set(k, { names: [r.name], layers: layersOf(r, Q) }); }
  return [...ways.values()];
}
const layersOf = (r, Q) => [
  ...(r.gap ? [{ name: 'ventilated air gap on battens 22 × 45', t: Q.gap_mm, fill: '#ffffff' }] : []),
  { name: 'studs 45 × 45 c/c 600 + mineral wool 45', t: Q.frame_mm, fill: '#f3d36b' },
  ...(r.foil ? [{ name: 'sauna foil, laps taped (bastufolie)', t: 0.1, fill: '#3a6fb0' }] : []),
  { name: 'battens 22 × 45, air behind the panel', t: Q.batten_mm, fill: '#ffffff' },
  { name: 'sauna panel 15 × 95', t: Q.panel_mm, fill: '#e3c695' },
];
