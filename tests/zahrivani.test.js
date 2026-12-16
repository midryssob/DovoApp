/* Zahřívání mezipaměti čte jen změněné soubory (čas změny z Disku); jednou za hodinu a bez času změny vše. */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');

function priprav(casy) {
  const ctx = nactiServer(['Data.gs', 'Tab.gs'], {
    ScriptApp: { getOAuthToken: () => 'tok' },
    UrlFetchApp: { fetchAll: (req) => { ctx.__drive++; return req.map((r) => {
      const id = decodeURIComponent(r.url.split('/files/')[1].split('?')[0]);
      return casy.chyba ? { getResponseCode: () => 403, getContentText: () => '' }
        : { getResponseCode: () => 200, getContentText: () => JSON.stringify({ modifiedTime: casy[id] }) };
    }); } },
    __drive: 0
  });
  const files = { 'Chrudim|A': 'fA', 'Chrudim|B': 'fB', 'Seč|A': 'fS' };
  ctx.spravceId_ = () => 'spr';
  ctx.tabCteniZapnuto_ = () => true;
  ctx.tabSoubory_ = () => files;
  ctx.__cteno = [];
  ctx.readSpravce_ = () => { ctx.__cteno.push('spr'); return { lide: [1] }; };
  ctx.tabNactiSoubor_ = (k) => { ctx.__cteno.push(k); return [{ id: k }]; };
  ctx.vyuzitiReportPokudJeCas_ = () => {};
  return ctx;
}
const e = { triggerUid: 1 };

test('první běh načte vše, další beze změn nic, změněný soubor jen ten', () => {
  const casy = { spr: '1', fA: '1', fB: '1', fS: '1' }, ctx = priprav(casy);
  ctx.zahrejMezipametBeh_(e, Date.now());
  assert.deepStrictEqual(ctx.__cteno.sort(), ['Chrudim|A', 'Chrudim|B', 'Seč|A', 'spr']);
  ctx.__cteno = [];
  ctx.zahrejMezipametBeh_(e, Date.now());
  assert.deepStrictEqual(ctx.__cteno, []);
  assert.ok(ctx.tabCacheGetVse_(['Chrudim|A'])['Chrudim|A'], 'mezipaměť nezměněného souboru zůstává');
  casy.fB = '2';
  ctx.zahrejMezipametBeh_(e, Date.now());
  assert.deepStrictEqual(ctx.__cteno, ['Chrudim|B']);
});

test('smazaná mezipaměť souboru (zápis z aplikace, signál) → soubor se načte', () => {
  const ctx = priprav({ spr: '1', fA: '1', fB: '1', fS: '1' });
  ctx.zahrejMezipametBeh_(e, Date.now()); ctx.__cteno = [];
  ctx.tabSmazCache_('Seč|A'); ctx.cacheClear_();
  ctx.zahrejMezipametBeh_(e, Date.now());
  assert.deepStrictEqual(ctx.__cteno.sort(), ['Seč|A', 'spr']);
});

test('jednou za hodinu celé načtení i beze změn', () => {
  const ctx = priprav({ spr: '1', fA: '1', fB: '1', fS: '1' });
  ctx.zahrejMezipametBeh_(e, Date.now()); ctx.__cteno = [];
  delete ctx.__stav.cache.zahr_plne; // uplynula hodina
  ctx.zahrejMezipametBeh_(e, Date.now());
  assert.strictEqual(ctx.__cteno.length, 4);
});

test('čas změny nezjištěn (chybí oprávnění) → vše jako dřív', () => {
  const ctx = priprav({ chyba: true });
  ctx.zahrejMezipametBeh_(e, Date.now()); ctx.__cteno = [];
  ctx.zahrejMezipametBeh_(e, Date.now());
  assert.strictEqual(ctx.__cteno.length, 4);
});
