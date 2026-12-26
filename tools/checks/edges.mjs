// Corners of the generators that once gave an error or a warning a builder would not understand (2026-12-26).
import { cat, rules, project, run } from './shared.mjs';

const model = (p) => run(p, cat, rules).model;
const wrong = (m) => m.messages.filter((x) => x.type !== 'info' && !/^(rooms|windows)\./.test(x.code ?? '')).map((x) => x.text);

export const checks = [
  ['the sloping plate of a deep gable joins over a stud', (fail) => {
    const p = project.storeyAndHalfAttic(), B = p.building, far = (v) => (Math.abs(v) === 4200 ? Math.sign(v) * 4700 : v);
    for (const w of [...B.walls, ...B.storeys[0].walls]) { w.a = [w.a[0], far(w.a[1])]; w.b = [w.b[0], far(w.b[1])]; }
    for (const r of [...B.rooms, ...B.storeys[0].rooms]) r.poly = r.poly.map(([x, y]) => [x, far(y)]);
    for (const t of wrong(model(p))) fail(t);
  }],
  ['the loft ladder of a two-storey house does not come down in the stairs opening', (fail) => {
    for (const side of [undefined, 'all']) {
      const p = project.twoStorey(); p.building.roof.loft = side ? { side } : true;
      const m = model(p), st = p.building.storeys[0].stairs, l = m.layout.loftHatch.ladder, xs = l.map((q) => q[0]), ys = l.map((q) => q[1]);
      if (Math.max(...xs) > st.x0 && Math.min(...xs) < st.x1 && Math.max(...ys) > st.y0 && Math.min(...ys) < st.y1) fail(`the ladder over the stairs: ${JSON.stringify(l)}`);
      for (const t of wrong(m)) fail(t);
    }
  }],
];
