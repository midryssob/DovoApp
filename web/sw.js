/*
 * DovoApp – service worker.
 * Ukládá do mezipaměti jen statickou kostru aplikace (HTML, CSS, JS, ikony), aby se rychle otevřela.
 * Data ze serveru (API) se NIKDY neukládají – jdou vždy živě přes síť.
 * Verzi (BUILD) doplní nasazení – každé nasazení tak nainstaluje nový service worker a staré mezipaměti téhož rozsahu se smažou.
 */
// Vývoj (/vyvoj/) a provoz (/) běží na stejné doméně → mezipaměti se rozlišují podle rozsahu (scope).
var PREFIX = 'dovoapp|' + self.registration.scope + '|';
var BUILD = 'dev';
var VERZE = PREFIX + 'v0.5.0|' + BUILD;
var KOSTRA = [
  './', 'index.html', 'styles.css', 'verze.js', 'config.js', 'api.js', 'pwa.js',
  'app-zaklad.js', 'app-prihlaseni.js', 'app-ramec.js', 'app-moje.js', 'app-vymeny.js', 'app-smena.js', 'app-panely.js', 'app-mesic.js', 'app-tisk.js', 'app-velitel.js', 'app-upozorneni.js', 'app.js', 'offline.html',
  'manifest.webmanifest', 'ikony/favicon-64.png', 'ikony/ikona-192.png', 'ikony/ikona-512.png', 'ikony/apple-touch-icon.png', 'ikony/znak-144.png', 'ikony/odznak-96.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERZE).then(function (c) { return c.addAll(KOSTRA); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return (k.indexOf(PREFIX) === 0 && k !== VERZE) || /^dovoapp-v/.test(k); /* + starý název z 0.3.0 */ }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  var url = new URL(req.url);
  // Jen GET na vlastní adrese; API (jiná doména, POST) jde mimo service worker.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // verze.json se nikdy neukládá (kontrola aktualizace).
  if (/\/verze\.json$/.test(url.pathname)) return;
  // Síť napřed (vždy čerstvá verze), mezipaměť jen při výpadku sítě.
  // cache: 'no-cache' = prohlížeč si u serveru ověří, že soubor není starší (GitHub Pages jinak dovolí až 10 min starou kopii).
  var sit;
  try { sit = req.mode === 'navigate' ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(req, { cache: 'no-cache' }); } catch (x) { sit = req; }
  e.respondWith(fetch(sit).then(function (res) {
    if (res && res.ok) { var kopie = res.clone(); caches.open(VERZE).then(function (c) { c.put(req, kopie); }); }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (hit) {
      return hit || (req.mode === 'navigate' ? caches.match('offline.html') : Response.error());
    });
  }));
});

/* Upozornění do telefonu: text přijde zašifrovaný ze serveru DovoApp, dešifruje ho telefon. iPhone vyžaduje, aby se vždy něco ukázalo. */
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = {}; }
  e.waitUntil(self.registration.showNotification(d.title || 'DovoApp', {
    body: d.body || 'Máte novou zprávu v aplikaci.', tag: d.tag || 'dovoapp', renotify: true, lang: 'cs',
    icon: 'ikony/ikona-192.png', badge: 'ikony/odznak-96.png'
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (okna) {
    // Vývoj a provoz běží na stejné doméně → jen okno z téhož rozsahu (/ nesmí chytit /vyvoj/ ani /nahled/).
    var me = okna.filter(function (o) { return o.url.split(/[?#]/)[0].replace(/index\.html$/, '') === self.registration.scope; })[0];
    if (!me) return self.clients.openWindow(self.registration.scope);
    me.postMessage('upozorneni');
    return me.focus();
  }));
});

self.addEventListener('message', function (e) {
  if (e.data === 'odhlaseni') {
    // Kostra neobsahuje osobní data; přesto po odhlášení smažeme vše kromě aktuální kostry.
    e.waitUntil(caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== VERZE; }).map(function (k) { return caches.delete(k); }));
    }));
  }
});
