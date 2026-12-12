/* Pomocník pro testy: načte soubory serveru (api/*.gs) do izolovaného kontextu s napodobenými službami Google. */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const API = path.join(__dirname, '..', 'api');

function napodobeneSluzby() {
  const cache = {}, props = {}, listy = {};
  let zamky = 0;
  const list = (nazev) => {
    const radky = [];
    return {
      nazev, radky,
      getLastRow: () => radky.length,
      getMaxRows: () => 1000,
      formaty: {},
      getRange(r, c, nr, nc) {
        const sh = this;
        return {
          setValues: (v) => { v.forEach((x, i) => { radky[r - 1 + i] = x.map((h) => (sh.formaty[c] !== '@' && /^\d{4}-\d{2}-\d{2}T/.test(h) ? new Date(h) : h)); }); return { setFontWeight() {} }; },
          getValues: () => radky.slice(r - 1, r - 1 + nr).map((x) => x.slice()),
          getNumberFormat: () => sh.formaty[c] || '',
          setNumberFormat(f) { if (r === 1) for (let k = c; k < c + (nc || 1); k++) sh.formaty[k] = f; return this; }, setFontWeight() { return this; }
        };
      },
      appendRow: (x) => radky.push(x.slice()),
      deleteRow: (r) => radky.splice(r - 1, 1),
      setFrozenRows() {}
    };
  };
  const ctx = {
    console, JSON, Math, Date,
    CacheService: { getScriptCache: () => ({
      get: (k) => (k in cache ? cache[k] : null),
      getAll: (ks) => { ctx.__volaniCache++; const o = {}; ks.forEach((k) => { if (k in cache) o[k] = cache[k]; }); return o; },
      put: (k, v) => { cache[k] = v; }, putAll: (p) => Object.assign(cache, p),
      remove: (k) => { delete cache[k]; }, removeAll: (ks) => ks.forEach((k) => delete cache[k])
    }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperties: () => ({ ...props }), getProperty: (k) => (k in props ? props[k] : null),
      setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; }
    }) },
    LockService: { getScriptLock: () => ({ waitLock() { zamky++; }, tryLock() { zamky++; return true; }, releaseLock() { zamky--; } }) },
    SpreadsheetApp: {
      openById: () => ({ getSheetByName: (n) => listy[n] || null, insertSheet: (n) => (listy[n] = list(n)) }),
      flush() {}
    },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      formatDate: () => '2026-12-06T12:00:00',
      base64EncodeWebSafe: (s) => Buffer.from(String(s)).toString('base64url'),
      Charset: { UTF_8: 'UTF-8' }
    },
    Logger: { log() {} },
    __volaniCache: 0,
    __stav: { cache, props, listy, zamky: () => zamky }
  };
  return ctx;
}

/** Načte vybrané soubory serveru; vrací kontext (globální proměnné souborů jsou jeho vlastnosti). */
function nactiServer(soubory, doplnky) {
  const ctx = napodobeneSluzby();
  Object.assign(ctx, doplnky || {});
  vm.createContext(ctx);
  soubory.forEach((f) => vm.runInContext(fs.readFileSync(path.join(API, f), 'utf8'), ctx, { filename: f }));
  return ctx;
}

module.exports = { nactiServer };
