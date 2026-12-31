/* DovoApp – Obrazovka Přehled velitele.
 * Soubory app-*.js se načítají postupně (index.html) a sdílejí globální rozsah; app.js aplikaci spustí. */
'use strict';

/* ---------- Přehled velitele ---------- */
function cmdBar() {
  var stOpt = (S.me.stations || [])
    .map(function (s) {
      return '<option value="' + esc(s) + '"' + (s === S.cmd ? ' selected' : '') + '>' + esc(s) + '</option>';
    })
    .join('');
  if (S.me.user.role === 'Správce')
    stOpt += '<option value="Vše"' + (S.cmd === 'Vše' ? ' selected' : '') + '>Všechny stanice</option>';
  var shOpt = [
    ['', 'Všechny směny'],
    ['A', 'Směna A'],
    ['B', 'Směna B'],
    ['C', 'Směna C']
  ]
    .map(function (x) {
      return '<option value="' + x[0] + '"' + ((S.cmdSh || '') === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
    })
    .join('');
  return (
    '<div class="bar"><select class="sel" id="cst" style="flex:1">' +
    stOpt +
    '</select><select class="sel" id="csh" style="flex:1">' +
    shOpt +
    '</select></div>'
  );
}
function viewCmd() {
  call('commander', { station: S.cmd, shift: S.cmdSh || '' })
    .then(function (r) {
      setHead('Přehled velitele', r.station + ' · jen výjimky');
      var html = cmdBar();
      html +=
        '<div class="bar"><button class="btn sec block" id="btnObnovit" style="font-size:13px;padding:8px 6px">↻ Obnovit z tabulek</button></div>';
      html +=
        '<div class="tiles"><div class="tile ' +
        (r.low.length ? 'crit' : 'good') +
        '" data-tog="cmdLowTog"><div class="lab">Problémové směny</div><div class="val">' +
        r.low.length +
        '</div><div class="hint">příštích 60 dní</div></div>' +
        '<div class="tile ' +
        ((r.toApprove || []).length ? 'warn' : 'good') +
        '" data-tog="cmdApTog"><div class="lab">Výměny ke schválení</div><div class="val">' +
        (r.toApprove || []).length +
        '</div><div class="hint">čekají na schválení</div></div>' +
        '<div class="tile ' +
        (r.fpd.length ? 'warn' : 'good') +
        '" data-tog="cmdFpdTog"><div class="lab">FPD ±16 h+</div><div class="val">' +
        r.fpd.length +
        '</div><div class="hint">k dnešku nebo na konci roku</div></div>' +
        '<div class="tile ' +
        (r.vzs.length ? 'warn' : 'good') +
        '" data-tog="cmdVzsTog"><div class="lab">Propadá VZS</div><div class="val">' +
        r.vzs.length +
        '</div><div class="hint">do 30 dní</div></div>' +
        (function () {
          var dl = r.dopl || [],
            ceka = dl.filter(function (x) {
              return x.status === 'čeká';
            }).length;
          return (
            '<div class="tile ' +
            (ceka ? 'warn' : 'good') +
            '" data-tog="cmdDoplTog"><div class="lab">Doplnění</div><div class="val">' +
            ceka +
            '</div><div class="hint">čeká · ' +
            (dl.length - ceka) +
            ' schváleno (60 dní)</div></div>'
          );
        })() +
        '</div>';
      html +=
        '<div class="list cmdsec" id="cmdDoplTog" style="display:none"><h2 class="sec">Doplnění</h2>' +
        ((r.dopl || []).length
          ? r.dopl
              .map(function (x) {
                return (
                  '<button class="item wrap" data-day="' +
                  esc(x.date) +
                  '" data-st="' +
                  esc(x.station) +
                  '" data-sh="' +
                  esc(x.shift) +
                  '"><div class="main"><div class="t">' +
                  esc(x.day + ' · ' + x.to) +
                  '</div><div class="s">' +
                  esc(
                    x.status === 'čeká'
                      ? 'žádá ' + shortName(x.byName) + ' ze směny ' + x.from
                      : shortName(x.person) + ' z ' + x.from + (x.presun ? ' (přesun ze služby)' : '')
                  ) +
                  '</div></div><div class="end"><span class="pill ' +
                  (x.status === 'čeká' ? 'warn' : 'ok') +
                  '">' +
                  esc(x.status === 'čeká' ? 'čeká' : 'schváleno') +
                  '</span></div></button>'
                );
              })
              .join('')
          : '<div class="empty">Na příštích 60 dní žádná doplnění.</div>') +
        '</div>';
      html +=
        '<div class="list cmdsec" id="cmdLowTog" style="display:none"><h2 class="sec">Problémové směny</h2>' +
        (r.low.length
          ? r.low
              .map(function (d) {
                return (
                  '<button class="item" data-day="' +
                  esc(d.date) +
                  '" data-st="' +
                  esc(d.station) +
                  '" data-sh="' +
                  esc(d.shift) +
                  '"><div class="main"><div class="t">' +
                  esc(d.day) +
                  ' · směna ' +
                  esc(d.shift) +
                  '</div><div class="s">chybí ' +
                  esc(d.lacks.join(', ')) +
                  '</div></div><div class="end">' +
                  statusPill(d.status) +
                  '</div></button>'
                );
              })
              .join('')
          : '<div class="empty">Všechny směny splňují minima.</div>') +
        '</div>';
      html +=
        '<div class="list cmdsec" id="cmdFpdTog" style="display:none"><h2 class="sec">FPD mimo pásmo</h2>' +
        (r.fpd.length
          ? r.fpd
              .map(function (x) {
                return (
                  '<div class="item"><div class="main"><div class="t">' +
                  esc(x.person.name) +
                  '</div><div class="s">' +
                  esc(x.person.station + ' · směna ' + x.person.shift) +
                  ' · konec roku ' +
                  esc(hrs(x.fpdEnd)) +
                  '</div></div><div class="end"><span class="pill ' +
                  fpdCls(x.fpd) +
                  '">' +
                  esc(hrs(x.fpd)) +
                  '</span></div></div>'
                );
              })
              .join('')
          : '<div class="empty">Nikdo nemá FPD ±16 h a více.</div>') +
        '</div>';
      html +=
        '<div class="list cmdsec" id="cmdVzsTog" style="display:none"><h2 class="sec">Propadající volno za svátek</h2>' +
        (r.vzs.length
          ? r.vzs
              .map(function (x) {
                return (
                  '<div class="item"><div class="main"><div class="t">' +
                  esc(x.person.name) +
                  '</div><div class="s">' +
                  esc(num(x.hours) + ' h ze služby ' + cz(x.from)) +
                  '</div></div><div class="end"><span class="pill warn">' +
                  esc(cz(x.expires)) +
                  '</span></div></div>'
                );
              })
              .join('')
          : '<div class="empty">V nejbližších 30 dnech nic nepropadá.</div>') +
        '</div>';
      var ap = r.toApprove || [];
      html +=
        '<div class="list cmdsec" id="cmdApTog" style="display:none"><h2 class="sec">Výměny ke schválení</h2>' +
        (ap.length
          ? ap
              .map(function (s) {
                return (
                  vymenaRadek(s) +
                  '<div class="main"><div class="t">' +
                  esc(czd(s.date)) +
                  ' · ' +
                  esc(s.from) +
                  ' → ' +
                  esc(s.to) +
                  '</div><div class="s">' +
                  esc(nameParts(s.byName)[0] || '') +
                  (s.takerName ? ' · převzal ' + esc(nameParts(s.takerName)[0] || '') : '') +
                  '</div><div class="vic">Podrobnosti ›</div></div><div class="end"><button class="pill accent" data-sok="' +
                  esc(s.id) +
                  '">Schválit</button> <button class="pill" data-srej="' +
                  esc(s.id) +
                  '">Zamítnout</button></div></div>'
                );
              })
              .join('')
          : '<div class="empty">Žádné výměny nečekají na schválení.</div>') +
        '</div>';
      $('#main').innerHTML = html;
      Array.prototype.forEach.call(document.querySelectorAll('[data-tog]'), function (t) {
        t.onclick = function () {
          var sec = document.getElementById(t.getAttribute('data-tog'));
          if (!sec) return;
          var willOpen = sec.style.display === 'none';
          Array.prototype.forEach.call(document.querySelectorAll('.cmdsec'), function (x) {
            x.style.display = 'none';
          });
          if (willOpen) {
            sec.style.display = '';
            sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        };
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-sok],[data-srej]'), function (b) {
        b.onclick = function () {
          var ok = b.hasAttribute('data-sok');
          call('swapDecide', { id: b.getAttribute(ok ? 'data-sok' : 'data-srej'), decision: ok ? 'approve' : 'reject' })
            .then(function (r) {
              toast(ok ? vymenaSchvalena(r) : 'Zamítnuto');
              go('velitel');
            })
            .catch(function (e) {
              toast(e.message);
            });
        };
      });
      bindVymenaDetail(ap);
      if ($('#cst'))
        $('#cst').onchange = function () {
          S.cmd = this.value;
          go('velitel');
        };
      if ($('#csh'))
        $('#csh').onchange = function () {
          S.cmdSh = this.value;
          go('velitel');
        };
      if ($('#btnObnovit'))
        $('#btnObnovit').onclick = function () {
          obnovitZTabulek(S.cmd === 'Vše' ? '' : S.cmd);
        };
      bindDays();
    })
    .catch(fail);
}
