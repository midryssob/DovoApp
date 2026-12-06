/* Základní pravidla výpočetní logiky (Logic.gs). */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');
const { Logic } = nactiServer(['Logic.gs']);

function model() {
  return new Logic.Model({ settings: { year: 2027, anchorShift: 'A', anchorDate: '2027-01-01' }, codes: [], holidays: [{ date: '2027-01-01', name: 'Nový rok' }], persons: [], records: [] });
}

test('práce s daty', () => {
  assert.strictEqual(Logic.addDays('2027-02-28', 1), '2027-03-01');
  assert.strictEqual(Logic.addDays('2028-02-28', 1), '2028-02-29');
  assert.strictEqual(Logic.diffDays('2027-01-01', '2027-12-31'), 364);
});

test('turnus A/B/C se opakuje po třech dnech i před kotvou', () => {
  const m = model();
  assert.strictEqual(['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'].map((d) => m.shiftOn(d)).join(''), 'ABCA');
  assert.strictEqual(m.shiftOn('2026-12-31'), 'C');
});

test('svátky a změna času', () => {
  const m = model();
  assert.ok(m.isHol('2027-01-01'));
  assert.strictEqual(m.hourAdj('2027-03-27'), -1); // sobota před jarní změnou času
  assert.strictEqual(m.hourAdj('2027-10-30'), 1);
});
