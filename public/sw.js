/* Hugo (was Locked In) service worker: app shell offline + cache-first static assets. */
const VERSION = "hugo-v10"; // bumped when a file kept under the same address changes (the icons), so the old copies are dropped
const OS = ["index.html", "app.css", "config.js", "web.js", "core.js", "store.js", "map.js", "anki.js", "ai.js", "app.js", "img/brain1.webp", "img/brain2.webp", "img/brain3.webp"].map((f) => "/os/" + f);
const SHELL = ["/", ...OS, "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Firebase and fonts go straight to the network

  // Pages: network first, fall back to the cached shell.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          if (res.ok) caches.open(VERSION).then((cache) => cache.put(url.pathname, copy));
          return res;
        })
        .catch(async () => (await caches.match(url.pathname)) || caches.match("/")),
    );
    return;
  }

  // The app itself (plain files that keep their names): the newest when there is signal, the last copy when there is not.
  if (url.pathname.startsWith("/os/")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          if (res.ok) caches.open(VERSION).then((cache) => cache.put(url.pathname, copy));
          return res;
        })
        .catch(() => caches.match(url.pathname)),
    );
    return;
  }

  // Hashed build assets, icons and photos: cache first.
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/photos/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((cache) => cache.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
