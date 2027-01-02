// The page around the parts: the menus of the bar, the bar at the bottom of a phone (plan, settings or results: one at a
// time), the badge with what is to be solved, and messages with Undo.
import { t } from './i18n.js';
import { menu, toast, toastUndo } from './common/shell.js';
import { offerInstall } from './common/install.js';

const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

/** @param {{ openTab: (name: string) => void, undo: () => void, step: () => any }} o step: the last step of the undo list */
export function chrome({ openTab, undo, step }) {
  const chosen = (b) => { if (b.dataset.tabOf) openTab(b.dataset.tabOf); };
  menu($('#menu'), chosen); menu($('#out'), chosen); offerInstall($('#install'));
  document.addEventListener('pointerdown', (e) => { for (const d of /** @type {NodeListOf<HTMLDetailsElement>} */ (document.querySelectorAll('details.layers[open], details.menu[open]'))) if (!d.contains(/** @type {Node} */ (e.target))) d.open = false; });

  /** Phone: the part of the page that shows. @param {string} name views, form or output */
  const part = (name) => {
    const main = $('main');
    if (main.dataset.part === name) return;
    main.dataset.part = name;
    for (const b of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.parts [data-part]'))) b.setAttribute('aria-pressed', String(b.dataset.part === name));
    if (window.innerWidth < 900) window.scrollTo(0, 0);
  };
  $('.parts').addEventListener('click', (e) => { const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-part]')); if (b) part(b.dataset.part ?? 'views'); });

  return {
    part, say: toast,
    /** What was done, with Undo as long as nothing came after it. @param {string} text */
said: (text) => toastUndo(text, t('Undo'), { last: step, undo }),
    /** @param {number} errors @param {number} warnings */
    count: (errors, warnings) => { const b = $('#part-count'); b.hidden = !(errors + warnings); b.textContent = String(errors || warnings); b.classList.toggle('error', errors > 0); },
  };
}
