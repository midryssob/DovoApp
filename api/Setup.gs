/**
 * Jednorázové nastavení dema. Spusťte v editoru funkci setup() a potvrďte oprávnění.
 * Nic nevytváří ani nezapisuje do tabulek: jen nastaví vlastnosti skriptu a ověří čtení ze SPRÁVCE.
 */
function setup() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SALT')) props.setProperty('SALT', Utilities.getUuid() + Utilities.getUuid());
  if (!props.getProperty('SPRAVCE_ID')) props.setProperty('SPRAVCE_ID', SPRAVCE_ID_DEFAULT);
  var me = Session.getEffectiveUser().getEmail().toLowerCase();
  var spravci = String(props.getProperty('SPRAVCI') || '').toLowerCase
  ().split(/[,;\s]+/).filter(String);
  if (spravci.indexOf(me) < 0) { spravci.push(me); props.setProperty('SPRAVCI', spravci.join(',')); }
  cacheClear_();

  var d = readSpravce_();
  var lidi = d.persons.filter(function (p) { return p.id.indexOf('__spravce') !== 0; });
  var sEmailem = lidi.filter(function (p) { return p.emails.length; });
  var bezObsazeni = lidi.filter(function (p) { return !p.rank; });
  Logger.log('Čtení ze SPRÁVCE v pořádku: ' + spravceName_());
  Logger.log('Lidé (APLIKACE + velitelé z OSOBY): ' + lidi.length + ', z toho s e-mailem (mohou se přihlásit): ' + sEmailem.length);
  Object.keys(ROLE_PODLE_PRIJMENI).forEach(function (sn) {
    var r = ROLE_PODLE_PRIJMENI[sn], found = lidi.filter(function (p) { return prijmeni_(p.name) === sn; });
    Logger.log('Role ' + r.role + (r.station ? ' ' + r.station : '') + ' – ' + sn + ': ' +
      (found.length ? found.map(function (p) { return p.name + (p.emails.length ? ' (e-mail OK)' : ' (BEZ E-MAILU – nepřihlásí se)'); }).join(', ') : 'NENALEZEN v APLIKACE ani OSOBY'));
  });
  if (bezObsazeni.length) Logger.log('Bez záznamu v OSOBY: ' + bezObsazeni.map(function (p) { return p.name; }).join(', '));
  Logger.log('Rok ' + d.settings.year + ', stanice: ' + d.settings.stations.join(', ') + ', kódů: ' + d.codes.length + ', svátků: ' + d.holidays.length);
  Logger.log('Správci aplikace: ' + spravci.join(', '));
  Logger.log('Prostředí: ' + DOVOAPP_PROSTREDI + ', zápis do tabulek: ' + (tabZapisZapnut_() ? 'ANO' : 'ne (zkušební zápisy jen v aplikaci)'));
  if (tabCteniZapnuto_()) { tabSmazCache_(); Logger.log('Zápisy načtené ze souborů směn: ' + tabZaznamy_().length); }
}

/*
 * Mazání zkušebních záznamů – jedna funkce, rozsah se volí proměnnou SMAZAT_ROZSAH (spustit ručně v editoru):
 *   'test'     = zkušební zápisy (zap_) a žádosti s poznámkou začínající TEST (výchozí, bezpečné)
 *   'zkusebni' = všechny zkušební zápisy z provozu bez zápisu do tabulek (zap_)
 *   'vse'      = všechny zkušební zápisy a VŠECHNY žádosti a výměny; navíc musí být SMAZAT_POTVRZENI = 'SMAZAT VŠE'
 * Zápisy v tabulkách DovoTab se nikdy nemažou.
 */
var SMAZAT_ROZSAH = 'test';
var SMAZAT_POTVRZENI = '';

function smazatZaznamy() { return smazatZaznamy_(SMAZAT_ROZSAH, SMAZAT_POTVRZENI); }

function smazatZaznamy_(rozsah, potvrzeni) {
  if (['test', 'zkusebni', 'vse'].indexOf(rozsah) < 0) throw new Error('Neznámý rozsah: ' + rozsah);
  if (rozsah === 'vse' && potvrzeni !== 'SMAZAT VŠE') throw new Error("Rozsah 'vse' smaže všechny žádosti – nastavte SMAZAT_POTVRZENI = 'SMAZAT VŠE'.");
  var jeTest = function (o) { return !!o && String(o.note || '').indexOf('TEST') === 0; };
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var props = PropertiesService.getScriptProperties(), all = props.getProperties(), zap = 0, zad = 0;
    Object.keys(all).forEach(function (k) {
      if (k.indexOf('zap_') !== 0 && k.indexOf('req_') !== 0) return;
      var o = null; try { o = JSON.parse(all[k]); } catch (e) { }
      var smaz = rozsah === 'vse' || (rozsah === 'zkusebni' && k.indexOf('zap_') === 0) || (rozsah === 'test' && jeTest(o));
      if (smaz) { props.deleteProperty(k); if (k.indexOf('zap_') === 0) zap++; else zad++; }
    });
    if (rozsah !== 'zkusebni') zad += zadostiSmaz_(rozsah === 'vse' ? function () { return true; } : jeTest);
    cacheClear_();
    Logger.log('Rozsah ' + rozsah + ': smazáno zkušebních zápisů ' + zap + ', žádostí ' + zad + '.');
    return zap + zad;
  } finally {
    lock.releaseLock();
  }
}

/** Přidá správce aplikace (e-mail). Spusťte po úpravě e-mailu v kódu níže. */
function pridatSpravce() {
  var email = 'doplnte@example.com'; // ← přepište
  var props = PropertiesService.getScriptProperties();
  var list = String(props.getProperty('SPRAVCI') || '').split(',').filter(String);
  if (list.indexOf(email.toLowerCase()) < 0) list.push(email.toLowerCase());
  props.setProperty('SPRAVCI', list.join(','));
  cacheClear_();
  Logger.log('Správci: ' + list.join(', '));
}

/** E-maily pro lidi s rolí, kteří nejsou v listu APLIKACE (Příjmení:email, oddělené čárkou). Spusťte po úpravě textu níže. */
function nastavitEmailyNavic() {
  var text = 'Prijmeni1:doplnte@example.com, Prijmeni2:doplnte@example.com'; // ← přepište
  PropertiesService.getScriptProperties().setProperty('EMAILY_NAVIC', text);
  cacheClear_();
  Logger.log('E-maily navíc: ' + text);
}

/** Nastaví pevný „dnešek“ pro demo (prázdné = skutečné datum, před začátkem roku 1. 1.). */
function nastavitDnesek() {
  var den = '2027-03-15'; // ← přepište, nebo nechte '' pro skutečné datum
  var props = PropertiesService.getScriptProperties();
  if (den) props.setProperty('DEMO_DNES', den); else props.deleteProperty('DEMO_DNES');
  Logger.log('Dnešek v demu: ' + (den || 'skutečné datum'));
}


/* ===== Zátěžový test: projde kombinace uživatel × akce × dny × stanice × směny =====
   Spusťte v editoru funkci zatezovaciTest. Výsledek je v Protokolu spuštění (Zobrazit → Protokol).
   Zkušební zápisy a žádosti vzniklé během testu po doběhu smaže. Běh je omezen na 5 minut. */
var ZATEZ_RUN_WRITES = true;
var ZATEZ_SMENY = ['C'];

function zatezovaciTest() {
  var t0 = Date.now(), MAX_MS = 5 * 60 * 1000;
  var props = PropertiesService.getScriptProperties();
  var before = Object.keys(props.getProperties());
  var zadPred = {}; zadostiVse_().forEach(function (q) { zadPred[q.id] = 1; });
  var data = Server.load(), model = new Logic.Model(data);
  var today = Server.today(model);
  var dates = [0, 1, 2, 3, 5, 8, 13, 21, 34].map(function (n) { return Logic.addDays(today, n); });
  var stations = [];
  data.persons.forEach(function (p) { if (p.station && stations.indexOf(p.station) < 0) stations.push(p.station); });
  var shifts = ['A', 'B', 'C'];
  var WRITE = { reqFill: 1, swapCreate: 1, swapTake: 1, swapCancel: 1, swapDecide: 1, write: 1, storno: 1 };
  var codes = data.codes.map(function (c) { return c.code; }).slice(0, 12).concat(['DOPL']);
  var stats = { calls: 0, ok: 0, chyba: 0, chyby_kodu: 0 }, perAkce = {}, chyby = [];
  var users = data.persons.filter(function (p) { return p.role && ZATEZ_SMENY.indexOf(p.shift) >= 0; });
  var stop = false;

  users.forEach(function (u) {
    if (stop) return;
    var ctx = { user: u, model: model, today: today, backend: Server };
    var peers = data.persons.filter(function (p) { return p.station === u.station; }).slice(0, 4);
    Object.keys(Api.getActions()).forEach(function (name) {
      if (stop) return;
      if (Date.now() - t0 > MAX_MS) { stop = true; return; }
      if (WRITE[name] && !ZATEZ_RUN_WRITES) return;
      perAkce[name] = perAkce[name] || { ok: 0, chyba: 0, chyby_kodu: 0 };
      zkouskyArgs_(name, u, dates, stations, shifts, codes, peers, data).forEach(function (args) {
        stats.calls++;
        try {
          Api.getActions()[name](ctx, args);
          stats.ok++; perAkce[name].ok++;
        } catch (e) {
          var msg = String((e && e.message) || e);
          var bug = !!e && (e.name === 'TypeError' || e.name === 'ReferenceError');
          if (bug) { stats.chyby_kodu++; perAkce[name].chyby_kodu++; chyby.push(name + ' | ' + u.name + ' | ' + JSON.stringify(args) + ' | ' + msg); }
          else { stats.chyba++; perAkce[name].chyba++; }
        }
      });
    });
  });

  var smazano = 0;
  Object.keys(props.getProperties()).forEach(function (k) {
    if (before.indexOf(k) < 0 && (k.indexOf('zap_') === 0 || k.indexOf('req_') === 0)) { props.deleteProperty(k); smazano++; }
  });
  var lockZ = LockService.getScriptLock(); lockZ.waitLock(30000);
  try { smazano += zadostiSmaz_(function (q) { return !zadPred[q.id]; }); } finally { lockZ.releaseLock(); }

  var vysledek = {
    doba_s: Math.round((Date.now() - t0) / 1000), prerusen_casovym_limitem: stop,
    uzivatelu: users.length, volani: stats.calls, ok: stats.ok,
    ocekavane_chyby_pravidel: stats.chyba, chyby_kodu: stats.chyby_kodu,
    smazano_zkusebnich_zaznamu: smazano, podle_akce: perAkce, seznam_chyb_kodu: chyby.slice(0, 60)
  };
  Logger.log(JSON.stringify(vysledek, null, 2));
  return vysledek;
}

function zkouskyArgs_(name, u, dates, stations, shifts, codes, peers, data) {
  var out = [], d0 = dates[0], ym = d0.slice(0, 7);
  var vym = (Server.requests ? Server.requests() : []).filter(function (q) { return q.kind === 'vymena'; });
  var ids = vym.map(function (q) { return q.id; }).concat(['NEEXISTUJE']);
  var recIds = data.records.slice(0, 20).map(function (r) { return r.id; }).concat(['NEEXISTUJE']);
  switch (name) {
    case 'me': case 'leave': case 'commander': case 'people': case 'extraCodes': case 'leaveMonth':
      return [{ ym: ym }];
    case 'day':
      dates.forEach(function (d) { out.push({ date: d }); }); return out;
    case 'month':
      stations.forEach(function (st) { shifts.forEach(function (sh) { out.push({ ym: ym, station: st, shift: sh }); }); }); return out;
    case 'leaveSuggest':
      dates.forEach(function (d) { out.push({ date: d, ym: d.slice(0, 7) }); }); return out;
    case 'freeCrews': case 'candidates':
      dates.forEach(function (d) { stations.forEach(function (st) { out.push({ date: d, station: st }); }); }); return out;
    case 'reqFill':
      dates.forEach(function (d) { stations.forEach(function (st) { shifts.forEach(function (sh) {
        out.push({ station: u.station, shift: u.shift, forStation: st, forShift: sh, date: d, note: 'test' });
      }); }); }); return out;
    case 'swapCreate':
      dates.forEach(function (d) { stations.forEach(function (st) { shifts.forEach(function (sh) {
        out.push({ date: d, station: st, shift: sh, note: 'test' });
      }); }); }); return out;
    case 'swapTake': case 'swapCancel':
      ids.forEach(function (id) { out.push({ id: id }); }); return out;
    case 'swapDecide':
      ids.forEach(function (id) { out.push({ id: id, decision: 'approve' }); out.push({ id: id, decision: 'reject' }); }); return out;
    case 'write':
      peers.forEach(function (p) { dates.forEach(function (d) { codes.forEach(function (c) {
        out.push({ pid: p.id, date: d, code: c, hours: 0, target: c === 'DOPL' ? u.station : '' });
      }); }); }); return out;
    case 'codes':
      peers.forEach(function (p) { dates.forEach(function (d) { out.push({ pid: p.id, date: d }); }); }); return out;
    case 'storno':
      recIds.forEach(function (id) { out.push({ id: id }); }); return out;
    default:
      return [{}];
  }
}


/* DOVOLENÁ D n: v jedné směně a dni smí být každé D jen jednou a popořadě (D 1, D 2 …).
 * Spusťte v editoru opravitDuplicityD. Existující zápisy, které pravidlo porušují, se v každé směně a dni
 * přečíslují podle pořadí zápisu na D 1, D 2, …; co se do počtu kódů D nevejde, se stornuje.
 * Výsledek je v protokolu. Tabulky se nemění (zápisy dema jsou jen ve vlastnostech skriptu). */
function opravitDuplicityD() {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var data = Server.load(), m = new Logic.Model(data), props = PropertiesService.getScriptProperties();
    var maxK = 0; while (m.codes['D ' + (maxK + 1)]) maxK++;
    var groups = {};
    testRecords_().forEach(function (r) {
      if (r.status === 'storno' || !/^D \d+$/.test(String(r.code))) return;
      var p = m.persons[r.pid]; if (!p) return;
      var key = r.date + '|' + p.station + '|' + m.shiftOn(r.date);
      (groups[key] = groups[key] || []).push(r);
    });
    var zmen = 0, stor = 0, log = [];
    Object.keys(groups).sort().forEach(function (key) {
      var list = groups[key].sort(function (a, b) {
        var ka = +a.code.slice(2), kb = +b.code.slice(2);
        return ka !== kb ? ka - kb : (a.at < b.at ? -1 : 1);
      });
      list.forEach(function (r, i) {
        var want = i < maxK ? 'D ' + (i + 1) : '';
        if (want === r.code) return;
        var name = (m.persons[r.pid] || {}).name || r.pid;
        if (want) { log.push(key + ': ' + name + ' ' + r.code + ' → ' + want); r.code = want; zmen++; }
        else { log.push(key + ': ' + name + ' ' + r.code + ' → storno (víc než ' + maxK + ' D)'); r.status = 'storno'; r.stornoBy = 'opravitDuplicityD'; stor++; }
        props.setProperty('zap_' + r.id, JSON.stringify(r));
      });
    });
    cacheClear_();
    Logger.log('Přečíslováno: ' + zmen + ', stornováno: ' + stor + (log.length ? '\n' + log.join('\n') : ''));
    return { zmen: zmen, stor: stor, log: log };
  } finally { lock.releaseLock(); }
}


/**
 * Spustit ručně v editoru (jednou na serveru): vytvoří klíč pro signál z DovoTab (rychlé propsání změn z tabulek, P1)
 * a vypíše ho do protokolu. Klíč a adresu serveru pak vložit do skriptu Správa stanic (docs/signal-dovotab.md).
 * Opakované spuštění klíč nemění; nový klíč: smazat vlastnost SIGNAL_KLIC a spustit znovu.
 */
function nastavitSignal() {
  var props = PropertiesService.getScriptProperties(), k = props.getProperty('SIGNAL_KLIC');
  if (!k) { k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); props.setProperty('SIGNAL_KLIC', k); }
  Logger.log('SIGNAL_KLIC = ' + k);
}
