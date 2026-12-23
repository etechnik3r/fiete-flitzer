/* ===========================================================================
   Fiete Flitzer – Service Worker (sw.js)
   ---------------------------------------------------------------------------
   Macht das Spiel offline-fähig (PWA): alle Dateien werden beim Installieren
   in den Cache gelegt und danach cache-first ausgeliefert – wie bei allen
   JONFIE-STUDIOS-Spielen.

   WICHTIG: Bei jeder Änderung an den Spieldateien die VERSION hochzählen
   (gleich mit der ?v=NUMMER in index.html) – sonst liefert der Cache alt aus.
   ===========================================================================*/

var VERSION = "v77";
var CACHE_NAME = "fiete-flitzer-" + VERSION;

var DATEIEN = [
  "./",
  "index.html",
  "style.css?v=77",
  "config.js?v=77",
  "gelaende.js?v=77",
  "physik.js?v=77",
  "fahrt.js?v=77",
  "roboter.js?v=77",
  "startseite-szenen.js?v=77",
  "geist.js?v=77",
  "kinder.js?v=77",
  "spielstand.js?v=77",
  "requisiten.js?v=77",
  "grafik.js?v=77",
  "grafik-welt.js?v=77",
  "feuerwerk.js?v=77",
  "surf.js?v=77",
  "musik.js?v=77",
  "aegypten.js?v=77",
  "klang.js?v=77",
  "editor.js?v=77",
  "netz.js?v=77",
  "spiel.js?v=77",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  "apple-touch-icon.png",
  "fonts/baloo2-latin.woff2",
  "fonts/nunito-latin.woff2"
];

self.addEventListener("install", function (ereignis) {
  ereignis.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(DATEIEN); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (ereignis) {
  ereignis.waitUntil(
    caches.keys().then(function (namen) {
      return Promise.all(namen.map(function (name) {
        if (name !== CACHE_NAME) { return caches.delete(name); }
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (ereignis) {
  if (ereignis.request.method !== "GET") { return; }
  ereignis.respondWith(
    caches.match(ereignis.request).then(function (treffer) {
      if (treffer) { return treffer; }
      return fetch(ereignis.request).then(function (antwort) {
        // Bilder der Welten (Anleitung) beim ersten Anschauen für offline merken
        if (antwort.ok && ereignis.request.url.indexOf("/bilder/") >= 0) {
          var kopie = antwort.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(ereignis.request, kopie); });
        }
        return antwort;
      }).catch(function () {
        if (ereignis.request.mode === "navigate") { return caches.match("index.html"); }
      });
    })
  );
});
