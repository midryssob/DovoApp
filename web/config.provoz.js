/* DovoApp – konfigurace kořene webu (hlavní adresa).
 * Dokud by byla urlApi prázdná, nasazení dá do kořene webu vývojovou verzi.
 *
 * DOČASNĚ (od 30. 11. 2026): hlavní adresa používá server VÝVOJ – čte i zapisuje tabulky „VÝVOJ …“
 * (srovnané se živými tabulkami k 30. 11. 2026). Klíč úložiště je stejný jako na /vyvoj/,
 * takže přihlášení platí na obou adresách.
 *
 * Návrat na provoz (živé tabulky, server „DovoApp API – PROVOZ“) – vrátit tyto hodnoty:
 *   prostredi: 'PROVOZ',
 *   urlApi: 'https://script.google.com/macros/s/AKfycbxK7iDaiOnLjCvS6lLOYzxXvfh4MTgFssaJsjLKQFE7P9dLJA1uP4IWZHldEhzGCVQ4/exec',
 *   klicUloziste: 'p_',
 */
window.DOVOAPP_CONFIG = {
  prostredi: 'VÝVOJ',
  urlApi: 'https://script.google.com/macros/s/AKfycbwWJH1UvaINyFkagiwBNsQ2rtctwX2IcnublH9l_O3KwuwrgleLFQEX2-guVfd84Ga69A/exec',
  klicUloziste: '',
  casovyLimitMs: 30000
};
