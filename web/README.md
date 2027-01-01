# web/ – rozhraní DovoApp

Statický web (PWA) pro GitHub Pages. Volá JSON API v Apps Scriptu (`api/Code.gs` → `doPost`).
Tato složka je jediným zdrojem rozhraní DovoApp. Staré rozhraní B1 (`api/Index.html`, `Styles.html`, `App.html`) bylo 30. 11. 2026 odstraněno; adresa serveru otevřená v prohlížeči ukáže jen odkaz sem.

| Soubor | Obsah |
|---|---|
| `index.html` | stránka, CSP (spojení jen na script.google.com), PWA meta |
| `config.js` | prostředí a adresa API (není tajemství) |
| `api.js` | `fetch` POST `text/plain` (bez CORS preflightu), napodobuje `google.script.run…api()`; token jen v těle |
| `app-zaklad.js` | stav, úložiště, ikony, pomocné funkce, volání serveru (`call`), motiv |
| `app-prihlaseni.js` | přihlášení (heslo, kód e-mailem, nastavení hesla) |
| `app-ramec.js` | záložky, hlavička, přepínání obrazovek (`go`), start (`boot`), automatická aktualizace |
| `app-moje.js` | obrazovka Moje, žádosti o doplnění, dovolená |
| `app-vymeny.js` | obrazovka Výměny směn (z Moje): aktuální, schválené, nová žádost |
| `app-smena.js` | obrazovka Směna (den) |
| `app-panely.js` | spodní panely (kód, poznámka, žádost, doplnění, účet, zpětná vazba, plán dovolené) a **Novinky** (`NOVINKY`) |
| `app-mesic.js`, `app-velitel.js` | obrazovky Měsíc a Přehled velitele |
| `app.js` | jen spuštění aplikace |
| `styles.css` | styly (z B1) |
| `pwa.js`, `sw.js` | service worker: mezipaměť jen pro statickou kostru, data z API nikdy; po odhlášení úklid |
| `manifest.webmanifest`, `ikony/` | instalace na plochu (Android, iPhone, PC); ikona podle loga DovoApp Chrudim |
| `offline.html` | stránka při výpadku sítě |

Soubory `app-*.js` jsou obyčejné skripty bez sestavování, načítají se v pořadí podle `index.html` a sdílejí globální rozsah
(funkce z jednoho souboru jsou vidět v ostatních). Nový soubor přidat do `index.html` i do seznamu `KOSTRA` v `sw.js`.
Formátování: Prettier (`.prettierrc`, šířka řádku 120).

Nasazení: GitHub Actions (`.github/workflows/pages.yml`) při změně ve `web/` na větvi `main`.
Náhled rozpracovaných změn: větev `nahled` → adresa `/nahled/` (server VÝVOJ); obnoví se změnou souboru `.nahled` v `main`.
Nová verze kostry: zvýšit `VERZE` v `sw.js`.
