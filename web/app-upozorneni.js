/* DovoApp – Upozornění do telefonu (Web Push): zapnutí na zařízení, osobní volby, zkušební upozornění.
 * Soubory app-*.js se načítají postupně (index.html) a sdílejí globální rozsah; app.js aplikaci spustí. */
'use strict';

/* V zařízení se pamatuje jen to, kdo si tu upozornění zapnul (dt_upo = e-mail) – po novém přihlášení téže osoby se obnoví sama. */
function upoPodpora() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}
function upoIphone() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}
function upoBajty(s) {
  var b = atob((s + '==='.slice((s.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/')),
    o = new Uint8Array(b.length);
  for (var i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
  return o;
}
function upoJa() {
  return String((S.me && S.me.user && S.me.user.email) || '').toLowerCase();
}
function upoRegistrace() {
  return navigator.serviceWorker.getRegistration().then(function (r) {
    if (!r) throw new Error('Aplikace se ještě připravuje. Zavřete ji, otevřete a zkuste to znovu.');
    return navigator.serviceWorker.ready;
  });
}
/* Odběr tohoto zařízení pro klíč serveru (starý odběr k jinému klíči se zruší) a jeho uložení na server. */
function upoPrihlas(klic) {
  return upoRegistrace().then(function (reg) {
    return reg.pushManager
      .getSubscription()
      .then(function (sub) {
        if (!sub) return null;
        var k = sub.options && sub.options.applicationServerKey,
          n = upoBajty(klic),
          stejny = !k || [].every.call(new Uint8Array(k), function (x, i) { return x === n[i]; });
        return stejny
          ? sub
          : sub.unsubscribe().then(function () {
              return null;
            });
      })
      .then(function (sub) {
        return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: upoBajty(klic) });
      })
      .then(function (sub) {
        return call('upozorneniNastav', { op: 'zapnout', sub: sub.toJSON() });
      })
      .then(function (r) {
        store.set('dt_upo', upoJa());
        if (S.me && S.me.upo) S.me.upo.zarizeni = r.zarizeni;
        return r;
      });
  });
}
function upoOdhlas() {
  store.set('dt_upo', null);
  if (S.me && S.me.upo) S.me.upo.zarizeni = '';
  return call('upozorneniNastav', { op: 'vypnout' }).then(function () {
    return upoRegistrace()
      .then(function (reg) {
        return reg.pushManager.getSubscription();
      })
      .then(function (sub) {
        return sub && sub.unsubscribe();
      })
      .catch(function () {});
  });
}
/* Po startu: telefon může odběr sám vyměnit nebo se osoba znovu přihlásila → potichu obnovit, jen když to dřív zapnula. */
function upoObnov() {
  if (!S.me || !S.me.upo || !upoPodpora() || Notification.permission !== 'granted' || store.get('dt_upo') !== upoJa()) return;
  upoRegistrace()
    .then(function (reg) {
      return reg.pushManager.getSubscription();
    })
    .then(function (sub) {
      if (sub && S.me.upo.zarizeni && sub.endpoint.slice(-24) === S.me.upo.zarizeni) return;
      return call('upozorneni').then(function (n) {
        return upoPrihlas(n.klic);
      });
    })
    .catch(function () {
      /* příště znovu */
    });
}

function upozorneniSheet() {
  loadingSheet('Upozornění');
  call('upozorneni')
    .then(upoRender)
    .catch(function (e) {
      sheetBody('<h3>Upozornění</h3><div class="err">' + esc(e.message) + '</div>');
    });
}
function upoRender(n) {
  var podpora = upoPodpora(),
    zakazano = podpora && Notification.permission === 'denied',
    zap = podpora && !!n.zarizeni && Notification.permission === 'granted';
  var navod = !podpora
    ? upoIphone()
      ? 'Na iPhonu fungují upozornění jen v aplikaci přidané na plochu (iOS 16.4 a novější). V Safari klepněte na Sdílet → Přidat na plochu, otevřete DovoApp z ikony na ploše a vraťte se sem.'
      : 'Tento prohlížeč upozornění nepodporuje. Na Androidu otevřete DovoApp v Chromu.'
    : zakazano
      ? 'Upozornění máte pro DovoApp zakázaná. Povolte je v nastavení telefonu (Oznámení → DovoApp, u Androidu případně v nastavení webu v Chromu) a otevřete tento panel znovu.'
      : '';
  sheetBody(
    '<h3>Upozornění</h3><div class="sh-sub">Přijdou do tohoto telefonu i na zamčenou obrazovku. Důvod nepřítomnosti se v nich neukazuje.</div>' +
      (navod ? '<div class="note">' + esc(navod) + '</div>' : '') +
      (podpora && !zakazano
        ? zap
          ? '<div class="note">Na tomto zařízení jsou upozornění zapnutá.</div><div class="row2"><button class="btn sec" id="upoVyp">Vypnout</button><button class="btn" id="upoTest">Poslat zkušební</button></div>'
          : '<button class="btn block mt" id="upoZap">Zapnout na tomto zařízení</button>'
        : '') +
      '<div class="grp">Co chci dostávat</div>' +
      n.druhy
        .map(function (d) {
          return (
            '<label class="volba"><span><b>' +
            esc(d.nazev) +
            '</b><small>' +
            esc(d.popis) +
            '</small></span><input type="checkbox" role="switch" data-upo="' +
            esc(d.id) +
            '"' +
            (d.zap ? ' checked' : '') +
            '></label>'
          );
        })
        .join('') +
      '<div class="muted" style="font-size:13px;margin-top:10px">Volby platí pro všechna vaše zařízení. Změny udělané přímo v tabulkách upozornění neposílají.</div>' +
      '<div id="upoMsg"></div>'
  );
  var chyba = function (e) {
    if ($('#upoMsg')) $('#upoMsg').innerHTML = '<div class="err">' + esc(e.message || e) + '</div>';
  };
  if ($('#upoZap'))
    $('#upoZap').onclick = function () {
      var b = this;
      b.disabled = true;
      b.textContent = 'Zapínám…';
      // O povolení se smí požádat jen přímo z klepnutí (požadavek iPhonu), proto hned tady.
      Promise.resolve(Notification.requestPermission())
        .then(function (p) {
          if (p !== 'granted') throw new Error('Telefon upozornění nepovolil. Povolte je v nastavení telefonu a zkuste to znovu.');
          return upoPrihlas(n.klic);
        })
        .then(function () {
          toast('Upozornění zapnuta');
          upozorneniSheet();
        })
        .catch(function (e) {
          b.disabled = false;
          b.textContent = 'Zapnout na tomto zařízení';
          chyba(e);
        });
    };
  if ($('#upoVyp'))
    $('#upoVyp').onclick = function () {
      this.disabled = true;
      upoOdhlas()
        .then(function () {
          toast('Upozornění na tomto zařízení vypnuta');
          upozorneniSheet();
        })
        .catch(chyba);
    };
  if ($('#upoTest'))
    $('#upoTest').onclick = function () {
      var b = this;
      b.disabled = true;
      call('upozorneniNastav', { op: 'zkouska' })
        .then(function () {
          toast('Zkušební upozornění odesláno');
        })
        .catch(chyba)
        .then(function () {
          b.disabled = false;
        });
    };
  Array.prototype.forEach.call(document.querySelectorAll('[data-upo]'), function (i) {
    i.onchange = function () {
      i.disabled = true;
      call('upozorneniNastav', { op: 'volba', druh: i.getAttribute('data-upo'), zap: i.checked })
        .catch(function (e) {
          i.checked = !i.checked;
          chyba(e);
        })
        .then(function () {
          i.disabled = false;
        });
    };
  });
}

/* Klepnutí na upozornění při otevřené aplikaci: ukázat Moje s čerstvými daty (rozepsaný formulář se nezavírá). */
if ('serviceWorker' in navigator)
  navigator.serviceWorker.addEventListener('message', function (e) {
    if (e.data !== 'upozorneni' || !S.me || S.vymeny === 'nova' || ($('#sheet-root') && $('#sheet-root').innerHTML)) return;
    go('moje');
  });
