// Openings of a house: per wall in local coordinates (u along the wall, z from the top of the slab), door height
// and window sill by the rules, the header and its jack studs by calculation (structure/members.js) on the load
// the wall carries: the eaves walls the half truss span + overhang of roof, snow and ceiling, the gable walls a
// half truss spacing, interior walls only their own weight (the trusses span the whole house). An opening that does
// not fit is reported and not framed – never moved. The load widths follow the roof strips (roofplan.js).
import { snow } from '../../structure/loads.js';
import { sizeHeader } from '../../structure/members.js';
import { reportHeader } from '../layout.js';
import { extent } from './plan.js';
import { topMin } from './frame.js';
import { tributary as roofTributary } from './roofplan.js';

/** Loads on the roof and the classes of the calculation. @param {any} h house context (index.js) */
export function houseLoads(h) {
  const { project, rules } = h, B = project.building, S = rules.structure;
  const sk = project.site?.snowLoad ?? S.snow.default_sk, sn = snow(S, sk, B.roof.pitch);
  const ca = Math.cos((B.roof.pitch * Math.PI) / 180);
  const gRoof = (S.dead_loads.roof[B.roof.covering] ?? S.dead_loads.roof.concrete_tiles) / ca + (project.heated ? S.dead_loads.ceiling.insulated : 0);
  const serviceClass = project.heated ? 1 : 2, safetyClass = project.settings.safetyClass ?? S.safety.default_class;
  // span of the trusses: the depth of each roof strip across the ridge (roofplan.js)
  const span = Math.max(0, ...h.strips.map((s) => s.c1 - s.c0));
  return { sk, snow: sn, gRoof, serviceClass, safetyClass, span };
}

/** @param {any} h house context (index.js) */
export function resolveOpenings(h) {
  const { project, rules, b, walls, H } = h, B = project.building, R = rules.framing.opening, S = rules.structure;
  const { snow: sn, gRoof, serviceClass, safetyClass } = h.loads;
  // under an upper storey the roof, the floor and the walls above come as line loads (storey.js lineLoads)
  const tributary = (w) => (h.lineLoads || (!w.exterior && !w.loadBearing) ? 0 : roofTributary(w, h.strips, B.roof, rules.framing.roof));
  const doorHeights = R.door_heights_mm;
  const out = new Map(walls.map((w) => [w.id, []]));
  for (const o of h.openingList ?? B.openings) {
    const w = walls.find((x) => x.id === o.wall);
    if (!w && h.existing?.some((x) => x.id === o.wall)) continue;   // reported by index.js
    if (!w && h.otherWalls?.has(o.wall)) { b.message('error', `Opening ${o.id} is on wall ${o.wall} of the other storey; an opening belongs to the storey of its wall.`, 'opening.wall'); continue; }
    if (!w) { b.message('error', `Opening ${o.id} is on an unknown wall "${o.wall}".`, 'opening.wall'); continue; }
    // a window in the gable above the knee wall of a storey and a half is framed with the roof (roof.js)
    if (o.gable) { if (h.gableList && w.exterior && o.kind === 'window') h.gableList.push({ ...o }); else b.message('error', `Opening ${o.id}: only a window in an exterior wall of the upper storey can sit in the gable.`, 'opening.gable'); continue; }
    const frame = w.layers.find((l) => l.kind === 'frame' && (l.role === 'loadbearing' || l.role === 'partition')) ?? w.layers.find((l) => l.kind === 'frame');
    const ts = Number(frame.stud.split('x')[0]), depth = frame.t;
    const lb = w.exterior || w.loadBearing;
    const line = h.lineLoads?.(w) ?? { G: 0, Q: 0, floor: false }, I = S.imposed.floor;
    const header = lb
      ? sizeHeader({ S, cat: b.cat, choice: o.header ?? 'auto', opening: o.width, wallDepth: depth, ts, plate: o.kind === 'door' ? undefined : { b: depth, cls: 'C24' }, load: { g: gRoof, q: sn.s, width: tributary(w), gLine: line.G, qLine: line.Q }, snow: sn, serviceClass, safetyClass, ...(line.floor ? { duration: I.duration, psi2: Math.max(I.psi2, sn.psi2) } : {}) })
      : { kind: 'flat', depth: ts, width: depth, section: `${ts}x${depth}`, groups: ['structural'], jacks: 0, ok: true };
    if (!header.depth && !['auto', 'solid', 'glulam'].includes(o.header ?? 'auto')) { b.message('error', `Opening ${o.id}: the chosen header ${o.header} is not a solid or glulam section that fits in a ${depth} mm wall (catalogue).`, 'opening.header'); continue; }
    if (!header.depth) { b.message('error', `Opening ${o.id}: no glulam (limträ) beam in the catalogue fits in a ${depth} mm wall.`, 'material.glulam'); continue; }
    // a raked wall (under a sloping ceiling): the lowest top over the opening and its studs, under the sloping plate
    const ua = w.len / 2 + o.centre - o.width / 2 - (1 + header.jacks) * ts, ub = w.len / 2 + o.centre + o.width / 2 + (1 + header.jacks) * ts;
    const top = (w.top ? topMin(w, ua, ub) - 1.6 * ts : H - ts) - header.depth;
    let z0, z1;
    if (o.kind === 'door') {
      z0 = 0; z1 = o.height ?? doorHeights.find((x) => x <= top) ?? doorHeights[doorHeights.length - 1];
      if (z1 > top) { b.message('error', `Door ${o.id}: ${z1} mm high does not fit under the header (max ${Math.round(top)} mm).`, 'opening.height'); continue; }
    } else {
      const hgt = o.height ?? 1200;
      const sill = o.sill ?? Math.max(R.min_sill_mm, Math.min(R.max_sill_mm, Math.min(h.doorHead, top) - hgt));
      z0 = sill; z1 = sill + hgt;
      if (z1 > top + 0.5) { b.message('error', `Window ${o.id}: head at ${Math.round(z1)} mm is above the header (max ${Math.round(top)} mm).`, 'opening.height'); continue; }
    }
    const [f0, f1] = extent(w, frame), mid = w.len / 2;
    const u0 = mid + o.centre - o.width / 2, u1 = mid + o.centre + o.width / 2, k = (1 + header.jacks) * ts;
    // clear of the end studs of every framed layer (inner layers end earlier at a corner)
    const tight = w.layers.filter((l) => l.kind === 'frame').some((l) => {
      const [g0, g1] = extent(w, l), tl = Number(l.stud.split('x')[0]), kl = l === frame ? k : tl;
      return u0 - kl < g0 + tl + 5 || u1 + kl > g1 - tl - 5;
    });
    if (u0 - k < f0 + ts + 5 || u1 + k > f1 - ts - 5 || tight) { b.message('error', `Opening ${o.id} does not fit in wall ${w.id}: it needs ${o.width + 2 * k} mm with its studs, clear of the ends.`, 'opening.fit'); continue; }
    const clash = out.get(w.id).find((q) => u0 - k < q.u1 + q.k && u1 + k > q.u0 - q.k);
    if (clash) { b.message('error', `Openings ${clash.id} and ${o.id} overlap in wall ${w.id} (including their studs).`, 'opening.overlap'); continue; }
    const tee = [...w.backing, ...(w.posts ?? [])].find((j) => j.u + j.half + ts > u0 - k && j.u - j.half - ts < u1 + k);
    if (tee) { b.message('error', /passes over/.test(tee.wall) ? `Opening ${o.id} is under ${tee.wall.replace(/ \(passes over\)/, '')}, which passes over wall ${w.id} here; move the opening clear of it.` : /\bpost\b/.test(tee.wall) ? `Opening ${o.id} is where the ${tee.wall.replace(/ on wall \S+/, '')} stands on wall ${w.id}; move the opening clear of the post.` : `Opening ${o.id} is where wall ${tee.wall} joins wall ${w.id}.`, 'opening.junction'); continue; }
    if (lb) reportHeader(b, o, header);
    out.get(w.id).push({ id: o.id, kind: o.kind, product: o.product, u0, u1, z0, z1, hinge: o.hinge, header, k, exterior: w.exterior, width: o.width, height: z1 - z0 });
  }
  for (const list of out.values()) list.sort((p, q) => p.u0 - q.u0);
  return { openings: out };
}
