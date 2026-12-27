/**
 * DovoApp – statistika využití aplikace a pravidelný report e-mailem.
 *
 * Záznam: list „VYUŽITÍ“ v auditní tabulce (AUDIT_ID). Řádek se přidá při spuštění aplikace (akce `me`),
 * při každém zápisu a nejvýš jednou za 5 minut za ostatní činnost uživatele (čas v aplikaci = počet aktivních 5min úseků).
 * Report: každé 3 dny (spouští ho časovač zahrejMezipamet), příjemci podle VYUZITI_PRIJEMCI_JMENA v Config.gs
 * (e-mail se dohledá v APLIKACE). Záznamy starší než 90 dní se při reportu mažou.
 */
var VYUZITI_LIST = 'VYUŽITÍ', VYUZITI_SLOT_MIN = 5, VYUZITI_PERIODA_DNU = 3, VYUZITI_UCHOVAT_DNU = 90;
var VYUZITI_ZAPISY = ['write', 'writeLeave', 'storno', 'reqFill', 'reqDecide', 'reqCancel', 'swapCreate', 'swapTake', 'swapDecide', 'swapCancel', 'feedback', 'setPassword', 'note'];

function vyuzitiList_() {
  if (typeof AUDIT_ID === 'undefined' || !AUDIT_ID) return null;
  var ss = SpreadsheetApp.openById(AUDIT_ID), sh = ss.getSheetByName(VYUZITI_LIST);
  if (!sh) {
    sh = ss.insertSheet(VYUZITI_LIST);
    sh.getRange(1, 1, 1, 7).setValues([['Čas', 'E-mail', 'Jméno', 'Stanice', 'Směna', 'Typ', 'Akce']]);
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Zaznamená činnost uživatele (volá Api.dispatch přes Server.usage). Chyba záznamu nikdy nezastaví požadavek. */
function vyuzitiZaznam_(u, email, action) {
  try {
    var typ = action === 'me' ? 'spuštění' : (VYUZITI_ZAPISY.indexOf(action) >= 0 ? 'zápis' : 'aktivita');
    var slot = Math.floor(Date.now() / (VYUZITI_SLOT_MIN * 60000));
    var cache = CacheService.getScriptCache();
    var key = 'vy_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, String(email))).slice(0, 16) + '_' + slot;
    if (typ === 'spuštění') { // opakované načtení do 2 min (start + obnovení dat) = jedno spuštění
      var ks = key.replace(/_\d+$/, '_start');
      if (cache.get(ks)) typ = 'aktivita'; else cache.put(ks, '1', 120);
    }
    if (typ === 'aktivita' && cache.get(key)) return;
    cache.put(key, '1', VYUZITI_SLOT_MIN * 60 + 60);
    var sh = vyuzitiList_(); if (!sh) return;
    sh.appendRow([Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'), email, u.name || '', u.station || '', u.shift || '', typ, action]);
  } catch (e) { console.warn('Využití se nepodařilo zapsat: ' + e.message); }
}

function vyuzitiPrijemci_() {
  var jmena = typeof VYUZITI_PRIJEMCI_JMENA !== 'undefined' ? VYUZITI_PRIJEMCI_JMENA : [], out = [], chybi = [];
  var words = function (s) { return String(s || '').toLowerCase().split(/[\s,.]+/).filter(Boolean); };
  var persons = Server.load().persons;
  jmena.forEach(function (j) {
    var w = words(j);
    var p = persons.filter(function (x) { var xw = words(x.name); return w.every(function (a) { return xw.indexOf(a) >= 0; }) && (x.emails || [x.email]).filter(Boolean).length; })[0];
    if (p) (p.emails && p.emails.length ? p.emails : [p.email]).forEach(function (e) { e = String(e).trim().toLowerCase(); if (e && out.indexOf(e) < 0) out.push(e); });
    else chybi.push(j);
  });
  return { to: out, chybi: chybi };
}

/** Volá časovač (zahrejMezipamet): odešle report, pokud od posledního uplynuly 3 dny. */
function vyuzitiReportPokudJeCas_() {
  try {
    var props = PropertiesService.getScriptProperties(), last = props.getProperty('VYUZITI_POSLEDNI_REPORT');
    if (last && Date.now() - new Date(last).getTime() < VYUZITI_PERIODA_DNU * 86400000 - 20 * 60000) return;
    if (+Utilities.formatDate(new Date(), TZ, 'H') < 7) return;
    vyuzitiReportOdeslat_(last ? new Date(last) : null);
    props.setProperty('VYUZITI_POSLEDNI_REPORT', new Date().toISOString());
  } catch (e) { console.warn('Report využití se nepodařilo odeslat: ' + e.message); }
}

/** Ruční spuštění v editoru: hned odešle report za poslední 3 dny (nemění plán dalšího reportu). */
function vyuzitiReportTed() { vyuzitiReportOdeslat_(null); }

function vyuzitiReportOdeslat_(od) {
  var now = new Date(), from = od || new Date(now.getTime() - VYUZITI_PERIODA_DNU * 86400000);
  var sh = vyuzitiList_(); if (!sh) throw new Error('Chybí AUDIT_ID – není kam ukládat využití.');
  var r = vyuzitiPrijemci_(); if (!r.to.length) throw new Error('Není nastaven příjemce reportu (VYUZITI_PRIJEMCI_JMENA).');
  var fmt = function (d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd HH:mm:ss'); };
  var fromS = fmt(from), toS = fmt(now), rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 7).getValues() : [];
  var lidi = {}, celkem = { spusteni: 0, zapisy: 0, sloty: 0 };
  rows.forEach(function (x) {
    var t = x[0] instanceof Date ? fmt(x[0]) : String(x[0]);
    if (t < fromS || t > toS) return;
    var e = String(x[1]).toLowerCase(), p = lidi[e] || (lidi[e] = { jmeno: x[2], stanice: x[3], smena: x[4], dny: {}, sloty: {}, spusteni: 0, zapisy: 0, prvni: t, posledni: t, akce: {} });
    var ms = new Date(t.replace(' ', 'T')).getTime();
    p.dny[t.slice(0, 10)] = 1; p.sloty[Math.floor(ms / (VYUZITI_SLOT_MIN * 60000))] = 1;
    if (x[5] === 'spuštění') p.spusteni++;
    if (x[5] === 'zápis') { p.zapisy++; p.akce[x[6]] = (p.akce[x[6]] || 0) + 1; }
    if (t < p.prvni) p.prvni = t; if (t > p.posledni) p.posledni = t;
  });
  var list = Object.keys(lidi).map(function (e) { var p = lidi[e]; p.email = e; p.min = Object.keys(p.sloty).length * VYUZITI_SLOT_MIN; p.ndny = Object.keys(p.dny).length; return p; })
    .sort(function (a, b) { return b.min - a.min || b.spusteni - a.spusteni; });
  list.forEach(function (p) { celkem.spusteni += p.spusteni; celkem.zapisy += p.zapisy; celkem.sloty += p.min; });
  // kdo má přístup (APLIKACE, aktivní, s e-mailem), ale v období se nepřihlásil
  var nikdy = Server.load().persons.filter(function (p) { return p.role && (p.emails || [p.email]).filter(Boolean).length && !(p.emails || [p.email]).some(function (e) { return lidi[String(e).toLowerCase()]; }); });
  var poStanici = {};
  list.forEach(function (p) { poStanici[p.stanice || '—'] = (poStanici[p.stanice || '—'] || 0) + 1; });
  var nikdyPoStanici = {};
  nikdy.forEach(function (p) { (nikdyPoStanici[p.station || '—'] = nikdyPoStanici[p.station || '—'] || []).push(p.name); });

  var prostredi = typeof DOVOAPP_PROSTREDI !== 'undefined' ? DOVOAPP_PROSTREDI : '';
  var h = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var hod = function (min) { return min >= 60 ? Math.floor(min / 60) + ' h ' + (min % 60) + ' min' : min + ' min'; };
  var obdobi = Utilities.formatDate(from, TZ, 'd. M. HH:mm') + ' – ' + Utilities.formatDate(now, TZ, 'd. M. yyyy HH:mm');
  var td = 'style="padding:4px 8px;border-bottom:1px solid #eee;vertical-align:top"', th = 'style="padding:4px 8px;border-bottom:2px solid #ccc;text-align:left;background:#f6f6f6"';
  var html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222">' +
    '<h2 style="margin:0 0 4px">Využití DovoApp' + (prostredi ? ' (' + h(prostredi) + ')' : '') + '</h2><div style="color:#666">' + h(obdobi) + '</div>' +
    '<table style="margin:14px 0;border-collapse:collapse"><tr><td ' + td + '>Uživatelů s přístupem v období</td><td ' + td + '><b>' + list.length + '</b> z ' + (list.length + nikdy.length) + '</td></tr>' +
    '<tr><td ' + td + '>Spuštění aplikace</td><td ' + td + '><b>' + celkem.spusteni + '</b></td></tr>' +
    '<tr><td ' + td + '>Čas v aplikaci celkem (odhad)</td><td ' + td + '><b>' + hod(celkem.sloty) + '</b></td></tr>' +
    '<tr><td ' + td + '>Zápisů (kódy, žádosti, výměny…)</td><td ' + td + '><b>' + celkem.zapisy + '</b></td></tr>' +
    '<tr><td ' + td + '>Aktivní uživatelé podle stanic</td><td ' + td + '>' + h(Object.keys(poStanici).sort().map(function (s) { return s + ' ' + poStanici[s]; }).join(' · ') || '—') + '</td></tr></table>' +
    '<h3 style="margin:16px 0 6px">Podle uživatelů</h3>' +
    (list.length ? '<table style="border-collapse:collapse;font-size:13px"><tr><th ' + th + '>Jméno</th><th ' + th + '>Stanice / směna</th><th ' + th + '>Dny</th><th ' + th + '>Spuštění</th><th ' + th + '>Čas (odhad)</th><th ' + th + '>Zápisy</th><th ' + th + '>Poslední přístup</th></tr>' +
      list.map(function (p) {
        var ak = Object.keys(p.akce).map(function (a) { return a + ' ' + p.akce[a]; }).join(', ');
        return '<tr><td ' + td + '>' + h(p.jmeno || p.email) + '</td><td ' + td + '>' + h([p.stanice, p.smena].filter(Boolean).join(' ')) + '</td><td ' + td + '>' + p.ndny + '</td><td ' + td + '>' + p.spusteni + '</td><td ' + td + '>' + hod(p.min) + '</td><td ' + td + '>' + p.zapisy + (ak ? '<div style="color:#888;font-size:11px">' + h(ak) + '</div>' : '') + '</td><td ' + td + '>' + h(p.posledni.slice(5, 16).replace(/^(\d\d)-(\d\d)/, function (m, mo, d) { return (+d) + '. ' + (+mo) + '.'; })) + '</td></tr>';
      }).join('') + '</table>' : '<div style="color:#666">V období se nikdo nepřihlásil.</div>') +
    '<h3 style="margin:18px 0 6px">Bez přístupu v období (' + nikdy.length + ')</h3><div style="font-size:13px;color:#444">' +
    (nikdy.length ? Object.keys(nikdyPoStanici).sort().map(function (s) { return '<b>' + h(s) + ':</b> ' + h(nikdyPoStanici[s].map(function (n) { return String(n).split(',')[0]; }).sort().join(', ')); }).join('<br>') : 'všichni se přihlásili') + '</div>' +
    behReportHtml_(from, h, td, th) +
    vlastnostiReportHtml_() +
    (typeof shodaReportHtml_ === 'function' ? shodaReportHtml_(h) : '') +
    '<p style="color:#888;font-size:12px;margin-top:18px">Čas v aplikaci je odhad: počítá se počet 5minutových úseků, ve kterých uživatel s aplikací pracoval. Spuštění = otevření aplikace nebo návrat do ní po delší době. ' +
    (r.chybi.length ? 'Nenalezení příjemci: ' + h(r.chybi.join(', ')) + '. ' : '') + 'Report posílá server DovoApp každé ' + VYUZITI_PERIODA_DNU + ' dny.</p></div>';
  var text = 'Využití DovoApp ' + obdobi + '\nUživatelů: ' + list.length + ', spuštění: ' + celkem.spusteni + ', čas: ' + hod(celkem.sloty) + ', zápisů: ' + celkem.zapisy + '\n\n' +
    list.map(function (p) { return (p.jmeno || p.email) + ' – ' + p.ndny + ' d, ' + p.spusteni + '× spuštění, ' + hod(p.min) + ', ' + p.zapisy + ' zápisů'; }).join('\n');
  MailApp.sendEmail({ to: r.to.join(','), name: 'DovoApp – statistika', subject: '[DovoApp' + (prostredi ? ' ' + prostredi : '') + '] Využití aplikace ' + obdobi, body: text, htmlBody: html });
  // úklid starých záznamů
  var limit = fmt(new Date(now.getTime() - VYUZITI_UCHOVAT_DNU * 86400000)), stare = 0;
  for (var i = 0; i < rows.length; i++) { var t0 = rows[i][0] instanceof Date ? fmt(rows[i][0]) : String(rows[i][0]); if (t0 < limit) stare++; else break; }
  if (stare) sh.deleteRows(2, stare);
  Logger.log('Report využití odeslán: ' + r.to.join(', ') + ', uživatelů ' + list.length);
}

/** Tabulka běhu časovače zahrejMezipamet za období reportu (hlídání limitu spouštěčů, Data.gs). */
function behReportHtml_(from, h, td, th) {
  if (typeof behPrehled_ !== 'function') return '';
  var dny = behPrehled_(from); if (!dny.length) return '';
  var lim = behLimitMin_(), varovani = dny.some(function (x) { return x.vynech || x.min >= lim * 0.8; });
  return '<h3 style="margin:18px 0 6px">Běh časovače serveru (rozpočet ' + lim + ' min/den, limit účtu ~90 min/den)</h3>' +
    '<table style="border-collapse:collapse;font-size:13px"><tr><th ' + th + '>Den</th><th ' + th + '>Běh</th><th ' + th + '>Spuštění</th><th ' + th + '>Vynecháno</th></tr>' +
    dny.map(function (x) {
      var st = x.vynech || x.min >= lim * 0.8 ? ' style="padding:4px 8px;border-bottom:1px solid #eee;color:#b00;font-weight:bold"' : ' ' + td;
      return '<tr><td ' + td + '>' + h(x.den) + '</td><td' + st + '>' + x.min + ' min</td><td ' + td + '>' + x.n + '</td><td ' + td + '>' + x.vynech + '</td></tr>';
    }).join('') + '</table>' +
    (varovani ? '<div style="color:#b00;font-size:13px;margin-top:4px">Pozor: běh se blíží rozpočtu nebo byl překročen – zahřívání mezipaměti se ten den vynechávalo.</div>' : '');
}

/** Zaplnění vlastností skriptu (hesla, přihlášení; limit Googlu 500 kB) – varování od 60 %. */
function vlastnostiReportHtml_() {
  if (typeof vlastnostiVelikost_ !== 'function') return '';
  try {
    var all = PropertiesService.getScriptProperties().getProperties(), b = vlastnostiVelikost_(all), tok = 0;
    Object.keys(all).forEach(function (k) { if (k.indexOf('tok_') === 0) tok++; });
    var proc = Math.round(b / VLASTNOSTI_LIMIT_B * 100), var_ = proc >= 60;
    return '<div style="margin-top:12px;font-size:13px' + (var_ ? ';color:#b00;font-weight:bold' : ';color:#444') + '">Vlastnosti skriptu (hesla a přihlášení): ' +
      Math.round(b / 1024) + ' kB z ' + Math.round(VLASTNOSTI_LIMIT_B / 1024) + ' kB (' + proc + ' %), přihlášených zařízení ' + tok + '.' +
      (var_ ? ' Pozor: blíží se limit – zkontrolovat úklid přihlášení (uklidTokenu).' : '') + '</div>';
  } catch (e) { return ''; }
}
