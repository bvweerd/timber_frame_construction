// Tables as HTML strings: messages, structural calculations, parts list, cutting plan, shopping list and costs.
// No DOM access.

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const kr = (x) => `${Math.round(x).toLocaleString('sv-SE')} kr`;

/** @param {any} res result of run() @param {(s: string) => string} t */
export function messagesTable(res, t) {
  const order = { error: 0, warning: 1, info: 2 };
  const ms = [...res.model.messages].sort((a, b) => order[a.type] - order[b.type]);
  return `<ul class="messages">${ms.map((m) => `<li class="msg ${m.type}"><b>${esc(t(m.type))}</b> ${esc(m.text)}</li>`).join('')}</ul>`
    + `<dl class="info">${res.model.info.map((i) => `<dt>${esc(t(i.label))}</dt><dd>${esc(i.value)}</dd>`).join('')}<dt>${esc(t('Weight'))}</dt><dd>${Math.round(res.weight).toLocaleString('sv-SE')} kg</dd></dl>`;
}

/** @param {any} res @param {(s: string) => string} t */
export function partsTable(res, t) {
  const rows = res.parts.map((r) => `<tr><td>${r.pos}</td><td>${esc(t(r.name))}</td><td>${r.count}</td><td>${esc(r.section.replace('x', ' × '))}</td><td class="n">${Math.round(r.length)}</td><td>${r.angleA || r.angleB ? `${r.angleA.toFixed(1)}° / ${r.angleB.toFixed(1)}°` : ''}</td><td>${esc(res.model.cat.groupName(r.group))}</td><td>${esc(r.note ?? '')}</td></tr>`);
  return `<table><thead><tr><th>${t('Pos.')}</th><th>${t('Part')}</th><th>${t('No.')}</th><th>${t('Section')}</th><th>${t('Length')}</th><th>${t('Angles')}</th><th>${t('Timber')}</th><th>${t('Note')}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

/** @param {any} res @param {(s: string) => string} t */
export function cuttingTable(res, t) {
  const c = res.cutting;
  const secs = c.sections.map((s) => `<h4>${esc(s.section.replace('x', ' × '))} – ${esc(res.model.cat.groupName(s.group))}: ${s.buy.map((b) => `${b.count} × ${b.length}${b.short ? ' (kortregel)' : ''}`).join(', ')} · ${kr(s.price)} · ${Math.round(s.yield * 100)} % ${t('used')}</h4>`
    + `<div class="boards">${s.boards.map((b) => `<div class="board" title="${b.length} mm">${b.pieces.map((p) => `<span style="left:${(p.offset / b.length) * 100}%;width:${(p.length / b.length) * 100}%">${p.pos}</span>`).join('')}</div>`).join('')}</div>`);
  return `<p>${t('Bought')}: ${c.total.boughtM.toFixed(1)} m · ${t('needed')}: ${c.total.neededM.toFixed(1)} m · ${kr(c.total.price)}</p>${secs.join('')}`;
}

/** @param {any} res @param {(s: string) => string} t */
export function shoppingTable(res, t) {
  const c = res.costs;
  const rows = res.shopping.map((l) => `<tr><td>${esc(l.name)}${l.verify ? ' <span class="verify" title="indicative price, not verified">*</span>' : ''}</td><td><i>${esc(l.nameSv)}</i></td><td>${esc(l.mat)}</td><td>${esc(l.buy)}</td><td class="n">${kr(l.price)}</td><td>${esc(l.note)}</td></tr>`);
  return `<table><thead><tr><th>${t('Item')}</th><th>${t('Swedish name')}</th><th>${t('Material')}</th><th>${t('Buy')}</th><th>${t('Price')}</th><th>${t('Note')}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`
    + `<table class="costs"><tr><td>${t('Timber')}</td><td class="n">${kr(c.timber)}</td></tr><tr><td>${t('Fixings')}</td><td class="n">${kr(c.fixings)}</td></tr><tr><td>${t('Roofing, piers, hardware')}</td><td class="n">${kr(c.items)}</td></tr><tr><td>${t('Sheets, insulation, membranes, slab')}</td><td class="n">${kr(c.materials ?? 0)}</td></tr><tr><td>${t('Windows and doors')}</td><td class="n">${kr(c.units)}</td></tr><tr class="total"><td>${t('Total (indicative)')}</td><td class="n">${kr(c.total)}</td></tr></table>`
    + `<p class="small">${t('Prices incl. VAT from the catalogue (source and date per item); * = indicative, not verified.')}</p>`;
}

/**
 * The structural calculations: the loads, then per member the chosen section and every check (value, limit,
 * utilisation, clause of the standard). @param {any} res @param {(s: string) => string} t
 */
export function structureTable(res, t) {
  const L = res.model.loads, f = (x, d = 2) => (x == null ? '' : Number(x).toFixed(d));
  const head = L ? `<dl class="info">
    <dt>${t('Snow load on the ground')} s<sub>k</sub></dt><dd>${f(L.sk, 1)} kN/m²</dd>
    <dt>${t('Shape coefficient')} μ<sub>1</sub></dt><dd>${f(L.snow.mu1)}</dd>
    <dt>${t('Snow on the roof')} s</dt><dd>${f(L.snow.s)} kN/m²</dd>
    <dt>${t('Roof dead load (plan)')} g</dt><dd>${f(L.gRoof)} kN/m²</dd>
    ${L.wind ? `<dt>${t('Wind')} v<sub>b</sub>, ${t('terrain')}</dt><dd>${L.wind.vb} m/s, ${esc(L.wind.terrain)}</dd><dt>${t('Peak velocity pressure')} q<sub>p</sub>(${f(L.wind.z, 1)} m)</dt><dd>${f(L.wind.qp)} kN/m²</dd>` : ''}
    <dt>${t('Service class')}</dt><dd>${L.serviceClass}</dd>
    <dt>${t('Safety class')}</dt><dd>${L.safetyClass}</dd></dl>` : '';
  const title = (s) => (s.kind === 'beam'
    ? `${esc(s.member)}: ${esc(s.section)} – ${t('span')} ${Math.round(s.span)} mm, ${t('line load')} ${f(s.load?.uls)} kN/m (ULS), ${f(s.load?.G)} + ${f(s.load?.Q)} kN/m (G + S) · ${Math.round((s.utilisation ?? 0) * 100)} %`
    : `${esc(s.member)}: ${esc(s.section)} · ${Math.round((s.utilisation ?? 0) * 100)} %`);
  const members = (res.model.strength ?? []).filter((s) => s.kind && s.checks).map((s) => `<h4 class="${s.ok ? '' : 'fail'}">${title(s)}</h4>
    <table class="calc"><thead><tr><th>${t('Check')}</th><th>${t('Value')}</th><th>${t('Limit')}</th><th>${t('Utilisation')}</th><th>${t('Reference')}</th></tr></thead><tbody>${s.checks.map((c) => `<tr class="${c.u > 1 ? 'fail' : ''}"><td>${esc(t(c.check))}</td><td class="n">${f(c.value)} ${c.unit ?? 'N/mm²'}</td><td class="n">${f(c.limit)} ${c.unit ?? 'N/mm²'}</td><td class="n">${Math.round(c.u * 100)} %</td><td>${esc(c.ref)}</td></tr>`).join('')}</tbody></table>`);
  return head + members.join('') + `<p class="small">${t('Loads per SS-EN 1991-1-3 (snow), SS-EN 1991-1-4 (wind) and SS-EN 1990 with EKS, timber per SS-EN 1995-1-1 (rules/structure.yaml). A planning basis: the structural engineer decides.')}</p>`;
}
