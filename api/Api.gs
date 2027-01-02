/* DovoApp – zdroj je tento soubor v repozitáři (api/Api.gs); do Apps Script ho nahrává GitHub Action. */
/* DovoApp – API vrstva (sdílená). Server i náhled volají dispatchApi(req, backend).
 * backend: { auth: {requestCode, verifyCode, check, revoke}, load(), transact(fn), today() }
 * Každé volání kromě přihlášení ověří token, dohledá osobu podle e-mailu v APLIKACE a teprve pak čte/zapisuje. */
var Api = (function () {
  var impl = null;
  function build() {
  var L = typeof Logic !== 'undefined' ? Logic : require('./Logic.js');
  var COMMANDERS = ['Správce', 'Velitel stanice', 'Velitel čety', 'Velitel družstva'];
  /* Karta Velitel: velitelská role a oprávnění Editor (Čtenář ji nevidí); Správce vždy. */
  function isCommander(u) { return u.role === 'Správce' || (COMMANDERS.indexOf(u.role) >= 0 && !!u.canWrite); }

  function pub(p) {
    return {
      id: p.id, name: p.name, rank: p.rank, station: p.station, shift: p.shift,
      q: { vel: !!p.vel, zv: !!p.zv, str: !!p.str, zs: !!p.zs, lez: !!p.lez }
    };
  }
  function monthDates(m, sh, date) { var ym = date.slice(0, 7), out = []; for (var d = ym + '-01'; d.slice(0, 7) === ym; d = L.addDays(d, 1)) { if (m.shiftOn(d) === sh) out.push(d); } return out; }
  function nextDates(m, sh, from, n) { var out = [], d = from; for (var i = 0; out.length < n && i < 400; i++, d = L.addDays(d, 1)) { if (d <= m.yearEnd() && m.shiftOn(d) === sh) out.push(d); } return out; }
  function stepDate(m, sh, from, dir) { var d = from; for (var i = 0; i < 400; i++) { d = L.addDays(d, dir); if (d > m.yearEnd() || d < '2000-01-01') return null; if (m.shiftOn(d) === sh) return d; } return null; }
  /* Žádost o doplnění může jít na konkrétní směnu, nebo (shift „*“) na kteroukoli volnou směnu stanice – pak offShifts = směny, které ten den neslouží. */
  function reqTargets(q) { return q.shift === '*' ? (q.offShifts || []) : [q.shift]; }
  function reqHits(q, st, sh) { return q.station === st && reqTargets(q).indexOf(sh) >= 0; }
  /** Text oslovené směny: „A“, u kterékoli volné „A/B“; u vyřízené směna vybrané osoby. */
  function reqShiftLabel(q, m) { var p = q.pid && m ? m.persons[q.pid] : null; return p && q.shift === '*' ? p.shift : reqTargets(q).join('/'); }
  /** Editor oslovené směny (u „kterékoli volné“ kterékoli z nich). */
  function editorZadosti(u, q) { return reqTargets(q).some(function (sh) { return jeEditorSmeny(u, q.station, sh); }); }
  function pendingReqs(B, date, st, sh) { return zadosti(B).filter(function (q) { return q.status === 'čeká' && q.date === date && (reqHits(q, st, sh) || (q.forStation === st && q.forShift === sh)); }); }
  function userOut(u) { var o = pub(u); o.role = u.role; o.email = u.email; return o; }
  /* Přehled jiné stanice (Směna, Měsíc, Velitel) smí Správce a velitelé s kartou Velitel – jen ke čtení; zápis dál hlídá canEdit. */
  function stationAllowed(u, st) { return u.role === 'Správce' || u.station === st || isCommander(u); }

  /* ===== Společné pomocné funkce (C4): jedno pravidlo = jedno místo ===== */
  /** Všechny žádosti a výměny (prázdné pole, když backend žádosti nemá). */
  function zadosti(B) { return B && B.requests ? B.requests() : []; }
  /** Editor dané směny (OSOBY, sloupec Oprávnění = Editor). */
  function jeEditorSmeny(u, st, sh) { return !!u.canWrite && u.station === st && u.shift === sh; }
  /** Přehled stanice smí Správce a člen stanice. */
  function overStanici(u, st) { if (!stationAllowed(u, st)) throw new Error('Přehled jiné stanice není pro vaši roli dostupný.'); }
  /** Osoba podle id, jinak chyba. */
  /* Kurz osoby v den D (od–do, i sobota po kurzu končícím v pátek). Kurzy se načtou jednou za požadavek. */
  function kurzOsoby(ctx, p, date) {
    if (!p || !ctx.backend || !ctx.backend.coursesActive) return null;
    var all = ctx._kurzy || (ctx._kurzy = ctx.backend.coursesActive() || []);
    return all.filter(function (k) {
      var to = L.weekday(k.to) === 4 ? L.addDays(k.to, 1) : k.to;
      return k.name === p.name && k.from <= date && to >= date;
    })[0] || null;
  }
  function hlidejKurz(ctx, p, date) {
    var k = kurzOsoby(ctx, p, date);
    if (k) throw new Error(p.name + ' je v té době na ' + (k.kind === 'Ozdravný pobyt' ? 'ozdravném pobytu' : 'kurzu') + ' (' + L.czDate(k.from) + ' – ' + L.czDate(k.to) + '). Zápisy na dny kurzu nejdou; kurz případně nejdřív zrušte.');
  }
  function osoba(m, pid) { var p = m.persons[pid]; if (!p) throw new Error('Osoba neexistuje.'); return p; }
  /** Osoba, u které smí uživatel zapisovat (dnešní oprávnění). */
  function osobaKUprave(ctx, pid) {
    var p = osoba(ctx.model, pid);
    if (!ctx.model.canEdit(ctx.user, p, ctx.today, null)) throw new Error('K této osobě nemáte oprávnění.');
    return p;
  }
  /** Kód dovolené pro plánování: zadaný, jinak první kód dovolené z KÓDY. */
  function kodDovolene(m, code) {
    code = code || ((m.d.codes.filter(function (c) { return c.dov; })[0]) || {}).code;
    if (!m.codes[code]) throw new Error('Neznámý kód.');
    return code;
  }
  /* ===== Upozornění do telefonu (Upozorneni.gs) =====
   * Akce po úspěšném uložení ohlásí událost; odešle se až po ní (dispatchApi). Autor změny nic nedostane.
   * Text se ukazuje na zamčené obrazovce: jména ano, důvod nepřítomnosti nikdy. */
  function hlas(ctx, druh, pids, titulek, text, tag) {
    if (!ctx.udalosti) return;
    pids.forEach(function (pid) { if (pid && pid !== ctx.user.id) ctx.udalosti.push({ druh: druh, pid: pid, titulek: titulek, text: text, tag: tag }); });
  }
  function kratce(n) { var p = String(n || '').split(',')[0].split(/\s+/).filter(Boolean); return (p[0] || '') + (p[1] ? ' ' + p[1].charAt(0) + '.' : ''); }
  function idLidi(m, fn) { return m.d.persons.filter(fn).map(function (p) { return p.id; }); }
  /** Druh zápisu obecně (bez důvodu nepřítomnosti). */
  function druhZapisu(m, code, target) {
    var c = m.codes[code] || {};
    if (code === 'DOPL') return 'doplnění na stanici ' + target;
    if (c.type === 'Přeřazení') return 'přesun na stanici ' + code;
    if (c.type === 'Přeřazení směny') return 'službu na jiné směně';
    return c.type === L.EXTRA_TYPE ? 'hodiny mimo směnu' : 'nepřítomnost';
  }
  function hlasZmenu(ctx, pid, sloveso, co, kdy) { hlas(ctx, 'zmena', [pid], 'Změna ve vašem plánu', kratce(ctx.user.name) + ' vám ' + sloveso + ' ' + co + ': ' + kdy + '.', 'zmena-' + kdy); }
  function hlasVymenu(ctx, q, co) { hlas(ctx, 'vymena', [q.from.pid, q.taker], 'Výměna ' + L.czDate(q.date), kratce(ctx.user.name) + ' ' + co + ' výměnu ' + kratce(q.byName) + ' – ' + kratce(q.takerName) + ' (' + L.czDate(q.date) + ').', 'vymena-' + q.id); }
  /** Kdo může nabídku výměny převzít (stejná pravidla jako swapTake). */
  function mohouPrevzit(ctx, q) {
    var m = ctx.model;
    return idLidi(m, function (p) {
      if (p.id === q.from.pid || p.station !== q.to.station || (q.to.shift === '*' ? (q.offShifts || []).indexOf(p.shift) < 0 : p.shift !== q.to.shift) || !needOk(p, q.need)) return false;
      var pl = vymenaPlan(m, { date: q.date, from: q.from, to: { station: q.to.station, shift: p.shift } });
      return !(pl.kody && m.shiftCode(p.id, pl.taker.date)) && !kurzOsoby(ctx, p, q.date);
    });
  }
  function podleData(x, y) { return x.date < y.date ? -1 : (x.date > y.date ? 1 : 0); }
  function podleJmena(x, y) { return x.name.localeCompare(y.name, 'cs'); }
  function konecCtvrtleti(rok, q) { return rok + (q === 1 ? '-03-31' : q === 2 ? '-06-30' : q === 3 ? '-09-30' : '-12-31'); }
  /** Žádost o doplnění pro rozhraní; incoming = oslovená je směna st/sh. Vyřídit smí Správce a editor oslovené směny. */
  function zadostOut(q, u, st, sh) {
    return { id: q.id, date: q.date, by: q.byName, note: q.note || '', srcStation: q.station, srcShift: reqShiftLabel(q), anyShift: q.shift === '*', need: q.need || '', forStation: q.forStation, forShift: q.forShift,
      incoming: reqHits(q, st, sh), canDecide: u.role === 'Správce' || editorZadosti(u, q) };
  }
  /** Vyřízená žádost o doplnění: osoba a zda šlo o přesun sloužícího (kód stanice doma) místo doplnění volného. */
  function doplneniOsoba(m, q) {
    var p = q.pid ? m.persons[q.pid] : null;
    return { name: p ? p.name : (q.pid || ''), presun: !!p && m.isServiceDay(p, q.date) && p.station === q.station };
  }
  /** Otevřená (čekající nebo převzatá) výměna uživatele na den a cílovou směnu. */
  function otevrenaVymena(B, u, date, tst, tsh) {
    return zadosti(B).some(function (q) { return q.kind === 'vymena' && q.from.pid === u.id && q.date === date && q.to.station === tst && q.to.shift === tsh && (q.status === 'čeká' || q.status === 'převzato'); });
  }
  /**
   * Služba, kterou za výměnu dne date odslouží žadatel: den před nebo den po, kdy slouží směna shift (stejně to čtou tabulky
   * u kódu „Směna X“). '' = není v evidovaném roce.
   */
  function vymenaProtisluzba(m, date, shift) {
    return [L.addDays(date, -1), L.addDays(date, 1)].filter(function (d) {
      return d >= m.yearStart() && d <= m.yearEnd() && m.shiftOn(d) === shift;
    })[0] || '';
  }
  /**
   * Zápisy schválené výměny. V rámci stanice (31. 12. 2026): žadatel má v den výměny kód „Směna <přebírající>“, přebírající
   * v den své protislužby kód „Směna <žadatele>“; do Doplnění 1–3 je na druhé směně připíší tabulky samy. Mezi stanicemi, na přelomu
   * roku nebo bez kódů v listu KÓDY zůstává kód „Výměna“ + ruční doplnění. Vrací { from, taker } = [datum, kód].
   */
  function vymenaPlan(m, q) {
    var den = q.from.station === q.to.station ? vymenaProtisluzba(m, q.date, q.to.shift) : '';
    var kf = 'Směna ' + q.to.shift, kt = 'Směna ' + q.from.shift;
    if (den && m.codes[kf] && m.codes[kt]) return { kody: true, from: { date: q.date, code: kf }, taker: { date: den, code: kt } };
    return { kody: false, from: { date: q.date, code: 'Výměna' }, taker: { date: q.date, code: 'Výměna' } };
  }
  /** Patří zápis x k výměně q? 'from' = zápis žadatele, 'taker' = přebírajícího, '' = ne. Pozná i starší zápisy (Výměna + doplnění). */
  function stranaVymeny(m, q, x) {
    if (x.status === 'storno' || x.auto) return '';
    var pl = vymenaPlan(m, q), stare = x.date === q.date && (x.code === 'Výměna' || (x.code === 'DOPL' && x.target === q.from.station));
    if (x.pid === q.from.pid && (stare || (pl.kody && x.date === pl.from.date && x.code === pl.from.code))) return 'from';
    if (x.pid === q.taker && (stare || (pl.kody && x.date === pl.taker.date && x.code === pl.taker.code))) return 'taker';
    return '';
  }
  function zapisVymeny(m, records, q, strana) {
    return records.filter(function (x) { return stranaVymeny(m, q, x) === strana; })[0] || null;
  }
  /* Čekající žádost o doplnění, kterou smí uživatel vyřídit (editor oslovené směny nebo Správce). */
  function zadostDoplneni(ctx, id) {
    var u = ctx.user, q = zadosti(ctx.backend).filter(function (x) { return x.kind !== 'vymena' && x.id === id; })[0];
    if (!q || q.status !== 'čeká') throw new Error('Žádost neexistuje nebo už je vyřízena.');
    if (!(u.role === 'Správce' || editorZadosti(u, q))) throw new Error('Žádost vyřídí editoři směny, ke které byla odeslána.');
    return q;
  }
  /* Zápis při vyřízení žádosti (uvnitř transakce nad čerstvými daty): pravidla zápisu jako u běžného zápisu, oprávnění už ověřila žádost. */
  function zapisZaZadost(m, a, email) {
    var err = m.validate({ role: 'Správce' }, m.persons[a.pid], a.date, a.code, 0, a.target || null);
    if (err) throw new Error(err);
    return { add: { date: a.date, pid: a.pid, code: a.code, hours: 0, note: '', target: a.code === 'DOPL' ? a.target : '', by: email } };
  }
  /* Poznámka k dovolené = poznámka buňky v listu ZÁPIS (píše se v tabulce i v aplikaci). V aplikaci ji vidí a píše osoba sama (i Čtenář), editoři její směny a Správce.
     Platí pro dovolenou (D 1–D 4) a VVS (dovolená zapsaná na svátek se přepisuje na VVS a poznámka zůstává). */
  function canNote(u, p) { return !!u && !!p && (u.id === p.id || u.role === 'Správce' || jeEditorSmeny(u, p.station, p.shift)); }
  function isNoteCode(m, code) { return !!m.codes[code] && (!!m.codes[code].dov || code === 'VVS'); }
  function isLeave(m, rec) { return !!rec && isNoteCode(m, rec.code) && String(rec.id || '').split('~')[2] === 'Z'; }
  function codeOut(m, u, p, rec) {
    if (!rec) return null;
    var c = m.codes[rec.code] || { desc: rec.code, type: '' };
    if (!m.canSeeCodes(u, p)) return { code: '', desc: 'nepřítomen', type: 'skryto' };
    var ln = isLeave(m, rec) && canNote(u, p);
    return { id: rec.id, code: rec.code, desc: c.desc, type: c.type, hours: rec.hours || 0, note: rec.note || '', by: rec.by || '', target: rec.target || '', test: !!rec.test, canNote: ln, leaveNote: ln ? (rec.lnote || '') : '' };
  }

  function staffingAfter(m, p, d) {
    var c = m.crew(p.station, d), mm = c.min;
    var after = L.countCrew(c.pres.filter(function (x) { return x.id !== p.id; }), mm);
    var lacks = [];
    if (after.osob < mm.min) lacks.push('osoby ' + (mm.min - after.osob));
    if (after.vel < mm.vel) lacks.push('velitelé ' + (mm.vel - after.vel));
    if (after.str < mm.str) lacks.push('strojníci ' + (mm.str - after.str));
    if (after.lez < mm.lez) lacks.push('lezci ' + (mm.lez - after.lez));
    return lacks;
  }
  /* Kód pro den: u dovolené D n vždy první volné D ve směně a dni. */
  function dayCode(m, p, d, code) {
    if (!m.isSlotCode(code)) return code;
    return m.nextSlot(p, d) || code;
  }
  function leaveProblem(m, u, p, d, code) {
    var err = m.validate(u, p, d, code, 0, null);
    if (err) return err;
    if (!(m.codes[code] && m.codes[code].dov)) return '';
    var lacks = staffingAfter(m, p, d);
    return lacks.length ? 'bez osoby by chybělo: ' + lacks.join(', ') : '';
  }

  function swapOf(B, id) { var q = zadosti(B).filter(function (x) { return x.kind === 'vymena' && x.id === id; })[0]; if (!q) throw new Error('Výměna neexistuje.'); return q; }
  /* Požadovaná funkce u výměny („Potřebuji“): Velitel = velitel nebo zástupce velitele, Strojník = strojník nebo zástupce,
   * Lezec = lezec (i instruktor lezení). Kombinace „A + B“ vyžaduje obě funkce. Prázdné = kdokoli. */
  var SWAP_NEEDS = ['', 'Velitel', 'Strojník', 'Lezec', 'Strojník + lezec', 'Velitel + lezec'];
  function hasFn(u, f) { return f === 'velitel' ? !!(u.vel || u.zv) : f === 'strojník' ? !!(u.str || u.zs) : f === 'lezec' ? !!u.lez : false; }
  function needOk(u, need) {
    if (!need) return true;
    return String(need).toLowerCase().split('+').map(function (x) { return x.trim(); }).every(function (f) { return hasFn(u, f); });
  }
  /* Požadovaná funkce žádosti; u výměn zadaných před 1. 12. 2026 (bez pole need) se vyčte z poznámky „Hledám: …“. */
  function swapNeed(q) {
    if (q.need) return q.need;
    var mm = /^Hledám:\s*([^.]+)/i.exec(String(q.note || '')), t = mm ? mm[1].trim().toLowerCase() : '';
    return SWAP_NEEDS.filter(function (n) { return n && n.toLowerCase() === t; })[0] || '';
  }
  /* Schválenou výměnu může zrušit Správce nebo editor jedné z dotčených směn. */
  function canCancelApproved(u, q) {
    return u.role === 'Správce' || jeEditorSmeny(u, q.from.station, q.from.shift) || jeEditorSmeny(u, q.to.station, q.to.shift);
  }
  function swapsFor(B, u, m) {
    var out = [], seen = {};
    zadosti(B).forEach(function (q) {
      if (q.kind !== 'vymena') return;
      if (q.status === 'zrušeno' || q.status === 'zamítnuto') return;
      var mine = q.from.pid === u.id, taken = !!q.taker && q.taker === u.id;
      var toHere = q.to.shift === '*' ? (q.offShifts || []).indexOf(u.shift) >= 0 : u.shift === q.to.shift;
      var canTake = q.status === 'čeká' && !mine && u.station === q.to.station && toHere && needOk(u, swapNeed(q));
      var inFrom = jeEditorSmeny(u, q.from.station, q.from.shift);
      var inTo = jeEditorSmeny(u, q.to.station, q.to.shift);
      // Stačí schválení jednoho editora; převzatou výměnu proto vidí a může vyřídit editor kterékoli z obou směn.
      var canDecide = q.status === 'převzato' && (inFrom || inTo);
      if (!(mine || taken || canTake || canDecide)) return;
      var key = q.date + '|' + q.from.pid + '|' + q.to.station + '|' + q.to.shift + '|' + q.status;
      if (seen[key]) return;
      seen[key] = true;
      // Protislužba: kdy žadatel odslouží směnu přebírajícího (u nabídky „kdokoli“ podle směny toho, kdo si ji prohlíží).
      var cil = q.to.shift === '*' ? (canTake ? u.shift : '') : q.to.shift;
      var ret = cil && q.from.station === q.to.station ? vymenaProtisluzba(m, q.date, cil) : '';
      out.push({ ret: ret, retShift: ret ? cil : '', id: q.id, date: q.date, status: q.status, from: q.from.station + ' ' + q.from.shift, to: q.to.station + ' ' + (q.to.shift === '*' ? 'kdokoli' : q.to.shift), byName: q.byName || '', note: q.note || '', need: swapNeed(q), canCancel: (mine && (q.status === 'čeká' || q.status === 'převzato')) || (q.status === 'schváleno' && canCancelApproved(u, q)), takerName: q.takerName || '', mine: mine, taken: taken, canTake: canTake, canDecide: canDecide, okFrom: !!q.okFrom, okTo: !!q.okTo });
    });
    return out;
  }
  var actions = {
    me: function (ctx) {
      var m = ctx.model, u = ctx.user, t = ctx.today;
      var now = m.ledger(u, t), end = m.ledger(u, m.yearEnd());
      var next = [];
      for (var d = t, i = 0; i < 90 && next.length < 6; i++, d = L.addDays(d, 1)) {
        if (d > m.yearEnd()) break;
        var dp = m.dopl(u.id, d);
        if (m.isServiceDay(u, d) || dp) {
          next.push({ date: d, day: L.czDay(d), holiday: m.hol[d] || '', dopl: dp ? dp.target : '', code: codeOut(m, u, u, m.shiftCode(u.id, d)) });
        }
      }
      var hist = now.hist.slice(-8).reverse();
      return {
        user: userOut(u), nextOwn: (function () { var d = t, i = 0; while (i < 400 && d <= m.yearEnd() && L.ORDER.indexOf(u.shift) >= 0 && m.shiftOn(d) !== u.shift) { d = L.addDays(d, 1); i++; } return d; })(), swaps: swapsFor(ctx.backend, u, m), reqs: zadosti(ctx.backend).filter(function (q) { return q.kind !== 'vymena' && q.status === 'čeká' && (editorZadosti(u, q) || q.by === u.email); }).map(function (q) { return zadostOut(q, u, u.station, u.shift); }), today: t, year: m.s.year, stations: m.s.stations,
        fpd: now.fpd, fpdEnd: end.fpd, qcur: (function () { var qd = konecCtvrtleti(m.s.year, Math.ceil(+t.slice(5, 7) / 3)); return { date: qd, fpd: m.ledger(u, qd).fpd }; })(), quarters: [1, 2, 3, 4].map(function (q) { var qe = konecCtvrtleti(m.s.year, q); return { q: q, date: qe, fpd: m.ledger(u, qe).fpd }; }), dovLeft: end.dovLeft, dovTotal: end.dovTotal, dovUsed: end.dovUsed,
        vzs: now.vzs, lots: now.lots, expired: now.expired, next: next, hist: hist,
        nextLeave: (function () { var r = m.d.records.filter(function (x) { return x.pid === u.id && x.date >= t && x.status !== 'storno' && m.codes[x.code] && m.codes[x.code].dov; }).sort(podleData)[0]; return r ? { date: r.date, day: L.czDay(r.date), code: r.code } : null; })(),
        perms: { write: !!u.canWrite, commander: isCommander(u), allStations: u.role === 'Správce', otherStations: stationAllowed(u, '') },
        turnus: { shift: m.s.anchorShift, date: m.s.anchorDate } // kotva turnusu: rozhraní si směnu dne spočítá samo (V6)
      };
    },

    day: function (ctx, a) {
      var m = ctx.model, u = ctx.user, st = a.station || u.station, date = a.date || ctx.today;
      overStanici(u, st);
      var sh = L.ORDER.indexOf(a.shift) >= 0 ? a.shift : null, dutyShift = m.shiftOn(date);
      var c = m.crew(st, date, sh || undefined);
      var off = !!sh && sh !== dutyShift;
      function row(x) {
        return {
          person: pub(x.p), present: x.present, dopl: x.dopl, from: x.dopl ? x.p.station + ' ' + x.p.shift : '',
          code: codeOut(m, u, x.p, x.rec), canEdit: m.canEdit(u, x.p, date, x.dopl ? st : null),
          fpdWarn: COMMANDERS.indexOf(u.role) >= 0 ? m.ledger(x.p, ctx.today).fpd : null
        };
      }
      return {
        date: date, day: L.czDay(date), station: st, shift: c.shift, dutyShift: dutyShift, todayShift: m.shiftOn(ctx.today), reqs: pendingReqs(ctx.backend, date, st, c.shift).map(function (q) { return zadostOut(q, u, st, c.shift); }), dates: monthDates(m, sh || dutyShift, date), nearest: nextDates(m, sh || dutyShift, ctx.today, 1)[0] || null, nextFrom: nextDates(m, sh || dutyShift, date, 1)[0] || null, prevDate: stepDate(m, sh || dutyShift, date, -1), nextDate: stepDate(m, sh || dutyShift, date, 1), holiday: c.holiday, today: ctx.today,
        status: off ? 'mimo službu' : c.status, lacks: off ? [] : c.lacks, cnt: c.cnt, min: c.min, rows: c.rows.map(row), dop: c.dop.map(row),
        canFill: !off && (u.role === 'Správce' || (!!u.canWrite && u.station === st &&
          (u.role === 'Velitel stanice' || u.shift === c.shift)))
      };
    },

    month: function (ctx, a) {
      var m = ctx.model, u = ctx.user, st = a.station || u.station;
      var shift = a.shift || (L.ORDER.indexOf(u.shift) >= 0 ? u.shift : 'A');
      overStanici(u, st);
      var ym = a.ym || ctx.today.slice(0, 7), first = ym + '-01', days = [];
      for (var d = first; d.slice(0, 7) === ym; d = L.addDays(d, 1)) {
        var c = m.crew(st, d);
        var abs = c.rows.filter(function (x) { return !x.present; }).map(function (x) {
          var co = codeOut(m, u, x.p, x.rec);
          return { name: x.p.name, code: co.code || co.desc };
        });
        days.push({
          date: d, day: L.czDay(d), shift: c.shift, holiday: c.holiday, status: c.status, lacks: c.lacks, osob: c.cnt.osob, min: c.min.min,
          absent: abs, dopl: c.dop.map(function (x) { return x.p.name; })
        });
      }
      return { ym: ym, station: st, shift: shift, days: days, today: ctx.today };
    },

    commander: function (ctx, a) {
      var m = ctx.model, u = ctx.user;
      if (!isCommander(u)) throw new Error('Přehled je jen pro velitele s oprávněním Editor a správce.');
      var all = a.station === 'Vše';
      if (all && u.role !== 'Správce') throw new Error('Přehled napříč stanicemi je jen pro správce.');
      var sh = (a.shift === 'A' || a.shift === 'B' || a.shift === 'C') ? a.shift : '';
      var sts = all ? m.d.persons.map(function (p) { return p.station; }).filter(function (s, i, arr) { return s && arr.indexOf(s) === i; }) : [a.station || u.station];
      sts.forEach(function (st) { overStanici(u, st); });
      var t = ctx.today, low = [], fpd = [], vzs = [];
      sts.forEach(function (st) {
        for (var i = 0; i < 60; i++) {
          var d = L.addDays(t, i);
          if (d > m.yearEnd()) break;
          var c = m.crew(st, d);
          if (sh && c.shift !== sh) continue;
          if (c.status !== 'OK') low.push({ station: st, date: d, day: L.czDay(d), shift: c.shift, status: c.status, lacks: c.lacks, osob: c.cnt.osob, min: c.min.min });
        }
      });
      var limit = L.addDays(t, 30);
      m.d.persons.filter(function (p) { return sts.indexOf(p.station) >= 0 && L.ORDER.indexOf(p.shift) >= 0 && (!sh || p.shift === sh); }).forEach(function (p) {
        var l = m.ledger(p, t);
        var fe = m.ledger(p, m.yearEnd()).fpd;
        if (Math.abs(l.fpd) >= 16 || Math.abs(fe) >= 16) fpd.push({ person: pub(p), fpd: l.fpd, fpdEnd: fe });
        l.lots.forEach(function (x) { if (x.expires <= limit) vzs.push({ person: pub(p), hours: x.left, expires: x.expires, from: x.date }); });
      });
      fpd.sort(function (x, y) { return Math.max(Math.abs(y.fpd), Math.abs(y.fpdEnd)) - Math.max(Math.abs(x.fpd), Math.abs(x.fpdEnd)); });
      vzs.sort(function (x, y) { return x.expires < y.expires ? -1 : (x.expires > y.expires ? 1 : 0); });
      // Doplnění (žádosti o doplnění) týkající se stanice: čekající i schválená na příštích 60 dní.
      var konec = L.addDays(t, 60);
      var dopl = zadosti(ctx.backend).filter(function (q) {
        if (q.kind === 'vymena' || (q.status !== 'čeká' && q.status !== 'schváleno')) return false;
        if (q.date < t || q.date > konec) return false;
        if (sts.indexOf(q.station) < 0 && sts.indexOf(q.forStation) < 0) return false;
        return !sh || reqTargets(q).indexOf(sh) >= 0 || q.forShift === sh;
      }).map(function (q) {
        var o = doplneniOsoba(m, q), zde = sts.indexOf(q.station) >= 0;
        return { id: q.id, date: q.date, day: L.czDay(q.date), status: q.status, from: q.station + ' ' + reqShiftLabel(q, m), to: q.forStation + ' ' + q.forShift, need: q.need || '',
          byName: q.byName || '', person: q.pid ? o.name : '', presun: o.presun,
          station: zde ? q.station : q.forStation, shift: zde ? reqShiftLabel(q, m) : q.forShift };
      }).sort(podleData);
      return { station: all ? 'Všechny stanice' : sts[0], shift: sh, today: t, low: low, fpd: fpd, vzs: vzs, dopl: dopl, toApprove: swapsFor(ctx.backend, u, m).filter(function (x) { return x.canDecide; }) };
    },

    /* Obnovit z tabulek (P1): SPRÁVCE a soubory směn zvolené stanice se načtou znovu. Smí každý přihlášený, nejvýš 1× za minutu. */
    obnovit: function (ctx, a) {
      var st = String(a.station || '');
      if (st && st !== 'Vše' && !stationAllowed(ctx.user, st)) st = ctx.user.station;
      if (st === 'Vše') st = '';
      if (!ctx.backend.refresh) return { files: 0 };
      return ctx.backend.refresh(ctx.user.email, st);
    },

    codes: function (ctx, a) {
      var m = ctx.model, u = ctx.user, p = osoba(m, a.pid);
      if (!m.canEdit(u, p, a.date, a.target || null)) throw new Error('K této osobě nemáte oprávnění.');
      var sc = m.shiftCode(p.id, a.date), dp = m.dopl(p.id, a.date);
      var rec = (dp && !dp.presun) ? dp : (sc || dp);
      var allowed = rec ? [] : m.allowedCodes(u, p, a.date).map(function (c) { return { code: c.code, desc: c.desc, type: c.type }; });
      var l = m.ledger(p, m.yearEnd());
      return {
        person: pub(p), date: a.date, day: L.czDay(a.date), holiday: m.hol[a.date] || '',
        existing: codeOut(m, u, p, rec), allowed: allowed, dovLeft: l.dovLeft, vzs: m.ledger(p, a.date).vzs
      };
    },

    candidates: function (ctx, a) {
      var m = ctx.model, u = ctx.user, st = a.station || u.station;
      if (a.req) { // výběr osoby k žádosti o doplnění: volní členové oslovené směny + přesun sloužících (směna zůstane na minimu)
        var q = zadostDoplneni(ctx, a.req), date = q.date;
        var cil = reqTargets(q), nq = q.need || '';
        var volni = m.candidates(q.forStation, date).filter(function (p) { return p.station === q.station && cil.indexOf(p.shift) >= 0 && needOk(p, nq) && !kurzOsoby(ctx, p, date); });
        var presun = cil.indexOf(m.shiftOn(date)) >= 0 ? m.presunKandidati(q.station, date).filter(function (p) { return needOk(p, nq) && !kurzOsoby(ctx, p, date); }) : [];
        return volni.map(function (p) { var o = pub(p); o.presun = false; return o; })
          .concat(presun.map(function (p) { var o = pub(p); o.presun = true; return o; }))
          .sort(podleJmena);
      }
      if (!m.canEdit(u, { station: '', shift: '' }, a.date, st)) throw new Error('K doplnění této směny nemáte oprávnění.');
      var lst = m.candidates(st, a.date).filter(function (p) { return !kurzOsoby(ctx, p, a.date); });
      if (u.shift && u.role !== 'Správce') lst = lst.filter(function (p) { return p.station === u.station && p.shift === u.shift; });
      return lst.map(pub).sort(function (x, y) { return (x.station === st ? 0 : 1) - (y.station === st ? 0 : 1) || podleJmena(x, y); });
    },

    people: function (ctx, a) {
      var m = ctx.model, u = ctx.user;
      return m.d.persons.filter(function (p) { return L.ORDER.indexOf(p.shift) >= 0 && m.canEdit(u, p, ctx.today, null); })
        .map(pub).sort(podleJmena);
    },

    /* Kurzy směny (list KURZY v souboru směny). Bez stanice/směny = moje směna. */
    courses: function (ctx, a) {
      var m = ctx.model, u = ctx.user, st = String(a.station || u.station || ''), sh = String(a.shift || u.shift || '');
      overStanici(u, st);
      if (L.ORDER.indexOf(sh) < 0) throw new Error('Vyberte směnu.');
      var list = (ctx.backend.courses ? ctx.backend.courses(st, sh) : []).map(function (k) {
        var p = m.d.persons.filter(function (x) { return x.name === k.name; })[0];
        k.kind = k.kind || 'Kurz';
        k.canCancel = !k.cancelled && !!k.id && !!p && m.canEdit(u, p, ctx.today, null);
        k.day = L.czDate(k.from) + ' – ' + L.czDate(k.to);
        return k;
      }).sort(function (x, y) { return x.from < y.from ? 1 : (x.from > y.from ? -1 : 0); });
      return { station: st, shift: sh, list: list };
    },

    /* Náhled výpočtu kurzu (bez zápisu). */
    coursePreview: function (ctx, a) {
      var p = osobaKUprave(ctx, a.pid);
      var k = ctx.model.kurzPlan(p, String(a.from || ''), String(a.to || ''), String(a.kind || ''));
      k.person = pub(p);
      return k;
    },

    /* Kurz od–do: řádek do listu KURZY domovské směny osoby. Zápis K a FPD/VZS provede Správa stanic do ~1–2 min. */
    courseAdd: function (ctx, a) {
      var m = ctx.model, u = ctx.user, p = osobaKUprave(ctx, a.pid), od = String(a.from || ''), dd = String(a.to || '');
      var druh = a.kind === 'Ozdravný pobyt' ? 'Ozdravný pobyt' : 'Kurz';
      if (L.ORDER.indexOf(p.shift) < 0) throw new Error('Osoba nemá směnu A/B/C.');
      var k = m.kurzPlan(p, od, dd, druh);
      if (!ctx.backend.courses || !ctx.backend.courseAdd) throw new Error('Kurzy nejsou v tomto prostředí dostupné.');
      var stret = ctx.backend.courses(p.station, p.shift).filter(function (x) { return !x.cancelled && x.name === p.name && x.from <= dd && x.to >= od; })[0];
      if (stret) throw new Error(p.name + ' už má v tomto období ' + (stret.kind === 'Ozdravný pobyt' ? 'ozdravný pobyt ' : 'kurz ') + L.czDate(stret.from) + ' – ' + L.czDate(stret.to) + '.');
      if (k.conflicts.length) throw new Error('Ve dnech kurzu už má ' + p.name + ' zapsáno: ' + k.conflicts.map(function (x) { return L.czDate(x.date) + ' ' + x.code; }).join(', ') + '. Nejdřív to zrušte (výměnu, doplnění, dovolenou, FPD), pak zapište ' + (druh === 'Kurz' ? 'kurz' : 'ozdravný pobyt') + '.');
      var res = ctx.backend.courseAdd(p, od, dd, String(a.note || '').replace(/\s+/g, ' ').trim().slice(0, 120), u.email, druh);
      hlasZmenu(ctx, p.id, 'zapsal', 'nepřítomnost', L.czDate(od) + ' – ' + L.czDate(dd));
      return { saved: true, row: res.row, plan: k, kind: druh };
    },

    courseCancel: function (ctx, a) {
      var m = ctx.model, u = ctx.user, st = String(a.station || ''), sh = String(a.shift || '');
      var k = (ctx.backend.courses ? ctx.backend.courses(st, sh) : []).filter(function (x) { return x.row === +a.row && x.id === String(a.id || ''); })[0];
      if (!k) throw new Error('Kurz neexistuje nebo se mezitím změnil, obnovte data.');
      if (k.cancelled) throw new Error('Kurz už je zrušený.');
      var p = m.d.persons.filter(function (x) { return x.name === k.name; })[0];
      if (!p || !m.canEdit(u, p, ctx.today, null)) throw new Error('K této osobě nemáte oprávnění.');
      ctx.backend.courseCancel(st + '|' + sh, k.row, k.id, u.email);
      hlasZmenu(ctx, p.id, 'zrušil', 'nepřítomnost', L.czDate(k.from) + ' – ' + L.czDate(k.to));
      return { saved: true };
    },

    extraCodes: function (ctx) {
      return ctx.model.d.codes.filter(function (c) { return c.type === L.EXTRA_TYPE; }).map(function (c) { return { code: c.code, desc: c.desc }; });
    },

    /* Hodiny mimo směnu (karta FPD) členů směny, které smí uživatel zrušit – seznam s tlačítkem Zrušit ve formuláři Mimo směnu FPD.
     * Řádky kurzů a ozdravných pobytů sem nepatří, ruší se celý kurz. Zrušení = akce storno. */
    extras: function (ctx, a) {
      var m = ctx.model, u = ctx.user, st = String(a.station || u.station || ''), sh = String(a.shift || u.shift || '');
      overStanici(u, st);
      if (L.ORDER.indexOf(sh) < 0) throw new Error('Vyberte směnu.');
      var list = m.d.records.filter(function (r) {
        var p = m.persons[r.pid];
        return !!p && p.station === st && p.shift === sh && r.status !== 'storno' && m.isExtra(r) && !m.isCourseCode(r.code) && m.canEdit(u, p, r.date, null);
      }).sort(podleData).reverse().map(function (r) {
        return { id: r.id, name: m.persons[r.pid].name, date: r.date, day: L.czDay(r.date), desc: m.codes[r.code].desc, hours: +r.hours, note: r.note || '' };
      });
      return { station: st, shift: sh, list: list };
    },

    leave: function (ctx) {
      var m = ctx.model, u = ctx.user, t = ctx.today;
      var end = m.ledger(u, m.yearEnd());
      var plan = m.d.records.filter(function (r) {
        var c = m.codes[r.code];
        return r.pid === u.id && r.status !== 'storno' && !!c && !!c.abs && ['Doplnění', 'Přeřazení', 'Přeřazení směny'].indexOf(c.type) < 0 && r.date >= t.slice(0, 4) + '-01-01';
      }).sort(podleData);
      /* Kurzy a ozdravné pobyty osoby (list KURZY domovské směny) – v seznamu jako jeden řádek od–do, jejich K/OP ve dnech služby jen v kalendáři. */
      var kurzy = (ctx.backend.courses && L.ORDER.indexOf(u.shift) >= 0 ? ctx.backend.courses(u.station, u.shift) : []).filter(function (k) {
        return k.name === u.name && !k.cancelled && k.to >= t.slice(0, 4) + '-01-01';
      }).sort(function (x, y) { return x.from < y.from ? -1 : (x.from > y.from ? 1 : 0); }).map(function (k) {
        return { from: k.from, to: k.to, day: L.czDate(k.from) + ' – ' + L.czDate(k.to), kind: k.kind || 'Kurz', code: k.kind === 'Ozdravný pobyt' ? L.OP_KOD : L.KURZ_KOD, note: k.note, status: k.status, result: k.result };
      });
      function vKurzu(r) {
        if (r.code !== L.KURZ_KOD && r.code !== L.OP_KOD) return false;
        return kurzy.some(function (k) { var to = L.weekday(k.to) === 4 ? L.addDays(k.to, 1) : k.to; return k.from <= r.date && to >= r.date; });
      }
      plan = plan.map(function (r) {
        return { id: r.id, date: r.date, day: L.czDay(r.date), code: r.code, desc: m.codes[r.code].desc, dov: !!m.codes[r.code].dov, canNote: isLeave(m, r), note: isLeave(m, r) ? (r.lnote || '') : '', course: vKurzu(r) };
      });
      return { today: t, dovLeft: end.dovLeft, dovTotal: end.dovTotal, dovUsed: end.dovUsed, plan: plan, courses: kurzy, canStorno: !!u.canWrite };
    },

    /* Poznámka k naplánované dovolené (uloží, změní, prázdný text smaže). */
    note: function (ctx, a) {
      var m = ctx.model, u = ctx.user, p = osoba(m, a.pid);
      if (!canNote(u, p)) throw new Error('K poznámce u této osoby nemáte oprávnění.');
      var rec = m.shiftCode(p.id, a.date);
      if (!isLeave(m, rec)) throw new Error('Poznámku lze přidat jen k naplánované dovolené.');
      if (!ctx.backend.saveNote) throw new Error('Poznámky nejsou v tomto prostředí dostupné.');
      var text = String(a.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      ctx.backend.saveNote(rec, text, u.email);
      return { saved: true, text: text };
    },

    leaveMonth: function (ctx, a) {
      var m = ctx.model, u = ctx.user, p = osobaKUprave(ctx, a.pid), code = kodDovolene(m, a.code);
      var ym = String(a.ym || ctx.today.slice(0, 7)), days = [];
      for (var d = ym + '-01', i = 0; d.slice(0, 7) === ym && i < 40; d = L.addDays(d, 1), i++) {
        if (!m.isServiceDay(p, d)) continue;
        var problem;
        if (d < m.yearStart() || d > m.yearEnd()) problem = 'Mimo evidovaný rok.';
        else if (d < ctx.today) problem = 'Den už proběhl.';
        else problem = leaveProblem(m, u, p, d, dayCode(m, p, d, code));
        days.push({ date: d, day: L.czDay(d), holiday: m.hol[d] || '', code: dayCode(m, p, d, code), ok: !problem, reason: problem || '' });
      }
      return { ym: ym, code: code, desc: m.codes[code].desc, dov: !!m.codes[code].dov, person: pub(p), left: m.ledger(p, m.yearEnd()).dovLeft, days: days };
    },

    leaveSuggest: function (ctx, a) {
      var m = ctx.model, u = ctx.user, p = osobaKUprave(ctx, a.pid), code = kodDovolene(m, a.code);
      var have = (a.have || []).map(String);
      var budget = m.codes[code].dov ? m.ledger(p, m.yearEnd()).dovLeft - have.length : 120;
      var n = a.count === 'all' ? budget : Math.min(Math.max(+a.count || 0, 0), 120), out = [];
      for (var d = a.from || ctx.today, g = 0; out.length < n && out.length < budget && d <= m.yearEnd() && g < 400; d = L.addDays(d, 1), g++) {
        if (d < ctx.today || have.indexOf(d) >= 0 || !m.isServiceDay(p, d)) continue;
        if (!leaveProblem(m, u, p, d, dayCode(m, p, d, code))) out.push(d);
      }
      return { dates: out, left: budget };
    },

    writeLeave: function (ctx, a) {
      var uid = ctx.user.id, code = a.code, saved = 0, fails = [], vvs = [], dny = [];
      (a.dates || []).forEach(function (d) {
        try {
          ctx.backend.transact(function (data) {
            var m = new L.Model(data), u = m.persons[uid], p = m.persons[a.pid];
            hlidejKurz(ctx, p, d);
            var dc = m.holidayCode(d, dayCode(m, p, d, code)), problem = leaveProblem(m, u, p, d, dc); // na svátek VVS
            if (dc === 'VVS' && dc !== code) vvs.push(d);
            if (problem) throw new Error(problem);
            return { add: { date: d, pid: a.pid, code: dc, hours: 0, note: '', target: '', by: u.email } };
          });
          saved++; dny.push(L.czDate(d));
        } catch (e) { fails.push(d + ': ' + (e.message || e)); }
      });
      if (dny.length) hlasZmenu(ctx, a.pid, 'zapsal', 'nepřítomnost', dny.slice(0, 5).join(', ') + (dny.length > 5 ? ' a další' : ''));
      return { saved: saved, fails: fails, vvs: vvs };
    },

    freeCrews: function (ctx, a) {
      var u = ctx.user, m = ctx.model, date = String(a.date || ctx.today);
      // Přehled směn všech stanic pro žádost o doplnění: každý editor (OSOBY, sloupec Oprávnění = Editor) bez ohledu na funkci.
      if (!u.canWrite && u.role !== 'Správce') throw new Error('Žádat o doplnění mohou jen editoři (OSOBY, sloupec Oprávnění).');
      return m.s.stations.reduce(function (acc, st) { L.ORDER.forEach(function (sh) { var c = m.crew(st, date, sh); acc.push({ station: st, shift: sh, duty: m.shiftOn(date) === sh, osob: c.cnt.osob, min: c.min.min, status: c.status, lacks: c.lacks }); }); return acc; }, []);
    },

    reqFill: function (ctx, a) {
      var u = ctx.user, m = ctx.model, st = String(a.station || ''), sh = String(a.shift || ''), fst = String(a.forStation || ''), fsh = String(a.forShift || ''), date = String(a.date || '');
      if (!u.canWrite) throw new Error('Žádost může podat jen editor (OSOBY, sloupec Oprávnění).');
      if ((L.ORDER.indexOf(sh) < 0 && sh !== '*') || L.ORDER.indexOf(fsh) < 0) throw new Error('Vyberte směnu.');
      if (m.s.stations.indexOf(st) < 0) throw new Error('Vyberte stanici.');
      if (st === fst && sh === fsh) throw new Error('Vyberte jinou směnu, než je ta vaše.');
      if (m.shiftOn(date) !== fsh) throw new Error('Den není službou vaší směny.');
      var need = String(a.need || ''); if (SWAP_NEEDS.indexOf(need) < 0) throw new Error('Neznámá požadovaná funkce.');
      // „Kterákoli volná směna“ = směny stanice, které ten den neslouží (stejně jako u výměny).
      var off = sh === '*' ? L.ORDER.filter(function (x) { return x !== m.shiftOn(date); }) : [sh], nova = { station: st, shift: sh, offShifts: off };
      if (pendingReqs(ctx.backend, date, fst, fsh).some(function (q) { return q.forStation === fst && q.forShift === fsh && q.station === st && reqTargets(q).some(function (x) { return off.indexOf(x) >= 0; }); })) throw new Error('Tato žádost už čeká na vyřízení.');
      var to = m.d.persons.filter(function (p) { return reqHits(nova, p.station, p.shift) && !!p.canWrite; }).map(function (p) { return p.name; });
      if (!to.length) throw new Error('Na vybrané směně nejsou editoři.');
      var zad = { date: date, station: st, shift: sh, need: need, forStation: fst, forShift: fsh, to: to, by: u.email, byName: u.name, note: String(a.note || '').slice(0, 200) };
      if (sh === '*') zad.offShifts = off;
      var rec = ctx.backend.transact(function () { return { req: zad }; });
      hlas(ctx, 'doplneni', idLidi(m, function (p) { return reqHits(nova, p.station, p.shift) && !!p.canWrite; }), 'Žádost o doplnění ' + L.czDate(date), fst + ' ' + fsh + ' hledá doplnění na ' + L.czDay(date) + (need ? ' (' + need.toLowerCase() + ')' : '') + '. Žádá ' + kratce(u.name) + '.', 'doplneni-' + rec.id);
      return { saved: true, id: rec.id };
    },

    reqDecide: function (ctx, a) {
      var u = ctx.user, m = ctx.model, q = zadostDoplneni(ctx, a.id);
      var zadatel = idLidi(m, function (x) { return (x.emails || [x.email]).indexOf(q.by) >= 0; });
      if (a.decision === 'reject') { ctx.backend.transact(function () { return { reqDecide: { id: q.id, status: 'zamítnuto', by: u.email } }; }); hlas(ctx, 'vyrizeno', zadatel, 'Doplnění ' + L.czDate(q.date) + ' zamítnuto', kratce(u.name) + ' zamítl žádost o doplnění směny ' + q.forStation + ' ' + q.forShift + '.', 'doplneni-' + q.id); return { saved: true }; }
      var p = m.persons[a.pid];
      if (!p) throw new Error('Vyberte osobu.');
      if (u.role !== 'Správce' && !reqHits(q, p.station, p.shift)) throw new Error('Vyberte člena směny ' + q.station + ' ' + reqShiftLabel(q) + '.');
      hlidejKurz(ctx, p, q.date);
      if (u.role !== 'Správce' && !needOk(p, q.need)) throw new Error('Žádost hledá funkci: ' + String(q.need).toLowerCase() + '. ' + p.name + ' ji nemá v evidenci (OSOBY).');
      // Sloužící člen = přesun (kód cílové stanice v domácí buňce, FPD beze změny), volný = doplnění (řádek Doplnění v cílové směně).
      var presun = m.isServiceDay(p, q.date) && p.station === q.station;
      if (presun && !m.presunKandidati(q.station, q.date).some(function (x) { return x.id === p.id; })) {
        throw new Error('Bez ' + p.name + ' by směna ' + q.station + ' ' + reqShiftLabel(q) + ' klesla pod minimum (nebo osoba ten den nemůže).');
      }
      // Oprávnění dává žádost (vyřizuje editor oslovené směny), proto se kontrolují jen pravidla zápisu.
      // Zápis i stav žádosti v jedné transakci (S3): dva editoři současně nezapíšou dvě osoby.
      var zapis = presun ? { pid: p.id, date: q.date, code: q.forStation } : { pid: p.id, date: q.date, code: 'DOPL', target: q.forStation };
      ctx.backend.transact(function (data) {
        var m2 = new L.Model(data);
        if (presun && !m2.presunKandidati(q.station, q.date).some(function (x) { return x.id === p.id; })) {
          throw new Error('Bez ' + p.name + ' by směna ' + q.station + ' ' + reqShiftLabel(q) + ' klesla pod minimum (nebo osoba ten den nemůže).');
        }
        return { ops: [zapisZaZadost(m2, zapis, u.email), { reqDecide: { id: q.id, status: 'schváleno', by: u.email, pid: p.id } }] };
      });
      hlas(ctx, 'zmena', [p.id], 'Změna ve vašem plánu', kratce(u.name) + ' vám zapsal ' + (presun ? 'přesun' : 'doplnění') + ' na stanici ' + q.forStation + ': ' + L.czDay(q.date) + '.', 'zmena-' + q.id);
      hlas(ctx, 'vyrizeno', zadatel, 'Doplnění ' + L.czDate(q.date) + ' schváleno', 'Na směnu ' + q.forStation + ' ' + q.forShift + ' přijde ' + kratce(p.name) + '.', 'doplneni-' + q.id);
      return { saved: true };
    },

    swapCreate: function (ctx, a) {
      var u = ctx.user, m = ctx.model, date = String(a.date || ''), tst = String(a.station || ''), tsh = String(a.shift || '');
      if (!u.station || !u.shift) throw new Error('Váš záznam nemá stanici nebo směnu.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Vyberte den.');
      if (!tst || (L.ORDER.indexOf(tsh) < 0 && tsh !== '*')) throw new Error('Vyberte stanici a směnu.');
      if (m.shiftOn(date) !== u.shift) throw new Error('Ten den neslouží vaše směna.');
      if (m.shiftOn(date) === tsh) throw new Error('Vybraná směna v ten den slouží, nemůže vás zastoupit.');
      var need = String(a.need || ''); if (SWAP_NEEDS.indexOf(need) < 0) throw new Error('Neznámá požadovaná funkce.');
      if (otevrenaVymena(ctx.backend, u, date, tst, tsh)) throw new Error('Pro tento den už máte otevřenou výměnu.');
      var rec = ctx.backend.transact(function () {
        if (otevrenaVymena(ctx.backend, u, date, tst, tsh)) throw new Error('Pro tento den už máte otevřenou výměnu.');
        return { req: { kind: 'vymena', date: date, to: { station: tst, shift: tsh }, from: { station: u.station, shift: u.shift, pid: u.id, name: u.name }, by: u.email, byName: u.name, note: String(a.note || '').slice(0, 200), need: need, offShifts: L.ORDER.filter(function (s) { return s !== m.shiftOn(date); }), okFrom: '', okTo: '', taker: '', takerName: '' } };
      });
      hlas(ctx, 'nabidka', mohouPrevzit(ctx, rec), 'Nabídka výměny ' + L.czDate(date), kratce(u.name) + ' (' + u.station + ' ' + u.shift + ') hledá výměnu za ' + L.czDay(date) + (need ? ', ' + need.toLowerCase() : '') + '.', 'nabidka-' + rec.id);
      return { saved: true, id: rec.id };
    },

    swapTake: function (ctx, a) {
      var u = ctx.user, q = swapOf(ctx.backend, String(a.id || ''));
      if (q.status !== 'čeká') throw new Error('Výměna už je převzata nebo vyřízena.');
      if (q.from.pid === u.id) throw new Error('Vlastní žádost nelze převzít.');
      var toHere2 = q.to.shift === '*' ? (q.offShifts || []).indexOf(u.shift) >= 0 : u.shift === q.to.shift;
      if (u.station !== q.to.station || !toHere2) throw new Error('Výměnu může převzít příslušník vybrané směny.');
      hlidejKurz(ctx, u, q.date);
      var need0 = swapNeed(q); if (!needOk(u, need0)) throw new Error('Výměna hledá funkci: ' + need0.toLowerCase() + '. Tu nemáte v evidenci (OSOBY).');
      var pl0 = vymenaPlan(ctx.model, { date: q.date, from: q.from, to: { station: q.to.station, shift: u.shift } });
      if (pl0.kody) {
        var mam = ctx.model.shiftCode(u.id, pl0.taker.date);
        if (mam) throw new Error('Výměnou předáváte svou službu ' + L.czDay(pl0.taker.date) + ' ' + L.czDate(pl0.taker.date) + ', ale už na ni máte zapsáno „' + mam.code + '“.');
      }
      // Převzetí a zrušení souběžných nabídek téhož dne v jedné transakci (S3).
      ctx.backend.transact(function () {
        var others = zadosti(ctx.backend).filter(function (o) { return o.kind === 'vymena' && o.id !== q.id && o.from.pid === q.from.pid && o.date === q.date && o.status === 'čeká'; });
        return { ops: [{ reqPatch: { id: q.id, expect: 'čeká', patch: { status: 'převzato', taker: u.id, takerName: u.name, to: { station: q.to.station, shift: u.shift } } } }].concat(others.map(function (o) { return { reqPatch: { id: o.id, expect: 'čeká', patch: { status: 'zrušeno' } }, volitelne: true }; })) };
      });
      hlas(ctx, 'vymena', [q.from.pid], 'Výměna převzata', kratce(u.name) + ' převzal vaši výměnu ' + L.czDate(q.date) + '. Teď čeká na schválení editorem.', 'vymena-' + q.id);
      hlas(ctx, 'schvaleni', idLidi(ctx.model, function (p) { return jeEditorSmeny(p, q.from.station, q.from.shift) || jeEditorSmeny(p, u.station, u.shift); }), 'Výměna ke schválení', kratce(q.byName || q.from.name) + ' – ' + kratce(u.name) + ', ' + L.czDate(q.date) + '.', 'schvaleni-' + q.id);
      return { saved: true };
    },

    swapCancel: function (ctx, a) {
      var u = ctx.user, B = ctx.backend, q = swapOf(B, String(a.id || ''));
      if (q.status === 'čeká' || q.status === 'převzato') {
        if (q.from.pid !== u.id) throw new Error('Neschválenou výměnu může zrušit jen ten, kdo o ni požádal.');
        B.transact(function () { return { reqPatch: { id: q.id, expect: q.status, patch: { status: 'zrušeno', cancelledBy: u.email } } }; });
        if (q.taker) hlasVymenu(ctx, q, 'zrušil');
        return { saved: true };
      }
      if (q.status !== 'schváleno') throw new Error('Výměna už je vyřízena.');
      if (!canCancelApproved(u, q)) throw new Error('Schválenou výměnu zruší editor dotčené směny.');
      /* Schválená výměna: stornovat oba zápisy (kódy „Směna X“, u starších „Výměna“ + doplnění), pokud ještě existují,
         a žádost označit jako zrušenou – vše v jedné transakci (S3). */
      var removed = [];
      B.transact(function (data) {
        removed = [];
        var ops = [], m = new L.Model(data);
        ['from', 'taker'].forEach(function (strana) {
          var r = zapisVymeny(m, data.records, q, strana);
          if (r) { removed.push(r.pid); ops.push({ storno: r.id, by: u.email }); }
        });
        ops.push({ reqPatch: { id: q.id, expect: 'schváleno', patch: { status: 'zrušeno', cancelledBy: u.email } } });
        return { ops: ops };
      });
      hlasVymenu(ctx, q, 'zrušil');
      return { saved: true, removed: removed, errors: [] };
    },

    swapDecide: function (ctx, a) {
      var u = ctx.user, q = swapOf(ctx.backend, String(a.id || ''));
      if (q.status !== 'převzato') throw new Error('Výměna ještě není převzata příslušníkem.');
      var fromSide = jeEditorSmeny(u, q.from.station, q.from.shift);
      var toSide = jeEditorSmeny(u, q.to.station, q.to.shift);
      if (!fromSide && !toSide) throw new Error('Výměnu schvaluje editor směny, ze které nebo na kterou se mění.');
      if (a.decision === 'reject') {
        ctx.backend.transact(function () { return { reqPatch: { id: q.id, expect: 'převzato', patch: { status: 'zamítnuto', decidedBy: u.email } } }; });
        hlasVymenu(ctx, q, 'zamítl');
        return { saved: true };
      }
      var patch = { status: 'schváleno', decidedBy: u.email };
      if (fromSide) patch.okFrom = u.email;
      if (toSide) patch.okTo = u.email;
      // Stačí schválení jednoho editora (31. 12. 2026). Oba zápisy (vymenaPlan) a stav žádosti v jedné transakci (S3).
      // Stav se znovu čte pod zámkem, takže když schvalují oba editoři současně, výměna se zapíše jednou a nikdy jen napůl.
      ctx.backend.transact(function (data) {
        var cur = (ctx.backend.request ? ctx.backend.request(q.id) : null) || swapOf(ctx.backend, q.id);
        if (cur.status !== 'převzato') throw new Error('Výměna už byla mezitím vyřízena.');
        var m = new L.Model(data), pl = vymenaPlan(m, cur);
        if (pl.kody) {
          [[cur.from.pid, pl.from.date], [cur.taker, pl.taker.date]].forEach(function (x) {
            var ma = m.shiftCode(x[0], x[1]);
            if (ma) throw new Error((m.persons[x[0]] || { name: x[0] }).name + ' má na ' + L.czDate(x[1]) + ' už zapsáno „' + ma.code + '“. Nejdřív to zrušte, pak výměnu schvalte.');
          });
          // Ručně doplněná osoba by po výměně byla ve směně dvakrát (tabulky ji připíší do Doplnění 1–3).
          [[cur.from.pid, pl.taker.date], [cur.taker, pl.from.date]].forEach(function (x) {
            if (m.dopl(x[0], x[1])) throw new Error((m.persons[x[0]] || { name: x[0] }).name + ' už je ' + L.czDate(x[1]) + ' zapsán v doplnění. Nejdřív to zrušte, pak výměnu schvalte.');
          });
          return { ops: [
            { add: { date: pl.from.date, pid: cur.from.pid, code: pl.from.code, hours: 0, note: 'výměna ' + cur.id, target: '', by: u.email } },
            { add: { date: pl.taker.date, pid: cur.taker, code: pl.taker.code, hours: 0, note: 'výměna ' + cur.id, target: '', by: u.email } },
            { reqPatch: { id: cur.id, expect: 'převzato', patch: patch } }
          ] };
        }
        return { ops: [
          { add: { date: cur.date, pid: cur.taker, code: 'Výměna', hours: 0, note: 'výměna ' + cur.id, target: cur.from.station, by: u.email } },
          { add: { date: cur.date, pid: cur.from.pid, code: 'Výměna', hours: 0, note: 'výměna ' + cur.id, target: cur.to.station, by: u.email } },
          { reqPatch: { id: cur.id, expect: 'převzato', patch: patch } }
        ] };
      });
      hlasVymenu(ctx, q, 'schválil');
      return { saved: true, done: true };
    },

    /* Upozornění do telefonu (Upozorneni.gs): nastavení smí každý přihlášený, i Čtenář. */
    upozorneni: function (ctx) {
      if (!ctx.backend.upoNastaveni) throw new Error('Upozornění nejsou na tomto serveru dostupná.');
      return ctx.backend.upoNastaveni(ctx.user, ctx.email, ctx.token);
    },
    upozorneniNastav: function (ctx, a) {
      if (!ctx.backend.upoNastav) throw new Error('Upozornění nejsou na tomto serveru dostupná.');
      return ctx.backend.upoNastav(ctx.user, ctx.email, ctx.token, a);
    },

    /* Správa aplikace (S5): jen role Správce; úkony v Sprava.gs. */
    sprava: function (ctx, a) {
      if (ctx.user.role !== 'Správce') throw new Error('Správa aplikace je jen pro správce.');
      if (!ctx.backend.sprava) throw new Error('Správa aplikace není na tomto serveru dostupná.');
      return ctx.backend.sprava(String(a.op || 'stav'), a, String(ctx.email || ctx.user.email || '').toLowerCase(), ctx.token);
    },

    swapsApproved: function (ctx, a) {
      var u = ctx.user, ym = String(a.ym || ctx.today.slice(0, 7)), mine = u.shift;
      var hasShift = L.ORDER.indexOf(mine) >= 0;
      var list = zadosti(ctx.backend).filter(function (q) {
        if (q.kind !== 'vymena' || q.status !== 'schváleno') return false;
        if (String(q.date).slice(0, 7) !== ym) return false;
        return !hasShift || q.from.shift === mine || q.to.shift === mine;
      }).map(function (q) {
        return { id: q.id, date: q.date, from: q.from.station + ' ' + q.from.shift, to: q.to.station + ' ' + q.to.shift, byName: q.byName || '', takerName: q.takerName || '', canCancel: canCancelApproved(u, q) };
      }).sort(podleData);
      // Schválená doplnění (žádosti o doplnění vyřízené výběrem osoby) – stejný měsíc a směna.
      var m = ctx.model;
      var fills = zadosti(ctx.backend).filter(function (q) {
        if (q.kind === 'vymena' || q.status !== 'schváleno') return false;
        if (String(q.date).slice(0, 7) !== ym) return false;
        return !hasShift || reqTargets(q).indexOf(mine) >= 0 || q.forShift === mine;
      }).map(function (q) {
        var o = doplneniOsoba(m, q);
        return { id: q.id, date: q.date, from: q.station + ' ' + reqShiftLabel(q, m), to: q.forStation + ' ' + q.forShift, byName: q.byName || '', person: o.name, presun: o.presun };
      }).sort(podleData);
      return { ym: ym, shift: hasShift ? mine : '', list: list, fills: fills };
    },

    /* Zpětná vazba z aplikace – smí každý přihlášený (i Čtenář); odeslání e-mailu zajistí backend. */
    feedback: function (ctx, a) {
      var TYPY = ['Chyba', 'Návrh', 'Jiné'], typ = TYPY.indexOf(String(a.type)) >= 0 ? String(a.type) : 'Jiné';
      var subj = String(a.subject || '').replace(/\s+/g, ' ').trim().slice(0, 120), text = String(a.text || '').trim().slice(0, 4000);
      if (!subj || !text) throw new Error('Vyplňte předmět i popis.');
      var meta = {}, src = a.meta && typeof a.meta === 'object' ? a.meta : {};
      Object.keys(src).slice(0, 12).forEach(function (k) { meta[String(k).slice(0, 30)] = String(src[k] == null ? '' : src[k]).slice(0, 1500); });
      if (!ctx.backend.feedback) throw new Error('Zpětná vazba není na tomto serveru dostupná.');
      var u = ctx.user;
      ctx.backend.feedback({ name: u.name, email: u.email, role: u.role, opr: u.opr || '', station: u.station, shift: u.shift }, { type: typ, subject: subj, text: text, meta: meta });
      return { sent: true };
    },

    write: function (ctx, a) {
      var uid = ctx.user.id, code = a.code;
      var rec = ctx.backend.transact(function (data) {
        var m = new L.Model(data), u = m.persons[uid], p = m.persons[a.pid];
        code = m.holidayCode(a.date, a.code); // dovolená / výběr FPD na svátek → VVS
        if (!m.isCourseCode(code)) hlidejKurz(ctx, p, a.date);
        var err = m.validate(u, p, a.date, code, a.hours, a.target);
        if (err) throw new Error(err);
        return { add: { date: a.date, pid: a.pid, code: code, hours: +a.hours || 0, note: String(a.note || '').slice(0, 200), target: a.code === 'DOPL' ? a.target : '', by: u.email } };
      });
      hlasZmenu(ctx, a.pid, 'zapsal', druhZapisu(ctx.model, code, a.target), L.czDay(a.date));
      var wp = ctx.model.persons[a.pid], wn = String(a.note || '').replace(/\s+/g, ' ').trim().slice(0, 200), noteSaved = false;
      if (wn && wp && rec && isLeave(ctx.model, { id: rec.id, code: code }) && ctx.backend.saveNote) { // poznámka u dovolené se uloží jako poznámka buňky
        try { ctx.backend.saveNote({ id: rec.id, src: 'tab', date: a.date, pid: wp.id, code: code }, wn, ctx.user.email); noteSaved = true; } catch (en) { }
      }
      return code !== a.code ? { saved: true, id: rec.id, code: code, note: 'Na svátek se místo „' + a.code + '“ zapisuje VVS (volno ve svátek).' } : { saved: true, id: rec.id, noteSaved: noteSaved };
    },

    storno: function (ctx, a) {
      var uid = ctx.user.id, B = ctx.backend, info = null, zruseno = null;
      /* Schválená výměna = dva zápisy (kódy „Směna X“ u obou osob, u starších „Výměna“ + doplnění).
       * Storno jednoho z nich zruší celou výměnu: v téže transakci stornuje i protějšek a žádost označí jako zrušenou.
       * Protějšek a žádost jsou volitelné změny – když se nepovedou, storno vybraného zápisu platí a chyba se vrátí v partnerError. */
      var res = B.transact(function (data) {
        var m = new L.Model(data), u = m.persons[uid];
        var r = data.records.filter(function (x) { return x.id === a.id && x.status !== 'storno'; })[0];
        if (!r) throw new Error('Záznam neexistuje nebo už je stornován.');
        if (!m.canEdit(u, m.persons[r.pid], r.date, r.code === 'DOPL' ? r.target : null)) throw new Error('K tomuto záznamu nemáte oprávnění.');
        if (m.isCourseCode(r.code) && !(r.code === L.OP_KOD && !kurzOsoby(ctx, m.persons[r.pid], r.date))) throw new Error('Zápis patří ke kurzu nebo ozdravnému pobytu. Zrušte ho celý ve Směna → Plán. nepřítomnost → Kurz / Ozdravný pobyt (nebo v tabulce směny na listu KURZY).');
        var ops = [{ storno: r.id, by: u.email }];
        info = null; zruseno = r;
        if (r.code === 'Výměna' || r.code === 'DOPL' || /^Směna [ABC]$/.test(r.code)) {
          var q = zadosti(B).filter(function (x) { return x.kind === 'vymena' && x.status === 'schváleno' && stranaVymeny(m, x, r); })[0];
          if (q) {
            var partner = zapisVymeny(m, data.records, q, stranaVymeny(m, q, r) === 'from' ? 'taker' : 'from');
            info = { partner: partner ? partner.pid : '', q: q };
            if (partner) ops.push({ storno: partner.id, by: u.email, volitelne: true });
            ops.push({ reqPatch: { id: q.id, expect: 'schváleno', patch: { status: 'zrušeno', cancelledBy: u.email } }, volitelne: true });
          }
        }
        return ops.length > 1 ? { ops: ops } : ops[0];
      });
      var out = { saved: true };
      if (info) hlasVymenu(ctx, info.q, 'zrušil');
      else if (zruseno) hlasZmenu(ctx, zruseno.pid, 'zrušil', druhZapisu(ctx.model, zruseno.code, zruseno.target), L.czDay(zruseno.date));
      if (info) {
        out.swapCancelled = true; out.partner = info.partner;
        if (Array.isArray(res) && info.partner && !res[1]) { out.partnerError = 'Protějšek výměny se nepodařilo stornovat, zkontrolujte ho v tabulce.'; out.partner = ''; }
      }
      return out;
    }
  };

  /* S6: chyba v kódu nebo ve službě Google (ne hláška pro uživatele z pravidel aplikace). */
  var CHYBY_KODU = ['TypeError', 'ReferenceError', 'RangeError', 'SyntaxError', 'EvalError', 'URIError', 'InternalError'];
  function chybaKodu(e) {
    if (e && CHYBY_KODU.indexOf(e.name) >= 0) return true;
    return /^(Exception|Výjimka|Service |Služba |Lock |Too many|Address unavailable|We're sorry)/i.test(String((e && e.message) || e));
  }
  function chybaZamku(e) { return /lock|zámk/i.test(String((e && e.message) || e)); }
  /* Chyba se zapíše do protokolu Spuštění (akce, uživatel). Uživatel u chyby kódu dostane obecnou hlášku s kódem chyby,
     podle kterého ji správce v protokolu najde; hlášky z pravidel aplikace (česky, pro uživatele) projdou beze změny. */
  function chybaOdpoved(e, akce, kdo) {
    var zprava = String((e && e.message) || e);
    if (!chybaKodu(e)) {
      try { console.warn('DovoApp ' + akce + ' (' + (kdo || 'nepřihlášen') + '): ' + zprava); } catch (ew) { }
      return { ok: false, error: zprava };
    }
    var kod = Math.random().toString(36).slice(2, 8).toUpperCase();
    try { console.error(JSON.stringify({ chyba: kod, akce: akce, uzivatel: kdo || '', typ: (e && e.name) || '', zprava: zprava, stack: String((e && e.stack) || '') })); } catch (el) { }
    if (chybaZamku(e)) return { ok: false, code: 'BUSY', error: 'Server je právě vytížený. Zkuste to prosím za chvíli znovu.' };
    return { ok: false, code: 'SERVER', error: 'Na serveru nastala chyba (kód ' + kod + '). Zkuste to znovu; když se opakuje, pošlete Zpětnou vazbu s tímto kódem.' };
  }

  function dispatchApi(req, B) {
    var kdo = '';
    try {
      req = req || {};
      var args = req.args || {};
      if (req.action === 'requestCode') return { ok: true, data: B.auth.requestCode(String(args.email || '')) };
      if (req.action === 'verifyCode') return { ok: true, data: B.auth.verifyCode(String(args.email || ''), String(args.code || '')) };
      if (req.action === 'login') return { ok: true, data: B.auth.login(String(args.email || ''), String(args.password || '')) };
      if (req.action === 'setPassword') return { ok: true, data: B.auth.setPassword(req.token, String(args.password || '')) };
      if (req.action === 'signal') return { ok: true, data: B.signal ? B.signal(args) : null }; // signál z DovoTab, bez přihlášení (ověřuje klíč)
      var email = B.auth.check(req.token);
      kdo = email || '';
      if (!email) return { ok: false, auth: true, error: 'Přihlášení vypršelo. Přihlaste se znovu.' };
      if (req.action === 'logout') { B.auth.revoke(req.token); return { ok: true, data: true }; }
      var data = B.load();
      var model = new L.Model(data);
      var user = data.persons.filter(function (p) {
        return (p.emails || [p.email]).map(function (e) { return String(e || '').toLowerCase(); }).indexOf(email) >= 0;
      })[0];
      if (!user || !user.role) return { ok: false, auth: true, error: 'Váš e-mail není v listu APLIKACE (nebo není aktivní).' };
      var fn = actions[req.action];
      if (!fn) throw new Error('Neznámá akce.');
      if (B.frozen && B.frozen() && ZAPISOVE_AKCE.indexOf(req.action) >= 0) return { ok: false, code: 'FROZEN', error: ZMRAZENI_TEXT };
      if (B.usage) { try { B.usage(user, email, req.action); } catch (eu) { } } // statistika využití (Vyuziti.gs)
      var udalosti = [];
      var out = fn({ user: user, model: model, today: B.today(model), backend: B, token: req.token, email: email, udalosti: udalosti }, args);
      if (udalosti.length && B.notify) { try { B.notify(udalosti, data.persons); } catch (en) { try { console.warn('Upozornění neodesláno: ' + en.message); } catch (ew) { } } } // změna už je uložená
      if (req.action === 'me') { out.notice = B.notice || ''; out.user.email = email; out.hasPassword = B.auth.hasPassword(email); if (B.upoInfo) { try { out.upo = B.upoInfo(user, req.token); } catch (ei) { } } }
      return { ok: true, data: out };
    } catch (e) {
      return chybaOdpoved(e, String((req && req.action) || ''), kdo);
    }
  }

  return { dispatch: dispatchApi, actions: actions };
  }
  return { dispatch: function (r, b) { return (impl = impl || build()).dispatch(r, b); }, getActions: function () { return (impl = impl || build()).actions; } };
})();
if (typeof module !== 'undefined') module.exports = Api;
