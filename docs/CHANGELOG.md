# CHANGELOG – DovoApp

## 2026-11-29 – fáze 1 (repozitář)
- Založena struktura repozitáře (`api/`, `web/`, `docs/`), README s rozlišením DovoApp / DovoTab, pravidla v `CLAUDE.md`.
- Převzat kód B1 z projektu Apps Script „DovoTab demo“ (stav 29. 11. 2026) do `api/`: Code, Auth, Data, Setup, Logic, Api, Index, Styles, App, appsscript.json.
- Z `Data.gs` přesunuty ID sešitu SPRÁVCE a tabulka rolí podle příjmení do `api/Config.gs` (mimo repozitář); vzor `api/Config.example.gs`.
- Aplikace v kódu přejmenována z „DovoTab“ na „DovoApp“ (titulek, přihlašovací obrazovka, e-mail s kódem, text žádosti o výměnu, hlavičky souborů). Název DovoTab zůstává jen pro tabulky.
- Pro vývoj zápisu založeny kopie tabulek DovoTab „VÝVOJ …“ (11 souborů) v samostatné složce na Disku stanice.
