/* Hodiny mimo směnu (27. 12. 2026): seznam ke zrušení (akce extras) a kontrola řádku karty FPD při stornu. */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');

const OSOBY = [
  { id: 'Novák', name: 'Novák', station: 'Chrudim', shift: 'C' },
  { id: 'Malý', name: 'Malý', station: 'Chrudim', shift: 'C' },
  { id: 'Jiný', name: 'Jiný', station: 'Chrudim', shift: 'A' }
];
const ZAZNAMY = [
  { id: '1', pid: 'Novák', date: '2027-01-03', code: 'IMZ', hours: 8, note: 'x' },
  { id: '2', pid: 'Malý', date: '2027-02-04', code: 'IMZ', hours: 4 },
  { id: '3', pid: 'Jiný', date: '2027-01-02', code: 'IMZ', hours: 5 },
  { id: '4', pid: 'Novák', date: '2027-02-08', code: 'Kurz FPD', hours: 16.5 },
  { id: '5', pid: 'Novák', date: '2027-01-05', code: 'D 1', hours: 0 },
  { id: '6', pid: 'Novák', date: '2027-01-06', code: 'IMZ', hours: 2, status: 'storno' }
];
function volej(uzivatel, args) {
  const ctx = nactiServer(['Logic.gs', 'Api.gs']);
  const u = Object.assign({ id: 'U', name: 'U', email: 'u@x.cz', station: 'Chrudim', shift: 'C', role: 'Velitel družstva', canWrite: true }, uzivatel);
  const data = {
    settings: { year: 2027, anchorShift: 'B', anchorDate: '2027-01-01', shiftHours: 16, dayHours: 7.5, leave: 14, stations: ['Chrudim'] },
    codes: [{ code: 'IMZ', desc: 'IMZ', type: ctx.Logic.EXTRA_TYPE, fpd: 0, dov: 0, abs: 0 }, { code: 'D 1', desc: 'Dovolená 1', type: 'Nepřítomnost', fpd: 0, dov: 1, abs: 1 }],
    holidays: [], persons: OSOBY.concat([u]), records: ZAZNAMY
  };
  const backend = { auth: { check: () => u.email }, load: () => data, today: () => '2027-01-01', transact: () => { throw new Error('jen čtení'); } };
  return JSON.parse(JSON.stringify((ctx.dispatchApi || ctx.Api.dispatch)({ action: 'extras', token: 't', args: args || {} }, backend)));
}

test('extras: jen hodiny mimo směnu vlastní směny, bez kurzů a stornovaných, nejnovější první', () => {
  const r = volej();
  assert.ok(r.ok, r.error);
  assert.deepStrictEqual(r.data.list.map((x) => x.id), ['2', '1']);
  assert.strictEqual(r.data.list[1].hours, 8);
});

test('extras: Čtenář a editor jiné směny nedostanou nic ke zrušení', () => {
  assert.deepStrictEqual(volej({ canWrite: false }).data.list, []);
  assert.deepStrictEqual(volej({}, { station: 'Chrudim', shift: 'A' }).data.list, []);
  assert.deepStrictEqual(volej({ role: 'Správce' }, { station: 'Chrudim', shift: 'A' }).data.list.map((x) => x.id), ['3']);
});

test('storno řádku FPD: jiný kód nebo hodiny = odmítne a nic nesmaže', () => {
  const ctx = nactiServer(['Tab.gs']);
  let radek, smazano = 0;
  ctx.tabSoubory_ = () => ({ 'Chrudim|C': 'x' });
  ctx.tabAudit_ = () => {};
  ctx.SpreadsheetApp.openById = () => ({ getName: () => 'S', getSheetByName: () => ({ getRange: () => ({ getValues: () => [radek], clearContent: () => { smazano++; } }) }) });
  const rec = { id: 'T~Chrudim|C~F~2', src: 'tab', pid: 'Novák', code: 'IMZ', hours: 8, date: '2027-01-03' };
  radek = [new Date(), 'Novák', 'IMZ', 4, ''];
  assert.throws(() => ctx.tabStorno_(rec, 'u'), /mezitím změnil/);
  radek = [new Date(), 'Novák', 'Cvičení', 8, ''];
  assert.throws(() => ctx.tabStorno_(rec, 'u'), /mezitím změnil/);
  assert.strictEqual(smazano, 0);
  radek = [new Date(), 'Novák', 'IMZ', 8, 'x'];
  ctx.tabStorno_(rec, 'u');
  assert.strictEqual(smazano, 1);
});
