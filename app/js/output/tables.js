// Tables as HTML strings: messages, parts list, cutting plan, shopping list and costs. No DOM access.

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
    + `<table class="costs"><tr><td>${t('Timber')}</td><td class="n">${kr(c.timber)}</td></tr><tr><td>${t('Fixings')}</td><td class="n">${kr(c.fixings)}</td></tr><tr><td>${t('Roofing, piers, hardware')}</td><td class="n">${kr(c.items)}</td></tr><tr><td>${t('Windows and doors')}</td><td class="n">${kr(c.units)}</td></tr><tr class="total"><td>${t('Total (indicative)')}</td><td class="n">${kr(c.total)}</td></tr></table>`
    + `<p class="small">${t('Prices incl. VAT from the catalogue (source and date per item); * = indicative, not verified.')}</p>`;
}
