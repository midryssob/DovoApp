/* DovoApp – konfigurace webu: VÝVOJ (vývojové kopie tabulek „VÝVOJ …“).
 * Při nasazení se z této složky stane /vyvoj/ (a kořen webu, dokud není připraven provoz).
 * Adresa API není tajemství (bez platného tokenu vrací jen ping a chybu AUTH). */
window.DOVOAPP_CONFIG = {
  prostredi: 'VÝVOJ',
  urlApi: 'https://script.google.com/macros/s/AKfycbwWJH1UvaINyFkagiwBNsQ2rtctwX2IcnublH9l_O3KwuwrgleLFQEX2-guVfd84Ga69A/exec',
  klicUloziste: '',
  casovyLimitMs: 30000
};
