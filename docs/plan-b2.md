# DovoApp – plán přechodu z B1 na B2

**B2 = rozhraní DovoApp jako samostatný web na GitHub Pages (PWA) + server DovoApp v Google Apps Script jako API nad tabulkami DovoTab.**
Tabulky DovoTab zůstávají zdrojem pravdy. Provozní náklady 0 Kč. Odhad 15–25 h práce.

## Zásadní podmínka: běh v prohlížeči na PC i telefonech
- DovoApp je webová stránka (`https://midryssob.github.io/DovoApp/`), otevře se odkazem v prohlížeči. Instalace na plochu (PWA) je volitelná.
- Podporováno: aktuální Chrome, Edge, Firefox, Safari na PC; Android (Chrome a další); iPhone (Safari, Chrome).
- Nepodporováno: Internet Explorer, velmi staré iOS (< cca 15).
- Ověřit na služebním PC HZS dostupnost `*.github.io`, `script.google.com` a `*.googleusercontent.com`.

## Architektura
- `web/` → GitHub Pages: statické soubory, manifest PWA, service worker (offline poslední stav).
- `api/` → Google Apps Script (účet stanice): `doPost` jako JSON API, nasazení „Spustit jako: Já, Přístup: Kdokoli“, pevná adresa `/exec`.
- Volání `fetch(POST, Content-Type: text/plain)` bez CORS preflightu; token jen v těle požadavku.
- Apps Script nevidí hlavičky (ani Origin) → ochranu nese token + role.
- Dvě prostředí: **vývoj** (kopie DovoTab „VÝVOJ …“, vývojové nasazení API) a **provoz** (živé DovoTab).
- Repozitář je veřejný → ID tabulek, jména, e-maily a tajemství jen v `api/Config.gs` (mimo repozitář) a Script Properties.
- Pozn.: stránky pod `midryssob.github.io` sdílejí úložiště prohlížeče (localStorage). Pokud by na stejném účtu běžela další aplikace na Pages, zvážit přesun do samostatné organizace.

## Fáze
| # | Fáze | Obsah | Kdo | Stav |
|---|---|---|---|---|
| 0 | GitHub | Repozitář `midryssob/DovoApp`, přístup pro Claude; test domén na služebním PC | Mirek | hotovo (test služebního PC 30. 11. OK) |
| 1 | Repozitář + vývojová data | Struktura, převzetí kódu B1, kopie DovoTab „VÝVOJ …“ přepojené mezi sebou | Claude | hotovo 29. 11. |
| 2 | API | `doPost` router, jednotný JSON, `ping`/`verze`, zámky, limity; vývojové nasazení nad kopiemi; zápis do DovoTab | Claude | hotovo 29. 11. (test zápisu 13/13 OK, API verze 2) |
| 3 | Rozhraní | `google.script.run` → `fetch`, konfigurace adresy API, přejmenování na DovoApp | Claude | hotovo 29. 11. (`web/`) |
| 4 | PWA | Manifest, ikona, service worker, offline, iOS meta, odhlášení maže mezipaměť | Claude | hotovo 29. 11. |
| 5 | Nasazení | GitHub Pages (Actions), provozní nasazení API | Claude; Pages případně Mirek | hotovo 29. 11. (web na Pages; provozní API bez zápisu, `/vyvoj/` = vývoj) |
| 6 | Testy | Automatické testy; služební PC, Android, iPhone | Claude + Mirek | služební PC OK 30. 11., iPhone OK 29. 11., Android OK 30. 11. |
| 7 | Přechod uživatelů | B1 odkáže na novou adresu, nové přihlášení, zpráva testerům | Claude připraví, Mirek rozešle | hotovo – B1 přesměrována 29. 11., zprávu testerům Mirek rozeslal 30. 11. |
| 8 | Úklid | B1 jen přesměrování, dokumentace | Claude | hotovo 30. 11. – editor B1 srovnán s nasazenou verzí 36 (jen přesměrování), staré rozhraní B1 odstraněno ze serveru DovoApp |

## Stav po dokončení (30. 11. 2026)
- Hlavní adresa DovoApp dočasně pracuje nad tabulkami „VÝVOJ …“ (čtení i zápis), živé tabulky DovoTab se nemění. Přepnutí na provoz a zápis do živých tabulek jen po schválení Mirkem.
- Zbývá: automatické testy do repozitáře; před zápisem do živých tabulek přesunout zápisy aplikace z vlastností skriptu do samostatného úložiště (limit 500 kB).

## Co musí udělat Mirek
1. Povolit přístup Claude k repozitáři (hotovo).
2. Potvrzovat autorizace Googlu u nových projektů Apps Script.
3. Zapnout GitHub Pages, pokud to oprávnění Claude neumožní.
4. Otestovat služební PC a vlastní telefony.
5. Rozeslat zprávu testerům.
6. Volitelně: přihlašovací údaje clasp do GitHub Secrets (automatické nahrávání `api/`).

## Rizika
- Blokace domén ve služební síti → ověřit včas.
- Studený start Apps Scriptu 1–3 s → zobrazit poslední uložený stav, data dotáhnout na pozadí.
- Data v mezipaměti telefonu → mazat při odhlášení a změně hesla.
- Zápis do DovoTab → vývoj jen nad kopiemi, zámek LockService, kontrola změny mezi načtením a zápisem, auditní záznam.
- Kvóty @gmail.com: 30 souběžných běhů, 6 min/běh, 100 e-mailů/den.
