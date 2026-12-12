# Signál z DovoTab do DovoApp (rychlé propsání změn z tabulek)

DovoApp drží data ze SPRÁVCE a ze souborů směn v mezipaměti (obnova časovačem každých 15 min, nejpozději 30 min).
Aby se ruční úprava tabulky projevila v aplikaci hned, pošle skript **Správa stanic** při úpravě signál serveru DovoApp.
Server pak zahodí mezipaměť jen upraveného souboru (u SPRÁVCE dat správce); další načtení v aplikaci přečte čerstvá data.

Bez signálu funguje v aplikaci tlačítko **↻ Obnovit z tabulek** (Směna, Přehled velitele) – nejvýš jednou za minutu na uživatele.

## Nastavení

1. Server DovoApp (editor Apps Script, VÝVOJ i PROVOZ zvlášť): spustit `nastavitSignal` → v protokolu je `SIGNAL_KLIC`.
2. Skript Správa stanic: vložit funkci níže, doplnit adresu serveru (`…/exec` z implementace) a klíč do vlastností skriptu
   (`DOVOAPP_URL`, `DOVOAPP_KLIC` – ne do kódu) a volat `dovoAppSignal_(e)` z obsluhy úprav (onEdit/onChange) pro SPRÁVCE i soubory směn.
   Volání ven (UrlFetch) potřebuje instalovaný spouštěč, ne jednoduchý `onEdit`.
3. Pozor: dokud hlavní adresa běží na VÝVOJ, signál ze živých tabulek má jít na server, který tyto tabulky čte (po přepnutí PROVOZ).

```javascript
/** Signál DovoApp: po úpravě tabulky ať aplikace načte čerstvá data. Nejvýš jednou za 30 s na soubor. */
function dovoAppSignal_(e) {
  try {
    var ss = (e && e.source) || SpreadsheetApp.getActive(); if (!ss) return;
    var p = PropertiesService.getScriptProperties(), url = p.getProperty('DOVOAPP_URL'), klic = p.getProperty('DOVOAPP_KLIC');
    if (!url || !klic) return;
    var c = CacheService.getScriptCache(), k = 'dovoapp_sig_' + ss.getId();
    if (c.get(k)) return;
    c.put(k, '1', 30);
    UrlFetchApp.fetch(url, { method: 'post', contentType: 'text/plain;charset=utf-8', muteHttpExceptions: true,
      payload: JSON.stringify({ action: 'signal', args: { klic: klic, soubor: ss.getId() } }) });
  } catch (x) { console.warn('Signál DovoApp: ' + x.message); }
}
```

Poznámky buněk (poznámka k dovolené) úpravu (onEdit) nespouští – projeví se po obnovení tlačítkem nebo časovačem.

# Signál z DovoApp do DovoTab (zápis z aplikace → reakce tabulek)

Zápis z aplikace (přes API) nespouští v tabulkách `onEdit`, takže by se reakce Správy stanic na úpravu listu ZÁPIS
(svátek → VVS, úklid poznámek, přepočet Hospodářské) provedly až v noční kontrole. Proto server DovoApp po každém
zápisu a stornu v listu ZÁPIS pošle Správě stanic signál (`tabSignalTab_` v `Tab.gs`: ID souboru + buňka).

- Správa stanic je kvůli tomu nasazená jako **webová aplikace** (`doPost`, „Signál z DovoApp“, spouští se jako účet stanice,
  přístup kdokoli – ověřuje se klíčem). Signál jen zařadí do fronty a odpoví do ~1 s; jednorázový spouštěč `signalZpracuj`
  ho do ~1–2 min zpracuje stejně jako ruční úpravu (Hospodářská se přepočítá jednou na soubor).
- Zápisy do karty FPD signál neposílají (Správa stanic na ně nereaguje).
- Nastavení serveru DovoApp (VÝVOJ i PROVOZ): vlastnosti skriptu `TAB_SIGNAL_URL` (adresa `/exec` webové aplikace
  Správy stanic) a `TAB_SIGNAL_KLIC` (= vlastnost `SIGNAL_APP_KLIC` ve Správě stanic). Bez nich se nic neposílá.
- Server potřebuje oprávnění `script.external_request` (UrlFetch) – po prvním nasazení je nutné ho jednou potvrdit v editoru.
- Soubory, které Správa stanic nehlídá (např. kopie VÝVOJ kromě VÝVOJ Chrudim B v Hospodářské), signál ignoruje.
