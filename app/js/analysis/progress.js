// The building site: what is ordered, delivered, sawn and built (`project.progress`). A tick is kept under what the thing
// is (material, section, length, angles, name), never under a position number or an index: those shift with the design.
// Beside the tick stands what the design asked at that moment. When the design asks something else now, the tick stays as
// it was and is reported (`changed`); a ticked thing that the design no longer has is in `gone`. Nothing is dropped or
// carried over without the user.
import { clean } from '../core/sanitize.js';
import { deliveries, frameParts } from './deliveries.js';

/** @typedef {'goods' | 'sawn' | 'walls' | 'steps'} Kind */
const STATES = ['ordered', 'delivered'];
const rec = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const whole = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0);
const dateOf = (v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : '');
/** A short number for a text (FNV-1a): only to see whether it is still the same. @param {string} s */
const digest = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36); };

/** What is bought of a line: the pieces in the packs, so a few screws more in the same box change nothing. @param {any} l */
const bought = (l) => { const m = /^(\d+) × pack of (\d+)$/.exec(l.buy ?? ''); return m ? Number(m[1]) * Number(m[2]) : l.count; };

/** The sizes and places in a frame, seen from its own corner: a wall that only moves in the plan stays the same frame. @param {any[]} parts */
function frameSig(parts) {
  const at = [0, 1, 2].map((k) => Math.min(...parts.map((p) => p.mid[k]))), mm = (x) => Math.round(x + 0.01);
  return digest(parts.map((p) => `${p.group}|${p.section}|${mm(p.length)}|${p.mid.map((x, k) => mm(x - at[k]))}`).sort().join(';'));
}

/** The title of a building step: up to its first mark. @param {string} key */
const titleOf = (key) => key.split('|')[0];
/** The key of a building step: its title and the first words after it, without the sizes. Two alike: with their text. @param {string[]} steps */
function stepKeys(steps) {
  const keys = steps.map((s) => {
    const title = s.split(/[:(,–.]/)[0].trim(), colon = s.indexOf(': '), rest = s.slice(colon < 0 ? title.length : colon);
    return clean(`${title.toLowerCase()}|${(rest.toLowerCase().match(/\p{L}{2,}/gu) ?? []).slice(0, 3).join(' ')}`);
  });
  return keys.map((k, i) => (keys.indexOf(k) === keys.lastIndexOf(k) ? k : `${k}|${digest(steps[i])}`));
}

/**
 * What the design asks on the site: per delivery stage the goods, per position the pieces to saw, the wall frames and the
 * steps, each with its key. Made once per run; a tick needs no new one.
 * @param {any} res the result of run() @param {any} R rules.deliveries @param {import('../core/catalog.js').Catalog} cat
 */
export function sitePlan(res, R, cat) {
  const D = deliveries(res, R, cat), m = res.model, frames = new Map(m.assemblies.map((a) => [a.name, a]));
  const steps = m.steps ?? [], keys = stepKeys(steps);
  return {
    stages: D.stages.map((s) => ({
      id: s.id, name: s.name, note: s.note,
      lines: [
        ...s.timber.map((x) => ({ key: clean(`timber|${s.id}|${x.group}|${x.section}|${x.length}`), need: x.count, timber: { group: x.group, section: x.section, length: x.length }, name: '', buy: '' })),
        // the bolt, its washer and its nut share an id
        ...s.goods.map((l) => ({ key: clean(/^bolt\|/.test(l.id) ? `${l.id}|${l.name.split(' ')[0]}` : l.id), need: bought(l), timber: null, name: l.name, buy: l.buy })),
      ],
    })),
    sawn: res.parts.map((r) => ({ key: clean(r.key), pos: r.pos, need: r.count, name: r.name, group: r.group, section: r.section, length: Math.round(r.length), angles: [r.angleA, r.angleB], rip: r.rip ? Math.round(r.rip) : 0 })),
    walls: D.walls.map((w) => { const parts = frameParts(m, frames.get(w.name)); return { key: clean(w.name), name: w.name, kg: w.kg, people: w.people, n: parts.length, sig: frameSig(parts) }; }),
    steps: steps.map((text, i) => ({ key: keys[i], text, sig: digest(text) })),
  };
}

/** The entries of the steps by the key of now. A step whose words changed keeps its tick (reported as changed) when its title leaves no doubt. */
function stepEntries(steps, saved) {
  const has = new Map(steps.filter((s) => s.key in saved).map((s) => [s.key, s.key])), lost = Object.keys(saved).filter((k) => !has.has(k));
  for (const s of steps) {
    const same = lost.filter((k) => titleOf(k) === titleOf(s.key));
    if (!has.has(s.key) && same.length === 1 && steps.filter((x) => titleOf(x.key) === titleOf(s.key)).length === 1) has.set(s.key, same[0]);
  }
  return has;
}

/**
 * The plan with the ticks of the user on it. Per row: `open` (something is left to do or to look at) and `changed` (ticked for
 * another amount or shape than the design asks now).
 * @param {ReturnType<typeof sitePlan>} plan @param {any} saved project.progress
 */
export function siteProgress(plan, saved) {
  const S = rec(saved), goods = rec(S.goods), sawn = rec(S.sawn), walls = rec(S.walls), steps = rec(S.steps);
  const stages = plan.stages.map((s) => {
    const lines = s.lines.map((l) => {
      const e = rec(goods[l.key]), state = STATES.includes(e.state) ? e.state : 'open', have = state === 'open' ? 0 : whole(e.n), changed = state !== 'open' && have !== l.need;
      return { ...l, state, have, changed, note: typeof e.note === 'string' ? e.note : '', open: changed || state !== 'delivered' };
    });
    const count = (f) => lines.filter(f).length;
    return { ...s, lines, total: lines.length, ordered: count((l) => l.state !== 'open' && l.have >= l.need), delivered: count((l) => l.state === 'delivered' && l.have >= l.need), changed: count((l) => l.changed) };
  });
  const saw = plan.sawn.map((r) => {
    const e = rec(sawn[r.key]), done = whole(e.n), was = whole(e.of), changed = done > 0 && was !== r.need;
    return { ...r, done, was, changed, open: changed || done < r.need };
  });
  const ticked = (rows, list, at = (r) => r.key) => rows.map((r) => {
    const from = at(r), e = from !== undefined && from in list ? rec(list[from]) : null, changed = !!e && e.sig !== r.sig;
    return { ...r, from, done: !!e, at: dateOf(e?.at), was: whole(e?.n), changed, open: !e || changed };
  });
  const entries = stepEntries(plan.steps, steps), W = ticked(plan.walls, walls), T = ticked(plan.steps, steps, (r) => entries.get(r.key));

  // ticked and no longer in the design
  const lines = stages.flatMap((s) => s.lines), left = (list, used) => { const u = new Set(used); return Object.keys(list).filter((k) => !u.has(k)); };
  const text = (v, other) => (typeof v === 'string' && v ? v : other);
  const gone = [
    ...left(goods, lines.map((l) => l.key)).map((key) => {
      const e = rec(goods[key]), k = key.split('|'), timber = k[0] === 'timber' && k.length === 5 ? { group: k[2], section: k[3], length: whole(k[4]) } : null;
      return { kind: /** @type {Kind} */ ('goods'), key, state: STATES.includes(e.state) ? e.state : 'open', n: whole(e.n), name: text(e.name, key), note: text(e.note, ''), timber, at: '', stage: timber ? plan.stages.find((s) => s.id === k[1])?.name ?? '' : '' };
    }),
    ...left(sawn, saw.map((r) => r.key)).map((key) => {
      const [group, section, length, , name] = key.split('|');
      return { kind: /** @type {Kind} */ ('sawn'), key, state: 'sawn', n: whole(rec(sawn[key]).n), name: name ?? '', note: '', timber: { group, section: section ?? '', length: whole(length) }, at: '', stage: '' };
    }),
    .../** @type {[Kind, any, any[]][]} */ ([['walls', walls, W], ['steps', steps, T]]).flatMap(([kind, list, rows]) => left(list, rows.map((r) => r.from)).map((key) => (
      { kind, key, state: 'done', n: 0, name: text(rec(list[key]).name, titleOf(key)), note: '', timber: null, at: dateOf(rec(list[key]).at), stage: '' }))),
  ];
  const sum = (list, f) => list.reduce((a, x) => a + f(x), 0), good = (rows) => ({ total: rows.length, done: rows.filter((r) => !r.open).length });
  // ordered or delivered for fewer than the design asks now: the rest has to be ordered
  const short = (l) => l.have < l.need, toOrder = stages.find((s) => s.lines.some(short)), coming = stages.find((s) => s.lines.some((l) => l.state === 'ordered'));
  return {
    stages, saw, walls: W, steps: T, gone,
    changed: sum(stages, (s) => s.changed) + [...saw, ...W, ...T].filter((r) => r.changed).length,
    totals: {
      ordered: { total: lines.length, done: sum(stages, (s) => s.ordered) }, delivered: { total: lines.length, done: sum(stages, (s) => s.delivered) },
      sawn: { total: sum(saw, (r) => r.need), done: sum(saw, (r) => Math.min(r.done, r.need)) }, walls: good(W), steps: good(T),
    },
    next: {
      step: T.find((r) => !r.done) ?? null,
      order: toOrder ? { name: toOrder.name, n: toOrder.lines.filter(short).length } : null,
      coming: coming ? { name: coming.name, n: coming.lines.filter((l) => l.state === 'ordered').length } : null,
      wall: W.find((w) => !w.done) ?? null,
      /** everything that asks for the user: what is not done, what changed and what is gone */
      left: [...lines, ...saw, ...W, ...T].filter((r) => r.open).length + gone.length,
    },
  };
}

/** The entries of one kind in the project, to write in. @param {any} project @param {Kind} kind @returns {any} */
const listOf = (project, kind) => { const P = (project.progress = rec(project.progress)); return (P[kind] = rec(P[kind])); };
/** Without a tick nothing of it stays in the project. */
function tidy(project) {
  const P = rec(project.progress);
  for (const k of Object.keys(P)) if (!Object.keys(rec(P[k])).length) delete P[k];
  if (!Object.keys(P).length) delete project.progress;
}

/** Ordered, delivered or neither. From ordered to delivered the number stays the one that was ordered. @param {any} project @param {any} row a line of siteProgress @param {string} state */
export function setGoods(project, row, state) {
  const list = listOf(project, 'goods'), n = row.state === 'open' ? row.need : row.have, note = row.note ? { note: row.note } : {}, name = row.name ? { name: row.name } : {};
  if (STATES.includes(state)) list[row.key] = { state, n, ...name, ...note };
  else if (row.note) list[row.key] = { ...name, ...note }; else delete list[row.key];
  tidy(project);
}
/** @param {any} project @param {any} row @param {string} text */
export function setNote(project, row, text) {
  const list = listOf(project, 'goods'), e = rec(list[row.key]);
  if (text.trim()) list[row.key] = { ...(row.name ? { name: row.name } : {}), ...e, note: text.trim() };
  else { delete e.note; if (!e.state) delete list[row.key]; }
  tidy(project);
}
/** A whole stage at once. A line that changed with the design is left for the user to look at. @param {any} project @param {any[]} rows @param {string} state @returns {number} lines set */
export function setStage(project, rows, state) {
  const list = rows.filter((r) => !r.changed && (state === 'ordered' ? r.state === 'open' : r.state !== 'delivered'));
  for (const r of list) setGoods(project, r, state);
  return list.length;
}
/** Pieces sawn. The number that was needed at the first piece stays beside it until all are sawn or the user has seen the change. @param {any} project @param {any} row @param {any} n */
export function setSawn(project, row, n) {
  const list = listOf(project, 'sawn'), done = whole(n);
  if (done) list[row.key] = { n: done, of: row.changed && done !== row.need ? row.was : row.need }; else delete list[row.key];
  tidy(project);
}
/** A wall frame or a step: done (on a date), or not. @param {any} project @param {'walls' | 'steps'} kind @param {any} row @param {boolean} on @param {string} [at] @param {string} [name] as the user reads it, for when the design no longer has it */
export function setDone(project, kind, row, on, at = '', name = '') {
  const list = listOf(project, kind);
  if (row.from !== undefined) delete list[row.from];
  if (on) list[row.key] = { at: dateOf(at), sig: row.sig, ...(row.n ? { n: row.n } : {}), ...(name ? { name } : {}) };
  tidy(project);
}
/** Another date; what was ticked stays what it was. @param {any} project @param {'walls' | 'steps'} kind @param {any} row @param {string} at */
export function setDate(project, kind, row, at) { const e = listOf(project, kind)[row.from]; if (e) e.at = dateOf(at); tidy(project); }
/** The user has seen the change: the tick holds for what the design asks now. @param {any} project @param {Kind} kind @param {any} row */
export function accept(project, kind, row) {
  const list = listOf(project, kind), from = row.from ?? row.key, e = list[from];
  if (e && kind === 'goods') e.n = row.need;
  if (e && kind === 'sawn') e.of = row.need;
  if (e && (kind === 'walls' || kind === 'steps')) { delete list[from]; list[row.key] = { ...e, sig: row.sig, ...(row.n ? { n: row.n } : {}) }; }
  tidy(project);
}
/** Take a thing off the list that the design no longer has. @param {any} project @param {Kind} kind @param {string} key */
export function drop(project, kind, key) { delete listOf(project, kind)[key]; tidy(project); }
