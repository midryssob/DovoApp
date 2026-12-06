# Pravidla repozitáře DovoApp

- **Názvosloví:** DovoApp = webová aplikace (tento repozitář, `api/` + `web/`). DovoTab = tabulky Google a jejich skripty. Nezaměňovat v kódu, textech rozhraní, commitech ani dokumentaci.
- **Žádná osobní data ani tajemství v repozitáři** (je veřejný): ID tabulek, jména, e-maily, hesla, otisky. Patří do `api/Config.gs` (v .gitignore) nebo do Script Properties.
- **Zápis do tabulek DovoTab se vyvíjí a testuje jen proti vývojovým kopiím „VÝVOJ …“.** Provozní ID se používají až při nasazení do provozu po schválení.
- Texty rozhraní, komentáře a dokumentace česky.
- Token se posílá jen v těle požadavku, nikdy v URL.
- Každou změnu zapsat do `docs/CHANGELOG.md`. Změny, které uživatel uvidí, zapsat srozumitelně i do Novinek v aplikaci (`NOVINKY` ve `web/app-panely.js`, nejnovější nahoře).
- Server (`api/`) se nasazuje z repozitáře GitHub Action (`docs/nasazeni-serveru.md`): VÝVOJ automaticky po pushi do main, PROVOZ jen ručně po schválení. Kód needitovat v editoru Apps Script (přepíše se); výjimka je `Config.gs`.
- Před pushem spustit testy: `node --test tests/*.test.js`.
