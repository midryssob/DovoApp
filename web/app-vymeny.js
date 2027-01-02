/* DovoApp – Obrazovka Výměny směn (otevírá se z Moje): aktuální žádosti, schválené výměny, nová žádost.
 * Soubory app-*.js se načítají postupně (index.html) a sdílejí globální rozsah; app.js aplikaci spustí. */
'use strict';

/* S.vymeny = otevřená část obrazovky ('aktualni' | 'schvalene' | 'nova'), prázdné = běžná obrazovka Moje.
 * Data jsou v odpovědi „me“ (swapsFor na serveru), obrazovka nic dalšího nenačítá. */

/* Rozdělí výměny do skupin; každá je v seznamu jen jednou. Nepřevzatá žádost na den, který už minul, se neukazuje,
 * převzatá ano – editor ji může schválit i zpětně. */
function vymenySkupiny(list, dnes) {
  var g = { schvalit: [], moje: [], prevzate: [], nabidky: [], budouci: [], probehle: [] };
  (list || []).forEach(function (s) {
    var konec = s.ret && s.ret > s.date ? s.ret : s.date;
    if (s.status === 'schváleno') {
      if (s.mine || s.taken) g[konec >= dnes ? 'budouci' : 'probehle'].push(s);
    } else if (s.status === 'čeká' && s.date < dnes) return;
    else if (s.mine) g.moje.push(s);
    else if (s.taken) g.prevzate.push(s);
    else if (s.canDecide) g.schvalit.push(s);
    else if (s.canTake) g.nabidky.push(s);
  });
  var podleDne = function (a, b) {
    return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
  };
  Object.keys(g).forEach(function (k) {
    g[k].sort(podleDne);
  });
  g.probehle.reverse();
  // Co čeká na tohoto uživatele: převzít nabídku, nebo jako editor schválit (i vlastní výměnu).
  g.naMne =
    g.nabidky.length +
    g.schvalit.concat(g.moje, g.prevzate).filter(function (s) {
      return s.canDecide;
    }).length;
  g.aktualni = g.schvalit.length + g.moje.length + g.prevzate.length + g.nabidky.length;
  return g;
}

/* Tlačítko na obrazovce Moje pod dlaždicemi: co se právě děje + počet věcí, které čekají na uživatele. */
function vymenyTlacitko(list, dnes) {
  var g = vymenySkupiny(list, dnes),
    keSchvaleni = g.naMne - g.nabidky.length,
    cekaji = g.moje.concat(g.prevzate).filter(function (s) {
      return !s.canDecide;
    }).length,
    casti = [];
  if (keSchvaleni) casti.push(keSchvaleni + ' ke schválení');
  if (g.nabidky.length) casti.push(g.nabidky.length + ' k převzetí');
  if (cekaji) casti.push(cekaji + (cekaji === 1 ? ' moje čeká' : cekaji < 5 ? ' moje čekají' : ' mých čeká'));
  if (!casti.length && g.budouci.length) casti.push('nejbližší schválená ' + czd(g.budouci[0].date));
  return (
    '<div class="list"><button class="item wrap" id="btnVymeny"><span class="ikona">' +
    I.swap +
    '</span><div class="main"><div class="t">Výměny směn</div><div class="s">' +
    esc(casti.join(' · ') || 'Požádat o výměnu a přehled výměn') +
    '</div></div>' +
    (g.naMne ? '<span class="pocet" aria-label="Čeká na vás: ' + g.naMne + '">' + g.naMne + '</span>' : '') +
    '<span class="sipka">' +
    I.right +
    '</span></button></div>'
  );
}

/* „Chrudim B“ → „B“, když obě směny jsou z téže stanice (stanice je v hlavičce a v podrobnostech). */
function vymenaSmeny(s) {
  var z = String(s.from).split(' '),
    na = String(s.to).split(' ');
  return z[0] === na[0] ? z[1] + ' → ' + na[1] : s.from + ' → ' + s.to;
}
/* Co výměna znamená pro toho, kdo se dívá: kterou službu předá a kterou odslouží. */
function vymenaDopad(s) {
  var ja = s.mine || s.taken || s.canTake;
  if (!ja) return [];
  var hotovo = s.status === 'schváleno',
    den = czd(s.date) + ' (směna ' + String(s.from).slice(-1) + ')',
    ret = s.ret ? czd(s.ret) + ' (směna ' + s.retShift + ')' : ''; // jen v rámci jedné stanice
  var predam = s.mine ? den : ret,
    slouzim = s.mine ? ret : den;
  return [
    predam ? (hotovo ? 'Nesloužíte ' : 'Předáte ') + predam : '',
    slouzim ? (hotovo ? 'Sloužíte ' : 'Odsloužíte ') + slouzim : ''
  ].filter(Boolean);
}
function vymenaStavPill(s) {
  return s.status === 'čeká'
    ? '<span class="pill warn">čeká na převzetí</span>'
    : s.status === 'převzato'
      ? '<span class="pill info">čeká na schválení</span>'
      : '<span class="pill ok">schváleno</span>';
}
function vymenaPolozka(s) {
  var id = esc(s.id),
    kdo = function (n) {
      return shortName(n || '');
    },
    radky = [
      s.mine
        ? s.takerName
          ? 'převzal ' + kdo(s.takerName)
          : ''
        : s.taken || s.canTake
          ? 'žádá ' + kdo(s.byName)
          : kdo(s.byName) + ' ↔ ' + kdo(s.takerName)
    ]
      .concat(vymenaDopad(s))
      .concat([s.need && !s.takerName ? 'Hledá: ' + s.need.toLowerCase() : '', vymenaPoznamka(s)])
      .filter(Boolean);
  var akce = s.canTake
    ? '<button class="btn" data-take="' + id + '">Převzít</button>'
    : s.canDecide
      ? '<button class="btn sec" data-srej="' + id + '">Zamítnout</button><button class="btn" data-sok="' + id + '">Schválit</button>'
      : s.canCancel && s.status === 'čeká'
        ? '<button class="btn sec" data-scancel="' + id + '">Zrušit žádost</button>'
        : s.canCancel
          ? '<button class="btn sec" data-scancel2="' + id + '">Zrušit výměnu</button>'
          : '';
  // Papírová žádost má smysl, až když je známo, kdo směnu převzal; tlačítko je na vlastním řádku nad ostatními.
  var tisk = s.takerName ? '<div class="vym-akce"><button class="btn sec" data-stisk="' + id + '">Vytisknout žádost</button></div>' : '';
  return (
    vymenaRadek(s) +
    '<div class="main"><div class="vym-hl"><div class="t">' +
    esc(czd(s.date) + ' · ' + vymenaSmeny(s)) +
    '</div>' +
    vymenaStavPill(s) +
    '</div>' +
    radky
      .map(function (x) {
        return '<div class="s">' + esc(x) + '</div>';
      })
      .join('') +
    '<div class="vic">Podrobnosti ›</div></div>' +
    tisk +
    (akce ? '<div class="vym-akce">' + akce + '</div>' : '') +
    '</div>'
  );
}
function vymenySeznam(nadpis, list) {
  return list.length
    ? '<h2 class="sec">' + esc(nadpis) + ' (' + list.length + ')</h2><div class="list">' + list.map(vymenaPolozka).join('') + '</div>'
    : '';
}
function vymenyAktualniHtml(g) {
  var sdilet = window.SWTEXT
    ? '<div class="card" id="swMsg"><b>Žádost je odeslaná.</b><div class="muted" style="margin:6px 0 10px;overflow-wrap:anywhere">' +
      esc(window.SWTEXT) +
      '</div><button class="btn sec block" id="swShare" type="button">Zkopírovat text pro WhatsApp</button></div>'
    : '';
  return (
    sdilet +
    (g.aktualni
      ? vymenySeznam('Ke schválení', g.schvalit) +
        vymenySeznam('Moje žádosti', g.moje) +
        vymenySeznam('Převzato', g.prevzate) +
        vymenySeznam('Nabídky k převzetí', g.nabidky)
      : '<div class="card muted">Teď tu není žádná žádost o výměnu. O výměnu požádáte v části Nová žádost.</div>')
  );
}
function vymenySchvaleneHtml(g) {
  if (!g.budouci.length && !g.probehle.length) return '<div class="card muted">Zatím nemáte žádnou schválenou výměnu.</div>';
  return (
    vymenySeznam('Nadcházející', g.budouci) +
    vymenySeznam('Proběhlé', g.probehle) +
    '<div class="muted" style="font-size:13px;margin:0 4px">Schválenou výměnu může zrušit editor jedné ze směn.</div>'
  );
}

/* Vykreslí obrazovku z už načtených dat (S.me). */
function viewVymeny() {
  var g = vymenySkupiny(S.me.swaps, S.me.today),
    casti = [
      ['aktualni', 'Aktuální' + (g.aktualni ? ' (' + g.aktualni + ')' : '')],
      ['schvalene', 'Schválené' + (g.budouci.length ? ' (' + g.budouci.length + ')' : '')],
      ['nova', 'Nová žádost']
    ];
  setHead('Výměny směn', S.me.user.station + (S.me.user.shift ? ' · směna ' + S.me.user.shift : ''));
  $('#main').innerHTML =
    '<button class="zpet" id="vymZpet">' +
    I.left +
    'Moje</button><div class="seg vym-casti">' +
    casti
      .map(function (c) {
        var on = S.vymeny === c[0];
        return '<button data-vcast="' + c[0] + '" aria-pressed="' + on + '"' + (on ? ' class="on"' : '') + '>' + esc(c[1]) + '</button>';
      })
      .join('') +
    '</div><div class="mt">' +
    (S.vymeny === 'nova' ? swapFormHtml() : S.vymeny === 'schvalene' ? vymenySchvaleneHtml(g) : vymenyAktualniHtml(g)) +
    '</div>';
  $('#vymZpet').onclick = vymenyZavri;
  Array.prototype.forEach.call(document.querySelectorAll('[data-vcast]'), function (b) {
    b.onclick = function () {
      S.vymeny = b.getAttribute('data-vcast');
      viewVymeny();
    };
  });
  bindSwaps();
  Array.prototype.forEach.call(document.querySelectorAll('[data-stisk]'), function (b) {
    b.onclick = function () {
      var s = S.me.swaps.filter(function (x) {
        return String(x.id) === b.getAttribute('data-stisk');
      })[0];
      if (s) zadostSheet(s);
    };
  });
}
function vymenyOtevri(cast) {
  S.vymeny = cast || 'aktualni';
  viewVymeny();
  window.scrollTo(0, 0);
}
function vymenyZavri() {
  S.vymeny = '';
  window.SWTEXT = '';
  go('moje');
  window.scrollTo(0, 0);
}
