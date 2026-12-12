/* Žádost o doplnění: nabídka volných i sloužících (přesun při zachování minima) a zápis při vyřízení. */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');

function svet() {
  const ctx = nactiServer(['Logic.gs', 'Api.gs']);
  const osoba = (id, st, sh, extra) => Object.assign({ id, name: id, station: st, shift: sh, rank: 'stržm.', role: 'Příslušník', canWrite: false, email: id + '@x' }, extra || {});
  const persons = [
    // Hlinsko A: 5 osob, minimum 4 (1 velitel) → 1 lze přesunout, velitele ne
    osoba('HA-vel', 'Hlinsko', 'A', { vel: true, canWrite: true, role: 'Velitel družstva' }),
    osoba('HA-1', 'Hlinsko', 'A'), osoba('HA-2', 'Hlinsko', 'A'), osoba('HA-3', 'Hlinsko', 'A'), osoba('HA-4', 'Hlinsko', 'A'),
    osoba('HB-1', 'Hlinsko', 'B'),
    osoba('CA-vel', 'Chrudim', 'A', { vel: true, canWrite: true, role: 'Velitel čety' }), osoba('CA-1', 'Chrudim', 'A')
  ];
  const data = {
    settings: { year: 2027, anchorShift: 'A', anchorDate: '2027-01-03', shiftHours: 24, dayHours: 8, leave: 20, stations: ['Chrudim', 'Hlinsko'],
      minima: { Hlinsko: { min: 4, vel: 1, str: 0, lez: 0 }, Chrudim: { min: 4, vel: 1, str: 0, lez: 0 } } },
    codes: [{ code: 'Chrudim', desc: 'Přeřazení na stanici Chrudim', type: 'Přeřazení', abs: true }, { code: 'Nemoc', desc: 'Nemoc', type: 'Nepřítomnost', abs: true },
      { code: 'DOPL', desc: 'Doplnění jiné směny', type: 'Doplnění' }],
    holidays: [], persons, records: []
  };
  const zadosti = [{ id: 'R1', date: '2027-01-03', station: 'Hlinsko', shift: 'A', forStation: 'Chrudim', forShift: 'A', status: 'čeká' }];
  const B = {
    auth: { check: (t) => String(t).toLowerCase(), hasPassword: () => true },
    load: () => data, today: () => '2026-12-10', requests: () => zadosti,
    transact: (fn) => { const res = fn(data) || {}; if (res.ops) return res.ops.map((o) => B.transact(() => o)); if (res.add) { const r = Object.assign({ id: 'N' + data.records.length, status: '' }, res.add); data.records.push(r); return r; }
      if (res.reqDecide) { const q = zadosti.find((x) => x.id === res.reqDecide.id); q.status = res.reqDecide.status; q.pid = res.reqDecide.pid; return q; } return null; }
  };
  const call = (kdo, action, args) => ctx.Api.dispatch({ token: kdo + '@x', action, args }, B);
  return { ctx, data, zadosti, call };
}

test('nabídka k žádosti: sloužící Hlinsko A bez velitele (zůstane minimum), označení přesun', () => {
  const { call } = svet();
  const r = call('HA-vel', 'candidates', { date: '2027-01-03', station: 'Chrudim', req: 'R1' });
  assert.ok(r.ok, r.error);
  const jm = r.data.map((p) => p.name + (p.presun ? '*' : '')).sort().join(',');
  assert.strictEqual(jm, 'HA-1*,HA-2*,HA-3*,HA-4*'); // velitel jediný → nepřesunutelný
});

test('vyřízení přesunem: doma kód Chrudim, v Chrudimi se počítá, žádost schválena', () => {
  const { call, data, zadosti, ctx } = svet();
  const r = call('HA-vel', 'reqDecide', { id: 'R1', decision: 'approve', pid: 'HA-2' });
  assert.ok(r.ok, r.error);
  assert.strictEqual(data.records[0].code, 'Chrudim');
  assert.strictEqual(zadosti[0].status, 'schváleno');
  const m = new ctx.Logic.Model(data);
  assert.ok(m.crew('Chrudim', '2027-01-03').dop.some((x) => x.p.id === 'HA-2'));
  assert.ok(!m.crew('Hlinsko', '2027-01-03').pres.some((p) => p.id === 'HA-2'));
});

test('přesun pod minimum se odmítne, ať ho zkusí kdokoli', () => {
  const { call, data } = svet();
  data.records.push({ id: 'x', pid: 'HA-1', date: '2027-01-03', code: 'Nemoc', status: '' }); // Hlinsko A má jen 4
  const n = call('HA-vel', 'candidates', { date: '2027-01-03', station: 'Chrudim', req: 'R1' });
  assert.strictEqual(n.data.length, 0);
  const r = call('HA-vel', 'reqDecide', { id: 'R1', decision: 'approve', pid: 'HA-2' });
  assert.ok(!r.ok && /pod minimum/.test(r.error));
});

test('žádost vyřizuje jen editor oslovené směny; čtenář ani cizí směna ne', () => {
  const { call } = svet();
  assert.ok(/editoři směny/.test(call('HA-1', 'candidates', { date: '2027-01-03', req: 'R1' }).error));
  assert.ok(/editoři směny/.test(call('CA-vel', 'reqDecide', { id: 'R1', decision: 'approve', pid: 'HA-2' }).error));
  assert.ok(/Vyberte člena směny/.test(call('HA-vel', 'reqDecide', { id: 'R1', decision: 'approve', pid: 'HB-1' }).error));
});

test('nabídka nikdy neobsahuje lidi s jiným důvodem nepřítomnosti (sloužící ani volné)', () => {
  const { call, data, zadosti } = svet();
  data.persons.push(Object.assign({}, data.persons[1], { id: 'HA-5', name: 'HA-5', email: 'HA-5@x' }));
  data.persons.push(Object.assign({}, data.persons[5], { id: 'HB-2', name: 'HB-2', email: 'HB-2@x' }));
  data.persons.push(Object.assign({}, data.persons[5], { id: 'HB-vel', name: 'HB-vel', email: 'HB-vel@x', canWrite: true }));
  data.records.push({ id: 'n1', pid: 'HA-1', date: '2027-01-03', code: 'Nemoc', status: '' });
  data.records.push({ id: 'n2', pid: 'HB-2', date: '2027-01-03', code: 'Nemoc', status: '' }); // volný den, ale nepřítomen
  const a = call('HA-vel', 'candidates', { date: '2027-01-03', req: 'R1' });
  assert.ok(a.ok, a.error);
  assert.ok(!a.data.some((p) => p.name === 'HA-1'));
  zadosti.push({ id: 'R2', date: '2027-01-03', station: 'Hlinsko', shift: 'B', forStation: 'Chrudim', forShift: 'A', status: 'čeká' });
  const b = call('HB-vel', 'candidates', { date: '2027-01-03', req: 'R2' });
  assert.ok(b.ok, b.error);
  assert.strictEqual(b.data.map((p) => p.name + (p.presun ? '*' : '')).sort().join(','), 'HB-1,HB-vel');
});

test('schválená doplnění v přehledu schválených výměn (s příznakem přesunu)', () => {
  const { call } = svet();
  assert.ok(call('HA-vel', 'reqDecide', { id: 'R1', decision: 'approve', pid: 'HA-2' }).ok);
  const r = call('CA-vel', 'swapsApproved', { ym: '2027-01' });
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.data.fills.length, 1);
  const f = r.data.fills[0];
  assert.strictEqual(f.person + '|' + f.from + '|' + f.to + '|' + f.presun, 'HA-2|Hlinsko A|Chrudim A|true');
});

test('karta Velitel: doplnění čekající i schválená pro stanici', () => {
  const { call, zadosti } = svet();
  zadosti.push({ id: 'R3', date: '2027-01-06', station: 'Hlinsko', shift: 'A', forStation: 'Chrudim', forShift: 'A', status: 'schváleno', pid: 'HA-3', byName: 'CA-vel' });
  zadosti.push({ id: 'R4', date: '2027-01-06', station: 'Seč', shift: 'A', forStation: 'Seč', forShift: 'A', status: 'čeká' }); // jiná stanice
  const r = call('CA-vel', 'commander', { station: 'Chrudim' });
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.data.dopl.map((x) => x.id + ':' + x.status).join(','), 'R1:čeká,R3:schváleno');
  assert.strictEqual(r.data.dopl[1].person + '|' + r.data.dopl[1].presun, 'HA-3|true');
});

test('signál z DovoTab se bez platného klíče odmítne, bez přihlášení projde jen akce signal', () => {
  const { ctx } = svet();
  let volano = null;
  const B = { auth: { check: () => '' }, signal: (a) => { if (a.klic !== 'tajne') throw new Error('Neplatný signál.'); volano = a.soubor; return { smazano: 'x' }; } };
  assert.ok(!ctx.Api.dispatch({ action: 'signal', args: { klic: 'spatne', soubor: 'id1' } }, B).ok);
  assert.ok(ctx.Api.dispatch({ action: 'signal', args: { klic: 'tajne', soubor: 'id1' } }, B).ok);
  assert.strictEqual(volano, 'id1');
  assert.ok(ctx.Api.dispatch({ action: 'obnovit', args: {} }, B).auth); // ostatní akce chtějí přihlášení
});

test('S3: dva editoři vyřizují stejnou žádost – zapíše se jen první, druhý nic nezapíše', () => {
  const { call, data } = svet();
  assert.ok(call('HA-vel', 'reqDecide', { id: 'R1', decision: 'approve', pid: 'HA-2' }).ok);
  const r = call('HA-vel', 'reqDecide', { id: 'R1', decision: 'approve', pid: 'HA-3' });
  assert.ok(!r.ok && /vyřízena/.test(r.error));
  assert.strictEqual(data.records.length, 1);
});
