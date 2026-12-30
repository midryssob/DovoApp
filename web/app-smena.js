/* DovoApp – Obrazovka Směna (den): obsazení, doplnění, kódy.
 * Soubory app-*.js se načítají postupně (index.html) a sdílejí globální rozsah; app.js aplikaci spustí. */
'use strict';

/* ---------- Směna (den) ---------- */
function stationSelect(id, val) {
  if (!S.me.perms.allStations && !S.me.perms.otherStations) return ''; // Správce a velitelé (jen ke čtení)
  return (
    '<select class="sel" id="' +
    id +
    '" style="flex:0 0 140px">' +
    S.me.stations
      .map(function (s) {
        return '<option' + (s === val ? ' selected' : '') + '>' + esc(s) + '</option>';
      })
      .join('') +
    '</select>'
  );
}
function shColor(sh) {
  return sh === 'A' ? '#2e7d32' : sh === 'C' ? '#c62828' : 'transparent';
}
/* Barva dne podle směny – světlý i tmavý režim (styles.css). */
function shBg(sh) {
  return sh === 'A' ? 'var(--sm-a)' : sh === 'C' ? 'var(--sm-c)' : 'var(--sm-b)';
}
function shStyle(sh, sel, near) {
  var bg = sel ? '#1976d2' : near ? shBg(sh) : 'var(--card)';
  return (
    'background:' +
    bg +
    ';color:' +
    (sel ? '#fff' : 'var(--ink)') +
    ';border:1px solid ' +
    (sel ? '#1976d2' : 'var(--line)') +
    ';' +
    (sel || near ? 'font-weight:700;' : '')
  );
}
function shSegStyle(s) {
  return s === 'A'
    ? 'background:#2e7d32;color:#fff;border-color:#2e7d32;'
    : s === 'C'
      ? 'background:#c62828;color:#fff;border-color:#c62828;'
      : 'background:var(--sm-b);color:var(--ink);border-color:var(--ink);font-weight:700;';
}
function viewDay() {
  call('day', { date: S.date, station: S.station, shift: S.shift })
    .then(function (d) {
      setHead(
        realToday() < d.today
          ? 'Rok ' + d.today.slice(0, 4) + ' začíná směnou ' + (d.todayShift || '–')
          : 'Dnes slouží ' + (d.todayShift ? 'směna ' + d.todayShift : 'nikdo'),
        d.station + ' · ' + d.day + ' · vaše směna ' + ((S.me.user && S.me.user.shift) || '—')
      );
      var c = d.cnt,
        m = d.min;
      function cnt(lbl, v, mn) {
        return (
          '<div class="' +
          (v < mn ? 'bad' : '') +
          '"><b>' +
          v +
          (mn ? '<span class="muted" style="font-size:13px">/' + mn + '</span>' : '') +
          '</b><span>' +
          lbl +
          '</span></div>'
        );
      }
      var html =
        '<div class="bar"><div class="stepper"><button id="prev" aria-label="Předchozí den">' +
        I.left +
        '</button><div class="lbl">' +
        esc(d.day) +
        '<small>' +
        (d.date === d.today
          ? isToday(d.today)
            ? 'dnes'
            : '1. den roku'
          : '<a href="#" id="today" style="color:var(--accent)">' +
            (isToday(d.today) ? 'zpět na dnes' : 'na začátek roku') +
            '</a>') +
        '</small></div><button id="next" aria-label="Další den">' +
        I.right +
        '</button></div>' +
        stationSelect('st', d.station) +
        '</div>' +
        '<div class="seg" style="margin-bottom:12px">' +
        ['A', 'B', 'C']
          .map(function (s) {
            return (
              '<button data-dsh="' +
              s +
              '" class="' +
              (S.shift === s ? 'on' : '') +
              '" style="' +
              (S.shift === s ? shSegStyle(s) : '') +
              '">Směna ' +
              s +
              '</button>'
            );
          })
          .join('') +
        '</div>';
      var mesice = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'],
        rok = d.date.slice(0, 4);
      html +=
        '<select class="sel" id="mes" aria-label="Měsíc" style="margin-bottom:8px">' +
        mesice
          .map(function (n, i) {
            var ym = rok + '-' + (i < 9 ? '0' : '') + (i + 1);
            return '<option value="' + ym + '"' + (ym === d.date.slice(0, 7) ? ' selected' : '') + '>' + n + ' ' + rok + '</option>';
          })
          .join('') +
        '</select>' +
        '<div class="dates" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">' +
        (d.dates || [])
          .map(function (x) {
            return (
              '<button class="pill" style="' +
              shStyle(d.shift, x === d.date, x === d.nearest) +
              '" data-goto="' +
              x +
              '">' +
              esc(czd(x)) +
              (x === d.nearest ? ' · nejbližší' : '') +
              '</button>'
            );
          })
          .join('') +
        '</div>';
      if (S.me.perms.write)
        html +=
          '<div class="bar" style="gap:6px;flex-wrap:wrap">' +
          '<button class="btn sec" id="fill" style="flex:1 1 45%;font-size:13px;padding:8px 6px">' +
          I.plus +
          ' Požádat o doplnění</button>' +
          '<button class="btn sec" id="extra" style="flex:1 1 45%;font-size:13px;padding:8px 6px">' +
          I.clock +
          ' Mimo směnu FPD</button><button class="btn sec" id="btnPlanDay" style="flex:1 1 100%;font-size:13px;padding:8px 6px">Plánovaná nepřítomnost (D, K, OP)</button></div>';
      html +=
        '<div class="bar" style="gap:6px"><button class="btn sec" id="btnSwaps" style="flex:1;font-size:13px;padding:8px 6px">Schválené výměny a doplnění</button>' +
        '<button class="btn sec" id="btnObnovit" style="flex:0 0 auto;font-size:13px;padding:8px 10px" title="Načíst znovu z tabulek DovoTab">↻ Obnovit z tabulek</button></div>' +
        '<div class="bar"><button class="btn sec" id="btnTisk" style="flex:1;font-size:13px;padding:8px 6px">Vytisknout měsíc (' +
        esc(ymLabel(d.date.slice(0, 7))) +
        ')</button></div>';
      if (d.reqs && d.reqs.length) {
        window.REQMAP = {};
        d.reqs.forEach(function (q) {
          window.REQMAP[q.id] = q;
        });
        html +=
          '<h2 class="sec">Žádosti o doplnění (' +
          d.reqs.length +
          ')</h2><div class="list">' +
          d.reqs.map(reqItemHtml).join('') +
          '</div>';
      }
      html +=
        '<div class="card">' +
        (d.holiday ? '<div class="holiday">' + I.star + ' Svátek: ' + esc(d.holiday) + '</div>' : '') +
        '<div class="status"><div class="big">Stav směny · ' +
        esc(d.day) +
        '</div>' +
        statusPill(d.status) +
        '</div>' +
        '<div class="counts">' +
        cnt('osob', c.osob, m.min) +
        cnt('velitelé', c.vel, m.vel) +
        cnt('strojníci', c.str, m.str) +
        cnt('lezci', c.lez, m.lez) +
        '</div>' +
        (d.lacks.length ? '<div class="err">Chybí: ' + esc(d.lacks.join(', ')) + '</div>' : '') +
        '</div>';

      function row(r) {
        var right = r.dopl
          ? '<span class="pill info">doplnění</span>'
          : r.present
            ? '<span class="pill ok"><span class="dot"></span>ve službě</span>'
            : '<span class="code' +
              (r.code && r.code.type === 'skryto' ? ' hide' : '') +
              '">' +
              esc(r.code ? r.code.code || r.code.desc : '') +
              (r.code && r.code.test ? ' ·&nbsp;zk.' : '') +
              '</span>';
        var sub = r.dopl ? 'z ' + r.from : r.code && r.code.type !== 'skryto' ? r.code.desc : '';
        if (r.fpdWarn != null && fpdCls(r.fpdWarn)) sub += ' · FPD ' + hrs(r.fpdWarn);
        var tag = r.canEdit ? 'button' : 'div';
        return (
          '<' +
          tag +
          ' class="item' +
          (r.present ? '' : ' off') +
          '"' +
          (r.canEdit
            ? ' data-pid="' + esc(r.person.id) + '"' + (r.dopl ? ' data-target="' + esc(d.station) + '"' : '')
            : '') +
          '>' +
          '<div class="main"><div class="t">' +
          esc(r.person.name ? shortName(r.person.name) : '') +
          quals(r.person.q) +
          '</div><div class="s">' +
          esc(sub) +
          '</div></div><div class="end">' +
          right +
          '</div></' +
          tag +
          '>'
        );
      }
      html +=
        '<h2 class="sec">Členové směny (' +
        d.rows.length +
        ')</h2><div class="list">' +
        d.rows.map(row).join('') +
        '</div>';
      if (d.dop.length)
        html += '<h2 class="sec">Doplnění z jiných směn</h2><div class="list">' + d.dop.map(row).join('') + '</div>';

      if (S.me.perms.write)
        html +=
          '<p class="muted" style="font-size:13px;margin:4px">Klepnutím na jméno zapíšete nebo stornujete kód. Nabídnou se jen kódy, které pravidla ten den dovolí.</p>';
      $('#main').innerHTML = html;
      $('#prev').onclick = function () {
        S.date = d.prevDate || addDays(d.date, -1);
        go('smena');
      };
      $('#next').onclick = function () {
        S.date = d.nextDate || addDays(d.date, 1);
        go('smena');
      };
      if ($('#today'))
        $('#today').onclick = function (e) {
          e.preventDefault();
          S.date = d.today;
          go('smena');
        };
      if ($('#st'))
        $('#st').onchange = function () {
          S.station = this.value;
          go('smena');
        };
      if ($('#mes'))
        $('#mes').onchange = function () {
          var ym = this.value;
          call('day', { date: ym + '-01', station: S.station, shift: S.shift })
            .then(function (r) {
              S.date = r.nextFrom && r.nextFrom.slice(0, 7) === ym ? r.nextFrom : ym + '-01';
              S.keepDate = true;
              go('smena');
            })
            .catch(fail);
        };
      Array.prototype.forEach.call(document.querySelectorAll('[data-goto]'), function (b) {
        b.onclick = function () {
          S.date = b.getAttribute('data-goto');
          S.keepDate = true;
          go('smena');
        };
      });
      if ($('#btnObnovit'))
        $('#btnObnovit').onclick = function () {
          obnovitZTabulek(S.station);
        };
      if ($('#btnTisk'))
        $('#btnTisk').onclick = function () {
          tiskSheet(d.station, d.shift, d.date.slice(0, 7));
        };
      if ($('#btnSwaps'))
        $('#btnSwaps').onclick = function () {
          swapsView(d.date.slice(0, 7));
        };
      if ($('#btnPlanDay'))
        $('#btnPlanDay').onclick = function () {
          planSheet(d.station, S.shift, d.date.slice(0, 7));
        };
      Array.prototype.forEach.call(document.querySelectorAll('[data-dsh]'), function (b) {
        b.onclick = function () {
          var sh = b.getAttribute('data-dsh');
          call('day', { date: S.date, station: S.station, shift: sh })
            .then(function (r) {
              S.shift = sh;
              S.date = r.nextFrom || S.date;
              go('smena');
            })
            .catch(fail);
        };
      });
      if ($('#fill'))
        $('#fill').onclick = function () {
          reqSheet(d);
        };
      Array.prototype.forEach.call(document.querySelectorAll('[data-req]'), function (b) {
        b.onclick = function () {
          var q = window.REQMAP[b.getAttribute('data-req')];
          fillSheet(
            { date: q.date, station: q.forStation, shift: q.forShift, day: d.day },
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
              go('smena');
            })
            .catch(function (e) {
              toast(e.message);
            });
        };
      });
      if ($('#extra'))
        $('#extra').onclick = function () {
          extraSheet(d.station, d.shift);
        };
      Array.prototype.forEach.call(document.querySelectorAll('[data-pid]'), function (b) {
        b.onclick = function () {
          codeSheet(b.getAttribute('data-pid'), d.date, b.getAttribute('data-target'));
        };
      });
    })
    .catch(fail);
}
