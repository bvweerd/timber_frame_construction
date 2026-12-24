// The posts under the girder trusses of a hip roof (hiproof.js).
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
      // a girder at the end of a wall (the wing of an L at the inner corner): its post inside the end stud
      const half = (n * 45) / 2, p = { u: Math.min(Math.max(x.u, half + 45), w.len - half - 45), half, wall: `girder truss ${i + 1} on wall ${w.id}`, N, G: x.G, Q: x.Q, L };
      w.posts = [...(w.posts ?? []), ...postOverOpening(w, p, storey.openingList ?? h.project.building.openings ?? [], (y) => postStuds(h, w, y, 2, L))];
    });
  }
}
