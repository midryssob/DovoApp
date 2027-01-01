/* Upozornění do telefonu: šifrování a podpis (ověřené nezávisle knihovnou Node), zařízení, volby, události a připomínky. */
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto');
const { nactiServer } = require('./_gs');

function telefon(endpoint) {
  const e = crypto.createECDH('prime256v1'); e.generateKeys();
  const auth = crypto.randomBytes(16);
  return { e, auth, sub: { endpoint, expirationTime: null, keys: { p256dh: e.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } } };
}
/* Dešifrování podle RFC 8291 tak, jak to dělá prohlížeč. */
function desifruj(t, payload) {
  const b = Buffer.from(payload.map((x) => x & 255)), salt = b.subarray(0, 16), pub = b.subarray(21, 86), data = b.subarray(86);
  assert.strictEqual(b.readUInt32BE(16), 4096); assert.strictEqual(b[20], 65);
  const hk = (ikm, s, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, s, info, n));
  const ikm = hk(t.e.computeSecret(pub), t.auth, Buffer.concat([Buffer.from('WebPush: info\0'), t.e.getPublicKey(), pub]), 32);
  const d = crypto.createDecipheriv('aes-128-gcm', hk(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), hk(ikm, salt, 'Content-Encoding: nonce\0', 12));
  d.setAuthTag(data.subarray(-16));
  const o = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]);
  assert.strictEqual(o[o.length - 1], 2);
  return JSON.parse(o.subarray(0, -1).toString('utf8'));
}
function server(kod) {
  const poslano = [];
  const ctx = nactiServer(['Logic.gs', 'Code.gs', 'WebPushLib.gs', 'WebPush.gs', 'Auth.gs', 'Upozorneni.gs', 'Api.gs'], {
    TZ: 'Europe/Prague',
    UrlFetchApp: { fetchAll: (rs) => rs.map((r) => { poslano.push(r); return { getResponseCode: () => (typeof kod === 'function' ? kod(r.url) : kod || 201), getContentText: () => 'text' }; }) }
  });
  ctx.authHash_ = (s) => crypto.createHash('sha256').update('sul|' + s).digest('hex');
  const P = ctx.__stav.props;
  const prihlas = (tok, email) => { P['tok_' + ctx.authHash_(tok)] = JSON.stringify({ e: email, c: 1 }); ctx.vlastnostiMemo_ = null; };
  return { ctx, P, poslano, prihlas };
}
const osoba = (id, sh, x) => Object.assign({ id, name: id + ' Jan', station: 'Chrudim', shift: sh, role: 'Příslušník', canWrite: false, email: id.toLowerCase() + '@x', emails: [id.toLowerCase() + '@x'] }, x);

test('zpráva jde přečíst jen telefonem, podpis VAPID sedí a platí nejvýš 24 h', () => {
  const { ctx, P, poslano } = server(), t = telefon('https://web.push.apple.com/abc');
  const zprava = { title: 'Výměna 8. 1.', body: 'Novák J. převzal vaši výměnu – žluťoučký kůň', tag: 'x' };
  assert.strictEqual(ctx.wpOdesli_([{ sub: ctx.wpOdber_(t.sub), zprava }])[0].kod, 201);
  const r = poslano[0];
  assert.ok(Array.isArray(Array.from(r.payload)) && r.payload.every((b) => b >= -128 && b <= 127));
  assert.deepStrictEqual(desifruj(t, Array.from(r.payload)), zprava);
  assert.strictEqual(r.headers['Content-Encoding'], 'aes128gcm');
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(r.headers.Authorization), pub = Buffer.from(m[4], 'base64url');
  const key = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
  assert.ok(crypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url')));
  const j = JSON.parse(Buffer.from(m[2], 'base64url'));
  assert.strictEqual(j.aud, 'https://web.push.apple.com');
  assert.ok(j.exp - Date.now() / 1000 < 86400 && j.exp > Date.now() / 1000 && /^https:/.test(j.sub));
  const priv = P.VAPID_PRIV; ctx.vlastnostiMemo_ = null;
  assert.strictEqual(ctx.wpKlice_().priv, priv); // klíč se podruhé nevytváří
});

test('odběr: jen známé služby a platné klíče', () => {
  const { ctx } = server();
  ['https://evil.example/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.cz/x', 'https://script.google.com/x'].forEach((u) => assert.throws(() => ctx.wpOdber_(telefon(u).sub)));
  const s = telefon('https://fcm.googleapis.com/fcm/send/a').sub;
  ctx.wpOdber_(s);
  s.keys.p256dh = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url');
  assert.throws(() => ctx.wpOdber_(s), /Neplatný klíč/);
});

test('fáze zpřístupnění, osobní volby, odhlášení a neplatný odběr', () => {
  let odpoved = 201;
  const { ctx, P, poslano, prihlas } = server(() => odpoved);
  const spr = osoba('Spravce', 'A', { role: 'Správce', canWrite: true }), cl = osoba('Clen', 'B');
  const ud = (pid, druh) => [{ druh: druh || 'nabidka', pid, titulek: 'T', text: 'x' }];
  assert.strictEqual(ctx.upoStav_(), 'vsichni'); // výchozí (rozhodnutí správce 1. 1. 2027)
  ctx.upoSprava_({ stav: 'spravci' });
  prihlas('t1', 'spravce@x'); prihlas('t2', 'clen@x');
  ctx.upoNastav_(spr, 'spravce@x', 't1', { op: 'zapnout', sub: telefon('https://fcm.googleapis.com/1').sub });
  assert.throws(() => ctx.upoNastav_(cl, 'clen@x', 't2', { op: 'zapnout', sub: telefon('https://fcm.googleapis.com/2').sub })); // fáze jen pro správce
  assert.strictEqual(ctx.upoInfo_(cl, 't2'), null);
  ctx.upoSprava_({ stav: 'vsichni' });
  const t2 = telefon('https://fcm.googleapis.com/2').sub;
  ctx.upoNastav_(cl, 'clen@x', 't2', { op: 'zapnout', sub: t2 });
  assert.ok(ctx.upoNastaveni_(cl, 'clen@x', 't2').druhy.every((d) => d.zap)); // vše výchozí zapnuto, i nabídky výměn
  assert.deepStrictEqual(Array.from(ctx.upoNastaveni_(cl, 'clen@x', 't2').druhy, (d) => d.id), ['vymena', 'nabidka', 'zmena', 'zitra']);
  assert.strictEqual(ctx.upoOdesli_(ud('Clen'), [spr, cl]), 1);
  ctx.upoNastav_(cl, 'clen@x', 't2', { op: 'volba', druh: 'nabidka', zap: false });
  assert.strictEqual(ctx.upoOdesli_(ud('Clen'), [spr, cl]), 0);
  assert.strictEqual(ctx.upoOdesli_(ud('Clen', 'zmena'), [spr, cl]), 1);
  // tentýž telefon přihlášený jinou osobou: starý odběr zanikne
  ctx.upoNastav_(spr, 'spravce@x', 't1', { op: 'zapnout', sub: t2 });
  assert.strictEqual(ctx.upoOdesli_(ud('Clen', 'zmena'), [spr, cl]), 0);
  odpoved = 410;
  assert.strictEqual(ctx.upoOdesli_(ud('Spravce'), [spr, cl]), 0);
  assert.strictEqual(Object.keys(P).filter((k) => k.startsWith('upz_')).length, 0);
  odpoved = 201;
  ctx.upoNastav_(cl, 'clen@x', 't2', { op: 'zapnout', sub: t2 });
  ctx.Auth.revoke('t2');
  assert.strictEqual(ctx.upoOdesli_(ud('Clen', 'zmena'), [spr, cl]), 0);
  ctx.upoSprava_({ stav: 'vypnuto' });
  assert.strictEqual(ctx.upoOdesli_(ud('Spravce'), [spr, cl]), 0);
});

function svet() {
  const { ctx } = server(), persons = [osoba('Av', 'A', { canWrite: true, vel: true }), osoba('A1', 'A'), osoba('Bv', 'B', { canWrite: true, vel: true }), osoba('B1', 'B', { str: true }), osoba('B2', 'B'), osoba('C1', 'C')];
  const data = { settings: { year: 2027, anchorShift: 'A', anchorDate: '2027-01-03', shiftHours: 24, dayHours: 8, leave: 20, stations: ['Chrudim'], minima: { Chrudim: { min: 0, vel: 0, str: 0, lez: 0 } } },
    codes: [{ code: 'Směna A', type: 'Přeřazení směny' }, { code: 'Směna B', type: 'Přeřazení směny' }, { code: 'Směna C', type: 'Přeřazení směny' }, { code: 'N', desc: 'Nemoc', type: 'Nepřítomnost', abs: 1 }, { code: 'D 1', desc: 'Dovolená', type: 'Dovolená', dov: 1, abs: 1 }, { code: 'DOPL', type: 'Doplnění' }].map((c) => Object.assign({ desc: '' }, c)),
    holidays: [], persons, records: [] };
  const zad = []; let udal = [];
  const krok = (o) => {
    if (o.req) { const q = Object.assign({ id: 'R' + zad.length, status: 'čeká' }, o.req); zad.push(q); return q; }
    if (o.reqPatch) return Object.assign(zad.find((x) => x.id === o.reqPatch.id), o.reqPatch.patch);
    if (o.reqDecide) return Object.assign(zad.find((x) => x.id === o.reqDecide.id), { status: o.reqDecide.status, pid: o.reqDecide.pid });
    if (o.add) { const r = Object.assign({ id: 'Z' + data.records.length, status: '' }, o.add); data.records.push(r); return r; }
    data.records.find((x) => x.id === o.storno).status = 'storno'; return {};
  };
  const B = { auth: { check: (t) => t, hasPassword: () => true }, load: () => data, today: () => '2027-01-02', requests: () => zad,
    transact: (fn) => { const r = fn(data); return r.ops ? r.ops.map(krok) : krok(r); }, notify: (u) => { udal = u; } };
  const call = (kdo, action, args) => { udal = []; const r = ctx.Api.dispatch({ token: kdo.toLowerCase() + '@x', action, args }, B); assert.ok(r.ok, r.error); return { data: r.data, kdo: udal.map((x) => x.druh + ':' + x.pid).join(' '), texty: udal.map((x) => x.titulek + ' ' + x.text).join('\n') }; };
  return { ctx, data, call, B };
}

test('výměna: kdo se co dozví (autor nikdy)', () => {
  const { call } = svet();
  const c = call('A1', 'swapCreate', { date: '2027-01-03', station: 'Chrudim', shift: '*', need: '' });
  assert.strictEqual(c.kdo, 'nabidka:Bv nabidka:B1 nabidka:B2 nabidka:C1');
  const id = c.data.id;
  const t = call('B1', 'swapTake', { id });
  assert.strictEqual(t.kdo, 'vymena:A1 schvaleni:Av schvaleni:Bv');
  assert.match(t.texty, /B1 J\. převzal vaši výměnu 3\. 1\./);
  assert.strictEqual(call('Av', 'swapDecide', { id, decision: 'approve' }).kdo, 'vymena:A1 vymena:B1');
  assert.strictEqual(call('Bv', 'swapCancel', { id }).kdo, 'vymena:A1 vymena:B1');
  const c2 = call('A1', 'swapCreate', { date: '2027-01-06', station: 'Chrudim', shift: 'B', need: 'Strojník' });
  assert.strictEqual(c2.kdo, 'nabidka:B1'); // jen kdo má požadovanou funkci
});

test('zápis někým jiným: osoba se to dozví bez důvodu nepřítomnosti, vlastní zápis nic nepošle', () => {
  const { call, data } = svet();
  const w = call('Av', 'write', { pid: 'A1', date: '2027-01-03', code: 'N', hours: 0 });
  assert.strictEqual(w.kdo, 'zmena:A1');
  assert.ok(!/nemoc|\bN\b/i.test(w.texty), w.texty);
  assert.strictEqual(call('Av', 'write', { pid: 'Av', date: '2027-01-06', code: 'N', hours: 0 }).kdo, '');
  assert.strictEqual(call('Av', 'storno', { id: data.records[0].id }).kdo, 'zmena:A1');
  const l = call('Av', 'writeLeave', { pid: 'A1', code: 'D 1', dates: ['2027-01-06', '2027-01-09'] });
  assert.strictEqual(l.kdo, 'zmena:A1');
  assert.ok(!/dovolen/i.test(l.texty));
});

test('chyba odesílání nezastaví zápis', () => {
  const { call, B, data } = svet();
  B.notify = () => { throw new Error('síť'); };
  call('Av', 'write', { pid: 'A1', date: '2027-01-03', code: 'N', hours: 0 });
  assert.strictEqual(data.records.length, 1);
});

test('denní připomínky: zítřejší výměna a propadající VZS', () => {
  const { ctx, data } = svet();
  data.records.push({ id: '1', pid: 'A1', date: '2027-01-03', code: 'Směna B', status: '' }, { id: '2', pid: 'C1', date: '2027-01-03', code: 'DOPL', target: 'Chrudim', status: '' });
  data.persons[4].vzsPrev = [{ date: '2026-11-01', hours: 8 }]; // propadá 1. 2. 2027
  const m = new ctx.Logic.Model(data), p = (d, v) => Array.from(ctx.upoDenniPlan_(m, d, v), (x) => x.druh + ':' + x.pid);
  assert.deepStrictEqual(p('2027-01-02', true), ['zitra:A1', 'vzs:B2', 'zitra:C1']);
  assert.deepStrictEqual(p('2027-01-02', false), ['zitra:A1', 'zitra:C1']);
  assert.deepStrictEqual(p('2027-01-18', true), ['vzs:B2']);
  assert.deepStrictEqual(p('2027-01-19', true), []);
});
