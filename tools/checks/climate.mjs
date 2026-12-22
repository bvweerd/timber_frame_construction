// The reference house on the snow and wind of every municipality (rules/climate.yaml; each pair of values once) and
// every terrain category: no error (in the open landscape and at the coast with OSB on the studs). Where the site asks more than the defaults give, a check may say so, never silently.
import { cat, rules, project, run } from './shared.mjs';

const M = rules.climate.municipalities, pairs = [...new Map(M.map((m) => [`${m.sk}|${m.vb}`, m])).values()];
const house = (m, site = {}, osb = false) => { const p = project.referenceHouse(); if (osb) p.building.sheathing = 'osb'; Object.assign(p.site, { municipality: m.name, snowLoad: m.sk, windSpeed: m.vb, ...site }); return run(p, cat, rules).model; };

export const checks = [
  ...['0', 'II', 'III', 'IV'].map((terrain) => [`every municipality, terrain ${terrain}`, (fail) => {
    for (const m of pairs) for (const x of house(m, { terrain }, ['0', 'II'].includes(terrain)).messages) if (x.type !== 'info') fail(`reference house in ${m.name} (sk ${m.sk}, vb ${m.vb}), terrain ${terrain}: [${x.type}] ${x.text}`);
  }]),
  ['the climate table is complete and ordered', (fail) => {
    if (M.length !== 290 || new Set(M.map((m) => m.name)).size !== 290) fail(`${M.length} municipalities, expected 290 different ones`);
    for (const m of M) {
      const ok = m.sk_zones[0] <= m.sk_town && m.sk_town <= m.sk && m.sk <= m.sk_zones[1] && m.vb_zones[0] <= m.vb_town && m.vb_town <= m.vb && m.vb <= m.vb_zones[1];
      if (!ok || !(m.sk >= 1 && m.sk <= 5.5 && m.vb >= 20 && m.vb <= 27 && m.fgeo >= 0.8 && m.fgeo <= 1.9)) fail(`climate of ${m.name}: ${JSON.stringify(m)}`);
    }
  }],
  ['a project with a value of the old maps gets a warning', (fail) => {
    const g = M.find((m) => m.name === 'Göteborg'), warn = (x) => x.messages.some((y) => y.code === 'site.climate' && y.type === 'warning');
    if (!warn(house(g, { windSpeed: 25 }))) fail('Göteborg with vb 25 m/s (EKS) gives no warning');
    if (warn(house(g))) fail('Göteborg with its own values gives a warning');
    if (!warn(house({ ...g, name: 'Visby', vb: 27 }, { snowLoad: 1 }))) fail('the older name Visby is not found');
  }],
  ['the energy rules of the project decide the limit', (fail) => {
    const m = M.find((x) => x.name === 'Kiruna'), a = house(m, { snowLoad: 3.5 }).physics, b = house(m, { snowLoad: 3.5, energyRules: 'bbr' }).physics;
    if (Math.abs(a.limit - (19 + 76 * 1.8)) > 1e-9 || b.limit !== 95) fail(`Kiruna: limits ${a.limit} and ${b.limit}`);
    if (!(a.EP > b.EP)) fail(`Kiruna: ${a.EP} at the site is not above ${b.EP} in the reference climate`);
    if (!(a.power > 0)) fail('no limit of the electric power named');
  }],
];
