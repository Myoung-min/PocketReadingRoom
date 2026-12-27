const version = "pocket-reading-room-v1";
const assets = ["./", "./index.html", "./reader.css", "./fflate.js", "./storage.js", "./player.js"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(assets)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});
const allowed = new Set(assets.map(path => new URL(path,self.registration.scope).href));
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || !allowed.has(event.request.url)) return;
  event.respondWith(caches.open(version).then(async cache => {
    try {
      const response = await fetch(event.request, {cache:"no-cache"});
      if (response.ok) {
        await cache.put(event.request, response.clone());
        return response;
      }
    } catch {}
    return (await cache.match(event.request)) || Response.error();
  }));
});
