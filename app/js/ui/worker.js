// The pipeline in a module worker, so the page stays responsive while a house is generated (run() needs no DOM).
// The page posts the catalogue and the rules once ({ init }), then a project per change ({ id, project }); the
// result goes back as plain data (structured clone) without the catalogue, and the page gives the model its
// Builder methods and its catalogue again (main.js `rehydrate`).
import { Catalog } from '../core/catalog.js';
import { run } from '../analysis/index.js';

/** @type {Catalog | null} */ let cat = null;
/** @type {any} */ let rules = null;

self.onmessage = (e) => {
  const m = e.data;
  if (m.init) { cat = new Catalog(m.init.timber, m.init.fasteners, m.init.materials); rules = m.init.rules; return; }
  try {
    const res = run(m.project, /** @type {Catalog} */ (cat), rules);
    // the catalogue and the project are the page's own: not sent back
    const model = /** @type {any} */ (res.model);
    delete model.cat;
    self.postMessage({ id: m.id, res: { ...res, project: null } });
  } catch (err) {
    self.postMessage({ id: m.id, error: String(/** @type {any} */ (err)?.stack ?? err) });
  }
};
