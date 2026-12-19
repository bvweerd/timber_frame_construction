// Framing mode in the tab Wall drawings (docs/plan.md phase 5): click a stud to remove or move it, click between
// studs to add a stud or a noggin. Every edit is a pin in project.pins; the generators apply it on every run and
// report it (applied, rejected with the rule, or unused) – the pin is never dropped or quietly undone.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const KIND = { 'stud.remove': 'stud removed', 'stud.move': 'stud moved', 'stud.add': 'stud added', noggin: 'noggin' };

/** The panel above the drawings: what is selected and the list of pins. */
export function framingPanel(project, res, sel, t) {
  if (project.kind !== 'house') return '';
  const L = res.model.layout, report = res.model.pinReport ?? {};
  let act = `<p class="small">${t('Framing mode: click a stud to remove or move it; click between studs to add a stud or a noggin. Each edit is a pin that survives a new run.')}</p>`;
  if (sel?.stud) {
    const pin = project.pins.find((p) => p.wall === sel.wall && ((p.kind === 'stud.move' && p.to === sel.u0) || (p.kind === 'stud.add' && p.u === sel.u0)));
    act = `<div class="framing-sel"><b>${t('Stud')} ${t('wall')} ${esc(sel.wall)}, u ${Math.round(sel.u0 - L.frames[sel.wall][0])}</b>
      ${pin ? `<button data-pin-del="${esc(pin.id)}">${t('Undo this pin')}</button>` : `<button data-frame="remove">${t('Remove stud')}</button>`}
      <label>${t('Move by (mm)')} <input id="frame-move" type="number" step="10" value="100"></label> <button data-frame="move">${t('Move')}</button></div>`;
  } else if (sel) {
    act = `<div class="framing-sel"><b>${t('wall')} ${esc(sel.wall)}, u ${Math.round(sel.u - L.frames[sel.wall][0])}, z ${Math.round(sel.z)}</b>
      <button data-frame="add">${t('Add stud here')}</button> <button data-frame="noggin">${t('Add noggin here')}</button></div>`;
  }
  const rows = project.pins.map((p) => `<tr class="${report[p.id] === 'applied' ? '' : 'fail'}"><td>${esc(p.id)}</td><td>${t(KIND[p.kind] ?? p.kind)}</td><td>${esc(p.wall)}</td><td class="n">${Math.round(p.u - (L.frames[p.wall]?.[0] ?? 0))}${p.kind === 'stud.move' ? ` → ${Math.round(p.to - (L.frames[p.wall]?.[0] ?? 0))}` : ''}${p.kind === 'noggin' ? ` · z ${Math.round(p.z)}` : ''}</td><td>${t(report[p.id] ?? '')}</td><td><button data-pin-del="${esc(p.id)}" title="${t('Remove')}">×</button></td></tr>`);
  const list = rows.length ? `<table class="openings pins"><thead><tr><th></th><th>${t('Pin')}</th><th>${t('Wall')}</th><th>u</th><th>${t('Status')}</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table>` : '';
  return `<div class="framing">${act}${list}</div>`;
}

/**
 * Wire the clicks. host: the tab element; ctx: { project(), res(), change(), update(), t }
 * @param {HTMLElement} host
 */
export function attachFraming(host, ctx) {
  let sel = null;
  const render = () => { if (!ctx.res()) return; const p = host.querySelector('.framing-host'); if (p) p.innerHTML = framingPanel(ctx.project(), ctx.res(), sel, ctx.t); };
  const nextId = () => { const ids = new Set(ctx.project().pins.map((p) => p.id)); let i = 1; while (ids.has(`pin${i}`)) i++; return `pin${i}`; };
  host.addEventListener('click', (e) => {
    const el = /** @type {HTMLElement} */ (e.target);
    const P = ctx.project();
    if (el.dataset.pinDel) { ctx.change(); P.pins = P.pins.filter((p) => p.id !== el.dataset.pinDel); sel = null; ctx.update(); return; }
    if (el.dataset.frame && sel) {
      const L = ctx.res().model.layout, layer = L.refLayer[sel.wall], id = nextId();
      const pin = el.dataset.frame === 'remove' ? { id, kind: 'stud.remove', wall: sel.wall, layer, u: sel.u0 }
        : el.dataset.frame === 'move' ? { id, kind: 'stud.move', wall: sel.wall, layer, u: sel.u0, to: Math.round(sel.u0 + Number(/** @type {HTMLInputElement} */ (host.querySelector('#frame-move')).value || 0)) }
          : el.dataset.frame === 'add' ? { id, kind: 'stud.add', wall: sel.wall, layer, u: Math.round(sel.u - 22.5) }
            : { id, kind: 'noggin', wall: sel.wall, layer, u: Math.round(sel.u), z: Math.round(sel.z - 22.5) };
      ctx.change(); P.pins.push(pin); sel = null; ctx.update(); return;
    }
    const svg = /** @type {SVGSVGElement} */ (el.closest('svg.wall-drawing'));
    if (!svg || P.kind !== 'house') return;
    const d = svg.dataset, pt = svg.createSVGPoint();
    pt.x = /** @type {MouseEvent} */ (e).clientX; pt.y = /** @type {MouseEvent} */ (e).clientY;
    const q = pt.matrixTransform(svg.getScreenCTM().inverse()), s = Number(d.s), pad = Number(d.pad);
    const u = Number(d.f0) + (q.x - pad) / s, z = Number(d.ztop) - (q.y - pad) / s;
    sel = el.dataset.role === 'stud' ? { wall: d.wall, stud: true, u0: Number(el.dataset.u0) } : { wall: d.wall, u, z };
    render();
    host.querySelector('.framing-host')?.scrollIntoView({ block: 'nearest' });
  });
  return { render, clear: () => { sel = null; } };
}
