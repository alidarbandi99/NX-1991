// Generated bundle prepends CACHE and the complete content-addressed asset list.
const absolute = (path) => new URL(path, self.registration.scope).href;
const urls = new Set(ASSETS.map(absolute));
// CacheStorage is origin-wide: isolate installations mounted at different
// paths, even when they have identical product versions.
const scopePrefix = "horticalc-scope:" + encodeURIComponent(self.registration.scope) + ":";
const cacheName = scopePrefix + CACHE;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      // Limit simultaneous large WASM wheel reads on mobile. A new complete
      // bundle must not inherit stale product.zip or wheels from HTTP cache.
      for (let offset = 0; offset < ASSETS.length; offset += 4) {
        const requests = ASSETS.slice(offset, offset + 4).map(path => new Request(absolute(path), { cache: "reload" }));
        await cache.addAll(requests);
      }
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(scopePrefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== new URL(self.registration.scope).origin) return;
  url.search = "";
  const key = event.request.mode === "navigate" && url.href === self.registration.scope
    ? absolute("index.html") : url.href;
  if (!urls.has(key)) return;
  event.respondWith(caches.open(cacheName).then(async (cache) => {
    const response = await cache.match(key);
    return response || new Response("Offline installation incomplete", { status: 503 });
  }));
});
