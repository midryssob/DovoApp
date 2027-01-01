/**
 * DovoApp – upozornění do telefonu: zařízení, osobní volby, odesílání a denní připomínky.
 *
 * Události vznikají v Api.gs (funkce hlas), odesílají se až po uložení změny a mimo zámek; chyba odeslání zápis nikdy nezastaví.
 * Vlastnosti skriptu:
 *   upz_<otisk tokenu>   odběr zařízení; platí jen dokud platí přihlášení tok_<stejný otisk> (odhlášení, změna hesla a odchod osoby ho zruší)
 *   upv_<otisk e-mailu>  vypnuté druhy upozornění (bez záznamu = vše zapnuto)
 *   UPO_STAV             vypnuto | spravci | vsichni (Správa aplikace); výchozí vsichni
 *   UPO_VZS              '1' = posílat připomínky propadajících VZS (zapnout až po zapsání VZS PŘEVOD)
 */
var UPO_DRUHY = [
  { id: 'vymena', nazev: 'Moje výměny', popis: 'Někdo výměnu převzal, schválil, zamítl nebo zrušil' },
  { id: 'nabidka', nazev: 'Nabídky výměn', popis: 'Nová žádost o výměnu, kterou můžete převzít' },
  { id: 'schvaleni', nazev: 'Výměny ke schválení', popis: 'Převzatá výměna čeká na editora', editor: true },
  { id: 'doplneni', nazev: 'Žádosti o doplnění', popis: 'Jiná směna žádá o doplnění z vaší směny', editor: true },
  { id: 'vyrizeno', nazev: 'Vyřízení mých žádostí o doplnění', popis: 'Žádost byla schválena nebo zamítnuta', editor: true },
  { id: 'zmena', nazev: 'Změny zapsané někým jiným', popis: 'Někdo vám zapsal nebo zrušil nepřítomnost, doplnění, kurz' },
  { id: 'zitra', nazev: 'Zítra sloužím jinak', popis: 'Večer před výměnou, doplněním nebo přesunem' },
  { id: 'vzs', nazev: 'Propadající VZS', popis: '30 a 14 dní před propadnutím', vzs: true }
];
var UPO_VZS_DNU = [30, 14], UPO_HODINA = 17;

function upoStav_() { var s = vlastnost_('UPO_STAV'); return ['vypnuto', 'spravci', 'vsichni'].indexOf(s) >= 0 ? s : 'vsichni'; }
function upoSmi_(u) { var s = upoStav_(); return s === 'vsichni' || (s === 'spravci' && !!u && u.role === 'Správce'); }
function upoDruhyPro_(u) {
  return UPO_DRUHY.filter(function (d) { return (!d.editor || u.canWrite) && (!d.vzs || vlastnost_('UPO_VZS') === '1'); });
}
function upoVypnute_(email) {
  try { return JSON.parse(vlastnost_('upv_' + authHash_(String(email).toLowerCase())) || '[]'); } catch (e) { return []; }
}
function upoKonec_(endpoint) { return String(endpoint || '').slice(-24); }

/** Zařízení s platným přihlášením: [{ klic, email, sub }]. */
function upoZarizeni_() {
  var all = vlastnosti_(), out = [];
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('upz_') !== 0) return;
    var tok = all['tok_' + k.slice(4)]; if (!tok) return;
    try { out.push({ klic: k, email: String(JSON.parse(tok).e).toLowerCase(), sub: JSON.parse(all[k]) }); } catch (e) { }
  });
  return out;
}

/** Pro akci „me“: smí uživatel upozornění používat a má je toto zařízení zapnuté? */
function upoInfo_(u, token) {
  if (!upoSmi_(u)) return null;
  var raw = vlastnost_('upz_' + authHash_(token)), sub = null;
  try { sub = raw ? JSON.parse(raw) : null; } catch (e) { }
  return { zarizeni: sub ? upoKonec_(sub.endpoint) : '' };
}

/** Čtení nastavení pro panel Upozornění. */
function upoNastaveni_(u, email, token) {
  if (!upoSmi_(u)) throw new Error('Upozornění zatím nejsou zpřístupněná.');
  var vyp = upoVypnute_(email), i = upoInfo_(u, token);
  return { klic: wpKlice_().pub, zarizeni: i.zarizeni, druhy: upoDruhyPro_(u).map(function (d) { return { id: d.id, nazev: d.nazev, popis: d.popis, zap: vyp.indexOf(d.id) < 0 }; }) };
}

/** Změna: op zapnout (sub) | vypnout | volba (druh, zap) | zkouska. */
function upoNastav_(u, email, token, a) {
  var k = 'upz_' + authHash_(token);
  if (a.op === 'vypnout') { vlastnostSmaz_(k); return { ok: true }; }
  if (!upoSmi_(u)) throw new Error('Upozornění zatím nejsou zpřístupněná.');
  if (a.op === 'zapnout') {
    var sub = wpOdber_(a.sub), all = vlastnosti_();
    // Tentýž telefon po novém přihlášení (i jiné osoby) = jediný platný odběr.
    Object.keys(all).forEach(function (x) { if (x.indexOf('upz_') === 0 && x !== k && String(all[x]).indexOf(JSON.stringify(sub.endpoint)) >= 0) vlastnostSmaz_(x); });
    vlastnostNastav_(k, JSON.stringify(sub));
    return { zarizeni: upoKonec_(sub.endpoint) };
  }
  if (a.op === 'volba') {
    var id = String(a.druh || '');
    if (!UPO_DRUHY.some(function (d) { return d.id === id; })) throw new Error('Neznámý druh upozornění.');
    var vyp = upoVypnute_(email).filter(function (x) { return x !== id; });
    if (!a.zap) vyp.push(id);
    var kv = 'upv_' + authHash_(String(email).toLowerCase());
    if (vyp.length) vlastnostNastav_(kv, JSON.stringify(vyp)); else vlastnostSmaz_(kv);
    return { ok: true };
  }
  if (a.op === 'zkouska') {
    var raw = vlastnost_(k); if (!raw) throw new Error('Na tomto zařízení nejsou upozornění zapnutá.');
    var c = CacheService.getScriptCache(), kc = 'upt_' + k.slice(4, 24);
    if (c.get(kc)) throw new Error('Zkušební upozornění už odešlo. Další můžete poslat za chvíli.');
    c.put(kc, '1', 15);
    var r = wpOdesli_([{ sub: JSON.parse(raw), zprava: { title: 'DovoApp', body: 'Zkušební upozornění dorazilo. Takhle se bude ukazovat i na zamčené obrazovce.', tag: 'zkouska' } }])[0];
    if (r.kod === 404 || r.kod === 410) { vlastnostSmaz_(k); throw new Error('Odběr už neplatí. Upozornění vypněte a znovu zapněte.'); }
    if (r.chyba) { upoChyba_(r); throw new Error('Upozornění se nepodařilo odeslat (' + (r.kod || 'chyba') + '): ' + r.chyba); }
    return { odeslano: true };
  }
  throw new Error('Neznámý úkon.');
}

function upoChyba_(r) {
  console.warn('Upozornění: ' + r.kod + ' ' + r.chyba);
  try { vlastnostNastav_('UPO_CHYBA', Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm') + ' · ' + r.kod + ' ' + String(r.chyba).slice(0, 150)); } catch (e) { }
}

/**
 * Odešle události [{ druh, pid, text, tag }] na zapnutá zařízení osob. persons = lidé z Server.load().
 * Jedna osoba dostane za jednu akci jen první (nejdůležitější) událost. Vrací počet přijatých upozornění.
 */
function upoOdesli_(udalosti, persons) {
  if (upoStav_() === 'vypnuto' || !udalosti || !udalosti.length) return 0;
  var zar = upoZarizeni_(); if (!zar.length) return 0;
  var lide = {}; persons.forEach(function (p) { lide[p.id] = p; });
  var hotovo = {}, polozky = [];
  udalosti.forEach(function (x) {
    var p = lide[x.pid]; if (!p || !upoSmi_(p)) return;
    if (!upoDruhyPro_(p).some(function (d) { return d.id === x.druh; })) return;
    var emaily = (p.emails || [p.email]).map(function (e) { return String(e || '').toLowerCase(); });
    zar.forEach(function (z) {
      if (emaily.indexOf(z.email) < 0 || hotovo[z.klic] || upoVypnute_(z.email).indexOf(x.druh) >= 0) return;
      hotovo[z.klic] = 1;
      polozky.push({ klic: z.klic, sub: z.sub, zprava: { title: x.titulek, body: String(x.text).slice(0, WP_MAX_ZNAKU), tag: x.tag || x.druh } });
    });
  });
  if (!polozky.length) return 0;
  var n = 0;
  wpOdesli_(polozky).forEach(function (r, i) {
    if (r.kod === 404 || r.kod === 410) vlastnostSmaz_(polozky[i].klic);
    else if (r.chyba || !r.kod) upoChyba_(r);
    else n++;
  });
  return n;
}

/** Denní připomínky (čistá funkce – testy): zítřejší změna služby a propadající VZS. */
function upoDenniPlan_(model, dnes, vzs) {
  var L = Logic, out = [], zitra = L.addDays(dnes, 1), den = L.czDay(zitra);
  model.d.persons.forEach(function (p) {
    if (zitra <= model.yearEnd()) {
      var dop = model.dopl(p.id, zitra), kod = model.shiftCode(p.id, zitra), typ = kod && model.codes[kod.code] ? model.codes[kod.code].type : '';
      if (dop) out.push({ druh: 'zitra', pid: p.id, titulek: 'Zítra sloužíte jinak', text: den + ' sloužíte na stanici ' + dop.target + ' se směnou ' + model.shiftOn(zitra) + '.', tag: 'zitra' });
      else if (model.isServiceDay(p, zitra) && (typ === 'Přeřazení směny' || (kod && kod.code === 'Výměna'))) out.push({ druh: 'zitra', pid: p.id, titulek: 'Zítra nesloužíte', text: 'Službu ' + den + ' máte vyměněnou.', tag: 'zitra' });
    }
    if (vzs) UPO_VZS_DNU.forEach(function (n) {
      var d = L.addDays(dnes, n), h = model.ledger(p, d).lots.reduce(function (a, l) { return a + (l.expires === d ? l.left : 0); }, 0);
      if (h > 0) out.push({ druh: 'vzs', pid: p.id, titulek: 'Propadá vám VZS', text: 'Za ' + n + ' dní (' + L.czDate(d) + ') propadne ' + String(Math.round(h * 10) / 10).replace('.', ',') + ' h VZS.', tag: 'vzs' });
    });
  });
  return out;
}

/** Volá časovač zahrejMezipamet: jednou denně po 17. hodině. */
function upoDennePokudJeCas_() {
  try {
    if (upoStav_() === 'vypnuto' || +Utilities.formatDate(new Date(), TZ, 'H') < UPO_HODINA) return;
    var dnes = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
    if (vlastnost_('UPO_DEN') === dnes) return;
    vlastnostNastav_('UPO_DEN', dnes);
    if (!upoZarizeni_().length) return;
    var data = Server.load(), model = new Logic.Model(data), plan = upoDenniPlan_(model, dnes, vlastnost_('UPO_VZS') === '1');
    // Zítřejší služba a VZS jsou různé zprávy → odeslat zvlášť, aby osoba dostala obě.
    ['zitra', 'vzs'].forEach(function (d) { upoOdesli_(plan.filter(function (x) { return x.druh === d; }), data.persons); });
  } catch (e) { console.warn('Denní připomínky selhaly: ' + e.message); }
}

/** Úklid: odběry bez platného přihlášení (volá uklidTokenu). */
function upoOsirele_(all) {
  return Object.keys(all).filter(function (k) { return k.indexOf('upz_') === 0 && !all['tok_' + k.slice(4)]; });
}

/** Správa aplikace: stav a přepínače. */
function upoSprava_(a) {
  if (a && a.stav !== undefined) {
    if (['vypnuto', 'spravci', 'vsichni'].indexOf(a.stav) < 0) throw new Error('Neznámý stav upozornění.');
    vlastnostNastav_('UPO_STAV', a.stav);
  }
  if (a && a.vzs !== undefined) { if (a.vzs) vlastnostNastav_('UPO_VZS', '1'); else vlastnostSmaz_('UPO_VZS'); }
  return { stav: upoStav_(), vzs: vlastnost_('UPO_VZS') === '1', zarizeni: upoZarizeni_().length, chyba: vlastnost_('UPO_CHYBA') || '' };
}
