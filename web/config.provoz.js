/* DovoApp – konfigurace kořene webu (hlavní adresa) = PROVOZ.
 * Server „DovoApp API – PROVOZ“, živé tabulky DovoTab (čtení i zápis od 30. 12. 2026).
 * Klíč úložiště 'p_' odděluje přihlášení od /vyvoj/ na stejné doméně – po přepnutí se každý jednou přihlásí heslem.
 *
 * Návrat zpět na VÝVOJ (jen v nouzi, viz dokument Přechod na ostrou verzi – Návrat zpět): revert commitu přepnutí.
 * Adresa API není tajemství (bez platného tokenu vrací jen ping a chybu AUTH). */
window.DOVOAPP_CONFIG = {
  prostredi: 'PROVOZ',
  urlApi: 'https://script.google.com/macros/s/AKfycbxK7iDaiOnLjCvS6lLOYzxXvfh4MTgFssaJsjLKQFE7P9dLJA1uP4IWZHldEhzGCVQ4/exec',
  klicUloziste: 'p_',
  casovyLimitMs: 30000
};
