// The calculation report: one standalone HTML document with the project, the loads, every strength check with its
// inputs and reference, and the messages about the structure. A planning basis for the structural engineer.
import { structureTable, physicsTable } from './tables.js';
import { CSP, esc } from './svgkit.js';
import { percentOf } from '../core/rounding.js';


/**
 * @param {any} res the result of run() @param {(s: string) => string} t @param {{ date?: string, version?: string, tm?: (s: string) => string }} [o]
 * @returns {string} a complete HTML document
 */
export function calcReport(res, t, o = {}) {
  const tm = o.tm ?? ((s) => s), P = res.project, M = res.model, site = P.site ?? {};
  const date = o.date ?? new Date().toISOString().slice(0, 10);
  const strength = (M.strength ?? []).filter((s) => s.kind && s.checks);
  const failing = strength.filter((s) => !s.ok), errors = M.messages.filter((m) => m.type === 'error');
  // every error, whatever it is about: a report without them would call a house in order that is not
  const structural = M.messages.filter((m) => m.type === 'error' || (m.type === 'warning' && /^(basement|foundation|slope|terrace)\b/.test(m.code ?? '')) || /^(strength|roof|opening|stability|energy|moisture|carport)\b/.test(m.code ?? '') && (m.type !== 'info' || m.code === 'strength.anchors' || m.code === 'roof.beamOption' || m.code === 'carport.wind'));
  const facts = [
    [t('Project'), P.name],
    [t('Date'), date],
    site.municipality ? [t('Municipality'), site.municipality] : null,
    [t('Building type'), P.kind === 'house' ? t('House') : P.kind === 'carport' ? t('Carport') : t('Small building')],
    ...['Plan', 'Outside size', 'Slab', 'Crawl space', 'Basement', 'Sloping plot', 'Floor', 'Walls', 'Roof', 'Ceiling', 'Wind', 'Wind on the open roof', 'Each post'].flatMap((l) => M.info.filter((i) => i.label === l)).map((i) => [tm(i.label), tm(i.value)]),
  ].filter(Boolean);
  const standards = [...new Set(strength.flatMap((s) => s.checks.flatMap((c) => String(c.ref ?? '').match(/SS-EN \d{4}(-\d)*/g) ?? [])))].sort();
  const open = errors.length ? `<p class="fail"><b>${errors.length} ${esc(t(errors.length === 1 ? 'error stands open: this design is not in order. It is in the list below.' : 'errors stand open: this design is not in order. They are in the list below.'))}</b></p>` : '';
  const summary = strength.length
    ? `<p class="${failing.length ? 'fail' : errors.length ? '' : 'ok'}">${failing.length
      ? `${failing.length} ${t('of')} ${strength.length} ${t('checked members exceed 100 %')}: ${failing.map((s) => esc(tm(s.member))).join(', ')}.`
      : `${t('All')} ${strength.length} ${t('checked members are at or below 100 %')}; ${t('highest')} ${percentOf(Math.max(...strength.map((s) => s.utilisation ?? 0)))} %.`}</p>`
    : `<p>${t('No strength checks for this project.')}</p>`;
  const list = [...structural].sort((a, b) => Number(b.type === 'error') - Number(a.type === 'error'));
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">${CSP}<title>${esc(t('Calculation report'))} – ${esc(P.name)}</title>
<style>
body { font: 13px/1.45 system-ui, sans-serif; margin: 2em auto; max-width: 60em; color: #222; }
h1 { font-size: 1.6em; margin-bottom: 0.2em; } h2 { margin-top: 1.6em; border-bottom: 1px solid #ccc; } h4 { margin: 1.2em 0 0.3em; }
dl.info { display: grid; grid-template-columns: max-content 1fr; gap: 0.15em 1.2em; } dt { color: #555; } dd { margin: 0; }
table { border-collapse: collapse; width: 100%; } th, td { border-bottom: 1px solid #ddd; padding: 0.2em 0.5em; text-align: left; }
td.n { text-align: right; white-space: nowrap; } .fail { color: #b00020; } tr.fail td { color: #b00020; } .ok { color: #1b5e20; }
.small { color: #666; font-size: 0.9em; } li.error { color: #b00020; } li.warning { color: #8a5a00; }
@media print { body { margin: 0; max-width: none; } h4 { break-after: avoid; } table { break-inside: avoid; } }
</style></head><body>
<h1>${esc(t('Calculation report'))}</h1>
<p class="small">${esc(t('A planning basis, not a structural design. Checked against the rules named per line; the structural engineer and the municipality decide.'))}</p>
<h2>${esc(t('Project'))}</h2>
<dl class="info">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
<h2>${esc(t('Summary'))}</h2>
${open}${summary}
${list.length ? `<ul>${list.map((m) => `<li class="${m.type}">${esc(tm(m.text))}</li>`).join('')}</ul>` : ''}
<h2>${esc(t('Loads and checks'))}</h2>
${structureTable(res, t, tm)}
${M.physics ? `<h2>${esc(t('Energy and moisture'))}</h2>
${physicsTable(res, t)}` : ''}
<h2>${esc(t('Basis'))}</h2>
<ul class="small">
<li>BFS 2024:6 (Boverket) with SS-EN 1990: load combinations 6.10a/b, γ<sub>d</sub> by safety class. EKS may not be used for applications from 1 July 2026.</li>
<li>SS-EN 1991-1-3: snow s = μ<sub>1</sub> · C<sub>e</sub> · C<sub>t</sub> · s<sub>k</sub>; s<sub>k</sub> per municipality from BFS 2024:6 figur 4:2 (rules/climate.yaml; look up the plot on the map).</li>
<li>SS-EN 1991-1-4: peak velocity pressure q<sub>p</sub>(z) by BFS 2024:6 4 kap. 38 § (peak factor 3.0) with c<sub>o</sub> = 1; pressure coefficients in rules/structure.yaml.</li>
<li>SS-EN 1995-1-1: members (6.1, 6.3.2), racking by method A from the fastener capacity of the sheathing (9.2.4.2).</li>
${standards.length ? `<li>${esc(t('Standards the checks above refer to'))}: ${standards.map(esc).join(', ')}. ${esc(t('Several of their formulas were written from memory; the rules files say which.'))}</li>\n` : ''}<li>Values marked <i>verify</i> in rules/*.yaml are not yet checked against the source.</li>
</ul>
<p class="small">${esc(t('Generated by the timber frame designer'))}${o.version ? ` ${esc(o.version)}` : ''}, ${esc(date)}.</p>
</body></html>`;
}
