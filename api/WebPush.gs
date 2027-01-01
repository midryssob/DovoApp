/**
 * Web Push – odeslání upozornění do telefonu přímo z Apps Scriptu (bez další služby).
 *  - podpis VAPID (RFC 8292, ES256) a šifrování obsahu (RFC 8291, aes128gcm) přes WebPushLib.gs
 *  - pár klíčů vznikne sám při prvním použití; soukromý klíč zůstává jen ve vlastnostech skriptu (VAPID_PRIV)
 *  - službám Applu / Googlu / Mozilly / Microsoftu jde jen zašifrovaný text, čte ho až telefon
 */
var WP_TTL_S = 24 * 3600;      // jak dlouho má služba upozornění držet pro vypnutý telefon
var WP_JWT_S = 12 * 3600;      // platnost podpisu (nejvýš 24 h)
var WP_MAX_ZNAKU = 400;        // text upozornění
/* Povolené služby: adresu odběru posílá telefon, server nesmí volat nic jiného. */
var WP_SLUZBY = /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;

function wpUtf8_(s) { return wpBajty_(unescape(encodeURIComponent(String(s)))); }
function wpBajty_(bin) { var o = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i) & 255; return o; }
function wpSpoj_(casti) {
  var n = casti.reduce(function (a, x) { return a + x.length; }, 0), o = new Uint8Array(n), p = 0;
  casti.forEach(function (x) { o.set(x, p); p += x.length; });
  return o;
}
var WP_ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function wpB64_(u) {
  var s = '';
  for (var i = 0; i < u.length; i += 3) {
    var n = (u[i] << 16) | ((u[i + 1] || 0) << 8) | (u[i + 2] || 0);
    s += WP_ABC[n >> 18] + WP_ABC[(n >> 12) & 63] + (i + 1 < u.length ? WP_ABC[(n >> 6) & 63] : '') + (i + 2 < u.length ? WP_ABC[n & 63] : '');
  }
  return s;
}
function wpZB64_(s) {
  s = String(s || '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  var o = new Uint8Array(Math.floor(s.length * 3 / 4)), b = 0, n = 0, p = 0;
  for (var i = 0; i < s.length; i++) {
    var v = WP_ABC.indexOf(s[i]); if (v < 0) throw new Error('Neplatný klíč odběru.');
    b = ((b << 6) | v) & 0xffffff; n += 6;
    if (n >= 8) { n -= 8; o[p++] = (b >> n) & 255; }
  }
  return o;
}
/** Náhodné bajty: Apps Script nemá crypto.getRandomValues; UUID jsou z kryptografického generátoru Javy (122 bitů každé). */
function wpNahoda_(n) {
  var s = ''; for (var i = 0; i < 4; i++) s += Utilities.getUuid();
  return WebPushLib.sha256(wpUtf8_(s)).slice(0, n);
}
function wpSoukromy_() { var k; do { k = wpNahoda_(32); } while (!WebPushLib.p256.utils.isValidPrivateKey(k)); return k; }

/** Klíče VAPID { priv, pub } (base64url). Vytvoří se jednou, pod zámkem. Po změně klíče by se musela všechna zařízení přihlásit znovu. */
function wpKlice_() {
  var p = vlastnost_('VAPID_PRIV'), v = vlastnost_('VAPID_PUB');
  if (p && v) return { priv: p, pub: v };
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var props = PropertiesService.getScriptProperties();
    p = props.getProperty('VAPID_PRIV'); v = props.getProperty('VAPID_PUB');
    if (!p || !v) {
      var k = wpSoukromy_();
      p = wpB64_(k); v = wpB64_(WebPushLib.p256.getPublicKey(k, false));
      props.setProperty('VAPID_PRIV', p); props.setProperty('VAPID_PUB', v);
    }
    vlastnostiMemo_ = null;
    return { priv: p, pub: v };
  } finally { lock.releaseLock(); }
}

/** Hlavička Authorization pro danou službu (podpis). */
function wpPodpis_(origin, klice, ted) {
  var j = function (o) { return wpB64_(wpUtf8_(JSON.stringify(o))); };
  var t = j({ typ: 'JWT', alg: 'ES256' }) + '.' + j({ aud: origin, exp: Math.floor((ted || Date.now()) / 1000) + WP_JWT_S, sub: DOVOAPP_ADRESA });
  var sig = WebPushLib.p256.sign(WebPushLib.sha256(wpUtf8_(t)), wpZB64_(klice.priv)).toCompactRawBytes();
  return 'vapid t=' + t + '.' + wpB64_(sig) + ', k=' + klice.pub;
}

/** Zašifruje text pro jedno zařízení (RFC 8291). Vrací Uint8Array = tělo požadavku. */
function wpSifruj_(text, keys) {
  var W = WebPushLib, ua = wpZB64_(keys.p256dh), auth = wpZB64_(keys.auth);
  var k = wpSoukromy_(), pub = W.p256.getPublicKey(k, false), salt = wpNahoda_(16);
  var tajne = W.p256.getSharedSecret(k, ua).slice(1, 33);
  var ikm = W.hkdf(W.sha256, tajne, auth, wpSpoj_([wpUtf8_('WebPush: info\0'), ua, pub]), 32);
  var cek = W.hkdf(W.sha256, ikm, salt, wpUtf8_('Content-Encoding: aes128gcm\0'), 16);
  var nonce = W.hkdf(W.sha256, ikm, salt, wpUtf8_('Content-Encoding: nonce\0'), 12);
  var data = W.gcm(cek, nonce).encrypt(wpSpoj_([wpUtf8_(text), new Uint8Array([2])]));
  return wpSpoj_([salt, new Uint8Array([0, 0, 16, 0, 65]), pub, data]); // velikost záznamu 4096, délka klíče 65
}

/** Ověří tvar odběru z telefonu a vrátí jen potřebná pole. */
function wpOdber_(sub) {
  var e = String((sub && sub.endpoint) || ''), k = (sub && sub.keys) || {};
  if (e.length > 1500 || !WP_SLUZBY.test(e)) throw new Error('Tento prohlížeč používá neznámou službu pro upozornění.');
  var ua = wpZB64_(k.p256dh), auth = wpZB64_(k.auth);
  if (ua.length !== 65 || ua[0] !== 4 || auth.length !== 16) throw new Error('Neplatný klíč odběru.');
  try { WebPushLib.p256.ProjectivePoint.fromHex(ua).assertValidity(); } catch (x) { throw new Error('Neplatný klíč odběru.'); }
  return { endpoint: e, keys: { p256dh: wpB64_(ua), auth: wpB64_(auth) } };
}

/**
 * Odešle zprávy: [{ sub, zprava: {title, body, tag} }]. Vrací pole { kod, chyba } ve stejném pořadí (201 = přijato službou).
 * Kód 404 / 410 = odběr už neplatí (aplikace odinstalovaná, upozornění zakázaná).
 */
function wpOdesli_(polozky) {
  var klice = wpKlice_(), podpisy = {}, out = [], pozadavky = [], kam = [];
  polozky.forEach(function (x, i) {
    try {
      var origin = /^https:\/\/[^\/]+/.exec(x.sub.endpoint)[0];
      var telo = wpSifruj_(JSON.stringify(x.zprava), x.sub.keys);
      pozadavky.push({
        url: x.sub.endpoint, method: 'post', muteHttpExceptions: true, contentType: 'application/octet-stream',
        headers: { Authorization: podpisy[origin] || (podpisy[origin] = wpPodpis_(origin, klice)), 'Content-Encoding': 'aes128gcm', TTL: String(WP_TTL_S), Urgency: 'high' },
        payload: Array.prototype.map.call(telo, function (b) { return b > 127 ? b - 256 : b; }) // Apps Script: bajty se znaménkem
      });
      kam.push(i);
    } catch (e) { out[i] = { kod: 0, chyba: String(e.message || e) }; }
  });
  if (!pozadavky.length) return out;
  var zapis = function (i, r) {
    var kod = r.getResponseCode();
    out[i] = { kod: kod, chyba: kod >= 200 && kod < 300 ? '' : String(r.getContentText() || '').slice(0, 200) };
  };
  try { UrlFetchApp.fetchAll(pozadavky).forEach(function (r, n) { zapis(kam[n], r); }); } catch (e) {
    // fetchAll skončí chybou celý, i když selže jediná adresa → zbytek poslat po jedné
    pozadavky.forEach(function (p, n) {
      try { zapis(kam[n], UrlFetchApp.fetch(p.url, p)); } catch (e2) { out[kam[n]] = { kod: 0, chyba: String(e2.message || e2).slice(0, 200) }; }
    });
  }
  return out;
}
