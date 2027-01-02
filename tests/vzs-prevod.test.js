/* Převod VZS z minulého roku (list VZS PŘEVOD) a čerpání v den propadnutí (22. 12. 2026). */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');
const { Logic } = nactiServer(['Logic.gs']);
const plain = (x) => JSON.parse(JSON.stringify(x));

function model(shift, prev, zapisy) {
  return new Logic.Model({
    settings: { year: 2027, anchorShift: 'B', anchorDate: '2027-01-01', shiftHours: 16, dayHours: 7.5, leave: 14 },
    codes: ['VZS', 'VVS'].map((c) => ({ code: c, desc: c, type: 'Svátek', fpd: 0, dov: 0, abs: 1 })),
    holidays: ['2027-01-01', '2027-03-26', '2027-03-29'].map((d) => ({ date: d, name: 'svátek' })),
    persons: [{ id: 'P', name: 'P', station: 'Seč', shift, vzsPrev: prev }],
    records: (zapisy || []).map((z, i) => ({ id: 'r' + i, pid: 'P', date: z[0], code: z[1], hours: 0 }))
  });
}
const stav = (m, d) => m.ledger(m.persons.P, d);

test('převedené položky jsou v zůstatku od 1. 1. a propadají každá svým datem', () => {
  const m = model('C', [{ date: '2026-12-24', hours: 16 }, { date: '2026-10-28', hours: 15 }]);
  assert.strictEqual(stav(m, '2027-01-02').vzs, 31);
  assert.deepStrictEqual(plain(stav(m, '2027-01-02').lots.map((l) => [l.date, l.left, l.expires])), [['2026-10-28', 15, '2027-01-28'], ['2026-12-24', 16, '2027-03-24']]);
  assert.strictEqual(stav(m, '2027-01-28').vzs, 31); // v den propadnutí ještě platí
  assert.strictEqual(stav(m, '2027-01-29').vzs, 16);
  assert.strictEqual(stav(m, '2027-01-29').expired, 15);
  assert.strictEqual(stav(m, '2027-03-24').vzs, 16);
  assert.strictEqual(stav(m, '2027-03-24').expired, 15);
});

test('čerpání bere nejdřív převedené hodiny, chybějící jdou z FPD', () => {
  const prev = [{ date: '2026-10-28', hours: 15 }, { date: '2026-12-24', hours: 16 }];
  const m = model('C', prev, [['2027-01-05', 'VZS']]), bez = model('C', prev);
  assert.deepStrictEqual(plain(stav(m, '2027-01-05').lots.map((l) => [l.date, l.left])), [['2026-12-24', 15]]);
  assert.strictEqual(stav(m, '2027-01-05').fpd, stav(bez, '2027-01-05').fpd);
  const malo = model('C', [{ date: '2026-12-24', hours: 10 }], [['2027-01-05', 'VZS']]);
  assert.strictEqual(stav(malo, '2027-01-05').fpd - stav(bez, '2027-01-05').fpd, -6);
});

test('v den propadnutí jde čerpat: služba 26. 12. → VZS 26. 3.', () => {
  const prev = [{ date: '2026-12-26', hours: 15 }], m = model('B', prev, [['2027-03-26', 'VZS']]), bez = model('B', prev);
  assert.strictEqual(m.shiftOn('2027-03-26'), 'B');
  assert.strictEqual(stav(m, '2027-03-26').expired, 0);
  assert.ok(!stav(m, '2027-03-27').lots.some((l) => l.date === '2026-12-26'));
  assert.strictEqual(stav(m, '2027-03-27').expired, 0);
  assert.strictEqual(stav(m, '2027-03-27').fpd, stav(bez, '2027-03-27').fpd); // 15 h z převodu + 1 h z 1. 1.
  assert.strictEqual(stav(m, '2027-03-27').lots.find((l) => l.date === '2027-01-01').left, 14);
});

test('VVS: za svátek nevznikne VZS, dřívější VZS a FPD zůstanou (2. 1. 2027)', () => {
  const sloty = (m, d) => plain(stav(m, d).lots.map((l) => [l.date, l.left]));
  // bez jakýchkoli VZS: FPD se nemění (dřív −16 h)
  const nic = model('B', [], [['2027-01-01', 'VVS']]), bezNic = model('B', []);
  assert.strictEqual(stav(nic, '2027-01-02').fpd, stav(bezNic, '2027-01-02').fpd);
  assert.strictEqual(stav(nic, '2027-01-02').vzs, 0);
  assert.ok(stav(bezNic, '2027-01-02').vzs > 0);
  // s dřívějšími VZS: zůstanou celé, nepřibude jen svátek s VVS
  const ma = model('B', [{ date: '2026-12-26', hours: 15 }], [['2027-01-01', 'VVS']]);
  assert.deepStrictEqual(sloty(ma, '2027-01-02'), [['2026-12-26', 15]]);
});

test('VZS nelze zapsat na den svátku, VVS jen na svátek (2. 1. 2027)', () => {
  const m = model('B', []), p = m.persons.P, u = { id: 'S', name: 'S', role: 'admin', opr: 'Editor' };
  m.canEdit = () => true;
  const bezny = ['2027-01-04', '2027-01-07'].find((d) => m.shiftOn(d) === 'B' && !m.isHol(d));
  assert.match(m.validate(u, p, '2027-01-01', 'VZS', 0, null), /VVS/);
  assert.strictEqual(m.validate(u, p, '2027-01-01', 'VVS', 0, null), '');
  assert.strictEqual(m.validate(u, p, bezny, 'VZS', 0, null), '');
  assert.deepStrictEqual(plain(m.allowedCodes(u, p, '2027-01-01').map((c) => c.code)), ['VVS']);
  assert.deepStrictEqual(plain(m.allowedCodes(u, p, bezny).map((c) => c.code)), ['VZS']);
});

test('čtení listu VZS PŘEVOD', () => {
  const ctx = nactiServer(['Data.gs'], { SPRAVCE_ID_DEFAULT: 'x', TZ: 'Europe/Prague' });
  ctx.serialDate_ = (v) => new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const o = plain(ctx.vzsPrevod_([['Jméno', 46323, 46380, '', '', '', '', '', '', '', '', '', 'Šarže VZS…'], ['Vzorový ', 15, 0], ['Testovací', '', 7.5], ['Vzorový', 1, 1], []]));
  assert.deepStrictEqual(o, { 'Vzorový': [{ date: '2026-10-28', hours: 15 }], 'Testovací': [{ date: '2026-12-24', hours: 7.5 }] });
  assert.deepStrictEqual(plain(ctx.vzsPrevod_([['Jméno']])), {});
  assert.deepStrictEqual(plain(ctx.vzsPrevod_(undefined)), {});
});

test('kontrola shody: položka propadající poslední den měsíce není rozdíl', () => {
  const ctx = nactiServer(['Logic.gs', 'Shoda.gs'], { TAB_BLOK: 29, TAB_OSOB: 15 });
  const m = model('A', [{ date: '2026-12-31', hours: 1 }]), z = [];
  const l = stav(m, '2027-03-31');
  assert.ok(l.lots.some((x) => x.expires === '2027-03-31'));
  z[2 * 29 + 2] = ['P', ...Array(12).fill(''), l.fpd, l.vzs - 1, l.dovLeft];
  z[2 * 29 + 17] = ['Doplnění 1'];
  const o = ctx.shodaSoubor_('Seč|A', z, m);
  assert.strictEqual(o.osob, 1); assert.deepStrictEqual(plain(o.rozdily), []);
});
