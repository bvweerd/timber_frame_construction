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
        ['an entrance door of 900 mm (0.79 m free)', 'rooms.entranceWidth', (p, B) => { for (const o of B.openings) if (o.kind === 'door' && B.walls.find((w) => w.id === o.wall)?.exterior !== false) o.width = Math.min(o.width, 900); }],
        // the leg of the L hall to bedroom 2 narrowed to 0.95 m between the wall lines (the bathroom grows into it)
        ['an L hall with a leg of 0.85 m', 'rooms.hallWidth', (p, B) => { const i5 = B.walls.find((w) => w.id === 'i5'); i5.a = [0, -950]; i5.b = [2000, -950]; B.walls.find((w) => w.id === 'i3').b = [0, -950]; B.rooms.find((r) => r.id === 'r2').poly = [[-2000, -5000], [0, -5000], [0, -950], [2000, -950], [2000, 0], [-2000, 0]]; B.rooms.find((r) => r.id === 'r3').poly = [[0, -5000], [2000, -5000], [2000, -950], [0, -950]]; for (const o of B.openings.filter((x) => x.wall === 'i5')) o.width = Math.min(o.width, 800); }],
        ['an 8M door into a bedroom', 'rooms.doorWidth', (p, B) => { B.openings.find((o) => o.id === 'd4').width = 800; }],
        ['no bathroom on the entrance storey', 'rooms.bathroomEntrance', (p, B) => { B.rooms.find((r) => r.id === 'r3').type = 'laundry'; }],
        ['a bathroom of 1.5 m', 'rooms.bathroomSize', (p, B) => { const i4 = B.walls.find((w) => w.id === 'i4'); i4.a = [1500, -5000]; i4.b = [1500, 0]; B.rooms.find((r) => r.id === 'r3').poly = [[0, -5000], [1500, -5000], [1500, 0], [0, 0]]; B.rooms.find((r) => r.id === 'r4').poly = [[1500, -5000], [6000, -5000], [6000, 0], [1500, 0]]; }],
        ['two bedrooms 2.0 m wide (no help space at a bed)', 'rooms.helpBed', (p, B) => {
          // each bedroom gives 2 m to a storage room beside it: 1.9 m inside the walls, under the 2.0 m of the bed (2.6 m
          // takes it, across the room, with 2.7 m along it); the windows move into the bedrooms
          for (const o of B.openings) if (o.id === 'w1' || o.id === 'w3') o.centre = Math.sign(o.centre) * 3000;
          for (const [x, r] of [[-4000, 'r1'], [4000, 'r4']]) { B.walls.push({ id: `j${r}`, a: [x, -5000], b: [x, 0], exterior: false }); const room = B.rooms.find((q) => q.id === r); room.poly = room.poly.map(([px, py]) => [Math.abs(px) === 6000 ? x : px, py]); B.rooms.push({ id: `s${r}`, name: `Storage ${r}`, type: 'storage', poly: [[x, -5000], [Math.sign(x) * 6000, -5000], [Math.sign(x) * 6000, 0], [x, 0]] }); }
        }],
        ['a hall 0.65 m wide (no room for a wheelchair in front of its doors)', 'rooms.doorFront', (p, B) => { narrowHall(p, B); const i2 = B.walls.find((w) => w.id === 'i2'); i2.a = [-650, -5000]; i2.b = [-650, 0]; B.rooms.find((r) => r.id === 'r1').poly = [[-6000, -5000], [-650, -5000], [-650, 0], [-6000, 0]]; B.rooms.find((r) => r.id === 'r2').poly = [[-650, -5000], [0, -5000], [0, 0], [-650, 0]]; for (const o of B.openings) if (o.id === 'd1' || o.id === 'd3') Object.assign(o, { centre: -325, width: 600 }); }],
      ];
      for (const [name, code, f] of access) if (!ref(f).includes(code)) fail(`rooms: ${name} is not reported (${code})`);
      if (ref(narrowHall).includes('rooms.turning')) fail('rooms: a hall under 1.2 m gets both rooms.hallWidth and rooms.turning');
      const p8 = project.twoStorey(); p8.building.storeys[0].openings.find((o) => o.id === 'd15').width = 800;
      if (run(p8, cat, rules).model.messages.some((m) => m.code === 'rooms.doorWidth' && /upper storey/.test(m.text))) fail('rooms: an 8M door on the upper storey is reported (only the entrance storey needs the free passage, BFS 2024:12 2 kap. 12 §)');
      if (!run(project.annex(), cat, rules).model.messages.some((m) => m.code === 'rooms.helpBedFoot') || ref((p, B) => { B.rooms.find((r) => r.id === 'r1').type = 'office'; B.rooms.find((r) => r.id === 'r4').type = 'office'; }).some((c) => /helpBed/.test(c))) fail('rooms: the annex (a bed with help on both sides, not at its foot) is not said as an info (rooms.helpBedFoot), or a home without a bedroom on the entrance storey is');
      if (ref((p, B) => { p.settings.holidayHome = true; const i2 = B.walls.find((w) => w.id === 'i2'); i2.a = [-650, -5000]; i2.b = [-650, 0]; B.rooms.find((r) => r.id === 'r1').poly = [[-6000, -5000], [-650, -5000], [-650, 0], [-6000, 0]]; B.rooms.find((r) => r.id === 'r2').poly = [[-650, -5000], [0, -5000], [0, 0], [-650, 0]]; }).includes('rooms.doorFront')) fail('rooms: a holiday home is asked for room in front of its doors');
      if (ref((p, B) => { p.heated = false; B.rooms.find((r) => r.id === 'r3').type = 'laundry'; }).includes('rooms.bathroomEntrance')) fail('rooms: an unheated building is asked for an accessible bathroom');
      // a WC room of the accessible size in place of the bathroom: an info that it must take a shower, not the warning
      const wc = (() => { const p = project.referenceHouse(); p.building.rooms.find((r) => r.id === 'r3').type = 'wc'; return run(p, cat, rules).model.messages.filter((m) => m.code === 'rooms.bathroomEntrance'); })();
      if (wc.length !== 1 || wc[0].type !== 'info' || !/take a shower/.test(wc[0].text)) fail(`rooms: a WC of the accessible size: ${wc.map((m) => `${m.type} ${m.text}`)}`);
      if (ref((p, B) => { p.settings.holidayHome = true; B.rooms.find((r) => r.id === 'r3').type = 'laundry'; }).includes('rooms.bathroomEntrance')) fail('rooms: a holiday home is asked for an accessible bathroom');
      if (codes((p) => { p.building.rooms.find((r) => r.type === 'bathroom').type = 'laundry'; }).filter((c) => c === 'rooms.bathroomEntrance').length !== 1) fail('rooms: a two-storey home with its only bathroom upstairs is not reported once (rooms.bathroomEntrance)');
      // every bedroom upstairs: the office downstairs takes the bed place (an info); without a room for it, a warning
      const up = run(project.twoStorey(), cat, rules).model.messages.filter((m) => m.code === 'rooms.helpBed');
      if (up.length !== 1 || up[0].type !== 'info') fail(`rooms: the two-storey house (bedrooms upstairs) does not name the bed place downstairs: ${up.map((m) => m.type).join(', ')}`);
      const none = run((() => { const q = project.twoStorey(); for (const r of q.building.rooms) if (['office', 'living', 'dining'].includes(r.type)) r.type = 'storage'; return q; })(), cat, rules).model.messages;
      if (!none.some((m) => m.code === 'rooms.helpBed' && m.type === 'warning')) fail('rooms: no room for a bed place on the entrance storey (bedrooms upstairs) is not reported');
      for (const t of ['referenceHouse', 'annex', 'crawlHouse', 'twoStorey', 'storeyAndHalf', 'storeyAndHalfPurlins', 'storeyAndHalfTie', 'bungalowTorsby']) {
        // d4 of the reference house (and the crawl house on its plan) sits at the end of the 1.35 m corridor: no 0.5 m
        // beside its handle on either hinge (rooms.handle, an info after practice); the plan is kept as it is
        // the annex (30 m²) takes a bed with help on both long sides in its bedroom of 3.25 × 2.75 m, not the 600 mm at
        // the foot as well (practice, an info): the shower room beside it keeps its 1.7 × 1.9 m; the plan is kept
        // with every bedroom upstairs an info names the room of the entrance storey that takes the bed place (12 §)
        const keep = (x) => (x.code === 'rooms.helpBedFoot' && t === 'annex') || (x.code === 'rooms.helpBed' && x.type === 'info') || x.code === 'rooms.handle' && ['referenceHouse', 'crawlHouse'].includes(t) && /^[^:]*: d4 \(Hall\) –/.test(x.text.replace(/^Doors with less than \d+ mm of free floor beside the handle side, on the side they open towards/, ''));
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

checks.push(['a house entered upstairs (suterräng): the upper storey is the entrance storey of the access checks', (fail) => {
  const p = project.twoStorey(), B = p.building, ext = new Set(B.walls.filter((w) => w.exterior !== false).map((w) => w.id));
  for (const o of B.openings.filter((x) => x.kind === 'door' && ext.has(x.wall))) Object.assign(o, { kind: 'window', height: 1200, sill: 900 });
  Object.assign(B.storeys[0].openings.find((o) => o.id === 'w17'), { kind: 'door', width: 1000, height: 2100, sill: null });
  const m = run(p, cat, rules).model, said = m.messages.filter((x) => /^rooms\./.test(x.code));
  if (!said.some((x) => x.code === 'rooms.entranceStorey')) fail('the upper storey is not taken as the entrance storey');
  if (!said.some((x) => x.code === 'rooms.handle' && /upper storey/.test(x.text))) fail('the doors of the upper storey are not checked as those of the entrance storey');
  if (run(project.twoStorey(), cat, rules).model.messages.some((x) => x.code === 'rooms.entranceStorey')) fail('the ordinary two-storey house: the upper storey taken as the entrance storey');
}]);

checks.push(['the room in front of a door: the wheelchair clear of the leaf on the side it opens to', (fail) => {
  // the Torsby laundry and bathroom doors hung on the other side: the chair would stand where the leaf swings
  const p = project.bungalowTorsby(); for (const o of p.building.openings.filter((x) => x.id === 'd3' || x.id === 'd4')) o.hinge = 'left';
  const m = run(p, cat, rules).model.messages.find((x) => x.code === 'rooms.doorFront');
  if (!m || !/d3/.test(m.text) || !/d4/.test(m.text)) fail(`hinged on the other side, the leaves of d3 and d4 sweep the place of the chair: ${m?.text ?? 'nothing said'}`);
}]);
