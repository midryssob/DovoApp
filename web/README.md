# web/ – rozhraní DovoApp

Statický web (PWA) pro GitHub Pages. Volá JSON API v Apps Scriptu (`api/Code.gs` → `doPost`).
Od fáze 3 je tato složka **zdrojem rozhraní**; `api/Index.html`, `Styles.html`, `App.html` zůstávají jen pro B1 do přechodu uživatelů.

| Soubor | Obsah |
|---|---|
| `index.html` | stránka, CSP (spojení jen na script.google.com), PWA meta |
| `config.js` | prostředí a adresa API (není tajemství) |
| `api.js` | `fetch` POST `text/plain` (bez CORS preflightu), napodobuje `google.script.run…api()`; token jen v těle |
| `app.js` | logika rozhraní (z B1) |
| `styles.css` | styly (z B1) |
| `pwa.js`, `sw.js` | service worker: mezipaměť jen pro statickou kostru, data z API nikdy; po odhlášení úklid |
| `manifest.webmanifest`, `ikony/` | instalace na plochu (Android, iPhone, PC); ikona podle loga DovoApp Chrudim |
| `offline.html` | stránka při výpadku sítě |

Nasazení: GitHub Actions (`.github/workflows/pages.yml`) při změně ve `web/` na větvi `main`.
Nová verze kostry: zvýšit `VERZE` v `sw.js`.
