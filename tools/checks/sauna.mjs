// The sauna (room type sauna): its lining, benches and heater by hand, every warning on a plan that breaks it, the
// drawings, the panel and the electricity (generate/house/sauna.js, core/saunaplan.js; rules framing.house.sauna).
import { cat, rules, project, run } from './shared.mjs';
import { ROLE } from '../../app/js/core/roles.js';
import { furnished } from '../../app/js/core/furnishplan.js';
import { heaterFor, saunaPlan } from '../../app/js/core/saunaplan.js';
import { benchAmounts, liningAmounts, ventsFor } from '../../app/js/generate/house/sauna.js';
import { applyField, objectHtml } from '../../app/js/ui/objectpanel.js';
import { permitPlan } from '../../app/js/output/permitplan.js';
import { wallDrawing } from '../../app/js/output/walldrawing.js';

const R = rules.framing.house.sauna, model = (/** @type {any} */ p) => run(p, cat, rules).model;
const has = (/** @type {any} */ m, /** @type {string} */ code, type = '') => m.messages.filter((/** @type {any} */ x) => x.code === code && (!type || x.type === type));
const count = (/** @type {any} */ m, /** @type {RegExp} */ re) => m.items.filter((/** @type {any} */ x) => re.test(x.id)).reduce((/** @type {number} */ a, /** @type {any} */ x) => a + x.count, 0);
const errors = (/** @type {any} */ m) => m.messages.filter((/** @type {any} */ x) => x.type === 'error').map((/** @type {any} */ x) => x.text).join(' | ');
const amount = (/** @type {any} */ m, /** @type {string} */ id) => m.quantities.get(id)?.amount ?? 0;
const warnings = (/** @type {any} */ m) => m.messages.filter((/** @type {any} */ x) => x.type === 'warning' && /^sauna\./.test(x.code)).map((/** @type {any} */ x) => x.code);
const near = (/** @type {number} */ a, /** @type {number} */ b, e = 0.001) => Math.abs(a - b) <= e;

/** The reference house with a sauna of W × D mm (between the wall lines) in the front corner of bedroom 2, its door from the bathroom. */
function withSauna(/** @type {any} */ set = null, W = 2200, D = 2300) {
  const p = project.referenceHouse(), B = p.building, bed = B.rooms.find((r) => r.id === 'r4'), x = 2000 + W, y = -5000 + D;
  bed.poly = [[x, -5000], [6000, -5000], [6000, 0], [2000, 0], [2000, y], [x, y]];
  B.walls.push({ id: 's1', a: [2000, y], b: [x, y], exterior: false }, { id: 's2', a: [x, -5000], b: [x, y], exterior: false });
  B.rooms.push({ id: 'rs', name: 'Sauna', type: 'sauna', poly: [[2000, -5000], [x, -5000], [x, y], [2000, y]], ...(set ? { sauna: set } : {}) });
  B.openings.find((o) => o.id === 'w3').centre = 5100;
  B.openings.push({ id: 'ds', wall: 'i4', kind: 'door', centre: -1700, width: 800, height: 2000, sill: null, header: 'auto', hinge: 'left' });
  return p;
}
const door = (/** @type {any} */ p) => p.building.openings.find((/** @type {any} */ o) => o.id === 'ds');

/** One warning: only `code` comes, with `re` in its text. */
const only = (fail, /** @type {any} */ p, /** @type {string} */ code, /** @type {RegExp} */ re) => {
  const m = model(p), w = warnings(m), hit = has(m, code, 'warning');
  if (!hit.some((/** @type {any} */ x) => re.test(x.text))) fail(`${code} ${re}: not reported (${w.join(', ')})`);
  if (w.some((/** @type {string} */ c) => c !== code)) fail(`${code}: also ${w.join(', ')}`);
  return m;
};

export const checks = [
  ['a sauna beside the bathroom: clean, with its heater, lining, door and vents', (fail) => {
    const m = model(withSauna()), base = model(project.referenceHouse()), s = m.layout.saunas[0];
    if (errors(m)) fail(errors(m)); if (warnings(m).length) fail(warnings(m).join(', '));
    for (const c of ['summary', 'electricity', 'air', 'vapour', 'floor']) if (has(m, `sauna.${c}`, 'info').length !== 1) fail(`sauna.${c}`);
    if (has(m, 'sauna.shower').length) fail('the shower beside it is not seen');
    // by hand: between the finished walls 2104 × 1974 (as the plan draws it), 104 of lining all round: 1896 × 1766 · 2.1 m = 7.03 m³;
    // the glass door 0.8 × 2.0 counts 1.6 · 1.2 = 1.92 m³ more: 8.95 m³ → 8 kW (7–12)
    if (s.lining !== 104 || !near(s.m3, 1.896 * 1.766 * 2.1, 0.01) || !near(s.sized - s.m3, 1.92) || s.heater?.kw !== 8 || !s.heater.placed) fail(JSON.stringify(s));
    if (count(m, /^sauna_heater_80$/) !== 1 || count(m, /^sauna_heater_/) !== 1 || count(m, /^sauna_vent$/) !== 2) fail('heater or vents on the list');
    if (count(m, /^sauna_door_glass:/) !== 1 || count(m, /^door_interior:/) !== count(base, /^door_interior:/)) fail('the door');
    for (const id of ['sauna_panel_15', 'sauna_foil', 'sauna_foil_tape', 'sauna_batten_22x45', 'sauna_stud_45x45', 'sauna_joist_45x95', 'sauna_bench_board_28x90']) if (!(amount(m, id) > 0) || amount(base, id)) fail(`${id}: ${amount(m, id)} m, without a sauna ${amount(base, id)}`);
    if (!m.steps.some((/** @type {any} */ x) => /^Sauna \(bastu\)/.test(x.text ?? x))) fail('no step');
    // the walls of the house keep their build-up: the vapour barrier is not touched
    if (!near(amount(m, 'vapour_barrier'), amount(base, 'vapour_barrier'), 0.5)) fail(`vapour barrier ${amount(m, 'vapour_barrier')}, without a sauna ${amount(base, 'vapour_barrier')}`);
    // the exhaust goes to the bathroom, far from the intake; both between the studs of their wall
    const ex = s.vents.holes.find((/** @type {any} */ v) => v.kind === 'exhaust'), inn = s.vents.holes.find((/** @type {any} */ v) => v.kind === 'intake');
    if (ex?.wall !== 'i4' || !inn || Math.hypot(ex.at[0] - inn.at[0], ex.at[1] - inn.at[1]) < R.vents.apart_mm) fail(JSON.stringify(s.vents));
    for (const v of s.vents.holes) for (const x of m.members.get(v.wall)) if (x.u1 > v.u - v.d / 2 + 5 && x.u0 < v.u + v.d / 2 - 5 && x.z1 > v.z - v.d / 4 && x.z0 < v.z + v.d / 4) fail(`${v.kind} in ${v.wall} through ${x.name ?? x.role}`);
    if (project.referenceHouse().building.rooms.some((r) => r.type === 'sauna') || base.layout.saunas.length) fail('a sauna without a room for it');
  }],
  ['the lining, the benches and the vents by hand', (fail) => {
    const box = (/** @type {number} */ a, /** @type {number} */ b, d = 0) => [[d, d], [a - d, d], [a - d, b - d], [d, b - d]];
    // 2400 × 2000 between the walls, inside 2192 × 1792, 2100 high, a door of 1.6 m²; frame 2100 + 15 + 22 = 2137 high
    const a = liningAmounts(R, { net: box(2400, 2000), inner: box(2400, 2000, 104), H: 2100, open: 1.6, gap: true, foil: true });
    const uprights = (5 + 5 + 5 + 5) * 2.137, around = 8.8, within = 7.968, skin = within * 2.1 - 1.6 + 2.192 * 1.792;   // 2400 / 600 + 1 = 5; 2000 → 4 bays + 1 = 5
    const want = { panel: skin, foil: skin, studs: uprights + 2 * around, battens: uprights + 5 * within + 5 * 1.792, joists: 5 * 2 + 2 * 2.4, woolWalls: around * 2.137 - 1.6, woolCeiling: 4.8, tape: skin / 1.2 + within + 4 * 2.1 };
    for (const [k, v] of Object.entries(want)) if (!near(a[k], v)) fail(`${k}: ${a[k].toFixed(3)}, by hand ${v.toFixed(3)}`);
    const b = liningAmounts(R, { net: box(2400, 2000), inner: box(2400, 2000, 82), H: 2100, open: 1.6, gap: false, foil: false });
    if (b.foil || b.tape || !(b.battens < a.battens - 40)) fail('without foil and gap');
    // the upper bench 600 deep: 6 boards of 90 with 10 between them and one on its edge; frame 2 · 2 + 5 · 0.6 + 4 · 1.0
    const t = benchAmounts(R, { L: 2000, depth: 600 }, 1000); if (!near(t.boards, 14) || !near(t.frame, 11)) fail(JSON.stringify(t));
    if (!near(benchAmounts(R, { L: 2000, depth: 400 }, 500).boards, 10)) fail('lower bench');
    // 7 m³ · 6 / 3.6 = 11.7 l/s at 1 m/s = 11 667 mm² → Ø 125 (12 272); 10 m³ = 16 667 mm² → Ø 160
    const v = ventsFor(R, 7), w = ventsFor(R, 10); if (v.intake !== 125 || v.exhaust !== 160 || w.intake !== 160 || w.exhaust !== 200) fail(JSON.stringify([v, w]));
    for (const [m3, kw] of [[2, 4.5], [5.9, 4.5], [6.1, 6], [8, 6], [8.1, 8], [12.1, 9], [14.1, undefined]]) if (heaterFor(R, m3)?.kw !== kw) fail(`${m3} m³: ${heaterFor(R, m3)?.kw} kW, by hand ${kw}`);
  }],
  ['every warning of the sauna on a plan that breaks it', (fail) => {
    const small = model(withSauna(null, 1450, 1450)); if (!has(small, 'sauna.size', 'warning').length || !has(small, 'sauna.place', 'warning').length) fail(`small: ${warnings(small)}`);
    only(fail, withSauna({ height: 2300 }), 'sauna.height', /over 2200 mm/);
    if (!only(fail, withSauna({ height: 2400 }), 'sauna.height', /at most 2340 mm/).layout.saunas.every((/** @type {any} */ s) => s.height === 2340)) fail('counted too high');
    const low = withSauna({ height: 1850 }); door(low).height = 1800; if (!has(model(low), 'sauna.height', 'warning').some((/** @type {any} */ x) => /at least 1900/.test(x.text))) fail('a sauna of 1850 passes');
    if (!has(model(low), 'sauna.clearance', 'warning').length) fail('the heater under a low ceiling passes');
    const turned = withSauna(); door(turned).opens = 'other'; only(fail, turned, 'sauna.door', /opens into the sauna/);
    const tall = withSauna({ height: 1950 }); if (!has(model(tall), 'sauna.door', 'warning').some((/** @type {any} */ x) => /is 2000 mm high/.test(x.text))) fail('a door through the ceiling passes');
    const none = withSauna(); none.building.openings = none.building.openings.filter((o) => o.id !== 'ds'); only(fail, none, 'sauna.door', /no door/);
    only(fail, withSauna({ heater: 4.5 }), 'sauna.heater', /choose a larger one/);
    only(fail, withSauna({ heater: 7 }), 'sauna.heater', /not in the catalogue/);
    only(fail, withSauna({ heater: 9 }, 1700, 2000), 'sauna.heater', /too large/);
    const big = only(fail, withSauna(null, 3000, 3000), 'sauna.heater', /more than the 14 m³/); if (count(big, /^sauna_heater/)) fail('a heater that is too small is counted');
    only(fail, withSauna({ gap: 'none' }), 'sauna.moisture', /two tight layers/);
    only(fail, withSauna({ gap: 'none', foil: 'none' }), 'sauna.moisture', /cools down/);
    const carpet = withSauna(); carpet.building.rooms.at(-1).finish = { floor: 'parquet' }; only(fail, carpet, 'sauna.floor', /duckboards/);
    // beside a bedroom only: a door from there, no shower, the exhaust into a room without a valve
    const far = withSauna(); const bath = far.building.rooms.find((r) => r.id === 'r3'); bath.type = 'storage'; const m = model(far);
    if (!has(m, 'sauna.shower', 'info').length || !has(m, 'sauna.vent', 'warning').length) fail(`far from the shower: ${warnings(m)}`);
    if (has(model(withSauna({ foil: 'none' })), 'sauna.foil', 'info').length !== 1) fail('no word on the foil');
  }],
  ['the benches and the heater keep clear of each other and of the door', (fail) => {
    for (const [W, D] of [[1700, 2000], [2000, 2000], [2200, 2300], [2600, 2300], [2400, 3000]]) {
      const m = model(withSauna(null, W, D)), f = furnished(m.layout, 0).rooms.find((/** @type {any} */ r) => r.room.id === 'rs'), P = f.pieces, h = P.find((/** @type {any} */ x) => x.kind === 'saunaHeater'), top = P.find((/** @type {any} */ x) => x.kind === 'benchTop');
      if (!h || !top) { fail(`${W} × ${D}: ${P.map((/** @type {any} */ x) => x.kind)}`); continue; }
      const inner = m.layout.saunas[0].inner, X = inner.map((/** @type {number[]} */ q) => q[0]), Y = inner.map((/** @type {number[]} */ q) => q[1]);
      for (const x of P) { if (x.box[0] < Math.min(...X) - 1 || x.box[2] > Math.max(...X) + 1 || x.box[1] < Math.min(...Y) - 1 || x.box[3] > Math.max(...Y) + 1) fail(`${W} × ${D}: ${x.kind} outside the lining`); }
      for (const x of P.filter((/** @type {any} */ y) => y !== h)) { const g = Math.max(x.box[0] - h.box[2], h.box[0] - x.box[2], x.box[1] - h.box[3], h.box[1] - x.box[3]); if (g < R.clearance_mm.side - 1) fail(`${W} × ${D}: ${x.kind} ${g.toFixed(0)} mm from the heater`); }
    }
    // the wall the user chooses
    const at = (/** @type {any} */ set) => { const m = model(withSauna(set)); return saunaPlan({ type: 'sauna', sauna: set }, m.layout.saunas[0] && furnished(m.layout, 0).rooms.find((/** @type {any} */ r) => r.room.id === 'rs').net, { keep: [] }, R); };
    if (at({ benchWall: 'back' }).benches[0].box[3] < -2900) fail('the bench is not on the back wall'); if (at({ benchWall: 'left' }).benches[0].box[0] > 2200) fail('the bench is not on the left wall');
  }],
  ['the sauna in the drawings, the 3D model, the panel and the electricity', (fail) => {
    const p = withSauna(), m = model(p), plan = permitPlan(m, p), wall = wallDrawing('i4', m), other = wallDrawing('i1', m);
    if (!/>BA</.test(plan) || !/sauna-lining/.test(plan) || (plan.match(/class="sauna-vent"/g) ?? []).length !== 2 || /NaN/.test(plan)) fail('floor plan');
    if (!/sauna-wall/.test(wall) || !/sauna-hole/.test(wall) || /NaN/.test(wall) || /sauna-/.test(other)) fail('wall drawing');
    if (/sauna|>BA</.test(permitPlan(model(project.referenceHouse()), project.referenceHouse()))) fail('a sauna in the plan of a house without one');
    const S = m.shapes.filter((/** @type {any} */ x) => [ROLE.saunaPanel, ROLE.saunaBench, ROLE.saunaHeater].includes(x.role)); if (S.length < 8 || S.some((/** @type {any} */ x) => [...x.bottom, ...x.top].flat().some((/** @type {number} */ v) => !Number.isFinite(v)))) fail(`${S.length} shapes`);
    const c = { project: p, rules, headerChoices: ['auto'], open: new Set(), layout: m.layout }, sel = { kind: 'room', id: 'rs' }, html = objectHtml(c, sel), r = p.building.rooms.at(-1);
    for (const k of ['height', 'heater', 'hard', 'door', 'benchWall', 'heaterWall', 'gap', 'foil']) if (!html.includes(`sauna.${k}`)) fail(`no field ${k}`);
    if (!html.includes('8 kW')) fail('the proposed heater is not shown');
    applyField(c, sel, 'sauna.heater', '6'); applyField(c, sel, 'sauna.door', 'wood'); applyField(c, sel, 'sauna.height', 2000);
    if (JSON.stringify(r.sauna) !== '{"heater":6,"door":"wood","height":2000}') fail(JSON.stringify(r.sauna));
    const w = model(p); if (count(w, /^sauna_door_wood:/) !== 1 || count(w, /^sauna_heater_60$/) !== 1) fail('the choices are not bought');
    applyField(c, sel, 'sauna.heater', ''); applyField(c, sel, 'sauna.door', ''); applyField(c, sel, 'sauna.height', null); if (r.sauna) fail(`left in the project: ${JSON.stringify(r.sauna)}`);
    const load = (m.layout.services?.power?.points ?? []).find((/** @type {any} */ x) => x.key === 'sauna:rs'); if (load?.w !== 8000) fail(`the heater is not a consumer: ${JSON.stringify(load)}`);
  }],
];
