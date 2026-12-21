// The game and its worker used to sit at the site root; they are under play/ now. A browser that
// still has that old worker gets this one instead: it drops the old caches, unregisters itself and
// reloads open pages. Saves (localStorage) are not touched.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      // Old names only: the origin is shared with other games, and play/ uses "j-squish-play-".
      const old = (await caches.keys()).filter((k) => /^j-squish-[0-9a-f]{10}$/.test(k));
      await Promise.all(old.map((k) => caches.delete(k)));
      await self.clients.claim();
      const pages = await self.clients.matchAll({ type: 'window' });
      await self.registration.unregister();
      // Not awaited: a navigation must not hold up this worker's own activation.
      for (const page of pages) page.navigate(page.url).catch(() => undefined);
    })(),
  );
});
