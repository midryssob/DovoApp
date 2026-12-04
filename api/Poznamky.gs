/**
 * DovoApp – poznámky k naplánované dovolené.
 *
 * Uložení: list „POZNÁMKY“ v tabulce SPRÁVCE (vytvoří se při první poznámce).
 * Sloupce: Datum (text yyyy-MM-dd), Osoba (jméno jako v OSOBY), Kód, Poznámka, Zapsal (e-mail), Čas.
 * Jedna poznámka na osobu a den. Tabulky směn DovoTab se nemění.
 *
 * Kdo poznámku vidí a smí ji zapsat: osoba sama (i Čtenář), editoři její směny a Správce (pravidlo v Api.gs, canNote).
 * Aplikace poznámku ukáže jen tehdy, když ten den osoba v tabulce opravdu má dovolenou.
 * Poznámky, ke kterým dovolená už neexistuje, maže 1× denně poznamkyUklid_ (volá ji časovač zahrejMezipamet).
 */
var POZNAMKY_LIST = 'POZNÁMKY';
var POZNAMKY_HLAVICKA = ['Datum', 'Osoba', 'Kód', 'Poznámka', 'Zapsal', 'Čas'];

function poznamkyList_(vytvorit) {
  var ss = SpreadsheetApp.openById(spravceId_()), sh = ss.getSheetByName(POZNAMKY_LIST);
  if (!sh && vytvorit) {
    sh = ss.insertSheet(POZNAMKY_LIST);
    sh.getRange(1, 1, 1, POZNAMKY_HLAVICKA.length).setValues([POZNAMKY_HLAVICKA]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:A').setNumberFormat('@');
  }
  return sh;
}

/** Datum z buňky (text yyyy-MM-dd, případně ručně zapsané d. M. yyyy) na yyyy-MM-dd. */
function poznamkaDatum_(v) {
  var s = String(v || '').trim(), m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/.exec(s);
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
}

/** Všechny poznámky jako mapa „osoba|datum“ → { text, code }. Mezipaměť 30 min, zápis ji maže. */
function poznamkyNacti_() {
  var c = CacheService.getScriptCache(), raw = c.get('pozn');
  if (raw) { try { return JSON.parse(raw); } catch (e) { } }
  var out = {};
  try {
    var sh = poznamkyList_(false);
    if (sh && sh.getLastRow() > 1) {
      sh.getRange(2, 1, sh.getLastRow() - 1, 4).getDisplayValues().forEach(function (r) {
        var d = poznamkaDatum_(r[0]), pid = String(r[1]).trim(), t = String(r[3]).trim();
        if (d && pid && t) out[pid + '|' + d] = { text: t, code: String(r[2]).trim() };
      });
    }
  } catch (e) { console.warn('Poznámky se nepodařilo načíst: ' + e.message); return out; } // chybu neukládat do mezipaměti
  try { c.put('pozn', JSON.stringify(out), CACHE_TTL); } catch (e2) { }
  return out;
}

/** Uloží, změní nebo (prázdný text) smaže poznámku. o = { date, pid, code, text, by, station, shift } */
function poznamkaUlozit_(o) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sh = poznamkyList_(true), n = sh.getLastRow(), row = 0;
    if (n > 1) {
      var v = sh.getRange(2, 1, n - 1, 2).getDisplayValues();
      for (var i = 0; i < v.length; i++) if (poznamkaDatum_(v[i][0]) === o.date && String(v[i][1]).trim() === o.pid) { row = i + 2; break; }
    }
    var ts = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss');
    if (!o.text) { if (row) sh.deleteRow(row); }
    else if (row) sh.getRange(row, 3, 1, 4).setValues([[o.code, o.text, o.by, ts]]);
    else { row = Math.max(n, 1) + 1; sh.getRange(row, 1).setNumberFormat('@'); sh.getRange(row, 1, 1, 6).setValues([[o.date, o.pid, o.code, o.text, o.by, ts]]); }
    SpreadsheetApp.flush();
    CacheService.getScriptCache().remove('pozn');
  } finally { lock.releaseLock(); }
  if (typeof tabAudit_ === 'function') tabAudit_(o.text ? 'poznámka' : 'poznámka smazána', o.station || '', o.shift || '', { date: o.date, pid: o.pid, code: o.code, note: o.text, by: o.by }, 'SPRÁVCE', POZNAMKY_LIST);
  return true;
}

/**
 * Úklid 1× denně: smaže poznámky, ke kterým v tabulkách směn už není dovolená (např. ručně smazaná v DovoTab).
 * Pojistka: když se zápisy nenačtou nebo by se mazala víc než polovina poznámek, nemaže nic.
 */
function poznamkyUklid_() {
  var props = PropertiesService.getScriptProperties(), dnes = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  if (props.getProperty('POZNAMKY_UKLID') === dnes) return;
  props.setProperty('POZNAMKY_UKLID', dnes);
  if (!tabCteniZapnuto_()) return;
  var sh = poznamkyList_(false);
  if (!sh || sh.getLastRow() < 2) return;
  var data = Server.load(), dov = {}, ma = {};
  data.codes.forEach(function (c) { if (c.dov) dov[c.code] = 1; });
  if ((data.records || []).length < 50) return;
  data.records.forEach(function (r) { if (r.status !== 'storno' && dov[r.code]) ma[r.pid + '|' + r.date] = 1; });
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getDisplayValues(), smazat = [];
  v.forEach(function (r, i) { if (!ma[String(r[1]).trim() + '|' + poznamkaDatum_(r[0])]) smazat.push(i + 2); });
  if (!smazat.length || smazat.length > Math.max(5, v.length / 2)) { if (smazat.length) console.warn('Úklid poznámek přeskočen: osiřelých ' + smazat.length + ' z ' + v.length); return; }
  smazat.reverse().forEach(function (r) { sh.deleteRow(r); });
  CacheService.getScriptCache().remove('pozn');
  Logger.log('Úklid poznámek: smazáno ' + smazat.length);
}
