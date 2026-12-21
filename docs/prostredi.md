# Prostředí DovoApp

> **Od 30. 12. 2026:** hlavní adresa `https://midryssob.github.io/DovoApp/` používá server **PROVOZ** – živé tabulky DovoTab, čtení i zápis (`ZAPIS_DO_TABULEK = true`). `/vyvoj/` zůstává do smazání prostředí VÝVOJ (milník M8) jen jako cesta zpět; zápisy na VÝVOJ jsou zmrazené.

| | VÝVOJ | PROVOZ |
|---|---|---|
| Web DovoApp | `https://midryssob.github.io/DovoApp/vyvoj/` (`web/config.js`) | `https://midryssob.github.io/DovoApp/` (`web/config.provoz.js`) |
| Server (Apps Script) | projekt „DovoApp API – VÝVOJ“ | projekt „DovoApp API – PROVOZ“ (B1 „DovoTab demo“ do přechodu uživatelů) |
| Adresa API | `https://script.google.com/macros/s/AKfycbwWJH1UvaINyFkagiwBNsQ2rtctwX2IcnublH9l_O3KwuwrgleLFQEX2-guVfd84Ga69A/exec` | `https://script.google.com/macros/s/AKfycbxK7iDaiOnLjCvS6lLOYzxXvfh4MTgFssaJsjLKQFE7P9dLJA1uP4IWZHldEhzGCVQ4/exec` |
| Tabulky DovoTab | kopie „VÝVOJ …“ | živé tabulky |
| `DOVOAPP_PROSTREDI` | `VÝVOJ` | `PROVOZ` |
| Zápis do tabulek | vždy (od 29. 12. 2026 20:00 zmrazeno – `ZAPIS_ZMRAZEN`) | ano (`ZAPIS_DO_TABULEK = true` od 30. 12. 2026) |
| Přihlášení (localStorage) | klíče bez předpony | předpona `p_` – vývoj a provoz se na stejné doméně nepletou |

Adresa API není tajemství (bez platného tokenu vrací jen `ping` a chybu `AUTH`).

## Volání API

```js
const r = await fetch(URL_API, {
  method: 'POST',
  headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // bez CORS preflightu
  body: JSON.stringify({ action: 'me', token, args: {} })
});
const odp = await r.json(); // { ok: true, data } | { ok: false, error, code }
```

Nová verze serveru: Implementovat → Spravovat implementace → upravit → Verze: nová. Adresa `/exec` zůstává stejná.

## Data mimo repozitář (tabulky DovoTab)

Tyto části nastavení jsou v tabulkách, ne v kódu – při změně je potřeba je držet ručně (a zapsat do CHANGELOGu):

| Kde | Co | Hodnoty |
|---|---|---|
| SPRÁVCE CENTRÁLNÍ → OSOBY, sloupec U „Oprávnění“ | kdo smí v DovoApp zapisovat | `Editor` = zápis na své stanici a směně (velitel stanice: celá stanice), `Čtenář` = jen čtení; Správce zapisuje vždy |
| SPRÁVCE CENTRÁLNÍ → APLIKACE | kdo se může přihlásit (e-mail, Aktivní) | |

Přechod hesel z VÝVOJ na PROVOZ: `api/Prepnuti.gs` (přenos `SALT` + `pwd_*`).
