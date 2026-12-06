/* DovoApp – Obrazovka Měsíc.
 * Soubory app-*.js se načítají postupně (index.html) a sdílejí globální rozsah; app.js aplikaci spustí. */
'use strict';

/* ---------- Měsíc ---------- */
function monthPick(ym) {
  var y = ym.slice(0, 4),
    cells = '';
  for (var n = 1; n <= 12; n++) {
    var k = y + '-' + (n < 10 ? '0' : '') + n;
    cells +=
      '<button class="pill" style="' +
      shStyle('', k === ym, false) +
      '" data-ym="' +
      k +
      '">' +
      esc(ymLabel(k)) +
      '</button>';
  }
  return (
    '<div id="mpick" class="dates" style="display:none;flex-wrap:wrap;gap:6px;margin:0 0 12px">' + cells + '</div>'
  );
}
function viewMonth() {
  call('month', { ym: S.ym, station: S.station, shift: S.shift })
    .then(function (r) {
      setHead(ymLabel(r.ym), r.station);
      var html =
        '<div class="bar" style="flex-wrap:wrap"><div class="tile" id="mtile" style="cursor:pointer;flex:1;min-width:160px"><div class="lab">Měsíc</div><div class="val" style="font-size:20px">' +
        esc(ymLabel(r.ym)) +
        ' ▾</div></div>' +
        stationSelect('mst', r.station) +
        '</div>' +
        monthPick(r.ym);
      html +=
        '<div class="list">' +
        (r.days.length
          ? r.days
              .map(function (d) {
                var abs =
                  typeof d.absent === 'number'
                    ? d.absent
                      ? 'nepřítomno ' + d.absent
                      : 'všichni ve službě'
                    : d.absent.length
                      ? d.absent
                          .map(function (a) {
                            return shortName(a.name) + ' ' + a.code;
                          })
                          .join(', ')
                      : 'všichni ve službě';
                if (d.dopl.length) abs += ' · doplnění: ' + d.dopl.map(shortName).join(', ');
                return (
                  '<button class="item" style="border-left:6px solid ' +
                  shColor(d.shift) +
                  '" data-day="' +
                  esc(d.date) +
                  '" data-sh="' +
                  esc(d.shift) +
                  '"><div class="main"><div class="t">' +
                  esc(d.day) +
                  ' · směna ' +
                  esc(d.shift) +
                  (isToday(d.date) ? ' · dnes' : '') +
                  (d.holiday ? ' <span class="pill accent">' + esc(d.holiday) + '</span>' : '') +
                  '</div><div class="s">' +
                  esc(abs) +
                  '</div></div>' +
                  '<div class="end">' +
                  statusPill(d.status) +
                  '<div class="muted" style="font-size:12px;margin-top:3px">' +
                  d.osob +
                  ' / ' +
                  d.min +
                  ' osob</div></div></button>'
                );
              })
              .join('')
          : '<div class="empty">V tomto měsíci směna neslouží.</div>') +
        '</div>';

      $('#main').innerHTML = html;

      $('#mtile').onclick = function () {
        var p = $('#mpick');
        p.style.display = p.style.display === 'none' ? 'flex' : 'none';
      };

      if ($('#mst'))
        $('#mst').onchange = function () {
          S.station = this.value;
          go('mesic');
        };
      Array.prototype.forEach.call(document.querySelectorAll('[data-ym]'), function (b) {
        b.onclick = function () {
          S.ym = b.getAttribute('data-ym');
          go('mesic');
        };
      });

      bindDays();
    })
    .catch(fail);
}
