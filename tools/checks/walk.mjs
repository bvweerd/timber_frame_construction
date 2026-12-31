// The walk through the house (output/walkspace.js): where one can stand and go, without the page.
import fs from 'node:fs';
import path from 'node:path';
import { cat, project, rules, run, rng, purlinHouse, setbackDormerHouse, gableDormerHouse, ROOT } from './shared.mjs';
import { withSauna } from '../lib.mjs';
import { FINISHED } from '../../app/js/output/walkscene.js';
import { ROLE } from '../../app/js/core/roles.js';
import { insidePoly } from '../../app/js/core/furnishplan.js';
import { BODY, canStand, eyeLimit, furnitureOf, nearest, placesOf, roomAt, standIn, startOf, surfaceAt, walk, walkSpace } from '../../app/js/output/walkspace.js';

/** @typedef {import('../../app/js/output/walkspace.js').Spot} Spot */
const TEMPLATES = Object.entries(project).filter(([, f]) => typeof f === 'function' && !f.length).flatMap(([name, f]) => { try { const p = f(); return p?.building ? [name] : []; } catch { return []; } });
const res = (/** @type {any} */ p) => run(p, cat, rules);

/** Everywhere one gets from a place, by steps of G mm in eight directions of the walk itself: a map of cells (with the height) to places. */
function reach(s, from, G = 200, limit = 60000) {
  const key = (p) => `${Math.round(p.x / G)},${Math.round(p.y / G)},${Math.round(p.z / 100)}`, seen = new Map([[key(from), from]]), todo = [from], b = s.levels.flatMap((l) => l.outline), xs = b.map((p) => p[0]), ys = b.map((p) => p[1]), far = [Math.min(...xs) - 1600, Math.min(...ys) - 1600, Math.max(...xs) + 1600, Math.max(...ys) + 1600];
  while (todo.length && seen.size < limit) {
    const p = /** @type {Spot} */ (todo.shift());
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, q = walk(s, p, G * Math.cos(a), G * Math.sin(a)), k = key(q);
      if (seen.has(k) || q.x < far[0] || q.y < far[1] || q.x > far[2] || q.y > far[3]) continue;
      seen.set(k, q); todo.push(q);
    }
  }
  return [...seen.values()];
}

/** The rooms with a door or passage in one of their walls, by their id with the storey before it. */
function withDoor(s) {
  return s.levels.flatMap((l) => l.rooms.filter((r) => s.doors.some((d) => d.storey === l.k && [d.w.lo - 300, d.w.hi + 300].some((v) => { const [x, y] = d.at(v); return roomAt(s, { x, y, z: l.z }) === r; }))).map((r) => ({ l, r })));
}

/** Every room with a door is reached from the start; what is not is a failure. */
function rooms(fail, name, s, step = 200) {
  const start = startOf(s), all = reach(s, start, step);
  for (const { l, r } of withDoor(s)) if (!all.some((p) => Math.abs(p.z - l.z) < 5 && roomAt(s, p) === r)) fail(`${name}: ${r.name} (${l.k}) is not reached from the entrance`);
  const bad = all.find((p) => surfaceAt(s, p.x, p.y, p.z) == null); if (bad) fail(`${name}: no floor under ${JSON.stringify(bad)}`);
  return all;
}

export const checks = [
  ...TEMPLATES.map((name) => /** @type {[string, (fail: (t: string) => void) => void]} */ ([`walk: ${name}: from the entrance to every room with a door, also between the furniture`, (fail) => {
    const m = res(project[name]()), F = furnitureOf(m.model.layout);
    for (const furniture of F.length ? [[], F] : [[]]) {
      const s = walkSpace(m, { furniture }), label = `${name}${furniture.length ? ' furnished' : ''}`; if (!s) { fail(`${label}: nothing to walk in`); continue; }
      const start = startOf(s); if (!canStand(s, start)) fail(`${label}: starts in a wall`);
      const in2 = walk(s, start, 3000 * Math.cos(start.yaw), 3000 * Math.sin(start.yaw)); if (s.doors.some((d) => d.exterior) && Math.hypot(in2.x - start.x, in2.y - start.y) < 1500) fail(`${label}: straight ahead does not lead in (${JSON.stringify(in2)})`);
      rooms(fail, label, s);
      for (const p of placesOf(s)) { const q = standIn(s, p.id); if (!q) fail(`${label}: no place to stand in ${p.name}`); else if (!canStand(s, q) || (p.name && roomAt(s, q)?.id !== p.id.split(':')[1])) fail(`${label}: the place in ${p.name} is not in it`); }
    }
  }])),
  ['walk: up and down the stair, in every shape the generator makes', (fail) => {
    const shape = (/** @type {any} */ o, kind = 'site') => { const p = project.twoStorey(); p.building.stairs = kind; Object.assign(p.building.storeys[0].stairs, o); return p; };
    const cases = [['straight', project.storeyAndHalfAttic()], ['straight, cut', (() => { const p = project.storeyAndHalfAttic(); p.building.stairs = 'cut'; return p; })()],
      ...['site', 'cut'].flatMap((kind) => ['auto', 'left', 'right'].flatMap((turn) => [[`quarter ${kind} ${turn}`, shape({ shape: 'quarter', turn }, kind)], [`winder ${kind} ${turn}`, shape({ shape: 'winder', turn, x0: -1950 }, kind)], [`half ${kind} ${turn}`, shape({ shape: 'half', turn, y0: -2300 }, kind)], [`half turn ${kind} ${turn}`, shape({ shape: 'halfwinder', turn, y0: -2210 }, kind)]]))];
    let blocked = 0;
    for (const [name, p] of cases) {
      const m = res(p), s = walkSpace(m), S = m.model.layout.stairs; if (!s || !S) { fail(`${name}: no stair`); continue; }
      if (m.model.messages.some((x) => /stair runs into wall|Stairs: \d{1,2} mm free in front of the bottom step/.test(x.text))) { blocked++; continue; }   // said by the generator: no one gets through
      const up = s.levels[1], from = standIn(s, placesOf(s).find((x) => /Hall/.test(x.name))?.id ?? ''); if (!from) { fail(`${name}: no hall`); continue; }
      const all = reach(s, from), top = all.find((q) => q.z === up.z); if (!top) { fail(`${name}: the upper floor is not reached (${Math.max(...all.map((q) => q.z))} of ${up.z} mm)`); continue; }
      const between = new Set(all.filter((q) => q.z > 0 && q.z < up.z).map((q) => Math.round(q.z))); if (between.size < S.n - 2) fail(`${name}: ${between.size} treads stood on, the stair has ${S.n - 1}`);
      if (!reach(s, top).some((q) => q.z === 0)) fail(`${name}: no way down`);
      for (const q of all) if (q.z > 0 && q.z < up.z && eyeLimit(s, q) - q.z < 1450) { fail(`${name}: ${Math.round(eyeLimit(s, q) - q.z)} mm for the eye at ${JSON.stringify(q)}`); break; }
    }
    if (blocked > 4) fail(`${blocked} stairs stand in a wall`);
  }],
  ['walk: walls stop you, a wall is slid along, nothing traps you, and you stay in the world', (fail) => {
    const s = /** @type {any} */ (walkSpace(res(project.twoStorey()))), wall = s.levels[0].outline;
    const into = walk(s, { x: -3000, y: 1500, z: 0 }, -9000, 0); if (into.x < Math.min(...wall.map((p) => p[0])) + 290 + BODY.radius - 5) fail(`through the west wall: ${into.x}`);
    const along = walk(s, into, -1000, 900); if (Math.abs(along.y - into.y - 900) > 150 || Math.abs(along.x - into.x) > 20) fail(`no sliding along the wall: ${JSON.stringify(along)}`);
    const r = rng(7); let p = /** @type {Spot} */ (startOf(s)), a = 0, still = 0, moved = 0;
    for (let i = 0; i < 20000; i++) {
      if (r() < 0.05) a = r() * 6.3;
      const q = walk(s, p, 120 * Math.cos(a), 120 * Math.sin(a)); if (q.x === p.x && q.y === p.y) still++; else { still = 0; moved++; }
      if (surfaceAt(s, q.x, q.y, q.z) == null) { fail(`no floor at ${JSON.stringify(q)}`); break; }
      if (still > 400) { fail(`stuck at ${JSON.stringify(q)}`); break; }
      p = q;
    }
    if (moved < 5000) fail(`hardly moves: ${moved} of 20000`);
    const away = walk(s, startOf(s), 0, -90000); if (away.y < s.bounds[1] - 1) fail(`out of the world: ${away.y}`);
    if (!canStand(s, away)) fail('no ground at the edge');
  }],
  ['walk: a design that changes underfoot, an empty plan, a building without walls, purlins and dormers', (fail) => {
    const m = res(project.referenceHouse()), s = /** @type {any} */ (walkSpace(m)), w = m.model.layout.wallAxes.i1, q = nearest(s, { x: w.o[0] + 1500, y: w.o[1], z: 0 });
    if (!q || !canStand(s, q)) fail('no place beside a wall that came where one stood');
    const none = project.referenceHouse(); Object.assign(none.building, { walls: [], openings: [], rooms: [] }); if (walkSpace(res(none))) fail('an empty plan can be walked');
    const post = (x) => ({ role: 'post', layer: 'framing', bottom: [[x, 0, 0], [x + 100, 0, 0], [x + 100, 100, 0], [x, 100, 0]], top: [[x, 0, 2200], [x + 100, 0, 2200], [x + 100, 100, 2200], [x, 100, 2200]] });
    const open = walkSpace({ project: { building: {} }, model: { parts: [post(0), post(3000)], shapes: [], layout: { groundZ: 0, outline: [[0, 0], [3100, 0], [3100, 5000], [0, 5000]] } } });
    if (!open) { fail('a carport cannot be walked'); return; }
    const st = startOf(open); if (!canStand(open, st)) fail('carport: the start'); if (walk(open, { x: 1500, y: -2000, z: 0 }, 0, 5000).y < 2900) fail('carport: no way in'); if (walk(open, { x: 50, y: -2000, z: 0 }, 0, 5000).y > 3000 - 100 && walk(open, { x: 50, y: -2000, z: 0 }, 0, 1900).y > -190) fail('carport: through a post');
    for (const [name, make] of /** @type {[string, () => any][]} */ ([['purlins', purlinHouse], ['set back with dormers', setbackDormerHouse], ['gable dormers', gableDormerHouse]])) { const x = walkSpace(res(make())); if (x) rooms(fail, name, x); else fail(`${name}: nothing to walk in`); }
  }],
  ['walk: a half drawn plan can be walked, or has no button', (fail) => {
    for (const name of ['storeyAndHalfTie', 'storeyAndHalfAttic', 'twoStorey', 'monoHouse', 'referenceHouse']) for (const n of [1, 2, 3]) {
      const p = project[name](), B = p.building, label = `${name}, ${n} walls`; B.walls = B.walls.filter((w) => w.exterior).slice(0, n); B.openings = []; B.rooms = [];
      if (name === 'monoHouse' && n === 2) B.walls[1].b = [...B.walls[1].a];   // of no length
      const s = walkSpace(res(p)); if (!s) continue;
      const a = startOf(s), q = walk(s, a, -900, -300); if (!s.bounds.every(Number.isFinite)) fail(`${label}: the world is ${s.bounds}`);
      if (!canStand(s, a) || !(Math.hypot(q.x - a.x, q.y - a.y) > 800)) fail(`${label}: one cannot move from the start ${JSON.stringify(a)}`);
    }
  }],
  ['walk: the steps before a door are climbed, not walked through', (fail) => {
    const s = /** @type {any} */ (walkSpace(res(project.crawlHouse()))); if (!s.steps.length) fail('no steps');
    for (const t of s.steps) if (t.z - t.foot > BODY.step) {
      const xs = t.poly.map((p) => p[0]), ys = t.poly.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), foot = s.ground(x0, y0);
      for (let i = 1; i < 8; i++) for (const [x, y, dx, dy] of [[x0 - 700, y0 + ((y1 - y0) * i) / 8, 1, 0], [x1 + 700, y0 + ((y1 - y0) * i) / 8, -1, 0]]) {
        let p = { x, y, z: foot }; for (let k = 0; k < 40; k++) { p = walk(s, p, 50 * dx, 50 * dy); if (p.z < t.z - BODY.step && insidePoly([p.x, p.y], t.poly)) { fail(`inside a step of ${Math.round(t.z)} mm with the feet at ${Math.round(p.z)}: ${JSON.stringify(p)}`); return; } }
      }
    }
  }],
  ['walk: a sauna: in at its door, not through the benches or the heater, and those are not furniture as well', (fail) => {
    const m = res(withSauna()), F = furnitureOf(m.model.layout), s = /** @type {any} */ (walkSpace(m, { furniture: F })), S = m.model.layout.saunas[0];
    if (F.some((f) => /bench|heater/.test(f.kind))) fail('the benches are drawn twice');
    const all = rooms(fail, 'sauna', s, 100).filter((p) => p.z === 0), inside = all.filter((p) => roomAt(s, p)?.id === S.id); if (!inside.length) fail('nobody gets into the sauna');
    const parts = m.model.shapes.filter((d) => d.role === ROLE.saunaBench || d.role === ROLE.saunaHeater).map((d) => d.bottom); if (parts.length < 2) fail(`benches and heater: ${parts.length}`);
    for (const p of inside) if (parts.some((b) => insidePoly([p.x, p.y], b))) { fail(`through a bench or the heater at ${JSON.stringify(p)}`); break; }
  }],
  ['walk: on ground that slopes: up it, down it and in at the door', (fail) => {
    const m = res(project.crawlHouse()), ground = (/** @type {number} */ x, /** @type {number} */ y) => -640 + x / 12 + y / 30, s = walkSpace(m, { ground }); if (!s) { fail('nothing to walk in'); return; }
    const a = startOf(s), up = walk(s, a, 0, -6000), side = walk(s, up, 4000, 0); if (!canStand(s, a)) fail('starts in the ground');
    for (const p of [up, side]) if (Math.abs(p.z - ground(p.x, p.y)) > 1) fail(`feet at ${p.z}, the ground at ${ground(p.x, p.y)}`);
    if (Math.abs(side.x - up.x - 4000) > 1) fail('stopped by the slope'); rooms(fail, 'slope', s);
  }],
  ['walk: the first view of a room: furniture in it, no open door before the eyes, and a closed shaft', (fail) => {
    const m = res(project.referenceHouse()), F = furnitureOf(m.model.layout), s = /** @type {any} */ (walkSpace(m, { furniture: F })), id = placesOf(s).find((x) => /Living/.test(x.name))?.id ?? '', p = /** @type {any} */ (standIn(s, id));
    const off = (/** @type {number[]} */ b) => { const x = (b[0] + b[2]) / 2 - p.x, y = (b[1] + b[3]) / 2 - p.y; return { d: Math.hypot(x, y), a: Math.acos(Math.cos(Math.atan2(y, x) - p.yaw)) }; };
    const room = s.levels[0].rooms.find((/** @type {any} */ r) => `0:${r.id}` === id), mine = F.filter((f) => insidePoly([(f.box[0] + f.box[2]) / 2, (f.box[1] + f.box[3]) / 2], room.poly));
    if (!mine.length || !mine.some((f) => off(f.box).a < 0.55)) fail(`no furniture in view from ${JSON.stringify(p)}`);
    if (s.leaves.some((/** @type {any} */ l) => { const o = off(l.seen.box); return o.d < 1700 && o.a < 0.7; })) fail(`an open door before the eyes at ${JSON.stringify(p)}`);
    const shaft = res(project.storeyAndHalfTie()).model.layout.services.shapes.find((/** @type {any} */ d) => d.role === ROLE.pipeShaft); if (!shaft || FINISHED.opacity(shaft, shaft.opacity) !== 1) fail('one looks through the pipe shaft');
  }],
  ['walk: nothing that lies over the 3D view gets into the pictures of the gallery', (fail) => {
    const html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8'), at = html.indexOf('<div class="solid">'), over = [...html.slice(at, html.indexOf('</details>', at)).matchAll(/^ {10}<(?:button|details)[^>]*?(?:id="([\w-]+)"|class="([\w-]+)")/gm)].map((m) => (m[1] ? `#${m[1]}` : `.${m[2]}`));
    const hides = /<style>([^{]*)\{ display: none/.exec(fs.readFileSync(path.join(ROOT, 'tools/gallery.mjs'), 'utf8'))?.[1].split(',').map((x) => x.trim()) ?? [];
    if (over.length < 2) fail(`found only ${over}`); for (const x of over) if (!hides.includes(x)) fail(`${x} lies over the 3D view, tools/gallery.mjs does not hide it`);
  }],
];
