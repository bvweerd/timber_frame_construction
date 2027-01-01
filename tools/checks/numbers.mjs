// The numbers of a project from a share link or a file of somebody else (core/numbers.js): none keeps the app going for ever.
import { cat, rules, project, run } from './shared.mjs';

const BAD = ['abc', 1e9, -1e9, NaN, {}, []];
/** Every number of `v` in turn replaced by `bad`. @param {any} v @param {any} bad @returns {any} */
const all = (v, bad) => (Array.isArray(v) ? v.map((x) => all(x, bad)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, all(x, bad)])) : typeof v === 'number' ? bad : v);

export const checks = [
  ['a number without an end or a word in its place is brought within limits', (fail) => {
    for (const make of [project.twoStorey, project.gardenShed, project.carport]) for (const bad of BAD) {
      const p = make(), q = project.normalise({ ...p, building: all(p.building, bad), site: all(p.site, bad) });
      const big = JSON.stringify([q.building, q.site]).match(/-?\d{7,}(\.\d+)?|NaN/); if (big) fail(`${make.name}, ${String(bad)}: ${big[0]} is still there`);
      for (const [k, v] of Object.entries({ wallHeight: q.building.wallHeight ?? 1, pitch: q.building.roof.pitch, overhang: q.building.roof.overhang, snowLoad: q.site.snowLoad })) if (!Number.isFinite(v)) fail(`${make.name}, ${String(bad)}: ${k} is ${v}`);
    }
  }],
  ['one impossible number in a file does not hang the calculation', (fail) => {
    const H = project.referenceHouse, S = project.gardenShed, set = (/** @type {any} */ p, /** @type {(p: any) => void} */ f) => { f(p); return project.normalise(p); };
    const cases = /** @type {[string, any][]} */ ([
      ['overhang 120 m', set(H(), (p) => { p.building.roof.overhang = 120000; })], ['overhang "abc"', set(H(), (p) => { p.building.roof.overhang = 'abc'; })],
      ['walls 10 km high', set(H(), (p) => { p.building.wallHeight = 1e7; })], ['snow 1e7', set(H(), (p) => { p.site.snowLoad = 1e7; })],
      ['a wall 1 km away', set(H(), (p) => { p.building.walls[0].b = [1e6, -5000]; })], ['a wall without a point', set(H(), (p) => { delete p.building.walls[0].a; })],
      ['a room without an outline', set(H(), (p) => { delete p.building.rooms[0].poly; })],
      ['a shed of 100 km', set(S(), (p) => { p.building.length = 1e8; })], ['a shed 100 km high', set(S(), (p) => { p.building.wallHeight = 1e8; p.building.roof.overhang = 1e8; })],
    ]);
    for (const [name, p] of cases) { const t = performance.now(), r = run(p, cat, rules); if (performance.now() - t > 20000) fail(`${name}: ${Math.round((performance.now() - t) / 1000)} s`); if (!r.model.messages.length) fail(`${name}: no message`); }
  }],
];
