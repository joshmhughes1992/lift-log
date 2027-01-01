// Keeps a copy of the app on the phone so it opens without a connection.
// Change VERSION whenever the app files change, so phones pick up the update.
var VERSION = "liftlog-10";
var FILES = ["./", "index.html", "styles.css", "app.js", "sample-programme.js", "builtin-programme.js", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png",
  "fonts/Barlow-400.woff2", "fonts/Barlow-500.woff2", "fonts/Barlow-600.woff2", "fonts/BarlowCondensed-600.woff2", "fonts/BarlowCondensed-700.woff2"];
self.addEventListener("install", function (e) { e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: "reload" }); })); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (hit) { return hit || fetch(e.request); }));
});
