// The plan as a home (generate/house/rooms.js): reported cases, accessibility (BFS 2024:12), clean templates.
import { cat, rules, project, run, PENDING } from './shared.mjs';

export const checks = [
  ['rooms', (fail, ctx) => {
    // the plan as a home (rooms.js): every template is clean; a stair in the living room, a narrow bedroom, a bedroom
    // without a window or a door and a heat pump without a laundry are each reported
    {
      const codes = (f) => { const p = project.twoStorey(); f(p, p.building.storeys[0]); return run(p, cat, rules).model.messages.filter((m) => /^rooms\./.test(m.code)).map((m) => m.code); };
      const cases = [
        ['a stair in the living room', 'rooms.stairs', (p, U) => { U.stairs = { x0: -1500, y0: 400, x1: 1710, y1: 1450 }; }],
        ['a narrow bedroom', 'rooms.width', (p, U) => { const j = U.walls.find((w) => w.id === 'j1'); j.a = [-3500, -3600]; j.b = [-3500, 3600]; for (const r of U.rooms) r.poly = r.poly.map(([x, y]) => [x === -2450 ? -3500 : x, y]); }],
        ['a bedroom without a window', 'rooms.daylight', (p, U) => { U.openings = U.openings.filter((o) => o.id !== 'w15'); }],
        ['a bedroom without a door', 'rooms.door', (p, U) => { U.openings = U.openings.filter((o) => o.id !== 'd15'); }],
        ['a laundry 1 m deep', 'rooms.laundry', (p) => { const B = p.building, i4 = B.walls.find((w) => w.id === 'i4'); i4.a = [2935, -1000]; i4.b = [5700, -1000]; for (const r of B.rooms) r.poly = r.poly.map(([x, y]) => [x, y === -1555 ? -1000 : y]); }],
        ['a laundry reached from the living room', 'rooms.laundryReach', (p) => { const B = p.building; B.openings = B.openings.filter((o) => o.id !== 'd6'); B.openings.push({ id: 'd6', wall: 'i1', kind: 'door', centre: 4300, width: 900, height: 2100, header: 'auto', hinge: 'left' }); }],
        ['a heat pump without a laundry', 'rooms.heatPump', (p) => { for (const r of [...p.building.rooms, ...(p.building.storeys?.[0].rooms ?? [])]) if (/laundry|storage/.test(r.type)) r.type = 'closet'; }],
      ];
      for (const [name, code, f] of cases) if (!codes(f).includes(code)) fail(`rooms: ${name} is not reported (${code})`);
      // circulation and accessibility of the entrance storey (BFS 2024:12) on the reference house: a narrow hall, a hall
      // without the turning circle, an 8M door, no bathroom downstairs, a bathroom below 1.7 × 1.9 m; none of them on
      // the upper storey, in an unheated building or on an extension
      const ref = (f) => { const p = project.referenceHouse(); f(p, p.building); return run(p, cat, rules).model.messages.filter((m) => /^rooms\./.test(m.code)).map((m) => m.code); };
      const narrowHall = (p, B) => { const i2 = B.walls.find((w) => w.id === 'i2'); i2.a = [-1000, -5000]; i2.b = [-1000, 0]; B.rooms.find((r) => r.id === 'r1').poly = [[-6000, -5000], [-1000, -5000], [-1000, 0], [-6000, 0]]; B.rooms.find((r) => r.id === 'r2').poly = [[-1000, -5000], [0, -5000], [0, 0], [-1000, 0]]; for (const o of B.openings) if (o.id === 'd1' || o.id === 'd3') Object.assign(o, { centre: -500, width: 700 }); };   // the doors of the hall shrink with it (other codes are not counted here)
      const access = [
        ['a hall 1 m wide', 'rooms.hallWidth', narrowHall],
        ['a hall without a turning circle', 'rooms.turning', (p, B) => { narrowHall(p, B); const i2 = B.walls.find((w) => w.id === 'i2'); i2.a = [-1350, -5000]; i2.b = [-1350, 0]; B.rooms.find((r) => r.id === 'r1').poly = [[-6000, -5000], [-1350, -5000], [-1350, 0], [-6000, 0]]; B.rooms.find((r) => r.id === 'r2').poly = [[-1350, -5000], [0, -5000], [0, 0], [-1350, 0]]; }],
        ['an 8M door into a bedroom', 'rooms.doorWidth', (p, B) => { B.openings.find((o) => o.id === 'd4').width = 800; }],
        ['no bathroom on the entrance storey', 'rooms.bathroomEntrance', (p, B) => { B.rooms.find((r) => r.id === 'r3').type = 'laundry'; }],
        ['a bathroom of 1.5 m', 'rooms.bathroomSize', (p, B) => { const i4 = B.walls.find((w) => w.id === 'i4'); i4.a = [1500, -5000]; i4.b = [1500, 0]; B.rooms.find((r) => r.id === 'r3').poly = [[0, -5000], [1500, -5000], [1500, 0], [0, 0]]; B.rooms.find((r) => r.id === 'r4').poly = [[1500, -5000], [6000, -5000], [6000, 0], [1500, 0]]; }],
      ];
      for (const [name, code, f] of access) if (!ref(f).includes(code)) fail(`rooms: ${name} is not reported (${code})`);
      if (ref(narrowHall).includes('rooms.turning')) fail('rooms: a hall under 1.2 m gets both rooms.hallWidth and rooms.turning');
      const p8 = project.twoStorey(); p8.building.storeys[0].openings.find((o) => o.id === 'd15').width = 800;
      if (run(p8, cat, rules).model.messages.some((m) => m.code === 'rooms.doorWidth' && /upper storey/.test(m.text))) fail('rooms: an 8M door on the upper storey is reported (only the entrance storey needs the free passage, BFS 2024:12 2 kap. 12 §)');
      if (ref((p, B) => { p.heated = false; B.rooms.find((r) => r.id === 'r3').type = 'laundry'; }).includes('rooms.bathroomEntrance')) fail('rooms: an unheated building is asked for an accessible bathroom');
      if (ref((p, B) => { p.settings.holidayHome = true; B.rooms.find((r) => r.id === 'r3').type = 'laundry'; }).includes('rooms.bathroomEntrance')) fail('rooms: a holiday home is asked for an accessible bathroom');
      if (codes((p) => { p.building.rooms.find((r) => r.type === 'bathroom').type = 'laundry'; }).filter((c) => c === 'rooms.bathroomEntrance').length !== 1) fail('rooms: a two-storey home with its only bathroom upstairs is not reported once (rooms.bathroomEntrance)');
      for (const t of ['referenceHouse', 'annex', 'crawlHouse', 'twoStorey', 'storeyAndHalf', 'storeyAndHalfPurlins', 'storeyAndHalfTie', 'bungalowTorsby']) {
        // d4 of the reference house (and the crawl house on its plan) sits at the end of the 1.35 m corridor: no 0.5 m
        // beside its handle on either hinge (rooms.handle, an info after practice); the plan is kept as it is
        const keep = (x) => x.code === 'rooms.handle' && ['referenceHouse', 'crawlHouse'].includes(t) && /^[^:]*: d4 \(Hall\) –/.test(x.text.replace(/^Doors with less than \d+ mm of free floor beside the handle side, on the side they open towards/, ''));
        const m = run(project[t](), cat, rules).model.messages.filter((x) => /^rooms\./.test(x.code) && !(PENDING[t] ?? []).includes(x.code) && !keep(x));
        if (m.length) fail(`rooms: the ${t} template is not clean: ${m[0].text}`);
      }
    }
  }],
];

checks.push(['the handle side of a door: free floor beside it on the side it opens towards, the hinge on the other side clears it', (fail) => {
  const p = project.twoStorey(); p.building.openings.find((o) => o.id === 'd6').hinge = 'left';
  if (!run(p, cat, rules).model.messages.some((x) => x.code === 'rooms.handle' && /d6/.test(x.text))) fail('d6 with its handle in the corner is not said');
  if (run(project.twoStorey(), cat, rules).model.messages.some((x) => x.code === 'rooms.handle')) fail('d6 hinged on the other side still said');
  const q = project.bungalowTorsby(); q.building.openings.find((o) => o.id === 'd8').hinge = 'left';
  if (run(q, cat, rules).model.messages.some((x) => x.code === 'rooms.handle' && /d8/.test(x.text))) fail('the door of a storage room is asked for it');
}]);
