/* V9: mezipaměť zápisů ze směn se čte dvěma voláními služby bez ohledu na počet souborů. */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');

test('9 souborů = 2 volání getAll, chybějící soubor se vynechá', () => {
  const ctx = nactiServer(['Tab.gs']);
  const klice = ['Chrudim|A', 'Chrudim|B', 'Chrudim|C', 'Hlinsko|A', 'Hlinsko|B', 'Hlinsko|C', 'Luže|A', 'Luže|B', 'Luže|C'];
  klice.slice(0, 8).forEach((k, i) => ctx.tabCachePut_(k, new Array(i * 700).fill({ id: k, x: 'abcdefghij' })));
  ctx.__volaniCache = 0;
  const hit = ctx.tabCacheGetVse_(klice);
  assert.strictEqual(ctx.__volaniCache, 2);
  assert.strictEqual(Object.keys(hit).length, 8);
  assert.strictEqual(hit['Luže|B'].length, 7 * 700);
  assert.ok(!hit['Luže|C']);
});

test('neúplný soubor (chybí část) se načte znovu z tabulky', () => {
  const ctx = nactiServer(['Tab.gs']);
  ctx.tabCachePut_('Chrudim|A', new Array(5000).fill({ x: 'abcdefghij' }));
  const base = ctx.tabCacheKlic_('Chrudim|A');
  delete ctx.__stav.cache[base + '_1'];
  assert.deepStrictEqual(Object.keys(ctx.tabCacheGetVse_(['Chrudim|A'])), []);
});
