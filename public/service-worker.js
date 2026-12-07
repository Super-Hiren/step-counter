const CACHE_PREFIX = 'stride-step-counter-';
const CACHE = `${CACHE_PREFIX}v2`;
const LEGACY_CACHE = 'stride-v1';
const APP_ROOT = new URL('./', self.registration.scope);
const APP_INDEX = new URL('index.html', APP_ROOT);

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const response = await fetch(APP_INDEX, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Could not cache app shell: ${response.status}`);
    const html = await response.clone().text();
    const cache = await caches.open(CACHE);
    await cache.put(APP_INDEX, response.clone());
    await cache.put(APP_ROOT, response.clone());

    const linkedAssets = [...html.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)]
      .map(([, path]) => new URL(path, APP_INDEX))
      .filter((url) => url.origin === self.location.origin && url.href.startsWith(APP_ROOT.href));
    const shell = [
      new URL('manifest.json', APP_ROOT),
      new URL('icons/icon-192.png', APP_ROOT),
      new URL('icons/icon-512.png', APP_ROOT),
    ];
    const assets = [...new Set([...linkedAssets, ...shell].map((url) => url.href))];
    await cache.addAll(assets);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key === LEGACY_CACHE || (key.startsWith(CACHE_PREFIX) && key !== CACHE))
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(req);
        if (response.ok) await cache.put(req, response.clone());
        return response;
      } catch {
        return await cache.match(req, { ignoreVary: true })
          || await cache.match(APP_ROOT, { ignoreVary: true })
          || await cache.match(APP_INDEX, { ignoreVary: true });
      }
    })());
    return;
  }
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) return hit;
    const response = await fetch(req);
    if (response.ok) await cache.put(req, response.clone());
    return response;
  })());
});
