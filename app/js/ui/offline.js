// The app without internet: registers the service worker app/sw.js and says when a new version is there (docs/architecture.md,
// Offline). Not in Nextcloud, and on localhost only with ?offline=1, so that a developer always sees the files as they are.
import { host } from './host.js';
import { t } from './i18n.js';

const EVERY = 20 * 60000;

/** @param {{ say: (text: string, action?: [string, () => void] | null, ms?: number) => void }} page @param {{ keep: () => boolean, picture: () => boolean }} project
 * keep: save it, false when it could not; picture: there is one under the plan, which is not saved */
export async function offline({ say }, { keep, picture }) {
  const sw = navigator.serviceWorker;
  if (host || !sw) return;
  const file = new URL('../../sw.js', import.meta.url), scope = new URL('./', file).href;
  if (/^(localhost|127\..*|\[::1\])$/.test(location.hostname) && !new URLSearchParams(location.search).has('offline')) {
    const old = (await sw.getRegistrations()).find((r) => r.scope === scope);
    if (old && await old.unregister() && sw.controller) location.reload();   // this page came from the worker
    return;
  }
  const reload = () => {
    if (picture() && !confirm(t('The picture under the plan is not saved: after the reload it is gone. Your plan stays. Reload now?'))) return;
    if (keep()) location.reload(); else say(t('This browser has no room left to save: save the project to a file and delete a variant.'), null, 15000);
  };
  sw.addEventListener('message', (e) => {
    if (e.data?.offline === 'ready') say(t('From now on this app also works without internet.'));
    if (e.data?.offline === 'new') say(t('There is a new version of the app.'), [t('Reload'), reload], 30000);
  });
  sw.startMessages();
  const reg = await sw.register(file, { updateViaCache: 'none' });
  let leaving = false;
  window.addEventListener('beforeunload', () => { leaving = true; setTimeout(() => { leaving = false; }, 20000); });
  const look = async () => {
    const next = reg.installing;   // let a new version come in first
    if (next) await new Promise((done) => { next.addEventListener('statechange', () => { if (next.state !== 'installing') done(null); }); });
    // Chromium can leave it waiting for minutes behind a worker that has nothing to do, until something happens
    // (not while this page reloads: it drops a load that is under way at the change)
    for (let i = 0; reg.waiting && !leaving && i < 10; i++) { reg.waiting.postMessage({ offline: 'go' }); await new Promise((r) => { setTimeout(r, 2000); }); }
    reg.active?.postMessage({ offline: 'check' });
  };
  const again = async () => { if (navigator.onLine) try { await reg.update(); await look(); } catch { /* no network */ } };
  setInterval(again, EVERY);
  await again();
}
