/* S5 Správa aplikace (Sprava.gs + akce sprava) a S6 chyby serveru (protokol, obecná hláška). */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');

function server(prostredi) {
  const ctx = nactiServer(['Auth.gs', 'Zadosti.gs', 'Data.gs', 'Setup.gs', 'Sprava.gs'], {
    AUDIT_ID: 'x', DOVOAPP_PROSTREDI: prostredi || 'VÝVOJ', DOVOAPP_VERZE: 't', MailApp: { getRemainingDailyQuota: () => 50 }
  });
  ctx.tabZapisZapnut_ = () => false;
  ctx.cacheClear_ = () => {};
  ctx.Utilities.computeDigest = (alg, s) => [...require('crypto').createHash('sha256').update(String(s)).digest()];
  ctx.Utilities.DigestAlgorithm = { SHA_256: 'sha' };
  const P = ctx.__stav.props;
  P.SPRAVCI = 'a@x.cz';
  return { ctx, P, S: (op, a, kdo, tok) => ctx.sprava_(op, a || {}, kdo || 'a@x.cz', tok) };
}

test('správci: přidat, odebrat, sebe ani neplatný e-mail ne', () => {
  const { S, P } = server();
  S('spravce', { email: 'B@x.cz' });
  assert.strictEqual(P.SPRAVCI, 'a@x.cz,b@x.cz');
  assert.throws(() => S('spravce', { email: 'a@x.cz', odebrat: true }), /Sami sebe/);
  assert.throws(() => S('spravce', { email: 'nic' }), /platný e-mail/);
  S('spravce', { email: 'b@x.cz', odebrat: true });
  assert.strictEqual(P.SPRAVCI, 'a@x.cz');
});

test('e-maily navíc: kontrola tvaru, prázdné smaže', () => {
  const { S, P } = server();
  assert.throws(() => S('emailyNavic', { text: 'Novák:n@x.cz, spatne' }), /Chybně: spatne/);
  S('emailyNavic', { text: 'Novák:n@x.cz, Dvořák:d@x.cz' });
  assert.strictEqual(P.EMAILY_NAVIC, 'Novák:n@x.cz, Dvořák:d@x.cz');
  S('emailyNavic', { text: '' });
  assert.ok(!('EMAILY_NAVIC' in P));
});

test('pevný dnešek jen na VÝVOJ', () => {
  const a = server();
  a.S('dnesek', { den: '2027-03-15' });
  assert.strictEqual(a.P.DEMO_DNES, '2027-03-15');
  const b = server('PROVOZ');
  assert.throws(() => b.S('dnesek', { den: '2027-03-15' }), /jen na serveru VÝVOJ/);
  b.S('dnesek', { den: '' });
});

test('odhlásit všechny kromě vlastního zařízení; smazat heslo', () => {
  const { ctx, S, P } = server();
  P['tok_' + ctx.authHash_('muj')] = JSON.stringify({ e: 'a@x.cz' });
  P['tok_' + ctx.authHash_('cizi')] = JSON.stringify({ e: 'c@x.cz' });
  P['pwd_' + ctx.authHash_('c@x.cz')] = '{}';
  ctx.vlastnostiMemo_ = null; // nové volání serveru
  assert.strictEqual(S('odhlasitVsechny', {}, 'a@x.cz', 'muj').odhlaseno, 1);
  assert.ok(('tok_' + ctx.authHash_('muj')) in P);
  assert.strictEqual(S('smazatHeslo', { email: 'C@x.cz' }).mel, true);
  assert.ok(!(('pwd_' + ctx.authHash_('c@x.cz')) in P));
});

test('stav a smazání zkušebních záznamů; smazat vše jen s potvrzením', () => {
  const { S, P } = server();
  P.zap_Z1 = JSON.stringify({ note: 'TEST' });
  P.zap_Z2 = JSON.stringify({ note: '' });
  const st = S('stav');
  assert.strictEqual(st.zkusebniZapisy + '|' + st.kvotaEmailu + '|' + st.spravci.join(), '2|50|a@x.cz');
  assert.strictEqual(S('smazatZaznamy', { rozsah: 'test' }).smazano, 1);
  assert.throws(() => S('smazatZaznamy', { rozsah: 'vse' }), /SMAZAT VŠE/);
  assert.strictEqual(S('smazatZaznamy', { rozsah: 'vse', potvrzeni: 'SMAZAT VŠE' }).smazano, 1);
});

function api(chyba) {
  const ctx = nactiServer(['Logic.gs', 'Api.gs']);
  const zaznam = [];
  ctx.console = { warn: (m) => zaznam.push(['warn', m]), error: (m) => zaznam.push(['error', m]), info() {}, log() {} };
  const data = { settings: { year: 2027, anchorShift: 'A', anchorDate: '2027-01-03', stations: ['Chrudim'], minima: {} }, codes: [], holidays: [],
    persons: [{ id: 'S', name: 'S', station: 'Chrudim', shift: 'A', role: 'Správce', email: 's@x' }, { id: 'P', name: 'P', station: 'Chrudim', shift: 'A', role: 'Příslušník', email: 'p@x' }], records: [] };
  const B = { auth: { check: (t) => t }, load: () => data, today: () => '2026-12-10', requests: () => [],
    sprava: (op, a, kdo, tok) => { if (chyba) throw chyba; return { op, kdo, tok }; } };
  return { zaznam, call: (kdo, action, args) => ctx.Api.dispatch({ token: kdo, action, args }, B) };
}

test('akce sprava: jen správce, předá e-mail a token', () => {
  const { call } = api();
  assert.ok(/jen pro správce/.test(call('p@x', 'sprava', { op: 'stav' }).error));
  const r = call('s@x', 'sprava', { op: 'stav' });
  assert.strictEqual(r.data.op + '|' + r.data.kdo + '|' + r.data.tok, 'stav|s@x|s@x');
});

test('S6: chyba kódu → protokol s akcí a uživatelem, uživateli obecná hláška s kódem', () => {
  const { call, zaznam } = api(new TypeError("Cannot read properties of undefined (reading 'x')"));
  const r = call('s@x', 'sprava', { op: 'stav' });
  assert.strictEqual(r.code, 'SERVER');
  const kod = /kód ([A-Z0-9]+)/.exec(r.error)[1];
  assert.ok(!/Cannot read/.test(r.error));
  const z = JSON.parse(zaznam.find((x) => x[0] === 'error')[1]);
  assert.strictEqual(z.chyba + '|' + z.akce + '|' + z.uzivatel + '|' + z.typ, kod + '|sprava|s@x|TypeError');
});

test('S6: služba Google a zámek → obecná hláška; hláška z pravidel projde beze změny', () => {
  assert.strictEqual(api(new Error('Exception: Service Spreadsheets timed out')).call('s@x', 'sprava', {}).code, 'SERVER');
  assert.strictEqual(api(new Error('Lock timeout: another process was holding the lock for too long.')).call('s@x', 'sprava', {}).code, 'BUSY');
  const u = api(new Error('Tento e-mail už je správce.'));
  const r = u.call('s@x', 'sprava', {});
  assert.strictEqual(r.error, 'Tento e-mail už je správce.');
  assert.strictEqual(u.zaznam[0][0], 'warn');
});

test('dotaz na osobu: role, oprávnění a karta Velitel podle serveru', () => {
  const { ctx, S } = server();
  ctx.Server.load = () => ({ persons: [
    { name: 'Hodek Milan', station: 'Chrudim', shift: 'A', emails: ['h@x.cz'], role: 'Velitel družstva', opr: 'Editor', canWrite: true, vel: true },
    { name: 'Tesař Jan', station: 'Chrudim', shift: 'A', emails: ['t@x.cz'], role: 'Příslušník', opr: 'Čtenář', canWrite: false }
  ] });
  const r = S('osoba', { hledat: 'hodek' });
  assert.strictEqual(r.osoby.length, 1);
  assert.strictEqual(r.osoby[0].kartaVelitel, true);
  assert.strictEqual(S('osoba', { hledat: 't@x' }).osoby[0].kartaVelitel, false);
  assert.throws(() => S('osoba', { hledat: 'ab' }), /3 znaky/);
});
