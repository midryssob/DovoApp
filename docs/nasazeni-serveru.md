# Nasazení serveru DovoApp z repozitáře

Server DovoApp (složka `api/`) se do Google Apps Script nahrává **GitHub Action** „Nasazení serveru DovoApp“
(`.github/workflows/server.yml`). Kód se už nepřenáší ručně do editoru.

- **VÝVOJ:** automaticky po každé změně `api/` ve větvi `main` (nová verze + aktualizace implementace).
- **PROVOZ:** jen ručně – GitHub → Actions → „Nasazení serveru DovoApp“ → *Run workflow* → prostředí **PROVOZ**.
  Běží v prostředí GitHubu `provoz`; v *Settings → Environments → provoz* lze zapnout *Required reviewers* (Mirek),
  pak se PROVOZ nasadí až po jeho schválení.
- Před nahráním proběhne kontrola syntaxe a testy (`node --test tests/*.test.js`).
- `Config.gs` (ID tabulek, jména) v repozitáři není. Action si ho stáhne z projektu Apps Script a nahraje zpět beze změny;
  když v projektu chybí nebo patří jinému prostředí, nahrávání se zastaví.
- Ostatní soubory projektu jsou přesně obsah `api/`. **Úpravy přímo v editoru Apps Script se při dalším nasazení přepíšou** –
  upravujte jen v repozitáři. (Výjimka: `Config.gs` se upravuje v editoru.)

## Jednorázové nastavení (účet stanice)

1. **Rozhraní Apps Script API** – na účtu stanice zapnuto (script.google.com → Nastavení → Rozhraní Google Apps Script API = Zapnuto).
2. **Přihlášení clasp** na PC s Node.js (nodejs.org, verze LTS):
   ```
   npx @google/clasp@3 login
   ```
   Otevře se prohlížeč → vybrat účet stanice → v seznamu oprávnění zaškrtnout jen tři položky Apps Script:
   *Vytvoření a aktualizace projektů*, *Vytvoření a aktualizace nasazení*, *Publikování aplikace jako webové aplikace* → Pokračovat.
   Vznikne soubor `C:\Users\<jméno>\.clasprc.json`.
3. **Tajné hodnoty v GitHubu** – repozitář → *Settings → Secrets and variables → Actions → New repository secret*:

   | Název | Hodnota |
   |---|---|
   | `CLASPRC_JSON` | celý obsah souboru `.clasprc.json` |
   | `SCRIPT_ID_VYVOJ` | ID projektu „DovoApp API – VÝVOJ“ (editor → Nastavení projektu → ID) |
   | `DEPLOYMENT_ID_VYVOJ` | ID implementace VÝVOJ (Implementovat → Spravovat implementace) |
   | `SCRIPT_ID_PROVOZ` | ID projektu „DovoApp API – PROVOZ“ |
   | `DEPLOYMENT_ID_PROVOZ` | ID implementace PROVOZ |

4. Soubor `.clasprc.json` z PC smazat (token je už jen v GitHubu, šifrovaně).
5. Ověřit: Actions → „Nasazení serveru DovoApp“ → *Run workflow* (VÝVOJ) → zelená fajfka; v editoru VÝVOJ přibude nová verze.

## Zrušení přístupu

Token lze kdykoli odvolat: účet Google stanice → Zabezpečení → Připojení třetích stran → „clasp – The Apps Script CLI“ → Odebrat přístup.
Pak smazat tajnou hodnotu `CLASPRC_JSON`.
