// The switch-off for everybody (docs/architecture.md, Offline): copy this file over app/sw.js and deploy. Each browser takes it at its next
// visit, removes what was kept and lets go of the site; the load after that comes from the site. Projects are not touched.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const ours = `timber-frame ${new URL(self.registration.scope).pathname} `;   // other apps share this address
  for (const n of await caches.keys()) if (n.startsWith(ours)) await caches.delete(n);
  await self.registration.unregister();
})()));
