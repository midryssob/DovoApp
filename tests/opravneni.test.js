/* Oprávnění v API: přehled volných směn (žádost o doplnění) má každý editor, čtenář ne. */
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'api', 'Api.gs'), 'utf8');

test('freeCrews: podmínka stojí na oprávnění Editor, ne na funkci', () => {
  const i = src.indexOf('freeCrews: function'), blok = src.slice(i, src.indexOf('reqFill: function', i));
  assert.match(blok, /if \(!u\.canWrite && u\.role !== 'Správce'\) throw/);
  assert.doesNotMatch(blok, /Příslušník/);
});
