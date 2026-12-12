/* P1: signál z DovoTab maže mezipaměť správného souboru; obnovení z tabulek má limit jednou za minutu. */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');

function server() {
  const ctx = nactiServer(['Auth.gs', 'Zadosti.gs', 'Tab.gs', 'Data.gs'], { SPRAVCE_ID_DEFAULT: 'SPR', DOVOAPP_PROSTREDI: 'VÝVOJ', AUDIT_ID: 'x' });
  ctx.Utilities.computeDigest = (alg, s) => [...Buffer.from(String(s))];
  ctx.Utilities.DigestAlgorithm = { MD5: 'md5' };
  ctx.tabSoubory_ = () => ({ 'Chrudim|A': 'IDA', 'Seč|B': 'IDB' });
  ctx.__stav.props.SIGNAL_KLIC = 'tajne';
  return ctx;
}

test('signál: soubor směny smaže jen jeho mezipaměť, SPRÁVCE smaže data správce', () => {
  const ctx = server(), c = ctx.__stav.cache;
  ctx.tabCachePut_('Chrudim|A', [{ a: 1 }]); ctx.tabCachePut_('Seč|B', [{ b: 1 }]); c.dt_n = '1';
  assert.throws(() => ctx.Server.signal({ klic: 'x', soubor: 'IDA' }), /Neplatný/);
  assert.strictEqual(ctx.Server.signal({ klic: 'tajne', soubor: 'IDA' }).smazano, 'Chrudim|A');
  const zbyva = ctx.tabCacheGetVse_(['Chrudim|A', 'Seč|B']);
  assert.ok(!zbyva['Chrudim|A'] && zbyva['Seč|B']);
  assert.strictEqual(ctx.Server.signal({ klic: 'tajne', soubor: 'SPR' }).smazano, 'spravce');
  assert.ok(!c.dt_n);
});

test('obnovení: znovu načte soubory zvolené stanice, druhé do minuty se odmítne', () => {
  const ctx = server(), cteno = [];
  ctx.readSpravce_ = () => ({ persons: [] });
  ctx.tabNactiSoubor_ = (k) => { cteno.push(k); return [{ k }]; };
  const r = ctx.Server.refresh('a@b', 'Seč');
  assert.strictEqual(r.files, 1);
  assert.strictEqual(cteno.join(), 'Seč|B');
  assert.throws(() => ctx.Server.refresh('a@b', 'Seč'), /před chvílí/);
  assert.strictEqual(ctx.Server.refresh('c@d', '').files, 2);
});

test('signál Správě stanic: zápis do ZÁPIS pošle soubor a buňku, FPD a chybějící nastavení nic', () => {
  const ctx = server(), volani = [];
  ctx.UrlFetchApp = { fetch: (url, o) => { volani.push([url, JSON.parse(o.payload)]); return {}; } };
  assert.strictEqual(ctx.tabSignalTab_('IDA', 'ZÁPIS!C5'), false); // bez TAB_SIGNAL_URL / KLIC
  ctx.__stav.props.TAB_SIGNAL_URL = 'https://x/exec'; ctx.__stav.props.TAB_SIGNAL_KLIC = 'k1';
  if (ctx.vlastnostiMemo_) ctx.vlastnostiMemo_ = null;
  assert.strictEqual(ctx.tabSignalTab_('IDA', 'FPD!A2:E2'), false);
  assert.strictEqual(ctx.tabSignalTab_('IDA', 'ZÁPIS!C5'), true);
  assert.deepStrictEqual(volani, [['https://x/exec', { klic: 'k1', soubor: 'IDA', bunka: 'ZÁPIS!C5' }]]);
  ctx.UrlFetchApp = { fetch: () => { throw new Error('síť'); } };
  assert.strictEqual(ctx.tabSignalTab_('IDA', 'ZÁPIS!C5'), false); // chyba zápis nezastaví
});
