/* V2/V3: bilance jedním průchodem rokem musí dávat stejné výsledky jako původní výpočet od 1. 1. pro každé datum. */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');
const { Logic } = nactiServer(['Logic.gs']);

/* Původní algoritmus (do 6. 12. 2026) jako referenční výpočet; od 22. 12. 2026 propadá VZS až po dni propadnutí; od 2. 1. 2027 VVS nečerpá VZS ani FPD. */
function ledgerReference(m, p, upTo) {
  const L = Logic, y = m.s.year, start = m.yearStart(), end = m.yearEnd();
  let fpd = +p.fpd0 || 0, lots = [], expired = 0, dovUsed = 0; const hist = [];
  const stop = upTo < end ? upTo : end;
  if (L.ORDER.indexOf(p.shift) >= 0) for (let q = 0; q < 4; q++) {
    const qs = y + '-' + L.pad(q * 3 + 1) + '-01';
    if (qs <= stop) { const k = m.korekce(p.shift, q); if (k) { fpd += k; hist.push({ date: qs, text: 'Korekce ' + (q + 1) + '. čtvrtletí', fpd: k }); } }
  }
  for (let d = start; d <= stop; d = L.addDays(d, 1)) {
    lots = lots.filter((l) => { if (l.expires < d) { expired += l.left; hist.push({ date: l.expires, text: 'Propadlo VZS ze služby ' + L.czDate(l.date), vzs: -l.left }); return false; } return true; });
    if (m.serves(p, d)) { const c = m.vzsCredit(d); if (c) { lots.push({ date: d, hours: c, left: c, expires: L.addMonths(d, 3) }); hist.push({ date: d, text: 'Služba ' + (m.isHol(d) ? 've svátek' : 'před svátkem'), vzs: c }); } }
    m.recs(p.id, d).forEach((r) => {
      const code = m.codes[r.code]; if (!code) return;
      if (m.isExtra(r)) { fpd += +r.hours; hist.push({ date: d, text: code.desc + ' (mimo směnu)', fpd: +r.hours }); return; }
      if (code.dov) { dovUsed++; hist.push({ date: d, text: code.desc, dov: -1 }); }
      if (code.fpd) { fpd += code.fpd; hist.push({ date: d, text: code.desc, fpd: code.fpd }); }
      if (r.code === 'VVS') hist.push({ date: d, text: code.desc });
      if (r.code === 'VZS') {
        let need = m.s.shiftHours;
        lots.forEach((l) => { const t = Math.min(l.left, need); l.left -= t; need -= t; });
        lots = lots.filter((l) => l.left > 0);
        if (need) fpd -= need;
        hist.push({ date: d, text: code.desc, vzs: -(m.s.shiftHours - need), fpd: need ? -need : 0 });
      }
    });
  }
  const total = m.s.leave - (+p.dov0 || 0);
  return { fpd: Math.round(fpd * 2) / 2, vzs: lots.reduce((a, l) => a + l.left, 0), expired, lots: lots.map((l) => ({ date: l.date, left: l.left, expires: l.expires })), dovUsed, dovTotal: total, dovLeft: total - dovUsed, hist };
}

function data() {
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const codes = [
    { code: 'D 1', desc: 'Dovolená 1', dov: true, type: 'Dovolená' }, { code: 'D 2', desc: 'Dovolená 2', dov: true, type: 'Dovolená' },
    { code: 'VZS', desc: 'Volno za svátek', type: 'Svátek' }, { code: 'VVS', desc: 'Volno ve svátek', type: 'Svátek' },
    { code: 'FPD 16', desc: 'Výběr FPD', fpd: -16, type: 'Nepřítomnost' }, { code: 'PŘ', desc: 'Přesčas', type: 'Mimořádná přítomnost' },
    { code: 'NEM', desc: 'Nemoc', type: 'Nepřítomnost' }, { code: 'DOPL', desc: 'Doplnění', type: 'Doplnění' }
  ];
  const holidays = ['2027-01-01', '2027-03-26', '2027-03-29', '2027-05-01', '2027-05-08', '2027-07-05', '2027-07-06', '2027-09-28', '2027-10-28', '2027-11-17', '2027-12-24', '2027-12-25', '2027-12-26'].map((d) => ({ date: d, name: 'svátek' }));
  const persons = [], records = [];
  ['A', 'B', 'C', 'D'].forEach((sh, si) => { for (let i = 0; i < 4; i++) persons.push({ id: 'p' + si + i, name: 'X' + si + i, station: 'Chrudim', shift: sh === 'D' ? 'denní' : sh, fpd0: Math.round(rnd() * 20) - 10, dov0: i }); });
  persons.forEach((p) => {
    for (let k = 0; k < 40; k++) {
      const day = Logic.addDays('2027-01-01', Math.floor(rnd() * 365)), c = codes[Math.floor(rnd() * codes.length)];
      records.push({ id: 'r' + records.length, pid: p.id, date: day, code: c.code, hours: c.code === 'PŘ' ? Math.ceil(rnd() * 16) / 2 : 0, target: 'Chrudim', status: rnd() < 0.1 ? 'storno' : '' });
    }
  });
  return { settings: { year: 2027, anchorShift: 'B', anchorDate: '2027-01-01', shiftHours: 24, dayHours: 8, leave: 20 }, codes, holidays, persons, records };
}

test('bilance ke každému dni roku je shodná s původním výpočtem (16 osob)', () => {
  const D = data(), mNew = new Logic.Model(D), mRef = new Logic.Model(JSON.parse(JSON.stringify(D)));
  let n = 0;
  D.persons.forEach((p) => {
    for (let d = '2026-12-30'; d <= '2028-01-02'; d = Logic.addDays(d, 1)) {
      const a = JSON.stringify(mNew.ledger(p, d)), b = JSON.stringify(ledgerReference(mRef, mRef.persons[p.id], d));
      assert.strictEqual(a, b, p.id + ' ' + d); n++;
    }
  });
  assert.ok(n > 5000);
});

test('slotTaken s indexem: D 1 obsazené jen pro stejnou stanici a směnu dne', () => {
  const D = data();
  D.records.push({ id: 'x1', pid: 'p00', date: '2027-01-04', code: 'D 1', status: '' });
  const m = new Logic.Model(D), sh = m.shiftOn('2027-01-04');
  const same = D.persons.find((p) => p.shift === sh), other = D.persons.find((p) => p.shift !== sh && p.shift !== 'denní');
  const owner = D.persons.find((p) => p.id === 'p00');
  assert.strictEqual(m.slotTaken(same, '2027-01-04', 'D 1'), owner.shift === sh);
  assert.strictEqual(m.slotTaken(other, '2027-01-04', 'D 1'), owner.shift === sh && other.shift === sh);
});
