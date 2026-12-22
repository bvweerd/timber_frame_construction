// The coloured elevations and the electrical points of the floor plan: what is drawn lies where the model has it.
import fs from 'node:fs';
import { cat, rules, project, run } from './shared.mjs';
import { elevationDrawing, openingQuads } from '../../app/js/output/elevation.js';
import { planDrawing } from '../../app/js/output/plandrawing.js';
import { viewFrame } from '../../app/js/output/project2d.js';
import { ROLE } from '../../app/js/core/roles.js';
import { colourOf } from '../../app/js/core/model.js';
import { fromProject } from '../../app/js/import/electrical.js';

const span = (list) => [Math.min(...list), Math.max(...list)];

export const checks = [
  ['openings and ground of the shed', (fail) => {
    const { model } = run(project.gardenShed(), cat, rules), quads = openingQuads(model, viewFrame('S'));
    if (!quads.length) fail('elevation of the shed: no openings');
    for (const { o, corners } of quads) {
      const unit = [...model.parts, ...model.shapes].find((d) => new RegExp(`^(Door|Window) ${o.id}\\b`).test(d.name));
      const [a0, a1] = span([...unit.bottom, ...unit.top].map((p) => p[2])), [b0, b1] = span(corners.map((p) => p[2]));
      if (a0 < b0 - 1 || a1 > b1 + 1) fail(`elevation of the shed: ${o.id} drawn at ${b0}–${b1}, built at ${a0}–${a1}`);
    }
    const piers = model.shapes.filter((d) => d.role === ROLE.pier).flatMap((d) => [...d.bottom, ...d.top]).map((p) => p[2]);
    if (Math.min(...piers) !== model.layout.groundZ) fail(`elevation of the shed: ground at ${model.layout.groundZ}, piers from ${Math.min(...piers)}`);
  }],
  ['no rafter in front of the roof', (fail) => {
    const { model } = run(project.storeyAndHalfTie(), cat, rules);
    for (const dir of ['S', 'N']) {
      const F = viewFrame(dir), rafter = model.parts.find((d) => d.role === ROLE.rafter), roof = model.shapes.find((d) => d.role === ROLE.roofCovering && d.n[1] * F.n[1] > 0.05);
      // the polygons in the order they are painted: no timber on top halfway up a piece of the roof
      const drawn = [...elevationDrawing(model, dir).matchAll(/<polygon points="([^"]*)" fill="([^"]*)"/g)].map(([, pts, fill]) => {
        const P = pts.split(' ').map((q) => q.split(',').map(Number)), x = span(P.map((q) => q[0])), y = span(P.map((q) => q[1]));
        return { fill, x, y };
      });
      const at = (x, y) => drawn.findLast((d) => x > d.x[0] && x < d.x[1] && y > d.y[0] && y < d.y[1]), wood = colourOf(model, rafter), strips = drawn.filter((d) => d.fill === colourOf(model, roof));
      const bare = strips.filter((r) => { for (let x = r.x[0] + 0.7; x < r.x[1]; x += 0.7) if (at(x, (r.y[0] + r.y[1]) / 2)?.fill === wood) return true; return false; });
      if (!strips.length || bare.length) fail(`elevation ${dir}: rafters painted over ${bare.length} of ${strips.length} pieces of the roof`);
    }
  }],
  ['every ceiling box is drawn on its floor plan', (fail) => {
    const doc = JSON.parse(fs.readFileSync(new URL('../fixtures/two-storey-electrical.json', import.meta.url), 'utf8'));
    const { model } = run(fromProject(doc, { buildUps: rules.buildUps }).project, cat, rules);
    for (const storey of [0, 1]) {
      const n = model.electrical.ceiling.filter((x) => x.storey === storey).length, drawn = planDrawing(model, (s) => s, { storey }).split('class="ceiling-box"').length - 1;
      if (!n || n !== drawn) fail(`floor plan ${storey}: ${drawn} of ${n} ceiling boxes drawn`);
    }
  }],
];
