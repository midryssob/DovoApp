/* DovoApp – Spodní panely: kód, poznámka, žádost, doplnění, novinky, účet, zpětná vazba, plán dovolené.
 * Soubory app-*.js se načítají postupně (index.html) a sdílejí globální rozsah; app.js aplikaci spustí. */
'use strict';

/* ---------- spodní panely ---------- */
/* Tlačítko / gesto Zpět (Android, prohlížeč): otevřený panel dostane vlastní záznam v historii,
 * Zpět ho odebere a panel zavře místo opuštění aplikace. Když se panel zavře jinak (Zavřít, uložení,
 * klepnutí vedle), záznam se uklidí přes history.back() a následný popstate se ignoruje.
 * Panel otevřený hned po zavření (záznam se teprve uklízí) si záznam přidá až po dokončení úklidu. */
var sheetHist = { inEntry: false, pendingBack: false, wantPush: false };
function sheetIsOpen() {
  var r = $('#sheet-root');
  return !!(r && r.innerHTML);
}
function sheetHistPush() {
  try {
    history.pushState({ dovoSheet: 1 }, '');
    sheetHist.inEntry = true;
  } catch (e) {}
}
function openSheet(html) {
  $('#sheet-root').innerHTML =
    '<div class="backdrop" id="bd"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div><div id="sh">' +
    html +
    '</div></div>';
  $('#bd').onclick = closeSheet;
  if (!sheetHist.inEntry) {
    if (sheetHist.pendingBack) sheetHist.wantPush = true;
    else {
      exitGuardArm();
      sheetHistPush();
    }
  }
}
function closeSheet() {
  var r = $('#sheet-root');
  if (r) r.innerHTML = '';
  sheetHist.wantPush = false;
  if (sheetHist.inEntry && !sheetHist.pendingBack) {
    sheetHist.inEntry = false;
    sheetHist.pendingBack = true;
    try {
      history.back();
    } catch (e) {
      sheetHist.pendingBack = false;
    }
  }
}
window.addEventListener('popstate', function () {
  if (sheetHist.pendingBack) {
    // dokončil se úklid po zavření panelu tlačítkem v aplikaci
    sheetHist.pendingBack = false;
    if (sheetHist.wantPush && sheetIsOpen()) sheetHistPush();
    sheetHist.wantPush = false;
    return;
  }
  if (sheetHist.inEntry) {
    // uživatel stiskl Zpět při otevřeném panelu
    sheetHist.inEntry = false;
    var r = $('#sheet-root');
    if (r) r.innerHTML = '';
    return;
  }
  if (history.state && history.state.dovoExit) return;
  // Zpět bez otevřeného panelu odebral pojistku: upozornit, další Zpět do 2 s aplikaci opustí.
  exitGuard.armed = false;
  if (S.vymeny) {
    // Zpět z obrazovky Výměny směn vede na Moje
    exitGuardArm();
    return vymenyZavri();
  }
  toast('Pro ukončení stiskněte Zpět znovu');
  clearTimeout(exitGuard.t);
  exitGuard.t = setTimeout(exitGuardArm, 2000);
});

/* Pojistka „stiskněte znovu pro ukončení“: pod aplikací leží v historii záznam { dovoExit: 1 }.
 * První Zpět ho odebere (jen upozornění), druhé do 2 s opustí aplikaci; potom se pojistka obnoví.
 * Poprvé se vloží až po prvním dotyku – Chrome záznamy přidané bez interakce uživatele při Zpět přeskakuje. */
var exitGuard = { armed: false, t: null };
function exitGuardArm() {
  clearTimeout(exitGuard.t);
  if (exitGuard.armed || sheetHist.pendingBack) return;
  try {
    if (!(history.state && history.state.dovoExit)) history.pushState({ dovoExit: 1 }, '');
    exitGuard.armed = true;
  } catch (e) {}
}
// Po obnovení stránky s otevřeným panelem zůstane v historii jeho starý záznam – přepíše se na pojistku.
try {
  if (history.state && history.state.dovoSheet) history.replaceState({ dovoExit: 1 }, '');
  if (history.state && history.state.dovoExit) exitGuard.armed = true;
} catch (e) {}
document.addEventListener('pointerdown', function prvni() {
  document.removeEventListener('pointerdown', prvni, true);
  if (!sheetHist.inEntry) exitGuardArm();
}, true);
function sheetBody(html) {
  $('#sh').innerHTML = html;
}
function loadingSheet(t) {
  openSheet('<h3>' + esc(t) + '</h3><div class="skeleton mt"></div><div class="skeleton"></div>');
}

/* Poznámka k naplánované dovolené (list POZNÁMKY ve SPRÁVCE). Smí ji psát osoba sama (i Čtenář), editoři její směny a správce. */
function noteSheet(pid, date, text, done) {
  openSheet(
    '<h3>Poznámka k dovolené</h3><div class="sh-sub">' +
      esc(czd(date)) +
      '</div>' +
      '<label class="f" for="lnote">Proč je dovolená zapsaná. Poznámka se uloží i do tabulky směny jako poznámka buňky (lze ji psát a měnit i přímo v tabulce).</label>' +
      '<textarea id="lnote" class="inp" maxlength="200" placeholder="např. rodinná oslava">' +
      esc(text || '') +
      '</textarea>' +
      '<button class="btn block mt" id="lnsave">Uložit poznámku</button>' +
      (text ? '<button class="btn sec block mt" id="lndel">Smazat poznámku</button>' : '') +
      '<button class="btn ghost block mt" id="lncl">Zavřít</button><div id="lnmsg"></div>'
  );
  function send(t, b) {
    b.disabled = true;
    call('note', { pid: pid, date: date, text: t })
      .then(function (r) {
        closeSheet();
        toast(r && r.text ? 'Poznámka uložena' : 'Poznámka smazána');
        if (done) done();
      })
      .catch(function (e) {
        $('#lnmsg').innerHTML = '<div class="err">' + esc(e.message) + '</div>';
        b.disabled = false;
      });
  }
  $('#lncl').onclick = closeSheet;
  $('#lnsave').onclick = function () {
    var t = $('#lnote').value.trim();
    if (!t && !text) {
      $('#lnmsg').innerHTML = '<div class="err">Napište poznámku.</div>';
      return;
    }
    send(t, this);
  };
  if ($('#lndel'))
    $('#lndel').onclick = function () {
      send('', this);
    };
}

function codeSheet(pid, date, target) {
  loadingSheet('Načítám…');
  call('codes', { pid: pid, date: date, target: target || '' })
    .then(function (c) {
      var head =
        '<h3>' +
        esc(c.person.name) +
        '</h3><div class="sh-sub">' +
        esc(c.day) +
        (c.holiday ? ' · svátek ' + esc(c.holiday) : '') +
        ' · dovolená zbývá ' +
        esc(c.dovLeft) +
        ' d · VZS ' +
        esc(num(c.vzs)) +
        ' h</div>';
      if (c.existing) {
        sheetBody(
          head +
            '<div class="card" style="margin-top:12px"><div class="status"><div><div class="big">' +
            esc(c.existing.code === 'DOPL' ? 'Doplnění ' + c.existing.target : c.existing.code) +
            '</div>' +
            '<div class="muted">' +
            esc(c.existing.desc) +
            (c.existing.note ? ' · ' + esc(c.existing.note) : '') +
            '</div></div>' +
            (c.existing.test ? '<span class="pill info">zkušební</span>' : '') +
            '</div><div class="muted" style="font-size:13px">Zapsal: ' +
            esc(c.existing.by) +
            '</div>' +
            (c.existing.canNote
              ? '<div class="note mt" style="user-select:text;-webkit-user-select:text">' +
                (c.existing.leaveNote ? '<b>Poznámka:</b> ' + esc(c.existing.leaveNote) : 'Bez poznámky.') +
                '</div>'
              : '') +
            '</div>' +
            (c.existing.canNote
              ? '<button class="btn sec block" id="lnbtn">' +
                (c.existing.leaveNote ? 'Upravit poznámku' : 'Přidat poznámku') +
                '</button>'
              : '') +
            '<button class="btn block' +
            (c.existing.canNote ? ' mt' : '') +
            '" id="storno">Stornovat záznam</button><button class="btn ghost block mt" id="cl">Zavřít</button><div id="msg"></div>'
        );
        $('#cl').onclick = closeSheet;
        if ($('#lnbtn'))
          $('#lnbtn').onclick = function () {
            noteSheet(c.person.id, c.date, c.existing.leaveNote, function () {
              go(S.tab);
            });
          };
        $('#storno').onclick = function () {
          this.disabled = true;
          call('storno', { id: c.existing.id })
            .then(function (r) {
              closeSheet();
              toast(
                r && r.swapCancelled
                  ? 'Výměna zrušena' +
                      (r.partner ? ' – odstraněn i zápis: ' + shortName(r.partner) : '') +
                      (r.partnerError ? ' (protějšek: ' + r.partnerError + ')' : '')
                  : 'Záznam stornován'
              );
              go(S.tab);
            })
            .catch(function (e) {
              $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>';
              $('#storno').disabled = false;
            });
        };
        return;
      }
      var fpd = c.allowed.filter(function (x) {
        return x.type === 'FPD';
      });
      var html = head;
      GROUPS.forEach(function (g) {
        var items = c.allowed.filter(function (x) {
          return x.type === g[0];
        });
        if (!items.length) return;
        html +=
          '<div class="grp">' +
          esc(g[1]) +
          '</div><div class="chips">' +
          items
            .map(function (x) {
              return (
                '<button class="chip" data-code="' +
                esc(x.code) +
                '"><b>' +
                esc(x.code) +
                '</b>' +
                // „Slouží na jiné směně“: kód (Směna A/B/C) stačí, popis z listu KÓDY by ho jen opakoval.
                (x.type === 'Přeřazení směny' ? '' : '<span>' + esc(x.desc) + '</span>') +
                '</button>'
              );
            })
            .join('') +
          '</div>';
      });
      if (fpd.length) {
        html +=
          '<div class="grp">Výběr FPD</div><div class="bar" style="margin:0"><select class="sel" id="fpdsel" style="flex:1">' +
          fpd
            .map(function (x) {
              return (
                '<option value="' +
                esc(x.code) +
                '"' +
                (x.code === 'FPD 16' ? ' selected' : '') +
                '>' +
                esc(x.desc) +
                '</option>'
              );
            })
            .join('') +
          '</select><button class="btn sec" id="fpdgo">Vybrat</button></div>';
      }
      if (!c.allowed.length) html += '<div class="note">Na tento den nelze osobě zapsat žádný kód.</div>';
      else if (!target)
        html +=
          '<div class="grp">Kurz / ozdravný pobyt / Sport</div><button class="btn sec block" id="kurzOd">Kurz, OP nebo Sport od–do (od ' +
          esc(czd(c.date)) +
          ')</button>';
      sheetBody(html);
      if ($('#kurzOd'))
        $('#kurzOd').onclick = function () {
          courseSheet(c.person.id, c.date);
        };
      Array.prototype.forEach.call(document.querySelectorAll('[data-code]'), function (b) {
        b.onclick = function () {
          confirmCode(c, b.getAttribute('data-code'));
        };
      });
      if ($('#fpdgo'))
        $('#fpdgo').onclick = function () {
          confirmCode(c, $('#fpdsel').value);
        };
    })
    .catch(function (e) {
      sheetBody('<div class="err">' + esc(e.message) + '</div>');
    });
}
function confirmCode(c, code) {
  var x = c.allowed.filter(function (a) {
    return a.code === code;
  })[0];
  sheetBody(
    '<h3>Zapsat ' +
      esc(code) +
      '?</h3><div class="sh-sub">' +
      esc(x.desc) +
      ' · ' +
      esc(c.person.name) +
      ' · ' +
      esc(c.day) +
      '</div>' +
      '<label class="f" for="note">Poznámka (nepovinná – u dovolené se uloží jako poznámka buňky v tabulce směny; u ostatních kódů jen do auditního záznamu)</label><textarea id="note" class="inp" maxlength="200"></textarea>' +
      '<div class="row2"><button class="btn sec" id="bk">Zpět</button><button class="btn" id="ok">Zapsat</button></div><div id="msg"></div>'
  );
  $('#bk').onclick = function () {
    codeSheet(c.person.id, c.date);
  };
  $('#ok').onclick = function () {
    this.disabled = true;
    call('write', { pid: c.person.id, date: c.date, code: code, note: $('#note').value })
      .then(function (r) {
        closeSheet();
        if (r && r.note) {
          toast(r.note);
          go(S.tab);
          return;
        }
        toast(
          (PREVIEW
            ? 'Zapsáno: '
            : r && String(r.id || '').indexOf('T~') === 0
              ? 'Zapsáno do tabulky: '
              : 'Zkušebně zapsáno (mimo tabulky): ') + code
        );
        go(S.tab);
      })
      .catch(function (e) {
        $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>';
        $('#ok').disabled = false;
      });
  };
}

/* Žádost o doplnění – výběr jako u výměny: stanice, „kterákoli volná směna“ nebo konkrétní směna, a „Potřebuji“ (funkce). */
var REQ_NEEDS = ['Kdokoliv', 'Velitel', 'Strojník', 'Lezec', 'Strojník + lezec', 'Velitel + lezec'];
function reqSheet(d) {
  var stations = (S.me && S.me.stations) || ['Chrudim', 'Hlinsko', 'Seč'];
  openSheet(
    '<h3>Požádat o doplnění</h3><div class="sh-sub">Vaše směna: ' +
      esc(d.station + ' · ' + d.shift) +
      '. Vyberte den, stanici a směnu, ze které chcete doplnit.</div>' +
      '<label class="f">Den</label><input type="date" class="sel" id="rdate" value="' +
      esc(d.date) +
      '" style="width:100%">' +
      '<label class="f">Stanice</label><select class="sel" id="rst" style="width:100%">' +
      stations
        .map(function (x) {
          return '<option' + (x === d.station ? ' selected' : '') + '>' + esc(x) + '</option>';
        })
        .join('') +
      '</select>' +
      '<div id="rgrid"></div><div id="rpick"></div>'
  );
  var cache = {};
  function grid(date) {
    var station = $('#rst').value;
    $('#rpick').innerHTML = '';
    $('#rgrid').innerHTML = '<div class="skeleton mt"></div>';
    (cache[date] ? Promise.resolve(cache[date]) : call('freeCrews', { date: date }))
      .then(function (list) {
        cache[date] = list;
        var ORD = ['A', 'B', 'C'],
          mi = ORD.indexOf(d.shift),
          prev = ORD[(mi + 2) % 3],
          next = ORD[(mi + 1) % 3];
        var mine = list
          .filter(function (x) {
            return x.station === station && !(x.station === d.station && x.shift === d.shift);
          })
          .map(function (x) {
            x.rel = x.shift === prev ? 'přede mnou' : x.shift === next ? 'za mnou' : '';
            return x;
          });
        var volne = mine.filter(function (x) {
          return !x.duty;
        });
        var any = volne.length
          ? '<button class="item" aria-pressed="false" data-rs="' +
            esc(station) +
            '|*"><div class="main"><div class="t">' +
            esc(station + ' · kterákoli volná směna (' + volne.map(function (x) { return x.shift; }).join(', ') + ')') +
            '</div><div class="s">Žádost dostanou editoři všech volných směn, vyřídí ji první z nich.</div></div><div class="end"><span class="pill info" data-st="doporučeno">doporučeno</span></div></button>'
          : '';
        $('#rgrid').innerHTML =
          '<div class="note mt" id="rhint">Vyberte, ze které směny chcete doplnit.</div><div class="list">' +
          any +
          mine
            .map(function (x) {
              return (
                '<button class="item" aria-pressed="false" data-rs="' +
                esc(x.station) +
                '|' +
                esc(x.shift) +
                '"><div class="main"><div class="t">' +
                esc(x.station + ' · směna ' + x.shift + (x.duty ? ' · ve službě (přesun)' : '') + (x.rel ? ' · bezprostředně ' + x.rel : '')) +
                '</div><div class="s">' +
                esc(x.osob + ' / ' + x.min + ' osob' + (x.lacks.length ? ' · chybí ' + x.lacks.join(', ') : '')) +
                '</div></div><div class="end"><span class="pill info" data-st="' +
                esc(x.status) +
                '">' +
                esc(x.status) +
                '</span></div></button>'
              );
            })
            .join('') +
          '</div>';
        // Výběr: ostatní možnosti se skryjí, u vybrané je místo stavu „Zrušit výběr“; opětovné klepnutí vrátí celý seznam.
        function select(btn) {
          Array.prototype.forEach.call(document.querySelectorAll('[data-rs]'), function (b) {
            var on = b === btn,
              pl = b.querySelector('.end .pill');
            b.style.display = btn && !on ? 'none' : '';
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
            pl.textContent = on ? 'Zrušit výběr' : pl.getAttribute('data-st');
            pl.className = 'pill ' + (on ? 'accent' : 'info');
          });
          $('#rhint').textContent = btn ? 'Vybraná směna (klepnutím výběr zrušíte):' : 'Vyberte, ze které směny chcete doplnit.';
          if (!btn) $('#rpick').innerHTML = '';
        }
        Array.prototype.forEach.call(document.querySelectorAll('[data-rs]'), function (b) {
          b.onclick = function () {
            if (b.classList.contains('on')) {
              select(null);
              return;
            }
            var p = b.getAttribute('data-rs').split('|');
            select(b);
            pick(date, p[0], p[1], volne);
          };
        });
      })
      .catch(fail);
  }
  function pick(date, station, shift, volne) {
    var kde =
      shift === '*'
        ? 'kterékoli volné směny stanice <b>' + esc(station) + '</b> (' + esc(volne.map(function (x) { return x.shift; }).join(', ')) + ')'
        : 'směny <b>' + esc(station + ' · ' + shift) + '</b>';
    $('#rpick').innerHTML =
      '<div class="note mt">Doplnit z ' +
      kde +
      ' na vaši směnu <b>' +
      esc(d.station + ' · ' + d.shift) +
      '</b>, ' +
      esc(czd(date)).replace(/\.$/, '') +
      '. Žádost dostanou editoři ' +
      (shift === '*' ? 'těchto směn' : 'vybrané směny') +
      ' (OSOBY, sloupec Oprávnění = Editor).</div>' +
      '<label class="f">Potřebuji</label><select class="sel" id="rneed" style="width:100%">' +
      REQ_NEEDS.map(function (x) {
        return '<option>' + esc(x) + '</option>';
      }).join('') +
      '</select><div class="muted" style="font-size:12px">Při výběru funkce nabídne editor jen ty, kdo ji mají v evidenci (u kombinace obě).</div>' +
      '<label class="f">Poznámka</label><input class="sel" id="rnote" style="width:100%" placeholder="např. nemocný kolega">' +
      '<button class="btn block mt" id="rsend">Odeslat žádost</button>';
    $('#rsend').onclick = function () {
      var need = $('#rneed').value;
      $('#rsend').disabled = true;
      call('reqFill', {
        station: station,
        shift: shift,
        forStation: d.station,
        forShift: d.shift,
        date: date,
        need: need === 'Kdokoliv' ? '' : need,
        note: $('#rnote').value
      })
        .then(function () {
          closeSheet();
          toast('Žádost odeslána');
          go('smena');
        })
        .catch(function (e) {
          $('#rsend').disabled = false;
          toast(e.message);
        });
    };
  }
  $('#rdate').onchange = function () {
    grid(this.value);
  };
  $('#rst').onchange = function () {
    grid($('#rdate').value);
  };
  grid(d.date);
}
function fillSheet(d, reqId, srcSt, srcSh, need) {
  loadingSheet('Doplnit směnu');
  // U žádosti vrací server volné členy oslovené směny i sloužící, které lze přesunout (směna zůstane na minimu).
  call('candidates', reqId ? { date: d.date, station: d.station, req: reqId } : { date: d.date, station: d.station })
    .then(function (list) {
      function render(f) {
        f = (f || '').toLowerCase();
        var items = list.filter(function (p) {
          return (
            !f || p.name.toLowerCase().indexOf(f) >= 0 || (p.station + ' ' + p.shift).toLowerCase().indexOf(f) >= 0
          );
        });
        $('#cands').innerHTML = items.length
          ? items
              .slice(0, 60)
              .map(function (p) {
                return (
                  '<button class="item" data-cand="' +
                  esc(p.id) +
                  '"><div class="main"><div class="t">' +
                  esc(p.name) +
                  quals(p.q) +
                  '</div><div class="s">' +
                  esc(p.station + ' · směna ' + p.shift + ' · ' + p.rank) +
                  '</div></div>' +
                  (p.presun ? '<div class="end"><span class="pill info">ve službě · přesun</span></div>' : '') +
                  '</button>'
                );
              })
              .join('')
          : '<div class="empty">Nikdo volný neodpovídá hledání.</div>';
        Array.prototype.forEach.call(document.querySelectorAll('[data-cand]'), function (b) {
          b.onclick = function () {
            var p = list.filter(function (x) {
              return x.id === b.getAttribute('data-cand');
            })[0];
            sheetBody(
              '<h3>Doplnit ' +
                esc(p.name) +
                '?</h3><div class="sh-sub">' +
                esc(d.station + ' · směna ' + d.shift + ' · ' + d.day) +
                '</div>' +
                (p.presun
                  ? '<div class="note">Přesun ze služby: ' +
                    esc(p.name) +
                    ' ten den slouží místo na směně ' +
                    esc(p.station + ' ' + p.shift) +
                    ' na stanici ' +
                    esc(d.station) +
                    '. Doma se zapíše kód „' +
                    esc(d.station) +
                    '“, fond pracovní doby se nemění.</div>'
                  : '<div class="note">Hodiny a případné volno za svátek se započtou na domovskou osobu (' +
                    esc(p.station + ' ' + p.shift) +
                    ').</div>') +
                '<div class="row2"><button class="btn sec" id="bk">Zpět</button><button class="btn" id="ok">Doplnit</button></div><div id="msg"></div>'
            );
            $('#bk').onclick = function () {
              fillSheet(d, reqId, srcSt, srcSh, need);
            };
            $('#ok').onclick = function () {
              this.disabled = true;
              call(
                reqId ? 'reqDecide' : 'write',
                reqId
                  ? { id: reqId, decision: 'approve', pid: p.id }
                  : { pid: p.id, date: d.date, code: 'DOPL', target: d.station }
              )
                .then(function () {
                  closeSheet();
                  toast('Doplněno: ' + p.name);
                  go('smena');
                })
                .catch(function (e) {
                  $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>';
                  $('#ok').disabled = false;
                });
            };
          };
        });
      }
      sheetBody(
        '<h3>Doplnit směnu</h3><div class="sh-sub">' +
          esc(d.station + ' · směna ' + d.shift + ' · ' + d.day) +
          (reqId
            ? '<br>Nabídka: volní členové směny ' +
              esc(srcSt + ' ' + srcSh) +
              ' a sloužící, bez kterých směna zůstane na minimu (přesun).' +
              (need ? '<br>Hledá se: <b>' + esc(need.toLowerCase()) + '</b> – nabídka obsahuje jen ty, kdo funkci mají v evidenci.' : '') +
              '</div>'
            : '<br>Nabídka nezahrnuje členy doplňované směny ani lidi, kteří ten den slouží.</div>') +
          '<input class="inp" id="flt" placeholder="Hledat jméno nebo stanici" autocomplete="off"><div class="list mt" id="cands"></div>'
      );
      render('');
      $('#flt').oninput = function () {
        render(this.value);
      };
    })
    .catch(function (e) {
      sheetBody('<div class="err">' + esc(e.message) + '</div>');
    });
}

function extraSheet(station, shift) {
  loadingSheet('Hodiny mimo směnu');
  Promise.all([
    call('people'),
    call('extraCodes'),
    call('extras', { station: station, shift: shift }).catch(function () {
      return null; // bez seznamu jde dál zapisovat
    })
  ])
    .then(function (r) {
      var people = r[0],
        codes = r[1],
        zapsane = r[2];
      sheetBody(
        '<h3>Hodiny mimo směnu</h3><div class="sh-sub">IMZ, cvičení a další přítomnost mimo řádnou službu. V den služby osoby zápis není možný.</div>' +
          '<label class="f">Osoba</label><select class="sel" id="xp">' +
          people
            .filter(function (p) {
              return !S.me.user.shift || (p.station === S.me.user.station && p.shift === S.me.user.shift);
            })
            .map(function (p) {
              return (
                '<option value="' +
                esc(p.id) +
                '">' +
                esc(p.name + ' (' + p.station + ' ' + p.shift + ')') +
                '</option>'
              );
            })
            .join('') +
          '</select>' +
          '<label class="f">Datum</label><input class="inp" type="date" id="xd" value="' +
          esc(addDays(S.date, 1)) +
          '" min="' +
          S.me.year +
          '-01-01" max="' +
          S.me.year +
          '-12-31">' +
          '<div class="row2" style="margin-top:0"><div><label class="f">Kód</label><select class="sel" id="xc">' +
          codes
            .map(function (c) {
              return '<option value="' + esc(c.code) + '">' + esc(c.desc) + '</option>';
            })
            .join('') +
          '</select></div>' +
          '<div><label class="f">Hodiny</label><input class="inp" type="number" id="xh" min="0.5" max="24" step="0.5" value="8" inputmode="decimal"></div></div>' +
          '<label class="f">Poznámka</label><input class="inp" id="xn" maxlength="200">' +
          '<div class="row2"><button class="btn sec" id="bk">Zavřít</button><button class="btn" id="ok">Zapsat</button></div><div id="msg"></div>' +
          (zapsane
            ? '<h2 class="sec">Zapsané hodiny · ' +
              esc(zapsane.station + ' ' + zapsane.shift) +
              '</h2>' +
              (zapsane.list.length
                ? '<div class="list">' +
                  zapsane.list
                    .map(function (x) {
                      return (
                        '<div class="item"><div class="main"><div class="t">' +
                        esc(x.name) +
                        '</div><div class="s" style="white-space:normal">' +
                        esc(x.day + ' · ' + x.desc + ' · ' + hrs(x.hours) + (x.note ? ' · ' + x.note : '')) +
                        '</div></div><button class="btn sec" style="flex:0 0 auto;font-size:13px;padding:6px 10px" data-xz="' +
                        esc(x.id) +
                        '">Zrušit</button></div>'
                      );
                    })
                    .join('') +
                  '</div>'
                : '<div class="muted">Nic zapsaného.</div>')
            : '')
      );
      /* Zrušení po druhém klepnutí; po úspěchu se panel načte znovu. */
      Array.prototype.forEach.call(document.querySelectorAll('[data-xz]'), function (b) {
        b.onclick = function () {
          if (!b.getAttribute('data-ok')) {
            b.setAttribute('data-ok', '1');
            b.textContent = 'Opravdu zrušit?';
            return;
          }
          b.disabled = true;
          call('storno', { id: b.getAttribute('data-xz') })
            .then(function () {
              toast('Zápis zrušen');
              go(S.tab);
              extraSheet(station, shift);
            })
            .catch(function (e) {
              toast(e.message);
              b.disabled = false;
              b.removeAttribute('data-ok');
              b.textContent = 'Zrušit';
            });
        };
      });
      $('#bk').onclick = closeSheet;
      $('#ok').onclick = function () {
        var b = this;
        b.disabled = true;
        call('write', {
          pid: $('#xp').value,
          date: $('#xd').value,
          code: $('#xc').value,
          hours: String($('#xh').value).replace(',', '.'),
          note: $('#xn').value
        })
          .then(function (r) {
            closeSheet();
            toast(r && r.note ? r.note : 'Zapsáno do FPD');
            go(S.tab);
          })
          .catch(function (e) {
            $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>';
            b.disabled = false;
          });
      };
    })
    .catch(function (e) {
      sheetBody('<div class="err">' + esc(e.message) + '</div>');
    });
}

/*
 * Kurz od–do: aplikace zapíše řádek do listu KURZY v tabulce směny, K do dnů služby a výsledek na kartu FPD
 * (za měsíc N × 7,5 − S × 16, svátek ve všední den kurzu = 7,5 h VZS, u ozdravného pobytu 7,5 h FPD) doplní tabulky do 1–2 minut.
 */
var KURZ_MESICE = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
function kurzNahledHtml(k) {
  var rows = k.months
    .map(function (o) {
      return (
        '<div>' +
        esc(KURZ_MESICE[o.m - 1]) +
        ': ' +
        o.N +
        ' × 7,5 − ' +
        o.S +
        ' × 16 = <b>' +
        esc(hrs(o.h)) +
        '</b></div>'
      );
    })
    .join('');
  return (
    '<div class="note mt">' +
    rows +
    (k.vzs.length
      ? '<div>VZS za svátek ve všední den: <b>+' + esc(num(k.vzsHours)) + ' h</b> (' + esc(k.vzs.map(czd).join(', ')) + ')</div>'
      : '') +
    '<div class="muted" style="font-size:13px;margin-top:4px">Služby v té době: ' +
    (k.services.length ? esc(k.services.map(czd).join(', ')) : 'žádná') +
    (k.saturday ? '<br>Sobota ' + esc(czd(k.saturday)) + ' po skončení: omluvená nepřítomnost (bez hodin).' : '') +
    (k.cut ? '<br>Kurz je zkrácen na evidovaný rok – část v dalším roce tabulky zapíšou samy po přechodu roku.' : '') +
    '</div>' +
    (k.conflicts && k.conflicts.length
      ? '<div class="err" style="margin-top:6px">Ve dnech kurzu už je zapsáno: ' +
        esc(
          k.conflicts
            .map(function (x) {
              return czd(x.date) + ' ' + x.code;
            })
            .join(', ')
        ) +
        '. Nejdřív to zrušte, pak kurz půjde uložit.</div>'
      : '') +
    '</div>'
  );
}
function courseSheet(pid, from, kind) {
  loadingSheet('Kurz / ozdravný pobyt / Sport');
  Promise.all([call('people'), call('courses')])
    .then(function (r) {
      var people = r[0].filter(function (p) {
          return !S.me.user.shift || (p.station === S.me.user.station && p.shift === S.me.user.shift);
        }),
        kurzy = r[1];
      var y = S.me.year,
        d0 = from || S.date,
        od = d0 >= y + '-01-01' && d0 <= y + '-12-31' ? d0 : y + '-01-01';
      sheetBody(
        '<h3>Kurz / ozdravný pobyt / Sport</h3><div class="sh-sub">Za každý měsíc se do FPD zapíše N × 7,5 h (Po–Pá) − S × 16 h (služby v té době). Svátek ve všední den: u kurzu a Sportu 7,5 h VZS, u ozdravného pobytu 7,5 h FPD jako běžný den. Svátek o víkendu nic. Když to končí v pátek, sobota po něm je omluvená nepřítomnost bez hodin. Do dnů služby se zapíše K (kurz), OP (ozdravný pobyt) nebo Sport (soustředění).</div>' +
          '<label class="f">Druh</label><select class="sel" id="kdr"><option value="Kurz">Kurz</option><option value="Ozdravný pobyt"' +
          (kind === 'Ozdravný pobyt' ? ' selected' : '') +
          '>Ozdravný pobyt</option><option value="Sport"' +
          (kind === 'Sport' ? ' selected' : '') +
          '>Sport – soustředění</option></select>' +
          '<label class="f">Osoba</label><select class="sel" id="kp">' +
          people
            .map(function (p) {
              return (
                '<option value="' +
                esc(p.id) +
                '"' +
                (p.id === pid ? ' selected' : '') +
                '>' +
                esc(p.name + ' (' + p.station + ' ' + p.shift + ')') +
                '</option>'
              );
            })
            .join('') +
          '</select>' +
          '<div class="row2" style="margin-top:0"><div><label class="f">Od</label><input class="inp" type="date" id="kod" value="' +
          esc(od) +
          '" min="' +
          y +
          '-01-01" max="' +
          y +
          '-12-31"></div><div><label class="f">Do</label><input class="inp" type="date" id="kdo" value="' +
          esc(addDays(od, 4)) +
          '" min="' +
          y +
          '-01-01" max="' +
          y +
          '-12-31"></div></div>' +
          '<label class="f">Poznámka (název kurzu, místo pobytu)</label><input class="inp" id="kn" maxlength="120">' +
          '<div id="knahled"></div>' +
          '<div class="row2"><button class="btn sec" id="kbk">Zavřít</button><button class="btn" id="kok">Zapsat</button></div><div id="kmsg"></div>' +
          '<h2 class="sec">Kurzy, ozdravné pobyty a Sport směny ' +
          esc(kurzy.station + ' ' + kurzy.shift) +
          '</h2>' +
          (kurzy.list.length
            ? '<div class="list">' +
              kurzy.list
                .map(function (k) {
                  return (
                    '<div class="item"><div class="main"><div class="t">' +
                    esc(k.name) +
                    ' · ' +
                    (k.kind === 'Ozdravný pobyt' ? 'OP · ' : k.kind === 'Sport' ? 'Sport · ' : 'kurz · ') +
                    esc(k.day) +
                    '</div><div class="s" style="white-space:normal">' +
                    esc(k.cancelled ? 'Zrušeno' : k.status || 'Čeká na zpracování') +
                    (k.result && !k.cancelled ? ' · ' + esc(k.result) : '') +
                    (k.note ? ' · ' + esc(k.note) : '') +
                    '</div></div>' +
                    (k.canCancel
                      ? '<button class="btn sec" style="flex:0 0 auto;font-size:13px;padding:6px 10px" data-kz="' +
                        k.row +
                        '" data-kid="' +
                        esc(k.id) +
                        '">Zrušit</button>'
                      : '') +
                    '</div>'
                  );
                })
                .join('') +
              '</div>'
            : '<div class="muted">Žádné kurzy, ozdravné pobyty ani soustředění.</div>')
      );
      var t = null;
      function nahled() {
        clearTimeout(t);
        t = setTimeout(function () {
          if (!$('#kod').value || !$('#kdo').value) return;
          call('coursePreview', { pid: $('#kp').value, from: $('#kod').value, to: $('#kdo').value, kind: $('#kdr').value })
            .then(function (k) {
              if ($('#knahled')) $('#knahled').innerHTML = kurzNahledHtml(k);
            })
            .catch(function (e) {
              if ($('#knahled')) $('#knahled').innerHTML = '<div class="err">' + esc(e.message) + '</div>';
            });
        }, 300);
      }
      $('#kp').onchange = nahled;
      $('#kdr').onchange = nahled;
      $('#kod').onchange = function () {
        if ($('#kdo').value < this.value) $('#kdo').value = this.value;
        nahled();
      };
      $('#kdo').onchange = nahled;
      nahled();
      $('#kbk').onclick = closeSheet;
      $('#kok').onclick = function () {
        var b = this;
        b.disabled = true;
        var druh = $('#kdr').value;
        call('courseAdd', { pid: $('#kp').value, from: $('#kod').value, to: $('#kdo').value, note: $('#kn').value, kind: druh })
          .then(function () {
            closeSheet();
            toast(
              ({ 'Ozdravný pobyt': 'Ozdravný pobyt zapsán. Tabulky doplní OP', Sport: 'Soustředění zapsáno. Tabulky doplní Sport' }[druh] || 'Kurz zapsán. Tabulky doplní K') +
                ' a FPD do 1–2 minut.'
            );
            go(S.tab);
          })
          .catch(function (e) {
            $('#kmsg').innerHTML = '<div class="err">' + esc(e.message) + '</div>';
            b.disabled = false;
          });
      };
      Array.prototype.forEach.call(document.querySelectorAll('[data-kz]'), function (b) {
        b.onclick = function () {
          if (!window.confirm('Zrušit? Tabulky odeberou K/OP/Sport i řádky FPD a VZS.')) return;
          b.disabled = true;
          call('courseCancel', { station: kurzy.station, shift: kurzy.shift, row: +b.getAttribute('data-kz'), id: b.getAttribute('data-kid') })
            .then(function () {
              toast('Zrušeno. Tabulky zápisy odeberou do 1–2 minut.');
              courseSheet($('#kp') ? $('#kp').value : pid, from, $('#kdr') ? $('#kdr').value : kind);
            })
            .catch(function (e) {
              toast(e.message);
              b.disabled = false;
            });
        };
      });
    })
    .catch(function (e) {
      sheetBody('<div class="err">' + esc(e.message) + '</div>');
    });
}

/* Novinky pro uživatele (nejnovější nahoře). Při každé uživatelsky viditelné změně doplnit sem i do docs/CHANGELOG.md. */
var NOVINKY = [
  {
    d: '2027-01-02',
    t: [
      'Soustředění sportovního družstva se nově zapisuje od–do a počítá stejně jako kurz: Směna → Plán. nepřítomnost → Sport. Za měsíc N × 7,5 h (Po–Pá) − S × 16 h (služby) do FPD, svátek ve všední den 7,5 h VZS. Do dnů služby se zapíše Sport. Dřívější jednotlivé zápisy Sport se nemění.'
    ]
  },
  {
    d: '2027-01-02',
    t: [
      'Ozdravný pobyt: svátek ve všední den se nově počítá jako běžný den, tedy 7,5 h do FPD. Hodiny volna za svátek (VZS) za něj nevznikají. Za svátek o víkendu se nepřipisuje nic. U kurzů se nic nemění.'
    ]
  },
  {
    d: '2027-01-02',
    t: [
      'Žádost o výměnu směny si můžete vytisknout předvyplněnou: Moje → Výměny směn → u převzaté nebo schválené výměny klepněte na „Vytisknout žádost“. Na stránce jsou dvě žádosti, pro každého z vyměňujících jedna. Jména, dny služeb a pracoviště jsou vyplněné, OEČ, podpisy a jejich data doplníte rukou.'
    ]
  },
  {
    d: '2027-01-02',
    t: [
      'VVS (volno ve svátek) už nic neodečítá z FPD ani z dříve nadělaného volna za svátek (VZS). Za svátek, kdy máte VVS, se jen nepřipíšou hodiny VZS. Kód VZS se počítá jako dosud.',
      'VZS (volno za svátek) už nejde zapsat na den svátku – ve svátek se zapisuje VVS.'
    ]
  },
  {
    d: '2027-01-01',
    t: [
      'Výměny směn mají vlastní obrazovku: na stránce Moje klepněte pod dlaždicemi na „Výměny směn“. Najdete tam aktuální žádosti a nabídky, schválené výměny a formulář nové žádosti. Číslo na tlačítku ukazuje, kolik výměn čeká na vás.',
      'U každé vaší výměny je vidět, kterou službu předáte a kterou za ni odsloužíte.'
    ]
  },
  {
    d: '2027-01-01',
    upo: true, // jen komu jsou upozornění zpřístupněná (Správa aplikace)
    t: [
      'Upozornění do telefonu, i na zamčenou obrazovku: účet → Upozornění → „Zapnout na tomto zařízení“. Přijde vám převzetí a schválení výměny, nová nabídka výměny, změna, kterou vám zapsal někdo jiný, a večer předem připomínka vyměněné služby. Editoři navíc dostanou výměny ke schválení a žádosti o doplnění.',
      'Co chcete dostávat, si zvolíte v témže panelu. Na začátku je zapnuté vše. Důvod nepřítomnosti se v upozornění nikdy neukazuje.',
      'iPhone: upozornění fungují jen v aplikaci otevřené z ikony na ploše (Safari → Sdílet → Přidat na plochu, iOS 16.4 a novější).'
    ]
  },
  {
    d: '2026-12-31',
    t: [
      'Výměna směny: ke schválení stačí jeden editor – ze směny, ze které se mění, nebo ze směny, která službu přebírá. Po schválení se výměna hned zapíše do tabulek.',
      'Převzatou výměnu nově vidí v Moje → Výměny směn i ten, kdo ji převzal, a to i po schválení.',
      'Schválená výměna se v tabulkách zapisuje oběma jako „Směna A/B/C“ podle toho, na kterou směnu kdo jde: žadateli v den, který mění, tomu, kdo ji převzal, u jeho sousední služby. Prohodí se tak obě služby. Datum druhé služby je v podrobnostech výměny.'
    ]
  },
  {
    d: '2026-12-30',
    t: [
      'Výměna směny: v nové kolonce „Požadovaná směna“ zvolíte, komu žádost půjde – kdokoliv (obě ostatní směny), nebo jen jedna z nich.',
      'Důvody nepřítomnosti: tlačítka ve skupině „Slouží na jiné směně“ ukazují jen směnu, bez popisku „Jde sloužit na směnu…“.',
      'Tisk měsíce: Směna → vyberte směnu a měsíc → „Vytisknout měsíc“. Rozpis směny se zápisy, doplněním a počty osob na jedné straně A4 na šířku. Přepínačem „Prázdný rozpis“ vytisknete tabulku bez zápisů k plánování.',
      'Výměny směn: klepnutím na žádost se otevře okno se všemi podrobnostmi – den, kdo žádá, požadovaná směna a pozice, stav, schválení a celá poznámka. Žádost jde převzít, schválit nebo zamítnout i odtud.',
      'Po odeslání žádosti o výměnu hláška správně uvádí obě směny, kterým žádost přišla (dřív „Odesláno na 1 směny“, i když ji dostaly obě).'
    ]
  },
  {
    d: '2026-12-28',
    t: [
      'Zapomenuté heslo: když si jdete do pošty pro ověřovací kód, aplikace po návratu znovu nabídne jeho zadání. Na obrazovce žádosti o kód je nově i tlačítko „Kód už mám“.'
    ]
  },
  {
    d: '2026-12-27',
    t: [
      'Hodiny mimo směnu (IMZ, cvičení…) jde nově i zrušit: Směna → „Mimo směnu FPD“, dole seznam zapsaných hodin s tlačítkem Zrušit.',
      'Tmavý režim: lépe čitelné texty, okraje, dny směn a vybraný den v „Moje dovolená a nepřítomnost“.'
    ]
  },
  {
    d: '2026-12-27',
    t: [
      'Aplikace běží na ostrých tabulkách DovoTab: co zapíšete, je rovnou v evidenci směn.',
      'Zápisy, žádosti a výměny ze zkušebního období se nepřenesly – zadejte je prosím znovu.',
      'Přihlášení je potřeba jednou zopakovat – stejný e-mail a stejné heslo jako dosud.',
      'Chyby a nejasnosti hlaste přes Zpětnou vazbu v menu účtu.'
    ]
  },
  {
    d: '2026-12-22',
    t: [
      'Volno za svátek (VZS) převedené z minulého roku se počítá do zůstatku a čerpá se jako nejstarší, každá položka se svým datem propadnutí.',
      'V den propadnutí jde VZS ještě vybrat, propadá až po něm (stejně jako v tabulkách).'
    ]
  },
  {
    d: '2026-12-22',
    t: [
      'Kurz a ozdravný pobyt se plánují v „Plán. nepřítomnost“ (volba Kurz / Ozdravný pobyt, termín od–do). Samostatné tlačítko Kurz / OP na Směně zrušeno.',
      'Na obrazovce Směna je nově výběr měsíce – přeskočí rovnou na první službu vybrané směny v daném měsíci.'
    ]
  },
  {
    d: '2026-12-22',
    t: [
      'Kurzy a ozdravné pobyty se ukazují i v „Moje dovolená a nepřítomnost“ (jeden řádek od–do s výsledkem, dny v kalendáři).',
      'Ozdravný pobyt se nově zapisuje stejně jako kurz: Směna → „Kurz / OP“, druh Ozdravný pobyt. Výpočet je stejný (N × 7,5 − S × 16 za měsíc, svátek ve všední den = 7,5 h VZS, sobota po pátečním konci bez hodin), do dnů služby se zapíše OP. Po jednotlivých dnech už OP zapsat nejde.'
    ]
  },
  {
    d: '2026-12-21',
    t: [
      'Nově Kurz: na obrazovce Směna tlačítko „Kurz“, nebo klepnutím na člověka v plánu dne → „Kurz od–do“ (osoba a datum od se předvyplní). Zadáte osobu, od a do a aplikace hned ukáže výpočet: za každý měsíc N × 7,5 h (Po–Pá kurzu bez svátků) − S × 16 h (služby v době kurzu). Svátek ve všední den kurzu dává 7,5 h VZS. Když kurz končí v pátek, sobota po něm je omluvená nepřítomnost bez hodin.',
      'Tabulky pak do 1–2 minut zapíšou K do dnů služby a výsledek na kartu FPD. Kurz lze stejně zapsat i přímo v tabulce směny na listu KURZY a v seznamu kurzů ho lze zrušit.',
      'Kurz hlídá střety: když má člověk ve dnech kurzu už něco zapsáno (dovolenou, výměnu, doplnění jiné směny, FPD), náhled to ukáže a kurz nejde uložit, dokud se to nezruší. Kdo je na kurzu, se nenabízí k doplnění a nejde mu ve dnech kurzu nic zapsat ani převzít výměnu.',
      'Změna termínu kurzu: kurz v seznamu zrušte a zapište znovu s novými daty.'
    ]
  },
  {
    d: '2026-12-19',
    t: [
      'Android: tlačítko nebo gesto Zpět zavře otevřený panel (poznámku, žádost, Novinky, účet…) a aplikaci neopustí.',
      'Když žádný panel otevřený není, první Zpět jen upozorní „Pro ukončení stiskněte Zpět znovu“ a aplikaci zavře až druhé stisknutí do 2 sekund.'
    ]
  },
  {
    d: '2026-12-16',
    t: [
      'Žádost o doplnění má stejný výběr jako výměna: zvolíte stanici a buď „kterákoli volná směna“ (žádost dostanou editoři všech volných směn a vyřídí ji první z nich), nebo konkrétní směnu. V „Potřebuji“ můžete vybrat funkci – velitel, strojník, lezec, strojník + lezec, velitel + lezec. Editor pak nabídne jen lidi, kteří funkci mají v evidenci.',
      'Na obrazovkách Směna a Měsíc teď všichni vidí důvod nepřítomnosti kolegů (D 1, VZS, FPD…), ne jen „nepřítomen“.',
      'Android: horní a spodní lišta telefonu má barvu aplikace (dřív červená), aplikace tak působí přes celý displej jako na iPhonu.',
      'Velitelé si na obrazovkách Směna, Měsíc a Velitel mohou zobrazit i jinou stanici (jen k nahlédnutí, zapisovat lze dál jen na své).'
    ]
  },
  {
    d: '2026-12-12',
    t: [
      'Správci aplikace mají v nabídce účtu novou položku Správa aplikace (správci, e-maily navíc, odhlášení zařízení, smazání hesla uživatele, úklid zkušebních záznamů).',
      'Když na serveru nastane nečekaná chyba, aplikace ukáže krátký kód chyby. Pošlete ho prosím přes Zpětnou vazbu, podle něj chybu dohledáme.'
    ]
  },
  {
    d: '2026-12-12',
    t: [
      'Přihlášení kódem: po odeslání aplikace napoví, kde kód hledat (i ve Spamu), ze které adresy chodí a co dělat, když nepřijde.'
    ]
  },
  {
    d: '2026-12-12',
    t: [
      'Tlačítko „↻ Obnovit z tabulek“ na Směně a v Přehledu velitele načte hned aktuální data z tabulek (dřív se změny v tabulkách propisovaly až za 15–30 minut). Lze použít jednou za minutu.',
      'Přehled velitele má novou dlaždici Doplnění: čekající a schválené žádosti o doplnění stanice na příštích 60 dní; klepnutím na řádek se otevře daný den.'
    ]
  },
  {
    d: '2026-12-12',
    t: [
      'Směna: tlačítko „Schválené výměny a doplnění“ ukazuje vedle výměn i schválená doplnění – kdo, odkud a kam šel (u přesunu ze služby s poznámkou).',
      'Žádosti o doplnění mají kratší texty, které se na telefonu zalomí místo ořezání; tlačítka Vybrat a Zamítnout se případně posunou pod text.'
    ]
  },
  {
    d: '2026-12-10',
    t: [
      'Žádost o doplnění lze vyřídit i přesunem člověka, který ten den slouží na jiné stanici – nabídnou se jen ti, bez kterých jejich směna zůstane na minimu. V tabulce se mu doma zapíše kód cílové stanice.'
    ]
  },
  {
    d: '2026-12-10',
    t: ['O doplnění z jiných stanic teď mohou požádat všichni editoři, nejen velitelé.']
  },
  {
    d: '2026-12-06',
    t: [
      'Aplikace se po spuštění načte rychleji: místo čtyř dotazů na server stačí jeden a server počítá bilance (FPD, dovolená, VZS) i přehled velitele výrazně úsporněji.'
    ]
  },
  {
    d: '2026-12-04',
    t: [
      'Poznámka k dovolené se ukládá přímo do tabulky směny jako poznámka buňky s dovolenou. Napsat nebo změnit ji jde v aplikaci i v tabulce – změna se propíše na druhou stranu. Když se dovolená smaže nebo přepíše jiným kódem, poznámka zmizí; při přepisu dovolené na VVS (svátek) zůstává.',
      'Poznámka k dovolené: k naplánované dovolené si můžete připsat, proč je zapsaná – i když si dovolenou sami nezapisujete (oprávnění Čtenář). Klepněte v Moje na dlaždici Dovolená, vyberte den a „Přidat poznámku“. V aplikaci ji vidíte vy, editoři vaší směny a správce.',
      'Editor při zápisu dovolené vyplní poznámku rovnou k dovolené; u zapsané dovolené ji může upravit (klepnutím na kód).'
    ]
  },
  {
    d: '2026-12-01',
    t: [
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
    ]
  },
  {
    d: '2026-11-30',
    t: [
      'Zpětná vazba: v nabídce účtu (klepnutí na iniciály) můžete poslat hlášení chyby nebo návrh.',
      'Zrušení schválené výměny stornem kódu „Výměna“ smaže i doplnění druhé osoby.',
      'Seznam členů směny ukazuje jména ve tvaru „Příjmení J.“.',
      'Požádat o doplnění: po výběru směny ostatní zmizí, „Zrušit výběr“ vrátí celý seznam.',
      'Zapisovat mohou jen editoři (oprávnění Editor / Čtenář v evidenci). Karta Velitel je jen pro velitele s oprávněním Editor.',
      'Spolehlivější spojení: při výpadku se načítání samo zopakuje, při delším čekání se ukáže „Server se probouzí…“ a při chybě tlačítko „Zkusit znovu“.',
      'Moje: dlaždice FPD se klepnutím rozbalí na čtvrtletí a konec roku; v dovolené je soupis záznamů nad kalendářem.',
      'Nové logo a ikona aplikace.'
    ]
  },
  {
    d: '2026-11-29',
    t: [
      'Spuštění DovoApp – nové webové aplikace nad tabulkami DovoTab. Na plochu telefonu si ji přidáte v prohlížeči (Sdílet → Přidat na plochu, nebo ⋮ → Přidat na plochu).'
    ]
  }
];
function novinkyVidet() {
  return NOVINKY.filter(function (n) {
    return !n.upo || !!(S.me && S.me.upo);
  });
}
function newsUnseen() {
  return (store.get('dt_news_seen') || '') < novinkyVidet()[0].d;
}
function newsSheet() {
  store.set('dt_news_seen', novinkyVidet()[0].d);
  if ($('#newsDot')) $('#newsDot').remove();
  openSheet(
    '<h3>Novinky</h3><div class="sh-sub">Změny a novinky v aplikaci DovoApp</div>' +
      novinkyVidet().map(function (n) {
        return (
          '<label class="f">' +
          esc(czd(n.d)) +
          ' ' +
          esc(n.d.slice(0, 4)) +
          '</label><ul style="margin:4px 0 8px;padding-left:20px;line-height:1.45">' +
          n.t
            .map(function (x) {
              return '<li style="margin-bottom:6px">' + esc(x) + '</li>';
            })
            .join('') +
          '</ul>'
        );
      }).join('') +
      '<button class="btn sec block mt" id="bk">Zpět</button>'
  );
  $('#bk').onclick = accountSheet;
}

function accountSheet() {
  var u = S.me.user;
  openSheet(
    '<h3>' +
      esc(u.name) +
      '</h3><div class="sh-sub">' +
      esc(u.email) +
      '<br>' +
      esc([u.role, u.station, u.shift ? 'směna ' + u.shift : ''].filter(Boolean).join(' · ')) +
      '</div>' +
      '<label class="f">Vzhled</label><div class="seg" id="th">' +
      [
        ['auto', 'Automaticky'],
        ['light', 'Světlý'],
        ['dark', 'Tmavý']
      ]
        .map(function (t) {
          return '<button data-th="' + t[0] + '" class="' + (S.theme === t[0] ? 'on' : '') + '">' + t[1] + '</button>';
        })
        .join('') +
      '</div>' +
      '<div class="note">Na plochu telefonu si aplikaci přidáte v prohlížeči: Sdílet → Přidat na plochu (iPhone), nebo nabídka ⋮ → Přidat na plochu (Android).</div>' +
      (S.me.upo ? '<button class="btn sec block mt" id="upo">Upozornění' + (S.me.upo.zarizeni ? '' : ' <span class="pill accent" style="margin-left:6px">vypnuto</span>') + '</button>' : '') +
      (u.role === 'Správce' ? '<button class="btn sec block mt" id="sprava">Správa aplikace</button>' : '') +
      '<button class="btn sec block mt" id="fb">Zpětná vazba</button>' +
      '<button class="btn sec block mt" id="news">Novinky' +
      (newsUnseen() ? ' <span class="pill accent" style="margin-left:6px">nové</span>' : '') +
      '</button>' +
      '<button class="btn sec block mt" id="chp">' +
      (S.me.hasPassword ? 'Změnit heslo' : 'Nastavit heslo') +
      '</button>' +
      '<button class="btn sec block mt" id="lo">Odhlásit z tohoto zařízení</button>' +
      '<div class="muted" style="font-size:12px;text-align:center;margin-top:12px">Verze aplikace: ' +
      esc(BUILD) +
      ' · <a href="#" id="updchk" style="color:var(--accent)">zkontrolovat aktualizaci</a></div>'
  );
  $('#updchk').onclick = function (e) {
    e.preventDefault();
    closeSheet();
    toast('Kontroluji verzi…');
    updChecked = 0;
    checkUpdate(true);
    setTimeout(function () {
      if (!$('#updbar')) toast('Máte nejnovější verzi');
    }, 2500);
  };
  $('#chp').onclick = function () {
    openSheet(
      '<h3>' +
        (S.me.hasPassword ? 'Změnit heslo' : 'Nastavit heslo') +
        '</h3><div class="sh-sub">Ostatní zařízení se po změně hesla odhlásí.</div>' +
        pwdFields('n1', 'n2') +
        '<div class="row2"><button class="btn sec" id="bk">Zrušit</button><button class="btn" id="ok">Uložit</button></div><div id="msg"></div>'
    );
    $('#bk').onclick = closeSheet;
    $('#ok').onclick = function () {
      var pw;
      try {
        pw = pwdValue('n1', 'n2');
      } catch (e) {
        $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>';
        return;
      }
      this.disabled = true;
      call('setPassword', { password: pw })
        .then(function () {
          S.me.hasPassword = true;
          closeSheet();
          toast('Heslo uloženo');
        })
        .catch(function (e) {
          $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>';
          $('#ok').disabled = false;
        });
    };
  };
  Array.prototype.forEach.call(document.querySelectorAll('[data-th]'), function (b) {
    b.onclick = function () {
      S.theme = b.getAttribute('data-th');
      store.set('dt_theme', S.theme);
      applyTheme();
      accountSheet();
    };
  });
  $('#fb').onclick = feedbackSheet;
  $('#news').onclick = newsSheet;
  if ($('#upo')) $('#upo').onclick = upozorneniSheet;
  if ($('#sprava')) $('#sprava').onclick = spravaSheet;
  $('#lo').onclick = function () {
    call('logout')
      .catch(function () {})
      .then(function () {
        S.token = null;
        store.set('dt_token', null);
        S.me = null;
        if (window.DovoPwa) DovoPwa.poOdhlaseni();
        renderLogin();
      });
  };
}

/* Zpětná vazba: typ, předmět a popis; server pošle e-mail na gmail stanice a určeným příjemcům. */
function feedbackSheet() {
  var TYPY = ['Chyba', 'Návrh', 'Jiné'],
    typ = 'Chyba';
  openSheet(
    '<h3>Zpětná vazba</h3><div class="sh-sub">Hlášení dostane správa aplikace e-mailem. Odpověď přijde na ' +
      esc(S.me.user.email) +
      '.</div>' +
      '<label class="f">Typ</label><div class="seg" id="fbt">' +
      TYPY.map(function (t) {
        return '<button data-fbt="' + t + '" class="' + (t === typ ? 'on' : '') + '">' + t + '</button>';
      }).join('') +
      '</div>' +
      '<label class="f">Předmět</label><input class="inp" id="fbs" maxlength="120" autocomplete="off" placeholder="Stručně, čeho se hlášení týká">' +
      '<label class="f">Popis</label><textarea class="inp" id="fbd" maxlength="4000" style="height:140px;padding:10px 12px;resize:vertical" placeholder="Co se stalo, co jste čekali, případně postup, jak to zopakovat"></textarea>' +
      '<div class="muted" id="fbc" style="font-size:12px;text-align:right">0 / 4000</div>' +
      '<div class="note">K hlášení se automaticky přidá vaše jméno, stanice a směna, obrazovka, verze aplikace, typ zařízení a poslední chyby spojení.</div>' +
      '<div class="row2"><button class="btn sec" id="bk">Zrušit</button><button class="btn" id="ok">Odeslat</button></div><div id="msg"></div>'
  );
  Array.prototype.forEach.call(document.querySelectorAll('[data-fbt]'), function (b) {
    b.onclick = function () {
      typ = b.getAttribute('data-fbt');
      Array.prototype.forEach.call(document.querySelectorAll('[data-fbt]'), function (x) {
        x.classList.toggle('on', x === b);
      });
    };
  });
  $('#fbd').oninput = function () {
    $('#fbc').textContent = this.value.length + ' / 4000';
  };
  $('#bk').onclick = closeSheet;
  $('#ok').onclick = function () {
    var subj = $('#fbs').value.trim(),
      text = $('#fbd').value.trim();
    if (!subj || !text) {
      $('#msg').innerHTML = '<div class="err">Vyplňte předmět i popis.</div>';
      return;
    }
    var cfg = window.DOVOAPP_CONFIG || {},
      err = [];
    try {
      err = (window.DovoApi && DovoApi.chyby ? DovoApi.chyby() : []).slice(-5);
    } catch (e) {}
    var meta = {
      prostredi: cfg.prostredi || '',
      verze: BUILD,
      obrazovka: S.tab || '',
      datum: S.date || '',
      stanice: S.station || '',
      smena: S.shift || '',
      adresa: location.href.split('?')[0].split('#')[0],
      zarizeni: navigator.userAgent,
      displej: screen.width + '×' + screen.height,
      chyby: err
        .map(function (x) {
          return typeof x === 'string' ? x : JSON.stringify(x);
        })
        .join('\n')
        .slice(0, 1500)
    };
    this.disabled = true;
    call('feedback', { type: typ, subject: subj, text: text, meta: meta })
      .then(function () {
        closeSheet();
        toast('Děkujeme, hlášení odesláno');
      })
      .catch(function (e) {
        $('#msg').innerHTML = '<div class="err">' + esc(e.message) + '</div>';
        $('#ok').disabled = false;
      });
  };
}

function planSheet(station, shift, ym0) {
  loadingSheet('Načítám…');
  call('people')
    .then(function (all) {
      var list = all.filter(function (p) {
        return p.station === station && p.shift === shift;
      });
      if (!list.length) {
        sheetBody('<div class="empty">Na směně ' + esc(shift) + ' nejsou lidé, které můžete plánovat.</div>');
        return;
      }
      var st = { pid: list[0].id, ym: ym0, sel: {}, left: 0, code: '', desc: '', name: '', r: null };
      openSheet(
        '<h3>Naplánovat dovolenou</h3><div class="sh-sub">' +
          esc(station) +
          ' · směna ' +
          esc(shift) +
          '</div>' +
          '<select class="sel" id="lp" style="width:100%">' +
          list
            .map(function (p) {
              return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>';
            })
            .join('') +
          '</select>' +
          '<select class="sel" id="ltype" style="width:100%;margin-top:8px">' +
          [
            ['D 1', 'Dovolená'],
            ['Nemoc', 'Nemoc'],
            ['@Kurz', 'Kurz (od–do)'],
            ['@Ozdravný pobyt', 'Ozdravný pobyt (od–do)'],
            ['@Sport', 'Sport – soustředění (od–do)']
          ]
            .map(function (t) {
              return '<option value="' + t[0] + '">' + esc(t[1]) + '</option>';
            })
            .join('') +
          '</select>' +
          '<div id="lbody"></div>'
      );
      $('#lp').onchange = function () {
        st.pid = this.value;
        st.sel = {};
        load();
      };
      $('#ltype').onchange = function () {
        if (this.value.charAt(0) === '@') {
          // kurz, ozdravný pobyt a soustředění (Sport) se plánují jako celek od–do (list KURZY), ne po dnech
          var od = st.ym && st.ym + '-01' > S.date ? st.ym + '-01' : S.date;
          courseSheet(st.pid, od, this.value.slice(1));
          return;
        }
        st.code = this.value;
        st.sel = {};
        load();
      };
      function ymName(ym) {
        var names = [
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
        return names[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
      }
      function monthOpts(ym) {
        var y0 = +ym.slice(0, 4),
          out = '';
        for (var y = y0; y <= y0 + 1; y++) {
          for (var mo = 1; mo <= 12; mo++) {
            var v = y + '-' + ('0' + mo).slice(-2);
            out += '<option value="' + v + '"' + (v === ym ? ' selected' : '') + '>' + esc(ymName(v)) + '</option>';
          }
        }
        return out;
      }
      function selCount() {
        return Object.keys(st.sel).length;
      }
      function selAllOk() {
        st.r.days.forEach(function (x) {
          if (x.ok) st.sel[x.date] = true;
        });
        draw();
      }
      function load() {
        $('#lbody').innerHTML = '<div class="skeleton mt"></div>';
        call('leaveMonth', { pid: st.pid, ym: st.ym, code: st.code })
          .then(function (r) {
            st.r = r;
            st.left = r.left;
            st.code = r.code;
            st.desc = r.desc;
            st.name = r.person.name;
            st.dov = r.dov;
            draw();
          })
          .catch(function (e) {
            $('#lbody').innerHTML = '<div class="err">' + esc(e.message) + '</div>';
          });
      }
      function draw() {
        var r = st.r,
          left = st.left - selCount();
        var rows =
          r.days
            .map(function (x) {
              var on = !!st.sel[x.date];
              if (!x.ok && !on)
                return (
                  '<div class="item"><div class="main"><div class="t">' +
                  esc(czd(x.date)) +
                  '</div><div class="s">' +
                  esc(x.reason) +
                  '</div></div><div class="end"><span class="pill">nelze</span></div></div>'
                );
              return (
                '<button class="item" data-d="' +
                esc(x.date) +
                '"><div class="main"><div class="t">' +
                esc(czd(x.date)) +
                (x.holiday ? ' · ' + esc(x.holiday) : '') +
                '</div><div class="s">' +
                (on ? 'vybráno' : 'volno') +
                (st.dov && x.code ? ' · ' + esc(x.code) : '') +
                '</div></div><div class="end"><span class="pill ' +
                (on ? 'ok' : 'info') +
                '">' +
                (on ? 'vybráno ✓' : 'vybrat') +
                '</span></div></button>'
              );
            })
            .join('') || '<div class="empty">Tento měsíc osoba neslouží na této směně.</div>';
        $('#lbody').innerHTML =
          '<div class="note mt">' +
          esc(st.name) +
          ' · ' +
          esc(st.desc) +
          '. ' +
          (st.dov
            ? 'Zbývá naplánovat: <b>' + esc(left) + '</b> d, vybráno ' + selCount() + '.'
            : 'Vybráno ' + selCount() + ' dnů (nečerpá dovolenou).') +
          '</div>' +
          '<select class="sel" id="lmonth" style="width:100%;margin:10px 0">' +
          monthOpts(st.ym) +
          '</select>' +
          '<div class="list">' +
          rows +
          '</div>' +
          '<div class="bar" style="margin-top:10px"><input class="sel" type="number" id="lnn" min="1" max="120" value="8" style="flex:0 0 90px"><button class="btn sec" id="lsug" style="flex:1">Vybrat dalších N směn</button></div>' +
          '<button class="btn sec block mt" id="lall2">' +
          (st.dov ? 'Vybrat všechnu zbývající dovolenou' : 'Vybrat všechny dny měsíce') +
          '</button>' +
          '<button class="btn block mt" id="lsave"' +
          (selCount() ? '' : ' disabled') +
          '>Zapsat ' +
          selCount() +
          ' dnů</button><div id="lmsg"></div>';

        $('#lmonth').onchange = function () {
          st.ym = this.value;
          load();
        };
        Array.prototype.forEach.call(document.querySelectorAll('[data-d]'), function (b) {
          b.onclick = function () {
            var d = b.getAttribute('data-d');
            if (st.sel[d]) {
              delete st.sel[d];
              draw();
              return;
            }
            if (st.dov && selCount() >= st.left) {
              toast('Nárok na dovolenou je vyčerpán.');
              return;
            }
            st.sel[d] = true;
            draw();
          };
        });
        $('#lsug').onclick = function () {
          suggest(+$('#lnn').value || 0);
        };
        $('#lall2').onclick = function () {
          if (st.dov) suggest('all');
          else selAllOk();
        };
        $('#lsave').onclick = save;
      }
      function suggest(n) {
        call('leaveSuggest', { pid: st.pid, from: st.ym + '-01', count: n, have: Object.keys(st.sel), code: st.code })
          .then(function (r2) {
            r2.dates.forEach(function (d) {
              st.sel[d] = true;
            });
            if (!r2.dates.length) toast('Žádný další volný den k výběru.');
            load();
          })
          .catch(function (e) {
            toast(e.message);
          });
      }
      function save() {
        var dates = Object.keys(st.sel).sort();
        $('#lsave').disabled = true;
        call('writeLeave', { pid: st.pid, code: st.code, dates: dates })
          .then(function (w) {
            closeSheet();
            toast(
              'Zapsáno dnů: ' +
                w.saved +
                (w.fails.length ? ' (vynecháno ' + w.fails.length + ')' : '') +
                (w.vvs && w.vvs.length ? ' · na svátek zapsáno jako VVS: ' + w.vvs.map(cz).join(', ') : '')
            );
            go('mesic');
          })
          .catch(function (e) {
            $('#lmsg').innerHTML = '<div class="err">' + esc(e.message) + '</div>';
            $('#lsave').disabled = false;
          });
      }
      load();
    })
    .catch(function (e) {
      sheetBody('<div class="err">' + esc(e.message) + '</div>');
    });
}

/* Správa aplikace (jen role Správce): správci, e-maily navíc, pevný dnešek (VÝVOJ), přihlášení, zkušební záznamy.
   Nahrazuje funkce, které se dřív spouštěly v editoru Apps Script úpravou kódu. */
function spravaSheet() {
  loadingSheet('Správa aplikace');
  call('sprava', { op: 'stav' })
    .then(spravaRender)
    .catch(function (e) {
      sheetBody('<div class="err">' + esc(e.message) + '</div>');
    });
}
function spravaRender(st) {
  var radek = function (k, v) {
    return '<div class="item"><span>' + esc(k) + '</span><b style="margin-left:auto">' + esc(String(v)) + '</b></div>';
  };
  var me = String((S.me.user && S.me.user.email) || '').toLowerCase();
  openSheet(
    '<h3>Správa aplikace</h3><div class="sh-sub">Server ' +
      esc(st.prostredi) +
      ' · verze ' +
      esc(st.verze) +
      ' · zápis do tabulek ' +
      (st.zapisDoTabulek ? 'zapnut' : 'vypnut') +
      '</div>' +
      radek('Přihlášená zařízení', st.prihlaseni) +
      (st.vlastnostiKB != null ? radek('Vlastnosti serveru', st.vlastnostiKB + ' kB z ' + st.vlastnostiLimitKB + ' kB') : '') +
      (st.shoda
        ? radek(
            'Shoda tabulky × aplikace',
            (st.shoda.rozdilu ? '⚠ rozdílů ' + st.shoda.rozdilu : 'bez rozdílů') +
              ' (' + st.shoda.osob + ' řádků, ' + czd(String(st.shoda.cas).slice(0, 10)) + ')' +
              (st.shoda.prvni && st.shoda.prvni.length
                ? ' – ' + st.shoda.prvni.map(function (x) { return x.jmeno + ' ' + x.mesic + '/' + x.co + ': ' + x.tabulka + ' × ' + x.aplikace; }).join('; ')
                : '')
          )
        : '') +
      radek('Žádosti a výměny', st.zadosti) +
      radek('Zkušební zápisy (bez tabulek)', st.zkusebniZapisy) +
      radek('Zbývá e-mailů dnes', st.kvotaEmailu === '' ? '?' : st.kvotaEmailu) +
      radek('Signál z DovoTab', st.signal ? 'nastaven' : 'nenastaven') +
      (st.upozorneni
        ? '<label class="f" for="spUpo">Upozornění do telefonu (zapnutých zařízení: ' +
          st.upozorneni.zarizeni +
          ')</label><select id="spUpo" class="sel">' +
          [
            ['vypnuto', 'Vypnutá pro všechny'],
            ['spravci', 'Jen pro správce (zkouška)'],
            ['vsichni', 'Pro všechny uživatele']
          ]
            .map(function (x) {
              return '<option value="' + x[0] + '"' + (st.upozorneni.stav === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
            })
            .join('') +
          '</select><label class="volba" style="border:0"><span><b>Připomínky propadajících VZS</b><small>Zapnout až po zapsání VZS PŘEVOD</small></span><input type="checkbox" role="switch" id="spUpoVzs"' +
          (st.upozorneni.vzs ? ' checked' : '') +
          '></label><button class="btn sec block" id="spUpoUloz">Uložit upozornění</button>' +
          (st.upozorneni.chyba ? '<div class="muted" style="font-size:13px;margin-top:6px">Poslední chyba odeslání: ' + esc(st.upozorneni.chyba) + '</div>' : '')
        : '') +
      '<label class="f">Správci aplikace</label>' +
      st.spravci
        .map(function (e) {
          return (
            '<div class="item"><span>' +
            esc(e) +
            '</span>' +
            (e === me
              ? '<span class="muted" style="margin-left:auto">vy</span>'
              : '<button class="btn sec" style="margin-left:auto" data-odeber="' + esc(e) + '">Odebrat</button>') +
            '</div>'
          );
        })
        .join('') +
      '<div class="row2"><input id="spNovy" class="inp" type="email" placeholder="e-mail nového správce"><button class="btn" id="spPridat">Přidat</button></div>' +
      '<label class="f" for="spNavic">E-maily navíc (lidé s rolí mimo list APLIKACE)</label>' +
      '<textarea id="spNavic" class="inp" rows="2" placeholder="Příjmení:email, Příjmení:email">' +
      esc(st.emailyNavic) +
      '</textarea><button class="btn sec block mt" id="spNavicUloz">Uložit e-maily navíc</button>' +
      (st.prostredi !== 'PROVOZ'
        ? '<label class="f" for="spDnes">Pevný dnešek (jen VÝVOJ, prázdné = skutečné datum)</label><div class="row2"><input id="spDnes" class="inp" type="date" value="' +
          esc(st.dnes) +
          '"><button class="btn sec" id="spDnesUloz">Uložit</button></div>'
        : '') +
      '<label class="f" for="spHeslo">Smazat heslo uživatele (odhlásí jeho zařízení, heslo si nastaví znovu kódem)</label>' +
      '<div class="row2"><input id="spHeslo" class="inp" type="email" placeholder="e-mail uživatele"><button class="btn sec" id="spHesloSmaz">Smazat heslo</button></div>' +
      '<button class="btn sec block mt" id="spOdhlas">Odhlásit všechna zařízení (kromě tohoto)</button>' +
      '<label class="f" for="spRozsah">Smazat záznamy (zápisy v tabulkách DovoTab se nemažou)</label>' +
      '<select id="spRozsah" class="inp"><option value="test">Zkušební zápisy a žádosti s poznámkou TEST</option><option value="zkusebni">Všechny zkušební zápisy</option><option value="vse">Vše včetně všech žádostí a výměn</option></select>' +
      '<input id="spPotvrz" class="inp mt" style="display:none" placeholder="Pro smazání všeho napište: SMAZAT VŠE">' +
      '<button class="btn sec block mt" id="spSmaz">Smazat záznamy</button>' +
      '<label class="f" for="spOsoba">Jak server vidí osobu (role, oprávnění, karta Velitel)</label>' +
      '<div class="row2"><input id="spOsoba" class="inp" placeholder="jméno nebo e-mail"><button class="btn sec" id="spOsobaHledat">Zjistit</button></div>' +
      '<div id="spOsobaVysl"></div>' +
      '<div id="spMsg"></div>'
  );
  var msg = function (t, chyba) {
    $('#spMsg').innerHTML = '<div class="' + (chyba ? 'err' : 'note') + '">' + esc(t) + '</div>';
  };
  /* Úkon se provede po druhém klepnutí (potvrzení); po úspěchu se panel načte znovu. */
  var ukon = function (btn, args, hotovo, potvrdit) {
    btn.onclick = function () {
      if (potvrdit && !btn.getAttribute('data-ok')) {
        btn.setAttribute('data-ok', '1');
        btn.setAttribute('data-txt', btn.textContent);
        btn.textContent = 'Opravdu? Klepněte znovu';
        return;
      }
      btn.disabled = true;
      call('sprava', args())
        .then(function (r) {
          toast(hotovo(r));
          spravaSheet();
        })
        .catch(function (e) {
          btn.disabled = false;
          if (btn.getAttribute('data-txt')) btn.textContent = btn.getAttribute('data-txt');
          btn.removeAttribute('data-ok');
          msg(e.message, true);
        });
    };
  };
  Array.prototype.forEach.call(document.querySelectorAll('[data-odeber]'), function (b) {
    var e = b.getAttribute('data-odeber');
    ukon(
      b,
      function () {
        return { op: 'spravce', email: e, odebrat: true };
      },
      function () {
        return 'Správce odebrán';
      },
      true
    );
  });
  if ($('#spUpoUloz'))
    ukon(
      $('#spUpoUloz'),
      function () {
        return { op: 'upozorneni', stav: $('#spUpo').value, vzs: $('#spUpoVzs').checked };
      },
      function () {
        return 'Upozornění uložena';
      }
    );
  ukon(
    $('#spPridat'),
    function () {
      return { op: 'spravce', email: $('#spNovy').value.trim() };
    },
    function () {
      return 'Správce přidán';
    }
  );
  ukon(
    $('#spNavicUloz'),
    function () {
      return { op: 'emailyNavic', text: $('#spNavic').value };
    },
    function () {
      return 'E-maily navíc uloženy';
    }
  );
  if ($('#spDnesUloz'))
    ukon(
      $('#spDnesUloz'),
      function () {
        return { op: 'dnesek', den: $('#spDnes').value };
      },
      function (r) {
        return r.dnes ? 'Dnešek: ' + r.dnes : 'Skutečné datum';
      }
    );
  ukon(
    $('#spHesloSmaz'),
    function () {
      return { op: 'smazatHeslo', email: $('#spHeslo').value.trim() };
    },
    function (r) {
      return r.mel ? 'Heslo smazáno' : 'Uživatel heslo neměl, zařízení odhlášena';
    },
    true
  );
  ukon(
    $('#spOdhlas'),
    function () {
      return { op: 'odhlasitVsechny' };
    },
    function (r) {
      return 'Odhlášeno zařízení: ' + r.odhlaseno;
    },
    true
  );
  ukon(
    $('#spSmaz'),
    function () {
      return { op: 'smazatZaznamy', rozsah: $('#spRozsah').value, potvrzeni: $('#spPotvrz').value.trim() };
    },
    function (r) {
      return 'Smazáno záznamů: ' + r.smazano;
    },
    true
  );
  $('#spRozsah').onchange = function () {
    $('#spPotvrz').style.display = this.value === 'vse' ? '' : 'none';
  };
  $('#spOsobaHledat').onclick = function () {
    var out = $('#spOsobaVysl');
    out.innerHTML = '<div class="muted">Hledám…</div>';
    call('sprava', { op: 'osoba', hledat: $('#spOsoba').value.trim() })
      .then(function (r) {
        out.innerHTML = r.osoby.length
          ? r.osoby
              .map(function (o) {
                return (
                  '<div class="item wrap"><div><b>' +
                  esc(o.jmeno) +
                  '</b> · ' +
                  esc(o.stanice + ' ' + o.smena) +
                  '<div class="muted">' +
                  esc(o.emaily || 'bez e-mailu') +
                  '</div>' +
                  '<div>Role: <b>' +
                  esc(o.role) +
                  '</b> · oprávnění: ' +
                  esc(o.opravneni) +
                  (o.zapis ? ' (zápis)' : ' (jen čtení)') +
                  ' · velitel: ' +
                  (o.velitel ? 'ano' : 'ne') +
                  ' · karta Velitel: <b>' +
                  (o.kartaVelitel ? 'ano' : 'ne') +
                  '</b></div></div></div>'
                );
              })
              .join('')
          : '<div class="muted">Nikdo neodpovídá.</div>';
      })
      .catch(function (e) {
        out.innerHTML = '<div class="err">' + esc(e.message) + '</div>';
      });
  };
}
