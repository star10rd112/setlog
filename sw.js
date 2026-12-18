const cacheName = "setlog-shell-v5";
const assets = [
  "./", "./style.css", "./app.js", "./workouts.js",
  "./manifest.webmanifest", "./icon-180.png", "./icon-192.png", "./icon-512.png",
];
const assetURLs = new Set(assets.map((asset) => new URL(asset, self.registration.scope).href));

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const responses = await Promise.all(assets.map((asset) => fetch(asset, { cache: "reload" })));
    if (responses.some((response) => !response.ok || response.redirected)) {
      throw new Error("The app files could not be cached.");
    }
    await Promise.all(assets.map((asset, index) => cache.put(asset, responses[index])));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith("setlog-shell-") && name !== cacheName)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || !assetURLs.has(event.request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(event.request)) || fetch(event.request);
  })());
});
