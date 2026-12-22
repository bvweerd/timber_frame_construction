// The model is plain data (core/model.js): it can be cloned (the worker posts it), it is frozen, and the form of every
// template has no choice without a name.
import { rules, project, run, cat } from './shared.mjs';
import { formHtml } from '../../app/js/ui/form.js';

const templates = () => Object.entries(project).filter(([, f]) => typeof f === 'function' && !f.length).map(([k, f]) => { try { return [k, f()]; } catch { return [k, null]; } }).filter(([, p]) => p?.building);

export const checks = [
  ['the model is plain, frozen data', (fail) => {
    for (const [name, p] of templates()) {
      const { model } = run(p, cat, rules);
      if (!Object.isFrozen(model)) fail(`${name}: the model is not frozen`);
      try { structuredClone(model); } catch (e) { fail(`${name}: the model cannot be cloned (${e.message})`); }
    }
  }],
  ['the form has no choice without a name', (fail) => {
    for (const [name, p] of templates()) for (const m of formHtml({ project: p, rules, headerChoices: ['auto'], templates: [['house', 'House']], permitOpen: false }).matchAll(/<option value="([^"]*)"[^>]*>\s*(undefined|\[object Object\])?\s*<\/option>/g)) fail(`${name}: the form offers "${m[1]}" without a name`);
  }],
];
