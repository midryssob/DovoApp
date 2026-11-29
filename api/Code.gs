/**
 * DovoApp – server (Google Apps Script). Převzato z B1 (web app přímo z Apps Scriptu).
 * Nasazení: Nasadit → Nové nasazení → Webová aplikace, Spustit jako: Já, Přístup: Kdokoli.
 * Postup je v souboru NÁVOD (README.md).
 */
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

/** Jediný vstup pro rozhraní: google.script.run.api({token, action, args}). */
function api(req) {
  return Api.dispatch(req, Server);
}
