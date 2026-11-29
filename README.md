# DovoApp

Webová aplikace pro plánování dovolených, fondu pracovní doby (FPD) a volna za svátky
na stanicích Seč, Chrudim a Hlinsko (směny A, B, C).

## DovoApp a DovoTab

Projekt má dvě větve. V kódu, dokumentaci i na Disku je důsledně rozlišujeme:

| | **DovoTab** | **DovoApp** |
|---|---|---|
| Co to je | Tabulky Google (SPRÁVCE CENTRÁLNÍ, PŘEHLED, 9 směn) a jejich skripty | Webová aplikace nad tabulkami (tento repozitář) |
| Role | Zdroj pravdy, výpočty, evidence | Rozhraní: přihlášení, role, přehledy, zápisy s kontrolami |
| Kde žije | Google Disk účtu stanice | GitHub (`web/` → GitHub Pages, `api/` → Google Apps Script) |

DovoApp do DovoTab přistupuje výhradně přes server v `api/`. Tabulky DovoTab se v tomto
repozitáři nespravují.

## Struktura

```
api/    Server DovoApp (Google Apps Script) – přihlášení, role, čtení a zápis do DovoTab
web/    Rozhraní DovoApp (statický web, PWA) – nasazuje se na GitHub Pages
docs/   Plán, postupy, CHANGELOG
```

## Prostředí

| Prostředí | Tabulky DovoTab | Server DovoApp |
|---|---|---|
| Vývoj | Kopie „VÝVOJ …“ ve složce *DovoTab VÝVOJ (kopie pro DovoApp)* | Vývojové nasazení Apps Script |
| Provoz | Živé tabulky ve složce *DovoTab beta* | Provozní nasazení Apps Script |

Zápis do tabulek se vyvíjí a testuje **jen proti vývojovým kopiím**.

## Bezpečnost

Repozitář je veřejný (podmínka bezplatných GitHub Pages). Proto v něm nesmí být:
ID tabulek, jména a e-maily osob, hesla, otisky hesel ani jiná tajemství.
Tyto hodnoty patří do `api/Config.gs` (mimo repozitář, vzor `api/Config.example.gs`)
nebo do vlastností skriptu (Script Properties).

## Stav

Fáze B2 – viz [docs/plan-b2.md](docs/plan-b2.md) a [docs/CHANGELOG.md](docs/CHANGELOG.md).
