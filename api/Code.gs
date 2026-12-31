/**
 * DovoApp – server (Google Apps Script).
 *
 * Dva vstupy se stejnou logikou (Api.dispatch):
 *  - doPost  = JSON API pro rozhraní na GitHub Pages (B2). Tělo požadavku: text/plain s JSON
 *              {"action": "...", "token": "...", "args": {...}}. Token jen v těle, nikdy v URL.
 *  - doGet   = jen informační stránka s odkazem na rozhraní (staré rozhraní B1 odstraněno 30. 11. 2026).
 *
 * Nasazení: Implementovat → Nové nasazení → Webová aplikace, Spustit jako: Já, Přístup: Kdokoli.
 */
var DOVOAPP_VERZE = '0.6.10';
var DOVOAPP_ADRESA = 'https://midryssob.github.io/DovoApp/';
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

/** Otevření adresy serveru v prohlížeči: jen odkaz na rozhraní DovoApp (data se tu nezobrazují). */
function doGet() {
  var u = DOVOAPP_ADRESA;
  return HtmlService.createHtmlOutput(
    '<!DOCTYPE html><html lang="cs"><head><base target="_top"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1"></head>' +
    '<body style="font-family:system-ui,sans-serif;margin:40px auto;max-width:420px;padding:0 16px;text-align:center">' +
    '<h1 style="font-size:20px">DovoApp – server</h1><p>Tohle je adresa serveru aplikace. Aplikace samotná je na:</p>' +
    '<p><a href="' + u + '" style="font-weight:700">' + u + '</a></p></body></html>')
    .setTitle('DovoApp – server')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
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
