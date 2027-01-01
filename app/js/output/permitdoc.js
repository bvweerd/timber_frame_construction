// The document that goes with the permit drawings: what the application and the technical consultation ask and what is
// still missing, the areas, a technical description, and drafts of the inspection plan (*kontrollplan*) and the waste
// plan (rules/permit.yaml). One HTML document to print or complete. A planning basis: the kontrollansvarig, the
// engineer and the municipality decide. Pure.
import { projectName } from '../core/project.js';
import { CSP, esc, template } from './svgkit.js';
import { areaOf } from '../core/furnish.js';
import { footprintOf } from './permitplan.js';
import { roomAreas } from '../core/furnishplan.js';
import { heights, metres } from './permitviews.js';
import { plotKnown } from '../core/plot.js';
import { boundaryDistances } from './permitsite.js';
import { finishesOf, permitMissing } from './permitset.js';

/** Areas in m²: the footprint (BYA), the gross floor area per storey (BTA) and the rooms. @param {any} L */
export function permitAreas(L) {
  const storeys = (L.storeys?.length ? L.storeys : [{}]).map((st, k) => {
    const F = footprintOf(L, k);   // a smaller or an overhanging upper storey has an outline of its own
    // under a sloping roof the floor with 1.9 m of headroom and 0.6 m beside it (SS 21054)
    const B = st.band, i = B?.axis === 'y' ? 1 : 0, v = F.map((p) => p[1 - i]);
    // and the floor of the dormers outside it
    const bays = B ? (st.dormers ?? []).reduce((s, d) => s + (d[3 - i] - d[1 - i]) * Math.max(0, d[2 + i] - d[i] - Math.max(0, Math.min(d[2 + i], B.hi + 600) - Math.max(d[i], B.lo - 600))), 0) : 0;
    return { k, bta: B ? ((B.hi - B.lo + 1200) * (Math.max(...v) - Math.min(...v)) + bays) / 1e6 : areaOf(F) / 1e6, outside: areaOf(F) / 1e6, rooms: roomAreas(L, k).map((r) => ({ name: r.room.name, type: r.room.type, m2: r.m2 })) };
  });
  // a basement counts in the gross floor area like any storey (SS 21054), measured to the outside of its walls
  const basement = L.slab?.basement ? L.slab.area : 0;
  // what stands over the ground counts in the footprint: an upper storey that overhangs too
  const bya = Math.max(...storeys.map((x) => x.outside));
  return { bya, storeys, basement, bta: storeys.reduce((s, x) => s + x.bta, 0) + basement };
}

/** @param {any} res the result of run() @param {any} rules @param {(s: string) => string} t @param {{ date?: string }} [o] */
export function permitDocument(res, rules, t = (x) => x, o = {}) {
  const M = res.model, P = res.project, L = M.layout, site = P.site ?? {}, R = rules.permit;
  if (!L?.outline?.length) return '';
  const A = permitAreas(L), H = heights(M, P, R.heights), fin = finishesOf(P, rules, t), miss = permitMissing(P, t), E = M.physics, date = o.date ?? new Date().toISOString().slice(0, 10);
  const near = Math.min(...boundaryDistances(L, P).map((x) => x.d)), real = plotKnown(P).size, n1 = (x) => metres(x * 1000, 1);
  const table = (head, rows) => `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const facts = (rows) => `<table class="facts"><tbody>${rows.filter((r) => r && r[1] != null && r[1] !== '').map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`;
  const where = (s) => (s === null ? t('by others') : s === 'vent' ? t('K sheets Ventilation ducts') : s === 'vvs' ? t('K sheets Water and sewage, A-04') : s === 'doc' ? t('draft below') : s === 'calc' ? t('calculation report') : s === 'energy' ? t('tab Energy') : `${t('sheet')} ${s}${s === 'K' ? ', D' : ''}`);
  const list = (items) => table([t('Document'), t('Where'), t('Note'), t('Done')], items.map((x) => [t(x.name), where(x.sheet), t(x.note), '☐']));
  // the names of layers have their sizes in them: the numbers are left out of the key (tools/i18n.mjs)
  const tn = (n) => { const num = []; const v = t(n.replace(/\d+/g, (m) => { num.push(m); return '#'; })); return v.includes('#') ? v.replace(/#/g, () => num.shift()) : t(n); };
  const layers = (E?.buildUps ?? []).filter((b, i, a) => a.findIndex((x) => x.name === b.name && x.element === b.element) === i).map((b) => [t(b.name), b.layers.filter((l) => l.d >= 1).map((l) => `${Math.round(l.d)} ${tn(l.name)}`).join(' · '), (b.u?.U ?? b.U)?.toFixed?.(3) ?? '']);
  const floor = (E?.elements ?? []).filter((e) => e.kind === 'floor').map((e) => [t(e.name), e.detail, e.U.toFixed(3)]);
  const sys = (k, id) => t(rules.physics[k]?.systems?.[id]?.name ?? id ?? '');
  return `<!DOCTYPE html><html><head><meta charset="utf-8">${CSP}<title>${esc(t('Permit document'))} – ${esc(projectName(P.name, t))}</title>
<style>@page { size: A4; margin: 16mm; } body { font: 11pt/1.4 sans-serif; max-width: 178mm; margin: 0 auto; padding: 6mm; color: #000; } h1 { font-size: 17pt; margin: 0 0 2mm; } h2 { font-size: 13pt; margin: 8mm 0 2mm; break-after: avoid; } table { border-collapse: collapse; width: 100%; font-size: 9.5pt; } th, td { border: 0.3mm solid #999; padding: 1mm 1.6mm; text-align: left; vertical-align: top; } tr { break-inside: avoid; } .facts th { width: 38%; font-weight: normal; } .box { border: 0.5mm solid #000; padding: 2mm 3mm; } @media print { body { padding: 0; } }</style></head><body>
<h1>${esc(t('Permit document'))}</h1>
<p class="box">${esc(t('Draft and planning basis. The municipality decides what it asks; the certified inspection manager (kontrollansvarig) completes the inspection plan and the structural engineer checks the construction.'))}</p>
${miss.length ? `<p><strong>${esc(t('Still to fill in under Building permit in the app'))}:</strong> ${esc(miss.join('; '))}.</p>` : ''}
${facts([[t('Project'), projectName(P.name, t)], [t('Property'), site.property], [t('Address'), site.address], [t('Builder (byggherre)'), site.builder], [t('Drawn by'), site.designer], [t('Municipality'), site.municipality], [t('Date'), date]])}
<h2>1. ${esc(t('The application for a building permit'))}</h2>${list(R.drawings)}
<h2>2. ${esc(t('For the technical consultation (tekniskt samråd)'))}</h2>${list(R.technical)}
<h2>3. ${esc(t('Areas and heights'))}</h2>
${facts([[t('Footprint (byggnadsarea, BYA)'), `${n1(A.bya)} m²`], [t('Gross floor area (bruttoarea, BTA)'), `${n1(A.bta)} m²${A.storeys.length > 1 ? ` (${A.storeys.map((s) => n1(s.bta)).join(' + ')})` : ''}`], A.basement && [t('of which the basement, unheated'), `${n1(A.basement)} m²`], H && [t('Building height'), `${metres(H.building)} m`], ...(H?.setbacks ?? []).map((SB) => [`${t('Building height on the set-back side')}${H.setbacks.length > 1 ? ` (${SB.wall})` : ''}`, template(t, '{g} m from the facade of the ground storey, {u} m from the facade of the upper storey (the municipality decides which counts)', { g: metres(SB.ground), u: metres(SB.upper) })]), H && [t('Ridge height'), `${metres(H.ridge)} m`], H && [t('Heights reckoned from'), H.ground.from === 'road' ? t('the mean level of the road beside the plot (the house is nearer than 6 m to it)') : t('the mean level of the new ground beside the house')], [t('Roof pitch'), `${P.building.roof.pitch}°`], site.floorLevel != null && [t('Finished floor'), `+${metres(site.floorLevel * 1000)}`], real && [t('Smallest distance to the boundary'), `${metres(near)} m`]])}
<br>${table([t('Storey'), t('Room'), t('Net area m²')], A.storeys.flatMap((s) => s.rooms.map((r) => [s.k ? t('upper floor') : t('entrance floor'), t(r.name), n1(r.m2)])))}
<h2>4. ${esc(t('Technical description'))}</h2>
${facts([[t('Facade'), fin.facade], [t('Roof'), fin.roof], [t('Windows, doors and trim'), fin.trim], [t('Foundation'), t(L.slab?.basement ? 'unheated basement (källare)' : L.slab?.kind === 'crawl' ? 'crawl space (krypgrund)' : 'slab on ground (platta på mark)')], E && [t('Heating'), sys('heating', site.heating ?? rules.physics.heating.default)], E && [t('Ventilation'), sys('ventilation', site.ventilation ?? 'exhaust')], E?.EP != null && [t('Primary energy number (EP, calculated)'), `${Math.round(E.EP)} kWh/m² Atemp`], E?.Um != null && [t('Mean U-value (Um, calculated)'), `${E.Um.toFixed(3)} W/m²K`], [t('Snow load sk'), `${site.snowLoad} kN/m²`], [t('Wind speed vb'), site.windSpeed && `${site.windSpeed} m/s`]])}
${layers.length ? `<br>${table([t('Part'), t('Layers in mm'), 'U W/m²K'], [...layers, ...floor])}` : ''}
<h2>5. ${esc(t('Draft inspection plan (kontrollplan)'))}</h2>${table([t('What'), t('Who'), t('How'), t('Against'), t('Date and signature')], R.control.map((x) => [t(x.what), t(x.who), t(x.how), t(x.against), '']))}
<h2>6. ${esc(t('Draft waste plan'))}</h2>${table([t('Fraction'), t('Handling'), t('Amount and receiver')], R.waste.map((x) => [t(x.what), t(x.how), '']))}
<h2>${esc(t('Sources'))}</h2><ul>${R.links.map(([n, u]) => `<li><a href="${esc(u)}">${esc(n)}</a></li>`).join('')}</ul>
</body></html>`;
}
