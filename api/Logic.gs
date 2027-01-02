/* DovoApp – zdroj je tento soubor v repozitáři (api/Logic.gs); do Apps Script ho nahrává GitHub Action. */
/* DovoApp – výpočetní logika (sdílená pro Apps Script i náhled v prohlížeči).
 * Pravidla: turnus A/B/C, fond pracovní doby (FPD), dovolená, VZS/VVS (FIFO, propadnutí),
 * kontroly zápisu, minima směn. Data jsou čistý JSON: {settings, codes, holidays, persons, records}. */
var Logic = (function () {
  var DAY = 86400000;
  var ORDER = ['A', 'B', 'C'];
  var WD = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
  var EXTRA_TYPE = 'Mimořádná přítomnost';
  var KURZ_KOD = 'K', KURZ_FPD = 'Kurz FPD', KURZ_VZS = 'Kurz VZS'; // zápisy kurzu dělá Správa stanic z listu KURZY
  var OP_KOD = 'OP', OP_FPD = 'OP FPD', OP_VZS = 'OP VZS'; // ozdravný pobyt: stejný výpočet jako kurz (22. 12. 2026), list KURZY sl. M Druh
  var SPORT_KOD = 'Sport'; // soustředění sportovního družstva od–do: stejná pravidla jako kurz včetně svátků (2. 1. 2027); jednotlivý zápis Sport zůstává možný
  var KURZ_FPD_K = { 'Kurz FPD': 'Kurz', 'OP FPD': 'Ozdravný pobyt', 'Sport FPD': 'Sport' };
  var KURZ_VZS_K = { 'Kurz VZS': 'kurzu', 'OP VZS': 'ozdravného pobytu', 'Sport VZS': 'soustředění' };
  /* Druhy zápisu od–do (list KURZY sl. M Druh): kod = ZÁPIS, co = 1. a 4. pád, na = 6. pád do hlášek. */
  var KURZ_DRUHY = {
    'Kurz': { kod: KURZ_KOD, co: 'kurz', na: 'kurzu' },
    'Ozdravný pobyt': { kod: OP_KOD, co: 'ozdravný pobyt', na: 'ozdravném pobytu' },
    'Sport': { kod: SPORT_KOD, co: 'soustředění', na: 'soustředění' }
  };
  function kurzDruh(x) { x = String(x || '').trim(); return Object.prototype.hasOwnProperty.call(KURZ_DRUHY, x) ? x : 'Kurz'; }
  var KURZ_HODINY_DEN = 7.5;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function parse(s) { var p = String(s).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function fmt(t) { var d = new Date(t); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function addDays(s, n) { return fmt(parse(s) + n * DAY); }
  function addMonths(s, n) {
    var p = String(s).split('-'); var y = +p[0], m = +p[1] - 1 + n, d = +p[2];
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return y + '-' + pad(m + 1) + '-' + pad(Math.min(d, last));
  }
  function diffDays(a, b) { return Math.round((parse(b) - parse(a)) / DAY); }
  function weekday(s) { return (new Date(parse(s)).getUTCDay() + 6) % 7; } // 0 = pondělí
  function czDate(s) { var p = String(s).split('-'); return (+p[2]) + '. ' + (+p[1]) + '.'; }
  function czDay(s) { return WD[weekday(s)] + ' ' + czDate(s); }
  function lastSunday(y, m0) { var t = Date.UTC(y, m0 + 1, 0); return fmt(t - new Date(t).getUTCDay() * DAY); }
  function round(h) { return Math.round(h * 2) / 2; }

  function Model(data) {
    this.d = data; this.s = data.settings;
    this.codes = {}; this.hol = {}; this.persons = {};
    this.byPD = {}; this.byP = {}; this.byDC = {}; this.cache = {}; this.korCache = {};
    var self = this;
    data.codes.forEach(function (c) { self.codes[c.code] = c; });
    data.holidays.forEach(function (h) { self.hol[h.date] = h.name; });
    data.persons.forEach(function (p) { self.persons[p.id] = p; });
    data.records.forEach(function (r) { if (r.status !== 'storno') self._idx(r); });
  }
  var M = Model.prototype;
  M._idx = function (r) {
    var k = r.pid + '|' + r.date;
    (this.byPD[k] = this.byPD[k] || []).push(r);
    (this.byP[r.pid] = this.byP[r.pid] || []).push(r);
    var dc = r.date + '|' + r.code; // index pro slotTaken (dovolená D n ve směně a dni)
    (this.byDC[dc] = this.byDC[dc] || []).push(r);
  };
  M.yearStart = function () { return this.s.year + '-01-01'; };
  M.yearEnd = function () { return this.s.year + '-12-31'; };
  M.shiftOn = function (date) {
    var i = ORDER.indexOf(this.s.anchorShift), diff = diffDays(this.s.anchorDate, date);
    return ORDER[((i + diff) % 3 + 3) % 3];
  };
  // 1. 1. je svátek každý rok – i 1. 1. příštího roku (služba 31. 12. = 1 h VZS za část po půlnoci; seznam svátků má jen evidovaný rok).
  M.isHol = function (date) { return !!this.hol[date] || String(date).slice(5) === '01-01'; };
  // Změna času: sobotní služba před přechodem – jaro −1 h, podzim +1 h
  M.hourAdj = function (date) {
    var y = +date.slice(0, 4);
    if (date === addDays(lastSunday(y, 2), -1)) return -1;
    if (date === addDays(lastSunday(y, 9), -1)) return 1;
    return 0;
  };
  // VZS za službu dne D: D i D+1 svátek = 16 h, jen D = 15 h, jen D+1 = 1 h
  M.vzsCredit = function (date) {
    var a = this.isHol(date), b = this.isHol(addDays(date, 1));
    return a && b ? 16 : a ? 15 : b ? 1 : 0;
  };
  M.recs = function (pid, date) { return this.byPD[pid + '|' + date] || []; };
  M.isExtra = function (r) { var c = this.codes[r.code]; return !!c && c.type === EXTRA_TYPE && !!+r.hours; }; // hodiny z karty FPD i záporné (tabulky je také započtou)
  M.shiftCode = function (pid, date) {
    var self = this;
    return this.recs(pid, date).filter(function (r) { return !self.isExtra(r) && r.code !== 'DOPL'; })[0] || null;
  };
  /* Doplnění jiné stanice v den D: záznam DOPL (řádek Doplnění v cílové tabulce), nebo přesun ze služby –
   * kód typu „Přeřazení“ (= název cílové stanice) v domácí buňce sloužící osoby. DovoTab ho v cílové tabulce
   * ukáže v řádcích Doplnění 1–3 sám; než se cílová tabulka znovu načte, počítá se z domácího kódu. */
  M.dopl = function (pid, date) {
    var self = this, rs = this.recs(pid, date);
    var r = rs.filter(function (x) { return x.code === 'DOPL'; })[0];
    if (r) return r;
    var pr = rs.filter(function (x) { var c = self.codes[x.code]; return !!c && c.type === 'Přeřazení'; })[0];
    return pr ? { id: pr.id, pid: pid, date: date, code: 'DOPL', target: pr.code, auto: true, presun: true, status: pr.status } : null;
  };
  M.isServiceDay = function (p, date) { return ORDER.indexOf(p.shift) >= 0 && this.shiftOn(date) === p.shift; };
  M.serves = function (p, date) {
    if (this.dopl(p.id, date)) return true;
    return this.isServiceDay(p, date) && !this.shiftCode(p.id, date);
  };
  // Korekce čtvrtletí = směnový fond − denní fond (po–pá × hodiny denního úvazku)
  M.korekce = function (shift, q) {
    var key = shift + q;
    if (key in this.korCache) return this.korCache[key];
    var qs = this.s.year + '-' + pad(q * 3 + 1) + '-01', qe = addDays(addMonths(qs, 3), -1), sh = 0, wd = 0;
    for (var d = qs; d <= qe; d = addDays(d, 1)) {
      if (this.shiftOn(d) === shift) sh += this.s.shiftHours + this.hourAdj(d);
      if (weekday(d) < 5) wd++;
    }
    return (this.korCache[key] = round(sh - wd * this.s.dayHours));
  };

  /*
   * Bilance osoby k datu upTo: FPD, dovolená, VZS po položkách (FIFO, propadnutí datum + 3 měsíce).
   * V den propadnutí jde VZS ještě čerpat, propadá až s jeho koncem (stejně jako tabulky, list VZS).
   * Převod VZS z minulého roku (p.vzsPrev, list VZS PŘEVOD) = nejstarší položky s původním datem služby.
   * Rok se projde jen jednou na osobu (_pruchod) a uloží se stav po každém dni; bilance k libovolnému datu
   * je pak jen výběr uloženého stavu (dříve samostatný průchod od 1. 1. pro každé datum).
   */
  M._pruchod = function (p) {
    var ck = 'pr|' + p.id;
    if (this.cache[ck]) return this.cache[ck];
    var y = this.s.year, start = this.yearStart(), end = this.yearEnd();
    var fpd = 0, lots = [], expired = 0, dovUsed = 0, hist = [], snaps = [], kor = [], self = this;
    if (ORDER.indexOf(p.shift) >= 0) {
      for (var q = 0; q < 4; q++) {
        var k = this.korekce(p.shift, q);
        if (k) kor.push({ date: y + '-' + pad(q * 3 + 1) + '-01', k: k, q: q });
      }
    }
    (p.vzsPrev || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).forEach(function (x) {
      var h = +x.hours || 0, ex = addMonths(x.date, 3);
      if (h <= 0 || x.date >= start || ex < start) return;
      lots.push({ date: x.date, hours: h, left: h, expires: ex });
      hist.push({ date: start, text: 'Převod VZS z minulého roku, služba ' + czDate(x.date), vzs: h });
    });
    for (var d = start; d <= end; d = addDays(d, 1)) {
      lots = lots.filter(function (l) {
        if (l.expires < d) { expired += l.left; hist.push({ date: l.expires, text: 'Propadlo VZS ze služby ' + czDate(l.date), vzs: -l.left }); return false; }
        return true;
      });
      if (this.serves(p, d)) {
        var c = this.vzsCredit(d);
        if (c) {
          lots.push({ date: d, hours: c, left: c, expires: addMonths(d, 3) });
          hist.push({ date: d, text: 'Služba ' + (this.isHol(d) ? 've svátek' : 'před svátkem'), vzs: c });
        }
      }
      this.recs(p.id, d).forEach(function (r) {
        // Kurz (list KURZY v tabulce směny): „Kurz FPD“ = N × 7,5 − S × 16 za měsíc (i záporné), „Kurz VZS“ = svátek ve všední den kurzu → VZS
        if (KURZ_FPD_K[r.code]) { var kh = +r.hours || 0; if (kh) { fpd += kh; hist.push({ date: d, text: KURZ_FPD_K[r.code] + ' (N × 7,5 − S × 16)', fpd: kh }); } return; }
        if (KURZ_VZS_K[r.code]) {
          var vh = +r.hours || 0;
          if (vh > 0) { lots.push({ date: d, hours: vh, left: vh, expires: addMonths(d, 3) }); hist.push({ date: d, text: 'Svátek ve všední den ' + KURZ_VZS_K[r.code], vzs: vh }); }
          return;
        }
        var code = self.codes[r.code];
        if (!code) return;
        if (self.isExtra(r)) { fpd += +r.hours; hist.push({ date: d, text: code.desc + ' (mimo směnu)', fpd: +r.hours }); return; }
        if (code.dov) { dovUsed++; hist.push({ date: d, text: code.desc, dov: -1 }); }
        if (code.fpd) { fpd += code.fpd; hist.push({ date: d, text: code.desc, fpd: code.fpd }); }
        // VVS (volno ve svátek, 2. 1. 2027): za ten svátek jen nevznikne VZS; z dřívějších VZS ani z FPD nic neubírá (stejně jako tabulky).
        if (r.code === 'VVS') hist.push({ date: d, text: code.desc });
        if (r.code === 'VZS') {
          var need = self.s.shiftHours;
          lots.forEach(function (l) { var t = Math.min(l.left, need); l.left -= t; need -= t; });
          lots = lots.filter(function (l) { return l.left > 0; });
          if (need) fpd -= need;
          hist.push({ date: d, text: code.desc, vzs: -(self.s.shiftHours - need), fpd: need ? -need : 0 });
        }
      });
      snaps.push({ fpd: fpd, expired: expired, dovUsed: dovUsed, hist: hist.length,
        lots: lots.map(function (l) { return { date: l.date, left: l.left, expires: l.expires }; }) });
    }
    return (this.cache[ck] = { snaps: snaps, hist: hist, kor: kor });
  };

  M.ledger = function (p, upTo) {
    var ck = p.id + '|' + upTo;
    if (this.cache[ck]) return this.cache[ck];
    var start = this.yearStart(), end = this.yearEnd(), stop = upTo < end ? upTo : end;
    var P = this._pruchod(p), fpd = +p.fpd0 || 0, hist = [];
    P.kor.forEach(function (x) {
      if (x.date <= stop) { fpd += x.k; hist.push({ date: x.date, text: 'Korekce ' + (x.q + 1) + '. čtvrtletí', fpd: x.k }); }
    });
    var sn = stop < start ? { fpd: 0, expired: 0, dovUsed: 0, hist: 0, lots: [] } : P.snaps[diffDays(start, stop)];
    fpd += sn.fpd;
    hist = hist.concat(P.hist.slice(0, sn.hist));
    var lots = sn.lots.map(function (l) { return { date: l.date, left: l.left, expires: l.expires }; });
    var vzs = lots.reduce(function (a, l) { return a + l.left; }, 0);
    var total = this.s.leave - (+p.dov0 || 0);
    var res = {
      fpd: round(fpd), vzs: vzs, expired: sn.expired, lots: lots,
      dovUsed: sn.dovUsed, dovTotal: total, dovLeft: total - sn.dovUsed, hist: hist
    };
    this.cache[ck] = res;
    return res;
  };

  /* Stav směny na stanici v den D (slouží směna, která je ten den na řadě). */
  /* Počty funkcí ve službě – stejně jako tabulky (OSOBY S/T, řádek Strojníci v ZÁPISU):
   * každá osoba se do počtu osob počítá jednou; lezec (i instruktor lezení) se počítá do lezců zvlášť;
   * velí = velitel, nebo zástupce velitele bez funkce strojníka; zástupce velitele, který je zároveň strojník,
   * se počítá jen jako velitel, když bez něj chybí velitelé do minima – strojníků pak ubude
   * MIN(počet takových zástupců; minimum velitelů − počet těch, kdo velí). */
  function countCrew(pres, m) {
    var has = function (f) { return pres.filter(f).length; };
    var veli = has(function (p) { return p.vel || (p.zv && !p.str && !p.zs); });
    var zvs = has(function (p) { return !p.vel && p.zv && (p.str || p.zs); });
    var str = has(function (p) { return p.str || p.zs; });
    return {
      osob: pres.length,
      vel: has(function (p) { return p.vel || p.zv; }),
      str: str - Math.min(zvs, Math.max(0, ((m && m.vel) || 0) - veli)),
      lez: has(function (p) { return p.lez; })
    };
  }

  /* První volný kód dovolené D n ve směně a dni (D 1, po jeho zápisu D 2 …); '' = všechny obsazené. */
  M.nextSlot = function (p, date) {
    for (var k = 1; this.codes['D ' + k]; k++) if (!this.slotTaken(p, date, 'D ' + k)) return 'D ' + k;
    return '';
  };
  M.isSlotCode = function (code) { return /^D \d+$/.test(String(code || '')); };

  M.crew = function (station, date, shiftOverride) {
    var self = this, sh = shiftOverride || this.shiftOn(date);
    var rows = this.d.persons.filter(function (p) { return p.station === station && p.shift === sh; })
      .map(function (p) { var r = self.shiftCode(p.id, date); return { p: p, rec: r, present: !r, dopl: false }; });
    var dop = this.d.persons.filter(function (p) { var r = self.dopl(p.id, date); return r && r.target === station; })
      .map(function (p) { return { p: p, rec: self.dopl(p.id, date), present: true, dopl: true }; });
    var pres = rows.filter(function (x) { return x.present; }).concat(dop).map(function (x) { return x.p; });
    var m = (this.s.minima || {})[station] || { min: 0, vel: 0, str: 0, lez: 0, max: 0 };
    var cnt = countCrew(pres, m);
    var lacks = [];
    if (cnt.osob < m.min) lacks.push('osoby ' + (m.min - cnt.osob));
    if (cnt.vel < m.vel) lacks.push('velitelé ' + (m.vel - cnt.vel));
    if (cnt.str < m.str) lacks.push('strojníci ' + (m.str - cnt.str));
    if (cnt.lez < m.lez) lacks.push('lezci ' + (m.lez - cnt.lez));
    var status = lacks.length ? 'POD MINIMEM' : (m.max && cnt.osob > m.max ? 'NAD MAXIMEM' : 'OK');
    return { date: date, shift: sh, holiday: this.hol[date] || '', rows: rows, dop: dop, pres: pres, cnt: cnt, min: m, status: status, lacks: lacks };
  };

  /* Oprávnění k zápisu: Správce vždy; jinak jen s oprávněním Editor (OSOBY, sloupec Oprávnění).
   * Velitel stanice zapisuje na své stanici, ostatní Editoři na své stanici a směně. Čtenář nezapisuje.
   * target = stanice při doplnění. */
  M.canEdit = function (u, p, date, target) {
    if (!u || !p) return false;
    if (u.role === 'Správce') return true;
    if (!u.canWrite) return false;
    if (u.role === 'Velitel stanice') return p.station === u.station || target === u.station;
    if (target) return target === u.station && this.shiftOn(date) === u.shift;
    return p.station === u.station && p.shift === u.shift;
  };
  M.canSeeCodes = function (u, p) { return true; }; // kódy nepřítomnosti vidí všichni (rozhodnutí 16. 12. 2026); dřív jen velitelské role a správce

  /* Dovolená D n se ve směně dne (stanice + směna na službě) smí zapsat jen jednou. */
  M.slotTaken = function (p, date, code) {
    var self = this, sh = this.shiftOn(date);
    return (this.byDC[date + '|' + code] || []).some(function (r) {
      var pr = self.persons[r.pid];
      return r.status !== 'storno' && !!pr && pr.station === p.station && pr.shift === sh;
    });
  };

  /* Kontrola zápisu – vrací text chyby, nebo '' když je zápis přípustný. */
  M.validate = function (u, p, date, code, hours, target) {
    if (!p) return 'Osoba neexistuje.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return 'Neplatné datum.';
    if (date < this.yearStart() || date > this.yearEnd()) return 'Datum mimo evidovaný rok ' + this.s.year + '.';
    var c = this.codes[code];
    if (!c) return 'Neznámý kód.';
    if (!this.canEdit(u, p, date, code === 'DOPL' ? target : null)) return 'K tomuto zápisu nemáte oprávnění.';
    var svc = this.isServiceDay(p, date);
    if (code === 'DOPL') {
      if (!target) return 'Chybí stanice, kterou osoba doplňuje.';
      if (p.station === target && p.shift === this.shiftOn(date)) return 'Osoba je členem doplňované směny.';
      if (svc) return 'Osoba má ten den službu na své směně.';
      if (this.recs(p.id, date).length) return 'Osoba má na tento den už jiný záznam.';
      return '';
    }
    if (c.type === EXTRA_TYPE && +hours > 0) {
      var h = +hours;
      if (!(h > 0 && h <= 24) || Math.round(h * 2) !== h * 2) return 'Hodiny zadejte po 0,5 h (0,5–24).';
      if (svc) return 'Hodiny mimo směnu nelze zapsat v den služby osoby (' + czDay(date) + ' slouží směna ' + p.shift + ').';
      if (this.dopl(p.id, date)) return 'Osoba ten den doplňuje jinou směnu.';
      return '';
    }
    if (code === KURZ_KOD) return 'Kurz se zapisuje jako celek (od–do): Směna → Plán. nepřítomnost → Kurz, nebo v tabulce směny list KURZY.';
    if (code === OP_KOD) return 'Ozdravný pobyt se zapisuje jako celek (od–do): Směna → Plán. nepřítomnost → Ozdravný pobyt, nebo v tabulce směny list KURZY.';
    if (!svc) return 'Kód lze zapsat jen na den služby osoby (' + czDay(date) + ' slouží směna ' + this.shiftOn(date) + ').';
    var ex = this.shiftCode(p.id, date);
    if (ex) return 'Na tento den už je zapsán kód „' + ex.code + '“. Nejdřív ho stornujte.';
    if (code === 'VVS' && !this.isHol(date)) return 'VVS lze zapsat jen ve službě připadající na svátek.';
    if (code === 'VZS' && this.isHol(date)) return 'VZS nelze zapsat na den svátku. Ve svátek se zapisuje VVS (volno ve svátek).';
    if (c.type === 'Přeřazení směny' && code === 'Směna ' + p.shift) return 'Osoba už je na směně ' + p.shift + '.';
    if (c.type === 'Přeřazení' && code === p.station) return 'Osoba už je na stanici ' + p.station + '.';
    if (c.dov && this.ledger(p, this.yearEnd()).dovLeft < 1) return 'Nárok na dovolenou je vyčerpán.';
    var slot = /^D (\d+)$/.exec(code);
    if (slot) {
      var k = +slot[1];
      for (var j = 1; j < k; j++) if (!this.slotTaken(p, date, 'D ' + j)) return 'Nejdřív musí být ve směně zapsáno D ' + j + ' (' + czDay(date) + ').';
      if (this.slotTaken(p, date, code)) return 'Na tento den už je ve směně zapsáno ' + code + ' (jen jednou).';
    }
    return '';
  };

  /* Pravidlo DovoTab (Správa stanic, 1. 12. 2026): dovolená (D 1–D 4) nebo výběr FPD zapsaný na den svátku se zapíše jako VVS. */
  M.holidayCode = function (date, code) {
    var c = this.codes[code];
    if (!c || !this.isHol(date) || !this.codes.VVS) return code;
    return (c.dov || /^FPD\s/.test(code)) ? 'VVS' : code;
  };

  /* Kódy, které lze osobě v daný den zapsat (pro nabídku ve spodním panelu). Na svátek se dovolená ani výběr FPD nenabízí (zapsaly by se jako VVS). */
  M.allowedCodes = function (u, p, date) {
    var self = this;
    return this.d.codes.filter(function (c) {
      return c.code !== 'DOPL' && c.code !== KURZ_KOD && c.code !== OP_KOD && self.holidayCode(date, c.code) === c.code && !self.validate(u, p, date, c.code, 0, null);
    });
  };

  /* Přesun ze služby: přítomní členové sloužící směny stanice, bez kterých směna zůstane na minimu. */
  M.presunKandidati = function (station, date) {
    var c = this.crew(station, date), m = c.min, self = this;
    return c.rows.filter(function (x) { return x.present; }).map(function (x) { return x.p; }).filter(function (p) {
      var zbytek = c.pres.filter(function (q) { return q.id !== p.id; }), k = countCrew(zbytek, m);
      return k.osob >= m.min && k.vel >= m.vel && k.str >= m.str && k.lez >= m.lez && !self.dopl(p.id, date);
    });
  };

  /* Kandidáti na doplnění: nejsou z doplňované směny a ten den nemají službu ani záznam. */
  M.candidates = function (station, date) {
    var self = this, sh = this.shiftOn(date);
    return this.d.persons.filter(function (p) {
      return ORDER.indexOf(p.shift) >= 0 && !(p.station === station && p.shift === sh) &&
        !self.isServiceDay(p, date) && !self.recs(p.id, date).length;
    });
  };

  /*
   * Kurz od–do (stejné pravidlo jako Správa stanic, kurzPlan_): za každý měsíc N = Po–Pá kurzu bez svátků, S = služby osoby v době kurzu,
   * výsledek N × 7,5 − S × 16 h. Svátek ve všední den kurzu = 7,5 h VZS. Ozdravný pobyt (od 2. 1. 2027): svátek ve všední den se počítá
   * do N jako běžný den (7,5 h FPD), VZS nevzniká. Svátek o víkendu nedává nic (kurz i OP). Sobota po kurzu končícím v pátek = omluvená nepřítomnost (K, mimo S).
   * Jen pro náhled v aplikaci – zápis dělá Správa stanic.
   */
  M.kurzPlan = function (p, od, dd, druh) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(od || '') || !/^\d{4}-\d{2}-\d{2}$/.test(dd || '')) throw new Error('Vyberte datum od a do.');
    if (dd < od) throw new Error('Datum do je před datem od.');
    var a = od < this.yearStart() ? this.yearStart() : od, e = dd > this.yearEnd() ? this.yearEnd() : dd;
    if (a > e) throw new Error('Kurz je mimo evidovaný rok ' + this.s.year + '.');
    if (diffDays(a, e) > 184) throw new Error('Kurz delší než půl roku – zkontrolujte data.');
    var mes = {}, vzs = [], sluzby = [], self = this, op = druh === 'Ozdravný pobyt';
    for (var d = a; d <= e; d = addDays(d, 1)) {
      var mi = +d.slice(5, 7); mes[mi] = mes[mi] || { m: mi, N: 0, S: 0 };
      if (weekday(d) < 5) { if (!op && this.isHol(d)) vzs.push(d); else mes[mi].N++; }
      if (this.isServiceDay(p, d)) { mes[mi].S++; sluzby.push(d); }
    }
    var sobota = '';
    if (weekday(dd) === 4) { var so = addDays(dd, 1); if (so <= this.yearEnd() && this.isServiceDay(p, so)) sobota = so; }
    var months = Object.keys(mes).map(function (k) { var o = mes[k]; o.h = o.N * KURZ_HODINY_DEN - o.S * self.s.shiftHours; return o; }).sort(function (x, y) { return x.m - y.m; });
    var k = { from: a, to: e, months: months, vzs: vzs, vzsHours: vzs.length * KURZ_HODINY_DEN, services: sluzby, saturday: sobota, cut: a !== od || e !== dd };
    k.conflicts = this.kurzKolize(p, k);
    return k;
  };
  /*
   * Zápisy osoby ve dnech kurzu (a v sobotě po pátečním konci), které se s kurzem nesnesou: kód ve službě (D, VVS, Výměna…),
   * doplnění jiné směny/stanice, hodiny FPD. Správa stanic sama odmítne jen obsazené dny služby; doplnění a FPD jinde nevidí.
   */
  M.kurzKolize = function (p, k) {
    var self = this, out = [], dny = [];
    for (var d = k.from; d <= k.to; d = addDays(d, 1)) dny.push(d);
    if (k.saturday) dny.push(k.saturday);
    dny.forEach(function (d) {
      self.recs(p.id, d).forEach(function (r) {
        if (self.isCourseCode(r.code)) return;
        out.push({ date: d, code: r.code === 'DOPL' ? 'doplnění' + (r.target ? ' ' + r.target : '') : r.code, hours: +r.hours || 0 });
      });
    });
    return out;
  };
  M.isCourseCode = function (code) { return code === KURZ_KOD || code === OP_KOD || !!KURZ_FPD_K[code] || !!KURZ_VZS_K[code]; };

  return {
    KURZ_DRUHY: KURZ_DRUHY, kurzDruh: kurzDruh, SPORT_KOD: SPORT_KOD, KURZ_KOD: KURZ_KOD, KURZ_FPD: KURZ_FPD, KURZ_VZS: KURZ_VZS, OP_KOD: OP_KOD, OP_FPD: OP_FPD, OP_VZS: OP_VZS,
    Model: Model, addDays: addDays, addMonths: addMonths, czDate: czDate, czDay: czDay,
    weekday: weekday, diffDays: diffDays, pad: pad, round: round, ORDER: ORDER, EXTRA_TYPE: EXTRA_TYPE, countCrew: countCrew
  };
})();
if (typeof module !== 'undefined') module.exports = Logic;
