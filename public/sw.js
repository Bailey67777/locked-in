/* Keeps the app itself (never anything of his) on the phone, so it opens at once and without signal. */
const CACHE = "life-right-2";
const EXTRA = ["/manifest.webmanifest", "/icons/icon-192.png"];

/** Fetches the page and every file it names, and only then swaps it in: the kept copy is always whole. */
async function refresh() {
  const res = await fetch("/", { cache: "no-store" });
  if (!res.ok || res.redirected) return;
  const html = await res.clone().text();
  const cache = await caches.open(CACHE);
  const was = await (await cache.match("/"))?.text();
  const files = new Set([...(html.match(/\/_next\/static\/[^"'\\\s)<>]+/g) || []), ...EXTRA]);
  for (const f of [...files].filter((f) => f.includes(".css"))) {
    const css = await (await fetch(f)).text();
    for (const m of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) if (!m[1].startsWith("data:")) files.add(new URL(m[1], new URL(f, location.origin)).pathname);
  }
  await Promise.all([...files].map(async (f) => (await cache.match(f)) || cache.add(f)));
  await cache.put("/", res);
  if (was && was !== html) for (const c of await self.clients.matchAll()) c.postMessage("new");
  for (const k of await cache.keys()) { const u = new URL(k.url); if (u.pathname !== "/" && !files.has(u.pathname + u.search) && !files.has(u.pathname)) await cache.delete(k); }
}

/** Which version is kept, for a page that asks whether it is still the newest. */
async function build() {
  const html = await (await caches.match("/"))?.text();
  return html?.match(/name="life-build" content="([^"]+)"/)?.[1];
}
self.addEventListener("message", (e) => {
  if (e.data === "check") e.waitUntil(refresh().then(build).then((b) => b && e.source?.postMessage({ build: b })).catch(() => undefined));
});

self.addEventListener("install", (e) => e.waitUntil(refresh().then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((k) => k !== CACHE);
  await Promise.all(old.map((k) => caches.delete(k)));
  await self.clients.claim();
  // Taking over from an older version: show the new one straight away.
  if (old.length) for (const c of await self.clients.matchAll({ type: "window" })) await c.navigate(c.url).catch(() => undefined);
})()));
self.addEventListener("push", (e) => {
  let n = {};
  try { n = e.data.json().notification || {}; } catch { /* still has to show something */ }
  e.waitUntil(self.registration.showNotification(n.title || "Life Right", { body: n.body || "", icon: "/icons/icon-192.png", tag: "life" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((c) => (c[0] ? c[0].focus() : self.clients.openWindow("/"))));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  if (e.request.mode === "navigate") {
    if (u.pathname !== "/") return;
    // The kept page straight away; the newest one is fetched behind it for next time.
    const fresh = refresh().catch(() => undefined);
    e.waitUntil(fresh);
    e.respondWith(caches.match("/").then((hit) => hit || fetch(e.request)));
  } else if (u.pathname.startsWith("/_next/static/") || EXTRA.includes(u.pathname)) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
  }
});
