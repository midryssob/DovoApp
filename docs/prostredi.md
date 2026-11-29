# Prostředí DovoApp

| | VÝVOJ | PROVOZ |
|---|---|---|
| Web DovoApp | `https://midryssob.github.io/DovoApp/` (`web/config.js`) | – |
| Server (Apps Script) | projekt „DovoApp API – VÝVOJ“ | zatím B1 „DovoTab demo“ (bude přejmenováno/nahrazeno) |
| Adresa API | `https://script.google.com/macros/s/AKfycbwWJH1UvaINyFkagiwBNsQ2rtctwX2IcnublH9l_O3KwuwrgleLFQEX2-guVfd84Ga69A/exec` | – |
| Tabulky DovoTab | kopie „VÝVOJ …“ | živé tabulky |
| `DOVOAPP_PROSTREDI` | `VÝVOJ` | `PROVOZ` |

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
