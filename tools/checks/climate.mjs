// The reference house in every municipality of rules/climate.yaml (snow and wind of the site) and every terrain
// category: no error, no warning. One check per terrain, so they spread over the cores.
import { cat, rules, project, run } from './shared.mjs';

export const checks = ['0', 'II', 'III', 'IV'].map((terrain) => [`every municipality, terrain ${terrain}`, (fail) => {
  for (const { name, ...c } of rules.climate.municipalities) {
    const p = project.referenceHouse(); Object.assign(p.site, { municipality: name, snowLoad: c.sk, windSpeed: c.vb, terrain });
    for (const m of run(p, cat, rules).model.messages) if (m.type !== 'info') fail(`reference house in ${name}, terrain ${terrain}: [${m.type}] ${m.text}`);
  }
}]);
