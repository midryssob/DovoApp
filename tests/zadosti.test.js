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
