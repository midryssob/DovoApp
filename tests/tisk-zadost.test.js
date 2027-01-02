/* Tisk žádosti o výměnu: správná jména a dny ve správných kolonkách, ruční kolonky prázdné, text ošetřený. */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');

const ctx = { window: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
vm.createContext(ctx);
['app-zaklad.js', 'app-tisk.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '../web', f), 'utf8'), ctx));
const s = { date: '2027-01-08', ret: '2027-01-09', byName: 'Novák Jan - L, Bc.', takerName: 'Malý Petr, DiS.' };
const html = (x) => ctx.zadostData(x).map(ctx.zadostHtml);
const kolonky = (x) => Array.from(html(x), (h) => Array.from(h.matchAll(/class="tz-k[^>]*>([^<]*)</g), (m) => m[1]));

test('horní žádost za žadatele, dolní za přebírajícího (jména i dny prohozené); OEČ, podpisy a jejich data prázdné', () => {
  assert.deepStrictEqual(kolonky(s), [
    ['Novák Jan', '', 'ÚO Chrudim', '8. 1. 2027', '9. 1. 2027', 'Malý Petr', '', '', '', ''],
    ['Malý Petr', '', 'ÚO Chrudim', '9. 1. 2027', '8. 1. 2027', 'Novák Jan', '', '', '', '']
  ]);
});
test('neznámá druhá služba zůstane prázdná v obou; text je ošetřený; dlouhé jméno se zmenší', () => {
  const [a, b] = kolonky({ ...s, ret: '' });
  assert.deepStrictEqual([a[3], a[4], b[3], b[4]], ['8. 1. 2027', '', '', '8. 1. 2027']);
  assert.ok(html({ ...s, byName: '<b>x' }).every((h) => h.includes('&lt;b&gt;x')));
  assert.match(html({ ...s, byName: 'Novotný-Procházka Bartoloměj' })[0], /font-size:6\.2pt">Novotný/);
});
