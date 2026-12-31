/* Výměna služby: převzetí, schválení jedním editorem a zrušení – zápisy a stav žádosti vždy v jedné transakci (S3). */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');

function svet() {
  const ctx = nactiServer(['Logic.gs', 'Api.gs']);
  const osoba = (id, sh, extra) => Object.assign({ id, name: id, station: 'Chrudim', shift: sh, rank: 'stržm.', role: 'Příslušník', canWrite: false, email: id + '@x' }, extra || {});
  const persons = [osoba('CA-vel', 'A', { vel: true, canWrite: true }), osoba('CA-1', 'A'), osoba('CB-vel', 'B', { vel: true, canWrite: true }), osoba('CB-1', 'B')];
  const data = {
    settings: { year: 2027, anchorShift: 'A', anchorDate: '2027-01-03', shiftHours: 24, dayHours: 8, leave: 20, stations: ['Chrudim'], minima: { Chrudim: { min: 1, vel: 0, str: 0, lez: 0 } } },
    codes: [{ code: 'Výměna', desc: 'Výměna služby', type: 'Výměna' }, { code: 'Směna A', desc: '', type: 'Přeřazení směny' }, { code: 'Směna B', desc: '', type: 'Přeřazení směny' }, { code: 'Směna C', desc: '', type: 'Přeřazení směny' }, { code: 'D 1', desc: '', type: 'Dovolená', dov: 1 }, { code: 'DOPL', desc: 'Doplnění', type: 'Doplnění' }],
    holidays: [], persons, records: []
  };
  const zadosti = [];
  let davek = 0;
  const krok = (o) => {
    if (o.req) { const q = Object.assign({ id: 'R' + (zadosti.length + 1), status: 'čeká' }, o.req); zadosti.push(q); return q; }
    if (o.reqPatch) { const q = zadosti.find((x) => x.id === o.reqPatch.id); if (q.status !== o.reqPatch.expect) throw new Error('Žádost už byla mezitím změněna.'); Object.assign(q, o.reqPatch.patch); return q; }
    if (o.add) { const r = Object.assign({ id: 'Z' + data.records.length, status: '' }, o.add); data.records.push(r); return r; }
    if (o.storno) { data.records.find((x) => x.id === o.storno).status = 'storno'; return { id: o.storno }; }
    return null;
  };
  const B = {
    auth: { check: (t) => String(t).toLowerCase(), hasPassword: () => true },
    load: () => data, today: () => '2026-12-10', requests: () => zadosti, request: (id) => zadosti.find((x) => x.id === id),
    transact: (fn) => { const res = fn(data) || {}; if (res.ops) { davek++; return res.ops.map(krok); } return krok(res); }
  };
  const call = (kdo, action, args) => ctx.Api.dispatch({ token: kdo + '@x', action, args }, B);
  return { data, zadosti, call, davek: () => davek };
}

test('výměna: převzetí, schválení jedním editorem → dva zápisy a stav v jedné dávce; zrušení stornuje oba', () => {
  const { call, data, zadosti, davek } = svet();
  const c = call('CA-1', 'swapCreate', { date: '2027-01-03', station: 'Chrudim', shift: 'B', need: '' });
  assert.ok(c.ok, c.error);
  assert.ok(call('CB-1', 'swapTake', { id: c.data.id }).ok);
  assert.strictEqual(zadosti[0].status, 'převzato');
  assert.ok(!call('CB-1', 'swapDecide', { id: c.data.id, decision: 'approve' }).ok); // Čtenář neschvaluje
  const n = davek();
  const a1 = call('CA-vel', 'swapDecide', { id: c.data.id, decision: 'approve' });
  assert.ok(a1.ok && a1.data.done, a1.error);
  assert.ok(!call('CB-vel', 'swapDecide', { id: c.data.id, decision: 'approve' }).ok); // podruhé se nezapíše
  assert.strictEqual(davek(), n + 1);
  assert.strictEqual(data.records.map((r) => r.pid + ':' + r.date + ':' + r.code).sort().join(','), 'CA-1:2027-01-03:Směna B,CB-1:2027-01-04:Směna A');
  assert.strictEqual(zadosti[0].status, 'schváleno');
  const z = call('CA-vel', 'swapCancel', { id: c.data.id });
  assert.ok(z.ok, z.error);
  assert.strictEqual(data.records.filter((r) => r.status === 'storno').length, 2);
  assert.strictEqual(zadosti[0].status, 'zrušeno');
});

test('žádost s jedním dřívějším souhlasem: vidí ji editoři obou směn a kterýkoli ji dokončí; přebírající ji vidí stále', () => {
  ['CA-vel', 'CB-vel'].forEach((editor) => {
    const { call, data, zadosti } = svet();
    const c = call('CA-1', 'swapCreate', { date: '2027-01-03', station: 'Chrudim', shift: 'B', need: '' });
    call('CB-1', 'swapTake', { id: c.data.id });
    zadosti[0].okFrom = 'CA-vel@x';
    const moje = (kdo) => call(kdo, 'me', {}).data.swaps[0];
    assert.ok(moje('CA-vel').canDecide && moje('CB-vel').canDecide);
    assert.ok(moje('CB-1').taken && !moje('CB-1').canDecide);
    const r = call(editor, 'swapDecide', { id: c.data.id, decision: 'approve' });
    assert.ok(r.ok && r.data.done, r.error);
    assert.strictEqual(data.records.length, 2);
    assert.strictEqual(moje('CB-1').status, 'schváleno');
  });
});

test('výměna: převzetí zruší souběžné nabídky téhož dne, převzatá výměna se už převzít nedá', () => {
  const { call, zadosti } = svet();
  const a = call('CA-1', 'swapCreate', { date: '2027-01-03', station: 'Chrudim', shift: 'B', need: '' });
  zadosti.push({ id: 'R9', kind: 'vymena', date: '2027-01-03', status: 'čeká', from: { pid: 'CA-1', station: 'Chrudim', shift: 'A' }, to: { station: 'Chrudim', shift: 'C' } });
  assert.ok(call('CB-1', 'swapTake', { id: a.data.id }).ok);
  assert.strictEqual(zadosti.find((q) => q.id === 'R9').status, 'zrušeno');
  assert.ok(!call('CB-vel', 'swapTake', { id: a.data.id }).ok);
});

test('storno jednoho zápisu výměny v jedné dávce stornuje i protějšek a zruší výměnu', () => {
  const { call, data, zadosti, davek } = svet();
  const c = call('CA-1', 'swapCreate', { date: '2027-01-03', station: 'Chrudim', shift: 'B', need: '' });
  call('CB-1', 'swapTake', { id: c.data.id });
  call('CB-vel', 'swapDecide', { id: c.data.id, decision: 'approve' });
  const n = davek();
  const r = call('CA-vel', 'storno', { id: data.records.find((x) => x.pid === 'CA-1').id });
  assert.ok(r.ok, r.error);
  assert.strictEqual(davek(), n + 1);
  assert.ok(r.data.swapCancelled && r.data.partner === 'CB-1' && !r.data.partnerError);
  assert.strictEqual(data.records.filter((x) => x.status === 'storno').length, 2);
  assert.strictEqual(zadosti[0].status, 'zrušeno');
});

test('výměna „kterákoli volná směna“: jednu žádost vidí a může převzít obě neslužící směny, sloužící ne', () => {
  const { call, data, zadosti } = svet();
  const clen = (id) => Object.assign({}, data.persons.find((p) => p.id === 'CA-1'), { id, name: id, shift: 'C', email: id + '@x' });
  data.persons.push(clen('CC-1'), clen('CC-2'));
  const c = call('CC-1', 'swapCreate', { date: '2027-01-05', station: 'Chrudim', shift: '*', need: '' }); // 5. 1. slouží C
  assert.ok(c.ok, c.error);
  assert.strictEqual(zadosti.length, 1);
  const nabidka = (kdo) => call(kdo, 'me', {}).data.swaps.filter((s) => s.canTake).length;
  assert.deepStrictEqual(['CA-1', 'CB-1', 'CC-2'].map(nabidka), [1, 1, 0]);
});

test('výměna s konkrétní směnou: vidí ji a převezme jen ta směna; vlastní směnu server odmítne', () => {
  const { call, data } = svet();
  data.persons.push(Object.assign({}, data.persons.find((p) => p.id === 'CA-1'), { id: 'CC-1', name: 'CC-1', shift: 'C', email: 'CC-1@x' }));
  assert.ok(!call('CA-1', 'swapCreate', { date: '2027-01-03', station: 'Chrudim', shift: 'A', need: '' }).ok);
  const c = call('CA-1', 'swapCreate', { date: '2027-01-03', station: 'Chrudim', shift: 'B', need: '' });
  assert.ok(c.ok, c.error);
  const nabidka = (kdo) => call(kdo, 'me', {}).data.swaps.filter((s) => s.canTake).length;
  assert.deepStrictEqual(['CB-1', 'CC-1'].map(nabidka), [1, 0]);
  assert.ok(!call('CC-1', 'swapTake', { id: c.data.id }).ok);
  assert.ok(call('CB-1', 'swapTake', { id: c.data.id }).ok);
});

test('protislužba je den před, když přebírající směna slouží den předtím', () => {
  const { call, data } = svet();
  const c = call('CB-1', 'swapCreate', { date: '2027-01-04', station: 'Chrudim', shift: 'A', need: '' });
  assert.ok(call('CA-1', 'swapTake', { id: c.data.id }).ok);
  assert.strictEqual(call('CA-1', 'me', {}).data.swaps[0].ret, '2027-01-03');
  assert.ok(call('CB-vel', 'swapDecide', { id: c.data.id, decision: 'approve' }).ok);
  assert.strictEqual(data.records.map((r) => r.pid + ':' + r.date + ':' + r.code).sort().join(','), 'CA-1:2027-01-03:Směna B,CB-1:2027-01-04:Směna A');
});

test('přebírající s dovolenou na předávané službě výměnu nepřevezme; dovolená zapsaná později zastaví schválení', () => {
  const { call, data, zadosti } = svet();
  const c = call('CA-1', 'swapCreate', { date: '2027-01-03', station: 'Chrudim', shift: 'B', need: '' });
  const d = { id: 'D', pid: 'CB-1', date: '2027-01-04', code: 'D 1', status: '' };
  data.records.push(d);
  assert.match(call('CB-1', 'swapTake', { id: c.data.id }).error, /už na ni máte zapsáno „D 1“/);
  data.records.pop();
  assert.ok(call('CB-1', 'swapTake', { id: c.data.id }).ok);
  data.records.push(d);
  assert.match(call('CA-vel', 'swapDecide', { id: c.data.id, decision: 'approve' }).error, /CB-1 má na .* už zapsáno „D 1“/);
  assert.strictEqual(data.records.length, 1);
  assert.strictEqual(zadosti[0].status, 'převzato');
});

test('přelom roku: protislužba mimo rok → kód Výměna; starší zápisy (Výměna + doplnění) jdou zrušit', () => {
  const { call, data } = svet();
  const den = '2027-01-01'; // slouží B, den předtím A je mimo evidovaný rok
  const c = call('CB-1', 'swapCreate', { date: den, station: 'Chrudim', shift: 'A', need: '' });
  assert.ok(c.ok, c.error);
  assert.ok(call('CA-1', 'swapTake', { id: c.data.id }).ok);
  assert.ok(call('CB-vel', 'swapDecide', { id: c.data.id, decision: 'approve' }).ok);
  assert.strictEqual(data.records.map((r) => r.date + r.code).join(','), den + 'Výměna,' + den + 'Výměna');
  Object.assign(data.records.find((r) => r.pid === 'CA-1'), { code: 'DOPL', target: 'Chrudim' }); // tak přebírajícího vrací tabulka
  assert.strictEqual(call('CB-vel', 'swapCancel', { id: c.data.id }).data.removed.length, 2);
});
