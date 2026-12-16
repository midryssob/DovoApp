/* Přehled jiné stanice: velitelé (karta Velitel) a Správce smí číst, ostatní ne; zápis na cizí stanici velitel nemá. */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');

function svet() {
  const ctx = nactiServer(['Logic.gs', 'Api.gs']);
  const o = (id, st, sh, extra) => Object.assign({ id, name: id, station: st, shift: sh, rank: '', role: 'Příslušník', canWrite: false, email: id.toLowerCase() + '@x' }, extra || {});
  const data = {
    settings: { year: 2027, anchorShift: 'A', anchorDate: '2027-01-03', shiftHours: 24, dayHours: 8, leave: 20, stations: ['Chrudim', 'Seč'], minima: { Chrudim: { min: 1, vel: 0, str: 0, lez: 0 }, 'Seč': { min: 1, vel: 0, str: 0, lez: 0 } } },
    codes: [], holidays: [], records: [],
    persons: [o('CVEL', 'Chrudim', 'A', { role: 'Velitel družstva', canWrite: true, vel: true }), o('CPR', 'Chrudim', 'A', { canWrite: true }), o('SPR', 'Seč', 'A')]
  };
  const B = { auth: { check: (t) => String(t).toLowerCase(), hasPassword: () => true }, load: () => data, today: () => '2027-01-03', requests: () => [] };
  return (kdo, action, args) => ctx.Api.dispatch({ token: kdo + '@x', action, args }, B);
}

test('velitel vidí Směnu, Měsíc i Přehled velitele jiné stanice, ale nezapisuje tam', () => {
  const call = svet();
  const me = call('CVEL', 'me', {});
  assert.ok(me.data.perms.otherStations);
  const d = call('CVEL', 'day', { station: 'Seč', date: '2027-01-03' });
  assert.ok(d.ok, d.error);
  assert.ok(d.data.rows.every((r) => !r.canEdit));
  assert.ok(call('CVEL', 'month', { station: 'Seč', ym: '2027-01' }).ok);
  assert.ok(call('CVEL', 'commander', { station: 'Seč' }).ok);
  assert.ok(/jen pro správce/.test(call('CVEL', 'commander', { station: 'Vše' }).error));
});

test('příslušník (i editor bez velitelské role) jinou stanici nevidí', () => {
  const call = svet();
  assert.ok(!call('CPR', 'me', {}).data.perms.otherStations);
  assert.ok(/jiné stanice/.test(call('CPR', 'day', { station: 'Seč', date: '2027-01-03' }).error));
});
