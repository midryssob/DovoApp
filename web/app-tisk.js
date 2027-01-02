/* DovoApp – Tisk měsíce směny na jednu stranu A4 na šířku (vyplněný nebo prázdný rozpis) a žádosti o výměnu směny (A4 na výšku).
 * Data: akce serveru „month“ (nepřítomnosti, doplnění, počty) a „day“ (členové směny a jejich funkce) – jen čtení.
 * Soubory app-*.js se načítají postupně (index.html) a sdílejí globální rozsah; app.js aplikaci spustí. */
'use strict';

/* Školní prázdniny [od, do] (jarní pro okres Chrudim) – jen popisek u data, každý rok doplnit. Bez údajů se popisek netiskne. */
var TISK_PRAZDNINY = {
  2027: [
    ['2027-01-29', '2027-01-29'],
    ['2027-02-15', '2027-02-21'],
    ['2027-10-27', '2027-10-29']
  ]
};
var TISK_DOPLNENI = 5; // počet řádků doplnění jako v listu ZÁPIS

function tiskPrazdniny(ds) {
  return (TISK_PRAZDNINY[ds.slice(0, 4)] || []).some(function (x) {
    return ds >= x[0] && ds <= x[1];
  });
}
/* Jméno bez značky lezce na konci („- L“, „-L“, „- L(I)“) – lezec má vlastní štítek. */
function tiskJmeno(n) {
  return String(n || '')
    .replace(/\s*-\s*L(\s*\(I\))?\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}
function tiskBarva(kod) {
  return /^D\s*\d*$/.test(kod) ? 'dov' : /^V[VZ]S/.test(kod) ? 'sv' : 'jine';
}
/* Text buňky dne: písmo se zmenší podle nejdelšího slova, aby se nic neořízlo (buňka má na šířku nejmíň 19 mm). */
function tiskText(s, pt) {
  var n = Math.max.apply(
      null,
      String(s)
        .split(/\s+/)
        .map(function (x) {
          return x.length;
        })
    ),
    v = Math.max(5, Math.min(pt, Math.floor(820 / n) / 10));
  return v < pt ? '<span style="font-size:' + v + 'pt">' + esc(s) + '</span>' : esc(s);
}
/* Spojí odpovědi „month“ a „day“ do dat rozpisu jedné směny. */
function tiskData(mesic, den, smena) {
  var dny = mesic.days.filter(function (d) {
    return d.shift === smena;
  });
  var osoby = den.rows.map(function (r) {
    return { name: r.person.name, q: r.person.q || {} };
  });
  // Kdo má v měsíci zápis, ale v seznamu členů není, se nesmí ztratit.
  dny.forEach(function (d) {
    d.absent.forEach(function (a) {
      if (
        !osoby.some(function (o) {
          return o.name === a.name;
        })
      )
        osoby.push({ name: a.name, q: {} });
    });
  });
  return { ym: mesic.ym, station: mesic.station, shift: smena, dny: dny, osoby: osoby };
}
/* HTML jedné strany. prazdny = bez zápisů, s jedním volným řádkem. */
function tiskHtml(t, prazdny, stav) {
  var mesic = MONTHS[+t.ym.slice(5, 7) - 1].toUpperCase(),
    rok = t.ym.slice(0, 4),
    dopl = Math.max.apply(
      null,
      [TISK_DOPLNENI].concat(
        t.dny.map(function (d) {
          return d.dopl.length;
        })
      )
    ),
    radku = t.osoby.length + (prazdny ? 1 : 0),
    vyska = Math.min(20, (161 - (prazdny ? 0 : (dopl + 1) * 6.8)) / Math.max(1, radku)).toFixed(2);
  function radek(cls, h, prvni, bunka) {
    return '<tr class="' + cls + '" style="height:' + h + 'mm">' + prvni + t.dny.map(bunka).join('') + '</tr>';
  }
  function stitek(z) {
    return '<i class="z' + z + '">' + z + '</i>';
  }
  var html =
    '<div class="tk-hl"><b>' +
    esc(mesic + ' ' + rok + ' – ' + t.station + ', směna ' + t.shift) +
    '</b><span>' +
    esc(prazdny ? 'Plánování směn a požadavky na dovolenou' : 'Stav k ' + stav) +
    '</span></div><table class="tk-tab"><colgroup><col class="tk-c1">' +
    t.dny
      .map(function () {
        return '<col>';
      })
      .join('') +
    '</colgroup><thead><tr><th class="tk-mes">' +
    esc(mesic) +
    '</th>' +
    t.dny
      .map(function (d) {
        var w = (pd(d.date).getUTCDay() + 6) % 7,
          pr = !d.holiday && tiskPrazdniny(d.date);
        return (
          '<th class="' +
          (w > 4 ? 'tk-vik ' : '') +
          (d.holiday ? 'tk-svatek' : pr ? 'tk-praz' : '') +
          '"><b>' +
          +d.date.slice(8) +
          '.</b>' +
          WD[w] +
          (d.holiday || pr ? '<small>' + (d.holiday ? 'svátek' : 'prázdniny') + '</small>' : '') +
          '</th>'
        );
      })
      .join('') +
    '</tr></thead><tbody>';
  t.osoby.forEach(function (o) {
    html += radek(
      'tk-os',
      vyska,
      '<th class="' +
        (o.q.vel ? 'zV' : o.q.str ? 'zS' : '') +
        '"><div><span>' +
        esc(tiskJmeno(o.name)) +
        '</span>' +
        (o.q.vel ? stitek('V') : '') +
        (o.q.str ? stitek('S') : '') +
        (o.q.lez ? stitek('L') : '') +
        '</div></th>',
      function (d) {
        var a = prazdny
          ? null
          : d.absent.filter(function (x) {
              return x.name === o.name;
            })[0];
        return a ? '<td class="tk-' + tiskBarva(a.code) + '">' + tiskText(a.code, 11) + '</td>' : '<td></td>';
      }
    );
  });
  if (prazdny)
    html += radek('tk-os', vyska, '<th></th>', function () {
      return '<td></td>';
    });
  else {
    for (var i = 0; i < dopl; i++)
      html += radek('tk-dop' + (i ? '' : ' tk-prvni'), 6.8, '<th>Doplnění ' + (i + 1) + '</th>', function (d) {
        return '<td>' + (d.dopl[i] ? tiskText(shortName(tiskJmeno(d.dopl[i])), 8.5) : '') + '</td>';
      });
    var min = t.dny.length ? t.dny[0].min : 0;
    html += radek('tk-poc', 6.8, '<th>Osob ve službě' + (min ? ' (min. ' + min + ')' : '') + '</th>', function (d) {
      return '<td' + (d.status === 'POD MINIMEM' ? ' class="tk-pod"' : '') + '>' + d.osob + (d.status === 'POD MINIMEM' ? ' !' : '') + '</td>';
    });
  }
  return (
    html +
    '</tbody></table><div class="tk-leg">' +
    stitek('V') +
    ' velitel ' +
    stitek('S') +
    ' strojník ' +
    stitek('L') +
    ' lezec' +
    (prazdny ? '' : ' <span>! = obsazení pod minimem (osoby nebo funkce)</span>') +
    '</div>'
  );
}
function tiskStav() {
  var n = new Date();
  return n.getDate() + '. ' + (n.getMonth() + 1) + '. ' + n.getFullYear() + ' ' + n.getHours() + ':' + ('0' + n.getMinutes()).slice(-2);
}
function tiskPriprav() {
  if ($('#tkNahled') && $('#tisk')) document.body.classList.add('tiskne');
}
function tiskUklid() {
  document.body.classList.remove('tiskne');
}
if (window.addEventListener) {
  window.addEventListener('beforeprint', tiskPriprav); // i pro Ctrl+P při otevřeném náhledu
  window.addEventListener('afterprint', function () {
    setTimeout(tiskUklid, 500);
  });
}
/* Ukáže stranu v náhledu panelu (#tkNahled) a stejnou připraví k tisku (#tisk). strana = pravidlo @page, '' = A4 na šířku ze styles.css. */
function tiskUkaz(html, trida, strana) {
  var tisk = $('#tisk'),
    styl = $('#tiskStrana'),
    nahled = $('#tkNahled'),
    list,
    k;
  if (!tisk) {
    tisk = document.createElement('div');
    tisk.id = 'tisk';
    document.body.appendChild(tisk);
  }
  if (!styl) {
    styl = document.createElement('style');
    styl.id = 'tiskStrana';
    document.head.appendChild(styl);
  }
  styl.textContent = strana;
  tisk.innerHTML = nahled.innerHTML = '<div class="' + trida + '">' + html + '</div>';
  list = nahled.firstChild;
  k = nahled.clientWidth / list.offsetWidth;
  list.style.transform = 'scale(' + k + ')';
  nahled.style.height = Math.ceil(list.offsetHeight * k) + 4 + 'px';
}
function tiskSheet(station, smena, ym) {
  loadingSheet('Tisk měsíce');
  var mesic;
  call('month', { ym: ym, station: station, shift: smena })
    .then(function (r) {
      mesic = r;
      var prvni = r.days.filter(function (d) {
        return d.shift === smena;
      })[0];
      return call('day', { date: prvni ? prvni.date : ym + '-01', station: station, shift: smena });
    })
    .then(function (den) {
      if (!sheetIsOpen()) return; // panel mezitím uživatel zavřel
      var t = tiskData(mesic, den, smena),
        stav = tiskStav();
      sheetBody(
        '<h3>Tisk měsíce</h3><div class="sh-sub">' +
          esc(ymLabel(ym) + ' · ' + station + ', směna ' + smena) +
          '</div><div class="seg" style="margin-bottom:10px"><button id="tkPlny">Se zápisy</button><button id="tkPrazdny">Prázdný rozpis</button></div>' +
          '<div id="tkNahled" class="tk-nahled"></div>' +
          '<p class="muted" style="font-size:13px;margin:8px 0">Jedna strana A4 na šířku. V okně tisku jde zvolit i uložení do PDF.</p>' +
          '<button class="btn block" id="tkTisk">Vytisknout</button><button class="btn sec block mt" id="tkZavri">Zavřít</button>'
      );
      function ukaz(prazdny) {
        tiskUkaz(tiskHtml(t, prazdny, stav), 'tk-list', '');
        $('#tkPlny').className = prazdny ? '' : 'on';
        $('#tkPrazdny').className = prazdny ? 'on' : '';
      }
      ukaz(false);
      $('#tkPlny').onclick = function () {
        ukaz(false);
      };
      $('#tkPrazdny').onclick = function () {
        ukaz(true);
      };
      $('#tkZavri').onclick = closeSheet;
      $('#tkTisk').onclick = function () {
        tiskPriprav();
        window.print();
      };
    })
    .catch(function (e) {
      closeSheet();
      fail(e);
    });
}

/* ---------- žádost o výměnu směny ----------
 * Papírový formulář ÚO Chrudim: dvě žádosti na jedné A4 na výšku, mezi nimi čára k rozstřižení. Horní je za žadatele,
 * dolní za toho, kdo výměnu převzal – jména i dny jsou v ní prohozené.
 * Aplikace předvyplní jména a dny služeb; OEČ, podpisy a jejich data se doplňují rukou. */
var ZADOST_PRACOVISTE = 'ÚO Chrudim'; // územní odbor – stejný pro všechny stanice
var ZADOST_STRANA = '@page { size: A4 portrait; margin: 10mm; }';

/* „Novák Jan - L, Bc.“ → „Novák Jan“ */
function zadostJmeno(n) {
  return tiskJmeno(String(n || '').split(',')[0]);
}
function zadostDen(ds) {
  return ds ? +ds.slice(8) + '. ' + +ds.slice(5, 7) + '. ' + ds.slice(0, 4) : '';
}
/* Výměna ze serveru (swapsFor) → [žádost žadatele, žádost přebírajícího]. Řádná směna = den, který dotyčný předává;
 * odsloužená = den, kdy za to slouží; slouzi = kdo ho v řádné směně zastoupí. */
function zadostData(s) {
  var a = zadostJmeno(s.byName),
    b = zadostJmeno(s.takerName),
    den = zadostDen(s.date),
    ret = zadostDen(s.ret);
  return [
    { zadatel: a, radna: den, odslouzena: ret, slouzi: b },
    { zadatel: b, radna: ret, odslouzena: den, slouzi: a }
  ];
}
/* Jeden formulář; rozměry v mm podle papírové předlohy. */
function zadostHtml(z) {
  function popis(x, y, t) {
    return '<span class="tz-p" style="left:' + x + 'mm;top:' + y + 'mm">' + esc(t) + '</span>';
  }
  function pole(vpravo, y, t) {
    // Dlouhé jméno se zmenší, aby se do kolonky vešlo na jeden řádek.
    var v = Math.min(11, Math.floor(1750 / Math.max(1, String(t || '').length)) / 10);
    return (
      '<span class="tz-k' + (vpravo ? ' tz-vp' : '') + '" style="top:' + y + 'mm;font-size:' + v + 'pt">' + esc(t || '') + '</span>'
    );
  }
  function popisVpravo(y, t) {
    return '<span class="tz-p tz-pv" style="top:' + y + 'mm">' + esc(t) + '</span>';
  }
  return (
    '<section class="tz-form"><h1>Žádost o výměnu směny</h1>' +
    popis(6, 18, 'Příjmení a jméno:') +
    pole(0, 18, z.zadatel) +
    popisVpravo(18, 'OEČ:') +
    pole(1, 18, '') +
    popis(6, 31.5, 'Pracoviště:') +
    pole(0, 31.5, ZADOST_PRACOVISTE) +
    popis(6, 44, 'Žádám Vás o výměnu:') +
    popis(9, 51, 'řádná směna dne:') +
    pole(0, 51, z.radna) +
    popisVpravo(51, 'odsloužená dne:') +
    pole(1, 51, z.odslouzena) +
    popis(6, 64.5, 'Slouží') +
    popis(6, 71, 'Příjmení a jméno:') +
    pole(0, 71, z.slouzi) +
    popis(6, 84.5, 'Podpis pracovníka:') +
    pole(0, 84.5, '') +
    popisVpravo(84.5, 'Dne:') +
    pole(1, 84.5, '') +
    popis(6, 97.5, 'Schválil:') +
    pole(0, 97.5, '') +
    popisVpravo(97.5, 'Dne:') +
    pole(1, 97.5, '') +
    '</section>'
  );
}
function zadostSheet(s) {
  var z = zadostData(s);
  openSheet(
    '<h3>Tisk žádosti o výměnu</h3><div class="sh-sub">' +
      esc(z[0].zadatel + ' ↔ ' + z[1].zadatel) +
      '</div><div id="tkNahled" class="tk-nahled"></div>' +
      '<p class="muted" style="font-size:13px;margin:8px 0">Dvě žádosti na jedné straně A4, pro každého z vyměňujících jedna. OEČ, podpisy a jejich data doplňte rukou.' +
      (s.ret ? '' : ' Den druhé služby aplikace u této výměny nezná, doplňte ho v obou žádostech také.') +
      '</p><button class="btn block" id="tkTisk">Vytisknout</button><button class="btn sec block mt" id="tkZavri">Zavřít</button>'
  );
  tiskUkaz(z.map(zadostHtml).join(''), 'tz-list', ZADOST_STRANA);
  $('#tkZavri').onclick = closeSheet;
  $('#tkTisk').onclick = function () {
    tiskPriprav();
    window.print();
  };
}
