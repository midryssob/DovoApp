/* DovoApp – konfigurace webu.
 * Ve větvi „nahled“ (21. 12. 2026): GENERÁLKA přepnutí – /nahled/ míří na server PROVOZ (živé tabulky DovoTab).
 * PROVOZ zatím do tabulek nezapisuje (zkušební zápisy jen v aplikaci). Klíč úložiště 'p_' jako kořen po přepnutí. */
window.DOVOAPP_CONFIG = {
  prostredi: 'PROVOZ',
  urlApi: 'https://script.google.com/macros/s/AKfycbxK7iDaiOnLjCvS6lLOYzxXvfh4MTgFssaJsjLKQFE7P9dLJA1uP4IWZHldEhzGCVQ4/exec',
  klicUloziste: 'p_',
  casovyLimitMs: 30000
};
