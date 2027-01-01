/*
 * DovoApp – spojení se serverem (JSON API v Apps Scriptu).
 *
 * Napodobuje rozhraní google.script.run…api(req) z B1, aby app.js zůstal skoro beze změn.
 * Požadavek jde jako POST s Content-Type text/plain (bez CORS preflightu).
 * Token je jen v těle požadavku, nikdy v URL.
 *
 * Opakování: čtecí akce se při výpadku spojení zkusí znovu (celkem 3 pokusy, pauza 1,5 s a 4 s).
 * Zápisy, e-mail s kódem a přihlášení se NEOPAKUJÍ, aby nevznikl dvojí zápis nebo dva e-maily.
 * Poslední chyby spojení se ukládají do telefonu (DovoApi.chyby()) pro diagnostiku.
 */
(function () {
  'use strict';
  var cfg = window.DOVOAPP_CONFIG || {};
  var CTECI = ['ping', 'me', 'day', 'month', 'commander', 'codes', 'candidates', 'people', 'extraCodes', 'extras',
    'leave', 'leaveMonth', 'leaveSuggest', 'freeCrews', 'swapsApproved', 'courses', 'coursePreview', 'upozorneni'];
  var PAUZY = [1500, 4000];
  var KLIC_CHYB = (cfg.klicUloziste || '') + 'dt_chyby_spojeni';

  function chyba(text, druh) { var e = new Error(text); e.druh = druh; return e; }

  function zapisChybu(akce, e, pokus) {
    try {
      var a = JSON.parse(localStorage.getItem(KLIC_CHYB) || '[]');
      a.unshift({ cas: new Date().toISOString(), akce: akce, druh: e.druh || '?', pokus: pokus, online: navigator.onLine });
      localStorage.setItem(KLIC_CHYB, JSON.stringify(a.slice(0, 20)));
    } catch (x) { }
  }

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
      if (!r.ok) throw chyba('Server odpověděl chybou ' + r.status + '.', 'http');
      return r.json().catch(function () { throw chyba('Server vrátil neplatnou odpověď.', 'odpoved'); });
    }, function (e) {
      if (e && e.name === 'AbortError') throw chyba('Server neodpověděl včas.', 'casovac');
      if (navigator.onLine === false) throw chyba('Nejste připojeni k internetu.', 'offline');
      // Sem patří i chyba Googlu bez hlavičky CORS – prohlížeč ji hlásí jako výpadek sítě.
      throw chyba('Spojení se serverem selhalo.', 'sit');
    }).finally(function () { if (t) clearTimeout(t); });
  }

  /** Zavolá API; čtecí akce při výpadku spojení zopakuje. */
  function zavolejSOpakovanim(req) {
    var smiOpakovat = CTECI.indexOf(req.action) >= 0;
    function pokus(i) {
      return zavolej(req).catch(function (e) {
        zapisChybu(req.action, e, i + 1);
        if (!smiOpakovat || i >= PAUZY.length || e.druh === 'offline') {
          if (e.druh !== 'offline') e.message += smiOpakovat ? ' Zkuste to prosím za chvíli znovu.' : ' Zkontrolujte, zda se akce provedla, a případně ji zopakujte.';
          throw e;
        }
        return new Promise(function (ok) { setTimeout(ok, PAUZY[i]); }).then(function () { return pokus(i + 1); });
      });
    }
    return pokus(0);
  }

  function runner(ok, fail) {
    return {
      withSuccessHandler: function (f) { return runner(f, fail); },
      withFailureHandler: function (f) { return runner(ok, f); },
      api: function (req) {
        zavolejSOpakovanim(req).then(function (r) { if (ok) ok(r); }, function (e) { if (fail) fail(e); });
      }
    };
  }

  window.DovoApi = {
    zavolej: zavolejSOpakovanim,
    chyby: function () { try { return JSON.parse(localStorage.getItem(KLIC_CHYB) || '[]'); } catch (e) { return []; } }
  };
  window.google = window.google || {};
  window.google.script = { run: runner(null, null) };
})();
