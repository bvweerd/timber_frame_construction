// The climate impact of the materials (analysis/carbon.js) under the energy: total, material groups, the largest
// contributors, what has no factor, and the sources.
import { esc } from './svgkit.js';

const TOP = 10;
const n0 = (x) => Math.round(x).toLocaleString('sv-SE'), n2 = (x) => Number(x).toLocaleString('sv-SE', { maximumFractionDigits: 4 });

/**
 * @param {any} res result of run() @param {any} R rules.carbon @param {(s: string, p?: any) => string} t @param {(s: string) => string} [tm]
 */
export function carbonTable(res, R, t, tm = (s) => s) {
  const C = res.carbon;
  if (!C || !R) return '';
  const label = (s) => { const x = t(s); return esc(x === s ? tm(s) : x); }, share = (x) => `${Math.round((x / (C.total || 1)) * 100)} %`;
  const row = (r) => `<tr><td>${label(r.name)}${r.standIn ? `<span class="place">${t('counted as')}: ${label(r.standIn)}</span>` : ''}</td><td class="n">${n0(r.kg)} kg</td><td class="n">${n2(R.factors[r.factor].co2e)}</td><td class="n">${n0(r.co2e)} kg</td><td class="n">${share(r.co2e)}</td></tr>`;
  const head = `<thead><tr><th>${t('Material')}</th><th>${t('Mass')}</th><th>${t('Factor')} (kg CO₂e/kg)</th><th>CO₂e</th><th>${t('Share')}</th></tr></thead>`;
  const known = C.missing.filter((r) => r.kg != null), rest = C.missing.filter((r) => r.kg == null);
  const link = (s) => String(s).split(/(https:\/\/[^\s,;()]+)/).map((x, i) => (i % 2 ? `<a href="${esc(x)}" target="_blank" rel="noopener">${esc(x.replace('https://', '').split('/')[0])}</a>` : esc(x))).join('');
  const used = [...new Set(C.rows.map((r) => r.factor))];
  return `<section class="carbon"><h4>${t('Climate impact of the materials')}</h4>
    <dl class="info"><dt>${t('Total')} (A1–A3)</dt><dd><strong>${n0(C.total)} kg CO₂e</strong>${C.perM2 == null ? '' : ` · ${n0(C.perM2)} kg / m² (${n0(C.area)} m²)`}</dd>
    <dt>${t('Covered')}</dt><dd>${t('{n} % of the known mass has a factor. {m} materials or groups have no known mass; what is not in the total is {p} % of the price of the list', { n: Math.floor(C.covered * 100), m: C.unweighed, p: Math.round(C.priceMissing * 100) })}${C.missing.some((r) => r.key.startsWith('together:Installations')) ? `, ${t('the installations among it')}` : ''}</dd></dl>
    <table class="calc"><thead><tr><th>${t('Material group')}</th><th>${t('Mass')}</th><th>CO₂e</th><th>${t('Share')}</th></tr></thead><tbody>${C.groups.map((g) => `<tr><td>${label(g.name)}</td><td class="n">${n0(g.kg)} kg</td><td class="n">${n0(g.co2e)} kg</td><td class="n">${share(g.co2e)}</td></tr>`).join('')}</tbody></table>
    <h4>${t('Largest contributors')}</h4><table class="calc">${head}<tbody>${C.rows.slice(0, TOP).map(row).join('')}</tbody></table>
    ${C.rows.length > TOP ? `<details><summary>${t('All other materials with a factor')} (${C.rows.length - TOP})</summary><table class="calc">${head}<tbody>${C.rows.slice(TOP).map(row).join('')}</tbody></table></details>` : ''}
    ${C.missing.length ? `<details><summary>${t('Not in the total: no factor found')} (${C.missing.length})</summary><ul class="small">${known.map((r) => `<li>${label(r.name)}: ${n0(r.kg)} kg</li>`).join('')}${rest.map((r) => `<li>${label(r.name)}: ${t('mass not known')}</li>`).join('')}</ul></details>` : ''}
    <details><summary>${t('Sources of the factors')}</summary><ul class="small">${used.map((id) => { const f = R.factors[id]; return `<li>${label(f.name)}: ${n2(f.co2e)}${f.verify ? ` (${t('to verify')})` : ''} – ${link(f.source)}</li>`; }).join('')}</ul></details>
    <p class="small">${t('To compare variants with, not a climate declaration (klimatdeklaration). Only the manufacture of the materials that are bought, waste and whole packs included; no transport to the site, building work, use or demolition. Fossil emissions only: the carbon stored in the wood is not subtracted. Generic factors are the typical values of Boverkets klimatdatabas (the conservative ones are 25 % higher), others are of one product. The ones of one product were read in search results, not on the page itself: verify them (rules/carbon.yaml).')}</p></section>`;
}
