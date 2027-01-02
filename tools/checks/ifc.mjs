// The IFC4 export (output/ifc.js): a small reader of the STEP text checks the file itself (references, ids, values) and
// measures the geometry it holds against the model, for every template.
import fs from 'node:fs';
import { project, run, cat, rules } from './shared.mjs';
import { modelIfc, ifcElements, ifcState } from '../../app/js/output/ifc.js';
import { IFC_KIND, kindOf } from '../../app/js/output/ifcclasses.js';
import { text, guid, real } from '../../app/js/output/stepfile.js';
import { ROLE } from '../../app/js/core/roles.js';
import { fileName } from '../../app/js/ui/common/cloud.js';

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

/** The properties of every element, beside the part of the model it is. @param {any} r @param {ReturnType<typeof read>} [F] @returns {{ d: any, p: Record<string, any> }[]} */
function partProps(r, F = read(modelIfc(r))) {
  const sets = new Map(), built = [...F].filter(([, e]) => F.get(e.args[6])?.type === 'IFCPRODUCTDEFINITIONSHAPE'), els = ifcElements(r.model);
  for (const e of F.values()) if (e.type === 'IFCRELDEFINESBYPROPERTIES') {
    const values = Object.fromEntries((F.get(e.args[5])?.args[4] ?? []).map((q) => { const a = F.get(q)?.args ?? []; return [a[0].slice(1, -1), a[2]?.type ? a[2].value[0] : a[2]]; }));
    for (const id of e.args[4]) sets.set(id, { ...sets.get(id), ...values });
  }
  return built.map(([id], i) => ({ d: els[i].d, p: sets.get(id) ?? {} }));
}

const third = (k) => (fail) => { for (const [i, [name, make]] of TEMPLATES.entries()) if (i % 3 === k) against((s) => fail(`${name}: ${s}`), run(make(), cat, rules)); };

export const checks = [
  ['ifc: every template, first third', third(0)], ['ifc: every template, second third', third(1)], ['ifc: every template, last third', third(2)],
  ['ifc: classes, storeys, properties and texts', (fail) => {
    for (const r of Object.keys(ROLE)) if (!IFC_KIND[r]) fail(`role ${r} has no IFC class`);
    for (const r of Object.keys(IFC_KIND)) if (!(r in ROLE)) fail(`IFC class of an unknown role ${r}`);
    if (text("d'å \\ 😀\n") !== "'d''\\X2\\00E5\\X0\\ \\\\ \\X4\\0001F600\\X0\\\\X2\\000A\\X0\\'") fail(`text: ${text("d'å \\ 😀\n")}`);
    for (const x of [NaN, Infinity]) { let thrown = false; try { real(x); } catch { thrown = true; } if (!thrown) fail(`${x} is written as a number`); }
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
    // load-bearing as the model says: a stud of an exterior wall is; one of a partition braces the house, and the file does not say that it carries nothing
    const props = partProps(r, F), stud = (wall) => { const x = /** @type {any} */ (props.find(({ d }) => d.role === 'stud' && d.element?.startsWith(`wall/${wall}/`))); return { ...x.p, d: x.d }; };
    const out = stud('south'), part = stud('i2');
    if (out.LoadBearing !== '.T.' || part.LoadBearing !== undefined || out.Bracing !== '.T.' || part.Bracing !== '.T.') fail(`load-bearing/bracing: ${out.LoadBearing}/${out.Bracing} in an exterior wall, ${part.LoadBearing}/${part.Bracing} in a partition`);
    if (out.StrengthClass !== "'C24'" || out.PositionNumber !== `'${out.d.pos}'` || out.Section !== `'${out.d.section}'`) fail(`properties of a stud: ${JSON.stringify({ ...out, d: 0 })}`);
    // a GlobalId stays when something else changes; more overhang is more load, so a few studs under the headers may move: those are others
    p.building.roof.overhang += 100;
    const next = run(p, cat, rules), again = read(modelIfc(next)), known = new Set([...again.values()].map((e) => e.args[0])), place = (d) => `${d.element} ${d.mid.map(Math.round)}`, there = new Set(next.model.parts.map(place));
    const stay = built.filter((x, i) => els[i].d.role === 'stud' && there.has(place(els[i].d))), lost = stay.filter(([, e]) => !known.has(e.args[0])).length;
    if (stay.length < 0.9 * els.filter(({ d }) => d.role === 'stud').length) fail(`only ${stay.length} studs stay in their place: this check has lost its reason`);
    if (lost) fail(`${lost} studs have another GlobalId after a change of the overhang`);
    // names in the language of the app, a date when there is one; an empty model still gives a file
    const nl = modelIfc(r, { t: (s) => (s === 'Roof' ? 'Dak' : s), date: new Date('2026-12-31T10:00:00Z') });
    if (!nl.includes("'Dak'") || !nl.includes("'2026-12-31T10:00:00'")) fail('translation or date');
    read(modelIfc({ project: p, model: { parts: [], shapes: [], groups: {} } }));
  }],
  ['ifc: what braces the house is said, never "carries nothing"', (fail) => {
    const house = (/** @type {any} */ change = {}) => { const p = project.referenceHouse(); Object.assign(p.building, change); return run(p, cat, rules); };
    const all = house(), props = partProps(all);
    const sheets = props.filter(({ d }) => d.braces);
    if (!sheets.some(({ d }) => d.role === 'plasterboard') || !sheets.some(({ d }) => d.role !== 'plasterboard')) fail('no racking sheets of both kinds in the reference house');
    for (const { d, p } of props) if (p.Bracing === '.T.' && p.LoadBearing === '.F.') fail(`${d.name} braces and "carries nothing"`);
    for (const { d, p } of sheets) if (all.model.layout.racking[d.braces] && p.Bracing !== '.T.') fail(`${d.name} on wall ${d.braces}: Bracing ${p.Bracing}`);
    // the calculation leaves the partitions out when the user says so; then the file does too
    const out = house({ innerBracing: false, sheathing: 'none' }), without = partProps(out), inner = without.filter(({ d }) => d.element?.startsWith('wall/i2/') && d.role === 'stud');
    if (!inner.length || inner.some(({ p }) => p.Bracing !== '.F.' || p.LoadBearing !== '.F.')) fail(`a partition left out of the calculation: ${JSON.stringify(inner[0]?.p)}`);
    const worst = (r) => Math.max(...r.model.strength.filter((x) => x.kind === 'racking').map((x) => x.utilisation));
    if (!(worst(out) > worst(all))) fail('the partitions do not count in the calculation: this check has lost its reason');
    // under a tie roof the app does not calculate the upper storey: it says nothing of its partitions there
    const tie = run(project.storeyAndHalfTie(), cat, rules);
    for (const { d, p } of partProps(tie)) { const w = d.braces ?? d.element?.split('/')[1]; if (w && tie.model.layout.storeyOf[w] && p.LoadBearing === '.F.' && (d.braces || d.element.split('/')[2] === 'partition')) { fail(`${d.name} of ${w}, not calculated, "carries nothing"`); break; } }
  }],
  ['ifc: open errors are in the file, an empty model is refused', (fail) => {
    const p = project.referenceHouse(); Object.assign(p.building.roof, { structure: 'site_truss', trussSupport: 'interior' });
    const r = run(p, cat, rules), errors = r.model.messages.filter((m) => m.type === 'error'), warnings = r.model.messages.filter((m) => m.type === 'warning');
    if (!errors.length || !warnings.length) { fail('the example has no error or no warning any more'); return; }
    const { F, ifc } = against(fail, r), said = `Open errors in the checks of the app: ${errors.length}.`;
    for (const type of ['IFCPROJECT', 'IFCBUILDING']) if (![...F.values()].find((e) => e.type === type)?.args[3].includes(said)) fail(`${type} does not say it`);
    if (!/FILE_DESCRIPTION.*Open errors in the checks of the app: [1-9]/.test(ifc)) fail('FILE_DESCRIPTION does not say it');
    const set = [...F.values()].find((e) => e.type === 'IFCPROPERTYSET' && e.args[2] === "'TimberFrame_Checks'"), names = set?.args[4].map((q) => F.get(q)?.args[0]) ?? [];
    if (names.filter((n) => /^'Error\d/.test(n)).length !== errors.length || names.filter((n) => /^'Warning\d/.test(n)).length !== warnings.length) fail(`the texts of the messages: ${names}`);
    if (!modelIfc(r, { tm: () => 'VERTAALD' }).includes("IFCTEXT('VERTAALD')")) fail('the messages are not translated');
    if (ifcState(r).empty || ifcState(r).errors !== errors.length) fail(`state ${JSON.stringify(ifcState(r))}`);
    const none = project.referenceHouse(); Object.assign(none.building, { walls: [], openings: [], rooms: [] });
    if (!ifcState(run(none, cat, rules)).empty || !ifcState(null).empty) fail('an empty model is not refused');
  }],
  ['ifc: names in Dutch and Swedish; a part of an unknown kind; file names', (fail) => {
    const words = { Window: 'Raam', Door: 'Deur', 'Roof window': 'Dakraam' }, r = run(project.referenceHouse(), cat, rules);
    const nl = modelIfc(r, { t: (s) => words[s] ?? s });
    if (!nl.includes("'Raam w1'") || !nl.includes("'Deur d1'") || /'(Window|Door) \w+'/.test(nl)) fail('windows and doors keep the English word');
    // a role this export does not know: a proxy of which nothing is claimed, no crash
    for (const role of ['sauna bench', 'constructor']) {
      const stud = r.model.parts.find((d) => d.role === 'stud'), strange = Object.assign(Object.create(Object.getPrototypeOf(stud)), stud, { role, name: 'Strange part' });
      const x = { ...r, model: { ...r.model, parts: [strange], shapes: [] } }, F = read(modelIfc(x)), e = [...F.values()].find((y) => y.args[2] === "'Strange part'");
      if (e?.type !== 'IFCBUILDINGELEMENTPROXY') fail(`role ${role}: ${e?.type}`);
      const q = partProps(x).find(({ d }) => d === strange)?.p; if (q?.LoadBearing || q?.Bracing) fail(`role ${role}: ${JSON.stringify(q)}`);
    }
    if (fileName('Hus på ön', '.ifc') !== 'Hus på ön.ifc' || fileName('', '.ifc') !== 'Plan.ifc' || fileName('a/b', '-plan.dxf') !== 'a-b-plan.dxf') fail('file names');
    if (fileName('😀'.repeat(200), '.ifc') !== `${'😀'.repeat(61)}.ifc` || !fileName(`${'a'.repeat(119)}😀b`, '').isWellFormed()) fail('a file name with half a character');
    for (const f of ['files', 'purchasetab']) if (/download\(`/.test(fs.readFileSync(new URL(`../../app/js/ui/${f}.js`, import.meta.url), 'utf8'))) fail(`${f}.js makes a file name of its own`);
  }],
  ...[1, 2, 3].map((n) => /** @type {[string, (fail: (s: string) => void) => void]} */ ([`ifc: an unfinished plan with ${n} exterior wall${n > 1 ? 's' : ''}: only parts with a shape`, (fail) => {
    let left = 0;
    for (const [name, make] of TEMPLATES) {
      const p = make(); if (!p.building.walls) continue;   // the shed
      p.building.walls = p.building.walls.slice(0, n); p.building.openings = [];
      const r = run(p, cat, rules), state = ifcState(r); if (!r.model || state.empty) continue;
      const F = read(modelIfc(r)), built = [...F.values()].filter((e) => F.get(e.args[6])?.type === 'IFCPRODUCTDEFINITIONSHAPE').length;
      left += state.leftOut;
      if (built !== ifcElements(r.model).length) fail(`${name}: ${built} elements in the file`);
      for (const e of F.values()) {
        if (e.type === 'IFCDIRECTION' && !e.args[0].every(Number.isFinite)) { fail(`${name}: a direction ${e.args[0]}`); break; }
        if (e.type === 'IFCPOLYLINE' && new Set(e.args[0]).size < 3) { fail(`${name}: an outline of ${e.args[0].length} points`); break; }
      }
      const q = [...F.values()].find((e) => e.type === 'IFCPROPERTYSINGLEVALUE' && e.args[0] === "'LeftOut'")?.args[2].value[0];
      if (q !== state.leftOut) fail(`${name}: ${state.leftOut} parts left out, the file says ${q}`);
    }
    if (n === 2 && !left) fail('no part without a shape any more: this check has lost its reason');
  }])),
  ['ifc: a carport has columns, braces and pads; a crawl space strips', (fail) => {
    const n = (make) => { const c = {}; for (const { d } of ifcElements(run(make(), cat, rules).model)) { const k = kindOf(d); c[`${k.cls}.${k.type}`] = (c[`${k.cls}.${k.type}`] ?? 0) + 1; } return c; };
    const c = n(project.carport), h = n(project.crawlHouse);
    if (!c['IfcColumn.COLUMN'] || !c['IfcMember.BRACE'] || !c['IfcFooting.PAD_FOOTING'] || c['IfcFooting.STRIP_FOOTING'] || c['IfcBuildingElementProxy.NOTDEFINED']) fail(`carport: ${JSON.stringify(c)}`);
    if (!h['IfcFooting.STRIP_FOOTING']) fail('a crawl space without strip footings');
  }],
  ['ifc: a wind barrier is a board or a foil', (fail) => {
    const p = project.referenceHouse(), r = run(p, cat, rules), F = read(modelIfc(r)), els = ifcElements(r.model), built = [...F.values()].filter((e) => F.get(e.args[6])?.type === 'IFCPRODUCTDEFINITIONSHAPE'), name = cat.material('wind_barrier_gypsum_9').name;
    const barriers = built.map((e, i) => ({ e, d: els[i].d })).filter(({ d }) => d.role === 'windBarrier'), boards = barriers.filter(({ d }) => d.braces);
    if (!boards.length || boards.some(({ e }) => e.type !== 'IFCPLATE' || e.args[2] !== text(name))) fail(`bracing boards: ${boards[0]?.e.type} ${boards[0]?.e.args[2]}`);
    if (![...F.values()].some((e) => e.type === 'IFCMATERIAL' && e.args[0] === text(name))) fail('the material of the board');
    if (barriers.some(({ e, d }) => d.t > 2 && e.type !== 'IFCPLATE')) fail('a board as a membrane');
    const foil = { ...boards[0].d, t: 0.2, board: undefined, braces: undefined };
    if (kindOf(foil).type !== 'MEMBRANE' || kindOf({ ...foil, t: 9 }).cls !== 'IfcPlate') fail('a foil is a membrane, a sheet of 9 mm a plate');
  }],
  ['ifc: a message about one of two rooms with the same name does not name the other', (fail) => {
    const p = project.twoStorey(), rooms = [p.building, ...p.building.storeys].flatMap((s) => s.rooms);
    rooms.forEach((x, i) => { x.name = i ? 'Zq' : '06123450'; });
    p.building.openings = p.building.openings.filter((o) => !/^[ij]/.test(o.wall));   // no inner doors: messages about single rooms
    const file = modelIfc(run(p, cat, rules)), said = file.split('\n').filter((l) => /no door in its walls/.test(l));
    if (!said.length) fail('no message about a room without a door: this check has lost its reason');
    const wrong = said.find((l) => rooms.slice(1).some((x) => l.includes(` ${x.id} (`)));
    if (wrong) fail(`names one room of several: ${wrong}`);
    if (/\bZq\b|06123450/.test(file)) fail('a typed name in the file');
  }],
  ['ifc: the names the user gave the rooms stay out of the file', (fail) => {
    const p = project.twoStorey(); let i = 0;
    for (const s of [p.building, ...p.building.storeys]) for (const x of s.rooms) x.name = i++ % 2 ? `Zqåra ${i} (barn)` : `Zqåra ${i}`;
    for (const s of [p.building, ...p.building.storeys]) for (const o of s.openings) if (o.kind === 'window') o.width = 400;   // too little daylight: a warning with rooms
    const r = run(p, cat, rules), told = r.model.messages.filter((m) => m.type !== 'info' && m.text.includes('Zqåra'));
    if (!told.length) { fail('no warning names a room any more: this check has lost its reason'); return; }
    const ifc = modelIfc(r); if (/Zq\\X2|\(barn\)|§/.test(ifc)) fail('the name of a room is in the file');
    if (!/(Bedroom|Living room|Bathroom|Kitchen|Hall)[\w ]* \w*r\d/.test(ifc)) fail('the room is not named by its use and id');
  }],
];
