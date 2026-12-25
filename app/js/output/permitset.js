// The drawings of the building permit application (*bygglovshandlingar*): the A sheets, what they need that only the
// user knows (plot, levels, colours, property), and the status in the title block. Views for output/sheets.js. Pure.
import { claddingKind } from '../generate/house/facade.js';
import { viewFrame } from './project2d.js';
import { permitPlan } from './permitplan.js';
import { permitElevation, permitRoofPlan, permitSection } from './permitviews.js';
import { permitSitePlan, groundSection } from './permitsite.js';

/** What the application still misses from the user: [key, text]. @param {any} prj @param {(s: string) => string} t */
export function permitMissing(prj, t = (x) => x) {
  const s = prj.site ?? {}, g = s.plot?.levels, c = s.colours ?? {};
  return [
    [!s.property, t('property name (fastighetsbeteckning)')], [!s.builder, t('builder (byggherre)')],
    [!(s.plot?.width && s.plot?.depth), t('width and depth of the plot and the place of the house on it')],
    [s.floorLevel == null, t('level of the finished floor above the sea')],
    [!g || ['sw', 'se', 'ne', 'nw'].some((k) => g[k] == null), t('ground levels at the corners of the plot')],
    [!c.facade || !c.roof || !c.trim, t('colours of the facade, the roof and the trim')],
  ].filter(([no]) => no).map(([, text]) => text);
}

/** Material and colour of the outside. @param {any} prj @param {any} rules @param {(s: string) => string} t */
export function finishesOf(prj, rules, t = (x) => x) {
  const c = prj.site?.colours ?? {}, open = t('colour: fill in'), board = rules.buildUps[prj.building.buildUps?.exterior]?.layers?.find((l) => l.kind === 'cladding')?.board;
  return {
    vertical: claddingKind(prj) === 'battens',
    facade: `${t(claddingKind(prj) === 'battens' ? 'standing wooden boards with cover battens (lockläkt)' : 'horizontal wooden boards')}${board ? ` ${board.replace('x', ' × ')} mm` : ''}, ${c.facade || open}`,
    roof: `${t((prj.building.roof.covering ?? '').replace(/_/g, ' '))}, ${c.roof || open}`, trim: c.trim || open,
  };
}

/**
 * The A sheets: [id, title, views] with views as [svg, scales, cell]. @param {any} model @param {any} prj @param {any} rules
 * @param {(s: string) => string} t @param {{ full: any, quad: any[] }} cells
 */
export function permitSheets(model, prj, rules, t, { full, quad }) {
  const L = model.layout, storeys = L?.storeys?.length ?? 1, finishes = finishesOf(prj, rules, t), north = prj.site?.north ?? 0, out = [];
  const add = (id, title, views) => out.push([id, title, views]);
  // the municipalities ask 1:100 for plans and elevations (rules/permit.yaml, drawings).
  // drawn for the scale it is printed at: k px per mm of paper, so the text keeps its size at 1:200 and 1:400
  const fit = (make, scales, cell, k = 5) => {
    for (const d of scales) {
      const svg = make(k / d), [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg) ?? [];
      if (!svg || d === scales.at(-1) || (Number(w) / k <= cell.w && Number(h) / k <= cell.h)) return [svg, [d], cell];
    }
    return ['', scales, cell];
  };
  add('A-01', storeys > 1 ? 'Ground floor plan' : 'Floor plan', [fit((s) => permitPlan(model, prj, t, { s }), [100, 200], full)]);
  for (let k = 1; k < storeys; k++) add(`A-01-${k + 1}`, 'Upper floor plan', [fit((s) => permitPlan(model, prj, t, { s, storey: k }), [100, 200], full)]);
  // no elevation of a side that is the existing building (an extension)
  const against = (d) => (L?.existing ?? []).some((w) => { const n = viewFrame(d, north).n; return -(n[0] * w.v[0] + n[1] * w.v[1]) > 0.9; });
  add('A-02', 'Elevations', ['S', 'E', 'N', 'W'].map((d, i) => /** @type {[string, number]} */ ([d, i])).filter(([d]) => !against(d)).map(([d, i]) => fit((s) => permitElevation(model, prj, d, t, { s, finishes }), [100, 200], quad[i])));
  add('A-03', 'Section A–A', [fit((s) => permitSection(model, prj, t, { s, rule: rules.permit?.heights }), [50, 100], full, 4)]);
  add('A-04', 'Site plan', [fit((s) => permitSitePlan(model, prj, rules.permit, t, { s }), [200, 400, 500, 1000], full, 4)]);
  add('A-05', 'Roof plan', [fit((s) => permitRoofPlan(model, prj, t, { s, finishes }), [100, 200], full)]);
  add('A-06', 'Ground section A–A', [fit((s) => groundSection(model, prj, t, { s }), [100, 200, 400], full, 4)]);
  return out;
}
