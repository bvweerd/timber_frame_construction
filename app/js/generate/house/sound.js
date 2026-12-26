// Sound between the rooms of one house (rules/physics.yaml sound): BBR sets nothing between the rooms of one dwelling,
// so the app gives estimates from tabled build-ups of the same kind and says where a quiet room (a bedroom) lies
// beside a loud one behind a wall that lets more through than a family usually wants. Not SS-EN ISO 12354.

const inside = (p, poly) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if ((b > p[1]) !== (d > p[1]) && p[0] < ((c - a) * (p[1] - b)) / (d - b) + a) r = !r; } return r; };

/** The interior walls of a level with the rooms either side, sampled at several places along each wall. */
function sides(walls, rooms) {
  return walls.filter((w) => !w.exterior).flatMap((w) => {
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (L < 300) return [];
    const u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], n = [-u[1], u[0]], pairs = new Map();
    for (let s = 250; s < L - 200; s += 400) {
      const p = [w.a[0] + u[0] * s, w.a[1] + u[1] * s], at = (k) => rooms.find((r) => r.poly && inside([p[0] + n[0] * k, p[1] + n[1] * k], r.poly));
      const A = at(200), B = at(-200); if (A && B && A !== B) pairs.set(`${A.id}|${B.id}`, [A, B]);
    }
    return [...pairs.values()].map(([A, B]) => ({ w, A, B }));
  });
}

/** Estimates of the sound insulation, and a word where a bedroom lies beside a loud room behind a light wall. @param {any} h */
export function soundChecks(h) {
  const { b, rules, project } = h, S = rules.physics.sound; if (!S) return null;
  const B = project.building, levels = [{ walls: B.walls ?? [], rooms: B.rooms ?? [], def: B.buildUps?.interior }, ...(B.storeys ?? []).map((s) => ({ walls: s.walls ?? [], rooms: s.rooms ?? [], def: B.buildUps?.interior }))];
  const weak = [];
  for (const lv of levels) for (const { w, A, B: C } of sides(lv.walls.filter((x) => !x.beam), lv.rooms)) {
    const bu = w.buildUp ?? lv.def ?? 'interior_70', Rw = S.walls[bu]; if (Rw == null) continue;
    const quiet = [A, C].some((r) => S.quiet.includes(r.type)), loud = [A, C].some((r) => S.loud.includes(r.type));
    if (quiet && loud && Rw < Math.max(...Object.values(S.walls))) weak.push(`${w.id} (${A.name ?? A.id} | ${C.name ?? C.id})`);
  }
  const ch = project.building.floorCeiling === 'channel', fl0 = h.floor && !h.floor.attic ? S.floor : null, fl = fl0 && ch ? { ...fl0, ...fl0.channel } : fl0, out = { walls: weak, floor: fl ? { Rw: fl.Rw - S.flanking_db, Lnw: fl.Lnw + 3 } : null };
  const wallTxt = Object.entries(S.walls).map(([k, v]) => `${k.replace('interior_', '')} mm studs R'w ≈ ${v - S.flanking_db} dB`).join(', ');
  b.infoLine('Sound between rooms (estimate)', `walls: ${wallTxt}${out.floor ? `; floor between the storeys R'w ≈ ${out.floor.Rw} dB, L'n,w ≈ ${out.floor.Lnw} dB ${ch ? ' on resilient channels' : ` (on resilient channels ≈ ${fl0.channel.Rw - S.flanking_db} / ${fl0.channel.Lnw + 3} dB)`}` : ''} – tabled build-ups, not a calculation; BBR asks nothing between the rooms of one dwelling`);
  if (weak.length) b.message('info', `Sound: a bedroom beside a bathroom, WC, kitchen or living room behind a 70 mm wall (${weak.join(', ')}): about R'w ${S.walls.interior_70 - S.flanking_db} dB. The 95 mm interior wall, or a second layer of plasterboard on one side, makes it quieter (practice; BBR asks nothing between rooms of one dwelling).`, 'sound.wall');
  if (out.floor && out.floor.Lnw > S.wanted.step) b.message('info', `Sound: footsteps upstairs come through a light floor (L'n,w ≈ ${out.floor.Lnw} dB). Resilient channels (akustikprofil) under the joists instead of the battens (Building: ceiling under the floor), or a floating floor, give about ${fl0.channel.Lnw + 3} dB (practice; BBR asks nothing between rooms of one dwelling).`, 'sound.floor');
  return out;
}
