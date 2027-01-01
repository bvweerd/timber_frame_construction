// The budget of the whole project: the material of the shell as the app calculates it, and the posts around it
// (rules/budget.yaml) with the amount of the user, a suggestion with a source, or nothing. A post without an amount is
// reported (`empty`), never guessed.
const amountOf = (v) => (v === null || v === '' || v === undefined || !Number.isFinite(Number(v)) ? null : Math.max(0, Number(v)));

/**
 * project.budget: { posts: { id: { amount } | { hours, rate } | { off: true } }, own: [{ id, name, amount }], contingency }
 * @param {any} p project @param {{ material: number, area: number, ground: number, trench?: number, form?: number }} result brief() of its run @param {any} rules
 */
export function budget(p, result, rules) {
  const R = rules.budget, mine = p.budget ?? {}, area = result.area, fits = (x) => !x.types || x.types.includes(p.settings?.buildingType);
  const done = new Map();
  const rows = R.posts.filter((d) => !d.per_form || result.form || mine.posts?.[d.id]).map((d) => {
    const u = mine.posts?.[d.id] ?? {}, row = { id: d.id, group: d.group, name: d.name, note: d.note ?? '', source: d.source ?? '', verify: !!d.verify, kind: d.kind ?? 'amount', hours: null, rate: null, suggestion: null, amount: null, state: 'empty' };
    if (d.kind === 'hours') {
      row.hours = amountOf(u.hours); row.rate = amountOf(u.rate) ?? d.rate;
      row.amount = row.hours === null ? null : row.hours * row.rate;
    } else {
      const base = d.percent_of ? done.get(d.percent_of.post) : null;
      row.suggestion = d.percent_of ? (base ? (base * d.percent_of.percent) / 100 + d.percent_of.plus : null)
        : fits(d) && d.per_form ? (result.form ? Math.round((d.per_form * result.form) / 1000) * 1000 : null)
        : fits(d) && d.per_m && result.trench ? Math.round((d.per_m * result.trench) / 1e6) * 1000
        : fits(d) && d.per_m2 ? Math.round((d.per_m2 * result.ground) / 1000) * 1000 : fits(d) && d.amount ? d.amount : null;
      row.amount = amountOf(u.amount) ?? row.suggestion;
    }
    row.state = u.off ? 'off' : row.amount === null ? 'empty' : (row.kind === 'hours' ? row.hours : amountOf(u.amount)) === null ? 'suggested' : 'own';
    if (row.state === 'off') row.amount = null;
    done.set(d.id, row.amount);
    return row;
  });
  const own = (Array.isArray(mine.own) ? mine.own : []).map((o) => ({ id: String(o.id), name: String(o.name ?? ''), amount: amountOf(o.amount) }));
  const sum = (list) => list.reduce((s, x) => s + (x.amount ?? 0), 0), shell = result.material;
  const percent = Math.min(100, amountOf(mine.contingency) ?? 0), subtotal = shell + sum(rows) + sum(own), plot = done.get('plot') ?? 0;
  const contingency = ((subtotal - plot) * percent) / 100, total = subtotal + contingency;
  // what a turnkey contract covers: the shell and everything built in or on it
  const house = shell + sum(rows.filter((r) => r.group === 'build' || r.group === 'install')), T = R.turnkey;
  return {
    shell, rows, own, percent, contingency, total, area, house,
    empty: rows.filter((r) => r.state === 'empty').length + own.filter((o) => o.amount === null).length,
    suggested: rows.filter((r) => r.state === 'suggested').length,
    turnkey: fits(T) ? Math.round((T.per_m2 * area) / 10000) * 10000 : null,
  };
}
