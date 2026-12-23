#!/usr/bin/env node
/* ===========================================================================
   Fiete Flitzer – werkzeuge/onlinetest.js
   ---------------------------------------------------------------------------
   Prüft das Online-Rennen mit zwei Browsern (Playwright) gegen einen echten
   PHP-Server:   php -S 127.0.0.1:8765   (im Spielordner starten)

   Aufruf:  node werkzeuge/onlinetest.js [http://127.0.0.1:8765/] [--bilder ordner]

   Ablauf: A macht ein Rennen auf („Gleiches Auto“), B sieht es in der Lobby
   und fährt mit, beide drücken „Bereit“, Würfel + gemeinsame Ampel, beide
   fahren (Roboter), A kommt zuerst ins Ziel, Siegerehrung auf beiden Seiten,
   „Nochmal“, dann verlässt B das Rennen.
   =========================================================================== */
"use strict";
var path = require("path"), fs = require("fs");
var chromium = require("playwright").chromium;
var argv = process.argv.slice(2);
var bi = argv.indexOf("--bilder"), BILDER = bi >= 0 ? path.resolve(argv[bi + 1]) : null;
if (bi >= 0) argv.splice(bi, 2);
var ZUFALL = argv.indexOf("--zufall") >= 0; if (ZUFALL) argv.splice(argv.indexOf("--zufall"), 1);
var URL = argv[0] || "http://127.0.0.1:8765/";
if (BILDER) fs.mkdirSync(BILDER, { recursive: true });

var fehler = 0;
function pruef(ok, text) { console.log((ok ? "  ✓ " : "  ✗ ") + text); if (!ok) fehler++; }
async function foto(p, name) { if (BILDER) await p.screenshot({ path: path.join(BILDER, name + ".png") }); }
async function warte(p, fn, ms, arg) {
  for (var i = 0; i < ms / 100; i++) { if (await p.evaluate(fn, arg)) return true; await p.waitForTimeout(100); }
  return false;
}
var BOT = "clearInterval(window.__bot); window.__bot = setInterval(function () {" +
  " var f = FF.spiel.fahrt; if (!f) return;" +
  " var C = f.fz.chassis, st = f.fz.status, a = FF.normWinkel(C.a);" +
  " var rel = FF.normWinkel(a - Math.atan(f.gelaende.steigungBei(C.x))), luft = st.radKontakte === 0 && !st.huellKontakt;" +
  " var g = true, b = false;" +
  " if (luft) { if (a > 0.25) { g = false; b = true; } else if (a < -0.25) g = true; else g = false; }" +
  " else if (rel > 0.75) { g = false; b = rel > 1.0; }" +
  " FF.spiel.setzeEingabe(g, b); }, 30);";

async function seite(browser, kind, opt) {
  var ctx = await browser.newContext(Object.assign({ viewport: { width: 844, height: 390 }, hasTouch: true }, opt || {}));
  var p = await ctx.newPage();
  p.fehler = [];
  p.on("pageerror", function (e) { p.fehler.push(e.message); });
  p.on("console", function (m) { if (m.type() === "error") p.fehler.push(m.text()); });
  await p.goto(URL + "index.html");
  await p.evaluate(function () { localStorage.clear(); });
  await p.reload(); await p.waitForTimeout(500);
  await p.click("#knopf-start"); await p.waitForTimeout(600);
  await p.click('.wahl-karte[data-online="1"]'); await p.waitForTimeout(300);
  await p.click('#online-ich [data-kind="' + kind + '"]'); await p.waitForTimeout(200);
  return p;
}

(async function () {
  var browser = await chromium.launch();
  var A = await seite(browser, "fiete"), B = await seite(browser, "jonte", { viewport: { width: 390, height: 844 } });
  await foto(B, "01-lobby-leer");

  console.log("Rennen aufmachen und beitreten");
  await A.click("#knopf-online-neu"); await A.waitForTimeout(200);
  await A.click('[data-autos="gleich"]');
  await A.click(ZUFALL ? '#online-welten [data-zufall]' : '#online-welten [data-welt="0"]');      // --zufall: Zufallsstrecke + Zufallsauto, bei jedem Start neu
  await foto(A, "02-neues-rennen");
  await A.click("#knopf-online-aufmachen");
  pruef(await warte(A, function () { return !document.getElementById("online-raum").hidden; }, 4000), "A ist im Rennraum");
  await foto(A, "03-raum-wartet");
  pruef(await warte(B, function () { return document.querySelectorAll(".online-rennen").length > 0; }, 6000), "B sieht das offene Rennen");
  await foto(B, "04-lobby-mit-rennen");
  await B.click(".online-rennen");
  pruef(await warte(B, function () { return !document.getElementById("online-raum").hidden && !document.getElementById("knopf-online-bereit").disabled; }, 5000), "B ist im Raum, Bereit-Knopf aktiv");
  pruef(await warte(A, function () { return !document.getElementById("knopf-online-bereit").disabled; }, 5000), "A sieht B (Bereit-Knopf aktiv)");
  await foto(A, "05-raum-zu-zweit");
  pruef(await A.evaluate(function () { return document.getElementById("online-paar").textContent.indexOf("Jonte") >= 0; }), "A sieht Jontes Namen");

  console.log("Bereit → Würfel → Ampel");
  await A.click("#knopf-online-bereit"); await B.click("#knopf-online-bereit");
  pruef(await warte(B, function () { return document.getElementById("online-auto-wuerfeln").classList.contains("offen"); }, 4000), "B: Auto-Würfel läuft");
  await A.waitForTimeout(2000);
  await foto(B, "06-auto-wuerfel");
  pruef(await warte(A, function () { return FF.spiel.modus === "fahrt" && FF.spiel.fahrt; }, ZUFALL ? 16000 : 11000), "A fährt");
  pruef(await warte(B, function () { return FF.spiel.modus === "fahrt" && FF.spiel.fahrt; }, 8000), "B fährt");
  var fzA = await A.evaluate(function () { return FF.spiel.fahrt.def.id; }), fzB = await B.evaluate(function () { return FF.spiel.fahrt.def.id; });
  pruef(fzA === fzB, "beide fahren dasselbe Zufallsauto (" + fzA + ")");
  // Gleichzeitiges LOS: Zeitpunkt messen, an dem die Fahrzeit zu laufen beginnt
  var losA = A.evaluate(function () { return new Promise(function (ok) { var i = setInterval(function () { if (FF.spiel.fahrt && FF.spiel.fahrt.zeit > 0) { clearInterval(i); ok(Date.now()); } }, 5); }); });
  var losB = B.evaluate(function () { return new Promise(function (ok) { var i = setInterval(function () { if (FF.spiel.fahrt && FF.spiel.fahrt.zeit > 0) { clearInterval(i); ok(Date.now()); } }, 5); }); });
  var la = await losA, lb = await losB;
  pruef(Math.abs(la - lb) < 250, "LOS fast gleichzeitig (Abstand " + Math.abs(la - lb) + " ms)");
  await A.evaluate(BOT); await B.evaluate(BOT);
  await A.waitForTimeout(4000);
  var g = await A.evaluate(function () { var gg = FF.spiel.geist; return gg ? { n: gg.obj.aufnahme.proben.length, x: gg.obj.fz.chassis.x, name: gg.name } : null; });
  pruef(g && g.n > 20 && g.x > 3, "A sieht Jontes Geist fahren (" + (g && g.n) + " Proben, x = " + (g && g.x.toFixed(1)) + ", " + (g && g.name) + ")");
  await foto(A, "07-rennen-mit-geist");
  await foto(B, "07b-rennen-mit-geist");

  console.log("Ziel und Siegerehrung");
  await A.evaluate(function () { var f = FF.spiel.fahrt, x = f.gelaende.ziel - 3; FF.Physik.setzePose(f.fz, x, f.gelaende.hoeheBei(x) + 1.2, 0); f.fz.chassis.vx = 8; });
  pruef(await warte(A, function () { return document.getElementById("online-warten").classList.contains("offen"); }, 5000), "A wartet auf B");
  await foto(A, "08-warten");
  await B.waitForTimeout(1500);
  await B.evaluate(function () { var f = FF.spiel.fahrt, x = f.gelaende.ziel - 3; FF.Physik.setzePose(f.fz, x, f.gelaende.hoeheBei(x) + 1.2, 0); f.fz.chassis.vx = 8; });
  pruef(await warte(B, function () { return document.getElementById("online-ergebnis").classList.contains("offen"); }, 6000), "B: Siegerehrung");
  pruef(await warte(A, function () { return document.getElementById("online-ergebnis").classList.contains("offen"); }, 6000), "A: Siegerehrung");
  var tA = await A.textContent("#online-ergebnis-titel"), tB = await B.textContent("#online-ergebnis-titel");
  pruef(/Du gewinnst/.test(tA) && /Fiete gewinnt/.test(tB), "Sieger stimmt überein: A „" + tA + "“, B „" + tB + "“");
  await foto(A, "09-ergebnis-a"); await foto(B, "09b-ergebnis-b");

  if (ZUFALL) {
    console.log("Zufall: zweites Rennen mit neuer Strecke");
    var s1 = await A.evaluate(function () { return FF.spiel.fahrt.weltIndex + ":" + FF.spiel.fahrt.stufe; }).catch(function () { return "?"; });
    var s1b = await B.evaluate(function () { return FF.spiel.fahrt.weltIndex + ":" + FF.spiel.fahrt.stufe; }).catch(function () { return "?"; });
    pruef(s1 === s1b, "beide fuhren dieselbe Zufallsstrecke (" + s1 + ")");
    await A.evaluate("clearInterval(window.__bot)"); await B.evaluate("clearInterval(window.__bot)");
    await A.click("#knopf-online-nochmal"); await B.click("#knopf-online-nochmal");
    await A.waitForTimeout(600);
    pruef(await A.evaluate(function () { return document.getElementById("online-raum-strecke").textContent.indexOf("Zufallsstrecke") >= 0; }), "Raum zeigt „Zufallsstrecke“");
    await A.click("#knopf-online-bereit"); await B.click("#knopf-online-bereit");
    pruef(await warte(A, function () { return document.getElementById("online-walze-titel").textContent.indexOf("Strecke") >= 0 && document.getElementById("online-auto-wuerfeln").classList.contains("offen"); }, 5000), "A: Strecken-Würfel läuft zuerst");
    await foto(A, "11-strecken-wuerfel");
    pruef(await warte(A, function () { return FF.spiel.modus === "fahrt" && FF.spiel.fahrt && FF.spiel.fahrt.zeit < 1; }, 16000), "A fährt Rennen 2");
    pruef(await warte(B, function () { return FF.spiel.modus === "fahrt" && FF.spiel.fahrt && FF.spiel.fahrt.zeit < 1; }, 16000), "B fährt Rennen 2");
    var s2 = await A.evaluate(function () { return FF.spiel.fahrt.weltIndex + ":" + FF.spiel.fahrt.stufe; }), s2b = await B.evaluate(function () { return FF.spiel.fahrt.weltIndex + ":" + FF.spiel.fahrt.stufe; });
    pruef(s2 === s2b && s2 !== s1, "Rennen 2: beide dieselbe NEUE Strecke (" + s1 + " → " + s2 + ")");
    await A.evaluate(function () { FF.spiel.zurueckZumMenue && FF.spiel.zurueckZumMenue(); }).catch(function () {});
    pruef(!A.fehler.length && !B.fehler.length, "keine JS-Fehler " + JSON.stringify(A.fehler.concat(B.fehler)));
    await browser.close();
    console.log(fehler ? "\n" + fehler + " Fehler" : "\nAlles gut ✓");
    process.exit(fehler ? 1 : 0);
  }
  console.log("Nochmal und Verlassen");
  await A.evaluate("clearInterval(window.__bot)"); await B.evaluate("clearInterval(window.__bot)");
  await A.click("#knopf-online-nochmal"); await B.click("#knopf-online-nochmal");
  pruef(await warte(A, function () { return !document.getElementById("online-raum").hidden && document.getElementById("online-stand").textContent.indexOf("1 : 0") >= 0; }, 3000), "A wieder im Raum, Stand 1 : 0");
  await foto(A, "10-raum-nochmal");
  await B.click("#online-raum-raus");
  pruef(await warte(A, function () { return document.getElementById("online-paar").textContent.indexOf("Warte auf einen Mitspieler") >= 0; }, 5000), "A merkt, dass B gegangen ist");
  pruef(await warte(B, function () { return !document.getElementById("online-lobby").hidden && document.querySelectorAll(".online-rennen").length > 0; }, 6000), "Rennen von A ist für B wieder offen in der Liste");
  await A.click("#online-raum-raus");
  pruef(await warte(B, function () { return document.querySelectorAll(".online-rennen").length === 0; }, 6000), "nach dem Verlassen von A ist die Liste leer");

  pruef(!A.fehler.length && !B.fehler.length, "keine JS-Fehler " + JSON.stringify(A.fehler.concat(B.fehler)));
  await browser.close();
  console.log(fehler ? "\n" + fehler + " Fehler" : "\nAlles gut ✓");
  process.exit(fehler ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
