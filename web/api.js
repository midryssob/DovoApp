/*
 * DovoApp – spojení se serverem (JSON API v Apps Scriptu).
 *
 * Napodobuje rozhraní google.script.run…api(req) z B1, aby app.js zůstal skoro beze změn.
 * Požadavek jde jako POST s Content-Type text/plain (bez CORS preflightu).
 * Token je jen v těle požadavku, nikdy v URL.
 */
(function () {
  'use strict';
  var cfg = window.DOVOAPP_CONFIG || {};

  function zavolej(req) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var t = ctrl ? setTimeout(function () { ctrl.abort(); }, cfg.casovyLimitMs || 30000) : null;
    return fetch(cfg.urlApi, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(req),
      redirect: 'follow',
      credentials: 'omit',
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      if (!r.ok) throw new Error('Server odpověděl chybou ' + r.status + '.');
      return r.json().catch(function () { throw new Error('Server vrátil neplatnou odpověď.'); });
    }, function (e) {
      if (e && e.name === 'AbortError') throw new Error('Server neodpověděl včas. Zkuste to znovu.');
      throw new Error(navigator.onLine === false ? 'Nejste připojeni k internetu.' : 'Spojení se serverem selhalo.');
    }).finally(function () { if (t) clearTimeout(t); });
  }

  function runner(ok, fail) {
    return {
      withSuccessHandler: function (f) { return runner(f, fail); },
      withFailureHandler: function (f) { return runner(ok, f); },
      api: function (req) {
        zavolej(req).then(function (r) { if (ok) ok(r); }, function (e) { if (fail) fail(e); });
      }
    };
  }

  window.DovoApi = { zavolej: zavolej };
  window.google = window.google || {};
  window.google.script = { run: runner(null, null) };
})();
