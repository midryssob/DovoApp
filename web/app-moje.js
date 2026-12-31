/* DovoApp – Obrazovka Moje: dlaždice, nejbližší služby, žádosti, výměny, dovolená.
 * Soubory app-*.js se načítají postupně (index.html) a sdílejí globální rozsah; app.js aplikaci spustí. */
'use strict';

/* ---------- Moje ---------- */
/* Řádek žádosti o doplnění – krátké texty, které se zalomí (celé čitelné i na úzkém displeji). */
function reqItemHtml(q) {
  var title = q.incoming
    ? 'Doplnit ' + q.forStation + ' ' + q.forShift + ' · ' + czd(q.date)
    : 'Moje žádost · ' + czd(q.date);
  var sub = q.incoming
    ? 'žádá ' + shortName(q.by || '') + (q.srcShift ? ' · z ' + q.srcStation + ' ' + q.srcShift : '')
    : 'z ' + q.srcStation + ' ' + q.srcShift + ' pro ' + q.forStation + ' ' + q.forShift;
  if (q.need) sub += ' · hledá ' + q.need.toLowerCase();
  var right = q.canDecide
    ? '<div class="end"><button class="pill accent" data-req="' +
      esc(q.id) +
      '">Vybrat</button> <button class="pill" data-rej="' +
      esc(q.id) +
      '">Zamítnout</button></div>'
    : '<div class="end"><span class="pill info">čeká</span></div>';
  return (
    '<div class="item wrap"><div class="main"><div class="t">' +
    esc(title) +
    '</div><div class="s">' +
    esc(sub) +
    '</div>' +
    (q.note ? '<div class="s">' + esc(q.note) + '</div>' : '') +
    '</div>' +
    right +
    '</div>'
  );
}
function reqsHtml(reqs) {
  if (!reqs || !reqs.length) return '';
  return (
    '<h2 class="sec">Žádosti o doplnění (' +
    reqs.length +
    ')</h2><div class="list">' +
    reqs.map(reqItemHtml).join('') +
    '</div>'
  );
}
function bindReqs(reqs) {
  window.REQMAP = {};
  (reqs || []).forEach(function (q) {
    window.REQMAP[q.id] = q;
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-req]'), function (b) {
    b.onclick = function () {
      var q = window.REQMAP[b.getAttribute('data-req')];
      fillSheet(
        { date: q.date, station: q.forStation, shift: q.forShift, day: czd(q.date) },
        q.id,
        q.srcStation,
        q.srcShift,
        q.need
      );
    };
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-rej]'), function (b) {
    b.onclick = function () {
      call('reqDecide', { id: b.getAttribute('data-rej'), decision: 'reject' })
        .then(function () {
          toast('Žádost zamítnuta');
          go(S.tab);
        })
        .catch(function (e) {
          toast(e.message);
        });
    };
  });
}
/* Zrušení převzaté nebo schválené výměny: dvě klepnutí (u schválené se smažou i zápisy v tabulce). */
function bindSwapCancel2(after) {
  Array.prototype.forEach.call(document.querySelectorAll('[data-scancel2]'), function (b) {
    b.onclick = function () {
      if (!b.getAttribute('data-arm')) {
        b.setAttribute('data-arm', '1');
        b.textContent = 'Opravdu zrušit?';
        b.classList.add('accent');
        return;
      }
      b.disabled = true;
      call('swapCancel', { id: b.getAttribute('data-scancel2') })
        .then(function (r) {
          toast(
            'Výměna zrušena' +
              (r && r.removed && r.removed.length
                ? ' – odstraněno z tabulky: ' + r.removed.map(shortName).join(', ')
                : '') +
              (r && r.errors && r.errors.length ? ' (' + r.errors.join('; ') + ')' : '')
          );
          after();
        })
        .catch(function (e) {
          toast(e.message);
          b.disabled = false;
        });
    };
  });
}
/* Skutečné dnešní datum v zařízení; před začátkem evidovaného roku server za „dnes“ bere 1. 1. */
function realToday() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function isToday(ds) {
  return ds === realToday();
}
/* ---------- podrobnosti výměny ----------
 * Klepnutí na řádek výměny (Moje, Velitel) otevře panel se všemi údaji. Data už jsou v odpovědi serveru (swapsFor). */
/* Směny, které v den služby směny „slouzi“ mají volno (převzít může kterákoli z nich). */
function volneSmeny(slouzi) {
  return ['A', 'B', 'C'].filter(function (x) {
    return x !== slouzi;
  });
}
function vymenaCil(s) {
  var m = /^(.*) kdokoli$/.exec(s.to || '');
  if (!m) return s.to || '';
  var volne = volneSmeny(String(s.from || '').slice(-1)); // den slouží směna žadatele
  return m[1] + ' – kterákoli volná směna (' + volne.join(' nebo ') + ')';
}
function vymenaPoznamka(s) {
  // „Hledám: …“ na začátku poznámky opakuje požadovanou pozici, ta má vlastní řádek.
  return s.need ? String(s.note || '').replace(/^Hledám:\s*[^.]*\.?\s*/i, '') : s.note || '';
}
/* Hláška po schválení podle odpovědi serveru: done = zapsáno do tabulek. */
function vymenaSchvalena(r) {
  return r && r.done ? 'Výměna schválena a zapsána do tabulek' : 'Schváleno za vaši směnu, čeká se na druhou směnu';
}
function vymenaUdaje(s) {
  var jmeno = function (n) {
    return nameParts(n || '').join(' ');
  };
  var stav = {
    čeká: 'Čeká, až ji někdo převezme',
    převzato: 'Převzata, čeká na schválení editora jedné ze směn',
    schváleno: 'Schválena'
  };
  var denSlovy = function (ds) {
    return ['pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota', 'neděle'][(pd(ds).getUTCDay() + 6) % 7];
  };
  var out = [
    ['Den služby', denSlovy(s.date) + ' ' + cz(s.date) + ' ' + s.date.slice(0, 4)],
    ['Stav', stav[s.status] || s.status],
    ['Žádá', jmeno(s.byName) + (s.mine ? ' (vy)' : '')],
    ['Požaduje výměnu směny', s.from],
    [s.takerName ? 'Přebírající směna' : 'Požadovaná směna', vymenaCil(s)],
    ['Požadovaná pozice', s.need || 'Kdokoli']
  ];
  // Výměna = prohození dvou služeb: žadatel za to odslouží sousední službu přebírající směny.
  if (s.ret) out.push(['Žadatel za to slouží', denSlovy(s.ret) + ' ' + cz(s.ret) + ' ' + s.ret.slice(0, 4) + ' na směně ' + s.retShift]);
  if (s.takerName) {
    out.push(['Převzal', jmeno(s.takerName)]);
    var ok = [];
    if (s.okFrom) ok.push(s.from);
    if (s.okTo) ok.push(s.to);
    // Stačí schválení jednoho editora; převzatá žádost se souhlasem je z doby, kdy byly potřeba dva.
    if (s.status === 'převzato') out.push(['Schválení', 'čeká – stačí editor směny ' + s.from + ' nebo ' + s.to]);
    if (ok.length) out.push([s.status === 'převzato' ? 'Dřívější souhlas směny' : 'Schválila směna', ok.join(' a ')]);
  }
  out.push(['Poznámka', vymenaPoznamka(s) || '–']);
  return out;
}
function vymenaSheet(s) {
  // Tlačítka v panelu spustí stejné tlačítko v řádku seznamu – pravidla i hlášky zůstávají na jednom místě.
  var akce = [];
  if (s.canTake) akce.push(['data-take', 'Převzít', 'btn']);
  else if (s.canDecide) akce.push(['data-sok', 'Schválit', 'btn'], ['data-srej', 'Zamítnout', 'btn sec']);
  else if (s.canCancel && s.status === 'čeká') akce.push(['data-scancel', 'Zrušit žádost', 'btn sec']);
  openSheet(
    '<h3>Podrobnosti výměny</h3><dl class="udaje">' +
      vymenaUdaje(s)
        .map(function (x) {
          return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>';
        })
        .join('') +
      '</dl>' +
      akce
        .map(function (a) {
          return '<button class="' + a[2] + ' block mt" data-vakce="' + a[0] + '">' + a[1] + '</button>';
        })
        .join('') +
      '<button class="btn sec block mt" id="vymZavrit">Zavřít</button>'
  );
  $('#vymZavrit').onclick = closeSheet;
  Array.prototype.forEach.call(document.querySelectorAll('[data-vakce]'), function (b) {
    b.onclick = function () {
      var attr = b.getAttribute('data-vakce');
      var cil = Array.prototype.filter.call(document.querySelectorAll('#main [' + attr + ']'), function (x) {
        return x.getAttribute(attr) === String(s.id);
      })[0];
      closeSheet();
      if (cil) cil.click();
    };
  });
}
function bindVymenaDetail(list) {
  Array.prototype.forEach.call(document.querySelectorAll('[data-vym]'), function (el) {
    var otevri = function () {
      var s = (list || []).filter(function (x) {
        return String(x.id) === el.getAttribute('data-vym');
      })[0];
      if (s) vymenaSheet(s);
    };
    el.onclick = function (e) {
      if (!e.target.closest('button')) otevri(); // tlačítka v řádku mají vlastní akci
    };
    el.onkeydown = function (e) {
      if (e.target !== el || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      otevri();
    };
  });
}
function vymenaRadek(s) {
  return '<div class="item wrap klik" role="button" tabindex="0" data-vym="' + esc(s.id) + '">';
}
function swapsHtml(list) {
  if (!list || !list.length) return '';
  return (
    '<h2 class="sec">Výměny směn (' +
    list.length +
    ')</h2><div class="list">' +
    list
      .map(function (s) {
        var title = (s.mine ? 'Moje výměna' : s.taken ? 'Převzatá výměna' : s.canDecide ? 'Výměna ke schválení' : 'Nabídka výměny') + ' · ' + czd(s.date) + ' → ' + s.to.replace(/ kdokoli$/, '');
        var sub =
          (s.mine ? 'ze směny ' + s.from : 'z ' + s.from + (s.byName ? ' · ' + nameParts(s.byName)[0] : '')) +
          (s.takerName ? ' · převzal ' + nameParts(s.takerName)[0] : '') +
          (s.need ? ' · hledá ' + s.need.toLowerCase() : '') +
          (vymenaPoznamka(s) ? ' · ' + vymenaPoznamka(s) : '');
        var right;
        if (s.canTake) right = '<button class="pill accent" data-take="' + esc(s.id) + '">Převzít</button>';
        else if (s.canDecide)
          right =
            '<button class="pill accent" data-sok="' +
            esc(s.id) +
            '">Schválit</button> <button class="pill" data-srej="' +
            esc(s.id) +
            '">Zamítnout</button>';
        else if (s.canCancel && s.status === 'čeká')
          right = '<button class="pill" data-scancel="' + esc(s.id) + '">Zrušit</button>';
        else if (s.canCancel)
          right =
            '<span class="pill info">' +
            esc(s.status) +
            '</span> <button class="pill" data-scancel2="' +
            esc(s.id) +
            '">Zrušit výměnu</button>';
        else right = '<span class="pill info">' + esc(s.status) + '</span>';
        return (
          vymenaRadek(s) +
          '<div class="main"><div class="t">' +
          esc(title) +
          '</div><div class="s">' +
          esc(sub) +
          '</div><div class="vic">Podrobnosti ›</div></div><div class="end">' +
          right +
          '</div></div>'
        );
      })
      .join('') +
    '</div>'
  );
}
/* Komu žádost o výměnu poslat: kdokoliv ('*' = obě volné směny), nebo jedna ze dvou směn, do kterých uživatel nepatří. */
function smenyVymeny(moje) {
  return [['*', 'Kdokoliv']].concat(
    volneSmeny(moje).map(function (x) {
      return [x, 'Směna ' + x];
    })
  );
}
function swapFormHtml() {
  var st = ['Chrudim', 'Hlinsko', 'Seč']
    .map(function (x) {
      return '<option>' + x + '</option>';
    })
    .join('');
  var share = window.SWTEXT
    ? '<div class="muted" id="swMsg" style="word-break:break-word">' +
      window.SWTEXT.replace(/</g, '&lt;').replace(/>/g, '&gt;') +
      '</div><button class="btn block" id="swShare" type="button">Zkopírovat text pro WhatsApp</button>'
    : '';
  return (
    '<div class="leave-box"><h2 class="sec">Vyměnit směnu</h2><div class="list"><div class="item" style="flex-direction:column;align-items:stretch;gap:8px">' +
    '<div style="font-weight:600">Vyměnit směnu dne:</div>' +
    '<div id="swStrip" style="display:flex;gap:6px;overflow-x:auto;padding:4px 0"></div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><input class="inp" type="date" id="swDate" style="flex:1;min-width:150px"><select class="sel" id="swSt" style="flex:1;min-width:110px">' +
    st +
    '</select></div>' +
    '<label class="f" style="margin:0">Požadovaná směna<select class="sel" id="swSh" style="margin-top:6px;color:var(--ink);font-weight:400">' +
    smenyVymeny((S.me && S.me.user && S.me.user.shift) || '')
      .map(function (x) {
        return '<option value="' + x[0] + '">' + x[1] + '</option>';
      })
      .join('') +
    '</select></label>' +
    '<label class="f" style="margin:0">Potřebuji<select class="sel" id="swRole" style="margin-top:6px;color:var(--ink);font-weight:400"><option>Kdokoliv</option><option>Velitel</option><option>Strojník</option><option>Lezec</option><option>Strojník + lezec</option><option>Velitel + lezec</option></select></label>' +
    '<div class="muted" style="font-size:12px">Při výběru funkce uvidí a převezme žádost jen ten, kdo ji má v evidenci (u kombinace obě).</div>' +
    '<label class="f" style="margin:0">Poznámka<input class="inp" type="text" id="swNote" maxlength="200" style="margin-top:6px;color:var(--ink);font-weight:400"></label>' +
    share +
    '<button class="btn block" id="swGo">Odeslat žádost</button></div></div></div>'
  );
}
function swMonth(ym, n) {
  var d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1));
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}
function swapCal(ym) {
  window.SWYM = ym;
  var mine = (S.me && S.me.user && S.me.user.shift) || '';
  smenyMesice(ym)
    .then(function (map) {
      var days = Object.keys(map)
        .sort()
        .map(function (ds) {
          return { date: ds, shift: map[ds] };
        });
      var y = +ym.slice(0, 4),
        mo = +ym.slice(5, 7) - 1;
      var lead = (new Date(Date.UTC(y, mo, 1)).getUTCDay() + 6) % 7;
      var grid = 'display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin:6px 0';
      var head = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne']
        .map(function (w) {
          return '<div style="text-align:center;font-size:12px;color:var(--mute)">' + w + '</div>';
        })
        .join('');
      var cells = '';
      for (var i = 0; i < lead; i++) cells += '<div></div>';
      days.forEach(function (d) {
        var bg = shBg(d.shift);
        var mineDay = d.shift === mine;
        cells +=
          '<button type="button" data-swd="' +
          d.date +
          '" style="padding:8px 0;border-radius:8px;color:var(--ink);background:' +
          bg +
          ';border:' +
          (mineDay ? '2px solid var(--ink)' : '1px solid var(--line)') +
          ';opacity:' +
          (mineDay ? 1 : 0.7) +
          ';font-weight:' +
          (mineDay ? 700 : 400) +
          '">' +
          +d.date.slice(8, 10) +
          '</button>';
      });
      $('#swCal').innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between"><button type="button" data-swm="-1">‹</button><b>' +
        ym +
        '</b><button type="button" data-swm="1">›</button></div>' +
        '<div style="' +
        grid +
        '">' +
        head +
        cells +
        '</div>' +
        '<div class="muted" style="font-size:12px">Zeleně směna A · bez barvy B · červeně směna C · tučně vaše směna (' +
        mine +
        ')</div>';
      Array.prototype.forEach.call(document.querySelectorAll('[data-swm]'), function (b) {
        b.onclick = function () {
          swapCal(swMonth(ym, +b.getAttribute('data-swm')));
        };
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-swd]'), function (b) {
        b.onclick = function () {
          var ds = b.getAttribute('data-swd');
          var dd = days.filter(function (x) {
            return x.date === ds;
          })[0];
          if (!dd || dd.shift !== mine) {
            toast('Ten den neslouží vaše směna' + (dd && dd.shift ? ' (slouží ' + dd.shift + ')' : ''));
            return;
          }
          $('#swDate').value = ds;
          $('#swDateLbl').textContent = 'Vybráno: ' + czd(ds);
        };
      });
    })
    .catch(function (e) {
      toast(e.message);
    });
}
function swapStrip() {
  var el = $('#swStrip');
  if (!el || !S.me) return;
  var t = String(S.me.today || ''),
    mine = (S.me.user && S.me.user.shift) || '';
  var y = +t.slice(0, 4),
    mo = +t.slice(5, 7) - 1,
    dd = +t.slice(8, 10);
  var nx = new Date(Date.UTC(y, mo + 1, 1)),
    nym = nx.getUTCFullYear() + '-' + String(nx.getUTCMonth() + 1).padStart(2, '0');
  Promise.all([smenyMesice(t.slice(0, 7)), smenyMesice(nym)])
    .then(function (rs) {
      var map = {};
      rs.forEach(function (r) {
        Object.keys(r).forEach(function (ds) {
          map[ds] = r[ds];
        });
      });
      var html = '';
      for (var i = 0; i < 14; i++) {
        var dt = new Date(y, mo, dd + i);
        var ds =
          dt.getFullYear() +
          '-' +
          String(dt.getMonth() + 1).padStart(2, '0') +
          '-' +
          String(dt.getDate()).padStart(2, '0');
        var sh = map[ds] || '',
          mineDay = !!sh && sh === mine;
        var bg = shBg(sh);
        html +=
          '<button type="button" data-swd2="' +
          ds +
          '" data-own="' +
          (mineDay ? 1 : 0) +
          '" style="flex:0 0 auto;min-width:52px;padding:6px 4px;border-radius:8px;color:var(--ink);background:' +
          bg +
          ';border:' +
          (mineDay ? '2px solid var(--ink)' : '1px solid var(--line)') +
          ';opacity:' +
          (mineDay ? 1 : 0.7) +
          ';font-weight:' +
          (mineDay ? 700 : 400) +
          ';font-size:12px;line-height:1.3">' +
          dt.getDate() +
          '.' +
          (dt.getMonth() + 1) +
          '.<br>' +
          (sh || '–') +
          '</button>';
      }
      el.innerHTML = html;
      Array.prototype.forEach.call(el.querySelectorAll('[data-swd2]'), function (b) {
        b.onclick = function () {
          if (b.getAttribute('data-own') !== '1') {
            toast('Ten den neslouží vaše směna');
            return;
          }
          $('#swDate').value = b.getAttribute('data-swd2');
          Array.prototype.forEach.call(el.querySelectorAll('[data-swd2]'), function (x) {
            x.style.boxShadow = x === b ? '0 0 0 3px #1976d2' : 'none';
          });
        };
      });
    })
    .catch(function (e) {
      toast(e.message);
    });
}
function bindSwaps() {
  bindVymenaDetail((S.me && S.me.swaps) || []);
  var act = function (attr, fn, okMsg) {
    Array.prototype.forEach.call(document.querySelectorAll('[' + attr + ']'), function (b) {
      b.onclick = function () {
        fn(b.getAttribute(attr))
          .then(function (r) {
            toast(typeof okMsg === 'function' ? okMsg(r) : okMsg);
            go(S.tab);
          })
          .catch(function (e) {
            toast(e.message);
          });
      };
    });
  };
  act(
    'data-take',
    function (id) {
      return call('swapTake', { id: id });
    },
    'Výměna převzata, čeká na schválení editora jedné ze směn'
  );
  act(
    'data-scancel',
    function (id) {
      return call('swapCancel', { id: id });
    },
    'Výměna zrušena'
  );
  bindSwapCancel2(function () {
    go(S.tab);
  });
  act(
    'data-sok',
    function (id) {
      return call('swapDecide', { id: id, decision: 'approve' });
    },
    vymenaSchvalena
  );
  act(
    'data-srej',
    function (id) {
      return call('swapDecide', { id: id, decision: 'reject' });
    },
    'Zamítnuto'
  );
  if ($('#swCal')) swapCal(window.SWYM || String((S.me && S.me.today) || '').slice(0, 7));
  swapStrip();
  var shb = $('#swShare');
  if (shb)
    shb.onclick = function () {
      var t = window.SWTEXT || '';
      var ta = document.createElement('textarea');
      ta.value = t;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, t.length);
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e) {
        ok = false;
      }
      document.body.removeChild(ta);
      toast(ok ? 'Text zkopírován. Otevřete WhatsApp a vložte ho.' : 'Označte text výše a zkopírujte ho ručně.');
    };
  if (window.SWSCROLL && $('#swMsg')) {
    window.SWSCROLL = false;
    $('#swMsg').scrollIntoView({ block: 'center' });
  }
  var sb = $('#swGo');
  if (sb)
    sb.onclick = function () {
      var d = $('#swDate').value;
      if (!d) {
        toast('Vyberte den');
        return;
      }
      sb.disabled = true;
      var mineSh = (S.me && S.me.user && S.me.user.shift) || '',
        st = $('#swSt').value,
        sh = $('#swSh').value,
        note = $('#swNote').value,
        role = $('#swRole') ? $('#swRole').value : 'Kdokoliv',
        sent = 0;
      if (role !== 'Kdokoliv') note = 'Hledám: ' + role.toLowerCase() + (note ? '. ' + note : '');
      call('swapCreate', { date: d, station: st, shift: sh, note: note, need: role === 'Kdokoliv' ? '' : role })
        .then(
          function () {
            sent = 1;
          },
          function (e) {
            toast(e.message);
          }
        )
        .then(function () {
          sb.disabled = false;
          if (sent) {
            window.SWTEXT =
              'Shánám výměnu směny dne ' +
              czd(d) +
              ' (stanice ' +
              st +
              (sh === '*' ? '' : ', směna ' + sh) +
              ')' +
              (note ? '. ' + note : '') +
              '. Přihlaste se do aplikace DovoApp a žádost převezměte.';
          }
          if (!sent) return; // důvod už ukázala chybová hláška, formulář zůstává vyplněný
          toast(
            'Žádost odeslána ' +
              (sh === '*' ? 'směnám ' + volneSmeny(mineSh).join(' a ') : 'směně ' + sh) +
              ' (' +
              st +
              ')'
          );
          window.SWSCROLL = true;
          go(S.tab);
        });
    };
}
function swapsView(ym) {
  call('swapsApproved', { ym: ym })
    .then(function (r) {
      setHead('Schválené výměny a doplnění', ymLabel(r.ym));
      var y = ym.slice(0, 4);
      var html =
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:12px">' +
        MONTHS.map(function (mn, i) {
          var key = y + '-' + String(i + 1).padStart(2, '0');
          return (
            '<button class="pill' +
            (key === ym ? ' accent' : '') +
            '" data-ym="' +
            key +
            '" style="justify-content:center">' +
            esc(mn.charAt(0).toUpperCase() + mn.slice(1)) +
            '</button>'
          );
        }).join('') +
        '</div>';
      html +=
        '<div class="muted" style="margin-bottom:8px">' +
        (r.shift ? 'Výměny týkající se směny ' + esc(r.shift) : 'Všechny schválené výměny') +
        '</div>';
      if (!r.list.length) html += '<div class="card muted">V tomto měsíci nejsou žádné schválené výměny.</div>';
      else
        html +=
          '<div class="list">' +
          r.list
            .map(function (x) {
              return (
                '<div class="item"><div class="main"><div class="t">' +
                esc(czd(x.date)) +
                ' · ' +
                esc(x.from) +
                ' ↔ ' +
                esc(x.to) +
                '</div><div class="s">' +
                esc(nameParts(x.byName)[0] || '') +
                (x.takerName ? ' · převzal ' + esc(nameParts(x.takerName)[0] || '') : '') +
                '</div></div>' +
                (x.canCancel
                  ? '<div class="end"><button class="pill" data-scancel2="' +
                    esc(x.id) +
                    '">Zrušit výměnu</button></div>'
                  : '') +
                '</div>'
              );
            })
            .join('') +
          '</div>';
      var fills = r.fills || [];
      html += '<h2 class="sec">Schválená doplnění</h2>';
      if (!fills.length) html += '<div class="card muted">V tomto měsíci nejsou žádná schválená doplnění.</div>';
      else
        html +=
          '<div class="list">' +
          fills
            .map(function (x) {
              return (
                '<div class="item wrap"><div class="main"><div class="t">' +
                esc(czd(x.date)) +
                ' · ' +
                esc(x.to) +
                '</div><div class="s">' +
                esc(shortName(x.person || '') + ' z ' + x.from + (x.presun ? ' (přesun ze služby)' : '')) +
                '</div><div class="s">' +
                esc('žádal ' + shortName(x.byName || '')) +
                '</div></div></div>'
              );
            })
            .join('') +
          '</div>';
      html +=
        '<div class="bar" style="margin-top:12px"><button class="btn sec block" id="swBack">Zpět na směnu</button></div>';
      $('#main').innerHTML = html;
      Array.prototype.forEach.call(document.querySelectorAll('[data-ym]'), function (btn) {
        btn.onclick = function () {
          swapsView(btn.getAttribute('data-ym'));
        };
      });
      $('#swBack').onclick = function () {
        go('smena');
      };
      bindSwapCancel2(function () {
        swapsView(ym);
      });
    })
    .catch(fail);
}
function viewMe() {
  // Hned po startu použít „me“, které právě načetl boot() (dříve se volalo dvakrát za sebou).
  var meZBoot = S.meBoot;
  S.meBoot = null;
  (meZBoot ? Promise.resolve(meZBoot) : call('me'))
    .then(function (m) {
      S.me = m;
      var u = m.user;
      setHead(
        'Dobrý den, ' + firstName(u.name),
        [u.rank, u.station, u.shift ? 'směna ' + u.shift : '', u.role].filter(Boolean).join(' · ')
      );
      var soon = m.lots.slice().sort(function (a, b) {
        return a.expires < b.expires ? -1 : 1;
      })[0];
      var html =
        '<div class="tiles">' +
        '<div class="tile ' +
        (+m.qcur.fpd === 0 ? 'good' : fpdCls(m.qcur.fpd)) +
        '" id="fpdTile" style="cursor:pointer"><div class="lab">FPD ke konci čtvrtletí · ' +
        esc(czd(m.qcur.date)) +
        '</div><div class="val">' +
        esc(hrs(m.qcur.fpd)) +
        '</div><div class="hint" id="fpdHint">podrobnosti ▾</div><div id="qrows" style="display:none;margin-top:8px">' +
        m.quarters
          .map(function (x) {
            return '<div>' + x.q + '. čtvrtletí · ' + esc(czd(x.date)) + ': <b>' + esc(hrs(x.fpd)) + '</b></div>';
          })
          .join('') +
        '<div style="margin-top:4px">Konec roku: <b>' +
        esc(hrs(m.fpdEnd)) +
        '</b></div></div></div>' +
        '<div class="tile ' +
        (m.dovLeft <= 0 ? 'good' : '') +
        '" id="dovTile" style="cursor:pointer;"><div class="lab">Dovolená</div>' +
        (m.dovLeft <= 0 && m.nextLeave
          ? '<div class="val">' +
            esc(czd(m.nextLeave.date)) +
            '</div><div class="hint">' +
            esc(m.dovLeft) +
            ' z ' +
            esc(m.dovTotal) +
            '</div>'
          : '<div class="val">' +
            esc(m.dovLeft) +
            ' <small>z ' +
            esc(m.dovTotal) +
            '</small></div><div class="hint">' +
            (m.dovLeft <= 0 ? 'vše naplánováno' : 'zbývá naplánovat') +
            '</div>') +
        '</div>' +
        '<div class="tile ' +
        (+m.vzs > 0 ? 'warn' : '') +
        '"><div class="lab">Volno za svátek</div><div class="val">' +
        esc(num(m.vzs)) +
        ' <small>h</small></div><div class="hint">' +
        (soon ? 'propadne ' + esc(cz(soon.expires)) + ': ' + esc(num(soon.left)) + ' h' : 'nic nepropadá') +
        '</div></div></div>';
      if (m.lots.length) {
        html +=
          '<h2 class="sec">Volno za svátek po položkách</h2><div class="list">' +
          m.lots
            .map(function (l) {
              return (
                '<div class="item"><div class="main"><div class="t">' +
                esc(num(l.left)) +
                ' h ze služby ' +
                esc(czd(l.date)) +
                '</div><div class="s">čerpá se od nejstarší (FIFO)</div></div>' +
                '<div class="end"><span class="pill warn">propadne ' +
                esc(cz(l.expires)) +
                '</span></div></div>'
              );
            })
            .join('') +
          '</div>';
      }
      html +=
        '<h2 class="sec">Moje nejbližší služby</h2><div class="list">' +
        (m.next.length
          ? m.next
              .map(function (n) {
                var right = n.code
                  ? '<span class="code">' + esc(n.code.code) + '</span>'
                  : n.dopl
                    ? '<span class="pill info">doplnění ' + esc(n.dopl) + '</span>'
                    : '<span class="pill ok"><span class="dot"></span>slouží</span>';
                return (
                  '<button class="item" data-day="' +
                  esc(n.date) +
                  '"' +
                  (n.dopl ? '' : ' data-sh="' + esc(u.shift) + '"') +
                  '><div class="main"><div class="t">' +
                  esc(n.day) +
                  (isToday(n.date) ? ' · dnes' : '') +
                  '</div><div class="s">' +
                  esc(n.holiday ? 'svátek: ' + n.holiday : n.code ? n.code.desc : 'směna ' + u.shift) +
                  '</div></div><div class="end">' +
                  right +
                  '</div></button>'
                );
              })
              .join('')
          : '<div class="empty">Žádné služby v nejbližších týdnech.</div>') +
        '</div>';
      html +=
        '<h2 class="sec">Poslední pohyby</h2><div class="list">' +
        (m.hist.length
          ? m.hist
              .map(function (x) {
                var parts = [];
                if (x.fpd) parts.push('FPD ' + hrs(x.fpd));
                if (x.vzs) parts.push('VZS ' + hrs(x.vzs));
                if (x.dov) parts.push('dovolená ' + x.dov + ' d');
                return (
                  '<div class="item"><div class="main"><div class="t">' +
                  esc(x.text) +
                  '</div><div class="s">' +
                  esc(czd(x.date)) +
                  '</div></div><div class="end muted">' +
                  esc(parts.join(' · ')) +
                  '</div></div>'
                );
              })
              .join('')
          : '<div class="empty">Zatím žádné pohyby.</div>') +
        '</div>';
      html += reqsHtml(m.reqs) + swapsHtml(m.swaps) + swapFormHtml();
      html +=
        '<div class="leave-box"><button class="btn sec block" id="btnLeave">Moje dovolená a nepřítomnost</button><div id="leaveOut"></div></div>';
      $('#main').innerHTML = html;
      bindDays();
      bindReqs(m.reqs);
      if ($('#dovTile'))
        $('#dovTile').onclick = function () {
          if (!$('#leaveOut').innerHTML) showLeave();
          setTimeout(function () {
            $('#leaveOut').scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 400);
        };
      if ($('#fpdTile'))
        $('#fpdTile').onclick = function () {
          var q = $('#qrows'),
            open = q.style.display === 'none';
          q.style.display = open ? '' : 'none';
          $('#fpdHint').textContent = open ? 'sbalit ▴' : 'podrobnosti ▾';
        };
      bindSwaps();
      $('#btnLeave').onclick = function () {
        var o = $('#leaveOut');
        if (o.innerHTML) {
          o.innerHTML = '';
        } else {
          showLeave();
        }
      };
    })
    .catch(fail);
}
function leaveCal(plan, y) {
  var map = {};
  plan.forEach(function (x) {
    map[x.date] = x;
  });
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
      cells +=
        '<span' +
        (c
          ? ' data-ld="' +
            ds +
            '" data-ldesc="' +
            esc(c.desc) +
            '" title="' +
            esc(c.code) +
            '" style="background:' +
            (c.dov ? '#1976d2' : '#c2410c') +
            ';color:#fff;border-radius:50%"'
          : '') +
        '>' +
        d +
        '</span>';
    }
    months +=
      '<div style="border:1px solid var(--line);border-radius:10px;padding:8px"><div style="font-weight:700;margin-bottom:6px">' +
      esc(ymLabel(ym)) +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center;font-size:12px">' +
      cells +
      '</div></div>';
  }
  return (
    '<p class="muted" style="font-size:13px;margin:8px 0">Modře dovolená, oranžově ostatní nepřítomnost. Klepnutím na den zobrazíte, co to je, a k dovolené můžete připsat poznámku.</p><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;margin:10px 0">' +
    months +
    '</div>'
  );
}
function showLeave() {
  call('leave')
    .then(function (r) {
      var kurzy = (r.courses || [])
        .map(function (k) {
          return (
            '<div class="item"><div class="main"><div class="t">' +
            esc(k.day) +
            '</div><div class="s" style="white-space:normal">' +
            esc(k.kind) +
            (k.note ? ' · ' + esc(k.note) : '') +
            (k.result ? ' · ' + esc(k.result) : k.status ? ' · ' + esc(k.status) : '') +
            '</div></div><div class="end"><span class="code" style="background:#6a1b9a;color:#fff">' +
            esc(k.code) +
            '</span></div></div>'
          );
        })
        .join('');
      var den = r.plan.filter(function (x) {
        return !x.course;
      });
      var rows = den.length || kurzy
        ? kurzy +
          den
            .map(function (x) {
              return (
                '<div class="item" data-ldrow="' +
                x.date +
                '"><div class="main"><div class="t">' +
                esc(czd(x.date)) +
                '</div><div class="s">' +
                esc(x.day) +
                ' · ' +
                esc(x.desc) +
                '</div>' +
                (x.note ? '<div class="s">📝 ' + esc(x.note) + '</div>' : '') +
                '</div><div class="end"><span class="code" style="background:' +
                (x.dov ? '#1976d2' : '#c2410c') +
                ';color:#fff">' +
                esc(x.code) +
                '</span></div></div>'
              );
            })
            .join('')
        : '<div class="empty">Zatím nemáte naplánovanou dovolenou ani jinou nepřítomnost.</div>';
      $('#leaveOut').innerHTML =
        '<h2 class="sec">Moje dovolená a nepřítomnost</h2>' +
        '<div class="tiles"><div class="tile ' +
        (r.dovLeft <= 0 ? 'good' : '') +
        '"><div class="lab">Zbývá naplánovat</div><div class="val">' +
        esc(r.dovLeft) +
        ' <small>z ' +
        esc(r.dovTotal) +
        '</small></div><div class="hint">vyčerpáno ' +
        esc(r.dovUsed) +
        '</div></div></div>' +
        '<div class="list">' +
        rows +
        '</div>' +
        '<div id="leaveNote" class="note mt" style="display:none;padding:12px;font-size:15px;line-height:1.4;user-select:text;-webkit-user-select:text;-webkit-touch-callout:default"></div>' +
        leaveCal(r.plan, S.me.today.slice(0, 4));
      Array.prototype.forEach.call(document.querySelectorAll('[data-ld]'), function (el) {
        el.style.cursor = 'pointer';
        el.onclick = function (e) {
          e.preventDefault();
          showDay(el.getAttribute('data-ld'));
        };
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-ldrow]'), function (el) {
        el.style.cursor = 'pointer';
        el.onclick = function () {
          showDay(el.getAttribute('data-ldrow'));
        };
      });
      function showDay(ds) {
        var n = $('#leaveNote');
        var items = r.plan.filter(function (x) {
          return x.date === ds;
        });
        var html = '<div><b>' + esc(czd(ds)) + '</b></div>';
        items.forEach(function (x) {
          html +=
            '<div style="margin-top:8px"><div>' +
            esc(x.desc) +
            ' (' +
            esc(x.code) +
            ')</div>' +
            (x.canNote
              ? '<div style="margin-top:4px">' +
                (x.note ? '📝 ' + esc(x.note) : '<span class="muted">Bez poznámky.</span>') +
                '</div>'
              : '') +
            '<div class="bar" style="gap:6px;margin-top:6px">' +
            (x.canNote
              ? '<button class="btn sec" data-lnote="' +
                esc(x.date) +
                '">' +
                (x.note ? 'Upravit poznámku' : 'Přidat poznámku') +
                '</button>'
              : '') +
            (r.canStorno && !x.course ? '<button class="btn sec" data-sto="' + esc(x.id) + '">Stornovat záznam</button>' : '') +
            (x.course ? '<div class="muted" style="font-size:13px">Patří ke kurzu / ozdravnému pobytu – ruší se celý ve Směna → Plán. nepřítomnost → Kurz / Ozdravný pobyt.</div>' : '') +
            '<button class="btn sec" data-mon="' +
            esc(ds) +
            '">Ukázat v měsíci</button></div></div>';
        });
        n.innerHTML = html;
        n.style.display = 'block';
        n.scrollIntoView({ behavior: 'smooth', block: 'center' });
        Array.prototype.forEach.call(document.querySelectorAll('[data-ldrow]'), function (el) {
          el.style.background = el.getAttribute('data-ldrow') === ds ? 'var(--info-soft)' : '';
        });
        Array.prototype.forEach.call(n.querySelectorAll('[data-lnote]'), function (b) {
          b.onclick = function () {
            var it = items.filter(function (x) {
              return x.canNote;
            })[0];
            noteSheet(S.me.user.id, ds, it ? it.note : '', showLeave);
          };
        });
        Array.prototype.forEach.call(n.querySelectorAll('[data-sto]'), function (b) {
          b.onclick = function () {
            call('storno', { id: b.getAttribute('data-sto') })
              .then(function (r) {
                toast(
                  r && r.swapCancelled
                    ? 'Výměna zrušena' + (r.partner ? ' – odstraněn i zápis: ' + shortName(r.partner) : '')
                    : 'Záznam stornován'
                );
                showLeave();
              })
              .catch(function (err) {
                toast(err.message);
              });
          };
        });
        Array.prototype.forEach.call(n.querySelectorAll('[data-mon]'), function (b) {
          b.onclick = function () {
            var ds = b.getAttribute('data-mon');
            S.ym = ds.slice(0, 7);
            S.keepYm = true;
            go('mesic');
            var tries = 0;
            var t = setInterval(function () {
              var el = document.querySelector('[data-day="' + ds + '"]');
              tries++;
              if (el || tries > 40) {
                clearInterval(t);
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  el.style.boxShadow = '0 0 0 3px #1976d2';
                }
              }
            }, 150);
          };
        });
      }
    })
    .catch(fail);
}
function bindDays() {
  Array.prototype.forEach.call(document.querySelectorAll('[data-day]'), function (b) {
    b.onclick = function () {
      S.date = b.getAttribute('data-day');
      S.keepDate = true;
      if (b.getAttribute('data-st')) S.station = b.getAttribute('data-st');
      if (b.getAttribute('data-sh')) S.shift = b.getAttribute('data-sh');
      go('smena');
    };
  });
}
