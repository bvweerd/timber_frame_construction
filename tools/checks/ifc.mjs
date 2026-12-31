// The IFC4 export (output/ifc.js): a small reader of the STEP text checks the file itself (references, ids, values) and
// measures the geometry it holds against the model, for every template.
import { project, run, cat, rules } from './shared.mjs';
import { modelIfc, ifcElements } from '../../app/js/output/ifc.js';
import { IFC_KIND } from '../../app/js/output/ifcclasses.js';
import { text, guid, real } from '../../app/js/output/stepfile.js';
import { ROLE } from '../../app/js/core/roles.js';

const TEMPLATES = Object.entries(project).filter(([, f]) => typeof f === 'function' && f.length === 0).flatMap(([k, f]) => { try { return f()?.building ? [[k, f]] : []; } catch { return []; } });

/** The arguments of an entity: numbers, '#n', strings (as written, with their quotes), nested lists. @param {string} s */
function parse(s) {
  let i = 0;
  const values = () => {
    const out = [];
    for (i++; s[i] !== ')';) {
      if (s[i] === ',') { i++; continue; }
      if (s[i] === '(') { out.push(values()); continue; }
      const m = /^(?:'(?:[^']|'')*'|#\d+|\$|\*|\.\w+\.|-?\d+\.?\d*|[A-Z]\w*(?=\())/.exec(s.slice(i, i + 9000));
      if (!m) throw new Error(`cannot read ${s.slice(i, i + 40)}`);
      i += m[0].length;
      out.push(/^-?\d/.test(m[0]) ? Number(m[0]) : /^[A-Z]/.test(m[0]) ? { type: m[0], value: values() } : m[0]);
    }
    i++;
    return out;
  };
  return values();
}

/** @param {string} ifc @returns {Map<string, { type: string, args: any[] }>} */
function read(ifc) {
  const out = new Map();
  for (const line of ifc.split('\n')) {
    const m = /^(#\d+)=([A-Z0-9]+)(\(.*\));$/.exec(line);
    if (!m) { if (line.startsWith('#')) throw new Error(`cannot read ${line.slice(0, 80)}`); continue; }
    if (out.has(m[1])) throw new Error(`${m[1]} twice`);
    out.set(m[1], { type: m[2], args: parse(m[3]) });
  }
  return out;
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Corner points of an element of the file in the axes of the model. @param {ReturnType<typeof read>} F @param {any} e */
function corners(F, e) {
  const at = (r) => /** @type {any} */ (F.get(r)).args, placed = (r, p) => {
    const [o, z, x] = at(r).map((q) => at(q)[0]), y = cross(z, x);
    return [0, 1, 2].map((i) => o[i] + p[0] * x[i] + p[1] * y[i] + p[2] * z[i]);
  };
  const outline = (r) => {
    const a = at(r);
    if (F.get(r)?.type === 'IFCRECTANGLEPROFILEDEF') return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [(i * a[3]) / 2, (j * a[4]) / 2]);
    return at(a[2])[0].slice(0, -1).map((p) => at(p)[0]);
  };
  const shape = at(at(e.args[6])[2][0]);
  let pts = shape[3].flatMap((s) => { const [profile, pos, , depth] = at(s); return outline(profile).flatMap((p) => [0, depth].map((h) => placed(pos, [p[0], p[1], h]))); });
  for (let place = e.args[5]; place !== '$'; place = at(place)[0]) pts = pts.map((p) => placed(at(place)[1], p));
  return pts;
}
const box = (pts) => [0, 1, 2].flatMap((i) => [Math.min(...pts.map((p) => p[i])), Math.max(...pts.map((p) => p[i]))]);

/** The file of one template against its model. @param {(s: string) => void} fail @param {any} r */
function against(fail, r) {
  const ifc = modelIfc(r), F = read(ifc), els = ifcElements(r.model), L = r.model.layout;
  if (/[^\n -~]/.test(ifc)) fail('a character outside ASCII');
  if (/NaN|undefined|Infinity|\[object/.test(ifc.replace(/'[0-3][\w$]{21}'/g, ''))) fail('a value that is no value');
  for (const [id, { args }] of F) for (const x of args.flat(4)) if (typeof x === 'string' && x[0] === '#' && !F.has(x)) fail(`${id} refers to ${x}, which is not there`);
  const ids = [...F.values()].filter((e) => /^'[0-3][\w$]{21}'$/.test(e.args[0])).map((e) => e.args[0]);
  if (new Set(ids).size !== ids.length) fail('a GlobalId twice');
  // every element of the model once, in one storey, where the model has it
  const built = [...F].filter(([, e]) => typeof e.args[6] === 'string' && F.get(e.args[6])?.type === 'IFCPRODUCTDEFINITIONSHAPE');
  const n = r.model.parts.filter((d) => !d.of).length + r.model.shapes.length + (L.services?.shapes.length ?? 0) + (L.windows?.length ?? 0);
  if (built.length !== n || els.length !== n) fail(`${built.length} elements in the file, ${els.length} listed, ${n} in the model`);
  const held = [...F.values()].filter((e) => e.type === 'IFCRELCONTAINEDINSPATIALSTRUCTURE').flatMap((e) => e.args[4]);
  if (held.length !== n || new Set(held).size !== n) fail(`${held.length} of ${n} elements in a storey`);
  const all = built.map(([, e]) => corners(F, e)), shown = new Set([...r.model.parts, ...r.model.shapes]);
  built.forEach(([id], i) => {
    const want = box(els[i].pieces.flatMap((d) => [...d.bottom, ...d.top])), off = Math.max(...box(all[i]).map((x, k) => Math.abs(x - want[k])));
    if (!(off < 0.4)) fail(`${id} ${els[i].d.name}: ${off.toFixed(2)} mm from the model`);
  });
  const b = box(all.filter((_, i) => shown.has(els[i].d)).flat()), w = [0, 1, 2].flatMap((i) => [r.bounds.min[i], r.bounds.max[i]]);
  if (b.some((x, i) => Math.abs(x - w[i]) > 0.4)) fail(`bounds ${b.map(Math.round)} instead of ${w.map(Math.round)}`);
  if (modelIfc(r) !== ifc) fail('not the same file twice');
  return { F, ifc };
}

const third = (k) => (fail) => { for (const [i, [name, make]] of TEMPLATES.entries()) if (i % 3 === k) against((s) => fail(`${name}: ${s}`), run(make(), cat, rules)); };

export const checks = [
  ['ifc: every template, first third', third(0)], ['ifc: every template, second third', third(1)], ['ifc: every template, last third', third(2)],
  ['ifc: classes, storeys, properties and texts', (fail) => {
    for (const r of Object.keys(ROLE)) if (!IFC_KIND[r]) fail(`role ${r} has no IFC class`);
    for (const r of Object.keys(IFC_KIND)) if (!(r in ROLE)) fail(`IFC class of an unknown role ${r}`);
    if (text("d'å \\ 😀\n") !== "'d''\\X2\\00E5\\X0\\ \\\\ \\X4\\0001F600\\X0\\\\X2\\000A\\X0\\'") fail(`text: ${text("d'å \\ 😀\n")}`);
    if (real(-0.00001) !== '0.' || real(1200) !== '1200.' || real(0.5) !== '0.5') fail('real numbers');
    if (guid('a') === guid('b') || !/^[0-3][\w$]{21}$/.test(guid('a'))) fail('guid');

    const p = project.twoStorey();
    Object.assign(p, { name: "Bo's hus på ön" }); Object.assign(p.site, { address: 'Hemliga gatan 1', builder: 'Någon Annan', property: 'Exempel 1:23' });
    const r = run(p, cat, rules), { F, ifc } = against(fail, r), of = (type) => [...F].filter(([, e]) => e.type === type);
    if (/Hemliga|gon Annan|Exempel 1:23/.test(ifc)) fail('the address, the builder or the property is in the file');
    if (!ifc.includes("'Bo''s hus p\\X2\\00E5\\X0\\ \\X2\\00F6\\X0\\n'")) fail('the name of the project');
    if (!/FILE_DESCRIPTION.*not an approved design/.test(ifc) || !/IFCPROJECT\(.*not an approved design/.test(ifc)) fail('the file does not say that it is a planning basis');
    // each stud of an upper wall in the upper storey; the rafters or trusses in the roof
    const storey = new Map(of('IFCRELCONTAINEDINSPATIALSTRUCTURE').flatMap(([, e]) => e.args[4].map((id) => [id, F.get(e.args[5])?.args[2]])));
    const built = [...F].filter(([, e]) => F.get(e.args[6])?.type === 'IFCPRODUCTDEFINITIONSHAPE'), els = ifcElements(r.model);
    const where = { stud: (d) => (r.model.layout.storeyOf[d.element.split('/')[1]] ? "'Upper floor'" : "'Ground floor'"), trussTopChord: () => "'Roof'", joist: () => "'Upper floor'", slab: () => "'Foundation'" };
    built.forEach(([id], i) => { const d = els[i].d, want = Object.hasOwn(where, d.role) && where[d.role](d); if (want && storey.get(id) !== want) fail(`${d.name} ${d.element ?? ''} in ${storey.get(id)} instead of ${want}`); });
    // load-bearing as the model says: a stud of an exterior wall is, one of a partition is not
    const sets = new Map();
    for (const [, e] of of('IFCRELDEFINESBYPROPERTIES')) { const s = F.get(e.args[5])?.args ?? []; for (const id of e.args[4]) sets.set(id, { ...sets.get(id), ...Object.fromEntries(s[4].map((q) => { const a = F.get(q)?.args ?? []; return [a[0].slice(1, -1), a[2]?.type ? a[2].value[0] : a[2]]; })) }); }
    const stud = (wall) => { const i = els.findIndex(({ d }) => d.role === 'stud' && d.element?.startsWith(`wall/${wall}/`)); return { ...sets.get(built[i][0]), d: els[i].d }; };
    const out = stud('south'), part = stud('i2');
    if (out.LoadBearing !== '.T.' || part.LoadBearing !== '.F.') fail(`load-bearing: ${out.LoadBearing} in an exterior wall, ${part.LoadBearing} in a partition`);
    if (out.StrengthClass !== "'C24'" || out.PositionNumber !== `'${out.d.pos}'` || out.Section !== `'${out.d.section}'`) fail(`properties of a stud: ${JSON.stringify({ ...out, d: 0 })}`);
    // a GlobalId stays when something else changes
    p.building.roof.overhang += 100;
    const again = read(modelIfc(run(p, cat, rules))), known = new Set([...again.values()].map((e) => e.args[0]));
    const lost = built.filter(([, e], i) => els[i].d.role === 'stud' && !known.has(e.args[0])).length;
    if (lost) fail(`${lost} studs have another GlobalId after a change of the overhang`);
    // names in the language of the app, a date when there is one; an empty model still gives a file
    const nl = modelIfc(r, { t: (s) => (s === 'Roof' ? 'Dak' : s), date: new Date('2026-12-31T10:00:00Z') });
    if (!nl.includes("'Dak'") || !nl.includes("'2026-12-31T10:00:00'")) fail('translation or date');
    read(modelIfc({ project: p, model: { parts: [], shapes: [], groups: {} } }));
  }],
];
