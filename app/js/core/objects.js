// The objects of a building that the user selects and edits one at a time (wall, door, window, room, dormer, stairs
// opening): find them, name them so a person recognises them (room and facade, not only the id), and read or set their
// place as distances to the ends of their wall. Pure, on the views of core/planedit.js, so it runs in Node too.
import { sub, dot, len, signedArea } from './geom2d.js';
import { span, projectBuildUps, wallBuildUp } from './buildups.js';
import { storeyView, shedView, moveWall, onWallAt } from './planedit.js';

const r1 = (v) => Math.round(v);
const LISTS = { wall: 'walls', opening: 'openings', room: 'rooms', dormer: 'dormers' };

/** The plan of every storey as the editor edits it; a shed has one, made from its length and depth. */
export function views(project) {
  const B = project.building;
  if (project.kind === 'carport') return [{ walls: [], openings: [], rooms: [], stairs: null, fixed: true }];
  return project.kind === 'shed' ? [shedView(B)] : [B, ...(B.storeys ?? []).map((_, k) => storeyView(B, k + 1))];
}

/**
 * The selected object, or null when it is gone (deleted, another project).
 * @param {any} project @param {{ kind: string, id: string } | null} sel
 * @returns {{ kind: string, id: string, obj: any, view: any, storey: number } | null}
 */
export function find(project, sel) {
  if (!sel) return null;
  const all = views(project);
  if (sel.kind === 'hatch') return hatchOf(project, all);
  if (sel.kind === 'stove') return stoveOf(project, all);
  if (sel.kind === 'service') return serviceOf(project, all, sel.id);
  for (let storey = 0; storey < all.length; storey++) {
    const view = all[storey], obj = sel.kind === 'stairs' ? view.stairs : (view[LISTS[sel.kind]] ?? []).find((x) => x.id === sel.id);
    if (obj) return { kind: sel.kind, id: sel.id, obj, view, storey };
  }
  return null;
}

/** The loft hatch with its ladder: in the ceiling of the top storey, its settings are those of the storage loft (obj: the roof). */
function hatchOf(project, all) {
  const roof = project.building.roof;
  return project.kind === 'house' && roof?.loft && all.length ? { kind: 'hatch', id: 'hatch', obj: roof, view: all[all.length - 1], storey: all.length - 1 } : null;
}

/** Put the middle of the loft hatch at a point of the plan (mm), or (null) let the generator find its place. @param {any} roof @param {number[] | null} at */
export function setHatch(roof, at) {
  const { hatch, ...rest } = roof.loft && typeof roof.loft === 'object' ? roof.loft : /** @type {any} */ ({});
  roof.loft = at ? { ...rest, hatch: at.map(Math.round) } : Object.keys(rest).length ? rest : true;
}

/** The wood stove with its chimney, on the ground storey (obj: the building). */
const stoveOf = (project, all) => (project.kind === 'house' && project.building.stove && all.length ? { kind: 'stove', id: 'stove', obj: project.building, view: all[0], storey: 0 } : null);

/**
 * A point of the water, sewage or ventilation (generate/house/services.js): stack, hood, unit, manifold, intake, riser:…,
 * supply:<room>, exhaust:<room>, vent:<room>:n, drain:<room>:<what>, cooker:<room>, radiator:<room>[:n], towel:<room>, heater, heatmanifold. Its settings are in building.services.points (obj: the building).
 */
function serviceOf(project, all, id) {
  if (project.kind !== 'house' || !project.heated || project.building.installations === false || !all.length || !id) return null;
  const room = /^(supply|exhaust|vent|drain|cooker|radiator|towel):/.test(id) ? id.split(':')[1] : null, storey = room ? all.findIndex((v) => (v.rooms ?? []).some((r) => r.id === room)) : /^(hood|riser:(?!heating))/.test(id) ? all.length - 1 : 0;
  return storey < 0 ? null : { kind: 'service', id, obj: project.building, view: all[storey], storey };
}

/** Change a point of the services: its place (at), flow (q), away (off) or added (on); undefined takes a setting away. @param {any} building @param {string} id @param {any} change */
export function setPoint(building, id, change) {
  const S = building.services ?? {}, now = { ...S.points?.[id], ...change }, points = { ...S.points };
  if (Array.isArray(now.at)) now.at = now.at.map(Math.round);
  for (const k of Object.keys(now)) if (now[k] === undefined || now[k] === null || now[k] === false) delete now[k];
  if (Object.keys(now).length) points[id] = now; else delete points[id];
  building.services = { ...S, points };
  if (!Object.keys(points).length) delete building.services.points;
  if (!Object.keys(building.services).length) delete building.services;
}

/** The name of a point of the services. @param {string} id */
export const serviceName = (id) => ({ stack: 'Sewage pipe up to the roof', hood: 'Exhaust hood on the roof', unit: 'Ventilation unit', manifold: 'Water manifold and meter', intake: 'Outdoor air intake', 'riser:exhaust': 'Exhaust air duct up', 'riser:supply': 'Supply air duct up', 'riser:cooker': 'Cooker hood duct up', 'riser:heating': 'Heating pipes up', heater: 'Heat source', heatmanifold: 'Radiator manifold' })[id]
  ?? ({ supply: 'Supply air valve', exhaust: 'Exhaust air valve', vent: 'Outdoor air vent', drain: 'Drain', cooker: 'Cooker hood', radiator: 'Radiator', towel: 'Towel radiator' })[id.split(':')[0]] ?? id;

/** Put the chimney of the stove at a point of the plan (mm, with the way the stove faces), or (null) let the generator find a place. @param {any} building @param {number[] | null} at @param {string} [dir] */
export function setStove(building, at, dir) {
  const { at: _a, dir: d, ...rest } = building.stove && typeof building.stove === 'object' ? building.stove : /** @type {any} */ ({});
  building.stove = at ? { ...rest, at: at.map(Math.round), dir: dir ?? d ?? 's' } : Object.keys(rest).length ? rest : true;
}

/** The left and front facade line of a plan: where the place of the hatch is measured from. */
export function planCorner(view) {
  const p = view.walls.filter((w) => w.exterior).flatMap((w) => [w.a, w.b]);
  return p.length ? [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1]))] : [0, 0];
}

/** Every object, in the order of the overview list. */
export function all(project) {
  const hatch = hatchOf(project, views(project)), stove = stoveOf(project, views(project));
  return [...views(project).flatMap((view, storey) => [
    ...['opening', 'wall', 'room', 'dormer'].flatMap((kind) => (view[LISTS[kind]] ?? []).map((obj) => ({ kind, id: obj.id, obj, view, storey }))),
    ...(view.stairs ? [{ kind: 'stairs', id: 'stairs', obj: view.stairs, view, storey }] : [])]), ...(hatch ? [hatch] : []), ...(stove ? [stove] : [])];
}

const inPoly = (p, poly) => { let s = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) s = !s; } return s; };

/** Inward normal of each wall: exterior walls towards the inside of their loop, interior walls their left side. */
export function normals(B) {
  const ext = B.walls.filter((w) => w.exterior), loop = [], used = new Set();
  let cur = ext[0], at = cur?.a;
  while (cur && !used.has(cur)) {
    used.add(cur); loop.push(at);
    const p = cur.a[0] === at[0] && cur.a[1] === at[1] ? cur.b : cur.a; at = p;
    cur = ext.find((w) => !used.has(w) && ((w.a[0] === p[0] && w.a[1] === p[1]) || (w.b[0] === p[0] && w.b[1] === p[1])));
  }
  return new Map(B.walls.map((w) => {
    const d = sub(w.b, w.a), L = len(d) || 1, n = [-d[1] / L, d[0] / L];
    if (!w.exterior || loop.length < 3) return [w.id, n];
    return [w.id, inPoly([(w.a[0] + w.b[0]) / 2 + n[0] * 300, (w.a[1] + w.b[1]) / 2 + n[1] * 300], loop) ? n : [-n[0], -n[1]]];
  }));
}

/** The build-up of a wall across its line: [out, in] in mm, along its inward normal. */
export function wallSpan(project, rules, w) {
  if (project.kind === 'shed') return [0, 95];
  const B = project.building;
  return span(wallBuildUp(B, projectBuildUps(project, rules.buildUps), w).bu ?? { layers: [] });
}

/**
 * Can this wall have a window in its gable: a gable wall under rafters on a ridge beam over an upper storey, or on one
 * storey under rafter pairs with the ceiling joists as tie (the attic, roofgable.js). @param {any} project @param {any} f a wall or an opening from find()
 */
export function gableAllowed(project, f) {
  const B = project.building, w = f.kind === 'wall' ? f.obj : f.view.walls.find((x) => x.id === f.obj.wall), top = (B.storeys ?? []).length;
  if (project.kind !== 'house' || !w?.exterior || f.storey !== top || (B.roof.shape ?? 'gable') !== 'gable') return false;
  const across = (B.roof.ridge ?? 'x') === 'x' ? w.a[0] === w.b[0] : w.a[1] === w.b[1];
  return across && B.roof.structure === (top ? 'ridge_beam' : 'rafter_tie');
}

// ---------- names ----------
/** The facade of an exterior wall in the plan: front is the bottom of the plan. */
export function facade(view, w) {
  const n = normals(view).get(w.id) ?? [0, 1];
  return Math.abs(n[1]) >= Math.abs(n[0]) ? (n[1] > 0 ? 'Front facade' : 'Back facade') : n[0] > 0 ? 'Left facade' : 'Right facade';
}

/** The room on each side of a stretch of wall: the one along most of it. [left of a → b, right] */
function roomsBeside(view, w, u0, u1) {
  const d = sub(w.b, w.a), L = len(d) || 1, u = [d[0] / L, d[1] / L];
  return [1, -1].map((side) => {
    const n = new Map();
    for (let i = 1; i < 12; i++) {
      const s = u0 + ((u1 - u0) * i) / 12, p = [w.a[0] + u[0] * s - u[1] * side * 350, w.a[1] + u[1] * s + u[0] * side * 350];
      const r = (view.rooms ?? []).find((x) => inPoly(p, x.poly));
      if (r) n.set(r, (n.get(r) ?? 0) + 1);
    }
    return [...n].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null;
  });
}

/**
 * The name of an object for people: "Window, Kitchen", "Wall between Hall and Office", "Front facade".
 * @param {any} f from find() or all() @param {(s: string, v?: any) => string} t
 */
export function nameOf(f, t) {
  const { kind, obj, view } = f;
  if (kind === 'room') return t(obj.name ?? 'Room');
  if (kind === 'stairs') return t('Stairs opening');
  if (kind === 'hatch') return t('Loft hatch with ladder');
  if (kind === 'stove') return t('Wood stove with chimney');
  if (kind === 'service') return t(serviceName(f.id));
  const w = kind === 'wall' ? obj : view.walls.find((x) => x.id === obj.wall);
  if (kind === 'dormer') return `${t(obj.type === 'roofWindow' ? 'Roof window' : 'Dormer')}${w ? `, ${t(facade(view, w))}` : ''}`;
  if (kind === 'wall') {
    if (w.exterior) return t(facade(view, w));
    const [a, b] = roomsBeside(view, w, 0, len(sub(w.b, w.a)));
    return a && b && a !== b ? t('Wall between {a} and {b}', { a: t(a.name), b: t(b.name) }) : t('Interior wall');
  }
  const what = obj.product === 'passage' ? t('Passage') : obj.product === 'garage_door' ? t('Garage door') : obj.kind === 'door' ? t('Door') : t('Window');
  if (!w) return what;
  const mid = len(sub(w.b, w.a)) / 2 + obj.centre, rooms = [...new Set(roomsBeside(view, w, mid - obj.width / 2, mid + obj.width / 2).filter(Boolean))];
  if (w.exterior && !rooms.length) return `${what}, ${t(facade(view, w))}`;
  return rooms.length ? `${what}, ${rooms.map((r) => t(r.name)).join(' – ')}` : what;
}

const serviceRoom = (f, t) => { const r = f.id.includes(':') ? (f.view.rooms ?? []).find((x) => x.id === f.id.split(':')[1]) : null; return r ? t(r.name ?? r.id) : null; };

/** Where it is, next to the name: facade, storey and id. */
export function placeOf(f, t, storeys = 1) {
  const w = f.kind === 'opening' || f.kind === 'dormer' ? f.view.walls.find((x) => x.id === f.obj.wall) : null;
  return [w?.exterior ? t(facade(f.view, w)) : null, storeys > 1 ? t(f.storey ? 'Upper floor' : 'Ground floor') : null, ['stairs', 'hatch', 'stove'].includes(f.kind) ? null : f.kind === 'service' ? serviceRoom(f, t) : f.id].filter(Boolean).join(' · ');
}

// ---------- places as distances ----------
/** Is the start (a) of the wall its left end? Exterior walls are seen from outside, interior walls in the plan. */
export function startIsLeft(view, w) {
  const d = sub(w.b, w.a);
  if (w.exterior) { const n = normals(view).get(w.id) ?? [0, 1]; return d[0] * n[1] - d[1] * n[0] > 0; }
  return Math.abs(d[0]) >= Math.abs(d[1]) ? d[0] > 0 : d[1] > 0;
}

/** The names of the two ends of a wall, [left, right] as startIsLeft has them. */
export function endNames(w) {
  if (w.exterior) return ['Distance to the left corner', 'Distance to the right corner'];
  return Math.abs(w.b[0] - w.a[0]) >= Math.abs(w.b[1] - w.a[1]) ? ['Distance to the left end', 'Distance to the right end'] : ['Distance to the front end', 'Distance to the back end'];
}

/**
 * How far the measured length of a wall starts from its end point: an interior wall is measured from the face of the
 * wall it ends on, an exterior wall from the corner of its framing.
 */
function inset(project, rules, view, w, p) {
  if (w.exterior) return 0;
  const on = view.walls.filter((x) => x !== w && onWallAt(x, p).d <= 2 && Math.abs(dot(sub(x.b, x.a), sub(w.b, w.a))) < 1)[0];
  return on ? wallSpan(project, rules, on)[1] : 0;
}

/** The free wall on both sides of an opening or dormer: { left, right } in mm. */
export function gaps(project, rules, f) {
  const w = f.view.walls.find((x) => x.id === f.obj.wall);
  if (!w) return null;
  const L = len(sub(w.b, w.a)), ia = inset(project, rules, f.view, w, w.a), ib = inset(project, rules, f.view, w, w.b);
  const a = L / 2 + f.obj.centre - widthOf(f) / 2 - ia, b = L / 2 - f.obj.centre - widthOf(f) / 2 - ib;
  return startIsLeft(f.view, w) ? { left: r1(a), right: r1(b), wall: w } : { left: r1(b), right: r1(a), wall: w };
}
const widthOf = (f) => f.obj.width ?? 1200;

/** Put an opening or dormer at a distance from the left or right end of its wall. */
export function setGap(project, rules, f, side, mm) {
  const g = gaps(project, rules, f);
  if (!g) return;
  const d = (mm - g[side]) * (side === 'left' ? 1 : -1) * (startIsLeft(f.view, g.wall) ? 1 : -1);
  f.obj.centre = r1((f.obj.centre ?? 0) + d); f.obj.pinned = true;
}

/** The free width from an interior wall to the walls facing it: [{ key, label, mm }], face to face. */
export function clearances(project, rules, f) {
  const w = f.obj;
  if (w.exterior) return [];
  const hor = Math.abs(w.b[0] - w.a[0]) >= Math.abs(w.b[1] - w.a[1]), k = hor ? 1 : 0, l = 1 - k;
  const lo = Math.min(w.a[l], w.b[l]), hi = Math.max(w.a[l], w.b[l]), own = wallSpan(project, rules, w), nrm = normals(f.view), out = [];
  for (const dir of [-1, 1]) {
    let best = null;
    for (const x of f.view.walls) {
      if (x === w || Math.abs(x.a[k] - x.b[k]) > 1) continue;
      const at = (x.a[k] - w.a[k]) * dir, over = Math.min(hi, Math.max(x.a[l], x.b[l])) - Math.max(lo, Math.min(x.a[l], x.b[l]));
      if (at <= 1 || over < 100) continue;
      const s = wallSpan(project, rules, x), n = nrm.get(x.id)[k], face = Math.max(...s.map((v) => -v * n * dir));
      if (!best || at - face < best) best = at - face;
    }
    if (best != null) out.push({ key: dir < 0 ? 'before' : 'after', dir, axis: k, mm: r1(best - Math.max(...own.map((v) => v * nrm.get(w.id)[k] * dir))) });
  }
  return out;
}

/** Move an interior wall so the free width on one side becomes mm. */
export function setClearance(project, rules, f, key, mm) {
  const c = clearances(project, rules, f).find((x) => x.key === key);
  if (!c) return;
  const d = (c.mm - mm) * c.dir;
  moveWall(f.view, f.obj, c.axis ? [0, d] : [d, 0]);
}

/** Area of a room between the walls it is drawn to, m² (the plan shows the free floor). */
export const roomArea = (r) => Math.abs(signedArea(r.poly)) / 1e6;

/** Outlines of an object in the 3D view: closed loops of [x, y, z], from the generated layout. */
export function outline3d(f, layout) {
  if (!layout?.wallAxes) return [];
  const S = layout.storeys?.[f.storey], axis = (id) => layout.wallAxes[id];
  const box = (A, u0, u1, z0, z1) => [[u0, z0], [u1, z0], [u1, z1], [u0, z1]].map(([u, z]) => [A.o[0] + A.u[0] * u, A.o[1] + A.u[1] * u, A.o[2] + z]);
  if (f.kind === 'opening') {
    for (const [wall, list] of Object.entries(layout.openings ?? {})) { const o = list.find((x) => x.id === f.id); if (o && axis(wall)) return [box(axis(wall), o.u0, o.u1, o.z0, o.z1)]; }
    // left out by the generators (it stands on a post, a wall end or another opening): where the user put it
    const o = f.obj, w = f.view.walls.find((x) => x.id === o.wall); if (!w) return [];
    const d = sub(w.b, w.a), L = len(d) || 1, c = L / 2 + (o.centre ?? 0), h = o.height ?? 2100, z0 = o.sill ?? (o.kind === 'window' ? Math.max(300, 2100 - h) : 0);
    return [box({ o: [w.a[0], w.a[1], S?.z ?? 0], u: [d[0] / L, d[1] / L] }, c - o.width / 2, c + o.width / 2, z0, z0 + h)];
  }
  if (f.kind === 'wall') {
    const ids = Object.keys(layout.frames ?? {}).filter((id) => id === f.id || id.startsWith(`${f.id}-`));
    return ids.map((id) => box(axis(id), layout.frames[id][0], layout.frames[id][1], 0, S ? S.H : (layout.zTop ?? 2400) - (layout.zF ?? 0)));
  }
  if (f.kind === 'dormer') { const id = `${f.id}-front`; return axis(id) && S ? [box(axis(id), 0, layout.lengths[id], 0, S.H + 1000)] : []; }
  const z = (S?.z ?? 0) + 30;
  if (f.kind === 'hatch') { const q = layout.loftHatch; return q ? [q.hatch.map((p) => [p[0], p[1], (S?.z ?? 0) + (S?.H ?? 2400) - 30]), q.ladder.map((p) => [p[0], p[1], z])] : []; }
  if (f.kind === 'service') { const q = layout.services?.points.find((x) => x.id === f.id), z = f.storey ? layout.storeys?.[f.storey]?.z ?? 0 : 0; return q ? [[0, 1].map((e) => [q.at[0], q.at[1], z + e * 2400])] : []; }
  if (f.kind === 'stove') { const q = layout.stove; return q ? [q.plate.map((p) => [p[0], p[1], z]), q.body.map((p) => [p[0], p[1], q.zStove])] : []; }
  if (f.kind === 'room') return [f.obj.poly.map((p) => [p[0], p[1], z])];
  const s = f.obj;
  return [[[s.x0, s.y0, z], [s.x1, s.y0, z], [s.x1, s.y1, z], [s.x0, s.y1, z]]];
}

/**
 * How the 3D view looks at an object: from outside, square to its facade, or from above into the house, everything over
 * `cut` (z, mm) left out. @returns {{ from: number[], cut: number | null }} from: the direction from the object to the eye
 */
export function lookAt(f, layout) {
  const w = f.kind === 'wall' ? f.obj : f.kind === 'opening' || f.kind === 'dormer' ? f.view.walls.find((x) => x.id === f.obj.wall) : null;
  if (w?.exterior) { const [x, y] = normals(f.view).get(w.id) ?? [0, 1]; return { from: [-x + 0.35 * y, -y - 0.35 * x, f.kind === 'dormer' ? 0.6 : 0.25], cut: null }; }
  const S = layout?.storeys?.[f.storey], top = (S?.z ?? 0) + (S?.H ?? layout?.zTop ?? 2400);
  return { from: [-0.3, -0.75, 1.1], cut: f.kind === 'hatch' ? null : top - 250 };
}

/** The point of the services a radiator or hood in 3D belongs to: the nearest one of its kind on that storey. */
function nearPoint(model, d) {
  const L = model.layout, p = d.bottom[0], k = (L?.storeys?.[1]?.z ?? 1e9) < p[2] ? 1 : 0, l = (L?.services?.points ?? []).filter((x) => x.storey === k && (d.role === 'cookerHood' ? /^cooker:/ : /^(radiator|towel):/).test(x.id));
  return l.map((x) => ({ id: x.id, mm: Math.hypot(x.at[0] - p[0], x.at[1] - p[1]) })).sort((a, b) => a.mm - b.mm)[0]?.id ?? null;
}

/** The object a part of the 3D model belongs to: a selection, a settings group (roof, foundation), or null. */
export function objectOfPart(project, model, d) {
  const el = d.element ?? '', asm = model.assemblies?.find((a) => a.id === (Array.isArray(d.assembly) ? d.assembly[0] : d.assembly))?.name ?? '';
  const dormer = el.match(/^roof\/dormer\/([^/]+)/)?.[1] ?? (el.match(/^wall\/(.+)-(?:front|cheek\d)\//) ?? asm.match(/^Wall (.+)-(?:front|cheek\d)$/))?.[1];
  if (dormer && find(project, { kind: 'dormer', id: dormer })) return { kind: 'dormer', id: dormer };
  const opening = el.match(/^opening\/([^/]+)/)?.[1] ?? d.name?.match(/^(?:Door|Window) (\S+)$/)?.[1];
  if (opening && find(project, { kind: 'opening', id: opening })) return { kind: 'opening', id: opening };
  if (/^loft(Hatch|Ladder)$/.test(d.role) && find(project, { kind: 'hatch', id: 'hatch' })) return { kind: 'hatch', id: 'hatch' };
  const point = d.role === 'sewer' && /stack|vent/i.test(d.name) || d.role === 'pipeShaft' ? 'stack' : d.role === 'serviceUnit' ? 'unit' : d.role === 'roofHood' ? (/vent through/.test(d.name) ? 'stack' : /cooker/.test(d.name) ? 'riser:cooker' : 'hood') : d.role === 'wallVent' && /intake/.test(d.name) ? 'intake' : null;
  const near = d.role === 'radiator' || d.role === 'cookerHood' ? nearPoint(model, d) : null; if (near) return { kind: 'service', id: near };
  if (point && find(project, { kind: 'service', id: point })) return { kind: 'service', id: point };
  if (/^(stove|hearthPlate|chimney)$/.test(d.role) && find(project, { kind: 'stove', id: 'stove' })) return { kind: 'stove', id: 'stove' };
  if (/^stairs\//.test(el)) return { kind: 'stairs', id: 'stairs' };
  const wall = (el.match(/^wall\/([^/]+)/)?.[1] ?? asm.match(/^Wall (.+)$/)?.[1])?.replace(/-\d+$/, '');
  if (wall && find(project, { kind: 'wall', id: wall })) return { kind: 'wall', id: wall };
  if (/^roof\//.test(el) || /^(roof|gutter|downpipe|snowGuard|solarPanel|dripEdge|fascia|bargeBoard)/.test(d.role)) return { kind: 'group', id: 'roof' };
  if (/^(slab|groundInsulation|footing|foundationWall|pier|thickenedStrip|postPad)$/.test(d.role)) return { kind: 'group', id: 'foundation' };
  return null;
}
