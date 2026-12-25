// The plot (tomt) round a house, in plan coordinates: the site settings, else an assumed 25 × 32 m centred on the
// house – 60 × 70 m (4 200 m²) where it has its own sewage or well: a plot in the country, where the municipalities
// usually ask 30-50 m between the well and the bed and often 2 000 m² or more (practice, verify).
// Shared by the site plan (output/permitsite.js) and the own sewage and well (generate/house/ownsupply.js).

export const DEFAULT_PLOT = { width: 25000, depth: 32000, x: 0, y: 0 }, RURAL_PLOT = { width: 60000, depth: 70000 };

/** @param {number[][]} outline the house @param {any} prj @returns {{ x0: number, y0: number, x1: number, y1: number, assumed: boolean }} */
export function plotOf(outline, prj) {
  const S = prj.building?.services ?? {}, own = S.sewage === 'own' || S.water === 'well';
  const p = { ...DEFAULT_PLOT, ...(own ? RURAL_PLOT : {}), ...(prj.site?.plot ?? {}) }, xs = outline.map((q) => q[0]), ys = outline.map((q) => q[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2 + p.x, cy = (Math.min(...ys) + Math.max(...ys)) / 2 + p.y;
  return { x0: cx - p.width / 2, x1: cx + p.width / 2, y0: cy - p.depth / 2, y1: cy + p.depth / 2, assumed: !(prj.site?.plot?.width && prj.site?.plot?.depth) };
}

/**
 * The soakaway (*stenkista*) of the stormwater: 4.5 m in from the corner of the plot where the existing ground is lowest
 * (site.plot.levels), else from the south-west corner – a proposal. @param {number[][]} outline @param {any} prj
 * @returns {number[]}
 */
export function soakawayOf(outline, prj) {
  const Q = plotOf(outline, prj), g = prj.site?.plot?.levels, keys = ['sw', 'se', 'ne', 'nw'];
  const low = g && keys.every((k) => g[k] != null) ? keys.reduce((a, k) => (g[k] < g[a] ? k : a)) : 'sw';
  return [low[1] === 'w' ? Q.x0 + 4500 : Q.x1 - 4500, low[0] === 's' ? Q.y0 + 4500 : Q.y1 - 4500];
}

/** The rooms of every storey, and the people the bedrooms sleep (one more than the bedrooms, at least two). @param {any} prj */
export function peopleOf(prj) {
  const B = prj.building, rooms = [...(B.rooms ?? []), ...(B.storeys ?? []).flatMap((s) => s.rooms ?? [])];
  return { rooms, people: Math.max(2, rooms.filter((r) => /^bedroom/.test(r.type ?? '')).length + 1) };
}
