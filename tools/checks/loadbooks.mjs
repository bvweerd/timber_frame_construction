// The books of the load path over all templates, on a slab and over a crawl space: what lands on the top plate of every
// load-bearing wall goes out at its foot, the storey above comes down on the walls below, the ground gets all of it; and
// under every group of studs that brings a load down on one spot there is timber, masonry or concrete down to the ground.
import { cat, rules, project, run, purlinHouse } from './shared.mjs';

const near = (a, b, tol) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
/** Every template of a house, by name. */
const HOUSES = [...Object.keys(project).filter((k) => /^[a-z]/.test(k) && typeof project[k] === 'function' && !project[k].length).filter((k) => { try { return project[k]()?.kind === 'house'; } catch { return false; } }).map((k) => [k, project[k]]), ['purlinHouse', () => purlinHouse(1)]];

/** What can carry a load, as boxes: the timber without cladding and battens, concrete, masonry and the floor sheets. */
const solids = (m) => [...m.parts.filter((d) => !/cladding|batten/i.test(d.role)), ...m.shapes.filter((d) => ['slab', 'foundationWall', 'floorSheet'].includes(d.role) || /^steel plate/.test(d.name))].map((d) => { const ps = [...d.bottom, ...d.top], r = (i) => [Math.min(...ps.map((p) => p[i])), Math.max(...ps.map((p) => p[i]))]; const z = r(2); return { x: r(0), y: r(1), z: /^steel plate/.test(d.name) ? [z[0] - 500, z[1]] : z }; });   // a steel plate on its blocks carries what stands on it (crossplate.js)
/** How much of the vertical line at (x, y) from z0 down to z1 runs through no part: the gaps longer than 3 mm. */
export function gaps(boxes, [x, y], z0, z1) {
  const on = boxes.filter((b) => b.x[0] < x + 0.5 && b.x[1] > x - 0.5 && b.y[0] < y + 0.5 && b.y[1] > y - 0.5 && b.z[1] > z1 && b.z[0] < z0).map((b) => b.z).sort((p, q) => q[1] - p[1]), out = [];
  let z = z0; for (const [lo, hi] of on) { if (hi < z - 3) out.push([Math.round(hi), Math.round(z)]); z = Math.min(z, lo); }
  if (z > z1 + 3) out.push([z1, Math.round(z)]);
  return out;
}

function books(name, make, kind, fail) {
  const p = make(); if (kind === 'crawl') p.building.foundation = { ...p.building.foundation, kind }; else if (p.building.foundation?.kind === 'crawl') return;
  const m = run(p, cat, rules).model, L = m.layout.loadBook, t = `${name} on a ${kind}`; if (!L) { fail(`${t}: no load book`); return; }
  for (const w of L.walls.filter((x) => x.top)) for (const k of ['G', 'Q']) if (!near(w.foot[k], w.top[k], 0.005)) fail(`${t}: wall ${w.id}: ${w.top[k].toFixed(2)} kN ${k} lands on it, ${w.foot[k].toFixed(2)} kN goes out at its foot`);
  if (kind === 'slab') { const out = L.walls.filter((w) => !w.storey && w.exterior).reduce((s, w) => s + w.ground.G + w.ground.Q, 0); if (!near(L.edge.G + L.edge.Q, out, 0.005)) fail(`${t}: the exterior walls bring ${out.toFixed(1)} kN, the edge of the slab gets ${(L.edge.G + L.edge.Q).toFixed(1)} kN`); }
  // through the floor: down to the plate of the wall below, the beam or the sill (their own checks), or into the slab
  const boxes = solids(m), to = (w) => (w.storey ? m.layout.floor?.z ?? w.z - 100 : kind === 'crawl' ? Math.min(...m.parts.filter((d) => d.role === 'rimJoist').flatMap((d) => [...d.bottom, ...d.top].map((x) => x[2])).filter((z) => z < 0)) : -5) + (w.storey || kind === 'crawl' ? 5 : 0);
  for (const w of L.walls) for (const g of w.groups.filter((x) => x.N > 1)) {
    // a stud: timber under it, or right beside it on both sides (within the 30 mm of EN 1995-1-1 6.1.5: two joists close together)
    const bare = g.at.map((q) => {
      const l = Math.hypot(q[2][0] - q[0][0], q[2][1] - q[0][1]), s = [(-(q[2][1] - q[0][1]) / l) * 50, ((q[2][0] - q[0][0]) / l) * 50], down = (x) => gaps(boxes, x, w.z - 1, to(w));
      return q.some((x) => !down(x).length || [1, -1].every((k) => !down([x[0] + k * s[0], x[1] + k * s[1]]).length)) ? null : down(q[1]);
    }), n = bare.filter(Boolean).length;
    // a light stud on what is there; under a heavy group at least half of its studs
    if (n === bare.length || (g.N > 10 && n > bare.length / 2)) fail(`${t}: wall ${w.id}: ${n} of ${bare.length} studs with nothing under them, ${g.what} (${g.N.toFixed(1)} kN) at ${g.at[0][1].map(Math.round)}: ${JSON.stringify(bare.find(Boolean))}`);
  }
}

/** The variable load per storey against the areas by hand: snow on the whole roof, 2.0 + 0.5 kN/m² or what the rules say on the floor. */
function totals(name, fail) {
  const m = run(project[name](), cat, rules).model, L = m.layout, I = rules.structure.imposed.floor, sum = (k) => L.loadBook.walls.filter((w) => w.storey === k).reduce((s, w) => s + w.foot.Q, 0), n = L.storeys.length - 1;
  const roof = m.loads.snow.s * L.roofRects.reduce((s, r) => s + ((r.x1 - r.x0) * (r.y1 - r.y0)) / 1e6, 0), floor = ((I.q + I.partitions) * L.length * L.depth) / 1e6;
  // never less than the hand value; more only by what the walls take twice on the safe side
  const ok = (what, v, hand) => { if (!(v > 0.99 * hand && v < 1.2 * hand)) fail(`${name}: ${what} ${v.toFixed(1)} kN at the foot of the walls, ${hand.toFixed(1)} kN by hand`); };
  ok('snow', sum(n), roof); if (n) ok('the floor', sum(0) - sum(1), floor);
}

export const checks = [...HOUSES.map(([name, make]) => [`books: ${name}`, (fail) => { for (const kind of ['slab', 'crawl']) books(name, make, kind, fail); }]),
  ['books: the sum per storey against the areas by hand', (fail) => { for (const name of ['referenceHouse', 'twoStorey', 'overhangHouse']) totals(name, fail); }]];
