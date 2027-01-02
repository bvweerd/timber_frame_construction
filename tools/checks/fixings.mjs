// Everything on the shopping list is fixed: each material and item of the catalogue has its fasteners or a reason why it
// needs none (rules/framing.yaml, fixings), and the connections that are calculated show up with their result.
import { addWall } from '../../app/js/core/planedit.js';
import { cat, rules, project, run, setbackDormerHouse } from './shared.mjs';
import { stockLengths, trimOf } from '../../app/js/generate/house/openingtrim.js';
import { entryOf, frameScrews } from '../../app/js/generate/fixings.js';
import { underlay } from '../../app/js/generate/common.js';
import { bounds, inside } from '../../app/js/core/geometry.js';

const F = rules.framing.fixings, model = (/** @type {any} */ p) => run(p, cat, rules).model;
const count = (/** @type {any} */ m, /** @type {string} */ id) => m.items.filter((/** @type {any} */ x) => x.id === id).reduce((/** @type {number} */ a, /** @type {any} */ x) => a + x.count, 0);

export const checks = [
  ['every material and item of the catalogue has its fasteners, or a reason for none', (fail) => {
    for (const id of Object.keys(cat.materials.materials)) { const e = entryOf(F.materials, id); if (!e || (!e.none && !(cat.item(e.item) && (e.per > 0 || e.per_support > 0)))) fail(`material ${id}: no fasteners and no reason`); }
    for (const id of Object.keys(cat.fasteners.items)) if (!F.items.fasteners.includes(id)) { const e = entryOf(F.items, id); if (!e || (!e.none && !(cat.item(e.item) && e.per > 0))) fail(`item ${id}: no fasteners and no reason`); }
    for (const id of F.items.fasteners) if (!cat.item(id)) fail(`${id} is not in the catalogue`);
  }],
  ['nails, screws and staples of boards, battens, sheets, windows and doors on the list', (fail) => {
    const m = model(project.referenceHouse());
    for (const id of ['wire_nail_75', 'panel_nail', 'gypsum_screw', 'staple', 'tile_screw', 'frame_screw', 'roofing_nails', 'expansion_bolt_120']) if (!count(m, id)) fail(`reference house: no ${id}`);
    const q = m.quantities.get('cladding_board_22x120').amount, n = count(m, 'panel_nail') + count(m, 'panel_nail_70');
    if (n < 53 * q || n > 53 * q * 1.3) fail(`reference house: ${n} cladding nails for ${q.toFixed(0)} m²`);
    // by hand: 1180 high, 880 between the outer screws → 3 a side; 580 → 2 a side; 2080 → 4 a side and 4 in the head of 2380
    for (const [w, h, x] of [[1180, 1180, 6], [580, 580, 4], [2380, 2080, 12]]) if (frameScrews(F.units, w, h) !== x) fail(`${w} × ${h}: ${frameScrews(F.units, w, h)} frame screws, by hand ${x}`);
    // the anchor through a 45 plate has at least 50 in the concrete
    if (count(m, 'expansion_bolt')) fail('reference house: a short expansion anchor in a bottom plate');
    if (count(model(project.gardenShed()), 'frame_screw') < 4) fail('garden shed: no frame screws');
  }],
  ['round windows and doors: casings, flashings, the joint and the inside', (fail) => {
    // by hand, a window 1200 × 1200: joint 4.8 m; casings outside 2.4 + 2 · 1.39; flashing over 1.39 + 0.08, under 1.28; inside 3.6
    const w = trimOf(rules.framing.opening_trim, { kind: 'window' }, 1200, 1200, true), want = { joint_wool: 4.8, casing_outside: 5.18, head_flashing: 1.47, sill_flashing: 1.28, lining_board: 3.6, casing_inside: 3.712, window_board: 1.3 };
    const door = trimOf(rules.framing.opening_trim, { kind: 'door' }, 1000, 2100, true);
    if (Math.abs(door.door_sill_flashing - 1.08) > 0.001 || Math.abs(door.door_sill_strip - 1.3) > 0.001) fail(`a door 1000: threshold flashing ${door.door_sill_flashing} m, strip ${door.door_sill_strip} m, by hand 1.08 and 1.30`);
    if (trimOf(rules.framing.opening_trim, { product: 'garage_door' }, 2500, 2100, false).door_sill_strip) fail('a garage door with a sill');
    for (const [k, v] of Object.entries(want)) if (Math.abs(w[k] - v) > 0.001) fail(`${k}: ${w[k]} m, by hand ${v}`);
    const m = model(project.referenceHouse()), cold = model(project.garage());
    for (const id of Object.keys(want)) if (!(m.quantities.get(id)?.amount > 0)) fail(`reference house: no ${id} on the list`);
    if (cold.quantities.get('window_board')) fail('garage: window boards in an unheated building');
  }],
  ['walls that join are held by at least two screws', (fail) => {
    for (const k of ['twoStorey', 'storeyAndHalf', 'storeyAndHalfPurlins', 'storeyAndHalfTie', 'annex']) {
      /** @type {Record<string, number>} */ const n = {};
      for (const f of model(project[k]()).fixings) if (/wall \S+ – wall/.test(f.label)) n[f.label] = (n[f.label] ?? 0) + 1;
      for (const [l, x] of Object.entries(n)) if (x < 2) fail(`${k}: ${l} with ${x} screw`);
    }
  }],
  ['hangers, sills and wind uplift are calculated', (fail) => {
    const by = (/** @type {any} */ m, /** @type {RegExp} */ re) => m.strength.filter((/** @type {any} */ x) => re.test(x.member));
    for (const k of ['twoStorey', 'storeyAndHalfTie']) { const m = model(project[k]()), r = by(m, /^Joist hangers/)[0]; if (!r?.ok) fail(`${k}: the joist hangers are not checked, or fail`); }
    const c = model(project.crawlHouse()), sill = by(c, /^Racking/).flatMap((/** @type {any} */ x) => x.checks).filter((/** @type {any} */ x) => /sill anchors/.test(x.check));
    if (sill.length !== 2 || sill.some((/** @type {any} */ x) => x.u > 1)) fail('crawl space: the sill anchors are not checked in both directions, or fail');
    if (!c.fixings.some((/** @type {any} */ x) => /^bottom plate – (joist|noggin)/.test(x.label))) fail('crawl space: no screws in the bottom plates of the interior walls');
    // a light roof on a windy site: the uplift goes all the way down, also through the posts of a ridge beam
    const p = project.storeyAndHalf(); p.building.roof.covering = 'sheet_metal'; Object.assign(p.site, { windSpeed: 26, terrain: 'I' });
    const u = by(model(p), /^Wind uplift/)[0];
    if (!u || !u.checks.some((/** @type {any} */ x) => /brackets of a post/.test(x.check) && x.value > 0)) fail('light roof, much wind: no uplift on the posts of the ridge beam');
  }],
  ...['wall_double_crossed', 'wall_passive_360', 'wall_passive_460'].map((bu) => [`gables under a sloping ceiling with ${bu}: the service studs run up to the ceiling`, (/** @type {any} */ fail) => {
    // they stopped at the height of the knee wall: beside a window above it nothing to screw its head to
    for (const k of ['storeyAndHalfAttic', 'storeyAndHalfTie']) {
      const p = project[k](); p.building.buildUps.exterior = bu;
      const m = model(project.normalise(p));
      for (const x of m.messages) if (x.code.startsWith('check.')) fail(`${k}: ${x.text}`);
      const top = (/** @type {string} */ role) => Math.max(...m.parts.filter((/** @type {any} */ d) => d.element?.startsWith(`wall/east2/${role}/`)).map((/** @type {any} */ d) => bounds([d]).max[2]));
      // the load-bearing layer ends in its top plate against the same ceiling; flat cuts at a vertex may stay a little under it
      const a = top('service'), b = top('loadbearing');
      if (!(a > b - 100 && a < b + 1)) fail(`${k}: the service studs of the gable end ${Math.round(b - a)} mm under the frame`);
    }
  }]),
  ['the bottom plate over a crawl space is screwed into the rim joist, also at an inner corner', (fail) => {
    for (const k of ['lHouse', 'lGableHouse']) {
      const p = project[k](); p.building.foundation.kind = 'crawl';
      const m = model(project.normalise(p)), rims = m.parts.filter((/** @type {any} */ d) => d.name === 'Rim joist'), screws = m.fixings.filter((/** @type {any} */ f) => f.label === 'bottom plate – rim joist (through the floor)');
      for (const x of m.messages) if (x.code.startsWith('check.')) fail(`${k}: ${x.text}`);
      if (!screws.length) fail(`${k}: no screws into the rim joist`);
      for (const f of screws) if (!rims.some((/** @type {any} */ d) => inside(d, [f.pos[0], f.pos[1], f.pos[2] - f.L + 2], 0.6))) fail(`${k}: the screw at ${f.pos.map(Math.round)} misses the rim joist`);
    }
  }],
  ['thick exterior walls: joining walls, floor joists and a set-back dormer are fixed in timber', (fail) => {
    for (const [name, make] of /** @type {[string, () => any][]} */ ([['setbackHouse', project.setbackHouse], ['setbackDormerHouse', setbackDormerHouse]])) for (const bu of ['wall_double_crossed', 'wall_passive_460']) {
      const p = make(); p.building.buildUps.exterior = bu;
      const m = model(project.normalise(p));
      for (const x of m.messages) if (x.code.startsWith('check.')) fail(`${name}, ${bu}: ${x.text}`);
      if (name !== 'setbackHouse') continue;
      // every joist lies on the frame of the exterior wall or on the plate of wall i0 beside it, and no two are further apart than the spacing
      const box = (/** @type {any} */ d) => bounds([d]), plate = m.parts.filter((/** @type {any} */ d) => /^wall\/(i0\/partition|west\/loadbearing|east\/loadbearing)\/topPlate/.test(d.element ?? '')).map(box);
      const js = m.parts.filter((/** @type {any} */ d) => /^storey\/joist\/-?\d+\/[01]\//.test(d.element ?? '')).map(box).filter((/** @type {any} */ j) => Math.min(Math.abs(j.min[1] + 3500), Math.abs(j.max[1] + 3500)) < 1);
      for (const j of js) if (!plate.some((/** @type {any} */ t) => t.min[1] < -3490 && t.max[1] > -3510 && Math.min(t.max[0], j.max[0]) - Math.max(t.min[0], j.min[0]) > 20)) fail(`${bu}: the joist at ${Math.round(j.min[0])} has no plate under it at wall i0`);
      const xs = [...new Set(js.map((/** @type {any} */ j) => Math.round(j.min[0])))].sort((x, y) => x - y).filter((x) => x < -2500), gap = Math.max(...xs.slice(1).map((x, i) => x - xs[i]));
      if (!js.length || gap > 401) fail(`${bu}: ${js.length} joists, ${gap} mm apart`);
    }
  }],
  ['a floor on a beam on posts is generated beside a thick exterior wall too', (fail) => {
    for (const bu of ['wall_standard_195', 'wall_passive_460']) {
      const p = project.twoStorey(), B = p.building, xs = B.walls.filter((/** @type {any} */ w) => w.exterior).flatMap((/** @type {any} */ w) => [w.a, w.b]);
      const lo = [0, 1].map((k) => Math.min(...xs.map((/** @type {number[]} */ q) => q[k]))), hi = [0, 1].map((k) => Math.max(...xs.map((/** @type {number[]} */ q) => q[k])));
      B.buildUps.exterior = bu;
      for (const c of [0, 1]) {
        const q = structuredClone(p), at = Math.round((lo[c] + hi[c]) / 2) + 400;
        addWall(q.building, c ? [lo[0], at] : [at, lo[1]], c ? [hi[0], at] : [at, hi[1]], { exterior: false }).beam = true;
        for (const x of model(project.normalise(q)).messages) if (x.code === 'generate.exception') fail(`${bu}, beam ${c ? 'along x' : 'along y'}: ${x.text}`);
      }
    }
  }],
  ['what the details draw is on the list: window boards in one piece, flashings, meshes, underlay in strips', (fail) => {
    // by hand: 1.7 alone, 1.3 alone, 0.7 + 1.3 in one length of 2 m → 3 lengths; 2.5 m has a joint: 2 + 0.5
    for (const [p, n] of /** @type {[number[], number][]} */ ([[[1.3, 0.7, 1.7, 1.3], 3], [[2.5], 2], [[1, 1], 1], [[], 0]])) if (stockLengths(p, 2) !== n) fail(`${p} m from lengths of 2 m: ${stockLengths(p, 2)}, by hand ${n}`);
    const m = model(project.referenceHouse()), g = model(project.garage()), got = (/** @type {any} */ x, /** @type {string} */ id) => x.quantities.get(id)?.amount ?? 0;
    // by hand, the reference house: 8 windows, two of the smallest boards in one length → 7 lengths of 2 m
    if (got(m, 'window_board') !== 14) fail(`reference house: ${got(m, 'window_board')} m of window board, by hand 7 × 2 m`);
    // underlay by hand, the reference house: a slope of 6.18 m, up to the ridge 11 strips, 200 over it 12, of 12.6 m + 2 × 50 = 292 m → 20 rolls
    const U = underlay(rules.framing.underlay, [{ m2: 6.175 * 12.6, up: 6175 }, { m2: 6.175 * 12.6, up: 6175, to: true }]);
    if (U.rolls !== 20 || Math.abs(U.metres - 292.1) > 0.1) fail(`underlay: ${U.metres.toFixed(1)} m, ${U.rolls} rolls, by hand 292.1 m and 20`);
    for (const [k, x, n] of /** @type {[string, any, number][]} */ ([['referenceHouse', m, 20], ['garage', g, 6]])) if (count(x, 'roof_underlay') !== n) fail(`${k}: ${count(x, 'roof_underlay')} rolls of underlay, by hand ${n}`);
    // verges by hand: four of 6.18 m, and four of 3.0 m of the garage
    if (Math.abs(got(m, 'verge_flashing') - 24.7) > 0.2 || Math.abs(got(g, 'verge_flashing') - 12) > 0.2) fail(`verge flashing: ${got(m, 'verge_flashing')} and ${got(g, 'verge_flashing')} m, by hand 24.7 and 12.0`);
    if (got(model(project.carport()), 'eaves_vent')) fail('carport: a strip over a wall it does not have');
    if (!got(g, 'eaves_vent')) fail('garage: open eaves without a strip against birds');
    for (const [k, make] of Object.entries(project)) if (/^(referenceHouse|garage|lGableHouse|leanTo|annex|hipHouse|twoStorey)$/.test(k)) {
      const x = model(make());
      if (x.shapes.some((/** @type {any} */ s) => s.role === 'cavityBatten') && !got(x, 'cladding_mesh')) fail(`${k}: a cavity behind the cladding without insect mesh`);
    }
    // the garden shed: what its last step paints and puts round the units is on the list
    const shed = model(project.gardenShed());
    for (const id of ['casing_outside', 'head_flashing', 'sill_flashing', 'facade_paint', 'trim_paint']) if (!got(shed, id)) fail(`garden shed: no ${id}`);
    if (!got(m, 'door_sill_flashing') || !got(m, 'door_sill_strip')) fail('reference house: nothing under the sills of the doors');
  }],
  ['the floor beside a thick exterior wall: joists on a plate, all their plies too, clear of the collar ties; what does not fit is said', (fail) => {
    const lefts = (/** @type {any} */ m) => [...new Set(m.parts.filter((/** @type {any} */ d) => /^storey\/joist\//.test(d.element ?? '')).map((/** @type {any} */ d) => Math.round(bounds([d]).min[0])))].sort((x, y) => x - y);
    // wall_passive_460: the frame up to 5505 from the middle, the plate of the inner wall from 5215 – by hand no joist between
    const off = (/** @type {number[]} */ xs) => xs.filter((x) => Math.abs(x + 22.5) > 5215 + 7 && Math.abs(x + 22.5) < 5505);
    for (const c of [-4880, -4860, -4840, -4820, 4820, 4840, 4860]) {
      const p = project.storeyAndHalfTie(); p.building.buildUps.exterior = 'wall_passive_460';
      p.building.storeys[0].dormers = [{ id: 'rw', type: 'roofWindow', wall: 'south2', centre: c }];
      const m = model(project.normalise(p)), xs = lefts(m);
      for (const x of m.messages) if (x.code.startsWith('check.')) fail(`roof window at ${c}: ${x.text}`);
      if (off(xs).length) fail(`roof window at ${c}: joists at ${off(xs)} on no plate`);
    }
    for (const D of [450, 600]) {
      const p = project.overhangHouse(), U = p.building.storeys[0], f = (/** @type {number[]} */ q) => (q[1] === -3900 ? [q[0], -3600 - D] : q);
      p.building.buildUps.exterior = 'wall_passive_460';
      for (const w of U.walls) { w.a = f(w.a); w.b = f(w.b); }
      for (const r of U.rooms) r.poly = r.poly.map(f);
      U.openings = U.openings.filter((/** @type {any} */ o) => !/^j|east2|west2/.test(o.wall));
      const m = model(project.normalise(p)), xs = lefts(m);
      if (!m.messages.some((/** @type {any} */ x) => /doubled – two plies/.test(x.text))) fail(`overhang ${D}: the joists are not doubled, the case tests nothing`);
      if (off(xs).length) fail(`overhang ${D}: plies at ${off(xs)} on no plate`);
    }
    // c/c 300 and a strip of 289 (OSB 11): 334 from joist to joist, said with what they carry
    const p = project.overhangHouse(); p.building.buildUps.exterior = 'wall_passive_460';
    if (!model(project.normalise(p)).messages.some((/** @type {any} */ x) => /two joists lie 334 mm apart instead of c\/c 300/.test(x.text))) fail('overhang house: joists 334 apart at c/c 300 and not a word about it');
  }],
  ['thin and thick inner walls: one packing under a narrow header, a knee wall clear of the rafters', (fail) => {
    for (const [name, bu] of [['setbackHouse', 'interior_70'], ['storeyAndHalfTie', 'interior_120']]) {
      const p = project[name](); p.building.buildUps.interior = bu;
      for (const S of [p.building, ...p.building.storeys]) for (const w of S.walls) if (!w.exterior) delete w.buildUp;
      for (const x of model(project.normalise(p)).messages) if (x.code.startsWith('check.')) fail(`${name}, ${bu}: ${x.text}`);
    }
  }],
  ['a share of insulation just over the limit inside the vapour barrier does not read as the limit', (fail) => {
    // the crossed double wall: 16.28 %, so a limit just under it also rounds to 16
    const p = project.referenceHouse(); p.building.buildUps.exterior = 'wall_double_crossed';
    const share = model(project.normalise(structuredClone(p))).physics.buildUps.find((/** @type {any} */ x) => x.element === 'wall').warm, R = structuredClone(rules);
    if (Math.round(share * 100) > share * 100) fail(`the share ${share} rounds up: the case tests nothing`);
    R.physics.moisture.warm_third = share - 0.0004;
    const x = run(project.normalise(p), cat, R).model.messages.find((/** @type {any} */ y) => /of the thermal resistance lies on the warm side/.test(y.text)), pct = Number(/ ([\d.]+) % of the thermal/.exec(x?.text ?? '')?.[1]);
    if (!(pct > (share - 0.0004) * 100)) fail(`${share} over ${share - 0.0004} reads ${pct} %`);
  }],
];
