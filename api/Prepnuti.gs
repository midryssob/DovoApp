/**
 * DovoApp – nástroje pro přepnutí z VÝVOJ na PROVOZ (přechod na živé tabulky DovoTab, 27. 12. 2026).
 * Všechny funkce se spouštějí ručně v editoru Apps Script; každá ověří, že běží na správném serveru.
 *
 * Přenos hesel (rozhodnutí R2) – oba projekty běží pod účtem stanice, ale vlastnosti skriptu si navzájem nevidí,
 * proto se přenáší přes dočasnou tabulku na Disku účtu stanice (soubor PRENOS_NAZEV):
 *   1. VÝVOJ:  prenosHeselExport()     → zapíše SALT, pwd_* (a SPRAVCI, EMAILY_NAVIC) do dočasné tabulky
 *   2. PROVOZ: prenosVlastnosti()      → zkušební běh: jen vypíše počty a rozdíly, nic nemění
 *      PROVOZ: prenosVlastnostiOstre() → zapíše setProperties(…, false), smaže neplatné tok_/pwd_ PROVOZU
 *   Oba kroky na PROVOZ na konci dočasnou tabulku vyprázdní (otisky hesel v ní nezůstanou).
 *   Prázdný soubor pak smazat z Disku (server na to nemá oprávnění).
 *
 * Tokeny přihlášení (tok_) se nepřenáší: web PROVOZ má jiný klíč úložiště (p_), každý se jednou přihlásí heslem.
 * Otisky pwd_ jsou odvozené ze SALT – proto se SALT přenáší spolu s nimi a staré tok_/pwd_ PROVOZU se smažou.
 *
 * Zmrazení zápisů (R4, 27. 12. 9:30): zmrazeniZapnout() na VÝVOJ – aplikace dál čte, zápisy odmítne s vysvětlením.
 * Časovač (C6): casovacVypnout() na VÝVOJ – zahrejMezipamet se při spuštění časovačem hned ukončí (bez nového oprávnění).
 */
var PRENOS_NAZEV = 'DovoApp – přenos hesel VÝVOJ → PROVOZ (smazat po přenosu)';
var PRENOS_SLOUCIT = ['SPRAVCI', 'EMAILY_NAVIC']; // seznamy – sloučí se (nic z PROVOZ se neztratí)

/** Akce API, které zapisují (do tabulek, žádostí nebo poznámek) – při zmrazení se odmítnou. */
var ZAPISOVE_AKCE = ['write', 'storno', 'writeLeave', 'note', 'reqFill', 'reqDecide', 'swapCreate', 'swapTake', 'swapCancel', 'swapDecide', 'courseAdd', 'courseCancel'];
var ZMRAZENI_TEXT = 'Aplikace se přepíná na ostré tabulky. Zápisy jsou do dokončení přepnutí pozastavené – zadejte je prosím znovu po přepnutí.';

function prostrediJe_(p) { return typeof DOVOAPP_PROSTREDI !== 'undefined' && DOVOAPP_PROSTREDI === p; }
function prostrediOver_(p, fn) { if (!prostrediJe_(p)) throw new Error(fn + ' se spouští jen na serveru ' + p + ' (tento server: ' + (typeof DOVOAPP_PROSTREDI !== 'undefined' ? DOVOAPP_PROSTREDI : '?') + ').'); }

/* ---------- Přenos hesel ---------- */

/** Výběr vlastností k přenosu (čistá funkce – testy). */
function prenosVyber_(all) {
  var out = {};
  Object.keys(all).forEach(function (k) {
    if (k === 'SALT' || k.indexOf('pwd_') === 0 || PRENOS_SLOUCIT.indexOf(k) >= 0) out[k] = String(all[k]);
  });
  return out;
}

/** Sloučení seznamů oddělených čárkou bez duplicit (pořadí: PROVOZ, pak nové z VÝVOJ). */
function prenosSlouc_(a, b) {
  var out = [], seen = {};
  String(a || '').split(',').concat(String(b || '').split(',')).forEach(function (x) {
    x = x.trim(); var k = x.toLowerCase(); if (x && !seen[k]) { seen[k] = 1; out.push(x); }
  });
  return out.join(',');
}

/**
 * Plán přenosu (čistá funkce – testy): co se na PROVOZ zapíše a co smaže.
 * zdroj = vlastnosti z VÝVOJ, cil = současné vlastnosti PROVOZ.
 */
function prenosPlan_(zdroj, cil) {
  if (!zdroj.SALT) throw new Error('V přenosu chybí SALT – export z VÝVOJ je neúplný.');
  var zapis = {}, smaz = [], pwd = 0;
  Object.keys(zdroj).forEach(function (k) {
    if (k.indexOf('pwd_') === 0) { zapis[k] = zdroj[k]; pwd++; }
  });
  zapis.SALT = zdroj.SALT;
  PRENOS_SLOUCIT.forEach(function (k) {
    var v = prenosSlouc_(cil[k], zdroj[k]);
    if (v && v !== (cil[k] || '')) zapis[k] = v;
  });
  var jinySalt = (cil.SALT || '') !== zdroj.SALT;
  Object.keys(cil).forEach(function (k) {
    if (k.indexOf('tok_') === 0) smaz.push(k);                                        // tokeny PROVOZU – přihlásí se znovu
    else if (k.indexOf('pwd_') === 0 && !zapis[k] && jinySalt) smaz.push(k);          // otisky se starým SALT jsou nepoužitelné
  });
  return {
    zapis: zapis, smaz: smaz, pwd: pwd, jinySalt: jinySalt,
    pwdCilPred: Object.keys(cil).filter(function (k) { return k.indexOf('pwd_') === 0; }).length,
    tokCil: Object.keys(cil).filter(function (k) { return k.indexOf('tok_') === 0; }).length,
    slouceno: PRENOS_SLOUCIT.filter(function (k) { return k in zapis; })
  };
}

/** VÝVOJ: zapíše hesla a související vlastnosti do dočasné tabulky na Disku účtu stanice. */
function prenosHeselExport() {
  prostrediOver_('VÝVOJ', 'prenosHeselExport');
  var vyber = prenosVyber_(PropertiesService.getScriptProperties().getProperties());
  var radky = [['klic', 'hodnota']].concat(Object.keys(vyber).sort().map(function (k) { return [k, vyber[k]]; }));
  var ss = prenosSoubor_(true), sh = ss.getSheets()[0];
  sh.clear();
  sh.getRange(1, 1, radky.length, 2).setNumberFormat('@').setValues(radky);
  SpreadsheetApp.flush();
  Logger.log('Export hotový: SALT ' + (vyber.SALT ? 'ano' : 'CHYBÍ') + ', hesel (pwd_) ' +
    Object.keys(vyber).filter(function (k) { return k.indexOf('pwd_') === 0; }).length + ', soubor „' + PRENOS_NAZEV + '“ (' + ss.getId() + ').');
  Logger.log('Další krok: na serveru PROVOZ spustit prenosVlastnosti() (zkušební běh) nebo prenosVlastnostiOstre().');
}

/** PROVOZ: zkušební běh – jen vypíše, co by se stalo. */
function prenosVlastnosti() { prenosProvoz_(false); }
/** PROVOZ: ostrý přenos (M5, 10:10). */
function prenosVlastnostiOstre() { prenosProvoz_(true); }

function prenosProvoz_(ostre) {
  prostrediOver_('PROVOZ', ostre ? 'prenosVlastnostiOstre' : 'prenosVlastnosti');
  var ss = prenosSoubor_(false);
  if (!ss) throw new Error('Soubor „' + PRENOS_NAZEV + '“ na Disku není – nejdřív na VÝVOJ spusťte prenosHeselExport().');
  var sh = ss.getSheets()[0], last = sh.getLastRow();
  if (last < 2) throw new Error('Soubor přenosu je prázdný – nejdřív na VÝVOJ spusťte prenosHeselExport().');
  var zdroj = {};
  sh.getRange(2, 1, last - 1, 2).getValues().forEach(function (r) { if (r[0]) zdroj[String(r[0])] = String(r[1]); });
  var props = PropertiesService.getScriptProperties(), plan = prenosPlan_(zdroj, props.getProperties());

  Logger.log(ostre ? 'OSTRÝ PŘENOS' : 'ZKUŠEBNÍ BĚH (nic se nemění)');
  Logger.log('Hesel z VÝVOJ: ' + plan.pwd + '; na PROVOZ dosud hesel: ' + plan.pwdCilPred + ', přihlášení (tok_): ' + plan.tokCil);
  Logger.log('SALT: ' + (plan.jinySalt ? 'převezme se z VÝVOJ (otisky PROVOZU se starým SALT se smažou)' : 'shodný'));
  Logger.log('Sloučí se: ' + (plan.slouceno.join(', ') || 'nic (shodné)') + '; ke smazání na PROVOZ: ' + plan.smaz.length + ' vlastností');

  if (ostre) {
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      props.setProperties(plan.zapis, false); // false = ostatní vlastnosti (SIGNAL_KLIC, zap_, …) zůstanou
      plan.smaz.forEach(function (k) { props.deleteProperty(k); });
      vlastnostiMemo_ = null;
      cacheClear_();
    } finally { lock.releaseLock(); }
    var po = props.getProperties(), n = Object.keys(po).filter(function (k) { return k.indexOf('pwd_') === 0; }).length;
    var ok = po.SALT === zdroj.SALT && n === plan.pwd;
    Logger.log((ok ? 'KONTROLA OK' : 'KONTROLA NESEDÍ') + ': hesel na PROVOZ ' + n + ' (VÝVOJ ' + plan.pwd + '), SALT ' + (po.SALT === zdroj.SALT ? 'shodný' : 'JINÝ'));
    if (!ok) throw new Error('Počet hesel nebo SALT po přenosu nesedí – nepokračovat v přepnutí, viz protokol.');
  }
  sh.clear();
  SpreadsheetApp.flush();
  Logger.log('Dočasná tabulka vyprázdněna. Soubor „' + PRENOS_NAZEV + '“ smazat z Disku (koš).');
}

/** Dočasná tabulka přenosu (podle názvu na Disku účtu stanice; nejnovější). vytvorit = při chybějícím ji založí. */
function prenosSoubor_(vytvorit) {
  var q = "name = '" + PRENOS_NAZEV.replace(/'/g, "\\'") + "' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false and 'me' in owners";
  var f = (Drive.Files.list({ q: q, orderBy: 'modifiedTime desc', fields: 'files(id)', pageSize: 5 }).files || [])[0];
  if (f) return SpreadsheetApp.openById(f.id);
  return vytvorit ? SpreadsheetApp.create(PRENOS_NAZEV) : null;
}

/* ---------- Zmrazení zápisů (VÝVOJ, 27. 12. 9:30) ---------- */

function zmrazeniAktivni_() { return !!vlastnost_('ZAPIS_ZMRAZEN'); }
function zmrazeniZapnout() {
  prostrediOver_('VÝVOJ', 'zmrazeniZapnout');
  vlastnostNastav_('ZAPIS_ZMRAZEN', Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'));
  Logger.log('Zápisy na VÝVOJ zmrazeny. Aplikace dál čte, zápisy odmítne: „' + ZMRAZENI_TEXT + '“');
}
function zmrazeniVypnout() { vlastnostSmaz_('ZAPIS_ZMRAZEN'); Logger.log('Zmrazení zápisů zrušeno.'); }

/* ---------- Časovač zahrejMezipamet (VÝVOJ po přepnutí) ---------- */

function casovacVypnut_() { return !!vlastnost_('CASOVAC_VYPNUT'); }
/** VÝVOJ po přepnutí (M5 10:45): časovač se při každém spuštění hned ukončí – nečerpá denní limit běhu účtu. */
function casovacVypnout() {
  prostrediOver_('VÝVOJ', 'casovacVypnout');
  vlastnostNastav_('CASOVAC_VYPNUT', Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'));
  Logger.log('Časovač zahrejMezipamet na VÝVOJ vypnut (spouštěč zůstává, ale hned skončí). Návrat: casovacZapnout().');
}
function casovacZapnout() { vlastnostSmaz_('CASOVAC_VYPNUT'); Logger.log('Časovač zahrejMezipamet znovu zapnut.'); }
