// The level joint of a high facade, the closed stair, the thickenings under hold-downs, a wide passage as the beam of
// the floor above and the ceiling batten plan.
import { cat, project, rules, run } from './shared.mjs';

const build = (make, change = (/** @type {any} */ _p) => {}) => { const p = make(); change(p); return run(p, cat, rules).model; };
const errors = (m) => m.messages.filter((x) => x.type === 'error').map((x) => x.text);
const zs = (d) => [...d.bottom, ...d.top].map((v) => v[2]);

export const checks = [
  ['the ridge is closed: ridge tiles or a folded cap along its whole length, on a batten', (fail) => {
    for (const make of ['referenceHouse', 'bungalowTorsby', 'hipHouse', 'twoStorey', 'storeyAndHalf', 'annex']) for (const covering of ['concrete_tiles', 'sheet_metal']) {
      const m = build(project[make], (p) => { p.building.roof.covering = covering; }), tiles = covering === 'concrete_tiles', caps = m.shapes.filter((d) => d.role === 'ridgeCap');
      const reach = caps.reduce((x, d) => x + Math.hypot(...[0, 1, 2].map((k) => d.top[0][k] - d.bottom[0][k])), 0), R = m.layout.roofRects[0], need = Math.hypot(R.ridge[1][0] - R.ridge[0][0], R.ridge[1][1] - R.ridge[0][1]);
      if (reach < need - 1) fail(`${make}, ${covering}: ${Math.round(reach)} mm of caps on a ridge of ${Math.round(need)}`);
      if (tiles !== (m.quantities.has('ridge_batten_45x70') && m.shapes.some((d) => d.role === 'ridgeBatten'))) fail(`${make}, ${covering}: the ridge batten`);
    }
  }],
  ['a facade higher than a board is long gets a level joint with a drip flashing', (fail) => {
    const two = build(project.twoStorey), one = build(project.hipHouse), max = rules.framing.facade.joint.board_max_mm;
    if (!(two.quantities.get('facade_flashing')?.amount > 10)) fail('two storeys: no drip flashing on the list');
    if (one.quantities.get('facade_flashing')) fail('a low house gets a drip flashing');
    const long = two.shapes.filter((d) => d.role === 'coverBatten').map((d) => Math.max(...zs(d)) - Math.min(...zs(d)));
    if (Math.max(...long) > max) fail(`a cover batten of ${Math.round(Math.max(...long))} mm`);
    if (!two.shapes.some((d) => d.role === 'cavityBatten')) fail('no battens behind the cladding of the gables');
  }],
  ['a closed stair: a riser under every tread, no child-safety strips', (fail) => {
    for (const kind of ['site', 'cut']) for (const shape of ['straight', 'quarter']) {
      const m = build(project.twoStorey, (p) => { Object.assign(p.building, { stairs: kind, stairRisers: 'closed' }); p.building.storeys[0].stairs.shape = shape; });
      const n = (role) => m.parts.filter((d) => d.role === role).length;
      if (n('riserBoard') !== m.layout.stairs.treads.length || n('childSafetyStrip')) fail(`${kind}, ${shape}: ${n('riserBoard')} risers for ${m.layout.stairs.treads.length} treads, ${n('childSafetyStrip')} strips`);
      if (m.layout.stairs.strip || !m.layout.stairs.riser) fail(`${kind}, ${shape}: the drawing shows an open stair`);
    }
  }],
  ['every hold-down of an interior wall stands on more than 100 mm of concrete', (fail) => {
    for (const make of [project.referenceHouse, project.bungalowTorsby, project.twoStorey]) {
      const m = build(make), S = m.layout.slab;
      for (const x of m.layout.holdDowns) {
        const A = m.layout.wallAxes[x.wall];
        if (m.layout.exterior[x.wall] || A.o[2] !== 0) continue;
        for (const u of x.at ?? []) {
          const p = [A.o[0] + A.u[0] * u, A.o[1] + A.u[1] * u];
          const pad = S.pads.some((q) => Math.max(Math.abs(q.at[0] - p[0]), Math.abs(q.at[1] - p[1])) < q.size / 2), strip = S.strips.some((s) => s.wall === x.wall);
          const X = m.layout.outline.map((q) => q[0]), Y = m.layout.outline.map((q) => q[1]), edge = Math.min(p[0] - Math.min(...X), Math.max(...X) - p[0], p[1] - Math.min(...Y), Math.max(...Y) - p[1]) < S.edge[0] + 50;
          const onStrip = S.strips.some((s) => { const c = s.a[0] === s.b[0] ? 0 : 1; return Math.abs(p[c] - s.a[c]) < s.width / 2; });
          if (!pad && !strip && !edge && !onStrip) fail(`hold-down of wall ${x.wall} at ${Math.round(u)} mm on the bare slab`);
        }
      }
    }
  }],
  ['a wide passage in a load-bearing wall: the header is the beam, a pad on each side', (fail) => {
    const m = build(project.twoStorey, ({ building: B }) => {
      B.walls = B.walls.filter((x) => x.id !== 'i5'); B.openings = B.openings.filter((o) => !['i1', 'i5'].includes(o.wall)); B.rooms = [];
      B.openings.push({ id: 'big', wall: 'i1', centre: 200, width: 3600, height: 2000, kind: 'door', product: 'passage' });
    });
    const o = m.layout.openings.i1.find((x) => x.id === 'big'), pads = m.layout.slab.pads.filter((x) => /opening big/.test(x.post));
    if (o?.header.kind !== 'glulam') fail(`the header is ${o?.header.kind}`);
    if (pads.length !== 2 || pads.some((x) => !x.ok)) fail(`${pads.length} pads beside the passage`);
    for (const t of errors(m)) fail(t);
  }],
  ['a passage of 4.6 m: a glulam beam wider than the wall, out of the face away from the stairs, its bearing on the studs only as wide as the wall, boxed in', (fail) => {
    const m = build(project.twoStorey, ({ building: B }) => {
      B.walls = B.walls.filter((x) => x.id !== 'i5'); B.openings = B.openings.filter((o) => !['i1', 'i5'].includes(o.wall)); B.rooms = [];
      B.openings.push({ id: 'big', wall: 'i1', centre: 242, width: 4600, height: 2100, kind: 'door', product: 'passage' });
    });
    const o = m.layout.openings.i1.find((x) => x.id === 'big'), H = o?.header;
    if (H?.kind !== 'glulam' || !(H.width > 95) || !H.ok) fail(`the header ${H?.section} ok ${H?.ok}`);
    const bear = H.result.checks.find((c) => c.check.startsWith('bearing on the jack'));
    if (!bear) fail('no bearing check');
    if (!m.messages.some((x) => x.code === 'opening.wideBeam')) fail('the boxing is not said');
    if (!m.parts.some((x) => x.name === 'Header (limträ)' && x.section === H.section && x.element?.startsWith('wall/i1/'))) fail('no beam in the model');
    for (const t of errors(m)) fail(t);
  }],
  ['the framing round a loft hatch: no joist cut, the ladder checked, the trimmer carried', (fail) => {
    for (const make of [project.bungalowTorsby, () => { const q = project.referenceHouse(); q.building.roof.loft = { hatch: [-1000, -700] }; return q; }]) {
      const m = build(make), H = m.layout.loftHatch.hatch, X = H.map((p) => p[0]), Y = H.map((p) => p[1]), x = m.strength.find((s) => s.member === 'Loft hatch framing');
      if (!x?.ok) fail(`the framing of the hatch is not checked or fails (${x?.governs})`);
      for (const d of m.parts.filter((p) => ['Ceiling joist (tie)'].includes(p.name))) { const V = [...d.bottom, ...d.top]; if (Math.max(...V.map((v) => v[0])) > Math.min(...X) + 1 && Math.min(...V.map((v) => v[0])) < Math.max(...X) - 1 && Math.max(...V.map((v) => v[1])) > Math.min(...Y) + 1 && Math.min(...V.map((v) => v[1])) < Math.max(...Y) - 1) fail('a ceiling joist runs through the hatch'); }
      if (!m.fixings.some((f) => /hatch trimmer – the joist/.test(f.label ?? '')) && !(m.items.find((k) => k.id === 'angle_bracket_70')?.count >= 6)) fail('the trimmer hangs on end-grain screws alone');
    }
  }],
  ['the ceiling battens: every flat ceiling, no gap over the spacing, clear of openings', (fail) => {
    for (const make of [project.referenceHouse, project.twoStorey, project.bungalowTorsby]) {
      const m = build(make);
      if (!m.layout.ceilings.length) fail('no ceiling batten plan');
      for (const C of m.layout.ceilings) {
        const k = Math.abs(C.rows[0].q[0] - C.rows[0].p[0]) > 1 ? 1 : 0, at = [...new Set(C.rows.map((r) => Math.round(r.p[k])))].sort((a, b) => a - b);
        for (let i = 1; i < at.length; i++) if (at[i] - at[i - 1] > C.spacing + 1) fail(`${at[i] - at[i - 1]} mm between two ceiling battens`);
        if (C.hole) for (const r of C.rows) { const lo = [0, 1].map((i) => Math.min(r.p[i], r.q[i])), hi = [0, 1].map((i) => Math.max(r.p[i], r.q[i])); if (lo[0] < C.hole[2] - 1 && hi[0] > C.hole[0] + 1 && lo[1] < C.hole[3] - 1 && hi[1] > C.hole[1] + 1) { fail('a ceiling batten crosses the opening'); break; } }
      }
    }
  }],
];
