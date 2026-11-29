/**
 * DovoApp – server (Google Apps Script).
 *
 * Dva vstupy se stejnou logikou (Api.dispatch):
 *  - doPost  = JSON API pro rozhraní na GitHub Pages (B2). Tělo požadavku: text/plain s JSON
 *              {"action": "...", "token": "...", "args": {...}}. Token jen v těle, nikdy v URL.
 *  - doGet   = původní rozhraní B1 přímo z Apps Scriptu (dočasně, do přechodu uživatelů).
 *
 * Nasazení: Implementovat → Nové nasazení → Webová aplikace, Spustit jako: Já, Přístup: Kdokoli.
 */
var DOVOAPP_VERZE = '0.2.0-b2';
var API_MAX_TELO = 100000; // max. velikost těla požadavku (znaky)

/** JSON API (B2). Apps Script nevidí hlavičky ani Origin – ochranu nese token a role. */
function doPost(e) {
  var req;
  try {
    var body = (e && e.postData && e.postData.contents) || '';
    if (body.length > API_MAX_TELO) return jsonOut_({ ok: false, error: 'Požadavek je příliš velký.', code: 'TOO_LARGE' });
    req = JSON.parse(body || '{}');
  } catch (err) {
    return jsonOut_({ ok: false, error: 'Neplatný požadavek.', code: 'BAD_JSON' });
  }
  if (!req || typeof req !== 'object' || typeof req.action !== 'string') {
    return jsonOut_({ ok: false, error: 'Chybí akce.', code: 'NO_ACTION' });
  }
  if (req.action === 'ping') return jsonOut_({ ok: true, data: apiInfo_() });
  var res = Api.dispatch({ action: req.action, token: String(req.token || ''), args: req.args || {} }, Server);
  if (res && !res.ok && !res.code) res.code = res.auth ? 'AUTH' : 'ERROR';
  return jsonOut_(res);
}

/** Původní rozhraní B1 (HTML z Apps Scriptu). */
function doGet() {
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('DovoApp')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/** Vloží obsah dalšího HTML souboru do stránky (styly, skripty). */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/** Vstup pro rozhraní B1: google.script.run.api({token, action, args}). */
function api(req) {
  if (req && req.action === 'ping') return { ok: true, data: apiInfo_() };
  return Api.dispatch(req, Server);
}

/** Veřejné informace o serveru (bez přihlášení): název, verze, prostředí, čas. */
function apiInfo_() {
  return {
    app: 'DovoApp',
    verze: DOVOAPP_VERZE,
    prostredi: typeof DOVOAPP_PROSTREDI !== 'undefined' ? DOVOAPP_PROSTREDI : 'neuvedeno',
    cas: Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss")
  };
}

function jsonOut_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
