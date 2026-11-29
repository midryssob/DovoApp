/* DovoApp – konfigurace webu: PROVOZ (živé tabulky DovoTab).
 * Dokud je urlApi prázdná, nasazení dá do kořene webu vývojovou verzi.
 * Po nasazení provozního serveru sem vložit jeho adresu /exec. */
window.DOVOAPP_CONFIG = {
  prostredi: 'PROVOZ',
  urlApi: '',
  klicUloziste: 'p_',
  casovyLimitMs: 30000
};
