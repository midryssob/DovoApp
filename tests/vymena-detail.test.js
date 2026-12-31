/* Panel s podrobnostmi žádosti o výměnu: všechny údaje čitelně, bez opakování pozice v poznámce. */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');

const ctx = { window: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
vm.createContext(ctx);
['app-zaklad.js', 'app-moje.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '../web', f), 'utf8'), ctx));
const udaje = (s) => Object.fromEntries(ctx.vymenaUdaje(s));
const zaklad = { id: 'R1', date: '2027-01-03', status: 'čeká', from: 'Chrudim A', to: 'Chrudim kdokoli', byName: 'Novák Jan, Bc.', need: 'Strojník + lezec', note: 'Hledám: strojník + lezec. Vrátím v únoru.', takerName: '' };

test('čekající žádost: den, směna, pozice, poznámka', () => {
  const u = udaje(zaklad);
  assert.strictEqual(u['Den služby'], 'neděle 3. 1. 2027');
  assert.strictEqual(u['Žádá'], 'Novák Jan');
  assert.strictEqual(u['Požaduje výměnu směny'], 'Chrudim A');
  assert.strictEqual(u['Požadovaná směna'], 'Chrudim – kterákoli volná směna (B nebo C)');
  assert.strictEqual(u['Požadovaná pozice'], 'Strojník + lezec');
  assert.strictEqual(u['Poznámka'], 'Vrátím v únoru.');
});

test('převzatá žádost: kdo převzal, že stačí jeden editor, a dřívější souhlas; bez pozice zůstává poznámka celá', () => {
  const u = udaje({ ...zaklad, status: 'převzato', to: 'Chrudim B', need: '', note: 'Text', takerName: 'Malý Petr', okFrom: true, okTo: false });
  assert.strictEqual(u['Přebírající směna'], 'Chrudim B');
  assert.strictEqual(u['Požadovaná pozice'], 'Kdokoli');
  assert.strictEqual(u['Převzal'], 'Malý Petr');
  assert.strictEqual(u['Schválení'], 'čeká – stačí editor směny Chrudim A nebo Chrudim B');
  assert.strictEqual(u['Dřívější souhlas směny'], 'Chrudim A');
  assert.strictEqual(u['Poznámka'], 'Text');
});

test('schválená žádost: která směna schválila, nic nečeká', () => {
  const u = udaje({ ...zaklad, status: 'schváleno', to: 'Chrudim B', takerName: 'Malý Petr', okFrom: false, okTo: true });
  assert.strictEqual(u['Schválila směna'], 'Chrudim B');
  assert.ok(!('Schválení' in u));
});

test('protislužba: kdy žadatel slouží na oplátku', () => {
  const u = udaje({ ...zaklad, to: 'Chrudim B', ret: '2027-01-04', retShift: 'B' });
  assert.strictEqual(u['Žadatel za to slouží'], 'pondělí 4. 1. 2027 na směně B');
});

test('výběr požadované směny: kdokoliv a dvě směny, do kterých uživatel nepatří', () => {
  const volby = (moje) => ctx.smenyVymeny(moje).map((x) => x.join('=')).join(',');
  assert.strictEqual(volby('A'), '*=Kdokoliv,B=Směna B,C=Směna C');
  assert.strictEqual(volby('B'), '*=Kdokoliv,A=Směna A,C=Směna C');
  assert.strictEqual(volby('C'), '*=Kdokoliv,A=Směna A,B=Směna B');
});
