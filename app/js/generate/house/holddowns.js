// The hold-downs (*förankringsbeslag*) of the sheathed panels that the wind pulls up (stability.js), each on the end stud
// of its panel: a steel angle on the face of the stud that looks into the panel. Their places are in layout.holdDowns
// (at: u along the wall per end) for the wall drawing, the construction details and the 3D view.

const HEIGHT = 340, WIDTH = 60;

/** The free face of the end stud(s) of a panel that ends at u: past the studs that stand against each other. */
function freeFace(studs, u, dir) {
  const near = [...studs].sort((a, b) => Math.abs((a.u0 + a.u1) / 2 - u) - Math.abs((b.u0 + b.u1) / 2 - u))[0];
  if (!near) return null;
  let f = dir > 0 ? near.u1 : near.u0;
  for (let i = 0; i < 6; i++) { const next = studs.find((m) => Math.abs((dir > 0 ? m.u0 : m.u1) - f) < 2); if (!next) break; f = dir > 0 ? next.u1 : next.u0; }
  return f;
}

/** @param {any} h ground storey (h.levels: all) @param {Record<string, any>} axesOf per wall @param {Map<string, any>} members per wall */
export function placeHoldDowns(h, axesOf, members) {
  for (const lv of h.levels ?? [h]) for (const x of lv.holdDowns ?? []) {
    const A = axesOf[x.wall], m = members.get(x.wall), l = m.refLayer;
    const studs = m.ref.filter((q) => q.u1 - q.u0 < 100 && q.z0 < 60 && q.z1 - q.z0 > HEIGHT + 60);     // standing on the bottom plate
    x.at = [];
    for (const [u, dir] of [[x.u0, 1], [x.u1, -1]]) {
      const f = freeFace(studs, u, dir);
      if (f == null) continue;
      x.at.push(f);
      h.b.hardware({ id: 'hold_down', count: x.n, pos: A.p(f + dir, (l.p + l.q) / 2, 50 + HEIGHT / 2), n: A.d(dir, 0, 0), axis: [0, 0, 1], size: [HEIGHT, WIDTH, 3], label: 'hold-down', note: x.note });
    }
  }
}
