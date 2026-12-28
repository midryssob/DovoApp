/* Obnova hesla: rozpracovaný krok přežije nové načtení stránky (telefon aplikaci ukončí, když jde člověk do pošty pro kód). */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');

function stranka(ulozeno, ted) {
  const ctx = {
    store: { get: (k) => (k in ulozeno ? ulozeno[k] : null), set: (k, v) => { if (v == null) delete ulozeno[k]; else ulozeno[k] = v; } },
    Date: { now: () => ted }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/app-prihlaseni.js'), 'utf8'), ctx);
  return ctx;
}

test('po novém načtení se naváže na zadání kódu, po 10 minutách už ne', () => {
  const u = {};
  stranka(u, 1000).obnovaUloz('jan@x.cz', 'kod');
  const o = stranka(u, 1000 + 9 * 60000).obnovaNacti();
  assert.strictEqual(o.e + '|' + o.krok, 'jan@x.cz|kod');
  assert.strictEqual(stranka(u, 1000 + 10 * 60000).obnovaNacti(), null);
});

test('po dokončení se obnova smaže; poškozený záznam nevadí', () => {
  const u = {}, s = stranka(u, 1000);
  s.obnovaUloz('jan@x.cz', 'heslo');
  s.obnovaSmaz();
  assert.strictEqual(s.obnovaNacti(), null);
  u.dt_obnova = '{x';
  assert.strictEqual(s.obnovaNacti(), null);
});
