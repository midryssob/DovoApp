/* DovoApp – Přihlášení: e-mail a heslo, kód e-mailem, nastavení hesla.
 * Soubory app-*.js se načítají postupně (index.html) a sdílejí globální rozsah; app.js aplikaci spustí. */
'use strict';

/* ---------- přihlášení ---------- */
function pwdFields(id1, id2) {
  return (
    '<label class="f" for="' +
    id1 +
    '">Nové heslo (alespoň 8 znaků)</label><input id="' +
    id1 +
    '" class="inp" type="password" autocomplete="new-password">' +
    '<label class="f" for="' +
    id2 +
    '">Heslo znovu</label><input id="' +
    id2 +
    '" class="inp" type="password" autocomplete="new-password">'
  );
}
function pwdValue(id1, id2) {
  var a = $('#' + id1).value,
    b = $('#' + id2).value;
  if (a.length < 8) throw new Error('Heslo musí mít alespoň 8 znaků.');
  if (a !== b) throw new Error('Hesla se neshodují.');
  return a;
}
/* Rozpracovaná obnova hesla se pamatuje v zařízení. Telefon často aplikaci ukončí, když si člověk jde do pošty pro kód;
 * po návratu se tak ukáže zadání kódu (krok 'kod') nebo nastavení hesla (krok 'heslo'), ne přihlášení.
 * Ukládá se jen e-mail, krok a čas – nikdy kód ani heslo. Platí 10 minut jako kód na serveru (AUTH_CODE_TTL). */
var OBNOVA_PLATNOST_MS = 10 * 60000;
function obnovaUloz(email, krok) {
  store.set('dt_obnova', JSON.stringify({ e: email, krok: krok, cas: Date.now() }));
}
function obnovaSmaz() {
  store.set('dt_obnova', null);
}
function obnovaNacti() {
  try {
    var o = JSON.parse(store.get('dt_obnova') || 'null');
    if (o && o.e && Date.now() - o.cas < OBNOVA_PLATNOST_MS) return o;
  } catch (e) {}
  return null;
}
/* mode: 'login' (e-mail + heslo) · 'code1' (žádost o kód) · 'code2' (zadání kódu) · 'setpwd' (nastavení hesla) */
function renderLogin(email, msg, mode, preview) {
  closeSheet();
  mode = mode || 'login';
  var demo =
    PREVIEW && mode === 'login'
      ? '<div class="note">Náhled s vymyšlenými daty. Rychlé přihlášení bez hesla:</div>' +
        '<div class="demo-users">' +
        window.MockApi.users
          .map(function (u) {
            return (
              '<button class="btn sec block" data-demo="' +
              esc(u.email) +
              '">' +
              esc(u.role) +
              ' <span class="muted">– ' +
              esc(u.label) +
              '</span></button>'
            );
          })
          .join('') +
        '</div>'
      : '';
  var body;
  if (mode === 'login') {
    body =
      '<label class="f" for="email">E-mail z evidence</label><input id="email" class="inp" type="email" inputmode="email" autocomplete="username" placeholder="jmeno@example.com" value="' +
      esc(email || '') +
      '">' +
      '<label class="f" for="pwd">Heslo</label><input id="pwd" class="inp" type="password" autocomplete="current-password">' +
      '<button id="go" class="btn block mt">Přihlásit</button><button id="nopwd" class="btn ghost block mt">Nemám heslo / zapomněl jsem</button>' +
      demo;
  } else if (mode === 'code1') {
    body =
      '<p class="muted" style="margin:0 0 4px">Pošleme vám ověřovací kód. Po jeho zadání si nastavíte nové heslo.</p>' +
      '<label class="f" for="email">E-mail z evidence</label><input id="email" class="inp" type="email" inputmode="email" autocomplete="email" placeholder="jmeno@example.com" value="' +
      esc(email || '') +
      '">' +
      '<button id="send" class="btn block mt">Poslat ověřovací kód</button><button id="mam" class="btn sec block mt">Kód už mám</button><button id="back" class="btn ghost block mt">Zpět na přihlášení</button>';
  } else if (mode === 'code2') {
    body =
      '<p class="muted" style="margin:0 0 4px">Pokud je <b>' +
      esc(email) +
      '</b> v evidenci (list APLIKACE), kód přijde do 2 minut a platí 10 minut.</p>' +
      '<div class="note">Nepřišel? Podívejte se i do složky Spam / Hromadné' +
      (S.kodOd ? ' a přidejte si odesílatele <b>' + esc(S.kodOd) + '</b> do kontaktů' : '') +
      '. Když kód nepřijde ani tak, je e-mail nejspíš jiný než v evidenci – obraťte se na velitele nebo správce aplikace.</div>' +
      (preview ? '<div class="note">Náhled: kód je <b>' + esc(preview) + '</b></div>' : '') +
      '<label class="f" for="code">Ověřovací kód</label><input id="code" class="inp code-inp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••">' +
      '<button id="go" class="btn block mt">Ověřit</button><button id="back" class="btn ghost block mt">Poslat nový kód / jiný e-mail</button>';
  } else {
    body =
      '<p class="muted" style="margin:0 0 4px">Ověřeno. Nastavte si heslo, příště se přihlásíte jen e-mailem a heslem. Na tomto zařízení zůstanete přihlášeni.</p>' +
      pwdFields('p1', 'p2') +
      '<button id="save" class="btn block mt">Uložit heslo</button><button id="later" class="btn ghost block mt">Nastavit později</button>';
  }
  $('#app').innerHTML =
    '<div class="login"><div class="card"><div class="brand"><img class="mark" src="ikony/znak-144.png" alt="" width="56" height="56"><div><h1>DovoApp</h1><p>Směny, FPD, dovolené a svátky</p></div></div>' +
    body +
    (msg ? '<div class="err">' + esc(msg) + '</div>' : '') +
    '</div></div>';
  function keep(t) {
    S.token = t;
    store.set('dt_token', t);
  }
  if (mode === 'login') {
    var login = function () {
      var em = $('#email').value.trim();
      $('#go').disabled = true;
      call('login', { email: em, password: $('#pwd').value })
        .then(function (r) {
          obnovaSmaz();
          keep(r.token);
          boot();
        })
        .catch(function (e) {
          renderLogin(em, e.message);
        });
    };
    $('#go').onclick = login;
    $('#pwd').onkeyup = function (e) {
      if (e.key === 'Enter') login();
    };
    $('#nopwd').onclick = function () {
      renderLogin($('#email').value.trim(), '', 'code1');
    };
    (email ? $('#pwd') : $('#email')).focus();
    Array.prototype.forEach.call(document.querySelectorAll('[data-demo]'), function (b) {
      b.onclick = function () {
        var em = b.getAttribute('data-demo');
        call('requestCode', { email: em })
          .then(function (r) {
            return call('verifyCode', { email: em, code: r.previewCode });
          })
          .then(function (r) {
            keep(r.token);
            boot();
          })
          .catch(function (e) {
            renderLogin(em, e.message);
          });
      };
    });
  } else if (mode === 'code1') {
    var send = function () {
      var em = $('#email').value.trim();
      if ($('#send').disabled) return;
      $('#send').disabled = true;
      var drive = store.get('dt_obnova');
      if (em) obnovaUloz(em, 'kod'); // už před odesláním: kód může přijít dřív než odpověď serveru
      call('requestCode', { email: em })
        .then(function (r) {
          obnovaUloz(em, 'kod');
          S.kodOd = (r && r.from) || '';
          renderLogin(em, '', 'code2', r.previewCode);
        })
        .catch(function (e) {
          // Odpověď nedorazila včas, kód ale nejspíš odešel → nabídnout jeho zadání.
          if (e.druh && e.druh !== 'offline')
            return renderLogin(em, 'Server neodpověděl včas, kód ale mohl odejít. Když přijde, zadejte ho zde.', 'code2');
          store.set('dt_obnova', drive); // server žádost odmítl; dříve poslaný kód může dál platit
          renderLogin(em, e.message, 'code1');
        });
    };
    $('#mam').onclick = function () {
      var em = $('#email').value.trim();
      if (!em) return renderLogin('', 'Vyplňte e-mail, na který kód přišel.', 'code1');
      renderLogin(em, '', 'code2');
    };
    $('#send').onclick = send;
    $('#email').onkeyup = function (e) {
      if (e.key === 'Enter') send();
    };
    $('#back').onclick = function () {
      renderLogin($('#email').value.trim());
    };
  } else if (mode === 'code2') {
    var c = $('#code');
    c.focus();
    var go = function () {
      if ($('#go').disabled) return; // šestá číslice odesílá sama; Enter už podruhé ne
      $('#go').disabled = true;
      call('verifyCode', { email: email, code: c.value })
        .then(function (r) {
          keep(r.token);
          obnovaUloz(email, 'heslo');
          renderLogin(email, '', 'setpwd');
        })
        .catch(function (e) {
          renderLogin(email, e.message, 'code2', preview);
        });
    };
    $('#go').onclick = go;
    c.onkeyup = function (e) {
      if (e.key === 'Enter') go();
    };
    c.oninput = function () {
      c.value = c.value.replace(/\D/g, '');
      if (c.value.length === 6) go();
    };
    $('#back').onclick = function () {
      renderLogin(email, '', 'code1');
    };
  } else {
    $('#p1').focus();
    $('#save').onclick = function () {
      var pw;
      try {
        pw = pwdValue('p1', 'p2');
      } catch (e) {
        return renderLogin(email, e.message, 'setpwd');
      }
      $('#save').disabled = true;
      call('setPassword', { password: pw })
        .then(function () {
          obnovaSmaz();
          toast('Heslo uloženo');
          boot();
        })
        .catch(function (e) {
          renderLogin(email, e.message, 'setpwd');
        });
    };
    $('#later').onclick = function () {
      obnovaSmaz();
      boot();
    };
  }
}
