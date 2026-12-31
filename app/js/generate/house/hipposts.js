// The posts under the girder trusses of a hip roof (hiproof.js).
import { refOf } from './plan.js';
import { plateStrength } from './seatplate.js';
import { lineLoad } from '../../structure/loads.js';
import { postStuds } from './ridgebeam.js';
import { postOverOpening } from './openings.js';
import { GIRDER, hipLandings } from './hiproof.js';

/**
 * The girder trusses stand on posts of studs side by side in the eaves walls (as many as the reaction asks for, at least
 * two), like the posts of a ridge beam: beside or over an opening, down through a lower storey and in the foundation.
 */
export function hipPosts(h, R, storey) {
  if ((!R.hip && !h.strips[0]?.hipL) || !R.ok) return;
  for (const w of h.walls.filter((x) => x.exterior)) {
    hipLandings(h, R, w).filter((x) => x.what === GIRDER).forEach((x, i) => {
      const N = lineLoad(h.rules.structure, { g: 0, q: 0, width: 0, gLine: x.G, qLine: x.Q, safetyClass: h.loads.safetyClass }).uls, L = storey.H - 90, n = postStuds(h, w, N, 2, L);
      girderBearing(h, R, w, N);
      // a girder at the end of a wall (the wing of an L at the inner corner): its post inside the end stud
      const half = (n * 45) / 2, p = { u: Math.min(Math.max(x.u, half + 45), w.len - half - 45), half, wall: `girder truss ${i + 1} on wall ${w.id}`, N, G: x.G, Q: x.Q, L };
      w.posts = [...(w.posts ?? []), ...postOverOpening(w, p, storey.openingList ?? h.project.building.openings ?? [], (y) => postStuds(h, w, y, 2, L))];
    });
  }
  const X = R.girderBearing; if (X) h.b.message('info', `Girder trusses: the heaviest brings ${X.N.toFixed(1)} kN (design) onto the top plate of wall ${X.wall}; it must bear on at least ${X.mm} mm along the wall there (EN 1995-1-1, 6.1.5) – as many plies or a bearing block that wide: write it in the truss order.`, 'roof.girderBearing');
}

/**
 * The length along the wall (mm) a girder truss must bear on the top plate, compression across the grain with 30 mm more on
 * each side (EN 1995-1-1 6.1.5): as many plies or as wide a bearing block as that. The app does not know the width of the
 * girder, so it is a demand to the truss maker: R.girderBearing (the largest) for the order.
 */
function girderBearing(h, R, w, N) {
  const mm = Math.ceil(((N * 1000) / (refOf(w).t * plateStrength(h, w)) - 2 * h.rules.structure.timber.bearing_extra_mm) / 5) * 5;
  if (mm > (R.girderBearing?.mm ?? 0)) R.girderBearing = { mm, N, wall: w.id };
}
