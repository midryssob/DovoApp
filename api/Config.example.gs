/**
 * DovoApp – konfigurace serveru (VZOR).
 *
 * Skutečný soubor Config.gs se do repozitáře NEUKLÁDÁ (je v .gitignore), protože obsahuje
 * ID tabulek DovoTab a jména osob. V editoru Apps Script vytvořte soubor „Config“ a vložte
 * do něj tento vzor s vyplněnými hodnotami.
 */

/** Prostředí serveru DovoApp: 'VÝVOJ' (kopie DovoTab „VÝVOJ …“) nebo 'PROVOZ' (živé DovoTab). */
var DOVOAPP_PROSTREDI = 'VÝVOJ';

/** ID sešitu „SPRÁVCE CENTRÁLNÍ“ (DovoTab). Vývoj = kopie „VÝVOJ SPRÁVCE CENTRÁLNÍ“. */
var SPRAVCE_ID_DEFAULT = 'DOPLNTE_ID_SESITU_SPRAVCE';

/**
 * Role v aplikaci podle příjmení (první slovo jména v APLIKACE/OSOBY).
 * Kdo není v seznamu a má v OSOBY zaškrtnuto „Velitel“, je Velitel družstva;
 * ostatní jsou Příslušník. Správci se doplňují i přes vlastnost skriptu SPRAVCI.
 */
var ROLE_PODLE_PRIJMENI = {
  'Prijmeni1': { role: 'Správce' },
  'Prijmeni2': { role: 'Velitel čety' },
  'Prijmeni3': { role: 'Velitel stanice', station: 'Chrudim' }
};

/** ID auditní tabulky „DovoApp – auditní záznam“ (kdo, kdy, co zapsal / stornoval). */
var AUDIT_ID = 'DOPLNTE_ID_AUDITNI_TABULKY';

/** Zápis do tabulek DovoTab v PROVOZU (ve VÝVOJI je zapnutý vždy). Zapnout až po schválení. */
var ZAPIS_DO_TABULEK = false;

/** Čtení zápisů ze souborů směn (výchozí zapnuto). false = jen zkušební zápisy jako v demu B1. */
var CTENI_Z_TABULEK = true;

/**
 * Zpětná vazba z aplikace: e-mail jde vždy na účet, pod kterým běží server (gmail stanice),
 * a navíc osobám uvedeným zde (jméno přesně jako v APLIKACE/OSOBY; e-mail se dohledá z APLIKACE).
 */
var ZPETNA_VAZBA_JMENA = ['Prijmeni1 Jmeno1', 'Prijmeni2 Jmeno2'];

/** Report využití aplikace (každé 3 dny): příjemci podle jména v APLIKACE/OSOBY, e-mail se dohledá. */
var VYUZITI_PRIJEMCI_JMENA = ['Prijmeni Jmeno'];
