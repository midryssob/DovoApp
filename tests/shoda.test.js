/* Kontrola shody DovoTab × DovoApp (api/Shoda.gs – shodaSoubor_). */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');

const ctx = nactiServer(['Logic.gs', 'Tab.gs', 'Shoda.gs'], { TZ: 'Europe/Prague' });
const L = ctx.Logic;

function model(records) {
  return new L.Model({
    settings: { year: 2027, anchorShift: 'B', anchorDate: '2027-01-01', shiftHours: 16, dayHours: 7.5, leave: 14 },
    codes: [{ code: 'D 1', desc: 'Dovolená', type: 'Dovolená', dov: 1, abs: 1 }], holidays: [],
    persons: [{ id: 'Novák', name: 'Novák', station: 'Chrudim', shift: 'A', fpd0: 0, dov0: 0 }], records: records || []
  });
}
/** ZÁPIS: blok měsíce = 29 řádků, osoby od 3. řádku bloku (index r0+2), Doplnění na r0+2+15. */
function zapis(hodnotyLeden) {
  const z = [];
  for (let m = 0; m < 12; m++) {
    const r0 = m * 29;
    z[r0 + 2] = ['Novák', '', '', '', '', '', '', '', '', '', '', '', '', ...(m === 0 ? hodnotyLeden : [])];
    z[r0 + 2 + 15] = ['Doplnění 1'];
  }
  return z;
}

test('shoda: stejné hodnoty = bez rozdílu, odlišná dovolená se ohlásí', () => {
  const m = model(), l = m.ledger(m.persons['Novák'], '2027-01-31');
  const ok = ctx.shodaSoubor_('Chrudim|A', zapis([l.fpd, l.vzs, l.dovLeft]), m);
  assert.strictEqual(ok.rozdily.length, 0);
  assert.strictEqual(ok.osob, 12);
  const spatne = ctx.shodaSoubor_('Chrudim|A', zapis([String(l.fpd).replace('.', ','), l.vzs, l.dovLeft - 1]), m);
  assert.strictEqual(spatne.rozdily.length, 1);
  assert.strictEqual(spatne.rozdily[0].co, 'dovolená');
  assert.strictEqual(spatne.rozdily[0].smena, 'Chrudim A');
});

test('shoda: prázdné buňky a neznámá jména se přeskočí', () => {
  const m = model(), z = zapis(['', '', '']);
  z[2][0] = 'Někdo cizí';
  assert.strictEqual(ctx.shodaSoubor_('Chrudim|A', z, m).rozdily.length, 0);
});
