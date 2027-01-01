/* DovoApp – Rámec: záložky, hlavička, přepínání obrazovek, start, automatická aktualizace.
 * Soubory app-*.js se načítají postupně (index.html) a sdílejí globální rozsah; app.js aplikaci spustí. */
'use strict';

/* ---------- rámec ---------- */
function tabs() {
  var t = [
    ['moje', 'Moje', I.me],
    ['smena', 'Směna', I.crew],
    ['mesic', 'Měsíc', I.cal]
  ];
  if (S.me.perms.commander) t.push(['velitel', 'Velitel', I.alert]);
  return t;
}
function shell(title, sub) {
  var u = S.me.user;
  var bar = PREVIEW
    ? 'Náhled s vymyšlenými daty · dnešek je v demu ' + cz(S.me.today) + ' ' + S.me.year
    : S.me.notice || '';
  $('#app').innerHTML =
    (bar ? '<div class="preview-bar">' + esc(bar) + '</div>' : '') +
    '<header class="top"><div class="grow"><h1 id="ttl">' +
    esc(title) +
    '</h1><div class="sub" id="sub">' +
    esc(sub || '') +
    '</div></div>' +
    '<button class="avatar" id="acct" aria-label="Účet" style="position:relative">' +
    esc(initials(u.name)) +
    (newsUnseen()
      ? '<span id="newsDot" title="Novinky" style="position:absolute;top:0;right:0;width:10px;height:10px;border-radius:50%;background:var(--accent);border:2px solid var(--bg,#fff)"></span>'
      : '') +
    '</button></header>' +
    '<main id="main"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></main>' +
    '<nav class="nav"><div class="in">' +
    tabs()
      .map(function (t) {
        return (
          '<button data-tab="' +
          t[0] +
          '" class="' +
          (S.tab === t[0] ? 'on' : '') +
          '">' +
          t[2] +
          '<span>' +
          t[1] +
          '</span></button>'
        );
      })
      .join('') +
    '</div></nav>';
  Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
    b.onclick = function () {
      S.vymeny = '';
      window.SWTEXT = '';
      go(b.getAttribute('data-tab'));
    };
  });
  $('#acct').onclick = accountSheet;
}
function setHead(t, s) {
  $('#ttl').textContent = t;
  $('#sub').textContent = s || '';
}
function fail(e) {
  var m = $('#main');
  if (!m) return toast(e.message || e);
  m.innerHTML =
    '<div class="err">' +
    esc(e.message || e) +
    '</div><button class="btn sec block mt" id="retryView">Zkusit znovu</button>';
  $('#retryView').onclick = function () {
    go(S.tab);
  };
}

function go(tab) {
  if (S.me && S.tab !== tab && tab === 'smena' && !S.keepDate) S.date = S.me.nextOwn || S.me.today;
  S.keepDate = false;
  if (S.me && S.tab !== tab && tab === 'mesic' && !S.keepYm) S.ym = S.me.today.slice(0, 7);
  S.keepYm = false;
  if (tab !== 'moje') S.vymeny = '';
  S.tab = tab;
  var titles = { moje: 'Moje', smena: 'Směna', mesic: 'Měsíc', velitel: 'Přehled velitele' };
  shell(titles[tab], '');
  ({ moje: viewMe, smena: viewDay, mesic: viewMonth, velitel: viewCmd })[tab]();
}

function boot() {
  applyTheme();
  var obnova = obnovaNacti();
  if (!S.token) return obnova && obnova.krok === 'kod' ? renderLogin(obnova.e, '', 'code2') : renderLogin();
  if (obnova && obnova.krok === 'heslo') return renderLogin(obnova.e, '', 'setpwd');
  $('#app').innerHTML =
    '<main style="padding-top:40px"><div class="skeleton"></div><div class="skeleton"></div></main>';
  call('me')
    .then(function (me) {
      S.me = me;
      if (S.tab === 'moje') S.meBoot = me; // viewMe ho použije místo dalšího volání
      S.date = S.date || me.today;
      S.station = S.station || me.user.station;
      S.cmd = S.cmd || me.user.station;
      S.ym = S.ym || me.today.slice(0, 7);
      S.date = S.date || me.nextOwn || me.today;
      S.shift = S.shift || (['A', 'B', 'C'].indexOf(me.user.shift) >= 0 ? me.user.shift : 'A');
      go(S.tab);
      upoObnov();
    })
    .catch(function (e) {
      if (!S.token) return; // neplatné přihlášení už vyřešil call() (přihlašovací obrazovka)
      // Výpadek spojení neznamená odhlášení: nabídnout nový pokus, token zůstává.
      $('#app').innerHTML =
        '<main style="padding-top:40px"><div class="err">' +
        esc(e.message || e) +
        '</div><button class="btn block mt" id="retryBoot">Zkusit znovu</button></main>';
      $('#retryBoot').onclick = boot;
    });
}

/* ---------- aktualizace aplikace ----------
 * Při spuštění, po návratu do aplikace a každých 30 min se porovná verze běžící aplikace (verze.js) s verzí na serveru (verze.json).
 * Novější verze se načte sama, pokud není otevřený formulář; jinak se nahoře ukáže pruh s tlačítkem „Aktualizovat“. */
var BUILD = window.DOVOAPP_BUILD || 'dev',
  updChecked = 0;
function reloadForUpdate(nova) {
  try {
    sessionStorage.setItem('dt_upd', nova);
  } catch (e) {}
  try {
    navigator.serviceWorker &&
      navigator.serviceWorker.getRegistration().then(function (r) {
        if (r) r.update();
      });
  } catch (e) {}
  location.reload();
}
function updateBar(nova) {
  if ($('#updbar')) return;
  var d = document.createElement('div');
  d.id = 'updbar';
  d.style.cssText =
    'position:fixed;left:0;right:0;top:0;z-index:60;background:var(--accent);color:#fff;padding:10px 14px;padding-top:calc(10px + env(safe-area-inset-top));display:flex;gap:10px;align-items:center;justify-content:space-between;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,.25)';
  d.innerHTML =
    '<span>Je k dispozici nová verze aplikace.</span><button class="pill" id="updgo" style="background:#fff;color:var(--accent);border:0;font-weight:600">Aktualizovat</button>';
  document.body.appendChild(d);
  $('#updgo').onclick = function () {
    reloadForUpdate(nova);
  };
}
function checkUpdate(force) {
  if (BUILD === 'dev' || location.protocol === 'file:') return;
  if (!force && Date.now() - updChecked < 60000) return;
  updChecked = Date.now();
  fetch('verze.json?t=' + Date.now(), { cache: 'no-store' })
    .then(function (r) {
      return r.ok ? r.json() : null;
    })
    .then(function (j) {
      if (!j || !j.build || j.build === BUILD) return;
      var uz = '';
      try {
        uz = sessionStorage.getItem('dt_upd') || '';
      } catch (e) {}
      // Rozepsaný formulář = otevřený panel nebo obnova hesla (žádost o kód, kód, nové heslo) nebo nová žádost o výměnu.
      var formular = ($('#sheet-root') && $('#sheet-root').innerHTML) || $('#send') || $('#code') || $('#p1') || S.vymeny === 'nova';
      if (uz === j.build || formular) {
        updateBar(j.build);
        return;
      } // už jsme jednou načítali (soubory se ještě šíří) nebo je rozepsaný formulář
      toast('Načítám novou verzi aplikace…');
      setTimeout(function () {
        reloadForUpdate(j.build);
      }, 800);
    })
    .catch(function () {
      /* bez sítě se nic nekontroluje */
    });
}
setInterval(function () {
  if (!document.hidden) checkUpdate();
}, 30 * 60000);

// Po návratu do aplikace (odemčení, přepnutí zpět) po více než minutě obnovit data – pokud není otevřený formulář.
var hiddenAt = 0;
document.addEventListener('visibilitychange', function () {
  if (document.hidden) {
    hiddenAt = Date.now();
    return;
  }
  checkUpdate();
  if (!hiddenAt || Date.now() - hiddenAt < 60000) return;
  hiddenAt = 0;
  if (!S.token) return;
  if ($('#sheet-root') && $('#sheet-root').innerHTML) return;
  if (S.vymeny === 'nova') return; // rozepsaná žádost o výměnu
  if (!S.me || !$('#main')) boot();
  else go(S.tab);
});

/* Obnovit z tabulek (P1): server znovu načte SPRÁVCE a soubory směn stanice; pak se obrazovka překreslí. */
function obnovitZTabulek(station) {
  var b = $('#btnObnovit');
  if (b) {
    b.disabled = true;
    b.textContent = 'Načítám z tabulek…';
  }
  toast('Načítám aktuální data z tabulek…');
  call('obnovit', { station: station || '' })
    .then(function () {
      toast('Data obnovena z tabulek');
      go(S.tab);
    })
    .catch(function (e) {
      toast(e.message || String(e));
      if (b) {
        b.disabled = false;
        b.textContent = '↻ Obnovit z tabulek';
      }
    });
}
