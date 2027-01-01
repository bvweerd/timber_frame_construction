// The heat pump on the exhaust air: its power by the flow of the house, its electric heater in the energy number
// (generate/house/exhaustpump.js, physics/energy.js), and what the moisture check says it does not look at.
import { cat, rules, project, run } from './shared.mjs';
import * as energy from '../../app/js/physics/energy.js';

const HS = rules.physics.heating.systems.exhaust_air_heat_pump;
const near = (fail, what, got, want, tol) => { if (!(Math.abs(got - want) <= tol)) fail(`${what}: ${got}, by hand ${want}`); };
const at = (make, municipality, heating) => { const p = project[make](); p.site.municipality = municipality; if (heating) p.site.heating = heating; return run(p, cat, rules).model; };

export const checks = [
  ['the output at a flow and the share of the electric heater, by hand', (fail) => {
    // 42 l/s 3.41 kW, 70 l/s 5.35 kW: at 37.8 l/s 0.9 × 3.41; at 56 l/s the middle of both; over 70 not more
    for (const [q, kw] of [[37.8, 3.069], [56, 4.38], [70, 5.35], [90, 5.35]]) near(fail, `kW at ${q} l/s`, energy.outputAtFlow(HS.flow_kw, q), kw, 1e-9);
    // no more heat than the air holds: 20 °C and 50 % (39 kJ/kg) to −15 °C saturated (−13): 52 kJ/kg × 1.2 g/l = 62 W per l/s
    for (const [q, kw] of HS.flow_kw) if ((kw * 1000 * (1 - 1 / 2.42)) / q > 62) fail(`${kw} kW out of ${q} l/s is more than the air holds`);
    // one month at −9 °C, 100 W/K: 3000 W and 200 W of hot water; a pump of 2900 W leaves 300 W for 744 h
    const o = { H: 100, Ti: 21, Te: [-9], days: [31], free: [0], dhw: 200, cap: 2900, spread: 0 }, a = energy.topUp(o);
    near(fail, 'all heat, kWh', a.heat, 3200 * 0.744, 1e-6); near(fail, 'the heater, kWh', a.top, 300 * 0.744, 1e-6);
    // days spread by 5 K round that mean, the pump exactly the mean: σ / √(2π) = 500 / 2.5066 = 199.5 W
    near(fail, 'the heater with a spread, kWh', energy.topUp({ ...o, cap: 3200, spread: 5 }).top, 199.47 * 0.744, 0.05);
    // a pump smaller than the hot water: 100 W, the rest all from the heater
    near(fail, 'a pump under the hot water, kWh', energy.topUp({ ...o, cap: 100 }).top, 3100 * 0.744, 1e-6);
  }],
  ['the reference house: Stockholm as before, Kiruna with its electric heater', (fail) => {
    const S = at('referenceHouse', 'Stockholm').physics, m = at('referenceHouse', 'Kiruna'), K = m.physics;
    // it was about 138 with 2.3 in the north too; an own model by days gives 156 to 168 (3.5 or 2.9 kW)
    if (!(K.EP > 150)) fail(`EP in Kiruna ${K.EP.toFixed(1)}: the electric heater is not in it`);
    if (!K.pump) return fail('the air does not limit the power');
    if (!(K.pump.share > 0.07 && K.pump.share < 0.15)) fail(`Kiruna: share ${K.pump.share.toFixed(3)}`);
    // 108.07 m² × 0.35 = 37.8 l/s → 3.07 kW against 4.1 and 6.0 kW
    near(fail, 'kW', K.pump.kw, (3.41 * 0.35 * K.Atemp) / 42, 1e-9); near(fail, 'EP in Stockholm (seasonal factor 2.3)', S.EP, 85, 0.5);
    near(fail, 'the seasonal factor', K.scop, 1 / ((1 - K.pump.share) / HS.cop + K.pump.share), 1e-9);
    near(fail, 'EP', K.EP, (((K.need.total * K.fgeo + K.dhw) / K.scop + K.fan) * 1.8) / K.Atemp, 1e-6);
    const text = m.messages.find((x) => x.code === 'energy.power')?.text ?? '';
    if (!/does not cover the coldest days.*3\.1 kW.*needs 6\.0 kW.*ground source/.test(text)) fail(`the message: ${text}`);
    const L = at('lHouse', 'Kiruna'), G = at('lHouse', 'Kiruna', 'ground_source_heat_pump'), over = (x) => x.messages.some((y) => y.code === 'energy.ep' && y.type === 'warning');
    if (!over(L) || over(G)) fail(`the L-shaped house in Kiruna: ${L.physics.EP.toFixed(1)}, ground source ${G.physics.EP.toFixed(1)}, limit ${G.physics.limit}`);
    if (G.physics.pump || G.physics.scop !== rules.physics.heating.systems.ground_source_heat_pump.scop) fail('another heat source is limited too');
  }],
  ['the moisture checks name what they do not look at, once each', (fail) => {
    const codes = (make) => project[make] && run(project[make](), cat, rules).model.messages.filter((x) => /^moisture\.(scope|attic|crawl)$/.test(x.code)).map((x) => `${x.type} ${x.code.slice(9)}`).join(', ');
    for (const [make, want] of [['referenceHouse', 'info scope, info attic'], ['crawlHouse', 'info scope, info attic, info crawl'], ['storeyAndHalf', 'info scope'], ['garage', '']]) if (codes(make) !== want) fail(`${make}: ${codes(make)}, expected ${want}`);
  }],
];
