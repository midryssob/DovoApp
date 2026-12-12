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
