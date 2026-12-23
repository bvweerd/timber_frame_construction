// The plot (tomt) round a house, in plan coordinates: the site settings, else an assumed 25 × 32 m centred on the
// house. Shared by the site plan (output/permitsite.js) and the own sewage and well (generate/house/ownsupply.js).

export const DEFAULT_PLOT = { width: 25000, depth: 32000, x: 0, y: 0 };

/** @param {number[][]} outline the house @param {any} prj @returns {{ x0: number, y0: number, x1: number, y1: number, assumed: boolean }} */
export function plotOf(outline, prj) {
  const p = { ...DEFAULT_PLOT, ...(prj.site?.plot ?? {}) }, xs = outline.map((q) => q[0]), ys = outline.map((q) => q[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2 + p.x, cy = (Math.min(...ys) + Math.max(...ys)) / 2 + p.y;
  return { x0: cx - p.width / 2, x1: cx + p.width / 2, y0: cy - p.depth / 2, y1: cy + p.depth / 2, assumed: !(prj.site?.plot?.width && prj.site?.plot?.depth) };
}

/** The rooms of every storey, and the people the bedrooms sleep (one more than the bedrooms, at least two). @param {any} prj */
export function peopleOf(prj) {
  const B = prj.building, rooms = [...(B.rooms ?? []), ...(B.storeys ?? []).flatMap((s) => s.rooms ?? [])];
  return { rooms, people: Math.max(2, rooms.filter((r) => /^bedroom/.test(r.type ?? '')).length + 1) };
}
