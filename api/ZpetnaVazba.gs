/**
 * DovoApp – zpětná vazba z aplikace (akce `feedback` v Api.gs → Server.feedback).
 * Příjemci: účet, pod kterým běží server (gmail stanice), + osoby z ZPETNA_VAZBA_JMENA v Config.gs
 * (e-mail se dohledá v APLIKACE, takže v repozitáři nejsou jména ani adresy).
 * Odpovědět (Reply-To) = e-mail uživatele. Limit 5 hlášení za hodinu na uživatele.
 */
var ZPETNA_VAZBA_LIMIT_ZA_HODINU = 5;

function zpetnaVazbaPrijemci_() {
  var out = [], chybi = [];
  function add(e) { e = String(e || '').trim().toLowerCase(); if (e && out.indexOf(e) < 0) out.push(e); }
  try { add(Session.getEffectiveUser().getEmail()); } catch (e) { }
  var extra = PropertiesService.getScriptProperties().getProperty('ZPETNA_VAZBA_EMAILY'); // nouzově: adresy oddělené čárkou
  if (extra) extra.split(/[,;\s]+/).forEach(add);
  var jmena = typeof ZPETNA_VAZBA_JMENA !== 'undefined' ? ZPETNA_VAZBA_JMENA : [];
  if (jmena.length) {
    // shoda: všechna slova jména z Config.gs jsou ve jméně osoby (pořadí, velikost písmen a tituly nerozhodují)
    var words = function (s) { return String(s || '').toLowerCase().split(/[\s,.]+/).filter(Boolean); };
    var persons = Server.load().persons;
    jmena.forEach(function (j) {
      var w = words(j);
      var p = persons.filter(function (x) { var xw = words(x.name); return w.every(function (a) { return xw.indexOf(a) >= 0; }) && (x.emails || [x.email]).filter(Boolean).length; })[0];
      if (p) (p.emails && p.emails.length ? p.emails : [p.email]).forEach(add); else chybi.push(j);
    });
  }
  return { to: out, chybi: chybi };
}

function zpetnaVazbaOdeslat_(u, msg) {
  var cache = CacheService.getScriptCache(), key = 'fb_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(u.email).toLowerCase())).slice(0, 24);
  var n = +(cache.get(key) || 0);
  if (n >= ZPETNA_VAZBA_LIMIT_ZA_HODINU) throw new Error('Odeslali jste už ' + n + ' hlášení za poslední hodinu. Zkuste to prosím později.');
  var r = zpetnaVazbaPrijemci_();
  if (!r.to.length) throw new Error('Není nastaven příjemce zpětné vazby.');
  var prostredi = typeof DOVOAPP_PROSTREDI !== 'undefined' ? DOVOAPP_PROSTREDI : '';
  var cas = Utilities.formatDate(new Date(), 'Europe/Prague', 'd. M. yyyy HH:mm');
  var kdo = [u.name, u.station, u.shift ? 'směna ' + u.shift : '', u.role, u.opr].filter(Boolean).join(' · ');
  var radky = [
    ['Typ', msg.type], ['Od', kdo], ['E-mail', u.email], ['Odesláno', cas], ['Prostředí', prostredi], ['Verze serveru', typeof DOVOAPP_VERZE !== 'undefined' ? DOVOAPP_VERZE : '']
  ];
  var m = msg.meta || {}, popisky = { prostredi: 'Prostředí webu', obrazovka: 'Obrazovka', datum: 'Zobrazený den', stanice: 'Zobrazená stanice', smena: 'Zobrazená směna', adresa: 'Adresa', zarizeni: 'Zařízení', displej: 'Displej', chyby: 'Poslední chyby spojení' };
  Object.keys(m).forEach(function (k) { if (m[k]) radky.push([popisky[k] || k, m[k]]); });
  if (r.chybi.length) radky.push(['Pozn.', 'V APLIKACE nenalezen příjemce: ' + r.chybi.join(', ')]);
  function h(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var subject = '[DovoApp' + (prostredi ? ' ' + prostredi : '') + '] ' + msg.type + ': ' + msg.subject;
  var body = msg.subject + '\n\n' + msg.text + '\n\n---\n' + radky.map(function (x) { return x[0] + ': ' + x[1]; }).join('\n');
  var html = '<h3 style="margin:0 0 8px">' + h(msg.subject) + '</h3><div style="white-space:pre-wrap;font-size:14px">' + h(msg.text) + '</div>' +
    '<hr style="margin:16px 0;border:0;border-top:1px solid #ddd"><table style="font-size:12px;color:#555;border-collapse:collapse">' +
    radky.map(function (x) { return '<tr><td style="padding:2px 12px 2px 0;vertical-align:top;white-space:nowrap"><b>' + h(x[0]) + '</b></td><td style="padding:2px 0;white-space:pre-wrap">' + h(x[1]) + '</td></tr>'; }).join('') + '</table>';
  MailApp.sendEmail({ to: r.to.join(','), replyTo: u.email, name: 'DovoApp – zpětná vazba', subject: subject.slice(0, 200), body: body, htmlBody: html });
  cache.put(key, String(n + 1), 3600);
  return true;
}

/** Kontrola v editoru (nic neodesílá): vypíše, komu by zpětná vazba šla a koho se nepodařilo dohledat. */
function zpetnaVazbaTest() {
  Logger.log(JSON.stringify(zpetnaVazbaPrijemci_()));
  var jmena = typeof ZPETNA_VAZBA_JMENA !== 'undefined' ? ZPETNA_VAZBA_JMENA : [];
  var prijmeni = jmena.map(function (j) { return String(j).toLowerCase().split(/\s+/)[0]; });
  Logger.log('Osoby se stejným příjmením: ' + JSON.stringify(Server.load().persons.filter(function (x) { return prijmeni.some(function (p) { return String(x.name).toLowerCase().indexOf(p) >= 0; }); }).map(function (x) { return x.name + ' (' + (x.emails || [x.email]).filter(Boolean).length + ' e-mail)'; })));
}
