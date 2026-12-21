/* Přepnutí VÝVOJ → PROVOZ: plán přenosu hesel, zmrazení zápisů, vypnutí časovače (api/Prepnuti.gs). */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');

const nacti = (prostredi) => nactiServer(['Auth.gs', 'Prepnuti.gs'], { DOVOAPP_PROSTREDI: prostredi, TZ: 'Europe/Prague', cacheClear_() {} });

test('výběr k přenosu: SALT, pwd_*, SPRAVCI, EMAILY_NAVIC – bez tok_ a ostatních', () => {
  const ctx = nacti('VÝVOJ');
  const v = ctx.prenosVyber_({ SALT: 's', pwd_a: '1', pwd_b: '2', tok_x: 't', SIGNAL_KLIC: 'k', zap_1: 'z', SPRAVCI: 'a@x', EMAILY_NAVIC: 'N:n@x' });
  assert.strictEqual(Object.keys(v).sort().join(), 'EMAILY_NAVIC,SALT,SPRAVCI,pwd_a,pwd_b');
});

test('plán: převezme SALT a hesla, smaže tokeny a otisky se starým SALT, sloučí seznamy', () => {
  const ctx = nacti('PROVOZ');
  const p = ctx.prenosPlan_(
    { SALT: 'S1', pwd_a: 'A', pwd_b: 'B', SPRAVCI: 'x@s, y@s', EMAILY_NAVIC: '' },
    { SALT: 'S0', pwd_stary: 'O', tok_1: 't', SIGNAL_KLIC: 'k', SPRAVCI: 'x@s,z@s', zap_9: 'z' });
  assert.strictEqual(p.pwd, 2);
  assert.strictEqual(p.zapis.SALT, 'S1');
  assert.strictEqual(p.zapis.SPRAVCI, 'x@s,z@s,y@s');
  assert.ok(!('EMAILY_NAVIC' in p.zapis));
  assert.ok(!('SIGNAL_KLIC' in p.zapis) && !('zap_9' in p.zapis));
  assert.strictEqual(p.smaz.sort().join(), 'pwd_stary,tok_1');
  assert.strictEqual(p.jinySalt, true);
});

test('plán: shodný SALT nechá ostatní hesla PROVOZU', () => {
  const ctx = nacti('PROVOZ');
  const p = ctx.prenosPlan_({ SALT: 'S', pwd_a: 'A' }, { SALT: 'S', pwd_b: 'B' });
  assert.strictEqual(p.smaz.length, 0);
});

test('plán bez SALT se odmítne', () => {
  const ctx = nacti('PROVOZ');
  assert.throws(() => ctx.prenosPlan_({ pwd_a: 'A' }, {}), /SALT/);
});

test('funkce hlídají prostředí', () => {
  assert.throws(() => nacti('PROVOZ').prenosHeselExport(), /jen na serveru VÝVOJ/);
  assert.throws(() => nacti('VÝVOJ').prenosVlastnostiOstre(), /jen na serveru PROVOZ/);
  assert.throws(() => nacti('PROVOZ').casovacVypnout(), /jen na serveru VÝVOJ/);
});

test('zmrazení a časovač se řídí vlastnostmi', () => {
  const ctx = nacti('VÝVOJ');
  assert.strictEqual(ctx.zmrazeniAktivni_(), false);
  ctx.zmrazeniZapnout();
  assert.strictEqual(ctx.zmrazeniAktivni_(), true);
  ctx.zmrazeniVypnout();
  assert.strictEqual(ctx.zmrazeniAktivni_(), false);
  ctx.casovacVypnout();
  assert.strictEqual(ctx.casovacVypnut_(), true);
});

test('při zmrazení API odmítne zápis a čtení pustí', () => {
  const ctx = nactiServer(['Logic.gs', 'Api.gs', 'Prepnuti.gs'], { DOVOAPP_PROSTREDI: 'VÝVOJ' });
  const data = {
    settings: { year: 2027, anchorShift: 'A', anchorDate: '2027-01-03', shiftHours: 24, dayHours: 8, leave: 20, stations: ['Chrudim'], minima: {} },
    codes: [], holidays: [], records: [],
    persons: [{ id: 'v', name: 'v', station: 'Chrudim', shift: 'A', rank: 'stržm.', role: 'Velitel čety', canWrite: true, email: 'v@x' }]
  };
  let zmrazeno = true, zapsano = 0;
  const B = { auth: { check: () => 'v@x', hasPassword: () => true }, load: () => data, today: () => '2027-01-03', requests: () => [],
    frozen: () => zmrazeno, transact: () => { zapsano++; return null; } };
  const call = (action, args) => ctx.Api.dispatch({ token: 't', action, args }, B);
  const w = call('write', { pid: 'v', date: '2027-01-03', code: 'D' });
  assert.strictEqual(w.ok, false); assert.strictEqual(w.code, 'FROZEN'); assert.strictEqual(zapsano, 0);
  assert.strictEqual(call('storno', { id: 'x' }).code, 'FROZEN');
  assert.ok(call('day', { date: '2027-01-03' }).ok);
  zmrazeno = false;
  assert.notStrictEqual(call('write', { pid: 'v', date: '2027-01-03', code: 'D' }).code, 'FROZEN');
});
