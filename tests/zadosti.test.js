/* Úložiště žádostí (Zadosti.gs) a zápis pod zámkem (Data.gs → Server.transact). */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');

function server() {
  const ctx = nactiServer(['Zadosti.gs', 'Data.gs'], { AUDIT_ID: 'x', DOVOAPP_PROSTREDI: 'VÝVOJ' });
  ctx.Server.load = () => ({ records: [] });
  return ctx;
}

test('převod req_* z vlastností na list a opakované spuštění', () => {
  const ctx = server(), P = ctx.__stav.props;
  P.req_R1 = JSON.stringify({ id: 'R1', kind: 'vymena', status: 'čeká', date: '2027-01-05', from: { station: 'Chrudim', shift: 'A', pid: 'p1' }, at: '2026-12-01T10:00:00' });
  P.req_R2 = JSON.stringify({ id: 'R2', status: 'schváleno', date: '2027-01-06', station: 'Chrudim', shift: 'B', at: '2026-12-02T10:00:00' });
  P.SALT = 's';
  assert.strictEqual(ctx.prevestZadostiNaList(), 2);
  assert.deepStrictEqual(Object.keys(P), ['SALT']);
  const list = ctx.__stav.listy['ŽÁDOSTI VÝVOJ'];
  assert.strictEqual(list.radky.length, 3); // hlavička + 2
  assert.strictEqual(ctx.prevestZadostiNaList(), 0);
  assert.strictEqual(list.radky.length, 3);
});

test('nová žádost, změna stavu, kontrola souběhu, zámek se vždy uvolní', () => {
  const ctx = server(), S = ctx.Server;
  const q = S.transact(() => ({ req: { date: '2027-01-07', station: 'Chrudim', shift: 'C' } }));
  assert.match(q.id, /^R[0-9a-f]{10}$/);
  assert.strictEqual(q.status, 'čeká');
  assert.strictEqual(S.requests().length, 1);
  const p = S.transact(() => ({ reqPatch: { id: q.id, expect: 'čeká', patch: { status: 'převzato' } } }));
  assert.strictEqual(p.status, 'převzato');
  assert.throws(() => S.transact(() => ({ reqPatch: { id: q.id, expect: 'čeká', patch: { status: 'x' } } })), /mezitím změněna/);
  assert.throws(() => S.transact(() => ({ reqDecide: { id: 'NENI', status: 'zamítnuto' } })), /neexistuje/);
  assert.strictEqual(ctx.__stav.zamky(), 0);
});

test('čtení bez mezipaměti jde z listu, po zápisu mezipaměť odpovídá listu', () => {
  const ctx = server(), S = ctx.Server;
  const q = S.transact(() => ({ req: { date: '2027-01-08', station: 'Chrudim', shift: 'A' } }));
  ctx.zadCacheClear_();
  assert.strictEqual(S.requests()[0].id, q.id);
  S.transact(() => ({ reqDecide: { id: q.id, status: 'zamítnuto', by: 'a@b' } }));
  ctx.zadMemo_ = null;
  assert.strictEqual(ctx.zadostiVse_()[0].status, 'zamítnuto');
});

test('mazání žádostí podle podmínky', () => {
  const ctx = server(), S = ctx.Server;
  S.transact(() => ({ req: { date: '2027-01-08', note: 'TEST a' } }));
  const b = S.transact(() => ({ req: { date: '2027-01-09', note: 'ostrá' } }));
  assert.strictEqual(ctx.zadostiSmaz_((q) => String(q.note).indexOf('TEST') === 0), 1);
  assert.strictEqual(JSON.stringify(ctx.zadostiVse_().map((q) => q.id)), JSON.stringify([b.id]));
});

function serverZapis() {
  const ctx = server(), P = ctx.__stav.props;
  ctx.tabZapisZapnut_ = () => false; // zkušební zápis do vlastností
  ctx.vlastnostNastav_ = (k, v) => { P[k] = v; };
  return { ctx, S: ctx.Server, P };
}
const zapisy = (P) => Object.keys(P).filter((k) => k.indexOf('zap_') === 0).map((k) => JSON.parse(P[k]));

test('S3: dávka – zápisy i stav žádosti najednou', () => {
  const { S, P } = serverZapis();
  const q = S.transact(() => ({ req: { kind: 'vymena', date: '2027-01-07' } }));
  S.transact(() => ({ reqPatch: { id: q.id, expect: 'čeká', patch: { status: 'převzato' } } }));
  const out = S.transact(() => ({ ops: [
    { add: { date: '2027-01-07', pid: 'a', code: 'Výměna', by: 'x@y' } },
    { add: { date: '2027-01-07', pid: 'b', code: 'Výměna', by: 'x@y' } },
    { reqPatch: { id: q.id, expect: 'převzato', patch: { status: 'schváleno' } } }
  ] }));
  assert.strictEqual(out.length, 3);
  assert.strictEqual(zapisy(P).filter((r) => r.status === '').length, 2);
  assert.strictEqual(S.request(q.id).status, 'schváleno');
});

test('S3: změněná žádost – dávka nezapíše nic', () => {
  const { ctx, S, P } = serverZapis();
  const q = S.transact(() => ({ req: { kind: 'vymena', date: '2027-01-07' } }));
  assert.throws(() => S.transact(() => ({ ops: [
    { add: { date: '2027-01-07', pid: 'a', code: 'Výměna', by: 'x@y' } },
    { reqPatch: { id: q.id, expect: 'převzato', patch: { status: 'schváleno' } } }
  ] })), /mezitím změněna/);
  assert.strictEqual(zapisy(P).length, 0);
  assert.strictEqual(ctx.__stav.zamky(), 0);
});

test('S3: chyba uprostřed dávky – provedené zápisy se vrátí (storno)', () => {
  const { S, P } = serverZapis();
  assert.throws(() => S.transact(() => ({ ops: [
    { add: { date: '2027-01-07', pid: 'a', code: 'Výměna', by: 'x@y' } },
    { storno: 'ZNENI', by: 'x@y' }
  ] })), /Nic se nezapsalo/);
  const z = zapisy(P);
  assert.strictEqual(z.length, 1);
  assert.strictEqual(z[0].status, 'storno');
});

test('S3: volitelná změna dávku nezastaví', () => {
  const { S } = serverZapis();
  const a = S.transact(() => ({ req: { kind: 'vymena', date: '2027-01-07' } }));
  const b = S.transact(() => ({ req: { kind: 'vymena', date: '2027-01-07' } }));
  S.transact(() => ({ reqPatch: { id: b.id, expect: 'čeká', patch: { status: 'zrušeno' } } }));
  S.transact(() => ({ ops: [
    { reqPatch: { id: a.id, expect: 'čeká', patch: { status: 'převzato' } } },
    { reqPatch: { id: b.id, expect: 'čeká', patch: { status: 'zrušeno' } }, volitelne: true }
  ] }));
  assert.strictEqual(S.request(a.id).status, 'převzato');
});

test('Ž1: starý list s časy převedenými na datum se jednou opraví ze záznamu JSON, nové řádky jsou text', () => {
  const ctx = server(), S = ctx.Server;
  const q = { id: 'R1', status: 'čeká', date: '2027-01-07', at: '2026-12-06T10:00:00' };
  const sh = ctx.SpreadsheetApp.openById('x').insertSheet('ŽÁDOSTI VÝVOJ'); // bez textového formátu (jako převod 6. 12.)
  sh.getRange(1, 1, 1, 9).setValues([ctx.ZAD_HLAVICKA]);
  sh.getRange(2, 1, 1, 9).setValues([ctx.zadRadek_(q)]);
  assert.ok(sh.radky[1][6] instanceof Date);
  const n = S.transact(() => ({ req: { date: '2027-01-08' } }));
  assert.strictEqual(sh.radky[1][6], '2026-12-06T10:00:00');
  assert.strictEqual(typeof sh.radky[2][6], 'string');
  assert.strictEqual(sh.radky.length, 3);
  assert.ok(n.id);
});
