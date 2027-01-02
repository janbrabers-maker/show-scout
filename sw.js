/* Show Scout service worker — offline-first app shell */
const VERSION = "ss-v12";
const SHELL = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  "apple-touch-icon.png",
  "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(VERSION).then((c) =>
      Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))  /* one missing file must not block install */
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* cache-first for everything we know; runtime-cache fonts and other GETs so
   the app keeps working offline after the first online visit */
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  /* navigations: network first (3s), so online users always get the newest app;
     offline or slow falls back to the cached shell instantly */
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      const cached = await caches.match("index.html");
      try {
        const net = await Promise.race([
          fetch(req),
          new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), cached ? 3000 : 20000))
        ]);
        if (net && net.ok) {
          const copy = net.clone();
          caches.open(VERSION).then((c) => c.put("index.html", copy)).catch(() => {});
          return net;
        }
        return cached || net;
      } catch (err) {
        return cached || Response.error();
      }
    })());
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === "opaque")) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});
