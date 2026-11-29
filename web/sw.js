/*
 * DovoApp – service worker.
 * Ukládá do mezipaměti jen statickou kostru aplikace (HTML, CSS, JS, ikony), aby se rychle otevřela.
 * Data ze serveru (API) se NIKDY neukládají – jdou vždy živě přes síť.
 * Při nové verzi stačí zvýšit VERZE; staré mezipaměti se smažou.
 */
var VERZE = 'dovoapp-v0.3.0';
var KOSTRA = [
  './', 'index.html', 'styles.css', 'config.js', 'api.js', 'pwa.js', 'app.js', 'offline.html',
  'manifest.webmanifest', 'ikony/ikona.svg', 'ikony/ikona-192.png', 'ikony/ikona-512.png', 'ikony/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERZE).then(function (c) { return c.addAll(KOSTRA); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERZE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  var url = new URL(req.url);
  // Jen GET na vlastní adrese; API (jiná doména, POST) jde mimo service worker.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Síť napřed (vždy čerstvá verze), mezipaměť jen při výpadku sítě.
  e.respondWith(fetch(req).then(function (res) {
    if (res && res.ok) { var kopie = res.clone(); caches.open(VERZE).then(function (c) { c.put(req, kopie); }); }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (hit) {
      return hit || (req.mode === 'navigate' ? caches.match('offline.html') : Response.error());
    });
  }));
});

self.addEventListener('message', function (e) {
  if (e.data === 'odhlaseni') {
    // Kostra neobsahuje osobní data; přesto po odhlášení smažeme vše kromě aktuální kostry.
    e.waitUntil(caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== VERZE; }).map(function (k) { return caches.delete(k); }));
    }));
  }
});
