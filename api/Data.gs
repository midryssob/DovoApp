/**
 * Datová vrstva DovoApp.
 *  - lidé a e-maily: list APLIKACE ve SPRÁVCI (jen Aktivní = ANO; víc e-mailů oddělených čárkou)
 *  - hodnost, funkční obsazení, počáteční stavy: list OSOBY (spojeno podle jména)
 *  - pravidla: NASTAVENÍ, KÓDY, SVÁTKY
 *  - zápisy: ve VÝVOJI (nebo při ZAPIS_DO_TABULEK = true) přímo listy ZÁPIS a FPD v souborech směn (Tab.gs);
 *    jinak jen zkušební zápisy ve vlastnostech skriptu (zap_*), do tabulek se nic nezapisuje.
 *  - žádosti a výměny: list „ŽÁDOSTI VÝVOJ/PROVOZ“ v auditní tabulce (Zadosti.gs); do tabulek se propíše až schválený výsledek.
 */
var TZ = 'Europe/Prague';
/* SPRAVCE_ID_DEFAULT je v Config.gs (mimo repozitář, vzor Config.example.gs). */
var CACHE_TTL = 1800; // mezipaměť dat ze SPRÁVCE: 30 minut (obnovuje ji časovač zahrejMezipamet každých 15 min)

/* Role v aplikaci podle příjmení (první slovo jména v APLIKACE/OSOBY). Kdo není v seznamu a má v OSOBY
 * zaškrtnuto „Velitel“, je Velitel družstva (stejná práva jako Velitel čety); ostatní jsou Příslušník.
 * Navíc: Správce = e-maily ve vlastnosti skriptu SPRAVCI (setup() tam zapíše účet, pod kterým běží). */
/* ROLE_PODLE_PRIJMENI je v Config.gs (mimo repozitář, vzor Config.example.gs). */
/* Lidé s rolí, kteří nejsou v APLIKACE (např. denní směna), dostanou e-mail z vlastnosti skriptu
 * EMAILY_NAVIC ve tvaru  Příjmení:email, Příjmení:email  (nastavuje se v aplikaci: Správa aplikace, Sprava.gs). */
function prijmeni_(name) { return String(name || '').split(/[\s,]+/)[0]; }
var DEMO_NOTICE = 'Demo: lidé a obsazení ze SPRÁVCE, zápisy jsou jen zkušební a do tabulek se neukládají.';
var VYVOJ_NOTICE = 'VÝVOJ: data i zápisy jdou do vývojových kopií tabulek DovoTab („VÝVOJ …“), ne do provozu.';
var PILOT_NOTICE = 'Zkušební provoz: data jsou živá z tabulek DovoTab, zápisy z aplikace se zatím do tabulek neukládají.';

var Server = {
  get notice() {
    if (typeof zmrazeniAktivni_ === 'function' && zmrazeniAktivni_()) return ZMRAZENI_TEXT; // přepnutí na živé tabulky (Prepnuti.gs)
    if (typeof DOVOAPP_PROSTREDI !== 'undefined' && DOVOAPP_PROSTREDI === 'VÝVOJ') return VYVOJ_NOTICE;
    if (tabZapisZapnut_()) return '';
    return tabCteniZapnuto_() ? PILOT_NOTICE : DEMO_NOTICE;
  },
  auth: {
    requestCode: function (e) { return Auth.requestCode(e); },
    verifyCode: function (e, c) { return Auth.verifyCode(e, c); },
    login: function (e, p) { return Auth.login(e, p); },
    setPassword: function (t, p) { return Auth.setPassword(t, p); },
    hasPassword: function (e) { return Auth.hasPassword(e); },
    check: function (t) { return Auth.check(t); },
    revoke: function (t) { return Auth.revoke(t); }
  },
  feedback: function (u, msg) { return zpetnaVazbaOdeslat_(u, msg); }, // ZpetnaVazba.gs
  usage: function (u, email, action) { return vyuzitiZaznam_(u, email, action); }, // Vyuziti.gs
  /* Tlačítko „Obnovit z tabulek“: znovu načte SPRÁVCE a soubory směn dané stanice (bez stanice všech) a uloží do mezipaměti.
   * Nejvýš jednou za minutu na uživatele; souběžné obnovení se nespouští dvakrát. */
  refresh: function (email, station) {
    var c = CacheService.getScriptCache(), k = 'obn_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, String(email))).slice(0, 16);
    if (c.get(k)) throw new Error('Data jste obnovili před chvílí. Zkuste to znovu za minutu.');
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) throw new Error('Data se právě obnovují, zkuste to za chvíli.');
    try {
      var t0 = Date.now(), n = 0;
      if (!c.get('obn_cerstve')) { cachePut_(readSpravce_()); c.remove('tab_files'); }
      if (tabCteniZapnuto_()) {
        var files = tabSoubory_();
        Object.keys(files).filter(function (f) { return !station || f.split('|')[0] === station; }).forEach(function (f) {
          var recs = tabNactiSoubor_(f, files[f]); tabCachePut_(f, recs); n++;
        });
      }
      zadCacheClear_(); tabKurzyAktSmaz_();
      c.put(k, '1', 60); c.put('obn_cerstve', '1', 20);
      return { files: n, ms: Date.now() - t0 };
    } finally { lock.releaseLock(); }
  },
  /* Signál z DovoTab (Správa stanic při úpravě tabulky): soubor = ID tabulky. Ověřuje se klíčem SIGNAL_KLIC (vlastnost skriptu). */
  signal: function (args) {
    var klic = vlastnost_('SIGNAL_KLIC');
    if (!klic || String(args.klic || '') !== klic) throw new Error('Neplatný signál.');
    var id = String(args.soubor || '');
    if (id && id === spravceId_()) { cacheClear_(); CacheService.getScriptCache().remove('tab_files'); return { smazano: 'spravce' }; }
    var files = tabSoubory_(), key = Object.keys(files).filter(function (f) { return files[f] === id; })[0];
    if (key) { tabSmazCache_(key); return { smazano: key }; }
    return { smazano: '' };
  },
  courses: function (station, shift) { return tabCteniZapnuto_() ? tabKurzy_(station + '|' + shift) : []; }, // list KURZY v souboru směny (Tab.gs)
  coursesActive: function () { return tabCteniZapnuto_() ? tabKurzyAktivni_() : []; }, // kurzy všech směn (Tab.gs)
  courseAdd: function (p, od, dd, note, by, druh) { if (!tabZapisZapnut_()) throw new Error('Kurz lze z aplikace zapsat až po přepnutí na živé tabulky. Zatím ho zapište v tabulce směny na listu KURZY.'); return tabKurzZapis_(p, od, dd, note, by, druh); },
  courseCancel: function (key, row, id, by) { if (!tabZapisZapnut_()) throw new Error('Zápis do tabulek je vypnutý.'); return tabKurzZrus_(key, row, id, by); },
  saveNote: function (rec, text, by) { if (!tabZapisZapnut_()) throw new Error('Zápis do tabulek je vypnutý.'); return tabPoznamka_(rec, text, by); }, // poznámka buňky v ZÁPIS (Tab.gs)
  notify: function (udalosti, persons) { return upoOdesli_(udalosti, persons); }, // upozornění do telefonu (Upozorneni.gs)
  upoInfo: function (u, token) { return upoInfo_(u, token); },
  upoNastaveni: function (u, email, token) { return upoNastaveni_(u, email, token); },
  upoNastav: function (u, email, token, a) { return upoNastav_(u, email, token, a); },
  frozen: function () { return typeof zmrazeniAktivni_ === 'function' && zmrazeniAktivni_(); },
  requests: function () { return zadostiVse_(); }, // list ŽÁDOSTI v auditní tabulce (Zadosti.gs)
  request: function (id) { return zadostNajdi_(id); },
  sprava: function (op, a, kdo, token) { return sprava_(op, a, kdo, token); }, // Správa aplikace (Sprava.gs) // čerstvá žádost přímo z listu (pod zámkem)
  load: function () {
    var base = cacheGet_() || (function () { var d = readSpravce_(); cachePut_(d); return d; })();
    if (tabZapisZapnut_()) base.records = tabZaznamy_();
    else if (tabCteniZapnuto_()) base.records = tabZaznamy_().concat(testRecords_()); // provoz bez zápisu: živá data + zkušební zápisy
    else base.records = testRecords_();
    return base;
  },
  today: function (model) {
    var p = vlastnost_('DEMO_DNES');
    if (p) return p;
    var real = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), start = model.yearStart();
    return real < start ? start : real;
  },
  /**
   * Zápis pod zámkem skriptu: funkce fn ověří pravidla nad čerstvými daty a vrátí jednu změnu:
   * add / storno (zápis do tabulek DovoTab, v provozu bez zápisu zkušebně do vlastností skriptu),
   * req / reqPatch / reqDecide (žádosti na listu ŽÁDOSTI, Zadosti.gs),
   * nebo { ops: [změna, …] } – víc změn najednou (S3, viz transakceDavka_). Zámek se uvolní vždy v finally.
   */
  transact: function (fn) {
    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      var data = Server.load();
      var res = fn(data) || {};
      var ts = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss");
      if (res.ops) return transakceDavka_(res.ops, data, ts);
      return transakceKrok_(res, data, ts);
    } finally {
      lock.releaseLock();
    }
  }
};

/**
 * Víc změn v jedné transakci (pod jedním zámkem): schválení výměny = 2 zápisy + stav žádosti,
 * vyřízení žádosti o doplnění = zápis + stav žádosti.
 * 1) Nejdřív se ověří stav všech dotčených žádostí – když se mezitím změnil, nezapíše se nic.
 * 2) Změny se provedou v pořadí; když některá selže, zápisy add provedené v této dávce se stornují
 *    (do tabulek nezůstane polovina výměny) a chyba se vrátí uživateli.
 * Změna s volitelne: true se neověřuje předem a její chyba dávku nezastaví.
 * Vrací pole výsledků jednotlivých změn.
 */
function transakceDavka_(ops, data, ts) {
  ops = (ops || []).filter(function (o) { return o && Object.keys(o).length; });
  ops.forEach(function (o) {
    var id = o.reqPatch ? o.reqPatch.id : o.reqDecide ? o.reqDecide.id : '';
    if (!id || o.volitelne) return; // volitelná změna (např. zrušení souběžných výměn) dávku nezastaví
    var q = zadostNajdi_(id);
    if (!q) throw new Error('Žádost neexistuje.');
    var expect = o.reqPatch ? (o.reqPatch.expect || 'čeká') : 'čeká';
    if (q.status !== expect) throw new Error(o.reqDecide ? 'Žádost už je vyřízena.' : 'Žádost už byla mezitím změněna.');
  });
  var hotovo = [], out = [];
  try {
    ops.forEach(function (o) {
      if (o.volitelne) { try { out.push(transakceKrok_(o, data, ts)); } catch (ev) { out.push(null); } return; }
      var r = transakceKrok_(o, data, ts);
      if (o.add && r) hotovo.push({ rec: r, by: o.add.by });
      out.push(r);
    });
  } catch (e) {
    var nevraceno = [];
    hotovo.reverse().forEach(function (h) {
      try { transakceKrok_({ storno: h.rec.id, by: h.by, _rec: h.rec }, data, ts); } catch (e2) { nevraceno.push(h.rec.id + ': ' + e2.message); }
    });
    if (nevraceno.length) console.error('Transakce: nepodařilo se vrátit zápisy ' + nevraceno.join('; '));
    throw new Error((e.message || e) + (hotovo.length ? (nevraceno.length ? ' Část zápisů se nepodařilo vrátit, zkontrolujte tabulku.' : ' Nic se nezapsalo.') : ''));
  }
  return out;
}

/** Jedna změna z transakce (volá se pod zámkem). */
function transakceKrok_(res, data, ts) {
  if (res.req) {
    var q = res.req;
    q.id = 'R' + Utilities.getUuid().replace(/-/g, '').slice(0, 10); q.at = ts; q.status = 'čeká';
    return zadostUloz_(q);
  }
  if (res.reqPatch) {
    var po = zadostNajdi_(res.reqPatch.id);
    if (!po) throw new Error('Žádost neexistuje.');
    if (po.status !== (res.reqPatch.expect || 'čeká')) throw new Error('Žádost už byla mezitím změněna.');
    Object.keys(res.reqPatch.patch).forEach(function (k) { po[k] = res.reqPatch.patch[k]; });
    po.updatedAt = ts;
    return zadostUloz_(po);
  }
  if (res.reqDecide) {
    var ro = zadostNajdi_(res.reqDecide.id);
    if (!ro) throw new Error('Žádost neexistuje.');
    if (ro.status !== 'čeká') throw new Error('Žádost už je vyřízena.');
    ro.status = res.reqDecide.status; ro.decidedBy = res.reqDecide.by; ro.decidedAt = ts; ro.pid = res.reqDecide.pid || '';
    return zadostUloz_(ro);
  }

  var tab = tabZapisZapnut_();
  if (tab && res.add) {
    var saved = tabZapis_(res.add, new Logic.Model(data));
    SpreadsheetApp.flush(); tabSmazCache_(saved.id); // znovu se načte jen tento soubor
    saved.at = ts; saved.status = '';
    return saved;
  }
  if (tab && res.storno) {
    var rec = res._rec || data.records.filter(function (x) { return x.id === res.storno; })[0];
    tabStorno_(rec, res.by);
    SpreadsheetApp.flush(); tabSmazCache_(res.storno);
    return { id: res.storno };
  }
  var props = PropertiesService.getScriptProperties();
  if (res.add) { // provoz bez zápisu do tabulek: zkušební zápis
    var r = res.add;
    r.id = 'Z' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
    r.at = ts; r.status = ''; r.test = true;
    vlastnostNastav_('zap_' + r.id, JSON.stringify(r));
    return r;
  }
  if (res.storno) {
    if (String(res.storno).indexOf('T~') === 0) throw new Error('Záznam z tabulky DovoTab lze ve zkušebním provozu změnit jen přímo v tabulce.');
    var key = 'zap_' + res.storno, raw = props.getProperty(key);
    if (!raw) throw new Error('Záznam neexistuje.');
    var o = JSON.parse(raw); o.status = 'storno'; o.stornoBy = res.by; o.stornoAt = ts;
    vlastnostNastav_(key, JSON.stringify(o));
    return { id: res.storno };
  }
  return null;
}

function spravceId_() {
  return vlastnost_('SPRAVCE_ID') || SPRAVCE_ID_DEFAULT;
}
function spravceName_() {
  return Sheets.Spreadsheets.get(spravceId_(), { fields: 'properties/title' }).properties.title;
}

/** Načte celé listy SPRÁVCE přes Google Sheets API (služba „Sheets“). */
function sheetValues_(names) {
  var res = Sheets.Spreadsheets.Values.batchGet(spravceId_(), {
    ranges: names.map(function (n) { return "'" + n + "'"; }),
    valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER'
  });
  var out = {};
  (res.valueRanges || []).forEach(function (vr, i) { out[names[i]] = vr.values || []; });
  return out;
}

/** Datum ze sériového čísla tabulky (1899-12-30 = 0) na 'yyyy-MM-dd'. */
function serialDate_(v) {
  if (typeof v === 'number') return Utilities.formatDate(new Date(Math.round((v - 25569) * 864e5)), 'UTC', 'yyyy-MM-dd');
  return String(v == null ? '' : v).trim();
}
function cell_(v) { return typeof v === 'string' ? v.trim() : (v == null ? '' : v); }

/** Hodnoty listu s hlavičkou na řádku headRow (1 = první řádek) → pole objektů podle názvů sloupců. */
function table_(vals, headRow) {
  vals = vals.slice(headRow - 1);
  var head = (vals.shift() || []).map(function (h) { return String(h).trim(); });
  return vals.filter(function (r) { return r && String(r[0] == null ? '' : r[0]).trim() !== ''; }).map(function (r) {
    var o = {}; head.forEach(function (h, i) { if (h) o[h] = cell_(r[i]); }); return o;
  });
}
function col_(o, prefix) { // hodnota sloupce podle začátku názvu (názvy sloupců mají dlouhé popisky)
  for (var k in o) if (k.indexOf(prefix) === 0) return o[k];
  return '';
}

/**
 * List VZS PŘEVOD (převod VZS z minulého roku): sl. A jméno, B1:K1 data služeb, v řádcích zbývající hodiny.
 * Vrací { jméno: [{ date, hours }] }. Stejný rozsah jako tabulky: sloupce B–K, u opakovaného jména platí první řádek.
 */
function vzsPrevod_(vals) {
  var out = {}, head = (vals || [])[0] || [];
  (vals || []).slice(1).forEach(function (r) {
    var name = String(cell_((r || [])[0]));
    if (!name || out[name]) return;
    out[name] = [];
    for (var c = 1; c <= 10; c++) {
      var h = +r[c] || 0;
      if (typeof head[c] === 'number' && h > 0) out[name].push({ date: serialDate_(head[c]), hours: h });
    }
  });
  return out;
}

function readSpravce_() {
  var V = sheetValues_(['OSOBY', 'APLIKACE', 'KÓDY', 'SVÁTKY', 'NASTAVENÍ', 'VZS PŘEVOD']);
  var props = PropertiesService.getScriptProperties();
  var tick = function (v) { return v === true || v === '✔' || String(v).toLowerCase() === 'ano'; };

  // OSOBY: funkční obsazení a počáteční stavy, klíč = jméno
  var osoby = {};
  table_(V['OSOBY'], 1).forEach(function (r) { osoby[r['Jméno']] = r; });
  // Oprávnění k zápisu: sloupec „Oprávnění“ v OSOBY (Editor / Čtenář). Bez sloupce platí původní pravidlo podle role.
  var oprCol = ((V['OSOBY'] || [])[0] || []).some(function (h) { return String(cell_(h)) === 'Oprávnění'; });

  var vzsPrev = vzsPrevod_(V['VZS PŘEVOD']);

  // role
  var spravci = String(props.getProperty('SPRAVCI') || '').toLowerCase().split(/[,;\s]+/).filter(String);
  var navic = {};
  String(props.getProperty('EMAILY_NAVIC') || '').split(',').forEach(function (x) {
    var p = x.split(':'); if (p.length === 2) navic[p[0].trim()] = p[1].trim().toLowerCase();
  });
  function person(name, station, shift, emails) {
    var o = osoby[name] || {};
    var p = {
      id: name, name: name, rank: o['Hodnost'] || '',
      station: o['Stanice'] || station, shift: o['Směna'] || shift,
      email: emails[0] || '', emails: emails,
      vel: tick(o['Velitel']), zv: tick(o['Zástupce velitele']), str: tick(o['Strojník']), zs: tick(o['Zástupce strojníka']), lez: tick(o['Lezec']) || tick(o['Instruktor lezení']), inl: tick(o['Instruktor lezení']),
      fpd0: +col_(o, 'Počáteční FPD') || 0,
      dov0: (+col_(o, 'Dovolená už čerpána') || 0) - (+col_(o, 'Převod dovolené') || 0),
      vzsPrev: vzsPrev[name] || [],
      role: 'Příslušník'
    };
    var r = ROLE_PODLE_PRIJMENI[prijmeni_(name)];
    if (r) { p.role = r.role; if (r.station) p.station = r.station; }
    else if (p.vel) p.role = 'Velitel družstva';
    emails.forEach(function (e) { if (spravci.indexOf(e) >= 0) p.role = 'Správce'; });
    p.opr = oprCol ? (String(cell_(o['Oprávnění'])).toLowerCase() === 'editor' ? 'Editor' : 'Čtenář') : (p.role !== 'Příslušník' ? 'Editor' : 'Čtenář');
    p.canWrite = p.role === 'Správce' || p.opr === 'Editor';
    return p;
  }

  // APLIKACE: seznam lidí (hlavička na 2. řádku)
  var persons = table_(V['APLIKACE'], 2)
    .filter(function (r) { return String(r['Aktivní'] || 'ANO').toUpperCase() !== 'NE'; })
    .map(function (r) {
      var emails = String(r['E-mail'] || '').toLowerCase().split(/[,;\s]+/).filter(function (e) { return e.indexOf('@') > 0; });
      if (navic[prijmeni_(r['Jméno'])]) emails.push(navic[prijmeni_(r['Jméno'])]);
      return person(r['Jméno'], r['Stanice'], r['Směna'], emails);
    });

  // Lidé s rolí z OSOBY, kteří v APLIKACE nejsou (velitelé stanic na denní směně)
  var inApp = {}; persons.forEach(function (p) { inApp[p.name] = 1; });
  Object.keys(osoby).forEach(function (name) {
    if (inApp[name] || !ROLE_PODLE_PRIJMENI[prijmeni_(name)]) return;
    var e = navic[prijmeni_(name)];
    persons.push(person(name, osoby[name]['Stanice'], osoby[name]['Směna'], e ? [e] : []));
  });

  // Správce, který není v seznamu lidí (např. provozní účet, pod kterým skript běží)
  var known = {}; persons.forEach(function (p) { p.emails.forEach(function (e) { known[e] = 1; }); });
  spravci.filter(function (e) { return !known[e]; }).forEach(function (e, i) {
    persons.push({ id: '__spravce' + i, name: 'Správce aplikace', rank: '', station: 'Chrudim', shift: '', email: e, emails: [e], role: 'Správce', opr: 'Editor', canWrite: true, vel: false, zv: false, str: false, zs: false, lez: false, fpd0: 0, dov0: 0 });
  });

  // KÓDY + kód pro doplnění (v tabulkách se doplnění zapisuje jménem, ne kódem)
  var codes = table_(V['KÓDY'], 1).map(function (r) {
    return { code: String(r['Kód']), desc: r['Popis'], type: r['Typ'], fpd: +col_(r, 'FPD') || 0, dov: +col_(r, 'Čerpá dovolenou') || 0, abs: +col_(r, 'Nepřítomen na směně (1/0)') || 0 };
  });
  codes.push({ code: 'DOPL', desc: 'Doplnění jiné směny', type: 'Doplnění', fpd: 0, dov: 0 });

  var holidays = V['SVÁTKY'].slice(1)
    .filter(function (r) { return r && typeof r[0] === 'number'; })
    .map(function (r) { return { date: serialDate_(r[0]), name: String(r[1] || '') }; });

  return { settings: readSettings_(V['NASTAVENÍ']), codes: codes, holidays: holidays, persons: persons, records: [] };
}

function readSettings_(vals) {
  var s = { minima: {}, stations: [] }, state = 0; // 0 před minimy, 1 v tabulce minim, 2 po ní
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i] || [], k = String(r[0] == null ? '' : r[0]).trim(), v = cell_(r[1]);
    if (state === 1) {
      if (!k) { state = 2; continue; }
      s.minima[k] = { min: +r[1] || 0, vel: +r[2] || 0, str: +r[3] || 0, lez: +r[4] || 0, max: +r[5] || 0 };
      s.stations.push(k); continue;
    }
    if (!k) continue;
    if (k === 'Stanice' && state === 0) { state = 1; continue; }
    if (k === 'Rok') s.year = +v;
    else if (k.indexOf('Kotva cyklu – datum') === 0) s.anchorDate = serialDate_(r[1]);
    else if (k.indexOf('Kotva cyklu – směna') === 0) s.anchorShift = String(v);
    else if (k.indexOf('Nárok dovolené') === 0) s.leave = +v;
    else if (k.indexOf('Hodiny směny') === 0) s.shiftHours = +v;
    else if (k.indexOf('Hodiny denního') === 0) s.dayHours = +v;
  }
  return s;
}

/** Zkušební zápisy z aplikace (jen ve vlastnostech skriptu). */
function testRecords_() {
  var all = vlastnosti_(), out = [];
  Object.keys(all).forEach(function (k) { if (k.indexOf('zap_') === 0) { try { out.push(JSON.parse(all[k])); } catch (e) { } } });
  return out.sort(function (a, b) { return a.at < b.at ? -1 : 1; });
}

/** Spustit ručně v editoru po úpravě APLIKACE/OSOBY, pokud nechcete čekat na časovač (max. 15 minut). */
function obnovitData() { cacheClear_(); Logger.log('Mezipaměť vymazána, data ze SPRÁVCE se načtou znovu.'); }

/* Mezipaměť dat ze SPRÁVCE (dělená na části kvůli limitu 100 kB na hodnotu). */
function cachePut_(d) {
  var json = JSON.stringify(d), size = 40000, parts = {}, n = Math.ceil(json.length / size);
  for (var i = 0; i < n; i++) parts['dt_' + i] = json.substr(i * size, size);
  parts.dt_n = String(n);
  try { CacheService.getScriptCache().putAll(parts, CACHE_TTL); } catch (e) { }
}
function cacheGet_() {
  var c = CacheService.getScriptCache(), n = +(c.get('dt_n') || 0);
  if (!n) return null;
  var keys = []; for (var i = 0; i < n; i++) keys.push('dt_' + i);
  var got = c.getAll(keys), json = '';
  for (var j = 0; j < n; j++) { if (got['dt_' + j] == null) return null; json += got['dt_' + j]; }
  return JSON.parse(json);
}
function cacheClear_() { CacheService.getScriptCache().remove('dt_n'); }

/**
 * Zahřátí mezipaměti – spouští časovač (Spouštěče → zahrejMezipamet, každých 15 minut).
 * Načte SPRÁVCE i soubory směn předem a rovnou je uloží, takže uživatel skoro nikdy nečeká
 * na čtení 10 tabulek (studený start, v provozu cca 20–40 s). Do tabulek nic nezapisuje.
 * Šetří limit běhu: čte jen soubory, které se od minulého běhu změnily (čas změny z Disku);
 * nezměněným jen prodlouží platnost mezipaměti. Jednou za hodinu (a při ručním spuštění) načte vše.
 * V noci (22–5 h) se přeskakuje kvůli dennímu limitu běhu časovačů (90 min).
 */
function zahrejMezipamet(e) {
  var h = +Utilities.formatDate(new Date(), TZ, 'H');
  if (e && (h >= 22 || h < 5)) return; // jen při spuštění časovačem; ručně běží vždy
  if (e && typeof casovacVypnut_ === 'function' && casovacVypnut_()) return; // VÝVOJ po přepnutí na živé tabulky (Prepnuti.gs)
  if (e && typeof upoDennePokudJeCas_ === 'function') upoDennePokudJeCas_(); // připomínky na zítra (Upozorneni.gs), jednou denně po 17:00
  if (e && behVycerpano_()) { behZapis_(0, true); return; } // denní rozpočet běhu vyčerpán – data se načtou až na požádání uživatele
  var t0 = Date.now();
  try { zahrejMezipametBeh_(e, t0); } finally { if (e) behZapis_(Date.now() - t0, false); }
}
function zahrejMezipametBeh_(e, t0) {
  var c = CacheService.getScriptCache();
  var plne = !e || !c.get('zahr_plne'); // ručně vždy celé; časovačem celé jednou za hodinu (pojistka pro změny vzorců, které čas změny souboru neposunou)
  var files = tabCteniZapnuto_() ? tabSoubory_() : {};
  var spId = spravceId_(), ids = [spId].concat(Object.keys(files).map(function (k) { return files[k]; }));
  var mt = plne ? null : zahrCasyZmen_(ids);
  if (!mt) { plne = true; mt = zahrCasyZmen_(ids) || {}; } // čas změny nezjištěn → načíst vše
  var stare = {}; try { stare = JSON.parse(c.get('zahr_mt') || '{}'); } catch (x) { }
  var zmena = function (id) { return plne || !mt[id] || mt[id] !== stare[id]; };
  var keys = Object.keys(files).sort(), cist = [], spr = zmena(spId) || !c.get('dt_n');

  // Nezměněné soubory: jen prodloužit platnost mezipaměti (bez čtení tabulek). Pod zámkem,
  // aby souběžný zápis z aplikace (maže mezipaměť souboru pod stejným zámkem) nebyl přepsán starými daty.
  var lock = LockService.getScriptLock();
  if (lock.tryLock(10000)) {
    try {
      if (!spr) { var d = cacheGet_(); if (d) cachePut_(d); else spr = true; }
      var hit = keys.length ? tabCacheGetVse_(keys) : {};
      keys.forEach(function (k) { if (zmena(files[k]) || !hit[k]) cist.push(k); else tabCachePut_(k, hit[k]); });
    } finally { lock.releaseLock(); }
  } else { spr = true; cist = keys; }

  var n = 0;
  if (spr) { cachePut_(readSpravce_()); c.remove('tab_files'); }
  cist.forEach(function (k) { var recs = tabNactiSoubor_(k, files[k]); tabCachePut_(k, recs); n += recs.length; });
  c.put('zahr_mt', JSON.stringify(mt), 21600);
  if (plne && e) c.put('zahr_plne', '1', 3300);
  Logger.log('Mezipaměť zahřáta (' + (plne ? 'celá' : 'jen změny') + '): SPRÁVCE ' + (spr ? 'načten' : 'beze změny') + ', směn načteno '
    + cist.length + '/' + keys.length + ' (' + n + ' zápisů), ' + (Date.now() - t0) + ' ms');
  if (e && typeof vyuzitiReportPokudJeCas_ === 'function') vyuzitiReportPokudJeCas_(); // report využití každé 3 dny (Vyuziti.gs)
  if (e && typeof uklidTokenuPokudJeCas_ === 'function') uklidTokenuPokudJeCas_(); // úklid přihlášení jednou denně (Auth.gs)
  if (e && typeof kontrolaShodyPokudJeCas_ === 'function') kontrolaShodyPokudJeCas_(); // kontrola shody tabulky × aplikace jednou denně (Shoda.gs)
}

/**
 * Časy poslední změny souborů z Disku Google (pokročilá služba Drive v3, jen metadata – oprávnění drive.metadata.readonly).
 * Vrací { id: 'čas' } nebo null, když se nepodaří (pak se zahřívá celé jako dřív).
 */
function zahrCasyZmen_(ids) {
  try {
    var out = {};
    ids.forEach(function (id) { out[id] = Drive.Files.get(id, { fields: 'modifiedTime', supportsAllDrives: true }).modifiedTime || ''; });
    return out;
  } catch (x) { console.warn('Časy změn souborů nezjištěny: ' + x.message); return null; }
}

/**
 * Hlídání denního limitu běhu časovačů (DovoTab C4). Účet stanice má pro všechny spouštěče dohromady
 * limit ~90 min/den – sdílí ho DovoApp VÝVOJ, DovoApp PROVOZ i Správa stanic (DovoTab).
 * Každý server si proto vede vlastní součet běhu časovače zahrejMezipamet (vlastnost BEH_CASOVACE, 14 dní)
 * a po vyčerpání rozpočtu BEH_LIMIT_MIN až do půlnoci zahřívání vynechává. Aplikace funguje dál,
 * jen první načtení po vypršení mezipaměti trvá déle (běh webové aplikace se do limitu spouštěčů nepočítá).
 * Přehled posílá report využití (Vyuziti.gs); ručně: behStav().
 */
var BEH_LIMIT_MIN = 30;
function behLimitMin_() { return typeof BEH_LIMIT_MIN_CONFIG !== 'undefined' ? +BEH_LIMIT_MIN_CONFIG : BEH_LIMIT_MIN; }
function behNacti_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('BEH_CASOVACE') || '{}'); } catch (e) { return {}; }
}
function behDen_(d) { return Utilities.formatDate(d || new Date(), TZ, 'yyyy-MM-dd'); }
function behVycerpano_() { var x = behNacti_()[behDen_()]; return !!x && x.ms >= behLimitMin_() * 60000; }
function behZapis_(ms, vynechano) {
  try {
    var s = behNacti_(), d = behDen_(), x = s[d] || (s[d] = { ms: 0, n: 0, vynech: 0 });
    if (vynechano) x.vynech++; else { x.ms += ms; x.n++; }
    Object.keys(s).sort().reverse().slice(14).forEach(function (k) { delete s[k]; });
    PropertiesService.getScriptProperties().setProperty('BEH_CASOVACE', JSON.stringify(s));
  } catch (err) { console.warn('Běh časovače se nepodařilo zaznamenat: ' + err.message); }
}
/** Dny od data `od` (včetně): [{den, min, n, vynech}] – pro report využití. */
function behPrehled_(od) {
  var s = behNacti_(), from = behDen_(od || new Date(Date.now() - 7 * 86400000));
  return Object.keys(s).sort().filter(function (k) { return k >= from; })
    .map(function (k) { return { den: k, min: Math.round(s[k].ms / 6000) / 10, n: s[k].n, vynech: s[k].vynech }; });
}
/** Ruční spuštění v editoru: vypíše běh časovače za posledních 14 dní. */
function behStav() {
  Logger.log('Rozpočet ' + behLimitMin_() + ' min/den (limit účtu ~90 min/den pro všechny spouštěče)');
  behPrehled_(new Date(Date.now() - 14 * 86400000)).forEach(function (x) { Logger.log(x.den + ': ' + x.min + ' min, ' + x.n + ' běhů, vynecháno ' + x.vynech); });
}
