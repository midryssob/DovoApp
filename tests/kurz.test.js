/* Kurz od–do (21. 12. 2026): N × 7,5 − S × 16 po měsících, svátek ve všední den = 7,5 h VZS, sobota po pátečním konci = K bez hodin. */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');
const { Logic } = nactiServer(['Logic.gs']);

function model(records) {
  return new Logic.Model({
    settings: { year: 2027, anchorShift: 'B', anchorDate: '2027-01-01', shiftHours: 16, dayHours: 7.5, leave: 14 },
    codes: [{ code: 'K', desc: 'Kurz', type: 'Nepřítomnost', fpd: 0, dov: 0, abs: 1 }],
    holidays: [{ date: '2027-03-26', name: 'Velký pátek' }, { date: '2027-03-29', name: 'Velikonoční pondělí' }],
    persons: [{ id: 'P', name: 'Novák', station: 'Chrudim', shift: 'A' }], records: records || []
  });
}

test('kurz 22. 3. – 9. 4.: po měsících, svátky do VZS, sobota po pátku', () => {
  const m = model(), p = m.persons.P, k = m.kurzPlan(p, '2027-03-22', '2027-04-09');
  const sl = k.services;
  assert.deepStrictEqual(JSON.parse(JSON.stringify(k.months.map((o) => [o.m, o.N, o.S, o.h]))), [[3, 6, sl.filter((d) => d < '2027-04-01').length, 45 - 16 * sl.filter((d) => d < '2027-04-01').length], [4, 7, sl.filter((d) => d >= '2027-04-01').length, 52.5 - 16 * sl.filter((d) => d >= '2027-04-01').length]]);
  assert.deepStrictEqual([...k.vzs], ['2027-03-26', '2027-03-29']);
  assert.strictEqual(k.vzsHours, 15);
  assert.ok(sl.every((d) => m.shiftOn(d) === 'A'));
  assert.strictEqual(k.saturday, m.shiftOn('2027-04-10') === 'A' ? '2027-04-10' : '');
});

test('kurz: chybná data a rok', () => {
  const m = model(), p = m.persons.P;
  assert.throws(() => m.kurzPlan(p, '2027-03-10', '2027-03-01'), /před/);
  assert.throws(() => m.kurzPlan(p, '2028-01-05', '2028-01-09'), /mimo evidovaný rok/);
  assert.strictEqual(m.kurzPlan(p, '2026-12-28', '2027-01-08').cut, true);
});

test('ledger: Kurz FPD (i záporné) jde do FPD, Kurz VZS do VZS, K je neutrální', () => {
  const recs = [
    { id: '1', pid: 'P', date: '2027-03-22', code: 'Kurz FPD', hours: -3 },
    { id: '2', pid: 'P', date: '2027-03-26', code: 'Kurz VZS', hours: 7.5 },
    { id: '3', pid: 'P', date: '2027-03-23', code: 'K', hours: 0 }
  ];
  const bez = model(), s = model(recs), p0 = bez.persons.P, p = s.persons.P;
  const a = bez.ledger(p0, '2027-03-31'), b = s.ledger(p, '2027-03-31');
  assert.strictEqual(b.fpd - a.fpd, -3);
  assert.strictEqual(b.vzs - a.vzs, 7.5);
  assert.ok(b.lots.some((l) => l.date === '2027-03-26' && l.expires === '2027-06-26'));
  assert.strictEqual(s.ledger(p, '2027-06-30').expired - bez.ledger(p0, '2027-06-30').expired, 7.5); // propadá za 3 měsíce
});

test('K nejde zapsat ručně ani se nenabízí', () => {
  const m = model(), p = m.persons.P, u = { role: 'Správce' }, d = m.services ? null : '2027-01-03';
  const den = ['2027-01-02', '2027-01-03', '2027-01-04'].filter((x) => m.shiftOn(x) === 'A')[0];
  assert.match(m.validate(u, p, den, 'K', 0), /Kurz se zapisuje/);
  assert.ok(!m.allowedCodes(u, p, den).some((c) => c.code === 'K'));
  assert.ok(m.isCourseCode('Kurz FPD') && m.isCourseCode('K') && !m.isCourseCode('D 1'));
});

test('signál Správě stanic posílá i list KURZY', () => {
  const ctx = nactiServer(['Auth.gs', 'Zadosti.gs', 'Tab.gs', 'Data.gs'], { SPRAVCE_ID_DEFAULT: 'SPR', DOVOAPP_PROSTREDI: 'VÝVOJ', AUDIT_ID: '' });
  const volani = [];
  ctx.UrlFetchApp = { fetch: (url, o) => { volani.push(JSON.parse(o.payload)); return {}; } };
  ctx.__stav.props.TAB_SIGNAL_URL = 'https://x/exec'; ctx.__stav.props.TAB_SIGNAL_KLIC = 'k1';
  assert.strictEqual(ctx.tabSignalTab_('IDA', 'KURZY!A5'), true);
  assert.strictEqual(ctx.tabSignalTab_('IDA', 'FPD!A5'), false);
  assert.strictEqual(volani[0].bunka, 'KURZY!A5');
});

test('kurz: kolize se zápisy osoby ve dnech kurzu (služba, doplnění, FPD)', () => {
  const m0 = model(), sl = ['2027-03-22', '2027-03-23', '2027-03-24', '2027-03-25'].filter((d) => m0.shiftOn(d) === 'A')[0];
  const volny = ['2027-03-22', '2027-03-23', '2027-03-24', '2027-03-25'].filter((d) => m0.shiftOn(d) !== 'A')[0];
  const m = model([
    { id: '1', pid: 'P', date: sl, code: 'D 1', hours: 0 },
    { id: '2', pid: 'P', date: volny, code: 'DOPL', target: 'Seč', hours: 0 },
    { id: '3', pid: 'P', date: '2027-03-30', code: 'K', hours: 0 },
    { id: '4', pid: 'P', date: '2027-03-21', code: 'D 2', hours: 0 }
  ]);
  const k = m.kurzPlan(m.persons.P, '2027-03-22', '2027-03-26');
  assert.strictEqual(k.conflicts.map((x) => x.date + ' ' + x.code).sort().join(), [sl + ' D 1', volny + ' doplnění Seč'].sort().join());
  assert.strictEqual(model().kurzPlan(model().persons.P, '2027-03-22', '2027-03-26').conflicts.length, 0);
});


test('VZS: služba 31. 12. dá 1 h za 1. 1. příštího roku (shoda s tabulkami)', () => {
  const m = model();
  assert.strictEqual(m.vzsCredit('2027-12-31'), 1);
  assert.strictEqual(m.isHol('2028-01-01'), true);
  assert.strictEqual(m.vzsCredit('2027-12-30'), 0);
});

test('ozdravný pobyt: OP FPD do FPD, OP VZS do VZS, OP nejde ručně', () => {
  const m = new Logic.Model({
    settings: { year: 2027, anchorShift: 'B', anchorDate: '2027-01-01', shiftHours: 16, dayHours: 7.5, leave: 14 },
    codes: [{ code: 'OP', desc: 'Ozdravný pobyt', type: 'Nepřítomnost', fpd: 0, dov: 0, abs: 1 }],
    holidays: [{ date: '2027-03-26', name: 'Velký pátek' }],
    persons: [{ id: 'P', name: 'Novák', station: 'Chrudim', shift: 'A' }],
    records: [{ id: '1', pid: 'P', date: '2027-03-22', code: 'OP FPD', hours: -8.5 }, { id: '2', pid: 'P', date: '2027-03-26', code: 'OP VZS', hours: 7.5 }]
  });
  const p = m.persons.P, l = m.ledger(p, '2027-03-31');
  assert.ok(l.lots.some((x) => x.date === '2027-03-26' && x.left === 7.5));
  assert.ok(m.isCourseCode('OP') && m.isCourseCode('OP FPD') && m.isCourseCode('OP VZS'));
  const den = ['2027-01-02', '2027-01-03', '2027-01-04'].filter((x) => m.shiftOn(x) === 'A')[0];
  assert.match(m.validate({ role: 'Správce' }, p, den, 'OP', 0), /Ozdravný pobyt se zapisuje/);
  assert.ok(!m.allowedCodes({ role: 'Správce' }, p, den).some((c) => c.code === 'OP'));
});

test('ozdravný pobyt: svátek ve všední den jde do FPD, VZS nevzniká, o víkendu nic (2. 1. 2027)', () => {
  const m = new Logic.Model({
    settings: { year: 2027, anchorShift: 'B', anchorDate: '2027-01-01', shiftHours: 16, dayHours: 7.5, leave: 14 }, codes: [],
    holidays: [{ date: '2027-09-28', name: 'Den české státnosti' }, { date: '2027-05-01', name: 'Svátek práce' }, { date: '2027-05-08', name: 'Den vítězství' }],
    persons: [{ id: 'P', name: 'Novák', station: 'Chrudim', shift: 'A' }], records: []
  }), p = m.persons.P;
  const souhrn = (k) => JSON.parse(JSON.stringify(k.months.map((o) => [o.m, o.N, o.S, o.h])));
  const op = m.kurzPlan(p, '2027-09-20', '2027-10-03', 'Ozdravný pobyt');
  assert.deepStrictEqual(souhrn(op), [[9, 9, 4, 3.5], [10, 1, 1, -8.5]]);
  assert.strictEqual(op.vzs.length, 0);
  assert.strictEqual(op.vzsHours, 0);
  const kurz = m.kurzPlan(p, '2027-09-20', '2027-10-03', 'Kurz');
  assert.deepStrictEqual(souhrn(kurz), [[9, 8, 4, -4], [10, 1, 1, -8.5]]);
  assert.strictEqual(kurz.vzsHours, 7.5);
  const vik = m.kurzPlan(p, '2027-04-26', '2027-05-09', 'Ozdravný pobyt'); // 1. 5. a 8. 5. jsou soboty
  assert.strictEqual(vik.months.reduce((s, o) => s + o.N, 0), 10);
  assert.strictEqual(vik.vzs.length, 0);
});

test('Sport (soustředění) od–do: stejná pravidla jako kurz; jednotlivý Sport zůstává (2. 1. 2027)', () => {
  const data = (records) => ({
    settings: { year: 2027, anchorShift: 'B', anchorDate: '2027-01-01', shiftHours: 16, dayHours: 7.5, leave: 14 },
    codes: [{ code: 'Sport', desc: 'Soustředění', type: 'Mimořádná přítomnost', fpd: 0, dov: 0, abs: 1 }],
    holidays: [{ date: '2027-03-26', name: 'Velký pátek' }],
    persons: [{ id: 'P', name: 'Novák', station: 'Chrudim', shift: 'A' }], records
  });
  const m = new Logic.Model(data([])), p = m.persons.P;
  const js = (x) => JSON.stringify(x);
  assert.strictEqual(js(m.kurzPlan(p, '2027-03-22', '2027-04-09', 'Sport')), js(m.kurzPlan(p, '2027-03-22', '2027-04-09', 'Kurz')));
  assert.strictEqual(Logic.kurzDruh('Sport'), 'Sport');
  assert.strictEqual(Logic.kurzDruh(''), 'Kurz');
  assert.strictEqual(Logic.kurzDruh('toString'), 'Kurz');
  const s = new Logic.Model(data([
    { id: '1', pid: 'P', date: '2027-03-22', code: 'Sport FPD', hours: -8.5 },
    { id: '2', pid: 'P', date: '2027-03-26', code: 'Sport VZS', hours: 7.5 },
    { id: '3', pid: 'P', date: '2027-03-23', code: 'Sport', hours: 0 }
  ])).ledger(p, '2027-03-31'), bez = m.ledger(p, '2027-03-31');
  assert.strictEqual(s.fpd - bez.fpd, -8.5);
  assert.strictEqual(s.vzs - bez.vzs, 7.5);
  // ručně přepsaný kód na kartě FPD se zápornými hodinami se počítá jako v tabulkách a není to kód ve službě
  const z = new Logic.Model(data([{ id: '1', pid: 'P', date: '2027-02-21', code: 'Sport', hours: -1 }]));
  assert.strictEqual(z.ledger(p, '2027-12-31').fpd - m.ledger(p, '2027-12-31').fpd, -1);
  assert.strictEqual(z.shiftCode('P', '2027-02-21'), null);
  const den = ['2027-01-02', '2027-01-03', '2027-01-04'].filter((x) => m.shiftOn(x) === 'A')[0];
  assert.strictEqual(m.validate({ role: 'Správce' }, p, den, 'Sport', 0), '');
  assert.ok(!m.isCourseCode('Sport') && m.isCourseCode('Sport FPD') && m.isCourseCode('Sport VZS'));
  // ruční Sport ve dnech soustředění je střet, stejně jako ve Správě stanic
  const k = new Logic.Model(data([{ id: '1', pid: 'P', date: '2027-03-23', code: 'Sport', hours: 0 }])).kurzPlan(p, '2027-03-22', '2027-03-25', 'Sport');
  assert.strictEqual(k.conflicts.length, 1);
});
