# CHANGELOG – DovoApp

## 2026-11-29 – fáze 2a (API a vývojový server)
- `doPost` jako JSON API pro rozhraní na GitHub Pages: tělo `text/plain` s JSON `{action, token, args}`, token jen v těle; jednotné odpovědi `{ok, data}` / `{ok:false, error, code}` (`BAD_JSON`, `NO_ACTION`, `TOO_LARGE`, `AUTH`, `ERROR`); limit těla 100 000 znaků.
- Akce `ping` bez přihlášení: název, verze (`DOVOAPP_VERZE`), prostředí, čas.
- Rozlišení prostředí `DOVOAPP_PROSTREDI` (VÝVOJ / PROVOZ) v `Config.gs`; ve vývoji aplikace zobrazuje upozornění, že data jsou z kopií „VÝVOJ …“.
- `setup()` přesunuto na začátek `Setup.gs`, aby po autorizaci v editoru neběžela jako výchozí funkce mazání zápisů.
- Vývojový server: projekt Apps Script „DovoApp API – VÝVOJ“ (účet stanice) nad „VÝVOJ SPRÁVCE CENTRÁLNÍ“, nasazení verze 1 (webová aplikace, Spustit jako: Já, Přístup: Kdokoli). Adresa je v `docs/prostredi.md`.
- Test z cizí domény (fetch POST text/plain bez preflightu): `ping` OK, chybové kódy `AUTH`, `BAD_JSON`, `NO_ACTION` OK; odezva 0,9–1,4 s.

## 2026-11-29 – fáze 1 (repozitář)
- Založena struktura repozitáře (`api/`, `web/`, `docs/`), README s rozlišením DovoApp / DovoTab, pravidla v `CLAUDE.md`.
- Převzat kód B1 z projektu Apps Script „DovoTab demo“ (stav 29. 11. 2026) do `api/`: Code, Auth, Data, Setup, Logic, Api, Index, Styles, App, appsscript.json.
- Z `Data.gs` přesunuty ID sešitu SPRÁVCE a tabulka rolí podle příjmení do `api/Config.gs` (mimo repozitář); vzor `api/Config.example.gs`.
- Aplikace v kódu přejmenována z „DovoTab“ na „DovoApp“ (titulek, přihlašovací obrazovka, e-mail s kódem, text žádosti o výměnu, hlavičky souborů). Název DovoTab zůstává jen pro tabulky.
- Pro vývoj zápisu založeny kopie tabulek DovoTab „VÝVOJ …“ (11 souborů: SPRÁVCE CENTRÁLNÍ, PŘEHLED, 9 směn; stav k 28. 11. 2026) ve složce *DovoTab VÝVOJ (kopie pro DovoApp – nepoužívat v provozu)* na Disku stanice.
- Kopie přepojeny mezi sebou (listy PŘIPOJENÍ), ověřeno exportem, že žádná neodkazuje na živé tabulky; povolen IMPORTRANGE mezi kopiemi (28 párů), importy načítají data. Pomocné funkce jsou v projektu Apps Script „DovoTab VÝVOJ – nástroje“ (mimo repozitář, patří k DovoTab).
- Poznatek: povolení IMPORTRANGE skriptem = `POST https://docs.google.com/spreadsheets/d/<cíl>/externaldata/addimportrangepermissions?donorDocId=<zdroj>` s OAuth tokenem a oprávněním k Disku (parametr `donorDocId`, ne `donorDoc`).
