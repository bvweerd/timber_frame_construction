// The conduits of the electrical points (rules/framing.yaml house.electrical): from the consumer unit (centralen of the
// electrical plan, else the meter cupboard, else the technical room) up into the ceiling of each storey, then room by room from box to box –
// the legs along the joists in a joist bay, those across them in the layer of the ceiling battens, so no joist is
// drilled; down to each wall box in its drop and back up to the next. A proposal for the rough-in and its amounts:
// the electrician lays the circuits (the electrical plan has them); the lengths here are for the shopping list.
import { insidePoly } from '../../core/furnishplan.js';

const man = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);

const bounds = (q) => [0, 1].map((i) => Math.min(...q.map((p) => p[i]))).concat([0, 1].map((i) => Math.max(...q.map((p) => p[i]))));

/** The consumer unit: the main panel of the electrical plan (metres, y down), else the meter cupboard, else the manifold of the technical room. */
function consumerUnit(h) {
  const d = h.project.building.electrical?.data?.floors?.[0]?.panels?.find((x) => x.kind === 'main');
  if (d) return { at: [Math.round(d.x * 1000), Math.round(-d.y * 1000)], z: (d.h ?? 1.5) * 1000, from: 'plan' };
  // the cupboard the user drew for it: where the furnishing hangs the consumer unit, else its middle
  const m = (h.furniture ?? []).flatMap((rooms, k) => rooms.filter((r) => r.room.type === 'meter').map((r) => ({ ...r, k })))[0], p = m?.pieces.find((x) => x.kind === 'panel')?.box ?? (m && bounds(m.net));
  if (p) return { at: [(p[0] + p[2]) / 2, (p[1] + p[3]) / 2].map(Math.round), z: (h.levels?.[m.k]?.z ?? 0) + 1500, from: 'meter' };
  const t = h.servicesKit?.tech?.manifold;
  return t ? { at: t, z: 1500, from: 'tech' } : null;
}

/**
 * @param {any} h @param {{ boxes: any[], ceiling: any[] }} E the boxes of electrical.js @param {Record<string, any>} axesOf
 * @returns {{ cu: any, runs: { storey: number, room: string, pts: number[][] }[], metres: number } | null}
 */
export function conduits(h, E, axesOf) {
  const { b, project, rules } = h, R = rules.framing.house.electrical.conduit, cu = consumerUnit(h), levels = h.levels ?? [h];
  if (!R || !cu) return null;
  const pts = [
    ...E.boxes.filter((x) => x.ok && axesOf[x.wall]).map((x) => { const u = x.run?.u ?? x.u, A = axesOf[x.wall], q = A.p(u, 0, 0), sides = [A.p(u, x.v[1] + 150, 0), A.p(u, x.v[0] - 150, 0)]; return { id: x.id, storey: x.storey, at: [q[0], q[1]], sides, drop: (levels[x.storey]?.H ?? h.H) - (x.run?.z ?? x.z) }; }),
    ...E.ceiling.filter((x) => x.ok && x.fix !== 'sloping').map((x) => ({ id: x.id, storey: x.storey, at: [x.x, x.y], sides: null, drop: 0 })),
  ];
  if (!pts.length) return null;
  const B = project.building, roomsOf = (k) => (k ? B.storeys?.[k - 1]?.rooms : B.rooms) ?? [], runs = [];
  let metres = 0;
  for (const [k, lv] of levels.entries()) {
    const here = pts.filter((x) => (x.storey ?? 0) === k); if (!here.length) continue;
    const up = (lv.z ?? 0) + lv.H - cu.z;                  // from the consumer unit up into this ceiling
    const groups = new Map();
    for (const p of here) {
      // a wall box: on the side of the wall its room is, a little into the room (where the conduit comes up into the ceiling)
      const hit = [...(p.sides ?? []), p.at].map((q) => ({ q, r: roomsOf(k).find((x) => x.poly && insidePoly(q, x.poly)) })).find((x) => x.r), r = hit?.r;
      if (hit && p.sides) p.at = [hit.q[0], hit.q[1]]; const key = r?.id ?? ''; if (!groups.has(key)) groups.set(key, { name: r?.name ?? '', list: [] }); groups.get(key).list.push(p); }
    for (const { name, list } of groups.values()) {
      // from the unit to the nearest box of the room, then always to the nearest one left
      const left = [...list], path = [cu.at];
      let at = cu.at, len = up;
      while (left.length) {
        const i = left.reduce((m, p, j) => (man(p.at, at) < man(left[m].at, at) ? j : m), 0), p = left.splice(i, 1)[0];
        path.push([p.at[0], at[1]], p.at); len += man(p.at, at) + p.drop * (left.length ? 2 : 1) + R.loop_mm; at = p.at;
      }
      runs.push({ storey: k, room: name, pts: path.map((q) => q.map(Math.round)) });
      metres += (len * (1 + R.waste)) / 1000;
    }
  }
  b.quantity(R.item, metres, `conduits from the consumer unit to ${pts.length} boxes, room by room${cu.from === 'tech' ? ' (the consumer unit assumed in the technical room)' : cu.from === 'meter' ? ' (the consumer unit in the meter cupboard)' : ''}`);
  b.item(R.wall_box, E.boxes.filter((x) => x.ok).length, 'wall boxes (apparatdosor) of the electrical plan');
  if (E.ceiling.length) b.item(R.ceiling_box, E.ceiling.length, 'ceiling boxes (takdosor) of the electrical plan');
  b.infoLine('Electrical conduits', `about ${Math.round(metres)} m of pre-wired conduit in ${runs.length} runs from the consumer unit${cu.from === 'tech' ? ' (assumed in the technical room)' : cu.from === 'meter' ? ' (in the meter cupboard)' : ''}: the legs along the joists in a joist bay, across them in the layer of the ceiling battens, so no joist is drilled; a proposal – the electrician lays the circuits`);
  return { cu, runs, metres: Math.round(metres) };
}
