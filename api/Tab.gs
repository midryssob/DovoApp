/**
 * DovoApp – čtení a zápis do tabulek DovoTab (soubory směn).
 *
 * Čtení: přímo z 9 souborů směn (list ZÁPIS + list FPD) přes Sheets API, adresy souborů z listu PŘIPOJENÍ ve SPRÁVCI.
 * Zápis: kód do buňky osoba × den v ZÁPISU domovské směny; doplnění = jméno do řádku Doplnění 4/5
 *        směny, která má ten den službu; hodiny mimo směnu = nový řádek v listu FPD.
 * Storno: vymaže buňku (řádek FPD), jen když v ní je stále stejná hodnota.
 * Každý zápis a storno se zapíše do auditní tabulky (AUDIT_ID v Config.gs).
 *
 * Zápis do tabulek je zapnutý jen ve vývojovém prostředí (DOVOAPP_PROSTREDI = 'VÝVOJ'),
 * nebo když je v Config.gs výslovně ZAPIS_DO_TABULEK = true (provoz až po schválení).
 * V provozu bez zápisu se tabulky jen čtou a zápisy z aplikace jsou zkušební (vlastnosti skriptu).
 */
var TAB_BLOK = 29;          // řádků na měsíc v listu ZÁPIS
var TAB_OSOB = 15;          // řádků osob v bloku
var TAB_DNU = 11;           // sloupců B:L s daty služeb
var TAB_RUCNI_DOPL = [3, 4]; // Doplnění 4 a 5 (0 = Doplnění 1) – ruční řádky; 1–3 plní tabulka sama (z předání)
var TAB_FPD_POSLEDNI = 301; // karta FPD: tabulky DovoTab počítají jen řádky 2–301 (ZÁPIS T/U), dál se nečte ani nezapisuje
var TAB_CACHE_TTL = 1800;   // mezipaměť zápisů ze směn (s); obnovuje ji časovač zahrejMezipamet, zápis z aplikace maže svůj soubor hned

function tabZapisZapnut_() {
  if (typeof ZAPIS_DO_TABULEK !== 'undefined' && ZAPIS_DO_TABULEK === true) return true;
  return typeof DOVOAPP_PROSTREDI !== 'undefined' && DOVOAPP_PROSTREDI === 'VÝVOJ';
}

/**
 * Čtení zápisů ze souborů směn. Zapnuto vždy (i v provozu bez zápisu, aby lidé viděli skutečný stav);
 * vypnout lze v Config.gs: CTENI_Z_TABULEK = false (pak jen zkušební zápisy jako v B1).
 */
function tabCteniZapnuto_() {
  if (tabZapisZapnut_()) return true;
  return !(typeof CTENI_Z_TABULEK !== 'undefined' && CTENI_Z_TABULEK === false);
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
  c.put('tab_files', JSON.stringify(out), 1800);
  return out;
}

/**
 * Všechny zápisy ze směn ve tvaru záznamů aplikace.
 * Mezipaměť je po souborech: zápis z aplikace smaže jen soubor, do kterého zapisoval,
 * takže se znovu čte 1 soubor místo 9 (limit Sheets API je 60 čtení za minutu).
 */
function tabZaznamy_() {
  var files = tabSoubory_(), keys = Object.keys(files).sort(), hit = tabCacheGetVse_(keys), out = [];
  keys.forEach(function (k) {
    var recs = hit[k];
    if (!recs) { recs = tabNactiSoubor_(k, files[k]); tabCachePut_(k, recs); }
    Array.prototype.push.apply(out, recs);
  });
  return out;
}

/**
 * Mezipaměť všech souborů směn dvěma voláními služby (dříve 2 volání na každý soubor):
 * 1) počty částí všech souborů najednou, 2) všechny části najednou. Vrací { klíč: záznamy } jen pro úplné soubory.
 */
function tabCacheGetVse_(keys) {
  var c = CacheService.getScriptCache(), out = {};
  var bases = {}; keys.forEach(function (k) { bases[k] = tabCacheKlic_(k); });
  var counts = c.getAll(keys.map(function (k) { return bases[k] + '_n'; })), parts = [];
  keys.forEach(function (k) { var n = +(counts[bases[k] + '_n'] || 0); for (var i = 0; i < n; i++) parts.push(bases[k] + '_' + i); });
  var got = parts.length ? c.getAll(parts) : {};
  keys.forEach(function (k) {
    var n = +(counts[bases[k] + '_n'] || 0), json = '';
    if (!n) return;
    for (var j = 0; j < n; j++) { var v = got[bases[k] + '_' + j]; if (v == null) return; json += v; }
    try { out[k] = JSON.parse(json); } catch (e) { }
  });
  return out;
}

/** Načte jeden soubor směny. Při vyčerpání limitu Sheets API přejde na SpreadsheetApp (jiný limit). */
function tabNactiSoubor_(k, id) {
  var zapis, fpd, out = [];
  try {
    var res = Sheets.Spreadsheets.Values.batchGet(id, {
      ranges: ["'ZÁPIS'!A1:L" + (TAB_BLOK * 12), "'FPD'!A2:E" + TAB_FPD_POSLEDNI],
      valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER'
    });
    var vr = res.valueRanges || [];
    zapis = (vr[0] && vr[0].values) || []; fpd = (vr[1] && vr[1].values) || [];
  } catch (e) {
    if (!/quota|rate limit|429/i.test(e.message)) throw new Error('Nelze načíst soubor směny ' + k.replace('|', ' ') + ': ' + e.message);
    try {
      var ss = SpreadsheetApp.openById(id), shZ = ss.getSheetByName('ZÁPIS'), shF = ss.getSheetByName('FPD');
      zapis = shZ ? tabNaSerial_(shZ.getRange(1, 1, TAB_BLOK * 12, 12).getValues()) : [];
      fpd = shF ? tabNaSerial_(shF.getRange(2, 1, TAB_FPD_POSLEDNI - 1, 5).getValues()) : [];
    } catch (e2) { throw new Error('Nelze načíst soubor směny ' + k.replace('|', ' ') + ': ' + e2.message); }
  }
  tabParsuj_(k, zapis, fpd, out, tabPoznamkyNacti_(id));
  return out;
}

/**
 * Poznámky buněk listu ZÁPIS (poznámka k dovolené se píše jako poznámka buňky – ručně v tabulce i z aplikace).
 * Vrací mapu „řádek~sloupec“ (1-based) → text. Selhání čtení poznámek nezastaví čtení zápisů.
 */
function tabPoznamkyNacti_(id) {
  var out = {};
  try {
    var res = Sheets.Spreadsheets.get(id, { ranges: ["'ZÁPIS'!A1:L" + (TAB_BLOK * 12)], fields: 'sheets(data(startRow,startColumn,rowData(values(note))))' });
    var data = (((res.sheets || [])[0] || {}).data || [])[0] || {}, r0 = data.startRow || 0, c0 = data.startColumn || 0;
    (data.rowData || []).forEach(function (row, i) {
      (row.values || []).forEach(function (v, j) { if (v && v.note) out[(r0 + i + 1) + '~' + (c0 + j + 1)] = String(v.note).trim(); });
    });
  } catch (e) {
    try {
      var sh = SpreadsheetApp.openById(id).getSheetByName('ZÁPIS');
      if (sh) sh.getRange(1, 1, TAB_BLOK * 12, 12).getNotes().forEach(function (row, i) { row.forEach(function (n, j) { if (n) out[(i + 1) + '~' + (j + 1)] = String(n).trim(); }); });
    } catch (e2) { console.warn('Poznámky buněk se nepodařilo načíst: ' + e2.message); }
  }
  return out;
}

/** Uloží (prázdný text = smaže) poznámku buňky dovolené v listu ZÁPIS. Kontroluje, že v buňce je stále stejný kód. */
function tabPoznamka_(rec, text, by) {
  if (!rec || rec.src !== 'tab' || String(rec.id).split('~')[2] !== 'Z') throw new Error('Záznam neexistuje.');
  var part = rec.id.split('~'), key = part[1], files = tabSoubory_();
  if (!files[key]) throw new Error('Soubor směny nenalezen.');
  var ss = SpreadsheetApp.openById(files[key]), cell = ss.getSheetByName('ZÁPIS').getRange(+part[3], +part[4]);
  if (String(cell.getValue()).trim() !== rec.code) throw new Error('Buňka se mezitím změnila, obnovte data.');
  cell.setNote(text || '');
  tabSmazCache_(rec.id);
  tabAudit_(text ? 'poznámka' : 'poznámka smazána', key.split('|')[0], key.split('|')[1], { date: rec.date, pid: rec.pid, code: rec.code, note: text, by: by }, ss.getName(), 'ZÁPIS!' + cell.getA1Notation());
  return true;
}

/** Hodnoty ze SpreadsheetApp do tvaru Sheets API (datum → sériové číslo, prázdné → ''). */
function tabNaSerial_(rows) {
  return rows.map(function (r) {
    return r.map(function (v) {
      if (v instanceof Date) {
        var p = Utilities.formatDate(v, TZ, 'yyyy-MM-dd').split('-');
        return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5 + 25569;
      }
      return v;
    });
  });
}

function tabCacheKlic_(k) { return 'tab_rec_' + Utilities.base64EncodeWebSafe(k, Utilities.Charset.UTF_8).replace(/=+$/, ''); }

function tabCachePut_(k, recs) {
  var c = CacheService.getScriptCache(), base = tabCacheKlic_(k);
  var s = JSON.stringify(recs), size = 40000, parts = {}, cnt = Math.ceil(s.length / size) || 1;
  for (var p = 0; p < cnt; p++) parts[base + '_' + p] = s.substr(p * size, size);
  parts[base + '_n'] = String(cnt);
  try { c.putAll(parts, TAB_CACHE_TTL); } catch (e) { }
}

/** Smaže mezipaměť jednoho souboru směny (klíč 'Stanice|Směna' nebo id záznamu 'T~Stanice|Směna~…'), bez klíče všech. */
function tabSmazCache_(kOrId) {
  var c = CacheService.getScriptCache();
  if (kOrId) {
    var k = String(kOrId).indexOf('T~') === 0 ? String(kOrId).split('~')[1] : String(kOrId);
    c.remove(tabCacheKlic_(k) + '_n');
    return;
  }
  Object.keys(tabSoubory_()).forEach(function (key) { c.remove(tabCacheKlic_(key) + '_n'); });
}

/** Převod hodnot jednoho souboru směny na záznamy. */
function tabParsuj_(key, zapis, fpd, out, notes) {
  notes = notes || {};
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
        if (code && dates[k]) out.push({ id: ['T', key, 'Z', r + 1, k + 2].join('~'), pid: name, date: dates[k], code: code, hours: 0, note: '', lnote: notes[(r + 1) + '~' + (k + 2)] || '', target: '', status: '', src: 'tab', station: st, shift: sh });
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
    tabSignalTab_(ssD.getId(), 'ZÁPIS!' + loc.sheet.getRange(free, loc.col).getA1Notation());
    return out;
  }

  var keyH = p.station + '|' + p.shift;
  if (!files[keyH]) throw new Error('Osoba ' + p.name + ' nemá soubor směny (' + p.station + ' ' + (p.shift || '–') + ').');
  var ss = SpreadsheetApp.openById(files[keyH]);

  if (extra) {
    var f = ss.getSheetByName('FPD'); if (!f) throw new Error('Soubor směny nemá list FPD.');
    var colA = f.getRange(2, 1, Math.min(f.getMaxRows(), TAB_FPD_POSLEDNI) - 1, 2).getValues(), r = -1;
    for (var i = 0; i < colA.length; i++) { if (colA[i][0] === '' && colA[i][1] === '') { r = i + 2; break; } }
    if (r < 0) throw new Error('List FPD je plný (tabulky počítají jen řádky 2–' + TAB_FPD_POSLEDNI + '). Ozvi se správci.');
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
  tabSignalTab_(ss.getId(), 'ZÁPIS!' + cell.getA1Notation());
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
    var stejny = String(row[1]).trim() === rec.pid && (String(row[2] || '').trim() || 'Ostatní - jiné') === rec.code &&
      (+String(row[3] == null ? '' : row[3]).replace(',', '.') || 0) === (+rec.hours || 0);
    if (!stejny) throw new Error('Řádek FPD se mezitím změnil, obnovte data.');
    f.getRange(r, 1, 1, 5).clearContent();
    tabAudit_('storno', st, sh, { date: rec.date, pid: rec.pid, code: rec.code, hours: rec.hours, note: rec.note, by: by }, ss.getName(), 'FPD!A' + r + ':E' + r);
    return;
  }
  var sheet = ss.getSheetByName('ZÁPIS'), cell = sheet.getRange(+part[3], +part[4]);
  var expect = rec.code === 'DOPL' ? rec.pid : rec.code;
  if (String(cell.getValue()).trim() !== expect) throw new Error('Buňka se mezitím změnila, obnovte data.');
  cell.clearContent();
  if (rec.code !== 'DOPL' && cell.getNote()) cell.setNote(''); // poznámka k dovolené patří ke smazanému kódu
  tabAudit_('storno', st, sh, { date: rec.date, pid: rec.pid, code: rec.code, hours: rec.hours, note: rec.note, by: by }, ss.getName(), 'ZÁPIS!' + cell.getA1Notation());
  tabSignalTab_(ss.getId(), 'ZÁPIS!' + cell.getA1Notation());
}

/**
 * Signál Správě stanic (DovoTab): zápis přes API nespouští v tabulkách onEdit (svátek → VVS, poznámky, Hospodářská).
 * Správa stanic signál jen zařadí do fronty (odpověď ~1 s) a zpracuje ho do minuty. Adresa a klíč jsou ve vlastnostech
 * skriptu TAB_SIGNAL_URL a TAB_SIGNAL_KLIC (docs/signal-dovotab.md); bez nich se nic neposílá. Chyba zápis nezastaví.
 */
function tabSignalTab_(soubor, bunka) {
  try {
    var url = vlastnost_('TAB_SIGNAL_URL'), klic = vlastnost_('TAB_SIGNAL_KLIC');
    if (!url || !klic || !/^(ZÁPIS|KURZY)!/.test(String(bunka))) return false;
    UrlFetchApp.fetch(url, { method: 'post', contentType: 'text/plain;charset=utf-8', muteHttpExceptions: true,
      payload: JSON.stringify({ klic: klic, soubor: soubor, bunka: bunka }) });
    return true;
  } catch (e) { console.warn('Signál Správě stanic: ' + e.message); return false; }
}

/*
 * KURZY – list v každém souboru směny (sloupce A Jméno, B Od, C Do, D Poznámka, E Zapsal, F Zrušit, G Stav, H Výsledek, I Zpracováno, J ID).
 * Aplikace jen přidá řádek (nebo zaškrtne Zrušit) a pošle signál Správě stanic; K do ZÁPIS a řádky Kurz FPD / Kurz VZS
 * na kartu FPD zapíše Správa stanic (kurzyZpracuj_, do ~1–2 min). Pravidlo výpočtu: Logic.kurzPlan.
 */
var TAB_KURZY_RADKU = 200;
function tabKurzList_(key) {
  var files = tabSoubory_(); if (!files[key]) throw new Error('Pro směnu ' + key.replace('|', ' ') + ' není připojen soubor.');
  var sh = SpreadsheetApp.openById(files[key]).getSheetByName('KURZY');
  if (!sh) throw new Error('V tabulce směny ' + key.replace('|', ' ') + ' zatím není list KURZY.');
  return sh;
}
function tabKurzy_(key) {
  var files = tabSoubory_(); if (!files[key]) return [];
  var vals;
  try {
    var res = Sheets.Spreadsheets.Values.get(files[key], "'KURZY'!A2:M" + TAB_KURZY_RADKU, { valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER' });
    vals = res.values || [];
  } catch (e) { return []; } // list KURZY ještě není
  var out = [];
  vals.forEach(function (r, i) {
    var nm = String(r[0] || '').trim(); if (!nm || typeof r[1] !== 'number' || typeof r[2] !== 'number') return;
    out.push({ row: i + 2, name: nm, from: serialDate_(r[1]), to: serialDate_(r[2]), note: String(r[3] || ''), by: String(r[4] || ''), cancelled: r[5] === true,
      status: String(r[6] || ''), result: String(r[7] || ''), id: String(r[9] || ''), kind: String(r[12] || '').trim() === 'Ozdravný pobyt' ? 'Ozdravný pobyt' : 'Kurz' });
  });
  return out;
}
/* Kurzy všech směn (bez zrušených) – kvůli nabídce osob k doplnění a kontrolám zápisu. Mezipaměť 10 min, po zápisu/zrušení z aplikace se smaže. */
var TAB_KURZY_AKT_TTL = 600;
function tabKurzyAktivni_() {
  var c = CacheService.getScriptCache(), raw = c.get('kurzy_akt');
  if (raw) { try { return JSON.parse(raw); } catch (e) { } }
  var out = [], files = tabSoubory_();
  Object.keys(files).forEach(function (key) {
    tabKurzy_(key).forEach(function (k) { if (!k.cancelled) out.push({ name: k.name, from: k.from, to: k.to, key: key, kind: k.kind }); });
  });
  try { c.put('kurzy_akt', JSON.stringify(out), TAB_KURZY_AKT_TTL); } catch (e) { }
  return out;
}
function tabKurzyAktSmaz_() { try { CacheService.getScriptCache().remove('kurzy_akt'); } catch (e) { } }
function tabKurzZapis_(p, od, dd, note, by, druh) {
  var key = p.station + '|' + p.shift, sh = tabKurzList_(key), v = sh.getRange(2, 1, TAB_KURZY_RADKU - 1, 10).getValues(), r = -1;
  for (var i = 0; i < v.length; i++) { if (v[i][0] === '' && v[i][1] === '' && v[i][2] === '' && v[i][9] === '') { r = i + 2; break; } }
  if (r < 0) throw new Error('List KURZY je plný. Ozvi se správci.');
  var d1 = od.split('-'), d2 = dd.split('-');
  sh.getRange(r, 1, 1, 6).setValues([[p.name, new Date(+d1[0], +d1[1] - 1, +d1[2]), new Date(+d2[0], +d2[1] - 1, +d2[2]), String(note || ''), by || '', false]]);
  sh.getRange(r, 7, 1, 2).setValues([['Čeká na zpracování', '']]);
  if (sh.getMaxColumns() >= 13) sh.getRange(r, 13).setValue(druh === 'Ozdravný pobyt' ? druh : '');
  tabAudit_('kurz', p.station, p.shift, { date: od, pid: p.name, code: druh === 'Ozdravný pobyt' ? 'OP' : 'Kurz', note: od + ' – ' + dd + (note ? ' (' + note + ')' : ''), by: by }, sh.getParent().getName(), 'KURZY!A' + r + ':F' + r);
  tabSignalTab_(sh.getParent().getId(), 'KURZY!A' + r);
  tabKurzyAktSmaz_();
  return { row: r };
}
function tabKurzZrus_(key, row, id, by) {
  var sh = tabKurzList_(key), r = +row;
  if (!(r >= 2 && r <= TAB_KURZY_RADKU)) throw new Error('Kurz neexistuje.');
  var v = sh.getRange(r, 1, 1, 10).getValues()[0];
  if (String(v[9] || '') !== String(id || '') || !String(v[0]).trim()) throw new Error('Řádek kurzu se mezitím změnil, obnovte data.');
  sh.getRange(r, 6).setValue(true);
  sh.getRange(r, 7).setValue('Čeká na zrušení');
  tabAudit_('kurz zrušen', key.split('|')[0], key.split('|')[1], { date: '', pid: String(v[0]).trim(), code: 'Kurz', note: 'řádek ' + r, by: by }, sh.getParent().getName(), 'KURZY!F' + r);
  tabSignalTab_(sh.getParent().getId(), 'KURZY!F' + r);
  tabKurzyAktSmaz_();
  return true;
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
