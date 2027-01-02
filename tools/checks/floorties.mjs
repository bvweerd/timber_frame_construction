// Screws that hold in the second part, the wind square to the walls, and the pulls of an upper storey with no stud under
// them (toescrews.js, walltops.js, floorties.js). Measured in the model and by hand, not with the code of the app.
import { cat, rules, project, run } from './shared.mjs';
import { bounds, inside } from '../../app/js/core/geometry.js';

/** @typedef {any} Any */
const model = (/** @type {Any} */ p) => run(p, cat, rules).model;
const at = (/** @type {string} */ k, /** @type {number} */ pitch) => { const p = project[k](); p.building.roof.pitch = pitch; return model(p); };
const windy = (/** @type {string} */ k, /** @type {number} */ speed, /** @type {string} */ terrain, mono = false) => { const p = project[k](); Object.assign(p.site, { windSpeed: speed, terrain }); if (mono) p.building.roof.shape = 'mono'; return model(p); };
const count = (/** @type {Any} */ m, /** @type {string} */ id) => m.items.filter((/** @type {Any} */ x) => x.id === id).reduce((/** @type {number} */ a, /** @type {Any} */ x) => a + x.count, 0);
const CHORD = new Set(['trussBottomChord', 'trussTopChord', 'hipJack']);

/** The screws with less than 6 d − 1 mm of their tip in timber past the part they start in: labels with the least. */
function shallow(/** @type {Any} */ m) {
  const parts = [...m.parts, ...m.shapes.filter((/** @type {Any} */ d) => CHORD.has(d.role))].map((d) => ({ d, b: bounds([d]) })), out = new Map();
  for (const f of m.fixings) if (f.kind === 'screw' && !f.existing) {
    const p = (/** @type {number} */ k) => f.pos.map((/** @type {number} */ v, /** @type {number} */ i) => v + f.dir[i] * k), near = parts.filter((x) => [p(0), p(f.L)].every((_, i, l) => [0, 1, 2].every((j) => Math.max(l[0][j], l[1][j]) > x.b.min[j] - 1 && Math.min(l[0][j], l[1][j]) < x.b.max[j] + 1)));
    const on = (/** @type {number} */ k) => near.filter((x) => inside(x.d, p(k), 0.3)).map((x) => x.d), head = on(1);
    let n = 0; for (let k = f.L - 1; k > 0; k--) if (on(k).some((d) => !head.includes(d))) n++;
    if (n < 6 * f.d - 2) out.set(f.label, Math.min(n, out.get(f.label) ?? 999));
  }
  return [...out].map(([l, n]) => `${l} (${n} mm)`);
}

export const checks = [
  ['floor ties: every screw goes at least 6 d into the second part', (/** @type {Any} */ fail) => {
    const list = { ...Object.fromEntries(['storeyAndHalf', 'storeyAndHalfTie', 'setbackHouse', 'bungalowTorsby', 'gardenShed', 'extension', 'twoStorey'].map((k) => [k, model(project[k]())])), 'tie roof at 39°': at('storeyAndHalfTie', 39), 'tie roof at 41°': at('storeyAndHalfTie', 41), 'attic trusses at 36°': at('storeyAndHalfAttic', 36) };
    for (const [k, m] of Object.entries(list)) {
      const s = shallow(m), e = m.messages.filter((/** @type {Any} */ x) => /^Check:/.test(x.text));
      if (s.length) fail(`${k}: ${s.slice(0, 4).join('; ')}`);
      if (e.length) fail(`${k}: ${e[0].text}`);
    }
  }],
  ['floor ties: a roof that is not built says nothing about sheet edges; battens of a raked wall on timber', (/** @type {Any} */ fail) => {
    const low = at('storeyAndHalfTie', 37);
    if (!low.messages.some((/** @type {Any} */ x) => x.type === 'error' && /Collar tie/.test(x.text))) fail('37°: the roof is built, the check tests nothing');
    if (low.messages.some((/** @type {Any} */ x) => /edge of a sheet/.test(x.text))) fail('37°: a sheet edge without timber besides the error about the roof');
    const p = project.storeyAndHalfTie(), by = [[250, 400], [-50, 400], [-200, 200], [0, 250]]; p.building.roof.pitch = 40;
    p.building.storeys[0].openings.filter((/** @type {Any} */ o) => /2$/.test(o.wall)).forEach((/** @type {Any} */ o, /** @type {number} */ i) => { o.centre += by[i][0]; o.width += by[i][1]; });
    const e = model(p).messages.find((/** @type {Any} */ x) => /^Check:|edge of a sheet/.test(x.text)); if (e) fail(`wider gable windows at 40°: ${e.text}`);
  }],
  ['floor ties: the wind square to a wall and along it on its fasteners together', (/** @type {Any} */ fail) => {
    // by hand, south wall of the hip house at 24 m/s, II: 1.365 · 0.627 · 1.1 · 1.25 · 12 = 14.1 kN square to it, 6.1 along: 15.4 kN
    const top = windy('hipHouse', 24, 'II').strength.find((/** @type {Any} */ x) => /^Tops of the exterior walls/.test(x.member)), row = top?.checks.find((/** @type {Any} */ x) => /^wind into the top/.test(x.check));
    if (!row || Math.abs(row.value - 15.4) > 0.3 || row.u > 1) fail(`hip house: ${row?.value} kN on the top of a wall (${row?.u}), by hand 15.4`);
    const foot = windy('twoStorey', 24, 'II').strength.find((/** @type {Any} */ x) => /^Feet of the outer walls on the concrete/.test(x.member))?.checks[0];
    if (!(foot?.u <= 1) || !/square to it/.test(foot?.check ?? '')) fail('two storeys: no check of the anchor bolts for both');
  }],
  ['floor ties: a garage with two truss anchors at a bearing keeps its screws in the top plates', (/** @type {Any} */ fail) => {
    for (const [v, t, mono] of /** @type {[number, string, boolean][]} */ ([[25, 'II', false], [24, 'I', false], [26, 'II', false], [24, 'II', true]])) {
      const e = windy('garage', v, t, mono).messages.find((/** @type {Any} */ x) => x.type === 'error' && !/King stud/.test(x.text)); if (e) fail(`garage ${v} m/s ${t}${mono ? ' mono' : ''}: ${e.text.slice(0, 160)}`);
    }
  }],
  ['floor ties: the toe screws of the rim joist take the uplift and the wind into the wall together', (/** @type {Any} */ fail) => {
    const p = project.twoStorey(); Object.assign(p.site, { windSpeed: 25, terrain: 'II' }); p.building.roof.covering = 'sheet_metal';
    const rows = model(p).strength.flatMap((/** @type {Any} */ x) => x.checks), u = rows.find((/** @type {Any} */ x) => /^uplift on a toe screw of the rim joist/.test(x.check))?.u ?? 0;
    if (u < 0.3 || u > 1) fail(`uplift ${u}: the check tests nothing`);
    // (F / F_R)² + u² <= 1: the wind into the wall (south 23.6, north 21.9 kN, as the app finds it without the uplift) counts as F / √(1 − u²)
    const row = rows.find((/** @type {Any} */ x) => /^wind into the top of wall (south|north).*with the uplift/.test(x.check));
    if (!(row?.u <= 1) || Math.abs(row.value - (/wall south/.test(row.check) ? 23.6 : 21.9) / Math.sqrt(1 - u * u)) > 0.8) fail(`the toe screws are not checked for both: ${row?.check} ${row?.value} of ${row?.limit}`);
  }],
  ['floor ties: without an overhang every screw starts in timber, and a refused rafter foot gets none', (/** @type {Any} */ fail) => {
    for (const [k, o] of /** @type {[string, number][]} */ ([['hipHouse', 0], ['lHouse', 0], ['storeyAndHalfTie', 0], ['storeyAndHalfTie', 100], ['bungalowTorsby', 0]])) {
      const p = project[k](); p.building.roof.overhang = o;
      const e = model(p).messages.find((/** @type {Any} */ x) => /^Check:/.test(x.text)); if (e) fail(`${k}, overhang ${o}: ${e.text}`);
    }
  }],
  ['floor ties: a pull with no stud under it goes into the joists, every part of it in the model and on the list', (/** @type {Any} */ fail) => {
    for (const [k, v] of /** @type {[string, number][]} */ ([['storeyAndHalf', 25], ['twoStorey', 24], ['twoStorey', 26], ['overhangHouse', 0]])) {
      const m = v ? windy(k, v, 'II') : model(project[k]()), L = m.layout, ends = (L.holdDowns ?? []).filter((/** @type {Any} */ x) => L.wallAxes[x.wall]?.o[2] > 100).flatMap((/** @type {Any} */ x) => x.at.map((/** @type {number} */ u, /** @type {number} */ i) => ({ x, u, s: x.straps[i] })));
      const rods = ends.filter((/** @type {Any} */ e) => e.s?.rod), into = ends.filter((/** @type {Any} */ e) => e.s && !e.s.rod && !e.s.wall), lost = ends.filter((/** @type {Any} */ e) => !e.s);
      if (lost.length || m.messages.some((/** @type {Any} */ x) => /no stud of a wall under them/.test(x.text))) fail(`${k} at ${v} m/s: ${lost.length} pulls end in the floor`);
      if (!rods.length || count(m, 'floor_rod') !== rods.length) fail(`${k} at ${v} m/s: ${count(m, 'floor_rod')} rods on the list for ${rods.length}`);
      // each rod goes through a block and has a hold-down over it; each strap lies on a block or a piece of joist
      const tie = m.parts.filter((/** @type {Any} */ d) => d.element?.startsWith('pull/')).map((/** @type {Any} */ d) => bounds([d])), mid = (/** @type {Any} */ d) => { const b = bounds([d]); return b.min.map((a, i) => (a + b.max[i]) / 2); };
      for (const d of m.shapes.filter((/** @type {Any} */ x) => x.hardware?.id === 'floor_rod')) { const b = bounds([d]), c = mid(d); if (!tie.some((/** @type {Any} */ t) => [0, 1].every((i) => c[i] > t.min[i] + 6 && c[i] < t.max[i] - 6) && b.min[2] < t.min[2] - 12 && b.max[2] > t.max[2] + 60)) fail(`${k}: a rod beside its block`); }
      if (tie.length < rods.length + into.length) fail(`${k}: ${tie.length} blocks for ${rods.length + into.length} pulls`);
      // by hand: on a joist over L the pull P at a lifts the near end by P (L − a) / L; never more than the pull itself
      const row = m.strength.find((/** @type {Any} */ x) => /^Pull of the sheathed panels/.test(x.member)), T = Math.max(...ends.map((/** @type {Any} */ e) => e.x.T));
      if (!row?.ok || !['angle brackets at the end', 'bending of a joist', 'at the support of a joist'].every((t) => row.checks.some((/** @type {Any} */ c) => c.check.includes(t)))) fail(`${k}: the ties into the floor are not checked`);
      else if (row.checks.find((/** @type {Any} */ c) => /support of a joist/.test(c.check)).value > 2 * T) fail(`${k}: more at a support than the pulls`);
    }
  }],
  ['floor ties: the brackets and straps of the floor stand in no timber and in no other fitting', (/** @type {Any} */ fail) => {
    const FLOOR = /^(angle_bracket_70(_screwed)?|floor_strap|floor_rod|truss_anchor|nail_plate_300|tension_strap|joist_hanger)/;
    for (const k of Object.keys(project).filter((x) => /storey|Storey|overhang|setback/.test(x))) for (const site of [{}, { windSpeed: 24, terrain: 'II' }]) {
      const p = project[k](); Object.assign(p.site, site);
      const m = model(p), z = Math.max(0, ...Object.values(m.layout.wallAxes).map((/** @type {Any} */ a) => a.o[2])), low = (/** @type {Any} */ b) => b.min[2] < z && b.max[2] > z - 260;
      const all = m.shapes.filter((/** @type {Any} */ d) => FLOOR.test(d.hardware?.id)).map((/** @type {Any} */ d) => ({ d, id: d.hardware.id, b: bounds([d]) })).filter((/** @type {Any} */ x) => low(x.b)), timber = m.parts.map((/** @type {Any} */ d) => ({ d, b: bounds([d]) })).filter((/** @type {Any} */ x) => low(x.b));
      const over = (/** @type {Any} */ a, /** @type {Any} */ c) => [0, 1, 2].map((i) => Math.min(a.b.max[i], c.b.max[i]) - Math.max(a.b.min[i], c.b.min[i])), said = new Set();
      for (const a of all.filter((/** @type {Any} */ x) => /^angle_bracket_70/.test(x.id) && !timber.some((/** @type {Any} */ c) => /^Stair/.test(c.d.name) && Math.min(...over(x, c)) > -1))) {      // the stairs have their own
        const t = timber.find((/** @type {Any} */ c) => Math.min(...over(a, c)) > 2.5); if (t) said.add(`a bracket stands in ${t.d.name} at ${a.b.min.map(Math.round)}`);
        // plates on one face, whatever lies on top; the two legs of a bracket meet in its corner
        for (const c of all) if (c !== a) { const o = over(a, c).sort((x, y) => x - y); if (o[0] > 0.5 && o[1] > 4 && o[2] > 4) said.add(`a bracket and ${c.id} on each other, ${Math.round(o[1])} × ${Math.round(o[2])} mm, at ${a.b.min.map(Math.round)}`); }
      }
      for (const x of [...said].slice(0, 3)) fail(`${k} ${site.windSpeed ?? ''}: ${x} (${said.size} in all)`);
    }
  }],
  ['floor ties: each joist that lifts has a strap over a stud under it, and the wall holds it', (/** @type {Any} */ fail) => {
    for (const [k, v] of /** @type {[string, number][]} */ ([['overhangHouse', 0], ['twoStorey', 24]])) {
      const m = v ? windy(k, v, 'II') : model(project[k]()), row = m.strength.find((/** @type {Any} */ x) => /^Pull of the joists of the floor at the walls/.test(x.member));
      if (!row?.ok || !row.checks.some((/** @type {Any} */ c) => /^steel strap from the top plate/.test(c.check)) || !row.checks.some((/** @type {Any} */ c) => /the weight of 1200 mm/.test(c.check))) { fail(`${k}: the pull ends at the top plate`); continue; }
      // the brackets on a top plate (one leg flat on it), not those at the back ends of the cantilever over wall i1 (their uplift has its own check): a strap within 1400 along the wall, or the screws into a header
      const z = Math.max(...Object.values(m.layout.wallAxes).map((/** @type {Any} */ a) => a.o[2])), straps = m.shapes.filter((/** @type {Any} */ d) => d.hardware?.id === 'tension_strap').map((/** @type {Any} */ d) => bounds([d]));
      const feet = m.shapes.filter((/** @type {Any} */ d) => d.hardware?.id === 'angle_bracket_70_screwed').map((/** @type {Any} */ d) => bounds([d])).filter((/** @type {Any} */ b) => b.max[2] - b.min[2] < 5 && b.max[2] < z - 200 && !(k === 'overhangHouse' && b.min[1] > -60 && b.max[1] < 60));
      if (!feet.length || !straps.length) fail(`${k}: ${feet.length} brackets on a plate, ${straps.length} straps`);
      for (const b of feet) if (!straps.some((/** @type {Any} */ s) => Math.hypot(s.min[0] - b.min[0], s.min[1] - b.min[1]) < 1900)) fail(`${k}: no strap near the bracket at ${b.min.map(Math.round)}`);
    }
  }],
  ['floor ties: an upper window moved 300 mm asks for more brackets, not for an engineer', (/** @type {Any} */ fail) => {
    for (const o of project.twoStorey().building.storeys.at(-1).openings) for (const d of [-300, 300]) {
      const p = project.twoStorey(); Object.assign(p.site, { windSpeed: 24, terrain: 'II' }); p.building.storeys.at(-1).openings.find((/** @type {Any} */ x) => x.id === o.id).centre += d;
      const e = model(p).messages.find((/** @type {Any} */ x) => x.type === 'error' && !/^Opening|overlap/.test(x.text)); if (e) fail(`${o.id} ${d}: ${e.text.slice(0, 200)}`);
    }
  }],
  ['floor ties: a tail joist is held by its header, not by a batten', (/** @type {Any} */ fail) => {
    // the review found 4.43 kN and five brackets at the top plate for a pull that gives about 1.6
    const r = windy('overhangHouse', 25, 'II').strength.filter((/** @type {Any} */ x) => /^Pull of the sheathed panels/.test(x.member)).flatMap((/** @type {Any} */ x) => x.checks).find((/** @type {Any} */ c) => /support of a joist/.test(c.check));
    if (!r || / [5-9] angle brackets/.test(r.check)) fail(`${r?.check}: ${r?.value} kN`);
  }],
  ['floor ties: the bottom plate under a strap is checked between its bolts, with a bolt close by where it bends too much', (/** @type {Any} */ fail) => {
    for (const k of ['twoStorey', 'setbackHouse']) {
      const m = windy(k, 24, 'II'), row = m.strength.find((/** @type {Any} */ x) => /^Bottom plates under the joists that lift/.test(x.member));
      if (!row?.ok || !row.checks.some((/** @type {Any} */ c) => /^bottom plate pulled up between its/.test(c.check))) fail(`${k}: the bottom plate under the straps is not checked`);
      if (k !== 'twoStorey') continue;
      // 3.27 kN with bolts at 380 and 436: 20.7 N/mm² against 16.6
      const us = m.layout.wallJoints?.i1?.foot?.u ?? m.shapes.filter((/** @type {Any} */ d) => d.hardware?.id === 'expansion_bolt_120' && Math.abs(bounds([d]).min[1]) < 60).map((/** @type {Any} */ d) => { const b = bounds([d]), A = m.layout.wallAxes.i1; return Math.abs((b.min[0] + b.max[0]) / 2 - A.o[0]); });
      const a = Math.min(...us.filter((/** @type {number} */ u) => u <= 3225).map((/** @type {number} */ u) => 3225 - u)), c = Math.min(...us.filter((/** @type {number} */ u) => u > 3225).map((/** @type {number} */ u) => u - 3225));
      if (!((3.27 * a * c * 1000) / (a + c) / ((95 * 45 ** 2) / 6) < 16.62)) fail(`${k}: bolts of wall i1 at ${a} and ${c} mm from the strap`);
    }
  }],
  ['floor ties: no two screws in one place where the plate goes down to a header', (/** @type {Any} */ fail) => {
    const p = project.twoStorey(); Object.assign(p.site, { windSpeed: 23, terrain: 'II' }); p.building.storeys.at(-1).openings.find((/** @type {Any} */ x) => x.id === 'w17').centre -= 200;
    for (const [k, m] of /** @type {[string, Any][]} */ ([['overhangHouse', windy('overhangHouse', 26, 'II')], ['twoStorey', model(p)]])) {
      const mine = m.fixings.filter((/** @type {Any} */ f) => /^top plate – header \(/.test(f.label));
      if (!mine.length) fail(`${k}: no screws into a header`);
      for (const f of mine) { const g = m.fixings.find((/** @type {Any} */ x) => x !== f && Math.hypot(...f.pos.map((/** @type {number} */ v, /** @type {number} */ i) => v - x.pos[i])) < 20); if (g) { fail(`${k}: a screw at ${f.pos.map(Math.round)} on "${g.label}"`); break; } }
    }
  }],
  ['floor ties: a strap over a stud does not lie on the strap past the floor', (/** @type {Any} */ fail) => {
    for (const k of ['twoStorey', 'overhangHouse', 'setbackHouse']) {
      const m = windy(k, 24, 'II'), of = (/** @type {string} */ id) => m.shapes.filter((/** @type {Any} */ d) => d.hardware?.id === id).map((/** @type {Any} */ d) => bounds([d])), past = of('floor_strap');
      for (const a of of('tension_strap')) if (past.some((/** @type {Any} */ c) => [0, 1, 2].every((i) => Math.min(a.max[i], c.max[i]) - Math.max(a.min[i], c.min[i]) > 0.5))) fail(`${k}: at ${a.min.map(Math.round)}`);
    }
  }],
  ['overhang: every joist and trimmer that lifts is held at its back end, by a bracket or a screw from below', (/** @type {Any} */ fail) => {
    const m = model(project.overhangHouse()), on = m.parts.filter((/** @type {Any} */ d) => /^(Floor|Trimmer) joist/.test(d.name)).map((/** @type {Any} */ d) => bounds([d])).filter((/** @type {Any} */ b) => b.min[1] < -3700 && Math.abs(b.max[1]) < 2);
    const brackets = m.shapes.filter((/** @type {Any} */ d) => d.hardware?.id === 'angle_bracket_70_screwed').map((/** @type {Any} */ d) => bounds([d])).filter((/** @type {Any} */ b) => b.min[1] > -60 && b.max[1] < 2), up = m.fixings.filter((/** @type {Any} */ f) => /back end of a cantilevered joist/.test(f.label));
    const held = (/** @type {Any} */ b) => brackets.some((/** @type {Any} */ c) => c.max[0] - c.min[0] < 5 && (Math.abs(c.max[0] - b.min[0]) < 1 || Math.abs(c.min[0] - b.max[0]) < 1)) || up.some((/** @type {Any} */ f) => f.pos[0] > b.min[0] && f.pos[0] < b.max[0] && f.pos[1] > -60);
    if (on.length < 30) fail(`only ${on.length} joists`);
    for (const b of on) if (!held(b) && !on.some((/** @type {Any} */ c) => c !== b && (Math.abs(c.max[0] - b.min[0]) < 1 || Math.abs(c.min[0] - b.max[0]) < 1) && held(c))) fail(`nothing holds the joist at ${Math.round(b.min[0])}`);
  }],
];
