// Generated bundle prepends CACHE and the complete content-addressed asset list.
const absolute = (path) => new URL(path, self.registration.scope).href;
const urls = new Set(ASSETS.map(absolute));
// CacheStorage is origin-wide: isolate installations mounted at different
// paths, even when they have identical product versions.
const scopePrefix = "horticalc-scope:" + encodeURIComponent(self.registration.scope) + ":";
const cacheName = scopePrefix + CACHE;

// Existing complete versions remain usable until the new installation succeeds.
// A content hash, not a filename or HTTP cache age, authorizes reuse.
const expectedHashes = typeof ASSET_HASHES === "undefined" ? null : ASSET_HASHES;
async function previousVersions() {
  if (!expectedHashes) return [];
  const versions = [];
  for (const key of await caches.keys()) {
    if (!key.startsWith(scopePrefix) || key === cacheName) continue;
    try {
      const cache = await caches.open(key);
      const manifest = await cache.match(absolute("bundle-integrity.json"));
      if (manifest) versions.push({ cache, hashes: await manifest.json() });
    } catch {
      // An incomplete or corrupt old cache is never a source of new assets.
    }
  }
  return versions;
}

async function reusable(path, versions) {
  const hash = expectedHashes?.[path];
  if (!hash || !self.crypto?.subtle) return null;
  for (const { cache, hashes } of versions) {
    if (hashes?.[path] !== hash) continue;
    const response = await cache.match(absolute(path));
    if (!response?.ok) continue;
    try {
      const digest = await self.crypto.subtle.digest("SHA-256", await response.clone().arrayBuffer());
      const actual = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
      if (actual === hash) return response;
    } catch {
      // Fall back to a fresh asset without damaging the installed version.
    }
  }
  return null;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      const versions = await previousVersions();
      for (let offset = 0; offset < ASSETS.length; offset += 4) {
        const batch = await Promise.allSettled(ASSETS.slice(offset, offset + 4).map(async path => {
          const request = new Request(absolute(path), { cache: "reload" });
          const response = await reusable(path, versions) || await fetch(request);
          if (!response.ok) throw new Error("Offline asset installation failed: " + path);
          await cache.put(request, response);
        }));
        const failure = batch.find(item => item.status === "rejected");
        if (failure) throw failure.reason;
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
