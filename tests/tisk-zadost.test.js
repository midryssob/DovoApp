/* Tisk žádosti o výměnu: správná jména a dny ve správných kolonkách, ruční kolonky prázdné, text ošetřený. */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');

const ctx = { window: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
vm.createContext(ctx);
['app-zaklad.js', 'app-tisk.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '../web', f), 'utf8'), ctx));
const s = { date: '2027-01-08', ret: '2027-01-09', byName: 'Novák Jan - L, Bc.', takerName: 'Malý Petr, DiS.' };
const kolonky = (x) => Array.from(ctx.zadostHtml(ctx.zadostData(x)).matchAll(/class="tz-k[^>]*>([^<]*)</g), (m) => m[1]);

test('kolonky v pořadí formuláře; OEČ, podpisy a jejich data prázdné', () => {
  assert.deepStrictEqual(kolonky(s), ['Novák Jan', '', 'ÚO Chrudim', '8. 1. 2027', '9. 1. 2027', 'Malý Petr', '', '', '', '']);
});
test('neznámá druhá služba zůstane prázdná; text je ošetřený; dlouhé jméno se zmenší', () => {
  assert.strictEqual(kolonky({ ...s, ret: '' })[4], '');
  assert.ok(ctx.zadostHtml(ctx.zadostData({ ...s, byName: '<b>x' })).includes('&lt;b&gt;x'));
  assert.match(ctx.zadostHtml(ctx.zadostData({ ...s, byName: 'Novotný-Procházka Bartoloměj' })), /font-size:6\.2pt">Novotný/);
});
