# CHANGELOG – DovoApp

## 2027-01-02 – Sport (soustředění) od–do jako kurz (0.7.4)
- **Nové pravidlo (správce):** třetí druh v listu KURZY „Sport“ – stejná pravidla jako kurz včetně svátků (N × 7,5 − S × 16 za měsíc, svátek ve všední den 7,5 h VZS, sobota po pátečním konci bez hodin). V ZÁPIS kód Sport, na kartě FPD „Sport FPD“ / „Sport VZS“.
- Druhy jsou na jednom místě (`Logic.KURZ_DRUHY`, `Logic.kurzDruh`). Zápis Sport patřící k soustředění nejde stornovat samostatně; jednotlivé zápisy Sport (v den služby i hodiny mimo směnu) zůstávají možné a dřívější se nemění.
- **Oprava:** záporné hodiny kódu mimořádné přítomnosti na kartě FPD (např. ručně přepsané „Sport“ −1 h) aplikace vynechávala, tabulky je započetly → rozdíly v kontrole shody. Nově je počítá i aplikace.
- Stejná změna ve Správě stanic (`kurzDruh_`) a v kontrole karty FPD (IMP FPD F2). Testy v `tests/kurz.test.js`.

## 2027-01-02 – ozdravný pobyt: svátek jde do FPD (0.7.3)
- **Změna pravidla (správce):** svátek ve všední den ozdravného pobytu se počítá do N jako běžný den (7,5 h FPD), VZS za něj nevzniká. Svátek o víkendu nedává nic. Kurz beze změny (7,5 h VZS).
- `Logic.kurzPlan` má nový parametr druh, náhled (`coursePreview`) ho dostává z formuláře a přepočítá se i při změně druhu. Testy v `tests/kurz.test.js`.
- Stejná změna je ve Správě stanic (`kurzPlan_`), popis `docs/kurzy-dovotab.md`.

## 2027-01-02 – tisk žádosti o výměnu směny (web)
- Obrazovka Výměny směn: u převzaté a schválené výměny tlačítko „Vytisknout žádost“ (nad tlačítky Zrušit / Schválit) – náhled a tisk papírového formuláře „Žádost o výměnu směny“, dvě žádosti na A4 na výšku: horní za žadatele, dolní za přebírajícího (jména i dny prohozené).
- Předvyplní se jména (`byName`, `takerName`), řádná a odsloužená směna (`date`, `ret`) a pracoviště „ÚO Chrudim“. OEČ, podpisy a jejich data zůstávají prázdné. Mezi stanicemi a na přelomu roku server druhý den nezná, jeho kolonka zůstane v obou žádostech prázdná.
- `web/app-tisk.js` (`zadostSheet`, `zadostHtml`), náhled společný s tiskem měsíce (`tiskUkaz`, přepíná i `@page`). Server beze změny. Test `tests/tisk-zadost.test.js`.

## 2027-01-02 – VZS nelze zapsat na den svátku (0.7.2)
- **Nové pravidlo (správce):** `validate` odmítne kód VZS na den svátku, v nabídce kódů se ten den neukazuje. Ve svátek patří VVS. Tabulky DovoTab hlásí totéž v řádku Kontrola zápisu („VZS ve svátek – zapište VVS.“).
- Test v `tests/vzs-prevod.test.js`.

## 2027-01-02 – VVS nesahá na FPD ani na VZS (0.7.1)
- **Změna pravidla (správce):** VVS (volno ve svátek) znamená jen to, že osobě za ten svátek nevznikne VZS. Neubírá dřív nadělané VZS ani FPD. Dosud čerpalo 16 h z VZS a chybějící hodiny strhlo z FPD.
- VZS (volno za svátek) beze změny: 16 h z VZS od nejstarších, chybějící z FPD.
- `Logic.gs` (`_pruchod`), testy `tests/ledger.test.js` a `tests/vzs-prevod.test.js`. Stejná změna je v tabulkách DovoTab (SPRÁVCE, listy TOKY a VZS).

## 2027-01-01 – obrazovka Výměny směn (web)
- Moje: pod dlaždicemi tlačítko „Výměny směn“ se souhrnem a počtem výměn čekajících na uživatele. Seznam výměn a formulář žádosti se z Moje přesunuly na novou obrazovku (`web/app-vymeny.js`) s částmi Aktuální, Schválené a Nová žádost.
- U výměny je vidět, kterou službu uživatel předá a kterou odslouží. Nepřevzatá žádost na den, který už minul, se v seznamu neukazuje; převzatá ano, aby ji editor mohl schválit zpětně.
- Tlačítko Zpět v telefonu vrátí z obrazovky na Moje. Rozepsanou žádost nesmaže návrat do aplikace, nová verze ani klepnutí na upozornění.
- Server beze změny (`DOVOAPP_VERZE` zůstává 0.7.0). Test `tests/vymeny-obrazovka.test.js`.

## 2027-01-01 – upozornění do telefonu (0.7.0)
- **Nové:** Web Push i na zamčenou obrazovku. Server odesílá přímo z Apps Scriptu (`WebPush.gs`, knihovna `WebPushLib.gs`), bez další služby a bez nového oprávnění Googlu. Popis, postup nasazení a vypnutí: `docs/upozorneni.md`.
- Akce v `Api.gs` po uložení ohlásí událost (`hlas`), odešle ji `Upozorneni.gs` mimo zámek. Chyba odeslání zápis nezastaví, autor změny nic nedostane, důvod nepřítomnosti se neposílá.
- Účet → Upozornění: zapnutí na zařízení, osobní volby podle druhu (výchozí vše zapnuto), zkušební upozornění (`web/app-upozorneni.js`).
- Správa aplikace: vypnuto / jen správci / všichni (výchozí **všichni**) a připomínky VZS (výchozí vypnuto).
- Denní připomínky po 17:00 z časovače `zahrejMezipamet`, bez nového spouštěče.
- Novinka se ukáže jen tomu, komu jsou upozornění zpřístupněná (`upo: true`). Test `tests/upozorneni.test.js`.

## 2026-12-31 – výměna se zapisuje kódy „Směna A/B/C“ (0.6.10)
- **Změna (správce):** schválená výměna v rámci stanice už nezapisuje kód „Výměna“ + ruční doplnění, ale prohodí obě služby: žadatel dostane v den výměny kód směny, která ji převzala, a přebírající u své sousední služby (den před / po) kód směny žadatele. Do Doplnění 1–3 obě osoby připíší tabulky samy (`vymenaPlan`, `vymenaProtisluzba` v `Api.gs`).
- Kód „Výměna“ + doplnění zůstává jen tam, kde „Směna X“ v tabulkách nefunguje: výměna mezi stanicemi a na přelomu roku.
- Převzít výměnu nejde, když má přebírající na své předávané službě už zapsaný kód. Při schválení se kontrolují oba dny i doplnění.
- Zrušení a storno poznají nové i starší zápisy (`stranaVymeny`). Podrobnosti výměny ukazují, kdy žadatel slouží na oplátku.

## 2026-12-31 – výměna: stačí schválení jednoho editora (0.6.9)
- **Změna pravidla (správce):** `swapDecide` – převzatou výměnu schválí editor kterékoli z obou směn a oba zápisy se provedou hned. Dřív bylo potřeba schválení obou směn. Zamítnout může dál kterýkoli z nich.
- **Oprava:** po prvním souhlasu žádost zmizela schvalujícímu editorovi i tomu, kdo ji převzal, a hláška zněla „Schváleno“, i když se nic nezapsalo. `swapsFor` ji teď ukazuje i přebírajícímu (`taken`), hláška zní „Výměna schválena a zapsána do tabulek“.
- Převzaté žádosti s jedním dřívějším souhlasem se samy nezapíšou; schválí je znovu editor kterékoli z obou směn. Testy ve `tests/vymena.test.js` a `tests/vymena-detail.test.js`.

## 2026-12-30 – výměna: výběr požadované směny (web)
- Formulář „Vyměnit směnu“: místo textu „Žádost se pošle na všechny ostatní směny“ kolonka **Požadovaná směna** nad „Potřebuji“ – Kdokoliv (`*`), nebo jedna ze dvou směn, do kterých uživatel nepatří. Hláška po odeslání a text pro WhatsApp uvádějí zvolenou směnu.
- Server beze změny: `swapCreate` konkrétní směnu už uměl a vlastní směnu odmítá (`DOVOAPP_VERZE` zůstává 0.6.8). Testy ve `tests/vymena.test.js` a `tests/vymena-detail.test.js`.

## 2026-12-30 – „Slouží na jiné směně“ bez popisku (web)
- Výběr důvodu nepřítomnosti: tlačítka typu „Přeřazení směny“ ukazují jen kód (Směna A/B/C), bez popisu z listu KÓDY. Ostatní skupiny beze změny. Jen web.

## 2026-12-30 – tisk měsíce směny na A4 (web)
- Směna → „Vytisknout měsíc“: náhled a tisk rozpisu vybrané směny a měsíce na jednu stranu A4 na šířku – členové s funkcemi (V, S, L; zástupci se neoznačují), kódy, doplnění, počet osob, „Stav k …“. Přepínač „Prázdný rozpis“ = bez zápisů, s volným řádkem.
- Nový soubor `web/app-tisk.js`, styly `.tk-*` a `@page` ve `styles.css`, kostra v `sw.js`. Data z akcí `month` a `day`, nic nezapisuje; server beze změny (`DOVOAPP_VERZE` zůstává 0.6.8).
- Školní prázdniny u dat jsou v `TISK_PRAZDNINY` – každý rok doplnit (stejné termíny jako `PRAZDNINY` ve Správě stanic). Test `tests/tisk.test.js`.

## 2026-12-30 – hláška po odeslání žádosti o výměnu (web)
- **Oprava:** „Odesláno na 1 směny“ počítalo odeslané žádosti (od zavedení volby „kterákoli volná směna“ je vždy jedna), ne oslovené směny. Nově „Žádost odeslána směnám A a B (stanice)“. Při chybě serveru hláška „Odesláno na 0 směny“ už nepřekryje důvod a formulář zůstane vyplněný.
- Podrobnosti výměny: popisek „Požaduje výměnu směny“ (dřív „Předává službu na směně“). Jen web.

## 2026-12-30 – podrobnosti žádosti o výměnu (web)
- Klepnutí na řádek výměny (Moje → Výměny směn, Velitel → Výměny ke schválení) otevře panel se dnem, stavem, žadatelem, směnami, požadovanou pozicí, převzetím, schválením obou směn a poznámkou. Tlačítka panelu spouštějí stejné akce jako v řádku.
- Text řádku se zalamuje místo ořezání, v Moje přibyla požadovaná pozice. `app-moje.js` (`vymenaSheet`, `vymenaUdaje`), `app-velitel.js`, `styles.css`. Novinky.
- Jen web, server beze změny (`DOVOAPP_VERZE` zůstává 0.6.8). Test `tests/vymena-detail.test.js`.

## 2026-12-28 – zapomenuté heslo: zadání kódu se neztratí (web)
- **Oprava:** kód z e-mailu přišel, ale nebylo ho kam zadat. Krok obnovy hesla byl jen v paměti stránky, takže po jejím novém načtení (telefon aplikaci na pozadí ukončil, automatická aktualizace) se ukázalo přihlášení; při pozdní odpovědi serveru zůstala obrazovka u žádosti.
- `app-prihlaseni.js`: rozpracovaná obnova se pamatuje v zařízení 10 minut (`dt_obnova` – jen e-mail, krok a čas), `boot()` na ni naváže. Když odpověď serveru nedorazí, ukáže se zadání kódu. Nové tlačítko „Kód už mám“. Kód se neodešle dvakrát (šestá číslice + Enter).
- `app-ramec.js`: automatická aktualizace nepřeruší obnovu hesla. `app-zaklad.js`: `call()` předává druh chyby spojení.
- Jen web, server beze změny (`DOVOAPP_VERZE` zůstává 0.6.8). Test `tests/obnova-hesla.test.js`.

## 2026-12-27 – zrušení hodin mimo směnu, čitelnost tmavého režimu (0.6.8)
- **Oprava:** hodiny mimo směnu (IMZ, cvičení…) nešly v aplikaci zrušit. `Api.gs` nová akce `extras` = hodiny mimo směnu členů směny, které smí uživatel zrušit (bez řádků kurzů). Web: formulář „Mimo směnu FPD“ má dole seznam s tlačítkem Zrušit (potvrzení druhým klepnutím), ruší akcí `storno`.
- `Tab.gs` storno řádku karty FPD kontroluje kromě jména i kód a hodiny, aby se nesmazal jiný řádek téže osoby.
- Web, tmavý režim: světlejší vedlejší text a okraje, barvy dnů směn jako proměnné (`--sm-a/b/c`), vybraný řádek v „Moje dovolená a nepřítomnost“ (dřív bílý text na světle modré), pole formuláře výměny a doplnění ve stejném stylu jako ostatní. Oranžová v kalendáři tmavší kvůli kontrastu.
- Test `tests/hodiny-mimo-smenu.test.js`. `DOVOAPP_VERZE` = 0.6.8.

## 2026-12-27 – hlavní adresa na PROVOZ (web, větev `prepnuti`)
- `web/config.provoz.js`: kořen webu = server PROVOZ (živé tabulky DovoTab), klíč úložiště `p_` – po přepnutí se každý jednou přihlásí stejným heslem (hesla přenesena funkcí `prenosVlastnostiOstre`).
- `docs/prostredi.md` bez „dočasně na VÝVOJ“. Novinky: běh na ostrých tabulkách, zápisy ze zkušebního období zadat znovu, nové přihlášení.
- Připraveno 21. 12. 2026 ve větvi `prepnuti`, sloučení do `main` = přepnutí 27. 12.
- PROVOZ: `ZAPIS_DO_TABULEK = true`, 21 hesel přeneseno z VÝVOJ, zápisy na VÝVOJ zmrazené. Zkušební žádosti na PROVOZ i zápisy v živých tabulkách smazány na pokyn správce (záloha tabulek 27. 12. 9:05), ostrý provoz začíná bez záznamů.
- Složka tabulek na Disku se jmenuje „DovoTab“ (dřív „DovoTab beta“).

## 2026-12-27 – text zmrazení zápisů bez data (příprava přepnutí)
- Přepnutí na živé tabulky přesunuto z 30. 12. na 27. 12. `Prepnuti.gs`: hláška při zmrazených zápisech neuvádí datum („do dokončení přepnutí“). Jen text, `DOVOAPP_VERZE` zůstává 0.6.7.

## 2026-12-22 – Převod VZS z minulého roku, čerpání v den propadnutí (0.6.7)
- **Oprava:** aplikace nečetla list **VZS PŘEVOD** (SPRÁVCE CENTRÁLNÍ), takže VZS převedené z minulého roku neukazovala a při čerpání strhla hodiny z FPD. `Data.gs` `vzsPrevod_` list čte (`vzsPrev` u osoby), `Logic.gs` `_pruchod` z něj založí nejstarší položky s původním datem služby (propadnutí + 3 měsíce).
- **Oprava (rozhodnutí správce 22. 12.):** v den propadnutí jde VZS ještě čerpat, stejně jako v tabulkách; dřív propadlo už na začátku toho dne.
- `Shoda.gs`: tabulky odečítají VZS propadající poslední den měsíce už v zůstatku toho měsíce, kontrola s tím počítá.
- Novinky. Testy `tests/vzs-prevod.test.js`. `DOVOAPP_VERZE` = 0.6.7.

## 2026-12-22 – Směna: popis tlačítka (web)
- Tlačítko na Směně se jmenuje „Plánovaná nepřítomnost (D, K, OP)“.

## 2026-12-22 – Kurz a OP v Plánované nepřítomnosti (0.6.6)
- Web: v „Plán. nepřítomnost“ volby **Kurz (od–do)** a **Ozdravný pobyt (od–do)** otevřou formulář kurzu s předvyplněnou osobou, datem a druhem (dřív tam byly denní kódy Kurz/OP). Samostatné tlačítko „Kurz / OP“ na Směně zrušeno, „Plán. nepřítomnost“ je přes celou šířku. Panel osoby (Kurz nebo OP od–do) zůstává.
- Texty chyb v `Logic.gs` / `Api.gs` odkazují na Plán. nepřítomnost. Novinky. `DOVOAPP_VERZE` = 0.6.6.

## 2026-12-22 – Směna: výběr měsíce (web)
- `app-smena.js`: nad datumy služeb výběr měsíce (leden–prosinec evidovaného roku); přepne na první službu vybrané směny v měsíci (akce `day`, `nextFrom`). Novinky.

## 2026-12-22 – Kurzy a OP v „Moje dovolená a nepřítomnost“, oprava OP → K (0.6.5)
- `Api.gs` `leave`: vrací `courses` (kurzy a ozdravné pobyty osoby z listu KURZY, bez zrušených) a u záznamů K/OP ve dnech kurzu `course: true`. Web (`app-moje.js`): kurz/OP jako jeden řádek od–do s druhem a výsledkem, jeho K/OP dny jen v kalendáři, bez tlačítka Stornovat.
- **Oprava (DovoTab, Správa stanic):** ozdravný pobyt zapsaný z aplikace se zapsal jako K – signál z DovoApp zpracovávala implementace „Signál z DovoApp“ ve verzi 4 (bez sloupce Druh). Vydána verze 5; 2 ozdravné pobyty ve VÝVOJ přepočteny (K → OP, Kurz FPD → OP FPD). Pravidlo: po každé změně kurzů v Provoz.gs vydat novou verzi implementace.
- `DOVOAPP_VERZE` = 0.6.5.

## 2026-12-22 – Ozdravný pobyt jako kurz (0.6.4)
- Pravidlo (správce 22. 12.): ozdravný pobyt se počítá stejně jako kurz (N × 7,5 − S × 16 po měsících, svátek ve všední den 7,5 h VZS, sobota po pátečním konci bez hodin).
- DovoTab: list KURZY má sloupec **M Druh** (prázdné / Kurz, nebo Ozdravný pobyt). Pro OP zapíše Správa stanic do dnů služby **OP** a na kartu FPD **OP FPD** / **OP VZS**. IMP FPD F2 bere OP FPD/OP VZS stejně jako Kurz FPD/Kurz VZS (text „VZS z kurzu / OP – …“). Ověřeno na VÝVOJ Chrudim A.
- `Logic.gs`: OP FPD → FPD, OP VZS → VZS; OP nejde zapsat ručně ani se nenabízí; `isCourseCode` zahrnuje OP. `Api.gs`: `courseAdd` s `kind` (Kurz / Ozdravný pobyt), seznam kurzů s druhem; ruční OP mimo kurz jde dál stornovat. `Tab.gs`: KURZY čte A–M, zapisuje Druh.
- Web: formulář „Kurz / ozdravný pobyt“ s výběrem druhu, tlačítko na Směně „Kurz / OP“. Novinky. Test v `tests/kurz.test.js`. `DOVOAPP_VERZE` = 0.6.4.

## 2026-12-21 – oprava VZS za službu 31. 12. (0.6.3)
- Našla ji první kontrola shody (VÝVOJ, 1008 řádků osob, 28 rozdílů): celá směna C všech stanic měla v prosinci v aplikaci o 1 h VZS méně než tabulky. Směna C slouží 31. 12. 2027 a služba den před svátkem dává 1 h (část po půlnoci 1. 1. 2028); aplikace znala jen svátky evidovaného roku. `Logic.gs` `isHol`: 1. 1. je svátek vždy. FPD a dovolená se shodovaly u všech.
- Test v `tests/kurz.test.js`. `DOVOAPP_VERZE` = 0.6.3. Nasazeno: VÝVOJ i PROVOZ 21. 12. 2026 (PROVOZ po schválení, @13).
- Náhled kurzu přes přelom roku: část v dalším roce zapíšou tabulky samy po přechodu roku (DovoTab `nrVycisti_` od 21. 12. přenáší nedokončené kurzy).

## 2026-12-21 – kontrola shody tabulky × aplikace (0.6.2)
- Nový `api/Shoda.gs`: jednou denně (časovač `zahrejMezipamet`, po 5:00) porovná u každé osoby a měsíce ve všech 9 souborech směn sloupce ZÁPIS N (FPD zůstatek), O (VZS zůstatek), P (dovolená zbývá) se stavem z `Logic.ledger` ke konci měsíce. Tabulky a aplikace počítají nezávisle, rozdíl = chyba v jednom z výpočtů (regresní kontrola nad skutečnými daty, jen čtení, nic nezapisuje).
- Výsledek: vlastnost `SHODA_POSLEDNI` (nejvýš 25 rozdílů), Správa aplikace (řádek „Shoda tabulky × aplikace“), report využití. Ručně: `kontrolaShody` v editoru.
- Testy `tests/shoda.test.js`. `DOVOAPP_VERZE` = 0.6.2.

## 2026-12-21 – kurzy: střety a hraniční případy, úklid přihlášení (0.6.1)
- **Střety kurzu** (`Logic.gs` `kurzKolize`): `kurzPlan` vrací `conflicts` = zápisy osoby ve dnech kurzu a v sobotě po pátečním konci (kód ve službě, doplnění jiné směny/stanice, FPD). Náhled je ukáže červeně, `courseAdd` kurz se střetem odmítne. Správa stanic sama odmítá jen obsazené dny služby; doplnění a FPD mimo službu dřív neviděla a kurz by se zapsal (dvojí hodiny).
- **Osoba na kurzu** (`Api.gs` `kurzOsoby` / `hlidejKurz`): nenabízí se k doplnění (`candidates`, i přesun), žádost o doplnění na ni nejde vyřídit, nemůže převzít výměnu a nejde jí zapsat kód ani dovolenou na den kurzu (od–do + sobota po pátečním konci). Dřív byla ve dnech kurzu mimo službu „volná“.
- `Tab.gs` `tabKurzyAktivni_`: kurzy všech 9 směn v mezipaměti 10 min (`kurzy_akt`), maže se po zápisu/zrušení kurzu z aplikace a při „Obnovit z tabulek“. `Data.gs` backend `coursesActive`.
- **Úklid přihlášení** (`Auth.gs` `uklidTokenu`, denně z `zahrejMezipamet`): maže tokeny osob, které už nejsou v APLIKACE, a nedokončená ověření kódem starší 48 h. Pojistka: při méně než 10 osobách s e-mailem (chyba čtení) se osoby nekontrolují. Tokeny dřív jen přibývaly – vlastnosti skriptu mají limit 500 kB.
- Zaplnění vlastností skriptu: Správa aplikace (řádek „Vlastnosti serveru“) a report využití (varování od 60 %).
- Ověřeno: žádosti jsou na listu ŽÁDOSTI v auditní tabulce, zápisy v ostrém režimu jdou rovnou do tabulek DovoTab; ve vlastnostech zůstávají jen hesla, přihlášení a nastavení.
- Testy `tests/kurz.test.js`, `tests/doplneni.test.js`, `tests/uklid-tokenu.test.js`. Novinky. `DOVOAPP_VERZE` = 0.6.1.

## 2026-12-21 – Kurz: viditelnější vstup (web)
- Směna: nové tlačítko **Kurz** v liště zápisů (tlačítka se zalomí po dvou). Panel osoby na dni služby (volný den k zápisu) má „Kurz od–do“ s předvyplněnou osobou a datem od. Odkaz uvnitř „Mimo směnu FPD“ zrušen. Novinky upraveny.

## 2026-12-21 – Kurz od–do (0.6.0)
- Pravidlo (správce 21. 12.): za každý měsíc kurzu FPD = N × 7,5 h (Po–Pá kurzu bez svátků) − S × 16 h (služby osoby v době kurzu); svátek ve všední den kurzu = 7,5 h VZS (propadá datum + 3 měsíce); sobota po kurzu končícím v pátek = omluvená nepřítomnost (K, bez hodin, mimo S). Kurz libovolně dlouhý.
- DovoTab (mimo repozitář): v každém souboru směny list **KURZY** (Jméno, Od, Do, Poznámka, Zrušit). Správa stanic (`kurzyZpracuj_`, popis v `docs/kurzy-dovotab.md`) zapíše K do dnů služby a na kartu FPD řádky **Kurz FPD** (po měsících, i záporné) a **Kurz VZS** (7,5 h za svátek). Nový kód **K** v KÓDY (Nepřítomnost, FPD 0).
- `Logic.gs`: `Kurz FPD` jde do FPD (i záporně), `Kurz VZS` = nová šarže VZS k datu svátku; `kurzPlan` = náhled výpočtu; K nejde zapsat ručně ani se nenabízí; `isCourseCode`.
- `Api.gs`: akce `courses` (kurzy směny z listu KURZY), `coursePreview`, `courseAdd` (řádek do KURZY domovské směny + signál Správě stanic; kontrola překryvu kurzů osoby), `courseCancel` (zaškrtne Zrušit). Storno jednotlivých zápisů kurzu (K, Kurz FPD, Kurz VZS) se odmítne – ruší se celý kurz.
- `Tab.gs`: `tabKurzy_`, `tabKurzZapis_`, `tabKurzZrus_`; signál Správě stanic i pro buňky `KURZY!…`. `Data.gs`: backend `courses`, `courseAdd`, `courseCancel` (zápis jen se zapnutým zápisem do tabulek). `Prepnuti.gs`: nové akce v `ZAPISOVE_AKCE`.
- Web: Mimo směnu FPD → „Kurz od–do“ – formulář s okamžitým náhledem výpočtu a seznam kurzů směny se stavem zpracování a tlačítkem Zrušit. Novinky.
- Testy `tests/kurz.test.js`. `DOVOAPP_VERZE` = 0.6.0.

## 2026-12-21 – generálka přepnutí (provoz, bez změny kódu)
- Hesla přenesena na PROVOZ naostro (`prenosVlastnostiOstre`: 20 hesel, SALT shodný); 30. 12. se přenos zopakuje.
- `/nahled/` (větev `nahled`) dočasně míří na server PROVOZ (`web/config.js` ve větvi) – generálka čtení živých tabulek. Po přepnutí (M8) se vrátí k náhledům změn.
- Signál ze Správy stanic do DovoApp (C7) zapnut: `DOVOAPP_URL` / `DOVOAPP_KLIC` = server PROVOZ, zkušební signál OK.

## 2026-12-21 – nástroje pro přepnutí na živé tabulky (0.5.9, milník M2)
- Nový `api/Prepnuti.gs` (spouští se ručně v editoru, každá funkce hlídá prostředí):
  - **Přenos hesel (R2):** `prenosHeselExport()` na VÝVOJ zapíše `SALT`, `pwd_*`, `SPRAVCI` a `EMAILY_NAVIC` do dočasné tabulky na Disku účtu stanice („DovoApp – přenos hesel VÝVOJ → PROVOZ“). Na PROVOZ `prenosVlastnosti()` = zkušební běh (jen počty a rozdíly), `prenosVlastnostiOstre()` = zápis `setProperties(…, false)`, smazání tokenů `tok_*` PROVOZU a otisků se starým SALT, kontrola počtu hesel. `SPRAVCI` a `EMAILY_NAVIC` se slučují. Obě funkce na PROVOZ dočasnou tabulku na konci vyprázdní. Tokeny se nepřenáší (web PROVOZ má klíč úložiště `p_`).
  - **Zmrazení zápisů (R4):** `zmrazeniZapnout()` / `zmrazeniVypnout()` – vlastnost `ZAPIS_ZMRAZEN`. API pak odmítne zapisovací akce (`ZAPISOVE_AKCE`) s kódem `FROZEN` a textem pro uživatele; čtení funguje a text se ukáže jako upozornění v aplikaci.
  - **Časovač VÝVOJ (C6):** `casovacVypnout()` / `casovacZapnout()` – vlastnost `CASOVAC_VYPNUT`; `zahrejMezipamet` spuštěná časovačem hned skončí. Nepotřebuje nové oprávnění (mazání spouštěčů by vyžadovalo `script.scriptapp`).
- `Data.gs` (`notice`, `frozen`, `zahrejMezipamet`) a `Api.gs` (`dispatch`) – napojení; bez nastavených vlastností se chování nemění.
- Testy `tests/prepnuti.test.js`. `DOVOAPP_VERZE` = 0.5.9.
- Nasazeno: VÝVOJ automaticky, PROVOZ 21. 12. 2026 po schválení. Zkušební běh přenosu hesel 21. 12. prošel (export SALT + 20 hesel z VÝVOJ, `prenosVlastnosti` na PROVOZ). Při něm se na PROVOZ potvrdilo oprávnění `drive.metadata.readonly`, které od 16. 12. chybělo – zahřívání jen změněných souborů (C6) proto na PROVOZ nefungovalo (běh ~30 min/den).
- Správa stanic (DovoTab, mimo repozitář): vložena `dovoAppSignal_` podle `docs/signal-dovotab.md`, volaná po `smenaOnEdit` a `presunyOnEdit` (obalené funkcemi `smenaOnEdit_` / `presunyOnEdit_`), verze 3 implementace „Signál z DovoApp“. Neaktivní, dokud nejsou vlastnosti `DOVOAPP_URL` / `DOVOAPP_KLIC` (nastaví se 30. 12.).

## 2026-12-19 – pojistka „stiskněte znovu pro ukončení“ (web)
- `app-panely.js`: pod aplikací se do historie vloží záznam `{ dovoExit: 1 }` (poprvé až po prvním `pointerdown`, protože Chrome záznamy bez interakce uživatele při Zpět přeskakuje). Zpět bez otevřeného panelu ho odebere a ukáže toast „Pro ukončení stiskněte Zpět znovu“; další Zpět do 2 s aplikaci opustí, jinak se pojistka obnoví. Otevření panelu během těch 2 s pojistku obnoví hned (pod panelem). Starý záznam panelu po obnovení stránky se přepíše na pojistku.
- Novinky.

## 2026-12-19 – Android: Zpět zavře panel (web)
- `app-panely.js`: `openSheet` přidá do historie záznam `{ dovoSheet: 1 }`, `popstate` při otevřeném panelu panel zavře, takže systémové Zpět (tlačítko i gesto na Androidu, Zpět v prohlížeči) aplikaci neopustí. Zavření jinou cestou (`closeSheet` – Zavřít, uložení, klepnutí vedle) záznam uklidí přes `history.back()` a jeho `popstate` ignoruje; panel otevřený během úklidu si záznam přidá až po něm. Přepnutí panelu na jiný (`openSheet` nad otevřeným) nový záznam nepřidává. Starý záznam po obnovení stránky se přepíše `replaceState`.
- Novinky.

## 2026-12-16 – žádost o doplnění: výběr jako u výměny + funkce (0.5.8)
- `Api.gs` `reqFill`: `shift: '*'` = kterákoli volná směna stanice (uloží `offShifts` = směny, které ten den neslouží; žádost dostanou editoři všech), nové pole `need` (stejné hodnoty jako u výměny, `SWAP_NEEDS`). Souběžná žádost se odmítne, když se oslovené směny překrývají.
- Pomocné `reqTargets` / `reqHits` / `reqShiftLabel` / `editorZadosti`: vyřídit smí editor kterékoli oslovené směny; `candidates` u žádosti nabízí volné členy oslovených směn (a přesun sloužících) jen s požadovanou funkcí (`needOk`); `reqDecide` odmítne osobu bez funkce (kromě Správce). Přehledy (Velitel, měsíc) ukazují oslovené směny jako „A/B“, u vyřízené směnu vybrané osoby.
- Web: formulář žádosti – Den, Stanice, „kterákoli volná směna“ (doporučeno) nebo konkrétní směna, Potřebuji, Poznámka. Řádek žádosti ukazuje „hledá …“, výběr osoby to připomene. Novinky.
- Testy `tests/doplneni.test.js`. `DOVOAPP_VERZE` = 0.5.8.
- Ověřeno v aplikaci na VÝVOJ (žádost „kterákoli volná směna“ + Velitel, nabídka jen velitelů/zástupců, duplicita a neznámá funkce odmítnuty, testovací žádost zamítnuta). PROVOZ nasazen 16. 12. 2026 po schválení (DovoApp API PROVOZ 0.5.8).

## 2026-12-16 – velitelé vidí i jiné stanice (0.5.7)
- `Api.gs` `stationAllowed`: přehled jiné stanice (Směna, Měsíc, Přehled velitele) smí kromě Správce i každý, kdo má kartu Velitel (velitelská role + Editor). Jen ke čtení – zápis dál hlídá `canEdit` (vlastní stanice/směna). „Všechny stanice“ v Přehledu velitele zůstává jen pro Správce. `me` vrací `perms.otherStations`; web podle něj ukáže výběr stanice na Směně a v Měsíci.
- Podnět: Hodek (Velitel družstva, Chrudim A) dostal v Přehledu velitele „Přehled jiné stanice není pro vaši roli dostupný“.
- Test `tests/stanice.test.js`. Novinky. `DOVOAPP_VERZE` = 0.5.7.

## 2026-12-16 – Android: systémové lišty v barvě aplikace (web)
- `theme-color` (index.html, offline.html, manifest) = barva pozadí aplikace (#f3f4f6, tmavý motiv #0e1115) místo červené #c8102e; `applyTheme` ji nastaví podle zvoleného motivu. V nainstalované aplikaci na Androidu tak stavový řádek i spodní navigační lišta splynou s aplikací jako na iOS. Úplné skrytí stavového řádku (`display: fullscreen`) záměrně ne – zmizely by hodiny a oznámení.
- Novinky.

## 2026-12-16 – kódy nepřítomnosti vidí všichni (0.5.6)
- Rozhodnutí správce: důvod nepřítomnosti (kód) u ostatních vidí každý přihlášený, nejen velitelské role a správce. `Logic.gs` `canSeeCodes` vždy true; `Api.gs` `month` vrací seznam nepřítomných se jménem a kódem i příslušníkům (dřív jen počet).
- Podnět: hlášení „Android ukazuje jen nepřítomen, iOS D2/D3“ – rozdíl nebyl v zařízení, ale v roli přihlášeného (příslušník s oprávněním Editor kódy neviděl, i když je smí zapisovat).
- Novinky. `DOVOAPP_VERZE` = 0.5.6.

## 2026-12-16 – Správa aplikace: jak server vidí osobu (0.5.5)
- `Sprava.gs` op `osoba` + Správa aplikace v rozhraní: podle části jména nebo e-mailu ukáže, jakou roli, oprávnění (Editor/Čtenář), funkci velitele a zda kartu Velitel osobě server přiděluje. Pro dohledání hlášení typu „nevidím kartu Velitel“ bez přihlášení za uživatele.
- Podnět: hlášení, že Hodek (Chrudim A, Velitel, Editor) nevidí kartu Velitel; data VÝVOJ i Config.gs jsou v pořádku, podle pravidla kartu mít má.
- Test v `sprava.test.js`. `DOVOAPP_VERZE` = 0.5.5.

## 2026-12-16 – zahřívání mezipaměti jen při změně (šetří limit běhu časovačů)
- `Data.gs` `zahrejMezipamet`: časovač si nejdřív zjistí čas poslední změny SPRÁVCE a 9 souborů směn (pokročilá služba Drive v3, jen metadata) a znovu čte jen soubory změněné od minulého běhu nebo bez mezipaměti (zápis z aplikace, signál). Nezměněným jen prodlouží platnost mezipaměti (pod zámkem skriptu kvůli souběžnému zápisu). Jednou za hodinu a při ručním spuštění se načte vše (pojistka pro hodnoty ze vzorců, které čas změny souboru neposunou). Když čas změny zjistit nejde, zahřívá se celé jako dřív.
- Důvod: běh časovače 26–31 min/den na server (rozpočet 30 min, limit účtu ~90 min sdílený se Správou stanic), 14. 12. vynecháno 20 zahřátí.
- Nové oprávnění `drive.metadata.readonly` (appsscript.json) – **po nasazení hned potvrdit v editoru**, jinak server neodpovídá.
- Testy `tests/zahrivani.test.js` (4).

## 2026-12-12 – incident: vlastnosti serveru VÝVOJ, napojení signálu
- Při vkládání `TAB_SIGNAL_URL` / `TAB_SIGNAL_KLIC` přes formulář Nastavení projektu → Vlastnosti skriptu se uložily jen 2 vlastnosti a ostatní na serveru VÝVOJ zmizely (SALT, hesla `pwd_*`, tokeny `tok_*`, SPRAVCI, SIGNAL_KLIC…). Data tabulek nedotčena (SPRAVCE_ID_DEFAULT v Config.gs vede na kopie VÝVOJ).
- Obnoveno se souhlasem správce (20:44): SALT, 11 × `pwd_*` a SPRAVCI zkopírovány ze serveru PROVOZ dočasnou funkcí (hned smazána); hesla na VÝVOJ jsou teď stejná jako na PROVOZ. Přihlášená zařízení na VÝVOJ se musí přihlásit znovu (tokeny nešly obnovit). Server VÝVOJ i PROVOZ ověřeně odpovídají.
- **Pravidlo: vlastnosti skriptu needitovat přes formulář Nastavení projektu** – nastavovat je funkcí (`setProperties(…, false)`) nebo přes Správu aplikace.
- Signál Správě stanic: `TAB_SIGNAL_URL` a `TAB_SIGNAL_KLIC` nastaveny na VÝVOJ i PROVOZ, oprávnění `script.external_request` nasazeno a potvrzeno na VÝVOJ i PROVOZ (PROVOZ 20:56, ověřeno – oba servery odpovídají). Signál běží na obou.

## 2026-12-12 – signál Správě stanic po zápisu z aplikace
- `Tab.gs`: po zápisu a stornu v listu ZÁPIS (vlastní kód, doplnění, výměna) pošle server signál Správě stanic (`tabSignalTab_`). Tabulky pak do ~1–2 min provedou totéž co při ruční úpravě – hlavně přepočet Hospodářské (služba v kuchyni) při nepřítomnosti zapsané z aplikace. Dřív až noční kontrola ve 2:30.
- Nové oprávnění `script.external_request` (appsscript.json); vlastnosti `TAB_SIGNAL_URL`, `TAB_SIGNAL_KLIC`. Chyba signálu zápis nezastaví. Popis: docs/signal-dovotab.md.

## 2026-12-12 – DovoTab C2 a C4: FPD jen do ř. 301, hlídání limitu běhu časovače
- C2 (`Tab.gs`): karta FPD se čte i zapisuje jen v řádcích 2–301 (`TAB_FPD_POSLEDNI`) – tabulky DovoTab (ZÁPIS T/U) dál nepočítají. Dřív aplikace hledala volný řádek až do konce listu (1 000 řádků) a zápis pod ř. 301 by se do salda nezapočítal. Plný list hlásí srozumitelnou chybu.
- C4 (`Data.gs`, `Vyuziti.gs`): časovač `zahrejMezipamet` si zapisuje denní součet svého běhu (vlastnost `BEH_CASOVACE`, 14 dní). Po vyčerpání rozpočtu 30 min/den (`BEH_LIMIT_MIN`, lze přepsat `BEH_LIMIT_MIN_CONFIG` v Config.gs) se zahřívání do půlnoci vynechává, aby DovoApp VÝVOJ + PROVOZ a Správa stanic nepřekročily limit účtu ~90 min/den. Report využití nově obsahuje tabulku běhu po dnech (červeně nad 80 % rozpočtu). Ručně: `behStav()`.
- C3 ověřeno: dovolená / výběr FPD na svátek se v aplikaci nenabízí a zapisuje se jako VVS (`holidayCode`) – beze změny.

## 2026-12-12 – příprava přechodu na živé tabulky (kroky 3–6)
- Termín přepnutí: 30. 12. 2026; hesla se přenesou ze serveru VÝVOJ na PROVOZ (vlastnosti SALT a pwd_*).
- Krok 3: živá SPRÁVCE CENTRÁLNÍ porovnána s kopií VÝVOJ – KÓDY a NASTAVENÍ shodné, PŘIPOJENÍ vede na živé soubory směn (žádný na VÝVOJ), rozložení listu ZÁPIS včetně řádků Doplnění 4–5 shodné ve všech 9 souborech. Rozdíly v OSOBY: 5 funkcí (zástupce velitele / strojníka) je jen v živé tabulce, 1 osoba má v živé tabulce Oprávnění Čtenář místo Editor.
- Krok 4: Config.gs serveru PROVOZ – nová auditní tabulka „DovoApp – auditní záznam (PROVOZ)“, role a příjemci shodně s VÝVOJ, doplněn VYUZITI_PRIJEMCI_JMENA, ZAPIS_DO_TABULEK = false.
- Krok 5: server PROVOZ nasazen z GitHubu (0.5.4), `prevestZadostiNaList` převedl 7 starých žádostí z vlastností na list „ŽÁDOSTI PROVOZ“.
- Krok 6: na serveru PROVOZ už běží časovač `zahrejMezipamet` (čte živé tabulky; po nasazení posílá i report využití).

## 2026-12-12 – C4 pomocné funkce v Api.gs, Ž1 časy na listu ŽÁDOSTI (0.5.4)
- Ž1 (`Zadosti.gs`): nový řádek se zapisuje do oblasti s formátem text (dřív `appendRow` → Tabulky převedly časy na datum). Starý list bez textového formátu se při prvním zápisu jednou opraví: sloupce dostanou formát text a řádky se přepíšou ze záznamu JSON. Řádek listu skládá `zadRadek_`.
- C4 (`Api.gs`): společné pomocné funkce místo opakovaného kódu – `zadosti`, `jeEditorSmeny`, `overStanici`, `osoba`, `osobaKUprave`, `kodDovolene`, `podleData`, `podleJmena`, `konecCtvrtleti`, `zadostOut` (žádost o doplnění pro Moje i Směnu), `doplneniOsoba` (osoba a přesun u vyřízeného doplnění pro Velitel i Schválené), `otevrenaVymena`, `zapisVymeny`. Pravidlo „editor směny“ je na jednom místě (dřív 8 kopií).
- Drobná změna chování: u žádosti o doplnění na obrazovce Směna smí „Vyřídit“ i editor oslovené směny, když prohlíží den žadatele (shodně s pravidlem serveru).
- `storno` zápisu výměny: storno, protějšek a zrušení výměny v jedné transakci (navazuje na S3); když se protějšek nepovede, vrátí se `partnerError`.
- Testy: oprava listu v `zadosti.test.js`, storno výměny ve `vymena.test.js`. `DOVOAPP_VERZE` = 0.5.4.

## 2026-12-12 – S5 Správa aplikace v rozhraní, S6 záznam chyb serveru (0.5.3)
- S5: nový `Sprava.gs` a akce `sprava` (jen role Správce): stav serveru, správci (přidat/odebrat, sebe ne), e-maily navíc (kontrola tvaru), pevný dnešek (jen VÝVOJ), odhlášení všech zařízení kromě vlastního, smazání hesla uživatele, smazání zkušebních záznamů (rozsah 'vse' jen s potvrzením SMAZAT VŠE). Každý úkon jde do protokolu Spuštění.
- Z editoru odstraněny funkce, které vyžadovaly úpravu kódu před spuštěním (`pridatSpravce`, `nastavitEmailyNavic`, `nastavitDnesek`, `smazatHeslo`, `odhlasitVsechny`, `smazatZaznamy` s proměnnými `SMAZAT_*`) – úprava v editoru by se při nasazení z GitHubu přepsala. V editoru zůstává `setup`, `nastavitSignal`, `prevestZadostiNaList` a testy.
- Web: účet → Správa aplikace (jen správce); nevratné úkony se potvrzují druhým klepnutím.
- S6 (`Api.gs`): každá chyba akce se zapíše do protokolu Spuštění s akcí a uživatelem. Chyba v kódu nebo ve službě Google se zapíše jako `console.error` (kód chyby, typ, zpráva, stack) a uživatel dostane obecnou hlášku s kódem chyby (`code: 'SERVER'`); vypršení zámku = „Server je právě vytížený…“ (`code: 'BUSY'`). Hlášky z pravidel aplikace projdou beze změny (zapíšou se jako `console.warn`).
- Test `tests/sprava.test.js`. Novinky. `DOVOAPP_VERZE` = 0.5.3.

## 2026-12-12 – S3: schválení a vyřízení v jedné transakci (0.5.2)
- `Data.gs`: `Server.transact` přijme `{ ops: [...] }` – víc změn pod jedním zámkem (`transakceDavka_`). Nejdřív se ověří stav všech dotčených žádostí (při souběhu se nezapíše nic), pak se změny provedou; když některá selže, zápisy provedené v dávce se stornují. Volitelná změna (`volitelne: true`) dávku nezastaví. Jednotlivá změna = `transakceKrok_`. Nově `Server.request(id)` – čerstvá žádost z listu.
- `Api.gs`: v jedné transakci se teď provede vyřízení žádosti o doplnění (zápis + stav, minimum pro přesun se ověří znovu pod zámkem), schválení výměny (oba zápisy „Výměna“ + stav; souhlasy obou směn se čtou čerstvě, takže souběžné schválení nezapíše výměnu dvakrát ani napůl), převzetí výměny (+ zrušení souběžných nabídek) a zrušení schválené výměny (obě storna + stav).
- Testy: dávky v `zadosti.test.js`, souběh vyřízení žádosti v `doplneni.test.js`, nový `vymena.test.js` (celý průběh výměny). `DOVOAPP_VERZE` = 0.5.2.

## 2026-12-12 – doručování ověřovacího kódu (0.5.1)
- Nejčastější příčina nedoručení: e-mail osoby chybí v listu APLIKACE. Server záměrně odpoví „odesláno“ i pro neznámý e-mail, takže to uživatel nepozná. E-maily v kopii VÝVOJ sjednoceny s živou tabulkou; chybějící e-maily v živé tabulce je třeba doplnit před přepnutím.
- `Auth.gs`: každá žádost o kód a každé ověření se zapíše na list „OVĚŘOVACÍ KÓDY“ v auditní tabulce (čas, zadaný e-mail, osoba, výsledek – odesláno / není v APLIKACE / limit žádostí / chyba odeslání / nesprávný kód / ověřeno, zbývající denní limit e-mailů). Drží se posledních ~2000 záznamů. Samotný kód se nezapisuje. Chyba zápisu přihlášení nezastaví; chyba odeslání vrátí srozumitelnou hlášku.
- `requestCode` vrací adresu odesílatele (`from`); web po odeslání napoví Spam, odesílatele do kontaktů a obrácení se na velitele či správce.
- Test `tests/kody.test.js`. Novinky. `DOVOAPP_VERZE` = 0.5.1.

## 2026-12-12 – P1 rychlejší propsání změn z tabulek, doplnění v Přehledu velitele
- `obnovit` (Api) + `Server.refresh` (Data.gs): tlačítko „↻ Obnovit z tabulek“ (Směna, Přehled velitele) znovu načte SPRÁVCE a soubory směn zvolené stanice a uloží je do mezipaměti. Nejvýš 1× za minutu na uživatele, souběžně jen jedno obnovení (zámek), SPRÁVCE se nečte znovu, pokud ho jiné obnovení načetlo před méně než 20 s.
- `signal` (Api, bez přihlášení) + `Server.signal`: signál ze skriptu Správa stanic po úpravě tabulky (ID souboru) smaže mezipaměť jen toho souboru, u SPRÁVCE data správce. Ověřuje se klíčem `SIGNAL_KLIC` (vlastnost skriptu, vytvoří `nastavitSignal`). Návod a funkce pro Správu stanic: `docs/signal-dovotab.md`. Na straně DovoTab zatím nenainstalováno.
- `commander`: nové pole `dopl` – čekající a schválené žádosti o doplnění stanice (zdroj nebo cíl) na příštích 60 dní. Web: dlaždice „Doplnění“ (počet čekajících) a seznam s odkazem na den.
- Testy `tests/signal.test.js`, doplněny `tests/doplneni.test.js` (22 testů). Novinky. `DOVOAPP_VERZE` = 0.5.0.

## 2026-12-12 – schválená doplnění v přehledu, čitelné žádosti na mobilu
- `Api.gs` (`swapsApproved`): vrací navíc `fills` – schválené žádosti o doplnění daného měsíce a směny (osoba, odkud, kam, kdo žádal, příznak přesunu ze služby).
- Web: obrazovka „Schválené výměny a doplnění“ (tlačítko na Směně) má sekci Schválená doplnění.
- Web: řádek žádosti o doplnění (`reqItemHtml`, společný pro Moje a Směnu) má kratší texty („Doplnit Chrudim A · Ne 3. 1.“, „žádá Štěrba J. · z Hlinsko A“, poznámka na vlastním řádku) a třídu `.item.wrap` – text se zalomí, tlačítka se na úzkém displeji posunou pod text. Ověřeno při šířce 375 px.
- Novinky, test. `DOVOAPP_VERZE` = 0.4.4.

## 2026-12-10 – žádost o doplnění: přesun sloužících, oprava vyřízení
- Problém: žádost Chrudim A → Hlinsko A na 3. 1. 2027 (Hlinsko A má ten den službu 7/6) měla prázdnou nabídku – DovoApp nabízel jen lidi s volnem.
- Nabídka k žádosti (`candidates` s `req`) teď obsahuje volné členy oslovené směny i **sloužící, bez kterých směna zůstane na minimu** (osoby, velitelé, strojníci, lezci) – v seznamu označeni „ve službě · přesun“ (`Logic.presunKandidati`). Nikdy v ní nejsou lidé, kteří mají ten den jiný záznam (nepřítomnost, doplnění jinde…).
- Vyřízení přesunem zapíše sloužícímu do domácí buňky kód cílové stanice (typ „Přeřazení“ z KÓDY, např. „Chrudim“); DovoTab ho v cílové tabulce ukáže v řádcích Doplnění 1–3 sám, FPD se nemění. DovoApp ho v cílové směně počítá hned (`Logic.dopl` bere kód Přeřazení jako doplnění). Server před zápisem znovu ověří minimum.
- Oprava: žádost vyřizuje editor oslovené směny, ale zápis doplnění kontroloval oprávnění k cílové stanici, takže běžný editor žádost vyřídit nemohl (prošlo jen Správci a veliteli stanic). Oprávnění teď dává žádost (`zadostDoplneni`, `zapisZaZadost`); vybrat lze jen člena oslovené směny.
- Web: tlačítko Zpět v okně doplnění zachová žádost. Novinky. Testy `tests/doplneni.test.js`. `DOVOAPP_VERZE` = 0.4.3.

## 2026-12-10 – žádost o doplnění pro všechny editory
- `Api.gs` (`freeCrews`): přehled směn všech stanic, ze kterého se vybírá, odkud doplnit, dostane každý editor (OSOBY, sloupec Oprávnění = Editor) a Správce. Dříve rozhodovala funkce (Příslušník byl odmítnut i jako editor), takže editoři-příslušníci nemohli žádost podat. Čtenáři přehled nedostanou (žádost stejně podat nemohou). Samotná žádost (`reqFill`) už editora vyžadovala.
- Novinky v aplikaci. `DOVOAPP_VERZE` = 0.4.2.

## 2026-12-06 – první nasazení serveru z GitHubu
- Mirek nastavil tajné hodnoty pro GitHub Action (clasp přihlášen účtem stanice jen s oprávněními k projektům a nasazení Apps Script). `DOVOAPP_VERZE` = 0.4.1 jako značka prvního automatického nasazení VÝVOJ; workflow navíc zapisuje nasazenou verzi do souhrnu běhu.

## 2026-12-06 – rychlost a úklid (V1, V2, V3, V5, V6, C2, C3)
- V1 (`Auth.gs`, `Data.gs`): vlastnosti skriptu se během jednoho volání načtou jen jednou (`vlastnosti_`, `vlastnost_`, `vlastnostNastav_`, `vlastnostSmaz_`); dříve 5–8 samostatných čtení (SALT dvakrát, token, heslo, DEMO_DNES …).
- V5: seznam žádostí se načítá jednou na volání už od S1 (paměť `zadMemo_` v `Zadosti.gs`).
- V2 (`Logic.gs`): bilance osoby jedním průchodem rokem (`_pruchod`) se stavem po každém dni; `ledger(p, datum)` je jen výběr. „Moje“ dříve počítalo 7 průchodů, přehled velitele 2 na osobu. Nový test porovnává výsledek s původním algoritmem pro každý den roku (16 osob, > 6 000 bilancí).
- V3 (`Logic.gs`): index zápisů podle data a kódu (`byDC`) – `slotTaken`/`nextSlot` už neprochází všechny zápisy (plánování dovolené cca 50× rychlejší v testu).
- V6 (web): po startu se „me“ volá jen jednou (boot ho předá obrazovce Moje) a kalendář i pruh výměn počítají směnu dne v prohlížeči z kotvy turnusu (`me.turnus`, funkce `smenaDne`/`smenyMesice`) místo dvou volání „month“. Start obrazovky Moje: 4 volání serveru → 1. Se starším serverem bez `turnus` se směny načtou jako dřív.
- C2: odstraněn mrtvý kód – akce `planLeave` (rozhraní ji nevolalo), `M.add` v `Logic.gs`, `ymAdd` a `shiftYm` ve webu, osiřelý komentář v `Setup.gs`.
- C3 (`Setup.gs`): tři mazací funkce nahradila jedna `smazatZaznamy` s rozsahem `SMAZAT_ROZSAH` ('test' výchozí, 'zkusebni', 'vse'); rozsah 'vse' vyžaduje navíc `SMAZAT_POTVRZENI = 'SMAZAT VŠE'`.
- Novinky: rychlejší načítání. `DOVOAPP_VERZE` = 0.4.0.
- Nasazeno: web (kořen i `/vyvoj/`) a VÝVOJ verze 17 („DovoApp API VÝVOJ 0.4.0 …“) – ručně přes editor, protože tajné hodnoty pro GitHub Action ještě nejsou nastavené. Ověřeno v aplikaci: všechny akce odpovídají, bilance na Moje beze změny, `smenaDne` souhlasí se serverem. PROVOZ beze změny.

## 2026-12-06 – náhled rozhraní na /nahled/
- Pages (`pages.yml`): když existuje větev `nahled`, sestaví se z ní navíc adresa `/nahled/` (server VÝVOJ). Obnoví se změnou souboru `.nahled` v `main` (obsahuje commit náhledu). Kořen a `/vyvoj/` se dál sestavují z `main`.
- C5 – rozhraní rozdělené z `web/app.js` (92 kB) do souborů `app-*.js` podle obrazovek, formátováno Prettierem; strom programu (AST) je shodný s původním, chování beze změny. Mirek náhled prošel, 6. 12. sloučeno do `main` (nasazeno na kořen i `/vyvoj/`).

## 2026-12-06 – nasazování serveru z repozitáře (C1), testy
- Nový workflow `.github/workflows/server.yml`: kontrola syntaxe, testy, stažení `Config.gs` z projektu Apps Script, nahrání `api/` přes clasp a nová verze implementace. VÝVOJ automaticky po změně `api/` v main, PROVOZ jen ručně (prostředí GitHubu `provoz`, lze vyžadovat schválení). Bez tajné hodnoty `CLASPRC_JSON` se nahrání přeskočí. Návod: `docs/nasazeni-serveru.md`.
- Testy v Node.js (`tests/`): úložiště žádostí a transakce, mezipaměť směn (V9), turnus a data v `Logic.gs`. Spuštění: `node --test tests/*.test.js`.
- Opraveny zastaralé hlavičky „Generováno z src/“ v `Logic.gs` a `Api.gs`.
- Na účtu stanice zapnuto Rozhraní Google Apps Script API (potřebné pro clasp).
- S1 a V9 nasazeno na VÝVOJ ručně: verze 16 („DovoApp API VÝVOJ 0.3.0 …“), `prevestZadostiNaList` převedla 6 žádostí. PROVOZ zatím ne – při nasazení PROVOZU spustit `prevestZadostiNaList` i tam.

## 2026-12-06 – rychlejší načítání (V9), žádosti na listu tabulky (S1)
- V9 (`Tab.gs`): mezipaměť zápisů ze všech souborů směn se čte dvěma voláními služby (`tabCacheGetVse_`: počty částí najednou, pak všechny části najednou) místo dvou volání na každý soubor. Každé volání aplikace má asi o 15 dotazů na služby Google méně.
- S1 (`Zadosti.gs`, nový soubor): žádosti a výměny se ukládají na list „ŽÁDOSTI VÝVOJ“ / „ŽÁDOSTI PROVOZ“ v auditní tabulce (AUDIT_ID) místo do vlastností skriptu (limit 500 kB). Řádek = žádost (id, typ, stav, datum, stanice, směna, časy, celý záznam v JSON). Čtení z paměti volání → mezipaměti (6 h, přepisuje se po každém zápisu) → listu. Bez nového oprávnění.
- Převod: funkce `prevestZadostiNaList` (spustit jednou na každém serveru) zkopíruje `req_*` na list, ověří obsah a teprve pak vlastnosti smaže.
- `Data.gs` – `transact` přepsán: všechny typy změn v jednom `try`, zámek se uvolní vždy ve `finally` (dříve se zpracování žádostí dělalo ve `finally` a u nové žádosti se zámek neuvolnil).
- `Setup.gs`: mazací a testovací funkce mažou i žádosti na listu.
- `DOVOAPP_VERZE` = 0.3.0.

## 2026-12-04 – poznámka k dovolené přímo v buňce tabulky směny (oboustranně)
- Poznámka k dovolené je nově **poznámka buňky** s kódem dovolené v listu ZÁPIS souboru směny (jediné místo uložení). List POZNÁMKY a soubor `Poznamky.gs` zrušeny (list byl prázdný).
- `Tab.gs`: `tabPoznamkyNacti_` čte poznámky listu ZÁPIS (Sheets API `spreadsheets.get` s polem `note`, záložně `getNotes`) spolu se zápisy → záznam má `lnote`. `tabPoznamka_` zapíše/smaže poznámku buňky (kontrola, že v buňce je stále stejný kód), smaže mezipaměť souboru a zapíše audit. Storno dovolené z aplikace smaže i poznámku buňky.
- `Api.gs`: poznámka jde k dovolené (D 1–D 4) i k VVS (přepsaná dovolená na svátek); `leave` vrací `canNote`; zápis dovolené s poznámkou ji uloží do buňky.
- Poznámka napsaná ručně v tabulce se v aplikaci objeví po obnovení mezipaměti (časovač `zahrejMezipamet`, nebo po zápisu do stejného souboru).
- Web: texty u poznámky (ukládá se i do tabulky směny), Novinky.
- DovoTab – skript Správa stanic: `svatekOnEdit` při ruční úpravě smaže poznámku buňky, když v ní už není dovolená ani VVS; noční kontrola (`poznamkyUklid_`) dělá totéž ve všech směnách a zapíše počet do PROTOKOLU.
- Nasazeno: VÝVOJ verze 15 („DovoApp API VÝVOJ 0.2.15“) a web. PROVOZ zatím ne.

## 2026-12-04 – poznámky k dovolené
- Nový soubor `Poznamky.gs`: list „POZNÁMKY“ v tabulce SPRÁVCE (vytvoří se sám; sloupce Datum, Osoba, Kód, Poznámka, Zapsal, Čas), jedna poznámka na osobu a den. Načítání s mezipamětí 30 min (`poznamkyNacti_`, `Server.load` → `data.notes`), zápis pod zámkem (`poznamkaUlozit_`, prázdný text = smazání) + řádek v auditu („poznámka“ / „poznámka smazána“). Tabulky směn DovoTab se nemění.
- Úklid 1× denně (`poznamkyUklid_` z časovače `zahrejMezipamet`): smaže poznámky, ke kterým už v tabulkách není dovolená. Pojistka: nemaže, když se nenačtou zápisy nebo by šlo o víc než polovinu (a víc než 5) poznámek.
- `Api.gs`: akce `note` (pid, date, text) – jen k záznamu s dovolenou (kód s `dov`), smí osoba sama (i Čtenář), editor její směny a Správce (`canNote`). `codeOut` vrací `canNote` a `leaveNote` (jen těm, kdo poznámku smí vidět), `leave` vrací u dovolené `note` a `canStorno`. `write`: vyplněná poznámka u dovolené se uloží i jako poznámka k dovolené (`noteSaved`). `note` se počítá do statistiky jako zápis.
- Web: Moje → dlaždice Dovolená → den → „Přidat / Upravit poznámku“ (formulář `noteSheet`, max. 200 znaků, smazání); poznámka se ukazuje v seznamu (📝). Tlačítko „Stornovat záznam“ v tomto přehledu vidí jen Editor. Editor vidí a upravuje poznámku v okně zapsaného kódu. Upravený popisek poznámky při zápisu. Novinky.
- Nasazeno: VÝVOJ verze 14 („DovoApp API VÝVOJ 0.2.14“) a web. PROVOZ zatím ne.

## 2026-12-01 – svátek → VVS, dlaždice Dovolená, statistika jen pro správce
- Pravidlo z DovoTab (Správa stanic): dovolená (kód s `dov`, D 1–D 4) nebo výběr FPD (`FPD …`) zapsaný na den svátku se zapíše jako VVS. `Logic.gs`: nová `holidayCode(date, code)`; `allowedCodes` na svátek tyto kódy nenabízí. `Api.gs`: `write` převede kód před kontrolou (`validate`) a vrátí `code` + `note`, `writeLeave` převádí po přidělení D-slotu a vrací seznam `vvs`. Web ukáže vysvětlující hlášku.
- `me` vrací `nextLeave` (nejbližší budoucí záznam s dovolenou); dlaždice Dovolená při 0 zbývajících dnech ukazuje „nejbližší: …“ (bez naplánované „vše naplánováno“). Úprava: datum nejbližší dovolené je hlavní (velký) údaj, „0 z 14“ je pod ním jako doplňkový.
- Novinky: odebrán bod o statistice využití (statistika je nástroj jen pro správce, uživatelé se neupozorňují).
- Nasazeno: VÝVOJ verze 13 („DovoApp API VÝVOJ 0.2.13“) a web. PROVOZ zatím ne.

## 2026-12-01 – statistika využití a report e-mailem
- Server: nový soubor `Vyuziti.gs`. Každý přihlášený požadavek volá `Server.usage` (`Api.gs` → `Data.gs`); do listu „VYUŽITÍ“ v auditní tabulce se zapíše řádek (Čas, E-mail, Jméno, Stanice, Směna, Typ, Akce) při spuštění aplikace (`me`), při každém zápisu a nejvýš 1× za 5 min za ostatní činnost (hlídá CacheService). Chyba záznamu požadavek nezastaví.
- Report: časovač `zahrejMezipamet` volá `vyuzitiReportPokudJeCas_` – každé 3 dny (od 7 h) e-mail s přehledem za období od posledního reportu: počet uživatelů, spuštění, odhad času v aplikaci (aktivní 5min úseky), zápisy, aktivní podle stanic, tabulka po uživatelích (dny, spuštění, čas, zápisy podle akce, poslední přístup) a kdo se v období nepřihlásil. Příjemci `VYUZITI_PRIJEMCI_JMENA` v `Config.gs` (VÝVOJ: Miroslav Sobotka). Záznamy starší 90 dní se mažou. Ruční odeslání v editoru: `vyuzitiReportTed()`.
- Novinky: bod o statistice využití (transparentnost vůči uživatelům).
- Opakované načtení do 2 min se počítá jako jedno spuštění (start aplikace volá `me` dvakrát).
- Nasazeno: VÝVOJ verze 12 („DovoApp API VÝVOJ 0.2.12“) a web. PROVOZ zatím ne (do provozu přidat i `VYUZITI_PRIJEMCI_JMENA` do Config.gs).

## 2026-12-01 – automatická aktualizace aplikace
- Nasazení (`pages.yml`) doplní do `verze.js`, `verze.json` a `sw.js` označení verze (datum a čas nasazení + commit). Každé nasazení tak nainstaluje nový service worker a smaže starou mezipaměť.
- Service worker: soubory webu bere ze sítě s ověřením u serveru (`cache: 'no-cache'`), takže už se nenačte až 10 min stará kopie z mezipaměti prohlížeče; `verze.json` se nikdy neukládá. Registrace s `updateViaCache: 'none'`.
- Web (`app.js`): při spuštění, po návratu do aplikace (nejvýš 1× za minutu) a každých 30 min porovná svou verzi s `verze.json`. Při rozdílu se sama znovu načte; je-li otevřený formulář (spodní panel), ukáže pruh „Je k dispozici nová verze – Aktualizovat“. Pojistka proti smyčce: po jednom automatickém načtení pro tutéž verzi už jen pruh.
- Nabídka účtu: „Verze aplikace: …“ a odkaz „zkontrolovat aktualizaci“. Verze se přidává i do zpětné vazby (v e-mailu zatím jako řádek „verze“; český popisek doplní příští nasazení serveru).
- Mezipaměť kostry `v0.4.0`.

## 2026-12-01 – opravy z testu, zrušení výměny, Novinky
- Server (`Api.gs`, `me`): příchozí žádosti o doplnění a tlačítko Schválit se řídí oprávněním Editor (`canWrite`), ne rolí – stejně jako server při vyřízení (dřív je viděl Čtenář s velitelskou rolí a Editor s rolí Příslušník je neviděl).
- Server: `swapCancel` umí zrušit i převzatou výměnu (žadatel) a schválenou výměnu (Správce nebo Editor předávající či přebírající směny) – stornuje oba zápisy v tabulce, pokud ještě existují, a žádost označí „zrušeno“ (`cancelledBy`). `swapsFor` a `swapsApproved` vracejí `canCancel`.
- Server: u výměn bez pole `need` (zadané před 1. 12.) se požadovaná funkce vyčte z poznámky „Hledám: …“ (`swapNeed`).
- Web: tlačítko „Zrušit výměnu“ (potvrzení druhým klepnutím) v Moje → Výměny směn a ve Schválených výměnách; popis poznámky u kódu („jen do auditního záznamu“); v Požádat o doplnění opravena dvojitá tečka a popis editorů; před začátkem roku se nepíše „dnes“ u 1. 1., karta Směna ukazuje „Rok 2027 začíná směnou …“.
- Web: v nabídce účtu nová položka **Novinky** (pod Zpětnou vazbou) – srozumitelný přehled změn pro uživatele (`NOVINKY` v `app.js`); nepřečtené novinky značí tečka u iniciál a štítek „nové“. Pravidlo doplněno do `CLAUDE.md`.
- Nasazeno: VÝVOJ verze 10 („DovoApp API VÝVOJ 0.2.10“) a web. PROVOZ zatím ne.

## 2026-12-01 – výměna podle funkce; Směna z Měsíce ukazuje správnou směnu
- Výměna („Vyměnit směnu“ → „Potřebuji“): volby Kdokoliv / Velitel / Strojník / Lezec / Strojník + lezec / Velitel + lezec. Funkce se ukládá do žádosti (`need`) a žádost vidí a převezme jen člen volné směny stanice, který funkci má v OSOBY (Velitel = velitel nebo zástupce velitele, Strojník = strojník nebo zástupce strojníka, Lezec = lezec nebo instruktor lezení; kombinace vyžaduje obě). „Kdokoliv“ beze změny. Text „Hledám: …“ v poznámce a ve zprávě pro WhatsApp zůstává. Server (`Api.gs`: `SWAP_NEEDS`, `needOk` v `swapsFor`, `swapCreate`, `swapTake`) i web.
- Oprava: klik na den v Měsíci (i z „Moje dovolená → Ukázat v měsíci“), v seznamu Velitel a v „Moje nejbližší služby“ otevřel Směnu se členy naposledy zobrazené směny. Řádky dne nesou `data-sh` (směna, která ten den slouží) a `bindDays` ji nastaví do `S.shift`. Šipky a „zpět na dnes“ směnu zachovávají jako dřív.
- Nasazeno: VÝVOJ verze 9 („DovoApp API VÝVOJ 0.2.9“) a web. PROVOZ zatím ne.

## 2026-11-30 – úklid po přechodu (fáze 8)
- Plán B2: fáze 7 hotová (zprávu testerům rozeslal Mirek ručně), fáze 8 hotová. Hlavní adresa zůstává na tabulkách VÝVOJ (rozhodnutí Mirka).
- Editor starého projektu B1 („DovoTab demo“) srovnán s nasazenou verzí 36: Kód.gs = stránka „Aplikace se přestěhovala“, ostatní soubory = verze 34. V editoru předtím zůstal kód ze starší kopie (verze 33) bez přesměrování – nová verze z editoru by obnovila staré rozhraní. Nasazení B1 beze změny (verze 36).
- Server DovoApp: odstraněno staré rozhraní B1 (`api/App.html`, `Index.html`, `Styles.html`, funkce `include` a `api` pro `google.script.run`). `doGet` (adresa serveru otevřená v prohlížeči) ukáže jen odkaz na https://midryssob.github.io/DovoApp/. Rozhraní DovoApp volá jen `doPost`. `DOVOAPP_VERZE` = 0.2.8.
- Nasazeno: VÝVOJ verze 8 („DovoApp API VÝVOJ 0.2.8 (bez rozhraní B1)“). PROVOZ: soubory v editoru uklizeny a uloženy, nová verze zatím nevydána (hlavní adresa běží na VÝVOJ).

## 2026-11-30 – storno schválené výměny ruší oba zápisy
- Chyba: po schválení výměny se zapíše kód „Výměna“ u předávajícího a jméno přebírajícího do Doplnění 4/5. Storno kódu „Výměna“ smazalo jen buňku předávajícího, přebírající zůstal v Doplnění (např. VÝVOJ 11. 1. 2027) a žádost zůstala „schváleno“.
- Oprava (`storno` v `Api.gs`): když stornovaný zápis patří ke schválené výměně (stejné datum, předávající s kódem „Výměna“, nebo přebírající s doplněním na stanici předávajícího), stornuje se i protějšek a žádost dostane stav „zrušeno“ (`cancelledBy`). Funguje z obou stran. Doplnění z předání (`auto`) se nemaže.
- Web (`app.js`): po stornu výměny hláška „Výměna zrušena – odstraněn i zápis: Příjmení J.“.
- Nasazeno: VÝVOJ verze 7 („DovoApp API VÝVOJ 0.2.7“) a web. PROVOZ: kód v editoru uložen, nová verze zatím nevydána (hlavní adresa běží na VÝVOJ).
- Pozůstatek z doby před opravou (Štěrba 11. 1. v Doplnění VÝVOJ Chrudim) odstraní storno jeho doplnění v aplikaci – žádost se zároveň označí jako zrušená.

## 2026-11-30 – test na Androidu
- Mirek ověřil běh DovoApp na Androidu; plán B2, fáze 6 – ruční testy na všech zařízeních hotové (`docs/plan-b2.md`).

## 2026-11-30 – tabulky VÝVOJ srovnány se živými, hlavní adresa na serveru VÝVOJ
- Tabulky „VÝVOJ …“ srovnány s živými DovoTab (stav 30. 11. 2026 večer) nástrojem `syncVyvojProvest` / `syncSpravceRucniProvest` v projektu Apps Script „DovoTab VÝVOJ – nástroje“ (mimo repozitář, patří k DovoTab). Mění jen ruční buňky:
  - 9 souborů směn: ZÁPIS – kódy osob (řádky osob, B:L, párování podle jména) a ruční Doplnění 4–5; list FPD A:E. Přepsáno 1 519 buněk ZÁPISU, FPD vyprázdněno (živé má 1 řádek – Hlinsko A). Vzorce, Doplnění 1–3 (z předání), PŘIPOJENÍ a importy beze změny.
  - VÝVOJ SPRÁVCE: APLIKACE (+20 e-mailů) a OSOBY (nový sloupec U „Oprávnění“ – Editor/Čtenář jako v provozu). Sloupce s maticovými vzorci (pomocné sloupce OSOBY, „jméno“ ve VÝMĚNY) a odvozené listy (VZS, BILANCE, OBSAZENÍ, PŘEHLED …) se nepřepisují – přepočítají se samy. Listy VÝMĚNY jsou po srovnání prázdné jako v provozu.
  - Před zápisem kontrola: cíle mají název „VÝVOJ …“, žádný neukazuje na živý soubor, data dnů ve všech blocích shodná, všechny osoby VÝVOJ mají řádek v živé tabulce. Původní stav lze vrátit historií verzí souborů na Disku.
- Server VÝVOJ: smazány žádosti a výměny uložené v aplikaci (`smazatVsechnyZapisyAZadosti`, 2 záznamy), mezipaměť zahřáta (`zahrejMezipamet`: 159 zápisů ze směn, předtím 1 492 testovacích).
- Web: hlavní adresa (`web/config.provoz.js`) dočasně přepnuta na server VÝVOJ, klíč úložiště sjednocen s `/vyvoj/` (přihlášení platí na obou adresách; kdo byl přihlášený jen na hlavní adrese, přihlásí se znovu – hesla nastavená v provozu na serveru VÝVOJ neplatí, funguje kód z e-mailu). Hodnoty pro návrat na provoz jsou v komentáři v souboru.
- Server PROVOZ beze změny (dál čte živé tabulky, zkušební zápisy zůstávají v jeho vlastnostech skriptu).

## 2026-11-30 – zpětná vazba z aplikace
- Web (`web/app.js`): v nabídce účtu (klepnutí na iniciály) nové tlačítko „Zpětná vazba“ nad „Změnit heslo“. Formulář: typ (Chyba / Návrh / Jiné), předmět (max. 120 znaků), popis (max. 4000 znaků). Automaticky se přiloží prostředí, obrazovka, zobrazený den/stanice/směna, adresa, zařízení, displej a posledních 5 chyb spojení.
- Server: akce `feedback` (`Api.gs`) – smí každý přihlášený, i Čtenář; odeslání `Server.feedback` → nový soubor `ZpetnaVazba.gs`. E-mail jde na účet, pod kterým běží server (gmail stanice), a osobám ze `ZPETNA_VAZBA_JMENA` v `Config.gs` (e-mail se dohledá v APLIKACE, v repozitáři nejsou jména ani adresy; nouzově vlastnost skriptu `ZPETNA_VAZBA_EMAILY`). Odpovědět = e-mail uživatele, předmět `[DovoApp PROSTŘEDÍ] Typ: …`, limit 5 hlášení za hodinu na uživatele. Funkce `zpetnaVazbaTest()` v editoru vypíše příjemce (nic neodesílá).
- `Config.gs` (mimo repozitář) v obou projektech doplněn o `ZPETNA_VAZBA_JMENA` (2 osoby); kontrola `zpetnaVazbaTest()` ve VÝVOJI i PROVOZU našla všechny 3 příjemce.
- Kód serveru v editorech byl před úpravou totožný s repozitářem (ověřeno otiskem SHA-256 u Api.gs a Data.gs).
- Nasazeno: VÝVOJ verze 6, PROVOZ verze 6 („DovoApp API … 0.2.6 (zpětná vazba)“), poté web.

## 2026-11-30 – Směna: jméno ve tvaru „Příjmení J.“
- Karta Směna, seznamy Členové směny a Doplnění z jiných směn: k příjmení přidáno první písmeno křestního jména s tečkou (funkce `shortName`), aby se odlišili lidé se stejným příjmením. Jen web.

## 2026-11-30 – Požádat o doplnění: jednoznačný výběr směny
- Obrazovka Směna → Požádat o doplnění (`reqSheet` v `web/app.js`): po klepnutí na směnu ostatní možnosti zmizí, vybraná má červený proužek vlevo a místo stavu (např. „OK“) štítek „Zrušit výběr“. Klepnutí na vybranou směnu vrátí celý seznam a skryje poznámku a tlačítko Odeslat. Změna dne výběr zruší jako dřív.
- Jen web (`web/app.js`, `web/styles.css`), server beze změny; staré rozhraní B1 (`api/App.html`) se neupravuje (B1 jen přesměrovává).

## 2026-11-30 – karta Velitel jen pro Editory
- Karta „Velitel“ (přehled velitele) se zobrazí jen velitelské roli s oprávněním Editor (OSOBY, sloupec Oprávnění) a Správci; Čtenář ji nevidí ani při velitelské roli a server mu přehled odmítne (`isCommander` v `Api.gs`, `perms.commander`).
- Nasazeno: VÝVOJ verze 4 („DovoApp API VÝVOJ 0.2.5“), PROVOZ verze 5 („DovoApp API PROVOZ 0.2.5“). Web beze změny (karta se řídí `perms.commander`); projeví se po obnovení aplikace.

## 2026-11-30 – oprávnění Editor / Čtenář z listu OSOBY
- Server: kdo smí v aplikaci zapisovat, určuje nový sloupec „Oprávnění“ v listu OSOBY (SPRÁVCE CENTRÁLNÍ, sloupec U; hodnoty Editor / Čtenář, velikost písmen nerozhoduje). Pole osoby `opr` a `canWrite` (`Data.gs`); Správce zapisuje vždy (i účet ze SPRAVCI).
- `M.canEdit` (`Logic.gs`): Čtenář nezapisuje; Editor zapisuje na své stanici a směně, Velitel stanice s oprávněním Editor na celé své stanici. Role (Velitel čety / družstva / stanice) dál určují přehledy, Editor/Čtenář jen zápis.
- `Api.gs`: `perms.write`, `canFill`, žádosti o doplnění (podání, příjemci, vyřízení) i schvalování výměn berou `canWrite` místo role – výměnu schvaluje Editor směny, ze které nebo na kterou se mění.
- Bez sloupce „Oprávnění“ (např. kopie „VÝVOJ SPRÁVCE CENTRÁLNÍ“) platí původní pravidlo: zapisuje každý kromě Příslušníka.
- Převzato z úprav kolegy v editoru projektu „DovoTab demo“ (B1) z 30. 11.; tam byly provedeny nad starší verzí kódu, do nasazení B1 se nedostaly (B1 dál jen přesměrovává).
- Sloupec v provozu (30. 11.) vyplnil Mirek; velitelé stanic mají Editor.
- Nasazeno: VÝVOJ verze 3, PROVOZ verze 4 („DovoApp API PROVOZ 0.2.4“), mezipaměť po nasazení vymazána a znovu zahřáta (provoz 160 zápisů ze směn, 9 s). Úpravy nahrány do editoru ručně – repozitář je potřeba srovnat tímto commitem.

## 2026-11-30 – spolehlivější spojení se serverem
Příčiny občasného selhání (analýza): studený start Apps Scriptu + prázdná mezipaměť (čtení 10 tabulek), přerušení požadavku telefonem (zámek displeje, přepnutí sítě), chyby Googlu bez hlavičky CORS (prohlížeč je hlásí jako výpadek sítě), bez automatického opakování; výpadek při startu navíc vracel přihlašovací obrazovku.
- Web (`api.js`): čtecí akce se při výpadku spojení opakují (3 pokusy, pauza 1,5 s a 4 s); zápisy, e-mail s kódem a přihlášení se neopakují. Hlášky rozlišují bez internetu / server neodpověděl včas / spojení selhalo. Posledních 20 chyb spojení se ukládá v telefonu (`DovoApi.chyby()`).
- Web (`app.js`): po 4 s čekání hláška „Server se probouzí…“; výpadek při startu už neodhlásí – zobrazí „Zkusit znovu“ (token zůstává); chyba na obrazovce má tlačítko „Zkusit znovu“; po návratu do aplikace po více než minutě se data obnoví (pokud není otevřený formulář).
- Server: mezipaměť SPRÁVCE i souborů směn 30 min; nová funkce `zahrejMezipamet()` je předem načte. Záznamy spuštění potvrdily příčinu: požadavek s prázdnou mezipamětí trval v provozu 19 s, zahřátí 26 s. V provozu časovač každých 15 min, v noci (22–5 h) se přeskakuje – cca 30 min běhu denně z limitu 90 min. Ruční změna v tabulce se v aplikaci projeví do 15 min, zápis z aplikace hned. Provozní API nasazeno ve verzi 3.
- B1 (stránka „Aplikace se přestěhovala“): místo „DA“ logo DovoApp (verze 36).
- Mezipaměť kostry `v0.3.9`.

## 2026-11-30 – finální logo
- Ikona z finálního návrhu (přilba se štítem, kalendář s hodinami, plameny, tmavý znak v pozadí); štít se lvem odstraněn. Zdroj měl jen 270 px, proto zvětšeno s doostřením. Všechny ikony přegenerovány, mezipaměť kostry `v0.3.8`.

## 2026-11-30 – úpravy sekce Moje
- Dlaždice FPD: zobrazuje jen FPD ke konci aktuálního čtvrtletí; klepnutím se rozbalí čtvrtletí a konec roku, dalším klepnutím se sbalí (nápověda „podrobnosti ▾“ / „sbalit ▴“).
- „Moje dovolená a nepřítomnost“: nejdřív soupis záznamů, kalendář až pod ním (detail dne mezi soupisem a kalendářem).
- Mezipaměť kostry `v0.3.7`.

## 2026-11-30 – logo bez státního znaku
- Z přilby na logu odstraněn štít se lvem (státní znak); místo doplněno tmavým čelním dílem přilby. Všechny ikony přegenerovány, mezipaměť kostry `v0.3.6`.

## 2026-11-30 – logo podle Mirkova návrhu
- Ikona aplikace z obrázku dodaného Mirkem (přilba ve fluorescenční žlutozelené se zlatým štítem, kalendář s hodinami, plameny), oříznuto uvnitř rámečku, rohy doplněny pozadím. Varianty: iPhone 180 px, 192/512 px, maskable (okraj 20 %), favicon, znak na přihlášení. Vektorové logo z předchozí verze odstraněno.
- Mezipaměť kostry `v0.3.5`.

## 2026-11-30 – nové logo (vektorové, bez nápisu)
- Logo překresleno jako vektor (`web/ikony/logo.svg`, `logo-maskable.svg`): moderní evropská zásahová přilba (kopule se středovým hřebenem, kryté boky, zlatý štít, stříbrné reflexní pruhy) v signální žluté, kalendář s hodinami, pod ním žluto-oranžové plameny místo rukou. Bez nápisu – název zobrazí telefon pod ikonou.
- Všechny ikony (iPhone, Android, maskable, favicon, znak na přihlášení) vygenerovány z SVG; mezipaměť kostry `v0.3.4`.

## 2026-11-30 – ikona jen se znakem a nápisem DovoApp
- Ikona aplikace: znak (přilba, kalendář, hodiny, ruce) + nápis „DovoApp“, bez řádků „CHRUDIM“ a „ÚZEMNÍ ODBOR“ (na ploše nebyly čitelné); znak mírně zvětšen.
- Přihlašovací obrazovka: místo „DA“ znak loga (`ikony/znak-144.png`); favicon = znak.
- Mezipaměť kostry `v0.3.3`.

## 2026-11-30 – nová ikona aplikace
- Ikona na plochu podle loga „DovoApp Chrudim – územní odbor“ (dodal Mirek): `apple-touch-icon` 180 px (iPhone), 192/512 px (Android, PC), maskable verze s bezpečným okrajem 20 %, favicon 64 px. Staré „DA“ (`ikona.svg`) odstraněno.
- Barva úvodní obrazovky PWA tmavě modrá podle loga; mezipaměť kostry `v0.3.2`.
- Na iPhonu se ikona načítá při přidání na plochu: starou ikonu smazat a přidat znovu.

## 2026-11-30 – test na služebním PC HZS
- Služební PC HZS: DovoApp na GitHub Pages se otevře a spojí se serverem Apps Script, test úspěšný. Riziko blokace domén ve služební síti odpadá.

## 2026-11-29 – B1 přesměrována na DovoApp (fáze 7)
- Projekt Apps Script „DovoTab demo“ (B1), nasazení verze 35 (stejná adresa `/exec`): `doGet` ukáže stránku „Aplikace se přestěhovala“ s tlačítkem na `https://midryssob.github.io/DovoApp/` a pokusí se přesměrovat automaticky. Původní rozhraní zůstalo jako `doGetPuvodni_` (návrat = přejmenovat zpět a nasadit novou verzi, nebo v Spravovat implementace vybrat verzi 34).
- Ověřeno na telefonu: stránka se zobrazí, tlačítko „Otevřít DovoApp“ funguje. Automatické přesměrování Google v rámečku Apps Scriptu nepovolí (přesměrovat lze jen po kliknutí) – je to očekávané, tlačítko stačí.

## 2026-11-29 – provozní server nasazen, web přepnut na provoz
- `setup()` v projektu „DovoApp API – PROVOZ“: čtení živého SPRÁVCE OK, 91 lidí (12 s e-mailem → mohou se přihlásit), role nalezeny (velitelé stanic bez e-mailu), 159 zápisů ze živých souborů směn; zápis do tabulek vypnutý.
- Nasazení verze 1 (webová aplikace, Spustit jako: Já, Přístup: Kdokoli); `ping` → PROVOZ, neplatný token → `AUTH`.
- `https://midryssob.github.io/DovoApp/` = provoz (zkušební, bez zápisu), `/vyvoj/` = vývoj.

## 2026-11-29 – příprava provozu (zkušební provoz bez zápisu)
- Server: oddělené přepínače čtení a zápisu. V provozu se živé tabulky DovoTab jen čtou (`CTENI_Z_TABULEK`, výchozí zapnuto), zápisy z aplikace jsou do schválení zkušební (vlastnosti skriptu) a zobrazí se spolu se skutečnými daty; záznam z tabulky nelze z aplikace stornovat. Upozornění v aplikaci: „Zkušební provoz …“.
- `setup()` navíc vypíše prostředí, stav zápisu a počet zápisů načtených ze souborů směn.
- Projekt Apps Script „DovoApp API – PROVOZ“ (kopie vývojového, Config = provoz, zápis vypnutý).
- Web: kořen `https://midryssob.github.io/DovoApp/` = provoz (`web/config.provoz.js`), `/vyvoj/` = vývoj; dokud není adresa provozního API, je v kořeni vývoj. Sestavení v `pages.yml`.
- Oddělené přihlášení provozu a vývoje v prohlížeči (předpona klíčů `p_`) a mezipaměti service workeru podle rozsahu.
- Hláška po zápisu rozlišuje „Zapsáno do tabulky“ a „Zkušebně zapsáno (mimo tabulky)“.
- `docs/pro-testery.md`: text pro testery.

## 2026-11-29 – první test na telefonu (iOS)
- iPhone: aplikace přidána na plochu, přihlášení OK, zápis „Kurz“ na 5. 10. 2027 se propsal do vývojové tabulky směny, storno záznam z tabulky smazalo. Celý řetězec web → API → DovoTab ověřen uživatelem.

## 2026-11-29 – web zveřejněn na GitHub Pages
- Zapnuty GitHub Pages (zdroj GitHub Actions), první nasazení proběhlo: `https://midryssob.github.io/DovoApp/`.
- Ověřeno na nasazeném webu: přihlašovací obrazovka, spojení s vývojovým API přes CSP (`ping` OK, neplatný token → `AUTH`), service worker aktivní, konzole bez chyb.

## 2026-11-29 – fáze 2b dokončena (test zápisu prošel)
- Test `testZapisuDoTabulek` ve vývojovém projektu: 13/13 kontrol OK (zápis kódu do ZÁPISU, ochrana obsazené buňky, hodiny do FPD, doplnění do jiné směny, načtení zpět a storno všech tří); načtení 9 směn 1 492 záznamů za 3,8 s.
- Oprava limitu Sheets API (60 čtení za minutu na uživatele): mezipaměť zápisů je nově po jednotlivých souborech směn, zápis a storno smažou jen soubor, do kterého se zapisovalo (dřív se po každé operaci četlo všech 9 souborů). Při vyčerpání limitu se soubor načte přes SpreadsheetApp.
- Pravidla se ověřují nad daty z mezipaměti (max. 2 min); samotný zápis i storno vždy kontrolují aktuální obsah buňky, takže ruční změnu v tabulce nepřepíší.
- Vývojové API nasazeno ve verzi 2 (stejná adresa `/exec`).

## 2026-11-29 – fáze 3–5 (statický web, PWA, nasazení)
- `web/`: rozhraní B1 převedeno na statický web – `index.html`, `styles.css`, `app.js` (logika beze změny), `config.js` (adresa vývojového API), `api.js` (fetch POST `text/plain`, časový limit 30 s, české chybové hlášky; napodobuje `google.script.run…api()`).
- Bezpečnost stránky: Content-Security-Policy (skripty jen vlastní, spojení jen na script.google.com), `no-referrer`, požadavky bez cookies.
- PWA: manifest, ikony „DA“ (vč. maskable a iPhone), service worker – mezipaměť jen pro statickou kostru, data z API se nikdy neukládají; offline stránka; po odhlášení se maže mezipaměť a sessionStorage.
- `.github/workflows/pages.yml`: nasazení složky `web/` na GitHub Pages (kontrola syntaxe JS před nasazením). Vyžaduje zapnout Pages se zdrojem „GitHub Actions“.

## 2026-11-29 – fáze 2b (zápis do tabulek DovoTab)
- Nový `api/Tab.gs`: zápisy se čtou přímo z 9 souborů směn (listy ZÁPIS a FPD přes službu Sheets, mezipaměť 2 min, po zápisu se maže); adresy souborů z listu PŘIPOJENÍ ve SPRÁVCI.
- Zápis: kód do buňky osoba × den v ZÁPISU domovské směny; doplnění = jméno do řádku Doplnění 4/5 směny, která má ten den službu (řádky 1–3 „z předání“ plní tabulka sama a nelze je stornovat z aplikace); hodiny mimo směnu = nový řádek v listu FPD. Obsazená buňka se nikdy nepřepíše.
- Storno vymaže buňku / řádek FPD jen tehdy, když tam je stále stejná hodnota.
- Výměna po schválení: kdo předává službu, dostane kód „Výměna“ ve své buňce; kdo ji přebírá, zapíše se jménem do Doplnění směny, za kterou slouží.
- Žádosti a výměny zůstávají do schválení jen v aplikaci (vlastnosti skriptu), do tabulek jde až schválený výsledek.
- Auditní záznam každého zápisu a storna do samostatné tabulky „DovoApp – auditní záznam“ (`AUDIT_ID` v Config.gs); struktura DovoTab se nemění.
- Zápis do tabulek je zapnutý jen ve VÝVOJI; v provozu až po schválení přepínačem `ZAPIS_DO_TABULEK = true`.
- Oprávnění serveru: `spreadsheets` (místo `spreadsheets.readonly`). Paralelní čtení přes UrlFetch (`script.external_request`) vypuštěno – o oprávnění méně, čtení 9 souborů postupně.
- `api/TestZapis.gs`: automatický test zápisu, načtení a storna (jen VÝVOJ).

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
