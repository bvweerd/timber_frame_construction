// The floor format and the electrical plans of home_electrical_plans (import/electrical.js, generate/house/electrical.js).
import { cat, rules, project, run, rng } from './shared.mjs';
import { randomHouse } from '../../app/js/import/generate.js';
import { rackingSheets } from '../../app/js/generate/house/bracing.js';
import { toFloor, fromFloor, fromProject, toElectricalProject, withInstallations } from '../../app/js/import/electrical.js';
import fs from 'node:fs';
export const checks = [
  ['floor format round trips', (fail, ctx) => {
    // the floor format of home_electrical_plans: a house goes there and back with the same walls and openings
    const rt = rng(20261220);
    for (let i = 0; i < 20; i++) {
      const p = i === 0 ? project.referenceHouse() : randomHouse(rt);
      const { project: q, messages } = fromFloor(toFloor(p, rules.buildUps), { buildUps: rules.buildUps, exterior: p.building.buildUps.exterior, interior: p.building.buildUps.interior });
      if (!q) { fail(`round trip #${i}: ${messages.join(' ')}`); continue; }
      const key = (B) => JSON.stringify([B.walls.map((w) => [w.exterior, ...w.a, ...w.b].join(',')).sort(), B.openings.map((o) => [o.kind, o.width, Math.round(o.centre / 10)].join(',')).sort()]);
      if (key(q.building) !== key(p.building)) fail(`round trip #${i} (${p.name}): walls or openings changed`);
    }
  }],
  ['electrical plan of the reference house', (fail, ctx) => {
    // the points of an electrical plan (a project made by home_electrical_plans for the reference house): they come in
    // on their walls, are checked against the framing without errors, and go back unchanged
    {
      const doc = JSON.parse(fs.readFileSync(new URL('../fixtures/reference-house-electrical.json', import.meta.url), 'utf8'));
      const floor = doc.buildings[0].floors[0];
      for (const exterior of Object.keys(rules.buildUps).filter((k) => rules.buildUps[k].layers && !rules.buildUps[k].interior && rules.buildUps[k].heated)) {
        const { project: q, messages } = fromFloor(floor, { buildUps: rules.buildUps, exterior, interior: 'interior_70' });
        if (!q) { fail(`electrical plan, ${exterior}: ${messages.join(' ')}`); continue; }
        if ((q.building.electrical?.points.length ?? 0) !== floor.points.length) fail(`electrical plan, ${exterior}: ${q.building.electrical?.points.length ?? 0} of ${floor.points.length} points imported`);
        if (!rackingSheets(rules.buildUps[exterior].layers).length) q.building.sheathing = 'osb';   // no board on its load-bearing frame: it braces only with OSB
        const res = run(q, cat, rules);
        if (res.model.exception) { fail(`electrical plan, ${exterior}: exception ${res.model.exception.stack}`); continue; }
        for (const m of res.model.messages) if (m.type === 'error') fail(`electrical plan, ${exterior}: ${m.text}`);
        if (!res.model.electrical?.boxes.length) fail(`electrical plan, ${exterior}: no boxes in the framing`);
        const K = res.model.electrical?.conduits, nBox = res.model.electrical.boxes.filter((x) => x.ok).length + res.model.electrical.ceiling.filter((x) => x.ok && x.fix !== 'sloping').length;
        const reached = K?.runs.reduce((t, r) => t + r.pts.length - 1, 0) / 2;
        if (!K || reached !== nBox || !(res.model.quantities.get('conduit_prewired_16')?.amount > K.runs.length * 3)) fail(`electrical plan, ${exterior}: conduits ${K?.metres} m reach ${reached} of ${nBox} boxes`);
        if (K && K.runs.some((r) => !r.room)) fail(`electrical plan, ${exterior}: boxes outside every room in the conduit runs`);
        const back = toFloor(q, rules.buildUps).points, mm = (x) => (x == null ? '' : Math.round(x * 1000)), key = (p) => [p.id, p.type, mm(p.x), mm(p.y), mm(p.h), p.wallId, p.roomId].join(',');
        const lost = floor.points.filter((p) => !back.some((x) => key(x) === key(p) && Math.abs((((p.angle ?? 0) - (x.angle ?? 0)) % 360 + 360) % 360 % 359) < 1));
        if (lost.length) fail(`electrical plan, ${exterior}: ${lost.length} points changed on the way back (${lost.slice(0, 3).map((p) => p.id).join(', ')})`);
      }
    }
  }],
  ['two-storey electrical plan', (fail, ctx) => {
    // a two-storey electrical plan (made by home_electrical_plans for the two-storey template, tools/fixtures): every
    // floor is read – the upper one becomes the upper storey with its points (storey 1) – the boxes go into the walls of
    // their own storey, the ceiling boxes between the ceiling battens of both storeys, and the points go back unchanged,
    // each to its own floor. The user's edits after opening (the stairs opening, the build-up of the load-bearing middle
    // wall) are made as the user would; then no errors.
    {
      const doc = JSON.parse(fs.readFileSync(new URL('../fixtures/two-storey-electrical.json', import.meta.url), 'utf8'));
      const floors = doc.buildings[0].floors, { project: q, messages } = fromProject(doc, { buildUps: rules.buildUps });
      if (!q?.building.storeys?.length) fail(`two-storey electrical plan: no upper storey (${messages.join(' ')})`);
      else {
        const P = q.building.electrical?.points ?? [];
        floors.forEach((f, k) => { const n = P.filter((p) => (p.storey ?? 0) === k).length; if (n !== f.points.length) fail(`two-storey electrical plan: ${n} of ${f.points.length} points of floor ${k} imported`); });
        const t = project.twoStorey();
        q.building.storeys[0].stairs = t.building.storeys[0].stairs;
        Object.assign(q.building.walls.find((w) => w.id === 'i1'), { buildUp: 'interior_95' });
        const res = run(q, cat, rules), E = res.model.electrical;
        if (res.model.exception) fail(`two-storey electrical plan: exception ${res.model.exception.stack}`);
        else {
          for (const m of res.model.messages) if (m.type === 'error') fail(`two-storey electrical plan: ${m.text}`);
          const up = E?.boxes.filter((x) => x.storey === 1) ?? [], upWalls = new Set(q.building.storeys[0].walls.map((w) => w.id));
          if (up.length < 30 || up.some((x) => !upWalls.has(x.wall))) fail(`two-storey electrical plan: ${up.length} boxes in the upper storey, or on a wall of the ground storey`);
          if (!E?.holes.some((x) => x.storey === 1)) fail('two-storey electrical plan: no holes for the conduits of the upper storey');
          for (const k of [0, 1]) if (!E?.ceiling.some((x) => x.storey === k && x.ok && ['batten', 'bridge'].includes(x.fix))) fail(`two-storey electrical plan: no ceiling box fixed between the battens of storey ${k}`);
          // a ceiling box clear of the battens: its edge at least half a batten from the centre of the nearest one
          for (const x of E?.ceiling.filter((c) => c.ok && c.fix !== 'sloping' && !c.slope) ?? []) {
            const c = Math.abs(x.c - x.batten);
            if (c < 35 + rules.framing.house.electrical.ceiling_box_mm / 2 - 0.5) fail(`two-storey electrical plan: ceiling box ${x.id} overlaps the batten at ${x.batten}`);
          }
        }
        const back = toElectricalProject(q, rules.buildUps).buildings[0].floors, mm = (x) => (x == null ? '' : Math.round(x * 1000)), key = (p) => [p.id, p.type, mm(p.x), mm(p.y), mm(p.h), p.roomId].join(',');
        if (back.length !== floors.length) fail(`two-storey electrical plan: ${back.length} floors on the way back`);
        floors.forEach((f, k) => {
          const lost = f.points.filter((p) => !(back[k]?.points ?? []).some((x) => key(x) === key(p)));
          if (lost.length) fail(`two-storey electrical plan, floor ${k}: ${lost.length} points changed on the way back (${lost.slice(0, 3).map((p) => p.id).join(', ')})`);
        });
      }
      // the house itself there and back: walls and openings of both storeys unchanged
      const t = project.twoStorey(), { project: t2 } = fromProject(toElectricalProject(t, rules.buildUps), { buildUps: rules.buildUps, exterior: t.building.buildUps.exterior, interior: t.building.buildUps.interior });
      const key = (S) => JSON.stringify([S.stairs, S.walls.map((w) => [w.id, w.exterior, w.exterior ? '' : w.buildUp, ...w.a, ...w.b].join(',')).sort(), S.openings.map((o) => [o.wall, o.kind, o.width, Math.round(o.centre / 10)].join(',')).sort()]);
      if (!t2 || key(t2.building) !== key(t.building) || key(t2.building.storeys[0]) !== key(t.building.storeys[0])) fail('two-storey house: walls, build-ups, openings or stairs changed on the way to the electrical plan and back');
    }
  }],
  ['a box under a window is fed sideways', (fail, ctx) => {
    // a box under a window is fed sideways: a horizontal run at the height of the box through the studs beside the
    // window (holes in the middle of the stud depth), then the drop from above in the first stud bay clear of it
    {
      const floor = JSON.parse(fs.readFileSync(new URL('../fixtures/reference-house-electrical.json', import.meta.url), 'utf8')).buildings[0].floors[0];
      for (const exterior of ['wall_standard_195', 'wall_double_crossed']) {
        const { project: q } = fromFloor(floor, { buildUps: rules.buildUps, exterior, interior: 'interior_70' }), B = q.building;
        const o = B.openings.find((x) => x.kind === 'window' && x.width >= 1000), w = B.walls.find((x) => x.id === o.wall), L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
        const like = B.electrical.points.find((p) => p.wall === w.id);
        B.electrical.points.push({ id: 'under-window', type: 'outlet', wall: w.id, u: L / 2 + o.centre + 50, n: like.n, z: 300, face: like.face, data: { h: 0.3 } });
        const res = run(q, cat, rules), E = res.model.electrical, box = E?.boxes.find((x) => x.id === 'under-window');
        if (!box?.run) { fail(`box under window ${o.id} (${exterior}): not fed sideways ${JSON.stringify(box)}`); continue; }
        const H = E.holes.filter((x) => x.point === 'under-window'), hor = H.filter((x) => x.run === 'horizontal');
        // the drop crosses the horizontal service battens (none in the crossed build-up: its service battens stand)
        if (exterior !== 'wall_double_crossed' && !H.some((x) => x.run === 'vertical' && x.u === box.run.u)) fail(`box under window ${o.id} (${exterior}): no drop at the end of the horizontal run`);
        if (box.run.u > (L / 2 + o.centre - o.width / 2) && box.run.u < (L / 2 + o.centre + o.width / 2)) fail(`box under window ${o.id} (${exterior}): the drop is under the window`);
        // the run crosses the members of the service cavity beside the window in the crossed build-up (standing battens);
        // between horizontal battens it crosses only the upright noggins behind the board joints
        const up = res.model.parts.filter((d) => d.element?.startsWith(`wall/${w.id}/service/noggin/`)).length;
        if (exterior === 'wall_double_crossed' ? !hor.length : hor.length > up) fail(`box under window ${o.id} (${exterior}): ${hor.length} holes for the horizontal run`);
      }
    }
  }],
  ['connections of the installations in the electrical export', (fail, ctx) => {
    // heat source, ventilation, hood, towel radiators and electric radiators go along as fixed connections on a wall of
    // their own room, clear of the timber; back here and out again they stay where the user put them there
    for (const [name, heating, ventilation, want] of [['referenceHouse', 'exhaust_air_heat_pump', 'exhaust', ['heater', 'hood', 'towel:r3']], ['twoStorey', 'direct_electric', 'exhaust', ['unit', 'hood', 'radiator:r1', 'towel:r14']], ['twoStorey', 'ground_source_heat_pump', 'ftx', ['heater', 'unit']], ['bungalowTorsby', 'air_water_heat_pump', 'ftx', ['unit', 'hood']]]) {
      const p = project[name](), t = `${name}, ${heating}`; Object.assign(p.site, { heating, ventilation });
      const L = run(p, cat, rules).model.layout, P = L.services.power, doc = toElectricalProject(p, rules.buildUps, L), pts = doc.buildings[0].floors.flatMap((f) => f.points.map((q) => ({ ...q, floor: f })));
      for (const k of want) if (!P.points.some((x) => x.key === k)) fail(`${t}: no connection for ${k}`);
      if (P.points.some((x) => x.key === 'heater') === (heating === 'air_water_heat_pump' || heating === 'direct_electric')) fail(`${t}: heat source ${P.points.map((x) => x.key)}`);
      if (doc.settings.heatPump !== (heating === 'air_water_heat_pump' ? 'air_water' : 'none') || doc.settings.ventilation !== 'central') fail(`${t}: settings ${JSON.stringify(doc.settings)}`);
      if (pts.length !== P.points.length || new Set(pts.map((q) => q.id)).size !== pts.length) fail(`${t}: ${pts.length} points for ${P.points.length} connections`);
      for (const q of pts) if (!q.floor.walls.some((w) => w.id === q.wallId) || !q.floor.rooms.some((r) => r.id === q.roomId) || !(q.load > 0) || !q.pinned) fail(`${t}: ${JSON.stringify({ ...q, floor: 0 })}`);
      const heat = new Map(); for (const x of P.points) if (x.circuit) heat.set(x.circuit, (heat.get(x.circuit) ?? 0) + x.w);
      if ([...heat.values()].some((w) => w > rules.services.electricity.group_w)) fail(`${t}: groups ${JSON.stringify([...heat])}`);
      // back: a point moved there stays, an appliance moved here takes its point along, one that is gone loses it
      const q = structuredClone(p), all = withInstallations([], P); q.building.electrical = { points: all };
      for (const m of run(q, cat, rules).model.messages) if (/^electrical\./.test(m.code ?? '') && /Electrical point tf-/.test(m.text)) fail(`${t}: ${m.text}`);
      const mine = { id: 'own', type: 'outlet', wall: null, x: 0, y: 0, data: {} }, moved = all.map((x) => (x.id === 'tf-hood' ? { ...x, u: x.u + 77 } : x)), again = withInstallations([mine, ...moved], P);
      if (again.find((x) => x.id === 'tf-hood')?.u !== moved.find((x) => x.id === 'tf-hood')?.u || again[0] !== mine || again.length !== all.length + 1) fail(`${t}: the edits of the electrical plan are lost`);
      const other = { ...P, points: P.points.filter((x) => x.key !== want[0]).map((x) => (x.key === 'hood' ? { ...x, at: [x.at[0] + 300, x.at[1]] } : x)) }, last = withInstallations(moved, other);
      if (last.length !== all.length - 1 && want[0] !== 'hood') fail(`${t}: a point stays without its appliance`);
      if (last.find((x) => x.id === 'tf-hood')?.u !== all.find((x) => x.id === 'tf-hood')?.u) fail(`${t}: the point does not follow a hood that moved`);
    }
  }],
  ['rooms keep their id on the way back', (fail) => {
    const p = project.twoStorey(), { project: q } = fromProject(toElectricalProject(p, rules.buildUps), { buildUps: rules.buildUps }), key = (B) => [B, ...B.storeys].flatMap((S) => S.rooms.map((r) => `${r.id} ${r.name}`)).join();
    if (key(q.building) !== key(p.building)) fail(`${key(q.building)} instead of ${key(p.building)}`);
  }],
  ['what only the electrical plan knows comes back: settings, panels, own fixtures, circuit choices, other buildings', (fail) => {
    const doc = toElectricalProject(project.twoStorey(), rules.buildUps), f = doc.buildings[0].floors[0];
    Object.assign(doc, { settings: { ...doc.settings, supply: '3x25', wiring: 'surface' }, overrides: { 'c1': { protection: 'B10' } }, details: { person: 'Anna' } });
    Object.assign(f, { id: 'fx', name: 'Bottenplan', panels: [{ id: 'P1', x: 1, y: 1 }], removed: ['rule:outlet.kitchen.3'], fixtures: [{ id: 'my-bed', type: 'bed', x: 2, y: 2 }], ceiling: 2.5, note: 'mine' });
    doc.buildings.push({ id: 'b2', name: 'Garage', kind: 'outbuilding', floors: [] });
    const { project: q } = fromProject(doc, { buildUps: rules.buildUps }), back = toElectricalProject(JSON.parse(JSON.stringify(q)), rules.buildUps), g = back.buildings[0].floors[0];
    if (back.settings.supply !== '3x25' || back.settings.wiring !== 'surface' || back.settings.construction !== 'timber') fail(`settings ${JSON.stringify(back.settings)}`);
    if (back.overrides.c1?.protection !== 'B10' || back.details?.person !== 'Anna') fail('circuit choices or details lost');
    if (g.id !== 'fx' || g.name !== 'Bottenplan' || g.panels[0]?.id !== 'P1' || g.removed[0] !== 'rule:outlet.kitchen.3' || g.ceiling !== 2.5 || g.note !== 'mine') fail(`floor ${JSON.stringify({ ...g, walls: 0, points: 0, rooms: 0, openings: 0 })}`);
    if (!g.fixtures.some((x) => x.id === 'my-bed')) fail('its own fixture lost');
    if (back.buildings.length !== 2 || back.buildings[1].name !== 'Garage') fail('the other building lost');
  }],
];

checks.push(['ceiling boxes under a sloping ceiling: the battens across the rafters, spaced up the slope from the eaves wall', (fail) => {
  // the storey and a half (rafters on a ridge beam, 38°): ceiling points every 300 mm in plan up from the south eaves wall
  const p = project.storeyAndHalf(), E = rules.framing.house.electrical, C = rules.framing.house_roof.ceiling, ca = Math.cos((p.building.roof.pitch * Math.PI) / 180);
  p.building.electrical = { points: Array.from({ length: 11 }, (_, i) => ({ id: `c${i}`, type: 'ceiling', x: -2000, y: -3400 + 300 * i, storey: 1 })) };
  const res = run(p, cat, rules), boxes = res.model.electrical?.ceiling ?? [];
  if (boxes.length !== 11 || boxes.some((x) => x.fix === 'sloping' || !x.slope)) fail(`not checked against the battens of the slope: ${boxes.map((x) => `${x.id} ${x.fix}`).join(', ')}`);
  const [, bw] = C.batten.split('x').map(Number), hit = boxes.filter((x) => !x.ok), fixed = boxes.filter((x) => x.ok);
  if (!hit.length || !fixed.length) fail(`at 300 mm in plan some boxes hit a batten and some do not: ${hit.length} hit, ${fixed.length} fixed`);
  // measured along the slope: the battens of one side c/c batten_spacing_mm, the box clear of the nearest one, a free place moved off it
  const along = (x) => Math.abs(x.c - x.batten) / ca;
  for (const x of fixed) if (along(x) < bw / 2 + E.ceiling_box_mm / 2 - 0.5) fail(`${x.id}: ${Math.round(along(x))} mm along the slope from the batten, it overlaps`);
  for (const x of hit) if (!x.free || Math.abs(Math.abs(x.free[1] - x.batten) / ca - (bw / 2 + E.ceiling_box_mm / 2 + E.clearance_mm)) > 2) fail(`${x.id}: the free place ${x.free} is not against the side of the batten at ${x.batten}`);
  const first = Math.min(...boxes.map((x) => x.batten)), pitch = new Set(boxes.map((x) => Math.round(((x.batten - first) / ca) % C.batten_spacing_mm)));
  if ([...pitch].some((r) => Math.min(r, C.batten_spacing_mm - r) > 2)) fail(`the battens are not c/c ${C.batten_spacing_mm} along the slope: remainders ${[...pitch]}`);
  if (first < -3600 || first + 3600 > 500 + C.batten_spacing_mm * ca) fail(`the first batten ${first} is not within one spacing of the inside of the eaves wall`);
  if (!boxes.every((x, i) => !i || x.z > boxes[i - 1].z)) fail('the ceiling boxes do not rise with the slope');
}]);
