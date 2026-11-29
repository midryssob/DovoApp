/**
 * DovoApp – test zápisu do tabulek DovoTab (jen VÝVOJ). Spustit v editoru: testZapisuDoTabulek.
 * Vybere osobu směny Chrudim A, najde volné dny a ověří: zápis kódu do ZÁPISU, hodiny do FPD,
 * doplnění do jiné směny, načtení zpět a storno. Po sobě vše uklidí (storno), audit zůstává.
 */
function testZapisuDoTabulek() {
  if (typeof DOVOAPP_PROSTREDI === 'undefined' || DOVOAPP_PROSTREDI !== 'VÝVOJ') throw new Error('Test jen ve vývojovém prostředí.');
  var log = [], ok = true;
  function check(nazev, cond, info) { log.push((cond ? 'OK   ' : 'CHYBA') + ' ' + nazev + (info ? ' – ' + info : '')); if (!cond) ok = false; }

  tabSmazCache_();
  var t0 = Date.now(), data = Server.load(), m = new Logic.Model(data);
  check('načtení záznamů ze 9 směn', data.records.length > 0, data.records.length + ' záznamů, ' + (Date.now() - t0) + ' ms');

  var p = data.persons.filter(function (x) { return x.station === 'Chrudim' && x.shift === 'A' && data.records.some(function (r) { return r.pid === x.name; }); })[0]
    || data.persons.filter(function (x) { return x.station === 'Chrudim' && x.shift === 'A'; })[0];
  check('testovací osoba (Chrudim A)', !!p, p && p.name);
  if (!p) return console.log(log.join('\n'));

  // volný den služby v říjnu 2027 (mimo běžné testovací zápisy)
  var den = null;
  for (var d = '2027-10-01'; d <= '2027-10-31'; d = Logic.addDays(d, 1)) { if (m.shiftOn(d) === 'A' && !m.recs(p.id, d).length) { den = d; break; } }
  check('volný den služby', !!den, den);

  // 1) kód do ZÁPISU
  var r1 = Server.transact(function () { return { add: { date: den, pid: p.id, code: 'Kurz', hours: 0, note: 'TEST DovoApp', target: '', by: 'test@dovoapp' } }; });
  check('zápis kódu do ZÁPISU', /~Z~/.test(r1.id), r1.id);
  var back = Server.load().records.filter(function (r) { return r.id === r1.id; })[0];
  check('kód načten zpět ze směny', !!back && back.code === 'Kurz' && back.date === den);
  var dup = null; try { Server.transact(function () { return { add: { date: den, pid: p.id, code: 'Kurz', hours: 0, note: '', target: '', by: 'test@dovoapp' } }; }); } catch (e) { dup = e.message; }
  check('obsazená buňka se nepřepíše', !!dup, dup);
  Server.transact(function () { return { storno: r1.id, by: 'test@dovoapp' }; });
  check('storno kódu', !Server.load().records.some(function (r) { return r.id === r1.id; }));

  // 2) hodiny mimo směnu do FPD
  var r2 = Server.transact(function () { return { add: { date: Logic.addDays(den, 1), pid: p.id, code: 'Kurz', hours: 4, note: 'TEST DovoApp', target: '', by: 'test@dovoapp' } }; });
  check('zápis hodin do FPD', /~F~/.test(r2.id), r2.id);
  var back2 = Server.load().records.filter(function (r) { return r.id === r2.id; })[0];
  check('hodiny načteny zpět', !!back2 && +back2.hours === 4);
  Server.transact(function () { return { storno: r2.id, by: 'test@dovoapp' }; });
  check('storno řádku FPD', !Server.load().records.some(function (r) { return r.id === r2.id; }));

  // 3) doplnění do směny, která má službu o den později (B)
  var denB = Logic.addDays(den, 1);
  var r3 = Server.transact(function () { return { add: { date: denB, pid: p.id, code: 'DOPL', hours: 0, note: 'TEST DovoApp', target: 'Chrudim', by: 'test@dovoapp' } }; });
  check('doplnění do směny ' + m.shiftOn(denB), /Chrudim\|B~Z~/.test(r3.id), r3.id);
  var back3 = Server.load().records.filter(function (r) { return r.id === r3.id; })[0];
  check('doplnění načteno zpět', !!back3 && back3.code === 'DOPL' && back3.pid === p.name && !back3.auto);
  Server.transact(function () { return { storno: r3.id, by: 'test@dovoapp' }; });
  check('storno doplnění', !Server.load().records.some(function (r) { return r.id === r3.id; }));

  log.push(ok ? 'VÝSLEDEK: vše v pořádku' : 'VÝSLEDEK: CHYBY – viz výše');
  console.log(log.join('\n'));
}
