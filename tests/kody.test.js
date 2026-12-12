/* Ověřovací kód: každá žádost se zapíše do listu OVĚŘOVACÍ KÓDY (i neznámý e-mail a chyba odeslání). */
const test = require('node:test'), assert = require('node:assert');
const { nactiServer } = require('./_gs');

function server(mailFail) {
  const poslano = [];
  const ctx = nactiServer(['Auth.gs'], {
    AUDIT_ID: 'x', TZ: 'Europe/Prague',
    Server: { load: () => ({ persons: [{ name: 'Novák Jan', email: 'jan@x.cz', role: 'Příslušník' }] }) },
    MailApp: { sendEmail: (o) => { if (mailFail) throw new Error('Service invoked too many times'); poslano.push(o.to); }, getRemainingDailyQuota: () => 97 },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'stanice@x.cz' }) }
  });
  ctx.Utilities.computeDigest = (alg, s) => [...Buffer.from(String(s))].slice(0, 32);
  ctx.Utilities.DigestAlgorithm = { SHA_256: 'sha' };
  ctx.Utilities.Charset.UTF_8 = 'u';
  return { ctx, poslano, list: () => ctx.__stav.listy['OVĚŘOVACÍ KÓDY'].radky };
}

test('známý e-mail: odesláno, záznam s kvótou a odesílatel v odpovědi', () => {
  const { ctx, poslano, list } = server();
  const r = ctx.Auth.requestCode('Jan@x.cz');
  assert.strictEqual(r.from, 'stanice@x.cz');
  assert.strictEqual(poslano.join(), 'jan@x.cz');
  const z = list()[1];
  assert.strictEqual(z.slice(1).join('|'), 'jan@x.cz|Novák Jan|odesláno|97');
});

test('neznámý e-mail: stejná odpověď uživateli, v záznamu důvod', () => {
  const { ctx, poslano, list } = server();
  assert.ok(ctx.Auth.requestCode('cizi@x.cz').sent);
  assert.strictEqual(poslano.length, 0);
  assert.match(list()[1][3], /není v listu APLIKACE/);
});

test('chyba odeslání: zapíše se a uživatel dostane srozumitelnou hlášku', () => {
  const { ctx, list } = server(true);
  assert.throws(() => ctx.Auth.requestCode('jan@x.cz'), /nepodařilo odeslat/);
  assert.match(list()[1][3], /CHYBA odeslání: Service invoked/);
});
