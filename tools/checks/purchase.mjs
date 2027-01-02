// The prices and boards of the user (analysis/purchase.js) and the lists as CSV (output/csv.js).
import { cat, rules, project, run } from './shared.mjs';
import { purchaseState } from '../../app/js/analysis/purchase.js';
import { deliveries } from '../../app/js/analysis/deliveries.js';
import { csv, shoppingRows, partsRows, cuttingRows } from '../../app/js/output/csv.js';

const id = (s) => s, near = (a, b, d = 2) => Math.abs(a - b) <= d;
const house = (purchase, make = project.referenceHouse) => { const p = make(); if (purchase) p.purchase = purchase; return run(project.normalise(p), cat, rules); };
/** Read a CSV back, quotes and all. */
function read(text, sep) {
  const rows = [[]]; let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === sep || c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; if (c === '\n') rows.push([]); }
    else cell += c; }
  rows.pop(); return rows;
}

export const checks = [
  ['own prices: every line has a key of its own, the total follows, the building stays the same', (fail) => {
    const was = house(), keys = was.shopping.map((l) => l.key);
    if (new Set(keys).size !== keys.length) fail(`double keys: ${keys.filter((k, i) => keys.indexOf(k) !== i).join(' ')}`);
    for (const l of was.shopping) if (!near(l.listed * l.n, l.price, 0.01 * l.n + 0.1)) fail(`${l.key}: ${l.n} × ${l.listed} is not ${l.price}`);
    const tile = was.shopping.find((l) => l.id === 'gypsum_13'), screw = was.shopping.find((l) => l.per === 'pack' && l.kind === 'fixing'), sec = was.cutting.sections[0];
    const now = house({ prices: { [tile.key]: { price: 100, note: 'Bygghandel' }, [screw.key]: { price: 0 }, [sec.key]: { price: sec.pricePerM * 2 }, 'gone|1': { price: 7 } } });
    const want = was.costs.total - tile.price + 100 * tile.n - screw.price + now.cutting.sections[0].price - sec.price;
    if (!near(now.costs.total, want, 3)) fail(`total ${now.costs.total}, expected ${want}`);
    if (!(now.cutting.sections[0].price > sec.price * 1.8)) fail('the price per metre of the timber does not count');
    if (now.shopping.find((l) => l.key === tile.key).verify) fail('an own price is still marked as not verified');
    const S = purchaseState(now); if (S.unused.join() !== 'gone|1') fail(`unused: ${S.unused}`);
    if (JSON.stringify(now.model.parts) !== JSON.stringify(was.model.parts)) fail('a price changes the building');
    const sum = deliveries(now, rules.deliveries, cat).stages.reduce((a, s) => a + s.price, 0); if (!near(sum, now.costs.total, 6)) fail(`the stages: ${sum}`);
  }],
  ['own boards: used first, not bought, every piece still sawn once', (fail) => {
    for (const make of ['referenceHouse', 'twoStorey', 'gardenShed']) {
      const p = project[make](), was = run(p, cat, rules);
      for (const sec of was.cutting.sections) {
        p.purchase = { stock: [{ id: 's1', group: sec.group, section: sec.section, length: 3000, count: 3 }, { id: 's2', group: sec.group, section: sec.section, length: 150, count: 5 }] };
        const res = run(project.normalise(p), cat, rules), now = res.cutting.sections.find((s) => s.key === sec.key), n = (s) => s.boards.flatMap((b) => b.pieces.map((x) => Math.round(x.length))).sort().join();
        if (n(now) !== n(sec)) fail(`${make} ${sec.key}: other pieces`);
        const own = now.boards.filter((b) => b.stock === 's1');
        if (own.length > 3) fail(`${own.length} of 3 boards`);
        for (const b of now.boards) { const end = Math.max(...b.pieces.map((x) => x.offset + x.length)); if (!b.tooLong && end > b.length + 1) fail(`${make} ${sec.key}: ${Math.round(end)} mm on a board of ${b.length}`); }
        if (now.buy.reduce((a, b) => a + b.count, 0) !== now.boards.length - now.boards.filter((b) => b.stock).length) fail(`${make} ${sec.key}: bought and own boards mixed up`);
        if (!near(now.price, now.buy.reduce((a, b) => a + (b.count * b.length * b.pricePerM) / 1000, 0))) fail(`${make} ${sec.key}: price ${now.price}`);
      }
    }
    const sec = house().cutting.sections[1], all = house({ stock: [{ id: 's1', group: sec.group, section: sec.section, length: 6000, count: 500 }] }), s = all.cutting.sections.find((x) => x.key === sec.key);
    if (s.buy.length || s.price !== 0) fail('enough boards at home, but still something to buy');
  }],
  ['the price of the catalogue as your own changes nothing, also with short studs; an estimate says so', (fail) => {
    const was = house(undefined, project.monoHouse), all = Object.fromEntries(was.cutting.sections.map((s) => [s.key, { price: s.pricePerM }])), now = house({ prices: all }, project.monoHouse);
    if (!was.cutting.sections.some((s) => s.buy.some((b) => b.short))) fail('no short studs in this house: the check says nothing');
    const plan = (r) => JSON.stringify(r.cutting.sections.map((s) => [s.price, s.buy.map((b) => [b.count, b.length, b.short, b.pricePerM.toFixed(6)])]));
    if (plan(now) !== plan(was)) fail(`${was.costs.timber} became ${now.costs.timber}`);
    if (now.cutting.sections.some((s) => s.verify)) fail('an own price is an estimate');
    const p = project.storeyAndHalf(), res = run(p, cat, rules), g = res.cutting.sections.filter((s) => s.group === 'glulam');
    if (!g.length || g.some((s) => !s.verify)) fail('the estimate of the glulam is not marked');
    const rows = shoppingRows(res, id, id); if (!rows.some((r) => String(r[0]).includes(g[0].section.replace('x', ' × ')) && r[8] === 'indicative')) fail('the CSV calls the glulam checked');
    const sum = [...res.cutting.sections, ...res.shopping].filter((l) => l.verify).reduce((a, l) => a + l.price, 0); if (!near(purchaseState(res).indicative, sum, 2)) fail(`indicative ${purchaseState(res).indicative}, ${sum}`);
  }],
  ['broken prices and boards from a file count for nothing', (fail) => {
    const was = house().costs.total;
    for (const bad of [null, 'x', 5, [], { prices: 'x', stock: 'y' }, { prices: { gypsum_13: 'abc' }, stock: [null, 5, {}, { length: 'x', count: 2 }] }, { prices: { gypsum_13: { price: -5 } }, stock: [{ section: '45x195', group: 'structural', length: -1, count: 1e9 }] }, { prices: { gypsum_13: { price: 'abc' }, __proto__: { price: 1 } } }]) {
      const res = house(bad); if (res.costs.total !== was) fail(`${JSON.stringify(bad)}: ${res.costs.total} instead of ${was}`);
    }
  }],
  ['CSV: every line and the total, the comma of the language, no formula from a text', (fail) => {
    const key = 'gypsum_13', res = house({ prices: { [key]: { price: 99.5, note: '=HYPERLINK("x");\n"y"' } } });
    for (const [lang, sep] of [['nl', ';'], ['sv', ';'], ['en', ',']]) {
      const text = csv(shoppingRows(res, id, id), lang), rows = read(text.slice(1), sep), num = (s) => Number(lang === 'en' ? s : s.replace(',', '.'));
      if (text.charCodeAt(0) !== 0xfeff) fail('no byte order mark');
      if (rows.some((r) => r.length !== rows[0].length)) fail(`${lang}: rows of different lengths`);
      const own = rows.find((r) => r[8] === 'own price'); if (num(own[6]) !== 99.5) fail(`${lang}: ${own[6]}`);
      if (own[9] !== '\'=HYPERLINK("x");\n"y"') fail(`${lang}: ${own[9]}`);
      const sum = rows.slice(1, -1).reduce((a, r) => a + num(r[7]), 0); if (!near(sum, res.costs.total, 5) || num(rows.at(-1)[7]) !== res.costs.total) fail(`${lang}: ${sum} of ${res.costs.total}`);
    }
    const parts = partsRows(res, id, id), pieces = cuttingRows(res, id, id);
    if (parts.length !== res.parts.length + 1) fail('parts'); if (pieces.length - 1 !== res.parts.reduce((a, r) => a + r.count, 0)) fail(`${pieces.length - 1} pieces`);
    if (/undefined|NaN/.test(csv([...parts, ...pieces], 'en'))) fail('an empty value');
  }],
];
