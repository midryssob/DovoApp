/* Úklid přihlášení ve vlastnostech skriptu (api/Auth.gs – uklidTokenuPlan_, vlastnostiVelikost_). */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');

const ctx = nactiServer(['Auth.gs'], { TZ: 'Europe/Prague' });
const H = 3600000, ted = Date.UTC(2026, 11, 21, 12);
const tok = (e, c, p) => JSON.stringify({ e, c, p: !!p });

test('smaže nedokončené ověření starší 48 h, ponechá čerstvé a běžná zařízení', () => {
  const all = { tok_a: tok('a@x.cz', ted - 49 * H, true), tok_b: tok('a@x.cz', ted - 2 * H, true), tok_c: tok('a@x.cz', ted - 900 * H, false), SALT: 's' };
  const p = ctx.uklidTokenuPlan_(all, { 'a@x.cz': true }, ted);
  assert.strictEqual(p.smaz.join(), 'tok_a');
  assert.strictEqual(p.zbyva, 2);
});

test('smaže tokeny osob, které nejsou v APLIKACE, a nečitelné tokeny', () => {
  const all = { tok_a: tok('A@x.cz', ted, false), tok_b: tok('pryc@x.cz', ted, false), tok_c: '{', pwd_x: 'h' };
  const p = ctx.uklidTokenuPlan_(all, { 'a@x.cz': true }, ted);
  assert.strictEqual(p.smaz.sort().join(), 'tok_b,tok_c');
});

test('bez spolehlivého seznamu osob (null) nikoho kvůli osobě neodhlásí', () => {
  const all = { tok_b: tok('pryc@x.cz', ted, false) };
  assert.strictEqual(ctx.uklidTokenuPlan_(all, null, ted).smaz.length, 0);
});

test('velikost vlastností počítá bajty UTF-8', () => {
  assert.strictEqual(ctx.vlastnostiVelikost_({ ab: 'č' }), 4);
});
