// The sauna (room type sauna): its lining, benches and heater by hand, every warning on a plan that breaks it, the
// drawings, the panel and the electricity (generate/house/sauna.js, core/saunaplan.js; rules framing.house.sauna).
import { cat, rules, project, run } from './shared.mjs';
import { withSauna } from '../lib.mjs';
import { ROLE } from '../../app/js/core/roles.js';
import { furnished } from '../../app/js/core/furnishplan.js';
import { heaterFor, saunaPlan } from '../../app/js/core/saunaplan.js';
import { benchAmounts, liningAmounts } from '../../app/js/generate/house/sauna.js';
import { ventsFor } from '../../app/js/generate/house/saunaair.js';
import { drawingSet } from '../../app/js/output/sheets.js';
import { areaOf } from '../../app/js/core/furnish.js';
import { setLanguage, tm } from '../../app/js/ui/i18n.js';
import fs from 'node:fs';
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

const pieces = (/** @type {any} */ m) => furnished(m.layout, 0).rooms.find((/** @type {any} */ r) => r.room.id === 'rs').pieces;
const door = (/** @type {any} */ p) => p.building.openings.find((/** @type {any} */ o) => o.id === 'ds');

/** One warning: only `code` comes, with `re` in its text, and what follows from the same fault (`also`). */
const only = (fail, /** @type {any} */ p, /** @type {string} */ code, /** @type {RegExp} */ re, also = '') => {
  const m = model(p), w = warnings(m), hit = has(m, code, 'warning');
  if (!hit.some((/** @type {any} */ x) => re.test(x.text))) fail(`${code} ${re}: not reported (${w.join(', ')})`);
  if (w.some((/** @type {string} */ c) => c !== code && c !== also) || (also && !w.includes(also))) fail(`${code}: also ${w.join(', ')}`);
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
    if (!(amount(base, 'vapour_barrier_pe') > 50)) fail('no vapour barrier to compare');
    // the walls of the house keep their build-up: the vapour barrier is not touched
    if (!near(amount(m, 'vapour_barrier_pe'), amount(base, 'vapour_barrier_pe'), 0.5)) fail(`vapour barrier ${amount(m, 'vapour_barrier_pe')}, without a sauna ${amount(base, 'vapour_barrier_pe')}`);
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
    // 5 m³ · 6 / 3.6 = 8.3 l/s at 2 m/s = 4167 mm² → Ø 75 (4418); 7 m³ = 5833 mm² → Ø 100 (7854), the largest of the maker; the exhaust twice
    const v = ventsFor(R, 5), w = ventsFor(R, 7), x = ventsFor(R, 14); if (v.intake !== 75 || v.exhaust !== 150 || w.intake !== 100 || w.exhaust !== 200 || x.intake !== 100) fail(JSON.stringify([v, w, x]));
    for (const [m3, kw] of [[2, 4.5], [5.9, 4.5], [6.1, 6], [8, 6], [8.1, 8], [12.1, 9], [14.1, undefined]]) if (heaterFor(R, m3)?.kw !== kw) fail(`${m3} m³: ${heaterFor(R, m3)?.kw} kW, by hand ${kw}`);
  }],
  ['every warning of the sauna on a plan that breaks it', (fail) => {
    const small = model(withSauna(null, 1450, 1450)); if (!has(small, 'sauna.size', 'warning').length || !has(small, 'sauna.place', 'warning').length) fail(`small: ${warnings(small)}`);
    only(fail, withSauna({ height: 2300 }), 'sauna.height', /over 2200 mm/, 'sauna.moisture');
    if (!only(fail, withSauna({ height: 2400 }), 'sauna.height', /at most 2340 mm/, 'sauna.moisture').layout.saunas.every((/** @type {any} */ s) => s.height === 2340)) fail('counted too high');
    const near1 = withSauna({ height: 1950 }); door(near1).height = 1900; only(fail, near1, 'sauna.clearance', /1170 mm between/);   // 1950 − 80 − 700
    const turned = withSauna(); door(turned).opens = 'other'; only(fail, turned, 'sauna.door', /opens into the sauna/);
    const tall = withSauna({ height: 1950 }); if (!has(model(tall), 'sauna.door', 'warning').some((/** @type {any} */ x) => /is 2000 mm high/.test(x.text))) fail('a door through the ceiling passes');
    const none = withSauna(); none.building.openings = none.building.openings.filter((o) => o.id !== 'ds'); only(fail, none, 'sauna.door', /no door/);
    only(fail, withSauna({ heater: 4.5 }), 'sauna.heater', /choose a larger one/);
    only(fail, withSauna({ heater: 7 }), 'sauna.heater', /not in the catalogue/);
    only(fail, withSauna({ heater: 9 }, 1700, 2000), 'sauna.heater', /too large/);
    const big = only(fail, withSauna(null, 3000, 3000), 'sauna.heater', /more than the 14 m³/, 'sauna.vent'); if (count(big, /^sauna_heater/)) fail('a heater that is too small is counted');
    only(fail, withSauna({ gap: 'none' }), 'sauna.moisture', /two tight layers/);
    only(fail, withSauna({ gap: 'none', foil: 'none' }), 'sauna.moisture', /cools down/);
    const carpet = withSauna(); carpet.building.rooms.at(-1).finish = { floor: 'parquet' }; only(fail, carpet, 'sauna.floor', /duckboards/);
    // beside a bedroom only: a door from there, no shower, the exhaust into a room without a valve
    const far = withSauna(); const bath = far.building.rooms.find((r) => r.id === 'r3'); bath.type = 'storage'; const m = model(far);
    if (!has(m, 'sauna.shower', 'info').length || !has(m, 'sauna.vent', 'warning').length) fail(`far from the shower: ${warnings(m)}`);
    if (has(model(withSauna({ foil: 'none' })), 'sauna.foil', 'info').length !== 1) fail('no word on the foil');
  }],
  ['under the least height of a sauna one message and nothing counted', (fail) => {
    // the storage under the slope of a storey and a half: a knee wall of about 1.2 m; and heights from a shared link
    const knee = project.storeyAndHalf(); knee.building.storeys[0].rooms.find((/** @type {any} */ r) => r.id === 'r26').type = 'sauna';
    for (const [name, p, re] of [['knee', knee, /ceiling that comes down to/], ...[1, 100, 1850, 0, -5].map((h) => [`height ${h}`, withSauna({ height: h }), new RegExp(`you chose is ${h} mm`)])]) {
      const m = model(p), s = m.layout.saunas[0], w = m.messages.filter((/** @type {any} */ x) => /^sauna\./.test(x.code));
      if (w.length !== 1 || w[0].code !== 'sauna.height' || w[0].type !== 'warning' || !re.test(w[0].text)) fail(`${name}: ${w.map((/** @type {any} */ x) => x.text).join(' | ')}`);
      if (!s || s.benches.length || s.heater || count(m, /^sauna_/) || amount(m, 'sauna_panel_15') || amount(m, 'sauna_bench_board_28x90')) fail(`${name}: counted`);
      if (m.shapes.some((/** @type {any} */ x) => /^sauna/.test(x.role)) || (m.layout.services?.power?.points ?? []).some((/** @type {any} */ x) => /^sauna/.test(x.key))) fail(`${name}: drawn or connected`);
      if (/>BA</.test(permitPlan(m, p, (/** @type {string} */ x) => x, { storey: s?.storey ?? 0 }))) fail(`${name}: a heater in the plan`);
    }
  }],
  ['windows: the heater keeps away from them, glass at the benches is named', (fail) => {
    const add = (/** @type {any} */ p, /** @type {number} */ centre, sill = 600) => { p.building.openings.push({ id: 'wx', wall: 'south', kind: 'window', centre, width: 800, height: Math.min(1200, 2000 - sill), sill, header: 'auto' }); return p; };
    const over = (/** @type {any} */ m) => { const h = pieces(m).find((/** @type {any} */ x) => x.kind === 'saunaHeater'), o = m.layout.openings.south.find((/** @type {any} */ x) => x.id === 'wx'); return !!h && h.dir[1] > 0.9 && h.box[0] < o.u1 - 6000 && h.box[2] > o.u0 - 6000; };
    for (const c of [2700, 3000, 3300]) for (const [W, D] of [[2600, 2600], [2200, 2300]]) { const m = model(add(withSauna(null, W, D), c)); if (!m.layout.openings.south.some((/** @type {any} */ x) => x.id === 'wx')) continue; if (!m.layout.saunas[0].heater) fail('no heater'); if (over(m) || has(m, 'sauna.window').length) fail(`${W} × ${D}, window at ${c}: the heater before it`); }
    const own = model(add(withSauna({ heaterWall: 'front', benchWall: 'right' }), 2900)); if (over(own) !== (has(own, 'sauna.window', 'warning').length === 1)) fail('chosen wall: no warning');
    const wide = add(withSauna({ heaterWall: 'front', benchWall: 'back' }), 3000); wide.building.openings.at(-1).width = 1500; const w = model(wide); if (!over(w) || has(w, 'sauna.window', 'warning').length !== 1) fail('the wall the user chose: not kept, or without a warning');
    if (has(model(add(withSauna({ heaterWall: 'front', benchWall: 'back' }), 3000, 1500)), 'sauna.window').length) fail('a window high over the heater');
    if (has(model(add(withSauna({ benchWall: 'front' }), 3300)), 'sauna.glass', 'info').length !== 1 || has(model(withSauna()), 'sauna.glass').length) fail('the glass at the benches');
  }],
  ['the air: over the heater with a fan, low without; the gap open to a dry room', (fail) => {
    const m = model(withSauna()), s = m.layout.saunas[0], of = (/** @type {any} */ q, /** @type {string} */ k) => [...q.vents.holes, ...(q.gapHoles ?? [])].filter((/** @type {any} */ x) => x.kind === k);
    // the heater 80 above the floor and 700 high, 500 over it
    if (of(s, 'intake')[0]?.z !== 1280 || of(s, 'intake')[0].d !== 100 || !/high, because a fan/.test(has(m, 'sauna.air')[0].text)) fail('the intake with a fan');
    const dry = withSauna(); dry.building.rooms.find((r) => r.id === 'r3').type = 'storage'; const g = model(dry); if (of(g.layout.saunas[0], 'intake')[0]?.z !== 200 || !/low, because the air leaves/.test(has(g, 'sauna.air')[0].text)) fail('the intake without a fan');
    // the valve of the bathroom taken out by the user, or set lower than the sauna needs (7.03 m³ · 6 / 3.6 = 11.7 l/s)
    const no = withSauna(); no.building.services = { points: { 'exhaust:r3': { off: true } } }; if (!has(model(no), 'sauna.vent', 'warning').some((/** @type {any} */ x) => /without an exhaust valve/.test(x.text))) fail('a valve that is taken out counts');
    const q = m.layout.services.air.nets.flatMap((/** @type {any} */ n) => n.runs).find((/** @type {any} */ r) => r.id === 'exhaust:r3').q; if (Math.abs(of(s, 'exhaust')[0].q - q) > 0.01) fail('not the flow of the valve');
    const big = withSauna(null, 2600, 2600); big.building.services = { points: { 'exhaust:r3': { q: 10 } } }; if (!has(model(big), 'sauna.vent', 'warning').some((/** @type {any} */ x) => /takes 10 l\/s/.test(x.text))) fail(`a small valve: ${has(model(big), 'sauna.vent').map((/** @type {any} */ x) => x.text)}`);
    // the gap: low and high, bought, drawn, in the step, clear of the timber, never into the bathroom
    const L = of(s, 'gapLow'), H = of(s, 'gapHigh'); if (L.length !== 2 || H.length !== 2 || count(m, /^sauna_gap_grille$/) !== 4) fail(`${L.length} low, ${H.length} high`);
    for (const x of [...L, ...H]) { if (x.wall === 'i4') fail('into the bathroom'); for (const t of m.members.get(x.wall)) if (t.u1 > x.u - 50 && t.u0 < x.u + 50 && t.z1 > x.z - 45 && t.z0 < x.z + 45) fail(`${x.kind} through ${t.name ?? t.role}`); }
    if (H.some((/** @type {any} */ x) => x.z - 50 < 2100 + 15 + 22 + 95)) fail('the high openings below the top of the sauna'); if (!/2 openings at the floor and 2 over/.test(has(m, 'sauna.vapour')[0].text) || !m.steps.some((/** @type {any} */ x) => /openings of that gap/.test(x.text ?? x))) fail('the text on the gap');
    if ((permitPlan(m, withSauna()).match(/class="sauna-gap"/g) ?? []).length !== 4 || !/Air gap of the sauna, high/.test(wallDrawing(L[0].wall, m))) fail('the openings are not drawn');
    // no room over the ceiling of the sauna: said, not claimed
    const tight = model(withSauna({ height: 2320 })); if (!has(tight, 'sauna.moisture', 'warning').some((/** @type {any} */ x) => /is closed/.test(x.text)) || has(tight, 'sauna.vapour').length) fail('a closed gap passes');
    if (model(withSauna({ gap: 'none' })).layout.saunas[0].gapHoles.length) fail('openings without a gap');
  }],
  ['the vents: from a room one can breathe in, the exhaust behind the heater, what is in the way is said', (fail) => {
    const holes = (/** @type {any} */ m) => [...m.layout.saunas[0].vents.holes, ...m.layout.saunas[0].gapHoles], far = (/** @type {number[]} */ p, /** @type {number[]} */ q) => Math.hypot(p[0] - q[0], p[1] - q[1]), warm = (/** @type {any} */ m) => has(m, 'sauna.vent', 'warning').filter((/** @type {any} */ x) => /leaves before it reaches/.test(x.text));
    const type = (/** @type {string} */ id, /** @type {string} */ t) => { const p = withSauna(); p.building.rooms.find((r) => r.id === id).type = t; return model(p); };
    // the bedroom round the sauna as a room no air may come from: nothing goes there, and the closed gap is said
    for (const t of ['garage', 'meter', 'sauna']) { const m = type('r4', t); if (holes(m).some((/** @type {any} */ x) => ['s1', 's2'].includes(x.wall))) fail(`${t}: a hole to it`); if (!has(m, 'sauna.moisture', 'warning').length) fail(`${t}: no word on the gap`); }
    for (const t of ['garage', 'meter']) if (holes(type('r3', t)).some((/** @type {any} */ x) => x.wall === 'i4')) fail(`${t}: a hole to it from the bathroom side`);
    // heater, intake and exhaust chosen together: the intake the nearer one, in every size, and the text has the distances
    for (const [W, D] of [[2200, 2300], [1700, 2000], [1900, 2300], [2000, 2600], [2400, 2200], [2200, 1800], [2600, 2300], [2300, 2700], [1700, 3600]]) {
      const p = withSauna(null, W, D), m = model(p), s = m.layout.saunas[0], at = (/** @type {string} */ k) => s.vents.holes.find((/** @type {any} */ x) => x.kind === k), di = far(at('intake').at, s.heater.at), de = far(at('exhaust').at, s.heater.at), text = has(m, 'sauna.air')[0].text;
      if (de < di) fail(`${W} × ${D}: exhaust ${de}, intake ${di}`);
      const said = [...text.matchAll(/(\d+) mm from the middle/g)].map((x) => Number(x[1])); if (said.length !== 2 || Math.abs(said[0] - di) > 6 || Math.abs(said[1] - de) > 6) fail(`${W} × ${D}: says ${said}, is ${di}, ${de}`);
      // never in the shower; behind furniture only when that piece is named
      const rooms = furnished(m.layout, 0).rooms;
      for (const x of holes(m)) {
        const q = [0, 1].map((i) => x.at[i] - x.dir[i] * 200), f = rooms.find((r) => (r.room.name ?? r.room.id) === x.to)?.pieces.find((/** @type {any} */ y) => y.kind !== 'turn' && q[0] > y.box[0] && q[0] < y.box[2] && q[1] > y.box[1] && q[1] < y.box[3]);
        if (f?.kind === 'shower') fail(`${W} × ${D}: ${x.kind} in the shower`);
        if (f && (x.z < 850 || f.kind === 'wardrobe') && !has(m, 'sauna.behind', 'info').some((/** @type {any} */ y) => y.text.includes(f.name) && y.text.includes(x.to))) fail(`${W} × ${D}: ${x.kind} behind ${f.name}, not said`);
      }
    }
    // the wall of the bathroom keeps the heater, windows take the place of an intake beside it: kept, and said with the distances
    const p = withSauna({ heaterWall: 'left' }), glass = (/** @type {string} */ id, /** @type {string} */ wall, /** @type {number} */ centre, /** @type {number} */ width) => p.building.openings.push({ id, wall, kind: 'window', centre, width, height: 900, sill: 1000, header: 'auto' });
    glass('wi', 'i4', -700, 800); glass('wj', 's1', -300, 1100); const m = model(p), v = m.layout.saunas[0].vents; if (['wi', 'wj'].some((id) => !Object.values(m.layout.openings).flat().some((/** @type {any} */ o) => o.id === id))) fail('the glass has no place');
    if (!(v.de < v.di) || warm(m).length !== 1 || !warm(m)[0].text.includes(`${v.de} mm`) || !warm(m)[0].text.includes(`${v.di} mm`)) fail('an exhaust nearer to the heater than the intake is not said');
    if (has(m, 'sauna.window', 'warning').length !== 1) fail('the heater before a window in an inner wall');
    // through the membrane of the bathroom: in the message and in the step, not without a bathroom
    const base = model(withSauna()), step = (/** @type {any} */ x) => x.steps.some((/** @type {any} */ y) => /seals the membrane round the pipe/.test(y.text ?? y)); if (has(base, 'sauna.membrane', 'info').length !== 1 || !step(base)) fail('the hole in the membrane'); const dry = type('r3', 'storage'); if (has(dry, 'sauna.membrane').length || step(dry)) fail('a membrane that is not there');
    if (has(base, 'sauna.racking', 'info').length !== 1 || !/^Room Sauna: 6 holes.*Ø 200 mm/.test(has(base, 'sauna.racking')[0].text)) fail('holes in the walls that brace the house are not said');
    // on a basement the same sauna; every hole clear of the timber, the noggins of the sheet joints too
    const low = withSauna(); low.building.foundation = /** @type {any} */ ({ kind: 'basement', clear: 2400, groundwater: false }); const under = model(low); if (holes(under).length !== 6 || warnings(under).some((/** @type {string} */ x) => /^sauna/.test(x))) fail('on a basement');
    for (const q of [base, under]) for (const x of holes(q)) for (const t of q.members.get(x.wall)) { const du = Math.max(t.u0 - x.u, 0, x.u - t.u1), dz = Math.max(t.z0 - x.z, 0, x.z - t.z1); if (Math.hypot(du, dz) < x.d / 2 - 30) fail(`${x.kind} cuts ${t.role} of ${x.wall}`); }
    // without heating and valves: to the bathroom, not to the bedroom; only a bedroom there: said
    const cold = withSauna(); cold.heated = false; const c = model(cold); if (!/^Bathroom/.test(holes(c).find((x) => x.kind === 'exhaust').to)) fail('unheated: the moist air goes to the bedroom');
    cold.building.rooms.find((r) => r.id === 'r3').type = 'storage'; const hall = model(cold); if (holes(hall).find((x) => x.kind === 'exhaust').wall !== 'i4') fail('unheated: to the bedroom instead of the storage'); cold.building.rooms.find((r) => r.id === 'r3').type = 'bedroom'; if (!has(model(cold), 'sauna.vent', 'warning').some((/** @type {any} */ x) => /without an exhaust valve/.test(x.text))) fail('unheated: to a bedroom without a word');
    // beside a window the side distance and the inside casing: 80 + 56
    if (R.window.casing_mm !== rules.framing.opening_trim.casing_inside_mm) fail('two widths of the casing');
    const one = saunaPlan({ type: 'sauna', sauna: { heaterWall: 'front', benchWall: 'back' } }, [[0, 0], [2600, 0], [2600, 2600], [0, 2600]], { keep: [], low: [Object.assign([600, -300, 1400, 700], { z0: 600 })] }, R).heater; if (!one || one.window || Math.max(one.box[0] - 1400, 600 - one.box[2]) < 136) fail(`beside the window: ${one?.box}`);
    // as many vents bought as have a place
    const g = project.garage(); g.building.rooms[0].type = 'sauna'; for (const x of [model(g), base]) if (count(x, /^sauna_vent$/) !== x.layout.saunas[0].vents.holes.length) fail(`${count(x, /^sauna_vent$/)} vents counted`);
  }],
  ['the way out in a fire does not count on the sauna', (fail) => {
    // no window to climb out of and one outer door: a window in the sauna does not help, an outer door there is the second way out
    const p = withSauna(), O = p.building.openings = p.building.openings.filter((o) => o.id !== 'd2' && o.id !== 'w3'); for (const o of O) if (o.kind === 'window') Object.assign(o, { height: 400, sill: 1400 });
    O.push({ id: 'wx', wall: 'south', kind: 'window', centre: 3300, width: 1000, height: 1200, sill: 600, header: 'auto' }); const w = model(p); if (errors(w)) fail(errors(w)); if (!has(w, 'windows.escape', 'warning').length || has(w, 'sauna.escape').length) fail('a window of the sauna counts');
    Object.assign(O.at(-1), { kind: 'door', width: 900, height: 2000, sill: null, hinge: 'left' }); const m = model(p); if (errors(m)) fail(errors(m)); if (has(m, 'windows.escape').length || !has(m, 'sauna.escape', 'warning').some((/** @type {any} */ x) => /two ways out/.test(x.text))) fail('the outer door of the sauna counts as the way out');
    // the bedroom behind the sauna
    const b = withSauna(); b.building.openings = b.building.openings.filter((o) => o.id !== 'd4'); b.building.openings.push({ id: 'dz', wall: 's1', kind: 'door', centre: 300, width: 800, height: 2000, sill: null, header: 'auto', hinge: 'left' });
    if (!has(model(b), 'sauna.escape', 'warning').some((/** @type {any} */ x) => /only door from Bedroom 2 /.test(x.text)) || has(model(withSauna()), 'sauna.escape').length) fail('a bedroom one reaches only through the sauna');
  }],
  ['what is said of the floor, the walls and the vapour barrier is true', (fail) => {
    const m = model(withSauna()), wet = has(m, 'wet.summary')[0]?.text ?? ''; if (/Sauna/.test(wet) || !/Bathroom/.test(wet)) fail(`wet.summary: ${wet}`);
    if (!/shower beside it/.test(has(m, 'sauna.floor')[0].text)) fail('the shower beside it');
    const p = withSauna(); p.building.rooms.find((r) => r.id === 'r3').type = 'bedroom'; const d = has(model(p), 'sauna.floor')[0].text; if (/shower beside it/.test(d) || !/no shower/.test(d)) fail(`without a shower: ${d}`);
    for (const set of [null, { gap: 'none' }]) { const g = project.garage(); Object.assign(g.building.rooms[0], { type: 'sauna', ...(set ? { sauna: set } : {}) }); const t = [...has(model(g), 'sauna.vapour'), ...has(model(g), 'sauna.moisture')].map((/** @type {any} */ x) => x.text).join(' '); if (/keeps its own vapour barrier|vapour barrier of the house/.test(t) || (set && !/without a vapour barrier/.test(t))) fail(`garage: ${t}`); }
    // what the messages ask for and nobody counts is said beside the budget
    if (!/guard rail, duckboards and the trim/.test(JSON.stringify(rules.budget))) fail('the guard rail, the duckboards and the trim: neither listed nor said');
    const tiles = withSauna(); tiles.building.rooms.at(-1).finish = { wall: 'tiles' }; only(fail, tiles, 'sauna.wall', /behind the lining/);
    for (const lang of ['nl', 'sv']) { const r = run(withSauna(), cat, rules), book = JSON.parse(fs.readFileSync(new URL(`../../app/i18n/${lang}.json`, import.meta.url), 'utf8')); setLanguage(lang, book); for (const l of r.shopping) for (const n of l.notes ?? [l.note]) if (/sauna|the (intake|air gap)/i.test(n ?? '') && /\b(the|and|of|for)\b/.test(tm(n))) fail(`${lang}: ${tm(n)}`); setLanguage('en', {}); }
  }],
  ['a niche narrower than the lining, a heater that is not counted, two saunas, a heated floor', (fail) => {
    const niche = [[0, 0], [2400, 0], [2400, 2400], [1500, 2400], [1500, 3000], [1350, 3000], [1350, 2400], [0, 2400]], p = saunaPlan({ type: 'sauna' }, niche, { keep: [] }, R);
    // without the niche: 2400 − 2 · 104 square
    if (!p.cut || p.inner.length !== 4 || !near(areaOf(p.inner), 2192 * 2192, 1000)) fail(`niche: ${JSON.stringify(p.inner)}`);
    const wide = niche.map(([x, y]) => [x === 1350 ? 1100 : x, y]), q = saunaPlan({ type: 'sauna' }, wide, { keep: [] }, R); if (q.cut || q.inner.length !== 8) fail('a niche of 400 is cut off');
    const big = withSauna(null, 3000, 3000), m = model(big); if (count(m, /^sauna_heater/) || />BA</.test(permitPlan(m, big).replace(/BA:/g, ''))) fail('a heater drawn that is not counted');
    // a second one in the corner of bedroom 1, built without foil: both counted, both linings on the sheet
    const two = withSauna(), B = two.building, bed = B.rooms.find((r) => r.id === 'r1'); bed.poly = [[-6000, -5000], [-4200, -5000], [-4200, -2700], [-2000, -2700], [-2000, 0], [-6000, 0]];
    B.walls.push({ id: 't1', a: [-4200, -2700], b: [-2000, -2700], exterior: false }, { id: 't2', a: [-4200, -5000], b: [-4200, -2700], exterior: false }); B.openings.find((o) => o.id === 'w1').centre = -5050;
    B.rooms.push({ id: 'ru', name: 'Bastu 2', type: 'sauna', poly: [[-4200, -5000], [-2000, -5000], [-2000, -2700], [-4200, -2700]], sauna: { foil: 'none' } }); B.openings.push({ id: 'dt', wall: 't1', kind: 'door', centre: 0, width: 800, height: 2000, sill: null, header: 'auto', hinge: 'left' });
    const res = run(two, cat, rules), t = res.model; if (errors(t)) fail(errors(t)); if (t.layout.saunas.length !== 2 || count(t, /^sauna_heater_/) !== 2 || count(t, /^sauna_door_glass:/) !== 2) fail('two saunas are not both counted');
    const sheet = drawingSet(res, rules).find((x) => x.id === 'D-02'), text = JSON.stringify(sheet); if (!/in front of the wall: Sauna/.test(text) || !/in front of the wall: Bastu 2/.test(text)) fail('the second lining is not on the sheet');
    // floor heating runs under the sauna as under any room; the clean sauna stays clean
    const warm = withSauna(); warm.building.floorHeating = { ground: true }; const f = model(warm); if (errors(f) || warnings(f).length) fail(`floor heating: ${errors(f)} ${warnings(f)}`);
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
