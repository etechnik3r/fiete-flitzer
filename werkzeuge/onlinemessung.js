#!/usr/bin/env node
/* ===========================================================================
   Fiete Flitzer – werkzeuge/onlinemessung.js
   ---------------------------------------------------------------------------
   Misst, wie genau der Online-Geist dort steht, wo das andere Auto wirklich
   ist. Zwei Browser fahren mit Roboter gegeneinander; jede Anfrage an den
   Vermittler wird künstlich verzögert (simuliertes langsames Netz).

   Voraussetzung (im Spielordner, mehrere Worker, sonst stauen sich Anfragen):
     PHP_CLI_SERVER_WORKERS=8 php -S 127.0.0.1:8765

   Aufruf:
     node werkzeuge/onlinemessung.js [verzögerung_ms=100] [takt_ms=100] [vorhersage_s=1.2]
   verzögerung = je Richtung (Hin- und Rückweg), also Ping ≈ 2 × Wert.

   Ausgabe: mittlerer Fehler des Geists (Geist minus echte Lage; negativ =
   Geist hinkt hinterher), mittlerer Betrag, 90-%-Wert, gemessene
   Anfrage-Laufzeit, Alter der Daten und Fehlalarme bei „Überholt!“.
   =========================================================================== */
"use strict";
var chromium = require("playwright").chromium;
var URL = process.env.URL || "http://127.0.0.1:8765/";
var VERZ = +(process.argv[2] || 100), TAKT = +(process.argv[3] || 100), VORH = +(process.argv[4] !== undefined ? process.argv[4] : 1.2);
function schlaf(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
async function warte(p, fn, ms) { for (var i = 0; i < ms / 100; i++) { if (await p.evaluate(fn)) return true; await p.waitForTimeout(100); } return false; }

var BOT = "clearInterval(window.__bot); window.__bot = setInterval(function () {" +
  " var f = FF.spiel.fahrt; if (!f) return;" +
  " var C = f.fz.chassis, st = f.fz.status, a = FF.normWinkel(C.a);" +
  " var rel = FF.normWinkel(a - Math.atan(f.gelaende.steigungBei(C.x))), luft = st.radKontakte === 0 && !st.huellKontakt;" +
  " var g = true, b = false;" +
  " if (luft) { if (a > 0.25) { g = false; b = true; } else if (a < -0.25) g = true; else g = false; }" +
  " else if (rel > 0.75) { g = false; b = rel > 1.0; }" +
  " FF.spiel.setzeEingabe(g, b); }, 30);";
// Protokoll: alle 50 ms Uhrzeit, eigene Lage, Geist-Lage, „vorne“-Wechsel
var LOG = "window.__log = []; window.__wechsel = 0; window.__vorne = null; clearInterval(window.__logT); window.__logT = setInterval(function () {" +
  " var f = FF.spiel.fahrt, g = FF.spiel.geist, o = FF.spiel.online; if (!f || !g || f.zeit <= 0) return;" +
  " if (g.vorne !== window.__vorne) { if (window.__vorne !== null && g.vorne !== null) window.__wechsel++; window.__vorne = g.vorne; }" +
  " var F = o && o.fern, alt = F && F.proben.length ? f.zeit - F.letzteT : null;" +
  " window.__log.push([Date.now(), f.fz.chassis.x, g.obj.fz.chassis.x, f.zeit, alt, g.vorne ? 1 : 0]); }, 50);";

async function seite(browser, kind) {
  var ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  await ctx.addInitScript("window.FF_ONLINE = { takt: " + TAKT + ", vorhersage: " + VORH + " };");
  var p = await ctx.newPage();
  p.fehler = [];
  p.on("pageerror", function (e) { p.fehler.push(e.message); });
  await p.route("**/mehrspieler-api.php*", async function (route) {
    await schlaf(VERZ);
    var antwort = await route.fetch();
    await schlaf(VERZ);
    await route.fulfill({ response: antwort });
  });
  await p.goto(URL + "index.html");
  await p.evaluate(function () { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(400);
  await p.click("#knopf-start"); await p.waitForTimeout(500);
  await p.click('.wahl-karte[data-online="1"]'); await p.waitForTimeout(300);
  await p.click('#online-ich [data-kind="' + kind + '"]');
  return p;
}

function bei(log, t) {                 // echte Lage zur Uhrzeit t (lineare Interpolation)
  for (var i = 1; i < log.length; i++) if (log[i][0] >= t) {
    var a = log[i - 1], b = log[i], u = (t - a[0]) / Math.max(1, b[0] - a[0]);
    return a[1] + (b[1] - a[1]) * u;
  }
  return null;
}

(async function () {
  var browser = await chromium.launch();
  var A = await seite(browser, "fiete"), B = await seite(browser, "jonte");
  await A.click("#knopf-online-neu"); await A.click('[data-autos="frei"]');
  await A.click('#online-level [data-endlos="1"]').catch(function () {});
  await A.click("#knopf-online-aufmachen");
  await warte(B, function () { return document.querySelectorAll(".online-rennen").length > 0; }, 8000);
  await B.click(".online-rennen");
  await warte(A, function () { return !document.getElementById("knopf-online-bereit").disabled; }, 8000);
  await warte(B, function () { return !document.getElementById("knopf-online-bereit").disabled; }, 8000);
  await A.click("#knopf-online-bereit"); await B.click("#knopf-online-bereit");
  await warte(A, function () { return FF.spiel.fahrt && FF.spiel.fahrt.zeit > 0; }, 10000);
  await warte(B, function () { return FF.spiel.fahrt && FF.spiel.fahrt.zeit > 0; }, 10000);
  await A.evaluate(BOT); await B.evaluate(BOT);
  await A.evaluate(LOG); await B.evaluate(LOG);
  await A.waitForTimeout(16000);
  var la = await A.evaluate("window.__log"), lb = await B.evaluate("window.__log");
  var stat = await A.evaluate(function () { return FF.spiel.online.v.statistik.slice(); });
  var wechsel = (await A.evaluate("window.__wechsel")) + (await B.evaluate("window.__wechsel"));
  await A.unrouteAll({ behavior: "ignoreErrors" }); await B.unrouteAll({ behavior: "ignoreErrors" });
  await browser.close();

  // Ab Sekunde 2 auswerten (Anfahren ausblenden)
  var fehler = [], alter = [];
  [[la, lb], [lb, la]].forEach(function (paar) {
    paar[0].forEach(function (z) {
      if (z[3] < 2) return;
      var echt = bei(paar[1], z[0]);
      if (echt === null) return;
      fehler.push(z[2] - echt);
      if (z[4] !== null) alter.push(z[4] * 1000);
    });
  });
  function mittel(L) { return L.reduce(function (s, v) { return s + v; }, 0) / Math.max(1, L.length); }
  function q(L, p) { var S = L.slice().sort(function (a, b) { return a - b; }); return S[Math.floor(p * (S.length - 1))]; }
  var betrag = fehler.map(Math.abs), ms = stat.slice(10);
  console.log(JSON.stringify({
    verzoegerung_je_richtung_ms: VERZ, takt_ms: TAKT, vorhersage_s: VORH,
    anfrage_ms_median: q(ms, 0.5), anfrage_ms_p90: q(ms, 0.9),
    datenalter_ms_mittel: Math.round(mittel(alter)),
    geist_fehler_m_mittel: +mittel(fehler).toFixed(2), geist_fehler_m_betrag: +mittel(betrag).toFixed(2), geist_fehler_m_p90: +q(betrag, 0.9).toFixed(2),
    tempo_ms: +(mittel(la.slice(-40).map(function (z, i, L) { return i ? (z[1] - L[i - 1][1]) / ((z[0] - L[i - 1][0]) / 1000) : 0; }).slice(1))).toFixed(1),
    vorne_wechsel: wechsel, js_fehler: A.fehler.concat(B.fehler).length
  }));
})().catch(function (e) { console.error(e); process.exit(1); });
