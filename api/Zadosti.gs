/**
 * DovoApp – úložiště žádostí a výměn.
 *
 * Žádosti (o doplnění, výměny) leží na listu „ŽÁDOSTI VÝVOJ“ / „ŽÁDOSTI PROVOZ“ v auditní tabulce
 * (AUDIT_ID v Config.gs). Dříve byly ve vlastnostech skriptu (req_*), které mají limit 500 kB.
 *
 * Řádek = jedna žádost: vyhledávací sloupce (id, typ, stav, datum, stanice, směna, časy) + celý záznam v JSON
 * (poslední sloupec), takže nové pole v kódu nevyžaduje úpravu listu.
 * Čtení: z paměti volání → z mezipaměti → z listu. Zápis: jen pod zámkem skriptu (Server.transact),
 * po zápisu se mezipaměť přepíše aktuálním seznamem.
 */
var ZAD_HLAVICKA = ['id', 'typ', 'stav', 'datum', 'stanice', 'směna', 'vytvořeno', 'změněno', 'záznam (JSON)'];
var ZAD_TTL = 21600; // mezipaměť seznamu žádostí: 6 h (po každém zápisu se přepíše)
var zadMemo_ = null;  // seznam žádostí pro jedno volání serveru

function zadNazevListu_() {
  var env = (typeof DOVOAPP_PROSTREDI !== 'undefined' && DOVOAPP_PROSTREDI) ? DOVOAPP_PROSTREDI : 'VÝVOJ';
  return 'ŽÁDOSTI ' + env;
}

function zadList_() {
  if (typeof AUDIT_ID === 'undefined' || !AUDIT_ID) throw new Error('Chybí AUDIT_ID v Config.gs – není kam ukládat žádosti.');
  var ss = SpreadsheetApp.openById(AUDIT_ID), name = zadNazevListu_(), sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, sh.getMaxRows(), ZAD_HLAVICKA.length).setNumberFormat('@'); // text: Tabulky nepřevádějí data a časy
    sh.getRange(1, 1, 1, ZAD_HLAVICKA.length).setValues([ZAD_HLAVICKA]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else zadOpravFormat_(sh);
  return sh;
}

/** Jeden řádek listu ze žádosti (vše jako text; celý záznam v posledním sloupci). */
function zadRadek_(q) {
  return [q.id, q.kind || 'doplneni', q.status || '', q.date || '', q.station || (q.from && q.from.station) || '',
    q.shift || (q.from && q.from.shift) || '', q.at || '', q.updatedAt || q.decidedAt || q.at || '', JSON.stringify(q)];
}

/**
 * Ž1: list založený před nastavením textového formátu (VÝVOJ, převod 6. 12.) měl data a časy převedené na datum.
 * Jednou nastaví sloupcům formát text a řádky přepíše ze záznamu JSON (ten je vždy správně). Pak už se nic neděje.
 */
function zadOpravFormat_(sh) {
  if (sh.getRange(1, 7).getNumberFormat() === '@') return;
  sh.getRange(1, 1, sh.getMaxRows(), ZAD_HLAVICKA.length).setNumberFormat('@');
  var t = zadNactiList_(sh);
  t.list.forEach(function (q) { sh.getRange(t.row[q.id], 1, 1, ZAD_HLAVICKA.length).setValues([zadRadek_(q)]); });
}

/** Přečte list: { list: [žádosti], row: { id: číslo řádku } }. */
function zadNactiList_(sh) {
  sh = sh || zadList_();
  var n = sh.getLastRow() - 1, out = { list: [], row: {} };
  if (n < 1) return out;
  sh.getRange(2, 1, n, ZAD_HLAVICKA.length).getValues().forEach(function (r, i) {
    var o = null;
    try { o = JSON.parse(r[ZAD_HLAVICKA.length - 1]); } catch (e) { return; }
    if (!o || !o.id) return;
    out.list.push(o); out.row[o.id] = i + 2;
  });
  return out;
}

/** Všechny žádosti (pro čtení; během jednoho volání se načtou jen jednou). */
function zadostiVse_() {
  if (zadMemo_) return zadMemo_;
  var hit = zadCacheGet_();
  if (hit) return (zadMemo_ = hit);
  var list = zadNactiList_().list;
  zadCachePut_(list);
  return (zadMemo_ = list);
}

/** Čerstvý záznam žádosti přímo z listu (volat pod zámkem). */
function zadostNajdi_(id) {
  var t = zadNactiList_();
  return t.row[id] ? t.list.filter(function (q) { return q.id === id; })[0] : null;
}

/** Uloží žádost (nová = přidá řádek, existující = přepíše řádek). Volat jen pod zámkem skriptu. */
function zadostUloz_(q) {
  var sh = zadList_(), t = zadNactiList_(sh), row = zadRadek_(q);
  if (t.row[q.id]) {
    sh.getRange(t.row[q.id], 1, 1, row.length).setValues([row]);
    t.list = t.list.map(function (x) { return x.id === q.id ? q : x; });
  } else {
    sh.getRange(sh.getLastRow() + 1, 1, 1, row.length).setNumberFormat('@').setValues([row]); // text, ne datum (Ž1)
    t.list.push(q);
  }
  zadCachePut_(t.list);
  zadMemo_ = t.list;
  return q;
}

/* Mezipaměť seznamu žádostí (dělená na části kvůli limitu 100 kB na hodnotu). */
function zadCachePut_(list) {
  var s = JSON.stringify(list), size = 40000, parts = {}, n = Math.ceil(s.length / size) || 1;
  for (var i = 0; i < n; i++) parts['zad_' + i] = s.substr(i * size, size);
  parts.zad_n = String(n);
  try { CacheService.getScriptCache().putAll(parts, ZAD_TTL); } catch (e) { CacheService.getScriptCache().remove('zad_n'); }
}
function zadCacheGet_() {
  var c = CacheService.getScriptCache(), n = +(c.get('zad_n') || 0);
  if (!n) return null;
  var keys = []; for (var i = 0; i < n; i++) keys.push('zad_' + i);
  var got = c.getAll(keys), s = '';
  for (var j = 0; j < n; j++) { if (got['zad_' + j] == null) return null; s += got['zad_' + j]; }
  try { return JSON.parse(s); } catch (e) { return null; }
}
function zadCacheClear_() { CacheService.getScriptCache().remove('zad_n'); zadMemo_ = null; }

/**
 * Spustit ručně v editoru (jednou na každém serveru): převede žádosti z vlastností skriptu (req_*) na list.
 * Postup: pod zámkem zkopíruje chybějící žádosti, ověří, že na listu jsou všechny se stejným obsahem,
 * a teprve pak smaže req_* z vlastností. Opakované spuštění nic nezdvojí.
 */
function prevestZadostiNaList() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var props = PropertiesService.getScriptProperties(), all = props.getProperties(), src = {};
    Object.keys(all).forEach(function (k) {
      if (k.indexOf('req_') !== 0) return;
      try { var o = JSON.parse(all[k]); if (o && o.id) src[o.id] = { key: k, q: o }; } catch (e) { Logger.log('Nečitelná žádost ' + k + ' – ponechána.'); }
    });
    var ids = Object.keys(src);
    if (!ids.length) { Logger.log('Ve vlastnostech skriptu nejsou žádné žádosti. List: ' + zadNazevListu_()); return 0; }
    var sh = zadList_(), t = zadNactiList_(sh), nove = [];
    ids.sort(function (a, b) { return String(src[a].q.at) < String(src[b].q.at) ? -1 : 1; }).forEach(function (id) {
      if (t.row[id]) return;
      var q = src[id].q;
      nove.push([q.id, q.kind || 'doplneni', q.status || '', q.date || '', q.station || (q.from && q.from.station) || '',
        q.shift || (q.from && q.from.shift) || '', q.at || '', q.updatedAt || q.decidedAt || q.at || '', JSON.stringify(q)]);
    });
    if (nove.length) sh.getRange(sh.getLastRow() + 1, 1, nove.length, ZAD_HLAVICKA.length).setValues(nove);
    SpreadsheetApp.flush();
    var kontrola = zadNactiList_(sh), chybi = ids.filter(function (id) {
      var q = kontrola.list.filter(function (x) { return x.id === id; })[0];
      return !q || JSON.stringify(q) !== JSON.stringify(src[id].q);
    });
    if (chybi.length) throw new Error('Kontrola selhala, vlastnosti se nemažou. Nesouhlasí: ' + chybi.join(', '));
    ids.forEach(function (id) { props.deleteProperty(src[id].key); });
    zadCacheClear_();
    Logger.log('Převedeno na list „' + zadNazevListu_() + '“: ' + nove.length + ' nových, celkem ve vlastnostech bylo ' + ids.length + '. Vlastnosti req_* smazány.');
    return ids.length;
  } finally {
    lock.releaseLock();
  }
}

/** Smaže žádosti, pro které vrátí podminka(q) true (správcovské a testovací funkce). Volat pod zámkem. Vrací počet. */
function zadostiSmaz_(podminka) {
  var sh = zadList_(), t = zadNactiList_(sh), radky = [];
  t.list.forEach(function (q) { if (podminka(q)) radky.push(t.row[q.id]); });
  radky.sort(function (a, b) { return b - a; }).forEach(function (r) { sh.deleteRow(r); });
  zadCacheClear_();
  return radky.length;
}
