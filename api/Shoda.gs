/**
 * Kontrola shody DovoTab × DovoApp (kontrolní scénář nad skutečnými daty, jen čtení).
 *
 * Tabulky DovoTab a server DovoApp počítají zůstatky každý po svém (vzorce ve SPRÁVCI × Logic.ledger).
 * Kontrola porovná u každé osoby a měsíce sloupce ZÁPIS N (FPD zůstatek), O (VZS zůstatek) a P (dovolená zbývá)
 * se stavem z aplikace ke konci měsíce. Rozdíl = chyba v jednom z výpočtů (tak se dřív přišlo např. na KALENDÁŘ!I).
 *
 * Běží jednou denně z časovače (zahrejMezipamet, po 5:00), výsledek je ve vlastnosti SHODA_POSLEDNI,
 * ve Správě aplikace a v reportu využití. Ručně: spustit kontrolaShody v editoru (výpis v protokolu).
 * Hodnoty v tabulkách se po zápisu ustálí až za několik minut (IMPORTRANGE) – jednorázový rozdíl u čerstvě
 * zapsané osoby proto ještě nemusí být chyba; opakovaný rozdíl ano.
 */
var SHODA_TOLERANCE = 0.05, SHODA_ULOZIT = 25;
var SHODA_SLOUPCE = [{ c: 13, co: 'FPD', k: 'fpd' }, { c: 14, co: 'VZS', k: 'vzs' }, { c: 15, co: 'dovolená', k: 'dovLeft' }]; // N, O, P (0 = A)

/** Čisté porovnání (bez služeb Google): z = hodnoty ZÁPIS A1:P348, model = Logic.Model, key = 'Stanice|Směna'. */
function shodaSoubor_(key, z, model) {
  var rozdily = [], osob = 0, g = function (r, c) { var row = z[r] || []; return row[c] == null ? '' : row[c]; };
  var cislo = function (v) { if (v === '' || v == null) return null; var n = +String(v).replace(',', '.').replace(/\s/g, ''); return isNaN(n) ? null : n; };
  for (var m = 0; m < 12; m++) {
    var r0 = m * TAB_BLOK;
    if (String(g(r0 + 2 + TAB_OSOB, 0)).indexOf('Doplnění') !== 0) continue;
    var konec = model.s.year + '-' + ('0' + (m + 1)).slice(-2) + '-' + ('0' + new Date(Date.UTC(model.s.year, m + 1, 0)).getUTCDate()).slice(-2);
    for (var r = r0 + 2; r < r0 + 2 + TAB_OSOB; r++) {
      var nm = String(g(r, 0)).trim(), p = nm ? model.persons[nm] : null;
      if (!p) continue;
      osob++;
      var l = model.ledger(p, konec);
      // Tabulky odečtou VZS propadající poslední den měsíce už ve zůstatku toho měsíce; v aplikaci jde ten den ještě čerpat.
      var dnes = l.lots.reduce(function (x, y) { return x + (y.expires <= konec ? y.left : 0); }, 0);
      SHODA_SLOUPCE.forEach(function (s) {
        var t = cislo(g(r, s.c)); if (t === null) return;
        var a = (+l[s.k] || 0) - (s.k === 'vzs' ? dnes : 0);
        if (Math.abs(t - a) > SHODA_TOLERANCE) rozdily.push({ smena: key.replace('|', ' '), mesic: m + 1, jmeno: nm, co: s.co, tabulka: t, aplikace: Math.round(a * 100) / 100 });
      });
    }
  }
  return { osob: osob, rozdily: rozdily };
}

/** Projde všech 9 souborů směn. Vrací { cas, soubory, osob, rozdilu, rozdily (nejvýš SHODA_ULOZIT), chyby }. */
function kontrolaShody_() {
  var data = Server.load(), model = new Logic.Model(data), files = tabSoubory_(), out = { cas: new Date().toISOString(), soubory: 0, osob: 0, rozdilu: 0, rozdily: [], chyby: [] };
  Object.keys(files).sort().forEach(function (key) {
    try {
      var res = Sheets.Spreadsheets.Values.get(files[key], "'ZÁPIS'!A1:P" + (TAB_BLOK * 12), { valueRenderOption: 'UNFORMATTED_VALUE' });
      var s = shodaSoubor_(key, res.values || [], model);
      out.soubory++; out.osob += s.osob; out.rozdilu += s.rozdily.length;
      Array.prototype.push.apply(out.rozdily, s.rozdily);
    } catch (e) { out.chyby.push(key.replace('|', ' ') + ': ' + e.message); }
  });
  out.rozdily = out.rozdily.slice(0, SHODA_ULOZIT);
  return out;
}

/** Ruční spuštění v editoru. */
function kontrolaShody() {
  var o = kontrolaShody_();
  PropertiesService.getScriptProperties().setProperty('SHODA_POSLEDNI', JSON.stringify(o));
  Logger.log('Kontrola shody: souborů ' + o.soubory + ', řádků osob ' + o.osob + ', rozdílů ' + o.rozdilu + (o.chyby.length ? ', chyby: ' + o.chyby.join('; ') : ''));
  o.rozdily.forEach(function (x) { Logger.log(x.smena + ' · ' + x.mesic + '. měsíc · ' + x.jmeno + ' · ' + x.co + ': tabulka ' + x.tabulka + ', aplikace ' + x.aplikace); });
  return o;
}

/** Volá časovač: jednou denně po 5:00 (jen když se čtou živé/vývojové tabulky). */
function kontrolaShodyPokudJeCas_() {
  try {
    if (!tabCteniZapnuto_()) return;
    var props = PropertiesService.getScriptProperties(), den = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
    if (+Utilities.formatDate(new Date(), TZ, 'H') < 5 || props.getProperty('SHODA_DEN') === den) return;
    props.setProperty('SHODA_DEN', den);
    kontrolaShody();
  } catch (e) { console.warn('Kontrola shody selhala: ' + e.message); }
}

function shodaPosledni_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('SHODA_POSLEDNI') || 'null'); } catch (e) { return null; }
}

/** Odstavec do reportu využití. */
function shodaReportHtml_(h) {
  var o = shodaPosledni_(); if (!o) return '';
  var spatne = o.rozdilu > 0 || o.chyby.length;
  return '<h3 style="margin:18px 0 6px">Kontrola shody tabulky × aplikace</h3><div style="font-size:13px' + (spatne ? ';color:#b00' : ';color:#444') + '">' +
    h(Utilities.formatDate(new Date(o.cas), TZ, 'd. M. H:mm')) + ' · souborů ' + o.soubory + ', řádků osob ' + o.osob + ', <b>rozdílů ' + o.rozdilu + '</b>' +
    (o.chyby.length ? ' · nenačteno: ' + h(o.chyby.join('; ')) : '') + '</div>' +
    (o.rozdily.length ? '<div style="font-size:12px;color:#444;margin-top:4px">' + o.rozdily.map(function (x) {
      return h(x.smena + ', ' + x.mesic + '. měsíc, ' + x.jmeno + ' – ' + x.co + ': tabulka ' + x.tabulka + ', aplikace ' + x.aplikace);
    }).join('<br>') + (o.rozdilu > o.rozdily.length ? '<br>… a další' : '') + '</div>' : '');
}
