/* Tisk měsíce: žádný zápis ani osoba se neztratí, prázdný rozpis je bez zápisů, zástupci se neoznačují. */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');

const ctx = { window: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
vm.createContext(ctx);
['app-zaklad.js', 'app-tisk.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '../web', f), 'utf8'), ctx));
const den = (date, shift, x) => ({ date, shift, holiday: '', status: 'OK', osob: 3, min: 2, absent: [], dopl: [], ...x });
const mesic = { ym: '2027-01', station: 'Chrudim', days: [
  den('2027-01-01', 'B', { holiday: 'Nový rok', absent: [{ name: 'Novák Jan - L', code: 'VVS' }], dopl: ['Malý Petr'] }),
  den('2027-01-02', 'C', { absent: [{ name: 'Cizí Karel', code: 'NV' }] }),
  den('2027-01-04', 'B', { absent: [{ name: 'Nový <b>', code: 'D 1' }], status: 'POD MINIMEM', osob: 1 }),
  den('2027-01-29', 'B')
] };
const q = (x) => ({ vel: false, zv: false, str: false, zs: false, lez: false, ...x });
const dayR = { rows: [{ person: { name: 'Novák Jan - L', q: q({ str: true, lez: true }) } }, { person: { name: 'Zástupce Ivo', q: q({ zv: true, zs: true }) } }] };
const t = ctx.tiskData(mesic, dayR, 'B');

test('jen dny vybrané směny; osoba se zápisem mimo seznam členů se doplní', () => {
  assert.deepStrictEqual(Array.from(t.dny, (d) => d.date), ['2027-01-01', '2027-01-04', '2027-01-29']);
  assert.deepStrictEqual(Array.from(t.osoby, (o) => o.name), ['Novák Jan - L', 'Zástupce Ivo', 'Nový <b>']);
});
test('vyplněný rozpis: kódy, doplnění, počty, svátek, prázdniny, stav; text je ošetřený', () => {
  const h = ctx.tiskHtml(t, false, '30. 12. 2026 16:00');
  for (const s of ['VVS', 'D 1', 'Malý P.', 'svátek', 'prázdniny', 'Doplnění 5', '(min. 2)', '1 !', 'Stav k 30. 12. 2026 16:00', 'LEDEN 2027 – Chrudim, směna B', 'Nový &lt;b&gt;', '<span>Novák Jan</span>']) assert.ok(h.includes(s), s);
  assert.ok(!h.includes('Cizí Karel') && !h.includes('>NV<'));
  assert.match(h, /<th class=""><div><span>Zástupce Ivo<\/span><\/div>/);
});
test('prázdný rozpis: jména a dny, žádné zápisy', () => {
  const h = ctx.tiskHtml(t, true, 'x');
  assert.ok(h.includes('Novák Jan') && h.includes('Plánování směn'));
  for (const s of ['VVS', 'D 1', 'Malý P.', 'Doplnění', 'Stav k']) assert.ok(!h.includes(s), s);
  assert.strictEqual((h.match(/<tr class="tk-os"/g) || []).length, 4);
});
