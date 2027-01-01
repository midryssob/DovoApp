/* DovoApp – Základ: stav aplikace, úložiště, ikony, pomocné funkce, volání serveru, motiv.
 * Soubory app-*.js se načítají postupně (index.html) a sdílejí globální rozsah; app.js aplikaci spustí. */
'use strict';

var PREVIEW = !(window.google && google.script && google.script.run);
var PREF = (window.DOVOAPP_CONFIG && window.DOVOAPP_CONFIG.klicUloziste) || ''; // vývoj a provoz na stejné doméně mají oddělené přihlášení
var store = {
  get: function (k) {
    try {
      return localStorage.getItem(PREF + k);
    } catch (e) {
      return null;
    }
  },
  set: function (k, v) {
    try {
      if (v == null) localStorage.removeItem(PREF + k);
      else localStorage.setItem(PREF + k, v);
    } catch (e) {}
  }
};
var S = {
  token: store.get('dt_token'),
  me: null,
  tab: 'moje',
  date: null,
  station: null,
  ym: null,
  shift: null,
  cmd: null,
  vymeny: '',
  theme: store.get('dt_theme') || 'auto'
};
var MONTHS = [
  'leden',
  'únor',
  'březen',
  'duben',
  'květen',
  'červen',
  'červenec',
  'srpen',
  'září',
  'říjen',
  'listopad',
  'prosinec'
];
var WD = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
var GROUPS = [
  ['Dovolená', 'Dovolená'],
  ['Svátek', 'Svátky'],
  ['Nepřítomnost', 'Nepřítomnost'],
  ['Mimořádná přítomnost', 'Mimo směnu – celý den'],
  ['Přeřazení směny', 'Slouží na jiné směně'],
  ['Přeřazení', 'Přeřazení na stanici']
];
var I = {
  me: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  crew: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.5.8 2.5 2.6 3 5.2"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  alert:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 4v5c0 5-3.8 8.3-9 9-5.2-.7-9-4-9-9V7z"/><path d="M12 8v5M12 16.5v.5"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  right:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  swap:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/></svg>',
  clock:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  star: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/></svg>'
};

/* ---------- pomocné ---------- */
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function num(v) {
  return String(Math.round(v * 10) / 10).replace('.', ',');
}
function hrs(v) {
  v = +v || 0;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v)) + ' h';
}
function fpdCls(v) {
  v = Math.abs(+v || 0);
  return v >= 32 ? 'crit' : v >= 16 ? 'warn' : '';
}
function pd(s) {
  var p = s.split('-');
  return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
}
function fd(d) {
  return d.toISOString().slice(0, 10);
}
function addDays(s, n) {
  var d = pd(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fd(d);
}
function cz(s) {
  var p = s.split('-');
  return +p[2] + '. ' + +p[1] + '.';
}
function czd(s) {
  return WD[(pd(s).getUTCDay() + 6) % 7] + ' ' + cz(s);
}
function ymLabel(ym) {
  var p = ym.split('-');
  var m = MONTHS[+p[1] - 1];
  return m.charAt(0).toUpperCase() + m.slice(1) + ' ' + p[0];
}
/* Směna, která slouží v den ds (turnus A → B → C), spočítaná v prohlížeči z kotvy turnusu, kterou posílá server v „me“.
 * Vrací '' když kotva chybí (starší server) – pak se směny načtou ze serveru. */
function smenaDne(ds) {
  var t = S.me && S.me.turnus;
  if (!t || !t.date || ['A', 'B', 'C'].indexOf(t.shift) < 0) return '';
  var diff = Math.round((pd(ds) - pd(t.date)) / 864e5);
  return ['A', 'B', 'C'][(((['A', 'B', 'C'].indexOf(t.shift) + diff) % 3) + 3) % 3];
}
/* Směny dnů daného měsíce: { 'yyyy-mm-dd': 'A' | 'B' | 'C' } – bez volání serveru, se zálohou na „month“. */
function smenyMesice(ym) {
  var y = +ym.slice(0, 4),
    mo = +ym.slice(5, 7),
    out = {},
    n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  if (!smenaDne(ym + '-01')) {
    return call('month', { ym: ym }).then(function (r) {
      ((r && r.days) || []).forEach(function (d) {
        out[d.date] = d.shift;
      });
      return out;
    });
  }
  for (var i = 1; i <= n; i++) {
    var ds = ym + '-' + ('0' + i).slice(-2);
    out[ds] = smenaDne(ds);
  }
  return Promise.resolve(out);
}
function nameParts(n) {
  return String(n).split(',')[0].split(/\s+/).filter(Boolean);
}
function firstName(n) {
  var p = nameParts(n);
  return p[1] || p[0] || '';
}
function initials(n) {
  var p = nameParts(n);
  return ((p[1] || '').charAt(0) + (p[0] || '').charAt(0)).toUpperCase();
}
function shortName(n) {
  var p = nameParts(n);
  return p[0] + (p[1] ? ' ' + p[1].charAt(0) + '.' : '');
}
function quals(q) {
  var o = [];
  if (q.vel) o.push('<span class="v">V</span>');
  else if (q.zv) o.push('<span class="v">ZV</span>');
  if (q.str) o.push('<span class="s">S</span>');
  else if (q.zs) o.push('<span class="s">ZS</span>');
  if (q.lez) o.push('<span class="l">L</span>');
  return o.length ? '<span class="q">' + o.join('') + '</span>' : '';
}
function statusPill(st) {
  return (
    '<span class="pill ' +
    (st === 'OK' ? 'ok' : st === 'NAD MAXIMEM' ? 'warn' : 'crit') +
    '"><span class="dot"></span>' +
    esc(st === 'OK' ? 'V pořádku' : st === 'POD MINIMEM' ? 'Pod minimem' : 'Nad maximem') +
    '</span>'
  );
}
function $(sel) {
  return document.querySelector(sel);
}
var toastT;
function toast(msg) {
  var t = $('#toast');
  t.textContent = msg;
  t.className = 'show';
  clearTimeout(toastT);
  toastT = setTimeout(function () {
    t.className = '';
  }, 2600);
}

function call(action, args) {
  return new Promise(function (resolve, reject) {
    var req = { token: S.token, action: action, args: args || {} };
    // Po 4 s bez odpovědi dát vědět, že se čeká na server (studený start Apps Scriptu).
    var waitT = PREVIEW
      ? null
      : setTimeout(function () {
          toast('Server se probouzí, chvilku strpení…');
        }, 4000);
    var res0 = resolve,
      rej0 = reject;
    resolve = function (v) {
      clearTimeout(waitT);
      res0(v);
    };
    reject = function (e) {
      clearTimeout(waitT);
      rej0(e);
    };
    function done(r) {
      if (r && r.ok) return resolve(r.data);
      if (r && r.auth) {
        S.token = null;
        store.set('dt_token', null);
        if (window.DovoPwa) DovoPwa.poOdhlaseni();
        renderLogin('', r.error);
      }
      reject(new Error(r && r.error ? r.error : 'Neočekávaná chyba.'));
    }
    if (!PREVIEW)
      google.script.run
        .withSuccessHandler(done)
        .withFailureHandler(function (e) {
          var err = new Error(e && e.message ? e.message : 'Spojení se serverem selhalo.');
          err.druh = (e && e.druh) || 'sit'; // odpověď serveru nedorazila – akce se přesto mohla provést
          reject(err);
        })
        .api(req);
    else window.MockApi.api(req).then(done, reject);
  });
}

function applyTheme() {
  var dark =
    S.theme === 'dark' ||
    (S.theme === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  // Android (Chrome, nainstalovaná aplikace): stavový a navigační řádek systému mají barvu theme-color.
  // Barva pozadí aplikace = aplikace působí přes celý displej jako na iOS (dřív červený pruh nahoře i dole).
  // Obě značky (světlá/tmavá podle systému) dostanou barvu zvoleného motivu – platí i ruční volba motivu v účtu.
  Array.prototype.forEach.call(document.querySelectorAll('meta[name="theme-color"]'), function (m) {
    m.setAttribute('content', dark ? '#0e1115' : '#f3f4f6');
  });
}
