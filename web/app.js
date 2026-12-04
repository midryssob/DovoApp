/* DovoApp – rozhraní (mobil první). Veškerá data a kontroly jdou přes server (api.js → JSON API v Apps Scriptu). */
(function () {
  'use strict';
  var PREVIEW = !(window.google && google.script && google.script.run);
  var PREF = (window.DOVOAPP_CONFIG && window.DOVOAPP_CONFIG.klicUloziste) || ''; // vývoj a provoz na stejné doméně mají oddělené přihlášení
  var store = {
    get: function (k) { try { return localStorage.getItem(PREF + k); } catch (e) { return null; } },
    set: function (k, v) { try { if (v == null) localStorage.removeItem(PREF + k); else localStorage.setItem(PREF + k, v); } catch (e) { } }
  };
  var S = { token: store.get('dt_token'), me: null, tab: 'moje', date: null, station: null, ym: null, shift: null, cmd: null, theme: store.get('dt_theme') || 'auto' };
  var MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
  var WD = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
  var GROUPS = [['Dovolená', 'Dovolená'], ['Svátek', 'Svátky'], ['Nepřítomnost', 'Nepřítomnost'], ['Mimořádná přítomnost', 'Mimo směnu – celý den'], ['Přeřazení směny', 'Slouží na jiné směně'], ['Přeřazení', 'Přeřazení na stanici']];
  var I = {
    me: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    crew: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.5.8 2.5 2.6 3 5.2"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 4v5c0 5-3.8 8.3-9 9-5.2-.7-9-4-9-9V7z"/><path d="M12 8v5M12 16.5v.5"/></svg>',
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    star: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/></svg>'
  };

  /* ---------- pomocné ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { return String(Math.round(v * 10) / 10).replace('.', ','); }
  function hrs(v) { v = +v || 0; return (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v)) + ' h'; }
  function fpdCls(v) { v = Math.abs(+v || 0); return v >= 32 ? 'crit' : v >= 16 ? 'warn' : ''; }
  function pd(s) { var p = s.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function fd(d) { return d.toISOString().slice(0, 10); }
  function addDays(s, n) { var d = pd(s); d.setUTCDate(d.getUTCDate() + n); return fd(d); }
  function cz(s) { var p = s.split('-'); return (+p[2]) + '. ' + (+p[1]) + '.'; }
  function czd(s) { return WD[(pd(s).getUTCDay() + 6) % 7] + ' ' + cz(s); }
  function ymLabel(ym) { var p = ym.split('-'); var m = MONTHS[+p[1] - 1]; return m.charAt(0).toUpperCase() + m.slice(1) + ' ' + p[0]; }
  function ymAdd(ym, n) { var p = ym.split('-'); var d = new Date(Date.UTC(+p[0], +p[1] - 1 + n, 1)); return fd(d).slice(0, 7); }
  function nameParts(n) { return String(n).split(',')[0].split(/\s+/).filter(Boolean); }
  function firstName(n) { var p = nameParts(n); return p[1] || p[0] || ''; }
  function initials(n) { var p = nameParts(n); return ((p[1] || '').charAt(0) + (p[0] || '').charAt(0)).toUpperCase(); }
  function shortName(n) { var p = nameParts(n); return p[0] + (p[1] ? ' ' + p[1].charAt(0) + '.' : ''); }
  function quals(q) {
    var o = [];
    if (q.vel) o.push('<span class="v">V</span>'); else if (q.zv) o.push('<span class="v">ZV</span>');
    if (q.str) o.push('<span class="s">S</span>'); else if (q.zs) o.push('<span class="s">ZS</span>');
    if (q.lez) o.push('<span class="l">L</span>');
    return o.length ? '<span class="q">' + o.join('') + '</span>' : '';
  }
  function statusPill(st) { return '<span class="pill ' + (st === 'OK' ? 'ok' : st === 'NAD MAXIMEM' ? 'warn' : 'crit') + '"><span class="dot"></span>' + esc(st === 'OK' ? 'V pořádku' : st === 'POD MINIMEM' ? 'Pod minimem' : 'Nad maximem') + '</span>'; }
  function $(sel) { return document.querySelector(sel); }
  var toastT;
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.className = 'show'; clearTimeout(toastT); toastT = setTimeout(function () { t.className = ''; }, 2600); }

  function call(action, args) {
    return new Promise(function (resolve, reject) {
      var req = { token: S.token, action: action, args: args || {} };
      // Po 4 s bez odpovědi dát vědět, že se čeká na server (studený start Apps Scriptu).
      var waitT = PREVIEW ? null : setTimeout(function () { toast('Server se probouzí, chvilku strpení…'); }, 4000);
      var res0 = resolve, rej0 = reject;
      resolve = function (v) { clearTimeout(waitT); res0(v); };
      reject = function (e) { clearTimeout(waitT); rej0(e); };
      function done(r) {
        if (r && r.ok) return resolve(r.data);
        if (r && r.auth) { S.token = null; store.set('dt_token', null); if (window.DovoPwa) DovoPwa.poOdhlaseni(); renderLogin('', r.error); }
        reject(new Error(r && r.error ? r.error : 'Neočekávaná chyba.'));
      }
      if (!PREVIEW) google.script.run.withSuccessHandler(done).withFailureHandler(function (e) { reject(new Error(e && e.message ? e.message : 'Spojení se serverem selhalo.')); }).api(req);
      else window.MockApi.api(req).then(done, reject);
    });
  }

  function applyTheme() {
    var dark = S.theme === 'dark' || (S.theme === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }

  /* ---------- přihlášení ---------- */
  function pwdFields(id1, id2) {
    return '<label class="f" for="' + id1 + '">Nové heslo (alespoň 8 znaků)</label><input id="' + id1 + '" class="inp" type="password" autocomplete="new-password">' +
      '<label class="f" for="' + id2 + '">Heslo znovu</label><input id="' + id2 + '" class="inp" type="password" autocomplete="new-password">';
  }
  function pwdValue(id1, id2) {
    var a = $('#' + id1).value, b = $('#' + id2).value;
    if (a.length < 8) throw new Error('Heslo musí mít alespoň 8 znaků.');
    if (a !== b) throw new Error('Hesla se neshodují.');
    return a;
  }
  /* mode: 'login' (e-mail + heslo) · 'code1' (žádost o kód) · 'code2' (zadání kódu) · 'setpwd' (nastavení hesla) */
  function renderLogin(email, msg, mode, preview) {
    closeSheet();
    mode = mode || 'login';
    var demo = PREVIEW && mode === 'login' ? '<div class="note">Náhled s vymyšlenými daty. Rychlé přihlášení bez hesla:</div>' +
      '<div class="demo-users">' + window.MockApi.users.map(function (u) {
        return '<button class="btn sec block" data-demo="' + esc(u.email) + '">' + esc(u.role) + ' <span class="muted">– ' + esc(u.label) + '</span></button>';
      }).join('') + '</div>' : '';
    var body;
    if (mode === 'login') {
      body = '<label class="f" for="email">E-mail z evidence</label><input id="email" class="inp" type="email" inputmode="email" autocomplete="username" placeholder="jmeno@example.com" value="' + esc(email || '') + '">' +
        '<label class="f" for="pwd">Heslo</label><input id="pwd" class="inp" type="password" autocomplete="current-password">' +
        '<button id="go" class="btn block mt">Přihlásit</button><button id="nopwd" class="btn ghost block mt">Nemám heslo / zapomněl jsem</button>' + demo;
    } else if (mode === 'code1') {
      body = '<p class="muted" style="margin:0 0 4px">Pošleme vám ověřovací kód. Po jeho zadání si nastavíte nové heslo.</p>' +
        '<label class="f" for="email">E-mail z evidence</label><input id="email" class="inp" type="email" inputmode="email" autocomplete="email" placeholder="jmeno@example.com" value="' + esc(email || '') + '">' +
        '<button id="send" class="btn block mt">Poslat ověřovací kód</button><button id="back" class="btn ghost block mt">Zpět na přihlášení</button>';
    } else if (mode === 'code2') {
      body = '<p class="muted" style="margin:0 0 4px">Kód jsme poslali na <b>' + esc(email) + '</b>, pokud je adresa v evidenci. Platí 10 minut.</p>' +
        (preview ? '<div class="note">Náhled: kód je <b>' + esc(preview) + '</b></div>' : '') +
        '<label class="f" for="code">Ověřovací kód</label><input id="code" class="inp code-inp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••">' +
        '<button id="go" class="btn block mt">Ověřit</button><button id="back" class="btn ghost block mt">Jiný e-mail</button>';
    } else {
      body = '<p class="muted" style="margin:0 0 4px">Ověřeno. Nastavte si heslo, příště se přihlásíte jen e-mailem a heslem. Na tomto zařízení zůstanete přihlášeni.</p>' +
        pwdFields('p1', 'p2') + '<button id="save" class="btn block mt">Uložit heslo</button><button id="later" class="btn ghost block mt">Nastavit později</button>';
    }
    $('#app').innerHTML = '<div class="login"><div class="card"><div class="brand"><img class="mark" src="ikony/znak-144.png" alt="" width="56" height="56"><div><h1>DovoApp</h1><p>Směny, FPD, dovolené a svátky</p></div></div>' +
      body + (msg ? '<div class="err">' + esc(msg) + '</div>' : '') + '</div></div>';
    function keep(t) { S.token = t; store.set('dt_token', t); }
    if (mode === 'login') {
      var login = function () {
        var em = $('#email').value.trim(); $('#go').disabled = true;
        call('login', { email: em, password: $('#pwd').value }).then(function (r) { keep(r.token); boot(); })
          .catch(function (e) { renderLogin(em, e.message); });
      };
      $('#go').onclick = login;
      $('#pwd').onkeyup = function (e) { if (e.key === 'Enter') login(); };
      $('#nopwd').onclick = function () { renderLogin($('#email').value.trim(), '', 'code1'); };
      (email ? $('#pwd') : $('#email')).focus();
      Array.prototype.forEach.call(document.querySelectorAll('[data-demo]'), function (b) {
        b.onclick = function () {
          var em = b.getAttribute('data-demo');
          call('requestCode', { email: em }).then(function (r) { return call('verifyCode', { email: em, code: r.previewCode }); })
            .then(function (r) { keep(r.token); boot(); }).catch(function (e) { renderLogin(em, e.message); });
        };
      });
    } else if (mode === 'code1') {
      var send = function () {
        var em = $('#email').value.trim(); $('#send').disabled = true;
        call('requestCode', { email: em }).then(function (r) { renderLogin(em, '', 'code2', r.previewCode); })
          .catch(function (e) { renderLogin(em, e.message, 'code1'); });
      };
      $('#send').onclick = send;
      $('#email').onkeyup = function (e) { if (e.key === 'Enter') send(); };
      $('#back').onclick = function () { renderLogin($('#email').value.trim()); };
    } else if (mode === 'code2') {
      var c = $('#code'); c.focus();
      var go = function () {
        $('#go').disabled = true;
        call('verifyCode', { email: email, code: c.value }).then(function (r) { keep(r.token); renderLogin(email, '', 'setpwd'); })
          .catch(function (e) { renderLogin(email, e.message, 'code2', preview); });
      };
      $('#go').onclick = go;
      c.onkeyup = function (e) { if (e.key === 'Enter') go(); };
      c.oninput = function () { c.value = c.value.replace(/\D/g, ''); if (c.value.length === 6) go(); };
      $('#back').onclick = function () { renderLogin(email, '', 'code1'); };
    } else {
      $('#p1').focus();
      $('#save').onclick = function () {
        var pw; try { pw = pwdValue('p1', 'p2'); } catch (e) { return renderLogin(email, e.message, 'setpwd'); }
        $('#save').disabled = true;
        call('setPassword', { password: pw }).then(function () { toast('Heslo uloženo'); boot(); })
          .catch(function (e) { renderLogin(email, e.message, 'setpwd'); });
      };
      $('#later').onclick = function () { boot(); };
    }
  }

  /* ---------- rámec ---------- */
  function tabs() {
    var t = [['moje', 'Moje', I.me], ['smena', 'Směna', I.crew], ['mesic', 'Měsíc', I.cal]];
    if (S.me.perms.commander) t.push(['velitel', 'Velitel', I.alert]);
    return t;
  }
  function shell(title, sub) {
    var u = S.me.user;
    var bar = PREVIEW ? 'Náhled s vymyšlenými daty · dnešek je v demu ' + cz(S.me.today) + ' ' + S.me.year : (S.me.notice || '');
    $('#app').innerHTML = (bar ? '<div class="preview-bar">' + esc(bar) + '</div>' : '') +
      '<header class="top"><div class="grow"><h1 id="ttl">' + esc(title) + '</h1><div class="sub" id="sub">' + esc(sub || '') + '</div></div>' +
      '<button class="avatar" id="acct" aria-label="Účet" style="position:relative">' + esc(initials(u.name)) + (newsUnseen() ? '<span id="newsDot" title="Novinky" style="position:absolute;top:0;right:0;width:10px;height:10px;border-radius:50%;background:var(--accent);border:2px solid var(--bg,#fff)"></span>' : '') + '</button></header>' +
      '<main id="main"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></main>' +
      '<nav class="nav"><div class="in">' + tabs().map(function (t) {
        return '<button data-tab="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '">' + t[2] + '<span>' + t[1] + '</span></button>';
      }).join('') + '</div></nav>';
    Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) { b.onclick = function () { go(b.getAttribute('data-tab')); }; });
    $('#acct').onclick = accountSheet;
  }
  function setHead(t, s) { $('#ttl').textContent = t; $('#sub').textContent = s || ''; }
  function fail(e) { var m = $('#main'); if (!m) return toast(e.message || e); m.innerHTML = '<div class="err">' + esc(e.message || e) + '</div><button class="btn sec block mt" id="retryView">Zkusit znovu</button>'; $('#retryView').onclick = function () { go(S.tab); }; }

  function go(tab) {
      if (S.me && S.tab !== tab && tab === 'smena' && !S.keepDate) S.date = S.me.nextOwn || S.me.today; S.keepDate = false;
      if (S.me && S.tab !== tab && tab === 'mesic' && !S.keepYm) S.ym = S.me.today.slice(0, 7); S.keepYm = false;
    S.tab = tab;
    var titles = { moje: 'Moje', smena: 'Směna', mesic: 'Měsíc', velitel: 'Přehled velitele' };
    shell(titles[tab], '');
    ({ moje: viewMe, smena: viewDay, mesic: viewMonth, velitel: viewCmd })[tab]();
  }

  function boot() {
    applyTheme();
    if (!S.token) return renderLogin();
    $('#app').innerHTML = '<main style="padding-top:40px"><div class="skeleton"></div><div class="skeleton"></div></main>';
    call('me').then(function (me) {
      S.me = me; S.date = S.date || me.today; S.station = S.station || me.user.station; S.cmd = S.cmd || me.user.station;
      S.ym = S.ym || me.today.slice(0, 7); S.date = S.date || me.nextOwn || me.today; S.shift = S.shift || (['A', 'B', 'C'].indexOf(me.user.shift) >= 0 ? me.user.shift : 'A');
      go(S.tab);
    }).catch(function (e) {
      if (!S.token) return; // neplatné přihlášení už vyřešil call() (přihlašovací obrazovka)
      // Výpadek spojení neznamená odhlášení: nabídnout nový pokus, token zůstává.
      $('#app').innerHTML = '<main style="padding-top:40px"><div class="err">' + esc(e.message || e) + '</div><button class="btn block mt" id="retryBoot">Zkusit znovu</button></main>';
      $('#retryBoot').onclick = boot;
    });
  }

  /* ---------- aktualizace aplikace ----------
   * Při spuštění, po návratu do aplikace a každých 30 min se porovná verze běžící aplikace (verze.js) s verzí na serveru (verze.json).
   * Novější verze se načte sama, pokud není otevřený formulář; jinak se nahoře ukáže pruh s tlačítkem „Aktualizovat“. */
  var BUILD = window.DOVOAPP_BUILD || 'dev', updChecked = 0;
  function reloadForUpdate(nova) {
    try { sessionStorage.setItem('dt_upd', nova); } catch (e) { }
    try { navigator.serviceWorker && navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update(); }); } catch (e) { }
    location.reload();
  }
  function updateBar(nova) {
    if ($('#updbar')) return;
    var d = document.createElement('div');
    d.id = 'updbar';
    d.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:60;background:var(--accent);color:#fff;padding:10px 14px;padding-top:calc(10px + env(safe-area-inset-top));display:flex;gap:10px;align-items:center;justify-content:space-between;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,.25)';
    d.innerHTML = '<span>Je k dispozici nová verze aplikace.</span><button class="pill" id="updgo" style="background:#fff;color:var(--accent);border:0;font-weight:600">Aktualizovat</button>';
    document.body.appendChild(d);
    $('#updgo').onclick = function () { reloadForUpdate(nova); };
  }
  function checkUpdate(force) {
    if (BUILD === 'dev' || location.protocol === 'file:') return;
    if (!force && Date.now() - updChecked < 60000) return;
    updChecked = Date.now();
    fetch('verze.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.build || j.build === BUILD) return;
      var uz = ''; try { uz = sessionStorage.getItem('dt_upd') || ''; } catch (e) { }
      var formular = $('#sheet-root') && $('#sheet-root').innerHTML;
      if (uz === j.build || formular) { updateBar(j.build); return; } // už jsme jednou načítali (soubory se ještě šíří) nebo je rozepsaný formulář
      toast('Načítám novou verzi aplikace…');
      setTimeout(function () { reloadForUpdate(j.build); }, 800);
    }).catch(function () { /* bez sítě se nic nekontroluje */ });
  }
  setInterval(function () { if (!document.hidden) checkUpdate(); }, 30 * 60000);

  // Po návratu do aplikace (odemčení, přepnutí zpět) po více než minutě obnovit data – pokud není otevřený formulář.
  var hiddenAt = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    checkUpdate();
    if (!hiddenAt || Date.now() - hiddenAt < 60000) return;
    hiddenAt = 0;
    if (!S.token) return;
    if ($('#sheet-root') && $('#sheet-root').innerHTML) return;
    if (!S.me || !$('#main')) boot(); else go(S.tab);
  });

  /* ---------- Moje ---------- */
  function reqsHtml(reqs) {
    if (!reqs || !reqs.length) return '';
    return '<h2 class="sec">Žádosti o doplnění (' + reqs.length + ')</h2><div class="list">' + reqs.map(function (q) {
      var title = q.incoming ? 'Chtějí doplnit ' + q.forStation + ' · ' + q.forShift : 'Moje žádost: ze ' + q.srcStation + ' · ' + q.srcShift;
      var sub = (q.incoming ? 'od ' + q.by : 'pro ' + q.forStation + ' · ' + q.forShift) + (q.note ? ' · ' + q.note : '') + ' · ' + czd(q.date);
      var right = q.canDecide ? '<div class="end"><button class="pill accent" data-req="' + esc(q.id) + '">Vybrat</button> <button class="pill" data-rej="' + esc(q.id) + '">Zamítnout</button></div>' : '<div class="end"><span class="pill info">čeká</span></div>';
      return '<div class="item"><div class="main"><div class="t">' + esc(title) + '</div><div class="s">' + esc(sub) + '</div></div>' + right + '</div>';
    }).join('') + '</div>';
  }
  function bindReqs(reqs) {
    window.REQMAP = {}; (reqs || []).forEach(function (q) { window.REQMAP[q.id] = q; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-req]'), function (b) { b.onclick = function () { var q = window.REQMAP[b.getAttribute('data-req')]; fillSheet({ date: q.date, station: q.forStation, shift: q.forShift, day: czd(q.date) }, q.id, q.srcStation, q.srcShift); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-rej]'), function (b) { b.onclick = function () { call('reqDecide', { id: b.getAttribute('data-rej'), decision: 'reject' }).then(function () { toast('Žádost zamítnuta'); go(S.tab); }).catch(function (e) { toast(e.message); }); }; });
  }
  /* Zrušení převzaté nebo schválené výměny: dvě klepnutí (u schválené se smažou i zápisy v tabulce). */
  function bindSwapCancel2(after) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-scancel2]'), function (b) {
      b.onclick = function () {
        if (!b.getAttribute('data-arm')) { b.setAttribute('data-arm', '1'); b.textContent = 'Opravdu zrušit?'; b.classList.add('accent'); return; }
        b.disabled = true;
        call('swapCancel', { id: b.getAttribute('data-scancel2') }).then(function (r) {
          toast('Výměna zrušena' + (r && r.removed && r.removed.length ? ' – odstraněno z tabulky: ' + r.removed.map(shortName).join(', ') : '') + (r && r.errors && r.errors.length ? ' (' + r.errors.join('; ') + ')' : ''));
          after();
        }).catch(function (e) { toast(e.message); b.disabled = false; });
      };
    });
  }
  /* Skutečné dnešní datum v zařízení; před začátkem evidovaného roku server za „dnes“ bere 1. 1. */
  function realToday() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function isToday(ds) { return ds === realToday(); }
  function swapsHtml(list) {
    if (!list || !list.length) return '';
    return '<h2 class="sec">Výměny směn (' + list.length + ')</h2><div class="list">' + list.map(function (s) {
      var title = (s.mine ? 'Moje výměna' : 'Nabídka výměny') + ' · ' + czd(s.date) + ' → ' + s.to;
      var sub = (s.mine ? 'ze směny ' + s.from : 'z ' + s.from + (s.byName ? ' · ' + nameParts(s.byName)[0] : '')) + (s.takerName ? ' · převzal ' + nameParts(s.takerName)[0] : '') + (s.note ? ' · ' + s.note : '');
      var right;
      if (s.canTake) right = '<button class="pill accent" data-take="' + esc(s.id) + '">Převzít</button>';
      else if (s.canDecide) right = '<button class="pill accent" data-sok="' + esc(s.id) + '">Schválit</button> <button class="pill" data-srej="' + esc(s.id) + '">Zamítnout</button>';
      else if (s.canCancel && s.status === 'čeká') right = '<button class="pill" data-scancel="' + esc(s.id) + '">Zrušit</button>';
      else if (s.canCancel) right = '<span class="pill info">' + esc(s.status) + '</span> <button class="pill" data-scancel2="' + esc(s.id) + '">Zrušit výměnu</button>';
      else right = '<span class="pill info">' + esc(s.status) + '</span>';
      return '<div class="item"><div class="main"><div class="t">' + esc(title) + '</div><div class="s">' + esc(sub) + '</div></div><div class="end">' + right + '</div></div>';
    }).join('') + '</div>';
  }
  function swapFormHtml() {
    var st = ['Chrudim', 'Hlinsko', 'Seč'].map(function (x) { return '<option>' + x + '</option>'; }).join('');
    var share = window.SWTEXT ? '<div class="muted" id="swMsg" style="word-break:break-word">' + window.SWTEXT.replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</div><button class="btn block" id="swShare" type="button">Zkopírovat text pro WhatsApp</button>' : '';
    return '<div class="leave-box"><h2 class="sec">Vyměnit směnu</h2><div class="list"><div class="item" style="flex-direction:column;align-items:stretch;gap:8px">' +
      '<div style="font-weight:600">Vyměnit směnu dne:</div>' +
      '<div id="swStrip" style="display:flex;gap:6px;overflow-x:auto;padding:4px 0"></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><input type="date" id="swDate" style="flex:1;min-width:150px"><select id="swSt" style="flex:1;min-width:110px">' + st + '</select></div>' +
      '<div class="muted">Žádost se pošle na všechny ostatní směny.</div>' +
      '<label>Potřebuji<select id="swRole"><option>Kdokoliv</option><option>Velitel</option><option>Strojník</option><option>Lezec</option><option>Strojník + lezec</option><option>Velitel + lezec</option></select></label>' + '<div class="muted" style="font-size:12px">Při výběru funkce uvidí a převezme žádost jen ten, kdo ji má v evidenci (u kombinace obě).</div>' + '<label>Poznámka<input type="text" id="swNote" maxlength="200"></label>' + share +
      '<button class="btn block" id="swGo">Odeslat žádost</button></div></div></div>';
  }
  function swMonth(ym, n) { var d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'); }
  function swapCal(ym) {
    window.SWYM = ym;
    var mine = (S.me && S.me.user && S.me.user.shift) || '';
    call('month', { ym: ym }).then(function (r) {
      var days = (r && r.days) || [];
      var y = +ym.slice(0, 4), mo = +ym.slice(5, 7) - 1;
      var lead = (new Date(Date.UTC(y, mo, 1)).getUTCDay() + 6) % 7;
      var grid = 'display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin:6px 0';
      var head = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'].map(function (w) { return '<div style="text-align:center;font-size:12px;color:#666">' + w + '</div>'; }).join('');
      var cells = '';
      for (var i = 0; i < lead; i++) cells += '<div></div>';
      days.forEach(function (d) {
        var bg = d.shift === 'A' ? '#bbf7d0' : d.shift === 'C' ? '#fecaca' : '#ffffff';
        var mineDay = d.shift === mine;
        cells += '<button type="button" data-swd="' + d.date + '" style="padding:8px 0;border-radius:8px;color:#111;background:' + bg + ';border:' + (mineDay ? '2px solid #111' : '1px solid #ccc') + ';opacity:' + (mineDay ? 1 : 0.5) + ';font-weight:' + (mineDay ? 700 : 400) + '">' + (+d.date.slice(8, 10)) + '</button>';
      });
      $('#swCal').innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between"><button type="button" data-swm="-1">‹</button><b>' + ym + '</b><button type="button" data-swm="1">›</button></div>' +
        '<div style="' + grid + '">' + head + cells + '</div>' +
        '<div class="muted" style="font-size:12px">Zeleně směna A · bez barvy B · červeně směna C · tučně vaše směna (' + mine + ')</div>';
      Array.prototype.forEach.call(document.querySelectorAll('[data-swm]'), function (b) {
        b.onclick = function () { swapCal(swMonth(ym, +b.getAttribute('data-swm'))); };
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-swd]'), function (b) {
        b.onclick = function () {
          var ds = b.getAttribute('data-swd');
          var dd = days.filter(function (x) { return x.date === ds; })[0];
          if (!dd || dd.shift !== mine) { toast('Ten den neslouží vaše směna' + (dd && dd.shift ? ' (slouží ' + dd.shift + ')' : '')); return; }
          $('#swDate').value = ds;
          $('#swDateLbl').textContent = 'Vybráno: ' + czd(ds);
        };
      });
    }).catch(function (e) { toast(e.message); });
  }
  function swapStrip() {
    var el = $('#swStrip'); if (!el || !S.me) return;
    var t = String(S.me.today || ''), mine = (S.me.user && S.me.user.shift) || '';
    var y = +t.slice(0, 4), mo = +t.slice(5, 7) - 1, dd = +t.slice(8, 10);
    var nx = new Date(Date.UTC(y, mo + 1, 1)), nym = nx.getUTCFullYear() + '-' + String(nx.getUTCMonth() + 1).padStart(2, '0');
    Promise.all([call('month', { ym: t.slice(0, 7) }), call('month', { ym: nym })]).then(function (rs) {
      var map = {};
      rs.forEach(function (r) { ((r && r.days) || []).forEach(function (d) { map[d.date] = d.shift; }); });
      var html = '';
      for (var i = 0; i < 14; i++) {
        var dt = new Date(y, mo, dd + i);
        var ds = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
        var sh = map[ds] || '', mineDay = !!sh && sh === mine;
        var bg = sh === 'A' ? '#bbf7d0' : sh === 'C' ? '#fecaca' : '#ffffff';
        html += '<button type="button" data-swd2="' + ds + '" data-own="' + (mineDay ? 1 : 0) + '" style="flex:0 0 auto;min-width:52px;padding:6px 4px;border-radius:8px;color:#111;background:' + bg + ';border:' + (mineDay ? '2px solid #111' : '1px solid #ccc') + ';opacity:' + (mineDay ? 1 : 0.5) + ';font-weight:' + (mineDay ? 700 : 400) + ';font-size:12px;line-height:1.3">' + dt.getDate() + '.' + (dt.getMonth() + 1) + '.<br>' + (sh || '–') + '</button>';
      }
      el.innerHTML = html;
      Array.prototype.forEach.call(el.querySelectorAll('[data-swd2]'), function (b) {
        b.onclick = function () {
          if (b.getAttribute('data-own') !== '1') { toast('Ten den neslouží vaše směna'); return; }
          $('#swDate').value = b.getAttribute('data-swd2');
          Array.prototype.forEach.call(el.querySelectorAll('[data-swd2]'), function (x) { x.style.boxShadow = x === b ? '0 0 0 3px #1976d2' : 'none'; });
        };
      });
    }).catch(function (e) { toast(e.message); });
  }
  function bindSwaps() {
    var list = (S.me && S.me.swaps) || [];
    var act = function (attr, fn, okMsg) {
      Array.prototype.forEach.call(document.querySelectorAll('[' + attr + ']'), function (b) {
        b.onclick = function () { fn(b.getAttribute(attr)).then(function () { toast(okMsg); go(S.tab); }).catch(function (e) { toast(e.message); }); };
      });
    };
    act('data-take', function (id) { return call('swapTake', { id: id }); }, 'Výměna převzata, čeká na schválení velitelů');
    act('data-scancel', function (id) { return call('swapCancel', { id: id }); }, 'Výměna zrušena');
    bindSwapCancel2(function () { go(S.tab); });
    act('data-sok', function (id) { return call('swapDecide', { id: id, decision: 'approve' }); }, 'Schváleno');
    act('data-srej', function (id) { return call('swapDecide', { id: id, decision: 'reject' }); }, 'Zamítnuto');
    if ($('#swCal')) swapCal(window.SWYM || String((S.me && S.me.today) || '').slice(0, 7));
    swapStrip();
    var shb = $('#swShare');
    if (shb) shb.onclick = function () {
      var t = window.SWTEXT || '';
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, t.length);
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? 'Text zkopírován. Otevřete WhatsApp a vložte ho.' : 'Označte text výše a zkopírujte ho ručně.');
    };
    if (window.SWSCROLL && $('#swMsg')) { window.SWSCROLL = false; $('#swMsg').scrollIntoView({ block: 'center' }); }
    var sb = $('#swGo');
    if (sb) sb.onclick = function () {
      var d = $('#swDate').value;
      if (!d) { toast('Vyberte den'); return; }
      sb.disabled = true;
      var mineSh = (S.me && S.me.user && S.me.user.shift) || '', st = $('#swSt').value, note = $('#swNote').value, role = $('#swRole') ? $('#swRole').value : 'Kdokoliv', sent = 0;
      if (role !== 'Kdokoliv') note = 'Hledám: ' + role.toLowerCase() + (note ? '. ' + note : '');
      call('swapCreate', { date: d, station: st, shift: '*', note: note, need: role === 'Kdokoliv' ? '' : role }).then(function () { sent = 1; }, function (e) { toast(e.message); }).then(function () {
        sb.disabled = false;
        if (sent) { window.SWTEXT = ('Shánám výměnu směny dne ' + czd(d) + ' (stanice ' + st + ')' + (note ? '. ' + note : '') + '. Přihlaste se do aplikace DovoApp a žádost převezměte.'); }
        toast('Odesláno na ' + sent + ' směny'); window.SWSCROLL = !!sent; go(S.tab);
      });
    };
  }
  function swapsView(ym) {
    call('swapsApproved', { ym: ym }).then(function (r) {
      setHead('Schválené výměny', ymLabel(r.ym));
      var y = ym.slice(0, 4);
      var html = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:12px">' + MONTHS.map(function (mn, i) { var key = y + '-' + String(i + 1).padStart(2, '0'); return '<button class="pill' + (key === ym ? ' accent' : '') + '" data-ym="' + key + '" style="justify-content:center">' + esc(mn.charAt(0).toUpperCase() + mn.slice(1)) + '</button>'; }).join('') + '</div>';
      html += '<div class="muted" style="margin-bottom:8px">' + (r.shift ? 'Výměny týkající se směny ' + esc(r.shift) : 'Všechny schválené výměny') + '</div>';
      if (!r.list.length) html += '<div class="card muted">V tomto měsíci nejsou žádné schválené výměny.</div>';
      else html += '<div class="list">' + r.list.map(function (x) {
        return '<div class="item"><div class="main"><div class="t">' + esc(czd(x.date)) + ' · ' + esc(x.from) + ' ↔ ' + esc(x.to) + '</div><div class="s">' + esc(nameParts(x.byName)[0] || '') + (x.takerName ? ' · převzal ' + esc(nameParts(x.takerName)[0] || '') : '') + '</div></div>' + (x.canCancel ? '<div class="end"><button class="pill" data-scancel2="' + esc(x.id) + '">Zrušit výměnu</button></div>' : '') + '</div>';
      }).join('') + '</div>';
      html += '<div class="bar" style="margin-top:12px"><button class="btn sec block" id="swBack">Zpět na směnu</button></div>';
      $('#main').innerHTML = html;
      Array.prototype.forEach.call(document.querySelectorAll('[data-ym]'), function (btn) { btn.onclick = function () { swapsView(btn.getAttribute('data-ym')); }; });
      $('#swBack').onclick = function () { go('smena'); };
      bindSwapCancel2(function () { swapsView(ym); });
    }).catch(fail);
  }
  function viewMe() {
    call('me').then(function (m) {
      S.me = m;
      var u = m.user;
      setHead('Dobrý den, ' + firstName(u.name), [u.rank, u.station, u.shift ? 'směna ' + u.shift : '', u.role].filter(Boolean).join(' · '));
      var soon = m.lots.slice().sort(function (a, b) { return a.expires < b.expires ? -1 : 1; })[0];
      var html = '<div class="tiles">' +
        '<div class="tile ' + (+m.qcur.fpd === 0 ? 'good' : fpdCls(m.qcur.fpd)) + '" id="fpdTile" style="cursor:pointer"><div class="lab">FPD ke konci čtvrtletí · ' + esc(czd(m.qcur.date)) + '</div><div class="val">' + esc(hrs(m.qcur.fpd)) + '</div><div class="hint" id="fpdHint">podrobnosti ▾</div><div id="qrows" style="display:none;margin-top:8px">' + m.quarters.map(function (x) { return '<div>' + x.q + '. čtvrtletí · ' + esc(czd(x.date)) + ': <b>' + esc(hrs(x.fpd)) + '</b></div>'; }).join('') + '<div style="margin-top:4px">Konec roku: <b>' + esc(hrs(m.fpdEnd)) + '</b></div></div></div>' +
        '<div class="tile ' + (m.dovLeft <= 0 ? 'good' : '') + '" id="dovTile" style="cursor:pointer;"><div class="lab">Dovolená</div>' + (m.dovLeft <= 0 && m.nextLeave ? '<div class="val">' + esc(czd(m.nextLeave.date)) + '</div><div class="hint">' + esc(m.dovLeft) + ' z ' + esc(m.dovTotal) + '</div>' : '<div class="val">' + esc(m.dovLeft) + ' <small>z ' + esc(m.dovTotal) + '</small></div><div class="hint">' + (m.dovLeft <= 0 ? 'vše naplánováno' : 'zbývá naplánovat') + '</div>') + '</div>' +
        '<div class="tile ' + (+m.vzs > 0 ? 'warn' : '') + '"><div class="lab">Volno za svátek</div><div class="val">' + esc(num(m.vzs)) + ' <small>h</small></div><div class="hint">' +
        (soon ? 'propadne ' + esc(cz(soon.expires)) + ': ' + esc(num(soon.left)) + ' h' : 'nic nepropadá') + '</div></div></div>';
      if (m.lots.length) {
        html += '<h2 class="sec">Volno za svátek po položkách</h2><div class="list">' + m.lots.map(function (l) {
          return '<div class="item"><div class="main"><div class="t">' + esc(num(l.left)) + ' h ze služby ' + esc(czd(l.date)) + '</div><div class="s">čerpá se od nejstarší (FIFO)</div></div>' +
            '<div class="end"><span class="pill warn">propadne ' + esc(cz(l.expires)) + '</span></div></div>';
        }).join('') + '</div>';
      }
      html += '<h2 class="sec">Moje nejbližší služby</h2><div class="list">' + (m.next.length ? m.next.map(function (n) {
        var right = n.code ? '<span class="code">' + esc(n.code.code) + '</span>' : n.dopl ? '<span class="pill info">doplnění ' + esc(n.dopl) + '</span>' : '<span class="pill ok"><span class="dot"></span>slouží</span>';
        return '<button class="item" data-day="' + esc(n.date) + '"' + (n.dopl ? '' : ' data-sh="' + esc(u.shift) + '"') + '><div class="main"><div class="t">' + esc(n.day) + (isToday(n.date) ? ' · dnes' : '') + '</div><div class="s">' +
          esc(n.holiday ? 'svátek: ' + n.holiday : n.code ? n.code.desc : 'směna ' + u.shift) + '</div></div><div class="end">' + right + '</div></button>';
      }).join('') : '<div class="empty">Žádné služby v nejbližších týdnech.</div>') + '</div>';
      html += '<h2 class="sec">Poslední pohyby</h2><div class="list">' + (m.hist.length ? m.hist.map(function (x) {
        var parts = [];
        if (x.fpd) parts.push('FPD ' + hrs(x.fpd));
        if (x.vzs) parts.push('VZS ' + hrs(x.vzs));
        if (x.dov) parts.push('dovolená ' + x.dov + ' d');
        return '<div class="item"><div class="main"><div class="t">' + esc(x.text) + '</div><div class="s">' + esc(czd(x.date)) + '</div></div><div class="end muted">' + esc(parts.join(' · ')) + '</div></div>';
      }).join('') : '<div class="empty">Zatím žádné pohyby.</div>') + '</div>';
      html += reqsHtml(m.reqs) + swapsHtml(m.swaps) + swapFormHtml();
      html += '<div class="leave-box"><button class="btn sec block" id="btnLeave">Moje dovolená a nepřítomnost</button><div id="leaveOut"></div></div>';
      $('#main').innerHTML = html;
      bindDays();
      bindReqs(m.reqs);
      if ($('#dovTile')) $('#dovTile').onclick = function () { if (!$('#leaveOut').innerHTML) showLeave(); setTimeout(function () { $('#leaveOut').scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 400); };
      if ($('#fpdTile')) $('#fpdTile').onclick = function () { var q = $('#qrows'), open = q.style.display === 'none'; q.style.display = open ? '' : 'none'; $('#fpdHint').textContent = open ? 'sbalit ▴' : 'podrobnosti ▾'; };
      bindSwaps();
      $('#btnLeave').onclick = function () { var o = $('#leaveOut'); if (o.innerHTML) { o.innerHTML = ''; } else { showLeave(); } };
    }).catch(fail);
  }
  function leaveCal(plan, y) {
    var map = {};
    plan.forEach(function (x) { map[x.date] = x; });
    var months = '';
    for (var mo = 1; mo <= 12; mo++) {
      var ym = y + '-' + (mo < 10 ? '0' : '') + mo;
      var lead = (new Date(Date.UTC(+y, mo - 1, 1)).getUTCDay() + 6) % 7;
      var days = new Date(Date.UTC(+y, mo, 0)).getUTCDate();
      var cells = '';
      for (var i = 0; i < lead; i++) cells += '<span></span>';
      for (var d = 1; d <= days; d++) {
        var ds = ym + '-' + (d < 10 ? '0' : '') + d;
        var c = map[ds];
        cells += '<span' + (c ? ' data-ld="' + ds + '" data-ldesc="' + esc(c.desc) + '" title="' + esc(c.code) + '" style="background:' + (c.dov ? '#1976d2' : '#ef6c00') + ';color:#fff;border-radius:50%"' : '') + '>' + d + '</span>';
      }
      months += '<div style="border:1px solid #ddd;border-radius:10px;padding:8px"><div style="font-weight:700;margin-bottom:6px">' + esc(ymLabel(ym)) + '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center;font-size:12px">' + cells + '</div></div>';
    }
    return '<p class="muted" style="font-size:13px;margin:8px 0">Modře dovolená, oranžově ostatní nepřítomnost. Klepnutím na den zobrazíte, co to je, a k dovolené můžete připsat poznámku.</p><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;margin:10px 0">' + months + '</div>';
  }
  function showLeave() {
    call('leave').then(function (r) {
      var rows = r.plan.length ? r.plan.map(function (x) {
        return '<div class="item" data-ldrow="' + x.date + '"><div class="main"><div class="t">' + esc(czd(x.date)) + '</div><div class="s">' + esc(x.day) + ' · ' + esc(x.desc) + '</div>' + (x.note ? '<div class="s">📝 ' + esc(x.note) + '</div>' : '') + '</div><div class="end"><span class="code" style="background:' + (x.dov ? '#1976d2' : '#ef6c00') + ';color:#fff">' + esc(x.code) + '</span></div></div>';
      }).join('') : '<div class="empty">Zatím nemáte naplánovanou dovolenou.</div>';
      $('#leaveOut').innerHTML = '<h2 class="sec">Moje dovolená a nepřítomnost</h2>' +
        '<div class="tiles"><div class="tile ' + (r.dovLeft <= 0 ? 'good' : '') + '"><div class="lab">Zbývá naplánovat</div><div class="val">' + esc(r.dovLeft) + ' <small>z ' + esc(r.dovTotal) + '</small></div><div class="hint">vyčerpáno ' + esc(r.dovUsed) + '</div></div></div>' +
        '<div class="list">' + rows + '</div>' +
        '<div id="leaveNote" class="note mt" style="display:none;padding:12px;font-size:15px;line-height:1.4;user-select:text;-webkit-user-select:text;-webkit-touch-callout:default"></div>' +
        leaveCal(r.plan, S.me.today.slice(0, 4));
       Array.prototype.forEach.call(document.querySelectorAll('[data-ld]'), function (el) { el.style.cursor = 'pointer'; el.onclick = function (e) { e.preventDefault(); showDay(el.getAttribute('data-ld')); }; });
       Array.prototype.forEach.call(document.querySelectorAll('[data-ldrow]'), function (el) { el.style.cursor = 'pointer'; el.onclick = function () { showDay(el.getAttribute('data-ldrow')); }; });
       function showDay(ds) { var n = $('#leaveNote'); var items = r.plan.filter(function (x) { return x.date === ds; }); var html = '<div><b>' + esc(czd(ds)) + '</b></div>'; items.forEach(function (x) { html += '<div style="margin-top:8px"><div>' + esc(x.desc) + ' (' + esc(x.code) + ')</div>' + (x.canNote ? '<div style="margin-top:4px">' + (x.note ? '📝 ' + esc(x.note) : '<span class="muted">Bez poznámky.</span>') + '</div>' : '') + '<div class="bar" style="gap:6px;margin-top:6px">' + (x.canNote ? '<button class="btn sec" data-lnote="' + esc(x.date) + '">' + (x.note ? 'Upravit poznámku' : 'Přidat poznámku') + '</button>' : '') + (r.canStorno ? '<button class="btn sec" data-sto="' + esc(x.id) + '">Stornovat záznam</button>' : '') + '<button class="btn sec" data-mon="' + esc(ds) + '">Ukázat v měsíci</button></div></div>'; }); n.innerHTML = html; n.style.display = 'block'; n.scrollIntoView({ behavior: 'smooth', block: 'center' }); Array.prototype.forEach.call(document.querySelectorAll('[data-ldrow]'), function (el) { el.style.background = el.getAttribute('data-ldrow') === ds ? '#e3f2fd' : ''; }); Array.prototype.forEach.call(n.querySelectorAll('[data-lnote]'), function (b) { b.onclick = function () { var it = items.filter(function (x) { return x.canNote; })[0]; noteSheet(S.me.user.id, ds, it ? it.note : '', showLeave); }; }); Array.prototype.forEach.call(n.querySelectorAll('[data-sto]'), function (b) { b.onclick = function () { call('storno', { id: b.getAttribute('data-sto') }).then(function (r) { toast(r && r.swapCancelled ? 'Výměna zrušena' + (r.partner ? ' – odstraněn i zápis: ' + shortName(r.partner) : '') : 'Záznam stornován'); showLeave(); }).catch(function (err) { toast(err.message); }); }; }); Array.prototype.forEach.call(n.querySelectorAll('[data-mon]'), function (b) { b.onclick = function () { var ds = b.getAttribute('data-mon'); S.ym = ds.slice(0, 7); S.keepYm = true; go('mesic'); var tries = 0; var t = setInterval(function () { var el = document.querySelector('[data-day="' + ds + '"]'); tries++; if (el || tries > 40) { clearInterval(t); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.style.boxShadow = '0 0 0 3px #1976d2'; } } }, 150); }; }); }
    }).catch(fail);
  }
  function bindDays() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-day]'), function (b) {
      b.onclick = function () { S.date = b.getAttribute('data-day'); S.keepDate = true; if (b.getAttribute('data-st')) S.station = b.getAttribute('data-st'); if (b.getAttribute('data-sh')) S.shift = b.getAttribute('data-sh'); go('smena'); };
    });
  }

  /* ---------- Směna (den) ---------- */
  function stationSelect(id, val) {
    if (!S.me.perms.allStations) return '';
    return '<select class="sel" id="' + id + '" style="flex:0 0 140px">' + S.me.stations.map(function (s) {
      return '<option' + (s === val ? ' selected' : '') + '>' + esc(s) + '</option>';
    }).join('') + '</select>';
  }
  function shColor(sh) { return sh === 'A' ? '#2e7d32' : sh === 'C' ? '#c62828' : 'transparent'; }
  function shStyle(sh, sel, near) {
    var bg = sel ? '#1976d2' : near ? (sh === 'A' ? '#e8f5e9' : sh === 'C' ? '#fdecea' : '#f5f5f5') : '#fff';
    return 'background:' + bg + ';color:' + (sel ? '#fff' : '#111') + ';border:1px solid ' + (sel ? '#1976d2' : '#ccc') + ';' + (sel || near ? 'font-weight:700;' : '');
  }
  function shSegStyle(s) { return s === 'A' ? 'background:#2e7d32;color:#fff;border-color:#2e7d32;' : s === 'C' ? 'background:#c62828;color:#fff;border-color:#c62828;' : 'background:#fff;color:#111;border-color:#111;font-weight:700;'; }
  function viewDay() {
    call('day', { date: S.date, station: S.station, shift: S.shift }).then(function (d) {
      setHead(realToday() < d.today ? 'Rok ' + d.today.slice(0, 4) + ' začíná směnou ' + (d.todayShift || '–') : 'Dnes slouží ' + (d.todayShift ? 'směna ' + d.todayShift : 'nikdo'), d.station + ' · ' + d.day + ' · vaše směna ' + ((S.me.user && S.me.user.shift) || '—'));
      var c = d.cnt, m = d.min;
      function cnt(lbl, v, mn) { return '<div class="' + (v < mn ? 'bad' : '') + '"><b>' + v + (mn ? '<span class="muted" style="font-size:13px">/' + mn + '</span>' : '') + '</b><span>' + lbl + '</span></div>'; }
      var html = '<div class="bar"><div class="stepper"><button id="prev" aria-label="Předchozí den">' + I.left + '</button><div class="lbl">' + esc(d.day) +
        '<small>' + (d.date === d.today ? (isToday(d.today) ? 'dnes' : '1. den roku') : '<a href="#" id="today" style="color:var(--accent)">' + (isToday(d.today) ? 'zpět na dnes' : 'na začátek roku') + '</a>') + '</small></div><button id="next" aria-label="Další den">' + I.right + '</button></div>' + stationSelect('st', d.station) + '</div>' + '<div class="seg" style="margin-bottom:12px">' + ['A', 'B', 'C'].map(function (s) { return '<button data-dsh="' + s + '" class="' + (S.shift === s ? 'on' : '') + '" style="' + (S.shift === s ? shSegStyle(s) : '') + '">Směna ' + s + '</button>'; }).join('') + '</div>';
      html += '<div class="dates" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">' + (d.dates || []).map(function (x) { return '<button class="pill" style="' + shStyle(d.shift, x === d.date, x === d.nearest) + '" data-goto="' + x + '">' + esc(czd(x)) + (x === d.nearest ? ' · nejbližší' : '') + '</button>'; }).join('') + '</div>';
      if (S.me.perms.write) html += '<div class="bar" style="gap:6px">' + '<button class="btn sec" id="fill" style="flex:1;font-size:13px;padding:8px 6px">' + I.plus + ' Požádat o doplnění</button>' + '<button class="btn sec" id="extra" style="flex:1;font-size:13px;padding:8px 6px">' + I.clock + ' Mimo směnu FPD</button><button class="btn sec" id="btnPlanDay" style="flex:1;font-size:13px;padding:8px 6px">Plán. nepřítomnost</button></div>';
      html += '<div class="bar" style="gap:6px"><button class="btn sec" id="btnSwaps" style="flex:1;font-size:13px;padding:8px 6px">Schválené výměny</button></div>';
      if (d.reqs && d.reqs.length) { window.REQMAP = {}; d.reqs.forEach(function (q) { window.REQMAP[q.id] = q; });
        html += '<h2 class="sec">Žádosti o doplnění (' + d.reqs.length + ')</h2><div class="list">' + d.reqs.map(function (q) {
          var title = q.incoming ? 'Chtějí doplnit ' + q.forStation + ' · ' + q.forShift : 'Moje žádost: ze ' + q.srcStation + ' · ' + q.srcShift;
          var sub = (q.incoming ? 'od ' + q.by : 'pro ' + q.forStation + ' · ' + q.forShift) + (q.note ? ' · ' + q.note : '') + ' · ' + czd(q.date);
          var right = q.canDecide ? '<div class="end"><button class="pill accent" data-req="' + esc(q.id) + '">Vybrat</button> <button class="pill" data-rej="' + esc(q.id) + '">Zamítnout</button></div>' : '<div class="end"><span class="pill info">čeká</span></div>';
          return '<div class="item"><div class="main"><div class="t">' + esc(title) + '</div><div class="s">' + esc(sub) + '</div></div>' + right + '</div>';
        }).join('') + '</div>'; }
      html += '<div class="card">' + (d.holiday ? '<div class="holiday">' + I.star + ' Svátek: ' + esc(d.holiday) + '</div>' : '') +
        '<div class="status"><div class="big">Stav směny · ' + esc(d.day) + '</div>' + statusPill(d.status) + '</div>' +
        '<div class="counts">' + cnt('osob', c.osob, m.min) + cnt('velitelé', c.vel, m.vel) + cnt('strojníci', c.str, m.str) + cnt('lezci', c.lez, m.lez) + '</div>' +
        (d.lacks.length ? '<div class="err">Chybí: ' + esc(d.lacks.join(', ')) + '</div>' : '') + '</div>';
      
      function row(r) {
        var right = r.dopl ? '<span class="pill info">doplnění</span>' : r.present ? '<span class="pill ok"><span class="dot"></span>ve službě</span>' :
          '<span class="code' + (r.code && r.code.type === 'skryto' ? ' hide' : '') + '">' + esc(r.code ? (r.code.code || r.code.desc) : '') + (r.code && r.code.test ? ' ·&nbsp;zk.' : '') + '</span>';
        var sub = r.dopl ? 'z ' + r.from : (r.code && r.code.type !== 'skryto' ? r.code.desc : '');
        if (r.fpdWarn != null && fpdCls(r.fpdWarn)) sub += ' · FPD ' + hrs(r.fpdWarn);
        var tag = r.canEdit ? 'button' : 'div';
        return '<' + tag + ' class="item' + (r.present ? '' : ' off') + '"' + (r.canEdit ? ' data-pid="' + esc(r.person.id) + '"' + (r.dopl ? ' data-target="' + esc(d.station) + '"' : '') : '') + '>' +
          '<div class="main"><div class="t">' + esc(r.person.name ? shortName(r.person.name) : '') + quals(r.person.q) + '</div><div class="s">' + esc(sub) + '</div></div><div class="end">' + right + '</div></' + tag + '>';
      }
      html += '<h2 class="sec">Členové směny (' + d.rows.length + ')</h2><div class="list">' + d.rows.map(row).join('') + '</div>';
      if (d.dop.length) html += '<h2 class="sec">Doplnění z jiných směn</h2><div class="list">' + d.dop.map(row).join('') + '</div>';
      
      if (S.me.perms.write) html += '<p class="muted" style="font-size:13px;margin:4px">Klepnutím na jméno zapíšete nebo stornujete kód. Nabídnou se jen kódy, které pravidla ten den dovolí.</p>';
      $('#main').innerHTML = html;
      $('#prev').onclick = function () { S.date = d.prevDate || addDays(d.date, -1); go('smena'); };
      $('#next').onclick = function () { S.date = d.nextDate || addDays(d.date, 1); go('smena'); };
      if ($('#today')) $('#today').onclick = function (e) { e.preventDefault(); S.date = d.today; go('smena'); };
      if ($('#st')) $('#st').onchange = function () { S.station = this.value; go('smena'); };
      Array.prototype.forEach.call(document.querySelectorAll('[data-goto]'), function (b) { b.onclick = function () { S.date = b.getAttribute('data-goto'); S.keepDate = true; go('smena'); }; });
      if ($('#btnSwaps')) $('#btnSwaps').onclick = function () { swapsView(d.date.slice(0, 7)); };
      if ($('#btnPlanDay')) $('#btnPlanDay').onclick = function () { planSheet(d.station, S.shift, d.date.slice(0, 7)); };
      Array.prototype.forEach.call(document.querySelectorAll('[data-dsh]'), function (b) { b.onclick = function () { var sh = b.getAttribute('data-dsh'); call('day', { date: S.date, station: S.station, shift: sh }).then(function (r) { S.shift = sh; S.date = r.nextFrom || S.date; go('smena'); }).catch(fail); }; });
      if ($('#fill')) $('#fill').onclick = function () { reqSheet(d); };
      Array.prototype.forEach.call(document.querySelectorAll('[data-req]'), function (b) { b.onclick = function () { var q = window.REQMAP[b.getAttribute('data-req')]; fillSheet({ date: q.date, station: q.forStation, shift: q.forShift, day: d.day }, q.id, q.srcStation, q.srcShift); }; });
      Array.prototype.forEach.call(document.querySelectorAll('[data-rej]'), function (b) { b.onclick = function () { call('reqDecide', { id: b.getAttribute('data-rej'), decision: 'reject' }).then(function () { toast('Žádost zamítnuta'); go('smena'); }).catch(function (e) { toast(e.message); }); }; });
      if ($('#extra')) $('#extra').onclick = function () { extraSheet(); };
      Array.prototype.forEach.call(document.querySelectorAll('[data-pid]'), function (b) {
        b.onclick = function () { codeSheet(b.getAttribute('data-pid'), d.date, b.getAttribute('data-target')); };
      });
    }).catch(fail);
  }

  /* ---------- spodní panely ---------- */
  function openSheet(html) {
    $('#sheet-root').innerHTML = '<div class="backdrop" id="bd"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div><div id="sh">' + html + '</div></div>';
    $('#bd').onclick = closeSheet;
  }
  function closeSheet() { var r = $('#sheet-root'); if (r) r.innerHTML = ''; }
  function sheetBody(html) { $('#sh').innerHTML = html; }
  function loadingSheet(t) { openSheet('<h3>' + esc(t) + '</h3><div class="skeleton mt"></div><div class="skeleton"></div>'); }

  /* Poznámka k naplánované dovolené (list POZNÁMKY ve SPRÁVCE). Smí ji psát osoba sama (i Čtenář), editoři její směny a správce. */
  function noteSheet(pid, date, text, done) {
    openSheet('<h3>Poznámka k dovolené</h3><div class="sh-sub">' + esc(czd(date)) + '</div>' +
      '<label class="f" for="lnote">Proč je dovolená zapsaná. Poznámka se uloží i do tabulky směny jako poznámka buňky (lze ji psát a měnit i přímo v tabulce).</label>' +
      '<textarea id="lnote" class="inp" maxlength="200" placeholder="např. rodinná oslava">' + esc(text || '') + '</textarea>' +
      '<button class="btn block mt" id="lnsave">Uložit poznámku</button>' + (text ? '<button class="btn sec block mt" id="lndel">Smazat poznámku</button>' : '') +
      '<button class="btn ghost block mt" id="lncl">Zavřít</button><div id="lnmsg"></div>');
    function send(t, b) {
      b.disabled = true;
      call('note', { pid: pid, date: date, text: t }).then(function (r) { closeSheet(); toast(r && r.text ? 'Poznámka uložena' : 'Poznámka smazána'); if (done) done(); })
        .catch(function (e) { $('#lnmsg').innerHTML = '<div class="err">' + esc(e.message) + '</div>'; b.disabled = false; });
    }
    $('#lncl').onclick = closeSheet;
    $('#lnsave').onclick = function () { var t = $('#lnote').value.trim(); if (!t && !text) { $('#lnmsg').innerHTML = '<div class="err">Napište poznámku.</div>'; return; } send(t, this); };
    if ($('#lndel')) $('#lndel').onclick = function () { send('', this); };
  }

  function codeSheet(pid, date, target) {
    loadingSheet('Načítám…');
    call('codes', { pid: pid, date: date, target: target || '' }).then(function (c) {
      var head = '<h3>' + esc(c.person.name) + '</h3><div class="sh-sub">' + esc(c.day) + (c.holiday ? ' · svátek ' + esc(c.holiday) : '') +
        ' · dovolená zbývá ' + esc(c.dovLeft) + ' d · VZS ' + esc(num(c.vzs)) + ' h</div>';
      if (c.existing) {
        sheetBody(head + '<div class="card" style="margin-top:12px"><div class="status"><div><div class="big">' + esc(c.existing.code === 'DOPL' ? 'Doplnění ' + c.existing.target : c.existing.code) + '</div>' +
          '<div class="muted">' + esc(c.existing.desc) + (c.existing.note ? ' · ' + esc(c.existing.note) : '') + '</div></div>' + (c.existing.test ? '<span class="pill info">zkušební</span>' : '') + '</div><div class="muted" style="font-size:13px">Zapsal: ' + esc(c.existing.by) + '</div>' +
          (c.existing.canNote ? '<div class="note mt" style="user-select:text;-webkit-user-select:text">' + (c.existing.leaveNote ? '<b>Poznámka:</b> ' + esc(c.existing.leaveNote) : 'Bez poznámky.') + '</div>' : '') + '</div>' +
          (c.existing.canNote ? '<button class="btn sec block" id="lnbtn">' + (c.existing.leaveNote ? 'Upravit poznámku' : 'Přidat poznámku') + '</button>' : '') +
          '<button class="btn block' + (c.existing.canNote ? ' mt' : '') + '" id="storno">Stornovat záznam</button><button class="btn ghost block mt" id="cl">Zavřít</button><div id="msg"></div>');
        $('#cl').onclick = closeSheet;
        if ($('#lnbtn')) $('#lnbtn').onclick = function () { noteSheet(c.person.id, c.date, c.existing.leaveNote, function () { go(S.tab); }); };
        $('#storno').onclick = function () {
          this.disabled = true;
          call('storno', { id: c.existing.id }).then(function (r) { closeSheet(); toast(r && r.swapCancelled ? 'Výměna zrušena' + (r.partner ? ' – odstraněn i zápis: ' + shortName(r.partner) : '') + (r.partnerError ? ' (protějšek: ' + r.partnerError + ')' : '') : 'Záznam stornován'); go(S.tab); })
            .catch(function (e) { $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>'; $('#storno').disabled = false; });
        };
        return;
      }
      var fpd = c.allowed.filter(function (x) { return x.type === 'FPD'; });
      var html = head;
      GROUPS.forEach(function (g) {
        var items = c.allowed.filter(function (x) { return x.type === g[0]; });
        if (!items.length) return;
        html += '<div class="grp">' + esc(g[1]) + '</div><div class="chips">' + items.map(function (x) {
          return '<button class="chip" data-code="' + esc(x.code) + '"><b>' + esc(x.code) + '</b><span>' + esc(x.desc) + '</span></button>';
        }).join('') + '</div>';
      });
      if (fpd.length) {
        html += '<div class="grp">Výběr FPD</div><div class="bar" style="margin:0"><select class="sel" id="fpdsel" style="flex:1">' + fpd.map(function (x) {
          return '<option value="' + esc(x.code) + '"' + (x.code === 'FPD 16' ? ' selected' : '') + '>' + esc(x.desc) + '</option>';
        }).join('') + '</select><button class="btn sec" id="fpdgo">Vybrat</button></div>';
      }
      if (!c.allowed.length) html += '<div class="note">Na tento den nelze osobě zapsat žádný kód.</div>';
      sheetBody(html);
      Array.prototype.forEach.call(document.querySelectorAll('[data-code]'), function (b) { b.onclick = function () { confirmCode(c, b.getAttribute('data-code')); }; });
      if ($('#fpdgo')) $('#fpdgo').onclick = function () { confirmCode(c, $('#fpdsel').value); };
    }).catch(function (e) { sheetBody('<div class="err">' + esc(e.message) + '</div>'); });
  }
  function confirmCode(c, code) {
    var x = c.allowed.filter(function (a) { return a.code === code; })[0];
    sheetBody('<h3>Zapsat ' + esc(code) + '?</h3><div class="sh-sub">' + esc(x.desc) + ' · ' + esc(c.person.name) + ' · ' + esc(c.day) + '</div>' +
      '<label class="f" for="note">Poznámka (nepovinná – u dovolené se uloží jako poznámka buňky v tabulce směny; u ostatních kódů jen do auditního záznamu)</label><textarea id="note" class="inp" maxlength="200"></textarea>' +
      '<div class="row2"><button class="btn sec" id="bk">Zpět</button><button class="btn" id="ok">Zapsat</button></div><div id="msg"></div>');
    $('#bk').onclick = function () { codeSheet(c.person.id, c.date); };
    $('#ok').onclick = function () {
      this.disabled = true;
      call('write', { pid: c.person.id, date: c.date, code: code, note: $('#note').value }).then(function (r) { closeSheet(); if (r && r.note) { toast(r.note); go(S.tab); return; } toast((PREVIEW ? 'Zapsáno: ' : (r && String(r.id || '').indexOf('T~') === 0 ? 'Zapsáno do tabulky: ' : 'Zkušebně zapsáno (mimo tabulky): ')) + code); go(S.tab); })
        .catch(function (e) { $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>'; $('#ok').disabled = false; });
    };
  }

  function reqSheet(d) {
    openSheet('<h3>Požádat o doplnění</h3><div class="sh-sub">Vaše směna: ' + esc(d.station + ' · ' + d.shift) + '. Vyberte den a směnu, ze které chcete doplnit.</div>' +
      '<label class="f">Den</label><input type="date" class="sel" id="rdate" value="' + esc(d.date) + '" style="width:100%">' +
      '<div id="rgrid"></div><div id="rpick"></div>');
    function grid(date) {
      $('#rgrid').innerHTML = '<div class="skeleton mt"></div>';
      call('freeCrews', { date: date }).then(function (list) { var ORD = ['A', 'B', 'C'], mi = ORD.indexOf(d.shift), prev = ORD[(mi + 2) % 3], next = ORD[(mi + 1) % 3]; list = list.map(function (x) { x.rel = x.shift === prev ? 'přede mnou' : x.shift === next ? 'za mnou' : ''; return x; }).sort(function (a, b) { return (a.rel ? 0 : 1) - (b.rel ? 0 : 1); });
        $('#rgrid').innerHTML = '<div class="note mt" id="rhint">Vyberte směnu a stanici, ze které chcete doplnit.</div><div class="list">' + list.map(function (x) {
          return '<button class="item" aria-pressed="false" data-rs="' + esc(x.station) + '|' + esc(x.shift) + '"><div class="main"><div class="t">' + esc(x.station + ' · směna ' + x.shift + (x.rel ? ' · bezprostředně ' + x.rel : '')) + '</div><div class="s">' + esc(x.osob + ' / ' + x.min + ' osob' + (x.lacks.length ? ' · chybí ' + x.lacks.join(', ') : '')) + '</div></div><div class="end"><span class="pill info" data-st="' + esc(x.status) + '">' + esc(x.status) + '</span></div></button>';
        }).join('') + '</div>';
        // Výběr směny: ostatní možnosti se skryjí, u vybrané je místo stavu „Zrušit výběr“; opětovné klepnutí vrátí celý seznam.
        function select(btn) {
          Array.prototype.forEach.call(document.querySelectorAll('[data-rs]'), function (b) {
            var on = b === btn, pl = b.querySelector('.end .pill');
            b.style.display = btn && !on ? 'none' : '';
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
            pl.textContent = on ? 'Zrušit výběr' : pl.getAttribute('data-st');
            pl.className = 'pill ' + (on ? 'accent' : 'info');
          });
          $('#rhint').textContent = btn ? 'Vybraná směna (klepnutím výběr zrušíte):' : 'Vyberte směnu a stanici, ze které chcete doplnit.';
          if (!btn) $('#rpick').innerHTML = '';
        }
        Array.prototype.forEach.call(document.querySelectorAll('[data-rs]'), function (b) {
          b.onclick = function () {
            if (b.classList.contains('on')) { select(null); return; }
            var p = b.getAttribute('data-rs').split('|'); select(b); pick(date, p[0], p[1]);
          };
        });
      }).catch(fail);
    }
    function pick(date, station, shift) {
      $('#rpick').innerHTML = '<div class="note mt">Doplnit ze směny <b>' + esc(station + ' · ' + shift) + '</b> na vaši směnu <b>' + esc(d.station + ' · ' + d.shift) + '</b>, ' + esc(czd(date)).replace(/\.$/, '') + '. Žádost dostanou editoři vybrané směny (OSOBY, sloupec Oprávnění = Editor).</div>' +
        '<label class="f">Poznámka</label><input class="sel" id="rnote" style="width:100%" placeholder="např. nemocný kolega">' +
        '<button class="btn block mt" id="rsend">Odeslat žádost</button>';
      $('#rsend').onclick = function () {
        $('#rsend').disabled = true;
        call('reqFill', { station: station, shift: shift, forStation: d.station, forShift: d.shift, date: date, note: $('#rnote').value }).then(function () { closeSheet(); toast('Žádost odeslána'); go('smena'); })
          .catch(function (e) { $('#rsend').disabled = false; toast(e.message); });
      };
    }
    $('#rdate').onchange = function () { $('#rpick').innerHTML = ''; grid(this.value); };
    grid(d.date);
  }
  function fillSheet(d, reqId, srcSt, srcSh) {
    loadingSheet('Doplnit směnu');
    call('candidates', { date: d.date, station: d.station }).then(function (list) {
      if (reqId) list = list.filter(function (p) { return p.station === srcSt && p.shift === srcSh; });
      function render(f) {
        f = (f || '').toLowerCase();
        var items = list.filter(function (p) { return !f || p.name.toLowerCase().indexOf(f) >= 0 || (p.station + ' ' + p.shift).toLowerCase().indexOf(f) >= 0; });
        $('#cands').innerHTML = items.length ? items.slice(0, 60).map(function (p) {
          return '<button class="item" data-cand="' + esc(p.id) + '"><div class="main"><div class="t">' + esc(p.name) + quals(p.q) + '</div><div class="s">' + esc(p.station + ' · směna ' + p.shift + ' · ' + p.rank) + '</div></div></button>';
        }).join('') : '<div class="empty">Nikdo volný neodpovídá hledání.</div>';
        Array.prototype.forEach.call(document.querySelectorAll('[data-cand]'), function (b) {
          b.onclick = function () {
            var p = list.filter(function (x) { return x.id === b.getAttribute('data-cand'); })[0];
            sheetBody('<h3>Doplnit ' + esc(p.name) + '?</h3><div class="sh-sub">' + esc(d.station + ' · směna ' + d.shift + ' · ' + d.day) + '</div>' +
              '<div class="note">Hodiny a případné volno za svátek se započtou na domovskou osobu (' + esc(p.station + ' ' + p.shift) + ').</div>' +
              '<div class="row2"><button class="btn sec" id="bk">Zpět</button><button class="btn" id="ok">Doplnit</button></div><div id="msg"></div>');
            $('#bk').onclick = function () { fillSheet(d); };
            $('#ok').onclick = function () {
              this.disabled = true;
              call(reqId ? 'reqDecide' : 'write', reqId ? { id: reqId, decision: 'approve', pid: p.id } : { pid: p.id, date: d.date, code: 'DOPL', target: d.station }).then(function () { closeSheet(); toast('Doplněno: ' + p.name); go('smena'); })
                .catch(function (e) { $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>'; $('#ok').disabled = false; });
            };
          };
        });
      }
      sheetBody('<h3>Doplnit směnu</h3><div class="sh-sub">' + esc(d.station + ' · směna ' + d.shift + ' · ' + d.day) + '<br>Nabídka nezahrnuje členy doplňované směny ani lidi, kteří ten den slouží.</div>' +
        '<input class="inp" id="flt" placeholder="Hledat jméno nebo stanici" autocomplete="off"><div class="list mt" id="cands"></div>');
      render('');
      $('#flt').oninput = function () { render(this.value); };
    }).catch(function (e) { sheetBody('<div class="err">' + esc(e.message) + '</div>'); });
  }

  function extraSheet() {
    loadingSheet('Hodiny mimo směnu');
    Promise.all([call('people'), call('extraCodes')]).then(function (r) {
      var people = r[0], codes = r[1];
      sheetBody('<h3>Hodiny mimo směnu</h3><div class="sh-sub">Kurz, IMZ, cvičení a další přítomnost mimo řádnou službu. V den služby osoby zápis není možný.</div>' +
        '<label class="f">Osoba</label><select class="sel" id="xp">' + people.filter(function (p) { return !S.me.user.shift || (p.station === S.me.user.station && p.shift === S.me.user.shift); }).map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name + ' (' + p.station + ' ' + p.shift + ')') + '</option>'; }).join('') + '</select>' +
        '<label class="f">Datum</label><input class="inp" type="date" id="xd" value="' + esc(addDays(S.date, 1)) + '" min="' + S.me.year + '-01-01" max="' + S.me.year + '-12-31">' +
        '<div class="row2" style="margin-top:0"><div><label class="f">Kód</label><select class="sel" id="xc">' + codes.map(function (c) { return '<option value="' + esc(c.code) + '">' + esc(c.desc) + '</option>'; }).join('') + '</select></div>' +
        '<div><label class="f">Hodiny</label><input class="inp" type="number" id="xh" min="0.5" max="24" step="0.5" value="8" inputmode="decimal"></div></div>' +
        '<label class="f">Poznámka</label><input class="inp" id="xn" maxlength="200">' +
        '<div class="row2"><button class="btn sec" id="bk">Zrušit</button><button class="btn" id="ok">Zapsat</button></div><div id="msg"></div>');
      $('#bk').onclick = closeSheet;
      $('#ok').onclick = function () {
        var b = this; b.disabled = true;
        call('write', { pid: $('#xp').value, date: $('#xd').value, code: $('#xc').value, hours: String($('#xh').value).replace(',', '.'), note: $('#xn').value })
          .then(function (r) { closeSheet(); toast(r && r.note ? r.note : 'Zapsáno do FPD'); go(S.tab); })
          .catch(function (e) { $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>'; b.disabled = false; });
      };
    }).catch(function (e) { sheetBody('<div class="err">' + esc(e.message) + '</div>'); });
  }

  /* Novinky pro uživatele (nejnovější nahoře). Při každé uživatelsky viditelné změně doplnit sem i do docs/CHANGELOG.md. */
  var NOVINKY = [
    { d: '2026-12-04', t: [
      'Poznámka k dovolené se ukládá přímo do tabulky směny jako poznámka buňky s dovolenou. Napsat nebo změnit ji jde v aplikaci i v tabulce – změna se propíše na druhou stranu. Když se dovolená smaže nebo přepíše jiným kódem, poznámka zmizí; při přepisu dovolené na VVS (svátek) zůstává.',
      'Poznámka k dovolené: k naplánované dovolené si můžete připsat, proč je zapsaná – i když si dovolenou sami nezapisujete (oprávnění Čtenář). Klepněte v Moje na dlaždici Dovolená, vyberte den a „Přidat poznámku“. V aplikaci ji vidíte vy, editoři vaší směny a správce.',
      'Editor při zápisu dovolené vyplní poznámku rovnou k dovolené; u zapsané dovolené ji může upravit (klepnutím na kód).'
    ] },
    { d: '2026-12-01', t: [
      'Dovolená nebo výběr FPD (FPD 16, FPD 15,5 …) zapsaný na den svátku se zapíše jako VVS (volno ve svátek) – stejně jako v tabulkách. Na svátek se proto tyto kódy v nabídce nezobrazují. Na běžné dny se nic nemění.',
      'Moje: když máte naplánovanou celou dovolenou, dlaždice Dovolená ukazuje velkým písmem datum nejbližší dovolené a pod ním počet dnů (např. 0 z 14).',
      'Aplikace se sama aktualizuje: při spuštění a po návratu do ní zkontroluje, jestli je k dispozici nová verze, a načte ji. Když máte rozepsaný formulář, ukáže nahoře pruh „Aktualizovat“. Verzi najdete v nabídce účtu.',
      'Výměna směny: v „Potřebuji“ můžete zvolit funkci – velitel, strojník, lezec, nebo kombinaci strojník + lezec či velitel + lezec. Žádost pak uvidí a převezme jen ten, kdo funkci má v evidenci (u kombinace obě).',
      'Převzatou nebo schválenou výměnu lze zrušit tlačítkem „Zrušit výměnu“ (potvrzuje se druhým klepnutím). U schválené výměny se z tabulky smažou oba zápisy. Schválenou výměnu ruší editor dotčené směny.',
      'Žádosti o doplnění vidí a vyřizují editoři směny podle oprávnění Editor.',
      'Klepnutí na den v Měsíci otevře směnu, která ten den slouží (dřív se mohla ukázat naposledy zobrazená směna).',
      'Do konce prosince aplikace u 1. ledna nepíše „dnes“; karta Směna ukazuje „Rok 2027 začíná směnou …“.',
      'U zápisu kódu je upřesněno, že poznámka se ukládá jen do auditního záznamu.',
      'Nová stránka Novinky.'
    ] },
    { d: '2026-11-30', t: [
      'Zpětná vazba: v nabídce účtu (klepnutí na iniciály) můžete poslat hlášení chyby nebo návrh.',
      'Zrušení schválené výměny stornem kódu „Výměna“ smaže i doplnění druhé osoby.',
      'Seznam členů směny ukazuje jména ve tvaru „Příjmení J.“.',
      'Požádat o doplnění: po výběru směny ostatní zmizí, „Zrušit výběr“ vrátí celý seznam.',
      'Zapisovat mohou jen editoři (oprávnění Editor / Čtenář v evidenci). Karta Velitel je jen pro velitele s oprávněním Editor.',
      'Spolehlivější spojení: při výpadku se načítání samo zopakuje, při delším čekání se ukáže „Server se probouzí…“ a při chybě tlačítko „Zkusit znovu“.',
      'Moje: dlaždice FPD se klepnutím rozbalí na čtvrtletí a konec roku; v dovolené je soupis záznamů nad kalendářem.',
      'Nové logo a ikona aplikace.'
    ] },
    { d: '2026-11-29', t: [
      'Spuštění DovoApp – nové webové aplikace nad tabulkami DovoTab. Na plochu telefonu si ji přidáte v prohlížeči (Sdílet → Přidat na plochu, nebo ⋮ → Přidat na plochu).'
    ] }
  ];
  function newsUnseen() { return (store.get('dt_news_seen') || '') < NOVINKY[0].d; }
  function newsSheet() {
    store.set('dt_news_seen', NOVINKY[0].d); if ($('#newsDot')) $('#newsDot').remove();
    openSheet('<h3>Novinky</h3><div class="sh-sub">Změny a novinky v aplikaci DovoApp</div>' + NOVINKY.map(function (n) {
      return '<label class="f">' + esc(czd(n.d)) + ' ' + esc(n.d.slice(0, 4)) + '</label><ul style="margin:4px 0 8px;padding-left:20px;line-height:1.45">' + n.t.map(function (x) { return '<li style="margin-bottom:6px">' + esc(x) + '</li>'; }).join('') + '</ul>';
    }).join('') + '<button class="btn sec block mt" id="bk">Zpět</button>');
    $('#bk').onclick = accountSheet;
  }

  function accountSheet() {
    var u = S.me.user;
    openSheet('<h3>' + esc(u.name) + '</h3><div class="sh-sub">' + esc(u.email) + '<br>' + esc([u.role, u.station, u.shift ? 'směna ' + u.shift : ''].filter(Boolean).join(' · ')) + '</div>' +
      '<label class="f">Vzhled</label><div class="seg" id="th">' + [['auto', 'Automaticky'], ['light', 'Světlý'], ['dark', 'Tmavý']].map(function (t) {
        return '<button data-th="' + t[0] + '" class="' + (S.theme === t[0] ? 'on' : '') + '">' + t[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="note">Na plochu telefonu si aplikaci přidáte v prohlížeči: Sdílet → Přidat na plochu (iPhone), nebo nabídka ⋮ → Přidat na plochu (Android).</div>' +
      '<button class="btn sec block mt" id="fb">Zpětná vazba</button>' +
      '<button class="btn sec block mt" id="news">Novinky' + (newsUnseen() ? ' <span class="pill accent" style="margin-left:6px">nové</span>' : '') + '</button>' +
      '<button class="btn sec block mt" id="chp">' + (S.me.hasPassword ? 'Změnit heslo' : 'Nastavit heslo') + '</button>' +
      '<button class="btn sec block mt" id="lo">Odhlásit z tohoto zařízení</button>' +
      '<div class="muted" style="font-size:12px;text-align:center;margin-top:12px">Verze aplikace: ' + esc(BUILD) + ' · <a href="#" id="updchk" style="color:var(--accent)">zkontrolovat aktualizaci</a></div>');
    $('#updchk').onclick = function (e) { e.preventDefault(); closeSheet(); toast('Kontroluji verzi…'); updChecked = 0; checkUpdate(true); setTimeout(function () { if (!$('#updbar')) toast('Máte nejnovější verzi'); }, 2500); };
    $('#chp').onclick = function () {
      openSheet('<h3>' + (S.me.hasPassword ? 'Změnit heslo' : 'Nastavit heslo') + '</h3><div class="sh-sub">Ostatní zařízení se po změně hesla odhlásí.</div>' + pwdFields('n1', 'n2') +
        '<div class="row2"><button class="btn sec" id="bk">Zrušit</button><button class="btn" id="ok">Uložit</button></div><div id="msg"></div>');
      $('#bk').onclick = closeSheet;
      $('#ok').onclick = function () {
        var pw; try { pw = pwdValue('n1', 'n2'); } catch (e) { $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>'; return; }
        this.disabled = true;
        call('setPassword', { password: pw }).then(function () { S.me.hasPassword = true; closeSheet(); toast('Heslo uloženo'); })
          .catch(function (e) { $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>'; $('#ok').disabled = false; });
      };
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-th]'), function (b) {
      b.onclick = function () { S.theme = b.getAttribute('data-th'); store.set('dt_theme', S.theme); applyTheme(); accountSheet(); };
    });
    $('#fb').onclick = feedbackSheet;
    $('#news').onclick = newsSheet;
    $('#lo').onclick = function () {
      call('logout').catch(function () { }).then(function () { S.token = null; store.set('dt_token', null); S.me = null; if (window.DovoPwa) DovoPwa.poOdhlaseni(); renderLogin(); });
    };
  }

  /* Zpětná vazba: typ, předmět a popis; server pošle e-mail na gmail stanice a určeným příjemcům. */
  function feedbackSheet() {
    var TYPY = ['Chyba', 'Návrh', 'Jiné'], typ = 'Chyba';
    openSheet('<h3>Zpětná vazba</h3><div class="sh-sub">Hlášení dostane správa aplikace e-mailem. Odpověď přijde na ' + esc(S.me.user.email) + '.</div>' +
      '<label class="f">Typ</label><div class="seg" id="fbt">' + TYPY.map(function (t) { return '<button data-fbt="' + t + '" class="' + (t === typ ? 'on' : '') + '">' + t + '</button>'; }).join('') + '</div>' +
      '<label class="f">Předmět</label><input class="inp" id="fbs" maxlength="120" autocomplete="off" placeholder="Stručně, čeho se hlášení týká">' +
      '<label class="f">Popis</label><textarea class="inp" id="fbd" maxlength="4000" style="height:140px;padding:10px 12px;resize:vertical" placeholder="Co se stalo, co jste čekali, případně postup, jak to zopakovat"></textarea>' +
      '<div class="muted" id="fbc" style="font-size:12px;text-align:right">0 / 4000</div>' +
      '<div class="note">K hlášení se automaticky přidá vaše jméno, stanice a směna, obrazovka, verze aplikace, typ zařízení a poslední chyby spojení.</div>' +
      '<div class="row2"><button class="btn sec" id="bk">Zrušit</button><button class="btn" id="ok">Odeslat</button></div><div id="msg"></div>');
    Array.prototype.forEach.call(document.querySelectorAll('[data-fbt]'), function (b) {
      b.onclick = function () { typ = b.getAttribute('data-fbt'); Array.prototype.forEach.call(document.querySelectorAll('[data-fbt]'), function (x) { x.classList.toggle('on', x === b); }); };
    });
    $('#fbd').oninput = function () { $('#fbc').textContent = this.value.length + ' / 4000'; };
    $('#bk').onclick = closeSheet;
    $('#ok').onclick = function () {
      var subj = $('#fbs').value.trim(), text = $('#fbd').value.trim();
      if (!subj || !text) { $('#msg').innerHTML = '<div class="err">Vyplňte předmět i popis.</div>'; return; }
      var cfg = window.DOVOAPP_CONFIG || {}, err = [];
      try { err = (window.DovoApi && DovoApi.chyby ? DovoApi.chyby() : []).slice(-5); } catch (e) { }
      var meta = {
        prostredi: cfg.prostredi || '', verze: BUILD, obrazovka: S.tab || '', datum: S.date || '', stanice: S.station || '', smena: S.shift || '',
        adresa: location.href.split('?')[0].split('#')[0], zarizeni: navigator.userAgent, displej: screen.width + '×' + screen.height,
        chyby: err.map(function (x) { return typeof x === 'string' ? x : JSON.stringify(x); }).join('\n').slice(0, 1500)
      };
      this.disabled = true;
      call('feedback', { type: typ, subject: subj, text: text, meta: meta }).then(function () { closeSheet(); toast('Děkujeme, hlášení odesláno'); })
        .catch(function (e) { $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>'; $('#ok').disabled = false; });
    };
  }

  function planSheet(station, shift, ym0) {
    loadingSheet('Načítám…');
    call('people').then(function (all) {
      var list = all.filter(function (p) { return p.station === station && p.shift === shift; });
      if (!list.length) { sheetBody('<div class="empty">Na směně ' + esc(shift) + ' nejsou lidé, které můžete plánovat.</div>'); return; }
      var st = { pid: list[0].id, ym: ym0, sel: {}, left: 0, code: '', desc: '', name: '', r: null };
      openSheet('<h3>Naplánovat dovolenou</h3><div class="sh-sub">' + esc(station) + ' · směna ' + esc(shift) + '</div>' +
        '<select class="sel" id="lp" style="width:100%">' + list.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; }).join('') + '</select>' +
        '<select class="sel" id="ltype" style="width:100%;margin-top:8px">' + [['D 1', 'Dovolená'], ['Nemoc', 'Nemoc'], ['Kurz', 'Kurz'], ['OP', 'Ozdravný pobyt']].map(function (t) { return '<option value="' + t[0] + '">' + esc(t[1]) + '</option>'; }).join('') + '</select>' + '<div id="lbody"></div>');
      $('#lp').onchange = function () { st.pid = this.value; st.sel = {}; load(); };
      $('#ltype').onchange = function () { st.code = this.value; st.sel = {}; load(); };
      function shiftYm(ym, k) {
        var y = +ym.slice(0, 4), mo = +ym.slice(5, 7) + k;
        while (mo < 1) { mo += 12; y--; }
        while (mo > 12) { mo -= 12; y++; }
        return y + '-' + ('0' + mo).slice(-2);
      }
      function ymName(ym) {
        var names = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
        return names[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
      }
      function monthOpts(ym) { var y0 = +ym.slice(0, 4), out = ''; for (var y = y0; y <= y0 + 1; y++) { for (var mo = 1; mo <= 12; mo++) { var v = y + '-' + ('0' + mo).slice(-2); out += '<option value="' + v + '"' + (v === ym ? ' selected' : '') + '>' + esc(ymName(v)) + '</option>'; } } return out; }
      function selCount() { return Object.keys(st.sel).length; }
      function selAllOk() { st.r.days.forEach(function (x) { if (x.ok) st.sel[x.date] = true; }); draw(); }
      function load() {
        $('#lbody').innerHTML = '<div class="skeleton mt"></div>';
        call('leaveMonth', { pid: st.pid, ym: st.ym, code: st.code }).then(function (r) {
          st.r = r; st.left = r.left; st.code = r.code; st.desc = r.desc; st.name = r.person.name; st.dov = r.dov;
          draw();
        }).catch(function (e) { $('#lbody').innerHTML = '<div class="err">' + esc(e.message) + '</div>'; });
      }
      function draw() {
        var r = st.r, left = st.left - selCount();
        var rows = r.days.map(function (x) {
          var on = !!st.sel[x.date];
          if (!x.ok && !on) return '<div class="item"><div class="main"><div class="t">' + esc(czd(x.date)) + '</div><div class="s">' + esc(x.reason) + '</div></div><div class="end"><span class="pill">nelze</span></div></div>';
          return '<button class="item" data-d="' + esc(x.date) + '"><div class="main"><div class="t">' + esc(czd(x.date)) + (x.holiday ? ' · ' + esc(x.holiday) : '') + '</div><div class="s">' + (on ? 'vybráno' : 'volno') + (st.dov && x.code ? ' · ' + esc(x.code) : '') + '</div></div><div class="end"><span class="pill ' + (on ? 'ok' : 'info') + '">' + (on ? 'vybráno ✓' : 'vybrat') + '</span></div></button>';
        }).join('') || '<div class="empty">Tento měsíc osoba neslouží na této směně.</div>';
        $('#lbody').innerHTML = '<div class="note mt">' + esc(st.name) + ' · ' + esc(st.desc) + '. ' + (st.dov ? 'Zbývá naplánovat: <b>' + esc(left) + '</b> d, vybráno ' + selCount() + '.' : 'Vybráno ' + selCount() + ' dnů (nečerpá dovolenou).') + '</div>' +
          '<select class="sel" id="lmonth" style="width:100%;margin:10px 0">' + monthOpts(st.ym) + '</select>' +
          '<div class="list">' + rows + '</div>' +
          '<div class="bar" style="margin-top:10px"><input class="sel" type="number" id="lnn" min="1" max="120" value="8" style="flex:0 0 90px"><button class="btn sec" id="lsug" style="flex:1">Vybrat dalších N směn</button></div>' +
          '<button class="btn sec block mt" id="lall2">' + (st.dov ? 'Vybrat všechnu zbývající dovolenou' : 'Vybrat všechny dny měsíce') + '</button>' +
          '<button class="btn block mt" id="lsave"' + (selCount() ? '' : ' disabled') + '>Zapsat ' + selCount() + ' dnů</button><div id="lmsg"></div>';
        
        $('#lmonth').onchange = function () { st.ym = this.value; load(); };
        Array.prototype.forEach.call(document.querySelectorAll('[data-d]'), function (b) {
          b.onclick = function () {
            var d = b.getAttribute('data-d');
            if (st.sel[d]) { delete st.sel[d]; draw(); return; }
            if (st.dov && selCount() >= st.left) { toast('Nárok na dovolenou je vyčerpán.'); return; }
            st.sel[d] = true; draw();
          };
        });
        $('#lsug').onclick = function () { suggest(+$('#lnn').value || 0); };
        $('#lall2').onclick = function () { if (st.dov) suggest('all'); else selAllOk(); };
        $('#lsave').onclick = save;
      }
      function suggest(n) {
        call('leaveSuggest', { pid: st.pid, from: st.ym + '-01', count: n, have: Object.keys(st.sel), code: st.code }).then(function (r2) {
          r2.dates.forEach(function (d) { st.sel[d] = true; });
          if (!r2.dates.length) toast('Žádný další volný den k výběru.');
          load();
        }).catch(function (e) { toast(e.message); });
      }
      function save() {
        var dates = Object.keys(st.sel).sort();
        $('#lsave').disabled = true;
        call('writeLeave', { pid: st.pid, code: st.code, dates: dates }).then(function (w) {
          closeSheet();
          toast('Zapsáno dnů: ' + w.saved + (w.fails.length ? ' (vynecháno ' + w.fails.length + ')' : '') + (w.vvs && w.vvs.length ? ' · na svátek zapsáno jako VVS: ' + w.vvs.map(cz).join(', ') : ''));
          go('mesic');
        }).catch(function (e) { $('#lmsg').innerHTML = '<div class="err">' + esc(e.message) + '</div>'; $('#lsave').disabled = false; });
      }
      load();
    }).catch(function (e) { sheetBody('<div class="err">' + esc(e.message) + '</div>'); });
  }

  /* ---------- Měsíc ---------- */
  function monthPick(ym) {
    var y = ym.slice(0, 4), cells = '';
    for (var n = 1; n <= 12; n++) {
      var k = y + '-' + (n < 10 ? '0' : '') + n;
      cells += '<button class="pill" style="' + shStyle('', k === ym, false) + '" data-ym="' + k + '">' + esc(ymLabel(k)) + '</button>';
    }
    return '<div id="mpick" class="dates" style="display:none;flex-wrap:wrap;gap:6px;margin:0 0 12px">' + cells + '</div>';
  }
  function viewMonth() {
    call('month', { ym: S.ym, station: S.station, shift: S.shift }).then(function (r) {
      setHead(ymLabel(r.ym), r.station);
      var html = '<div class="bar" style="flex-wrap:wrap"><div class="tile" id="mtile" style="cursor:pointer;flex:1;min-width:160px"><div class="lab">Měsíc</div><div class="val" style="font-size:20px">' + esc(ymLabel(r.ym)) + ' ▾</div></div>' +
        stationSelect('mst', r.station) + '</div>' + monthPick(r.ym);
      html += '<div class="list">' + (r.days.length ? r.days.map(function (d) {
        var abs = typeof d.absent === 'number' ? (d.absent ? 'nepřítomno ' + d.absent : 'všichni ve službě')
          : (d.absent.length ? d.absent.map(function (a) { return shortName(a.name) + ' ' + a.code; }).join(', ') : 'všichni ve službě');
        if (d.dopl.length) abs += ' · doplnění: ' + d.dopl.map(shortName).join(', ');
        return '<button class="item" style="border-left:6px solid ' + shColor(d.shift) + '" data-day="' + esc(d.date) + '" data-sh="' + esc(d.shift) + '"><div class="main"><div class="t">' + esc(d.day) + ' · směna ' + esc(d.shift) + (isToday(d.date) ? ' · dnes' : '') +
          (d.holiday ? ' <span class="pill accent">' + esc(d.holiday) + '</span>' : '') + '</div><div class="s">' + esc(abs) + '</div></div>' +
          '<div class="end">' + statusPill(d.status) + '<div class="muted" style="font-size:12px;margin-top:3px">' + d.osob + ' / ' + d.min + ' osob</div></div></button>';
      }).join('') : '<div class="empty">V tomto měsíci směna neslouží.</div>') + '</div>';
      
      $('#main').innerHTML = html;
      
      $('#mtile').onclick = function () { var p = $('#mpick'); p.style.display = p.style.display === 'none' ? 'flex' : 'none'; };
      
      if ($('#mst')) $('#mst').onchange = function () { S.station = this.value; go('mesic'); };
            Array.prototype.forEach.call(document.querySelectorAll('[data-ym]'), function (b) { b.onclick = function () { S.ym = b.getAttribute('data-ym'); go('mesic'); }; });
      
      bindDays();
    }).catch(fail);
  }

  /* ---------- Přehled velitele ---------- */
  function cmdBar() {
    var stOpt = (S.me.stations || []).map(function (s) { return '<option value="' + esc(s) + '"' + (s === S.cmd ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('');
    if (S.me.user.role === 'Správce') stOpt += '<option value="Vše"' + (S.cmd === 'Vše' ? ' selected' : '') + '>Všechny stanice</option>';
    var shOpt = [['', 'Všechny směny'], ['A', 'Směna A'], ['B', 'Směna B'], ['C', 'Směna C']].map(function (x) { return '<option value="' + x[0] + '"' + ((S.cmdSh || '') === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('');
    return '<div class="bar"><select class="sel" id="cst" style="flex:1">' + stOpt + '</select><select class="sel" id="csh" style="flex:1">' + shOpt + '</select></div>';
  }
  function viewCmd() {
    call('commander', { station: S.cmd, shift: S.cmdSh || '' }).then(function (r) {
      setHead('Přehled velitele', r.station + ' · jen výjimky');
      var html = cmdBar();
      html += '<div class="tiles"><div class="tile ' + (r.low.length ? 'crit' : 'good') + '" data-tog="cmdLowTog"><div class="lab">Problémové směny</div><div class="val">' + r.low.length + '</div><div class="hint">příštích 60 dní</div></div>' +
        '<div class="tile ' + ((r.toApprove || []).length ? 'warn' : 'good') + '" data-tog="cmdApTog"><div class="lab">Výměny ke schválení</div><div class="val">' + (r.toApprove || []).length + '</div><div class="hint">čekají na schválení</div></div>' +
        '<div class="tile ' + (r.fpd.length ? 'warn' : 'good') + '" data-tog="cmdFpdTog"><div class="lab">FPD ±16 h+</div><div class="val">' + r.fpd.length + '</div><div class="hint">k dnešku nebo na konci roku</div></div>' +
        '<div class="tile ' + (r.vzs.length ? 'warn' : 'good') + '" data-tog="cmdVzsTog"><div class="lab">Propadá VZS</div><div class="val">' + r.vzs.length + '</div><div class="hint">do 30 dní</div></div></div>';
      html += '<div class="list cmdsec" id="cmdLowTog" style="display:none"><h2 class="sec">Problémové směny</h2>' + (r.low.length ? r.low.map(function (d) {
        return '<button class="item" data-day="' + esc(d.date) + '" data-st="' + esc(d.station) + '" data-sh="' + esc(d.shift) + '"><div class="main"><div class="t">' + esc(d.day) + ' · směna ' + esc(d.shift) + '</div><div class="s">chybí ' + esc(d.lacks.join(', ')) + '</div></div><div class="end">' + statusPill(d.status) + '</div></button>';
      }).join('') : '<div class="empty">Všechny směny splňují minima.</div>') + '</div>';
      html += '<div class="list cmdsec" id="cmdFpdTog" style="display:none"><h2 class="sec">FPD mimo pásmo</h2>' + (r.fpd.length ? r.fpd.map(function (x) {
        return '<div class="item"><div class="main"><div class="t">' + esc(x.person.name) + '</div><div class="s">' + esc(x.person.station + ' · směna ' + x.person.shift) + ' · konec roku ' + esc(hrs(x.fpdEnd)) + '</div></div><div class="end"><span class="pill ' + fpdCls(x.fpd) + '">' + esc(hrs(x.fpd)) + '</span></div></div>';
      }).join('') : '<div class="empty">Nikdo nemá FPD ±16 h a více.</div>') + '</div>';
      html += '<div class="list cmdsec" id="cmdVzsTog" style="display:none"><h2 class="sec">Propadající volno za svátek</h2>' + (r.vzs.length ? r.vzs.map(function (x) {
        return '<div class="item"><div class="main"><div class="t">' + esc(x.person.name) + '</div><div class="s">' + esc(num(x.hours) + ' h ze služby ' + cz(x.from)) + '</div></div><div class="end"><span class="pill warn">' + esc(cz(x.expires)) + '</span></div></div>';
      }).join('') : '<div class="empty">V nejbližších 30 dnech nic nepropadá.</div>') + '</div>';
      var ap = r.toApprove || [];
      html += '<div class="list cmdsec" id="cmdApTog" style="display:none"><h2 class="sec">Výměny ke schválení</h2>' + (ap.length ? ap.map(function (s) {
        return '<div class="item"><div class="main"><div class="t">' + esc(czd(s.date)) + ' · ' + esc(s.from) + ' → ' + esc(s.to) + '</div><div class="s">' + esc(nameParts(s.byName)[0] || '') + (s.takerName ? ' · převzal ' + esc(nameParts(s.takerName)[0] || '') : '') + '</div></div><div class="end"><button class="pill accent" data-sok="' + esc(s.id) + '">Schválit</button> <button class="pill" data-srej="' + esc(s.id) + '">Zamítnout</button></div></div>';
      }).join('') : '<div class="empty">Žádné výměny nečekají na schválení.</div>') + '</div>';
      $('#main').innerHTML = html;
      Array.prototype.forEach.call(document.querySelectorAll('[data-tog]'), function (t) { t.onclick = function () { var sec = document.getElementById(t.getAttribute('data-tog')); if (!sec) return; var willOpen = sec.style.display === 'none'; Array.prototype.forEach.call(document.querySelectorAll('.cmdsec'), function (x) { x.style.display = 'none'; }); if (willOpen) { sec.style.display = ''; sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }; });
      Array.prototype.forEach.call(document.querySelectorAll('[data-sok],[data-srej]'), function (b) {
        b.onclick = function () {
          var ok = b.hasAttribute('data-sok');
          call('swapDecide', { id: b.getAttribute(ok ? 'data-sok' : 'data-srej'), decision: ok ? 'approve' : 'reject' }).then(function () { toast(ok ? 'Schváleno' : 'Zamítnuto'); go('velitel'); }).catch(function (e) { toast(e.message); });
        };
      });
      if ($('#cst')) $('#cst').onchange = function () { S.cmd = this.value; go('velitel'); };
      if ($('#csh')) $('#csh').onchange = function () { S.cmdSh = this.value; go('velitel'); };
      bindDays();
    }).catch(fail);
  }

  if (window.matchMedia) { try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch (e) { } }
  boot();
  setTimeout(function () { checkUpdate(true); }, 1500);
})();
