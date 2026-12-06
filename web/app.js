/* DovoApp – spuštění aplikace. Funkce jsou v souborech app-*.js (načtené dřív, viz index.html). */
'use strict';

if (window.matchMedia) {
  try {
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  } catch (e) {}
}
boot();
setTimeout(function () {
  checkUpdate(true);
}, 1500);
