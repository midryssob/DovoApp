/**
 * Přihlášení: e-mail z listu APLIKACE + heslo. Heslo si uživatel nastaví po ověření kódem z e-mailu
 * (první přihlášení i zapomenuté heslo). Hesla se NEUKLÁDAJÍ do tabulek ani v čitelné podobě:
 * ve vlastnostech skriptu je jen solený otisk (opakované SHA-256). Zařízení zůstává přihlášené
 * trvale, dokud se uživatel neodhlásí, nezmění heslo nebo správce nezruší přihlášení.
 */
var AUTH_CODE_TTL = 600;          // platnost kódu z e-mailu: 10 minut
var AUTH_CODE_TRIES = 5;          // pokusů na jeden kód
var AUTH_REQUESTS_PER_HOUR = 5;   // žádostí o kód na e-mail za hodinu
var AUTH_LOGIN_TRIES = 5;         // chybných hesel na e-mail za 15 minut
var AUTH_PWD_MIN = 8;             // minimální délka hesla
var AUTH_PWD_ROUNDS = 1000;       // opakování otisku hesla

/*
 * Vlastnosti skriptu se během jednoho volání serveru načtou jen jednou (getProperties) a dál se čtou z paměti.
 * Zápisy jdou rovnou do vlastností a zároveň do paměti. Každé volání serveru (doPost) začíná s prázdnou pamětí.
 */
var vlastnostiMemo_ = null;
function vlastnosti_() {
  if (!vlastnostiMemo_) vlastnostiMemo_ = PropertiesService.getScriptProperties().getProperties();
  return vlastnostiMemo_;
}
function vlastnost_(k) { var v = vlastnosti_()[k]; return v == null ? null : v; }
function vlastnostNastav_(k, v) { PropertiesService.getScriptProperties().setProperty(k, v); if (vlastnostiMemo_) vlastnostiMemo_[k] = String(v); }
function vlastnostSmaz_(k) { PropertiesService.getScriptProperties().deleteProperty(k); if (vlastnostiMemo_) delete vlastnostiMemo_[k]; }

var Auth = {
  requestCode: function (email) {
    email = authNorm_(email);
    var cache = CacheService.getScriptCache(), h = authHash_(email);
    var n = +(cache.get('rl_' + h) || 0);
    if (n >= AUTH_REQUESTS_PER_HOUR) { authKodZaznam_(email, '', 'limit žádostí (5 za hodinu)'); throw new Error('Příliš mnoho žádostí o kód. Zkuste to za hodinu.'); }
    cache.put('rl_' + h, String(n + 1), 3600);
    var osoba = authPerson_(email);
    if (!osoba) authKodZaznam_(email, '', 'neodesláno – e-mail není v listu APLIKACE (nebo osoba není aktivní)');
    if (osoba) {
      var code = authNewCode_();
      cache.put('otp_' + h, JSON.stringify({ c: authHash_(code), t: 0 }), AUTH_CODE_TTL);
      try {
      MailApp.sendEmail({
        to: email,
        subject: 'DovoApp – ověřovací kód ' + code,
        body: 'Váš ověřovací kód do aplikace DovoApp je ' + code + '.\nPlatí 10 minut. Pokud jste o kód nežádali, zprávu ignorujte.',
        htmlBody: '<p>Váš ověřovací kód do aplikace DovoApp:</p><p style="font-size:28px;font-weight:700;letter-spacing:4px">' + code +
          '</p><p>Platí 10 minut. Pokud jste o kód nežádali, zprávu ignorujte.</p>',
        name: 'DovoApp'
      });
      } catch (e) {
        authKodZaznam_(email, osoba.name, 'CHYBA odeslání: ' + e.message);
        throw new Error('Kód se nepodařilo odeslat. Zkuste to později, případně se obraťte na velitele nebo správce aplikace.');
      }
      authKodZaznam_(email, osoba.name, 'odesláno');
    }
    return { sent: true, from: authOdesilatel_() }; // vždy stejná odpověď – nejde zjistit, kdo v evidenci je
  },

  /** Ověří kód z e-mailu; vrací token a informaci, zda si má uživatel nastavit heslo. */
  verifyCode: function (email, code) {
    email = authNorm_(email);
    var cache = CacheService.getScriptCache(), h = authHash_(email), raw = cache.get('otp_' + h);
    if (!raw) throw new Error('Kód vypršel nebo neexistuje. Požádejte o nový.');
    var o = JSON.parse(raw);
    if (o.t >= AUTH_CODE_TRIES) { cache.remove('otp_' + h); throw new Error('Příliš mnoho chybných pokusů. Požádejte o nový kód.'); }
    if (authHash_(String(code).trim()) !== o.c) {
      o.t++; cache.put('otp_' + h, JSON.stringify(o), AUTH_CODE_TTL);
      authKodZaznam_(email, '', 'nesprávný kód (pokus ' + o.t + ')');
      throw new Error('Nesprávný kód.');
    }
    cache.remove('otp_' + h);
    authKodZaznam_(email, '', 'kód ověřen');
    return { token: authIssue_(email, true), needPassword: true };
  },

  /** Přihlášení heslem. */
  login: function (email, password) {
    email = authNorm_(email);
    var cache = CacheService.getScriptCache(), h = authHash_(email);
    var n = +(cache.get('lf_' + h) || 0);
    if (n >= AUTH_LOGIN_TRIES) throw new Error('Příliš mnoho chybných pokusů. Zkuste to za 15 minut, nebo si heslo obnovte kódem z e-mailu.');
    var rec = vlastnost_('pwd_' + h);
    var ok = rec && authPerson_(email) && authPwdCheck_(String(password || ''), JSON.parse(rec));
    if (!ok) {
      cache.put('lf_' + h, String(n + 1), 900);
      throw new Error(rec ? 'Nesprávný e-mail nebo heslo.' : 'Nesprávný e-mail nebo heslo. Pokud heslo ještě nemáte, použijte „Nemám heslo / zapomněl jsem“.');
    }
    cache.remove('lf_' + h);
    return { token: authIssue_(email, false) };
  },

  /** Nastaví nebo změní heslo. Povoleno jen s tokenem z ověření kódem (nebo pro přihlášeného uživatele při změně). */
  setPassword: function (token, password) {
    var t = authToken_(token);
    if (!t) throw new Error('Přihlášení vypršelo. Přihlaste se znovu.');
    password = String(password || '');
    if (password.length < AUTH_PWD_MIN) throw new Error('Heslo musí mít alespoň ' + AUTH_PWD_MIN + ' znaků.');
    if (password.toLowerCase() === t.e) throw new Error('Heslo nesmí být stejné jako e-mail.');
    var salt = Utilities.getUuid();
    vlastnostNastav_('pwd_' + authHash_(t.e), JSON.stringify({ s: salt, r: AUTH_PWD_ROUNDS, h: authPwdHash_(password, salt, AUTH_PWD_ROUNDS) }));
    authRevokeEmail_(t.e, token); // změna hesla odhlásí ostatní zařízení
    var key = 'tok_' + authHash_(token), o = JSON.parse(vlastnost_(key)); o.p = false;
    vlastnostNastav_(key, JSON.stringify(o));
    return { saved: true };
  },

  check: function (token) { var t = authToken_(token); return t ? t.e : ''; },
  hasPassword: function (email) { return !!vlastnost_('pwd_' + authHash_(authNorm_(email))); },
  revoke: function (token) { if (token) { vlastnostSmaz_('tok_' + authHash_(token)); vlastnostSmaz_('upz_' + authHash_(token)); } }
};

/*
 * Záznam žádostí o ověřovací kód (list „OVĚŘOVACÍ KÓDY“ v auditní tabulce): čas, e-mail, osoba, výsledek, zbývající
 * denní limit e-mailů. Slouží k dohledání, proč někomu kód nepřišel. Chyba záznamu nezastaví přihlášení.
 */
var AUTH_KODY_LIST = 'OVĚŘOVACÍ KÓDY', AUTH_KODY_UCHOVAT = 2000;
function authKodZaznam_(email, jmeno, vysledek) {
  try {
    if (typeof AUDIT_ID === 'undefined' || !AUDIT_ID) return;
    var ss = SpreadsheetApp.openById(AUDIT_ID), sh = ss.getSheetByName(AUTH_KODY_LIST);
    if (!sh) {
      sh = ss.insertSheet(AUTH_KODY_LIST);
      sh.getRange(1, 1, 1, 5).setValues([['Čas', 'Zadaný e-mail', 'Osoba (APLIKACE)', 'Výsledek', 'Zbývá e-mailů dnes']]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
    var kvota = ''; try { kvota = MailApp.getRemainingDailyQuota(); } catch (eq) { }
    sh.appendRow([Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'), email, jmeno || '', vysledek, kvota]);
    if (sh.getLastRow() > AUTH_KODY_UCHOVAT + 200) sh.deleteRows(2, 200); // drží posledních ~2000 záznamů
  } catch (e) { console.warn('Záznam ověřovacího kódu se nepodařilo zapsat: ' + e.message); }
}
/** Adresa, ze které chodí ověřovací kódy (účet, pod kterým běží server) – aby si ji lidé mohli uložit do kontaktů. */
function authOdesilatel_() {
  try { return Session.getEffectiveUser().getEmail() || ''; } catch (e) { return ''; }
}

function authNorm_(email) {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Zadejte platný e-mail.');
  return email;
}
function authPerson_(email) {
  return Server.load().persons.filter(function (p) {
    return (p.emails || [p.email]).map(function (e) { return String(e || '').toLowerCase(); }).indexOf(email) >= 0 && p.role;
  })[0] || null;
}
/** Vydá token zařízení (trvalý). p = token z ověření kódem, který smí nastavit heslo. */
function authIssue_(email, p) {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  vlastnostNastav_('tok_' + authHash_(token), JSON.stringify({ e: email, c: Date.now(), p: !!p }));
  return token;
}
function authToken_(token) {
  if (!token) return null;
  var raw = vlastnost_('tok_' + authHash_(token));
  return raw ? JSON.parse(raw) : null;
}
function authRevokeEmail_(email, keepToken) {
  var all = vlastnosti_(), keep = keepToken ? 'tok_' + authHash_(keepToken) : '';
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('tok_') === 0 && k !== keep) { try { if (JSON.parse(all[k]).e === email) vlastnostSmaz_(k); } catch (e) { } }
  });
}
function authHash_(s) {
  var salt = vlastnost_('SALT') || '';
  return authHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + s, Utilities.Charset.UTF_8));
}
function authHex_(bytes) { return bytes.map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join(''); }
function authPwdHash_(password, salt, rounds) {
  var pepper = vlastnost_('SALT') || '';
  var h = salt + '|' + pepper + '|' + password;
  for (var i = 0; i < rounds; i++) h = authHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + '|' + salt, Utilities.Charset.UTF_8));
  return h;
}
function authPwdCheck_(password, rec) { return authPwdHash_(password, rec.s, rec.r) === rec.h; }
function authNewCode_() {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Date.now());
  var n = (((b[0] & 255) << 16) | ((b[1] & 255) << 8) | (b[2] & 255)) % 1000000;
  return ('00000' + n).slice(-6);
}

/* Odhlášení všech zařízení a smazání hesla uživatele: v aplikaci, účet → Správa aplikace (Sprava.gs). */

/*
 * Úklid přihlášení ve vlastnostech skriptu (limit Googlu 500 kB na projekt).
 * Tokeny zařízení jsou trvalé a bez úklidu by přibývaly (nové telefony, smazaná data prohlížeče, odešlí lidé).
 * Maže: tokeny osob, které už nejsou v APLIKACE (přihlásit se by stejně nemohly), a nedokončená ověření kódem
 * (token s právem nastavit heslo) starší než AUTH_OVERENI_PLATNOST_H. Běží jednou denně z časovače zahrejMezipamet.
 */
var AUTH_OVERENI_PLATNOST_H = 48;
var VLASTNOSTI_LIMIT_B = 500 * 1024;

/** Přibližná velikost vlastností skriptu v bajtech (klíče + hodnoty, UTF-8). */
function vlastnostiVelikost_(all) {
  var b = 0;
  Object.keys(all || {}).forEach(function (k) { b += unescape(encodeURIComponent(k)).length + unescape(encodeURIComponent(String(all[k]))).length; });
  return b;
}

/** Které tokeny smazat. emaily = { email: true } osob s přístupem, nebo null (seznam osob není spolehlivý → osoby se nekontrolují). */
function uklidTokenuPlan_(all, emaily, ted) {
  var smaz = [], zbyva = 0, limitOvereni = AUTH_OVERENI_PLATNOST_H * 3600000;
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('tok_') !== 0) return;
    var o = null; try { o = JSON.parse(all[k]); } catch (e) { }
    if (!o || !o.e) { smaz.push(k); return; }
    if (o.p && ted - (+o.c || 0) > limitOvereni) { smaz.push(k); return; }
    if (emaily && !emaily[String(o.e).toLowerCase()]) { smaz.push(k); return; }
    zbyva++;
  });
  return { smaz: smaz, zbyva: zbyva };
}

/** Spustit ručně v editoru (nebo z časovače): smaže neplatná přihlášení a zapíše velikost vlastností do protokolu. */
function uklidTokenu() {
  var emaily = {}, n = 0;
  try {
    Server.load().persons.forEach(function (p) {
      if (!p.role) return;
      (p.emails || [p.email]).forEach(function (e) { e = String(e || '').trim().toLowerCase(); if (e) { emaily[e] = true; n++; } });
    });
  } catch (e) { console.warn('Úklid přihlášení: seznam osob nenačten (' + e.message + ') – mažou se jen nedokončená ověření.'); }
  if (n < 10) emaily = null; // pojistka: při chybě čtení APLIKACE nikoho neodhlásit
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var props = PropertiesService.getScriptProperties(), all = props.getProperties();
    var plan = uklidTokenuPlan_(all, emaily, Date.now());
    plan.smaz.forEach(function (k) { props.deleteProperty(k); delete all[k]; });
    if (typeof upoOsirele_ === 'function') upoOsirele_(all).forEach(function (k) { props.deleteProperty(k); delete all[k]; }); // upozornění odhlášených zařízení
    vlastnostiMemo_ = null;
    var b = vlastnostiVelikost_(all);
    Logger.log('Úklid přihlášení: smazáno ' + plan.smaz.length + ', zůstává ' + plan.zbyva + ' zařízení. Vlastnosti skriptu ' +
      Math.round(b / 1024) + ' kB z ' + Math.round(VLASTNOSTI_LIMIT_B / 1024) + ' kB' + (emaily ? '' : ' (osoby nekontrolovány)') + '.');
    return { smazano: plan.smaz.length, zbyva: plan.zbyva, bajtu: b };
  } finally {
    lock.releaseLock();
  }
}

/** Volá časovač: úklid nejvýš jednou denně (po 5:00). */
function uklidTokenuPokudJeCas_() {
  try {
    var props = PropertiesService.getScriptProperties(), den = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
    if (props.getProperty('UKLID_TOKENU_DEN') === den) return;
    props.setProperty('UKLID_TOKENU_DEN', den);
    uklidTokenu();
  } catch (e) { console.warn('Úklid přihlášení selhal: ' + e.message); }
}
