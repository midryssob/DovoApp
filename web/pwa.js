/* DovoApp – registrace service workeru (instalace na plochu, rychlé otevření). */
(function () {
  'use strict';
  window.DovoPwa = {
    poOdhlaseni: function () {
      try { if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage('odhlaseni'); } catch (e) { }
      try { sessionStorage.clear(); } catch (e) { }
    }
  };
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function () { /* bez service workeru aplikace funguje dál */ });
  });
})();
