/**
 * DovoApp – správa aplikace z rozhraní (S5).
 *
 * Dřív se tyto úkony dělaly v editoru Apps Script úpravou kódu a „Spustit“ (pridatSpravce, nastavitEmailyNavic,
 * nastavitDnesek, smazatHeslo, odhlasitVsechny, smazatZaznamy). Kód se ale nasazuje z GitHubu a úpravy v editoru
 * se přepíšou, proto jsou teď v aplikaci: účet → Správa aplikace (jen role Správce).
 * V editoru zůstává jen jednorázové nastavení serveru (setup, nastavitSignal, prevestZadostiNaList) a testy.
 *
 * Každý úkon se zapíše do protokolu Spuštění (kdo, co).
 */
var SPRAVA_EMAIL_RE = /^[^@\s,;:]+@[^@\s,;:]+\.[^@\s,;:]+$/;

function spravaProstredi_() {
  return typeof DOVOAPP_PROSTREDI !== 'undefined' && DOVOAPP_PROSTREDI ? DOVOAPP_PROSTREDI : 'VÝVOJ';
}
function spravaSeznamSpravcu_() {
  return String(vlastnost_('SPRAVCI') || '').toLowerCase().split(/[,;\s]+/).filter(String);
}

/**
 * Úkon správy. op: stav | upozorneni | spravce | emailyNavic | dnesek | odhlasitVsechny | smazatHeslo | smazatZaznamy.
 * kdo = e-mail správce, token = jeho přihlášení (při odhlášení všech zůstane přihlášen).
 */
function sprava_(op, a, kdo, token) {
  a = a || {};
  var log = function (co) { console.info('Správa aplikace: ' + kdo + ' – ' + co); };
  if (op === 'stav') {
    var vse = vlastnosti_(), zap = 0, prihlaseni = 0;
    Object.keys(vse).forEach(function (k) { if (k.indexOf('zap_') === 0) zap++; if (k.indexOf('tok_') === 0) prihlaseni++; });
    var zad = zadostiVse_(), kvota = '';
    try { kvota = MailApp.getRemainingDailyQuota(); } catch (e) { }
    return {
      prostredi: spravaProstredi_(), verze: DOVOAPP_VERZE, zapisDoTabulek: tabZapisZapnut_(),
      spravci: spravaSeznamSpravcu_(), emailyNavic: vlastnost_('EMAILY_NAVIC') || '', dnes: vlastnost_('DEMO_DNES') || '',
      zkusebniZapisy: zap, zadosti: zad.length, zadostiTest: zad.filter(function (q) { return String(q.note || '').indexOf('TEST') === 0; }).length,
      prihlaseni: prihlaseni, shoda: (function () { var o = typeof shodaPosledni_ === 'function' ? shodaPosledni_() : null; return o ? { cas: o.cas, osob: o.osob, rozdilu: o.rozdilu, chyby: o.chyby.length, prvni: o.rozdily.slice(0, 5) } : null; })(), vlastnostiKB: Math.round(vlastnostiVelikost_(vse) / 1024), vlastnostiLimitKB: Math.round(VLASTNOSTI_LIMIT_B / 1024), signal: !!vlastnost_('SIGNAL_KLIC'), kvotaEmailu: kvota,
      upozorneni: typeof upoSprava_ === 'function' ? upoSprava_() : null
    };
  }
  if (op === 'upozorneni') {
    var up = upoSprava_({ stav: a.stav, vzs: a.vzs });
    log('upozornění: ' + up.stav + ', VZS ' + (up.vzs ? 'ano' : 'ne'));
    return up;
  }
  if (op === 'spravce') {
    var email = String(a.email || '').trim().toLowerCase(), list = spravaSeznamSpravcu_();
    if (!SPRAVA_EMAIL_RE.test(email)) throw new Error('Zadejte platný e-mail.');
    if (a.odebrat) {
      if (email === kdo) throw new Error('Sami sebe odebrat nemůžete.');
      if (list.indexOf(email) < 0) throw new Error('Tento e-mail mezi správci není.');
      list = list.filter(function (e) { return e !== email; });
    } else {
      if (list.indexOf(email) >= 0) throw new Error('Tento e-mail už je správce.');
      list.push(email);
    }
    vlastnostNastav_('SPRAVCI', list.join(','));
    cacheClear_();
    log((a.odebrat ? 'odebrán správce ' : 'přidán správce ') + email);
    return { spravci: list };
  }
  if (op === 'emailyNavic') {
    var text = String(a.text || '').trim();
    var spatne = text ? text.split(',').map(function (x) { return x.trim(); }).filter(function (x) {
      var i = x.indexOf(':'); return i < 1 || !SPRAVA_EMAIL_RE.test(x.slice(i + 1).trim());
    }) : [];
    if (spatne.length) throw new Error('Zápis musí být ve tvaru Příjmení:email, oddělené čárkou. Chybně: ' + spatne.join('; '));
    if (text) vlastnostNastav_('EMAILY_NAVIC', text); else vlastnostSmaz_('EMAILY_NAVIC');
    cacheClear_();
    log('e-maily navíc: ' + (text ? text.split(',').length + ' položek' : 'smazány'));
    return { emailyNavic: text };
  }
  if (op === 'dnesek') {
    var den = String(a.den || '').trim();
    if (den && spravaProstredi_() === 'PROVOZ') throw new Error('Pevný dnešek lze nastavit jen na serveru VÝVOJ.');
    if (den && !/^\d{4}-\d{2}-\d{2}$/.test(den)) throw new Error('Datum ve tvaru RRRR-MM-DD.');
    if (den) vlastnostNastav_('DEMO_DNES', den); else vlastnostSmaz_('DEMO_DNES');
    log('dnešek: ' + (den || 'skutečné datum'));
    return { dnes: den };
  }
  if (op === 'odhlasitVsechny') {
    var ponechat = token ? 'tok_' + authHash_(token) : '', n = 0, all = vlastnosti_();
    Object.keys(all).forEach(function (k) { if (k.indexOf('tok_') === 0 && k !== ponechat) { vlastnostSmaz_(k); n++; } });
    log('odhlášena všechna zařízení (' + n + ')');
    return { odhlaseno: n };
  }
  if (op === 'smazatHeslo') {
    var em = authNorm_(a.email);
    if (!SPRAVA_EMAIL_RE.test(em)) throw new Error('Zadejte platný e-mail.');
    var mel = !!vlastnost_('pwd_' + authHash_(em));
    vlastnostSmaz_('pwd_' + authHash_(em));
    authRevokeEmail_(em, em === kdo ? token : null);
    log('smazáno heslo a odhlášena zařízení: ' + em);
    return { mel: mel };
  }
  if (op === 'osoba') {
    // Jak server vidí osobu: role, oprávnění, funkce a zda vidí kartu Velitel (pro dohledání „proč nevidím…“).
    var hledat = String(a.hledat || '').trim().toLowerCase();
    if (hledat.length < 3) throw new Error('Zadejte aspoň 3 znaky jména nebo e-mailu.');
    var VELITELE = ['Správce', 'Velitel stanice', 'Velitel čety', 'Velitel družstva'];
    var nalez = Server.load().persons.filter(function (p) {
      return String(p.name).toLowerCase().indexOf(hledat) >= 0 || (p.emails || [p.email]).some(function (e) { return String(e || '').indexOf(hledat) >= 0; });
    }).slice(0, 10).map(function (p) {
      return { jmeno: p.name, stanice: p.station, smena: p.shift, emaily: (p.emails || [p.email]).filter(String).join(', '), role: p.role,
        opravneni: p.opr || '', zapis: !!p.canWrite, velitel: !!p.vel, zastVelitele: !!p.zv,
        kartaVelitel: p.role === 'Správce' || (VELITELE.indexOf(p.role) >= 0 && !!p.canWrite) };
    });
    log('dotaz na osobu „' + hledat + '“ (' + nalez.length + ')');
    return { osoby: nalez };
  }
  if (op === 'smazatZaznamy') {
    var n2 = smazatZaznamy_(String(a.rozsah || 'test'), String(a.potvrzeni || ''));
    log('smazány záznamy, rozsah ' + a.rozsah + ' (' + n2 + ')');
    return { smazano: n2 };
  }
  throw new Error('Neznámý úkon správy.');
}
