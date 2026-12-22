/**
 * @OnlyCurrentDoc  (skrypt widzi tylko ten jeden arkusz)
 * Bazyl Survivors: wspólny zapis i ranking rodziny.
 * Zakładki tworzy setup(): Ustawienia (kod rodzinny), Gracze (postęp), Wyniki (dziennik rund).
 *
 * Odczyt:  GET  ?t=...            -> { ok, gracze: { tomek: {...}, ... } }
 * Zapis:   POST payload={nonce, kod, gracz, dane}; odpowiedź odbiera się przez GET ?wynik=nonce
 *          (ukryty formularz omija CORS tak samo jak w typerach, a kod nie trafia do adresu)
 */
var GRACZE = { tomek: 'Tomek', magda: 'Magda', kuba: 'Kuba', gosc: 'Gość' };
var PLANSZE = { park: 'Park', rynek: 'Rynek po zmroku', salon: 'Salon o północy' };
var SKLEP = { sila: 5, zdrowie: 5, bieg: 4, magnes: 4, pancerz: 3, nauka: 4, losy: 3, zycie: 1 };
var ILE_WYNIKOW = 12;

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var u = ss.getSheetByName('Ustawienia') || ss.insertSheet('Ustawienia');
  if (!u.getRange('A1').getValue()) {
    u.getRange('A1:B1').setValues([['Kod rodzinny', '']]);
    u.getRange('A2').setValue('Wpisz w B1 dowolne słowo. Każdy podaje je w grze raz na każdym urządzeniu.');
  }
  u.getRange('B1').setNumberFormat('@');
  var g = ss.getSheetByName('Gracze') || ss.insertSheet('Gracze');
  if (g.getLastRow() < 1) g.appendRow(['gracz', 'imię', 'zmieniono', 'dane (nie edytuj)']);
  var w = ss.getSheetByName('Wyniki') || ss.insertSheet('Wyniki');
  if (w.getLastRow() < 1) w.appendRow(['zapisano', 'gracz', 'plansza', 'wynik', 'czas', 'pokonani', 'poziom', 'boss', 'id']);
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.wynik) {
    var r = nonceOk(p.wynik) ? CacheService.getScriptCache().get('w_' + p.wynik) : null;
    return json(r ? JSON.parse(r) : { czekaj: true });
  }
  return json({ ok: true, gracze: wszyscy() });
}

function doPost(e) {
  var p = {}, wynik;
  try { p = JSON.parse((e.parameter && e.parameter.payload) || e.postData.contents) || {}; } catch (err) {}
  try { wynik = zapisz(p); } catch (err) { wynik = { ok: false, powod: 'blad' }; }
  if (nonceOk(p.nonce)) CacheService.getScriptCache().put('w_' + p.nonce, JSON.stringify(wynik), 300);
  return json(wynik);
}

function zapisz(p) {
  var cache = CacheService.getScriptCache(), pudla = Number(cache.get('pudla') || 0);
  if (pudla >= 30) return { ok: false, powod: 'przerwa' };
  var kod = norm(arkusz('Ustawienia').getRange('B1').getValue());
  if (!kod) return { ok: false, powod: 'brak-kodu' };
  if (norm(p.kod) !== kod) { cache.put('pudla', String(pudla + 1), 600); return { ok: false, powod: 'kod' }; }
  if (!p.gracz) return { ok: true };            // samo sprawdzenie kodu
  if (!GRACZE.hasOwnProperty(p.gracz)) return { ok: false, powod: 'gracz' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var s = arkusz('Gracze'), wiersz = znajdz(s, p.gracz), stare = wiersz ? wczytaj(s.getRange(wiersz, 4).getValue()) : pusty();
    var nowe = scal(stare, czysc(p.dane));
    var dane = [p.gracz, GRACZE[p.gracz], new Date(), JSON.stringify(nowe)];
    if (wiersz) s.getRange(wiersz, 1, 1, 4).setValues([dane]); else s.appendRow(dane);
    dziennik(p.gracz, stare.best, nowe.best);
    return { ok: true, dane: nowe };
  } finally { lock.releaseLock(); }
}

function dziennik(gracz, stare, nowe) {
  var byly = {}, w = arkusz('Wyniki');
  stare.forEach(function (b) { byly[b.id] = b.s; });
  nowe.forEach(function (b) {
    if (byly[b.id] === b.s) return;
    w.appendRow([new Date(), GRACZE[gracz], PLANSZE[b.st], b.s, Math.floor(b.t / 60) + ' min ' + (b.t % 60) + ' s', b.k, b.l, b.w ? 'tak' : 'nie', b.id]);
  });
}

/* ---- dane gracza ---- */
function pusty() { return { win: {}, best: [], up: {}, upv: 0, dev: {}, time: 0 }; }
function liczba(v, max) { v = Math.floor(Number(v)); return v > 0 ? Math.min(v, max) : 0; }
function czysc(d) {
  var o = pusty(); d = d || {};
  Object.keys(PLANSZE).forEach(function (k) { if (d.win && d.win[k] === true) o.win[k] = true; });
  Object.keys(SKLEP).forEach(function (k) { var n = liczba(d.up && d.up[k], SKLEP[k]); if (n) o.up[k] = n; });
  o.upv = liczba(d.upv, 1e6); o.time = liczba(d.time, 86400);
  Object.keys(d.dev || {}).slice(0, 40).forEach(function (k) {
    if (!/^[a-z0-9]{1,16}$/.test(k)) return;
    var x = d.dev[k] || {}; o.dev[k] = { e: liczba(x.e, 1e7), k: liczba(x.k, 1e8), r: liczba(x.r, 1e6) };
  });
  (Array.isArray(d.best) ? d.best : []).slice(0, 40).forEach(function (b) {
    if (!b || !/^[a-z0-9]{4,24}$/.test(String(b.id)) || !PLANSZE.hasOwnProperty(b.st)) return;
    o.best.push({ id: String(b.id), s: liczba(b.s, 1e7), t: liczba(b.t, 86400), k: liczba(b.k, 1e7), l: liczba(b.l, 9999), st: b.st, w: !!b.w, v: liczba(b.v, 99) });
  });
  return o;
}
/* To samo scalanie jest w grze (funkcja mergeP). Liczniki rosną osobno na każdym urządzeniu, więc nic nie ginie. */
function scal(a, b) {
  var o = pusty(), id = {};
  [a, b].forEach(function (p) {
    Object.keys(p.win).forEach(function (k) { if (p.win[k]) o.win[k] = true; });
    Object.keys(p.dev).forEach(function (k) {
      var x = o.dev[k] || { e: 0, k: 0, r: 0 }, y = p.dev[k];
      o.dev[k] = { e: Math.max(x.e, y.e), k: Math.max(x.k, y.k), r: Math.max(x.r, y.r) };
    });
  });
  var n = b.upv > a.upv ? b : a; o.up = n.up; o.upv = n.upv; o.time = Math.max(a.time, b.time);
  a.best.concat(b.best).sort(function (x, y) { return y.s - x.s; }).forEach(function (x) {
    if (!id[x.id] && o.best.length < ILE_WYNIKOW) { id[x.id] = 1; o.best.push(x); }
  });
  return o;
}

/* ---- pomocnicze ---- */
function wszyscy() {
  var s = arkusz('Gracze'), n = s.getLastRow(), o = {};
  if (n > 1) s.getRange(2, 1, n - 1, 4).getValues().forEach(function (w) { if (GRACZE.hasOwnProperty(w[0])) o[w[0]] = wczytaj(w[3]); });
  return o;
}
function wczytaj(t) { try { return czysc(JSON.parse(t)); } catch (e) { return pusty(); } }
function znajdz(s, gracz) { var n = s.getLastRow(); if (n < 2) return 0; var v = s.getRange(2, 1, n - 1, 1).getValues(); for (var i = 0; i < v.length; i++) if (v[i][0] === gracz) return i + 2; return 0; }
function arkusz(n) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n); }
function norm(s) { return String(s === undefined || s === null ? '' : s).trim().toLowerCase(); }
function nonceOk(n) { return /^[a-z0-9]{8,32}$/.test(String(n || '')); }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
