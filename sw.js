<<<<<<< HEAD
const CACHE_NAME = "desk-dual-classroom-games-v44";
=======
const CACHE_NAME = "desk-dual-classroom-games-v43";
>>>>>>> 86ad88054365a8b4ddc190d7852cd1fb7dae61b4
const CORE_ASSETS = [
  "/",
  "/index.html",
  "/welcome.html",
  "/welcome.css",
  "/js/welcome.js",
  "/style.css",
  "/index.css",
  "/js/main.js",
  "/app.css",
  "/js/v5.js",
  "/js/v12.js",
  "/js/v11.js",
  "/js/v10.js",
  "/js/v9.js",
  "/js/auth-gate.js",
  "/manifest.json",
  "/assets/icons/icon-192.png",
  "/assets/icons/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  if (new URL(event.request.url).origin !== self.location.origin) return; // let Firebase/Google requests go straight to the network

  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return response;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || caches.match("/index.html")))
    );
    return;
  }

  // Network-first for same-origin files so CSS/JS/HTML fixes show up immediately;
  // the cache is only a fallback when offline.
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && new URL(event.request.url).origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
