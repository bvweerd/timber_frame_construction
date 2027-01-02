// Tables as HTML strings: messages, structural calculations, parts list, cutting plan, shopping list and costs.
// No DOM access.
import { digitsOver, percentOf } from '../core/rounding.js';
import { esc } from './svgkit.js';

const kr = (x) => `${Math.round(x).toLocaleString('sv-SE')} kr`;

/**
 * @param {any} res result of run() @param {(s: string) => string} t
 * @param {(s: string) => string} [tm] translates a text made with its numbers in it (ui/i18n.js)
 */
export function messagesTable(res, t, tm = (s) => s) {
  const ms = res.model.messages.map((m, i) => ({ ...m, i })), of = (type) => ms.filter((m) => m.type === type), errors = of('error'), warnings = of('warning'), notes = of('info');
  const line = (m) => `<li class="msg ${m.type}" data-rule="${esc(m.code ?? '')}" data-m="${m.i}">${m.type === 'info' ? lead(tm(m.text)) : `<b class="sr">${esc(t(m.type))}</b> ${esc(tm(m.text))}`}</li>`;
  const list = (title, some) => (some.length ? `<h3>${esc(title)} <span class="badge ${some[0].type}">${some.length}</span></h3><ul class="messages">${some.map(line).join('')}</ul>` : '');
  const fold = (key, title, sum, body) => `<details class="fold" data-fold="${key}"><summary><b>${esc(title)}</b> <span class="sum">${sum}</span></summary>${body}</details>`;
  // the strength checks that pass: per kind of part one line with the highest utilisation
  const strength = Object.entries(STRENGTH).map(([key, [title, re]]) => {
    const some = notes.filter((m) => m.code?.startsWith('strength.') && re.test(m.code)), use = (m) => Number(m.text.match(/utilisation (\d+) ?%/)?.[1] ?? 0), max = Math.max(0, ...some.map(use));
    return some.length ? fold(key, t(title), `${some.length} × · ${t('at most')} ${bar(max)}`, `<ul class="messages">${some.sort((a, b) => use(b) - use(a)).map(line).join('')}</ul>`) : '';
  }).join('');
  const rest = notes.filter((m) => !m.code?.startsWith('strength.') && m.code !== 'basis'), topic = (m) => TOPICS.find(([, , re]) => re.test(m.code ?? ''))?.[0] ?? 'other';
  const about = TOPICS.map(([key, title]) => { const some = rest.filter((m) => topic(m) === key); return some.length ? fold(key, t(title), esc([...new Set(some.map((m) => head(tm(m.text))))].filter(Boolean).slice(0, 4).join(' · ')), `<ul class="messages">${some.map(line).join('')}</ul>`) : ''; }).join('');
  const facts = `<dl class="info">${res.model.info.map((i) => `<dt>${esc(tm(i.label))}</dt><dd>${esc(tm(i.value))}</dd>`).join('')}<dt>${esc(t('Weight'))}</dt><dd>${Math.round(res.weight).toLocaleString('sv-SE')} kg</dd></dl>`;
  return `${errors.length + warnings.length ? '' : `<p class="allgood">✓ ${esc(t('Nothing to solve: no errors and no warnings.'))}</p>`}${list(t('To solve'), errors)}${list(t('To look at'), warnings)}
    ${strength ? `<h3>${esc(t('Strong enough'))}</h3>${strength}` : ''}<h3>${esc(t('Good to know'))}</h3>${about}${fold('facts', t('The building in numbers'), esc(res.model.info.slice(0, 2).map((i) => tm(i.label)).join(' · ')), facts)}
    ${notes.filter((m) => m.code === 'basis').map((m) => `<p class="small" data-m="${m.i}">${esc(tm(m.text))}</p>`).join('')}`;
}
/** The kinds of strength checks: title, and the codes that belong to it. @type {Record<string, [string, RegExp]>} */
const STRENGTH = { header: ['Headers', /header/], stud: ['Studs', /stud/], foundation: ['Foundation', /foundation/], wind: ['Wind and anchoring', /racking|holdDown|anchor|suction/], roof: ['Roof', /\.roof|verge|hatch/], floor: ['Floors, stairs and hangers', /floor|stairs|railing|hanger/], more: ['Other strength checks', /^(?!.*(header|stud|foundation|racking|holdDown|anchor|suction|\.roof|verge|hatch|floor|stairs|railing|hanger))/] };
/** The subjects of what is good to know. @type {[string, string, RegExp][]} */
const TOPICS = [['ground', 'Ground, foundation and site', /^(foundation|slab|site)/], ['roofnotes', 'Roof', /^roof/], ['rooms', 'Rooms, doors and stairs', /^(rooms|opening|windows|storey|stairs)/], ['energy', 'Energy', /^energy/], ['services', 'Water, heating and ventilation', /^services/], ['sound', 'Sound', /^sound/], ['permit', 'Building permit (bygglov)', /^(type|permit)/], ['other', 'Other', /^$/]];
/** What a text is about: the words before its first colon. @param {string} s */
const head = (s) => { const i = s.indexOf(': '); return i > 0 && i < 70 ? s.slice(0, i) : ''; };
const lead = (s) => { const h = head(s); return h ? `<b>${esc(h)}</b> ${esc(s.slice(h.length + 2, h.length + 3).toUpperCase() + s.slice(h.length + 3))}` : esc(s); };
/** A small bar with the utilisation in %. @param {number} u */
const bar = (u) => `<span class="use"><span class="${u > 100 ? 'fail' : ''}" style="width:${Math.min(100, u)}%"></span></span> ${u} %`;

/** @param {any} res @param {(s: string) => string} t */
export function partsTable(res, t) {
  const rows = res.parts.map((r) => `<tr><td>${r.pos}</td><td>${esc(t(r.name))}</td><td>${r.count}</td><td>${esc(r.section.replace('x', ' × '))}</td><td class="n">${Math.round(r.length)}</td><td>${r.angleA || r.angleB ? `${r.angleA.toFixed(1)}° / ${r.angleB.toFixed(1)}°` : ''}</td><td>${esc(res.model.groups[r.group]?.name ?? r.group)}</td><td>${esc(r.note ?? '')}</td></tr>`);
  return `<table><thead><tr><th>${t('Pos.')}</th><th>${t('Part')}</th><th>${t('No.')}</th><th>${t('Section')}</th><th>${t('Length')}</th><th>${t('Angles')}</th><th>${t('Timber')}</th><th>${t('Note')}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

/** @param {any} res @param {(s: string) => string} t */
export function cuttingTable(res, t) {
  const c = res.cutting;
  const secs = c.sections.map((s) => `<h4>${esc(s.section.replace('x', ' × '))} – ${esc(res.model.groups[s.group]?.name ?? s.group)}: ${s.buy.map((b) => `${b.count} × ${b.length}${b.short ? ' (kortregel)' : ''}`).join(', ') || t('from your own stock')} · ${kr(s.price)} · ${Math.round(s.yield * 100)} % ${t('used')}</h4>`
    + `<div class="boards">${s.boards.map((b) => `<div class="board" title="${b.length} mm${b.stock ? ` · ${t('own stock')}` : ''}"${b.stock ? ' data-stock' : ''}>${b.pieces.map((p) => `<span style="left:${(p.offset / b.length) * 100}%;width:${(p.length / b.length) * 100}%">${p.pos}</span>`).join('')}</div>`).join('')}</div>`);
  return `<p>${t('Bought')}: ${c.total.boughtM.toFixed(1)} m · ${t('needed')}: ${c.total.neededM.toFixed(1)} m${c.total.stockM ? ` · ${t('from your own stock')}: ${c.total.stockM.toFixed(1)} m` : ''} · ${kr(c.total.price)}</p>${secs.join('')}`;
}

/** The field for the price of the user, and what it is the price of. @param {string} key @param {string} name @param {boolean} own @param {number} listed the price of the catalogue @param {string} per @param {any} mine project.purchase.prices @param {(s: string) => string} t */
function priceField(key, name, own, listed, per, mine, t) {
  const at = `data-price="${esc(key)}"`, label = `${name}: ${t('your price')} (${per})`;
  return `<td class="own"><input type="number" min="0" step="any" inputmode="decimal" ${at} value="${own ? esc(mine[key]?.price) : ''}" placeholder="${esc(listed.toLocaleString('en', { useGrouping: false, maximumFractionDigits: 2 }))}" aria-label="${esc(label)}"> <span class="small">${esc(per)}</span>`
    + `${own ? ` <input type="text" data-supplier="${esc(key)}" value="${esc(mine[key]?.note ?? '')}" placeholder="${esc(t('supplier, date'))}" aria-label="${esc(`${name}: ${t('supplier, date')}`)}">` : ''}</td>`;
}

/** @param {any} res @param {(s: string) => string} t @param {(s: string) => string} [tm] */
export function shoppingTable(res, t, tm = (s) => s) {
  const c = res.costs, mine = res.project.purchase?.prices ?? {}, per = { pack: t('kr per pack'), pc: t('kr each') };
  const timber = res.cutting.sections.map((s) => { const name = `${tm(res.model.groups[s.group]?.name ?? s.group)} ${s.section.replace('x', ' × ')}`;
    return `<tr><td>${esc(name)}${s.verify ? ' <span class="verify" title="indicative price, not verified">*</span>' : ''}</td><td>${esc(s.buy.map((b) => `${b.count} × ${b.length}`).join(', ') || t('from your own stock'))}</td><td class="n">${kr(s.price)}</td>${priceField(s.key, name, s.own, s.listed, t('kr per metre'), mine, t)}</tr>`; });
  const rows = res.shopping.map((l) => `<tr><td>${esc(tm(l.name))}${l.verify ? ' <span class="verify" title="indicative price, not verified">*</span>' : ''}</td><td><i>${esc(l.nameSv)}</i></td><td>${esc(tm(l.mat))}</td><td>${esc(tm(l.buy))}</td><td class="n">${kr(l.price)}</td>${priceField(l.key, tm(l.name), l.own, l.listed, per[l.per], mine, t)}<td>${esc((l.notes ?? [l.note ?? '']).map(tm).join(', '))}</td></tr>`);
  return `<h3>${t('Timber')}</h3><table class="goods"><thead><tr><th>${t('Timber')}</th><th>${t('Buy')} (mm)</th><th>${t('Price')}</th><th>${t('Your price')}</th></tr></thead><tbody>${timber.join('')}</tbody></table><h3>${t('Everything else')}</h3>`
    + `<table class="goods"><thead><tr><th>${t('Item')}</th><th>${t('Swedish name')}</th><th>${t('Material')}</th><th>${t('Buy')}</th><th>${t('Price')}</th><th>${t('Your price')}</th><th>${t('Note')}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`
    + `<table class="costs"><tr><td>${t('Timber')}</td><td class="n">${kr(c.timber)}</td></tr><tr><td>${t('Fixings')}</td><td class="n">${kr(c.fixings)}</td></tr><tr><td>${t('Roofing, piers, hardware')}</td><td class="n">${kr(c.items)}</td></tr><tr><td>${t('Sheets, insulation, membranes, slab')}</td><td class="n">${kr(c.materials ?? 0)}</td></tr><tr><td>${t('Windows and doors')}</td><td class="n">${kr(c.units)}</td></tr><tr class="total"><td>${t('Total (indicative)')}</td><td class="n">${kr(c.total)}</td></tr></table>`
    + `<p class="small">${t('This is the material the app calculates: the shell, and of the installations what stands in the list. Labour, groundwork, the rest of the installations, kitchen, sanitary ware and fees are not in it: see the Budget tab.')}</p>`
    + `<p class="small">${t('Prices incl. VAT from the catalogue (source and date per item); * = indicative, not verified. Your own price takes its place.')}</p>`;
}

/** The shopping list per building stage, each to fold open, and the weight of the wall frames. @param {any} res @param {ReturnType<typeof import('../analysis/deliveries.js').deliveries>} D @param {(s: string) => string} t @param {(s: string) => string} [tm] */
export function deliveriesTable(res, D, t, tm = (s) => s) {
  const head = `<thead><tr><th>${t('Item')}</th><th>${t('Buy')}</th><th>${t('Price')}</th></tr></thead>`, row = (a, b, c) => `<tr><td>${a}</td><td>${b}</td><td class="n">${kr(c)}</td></tr>`;
  const stage = (s, i) => `<details class="delivery"><summary>${i + 1}. ${esc(t(s.name))} · ${kr(s.price)}</summary><p class="small">${esc(t(s.note))}</p><table class="goods">${head}<tbody>`
    + s.timber.map((x) => row(`${esc(x.section.replace('x', ' × '))} ${esc(tm(res.model.groups[x.group]?.name ?? x.group))}`, `${x.count} × ${x.length} mm`, x.price)).join('')
    + s.goods.map((l) => row(esc(tm(l.name)), esc(tm(l.buy)), l.price)).join('') + '</tbody></table></details>';
  const walls = `<details class="delivery"><summary>${t('Weight of the wall frames')}</summary><p class="small">${t('The timber frame alone, as it is raised from the floor, without sheets, battens and windows. The people are for raising it at the top plate, where half of the weight lies on the hands, 25 kg each; a sheet of OSB adds about 22 kg. Too heavy: make the wall in two lengths, or raise it with a crane or wall jacks.')}</p>`
    + `<table class="goods"><thead><tr><th>${t('Wall')}</th><th>${t('Weight')}</th><th>${t('People')}</th></tr></thead><tbody>${D.walls.map((w) => `<tr><td>${esc(tm(w.name))}</td><td class="n">${w.kg} kg</td><td class="n">${w.people}</td></tr>`).join('')}</tbody></table></details>`;
  return `<h3>${t('Deliveries per building stage')}</h3><p class="small">${t('The same list, by when it has to be on the site. What is used in more than one stage stands under the first.')}</p>${D.stages.map(stage).join('')}${walls}`;
}

/**
 * The structural calculations: the loads, then per member the chosen section and every check (value, limit,
 * utilisation, clause of the standard). @param {any} res @param {(s: string) => string} t
 */
export function structureTable(res, t, tm = (s) => s, fold = false) {
  const L = res.model.loads, f = (x, d = 2) => (x == null ? '' : Number(x).toFixed(d));
  const head = L ? `<dl class="info">
    <dt>${t('Snow load on the ground')} s<sub>k</sub></dt><dd>${f(L.sk, 1)} kN/m²</dd>
    <dt>${t('Shape coefficient')} μ<sub>1</sub></dt><dd>${f(L.snow.mu1)}</dd>
    <dt>${t('Snow on the roof')} s</dt><dd>${f(L.snow.s)} kN/m²</dd>
    <dt>${t('Roof dead load (plan)')} g</dt><dd>${f(L.gRoof)} kN/m²</dd>
    ${L.wind ? `<dt>${t('Wind')} v<sub>b</sub>, ${t('terrain')}</dt><dd>${esc(L.wind.vb)} m/s, ${esc(L.wind.terrain)}</dd><dt>${t('Peak velocity pressure')} q<sub>p</sub>(${f(L.wind.z, 1)} m)</dt><dd>${f(L.wind.qp)} kN/m²</dd>` : ''}
    <dt>${t('Service class')}</dt><dd>${L.serviceClass}</dd>
    <dt>${t('Safety class')}</dt><dd>${L.safetyClass}</dd></dl>` : '';
  const title = (s) => (s.kind === 'beam' && s.span
    ? `${esc(tm(s.member))}: ${esc(tm(s.section))} – ${t('span')} ${Math.round(s.span)} mm, ${t('line load')} ${f(s.load?.uls)} kN/m (ULS), ${f(s.load?.G)} + ${f(s.load?.Q)} kN/m (G + S) · ${percentOf(s.utilisation ?? 0)} %`
    : `${esc(tm(s.member))}: ${esc(tm(s.section))} · ${percentOf(s.utilisation ?? 0)} %`);
  const calc = (s) => `<table class="calc"><thead><tr><th>${t('Check')}</th><th>${t('Value')}</th><th>${t('Limit')}</th><th>${t('Utilisation')}</th><th>${t('Reference')}</th></tr></thead><tbody>${s.checks.map((c) => `<tr class="${c.u > 1 ? 'fail' : ''}"><td>${esc(tm(c.check))}</td><td class="n">${f(c.value)} ${c.unit ?? 'N/mm²'}</td><td class="n">${f(c.limit)} ${c.unit ?? 'N/mm²'}</td><td class="n">${percentOf(c.u)} %</td><td>${esc(c.ref)}</td></tr>`).join('')}</tbody></table>`;
  // on the page one line per part, that opens to its checks; in the printed report everything
  const members = (res.model.strength ?? []).filter((s) => s.kind && s.checks).map((s) => (fold
    ? `<details class="fold calcfold"${s.ok ? '' : ' open'}><summary><b class="${s.ok ? '' : 'fail'}">${esc(tm(s.member))}</b> <span class="sum">${esc(tm(s.section))} · ${bar(percentOf(s.utilisation ?? 0))}</span></summary>${s.kind === 'beam' && s.span ? `<p class="small">${title(s)}</p>` : ''}${calc(s)}</details>`
    : `<h4 class="${s.ok ? '' : 'fail'}">${title(s)}</h4>${calc(s)}`));
  return head + members.join('') + `<p class="small">${t('Loads per BFS 2024:6 with SS-EN 1991-1-3 (snow), SS-EN 1991-1-4 (wind) and SS-EN 1990, timber per SS-EN 1995-1-1 (rules/structure.yaml). A planning basis: the structural engineer decides.')}</p>`;
}

/** Building physics of a heated house: elements, thermal bridges, energy and moisture (model.physics). @param {any} res @param {(s: string) => string} t */
export function physicsTable(res, t) {
  const P = res.model.physics;
  if (!P) return `<p>${t('Energy and moisture are computed for a heated house.')}</p>`;
  const f = (x, d = 2) => Number(x).toFixed(d), kwh = (x) => Math.round(x).toLocaleString('sv-SE');
  const dE = P.limit == null ? 0 : digitsOver(P.EP, P.limit, 0);
  const ok = (v, lim) => `<span class="${v <= lim ? 'ok' : 'fail'}">`;
  const head = `<dl class="info">
    <dt>${t('Primary energy number')} EP<sub>pet</sub></dt><dd>${ok(P.EP, P.limit ?? Infinity)}${f(P.EP, dE)}</span> kWh/m² A<sub>temp</sub> ${t('per year')} (${P.limit == null ? `${esc(P.ref)}: ${t('no requirement')}` : `${esc(P.ref)}: ≤ ${f(P.limit, dE)}`})</dd>
    ${P.extension ? `<dt>${t('Extension')}</dt><dd>${t('checked by the U-value of each element')} (${esc(P.ref)}); U<sub>m</sub> ${f(P.Um, 3)} W/m²K</dd>` : `<dt>${t('Average heat transfer coefficient')} U<sub>m</sub></dt><dd>${ok(P.Um, P.umMax ?? Infinity)}${f(P.Um, P.umMax == null ? 3 : digitsOver(P.Um, P.umMax, 3))}</span> W/m²K (${P.umMax == null ? '' : `≤ ${P.umMax}, `}${esc(P.ref)})</dd>`}
    <dt>A<sub>temp</sub> · A<sub>om</sub></dt><dd>${f(P.Atemp, 1)} m² · ${f(P.Aom, 1)} m²</dd>
    <dt>${t('Heating')} · ${t('Ventilation')}</dt><dd>${esc(t(P.heating))} (SCOP ${Number(P.scop.toFixed(2))}) · ${esc(t(P.ventilation))}, ${f(P.q, 0)} l/s, q<sub>50</sub> ${esc(P.q50)}</dd>
    <dt>${t('Heat transfer')} H<sub>T</sub> · H<sub>V</sub></dt><dd>${f(P.HT, 1)} · ${f(P.HV, 1)} W/K</dd>
    <dt>${t('Heating need (reference climate)')}</dt><dd>${kwh(P.need.total)} kWh ${t('per year')}; ${t('at the site')} ≈ ${kwh(P.heatLocal)} kWh (F<sub>geo</sub> ${P.fgeo})</dd>
    <dt>${t('Hot water')} · ${t('fans')}</dt><dd>${kwh(P.dhw)} · ${kwh(P.fan)} kWh ${t('per year')}</dd>
    <dt>${t('Bought energy')}</dt><dd>${kwh(P.bought)} kWh ${t('per year')}</dd></dl>`;
  const months = `<table class="calc"><thead><tr><th>${t('Month')}</th>${P.need.months.map((_, m) => `<th>${m + 1}</th>`).join('')}</tr></thead><tbody>
    <tr><td>${t('Losses')}</td>${P.need.months.map((x) => `<td class="n">${kwh(x.loss)}</td>`).join('')}</tr>
    <tr><td>${t('Gains')}</td>${P.need.months.map((x) => `<td class="n">${kwh(x.gain)}</td>`).join('')}</tr>
    <tr><td>${t('Heating need')}</td>${P.need.months.map((x) => `<td class="n">${kwh(x.need)}</td>`).join('')}</tr></tbody></table>`;
  const el = `<table class="calc"><thead><tr><th>${t('Element')}</th><th>${t('Area')}</th><th>U</th><th>U·A</th><th>${t('Note')}</th></tr></thead><tbody>${P.elements.map((e) => `<tr><td>${esc(t(e.name))}</td><td class="n">${f(e.A, 1)} m²</td><td class="n">${e.limit != null ? `${ok(e.U, e.limit)}${f(e.U, digitsOver(e.U, e.limit, 3))}</span> ≤ ${e.limit}` : f(e.U, 3)}</td><td class="n">${f(e.A * e.U, 1)} W/K</td><td>${esc(e.detail)}</td></tr>`).join('')}
    ${P.bridges.map((x) => `<tr><td>${esc(t(x.name))}</td><td class="n">${f(x.l, 1)} m</td><td class="n">ψ ${f(x.psi, 2)}</td><td class="n">${f(x.l * x.psi, 1)} W/K</td><td>${t('thermal bridge')}</td></tr>`).join('')}</tbody></table>`;
  const bus = P.buildUps.map((b) => `<h4>${esc(t(b.name))}: U ${f(b.u.U, 3)} W/m²K${b.wall ? ` (${t('timber fraction of wall')} ${esc(b.wall)})` : ''}</h4>
    <table class="calc"><thead><tr><th>${t('Layer (outside → inside)')}</th><th>d</th><th>λ</th><th>${t('Timber')}</th><th>R</th></tr></thead><tbody>
    <tr><td>R<sub>se</sub>${b.ventilated ? ` (${t('ventilated: layers outside ignored')})` : ''}</td><td></td><td></td><td></td><td class="n">${f(b.u.Rse)}</td></tr>
    ${b.u.rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="n">${f(r.d, r.d < 1 ? 1 : 0)} mm</td><td class="n">${r.lambda != null ? f(r.lambda, 3) : ''}</td><td class="n">${r.frac ? `${Math.round(r.frac * 100)} %` : ''}</td><td class="n">${f(r.R)}</td></tr>`).join('')}
    <tr><td>R<sub>si</sub></td><td></td><td></td><td></td><td class="n">${f(b.u.Rsi)}</td></tr>
    <tr><td>${t('Upper / lower limit (EN ISO 6946 6.7.2)')}</td><td></td><td></td><td></td><td class="n">${f(b.u.Rupper)} / ${f(b.u.Rlower)}</td></tr></tbody></table>
    <p class="small">${b.warm != null ? `${t('Vapour barrier')}: ${(b.warm * 100).toFixed(digitsOver(b.warm * 100, 33.3, 0))} % ${t('of the thermal resistance on the warm side')} (≤ 33 %)` : ''}${b.sd && b.sd.out > 0 ? ` · sd ${t('outside')} ${f(b.sd.out)} m, ${t('inside')} ${f(b.sd.in, 1)} m` : ''}${b.glaser ? ` · ${t('January (Glaser)')}: ${t('highest relative humidity')} ${Math.round(b.glaser.worst.rh * 100)} % (${esc(b.glaser.worst.at)})` : ''}</p>`);
  return head + `<h4>${t('Heating need per month (kWh)')}</h4>` + months + `<h4>${t('Envelope')}</h4>` + el + bus.join('')
    + `<p class="small">${t('U-values by SS-EN ISO 6946 (combined method, timber fraction from the generated framing) and SS-EN ISO 13370; energy by the monthly method of SS-EN ISO 13790 with Sveby usage data in the reference climate, primary energy and Um against the chosen energy rules; moisture by BFS 2024:8, ByggaF practice and SS-EN ISO 13788 (rules/physics.yaml). A planning basis: the energy calculation for the permit is made by the energy expert.')}</p>`;
}
