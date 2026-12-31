// The app without internet: registers the service worker app/sw.js and says when a new version is there (docs/architecture.md,
// Offline). Not in Nextcloud, and on localhost only with ?offline=1, so that a developer always sees the files as they are.
import { host } from './host.js';
import { t } from './i18n.js';

const EVERY = 20 * 60000;

/** @param {{ say: (text: string, action?: [string, () => void] | null, ms?: number) => void }} page @param {() => boolean} keep save the project; false: it could not */
export async function offline({ say }, keep) {
  const sw = navigator.serviceWorker;
  if (host || !sw) return;
  const file = new URL('../../sw.js', import.meta.url), scope = new URL('./', file).href;
  if (/^(localhost|127\..*|\[::1\])$/.test(location.hostname) && !new URLSearchParams(location.search).has('offline')) {
    const old = (await sw.getRegistrations()).find((r) => r.scope === scope);
    if (old && await old.unregister() && sw.controller) location.reload();   // this page came from the worker
    return;
  }
  const reload = () => {
    if (keep()) location.reload(); else say(t('This browser has no room left to save: save the project to a file and delete a variant.'), null, 15000);
  };
  sw.addEventListener('message', (e) => {
    if (e.data?.offline === 'ready') say(t('From now on this app also works without internet.'));
    if (e.data?.offline === 'new') say(t('There is a new version of the app.'), [t('Reload'), reload], 30000);
  });
  sw.startMessages();
  const reg = await sw.register(file, { updateViaCache: 'none' });
  const look = async () => {
    const next = reg.installing;   // let a new version come in first
    if (next) await new Promise((done) => { next.addEventListener('statechange', () => { if (next.state !== 'installing') done(null); }); });
    // Chromium can leave it waiting for minutes behind a worker that has nothing to do, until something happens
    for (let i = 0; reg.waiting && i < 10; i++) { reg.waiting.postMessage({ offline: 'go' }); await new Promise((r) => { setTimeout(r, 1000); }); }
    reg.active?.postMessage({ offline: 'check' });
  };
  const again = async () => { if (navigator.onLine) try { await reg.update(); await look(); } catch { /* no network, or this worker stepped aside */ } };
  setInterval(again, EVERY);
  await again();
}
