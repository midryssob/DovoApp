/**
 * DovoApp – čtení a zápis do tabulek DovoTab (soubory směn).
 *
 * Čtení: přímo z 9 souborů směn (list ZÁPIS + list FPD), adresy souborů z listu PŘIPOJENÍ ve SPRÁVCI.
 * Zápis: kód do buňky osoba × den v ZÁPISU domovské směny; doplnění = jméno do řádku Doplnění 4/5
 *        směny, která má ten den službu; hodiny mimo směnu = nový řádek v listu FPD.
 * Storno: vymaže buňku (řádek FPD), jen když v ní je stále stejná hodnota.
 * Každý zápis a storno se zapíše do auditní tabulky (AUDIT_ID v Config.gs).
 *
 * Zápis do tabulek je zapnutý jen ve vývojovém prostředí (DOVOAPP_PROSTREDI = 'VÝVOJ'),
 * nebo když je v Config.gs výslovně ZAPIS_DO_TABULEK = true (provoz až po schválení).
 */
var TAB_BLOK = 29;          // řádků na měsíc v listu ZÁPIS
var TAB_OSOB = 15;          // řádků osob v bloku
var TAB_DNU = 11;           // sloupců B:L s daty služeb
var TAB_RUCNI_DOPL = [3, 4]; // Doplnění 4 a 5 (0 = Doplnění 1) – ruční řádky; 1–3 plní tabulka sama (z předání)
var TAB_CACHE_TTL = 120;    // mezipaměť zápisů ze směn (s)

function tabZapisZapnut_() {
  if (typeof ZAPIS_DO_TABULEK !== 'undefined' && ZAPIS_DO_TABULEK === true) return true;
  return typeof DOVOAPP_PROSTREDI !== 'undefined' && DOVOAPP_PROSTREDI === 'VÝVOJ';
}

/** Soubory směn z listu PŘIPOJENÍ ve SPRÁVCI: { 'Chrudim|A': id, ... }. */
function tabSoubory_() {
  var c = CacheService.getScriptCache(), hit = c.get('tab_files');
  if (hit) return JSON.parse(hit);
  var vals = sheetValues_(['PŘIPOJENÍ'])['PŘIPOJENÍ'], out = {};
  vals.forEach(function (r) {
    var st = String(r[0] || '').trim(), sh = String(r[1] || '').trim(), url = String(r[3] || '');
    var m = url.match(/\/d\/([A-Za-z0-9_-]{25,})/);
    if (st && /^[ABC]$/.test(sh) && m) out[st + '|' + sh] = m[1];
  });
  if (Object.keys(out).length < 9) throw new Error('V listu PŘIPOJENÍ ve SPRÁVCI chybí adresy souborů směn.');
  c.put('tab_files', JSON.stringify(out), 600);
  return out;
}

/** Všechny zápisy ze směn ve tvaru záznamů aplikace. */
function tabZaznamy_() {
  var c = CacheService.getScriptCache(), n = +(c.get('tab_rec_n') || 0);
  if (n) {
    var keys = []; for (var i = 0; i < n; i++) keys.push('tab_rec_' + i);
    var got = c.getAll(keys), json = '', ok = true;
    for (var j = 0; j < n; j++) { if (got['tab_rec_' + j] == null) { ok = false; break; } json += got['tab_rec_' + j]; }
    if (ok) return JSON.parse(json);
  }
  var files = tabSoubory_(), keysF = Object.keys(files), token = ScriptApp.getOAuthToken();
  var reqs = keysF.map(function (k) {
    return {
      url: 'https://sheets.googleapis.com/v4/spreadsheets/' + files[k] + '/values:batchGet?ranges=' +
        encodeURIComponent("'ZÁPIS'!A1:L" + (TAB_BLOK * 12)) + '&ranges=' + encodeURIComponent("'FPD'!A2:E400") +
        '&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER',
      headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true
    };
  });
  var res = UrlFetchApp.fetchAll(reqs), out = [];
  res.forEach(function (r, i) {
    if (r.getResponseCode() !== 200) throw new Error('Nelze načíst soubor směny ' + keysF[i].replace('|', ' ') + ' (' + r.getResponseCode() + ').');
    var vr = JSON.parse(r.getContentText()).valueRanges || [];
    tabParsuj_(keysF[i], (vr[0] && vr[0].values) || [], (vr[1] && vr[1].values) || [], out);
  });
  var s = JSON.stringify(out), size = 40000, parts = {}, cnt = Math.ceil(s.length / size) || 1;
  for (var p = 0; p < cnt; p++) parts['tab_rec_' + p] = s.substr(p * size, size);
  parts.tab_rec_n = String(cnt);
  try { c.putAll(parts, TAB_CACHE_TTL); } catch (e) { }
  return out;
}

function tabSmazCache_() { CacheService.getScriptCache().remove('tab_rec_n'); }

/** Převod hodnot jednoho souboru směny na záznamy. */
function tabParsuj_(key, zapis, fpd, out) {
  var st = key.split('|')[0], sh = key.split('|')[1];
  var g = function (r, c) { var row = zapis[r] || []; var v = row[c]; return v == null ? '' : v; };
  for (var m = 0; m < 12; m++) {
    var r0 = m * TAB_BLOK;
    if (String(g(r0 + 2 + TAB_OSOB, 0)).indexOf('Doplnění') !== 0) continue; // blok nemá očekávané rozložení
    var dates = [];
    for (var c = 1; c <= TAB_DNU; c++) dates.push(typeof g(r0 + 1, c) === 'number' ? serialDate_(g(r0 + 1, c)) : '');
    for (var r = r0 + 2; r < r0 + 2 + TAB_OSOB; r++) {
      var name = String(g(r, 0)).trim(); if (!name) continue;
      for (var k = 0; k < TAB_DNU; k++) {
        var code = String(g(r, k + 1)).trim();
        if (code && dates[k]) out.push({ id: ['T', key, 'Z', r + 1, k + 2].join('~'), pid: name, date: dates[k], code: code, hours: 0, note: '', target: '', status: '', src: 'tab', station: st, shift: sh });
      }
    }
    for (var d = 0; d < 5; d++) {
      var rr = r0 + 2 + TAB_OSOB + d;
      for (var k2 = 0; k2 < TAB_DNU; k2++) {
        var nm = String(g(rr, k2 + 1)).trim();
        if (nm && dates[k2]) out.push({ id: ['T', key, 'Z', rr + 1, k2 + 2].join('~'), pid: nm, date: dates[k2], code: 'DOPL', hours: 0, note: '', target: st, status: '', src: 'tab', auto: TAB_RUCNI_DOPL.indexOf(d) < 0, station: st, shift: sh });
      }
    }
  }
  fpd.forEach(function (row, i) {
    var dt = row[0], nm = String(row[1] || '').trim(), hours = +String(row[3] == null ? '' : row[3]).replace(',', '.') || 0;
    if (typeof dt !== 'number' || !nm || !hours) return;
    out.push({ id: ['T', key, 'F', i + 2].join('~'), pid: nm, date: serialDate_(dt), code: String(row[2] || '').trim() || 'Ostatní - jiné', hours: hours, note: String(row[4] || ''), target: '', status: '', src: 'tab', station: st, shift: sh });
  });
}

/** Najde v ZÁPISU blok měsíce a sloupec dne. Vrací {sheet, r0 (1-based řádek nadpisu), col}. */
function tabNajdiDen_(ss, date) {
  var sheet = ss.getSheetByName('ZÁPIS'); if (!sheet) throw new Error('Soubor směny nemá list ZÁPIS.');
  var m = +date.slice(5, 7) - 1, r0 = 1 + m * TAB_BLOK;
  var lbl = String(sheet.getRange(r0 + 2 + TAB_OSOB, 1).getValue());
  if (lbl.indexOf('Doplnění') !== 0) throw new Error('List ZÁPIS nemá očekávané rozložení (měsíc ' + (m + 1) + ').');
  var row = sheet.getRange(r0 + 1, 2, 1, TAB_DNU).getValues()[0];
  for (var c = 0; c < TAB_DNU; c++) {
    var v = row[c];
    if (v instanceof Date && Utilities.formatDate(v, TZ, 'yyyy-MM-dd') === date) return { sheet: sheet, r0: r0, col: c + 2 };
  }
  throw new Error('Den ' + date + ' není v listu ZÁPIS této směny.');
}

/** Zápis záznamu do tabulky. Vrací záznam s id buňky. Volat pod zámkem (Server.transact). */
function tabZapis_(rec, model) {
  var files = tabSoubory_(), p = model.persons[rec.pid];
  if (!p) throw new Error('Osoba neexistuje.');
  var c = model.codes[rec.code] || {};
  var extra = c.type === 'Mimořádná přítomnost' && +rec.hours > 0;
  var jakoDopl = rec.code === 'DOPL' || (rec.code === 'Výměna' && !model.isServiceDay(p, rec.date));
  var out = { date: rec.date, pid: rec.pid, code: rec.code, hours: +rec.hours || 0, note: rec.note || '', target: rec.target || '', by: rec.by, src: 'tab' };

  if (jakoDopl) {
    var st = rec.target, sh = model.shiftOn(rec.date), key = st + '|' + sh;
    if (!files[key]) throw new Error('Pro směnu ' + st + ' ' + sh + ' není připojen soubor.');
    var ssD = SpreadsheetApp.openById(files[key]), loc = tabNajdiDen_(ssD, rec.date);
    var r0 = loc.r0, rows = TAB_RUCNI_DOPL.map(function (d) { return r0 + 2 + TAB_OSOB + d; });
    var all = loc.sheet.getRange(r0 + 2, loc.col, TAB_OSOB + 5, 1).getValues().map(function (x) { return String(x[0]).trim(); });
    if (all.indexOf(p.name) >= 0) throw new Error(p.name + ' už je ten den ve směně ' + st + ' ' + sh + ' zapsán.');
    var free = rows.filter(function (r) { return String(loc.sheet.getRange(r, loc.col).getValue()).trim() === ''; })[0];
    if (!free) throw new Error('Řádky Doplnění 4 a 5 jsou ten den ve směně ' + st + ' ' + sh + ' plné.');
    loc.sheet.getRange(free, loc.col).setValue(p.name);
    out.code = 'DOPL'; out.target = st; out.id = ['T', key, 'Z', free, loc.col].join('~'); out.note = rec.code === 'Výměna' ? (rec.note || 'výměna') : out.note;
    tabAudit_('zápis', st, sh, out, ssD.getName(), 'ZÁPIS!' + loc.sheet.getRange(free, loc.col).getA1Notation());
    return out;
  }

  var keyH = p.station + '|' + p.shift;
  if (!files[keyH]) throw new Error('Osoba ' + p.name + ' nemá soubor směny (' + p.station + ' ' + (p.shift || '–') + ').');
  var ss = SpreadsheetApp.openById(files[keyH]);

  if (extra) {
    var f = ss.getSheetByName('FPD'); if (!f) throw new Error('Soubor směny nemá list FPD.');
    var colA = f.getRange(2, 1, Math.max(f.getMaxRows() - 1, 1), 2).getValues(), r = -1;
    for (var i = 0; i < colA.length; i++) { if (colA[i][0] === '' && colA[i][1] === '') { r = i + 2; break; } }
    if (r < 0) throw new Error('List FPD je plný.');
    var d = rec.date.split('-');
    f.getRange(r, 1, 1, 5).setValues([[new Date(+d[0], +d[1] - 1, +d[2]), p.name, rec.code, +rec.hours, String(rec.note || '')]]);
    out.id = ['T', keyH, 'F', r].join('~');
    tabAudit_('zápis', p.station, p.shift, out, ss.getName(), 'FPD!A' + r + ':E' + r);
    return out;
  }

  var loc2 = tabNajdiDen_(ss, rec.date);
  var names = loc2.sheet.getRange(loc2.r0 + 2, 1, TAB_OSOB, 1).getValues().map(function (x) { return String(x[0]).trim(); });
  var idx = names.indexOf(p.name);
  if (idx < 0) throw new Error(p.name + ' není v ZÁPISU směny ' + p.station + ' ' + p.shift + ' pro tento měsíc.');
  var cell = loc2.sheet.getRange(loc2.r0 + 2 + idx, loc2.col), old = String(cell.getValue()).trim();
  if (old) throw new Error('V tabulce už je na tento den zapsáno „' + old + '“.');
  cell.setValue(rec.code);
  out.id = ['T', keyH, 'Z', loc2.r0 + 2 + idx, loc2.col].join('~');
  tabAudit_('zápis', p.station, p.shift, out, ss.getName(), 'ZÁPIS!' + cell.getA1Notation());
  return out;
}

/** Storno záznamu v tabulce (podle id buňky). Vymaže jen, když tam je stále stejná hodnota. */
function tabStorno_(rec, by) {
  if (!rec || rec.src !== 'tab') throw new Error('Záznam neexistuje.');
  if (rec.auto) throw new Error('Doplnění z předání plní tabulka sama – zrušte kód přeřazení u osoby v její směně.');
  var part = rec.id.split('~'), key = part[1], files = tabSoubory_();
  if (!files[key]) throw new Error('Soubor směny nenalezen.');
  var ss = SpreadsheetApp.openById(files[key]), st = key.split('|')[0], sh = key.split('|')[1];
  if (part[2] === 'F') {
    var f = ss.getSheetByName('FPD'), r = +part[3], row = f.getRange(r, 1, 1, 5).getValues()[0];
    if (String(row[1]).trim() !== rec.pid) throw new Error('Řádek FPD se mezitím změnil, obnovte data.');
    f.getRange(r, 1, 1, 5).clearContent();
    tabAudit_('storno', st, sh, { date: rec.date, pid: rec.pid, code: rec.code, hours: rec.hours, note: rec.note, by: by }, ss.getName(), 'FPD!A' + r + ':E' + r);
    return;
  }
  var sheet = ss.getSheetByName('ZÁPIS'), cell = sheet.getRange(+part[3], +part[4]);
  var expect = rec.code === 'DOPL' ? rec.pid : rec.code;
  if (String(cell.getValue()).trim() !== expect) throw new Error('Buňka se mezitím změnila, obnovte data.');
  cell.clearContent();
  tabAudit_('storno', st, sh, { date: rec.date, pid: rec.pid, code: rec.code, hours: rec.hours, note: rec.note, by: by }, ss.getName(), 'ZÁPIS!' + cell.getA1Notation());
}

/** Řádek do auditní tabulky (selhání auditu zápis nezastaví, ale zapíše se do protokolu). */
function tabAudit_(akce, st, sh, r, soubor, bunka) {
  try {
    if (typeof AUDIT_ID === 'undefined' || !AUDIT_ID) return;
    var sheet = SpreadsheetApp.openById(AUDIT_ID).getSheets()[0];
    var head = ['Čas', 'Uživatel (e-mail)', 'Akce', 'Stanice', 'Směna', 'Datum', 'Osoba', 'Kód', 'Hodiny', 'Poznámka', 'Soubor', 'Buňka'];
    if (String(sheet.getRange(1, 2).getValue()) !== head[1]) sheet.getRange(1, 1, 1, head.length).setValues([head]);
    sheet.appendRow([Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'), r.by || '', akce, st, sh, r.date, r.pid, r.code, r.hours || '', r.note || '', soubor, bunka]);
  } catch (e) { console.warn('Audit se nepodařilo zapsat: ' + e.message); }
}
