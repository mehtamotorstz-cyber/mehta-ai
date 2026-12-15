const CACHE = "mehta-ai-preview-v9";
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(["/", "/styles.css", "/workspace.js", "/studio.js", "/app.js", "/manifest.webmanifest"])));
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});
