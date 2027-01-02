// Wind and stability with hand numbers: the twist on the walls across the wind, the plate that brings the wind to the walls,
// mono-pitch wind, uplift per eaves wall, and the garden shed (docs/architecture.md, "The wind force per wall").
import { cat, rules, project, run } from './shared.mjs';
import { anchorCone, holdDown } from '../../app/js/generate/house/stability.js';
import { sheetWidths } from '../../app/js/generate/house/bracing.js';
import { brief } from '../../app/js/analysis/brief.js';
import { fixAll } from '../../app/js/analysis/fixes.js';

const model = (p) => run(p, cat, rules).model;
const row = (m, member, check) => m.strength.filter((s) => member.test(s.member)).flatMap((s) => s.checks).find((c) => check.test(c.check));
const about = (fail, what, value, hand, tol = 0.02) => { if (!(Math.abs(value - hand) <= tol * Math.abs(hand))) fail(`${what}: ${value}, by hand ${hand}`); };
const items = (m, id) => m.items.filter((x) => x.id === id).reduce((a, x) => a + x.count, 0);

/** A garage of 4 × 8 m, the door in the south gable, three wide windows in each long wall: only wall north braces along x. */
function narrowGarage() {
  const p = project.garage(), B = p.building, X = 2000, Y = 4000, wall = (id, a, b) => ({ id, a, b, exterior: true });
  B.walls = [wall('south', [-X, -Y], [X, -Y]), wall('east', [X, -Y], [X, Y]), wall('north', [X, Y], [-X, Y]), wall('west', [-X, Y], [-X, -Y])];
  B.wallHeight = 2500; B.roof.ridge = 'y';
  const w = (id, on, centre) => ({ id, wall: on, kind: 'window', centre, width: 1800, height: 1200, sill: 800, header: 'auto' });
  B.openings = [{ id: 'g1', wall: 'south', kind: 'door', centre: 0, width: 2800, height: 2000, sill: null, header: 'auto', product: 'garage_door' }, ...['east', 'west'].flatMap((s) => [w(`a${s}`, s, -2050), w(`b${s}`, s, 0), w(`c${s}`, s, 2050)])];
  B.rooms = [{ id: 'r1', name: 'Garage', type: 'garage', poly: [[-X, -Y], [X, -Y], [X, Y], [-X, Y]] }];
  return p;
}

export const checks = [
  ['stability: the twist of the building loads the walls across the wind', (fail) => {
    // by hand: 15.24 kN along x on wall north alone, 4 m out of the middle: a couple of 61 kNm over the 4 m between east and west
    const m = model(narrowGarage()), of = (id) => (m.windForces ?? []).find((x) => x.wall === id && x.wind === 'x')?.foot;
    about(fail, 'narrow garage, wall north along the wind (kN)', of('north'), 15.24);
    for (const id of ['east', 'west']) about(fail, `narrow garage, wall ${id} from the twist (kN)`, of(id), 15.24);
    if (!m.messages.some((x) => x.type === 'error' && x.code === 'strength.racking')) fail('narrow garage: walls at more than twice their capacity and no error');
    // without any bracing wall along one direction the house does not stand
    const q = narrowGarage(); q.building.openings.push({ id: 'n1', wall: 'north', kind: 'door', centre: 0, width: 2800, height: 2000, sill: null, header: 'auto', product: 'garage_door' });
    if (!row(model(q), /^Racking, wind along x/, /nothing holds the twist/)) fail('a garage open at both ends: no word about the twist');
  }],
  ['stability: the message names the interior walls that carry wind', (fail) => {
    const m = model(project.referenceHouse());
    if (!m.messages.some((x) => x.code === 'strength.racking' && /interior walls .*i1 \([\d.]+ kN\)/.test(x.text) && /Do not take one away/.test(x.text))) fail('reference house: the bracing interior walls are not named');
    if (m.windForces.some((x) => x.wall === 'i1' && x.foot > 1) !== true) fail('reference house: wall i1 without its share of the wind');
  }],
  ['stability: a building without a ceiling gets wind bracing under its trusses', (fail) => {
    const m = model(project.garage()), n = (role) => [...m.parts, ...m.shapes].filter((x) => x.role === role).length, t = m.steps.map((x) => x.text ?? x).join('\n');
    if (!n('windStrap') || !n('bracingRunner') || !m.quantities.get('wind_strap_40')) fail('garage: no straps or runners, or not on the list');
    const c = row(m, /^Roof bracing against the wind/, /^pull in a strap, \d/);
    // by hand: v = 5.34 · 3.229 / 5.34 / 4.9 … the largest wall force at its top 3.67 kN over 4.9 m, with the twist, over a bay of 3.43 × 2.40 m
    if (!c) fail('garage: the straps are not calculated'); else if (c.value < 0.749 * 4.186 * 0.9 || c.value > 0.749 * 4.186 * 1.1) fail(`garage: ${c.value} kN in a strap, by hand about 0.75 kN/m · 4.19 m = 3.1`);
    if (/vapour barrier under|loose-fill|[Pp]lasterboard on the walls|mineral wool in the walls/.test(t)) fail('garage: the steps speak of insulation or a ceiling it does not have');
    if (!/crosses of perforated steel strap/.test(t)) fail('garage: no step for the wind bracing');
    // a roof it is not calculated for says so
    const h = project.garage(); h.building.roof.shape = 'hip';
    if (!model(h).messages.some((x) => x.type === 'error' && x.code === 'strength.diaphragm')) fail('an unheated hip roof: nothing holds the walls, and no error');
  }],
  ['stability: the ceiling and the floor that share the wind are checked', (fail) => {
    const r = model(project.referenceHouse()), t = model(project.twoStorey());
    if (!row(r, /^Ceiling as a stiff plate/, /plasterboard/)) fail('reference house: the ceiling is not checked as a plate');
    const f = row(t, /^Floor as a stiff plate/, /floor sheet/);
    if (!f) fail('two storeys: the floor is not checked as a plate');
    // plasterboard 0.60 kN, √(0.9 · 0.8) / 1.3 · 0.60 = 0.392 kN every 300 mm, × 0.965 in a batten of C14 (strengthclass.mjs)
    about(fail, 'plasterboard ceiling, one screw per batten (kN/m)', row(r, /^Ceiling/, /plasterboard/)?.limit, 1.26);
  }],
  ['stability: wind and uplift of a mono-pitch roof by its own coefficients', (fail) => {
    const p = project.monoHouse(); p.building.roof.pitch = 8; Object.assign(p.site, { terrain: 'II', windSpeed: 25 });
    const m = model(p);
    // qp 0.653, 12 × 10 m, wall 2.5, high side 1.734 above it; H −0.83, edge strip −1.67 over 0.85 m, mean −0.90:
    // 0.653 · (1.105 · 12 · 2.5 + (0.8 · 0.85 + 0.90) · 12 · 1.734) · 1.365 = 58.9 kN (with −0.7 and 1.105 on everything it was much less)
    about(fail, 'mono-pitch house, wind on the high side (kN)', row(m, /^Racking, wind along y/, /^racking: sheathed/)?.value, 58.9);
    // (0.364 · 5 + 1.98 · 0.5) · 1.2 = 3.37 kN on a bearing at the high side
    about(fail, 'mono-pitch house, uplift on a bearing (kN)', row(m, /^Anchors against roof uplift/, /per bearing|rafter anchor/)?.value, 3.37);
  }],
  ['stability: uplift is held in every eaves wall, in every storey', (fail) => {
    const p = project.garage(); p.building.wallHeight = 2700; p.building.openings[0].width = 4600; Object.assign(p.site, { terrain: 'II', windSpeed: 26 });
    const m = model(p);
    if (!row(m, /^Wind uplift/, /beside opening g1 in wall south/) || !items(m, 'tension_strap')) fail('a wall that is one door: no straps beside the door');
    const q = project.storeyAndHalfAttic(); q.building.roof.covering = 'sheet_metal'; Object.assign(q.site, { terrain: 'III', windSpeed: 26 });
    const a = model(q), c = row(a, /^Wind uplift/, /edge nails|steel strap over a stud/);
    if (!c) fail('attic trusses: the eaves walls of the ground storey are not checked for uplift');
    if (/0 steel straps/.test(a.messages.map((x) => x.text).join())) fail('attic trusses: 0 steel straps that hold');
  }],
  ['stability: the sheet joints with the kmod of both materials, a partition with its own weight', (fail) => {
    // garage, service class 2, OSB at c/c 150 outside: √(0.9 · 0.7) · 0.90 / 1.3 / 0.15 = 3.66 kN/m (with 0.9 alone 4.15) and half
    // of the gypsum wind barrier beside it where there is one, √(0.9 · 0.6) · 0.50 / 1.3 / 0.2 / 2 = 0.71
    const m = model(project.garage()), c = m.windForces.find((x) => x.wall === 'north').capacity;
    const per = 3.66 + 0.5 * 1.41, metres = c / per;
    if (metres > 5.8 || metres < 5) fail(`garage: wall north ${c} kN is ${metres.toFixed(2)} m of ${per.toFixed(2)} kN/m, the wall is 5.8 m long`);
  }],
  ['stability: the garden shed is calculated for wind', (fail) => {
    const m = model(project.gardenShed());
    // qp 0.414, 3.6 m long, 2.323 from the piers to the top plate, 0.528 to the ridge: 0.414 · 3.6 · (1.105 · 2.323 + 0.62 · 0.528) · 1.365 = 5.89 kN;
    // on the gable 0.414 · 2.5 · 1.105 · (2.323 + 0.264) · 1.365 = 4.04 kN
    about(fail, 'shed, wind on its long side (kN)', row(m, /^Racking of the shed, wind along y/, /^racking/)?.value, 5.89);
    about(fail, 'shed, wind on its gable (kN)', row(m, /^Racking of the shed, wind along x/, /^racking/)?.value, 4.04);
    if (!row(m, /^The shed held down/, /overturning/)) fail('shed: overturning is not checked');
    if (!m.shapes.some((x) => x.role === 'windStrap') || !m.quantities.get('wind_strap_40')) fail('shed: no straps in its walls');
    if (!m.steps.some((x) => /Wind bracing, before the cladding/.test(x.text ?? x))) fail('shed: no step for the straps');
  }],
  ['stability: the ends of the studs get the screws or the bracket the wind asks for', (fail) => {
    const make = (/** @type {number} */ v, /** @type {string} */ terrain, /** @type {string} */ bu) => { const p = project.referenceHouse(); Object.assign(p.building, { sheathing: 'none', buildUps: { ...p.building.buildUps, exterior: bu } }); Object.assign(p.site, { windSpeed: v, terrain, snowLoad: 1.5 }); return model(p); };
    // by hand: qp 0.540 · 1.365 · (1.2 + 0.2) · 0.6 · 2.5 / 2 = 0.774 kN; two screws of 0.27 hold 0.55, four 1.09
    const a = make(27, 'III', 'wall_standard_195'), r = row(a, /^Stud ends/, /four screws/), screws = (/** @type {any} */ m) => m.fixings.filter((/** @type {any} */ f) => /^stud end: third and fourth/.test(f.label ?? '')).length;
    about(fail, 'stud end (kN)', r?.value, 0.774); about(fail, 'four screws (kN)', r?.limit, 1.09);
    if (!screws(a) || screws(a) % 2 || !a.steps.some((x) => /four screws ø5/.test(x.text ?? x))) fail(`${screws(a)} extra screws drawn, or no step`);
    if (screws(model(project.referenceHouse()))) fail('extra screws at 24 m/s, where two hold');
    // a stud of 170 has no room for four in a row: a bracket at each end
    const c = make(27, '0', 'wall_standard_170'), n = c.items.find((/** @type {any} */ x) => x.id === 'angle_bracket_70')?.count ?? 0;
    if (!row(c, /^Stud ends/, /angle bracket 70/) || n < 60) fail(`studs of 170 on the open coast: ${n} brackets`);
    for (const m of [a, c]) for (const x of m.messages) if (/^(check|material)\./.test(x.code)) fail(x.text);
  }],
  ['stability: the runners of the wind bracing in an insulated wall, beside an inner wall and in garages', (fail) => {
    const box = (/** @type {any} */ d) => { const V = [...d.bottom, ...d.top]; return [0, 1, 2].map((i) => [Math.min(...V.map((v) => v[i])), Math.max(...V.map((v) => v[i]))]); };
    const look = (/** @type {string} */ name, /** @type {any} */ p) => {
      const m = model(p), all = m.parts.map(box), runs = m.parts.filter((/** @type {any} */ d) => d.name === 'Wind bracing runner');
      if (!runs.length) fail(`${name}: no runner`);
      for (const x of m.messages) if (/^(check|material|generate)\./.test(x.code) && x.type !== 'info') fail(`${name}: ${x.text}`);
      // every end stands against timber: a plate, a batten on it or the next runner
      for (const r of runs.map(box)) {
        const k = r[0][1] - r[0][0] > r[1][1] - r[1][0] ? 0 : 1, c = 1 - k;
        for (const e of [0, 1]) if (!all.some((/** @type {number[][]} */ q) => Math.abs(q[k][1 - e] - r[k][e]) < 1 && q[c][0] < r[c][1] - 5 && q[c][1] > r[c][0] + 5 && q[2][0] < r[2][1] - 5 && q[2][1] > r[2][0] + 5)) fail(`${name}: a runner ends at ${Math.round(r[k][e])} against nothing`);
      }
    };
    for (const k of /** @type {const} */ (['annex', 'referenceHouse', 'monoHouse', 'bungalowTorsby', 'twoStorey'])) { const p = project[k](); p.heated = false; look(`${k}, unheated`, p); }
    for (const [x, y] of [[0.7, 0.7], [1, 1.4], [2, 1.2]]) for (const shape of ['gable', 'mono']) {
      const p = project.garage(); for (const w of p.building.walls) for (const e of ['a', 'b']) w[e] = [w[e][0] * x, w[e][1] * y];
      p.building.openings = []; Object.assign(p.building.roof, { shape, pitch: shape === 'mono' ? 8 : 18 }); look(`garage ${x} × ${y}, ${shape}`, p);
    }
  }],
  ['stability: a raked wall braces by the height where its sheets stand', (fail) => {
    const p = project.storeyAndHalf(); Object.assign(p.site, { windSpeed: 25, terrain: 'II' });
    const m = model(p), of = (/** @type {string} */ id) => m.windForces.find((/** @type {any} */ x) => x.wall === id)?.capacity;
    // by hand, plasterboard on both faces 3.427 kN/m (studs of 95) and 3.306 (of 70): j1 rises from 1.43 m to 3.91, its sheets
    // 911 mm under 2.14 m (911² / 1071 = 774), 1060 under 2.97 (756), 760 under 2.74 (422) and 911 (774), those beside the
    // ridge are under h / 4: 2.727 · 3.427; j6 is 3.67 m high, two sheets of 1200 (1200² / 1833 = 786 each): 1.571 · 3.306
    about(fail, 'wall j1 under the slopes (kN)', of('j1'), 9.35); about(fail, 'wall j6, 3.67 m high (kN)', of('j6'), 5.19);
    // 1531 of those 2727 mm stand from 289 to 2260, 2.97 m high at the ridge side: 5.915 · 0.561 · 2.97 / 1.971 = 5.00 kN, less its own weight 0.43
    about(fail, 'pull at the end of wall j1 (kN)', Math.max(...m.layout.holdDowns.filter((/** @type {any} */ x) => x.wall === 'j1').map((/** @type {any} */ x) => x.T)), 4.57);
    // more wind than the walls of the real height pass on: the plate over the upper storey is over its capacity at 26 m/s
    const q = project.storeyAndHalfPurlins(); Object.assign(q.site, { windSpeed: 26, terrain: 'II' });
    if (!model(q).messages.some((/** @type {any} */ x) => x.type === 'error' && x.code === 'strength.diaphragm')) fail('storeyAndHalfPurlins at 26 m/s: nothing about the ceiling');
  }],
  ['stability: the king studs beside an opening hold the wind on half of it', (fail) => {
    const p = project.twoStorey(); Object.assign(p.site, { windSpeed: 25, terrain: 'II' });
    Object.assign(/** @type {any} */ (p.building.openings.find((/** @type {any} */ o) => o.id === 'd2')), { width: 3000, centre: 2400 });
    // by hand: qp 0.771 · 1.365 · (1.2 + 0.2) = 1.474 kN/m²; on 1500 of the opening, 3 studs of 45 and half the 130 to the next one:
    // 1.474 · 1.70 · 2.5 / 2 = 3.13 kN: more than four screws (1.95), two brackets; w1 takes 1.054 m: 1.94 kN, four screws ø6
    const big = model(p), r = row(big, /^King stud ends, ground/, /opening w1, wind on 1054 mm: four screws ø6/);
    about(fail, 'king stud beside w1 (kN)', r?.value, 1.94); about(fail, 'four screws ø6 (kN)', r?.limit, 1.95);
    if (!big.steps.some((/** @type {any} */ x) => /^(Top of the king studs beside the openings [^:]*d2[^:]*: 2 × an angle bracket|More studs beside the king studs of the openings [^:]*d2)/.test(x.text ?? x))) fail('d2: no two brackets at the top of its king studs and no studs more beside them');
    // every king stud beside an outer door is fixed to the bottom plate that ends there
    const doors = (/** @type {any} */ m, /** @type {any} */ q) => q.building.openings.filter((/** @type {any} */ o) => o.kind === 'door' && q.building.walls.find((/** @type {any} */ w) => w.id === o.wall)?.exterior).length;
    const q = project.referenceHouse(), a = model(q), n = a.fixings.filter((/** @type {any} */ f) => /beside a door – end of the bottom plate/.test(f.label ?? '')).length;
    if (n < 4 * doors(a, q)) fail(`reference house: ${n} screws at the feet beside ${doors(a, q)} outer doors`);
    // on the open coast brackets: on the list, in the steps, and free of everything else
    Object.assign(q.site, { windSpeed: 26, terrain: '0' }); const c = model(q);
    if (!c.items.some((/** @type {any} */ x) => x.id === 'angle_bracket_70' && x.count >= 4) || !c.steps.some((/** @type {any} */ x) => /angle bracket 70 under the top plate/.test(x.text ?? x))) fail('open coast: no brackets at the king studs, or no step');
    // heavy snow puts the king stud of d2 43 mm from a stud of the grid: a jack stud more, and there is room for the brackets
    Object.assign(q.site, { snowLoad: 4.5, windSpeed: 23 }); const e = row(model(q), /^King stud ends/, /beside opening/);
    if (!(e?.u <= 1)) fail(`d2 under heavy snow on the open coast: ${e?.check} ${e?.value} on ${e?.limit} kN`);
    for (const m of [a, c]) for (const x of m.messages) if (/^(check|material|generate)\./.test(x.code) || x.type === 'error') fail(x.text);
  }],
  ['stability: the wind that pushes a wall over also lifts the roof off it', (fail) => {
    const pulls = (/** @type {any} */ p) => model(p).layout.holdDowns ?? [], at = (/** @type {any[]} */ l, /** @type {string} */ w) => l.find((/** @type {any} */ x) => x.wall === w && x.u0 < 1)?.T;
    const p = project.referenceHouse(); Object.assign(p.site, { windSpeed: 26, terrain: 'II' });
    // by hand, panel of 1.22 m: the racking 5.15 kN; the roof over 5.4 m weighs 1.23, the wall 1.25 kN/m: 0.9 · (6.64 + 1.25) = 7.10 kN/m,
    // the suction 1.365 · 0.760 · (0.7 + 0.2) · 5.4 = 5.04: 5.15 − (7.10 − 5.04) · 0.61 = 3.89 kN
    about(fail, 'reference house at 26/II, end of wall south (kN)', at(pulls(p), 'south'), 3.89);
    // the light roof of the garage is lifted whole: wall north pulls instead of pressing
    if (!(at(pulls(project.garage()), 'north') > 1)) fail('garage: no hold-downs in wall north');
  }],
  ['stability: the wind presses on the end studs of a braced panel', (fail) => {
    // by hand, twoStorey, wall i2, 2.195 m: its racking 4.26 · 2.5 / 2.195 = 4.9 kN, the storey above and the weight: 9.5 kN on one stud
    // 45 × 70 C14 of 2410 mm: λ 119, k_c 0.20, N_Rd 7.1 kN (kmod 0.9 · 16 / 1.3 · 3150 mm² · 0.20): a second stud at both ends
    const m = model(project.twoStorey()), more = m.parts.filter((/** @type {any} */ x) => x.name === 'Stud at the end of a braced panel');
    if (more.filter((/** @type {any} */ x) => /wall\/i2\//.test(x.element)).length !== 2) fail(`wall i2: ${more.length} studs added at the ends of the panels`);
    const r = row(m, /^End studs of the braced panels, ground/, /end of a panel/); if (!(r?.u <= 1)) fail(`end studs: ${r?.check} ${r?.value}`);
    if (!m.steps.some((/** @type {any} */ x) => /^Ends of the braced panels/.test(x.text ?? x))) fail('no step for the end studs');
    for (const x of m.messages) if (/^(check|material|generate)\./.test(x.code)) fail(x.text);
    // the calculation itself: 10 kN on a panel of 2 m, 2.5 m high, 3 kN from the storey above: 12.5 + 3
    const h = /** @type {any} */ ({ H: 2500, rules, project: {}, loads: {}, lineLoads: () => ({ G: 0 }) });
    about(fail, 'pressure at the end of a panel (kN)', holdDown(h, [{ wall: { id: 'i', exterior: false }, p: 2000, r: 1 }], 10, () => null, 0, () => 3).C, 15.5);
  }],
  ['stability: two hold-downs at an end are two in the model', (fail) => {
    const m = model(project.twoStorey()), n = (/** @type {any[]} */ l) => l.reduce((t, x) => t + (x.hardware.count ?? 1), 0), all = m.shapes.filter((/** @type {any} */ x) => x.hardware?.id === 'hold_down');
    if (all.length !== n(all) || all.length !== items(m, 'hold_down')) fail(`${all.length} hold-downs drawn, ${items(m, 'hold_down')} on the list`);
    for (const a of all) for (const c of all) if (a !== c) { const mid = (/** @type {any} */ x) => [0, 1, 2].map((k) => x.bottom.reduce((/** @type {number} */ t, /** @type {number[]} */ p) => t + p[k], 0) / x.bottom.length), d = Math.hypot(...mid(a).map((v, k) => v - mid(c)[k])); if (d < 59) fail(`two hold-downs ${Math.round(d)} mm apart`); }
    // by hand: two anchors 60 mm apart from the inside of the studs of 195, the outer one 105 from the edge, 150 deep in C25:
    // 7.7 · √25 · 150^1.5 / 1.5 = 47.1 kN; area (105 + 60 + 225) / 450 = 0.867, edge 0.7 + 0.3 · 105 / 225 = 0.84: 34.3 kN;
    // three: 45 from the edge, (45 + 120 + 225) / 450 · 0.76 = 31.1 kN
    about(fail, 'concrete round two anchors (kN)', row(m, /^Hold-downs of the sheathed panels, ground/, /concrete/)?.limit, 34.3);
    const h = { rules, foundation: {} }, lv = { walls: [{ id: 'w', exterior: true, layers: [{ kind: 'frame', role: 'loadbearing', ref: true, p: 0, q: 195, t: 195, stud: '45x195' }] }] }; Object.assign(lv.walls[0], { ref: lv.walls[0].layers[0] });
    about(fail, 'concrete round three anchors (kN)', anchorCone(h, lv, { wall: 'w', T: 25 }, 3).limit, 31.1);
  }],
  ['stability: the nails of the sheets do not hold the studs against the suction', (fail) => {
    for (const k of Object.keys(project).filter((x) => /House|garage|annex|extension|storey|Storey|lean/.test(x))) {
      const m = model(/** @type {any} */ (project)[k]()); for (const s of m.strength) for (const c of s.checks) if (/^(end|top|foot) of a/.test(c.check) && /sheathing/.test(c.check)) fail(`${k}: ${c.check}`);
    }
    // by hand, the garage: 1.365 · 0.414 · 1.4 · 0.6 · 2.4 / 2 = 0.57 kN; two ø5 hold 0.55, two ø6 120 long into end grain 0.70
    const m = model(project.garage()), r = row(m, /^Stud ends/, /two screws ø6/), on = m.fixings.filter((/** @type {any} */ f) => /^(top plate – stud|stud – bottom plate \(from below\))$/.test(f.label));
    about(fail, 'garage, stud end (kN)', r?.value, 0.57); about(fail, 'two screws ø6 (kN)', r?.limit, 0.7);
    if (!on.length || on.some((/** @type {any} */ f) => f.type !== 'structural_screw_6')) fail('the screws ø6 of the studs are not in the model');
    if (!m.steps.some((/** @type {any} */ x) => /2 screws ø6 instead of two ø5 through each plate/.test(x.text ?? x))) fail('no step for the screws ø6');
  }],
  ['stability: the straps against the uplift of the shed stand in the model', (fail) => {
    const m = model(project.gardenShed()), all = m.shapes.filter((/** @type {any} */ x) => x.hardware?.id === 'tension_strap'), at = all.map((/** @type {any} */ x) => [0, 1].map((k) => x.bottom.reduce((/** @type {number} */ t, /** @type {number[]} */ p) => t + p[k], 0) / x.bottom.length));
    if (!all.length || all.length !== items(m, 'tension_strap')) fail(`${all.length} straps drawn, ${items(m, 'tension_strap')} on the list`);
    for (const s of [-1, 1]) { const u = at.filter((/** @type {number[]} */ p) => p[1] * s > 0).map((/** @type {number[]} */ p) => p[0]).sort((/** @type {number} */ a, /** @type {number} */ c) => a - c); if (u.some((/** @type {number} */ x, /** @type {number} */ i) => i && x - u[i - 1] > 1201)) fail(`straps ${u.map(Math.round).join(', ')}: more than 1200 apart`); }
  }],
  ['stability: the uplift goes on from the rim joist into the wall under it', (fail) => {
    // by hand: a toe screw ø5, 35 in C24 or its head 9.5 through the plate: 70e-6 · 350² · 9.5² = 774 N · 0.9 / 1.3 = 0.54 kN (C24)
    const r = row(model(project.twoStorey()), /^Wind uplift from the roof/, /toe screw of the rim joist/), all = model(project.twoStorey()).strength.filter((/** @type {any} */ s) => /^Wind uplift from/.test(s.member)).flatMap((/** @type {any} */ s) => s.checks);
    if (!r && !all.some((/** @type {any} */ c) => /toe screw of the rim joist/.test(c.check))) fail('no check of the rim joist on the top plate under it');
    else about(fail, 'toe screw of the rim joist (kN)', all.find((/** @type {any} */ c) => /toe screw of the rim joist/.test(c.check))?.limit, 0.54);
  }],
  ['stability: the suction reaches the walls under a tie roof', (fail) => {
    const p = project.garage(); Object.assign(p.site, { windSpeed: 26, terrain: 'II' }); p.building.roof.structure = 'rafter_tie';
    // by hand, wall north, 5.8 m long and 2.4 high with 12.58 kN of wind in it: 12.58 · 2.4 / 5.8 = 5.21 kN; the roof and the joists
    // on it 0.94 kN/m, the wall 2.4 · 0.5 = 1.20: 0.9 · 2.14 = 1.93; suction 1.365 · 0.681 · (0.7 + 0.2) = 0.837 kN/m² on 2.85 m of
    // roof: 2.39 kN/m. Up 0.46 kN/m on half the wall, 2.9 m: 1.33. Together 6.54 kN (without the suction 5.21 − 5.59: nothing)
    about(fail, 'garage with rafters and ties, wall north (kN)', model(p).layout.holdDowns?.find((/** @type {any} */ x) => x.wall === 'north')?.T, 6.54);
    const q = project.bungalowTorsby(); Object.assign(q.site, { windSpeed: 24, terrain: 'II' }); q.building.roof.covering = 'sheet_metal';
    const all = model(q).layout.holdDowns, top = (/** @type {string} */ w) => Math.max(0, ...all.filter((/** @type {any} */ x) => x.wall === w).map((/** @type {any} */ x) => x.T));
    about(fail, 'bungalow under sheet metal, south (kN)', top('south'), 2.03); about(fail, 'west (kN)', top('west'), 7.86);
    // a load that does not say how much roof it is: an error, no silent zero
    const said = /** @type {any[]} */ ([]), h = /** @type {any} */ ({ H: 2500, rules, project: {}, loads: {}, lineLoads: () => ({ G: 1 }), b: { message: (/** @type {any[]} */ ...x) => said.push(x) } });
    holdDown(h, [{ wall: { id: 'n', exterior: true }, p: 2000, r: 1 }], 10, () => null, 1);
    if (said[0]?.[0] !== 'error') fail('a wall load without its width of roof is taken without suction and without a word');
  }],
  ['stability: the fittings at the feet of the studs do not stand in each other', (fail) => {
    const box = (/** @type {any} */ x) => { const V = [...x.bottom, ...x.top]; return [0, 1, 2].map((i) => [Math.min(...V.map((v) => v[i])), Math.max(...V.map((v) => v[i]))]); };
    for (const k of ['garage', 'annex', 'extension', 'leanTo', 'referenceHouse', 'twoStorey', 'bungalowTorsby', 'storeyAndHalf']) for (const site of [{}, { windSpeed: 25, terrain: 'II' }]) {
      const p = /** @type {any} */ (project)[k](); Object.assign(p.site, site);
      const all = model(p).shapes.filter((/** @type {any} */ x) => x.hardware).map((/** @type {any} */ x) => ({ id: x.hardware.id, b: box(x) }));
      for (const a of all.filter((/** @type {any} */ x) => /^(hold_down|expansion_bolt_120)$/.test(x.id))) for (const c of all) if (c !== a) {
        const o = [0, 1, 2].map((i) => Math.min(a.b[i][1], c.b[i][1]) - Math.max(a.b[i][0], c.b[i][0])).sort((x, y) => x - y);
        if (o[0] > 1 && o[2] > 3) fail(`${k} ${site.windSpeed ?? ''}: ${a.id} and ${c.id} overlap ${Math.round(o[1])} × ${Math.round(o[2])} mm at ${a.b.map((/** @type {number[]} */ v) => Math.round(v[0]))}`);
      }
    }
  }],
  ['stability: a wide garage door can be built, and the help says how', async (fail) => {
    const make = (/** @type {number} */ w, /** @type {number} */ z, /** @type {number} */ H, /** @type {number} */ v) => {
      const p = project.garage(); Object.assign(p.site, { windSpeed: v, terrain: 'III' }); p.building.wallHeight = H;
      for (const x of p.building.walls) for (const e of /** @type {const} */ (['a', 'b'])) x[e] = [x[e][0] * 1.25, x[e][1] * 1.2];
      Object.assign(p.building.openings[0], { width: w, height: z }); return p;
    };
    const errors = (/** @type {any} */ p) => model(p).messages.filter((/** @type {any} */ x) => x.type === 'error').map((/** @type {any} */ x) => x.text);
    for (const [w, z, H, v] of [[3200, 2100, 2700, 24], [4000, 2500, 2900, 24]]) { const e = errors(make(w, z, H, v)); if (e.length) fail(`door ${w} × ${z}: ${e[0]}`); }
    // 3000 × 2500 at 25 m/s: 2.11 kN at the foot, beside a hold-down in studs of 95; Solve puts in the studs of 145
    const p = make(3000, 2500, 2900, 25), e = errors(p); if (!e.some((/** @type {string} */ x) => /45 × 145 with OSB/.test(x))) fail(`door 3000 × 2500: ${e[0] ?? 'no error'}`);
    const evaluate = (/** @type {any} */ q) => brief(run(q, cat, rules)), r = await fixAll(p, evaluate(p), rules, evaluate);
    if (r.brief.errors || r.project?.building.buildUps.exterior !== 'wall_unheated_145') fail(`Solve: ${r.steps.map((/** @type {any} */ s) => s.id)}, ${r.brief.errors} errors left, ${r.project?.building.buildUps.exterior}`);
  }],
  ['stability: the extra end studs push the noggins aside, have their place in the work and keep their pins', (fail) => {
    const p = project.twoStorey(); p.building.wallHeight = 2700; Object.assign(p.site, { windSpeed: 25, terrain: 'III' });
    const m = model(p), s = m.strength.filter((/** @type {any} */ x) => /^End studs/.test(x.member)); for (const x of s) if (!x.ok) fail(`${x.member}: ${x.checks[0].check} ${x.checks[0].u}`);
    for (const x of m.messages) if (/^check\./.test(x.code)) fail(x.text);
    const q = project.twoStorey(); q.pins = [{ id: 'a', kind: 'stud.remove', wall: 'i2', layer: 'partition', u: 1345 }];
    const n = model(q), at = (/** @type {RegExp} */ re) => n.steps.findIndex((/** @type {any} */ x) => re.test(x.text ?? x));
    if (!(at(/^Ends of the braced panels, in the walls i2/) > at(/^Interior walls that carry nothing/))) fail('the extra studs of wall i2 are put in before the wall is built');
    if (!n.messages.some((/** @type {any} */ x) => x.code === 'pin.unused' && /because the wind asks for it/.test(x.text))) fail('a pin on an extra end stud: not said why it does nothing');
  }],
  ['stability: sheets at a joint without timber do not brace', (fail) => {
    const p = project.twoStorey(), cap = () => model(p).windForces.find((/** @type {any} */ x) => x.wall === 'south')?.capacity, full = cap();
    p.pins = [{ id: 'a', kind: 'stud.remove', wall: 'south', layer: 'loadbearing', u: 2377.5 }];
    const bare = cap(); if (!(bare < full - 1)) fail(`wall south without the stud of a joint: ${bare} kN, with it ${full}`);
    // by hand: two sheets of 1.2 m with a height of 2.5 (1.2 · 1.2 / 1.25 = 1.152 m each) where the joint at 2400 stands open count nothing
    const wall = { id: 'x', top: null }, h = { H: 2500 };
    about(fail, 'three sheets (m)', sheetWidths(h, wall, 0, 3600, [1200, 2400]) / 1000, 3.456); about(fail, 'the joint at 2400 open (m)', sheetWidths(h, wall, 0, 3600, [1200, 2400], [2400]) / 1000, 1.152);
  }],
];
