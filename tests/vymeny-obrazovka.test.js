/* Obrazovka Výměny směn: rozdělení do skupin, počet na tlačítku a co výměna znamená pro uživatele. */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');

const ctx = { window: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
vm.createContext(ctx);
['app-zaklad.js', 'app-moje.js', 'app-vymeny.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '../web', f), 'utf8'), ctx));
const v = (id, x) => ({ id, date: '2027-01-08', status: 'čeká', from: 'Chrudim B', to: 'Chrudim C', byName: 'Novák Jan', takerName: '', note: '', need: '', ret: '2027-01-09', retShift: 'C', ...x });
const DNES = '2027-01-05';
const ids = (l) => Array.from(l, (s) => s.id).join();

test('každá výměna je právě v jedné skupině, seřazeno podle dne', () => {
  const g = ctx.vymenySkupiny([
    v('m2', { mine: true, date: '2027-01-20' }), v('m1', { mine: true, status: 'převzato', canDecide: true }),
    v('t', { taken: true, status: 'převzato' }), v('d', { canDecide: true, status: 'převzato' }), v('n', { canTake: true }),
    v('s', { mine: true, status: 'schváleno' })], DNES);
  assert.strictEqual([g.moje, g.prevzate, g.schvalit, g.nabidky, g.budouci].map(ids).join('|'), 'm1,m2|t|d|n|s');
  assert.strictEqual(g.aktualni, 5);
  assert.strictEqual(g.naMne, 3); // nabídka, cizí ke schválení, vlastní ke schválení
});

test('minulé dny: nepřevzatá zmizí, převzatá ke schválení zůstává, schválená přejde do proběhlých až po druhé službě', () => {
  const g = ctx.vymenySkupiny([
    v('a', { canTake: true, date: '2027-01-02' }), v('b', { canDecide: true, status: 'převzato', date: '2027-01-02' }),
    v('c', { mine: true, status: 'schváleno', date: '2027-01-04', ret: '2027-01-05' }),
    v('d', { taken: true, status: 'schváleno', date: '2027-01-02', ret: '2027-01-01' })], DNES);
  assert.strictEqual([g.nabidky, g.schvalit, g.budouci, g.probehle].map(ids).join('|'), '|b|c|d');
});

test('dopad: žadatel předává svůj den, přebírající ho odslouží', () => {
  assert.strictEqual(ctx.vymenaDopad(v('x', { mine: true })).join('; '), 'Předáte Pá 8. 1. (směna B); Odsloužíte So 9. 1. (směna C)');
  assert.strictEqual(ctx.vymenaDopad(v('x', { taken: true, status: 'schváleno' })).join('; '), 'Nesloužíte So 9. 1. (směna C); Sloužíte Pá 8. 1. (směna B)');
  assert.strictEqual(ctx.vymenaDopad(v('x', { canDecide: true })).length, 0);
});

test('tlačítko: bez výměn nabízí žádost, text od uživatele je ošetřený', () => {
  assert.match(ctx.vymenyTlacitko([], DNES), /Požádat o výměnu/);
  assert.ok(!/class="pocet"/.test(ctx.vymenyTlacitko([v('m', { mine: true })], DNES)));
  assert.match(ctx.vymenyTlacitko([v('n', { canTake: true })], DNES), /class="pocet"[^>]*>1</);
  assert.ok(!ctx.vymenaPolozka(v('n', { canTake: true, note: '<img src=x>' })).includes('<img'));
});

test('tisk žádosti: jen u převzaté a schválené výměny, nad tlačítkem pro zrušení', () => {
  const h = ctx.vymenaPolozka(v('m', { mine: true, status: 'převzato', takerName: 'Malý Petr', canCancel: true }));
  assert.ok(h.indexOf('data-stisk="m"') > 0 && h.indexOf('data-stisk="m"') < h.indexOf('data-scancel2="m"'));
  assert.ok(ctx.vymenaPolozka(v('s', { taken: true, status: 'schváleno', takerName: 'Malý Petr' })).includes('data-stisk'));
  assert.ok(!ctx.vymenaPolozka(v('c', { mine: true, canCancel: true })).includes('data-stisk'));
});
