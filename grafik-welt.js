/* ===========================================================================
   Fiete Flitzer – grafik-welt.js
   ---------------------------------------------------------------------------
   Alles, was die WELT malt (aus grafik.js herausgelöst, damit neue Welten
   leichter zu bauen sind): Himmel mit Sonne, Mond, Lichtstrahlen; Wolken;
   Hintergrund in drei Ebenen mit Silhouetten (KULISSE); Höhlendecke; Boden
   mit welttypischen Details; Pfützen; Hüpfpilze; Wetter-Teilchen; die
   Dunkelheit im Nachtwald.

   Wird NACH grafik.js geladen und nutzt dessen Helfer (FF.Grafik.hilfe).
   grafik.js ruft die Funktionen über FF.GrafikWelt in zeichneSzene auf.
   Fahrzeuge, Fiete und Jonte, Münzen, Partikel und Instrumente: grafik.js.
   =========================================================================== */

var FF = globalThis.FF = globalThis.FF || {};

(function () {
  "use strict";

  var H = FF.Grafik.hilfe;
  var sx = H.sx, sy = H.sy, weltX = H.weltX, mische = H.mische, hell = H.hell, dunkel = H.dunkel, sichtbereich = H.sichtbereich;

  /* =========================================================================
     1) HIMMEL, SONNE, WOLKEN, BERGE, HÖHLENDECKE
     ========================================================================= */
  /* Himmelsverlauf: entweder hier gemalt oder – schneller – als CSS-Hintergrund
     hinter dem durchsichtigen Canvas (himmelPerCss, siehe himmelCss()). */
  function himmelCss(welt, kopf) {
    var verlauf = "linear-gradient(" + (kopf ? "to top, " : "") + welt.farben.himmel[0] + ", " + welt.farben.himmel[1] + ")";
    // Vulkaninsel: Glühen am Horizont gleich im CSS-Hintergrund (kostet dann keine Malzeit)
    if (welt.zelt) return "linear-gradient(#14060f, #14060f)";   // background-image: eine nackte Farbe wäre ungültig, der Himmel der vorigen Welt bliebe stehen. Zirkus: die Zeltwand malt zeichneZelt (mit Parallaxe, nicht bildschirmfest)
    if (welt.sonne === "glut") return "radial-gradient(ellipse 70% 45% at 60% 62%, rgba(255,120,60,0.4), rgba(255,90,40,0)), " + verlauf;
    return verlauf;
  }
  function zeichneHimmel(ctx, K, welt, zeit, perCss) {
    var f = welt.farben;
    if (perCss) {
      ctx.clearRect(0, 0, K.b, K.h);
    } else {
      var gr = ctx.createLinearGradient(0, 0, 0, K.h);
      gr.addColorStop(0, f.himmel[0]);
      gr.addColorStop(1, f.himmel[1]);
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, K.b, K.h);
    }

    var r = Math.min(K.b, K.h) * 0.09;
    var x = K.b * 0.8, y = K.h * 0.3;
    if (welt.scheinwerfer) zeichneScheinwerfer(ctx, K, zeit);
    if (welt.sonne === "sonne") {
      if (welt.sonnenArt && SONNEN[welt.sonnenArt]) SONNEN[welt.sonnenArt](ctx, x, y, r, zeit);
      else sonneMalen(ctx, x, y, r, zeit, welt.sonnenDeko);
    } else if (welt.sonne === "wolkig") {
      // Regen: die Sonne lugt hinter einer dicken Regenwolke hervor
      sonneMalen(ctx, x + r * 0.7, y - r * 0.45, r * 0.85, zeit);
      ctx.fillStyle = "#9aa8bf";
      wolkeMalen(ctx, x - r * 0.2, y + r * 0.25, r * 4.2);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      wolkeMalen(ctx, x - r * 0.4, y + r * 0.05, r * 2.6);
    } else if (welt.sonne === "lichtstrahlen") {
      // Unter Wasser: Licht fällt in Bahnen von der Oberfläche herein, die Oberfläche glitzert
      // Jede Bahn hat eine feste Nummer j (weltfest) – keine springenden Bahnen beim Umlauf
      var lAbst = K.b * 0.18, lOff = himmelVersatz(K, 0.03) - K.b * 0.08;
      for (var j = Math.floor((lOff - K.b * 0.1 - K.h * 0.5) / lAbst); j * lAbst - lOff < K.b + K.b * 0.06; j++) {
        var ls = ((j % 6) + 6) % 6;
        var lx = j * lAbst - lOff + Math.sin(zeit * 0.3 + ls * 1.7) * K.b * 0.03;
        var lb = K.b * (0.03 + 0.025 * ((ls * 7) % 3));
        ctx.fillStyle = "rgba(220,250,255," + (0.07 + 0.05 * Math.sin(zeit * 0.7 + ls * 2.1)) + ")";
        ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx + lb, 0); ctx.lineTo(lx + lb * 2.2 + K.h * 0.35, K.h * 0.85); ctx.lineTo(lx + K.h * 0.35, K.h * 0.85); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = "rgba(235,252,255,0.45)"; ctx.lineWidth = 2;
      for (var wz = 0; wz < 2; wz++) {
        ctx.beginPath();
        for (var px = 0; px <= K.b + 20; px += 20) {
          var py = K.h * (0.025 + wz * 0.03) + Math.sin(px * 0.03 + zeit * (1.2 + wz * 0.5) + wz * 2) * 4;
          if (px === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    } else if (welt.sonne === "zweimonde") {
      // Mars: kleine, blasse Sonne und die beiden Monde Phobos und Deimos
      var mg3 = ctx.createRadialGradient(x, y, 0, x, y, r * 1.6);
      mg3.addColorStop(0, "rgba(255,250,235,0.95)"); mg3.addColorStop(0.35, "rgba(255,240,215,0.6)"); mg3.addColorStop(1, "rgba(255,230,200,0)");
      ctx.fillStyle = mg3; ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, Math.PI * 2); ctx.fill();
      [[x - K.b * 0.32, K.h * 0.16, r * 0.32, "#d9c6b6"], [x - K.b * 0.14, K.h * 0.1, r * 0.2, "#e6d7c8"]].forEach(function (m) {
        ctx.fillStyle = m[3]; ctx.beginPath(); ctx.ellipse(m[0], m[1], m[2] * 1.25, m[2], 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(120,90,70,0.3)"; ctx.beginPath(); ctx.arc(m[0] + m[2] * 0.3, m[1] - m[2] * 0.2, m[2] * 0.3, 0, Math.PI * 2); ctx.fill();
      });
    } else if (welt.sonne === "vollmond") {
      // Nacht: funkelnde Sterne und ein freundlicher, schläfriger Vollmond
      for (var st = 0; st < 60; st++) {
        var stx = zufall01(st, 3) * K.b, sty = zufall01(st, 4) * K.h * 0.55;
        ctx.fillStyle = "rgba(255,255,240," + (0.35 + 0.55 * Math.abs(Math.sin(zeit * 1.2 + st))) + ")";
        ctx.fillRect(stx, sty, 1.5 + zufall01(st, 5) * 1.5, 1.5 + zufall01(st, 5) * 1.5);
      }
      var mr = r * 1.15, mh = ctx.createRadialGradient(x, y, mr * 0.8, x, y, mr * 2.6);
      mh.addColorStop(0, "rgba(255,248,210,0.3)"); mh.addColorStop(1, "rgba(255,248,210,0)");
      ctx.fillStyle = mh; ctx.beginPath(); ctx.arc(x, y, mr * 2.6, 0, Math.PI * 2); ctx.fill();
      var mg2 = ctx.createRadialGradient(x - mr * 0.3, y - mr * 0.3, mr * 0.1, x, y, mr);
      mg2.addColorStop(0, "#fffbe6"); mg2.addColorStop(1, "#f1e2a8");
      ctx.fillStyle = mg2; ctx.beginPath(); ctx.arc(x, y, mr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(200,180,120,0.35)";
      [[-0.4, -0.35, 0.18], [0.35, 0.3, 0.14], [0.45, -0.4, 0.1]].forEach(function (k) { ctx.beginPath(); ctx.arc(x + k[0] * mr, y + k[1] * mr, k[2] * mr, 0, Math.PI * 2); ctx.fill(); });
      ctx.strokeStyle = "#a08850"; ctx.lineWidth = mr * 0.07; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(x - mr * 0.3, y - mr * 0.05, mr * 0.13, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();   // schläfrige Augen
      ctx.beginPath(); ctx.arc(x + mr * 0.3, y - mr * 0.05, mr * 0.13, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y + mr * 0.22, mr * 0.2, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    } else if (welt.sonne === "erde") {
      var eg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      eg.addColorStop(0, "#7cc8ff"); eg.addColorStop(1, "#1f5fbf");
      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = "#4caf50";
      ctx.beginPath(); ctx.ellipse(x - r * 0.25, y - r * 0.15, r * 0.35, r * 0.5, 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + r * 0.45, y + r * 0.35, r * 0.3, r * 0.22, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.beginPath(); ctx.ellipse(x + r * 0.1, y - r * 0.6, r * 0.5, r * 0.1, 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (welt.sonne === "glut" && !perCss) {
      // Vulkaninsel: rötliches Glühen am Horizont statt einer Sonne
      var hg = ctx.createRadialGradient(K.b * 0.6, K.h * 0.62, 0, K.b * 0.6, K.h * 0.62, K.b * 0.6);
      hg.addColorStop(0, "rgba(255,120,60,0.35)"); hg.addColorStop(1, "rgba(255,90,40,0)");
      ctx.fillStyle = hg; ctx.fillRect(0, 0, K.b, K.h);
    } else if (welt.sonne === "vulkan") {
      var vg = ctx.createRadialGradient(x, y + r * 2, r * 0.2, x, y + r * 2, r * 4);
      vg.addColorStop(0, "rgba(255,140,60,0.7)"); vg.addColorStop(1, "rgba(255,90,40,0)");
      ctx.fillStyle = vg; ctx.fillRect(x - r * 4, y - r * 2, r * 8, r * 8);
      ctx.fillStyle = "#3b1d2a";
      ctx.beginPath();
      ctx.moveTo(x - r * 3.2, K.h * 0.62); ctx.lineTo(x - r * 0.6, y + r * 0.8);
      ctx.lineTo(x + r * 0.6, y + r * 0.8); ctx.lineTo(x + r * 3.2, K.h * 0.62); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ff7b3a";
      ctx.beginPath(); ctx.ellipse(x, y + r * 0.8, r * 0.62, r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
      for (var q = 0; q < 4; q++) {
        var t = (zeit * 0.25 + q / 4) % 1;
        ctx.fillStyle = "rgba(90,70,80," + (0.5 * (1 - t)) + ")";
        ctx.beginPath(); ctx.arc(x + Math.sin(t * 6 + q) * r * 0.4, y + r * 0.5 - t * r * 3, r * (0.35 + t * 0.9), 0, Math.PI * 2); ctx.fill();
      }
    } else if (welt.sonne === "mondsichel") {
      // Lichthof um die helle Seite, darauf die Sichel: Umriss aus zwei Kreisbögen –
      // außen die Mondscheibe, innen der Kreis, der sie verdeckt (Schnittpunkte P1, P2)
      var gx = x - r * 0.35, gy = y + r * 0.15;
      var mg = ctx.createRadialGradient(gx, gy, r * 0.4, gx, gy, r * 2.1);
      mg.addColorStop(0, "rgba(255,236,190,0.28)"); mg.addColorStop(1, "rgba(255,236,190,0)");
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(gx, gy, r * 2.1, 0, Math.PI * 2); ctx.fill();
      var cx2 = x + r * 0.45, cy2 = y - r * 0.22, r2 = r * 0.88, dd = Math.hypot(cx2 - x, cy2 - y);
      var aa = (r * r - r2 * r2 + dd * dd) / (2 * dd), hh = Math.sqrt(r * r - aa * aa);
      var ux = (cx2 - x) / dd, uy = (cy2 - y) / dd;
      var p1x = x + aa * ux - hh * uy, p1y = y + aa * uy + hh * ux, p2x = x + aa * ux + hh * uy, p2y = y + aa * uy - hh * ux;
      ctx.fillStyle = "#fff1bf";
      ctx.beginPath();
      ctx.arc(x, y, r, Math.atan2(p1y - y, p1x - x), Math.atan2(p2y - y, p2x - x), false);
      ctx.arc(cx2, cy2, r2, Math.atan2(p2y - cy2, p2x - cx2), Math.atan2(p1y - cy2, p1x - cx2), true);
      ctx.closePath(); ctx.fill();
    } else if (welt.sonne === "regenbogen") {
      var farben = ["#ff5b5b", "#ff9e2c", "#ffd23f", "#3cc35a", "#2f6fd6", "#8e5bd8"];
      ctx.lineWidth = r * 0.28;
      for (var j = 0; j < farben.length; j++) {
        ctx.strokeStyle = farben[j];
        ctx.globalAlpha = 0.75;
        ctx.beginPath(); ctx.arc(K.b * 0.7, K.h * 0.75, r * (5.2 - j * 0.28), Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  /* Gesicht für die Themen-Sonnen */
  function sonnenGesicht(ctx, x, y, r, farbe) {
    ctx.fillStyle = farbe || "#8a5a00";
    ctx.beginPath(); ctx.arc(x - r * 0.32, y - r * 0.12, r * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * 0.32, y - r * 0.12, r * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = farbe || "#8a5a00"; ctx.lineWidth = r * 0.08; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(x, y + r * 0.05, r * 0.38, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  }
  /* Sonnen mit eigener Form (welt.sonnenArt) */
  var SONNEN = {
    weihnacht: function (ctx, x, y, r, zeit) {          // Weihnachtswelt: freundlicher Vollmond mit Weihnachtsmann-Mütze
      var gl = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 2.6);
      gl.addColorStop(0, "rgba(255,244,200,0.45)"); gl.addColorStop(1, "rgba(255,244,200,0)");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(220,200,140,0.45)";
      [[-0.35, -0.1, 0.2], [0.3, 0.25, 0.25], [0.1, -0.45, 0.12], [-0.2, 0.45, 0.1]].forEach(function (c) { ctx.beginPath(); ctx.arc(x + c[0] * r, y + c[1] * r, c[2] * r, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = "#3a2a4a";                                                    // Gesicht
      ctx.beginPath(); ctx.arc(x - r * 0.28, y + r * 0.05, r * 0.07, 0, Math.PI * 2); ctx.arc(x + r * 0.28, y + r * 0.05, r * 0.07, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#3a2a4a"; ctx.lineWidth = r * 0.06; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(x, y + r * 0.15, r * 0.28, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
      ctx.fillStyle = "rgba(255,130,150,0.5)";
      ctx.beginPath(); ctx.arc(x - r * 0.5, y + r * 0.3, r * 0.11, 0, Math.PI * 2); ctx.arc(x + r * 0.5, y + r * 0.3, r * 0.11, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(x - r * 0.1, y - r * 0.82); ctx.rotate(-0.35);       // Mütze
      ctx.fillStyle = "#e0262f"; ctx.beginPath(); ctx.moveTo(-r * 0.85, 0); ctx.quadraticCurveTo(-r * 0.7, -r * 1.2, r * 0.55, -r * 0.85 + Math.sin(zeit * 1.5) * r * 0.05);
      ctx.lineTo(r * 0.85, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-r * 0.95, -r * 0.14, r * 1.9, r * 0.3, r * 0.15); else ctx.rect(-r * 0.95, -r * 0.14, r * 1.9, r * 0.3); ctx.fill();
      ctx.beginPath(); ctx.arc(r * 0.55, -r * 0.85 + Math.sin(zeit * 1.5) * r * 0.05, r * 0.17, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    },
    baustein: function (ctx, x, y, r) {                 // eckige Sonne aus Klemmbausteinen
      var b = r * 1.7, st = r * 0.3;
      ctx.fillStyle = "rgba(255,214,80,0.5)";
      for (var k = 0; k < 8; k++) { var w = k * Math.PI / 4; ctx.save(); ctx.translate(x + Math.cos(w) * r * 1.45, y + Math.sin(w) * r * 1.45); ctx.rotate(w); ctx.fillRect(-r * 0.18, -r * 0.12, r * 0.36, r * 0.24); ctx.restore(); }
      ctx.fillStyle = "#ffcc1a"; ctx.fillRect(x - b / 2, y - b / 2, b, b);
      ctx.fillStyle = "rgba(255,255,255,0.3)"; ctx.fillRect(x - b / 2, y - b / 2, b, b * 0.15);
      ctx.fillStyle = "#ffcc1a"; for (k = 0; k < 4; k++) ctx.fillRect(x - b / 2 + (k + 0.2) * b / 4, y - b / 2 - st * 0.45, b / 4 * 0.6, st * 0.45);
      ctx.strokeStyle = "rgba(160,110,0,0.5)"; ctx.lineWidth = Math.max(1, r * 0.04); ctx.strokeRect(x - b / 2, y - b / 2, b, b);
      ctx.fillStyle = "#8a5a00"; ctx.fillRect(x - r * 0.42, y - r * 0.25, r * 0.18, r * 0.18); ctx.fillRect(x + r * 0.24, y - r * 0.25, r * 0.18, r * 0.18);
      ctx.fillRect(x - r * 0.4, y + r * 0.22, r * 0.8, r * 0.12); ctx.fillRect(x - r * 0.5, y + r * 0.1, r * 0.12, r * 0.14); ctx.fillRect(x + r * 0.38, y + r * 0.1, r * 0.12, r * 0.14);
    },
    lolli: function (ctx, x, y, r, zeit) {             // Lolli-Sonne mit Spirale
      ctx.strokeStyle = "#f4f6fb"; ctx.lineWidth = r * 0.18; ctx.beginPath(); ctx.moveTo(x, y + r); ctx.lineTo(x + r * 0.5, y + r * 2.6); ctx.stroke();
      ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.arc(x, y, r * 1.05, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#ff6fb5"; ctx.lineWidth = r * 0.16; ctx.beginPath();
      for (var t = 0; t < 1; t += 0.02) { var w = t * 4 * Math.PI + zeit * 0.4, rr = r * t; if (t === 0) ctx.moveTo(x + Math.cos(w) * rr, y + Math.sin(w) * rr); else ctx.lineTo(x + Math.cos(w) * rr, y + Math.sin(w) * rr); }
      ctx.stroke();
      sonnenGesicht(ctx, x, y, r * 0.8, "#7a3060");
    },
    zahnrad: function (ctx, x, y, r, zeit) {           // Zahnrad-Sonne, dreht sich langsam
      ctx.save(); ctx.translate(x, y); ctx.rotate(zeit * 0.3);
      ctx.fillStyle = "#ffcc33"; ctx.beginPath();
      for (var i = 0; i < 24; i++) { var a = i * Math.PI / 12, rr = i % 2 ? r * 1.05 : r * 1.32; ctx.lineTo(Math.cos(a - 0.12) * rr, Math.sin(a - 0.12) * rr); ctx.lineTo(Math.cos(a + 0.12) * rr, Math.sin(a + 0.12) * rr); }
      ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.fillStyle = "#ffe27a"; ctx.beginPath(); ctx.arc(x, y, r * 0.95, 0, Math.PI * 2); ctx.fill();
      sonnenGesicht(ctx, x, y, r);
    },
    sonnenblume: function (ctx, x, y, r, zeit) {       // Sonnenblume als Sonne
      ctx.save(); ctx.translate(x, y); ctx.rotate(zeit * 0.1);
      for (var i = 0; i < 16; i++) { ctx.rotate(Math.PI / 8); ctx.fillStyle = i % 2 ? "#ffcc1a" : "#ffb300"; ctx.beginPath(); ctx.ellipse(r * 1.2, 0, r * 0.5, r * 0.2, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = "#7a4a1a"; ctx.beginPath(); ctx.arc(x, y, r * 0.85, 0, Math.PI * 2); ctx.fill();
      sonnenGesicht(ctx, x, y, r * 0.85, "#ffd27a");
    },
    pixel: function (ctx, x, y, r, zeit) {             // Datenwelt: Sonne aus Pixeln mit Ladekreis drumherum
      var halo = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.1);
      halo.addColorStop(0, "rgba(255,226,120,0.35)"); halo.addColorStop(1, "rgba(70,240,255,0)");
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, r * 2.1, 0, Math.PI * 2); ctx.fill();
      var n = 11, c = r * 2.1 / n, x0 = x - n * c / 2, y0 = y - n * c / 2;
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
        var dx = (i + 0.5 - n / 2), dy = (j + 0.5 - n / 2), d = Math.sqrt(dx * dx + dy * dy);
        if (d > n / 2) continue;
        ctx.fillStyle = d > n / 2 - 1 ? "#ffb300" : (dx + dy < -3 ? "#fff1a8" : "#ffd23f");
        ctx.fillRect(Math.floor(x0 + i * c), Math.floor(y0 + j * c), Math.ceil(c) + 0.5, Math.ceil(c) + 0.5);
      }
      ctx.fillStyle = "#8a5a00";                                     // Pixel-Gesicht
      [[3, 4], [7, 4], [3, 7], [4, 8], [5, 8], [6, 8], [7, 7]].forEach(function (q) { ctx.fillRect(x0 + q[0] * c, y0 + q[1] * c, c, c); });
      var akt = Math.floor(zeit * 8) % 12;                           // Ladekreis: ein Punkt leuchtet, die davor verblassen
      for (var k = 0; k < 12; k++) {
        var w = k / 12 * Math.PI * 2 - Math.PI / 2, a = 1 - ((akt - k + 12) % 12) / 12;
        ctx.fillStyle = "rgba(70,240,255," + (0.15 + 0.8 * a * a) + ")";
        var q2 = c * 0.9;
        ctx.fillRect(x + Math.cos(w) * r * 1.55 - q2 / 2, y + Math.sin(w) * r * 1.55 - q2 / 2, q2, q2);
      }
    },
    glas: function (ctx, x, y, r, zeit) {              // Sonne aus Glas mit Facetten
      ctx.fillStyle = "rgba(255,240,170,0.45)";
      for (var i = 0; i < 8; i++) { var w = i * Math.PI / 4 + zeit * 0.1; ctx.beginPath(); ctx.moveTo(x + Math.cos(w - 0.15) * r * 1.1, y + Math.sin(w - 0.15) * r * 1.1); ctx.lineTo(x + Math.cos(w) * r * 1.8, y + Math.sin(w) * r * 1.8); ctx.lineTo(x + Math.cos(w + 0.15) * r * 1.1, y + Math.sin(w + 0.15) * r * 1.1); ctx.fill(); }
      ctx.fillStyle = "rgba(255,220,90,0.55)"; ctx.strokeStyle = "rgba(200,150,30,0.8)"; ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath(); for (i = 0; i < 8; i++) { var a = i * Math.PI / 4 + Math.PI / 8; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.beginPath(); ctx.moveTo(x - r * 0.5, y - r * 0.5); ctx.lineTo(x - r * 0.1, y - r * 0.75); ctx.stroke();
      sonnenGesicht(ctx, x, y, r, "rgba(140,90,0,0.85)");
    }
  };

  /* Freundliche Sonne mit Strahlen und Gesicht, auf Wunsch mit Zubehör
     (deko: helm, muetze, brille, bluete, krone, schal, strohhut) */
  function sonneMalen(ctx, x, y, r, zeit, deko) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(zeit * 0.15);
    ctx.fillStyle = "rgba(255, 214, 80, 0.45)";
    for (var i = 0; i < 10; i++) {
      ctx.rotate(Math.PI / 5);
      ctx.beginPath();
      ctx.moveTo(r * 1.15, -r * 0.16); ctx.lineTo(r * 1.75, 0); ctx.lineTo(r * 1.15, r * 0.16);
      ctx.fill();
    }
    ctx.restore();
    var sg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    sg.addColorStop(0, "#fff6b8"); sg.addColorStop(1, "#ffcc33");
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#8a5a00";
    ctx.beginPath(); ctx.arc(x - r * 0.32, y - r * 0.12, r * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * 0.32, y - r * 0.12, r * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#8a5a00"; ctx.lineWidth = r * 0.08; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(x, y + r * 0.05, r * 0.38, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    ctx.fillStyle = "rgba(255,120,120,0.45)";
    ctx.beginPath(); ctx.arc(x - r * 0.55, y + r * 0.2, r * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * 0.55, y + r * 0.2, r * 0.13, 0, Math.PI * 2); ctx.fill();
    if (deko === "helm") {                              // gelber Bauhelm
      ctx.fillStyle = "#ffd000"; ctx.beginPath(); ctx.arc(x, y - r * 0.35, r * 0.9, Math.PI * 1.08, Math.PI * 1.92); ctx.closePath(); ctx.fill();
      ctx.fillRect(x - r * 1.05, y - r * 0.5, r * 2.1, r * 0.16);
      ctx.fillStyle = "#e0a800"; ctx.fillRect(x - r * 0.08, y - r * 1.2, r * 0.16, r * 0.7);
    } else if (deko === "muetze") {                     // Winter-Bommelmütze
      ctx.fillStyle = "#e8453c"; ctx.beginPath(); ctx.arc(x, y - r * 0.3, r * 0.92, Math.PI * 1.1, Math.PI * 1.9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.fillRect(x - r * 0.95, y - r * 0.55, r * 1.9, r * 0.22);
      ctx.beginPath(); ctx.arc(x, y - r * 1.22, r * 0.22, 0, Math.PI * 2); ctx.fill();
    } else if (deko === "brille") {                     // coole Sonnenbrille
      ctx.fillStyle = "#1e2c52";
      ctx.beginPath(); ctx.ellipse(x - r * 0.33, y - r * 0.12, r * 0.25, r * 0.18, 0, 0, Math.PI * 2); ctx.ellipse(x + r * 0.33, y - r * 0.12, r * 0.25, r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(x - r * 0.1, y - r * 0.17, r * 0.2, r * 0.06);
      ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.fillRect(x - r * 0.45, y - r * 0.2, r * 0.1, r * 0.05);
    } else if (deko === "bluete") {                     // Hawaii-Blüte hinterm Ohr
      ctx.fillStyle = "#ff4f8a";
      for (var b = 0; b < 5; b++) { var wb = b * Math.PI * 2 / 5; ctx.beginPath(); ctx.arc(x + r * 0.75 + Math.cos(wb) * r * 0.2, y - r * 0.6 + Math.sin(wb) * r * 0.2, r * 0.16, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = "#ffe27a"; ctx.beginPath(); ctx.arc(x + r * 0.75, y - r * 0.6, r * 0.1, 0, Math.PI * 2); ctx.fill();
    } else if (deko === "krone") {                      // goldene Krone
      ctx.fillStyle = "#ffd23f"; ctx.strokeStyle = "#c9962a"; ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath(); ctx.moveTo(x - r * 0.6, y - r * 0.75); ctx.lineTo(x - r * 0.7, y - r * 1.3); ctx.lineTo(x - r * 0.3, y - r * 1.0); ctx.lineTo(x, y - r * 1.45);
      ctx.lineTo(x + r * 0.3, y - r * 1.0); ctx.lineTo(x + r * 0.7, y - r * 1.3); ctx.lineTo(x + r * 0.6, y - r * 0.75); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#e8453c"; ctx.beginPath(); ctx.arc(x, y - r * 0.95, r * 0.08, 0, Math.PI * 2); ctx.fill();
    } else if (deko === "schal") {                      // Herbstschal, flattert
      ctx.fillStyle = "#d9532b"; ctx.fillRect(x - r * 0.8, y + r * 0.65, r * 1.6, r * 0.25);
      ctx.beginPath(); ctx.moveTo(x - r * 0.6, y + r * 0.85); ctx.lineTo(x - r * 1.4, y + r * (1.1 + Math.sin(zeit * 3) * 0.15)); ctx.lineTo(x - r * 1.35, y + r * 1.35); ctx.lineTo(x - r * 0.4, y + r * 0.95); ctx.fill();
      ctx.fillStyle = "#ffd23f"; ctx.fillRect(x - r * 0.3, y + r * 0.65, r * 0.12, r * 0.25); ctx.fillRect(x + r * 0.2, y + r * 0.65, r * 0.12, r * 0.25);
    } else if (deko === "strohhut") {                   // Strohhut mit rotem Band und einem Halm im Mund
      ctx.fillStyle = "#f2cf6a"; ctx.beginPath(); ctx.ellipse(x, y - r * 0.62, r * 1.35, r * 0.24, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - r * 0.65, y - r * 0.62); ctx.quadraticCurveTo(x - r * 0.7, y - r * 1.35, x, y - r * 1.38);
      ctx.quadraticCurveTo(x + r * 0.7, y - r * 1.35, x + r * 0.65, y - r * 0.62); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#e8453c"; ctx.fillRect(x - r * 0.66, y - r * 0.86, r * 1.32, r * 0.16);
      ctx.strokeStyle = "#d9a83a"; ctx.lineWidth = Math.max(1, r * 0.04);
      ctx.beginPath(); ctx.ellipse(x, y - r * 0.62, r * 1.35, r * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = "#e9c24e"; ctx.lineWidth = Math.max(1, r * 0.06);
      ctx.beginPath(); ctx.moveTo(x + r * 0.2, y + r * 0.3); ctx.lineTo(x + r * 0.9, y + r * 0.05); ctx.stroke();
    }
  }
  /* Wolke aus drei Ellipsen, Breite w, Farbe = aktuelles fillStyle */
  function wolkeMalen(ctx, x, y, w) {
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, w * 0.22, 0, 0, Math.PI * 2);
    ctx.ellipse(x - w * 0.22, y - w * 0.08, w * 0.24, w * 0.2, 0, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.15, y - w * 0.14, w * 0.28, w * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function zeichneWolken(ctx, K, welt, zeit) {
    if (welt.sonne === "erde" || welt.decke || welt.unterwasser) return;
    var gross = welt.wetter === "regen" ? 1.9 : 1;           // Regen: dicke Wolken
    var breite = K.b + 400;
    var farbe = welt.farben.wolken || (welt.id === "vulkan" ? "rgba(120,90,100,0.55)" : "rgba(255,255,255,0.85)");
    for (var i = 0; i < 6; i++) {
      var basis = i * 337 + 60;
      var x = ((basis - himmelVersatz(K, 0.06) + zeit * 8 * (1 + i % 3 * 0.3)) % breite + breite) % breite - 200;
      var y = K.h * (0.08 + (i * 0.137) % 0.3);
      var w = (60 + (i * 53) % 70) * gross;
      if (welt.wolkenStil === "keine" || (welt.wolkenStil === "wenige" && i % 3)) continue;
      ctx.fillStyle = farbe;
      if (welt.wolkenStil === "baustein") {             // Wolke aus weißen Klemmbausteinen: 4 + 3 + 1 Steine
        var sl = w * 0.22, sh = sl * 0.42;               // Steinlänge, Steinhöhe
        [[-2, 0], [-1, 0], [0, 0], [1, 0], [-1.5, 1], [-0.5, 1], [0.5, 1], [-0.5, 2]].forEach(function (q) {
          var bx = x + q[0] * sl, by = y - q[1] * sh;
          ctx.fillStyle = "#ffffff"; ctx.fillRect(bx, by - sh, sl, sh);
          ctx.fillRect(bx + sl * 0.18, by - sh * 1.3, sl * 0.24, sh * 0.3);     // Noppen
          ctx.fillRect(bx + sl * 0.58, by - sh * 1.3, sl * 0.24, sh * 0.3);
          ctx.fillStyle = "rgba(160,190,225,0.55)";                            // Fuge und Schatten unten
          ctx.fillRect(bx + sl - 1, by - sh, 1, sh); ctx.fillRect(bx, by - sh * 0.18, sl, sh * 0.18);
        });
      } else if (welt.wolkenStil === "glas") {          // Wolke als Glaskontur
        ctx.fillStyle = "rgba(255,255,255,0.35)"; wolkeMalen(ctx, x, y, w);
        ctx.strokeStyle = "rgba(90,160,210,0.6)"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(x, y, w * 0.5, w * 0.22, 0, 0, Math.PI * 2); ctx.stroke();
      } else if (welt.wolkenStil === "dampf") {         // bunte Dampfwolken der Fabrik
        ctx.fillStyle = ["rgba(255,190,220,0.8)", "rgba(190,225,255,0.8)", "rgba(255,235,170,0.8)"][i % 3]; wolkeMalen(ctx, x, y, w);
      } else if (welt.wolkenStil === "pixel") {         // Datenwelt: Wolke aus Pixel-Quadraten (wie in alten Computerspielen)
        var pq = Math.round(w * 0.11), px0 = Math.round(x - pq * 4), py0 = Math.round(y);
        ["..XXX...", ".XXXXXX.", "XXXXXXXX"].forEach(function (zeile, zr) {
          for (var zc = 0; zc < zeile.length; zc++) if (zeile[zc] === "X") ctx.fillRect(px0 + zc * pq, py0 + (zr - 2) * pq, pq, pq);
        });
        ctx.fillStyle = "rgba(200,250,255,0.35)"; ctx.fillRect(px0 + 2 * pq, py0 - 2 * pq, pq * 3, Math.max(1, pq * 0.25));
      } else if (welt.wolkenStil === "zuckerwatte") {   // Zuckerwatte: rosa, flauschig
        ctx.fillStyle = i % 2 ? "rgba(255,190,225,0.9)" : "rgba(230,200,255,0.9)";
        for (var z = 0; z < 6; z++) { ctx.beginPath(); ctx.arc(x + (z - 2.5) * w * 0.17, y - Math.sin(z * 1.3) * w * 0.08, w * (0.14 + 0.04 * (z % 2)), 0, Math.PI * 2); ctx.fill(); }
      } else wolkeMalen(ctx, x, y, w);
    }
  }

  /* Hintergrund: drei Ebenen mit Parallaxe. Die hinterste verschwimmt im Dunst
     (Farbe zum Horizont hin gemischt). Auf den Ebenen stehen je Welt eigene
     Silhouetten (welt.kulisse = [hinten, mitte, vorn]): Wald, Tannen, Tafelberge,
     Stadt, Kräne, Gipfel, Vulkane, Dschungel, Dinos, Riesenräder … – fest an
     Positionen der Ebene (Zufall aus der Nummer), nur einfache Flächen. */
  var KULISSE = {
    weihnachtstannen: { abst: 11, male: function (ctx, x, y, s, R, f, zeit, k) {
      // Weihnachtswelt: Tannen mit schimmernden Lichterketten (bunte Lichter blinken leise)
      var licht = [];
      for (var i = 0; i < 4; i++) {
        var h = s * (0.4 + 0.45 * R()), b = h * 0.3, xx = x + (i - 1.5) * s * 0.17, tiers = 3 + Math.floor(h / s * 3);
        ctx.beginPath(); ctx.moveTo(xx - b, y + 2);
        for (var t = 0; t < tiers; t++) { var yy = y - h * (t + 1) / tiers, bb = b * (1 - (t + 1) / tiers) * 0.95; ctx.lineTo(xx - bb - b * 0.18, yy + h / tiers * 0.35); ctx.lineTo(xx - bb * 0.4, yy + h / tiers * 0.35); }
        ctx.lineTo(xx, y - h - s * 0.02);
        for (t = tiers - 1; t >= 0; t--) { yy = y - h * (t + 1) / tiers; bb = b * (1 - (t + 1) / tiers) * 0.95; ctx.lineTo(xx + bb * 0.4, yy + h / tiers * 0.35); ctx.lineTo(xx + bb + b * 0.18, yy + h / tiers * 0.35); }
        ctx.lineTo(xx + b, y + 2); ctx.closePath(); ctx.fill();
        for (t = 0; t < 5; t++) licht.push([xx + (R() - 0.5) * b * (1 - (0.2 + 0.6 * R())) * 1.5, y - h * (0.12 + 0.75 * R()), R()]);
      }
      var cols = ["#ff6b6b", "#ffd86a", "#7fe0ff", "#ffa8ee", "#a8ffb4"], alt = ctx.fillStyle;
      licht.forEach(function (l, j) {
        ctx.globalAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(zeit * (1.5 + 2 * l[2]) + j * 2.3 + k));
        ctx.fillStyle = cols[j % cols.length]; ctx.beginPath(); ctx.arc(l[0], l[1], Math.max(1, s * 0.012), 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1; ctx.fillStyle = alt;
    } },
    zuckerwelt: { abst: 20, male: function (ctx, x, y, s, R, f, zeit, k) {
      // Weihnachtswelt: riesige Zuckerstangen und Lollis, dazu ein Lebkuchenhaus mit warmem Licht
      var alt = ctx.fillStyle, art = Math.floor(R() * 3);
      if (art === 0) {                                              // drei Zuckerstangen
        ctx.strokeStyle = ctx.fillStyle; ctx.lineCap = "round";
        for (var i = 0; i < 3; i++) {
          var h = s * (0.4 + 0.3 * R()), r = s * 0.09, xx = x + (i - 1) * s * 0.3;
          ctx.lineWidth = s * 0.05; ctx.beginPath(); ctx.moveTo(xx, y + 2); ctx.lineTo(xx, y - h); ctx.arc(xx + r, y - h, r, Math.PI, 0); ctx.stroke();
          ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.lineWidth = s * 0.018;
          for (var q = 0; q < 7; q++) { var yy = y - h * q / 7; ctx.beginPath(); ctx.moveTo(xx - s * 0.025, yy + s * 0.02); ctx.lineTo(xx + s * 0.025, yy - s * 0.02); ctx.stroke(); }
          ctx.strokeStyle = ctx.fillStyle;
        }
      } else if (art === 1) {                                       // Lollis auf Stielen
        for (i = 0; i < 3; i++) {
          var hl = s * (0.35 + 0.3 * R()), rl = s * (0.09 + 0.04 * R()), xl = x + (i - 1) * s * 0.28;
          ctx.fillRect(xl - s * 0.008, y - hl, s * 0.016, hl + 2);
          ctx.beginPath(); ctx.arc(xl, y - hl - rl, rl, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.lineWidth = s * 0.012; ctx.beginPath();
          for (var a = 0; a < 12; a += 0.2) ctx.lineTo(xl + Math.cos(a) * rl * a / 12, y - hl - rl + Math.sin(a) * rl * a / 12);
          ctx.stroke();
        }
      } else {                                                      // Lebkuchenhaus mit schneebedecktem Dach und leuchtendem Fenster
        var b = s * (0.26 + 0.08 * R()), hh = b * 0.8;
        ctx.fillRect(x - b, y - hh, b * 2, hh + 2);
        ctx.beginPath(); ctx.moveTo(x - b * 1.2, y - hh); ctx.lineTo(x, y - hh - b * 0.8); ctx.lineTo(x + b * 1.2, y - hh); ctx.closePath(); ctx.fill();
        ctx.fillRect(x + b * 0.45, y - hh - b * 0.95, b * 0.25, b * 0.5);
        ctx.fillStyle = f.fenster || "#ffd66a"; ctx.globalAlpha = 0.75 + 0.2 * Math.sin(zeit * 2.2 + k * 3);
        ctx.fillRect(x - b * 0.65, y - hh * 0.8, b * 0.5, b * 0.5); ctx.fillRect(x + b * 0.2, y - hh * 0.8, b * 0.45, b * 0.45);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.beginPath(); ctx.moveTo(x - b * 1.2, y - hh); ctx.lineTo(x, y - hh - b * 0.8); ctx.lineTo(x + b * 1.2, y - hh); ctx.lineTo(x + b * 1.0, y - hh); ctx.lineTo(x, y - hh - b * 0.62); ctx.lineTo(x - b * 1.0, y - hh); ctx.fill();
      }
      ctx.fillStyle = alt; ctx.strokeStyle = alt;
    } },
    wald: { abst: 14, male: function (ctx, x, y, s, R) {
      for (var i = 0; i < 5; i++) { var r = s * (0.12 + 0.1 * R()); ctx.beginPath(); ctx.arc(x + (i - 2) * s * 0.2, y - s * (0.12 + 0.2 * R()), r, 0, Math.PI * 2); ctx.fill(); }
    } },
    tannen: { abst: 10, male: function (ctx, x, y, s, R) {
      for (var i = 0; i < 4; i++) {
        var h = s * (0.35 + 0.4 * R()), b = h * 0.28, xx = x + (i - 1.5) * s * 0.16;
        ctx.beginPath(); ctx.moveTo(xx - b, y + 2); ctx.lineTo(xx, y - h); ctx.lineTo(xx + b, y + 2); ctx.fill();
      }
    } },
    tafelberg: { abst: 34, male: function (ctx, x, y, s, R) {
      var b = s * (0.8 + 0.8 * R()), h = s * (0.4 + 0.35 * R()), st = s * 0.08;
      ctx.beginPath(); ctx.moveTo(x - b, y + 2); ctx.lineTo(x - b * 0.7, y - h * 0.55); ctx.lineTo(x - b * 0.62, y - h * 0.55);
      ctx.lineTo(x - b * 0.55, y - h); ctx.lineTo(x + b * 0.45, y - h); ctx.lineTo(x + b * 0.5, y - h + st); ctx.lineTo(x + b * 0.7, y - h * 0.4); ctx.lineTo(x + b, y + 2); ctx.fill();
    } },
    stadt: { abst: 16, male: function (ctx, x, y, s, R) {
      for (var i = 0; i < 5; i++) {
        var b = s * (0.1 + 0.12 * R()), h = s * (0.25 + 0.75 * R()), xx = x + (i - 2) * s * 0.2;
        ctx.fillRect(xx - b / 2, y - h, b, h + 2);
        if (R() < 0.3) ctx.fillRect(xx - 1, y - h - s * 0.12, 2, s * 0.12);   // Antenne
      }
    } },
    kran: { abst: 30, male: function (ctx, x, y, s, R) {
      var h = s * (0.9 + 0.5 * R()), a = s * (0.5 + 0.4 * R());
      ctx.fillRect(x - s * 0.03, y - h, s * 0.06, h + 2);
      ctx.fillRect(x - a * 0.35, y - h, a * 1.35, s * 0.04);
      ctx.fillRect(x + a * 0.9, y - h, s * 0.012, h * 0.35);
      ctx.beginPath(); ctx.moveTo(x - s * 0.03, y - h); ctx.lineTo(x, y - h - s * 0.12); ctx.lineTo(x + s * 0.03, y - h); ctx.fill();
    } },
    gipfel: { abst: 26, male: function (ctx, x, y, s, R, f) {
      var h = s * (0.7 + 0.6 * R()), b = h * (0.8 + 0.4 * R()), sp = (R() - 0.5) * b * 0.4;
      ctx.beginPath(); ctx.moveTo(x - b, y + 2); ctx.lineTo(x + sp - b * 0.1, y - h * 0.8); ctx.lineTo(x + sp, y - h); ctx.lineTo(x + sp + b * 0.15, y - h * 0.85); ctx.lineTo(x + b, y + 2); ctx.fill();
      if (f.schnee) {
        var alt = ctx.fillStyle; ctx.fillStyle = f.schnee;
        ctx.beginPath(); ctx.moveTo(x + sp - b * 0.1 * 1.3, y - h * 0.74); ctx.lineTo(x + sp, y - h); ctx.lineTo(x + sp + b * 0.15 * 1.3, y - h * 0.8);
        ctx.lineTo(x + sp + b * 0.06, y - h * 0.76); ctx.lineTo(x + sp - b * 0.02, y - h * 0.82); ctx.closePath(); ctx.fill();
        ctx.fillStyle = alt;
      }
    } },
    vulkan: { abst: 40, male: function (ctx, x, y, s, R, f, zeit, k) {
      var h = s * (0.75 + 0.7 * R()), b = h * (1.1 + 0.5 * R()), kr = b * (0.12 + 0.06 * R()), aktiv = R() < 0.7;
      ctx.beginPath(); ctx.moveTo(x - b, y + 2); ctx.quadraticCurveTo(x - kr * 1.8, y - h * 0.7, x - kr, y - h);
      ctx.lineTo(x + kr, y - h); ctx.quadraticCurveTo(x + kr * 1.8, y - h * 0.7, x + b, y + 2); ctx.fill();
      if (!aktiv) return;
      var alt = ctx.fillStyle;
      var gl = ctx.createRadialGradient(x, y - h, 0, x, y - h, kr * 3.5);
      gl.addColorStop(0, "rgba(255,150,60,0.75)"); gl.addColorStop(1, "rgba(255,90,40,0)");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y - h, kr * 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ff8a3a"; ctx.beginPath(); ctx.ellipse(x, y - h, kr * 0.9, kr * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      for (var q = 0; q < 3; q++) {                                    // Rauchwolken steigen auf
        var t = (zeit * 0.12 + q / 3 + k * 0.37) % 1;
        ctx.fillStyle = "rgba(70,55,60," + (0.45 * (1 - t)) + ")";
        ctx.beginPath(); ctx.arc(x + Math.sin(t * 4 + k) * kr + t * s * 0.4, y - h - t * s * 0.9, kr * (0.8 + t * 2.2), 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = alt;
    } },
    dschungel: { abst: 12, male: function (ctx, x, y, s, R) {
      for (var i = 0; i < 2; i++) {
        var h = s * (0.5 + 0.5 * R()), xx = x + (i - 0.5) * s * 0.4;
        ctx.fillRect(xx - s * 0.02, y - h, s * 0.04, h + 2);
        ctx.beginPath(); ctx.ellipse(xx, y - h, s * (0.2 + 0.12 * R()), s * 0.1, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(xx - s * 0.1, y - h + s * 0.05, s * 0.14, s * 0.07, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(x, y, s * 0.25, Math.PI, 0); ctx.fill();
    } },
    brachio: { abst: 48, male: function (ctx, x, y, s, R) {
      var u = s * (0.9 + 0.4 * R()), r = R() < 0.5 ? 1 : -1;
      ctx.save(); ctx.translate(x, y); ctx.scale(r, 1);
      ctx.beginPath();
      ctx.moveTo(-u * 0.85, -u * 0.3); ctx.quadraticCurveTo(-u * 0.3, -u * 0.75, u * 0.28, -u * 0.6);
      ctx.quadraticCurveTo(u * 0.45, -u * 0.8, u * 0.52, -u * 1.0); ctx.quadraticCurveTo(u * 0.6, -u * 1.06, u * 0.7, -u * 1.0);
      ctx.lineTo(u * 0.58, -u * 0.92); ctx.quadraticCurveTo(u * 0.45, -u * 0.6, u * 0.32, -u * 0.38);
      ctx.lineTo(u * 0.32, 2); ctx.lineTo(u * 0.2, 2); ctx.lineTo(u * 0.18, -u * 0.32); ctx.lineTo(-u * 0.2, -u * 0.32);
      ctx.lineTo(-u * 0.22, 2); ctx.lineTo(-u * 0.34, 2); ctx.lineTo(-u * 0.38, -u * 0.34); ctx.closePath(); ctx.fill();
      ctx.restore();
    } },
    zelte: { abst: 40, male: function (ctx, x, y, s, R) {       // Zirkuszelte: Spitzdach mit Fähnchen
      var b = s * (0.5 + 0.35 * R()), hD = s * (0.3 + 0.2 * R()), hW = s * 0.22;
      ctx.beginPath(); ctx.moveTo(x - b, y + 2); ctx.lineTo(x - b, y - hW); ctx.quadraticCurveTo(x - b * 0.4, y - hW - hD * 0.5, x, y - hW - hD);
      ctx.quadraticCurveTo(x + b * 0.4, y - hW - hD * 0.5, x + b, y - hW); ctx.lineTo(x + b, y + 2); ctx.closePath(); ctx.fill();
      ctx.fillRect(x - s * 0.008, y - hW - hD - s * 0.12, s * 0.016, s * 0.12);
      ctx.beginPath(); ctx.moveTo(x, y - hW - hD - s * 0.12); ctx.lineTo(x + s * 0.08, y - hW - hD - s * 0.09); ctx.lineTo(x, y - hW - hD - s * 0.06); ctx.fill();
    } },
    riesenrad: { abst: 46, male: function (ctx, x, y, s, R) {
      var r = s * (0.45 + 0.2 * R()), cy = y - r - s * 0.12, alt = ctx.strokeStyle;
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(1.5, s * 0.02);
      ctx.beginPath(); ctx.arc(x, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); for (var i = 0; i < 8; i++) { var w = i * Math.PI / 4; ctx.moveTo(x, cy); ctx.lineTo(x + Math.cos(w) * r, cy + Math.sin(w) * r); } ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - r * 0.6, y + 2); ctx.lineTo(x, cy); ctx.lineTo(x + r * 0.6, y + 2); ctx.stroke();
      for (i = 0; i < 8; i++) { var w2 = i * Math.PI / 4; ctx.fillRect(x + Math.cos(w2) * r - s * 0.03, cy + Math.sin(w2) * r, s * 0.06, s * 0.05); }
      ctx.strokeStyle = alt;
    } },
    bonbon: { abst: 16, male: function (ctx, x, y, s, R) {
      for (var i = 0; i < 2; i++) {
        var h = s * (0.4 + 0.5 * R()), xx = x + (i - 0.5) * s * 0.35, r = s * (0.1 + 0.06 * R());
        ctx.fillRect(xx - s * 0.015, y - h, s * 0.03, h + 2);
        ctx.beginPath(); ctx.arc(xx, y - h, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(x, y, s * 0.22, Math.PI, 0); ctx.fill();
    } },
    wolkenberg: { abst: 22, male: function (ctx, x, y, s, R) {
      for (var i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x + (i - 1.5) * s * 0.22, y - s * (0.1 + 0.15 * R()), s * (0.15 + 0.1 * R()), 0, Math.PI * 2); ctx.fill(); }
    } },
    dorf: { abst: 30, male: function (ctx, x, y, s, R, f) {
      // Häuser mit Giebeldach, manchmal ein Kirchturm; nachts leuchten Fenster (f.fenster)
      var alt = ctx.fillStyle, n = 2 + Math.floor(R() * 2), fenster = [];
      for (var i = 0; i < n; i++) {
        var b = s * (0.16 + 0.08 * R()), h = s * (0.13 + 0.09 * R()), xx = x + (i - (n - 1) / 2) * s * 0.28;
        ctx.fillRect(xx - b / 2, y - h, b, h + 2);
        ctx.beginPath(); ctx.moveTo(xx - b * 0.62, y - h + 1); ctx.lineTo(xx, y - h - b * 0.48); ctx.lineTo(xx + b * 0.62, y - h + 1); ctx.fill();
        if (R() < 0.4) ctx.fillRect(xx + b * 0.18, y - h - b * 0.45, b * 0.1, b * 0.3);              // Schornstein
        fenster.push([xx - b * 0.3, y - h * 0.68, b * 0.17], [xx + b * 0.12, y - h * 0.68, b * 0.17]);
      }
      if (R() < 0.35) {
        var tx = x + s * 0.42, th = s * 0.42, tb = s * 0.07;
        ctx.fillRect(tx - tb / 2, y - th, tb, th + 2);
        ctx.beginPath(); ctx.moveTo(tx - tb * 0.7, y - th + 1); ctx.lineTo(tx, y - th - s * 0.16); ctx.lineTo(tx + tb * 0.7, y - th + 1); ctx.fill();
        fenster.push([tx - tb * 0.2, y - th * 0.8, tb * 0.4]);
      }
      ctx.fillStyle = f.fenster || hell(alt, 0.16);
      fenster.forEach(function (fe) { if (!f.fenster || R() < 0.7) ctx.fillRect(fe[0], fe[1], fe[2], fe[2] * 1.1); });
      ctx.fillStyle = alt;
    } },
    zaun: { abst: 9, male: function (ctx, x, y, s, R) {
      // Gartenzaun-Stück aus Latten mit Spitze (Riesengarten: riesig im Hintergrund)
      var n = 6 + Math.floor(R() * 3), b = s * 0.05, h = s * (0.32 + 0.05 * R()), abst = s * 0.085;
      for (var i = 0; i < n; i++) {
        var xx = x + (i - (n - 1) / 2) * abst;
        ctx.beginPath(); ctx.moveTo(xx - b / 2, y + 2); ctx.lineTo(xx - b / 2, y - h); ctx.lineTo(xx, y - h - b * 0.7); ctx.lineTo(xx + b / 2, y - h); ctx.lineTo(xx + b / 2, y + 2); ctx.fill();
      }
      ctx.fillRect(x - n * abst / 2, y - h * 0.8, n * abst, b * 0.6);
      ctx.fillRect(x - n * abst / 2, y - h * 0.3, n * abst, b * 0.6);
    } },
    riesenblumen: { abst: 16, male: function (ctx, x, y, s, R) {
      var n = 1 + Math.floor(R() * 2);
      for (var i = 0; i < n; i++) {
        var h = s * (0.6 + 0.6 * R()), xx = x + (i - (n - 1) / 2) * s * 0.4, r = s * (0.07 + 0.05 * R());
        ctx.fillRect(xx - s * 0.012, y - h, s * 0.024, h + 2);
        ctx.beginPath(); ctx.ellipse(xx - s * 0.06, y - h * 0.4, s * 0.07, s * 0.025, -0.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();
        for (var k = 0; k < 8; k++) { var w = k * Math.PI / 4; ctx.moveTo(xx + Math.cos(w) * r * 1.5 + r * 0.6, y - h + Math.sin(w) * r * 1.5); ctx.arc(xx + Math.cos(w) * r * 1.5, y - h + Math.sin(w) * r * 1.5, r * 0.6, 0, Math.PI * 2); }
        ctx.arc(xx, y - h, r, 0, Math.PI * 2); ctx.fill();
      }
    } },
    halme: { abst: 5, male: function (ctx, x, y, s, R) {
      for (var i = 0; i < 4; i++) {
        var h = s * (0.3 + 0.6 * R()), xx = x + (i - 1.5) * s * 0.07, b = s * 0.022, k = (R() - 0.4) * s * 0.2;
        ctx.beginPath(); ctx.moveTo(xx - b, y + 2); ctx.quadraticCurveTo(xx - b * 0.5, y - h * 0.6, xx + k, y - h); ctx.quadraticCurveTo(xx + b * 0.5, y - h * 0.55, xx + b, y + 2); ctx.fill();
      }
    } },
    windrad: { abst: 55, male: function (ctx, x, y, s, R, f, zeit, k) {
      // Windräder drehen sich mit dem Wind (Richtung und Tempo: windPhase)
      var h = s * (1.0 + 0.4 * R()), b = s * 0.035, l = h * 0.42, w0 = windPhase * (0.8 + 0.4 * R()) + k * 1.3;
      ctx.beginPath(); ctx.moveTo(x - b, y + 2); ctx.lineTo(x - b * 0.45, y - h); ctx.lineTo(x + b * 0.45, y - h); ctx.lineTo(x + b, y + 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + b * 0.4, y - h, b * 1.4, b * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      for (var i = 0; i < 3; i++) {
        var w = w0 + i * Math.PI * 2 / 3, cx = x, cy = y - h;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(w + 1.57) * b * 0.5, cy + Math.sin(w + 1.57) * b * 0.5);
        ctx.lineTo(cx + Math.cos(w) * l, cy + Math.sin(w) * l);
        ctx.lineTo(cx + Math.cos(w - 1.57) * b * 0.5, cy + Math.sin(w - 1.57) * b * 0.5); ctx.fill();
      }
    } },
    riff: { abst: 12, male: function (ctx, x, y, s, R) {
      // Korallenstöcke und Felsen
      ctx.beginPath(); ctx.ellipse(x, y, s * (0.22 + 0.15 * R()), s * (0.1 + 0.08 * R()), 0, Math.PI, 0); ctx.fill();
      var alt = ctx.strokeStyle; ctx.strokeStyle = ctx.fillStyle; ctx.lineCap = "round";
      for (var i = 0; i < 2; i++) {
        var xx = x + (i - 0.5) * s * 0.25, h = s * (0.2 + 0.3 * R());
        ctx.lineWidth = s * 0.03;
        ctx.beginPath(); ctx.moveTo(xx, y); ctx.lineTo(xx, y - h);
        ctx.moveTo(xx, y - h * 0.5); ctx.lineTo(xx - s * 0.08, y - h * 0.8); ctx.moveTo(xx, y - h * 0.6); ctx.lineTo(xx + s * 0.09, y - h * 0.95); ctx.stroke();
      }
      ctx.strokeStyle = alt;
    } },
    wrack: { abst: 70, male: function (ctx, x, y, s, R) {
      // versunkenes Segelschiff, schräg im Sand
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.12 + (R() - 0.5) * 0.1);
      var b = s * 0.8, h = s * 0.22;
      ctx.beginPath(); ctx.moveTo(-b, -h); ctx.lineTo(b * 0.85, -h * 1.1); ctx.lineTo(b, -h * 1.5); ctx.lineTo(b * 0.7, h * 0.3); ctx.lineTo(-b * 0.8, h * 0.3); ctx.closePath(); ctx.fill();
      ctx.fillRect(-b * 0.15, -h - s * 0.55, s * 0.03, s * 0.55);
      ctx.fillRect(-b * 0.4, -h - s * 0.4, s * 0.4, s * 0.025);
      ctx.fillRect(b * 0.35, -h - s * 0.35, s * 0.025, s * 0.35);
      ctx.restore();
    } },
    tang: { abst: 6, male: function (ctx, x, y, s, R, f, zeit, k) {
      var alt = ctx.strokeStyle; ctx.strokeStyle = ctx.fillStyle; ctx.lineCap = "round"; ctx.lineWidth = Math.max(2, s * 0.025);
      for (var i = 0; i < 3; i++) {
        var h = s * (0.25 + 0.55 * R()), xx = x + (i - 1) * s * 0.07, ph = R() * 6;
        ctx.beginPath(); ctx.moveTo(xx, y + 2);
        for (var t = 0.1; t <= 1.001; t += 0.15) ctx.lineTo(xx + Math.sin(t * 5 + ph + zeit * 1.1 + k) * s * 0.04 * t, y - h * t);
        ctx.stroke();
      }
      ctx.strokeStyle = alt;
    } },
    fabrik: { abst: 34, male: function (ctx, x, y, s, R, f, zeit, k) {
      // Fabrikhalle mit Sägezahndach und Schornstein, aus dem bunter Dampf steigt
      var b = s * (0.7 + 0.4 * R()), h = s * (0.25 + 0.12 * R()), n = 3 + Math.floor(R() * 2), alt = ctx.fillStyle;
      ctx.fillRect(x - b / 2, y - h, b, h + 2);
      ctx.beginPath(); ctx.moveTo(x - b / 2, y - h + 1);
      for (var i = 0; i < n; i++) { var x0 = x - b / 2 + b * i / n; ctx.lineTo(x0, y - h - s * 0.1); ctx.lineTo(x0 + b / n, y - h + 1); }
      ctx.fill();
      var kx = x + b * (0.2 + 0.2 * R()), kh = h + s * (0.3 + 0.15 * R());
      ctx.fillRect(kx - s * 0.03, y - kh, s * 0.06, kh);
      var farben = ["rgba(255,140,180,", "rgba(140,200,255,", "rgba(255,220,120,"];
      for (var q = 0; q < 3; q++) {
        var t = (zeit * 0.15 + q / 3 + k * 0.29) % 1;
        ctx.fillStyle = farben[(q + k) % 3] + (0.55 * (1 - t)) + ")";
        ctx.beginPath(); ctx.arc(kx + t * s * 0.35, y - kh - t * s * 0.6, s * (0.04 + t * 0.1), 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = alt;
    } },
    zahnraeder: { abst: 26, male: function (ctx, x, y, s, R, f, zeit, k) {
      // zwei ineinandergreifende Zahnräder auf Gestellen, die sich drehen
      var r1 = s * (0.16 + 0.08 * R()), r2 = r1 * (0.55 + 0.2 * R()), h = s * (0.35 + 0.25 * R());
      ctx.fillRect(x - s * 0.02, y - h, s * 0.04, h + 2);
      zahnrad(ctx, x, y - h, r1, 10, zeit * 0.8 * (k % 2 ? 1 : -1));
      zahnrad(ctx, x + (r1 + r2) * 0.92, y - h + r1 * 0.3, r2, 6, -zeit * 0.8 * r1 / r2 * (k % 2 ? 1 : -1));
    } },
    station: { abst: 40, male: function (ctx, x, y, s, R, f) {
      // Module der Raumstation: Zylinder, Verbindungsröhren, Solarflügel, Antennen, Lichter
      var n = 2 + Math.floor(R() * 2), alt = ctx.fillStyle, licht = [];
      for (var i = 0; i < n; i++) {
        var b = s * (0.22 + 0.12 * R()), h = s * (0.14 + 0.1 * R()), xx = x + (i - (n - 1) / 2) * s * 0.36, yy = y - s * (0.05 + 0.25 * R());
        ctx.fillRect(xx - b / 2, yy - h, b, h);
        ctx.beginPath(); ctx.arc(xx - b / 2, yy - h / 2, h / 2, Math.PI / 2, Math.PI * 1.5); ctx.arc(xx + b / 2, yy - h / 2, h / 2, -Math.PI / 2, Math.PI / 2); ctx.fill();
        ctx.fillRect(xx - s * 0.015, yy, s * 0.03, y - yy + 2);
        licht.push([xx, yy - h / 2]);
      }
      ctx.fillRect(x - n * s * 0.18, y - s * 0.2, n * s * 0.36, s * 0.02);
      var px = x + n * s * 0.2, py = y - s * 0.45;                    // Solarflügel
      for (var k = 0; k < 3; k++) ctx.fillRect(px + k * s * 0.09, py, s * 0.08, s * 0.16);
      ctx.fillRect(x - s * 0.01, y - s * 0.7, s * 0.02, s * 0.5);
      ctx.fillStyle = f.fenster || "#7af0ff";
      licht.forEach(function (l) { for (var k2 = -1; k2 <= 1; k2++) ctx.fillRect(l[0] + k2 * s * 0.06 - s * 0.012, l[1] - s * 0.012, s * 0.024, s * 0.024); });
      ctx.fillStyle = alt;
    } },
    glastuerme: { abst: 22, male: function (ctx, x, y, s, R) {
      // durchsichtige Glastürme mit Lichtkante
      var alt = ctx.fillStyle, n = 1 + Math.floor(R() * 3);
      for (var i = 0; i < n; i++) {
        var b = s * (0.08 + 0.08 * R()), h = s * (0.4 + 0.7 * R()), xx = x + (i - (n - 1) / 2) * s * 0.22;
        ctx.globalAlpha = 0.55; ctx.fillStyle = alt;
        ctx.beginPath(); ctx.moveTo(xx - b, y + 2); ctx.lineTo(xx - b, y - h); ctx.lineTo(xx, y - h - b * 0.8); ctx.lineTo(xx + b, y - h); ctx.lineTo(xx + b, y + 2); ctx.fill();
        ctx.globalAlpha = 0.7; ctx.fillStyle = "#ffffff"; ctx.fillRect(xx - b * 0.7, y - h, b * 0.18, h);
      }
      ctx.globalAlpha = 1; ctx.fillStyle = alt;
    } },
    bausteine: { abst: 18, male: function (ctx, x, y, s, R) {
      // Türme und Mauern aus Klemmbausteinen (Silhouette mit Noppen)
      var n = 1 + Math.floor(R() * 3), hs = s * 0.07;
      for (var i = 0; i < n; i++) {
        var b = s * (0.12 + 0.12 * R()), lagen = 2 + Math.floor(R() * 7), xx = x + (i - (n - 1) / 2) * s * 0.3;
        ctx.fillRect(xx - b / 2, y - lagen * hs, b, lagen * hs + 2);
        for (var k = 0; k < 3; k++) ctx.fillRect(xx - b / 2 + (k + 0.2) * b / 3, y - lagen * hs - hs * 0.3, b / 3 * 0.55, hs * 0.3);
      }
    } },
    spukhaus: { abst: 60, male: function (ctx, x, y, s, R, f) {
      // schiefes Spukhaus mit Türmchen auf einem Hügel, ein paar Fenster leuchten
      var alt = ctx.fillStyle, b = s * 0.45, h = s * 0.35;
      ctx.beginPath(); ctx.ellipse(x, y + 2, b * 1.4, s * 0.12, 0, Math.PI, 0); ctx.fill();
      ctx.save(); ctx.translate(x, y - s * 0.08); ctx.rotate((R() - 0.5) * 0.08);
      ctx.fillRect(-b / 2, -h, b, h);
      ctx.beginPath(); ctx.moveTo(-b * 0.62, -h); ctx.lineTo(-b * 0.1, -h - s * 0.22); ctx.lineTo(b * 0.62, -h); ctx.fill();
      ctx.fillRect(b * 0.25, -h - s * 0.3, s * 0.08, s * 0.32);
      ctx.beginPath(); ctx.moveTo(b * 0.2, -h - s * 0.3); ctx.lineTo(b * 0.25 + s * 0.04, -h - s * 0.45); ctx.lineTo(b * 0.25 + s * 0.12, -h - s * 0.3); ctx.fill();
      ctx.fillStyle = f.fenster || "#ffd27a";
      [[-0.3, -0.75], [0.12, -0.75], [-0.3, -0.35], [0.12, -0.35]].forEach(function (p) { if (R() < 0.6) ctx.fillRect(p[0] * b, p[1] * h, b * 0.16, h * 0.18); });
      ctx.restore(); ctx.fillStyle = alt;
    } },
    burg: { abst: 70, male: function (ctx, x, y, s, R, f) {
      // Burg mit Türmen und Zinnen, Fähnchen
      var alt = ctx.fillStyle, b = s * (0.6 + 0.3 * R()), h = s * 0.35, z = s * 0.04;
      ctx.fillRect(x - b / 2, y - h, b, h + 2);
      for (var k = 0; k < 7; k++) if (k % 2 === 0) ctx.fillRect(x - b / 2 + k * b / 7, y - h - z, b / 7, z);
      [-1, 1].forEach(function (sd) {
        var tx = x + sd * b / 2, th = h * 1.6, tb = s * 0.12;
        ctx.fillRect(tx - tb / 2, y - th, tb, th + 2);
        ctx.beginPath(); ctx.moveTo(tx - tb * 0.65, y - th); ctx.lineTo(tx, y - th - s * 0.16); ctx.lineTo(tx + tb * 0.65, y - th); ctx.fill();
        ctx.fillRect(tx - s * 0.005, y - th - s * 0.28, s * 0.01, s * 0.12);
        ctx.fillStyle = "#e8453c"; ctx.fillRect(tx, y - th - s * 0.28, s * 0.07, s * 0.04); ctx.fillStyle = alt;
      });
      ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.beginPath(); ctx.arc(x, y + 2, s * 0.08, Math.PI, 0); ctx.fill(); ctx.fillStyle = alt;
    } },
    hof: { abst: 48, male: function (ctx, x, y, s, R) {
      // Bauernhof: Scheune mit Mansarddach, daneben ein Silo, manchmal ein kleines Haus
      var b = s * (0.42 + 0.12 * R()), h = s * 0.24, dh = s * 0.16;
      ctx.fillRect(x - b / 2, y - h, b, h + 2);
      ctx.beginPath(); ctx.moveTo(x - b * 0.56, y - h + 1); ctx.lineTo(x - b * 0.36, y - h - dh * 0.6); ctx.lineTo(x, y - h - dh);
      ctx.lineTo(x + b * 0.36, y - h - dh * 0.6); ctx.lineTo(x + b * 0.56, y - h + 1); ctx.fill();
      var sx0 = x + b * 0.5 + s * 0.08, sb = s * 0.1, sh = s * (0.42 + 0.1 * R());
      ctx.fillRect(sx0 - sb / 2, y - sh, sb, sh + 2);
      ctx.beginPath(); ctx.arc(sx0, y - sh, sb / 2, Math.PI, 0); ctx.fill();
      if (R() < 0.5) {
        var hx = x - b * 0.5 - s * 0.16, hb2 = s * 0.18, hh = s * 0.13;
        ctx.fillRect(hx - hb2 / 2, y - hh, hb2, hh + 2);
        ctx.beginPath(); ctx.moveTo(hx - hb2 * 0.62, y - hh + 1); ctx.lineTo(hx, y - hh - hb2 * 0.5); ctx.lineTo(hx + hb2 * 0.62, y - hh + 1); ctx.fill();
      }
      var alt = ctx.fillStyle;                                    // Tor als helleres X
      ctx.strokeStyle = hell(alt, 0.18); ctx.lineWidth = Math.max(1, s * 0.012);
      ctx.strokeRect(x - b * 0.16, y - h * 0.75, b * 0.32, h * 0.75);
      ctx.beginPath(); ctx.moveTo(x - b * 0.16, y - h * 0.75); ctx.lineTo(x + b * 0.16, y); ctx.moveTo(x + b * 0.16, y - h * 0.75); ctx.lineTo(x - b * 0.16, y); ctx.stroke();
    } },
    weide: { abst: 11, male: function (ctx, x, y, s, R) {
      // Weidezaun (Pfosten mit zwei Latten), dahinter manchmal ein Schwein oder eine Kuh
      var n = 4, abst = s * 0.16, b = s * 0.025, h = s * 0.2;
      for (var i = 0; i < n; i++) ctx.fillRect(x + (i - (n - 1) / 2) * abst - b / 2, y - h, b, h + 2);
      ctx.fillRect(x - n * abst / 2, y - h * 0.85, n * abst, b * 0.8);
      ctx.fillRect(x - n * abst / 2, y - h * 0.45, n * abst, b * 0.8);
      var t = R();
      if (t < 0.45) {                                             // Schwein (Silhouette mit Ringelschwanz)
        var px = x + (R() - 0.5) * s * 0.3, py = y - s * 0.02, u = s * 0.14;
        ctx.beginPath(); ctx.ellipse(px, py - u * 0.55, u * 0.7, u * 0.38, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(px + u * 0.65, py - u * 0.65, u * 0.28, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(px + u * 0.55, py - u * 0.85); ctx.lineTo(px + u * 0.68, py - u * 1.1); ctx.lineTo(px + u * 0.8, py - u * 0.85); ctx.fill();
        ctx.fillRect(px + u * 0.82, py - u * 0.72, u * 0.18, u * 0.2);
        [-0.4, -0.15, 0.2, 0.42].forEach(function (lx) { ctx.fillRect(px + lx * u, py - u * 0.3, u * 0.12, u * 0.32); });
        ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(1, u * 0.07);
        ctx.beginPath(); ctx.arc(px - u * 0.78, py - u * 0.62, u * 0.1, 0, Math.PI * 1.7); ctx.stroke();
      } else if (t < 0.7) {                                       // Kuh
        var cx = x + (R() - 0.5) * s * 0.3, cu = s * 0.2;
        ctx.fillRect(cx - cu * 0.6, y - cu * 0.8, cu * 1.2, cu * 0.45);
        [-0.55, -0.35, 0.35, 0.5].forEach(function (lx) { ctx.fillRect(cx + lx * cu, y - cu * 0.4, cu * 0.09, cu * 0.42); });
        ctx.beginPath(); ctx.ellipse(cx + cu * 0.72, y - cu * 0.82, cu * 0.2, cu * 0.15, 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(cx + cu * 0.62, y - cu * 1.02, cu * 0.05, cu * 0.12); ctx.fillRect(cx + cu * 0.8, y - cu * 1.02, cu * 0.05, cu * 0.12);
      }
    } },
    obstreihen: { abst: 7, male: function (ctx, x, y, s, R) {
      // Plantage: Bäume in Reihen, runde Kronen auf kurzen Stämmen, mit ein paar Früchten
      var h = s * (0.26 + 0.05 * R()), r = s * (0.13 + 0.03 * R()), alt = ctx.fillStyle;
      ctx.fillRect(x - s * 0.015, y - h * 0.55, s * 0.03, h * 0.55 + 2);
      ctx.beginPath(); ctx.arc(x, y - h * 0.55 - r * 0.7, r, 0, Math.PI * 2); ctx.arc(x - r * 0.6, y - h * 0.55 - r * 0.35, r * 0.7, 0, Math.PI * 2);
      ctx.arc(x + r * 0.6, y - h * 0.55 - r * 0.35, r * 0.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = mische(alt, ["#e8453c", "#ffc83f", "#b0122a", "#7a4fb0", "#ff9a1f"][Math.floor(R() * 5)], 0.55);
      for (var i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x + (R() - 0.5) * r * 1.8, y - h * 0.55 - r * (0.2 + R() * 1.1), Math.max(1, r * 0.13), 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = alt;
    } },
    roehren: { abst: 26, male: function (ctx, x, y, s, R) {
      // verrückte Rohrleitungen: Bögen, Spiralen und Schlaufen als Silhouette
      var alt = ctx.strokeStyle, d = s * 0.05;
      ctx.strokeStyle = ctx.fillStyle; ctx.lineCap = "round"; ctx.lineWidth = d;
      var art = Math.floor(R() * 3), h = s * (0.35 + 0.3 * R());
      ctx.beginPath();
      if (art === 0) {                                            // hoch, Looping, runter
        var r = s * 0.12;
        ctx.moveTo(x - s * 0.25, y + 2); ctx.lineTo(x - s * 0.25, y - h); ctx.arc(x - s * 0.25 + r, y - h, r, Math.PI, Math.PI * 3);
        ctx.quadraticCurveTo(x + s * 0.2, y - h, x + s * 0.25, y + 2);
      } else if (art === 1) {                                     // Schlange
        ctx.moveTo(x - s * 0.3, y + 2);
        for (var t = 0; t <= 1; t += 0.05) ctx.lineTo(x - s * 0.3 + s * 0.6 * t, y - h * Math.sin(Math.PI * t) - Math.sin(t * 18) * s * 0.04);
      } else {                                                    // Spirale nach oben
        for (var u = 0; u <= 1; u += 0.02) { var w = u * Math.PI * 6; ctx.lineTo(x + Math.sin(w) * s * 0.12, y + 2 - h * u); }
      }
      ctx.stroke();
      ctx.strokeStyle = alt;
    } },
    server: { abst: 20, male: function (ctx, x, y, s, R, f, zeit, k) {
      // Datenwelt: Server-Schränke mit Lüftungsschlitzen und blinkenden Lämpchen
      var alt = ctx.fillStyle, n = 1 + Math.floor(R() * 3), lampen = [];
      for (var i = 0; i < n; i++) {
        var b = s * (0.16 + 0.06 * R()), h = s * (0.45 + 0.45 * R()), xx = x + (i - (n - 1) / 2) * s * 0.24;
        ctx.fillStyle = alt; ctx.fillRect(xx - b / 2, y - h, b, h + 2);
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        for (var e = 1; e * s * 0.07 < h - s * 0.04; e++) ctx.fillRect(xx - b * 0.4, y - h + e * s * 0.07, b * 0.8, Math.max(1, s * 0.008));
        for (e = 0; e < 3; e++) if (R() < 0.8) lampen.push([xx + b * 0.32, y - h + (e + 0.6) * s * 0.07 + s * 0.02, R()]);
      }
      ctx.fillStyle = f.fenster || "#46f0ff";
      lampen.forEach(function (l, j) {
        ctx.globalAlpha = 0.35 + 0.65 * (Math.sin(zeit * (2 + 3 * l[2]) + j * 1.7 + k) > -0.2 ? 1 : 0);
        ctx.fillRect(l[0] - s * 0.012, l[1] - s * 0.012, s * 0.024, s * 0.024);
      });
      ctx.globalAlpha = 1; ctx.fillStyle = alt;
    } },
    platine: { abst: 24, male: function (ctx, x, y, s, R, f, zeit, k) {
      // Datenwelt: riesiger Mikrochip auf Beinchen, Leiterbahnen führen nach oben zu Lötpunkten
      var alt = ctx.fillStyle, b = s * (0.28 + 0.12 * R()), h = b * (0.7 + 0.3 * R()), yb = y - s * 0.08;
      ctx.fillRect(x - b / 2, yb - h, b, h);
      for (var i = 0; i < 6; i++) {                                   // Beinchen links, rechts und unten
        var py = yb - h + (i + 0.5) * h / 6;
        ctx.fillRect(x - b / 2 - s * 0.04, py - s * 0.008, s * 0.04, s * 0.016); ctx.fillRect(x + b / 2, py - s * 0.008, s * 0.04, s * 0.016);
        ctx.fillRect(x - b / 2 + (i + 0.5) * b / 6 - s * 0.008, yb, s * 0.016, s * 0.1);
      }
      ctx.strokeStyle = alt; ctx.lineWidth = Math.max(1, s * 0.016); ctx.lineCap = "round";
      var bahnen = 2 + Math.floor(R() * 2), knoten = [];
      for (i = 0; i < bahnen; i++) {
        var bx = x - b / 3 + i * b / 3, hy = yb - h - s * (0.15 + 0.3 * R()), kx = bx + (R() - 0.5) * s * 0.3;
        ctx.beginPath(); ctx.moveTo(bx, yb - h); ctx.lineTo(bx, hy + s * 0.08); ctx.lineTo(kx, hy); ctx.stroke();
        ctx.beginPath(); ctx.arc(kx, hy, s * 0.025, 0, Math.PI * 2); ctx.fill();
        knoten.push([kx, hy]);
      }
      ctx.fillStyle = f.fenster || "#46f0ff";                          // der Chip „denkt“: Licht in der Mitte pulsiert
      ctx.globalAlpha = 0.45 + 0.35 * Math.sin(zeit * 2.5 + k);
      ctx.fillRect(x - b * 0.15, yb - h / 2 - b * 0.15, b * 0.3, b * 0.3);
      knoten.forEach(function (q, j) { ctx.globalAlpha = 0.3 + 0.5 * Math.max(0, Math.sin(zeit * 3 + j * 2 + k)); ctx.beginPath(); ctx.arc(q[0], q[1], s * 0.014, 0, Math.PI * 2); ctx.fill(); });
      ctx.globalAlpha = 1; ctx.fillStyle = alt; ctx.strokeStyle = alt;
    } },
    labor: { abst: 22, male: function (ctx, x, y, s, R) {
      // Chemiewelt: Laborregal mit Kolben, Flaschen und Reagenzgläsern (Silhouette)
      var b = s * (0.55 + 0.3 * R()), hR = s * (0.55 + 0.25 * R()), bretter = 2 + Math.floor(R() * 2), alt = ctx.fillStyle;
      ctx.fillRect(x - b, y - hR, s * 0.025, hR + 2); ctx.fillRect(x + b - s * 0.025, y - hR, s * 0.025, hR + 2);
      for (var i = 0; i < bretter; i++) {
        var yb = y - hR * (i + 1) / bretter;
        ctx.fillRect(x - b, yb, 2 * b, s * 0.022);
        for (var xx = x - b + s * 0.08; xx < x + b - s * 0.06; xx += s * (0.1 + 0.08 * R())) {
          var art = Math.floor(R() * 3), hg = s * (0.08 + 0.06 * R());
          ctx.beginPath();
          if (art === 0) { ctx.moveTo(xx - hg * 0.45, yb); ctx.lineTo(xx - hg * 0.1, yb - hg * 0.65); ctx.lineTo(xx - hg * 0.1, yb - hg); ctx.lineTo(xx + hg * 0.1, yb - hg); ctx.lineTo(xx + hg * 0.1, yb - hg * 0.65); ctx.lineTo(xx + hg * 0.45, yb); }
          else if (art === 1) { ctx.arc(xx, yb - hg * 0.32, hg * 0.32, 0, Math.PI * 2); ctx.rect(xx - hg * 0.08, yb - hg, hg * 0.16, hg * 0.5); }
          else ctx.rect(xx - hg * 0.12, yb - hg * 1.1, hg * 0.24, hg * 1.1);
          ctx.fill();
        }
      }
      ctx.fillStyle = alt;
    } },
    kolben: { abst: 28, male: function (ctx, x, y, s, R) {
      // Chemiewelt: riesige Glaskolben und Standzylinder mit Schlauch dazwischen
      var h = s * (0.5 + 0.4 * R()), b = h * 0.42, hals = h * 0.35;
      ctx.beginPath(); ctx.moveTo(x - b, y + 2); ctx.lineTo(x - b * 0.18, y - h + hals); ctx.lineTo(x - b * 0.18, y - h); ctx.lineTo(x + b * 0.18, y - h);
      ctx.lineTo(x + b * 0.18, y - h + hals); ctx.lineTo(x + b, y + 2); ctx.fill();
      var x2 = x + b * 1.9, h2 = h * (0.6 + 0.4 * R());
      ctx.fillRect(x2 - b * 0.3, y - h2, b * 0.6, h2 + 2);
      ctx.fillRect(x2 - b * 0.45, y - s * 0.03, b * 0.9, s * 0.03 + 2);
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(1, s * 0.025);
      ctx.beginPath(); ctx.moveTo(x, y - h); ctx.quadraticCurveTo((x + x2) / 2, y - h - s * 0.25, x2, y - h2); ctx.stroke();
    } },
    netz: { abst: 30, male: function (ctx, x, y, s, R, f, zeit, k) {
      // Datenwelt: Netzwerk-Knoten auf Masten, verbunden durch Leitungen, auf denen Datenpakete wandern
      var alt = ctx.fillStyle, n = 3 + Math.floor(R() * 2), P = [];
      for (var i = 0; i < n; i++) P.push([x + (i - (n - 1) / 2) * s * (0.28 + 0.1 * R()), y - s * (0.35 + 0.5 * R())]);
      ctx.strokeStyle = alt; ctx.lineWidth = Math.max(1, s * 0.014);
      ctx.beginPath();
      P.forEach(function (p, j) { ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0], y + 2); if (j) { ctx.moveTo(P[j - 1][0], P[j - 1][1]); ctx.lineTo(p[0], p[1]); } });
      if (n > 3) { ctx.moveTo(P[0][0], P[0][1]); ctx.lineTo(P[2][0], P[2][1]); }
      ctx.stroke();
      P.forEach(function (p) { ctx.beginPath(); ctx.arc(p[0], p[1], s * 0.045, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = f.fenster || "#46f0ff";
      for (i = 1; i < n; i++) {                                       // Datenpaket wandert von Knoten zu Knoten
        var u = (zeit * 0.5 + i * 0.37 + k * 0.21) % 1, a = P[i - 1], b2 = P[i];
        ctx.globalAlpha = 0.85;
        ctx.fillRect(a[0] + (b2[0] - a[0]) * u - s * 0.014, a[1] + (b2[1] - a[1]) * u - s * 0.014, s * 0.028, s * 0.028);
      }
      ctx.globalAlpha = 0.6;
      P.forEach(function (p) { ctx.beginPath(); ctx.arc(p[0], p[1], s * 0.018, 0, Math.PI * 2); ctx.fill(); });
      ctx.globalAlpha = 1; ctx.fillStyle = alt; ctx.strokeStyle = alt;
    } },
    stalagmiten: { abst: 9, male: function (ctx, x, y, s, R) {
      for (var i = 0; i < 3; i++) {
        var h = s * (0.25 + 0.6 * R()), b = s * (0.05 + 0.05 * R()), xx = x + (i - 1) * s * 0.18;
        ctx.beginPath(); ctx.moveTo(xx - b, y + 2); ctx.quadraticCurveTo(xx - b * 0.2, y - h * 0.6, xx, y - h); ctx.quadraticCurveTo(xx + b * 0.2, y - h * 0.6, xx + b, y + 2); ctx.fill();
      }
    } }
  };
  /* Zahnrad-Silhouette (Farbe = fillStyle), Loch in der Mitte */
  function zahnrad(ctx, x, y, r, n, w) {
    ctx.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var a = w + i * Math.PI / n, rr = i % 2 ? r * 0.78 : r;
      ctx.lineTo(x + Math.cos(a - 0.12) * rr, y + Math.sin(a - 0.12) * rr); ctx.lineTo(x + Math.cos(a + 0.12) * rr, y + Math.sin(a + 0.12) * rr);
    }
    ctx.closePath(); ctx.moveTo(x + r * 0.28, y); ctx.arc(x, y, r * 0.28, 0, Math.PI * 2, true); ctx.fill("evenodd");
  }
  /* Bezugshöhe der Berge: stark geglättete Geländehöhe um x (Dreiecksfenster ±120 m,
     auf einem 8-m-Raster gemerkt). Die Berge stehen „auf derselben Landschaft“: Sie
     folgen der großen Höhenlage, die Höhen-Parallaxe reagiert nur auf das Relief davor.
     Gemerkt wird nur, wenn das Fenster ganz erzeugt ist (Endlos-Modus wächst). */
  function bezugsHoehe(gel, x) {
    var M = gel._bergBezug || (gel._bergBezug = {}), RASTER = 8;
    var xEnde = gel.x0 + (gel.h.length - 1) * gel.dx;
    function wert(k) {
      if (M[k] !== undefined) return M[k];
      var xm = k * RASTER, s = 0, w = 0;
      for (var d = -120; d <= 120; d += 3) {
        var xx = Math.max(gel.x0, Math.min(xEnde, xm + d)), g = 1 - Math.abs(d) / 124;
        if (gel.wolken.length && !gel.wolkeBei(xx)) continue;     // Wolkeninseln: die Lücken zählen nicht
        s += g * gel.hoeheBei(xx); w += g;
      }
      if (xm + 120 <= xEnde) M[k] = s / w;
      return s / w;
    }
    // Catmull-Rom zwischen den Rasterpunkten: ohne Knicke, also ohne senkrechten Ruck
    var k = Math.floor(x / RASTER), t = x / RASTER - k;
    var p0 = wert(k - 1), p1 = wert(k), p2 = wert(k + 1), p3 = wert(k + 2);
    return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  }

  /* Parallaxe-Versatz in Pixeln für Himmel-Dinge (Wolken, Sterne, Vögel): mit dem
     Maßstab OHNE Tempo-Zoom – sonst springen sie beim Rein-/Rauszoomen seitlich. */
  function himmelVersatz(K, fak) { return K.x * (K.s / (K.zoom || 1)) * fak; }

  /* Hintergrund-Ebenen. Physikalisch wie eine Kamera, die an Kulissen vorbeifährt:
     - Jede Ebene ist starr: Umriss und Silhouetten hängen an festen Punkten der Ebene
       (Abtastung auf einem weltfesten Raster, nicht pro Bildschirmpixel) – beim
       Fahren verschiebt sie sich nur, nichts „schwimmt“ oder flackert.
     - Waagrecht und senkrecht dieselbe Parallaxe (fak); senkrecht nur das Relief um
       die geglättete Bezugshöhe, weich begrenzt (tanh), damit die Berge nie wegrutschen.
     - Tempo-Zoom: ferne Ebenen fast gar nicht, nahe stärker – gleichmäßig in beide
       Richtungen um den Kamera-Anker (kein Strecken nur in x).
     - Silhouetten stehen auf dem tiefsten Punkt unter ihrer Breite (nichts hängt in
       der Luft); was im Hang steckt, hat dieselbe Farbe wie der Hang.
     nurEbene: nur diese Ebene malen (für den Test werkzeuge/hintergrund.js). */
  function zeichneBerge(ctx, K, welt, zeit, gel, nurEbene) {
    var f = welt.farben, ku = welt.kulisse || [], dunst = f.himmel[1];
    // [Parallaxe, Farbe, Grundlinie, Wellenlänge, Zufall, Höhe, Silhouetten-Größe]
    // Deutlich verschieden schnell: hinten ein Zwölftel, vorn fast halb so schnell wie die Strecke
    var ebenen = [[0.08, mische(f.berge[0], dunst, 0.55), 0.46, 170, 5, 0.1, 0.2],
                  [0.2, mische(f.berge[0], dunst, 0.15), 0.54, 120, 11, 0.12, 0.17],
                  [0.42, dunkel(f.berge[1], 0.06), 0.65, 70, 23, 0.11, 0.13]];
    var zoom = K.zoom || 1, S0 = K.s / zoom;
    var ax = K.b * (K.ankerX === undefined ? 0.5 : K.ankerX), ay = K.h * (K.ankerY === undefined ? 0.5 : K.ankerY);
    var relief = gel ? K.y - bezugsHoehe(gel, K.x) : 0, GRENZE = K.h * 0.2;
    var bodenTiefst = K.h;
    if (gel) {                                       // vorderste Ebene: nur bis zum tiefsten Bodenpunkt im Bild
      var b = sichtbereich(K, gel); bodenTiefst = -Infinity;
      for (var j = b[0]; j <= b[1]; j += 4) if (!gel.wolken.length || gel.wolkeBei(gel.x0 + j * gel.dx)) bodenTiefst = Math.max(bodenTiefst, sy(K, gel.h[j]));
      bodenTiefst = Math.max(bodenTiefst, sy(K, gel.h[b[1]]));
    }
    var lagen = ebenen.map(function (E) {
      var fak = E[0], z = 1 + (zoom - 1) * Math.min(1, fak * 2), S = S0 * z;
      var V = GRENZE * Math.tanh(relief * S0 * fak * 0.7 / GRENZE);
      var gitter = E[3] / 25, stufe = welt.stufig ? K.h * 0.035 : 0, ZELLE = 1.6;   // Stufe: 1,6 m breit (≈ 2 Steine)
      function form(u) {                               // Entwurfshöhe (Pixel bei Zoom 1)
        if (stufe) u = (Math.floor(u / ZELLE) + 0.5) * ZELLE;                // Bausteine: waagrechte Stufen
        // Bausteine: ohne die feine Welle – sonst lauter einzelne Zacken statt ruhiger Stufen
        var n = FF.rauschen(u / (E[3] / 10), E[4]) + (stufe ? 0 : 0.5 * FF.rauschen(u / gitter, E[4] + 5));
        var y = K.h * E[2] - n * K.h * E[5];
        return stufe ? Math.round(y / stufe) * stufe : y;
      }
      var L = { E: E, fak: fak, z: z, S: S, gitter: gitter, stufe: stufe, punkte: [], tiefst: -Infinity };
      L.X = function (u) { return ax + (u - K.x * fak) * S; };
      L.Y = function (u) { return ay + (form(u) - ay) * z + V; };
      var u0 = K.x * fak - (ax + 2) / S, u1 = K.x * fak + (K.b - ax + 2) / S;
      var du = stufe ? ZELLE : gitter / 6;
      for (var k = Math.floor(u0 / du); k * du <= u1 + du; k++) {
        var u = k * du, y = L.Y(stufe ? u + du / 2 : u);
        if (stufe) L.punkte.push([L.X(u), y], [L.X(u + du), y]);
        else L.punkte.push([L.X(u), y]);
        L.tiefst = Math.max(L.tiefst, y);
      }
      return L;
    });
    for (var e = 0; e < lagen.length; e++) {
      if (nurEbene !== undefined && e !== nurEbene) continue;
      var L = lagen[e], E = L.E, P = L.punkte;
      var unten = nurEbene !== undefined ? K.h : e < lagen.length - 1 ? Math.min(K.h, lagen[e + 1].tiefst + 4) : Math.min(K.h, bodenTiefst + 4);
      ctx.fillStyle = E[1];
      ctx.beginPath();
      ctx.moveTo(P[0][0], unten);
      for (var i = 0; i < P.length; i++) ctx.lineTo(P[i][0], Math.min(P[i][1], unten));
      ctx.lineTo(P[P.length - 1][0], unten);
      ctx.closePath();
      ctx.fill();
      var art = KULISSE[ku[e]];
      if (!art) continue;
      var s = K.h * E[6] * (welt.kulisseGroesse || 1) * L.z, seed = E[4];
      var wl0 = K.x * L.fak + (-ax - s * 2) / L.S, wl1 = K.x * L.fak + (K.b - ax + s * 2) / L.S, hb = s * 0.22 / L.S;
      for (var k = Math.floor(wl0 / art.abst); k * art.abst <= wl1; k++) {
        if (zufall01(k, seed + 31) < 0.3) continue;
        var wx = k * art.abst + zufall01(k, seed + 32) * art.abst * 0.6;
        var x = L.X(wx), y = Math.max(L.Y(wx - hb), L.Y(wx), L.Y(wx + hb)) + s * 0.04;
        if (y > unten + s) continue;                     // steckt ganz hinter der Ebene davor
        var z = 0, R = function () { z++; return zufall01(k * 13 + z, seed + 40); };
        ctx.fillStyle = E[1];
        art.male(ctx, x, y, s, R, f, zeit, k);
      }
    }
  }

  /* Höhlendecke: Fels von oben bis gel.deckeBei(x), daran Tropfsteine, leuchtende
     Kristalle und Laternen an Seilen. Alles fest an Weltpositionen (Zufall aus x). */
  function zufall01(k, s) { var v = Math.sin(k * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); }
  var windJetzt = 0, windPhase = 0;          // Herbststurm: Wind an der Kamera (−1 … 1), Drehwinkel der Windräder
  function zeichneDecke(ctx, K, gel, welt, zeit) {
    if (!welt.decke) return;
    var f = welt.farben, x0 = weltX(K, -30), x1 = weltX(K, K.b + 30), dxs = Math.max(0.5, 12 / K.s), x;
    var yMax = -Infinity;
    for (x = x0; x <= x1 + dxs; x += dxs) yMax = Math.max(yMax, sy(K, gel.deckeBei(x)));
    if (yMax < -20) return;                                  // Decke ist gerade nicht im Bild
    var g = ctx.createLinearGradient(0, yMax, 0, Math.min(0, yMax - 6 * K.s));
    g.addColorStop(0, f.decke[0]); g.addColorStop(1, f.decke[1]);
    ctx.beginPath(); ctx.moveTo(sx(K, x0), -10);
    for (x = x0; x <= x1 + dxs; x += dxs) ctx.lineTo(sx(K, x), sy(K, gel.deckeBei(x)));
    ctx.lineTo(sx(K, x1 + dxs), -10); ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    // Gesteinsschichten
    ctx.strokeStyle = "rgba(0,0,0,0.18)"; ctx.lineWidth = Math.max(1, 0.12 * K.s);
    for (var sch = 1; sch <= 2; sch++) {
      ctx.beginPath();
      for (x = x0; x <= x1 + dxs; x += dxs) {
        var ys = sy(K, gel.deckeBei(x) + sch * 1.4 + 0.4 * Math.sin(x * 0.3 + sch));
        if (x === x0) ctx.moveTo(sx(K, x), ys); else ctx.lineTo(sx(K, x), ys);
      }
      ctx.stroke();
    }
    // Tropfsteine (Stalaktiten) alle ~3 m
    var abst = 3;
    for (var k = Math.floor(x0 / abst); k * abst < x1; k++) {
      var r1 = zufall01(k, 1);
      if (r1 < 0.3) continue;
      var xs = k * abst + zufall01(k, 2) * 1.6, yd = gel.deckeBei(xs);
      var len = 0.4 + 1.8 * zufall01(k, 3) * zufall01(k, 4) * 1.6, br = 0.35 + 0.5 * zufall01(k, 5);
      var X = sx(K, xs), Y = sy(K, yd + 0.3), L = len * K.s, Bh = br * K.s / 2;
      var tg = ctx.createLinearGradient(X - Bh, 0, X + Bh, 0);
      tg.addColorStop(0, hell(f.decke[0], 0.18)); tg.addColorStop(1, dunkel(f.decke[0], 0.35));
      ctx.fillStyle = tg;
      ctx.beginPath(); ctx.moveTo(X - Bh, Y); ctx.quadraticCurveTo(X - Bh * 0.25, Y + L * 0.6, X, Y + L);
      ctx.quadraticCurveTo(X + Bh * 0.25, Y + L * 0.6, X + Bh, Y); ctx.closePath(); ctx.fill();
      // Wassertropfen an der Spitze
      if (r1 > 0.85) {
        var tt = (zeit * 0.5 + r1 * 7) % 1;
        ctx.fillStyle = "rgba(160,220,255," + (0.8 * (1 - tt)) + ")";
        ctx.beginPath(); ctx.arc(X, Y + L + tt * tt * 3 * K.s, Math.max(1.5, 0.06 * K.s), 0, Math.PI * 2); ctx.fill();
      }
    }
    // Leuchtende Kristalle an der Decke
    var abk = 11;
    for (k = Math.floor(x0 / abk); k * abk < x1; k++) {
      if (zufall01(k, 7) < 0.45) continue;
      var xk = k * abk + zufall01(k, 8) * 5, Xk = sx(K, xk), Yk = sy(K, gel.deckeBei(xk) + 0.25);
      var farbe = zufall01(k, 9) < 0.5 ? "#8fe8ff" : "#d59cff", puls = 0.55 + 0.25 * Math.sin(zeit * 2 + k);
      var gl = ctx.createRadialGradient(Xk, Yk, 0, Xk, Yk, 2.2 * K.s);
      gl.addColorStop(0, "rgba(" + (farbe === "#8fe8ff" ? "143,232,255" : "213,156,255") + "," + (0.35 * puls) + ")");
      gl.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(Xk, Yk, 2.2 * K.s, 0, Math.PI * 2); ctx.fill();
      for (var n = -1; n <= 1; n++) {
        var lk = (0.55 + 0.35 * (1 - Math.abs(n)) ) * K.s, bk = 0.13 * K.s, xx = Xk + n * 0.22 * K.s;
        ctx.save(); ctx.translate(xx, Yk); ctx.rotate(n * 0.35);
        ctx.fillStyle = farbe; ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.moveTo(-bk, 0); ctx.lineTo(-bk, lk * 0.7); ctx.lineTo(0, lk); ctx.lineTo(bk, lk * 0.7); ctx.lineTo(bk, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.6)";
        ctx.beginPath(); ctx.moveTo(-bk * 0.4, 0); ctx.lineTo(-bk * 0.4, lk * 0.65); ctx.lineTo(0, lk * 0.9); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    // Laternen an Seilen alle 40 m
    var abl = 40;
    for (k = Math.floor(x0 / abl); k * abl < x1; k++) {
      var xl = k * abl + 17, yo = gel.deckeBei(xl), seil = 1.1 + 0.4 * zufall01(k, 11);
      var schw = Math.sin(zeit * 1.3 + k) * 0.08, Xo = sx(K, xl), Yo = sy(K, yo);
      var Xl = Xo + Math.sin(schw) * seil * K.s, Yl = Yo + Math.cos(schw) * seil * K.s;
      ctx.strokeStyle = "#2a2238"; ctx.lineWidth = Math.max(1, 0.05 * K.s);
      ctx.beginPath(); ctx.moveTo(Xo, Yo); ctx.lineTo(Xl, Yl); ctx.stroke();
      var lg = ctx.createRadialGradient(Xl, Yl + 0.25 * K.s, 0, Xl, Yl + 0.25 * K.s, 3.5 * K.s);
      lg.addColorStop(0, "rgba(255,200,110,0.45)"); lg.addColorStop(1, "rgba(255,200,110,0)");
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(Xl, Yl + 0.25 * K.s, 3.5 * K.s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#3b2f4f"; ctx.fillRect(Xl - 0.18 * K.s, Yl, 0.36 * K.s, 0.08 * K.s);
      ctx.fillStyle = "#ffd27a"; ctx.fillRect(Xl - 0.14 * K.s, Yl + 0.08 * K.s, 0.28 * K.s, 0.34 * K.s);
      ctx.fillStyle = "#3b2f4f"; ctx.fillRect(Xl - 0.18 * K.s, Yl + 0.42 * K.s, 0.36 * K.s, 0.07 * K.s);
    }
    // Kante
    ctx.beginPath();
    for (x = x0; x <= x1 + dxs; x += dxs) { var yk = sy(K, gel.deckeBei(x)); if (x === x0) ctx.moveTo(sx(K, x), yk); else ctx.lineTo(sx(K, x), yk); }
    ctx.strokeStyle = f.deckeKante || f.kante; ctx.globalAlpha = 0.5; ctx.lineWidth = Math.max(1.5, 0.08 * K.s); ctx.stroke(); ctx.globalAlpha = 1;
  }

  /* =========================================================================
     2) BODEN, PFÜTZEN, HÜPFPILZE
     ========================================================================= */
  /* Wolkeninseln: jede Wolke als bauschiger Körper unter ihrer Fahrfläche (Oberkante = das
     Höhenprofil, sinkt also mit). Je tiefer sie gesunken ist, desto grauer wird sie, und unter
     einer belasteten Wolke nieselt es – so sieht man: weiter, weiter! */
  function zeichneWolkenInseln(ctx, K, gel, welt, zeit) {
    var b = sichtbereich(K, gel), L = gel.wolken, h = gel.h, dx = gel.dx, x0g = gel.x0;
    var w, oben = function (x) { return gel.hoeheBei(Math.max(w.x0 + 0.6, Math.min(w.x1 - 0.6, x))); };   // nie in die Lücke hinein abtasten
    for (var n = 0; n < L.length; n++) {
      w = L[n];
      if (w.i0 === undefined || w.x1 < b[2] - 4 || w.x0 > b[3] + 4) continue;
      var xa = Math.max(w.x0, b[2] - 4), xe = Math.min(w.x1, b[3] + 4);
      var ia = Math.max(w.i0, Math.ceil((xa - x0g) / dx)), ie = Math.min(w.i1, Math.floor((xe - x0g) / dx));
      var T = 1.9, grau = Math.min(1, w.sink / 2.5);
      ctx.beginPath();
      var yL = oben(x0g + ia * dx), yR = oben(x0g + ie * dx);
      if (w.x0 >= xa) {                                             // linke Rundung
        ctx.moveTo(sx(K, w.x0 - 0.2), sy(K, yL - T * 0.85));
        ctx.quadraticCurveTo(sx(K, w.x0 - 1.0), sy(K, yL - 0.35), sx(K, x0g + ia * dx), sy(K, yL));
      } else ctx.moveTo(sx(K, xa), sy(K, oben(xa) - T));
      for (var i = ia; i <= ie; i += K.s < 14 ? 2 : 1) ctx.lineTo(sx(K, x0g + i * dx), sy(K, h[i]));
      ctx.lineTo(sx(K, x0g + ie * dx), sy(K, yR));
      if (w.x1 <= xe) ctx.quadraticCurveTo(sx(K, w.x1 + 1.0), sy(K, yR - 0.35), sx(K, w.x1 + 0.2), sy(K, yR - T * 0.85));
      else ctx.lineTo(sx(K, xe), sy(K, oben(xe) - T));
      // Unterseite: Bäusche von rechts nach links
      var xr = Math.min(w.x1, xe), xl = Math.max(w.x0, xa), schritt = 2.4;
      for (var x = xr; x > xl; x -= schritt) {
        var xn = Math.max(xl, x - schritt), xm = (x + xn) / 2, k = FF.rauschen(xm * 0.37, w.form);
        ctx.quadraticCurveTo(sx(K, xm), sy(K, oben(xm) - T - 0.7 - 0.35 * k), sx(K, xn), sy(K, oben(xn) - T));
      }
      ctx.closePath();
      var yo = sy(K, Math.max(yL, yR) + 0.3), yu = sy(K, Math.min(yL, yR) - T - 1.2);
      var gr = ctx.createLinearGradient(0, yo, 0, yu);
      gr.addColorStop(0, mische("#ffffff", "#c3cad8", grau * 0.8));
      gr.addColorStop(1, mische("#d6e4f7", "#8f9bb3", grau));
      ctx.fillStyle = gr; ctx.fill();
      ctx.strokeStyle = "rgba(95,135,195,0.85)"; ctx.lineWidth = Math.max(1.5, 0.07 * K.s); ctx.stroke();
      // heller Rand oben (Fahrfläche gut erkennbar)
      ctx.beginPath();
      for (i = ia; i <= ie; i += K.s < 14 ? 2 : 1) { var X = sx(K, x0g + i * dx), Y = sy(K, h[i]) + 0.06 * K.s; if (i === ia) ctx.moveTo(X, Y); else ctx.lineTo(X, Y); }
      ctx.strokeStyle = "rgba(255,255,255,0.95)"; ctx.lineWidth = 0.14 * K.s; ctx.lineCap = "round"; ctx.stroke();
      // Niesel unter einer belasteten, sinkenden Wolke
      if (w.last && w.sink > 0.15) {
        ctx.strokeStyle = "rgba(120,160,215,0.6)"; ctx.lineWidth = Math.max(1, 0.04 * K.s);
        for (var j = 0; j < 14; j++) {
          var xt = xl + (xr - xl) * ((j * 0.137 + 0.07) % 1), ph = (zeit * 1.6 + j * 0.31) % 1;
          var yt = oben(xt) - T - 0.4 - ph * 2.2;
          ctx.beginPath(); ctx.moveTo(sx(K, xt), sy(K, yt)); ctx.lineTo(sx(K, xt - 0.05), sy(K, yt - 0.35)); ctx.stroke();
        }
      }
    }
  }

  /* =========================================================================
     ZIRKUSZELT (welt.zelt): statt Himmel das Innere eines Zirkuszelts. Von hinten nach vorn:
     Zeltwand mit rot-cremefarbenen Bahnen (laufen zur Zeltspitze zusammen), Zeltkante oben,
     Masten mit Lichterketten, Zuschauerränge (vorab in eine Kachel gemalt, zwei Bilder für
     „Jubeln“), Manegen-Rand, Scheinwerfer am Zeltdach. Jede Ebene ist eine starre Kulisse
     mit eigener Parallaxe (zeltLage) – nichts davon klebt am Bildschirm oder am Boden unterm Auto.
     ========================================================================= */
  var publikum = { hoehe: 0, kacheln: null };
  function publikumKachel(rowH, variante) {
    var TW = 720, rows = 4, c = document.createElement("canvas");
    c.width = TW; c.height = Math.ceil(rows * rowH + rowH * 0.6);
    var g = c.getContext("2d");
    var HAUT = ["#f6d2b0", "#e8b48a", "#c98c5f", "#8d5a3b", "#5e3a26"], HAAR = ["#3a2618", "#6b4423", "#d9b56b", "#1f1f1f", "#a5532a", "#e8e0d0"];
    var HEMD = ["#e8453c", "#3fb6ff", "#ffd23f", "#4fd18b", "#9b6bff", "#ff8a1f", "#ff5b8a", "#ffffff", "#2f6fd6"];
    for (var r = 0; r < rows; r++) {
      var y0 = c.height - (r + 1) * rowH, dunkel = r * 0.16, gr = rowH * (1 - r * 0.08);
      g.fillStyle = mische("#5a1630", "#1c0812", dunkel); g.fillRect(0, y0 + gr * 0.62, TW, rowH * 0.5);   // Sitzbank
      var zz = FF.zufallsQuelle(100 + r * 13);   // gleiche Leute in beiden Bildern (nur die Arme ändern sich)
      for (var x = 8 + zz() * 10; x < TW - 8; x += gr * 0.62 + zz() * gr * 0.25) {
        var haut = HAUT[Math.floor(zz() * HAUT.length)], haar = HAAR[Math.floor(zz() * HAAR.length)], hemd = HEMD[Math.floor(zz() * HEMD.length)];
        var jubel = variante === 1 && zz() < 0.45, hoch = jubel ? gr * 0.06 : 0, kr = gr * 0.17;
        var bx = x, by = y0 + gr * 0.66;
        g.globalAlpha = 1 - dunkel * 0.9;
        g.fillStyle = hemd; g.beginPath(); g.ellipse(bx, by, gr * 0.22, gr * 0.24, 0, Math.PI, 0); g.fill();       // Schultern
        if (jubel) {                                                  // Arme hoch
          g.strokeStyle = hemd; g.lineWidth = gr * 0.08; g.lineCap = "round";
          g.beginPath(); g.moveTo(bx - gr * 0.16, by - gr * 0.1); g.lineTo(bx - gr * 0.26, by - gr * 0.55);
          g.moveTo(bx + gr * 0.16, by - gr * 0.1); g.lineTo(bx + gr * 0.26, by - gr * 0.55); g.stroke();
          g.fillStyle = haut; g.beginPath(); g.arc(bx - gr * 0.26, by - gr * 0.58, gr * 0.05, 0, 7); g.arc(bx + gr * 0.26, by - gr * 0.58, gr * 0.05, 0, 7); g.fill();
        }
        g.fillStyle = haut; g.beginPath(); g.arc(bx, by - gr * 0.34 - hoch, kr, 0, Math.PI * 2); g.fill();          // Kopf
        g.fillStyle = haar; g.beginPath(); g.arc(bx, by - gr * 0.38 - hoch, kr * 1.02, Math.PI * 1.05, Math.PI * 1.95); g.fill();
        if (zz() < 0.12) { g.fillStyle = "#e8453c"; g.beginPath(); g.moveTo(bx - kr * 0.7, by - gr * 0.46 - hoch); g.lineTo(bx, by - gr * 0.8 - hoch); g.lineTo(bx + kr * 0.7, by - gr * 0.46 - hoch); g.fill(); }  // Partyhut
      }
      g.globalAlpha = 1;
    }
    return c;
  }
  /* Kulissen-Ebene im Zelt mit Parallaxe p – wie bei den Bergen (zeichneBerge): starr,
     waagrecht UND senkrecht dieselbe Parallaxe, Tempo-Zoom gleichmäßig um den Kamera-Anker,
     ferne Ebenen kaum. u: Ebenen-Koordinate in Metern, yd: Entwurfs-Pixel (so steht es da,
     wenn die Kamera auf normaler Fahrhöhe über der Manege ist, K.y = ZELT_YREF).
     Bezug ist die feste Manegenhöhe – NICHT der Boden unter dem Auto: fährt man eine Rampe
     hoch, wandert die Kulisse nur um p·Höhe nach unten, wie hinter einer echten Kamera. */
  var ZELT_YREF = 1.4;            // Kamerahöhe beim Fahren auf dem Manegenboden (Auto ≈ 0,8 m + 0,6 m)
  function zeltLage(K, p) {
    var zoom = K.zoom || 1, S0 = K.s / zoom, z = 1 + (zoom - 1) * Math.min(1, p * 2), S = S0 * z;
    var ax = K.b * (K.ankerX === undefined ? 0.5 : K.ankerX), ay = K.h * (K.ankerY === undefined ? 0.5 : K.ankerY);
    var dy = (K.y - ZELT_YREF) * S0 * p;
    return {
      p: p, S: S, S0: S0, z: z,
      X: function (u) { return ax + (u - K.x * p) * S; },
      Y: function (yd) { return ay + (yd - ay) * z + dy; },
      u0: K.x * p - (ax + 2) / S, u1: K.x * p + (K.b - ax + 2) / S
    };
  }
  var ZELT = { wand: 0.1, masten: 0.25, publikum: 0.45 };   // Parallaxe: Zeltwand, Masten, Ränge mit Manegen-Rand
  function zeichneZelt(ctx, K, welt, zeit, gel, perCss) {
    var W = K.b, H = K.h, i, k;
    // ---- Zeltwand (Parallaxe 0,1): Dach aus Bahnen, die zu den Mastspitzen zusammenlaufen
    //      (Zweimast-Zelt: alle 10 Bahnen eine Spitze), darunter senkrechte Wandbahnen ----
    var LW = zeltLage(K, ZELT.wand), sw = Math.max(60, H * 0.22) / LW.S0, SPITZE = 10 * sw;
    var yKante = LW.Y(H * 0.2), ySpitze = LW.Y(-H * 0.6);
    ctx.fillStyle = "#14060f"; ctx.fillRect(0, 0, W, H);
    for (k = Math.floor(LW.u0 / sw); k * sw <= LW.u1; k++) {
      var ua = k * sw, ue = ua + sw, c = Math.round((ua + sw / 2) / SPITZE) * SPITZE;
      ctx.fillStyle = k % 2 ? "#7a1426" : "#cdb48e";
      var xa = LW.X(ua), xe = LW.X(ue);
      ctx.beginPath(); ctx.moveTo(xa, H); ctx.lineTo(xa, yKante); ctx.lineTo(LW.X(c + (ua - c) * 0.22), ySpitze);
      ctx.lineTo(LW.X(c + (ue - c) * 0.22), ySpitze); ctx.lineTo(xe, yKante); ctx.lineTo(xe, H); ctx.closePath(); ctx.fill();
    }
    // Schatten: oben im Dach dunkel, an der Wand heller – hängt an der Ebene, nicht am Bildschirm
    var sch = ctx.createLinearGradient(0, LW.Y(-H * 0.1), 0, LW.Y(H * 0.9));
    sch.addColorStop(0, "rgba(10,2,8,0.9)"); sch.addColorStop(0.35, "rgba(20,4,14,0.5)"); sch.addColorStop(1, "rgba(30,6,18,0.3)");
    ctx.fillStyle = sch; ctx.fillRect(0, 0, W, H);
    // Borte an der Dachkante (Volant mit Bögen)
    var bw = Math.max(26, H * 0.07) / LW.S0, bh = H * 0.03 * LW.z, bb = H * 0.045 * LW.z;
    for (k = Math.floor(LW.u0 / bw); k * bw <= LW.u1; k++) {
      var b0 = LW.X(k * bw), b1 = LW.X((k + 1) * bw);
      ctx.fillStyle = k % 2 ? "#ffcf3f" : "#c8102e";
      ctx.beginPath(); ctx.moveTo(b0, yKante - bh); ctx.lineTo(b1, yKante - bh); ctx.lineTo(b1, yKante);
      ctx.quadraticCurveTo((b0 + b1) / 2, yKante + bb, b0, yKante); ctx.closePath(); ctx.fill();
    }
    // Scheinwerfer: hängen am Zeltdach (Ebene der Wand), die Kegel schwenken langsam über die Manege
    var LA = 1.3 * W / LW.S0;
    for (k = Math.floor((LW.u0 - LA) / LA); k * LA <= LW.u1 + LA; k++) {
      var qx = LW.X(k * LA + LA * 0.3), qy = LW.Y(H * 0.05), zx = qx + W * (0.15 * Math.sin(zeit * 0.4 + k * 2.1) + (k % 2 ? -0.12 : 0.12));
      var zy = LW.Y(H * 0.86), br = H * 0.16;
      var gl = ctx.createLinearGradient(qx, qy, zx, zy);
      gl.addColorStop(0, "rgba(255,245,210,0.22)"); gl.addColorStop(1, "rgba(255,245,210,0.04)");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.moveTo(qx - 6, qy); ctx.lineTo(qx + 6, qy); ctx.lineTo(zx + br, zy); ctx.lineTo(zx - br, zy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#3a2a20"; ctx.fillRect(qx - 7, qy - 6, 14, 8);
    }
    // ---- Masten mit Lichterketten (Parallaxe 0,25) ----
    var LM = zeltLage(K, ZELT.masten), mAb = 7.5;      // Mastabstand in Ebenen-Metern
    var mB = Math.max(6, H * 0.022) * LM.z, mFuss = LM.Y(H * 0.62), masten = [];
    for (k = Math.floor(LM.u0 / mAb) - 1; k * mAb <= LM.u1 + mAb; k++) masten.push(LM.X(k * mAb));
    masten.forEach(function (x) {
      var gm = ctx.createLinearGradient(x - mB, 0, x + mB, 0); gm.addColorStop(0, "#3a2a20"); gm.addColorStop(0.5, "#8a6a4a"); gm.addColorStop(1, "#2a1e16");
      ctx.fillStyle = gm; ctx.fillRect(x - mB / 2, 0, mB, mFuss);
      ctx.fillStyle = "#ffcf3f"; for (var r = 1; r < 4; r++) ctx.fillRect(x - mB * 0.7, LM.Y(H * 0.62 * r / 4), mB * 1.4, Math.max(2, mB * 0.3));
    });
    var LF = ["#ffd23f", "#ff5b8a", "#3fb6ff", "#4fd18b", "#ff8a1f"], ya = LM.Y(H * 0.13), durch = H * 0.07 * LM.z, rl = Math.max(2, H * 0.007) * LM.z;
    for (i = 0; i + 1 < masten.length; i++) {
      var ma = masten[i], me = masten[i + 1];
      ctx.strokeStyle = "rgba(40,20,20,0.8)"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(ma, ya); ctx.quadraticCurveTo((ma + me) / 2, ya + 2 * durch, me, ya); ctx.stroke();
      for (var k2 = 1; k2 < 12; k2++) {
        var u = k2 / 12, lx = ma + (me - ma) * u, ly = ya + 4 * durch * u * (1 - u), an = ((k2 + Math.floor(zeit * 3)) % 3) !== 0;
        ctx.fillStyle = an ? LF[k2 % LF.length] : "rgba(80,60,60,0.8)";
        ctx.beginPath(); ctx.arc(lx, ly + 3, rl, 0, Math.PI * 2); ctx.fill();
      }
    }
    // ---- Zuschauerränge und Manegen-Rand (Parallaxe 0,45, eine gemeinsame Ebene) ----
    var LP = zeltLage(K, ZELT.publikum);
    var rowH = Math.round(Math.max(18, H * 0.075));
    if (publikum.hoehe !== rowH || !publikum.kacheln) { publikum.hoehe = rowH; publikum.kacheln = [publikumKachel(rowH, 0), publikumKachel(rowH, 1)]; }
    var kach = publikum.kacheln[(Math.floor(zeit * 2.2) % 3 === 0) ? 1 : 0], TW = kach.width / LP.S0;
    var yRand = LP.Y(H * 0.62), kw = kach.width * LP.z, kh = kach.height * LP.z, yT = yRand - kh + rowH * 0.25 * LP.z;
    for (k = Math.floor(LP.u0 / TW); k * TW <= LP.u1; k++) ctx.drawImage(kach, LP.X(k * TW), yT, kw + 0.5, kh);
    var hR = Math.max(8, H * 0.035) * LP.z;
    ctx.fillStyle = "#c8102e"; ctx.fillRect(0, yRand, W, hR);
    ctx.fillStyle = "#ffcf3f"; ctx.fillRect(0, yRand, W, Math.max(2, hR * 0.22));
    var sAb = 5 * Math.max(8, H * 0.035) / LP.S0;
    for (k = Math.floor(LP.u0 / sAb); k * sAb <= LP.u1 + sAb; k++) {
      var xs2 = LP.X(k * sAb);
      ctx.beginPath(); for (var z2 = 0; z2 < 10; z2++) { var w2 = -Math.PI / 2 + z2 * Math.PI / 5, r2 = (z2 % 2 ? 0.18 : 0.42) * hR; ctx.lineTo(xs2 + Math.cos(w2) * r2, yRand + hR * 0.6 + Math.sin(w2) * r2); }
      ctx.fill();
    }
    // Manege zwischen Rand und Boden: dunkler Samt bis unten (der Boden deckt den Rest)
    if (yRand + hR < H) { ctx.fillStyle = "#2a0812"; ctx.fillRect(0, yRand + hR, W, H - yRand - hR); }
  }

  /* Zirkus: Hochseil-Brücken (Masten, Bretter, Halteseile, Netz in der Grube) und Wippen
     (Bock mit Stern, gestreiftes Brett). Die Fahrfläche kommt aus gel.seilY / gel.wippeY. */
  function zeichneZirkus(ctx, K, gel, zeit) {
    var b = sichtbereich(K, gel);
    for (var n = 0; n < gel.dyn.length; n++) {
      var D = gel.dyn[n];
      if (D.i0 < 0 || (D.x1 !== undefined ? D.x1 : D.b) < b[2] - 2 || (D.x0 !== undefined ? D.x0 : D.a) > b[3] + 2) continue;
      if (D.typ === "hochseil") { zeichneHochseil(ctx, K, gel, D); continue; }
      if (D.typ === "klapp") { zeichneKlapp(ctx, K, gel, D, zeit); continue; }
      if (D.typ === "podest") { zeichnePodeste(ctx, K, gel, D); continue; }
      if (D.typ === "laden") { zeichneLadebalken(ctx, K, gel, D, zeit); continue; }
      if (D.typ === "seil") {
        var xa = D.a + 0.6, xb = D.b - 0.6, mH = 2.6, x, i, N = 24;
        // Netz unten in der Grube
        var yN = Math.min(gel.hoeheBildBei((xa + xb) / 2) + 0.9, gel.hoeheBildBei(xa) - 2.2);
        ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = Math.max(1, 0.03 * K.s);
        ctx.beginPath();
        for (x = xa + 0.6; x < xb - 0.6; x += 0.7) { ctx.moveTo(sx(K, x), sy(K, yN)); ctx.lineTo(sx(K, x + 0.35), sy(K, yN - 0.35)); ctx.lineTo(sx(K, x + 0.7), sy(K, yN)); }
        ctx.moveTo(sx(K, xa + 0.6), sy(K, yN)); ctx.lineTo(sx(K, xb - 0.6), sy(K, yN)); ctx.stroke();
        // Masten (rot-weiß gestreift) mit Stern oben
        [xa, xb].forEach(function (xm, k) {
          var y0 = gel.hoeheBildBei(xm), X = sx(K, xm), w = 0.22 * K.s;
          for (var j = 0; j < 6; j++) {
            ctx.fillStyle = j % 2 ? "#ffffff" : "#e8453c";
            ctx.fillRect(X - w / 2, sy(K, y0 + mH * (j + 1) / 6), w, mH / 6 * K.s + 1);
          }
          ctx.fillStyle = "#ffd23f"; ctx.beginPath();
          for (var z = 0; z < 10; z++) { var wz = -Math.PI / 2 + z * Math.PI / 5, rz = (z % 2 ? 0.13 : 0.3) * K.s; ctx.lineTo(X + Math.cos(wz) * rz, sy(K, y0 + mH + 0.25) + Math.sin(wz) * rz); }
          ctx.fill();
        });
        // Bretter auf dem Tragseil
        ctx.lineCap = "butt";
        for (i = 0; i < N; i++) {
          var u0 = xa + (xb - xa) * i / N + 0.04, u1 = xa + (xb - xa) * (i + 1) / N - 0.04;
          ctx.strokeStyle = i % 2 ? "#b77a3c" : "#c98d4f"; ctx.lineWidth = 0.16 * K.s;
          ctx.beginPath(); ctx.moveTo(sx(K, u0), sy(K, gel.seilY(D, u0) - 0.08)); ctx.lineTo(sx(K, u1), sy(K, gel.seilY(D, u1) - 0.08)); ctx.stroke();
        }
        // Halteseil oben (hängt mit) und senkrechte Hänger
        ctx.strokeStyle = "#f3e6c4"; ctx.lineWidth = Math.max(1.5, 0.05 * K.s);
        ctx.beginPath();
        for (i = 0; i <= N; i++) { x = xa + (xb - xa) * i / N; var yt = gel.seilY(D, x) + 1.0 + 0.8 * Math.pow(Math.abs(2 * i / N - 1), 2); if (i) ctx.lineTo(sx(K, x), sy(K, yt)); else ctx.moveTo(sx(K, x), sy(K, gel.hoeheBildBei(xa) + mH)); }
        ctx.lineTo(sx(K, xb), sy(K, gel.hoeheBildBei(xb) + mH)); ctx.stroke();
        ctx.lineWidth = Math.max(1, 0.025 * K.s); ctx.beginPath();
        for (i = 2; i < N; i += 2) { x = xa + (xb - xa) * i / N; var ys = gel.seilY(D, x); ctx.moveTo(sx(K, x), sy(K, ys)); ctx.lineTo(sx(K, x), sy(K, ys + 1.0 + 0.8 * Math.pow(Math.abs(2 * i / N - 1), 2))); }
        ctx.stroke();
      } else {
        // Wippe: Bock (Trapez) und Brett
        var yB = gel.hoeheBildBei(D.xp), Xp = sx(K, D.xp), c = D.Lw / 2 * Math.cos(D.th), sn = D.Lw / 2 * Math.sin(D.th);
        ctx.fillStyle = "#2f6fd6"; ctx.beginPath();
        ctx.moveTo(Xp - 0.7 * K.s, sy(K, yB)); ctx.lineTo(Xp + 0.7 * K.s, sy(K, yB)); ctx.lineTo(Xp + 0.22 * K.s, sy(K, D.yP - 0.05)); ctx.lineTo(Xp - 0.22 * K.s, sy(K, D.yP - 0.05)); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#ffd23f"; ctx.beginPath();
        var yS = sy(K, yB + (D.yP - yB) * 0.42);
        for (var z2 = 0; z2 < 10; z2++) { var w2 = -Math.PI / 2 + z2 * Math.PI / 5, r2 = (z2 % 2 ? 0.1 : 0.24) * K.s; ctx.lineTo(Xp + Math.cos(w2) * r2, yS + Math.sin(w2) * r2); }
        ctx.fill();
        ctx.save(); ctx.translate(Xp, sy(K, D.yP)); ctx.rotate(-D.th);
        var L = D.Lw * K.s, dB = 0.22 * K.s;
        for (var k2 = 0; k2 < 8; k2++) { ctx.fillStyle = k2 % 2 ? "#ffd23f" : "#e8453c"; ctx.fillRect(-L / 2 + k2 * L / 8, 0, L / 8 + 1, dB); }   // Oberkante = Fahrfläche
        ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = Math.max(1, 0.03 * K.s); ctx.strokeRect(-L / 2, 0, L, dB);
        ctx.fillStyle = "#3a4152"; ctx.beginPath(); ctx.arc(0, 0, 0.12 * K.s, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  }

  function streifenMast(ctx, K, x, y0, y1, w) {
    var X = sx(K, x), n = Math.max(3, Math.round((y1 - y0) / 0.5)), bw = w * K.s;
    for (var j = 0; j < n; j++) { ctx.fillStyle = j % 2 ? "#ffffff" : "#e8453c"; ctx.fillRect(X - bw / 2, sy(K, y0 + (y1 - y0) * (j + 1) / n), bw, (y1 - y0) / n * K.s + 1); }
  }
  function zeichneHochseil(ctx, K, gel, D) {
    var xr = D.rampe, xT1 = D.rampe + D.Lr, i, x, N = 28;
    if (D.Lr > 0) {
      // Holzrampe: Unterbau (Stützen) und Belag
      ctx.fillStyle = "#6b4423";
      for (x = xr + 1.5; x < xT1; x += 1.8) { var yo = gel.hochseilY(D, x); ctx.fillRect(sx(K, x) - 0.07 * K.s, sy(K, yo), 0.14 * K.s, (yo - D.yG) * K.s); }
      ctx.strokeStyle = "#c98d4f"; ctx.lineWidth = 0.2 * K.s; ctx.lineCap = "butt"; ctx.beginPath();
      for (x = xr; x <= xT1 + 0.01; x += 0.5) { var yr = gel.hochseilY(D, x) - 0.1; if (x === xr) ctx.moveTo(sx(K, x), sy(K, yr)); else ctx.lineTo(sx(K, x), sy(K, yr)); }
      ctx.stroke();
    }
    // Türme: Plattform auf gestreiftem Mast (Anfang auf Höhe yA, Ende auf yB)
    [[xT1, D.a, D.yA], [D.b, D.ende, D.yB]].forEach(function (T) {
      streifenMast(ctx, K, (T[0] + T[1]) / 2, D.yG, T[2] - 0.2, 0.35);
      ctx.fillStyle = "#2f6fd6"; ctx.fillRect(sx(K, T[0]), sy(K, T[2]), (T[1] - T[0]) * K.s, 0.25 * K.s);
      ctx.fillStyle = "#ffd23f"; ctx.fillRect(sx(K, T[0]), sy(K, T[2]) + 0.18 * K.s, (T[1] - T[0]) * K.s, 0.07 * K.s);
    });
    // Sicherheitsnetz unter dem Seil
    var yN = D.yG + 0.8;
    ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = Math.max(1, 0.025 * K.s); ctx.beginPath();
    for (x = D.a + 0.4; x < D.b - 0.6; x += 0.6) { ctx.moveTo(sx(K, x), sy(K, yN)); ctx.lineTo(sx(K, x + 0.3), sy(K, yN - 0.3)); ctx.lineTo(sx(K, x + 0.6), sy(K, yN)); }
    ctx.stroke();
    // das Hochseil (dick, gedreht) und Abspannseile zum Boden
    ctx.strokeStyle = "#e9dcb8"; ctx.lineWidth = 0.13 * K.s; ctx.lineCap = "round"; ctx.beginPath();
    for (i = 0; i <= N; i++) { x = D.a + (D.b - D.a) * i / N; var ys = gel.seilY(D, x) - 0.06; if (i) ctx.lineTo(sx(K, x), sy(K, ys)); else ctx.moveTo(sx(K, x), sy(K, ys)); }
    ctx.stroke();
    ctx.strokeStyle = "rgba(150,110,60,0.6)"; ctx.lineWidth = 0.04 * K.s; ctx.setLineDash([0.12 * K.s, 0.12 * K.s]); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(230,220,190,0.6)"; ctx.lineWidth = Math.max(1, 0.03 * K.s);
    if (D.letztes !== false) { ctx.beginPath(); ctx.moveTo(sx(K, D.ende), sy(K, D.yB)); ctx.lineTo(sx(K, D.ende + (D.letztes ? 2.5 : 0.6)), sy(K, D.yG)); ctx.stroke(); }
  }
  /* Hocker-Springen: Holzrampe auf den ersten Hocker, dann Elefanten-Hocker (Trommeln) */
  function zeichnePodeste(ctx, K, gel, D) {
    var R = D.rampe, x;
    ctx.fillStyle = "#6b4423";
    for (x = R.x0 + 1.2; x < R.x1; x += 1.5) { var yo = D.yG + R.y * (x - R.x0) / (R.x1 - R.x0); ctx.fillRect(sx(K, x) - 0.06 * K.s, sy(K, yo), 0.12 * K.s, (yo - D.yG) * K.s); }
    ctx.strokeStyle = "#c98d4f"; ctx.lineWidth = 0.18 * K.s; ctx.lineCap = "butt";
    ctx.beginPath(); ctx.moveTo(sx(K, R.x0), sy(K, D.yG - 0.09)); ctx.lineTo(sx(K, R.x1), sy(K, D.yG + R.y - 0.09)); ctx.stroke();
    var FARBE = ["#e8453c", "#2f6fd6", "#9b6bff", "#2fb36b"];
    D.hocker.forEach(function (P, k) {
      var X0 = sx(K, P.x0), X1 = sx(K, P.x1), Yt = sy(K, D.yG + P.H), Yb = sy(K, D.yG), ry = 0.18 * K.s, b = X1 - X0;
      ctx.fillStyle = FARBE[k % FARBE.length]; ctx.fillRect(X0, Yt, b, Yb - Yt);                              // Trommel
      ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(X0 + b * 0.12, Yt, b * 0.12, Yb - Yt);           // Glanz
      ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fillRect(X1 - b * 0.18, Yt, b * 0.18, Yb - Yt);                  // Schatten
      ctx.fillStyle = "#ffd23f"; ctx.fillRect(X0, Yt + 0.12 * K.s, b, 0.12 * K.s); ctx.fillRect(X0, Yb - 0.22 * K.s, b, 0.12 * K.s);
      ctx.beginPath();                                                                                         // Stern vorn
      var Xm = (X0 + X1) / 2, Ym = (Yt + Yb) / 2 + 0.05 * K.s, rs = Math.min(b, Yb - Yt) * 0.22;
      for (var z = 0; z < 10; z++) { var w = -Math.PI / 2 + z * Math.PI / 5, rr = z % 2 ? rs * 0.42 : rs; ctx.lineTo(Xm + Math.cos(w) * rr, Ym + Math.sin(w) * rr); }
      ctx.fill();
      ctx.fillStyle = "#f6e7c4"; ctx.beginPath(); ctx.ellipse(Xm, Yt, b / 2, ry, 0, Math.PI, 0); ctx.fill();   // Deckel (nur hinten sichtbar)
    });
  }
  function zeichneKlapp(ctx, K, gel, D, zeit) {
    var X0 = sx(K, D.xh), Y0 = sy(K, D.yH), c = D.Lk * Math.cos(D.th), sn = D.Lk * Math.sin(D.th);
    // Feder unter dem Brett (Zickzack von Boden zur Brettmitte)
    var xm = D.xh + c * 0.6, ym = D.yH + sn * 0.6, nZ = 7;
    ctx.strokeStyle = "#c9cfdb"; ctx.lineWidth = Math.max(1.5, 0.06 * K.s); ctx.beginPath(); ctx.moveTo(sx(K, xm), sy(K, D.yH));
    for (var k = 1; k <= nZ; k++) ctx.lineTo(sx(K, xm + (k % 2 ? 0.18 : -0.18)), sy(K, D.yH + (ym - D.yH - 0.1) * k / nZ));
    ctx.stroke();
    ctx.save(); ctx.translate(X0, Y0); ctx.rotate(-D.th);
    var L = D.Lk * K.s, dB = 0.22 * K.s;
    for (var k2 = 0; k2 < 6; k2++) { ctx.fillStyle = k2 % 2 ? "#ffffff" : "#2f6fd6"; ctx.fillRect(k2 * L / 6, 0, L / 6 + 1, dB); }
    ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = Math.max(1, 0.03 * K.s); ctx.strokeRect(0, 0, L, dB);
    ctx.fillStyle = "#ffd23f"; ctx.beginPath();                           // Pfeil nach oben aufs Brett
    ctx.moveTo(L * 0.45, dB * 0.2); ctx.lineTo(L * 0.6, dB * 0.5); ctx.lineTo(L * 0.45, dB * 0.8); ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#3a4152"; ctx.beginPath(); ctx.arc(X0, Y0, 0.13 * K.s, 0, Math.PI * 2); ctx.fill();   // Scharnier
  }
  /* Feuerreifen hinter dem Sprung vom Hochseil (nur Grafik) */
  /* Datenwelt: Ladebalken-Brücke über dem Papierkorb. Leerer Teil: gestrichelter Rahmen,
     geladener Teil: leuchtende Blöcke mit wandernden Streifen, darüber die Prozentanzeige. */
  function zeichneLadebalken(ctx, K, gel, D, zeit) {
    var s = K.s, XA = sx(K, D.a), XB = sx(K, D.b), Y = sy(K, D.yA), H = 0.7 * s, XF = sx(K, Math.min(D.front, D.b));
    // Papierkorb unten in der Grube
    var xm = (D.a + D.b) / 2, yG = gel.hoeheBildBei(xm);
    ctx.font = Math.round(2.2 * s) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.globalAlpha = 0.85; ctx.fillText("🗑️", sx(K, xm), sy(K, yG) - 0.1 * s); ctx.globalAlpha = 1;
    // Rahmen der ganzen Brücke
    ctx.fillStyle = "rgba(6,14,40,0.55)"; ctx.fillRect(XF, Y, XB - XF, H);
    ctx.setLineDash([0.35 * s, 0.25 * s]); ctx.strokeStyle = "rgba(70,240,255,0.75)"; ctx.lineWidth = Math.max(1.5, 0.07 * s);
    ctx.strokeRect(XA, Y, XB - XA, H); ctx.setLineDash([]);
    // geladener Teil: Blöcke + Streifen
    if (XF > XA + 1) {
      ctx.save();
      ctx.beginPath(); ctx.rect(XA, Y, XF - XA, H); ctx.clip();
      var gr = ctx.createLinearGradient(0, Y, 0, Y + H);
      gr.addColorStop(0, "#9dffcf"); gr.addColorStop(0.5, "#2fe08a"); gr.addColorStop(1, "#139a63");
      ctx.fillStyle = gr; ctx.fillRect(XA, Y, XF - XA, H);
      ctx.fillStyle = "rgba(255,255,255,0.22)";                       // wandernde Schrägstreifen
      var w = 0.6 * s, off = (zeit * 1.4 * s) % (2 * w);
      for (var x = XA - 2 * w + off; x < XF + H; x += 2 * w) {
        ctx.beginPath(); ctx.moveTo(x, Y + H); ctx.lineTo(x + w, Y + H); ctx.lineTo(x + w + H, Y); ctx.lineTo(x + H, Y); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = "rgba(6,60,40,0.45)"; ctx.lineWidth = Math.max(1, 0.04 * s);   // Blockfugen alle 1 m
      for (var xb = D.a + 1; xb < D.front; xb += 1) { ctx.beginPath(); ctx.moveTo(sx(K, xb), Y); ctx.lineTo(sx(K, xb), Y + H); ctx.stroke(); }
      ctx.restore();
      if (!D.fertig) {                                                  // Lade-Kante glüht
        ctx.fillStyle = "rgba(200,255,240," + (0.6 + 0.4 * Math.sin(zeit * 12)) + ")";
        ctx.fillRect(XF - 0.12 * s, Y - 0.08 * s, 0.24 * s, H + 0.16 * s);
      }
    }
    ctx.strokeStyle = "#46f0ff"; ctx.lineWidth = Math.max(1.5, 0.06 * s); ctx.strokeRect(XA, Y, XF - XA, H);
    // Prozentanzeige über der Mitte
    var pz = Math.max(0, Math.min(100, Math.floor(100 * (D.front - D.a) / (D.b - D.a))));
    var txt = D.fertig ? "✓ 100 %" : (D.gestartet ? (D.stockt ? "⏳ " : "") + "Lädt … " + pz + " %" : "⏳ 0 %");
    var fs = Math.max(10, Math.round(0.6 * s));
    ctx.font = "800 " + fs + "px 'Nunito', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    var tw = ctx.measureText(txt).width + fs, XT = sx(K, xm), YT = Y - 1.8 * s;
    ctx.fillStyle = "rgba(6,14,40,0.82)"; ctx.strokeStyle = D.fertig ? "#5dffa8" : "#46f0ff"; ctx.lineWidth = Math.max(1.5, 0.06 * s);
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(XT - tw / 2, YT - fs * 0.8, tw, fs * 1.6, fs * 0.4); else ctx.rect(XT - tw / 2, YT - fs * 0.8, tw, fs * 1.6);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = D.fertig ? "#5dffa8" : "#e8fdff"; ctx.fillText(txt, XT, YT + 1);
  }

  /* Datenwelt: Kopieren-Ring vor der Firewall, Einfügen-Ring dahinter, die Firewall selbst
     als Mauer mit Flammen auf dem Berg. */
  function zeichnePortale(ctx, K, gel, zeit) {
    var b = sichtbereich(K, gel), s = K.s;
    for (var n = 0; n < gel.portale.length; n++) {
      var P = gel.portale[n];
      // Firewall: Mauerwerk auf dem Berg, oben Flammen
      var f0 = P.firewall[0], f1 = P.firewall[1];
      if (f1 > b[2] - 2 && f0 < b[3] + 2) {
        var xa = Math.max(f0, b[2] - 1), xe = Math.min(f1, b[3] + 1), dxs = 0.5, x;
        ctx.save();
        ctx.beginPath(); ctx.moveTo(sx(K, xa), sy(K, gel.hoeheBildBei(xa) - 30));
        for (x = xa; x <= xe; x += dxs) ctx.lineTo(sx(K, x), sy(K, gel.hoeheBildBei(x)));
        ctx.lineTo(sx(K, xe), sy(K, gel.hoeheBildBei(xe) - 30)); ctx.closePath(); ctx.clip();
        var yMin = Math.min(gel.hoeheBildBei(f0), gel.hoeheBildBei(f1)) - 2, yMax = yMin + 2 + P.hf + 2;
        ctx.fillStyle = "#8a2f22"; ctx.fillRect(sx(K, xa), sy(K, yMax), sx(K, xe) - sx(K, xa), sy(K, yMin) - sy(K, yMax));
        ctx.strokeStyle = "#e0773d"; ctx.lineWidth = Math.max(1, 0.06 * s);
        for (var yr = yMin, rN = 0; yr < yMax; yr += 0.6, rN++) {
          ctx.beginPath(); ctx.moveTo(sx(K, xa), sy(K, yr)); ctx.lineTo(sx(K, xe), sy(K, yr)); ctx.stroke();
          for (var xz = f0 + (rN % 2) * 0.6; xz < xe; xz += 1.2) {
            if (xz < xa) continue;
            ctx.beginPath(); ctx.moveTo(sx(K, xz), sy(K, yr)); ctx.lineTo(sx(K, xz), sy(K, yr + 0.6)); ctx.stroke();
          }
        }
        ctx.restore();
        for (x = Math.ceil(xa / 1.3) * 1.3; x <= xe; x += 1.3) {                 // Flammen auf der Mauerkrone
          var hx = gel.hoeheBildBei(x), fl = (0.35 + 0.18 * Math.sin(zeit * 8 + x * 2.1)) * s, X = sx(K, x), YF = sy(K, hx);
          ctx.fillStyle = "rgba(255,120,30,0.85)";
          ctx.beginPath(); ctx.moveTo(X - 0.2 * s, YF); ctx.quadraticCurveTo(X, YF - fl * 1.8, X + 0.2 * s, YF); ctx.fill();
          ctx.fillStyle = "rgba(255,225,80,0.9)";
          ctx.beginPath(); ctx.moveTo(X - 0.1 * s, YF); ctx.quadraticCurveTo(X, YF - fl, X + 0.1 * s, YF); ctx.fill();
        }
        var xs2 = (f0 + f1) / 2;
        if (xs2 > b[2] - 4 && xs2 < b[3] + 4) {
          var fsF = Math.max(10, Math.round(0.65 * s));
          ctx.font = "900 " + fsF + "px 'Nunito', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = "#ffe08a"; ctx.strokeStyle = "rgba(60,10,5,0.8)"; ctx.lineWidth = Math.max(2, 0.12 * s);
          var YS = sy(K, gel.hoeheBildBei(xs2) - 1.6);
          ctx.strokeText("FIREWALL", sx(K, xs2), YS); ctx.fillText("FIREWALL", sx(K, xs2), YS);
        }
      }
      // Ringe
      [[P.x1, P.y1, "#46f0ff", "📋 Strg+C"], [P.x2, P.y2, "#ff5fd2", "📌 Strg+V"]].forEach(function (R, k) {
        if (R[0] < b[2] - 4 || R[0] > b[3] + 4) return;
        var X = sx(K, R[0]), Y = sy(K, R[1]), rr = P.r * s, boden = sy(K, gel.hoeheBildBei(R[0]));
        ctx.strokeStyle = "#5a6a8e"; ctx.lineWidth = Math.max(1.5, 0.08 * s);              // Ständer
        ctx.beginPath(); ctx.moveTo(X, Y + rr); ctx.lineTo(X, boden); ctx.stroke();
        var pulse = 1 + 0.06 * Math.sin(zeit * 5 + k * 2);
        var gw = ctx.createRadialGradient(X, Y, 0, X, Y, rr * pulse);              // Wirbel im Ring
        gw.addColorStop(0, "rgba(255,255,255,0.0)"); gw.addColorStop(0.7, k ? "rgba(255,95,210,0.22)" : "rgba(70,240,255,0.22)"); gw.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = gw; ctx.beginPath(); ctx.ellipse(X, Y, rr * 0.42 * pulse, rr * pulse, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = R[2]; ctx.lineWidth = 0.16 * s; ctx.shadowColor = R[2]; ctx.shadowBlur = 0.5 * s;
        ctx.beginPath(); ctx.ellipse(X, Y, rr * 0.4, rr, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = Math.max(1, 0.05 * s);         // umlaufende Bits
        ctx.setLineDash([0.25 * s, 0.35 * s]); ctx.lineDashOffset = -zeit * 2 * s * (k ? -1 : 1);
        ctx.beginPath(); ctx.ellipse(X, Y, rr * 0.4, rr, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
        var fsR = Math.max(10, Math.round(0.55 * s));
        ctx.font = "800 " + fsR + "px 'Nunito', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        var tw = ctx.measureText(R[3]).width + fsR, YT = Y - rr - 0.8 * s;
        ctx.fillStyle = "rgba(6,14,40,0.82)"; ctx.strokeStyle = R[2]; ctx.lineWidth = Math.max(1.5, 0.06 * s);
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(X - tw / 2, YT - fsR * 0.8, tw, fsR * 1.6, fsR * 0.4); else ctx.rect(X - tw / 2, YT - fsR * 0.8, tw, fsR * 1.6);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#ffffff"; ctx.fillText(R[3], X, YT + 1);
      });
    }
  }

  function zeichneReifen(ctx, K, gel, zeit) {
    var b = sichtbereich(K, gel);
    for (var n = 0; n < gel.reifen.length; n++) {
      var R = gel.reifen[n]; if (R.x < b[2] - 3 || R.x > b[3] + 3) continue;
      var X = sx(K, R.x), Y = sy(K, gel.hoeheBildBei(R.x) + R.hoch + R.r), rr = R.r * K.s;
      ctx.strokeStyle = "#5a5f6e"; ctx.lineWidth = Math.max(1, 0.06 * K.s); ctx.beginPath(); ctx.moveTo(X, Y + rr); ctx.lineTo(X, sy(K, gel.hoeheBildBei(R.x))); ctx.stroke();   // Ständer
      ctx.strokeStyle = "#8a8f9e"; ctx.lineWidth = 0.12 * K.s; ctx.beginPath(); ctx.ellipse(X, Y, rr * 0.35, rr, 0, 0, Math.PI * 2); ctx.stroke();
      for (var k = 0; k < 16; k++) {                                       // Flammen rundherum
        var w = k / 16 * Math.PI * 2, fx = X + Math.cos(w) * rr * 0.35, fy = Y + Math.sin(w) * rr, fl = (0.25 + 0.15 * Math.sin(zeit * 9 + k * 1.7)) * K.s;
        ctx.fillStyle = k % 2 ? "rgba(255,140,30,0.9)" : "rgba(255,220,60,0.9)";
        ctx.beginPath(); ctx.moveTo(fx - 0.08 * K.s, fy); ctx.quadraticCurveTo(fx, fy - fl * 1.4, fx + 0.08 * K.s, fy); ctx.fill();
      }
    }
  }

  function zeichneGelaende(ctx, K, gel, welt, zeit) {
    if (welt.wolken) { zeichneWolkenInseln(ctx, K, gel, welt, zeit); return; }
    var b = sichtbereich(K, gel), i0 = b[0], i1 = b[1];
    var f = welt.farben, h = gel.hBild || gel.h, dx = gel.dx, x0 = gel.x0;   // hBild: Boden ohne Brücken/Wippen
    var schritt = K.s < 14 ? 2 : 1;

    // Boden-Fläche
    var yOben = Infinity;
    for (var j = i0; j <= i1; j += 4) yOben = Math.min(yOben, sy(K, h[j]));
    var gr = ctx.createLinearGradient(0, yOben, 0, yOben + 8 * K.s);
    gr.addColorStop(0, f.boden[0]); gr.addColorStop(1, f.boden[1]);
    ctx.beginPath();
    ctx.moveTo(sx(K, x0 + i0 * dx), K.h + 10);
    for (var i = i0; i <= i1; i += schritt) ctx.lineTo(sx(K, x0 + i * dx), sy(K, h[i]));
    ctx.lineTo(sx(K, x0 + i1 * dx), sy(K, h[i1]));
    ctx.lineTo(sx(K, x0 + i1 * dx), K.h + 10);
    ctx.closePath();
    ctx.fillStyle = gr;
    if (welt.glas) ctx.globalAlpha = 0.5;                   // Glaswelt: der Boden ist fast durchsichtig
    ctx.fill();
    ctx.globalAlpha = 1;

    // Steinchen/Krümel im Boden (fest an die Abtastpunkte gebunden)
    ctx.fillStyle = f.punkte;
    for (i = i0 - (i0 % 3); i <= i1; i += 3) {
      var hz = FF.rauschen(i * 0.731, 77) * 0.5 + 0.5;
      var tiefe = 0.7 + hz * 2.6;
      var px = sx(K, x0 + i * dx + hz * 0.8), py = sy(K, h[i] - tiefe);
      if (py > K.h + 10) continue;
      ctx.beginPath();
      ctx.ellipse(px, py, (0.1 + hz * 0.14) * K.s, (0.07 + hz * 0.08) * K.s, hz * 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Oberflächen-Band (Gras, Sand, Schnee …)
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.beginPath();
    for (i = i0; i <= i1; i += schritt) {
      var X = sx(K, x0 + i * dx), Y = sy(K, h[i]) + 0.17 * K.s;
      if (i === i0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
    }
    ctx.strokeStyle = f.oberflaeche;
    ctx.lineWidth = 0.38 * K.s;
    ctx.stroke();
    ctx.beginPath();
    for (i = i0; i <= i1; i += schritt) {
      X = sx(K, x0 + i * dx); Y = sy(K, h[i]) + 0.03 * K.s;
      if (i === i0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
    }
    ctx.strokeStyle = f.kante;
    ctx.lineWidth = 0.1 * K.s;
    ctx.stroke();

    // Welt-typische Details
    var stil = welt.id;
    if (stil === "wiese" || stil === "dschungel" || stil === "pfuetzen" || stil === "garten" || stil === "nacht") {
      ctx.strokeStyle = f.kante; ctx.lineWidth = Math.max(1, 0.06 * K.s);
      for (i = i0 - (i0 % 2); i <= i1; i += 2) {
        var hz2 = FF.rauschen(i * 1.37, 5);
        X = sx(K, x0 + i * dx); Y = sy(K, h[i]);
        var wind = Math.sin(zeit * 2 + i * 0.4) * 0.05 * K.s;
        ctx.beginPath();
        ctx.moveTo(X, Y + 0.05 * K.s); ctx.lineTo(X + wind - 0.06 * K.s, Y - (0.22 + hz2 * 0.1) * K.s);
        ctx.moveTo(X + 0.08 * K.s, Y + 0.05 * K.s); ctx.lineTo(X + wind + 0.1 * K.s, Y - (0.18 - hz2 * 0.08) * K.s);
        ctx.stroke();
      }
    } else if (stil === "bonbon") {
      ctx.fillStyle = f.oberflaeche;
      for (i = i0 - (i0 % 3); i <= i1; i += 3) {
        var tropf = (0.18 + (FF.rauschen(i * 0.9, 3) * 0.5 + 0.5) * 0.3) * K.s;
        X = sx(K, x0 + i * dx); Y = sy(K, h[i]) + 0.3 * K.s;
        ctx.beginPath(); ctx.ellipse(X, Y, 0.17 * K.s, tropf, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (stil === "vulkan") {
      ctx.strokeStyle = "rgba(255,123,58," + (0.55 + 0.25 * Math.sin(zeit * 3)) + ")";
      ctx.lineWidth = Math.max(1, 0.07 * K.s);
      for (i = i0 - (i0 % 9); i <= i1; i += 9) {
        X = sx(K, x0 + i * dx); Y = sy(K, h[i] - 1.2);
        ctx.beginPath();
        ctx.moveTo(X, Y); ctx.lineTo(X + 0.4 * K.s, Y + 0.5 * K.s); ctx.lineTo(X + 0.1 * K.s, Y + 1.1 * K.s);
        ctx.lineTo(X + 0.6 * K.s, Y + 1.7 * K.s);
        ctx.stroke();
      }
    } else if (stil === "herbst") {
      // buntes Laub auf dem Weg
      var laub = ["#e8862e", "#d9532b", "#f2b233"];
      for (i = i0 - (i0 % 3); i <= i1; i += 3) {
        var hl = FF.rauschen(i * 1.91, 8) * 0.5 + 0.5;
        X = sx(K, x0 + i * dx + hl); Y = sy(K, h[i]) + 0.02 * K.s;
        ctx.fillStyle = laub[i % 3];
        ctx.beginPath(); ctx.ellipse(X, Y, 0.12 * K.s, 0.05 * K.s, hl * 3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (stil === "fabrik") {
      ctx.strokeStyle = "rgba(0,0,0,0.18)"; ctx.lineWidth = Math.max(1, 0.04 * K.s);
      for (i = i0 - (i0 % 6); i <= i1; i += 6) {
        X = sx(K, x0 + i * dx); Y = sy(K, h[i]);
        ctx.beginPath(); ctx.moveTo(X, Y + 0.05 * K.s); ctx.lineTo(X, Y + 0.6 * K.s); ctx.stroke();
      }
    } else if (stil === "glas") {
      // Glaskanten im Boden: helle Lichtreflexe
      ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = Math.max(1, 0.05 * K.s);
      for (i = i0 - (i0 % 8); i <= i1; i += 8) {
        X = sx(K, x0 + i * dx); Y = sy(K, h[i]);
        ctx.beginPath(); ctx.moveTo(X, Y + 0.4 * K.s); ctx.lineTo(X + 0.7 * K.s, Y + 1.6 * K.s); ctx.stroke();
      }
    } else if (stil === "bausteine") {
      // Noppen auf der Oberfläche und Steinfugen im Boden
      ctx.fillStyle = f.oberflaeche;
      var np = Math.max(2, Math.round(0.8 / dx));
      ctx.beginPath();
      for (i = i0 - (i0 % np); i <= i1; i += np) {
        X = sx(K, x0 + i * dx); Y = sy(K, h[i]);
        ctx.rect(X - 0.17 * K.s, Y - 0.14 * K.s, 0.34 * K.s, 0.16 * K.s);
      }
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.16)"; ctx.lineWidth = Math.max(1, 0.04 * K.s);
      ctx.beginPath();                                       // alle Fugen in EINEM Pfad (schneller)
      for (var reihe = 1; reihe <= 3; reihe++) {
        for (i = i0; i <= i1; i += 4) { X = sx(K, x0 + i * dx); Y = sy(K, h[i] - reihe * 0.9); if (i === i0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y); }
        for (i = i0 - (i0 % 8) + (reihe % 2) * 4; i <= i1; i += 8) { X = sx(K, x0 + i * dx); Y = sy(K, h[i] - reihe * 0.9); ctx.moveTo(X, Y); ctx.lineTo(X, Y - 0.9 * K.s); }
      }
      ctx.stroke();
    } else if (stil === "station") {
      ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.lineWidth = Math.max(1, 0.04 * K.s);
      for (i = i0 - (i0 % 5); i <= i1; i += 5) {                   // Bodenplatten mit Nieten
        X = sx(K, x0 + i * dx); Y = sy(K, h[i]);
        ctx.beginPath(); ctx.moveTo(X, Y + 0.08 * K.s); ctx.lineTo(X, Y + 0.9 * K.s); ctx.stroke();
      }
      ctx.fillStyle = "rgba(122,240,255," + (0.5 + 0.3 * Math.sin(zeit * 3)) + ")";
      for (i = i0 - (i0 % 10); i <= i1; i += 10) { X = sx(K, x0 + i * dx + 0.4); Y = sy(K, h[i]) + 0.45 * K.s; ctx.fillRect(X - 0.06 * K.s, Y - 0.06 * K.s, 0.12 * K.s, 0.12 * K.s); }
    } else if (stil === "mars") {
      for (i = i0 - (i0 % 9); i <= i1; i += 9) {
        var gm = FF.rauschen(i * 0.53, 4) * 0.5 + 0.5;
        X = sx(K, x0 + i * dx); Y = sy(K, h[i] - 0.8 - gm * 1.6);
        ctx.fillStyle = "rgba(60,20,10,0.15)";
        ctx.beginPath(); ctx.ellipse(X, Y, (0.35 + gm * 0.4) * K.s, (0.2 + gm * 0.2) * K.s, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (stil === "meer") {
      // Rippel im Sand
      ctx.strokeStyle = "rgba(150,115,60,0.35)"; ctx.lineWidth = Math.max(1, 0.05 * K.s);
      for (i = i0 - (i0 % 4); i <= i1; i += 4) {
        X = sx(K, x0 + i * dx); Y = sy(K, h[i] - 0.35);
        ctx.beginPath(); ctx.arc(X, Y + 0.25 * K.s, 0.3 * K.s, 1.25 * Math.PI, 1.75 * Math.PI); ctx.stroke();
      }
    } else if (stil === "weihnacht") {
      // Lebkuchenboden: Zuckerguss-Tropfen hängen von der Schneekante, darunter Mandeln und Bonbons
      ctx.fillStyle = "#ffffff";
      for (i = i0 - (i0 % 3); i <= i1; i += 3) {
        var gz = FF.rauschen(i * 0.9, 41) * 0.5 + 0.5, td = (0.25 + gz * 0.55) * K.s, tb = (0.17 + 0.1 * gz) * K.s;
        X = sx(K, x0 + i * dx); Y = sy(K, h[i]);
        ctx.beginPath(); ctx.moveTo(X - tb, Y - 0.02 * K.s); ctx.quadraticCurveTo(X - tb * 0.9, Y + td * 0.7, X, Y + td); ctx.quadraticCurveTo(X + tb * 0.9, Y + td * 0.7, X + tb, Y - 0.02 * K.s); ctx.fill();
      }
      var BON = ["#e8312f", "#2fa84f", "#ffd23f", "#ff8fc0", "#4fa8ff"];
      for (var bn = i0 - (i0 % 11); bn <= i1; bn += 11) {
        var hb = FF.rauschen(bn * 0.77, 23) * 0.5 + 0.5;
        if (hb < 0.35) continue;
        X = sx(K, x0 + bn * dx); Y = sy(K, h[bn] - 1.1 - hb * 2.2);
        ctx.fillStyle = BON[Math.floor(hb * 131) % BON.length];
        ctx.beginPath(); ctx.arc(X, Y, (0.17 + 0.1 * hb) * K.s, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.beginPath(); ctx.arc(X - 0.05 * K.s, Y - 0.05 * K.s, 0.05 * K.s, 0, Math.PI * 2); ctx.fill();
      }
    } else if (stil === "chemie") {
      // Laborfliesen: Fugen parallel zur Oberfläche und senkrecht alle 1,5 m, ab und zu ein Klecks
      ctx.strokeStyle = "rgba(120,150,170,0.35)"; ctx.lineWidth = Math.max(1, 0.04 * K.s);
      ctx.beginPath();
      [0.9, 2.4].forEach(function (tiefe) {
        for (var ii = i0; ii <= i1; ii += 2) { var XX = sx(K, x0 + ii * dx), YY = sy(K, h[ii] - tiefe); if (ii === i0) ctx.moveTo(XX, YY); else ctx.lineTo(XX, YY); }
      });
      for (var jj = i0 - (i0 % 3); jj <= i1; jj += 3) {
        var Xf = sx(K, x0 + jj * dx), Yf = sy(K, h[jj]), off = (Math.round(jj / 3) % 2) * 1.5;
        ctx.moveTo(Xf, Yf + (0.3 + off) * K.s); ctx.lineTo(Xf, Yf + (0.9 + off) * K.s);
      }
      ctx.stroke();
      var KL = ["#5fe03a", "#3f9dff", "#ff5fc8", "#9a5cff", "#ff9a2e"];
      for (var kk = i0 - (i0 % 17); kk <= i1; kk += 17) {
        var hz = FF.rauschen(kk * 0.73, 19) * 0.5 + 0.5;
        if (hz < 0.55) continue;
        ctx.fillStyle = KL[Math.floor(hz * 97) % KL.length]; ctx.globalAlpha = 0.75;
        ctx.beginPath(); ctx.ellipse(sx(K, x0 + kk * dx), sy(K, h[kk]) + 0.04 * K.s, (0.25 + 0.3 * hz) * K.s, 0.06 * K.s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
    } else if (stil === "daten") {
      // Platine: Leiterbahnen parallel zur Oberfläche, Abzweige nach unten mit Lötpunkten,
      // dazu Lichtpunkte, die über die leuchtende Kante flitzen (alles fest an Weltpositionen)
      ctx.strokeStyle = "rgba(70,240,255,0.3)"; ctx.lineWidth = Math.max(1, 0.06 * K.s); ctx.lineJoin = "miter";
      [0.75, 1.55].forEach(function (tiefe, n) {
        ctx.beginPath();
        for (var ii = i0; ii <= i1; ii += 2) { var XX = sx(K, x0 + ii * dx), YY = sy(K, h[ii] - tiefe); if (ii === i0) ctx.moveTo(XX, YY); else ctx.lineTo(XX, YY); }
        for (ii = i0 - (i0 % 14) + n * 7; ii <= i1; ii += 14) {
          var tz = 0.5 + (FF.rauschen(ii * 0.61, 12 + n) * 0.5 + 0.5) * 1.3;
          XX = sx(K, x0 + ii * dx); YY = sy(K, h[ii] - tiefe);
          ctx.moveTo(XX, YY); ctx.lineTo(XX, YY + tz * 0.5 * K.s); ctx.lineTo(XX + tz * 0.5 * K.s, YY + tz * K.s);
        }
        ctx.stroke();
      });
      ctx.fillStyle = "rgba(70,240,255,0.45)";
      for (i = i0 - (i0 % 14); i <= i1; i += 7) {                    // Lötpunkte am Ende der Abzweige
        var n2 = (i / 7) % 2, tz2 = 0.5 + (FF.rauschen(i * 0.61, 12 + n2) * 0.5 + 0.5) * 1.3;
        X = sx(K, x0 + i * dx) + tz2 * 0.5 * K.s; Y = sy(K, h[i] - (n2 ? 1.55 : 0.75)) + tz2 * K.s;
        ctx.beginPath(); ctx.arc(X, Y, 0.1 * K.s, 0, Math.PI * 2); ctx.fill();
      }
      var abstL = 6, xa = x0 + i0 * dx, xe = x0 + i1 * dx, versL = (zeit * 9) % abstL;
      for (var xl = Math.floor((xa - versL) / abstL) * abstL + versL; xl <= xe; xl += abstL) {
        if (xl < xa) continue;
        var Xl = sx(K, xl), Yl = sy(K, gel.hoeheBei(xl)) + 0.03 * K.s;
        ctx.fillStyle = "rgba(70,240,255,0.35)"; ctx.fillRect(Xl - 0.5 * K.s, Yl - 0.08 * K.s, 0.5 * K.s, 0.16 * K.s);
        ctx.fillStyle = "#e8fdff"; ctx.fillRect(Xl - 0.14 * K.s, Yl - 0.06 * K.s, 0.18 * K.s, 0.12 * K.s);
      }
    } else if (stil === "mond") {
      for (i = i0 - (i0 % 11); i <= i1; i += 11) {
        var g2 = FF.rauschen(i * 0.37, 9) * 0.5 + 0.5;
        X = sx(K, x0 + i * dx); Y = sy(K, h[i] - 0.9 - g2 * 1.5);
        ctx.fillStyle = "rgba(0,0,0,0.12)";
        ctx.beginPath(); ctx.ellipse(X, Y, (0.4 + g2 * 0.5) * K.s, (0.25 + g2 * 0.25) * K.s, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  /* Pfützen: Wasser von der Oberfläche (kleine Wellen) bis zum Boden; bei Regen
     ploppen Ringe auf. Das Wasser ist leicht durchsichtig (der Boden schimmert durch). */
  function zeichneWasser(ctx, K, gel, welt, zeit, x0, x1) {
    var P = gel.pfuetzen, farbe = welt.farben.wasser || "#5fa8de", matsch = welt.wasser && welt.wasser.schlamm;
    for (var i = 0; i < P.length; i++) {
      var p = P[i];
      if (p.x1 < x0 - 1 || p.x0 > x1 + 1) continue;
      var Y = sy(K, p.y), x, schritt = Math.max(0.25, Math.min(0.5, 6 / K.s));
      ctx.beginPath(); ctx.moveTo(sx(K, p.x0), Y);
      for (x = p.x0 + schritt; x < p.x1; x += schritt) ctx.lineTo(sx(K, x), Y + Math.sin(x * 2.3 + zeit * 3) * 0.03 * K.s);
      ctx.lineTo(sx(K, p.x1), Y);
      for (x = p.x1; x > p.x0; x -= schritt) ctx.lineTo(sx(K, x), sy(K, Math.min(gel.hoeheBei(x), p.y)));
      ctx.closePath();
      var gr = ctx.createLinearGradient(0, Y, 0, Y + 0.8 * K.s);
      gr.addColorStop(0, hell(farbe, 0.25)); gr.addColorStop(1, dunkel(farbe, 0.25));
      ctx.globalAlpha = matsch ? 0.95 : 0.78; ctx.fillStyle = gr; ctx.fill(); ctx.globalAlpha = 1;
      var w = p.x1 - p.x0;
      if (matsch) {                                          // Matsch: dunkle Klumpen, blubbernde Blasen, kaum Glanz
        ctx.fillStyle = hell(farbe, 0.18);                    // hellere Matsch-Oberfläche
        ctx.beginPath(); ctx.moveTo(sx(K, p.x0), Y);
        for (x = p.x0 + schritt; x < p.x1; x += schritt) ctx.lineTo(sx(K, x), Y + Math.sin(x * 1.7 + zeit) * 0.025 * K.s);
        ctx.lineTo(sx(K, p.x1), Y);
        for (x = p.x1; x > p.x0; x -= schritt) ctx.lineTo(sx(K, x), Math.min(sy(K, Math.min(gel.hoeheBei(x), p.y)), Y + 0.14 * K.s));
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = dunkel(farbe, 0.3);
        for (var mk = 0; mk < w / 1.2; mk++) {
          var xk = p.x0 + 0.4 + (w - 0.8) * zufall01(mk + i * 31, 21);
          ctx.beginPath(); ctx.ellipse(sx(K, xk), Y + 0.04 * K.s, (0.18 + 0.2 * zufall01(mk + i * 31, 22)) * K.s, 0.06 * K.s, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = hell(farbe, 0.3); ctx.lineWidth = Math.max(1, 0.035 * K.s);
        for (var mb = 0; mb < w / 2.5; mb++) {
          var ub = (zeit * 0.7 + zufall01(mb + i * 13, 23)) % 1, xb = p.x0 + 0.5 + (w - 1) * zufall01(mb + i * 13, 24);
          ctx.globalAlpha = ub < 0.8 ? 0.8 : (1 - ub) * 4;
          ctx.beginPath(); ctx.arc(sx(K, xb), Y - 0.02 * K.s, (0.04 + 0.12 * Math.min(1, ub / 0.8)) * K.s, Math.PI, 0); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = welt.wasser.schleim ? "rgba(220,255,160,0.9)" : dunkel(farbe, 0.4); ctx.lineWidth = Math.max(1.5, 0.07 * K.s);
        ctx.beginPath(); ctx.moveTo(sx(K, p.x0 + 0.1), Y); ctx.lineTo(sx(K, p.x1 - 0.1), Y); ctx.stroke();
        if (welt.wasser.schleim) {                             // Schleim zieht Fäden am Rand
          ctx.strokeStyle = "rgba(140,240,70,0.8)"; ctx.lineWidth = Math.max(1, 0.05 * K.s);
          [p.x0 + 0.3, p.x1 - 0.3].forEach(function (xf, n) {
            var lang = (0.25 + 0.15 * Math.sin(zeit * 1.3 + n * 2 + i)) * K.s;
            ctx.beginPath(); ctx.moveTo(sx(K, xf), Y); ctx.quadraticCurveTo(sx(K, xf) + (n ? 6 : -6), Y - lang * 0.6, sx(K, xf) + (n ? 3 : -3), Y - lang); ctx.stroke();
          });
        }
        continue;
      }
      // Spiegelung: heller Rand und zwei Glanzstriche
      ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = Math.max(1, 0.05 * K.s); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(sx(K, p.x0 + 0.1), Y); ctx.lineTo(sx(K, p.x1 - 0.1), Y); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.beginPath(); ctx.moveTo(sx(K, p.x0 + w * 0.2), Y + 0.12 * K.s); ctx.lineTo(sx(K, p.x0 + w * 0.38), Y + 0.12 * K.s);
      ctx.moveTo(sx(K, p.x0 + w * 0.55), Y + 0.22 * K.s); ctx.lineTo(sx(K, p.x0 + w * 0.66), Y + 0.22 * K.s); ctx.stroke();
      if (welt.wetter === "regen") {                         // Regentropfen-Ringe
        ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = Math.max(1, 0.03 * K.s);
        for (var k = 0; k < w / 1.5; k++) {
          var u = (zeit * 1.4 + zufall01(k + i * 17, 9)) % 1, xr = p.x0 + 0.3 + (w - 0.6) * zufall01(k + i * 17 + Math.floor(zeit * 1.4 + zufall01(k + i * 17, 9)), 10);
          ctx.globalAlpha = 1 - u;
          ctx.beginPath(); ctx.ellipse(sx(K, xr), Y, (0.05 + 0.3 * u) * K.s, (0.02 + 0.08 * u) * K.s, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  /* Hüpfpilze: roter Pilzhut mit weißen Tupfen auf der Kuppel im Boden. Nach dem
     Abprall wabbelt er kurz (t = Sekunden seit "boing", Fahrtzeit). */
  function zeichneTrampoline(ctx, K, gel, fahrzeit) {
    var T = gel.trampoline;
    for (var i = 0; i < T.length; i++) {
      var t = T[i], X0 = sx(K, t.x0 - 0.35), X1 = sx(K, t.x1 + 0.35);
      if (X1 < -20 || X0 > K.b + 20) continue;
      var basis = gel.hoeheBei(t.x0 - 0.5), dt = fahrzeit - t.boing;
      var wabbel = dt >= 0 && dt < 0.8 ? Math.sin(dt * 28) * Math.exp(-dt * 5) * 0.25 : 0;
      var top = function (x) { var u = (x - t.x0) / (t.x1 - t.x0); return basis + (t.H + 0.12) * (1 - wabbel) * Math.sin(Math.PI * Math.max(0, Math.min(1, u)) * 0.92 + Math.PI * 0.04); };
      if (gel.welt.trampolinStil === "schleim") {                   // Wackelschleim: grüner Glibberhügel mit Glanz und Blasen
        var wb = dt >= 0 && dt < 1.2 ? Math.sin(dt * 18) * Math.exp(-dt * 3.5) : 0;
        ctx.beginPath(); ctx.moveTo(X0, sy(K, basis + 0.05));
        for (var xw = t.x0 - 0.35; xw <= t.x1 + 0.35; xw += 0.2) {
          var uw = (xw - t.x0) / (t.x1 - t.x0);
          ctx.lineTo(sx(K, xw + Math.sin(uw * Math.PI * 2) * wb * 0.15), sy(K, top(xw) + Math.sin(uw * 9 + fahrzeit * 3) * 0.04));
        }
        ctx.lineTo(X1, sy(K, basis + 0.05)); ctx.closePath();
        var gw = ctx.createLinearGradient(0, sy(K, basis + t.H + 0.2), 0, sy(K, basis));
        gw.addColorStop(0, "rgba(170,255,110,0.92)"); gw.addColorStop(1, "rgba(60,180,40,0.92)");
        ctx.fillStyle = gw; ctx.fill();
        ctx.strokeStyle = "rgba(30,110,20,0.6)"; ctx.lineWidth = Math.max(1, 0.05 * K.s); ctx.stroke();
        ctx.fillStyle = "rgba(235,255,210,0.75)";
        for (var bb = 0; bb < 5; bb++) {
          var ub = ((fahrzeit * 0.25 + bb / 5) % 1), xb = t.x0 + (t.x1 - t.x0) * (0.15 + 0.7 * ((bb * 0.37) % 1));
          ctx.beginPath(); ctx.arc(sx(K, xb), sy(K, basis + (top(xb) - basis) * ub), (0.05 + 0.05 * ub) * K.s, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = Math.max(1, 0.08 * K.s);
        ctx.beginPath(); ctx.arc(sx(K, t.x0 + (t.x1 - t.x0) * 0.35), sy(K, basis + t.H * 0.55), (t.x1 - t.x0) * 0.22 * K.s, 1.15 * Math.PI, 1.45 * Math.PI); ctx.stroke();
        continue;
      }
      if (gel.welt.trampolinStil === "taste") {                     // Datenwelt: großer leuchtender Enter-Knopf
        var Xa = sx(K, t.x0 - 0.45), Xb = sx(K, t.x1 + 0.45), Yg = sy(K, basis), plat = 0.22 * K.s;
        var leucht = dt >= 0 && dt < 0.6 ? 1 - dt / 0.6 : 0;
        ctx.fillStyle = "#1b2433";                                   // Sockel
        ctx.beginPath(); ctx.moveTo(Xa, Yg + 0.1 * K.s); ctx.lineTo(Xa + plat * 0.5, Yg - plat); ctx.lineTo(Xb - plat * 0.5, Yg - plat); ctx.lineTo(Xb, Yg + 0.1 * K.s); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "rgba(70,240,255," + (0.35 + 0.6 * leucht) + ")";
        ctx.fillRect(Xa + plat * 0.5, Yg - plat, Xb - Xa - plat, Math.max(2, 0.05 * K.s));
        ctx.beginPath(); ctx.moveTo(X0, sy(K, basis + 0.05));
        for (var xt = t.x0 - 0.35; xt <= t.x1 + 0.35; xt += 0.25) ctx.lineTo(sx(K, xt), sy(K, top(xt)));
        ctx.lineTo(X1, sy(K, basis + 0.05)); ctx.closePath();
        var gt = ctx.createLinearGradient(0, sy(K, basis + t.H + 0.2), 0, sy(K, basis));
        gt.addColorStop(0, leucht ? "#c8fbff" : "#7ff4ff"); gt.addColorStop(1, "#1c5fd6");
        ctx.fillStyle = gt; ctx.fill();
        ctx.strokeStyle = "#103a8a"; ctx.lineWidth = Math.max(1, 0.06 * K.s); ctx.stroke();
        ctx.beginPath();                                             // leuchtender Rand oben
        for (xt = t.x0 - 0.2; xt <= t.x1 + 0.2; xt += 0.25) { var Yt = sy(K, top(xt) - 0.06); if (xt === t.x0 - 0.2) ctx.moveTo(sx(K, xt), Yt); else ctx.lineTo(sx(K, xt), Yt); }
        ctx.strokeStyle = "rgba(200,252,255," + (0.6 + 0.4 * leucht) + ")"; ctx.lineWidth = Math.max(1.5, 0.07 * K.s); ctx.stroke();
        var xc = (t.x0 + t.x1) / 2, yc = basis + (top(xc) - basis) * 0.45, q = Math.min(t.H * 0.4, (t.x1 - t.x0) * 0.12) * K.s;
        var Xc = sx(K, xc), Yc = sy(K, yc);
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(2, q * 0.28); ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.beginPath(); ctx.moveTo(Xc + q, Yc - q * 0.9); ctx.lineTo(Xc + q, Yc + q * 0.3); ctx.lineTo(Xc - q, Yc + q * 0.3); ctx.stroke();   // ⏎
        ctx.beginPath(); ctx.moveTo(Xc - q * 0.45, Yc - q * 0.25); ctx.lineTo(Xc - q, Yc + q * 0.3); ctx.lineTo(Xc - q * 0.45, Yc + q * 0.85); ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = Math.max(1, 0.08 * K.s);
        ctx.beginPath(); ctx.arc(sx(K, t.x0 + (t.x1 - t.x0) * 0.35), sy(K, basis + t.H * 0.55), (t.x1 - t.x0) * 0.22 * K.s, 1.15 * Math.PI, 1.45 * Math.PI); ctx.stroke();
        continue;
      }
      if (gel.welt.trampolinStil === "trommel" && FF.Musik) { FF.Musik.zeichneTrommel(ctx, K, t, basis, top, dt); continue; }   // Musikwelt (musik.js)
      if (gel.welt.trampolinStil === "batterie" && FF.Feuerwerk) {   // Silvesterwelt: Feuerwerks-Batterie (feuerwerk.js)
        FF.Feuerwerk.prototype.zeichneBatterie(ctx, K, t, basis, top, dt);
        continue;
      }
      if (gel.welt.trampolinStil === "matte") {                     // echtes Trampolin: Beine, Rahmen, blaue Matte
        ctx.strokeStyle = "#3a4152"; ctx.lineWidth = Math.max(2, 0.12 * K.s); ctx.lineCap = "round";
        ctx.beginPath();
        [0.05, 0.5, 0.95].forEach(function (q) { var xq = t.x0 + (t.x1 - t.x0) * q; ctx.moveTo(sx(K, xq), sy(K, basis)); ctx.lineTo(sx(K, xq), sy(K, top(xq))); });
        ctx.stroke();
        ctx.beginPath();
        for (var xm = t.x0; xm <= t.x1 + 0.01; xm += 0.25) { var Ym = sy(K, top(xm) + 0.05); if (xm === t.x0) ctx.moveTo(sx(K, xm), Ym); else ctx.lineTo(sx(K, xm), Ym); }
        ctx.strokeStyle = "#2f6fd6"; ctx.lineWidth = Math.max(4, 0.26 * K.s); ctx.stroke();
        ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = Math.max(2, 0.08 * K.s); ctx.stroke();
        continue;
      }
      ctx.beginPath(); ctx.moveTo(X0, sy(K, basis + 0.05));
      for (var x = t.x0 - 0.35; x <= t.x1 + 0.35; x += 0.25) ctx.lineTo(sx(K, x), sy(K, top(x)));
      ctx.lineTo(X1, sy(K, basis + 0.05));
      ctx.quadraticCurveTo((X0 + X1) / 2, sy(K, basis - 0.12), X0, sy(K, basis + 0.05));
      var gr = ctx.createLinearGradient(0, sy(K, basis + t.H + 0.2), 0, sy(K, basis));
      gr.addColorStop(0, "#ff6a5a"); gr.addColorStop(1, "#c42a20");
      ctx.fillStyle = gr; ctx.fill();
      ctx.strokeStyle = "rgba(90,20,20,0.55)"; ctx.lineWidth = Math.max(1, 0.05 * K.s); ctx.stroke();
      ctx.fillStyle = "#fffaf0";
      [[0.18, 0.45, 0.2], [0.42, 0.7, 0.26], [0.68, 0.55, 0.22], [0.86, 0.3, 0.15], [0.3, 0.2, 0.12], [0.58, 0.25, 0.14]].forEach(function (d) {
        var xd = t.x0 + (t.x1 - t.x0) * d[0], yd = basis + (top(xd) - basis) * d[1];
        ctx.beginPath(); ctx.ellipse(sx(K, xd), sy(K, yd), d[2] * K.s, d[2] * 0.7 * K.s, 0, 0, Math.PI * 2); ctx.fill();
      });
      ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = Math.max(1, 0.08 * K.s);
      ctx.beginPath(); ctx.arc(sx(K, t.x0 + (t.x1 - t.x0) * 0.35), sy(K, basis + t.H * 0.55), (t.x1 - t.x0) * 0.22 * K.s, 1.15 * Math.PI, 1.45 * Math.PI); ctx.stroke();
    }
  }

  /* =========================================================================
     3) WETTER (Schnee, Regen, Laub, Blasen, Glühwürmchen, Feuerwerk …)
     ========================================================================= */
  function Wetter() { this.teile = []; this.art = null; this.letztesX = null; this.bursts = []; this.naechster = 0; }
  var HINTEN = { sterne: true, feuerwerk: true };     // diese Arten liegen hinter den Bergen
  Wetter.prototype.setze = function (art, K) {
    this.art = art; this.teile = []; this.bursts = []; this.naechster = 0.6; this.letztesX = null; this.letztesY = null;
    if (!art) return;
    // Wenige Teilchen: Sie liegen vor dem Auto und sollen nicht ablenken
    var n = { sterne: 70, feuerwerk: 40, schnee: 20, noten: 12, schleim: 12, binaer: 26, glitzer: 18, regen: 46, laub: 22, blasen: 18, gluehwuermchen: 16, marsstaub: 26, adler: 3, fledermaeuse: 7 }[art] || 14;
    for (var i = 0; i < n; i++) {
      this.teile.push({ x: Math.random() * (K.b || 800), y: (art === "gluehwuermchen" ? 0.4 + 0.35 * Math.random() : Math.random()) * (K.h || 400), p: Math.random() * 6.28, g: 0.5 + Math.random() });
    }
  };
  Wetter.prototype.zeichne = function (ctx, K, dt, zeit, hinten) {
    var art = this.art;
    if (!art || !!HINTEN[art] !== hinten) return;
    var dx = this.letztesX === null ? 0 : (K.x - this.letztesX) * K.s;
    this.letztesX = K.x;
    // Auch senkrecht mit der Kamera: Springt das Auto, bleibt der Schnee in der Luft
    // stehen statt am Bildschirm zu kleben (0,6 wie waagrecht: etwas hinter dem Auto)
    var dy = this.letztesY === undefined || this.letztesY === null ? 0 : (K.y - this.letztesY) * K.s;
    this.letztesY = K.y;
    if (Math.abs(dx) > K.b * 0.5) dx = 0;
    if (Math.abs(dy) > K.h * 0.5) dy = 0;
    var B = K.b, H = K.h;
    if (art === "feuerwerk") this.feuerwerk(ctx, K, dt);
    for (var i = 0; i < this.teile.length; i++) {
      var t = this.teile[i];
      if (art === "sterne" || art === "feuerwerk") {
        var x = ((t.x - himmelVersatz(K, 0.02)) % B + B) % B;
        ctx.fillStyle = "rgba(255,255,255," + (0.4 + 0.5 * Math.abs(Math.sin(zeit * 1.5 + t.p))) + ")";
        ctx.fillRect(x, t.y * 0.65, 1.5 * t.g, 1.5 * t.g);
        continue;
      }
      if (art === "schnee") { t.y += (30 + 25 * t.g) * dt; t.x += Math.sin(zeit + t.p) * 12 * dt - dx * 0.6; }
      else if (art === "blaetter") { t.y += (25 + 15 * t.g) * dt; t.x += Math.sin(zeit * 0.8 + t.p) * 30 * dt - dx * 0.6; }
      else if (art === "konfetti") { t.y += (22 + 12 * t.g) * dt; t.x += Math.sin(zeit + t.p) * 15 * dt - dx * 0.6; }
      else if (art === "funken") { t.y -= (30 + 30 * t.g) * dt; t.x += Math.sin(zeit * 2 + t.p) * 10 * dt - dx * 0.6; }
      else if (art === "staub") { t.y += Math.sin(zeit * 0.7 + t.p) * 6 * dt; t.x += (-14 - 10 * t.g) * dt - dx * 0.8; }
      else if (art === "glitzer") { t.y += Math.sin(zeit * 0.5 + t.p) * 5 * dt - 3 * dt; t.x += Math.cos(zeit * 0.4 + t.p) * 4 * dt - dx * 0.7; }
      else if (art === "noten") { t.y -= (14 + 12 * t.g) * dt; t.x += Math.sin(zeit * 0.9 + t.p) * 14 * dt - dx * 0.6; }
      else if (art === "regen") { t.y += (620 + 260 * t.g) * dt; t.x += -90 * dt - dx * 0.9; }
      else if (art === "schleim") { t.y += (70 + 70 * t.g) * dt; t.x += -dx * 0.6; }
      else if (art === "binaer") { t.y += (35 + 45 * t.g) * dt; t.x += -dx * 0.6; }
      else if (art === "pollen") { t.y += Math.sin(zeit * 0.6 + t.p) * 8 * dt - 4 * dt; t.x += (10 + 6 * t.g) * dt - dx * 0.7; }
      else if (art === "laub") {                                  // fliegt mit dem Wind (windJetzt: −1 … 1)
        t.y += (18 + 14 * t.g) * dt + Math.sin(zeit * 1.7 + t.p) * 20 * dt;
        t.x += (windJetzt * (160 + 120 * t.g) + Math.sin(zeit * 0.8 + t.p) * 25) * dt - dx * 0.7;
      }
      else if (art === "marsstaub") {                             // Staubsturm: fliegt mit dem Wind
        t.y += Math.sin(zeit * 0.9 + t.p) * 10 * dt; t.x += (windJetzt * (240 + 160 * t.g) - 15) * dt - dx * 0.8;
      }
      else if (art === "adler" || art === "fledermaeuse") {
        // Hängen an der Landschaft (weit weg: wenig Parallaxe) und ziehen nur langsam
        // selbst weiter – bei langsamer Fahrt fliegen sie also nicht durchs Bild
        var adler = art === "adler", spanne = B + 160;
        if (t.ox === undefined) t.ox = t.x;
        t.ox += (adler ? 6 + 4 * t.g : (t.p > 3 ? 1 : -1) * (12 + 10 * t.g)) * dt;
        t.x = ((t.ox - himmelVersatz(K, adler ? 0.1 : 0.3) + Math.sin(zeit * (adler ? 0.25 : 0.9) + t.p) * (adler ? 40 : 25)) % spanne + spanne) % spanne - 80;
        t.y = adler ? H * (0.1 + 0.12 * t.g) + Math.sin(zeit * 0.35 + t.p) * H * 0.04
                    : H * (0.15 + 0.3 * ((t.p * 7) % 1)) + Math.sin(zeit * 3 + t.p * 5) * 12;
        t.frei = true;
      }
      else if (art === "blasen") { t.y -= (28 + 30 * t.g) * dt; t.x += Math.sin(zeit * 2 + t.p) * 9 * dt - dx * 0.6; }
      else if (art === "gluehwuermchen") {
        t.y += Math.sin(zeit * 0.9 + t.p * 2) * 16 * dt; t.x += Math.cos(zeit * 0.7 + t.p * 3) * 20 * dt - dx * 0.55;
        if (t.y < H * 0.4) t.y += 40 * dt;                        // bleiben über dem Boden, nicht im Himmel
        if (t.y > H * 0.75) t.y -= 40 * dt;
      }
      if (!t.frei && art !== "gluehwuermchen") t.y += dy * 0.6;
      if (t.y > H + 10) { t.y = -10; t.x = Math.random() * B; }
      if (t.y < -10) { t.y = H + 10; t.x = Math.random() * B; }
      if (!t.frei) t.x = ((t.x % (B + 20)) + B + 20) % (B + 20) - 10;
      if (art === "schnee") {
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.beginPath(); ctx.arc(t.x, t.y, 1.5 + t.g * 1.8, 0, Math.PI * 2); ctx.fill();
      } else if (art === "blaetter") {
        ctx.fillStyle = i % 3 ? "#5fbf4a" : "#9bdc5a";
        ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(zeit * 1.5 + t.p);
        ctx.beginPath(); ctx.ellipse(0, 0, 5 * t.g, 2.5 * t.g, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      } else if (art === "konfetti") {
        ctx.fillStyle = ["#ff6fb5", "#ffd23f", "#4fc3ff", "#8ee6b8", "#ffffff"][i % 5];
        ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(zeit * 2 + t.p);
        ctx.fillRect(-3, -1.5, 6, 3); ctx.restore();
      } else if (art === "funken") {
        ctx.fillStyle = "rgba(255," + (120 + 80 * t.g | 0) + ",60," + (0.5 + 0.4 * Math.sin(zeit * 6 + t.p)) + ")";
        ctx.beginPath(); ctx.arc(t.x, t.y, 1.2 + t.g, 0, Math.PI * 2); ctx.fill();
      } else if (art === "glitzer") {
        var gz = 0.5 + 0.5 * Math.sin(zeit * 3 + t.p * 5);
        ctx.fillStyle = t.g > 0.5 ? "rgba(143,232,255," + (0.15 + 0.6 * gz) + ")" : "rgba(213,156,255," + (0.15 + 0.5 * gz) + ")";
        ctx.beginPath(); ctx.arc(t.x, t.y, 0.8 + 1.4 * t.g * gz, 0, Math.PI * 2); ctx.fill();
      } else if (art === "staub") {
        ctx.fillStyle = "rgba(196,150,92," + (0.22 + 0.18 * t.g) + ")";
        ctx.beginPath(); ctx.arc(t.x, t.y, 1.5 + 2.2 * t.g, 0, Math.PI * 2); ctx.fill();
      } else if (art === "noten") {                          // Musikwelt: kleine bunte Noten steigen auf
        ctx.font = "bold " + Math.round(13 + 8 * t.g) + "px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = ["rgba(255,226,122,0.6)", "rgba(255,160,210,0.6)", "rgba(150,220,255,0.6)"][i % 3];
        ctx.fillText(i % 2 ? "\u266A" : "\u266B", t.x, t.y + Math.sin(zeit * 2 + t.p) * 3);
      } else if (art === "binaer") {                         // Datenwelt: Einsen und Nullen rieseln herab und wechseln ab und zu
        var ziffer = (i + Math.floor(zeit * 0.9 + t.p * 3)) % 2 ? "1" : "0";
        ctx.font = "bold " + Math.round(10 + 7 * t.g) + "px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = i % 3 ? "rgba(70,240,255," + (0.25 + 0.3 * t.g) + ")" : "rgba(126,255,170," + (0.25 + 0.3 * t.g) + ")";
        ctx.fillText(ziffer, t.x, t.y);
      } else if (art === "schleim") {                        // giftgrüner Tropfen (oben spitz)
        var sr = 2.2 + 2.2 * t.g;
        ctx.fillStyle = "rgba(120,235,60,0.85)";
        ctx.beginPath(); ctx.moveTo(t.x, t.y - sr * 2.4);
        ctx.quadraticCurveTo(t.x + sr * 1.1, t.y - sr * 0.3, t.x, t.y + sr);
        ctx.quadraticCurveTo(t.x - sr * 1.1, t.y - sr * 0.3, t.x, t.y - sr * 2.4); ctx.fill();
        ctx.fillStyle = "rgba(230,255,200,0.8)"; ctx.beginPath(); ctx.arc(t.x - sr * 0.3, t.y - sr * 0.3, sr * 0.3, 0, Math.PI * 2); ctx.fill();
      } else if (art === "regen") {
        ctx.strokeStyle = "rgba(215,230,255," + (0.35 + 0.25 * t.g) + ")"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(t.x - 3 - 2 * t.g, t.y - 12 - 8 * t.g); ctx.stroke();
      } else if (art === "pollen") {
        ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 1;
        ctx.beginPath();
        for (var pk = 0; pk < 6; pk++) { var pw = pk * Math.PI / 3 + t.p; ctx.moveTo(t.x, t.y); ctx.lineTo(t.x + Math.cos(pw) * 4 * t.g, t.y + Math.sin(pw) * 4 * t.g); }
        ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.beginPath(); ctx.arc(t.x, t.y, 1.3, 0, Math.PI * 2); ctx.fill();
      } else if (art === "laub") {
        if (i % 4 === 0 && Math.abs(windJetzt) > 0.35) {          // Windstriche zeigen, woher der Wind kommt
          var lw = 40 + 30 * t.g, rw = windJetzt > 0 ? 1 : -1;
          ctx.strokeStyle = "rgba(255,255,255," + (0.35 * Math.abs(windJetzt)) + ")"; ctx.lineWidth = 2; ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(t.x - rw * lw, t.y); ctx.quadraticCurveTo(t.x - rw * lw * 0.3, t.y - 6, t.x, t.y - 2); ctx.stroke();
          continue;
        }
        ctx.fillStyle = ["#e8862e", "#d9532b", "#f2b233", "#b8682a"][i % 4];
        ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(zeit * 2.5 * (0.5 + t.g) + t.p);
        ctx.beginPath(); ctx.ellipse(0, 0, 5 * t.g + 2, 2.5 * t.g + 1, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      } else if (art === "marsstaub") {
        var ms = Math.abs(windJetzt);
        ctx.fillStyle = "rgba(214,140,95," + (0.18 + 0.3 * ms * t.g) + ")";
        ctx.beginPath(); ctx.ellipse(t.x, t.y, 2 + 9 * ms * t.g, 1.5 + 1.5 * t.g, 0, 0, Math.PI * 2); ctx.fill();
      } else if (art === "adler") {
        var aw = 18 + 10 * t.g, fl = Math.sin(zeit * 2 + t.p) * 0.25;
        ctx.fillStyle = "#4a3a2e";
        ctx.beginPath(); ctx.moveTo(t.x - aw, t.y - aw * (0.15 + fl)); ctx.quadraticCurveTo(t.x - aw * 0.4, t.y - aw * 0.3, t.x, t.y);
        ctx.quadraticCurveTo(t.x + aw * 0.4, t.y - aw * 0.3, t.x + aw, t.y - aw * (0.15 + fl)); ctx.quadraticCurveTo(t.x + aw * 0.4, t.y - aw * 0.05, t.x, t.y + aw * 0.12);
        ctx.quadraticCurveTo(t.x - aw * 0.4, t.y - aw * 0.05, t.x - aw, t.y - aw * (0.15 + fl)); ctx.fill();
        ctx.fillStyle = "#f4f6fb"; ctx.beginPath(); ctx.arc(t.x + aw * 0.12, t.y - aw * 0.05, aw * 0.08, 0, Math.PI * 2); ctx.fill();
      } else if (art === "fledermaeuse") {
        var fw = 9 + 6 * t.g, fs = Math.sin(zeit * 14 + t.p * 3);
        ctx.fillStyle = "#1a1426";
        ctx.beginPath(); ctx.moveTo(t.x, t.y);
        ctx.quadraticCurveTo(t.x - fw * 0.5, t.y - fw * fs * 0.6, t.x - fw, t.y - fw * fs * 0.3); ctx.lineTo(t.x - fw * 0.6, t.y + fw * 0.15); ctx.lineTo(t.x - fw * 0.3, t.y + fw * 0.05);
        ctx.lineTo(t.x, t.y + fw * 0.2); ctx.lineTo(t.x + fw * 0.3, t.y + fw * 0.05); ctx.lineTo(t.x + fw * 0.6, t.y + fw * 0.15);
        ctx.lineTo(t.x + fw, t.y - fw * fs * 0.3); ctx.quadraticCurveTo(t.x + fw * 0.5, t.y - fw * fs * 0.6, t.x, t.y); ctx.fill();
        ctx.fillStyle = "#ffd23f"; ctx.fillRect(t.x - 2, t.y + 1, 1.5, 1.5); ctx.fillRect(t.x + 1, t.y + 1, 1.5, 1.5);
      } else if (art === "blasen") {
        var br = 1.5 + 3 * t.g;
        ctx.strokeStyle = "rgba(225,248,255,0.6)"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(t.x, t.y, br, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.beginPath(); ctx.arc(t.x - br * 0.35, t.y - br * 0.35, br * 0.25, 0, Math.PI * 2); ctx.fill();
      } else if (art === "gluehwuermchen") {
        var gw = Math.max(0, Math.sin(zeit * 1.6 + t.p * 5)) * 0.85 + 0.15;   // blinken langsam auf und ab
        var gr2 = 9 * t.g + 4;
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5 * gw;
        ctx.drawImage(fleck("210,255,110"), t.x - gr2, t.y - gr2, 2 * gr2, 2 * gr2);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
        ctx.fillStyle = "rgba(250,255,200," + gw + ")"; ctx.beginPath(); ctx.arc(t.x, t.y, 1.2 + 0.5 * t.g, 0, Math.PI * 2); ctx.fill();
      }
    }
  };

  /* Feuerwerk über dem Achterbahn-Park: alle 1–2 s eine bunte Blüte */
  var FEUERWERK_FARBEN = ["#ff6fb5", "#ffd23f", "#6fd6ff", "#8ee6b8", "#ff8a5c", "#c9a0ff"];
  Wetter.prototype.feuerwerk = function (ctx, K, dt) {
    this.naechster -= dt;
    if (this.naechster <= 0) {
      this.naechster = 0.9 + Math.random() * 1.3;
      this.bursts.push({ x: K.b * (0.1 + Math.random() * 0.8), y: K.h * (0.1 + Math.random() * 0.28), t: 0,
                         dauer: 1.5 + Math.random() * 0.5, r: Math.min(K.b, K.h) * (0.07 + Math.random() * 0.06),
                         farbe: FEUERWERK_FARBEN[Math.floor(Math.random() * FEUERWERK_FARBEN.length)], n: 14 + Math.floor(Math.random() * 8) });
    }
    for (var i = this.bursts.length - 1; i >= 0; i--) {
      var b = this.bursts[i];
      b.t += dt;
      var u = b.t / b.dauer;
      if (u >= 1) { this.bursts.splice(i, 1); continue; }
      var rad = b.r * (1 - (1 - u) * (1 - u)), sinken = b.r * 0.35 * u * u;
      ctx.globalAlpha = 1 - u;
      ctx.fillStyle = b.farbe;
      for (var k = 0; k < b.n; k++) {
        var w = k / b.n * Math.PI * 2;
        ctx.beginPath(); ctx.arc(b.x + Math.cos(w) * rad, b.y + Math.sin(w) * rad + sinken, 2.2 - u, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  };

  /* =========================================================================
     4) NACHT (Nachtwald): Ein dunkler Schleier, in den die Lichter Löcher
     schneiden – Scheinwerferkegel, Licht ums Auto, Laternen, Lagerfeuer,
     Leuchtpilze, Mond, und ein Schimmer um Münzen und Kanister,
     damit Kinder sie auch im Dunkeln finden. Gemalt in halber Auflösung in ein
     eigenes Bild (weich und schnell), dann einmal über die Szene gelegt.
     ========================================================================= */
  // Leuchtende Requisiten: [Höhe der Lichtquelle (Anteil der Größe), Radius (× Größe), Stärke, Farbe für das warme Leuchten]
  var LEUCHTEN = { laterne: [0.8, 2.2, 0.85, "255,190,90"], zelt: [0.12, 2.4, 0.8, "255,150,60"], pilz: [0.7, 1.6, 0.6, "143,232,255"],
                   laternenkuerbis: [0.45, 1.8, 0.75, "255,170,60"] };
  /* Lichtfleck (weich, Farbe "r,g,b") und Scheinwerferkegel werden EINMAL vorgemalt und
     danach nur noch kopiert – Farbverläufe in jedem Bild neu anzulegen ist auf alten
     Tablets teuer (gemessen: halbe Bildrate). */
  var fleckCache = {}, kegelBild = null, KEGEL_OEFF = 0.34;
  function fleck(farbe) {
    var c = fleckCache[farbe];
    if (c) return c;
    c = fleckCache[farbe] = document.createElement("canvas"); c.width = c.height = 64;
    var g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(" + farbe + ",1)"); gr.addColorStop(0.5, "rgba(" + farbe + ",0.45)"); gr.addColorStop(1, "rgba(" + farbe + ",0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return c;
  }
  function kegel() {                         // zeigt nach rechts, Spitze bei (0, 128)
    if (kegelBild) return kegelBild;
    var c = kegelBild = document.createElement("canvas"); c.width = 256; c.height = 256;
    var g = c.getContext("2d");
    g.beginPath(); g.moveTo(0, 128);
    for (var k = -1; k <= 1.001; k += 0.125) g.lineTo(Math.cos(k * KEGEL_OEFF) * 256, 128 + Math.sin(k * KEGEL_OEFF) * 256);
    g.closePath();
    var gr = g.createRadialGradient(0, 128, 0, 0, 128, 256);
    gr.addColorStop(0, "rgba(0,0,0,0.95)"); gr.addColorStop(0.55, "rgba(0,0,0,0.7)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fill();
    return c;
  }
  /* sz.nachtEbene: eigenes <canvas> über dem Spielfeld (spiel.js). Dann legt der Browser
     den Schleier selbst darüber und skaliert ihn (auf Tablets per Grafikchip) – das
     Darübermalen auf dem großen Spielfeld kostete gemessen ein Drittel der Bildzeit.
     Ohne Ebene (Tests, Vorschau) wird er wie früher aufs Spielfeld gemalt. */
  var nachtBild = null;
  function zeichneNacht(ctx, K, f, sz) {
    var N = f.welt.nacht;
    if (!N || typeof document === "undefined") return;
    var q = 0.4, w = Math.max(1, Math.ceil(K.b * q)), h = Math.max(1, Math.ceil(K.h * q));
    if (sz.nachtEbene) nachtBild = sz.nachtEbene;
    else if (!nachtBild || nachtBild === sz.nachtEbene) nachtBild = document.createElement("canvas");
    if (nachtBild.width !== w || nachtBild.height !== h) { nachtBild.width = w; nachtBild.height = h; }
    var g = nachtBild.getContext("2d"), s = K.s, gel = f.gelaende, i, schwarz = fleck("0,0,0"), warm = [];
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    g.clearRect(0, 0, w, h);
    g.fillStyle = "rgba(5,9,30," + N.dunkel + ")"; g.fillRect(0, 0, w, h);
    // 1) Löcher in den Schleier schneiden
    g.globalCompositeOperation = "destination-out";
    g.setTransform(q, 0, 0, q, 0, 0);
    function licht(X, Y, R, a) {
      if (X < -R || X > K.b + R || Y < -R || Y > K.h + R) return;
      g.globalAlpha = Math.min(1, a); g.drawImage(schwarz, X - R, Y - R, 2 * R, 2 * R);
    }
    licht(K.b * 0.8, K.h * 0.3, Math.min(K.b, K.h) * 0.32, 0.55);                // Mond
    var fz = f.fz, C = fz.chassis, ca = Math.cos(C.a), sa = Math.sin(C.a), xv = 0, strahl = null;
    f.def.huelle.forEach(function (p) { xv = Math.max(xv, p[0]); });
    licht(sx(K, C.x), sy(K, C.y + 0.3), 4.2 * s, 0.9);                         // ums Auto
    if (f.zustand !== "hilfe") {                                               // Scheinwerferkegel
      var HX = sx(K, C.x + ca * (xv - 0.1) - sa * 0.1), HY = sy(K, C.y + sa * (xv - 0.1) + ca * 0.1), L = 17 * s;
      strahl = [HX, HY, L];
      g.globalAlpha = 1; g.save(); g.translate(HX, HY); g.rotate(-C.a); g.drawImage(kegel(), 0, -L / 2, L, L); g.restore();
    }
    if (sz.geist) licht(sx(K, sz.geist.fz.chassis.x), sy(K, sz.geist.fz.chassis.y), 3.2 * s, 0.6);
    var b = sichtbereich(K, gel), D = gel.deko;
    for (i = 0; i < D.length; i++) {                                           // Laternen, Lagerfeuer, Leuchtpilze
      var d = D[i], Lq = d.typ && LEUCHTEN[d.typ];
      if (!Lq || d.x < b[2] - 8 || d.x > b[3] + 8 || d.fuss === undefined) continue;
      var X = sx(K, d.x), Y = sy(K, d.fuss + d.groesse * Lq[0]), R = d.groesse * Lq[1] * s;
      licht(X, Y, R, Lq[2] * (0.9 + 0.1 * Math.sin(sz.zeit * 7 + d.x)));
      warm.push([X, Y, R * 0.75, Lq[3]]);
    }
    var M = gel.muenzen;                                                       // Münzen, Kanister, Raketen schimmern
    for (i = 0; i < M.length; i++) if (!M[i].weg && M[i].x > b[2] - 2 && M[i].x < b[3] + 2) licht(sx(K, M[i].x), sy(K, M[i].y), (M[i].wert >= 100 ? 1.6 : 1.05) * s, 0.6);
    [gel.tanks, gel.raketen || []].forEach(function (Lst) {
      for (var j = 0; j < Lst.length; j++) if (!Lst[j].weg && Lst[j].x > b[2] - 2 && Lst[j].x < b[3] + 2) licht(sx(K, Lst[j].x), sy(K, Lst[j].y + 0.5), 1.8 * s, 0.75);
    });
    if (isFinite(gel.ziel)) licht(sx(K, gel.ziel), sy(K, gel.hoeheBei(gel.ziel) + 2.5), 6 * s, 0.9);
    for (i = 0; i < gel.spuk.length; i++) {                                     // Geister leuchten
      var sa = spukZustand(gel.spuk[i], C.x);
      if (sa > 0) licht(sx(K, gel.spuk[i].x), sy(K, gel.hoeheBei(gel.spuk[i].x) + 0.6 + 2.2 * sa), 2.4 * s, 0.9 * sa);
    }
    if (sz.nachtEbene) {
      // Die Ebene liegt über ALLEM auf dem Spielfeld: Schwebetexte und Instrumente frei lassen
      for (i = 0; i < sz.texte.length; i++) {
        var tx = sz.texte[i];
        licht(sx(K, tx.x), sy(K, tx.y) - tx.t / tx.dauer * 1.4 * s, (tx.gross ? 2.6 : 1.8) * s, 0.95);
      }
      g.globalAlpha = 1;
      if (sz.instrumente) { var ri = Math.max(26, Math.min(44, K.h * 0.085)); g.drawImage(schwarz, K.b / 2 - 3.6 * ri, K.h - 2.3 * ri, 7.2 * ri, 3.4 * ri); g.drawImage(schwarz, K.b / 2 - 2.6 * ri, K.h - 1.9 * ri, 5.2 * ri, 2.4 * ri); }
      if (sz.kraefte) { g.fillStyle = "#000"; g.fillRect(4, 64, 150, 70); }
    }
    // 2) warmes Licht in denselben Schleier malen: Scheinwerferstrahl und Laternen-Schein
    g.globalCompositeOperation = "source-over";
    if (strahl) {
      g.globalAlpha = 0.16; g.save(); g.translate(strahl[0], strahl[1]); g.rotate(-C.a);
      g.drawImage(fleck("255,240,190"), -strahl[2] * 0.15, -strahl[2] * 0.22, strahl[2] * 0.9, strahl[2] * 0.44); g.restore();
    }
    for (i = 0; i < warm.length; i++) { g.globalAlpha = 0.28; g.drawImage(fleck(warm[i][3]), warm[i][0] - warm[i][2], warm[i][1] - warm[i][2], 2 * warm[i][2], 2 * warm[i][2]); }
    if (sz.nachtEbene && sz.wetter.art === "gluehwuermchen") {        // Glühwürmchen leuchten über dem Schleier
      var T = sz.wetter.teile;
      for (i = 0; i < T.length; i++) {
        var gw = Math.max(0, Math.sin(sz.zeit * 1.6 + T[i].p * 5)) * 0.85 + 0.15, gr2 = 6 * T[i].g + 3;
        g.globalAlpha = 0.5 * gw; g.drawImage(fleck("210,255,110"), T[i].x - gr2, T[i].y - gr2, 2 * gr2, 2 * gr2);
      }
    }
    g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0);
    if (sz.nachtEbene) { if (sz.nachtEbene.style.display !== "block") sz.nachtEbene.style.display = "block"; }
    else ctx.drawImage(nachtBild, 0, 0, K.b, K.h);
  }


  /* Herbststurm: Wind an der Kamera (für Laub, Windstriche, Windräder) */
  function windAktualisieren(K, welt, gel, dt) {
    if (!welt.wind) return;
    windJetzt = gel.windBei(K.x) / welt.wind.staerke;
    windPhase += windJetzt * 2.2 * (dt || 0);
  }

  /* Förderbänder: Gummiband mit laufenden Pfeilen (Richtung und Tempo), Rollen an
     den Enden, gelb-schwarzer Rand. Die Oberkante liegt genau auf dem Boden. */
  /* Schleimbach (Schleimwelt): flaches grünes Band, das sichtbar entgegen fließt –
     Wellenkämme, Blasen und hellere Schlieren wandern mit b.v */
  function zeichneSchleimbach(ctx, K, gel, b, zeit) {
    var s = K.s, X0 = sx(K, b.x0 - 0.6), X1 = sx(K, b.x1 + 0.6), y = gel.hoeheBei((b.x0 + b.x1) / 2), Yo = sy(K, y + 0.06), Yu = sy(K, y - 0.4);
    ctx.beginPath(); ctx.moveTo(X0, Yu);
    for (var x = b.x0 - 0.6; x <= b.x1 + 0.6; x += 0.3) {
      var rand = Math.min(1, (x - b.x0 + 0.6) / 1.2, (b.x1 + 0.6 - x) / 1.2);
      ctx.lineTo(sx(K, x), Yo - (0.05 + Math.sin(x * 2.2 - zeit * b.v * 2.2) * 0.05) * s * rand);
    }
    ctx.lineTo(X1, Yu); ctx.closePath();
    var g = ctx.createLinearGradient(0, Yo, 0, Yu);
    g.addColorStop(0, "#a6f55a"); g.addColorStop(1, "#3fae2a");
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.rect(X0, Yo - 0.3 * s, X1 - X0, Yu - Yo + 0.3 * s); ctx.clip();
    var abst = 1.6, vers = ((zeit * b.v) % abst + abst) % abst;
    ctx.strokeStyle = "rgba(225,255,190,0.7)"; ctx.lineWidth = Math.max(2, 0.07 * s); ctx.lineCap = "round";
    for (var xs = b.x0 - abst + vers; xs < b.x1 + abst; xs += abst) {
      ctx.beginPath(); ctx.moveTo(sx(K, xs), Yo + 0.12 * s); ctx.quadraticCurveTo(sx(K, xs + 0.35), Yo + 0.05 * s, sx(K, xs + 0.7), Yo + 0.13 * s); ctx.stroke();
      ctx.fillStyle = "rgba(240,255,220,0.7)";
      ctx.beginPath(); ctx.arc(sx(K, xs + 1.1), Yo + 0.26 * s, 0.07 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  /* Datenwelt: Datenstrom = leuchtende Datenleitung, in der Einsen und Nullen in
     Fahrtrichtung fließen. Die Ziffern hängen an Weltpositionen im Strom (fließen mit). */
  function zeichneDatenstrom(ctx, K, gel, b, zeit) {
    var s = K.s, X0 = sx(K, b.x0), X1 = sx(K, b.x1), y = gel.hoeheBei((b.x0 + b.x1) / 2), Yo = sy(K, y + 0.04), Yu = sy(K, y - 0.42), hh = Yu - Yo;
    ctx.fillStyle = "rgba(70,240,255,0.22)";                         // Leuchten um die Leitung
    ctx.fillRect(X0 - 0.15 * s, Yo - 0.18 * s, X1 - X0 + 0.3 * s, hh + 0.3 * s);
    ctx.fillStyle = "#0a1a33"; ctx.fillRect(X0, Yo, X1 - X0, hh);
    var g = ctx.createLinearGradient(0, Yo, 0, Yu);
    g.addColorStop(0, "rgba(70,240,255,0.95)"); g.addColorStop(0.5, "rgba(40,140,255,0.75)"); g.addColorStop(1, "rgba(70,240,255,0.95)");
    ctx.fillStyle = g; ctx.fillRect(X0, Yo + hh * 0.12, X1 - X0, hh * 0.76);
    ctx.save(); ctx.beginPath(); ctx.rect(X0, Yo, X1 - X0, hh); ctx.clip();
    var abst = 0.62, vers = ((zeit * b.v) % abst + abst) % abst;
    ctx.font = "bold " + Math.max(8, Math.round(hh * 0.62)) + "px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (var xs = b.x0 - abst + vers; xs < b.x1 + abst; xs += abst) {
      var nr = Math.round((xs - vers) / abst), z = FF.rauschen(nr * 0.77, 21) > 0 ? "1" : "0";
      ctx.fillStyle = nr % 5 === 0 ? "#ffe27a" : "#ffffff";
      ctx.fillText(z, sx(K, xs), (Yo + Yu) / 2);
    }
    ctx.restore();
    ctx.fillStyle = "#e8fdff"; ctx.fillRect(X0, Yo, X1 - X0, Math.max(1.5, 0.04 * s));
    [X0, X1].forEach(function (Xr, n) {                              // Stecker an beiden Enden mit Lämpchen
      ctx.fillStyle = "#3a4152"; ctx.fillRect(Xr - 0.2 * s, Yo - 0.08 * s, 0.4 * s, hh + 0.16 * s);
      ctx.fillStyle = (Math.floor(zeit * 4) + n) % 2 ? "#7dffb8" : "#46f0ff";
      ctx.fillRect(Xr - 0.07 * s, Yo + hh * 0.35, 0.14 * s, 0.14 * s);
    });
  }

  function zeichneBaender(ctx, K, gel, zeit) {
    var B = gel.baender, s = K.s;
    for (var i = 0; i < B.length; i++) {
      var b = B[i], X0 = sx(K, b.x0), X1 = sx(K, b.x1);
      if (X1 < -20 || X0 > K.b + 20) continue;
      if (gel.welt.schleimbach) { zeichneSchleimbach(ctx, K, gel, b, zeit); continue; }
      if (gel.welt.datenstrom) { zeichneDatenstrom(ctx, K, gel, b, zeit); continue; }
      var y = gel.hoeheBei((b.x0 + b.x1) / 2), Yo = sy(K, y), Yu = sy(K, y - 0.45), r = (Yu - Yo) / 2;
      ctx.fillStyle = "#3a3f4b";
      ctx.beginPath(); ctx.moveTo(X0, Yo); ctx.lineTo(X1, Yo); ctx.arc(X1, Yo + r, r, -Math.PI / 2, Math.PI / 2); ctx.lineTo(X0, Yu); ctx.arc(X0, Yo + r, r, Math.PI / 2, Math.PI * 1.5); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.rect(X0, Yo - 1, X1 - X0, Yu - Yo + 2); ctx.clip();
      var abst = 1.4, vers = ((zeit * b.v) % abst + abst) % abst, rt = b.v > 0 ? 1 : -1;
      ctx.strokeStyle = b.v > 0 ? "#7dffb8" : "#ffb35c"; ctx.lineWidth = Math.max(2, 0.09 * s); ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (var x = b.x0 - abst + vers; x < b.x1 + abst; x += abst) {
        var Xp = sx(K, x);
        ctx.beginPath(); ctx.moveTo(Xp - rt * 0.18 * s, Yo + r * 0.45); ctx.lineTo(Xp + rt * 0.12 * s, Yo + r); ctx.lineTo(Xp - rt * 0.18 * s, Yo + r * 1.55); ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = "#c7ccd8";
      [X0, X1].forEach(function (Xr) {
        ctx.beginPath(); ctx.arc(Xr, Yo + r, r * 0.7, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.translate(Xr, Yo + r); ctx.rotate(zeit * b.v * 3);
        ctx.strokeStyle = "#7d8597"; ctx.lineWidth = Math.max(1, r * 0.18);
        ctx.beginPath(); ctx.moveTo(-r * 0.5, 0); ctx.lineTo(r * 0.5, 0); ctx.moveTo(0, -r * 0.5); ctx.lineTo(0, r * 0.5); ctx.stroke(); ctx.restore();
      });
      // gelb-schwarzer Warnstreifen als Kante
      var hs = Math.max(2, 0.08 * s);
      for (var k = 0, xs = X0; xs < X1; k++, xs += 0.5 * s) { ctx.fillStyle = k % 2 ? "#2b2f3a" : "#ffd23f"; ctx.fillRect(xs, Yo - hs, Math.min(0.5 * s, X1 - xs), hs); }
    }
  }

  /* Schwebe-Säulen: leuchtende Säule vom Boden bis oben, aufsteigende Ringe und
     Funken, an beiden Seiten ein Sender am Boden */
  function zeichneSchwebezonen(ctx, K, gel, zeit) {
    var Z = gel.schwebezonen, s = K.s;
    for (var i = 0; i < Z.length; i++) {
      var z = Z[i], X0 = sx(K, z.x0), X1 = sx(K, z.x1);
      if (X1 < -40 || X0 > K.b + 40) continue;
      var Yb = sy(K, Math.min(gel.hoeheBei(z.x0), gel.hoeheBei(z.x1)) - 0.5);
      var gr = ctx.createLinearGradient(X0, 0, X1, 0);
      gr.addColorStop(0, "rgba(122,240,255,0)"); gr.addColorStop(0.1, "rgba(122,240,255,0.32)");
      gr.addColorStop(0.5, "rgba(170,140,255,0.16)"); gr.addColorStop(0.9, "rgba(122,240,255,0.32)"); gr.addColorStop(1, "rgba(122,240,255,0)");
      ctx.fillStyle = gr; ctx.fillRect(X0, 0, X1 - X0, Yb);
      ctx.strokeStyle = "rgba(190,250,255,0.45)"; ctx.lineWidth = Math.max(1, 0.05 * s);
      for (var k = 0; k < 5; k++) {                                   // aufsteigende Ringe
        var u = (zeit * 0.35 + k / 5) % 1, Y = Yb - u * Math.min(Yb, 14 * s);
        ctx.globalAlpha = 1 - u;
        ctx.beginPath(); ctx.ellipse((X0 + X1) / 2, Y, (X1 - X0) * 0.45, 0.25 * s, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(230,255,255,0.8)";
      for (k = 0; k < 10; k++) {                                      // Funken
        var uf = (zeit * (0.25 + 0.05 * (k % 3)) + k * 0.137) % 1, xf = z.x0 + (z.x1 - z.x0) * ((k * 0.618) % 1);
        ctx.globalAlpha = 1 - uf;
        ctx.beginPath(); ctx.arc(sx(K, xf), Yb - uf * Math.min(Yb, 12 * s), Math.max(1.2, 0.06 * s), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      [z.x0, z.x1].forEach(function (xs) {                             // Sender am Boden
        var Xs = sx(K, xs), Ys = sy(K, gel.hoeheBei(xs));
        ctx.fillStyle = "#3a4152"; ctx.fillRect(Xs - 0.25 * s, Ys - 0.5 * s, 0.5 * s, 0.5 * s);
        ctx.fillStyle = "rgba(122,240,255," + (0.6 + 0.3 * Math.sin(zeit * 4)) + ")";
        ctx.beginPath(); ctx.arc(Xs, Ys - 0.55 * s, 0.16 * s, 0, Math.PI * 2); ctx.fill();
      });
    }
  }

  /* Objekte auf der Strecke: Glas (Block, Kugel, Turm), Bausteine, Baustein-Säulen */
  var STEIN_FARBEN = ["#e8453c", "#2f6fd6", "#ffd23f", "#3cc35a", "#ff8a2e", "#8e5bd8", "#f4f6fb"];
  function baustein(ctx, X, Y, b, h, farbe, s) {           // X, Y = unten links (Bildschirm), b, h in Pixeln
    ctx.fillStyle = farbe; ctx.fillRect(X, Y - h, b, h);
    ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.fillRect(X, Y - h, b, h * 0.25);
    ctx.fillStyle = "rgba(0,0,0,0.15)"; ctx.fillRect(X, Y - h * 0.15, b, h * 0.15);
    var n = Math.max(1, Math.round(b / (0.4 * s)));
    ctx.fillStyle = farbe;
    for (var k = 0; k < n; k++) ctx.fillRect(X + (k + 0.25) * b / n, Y - h - 0.1 * s, b / n * 0.5, 0.1 * s);
  }
  function zeichneObjekte(ctx, K, gel, x0, x1) {
    var O = gel.objekte, s = K.s;
    for (var i = 0; i < O.length; i++) {
      var o = O[i];
      if (o.kaputt || o.x < x0 - 3 || o.x > x1 + 3) continue;
      var X = sx(K, o.x), Y = sy(K, o.y) + 0.05 * s, b = o.b * s, h = o.h * s;
      if (o.art === "glas") {
        ctx.fillStyle = "rgba(150,215,245,0.5)"; ctx.strokeStyle = "rgba(50,130,195,0.85)"; ctx.lineWidth = Math.max(1.5, 0.06 * s);
        ctx.beginPath();
        if (o.form === "kugel") { ctx.arc(X, Y - h / 2, Math.min(b, h) / 2, 0, Math.PI * 2); }
        else if (o.form === "turm") { ctx.moveTo(X - b * 0.35, Y); ctx.lineTo(X - b * 0.2, Y - h); ctx.lineTo(X + b * 0.2, Y - h); ctx.lineTo(X + b * 0.35, Y); ctx.closePath(); }
        else ctx.rect(X - b / 2, Y - h, b, h);
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = Math.max(1.5, 0.1 * s);
        ctx.beginPath(); ctx.moveTo(X - b * 0.22, Y - h * 0.62); ctx.lineTo(X - b * 0.05, Y - h * 0.82); ctx.stroke();
        ctx.fillStyle = "rgba(143,232,255,0.25)"; ctx.fillRect(X - b * 0.4, Y - 0.08 * s, b * 0.8, 0.08 * s);
      } else if (o.art === "stein") {
        var lagen = Math.round(o.h / 0.38);
        for (var k = 0; k < lagen; k++) baustein(ctx, X - b / 2 + (k % 2) * 0.1 * s, Y - k * 0.38 * s, b - 0.1 * s, 0.38 * s, STEIN_FARBEN[(o.v + k) % 7], s);
      } else if (o.art === "lebkuchen") {                         // Lebkuchenhaus mit Zuckerguss, Dachschnee, Bonbons und Fenstern
        var hw = h * 0.58, ys = Y - hw, FARBE = o.v % 2 ? "#c07d3e" : "#b36f34";
        ctx.fillStyle = FARBE; ctx.fillRect(X - b / 2, ys, b, hw);
        ctx.fillStyle = "rgba(0,0,0,0.12)"; ctx.fillRect(X - b / 2, Y - hw * 0.12, b, hw * 0.12);
        ctx.fillStyle = "#d8dffb"; ctx.fillRect(X - b / 2 - 0.05 * s, ys - 0.02 * s, b + 0.1 * s, 0.1 * s);
        ctx.fillStyle = "#7a4220";                                                       // Dach
        ctx.beginPath(); ctx.moveTo(X - b * 0.58, ys + 0.04 * s); ctx.lineTo(X, Y - h); ctx.lineTo(X + b * 0.58, ys + 0.04 * s); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#ffffff";                                                       // Dachschnee mit Tropfkante
        ctx.beginPath(); ctx.moveTo(X - b * 0.6, ys + 0.06 * s); ctx.lineTo(X, Y - h - 0.05 * s); ctx.lineTo(X + b * 0.6, ys + 0.06 * s);
        var tz = 7; for (var tk = tz; tk >= 0; tk--) ctx.lineTo(X - b * 0.6 + (b * 1.2) * tk / tz, ys + 0.06 * s + (tk % 2 ? 0.16 : 0.03) * s);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#ffffff"; ctx.fillRect(X + b * 0.22, Y - h - 0.05 * s, 0.22 * s, 0.4 * s);               // Schornstein mit Schneehaube
        ctx.fillStyle = "#b24d3a"; ctx.fillRect(X + b * 0.24, Y - h + 0.1 * s, 0.18 * s, 0.4 * s);
        ctx.fillStyle = "#fff1a8"; ctx.fillRect(X - b * 0.36, ys + hw * 0.22, b * 0.2, hw * 0.3);                  // Fenster mit Zuckerrahmen
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(1.5, 0.05 * s); ctx.strokeRect(X - b * 0.36, ys + hw * 0.22, b * 0.2, hw * 0.3);
        ctx.fillStyle = "#fff1a8"; ctx.fillRect(X + b * 0.16, ys + hw * 0.22, b * 0.2, hw * 0.3); ctx.strokeRect(X + b * 0.16, ys + hw * 0.22, b * 0.2, hw * 0.3);
        ctx.fillStyle = "#5a2f17"; ctx.fillRect(X - b * 0.09, ys + hw * 0.42, b * 0.18, hw * 0.58);                 // Tür mit Bonbon-Klinke
        ctx.fillStyle = "#ff4d6d"; ctx.beginPath(); ctx.arc(X + b * 0.045, ys + hw * 0.75, 0.05 * s, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(1.5, 0.06 * s); ctx.lineCap = "round";               // Zuckerguss-Zickzack am Rand
        ctx.beginPath(); ctx.moveTo(X - b / 2 + 0.06 * s, Y - 0.07 * s);
        for (tk = 1; tk <= 10; tk++) ctx.lineTo(X - b / 2 + 0.06 * s + (b - 0.12 * s) * tk / 10, Y - (tk % 2 ? 0.17 : 0.07) * s);
        ctx.stroke();
        var BN = ["#e8312f", "#2fa84f", "#ffd23f", "#4fa8ff"];                                                       // Bonbons am Dach
        for (tk = 0; tk < 5; tk++) { ctx.fillStyle = BN[(o.v + tk) % 4]; ctx.beginPath(); ctx.arc(X + (tk - 2) * b * 0.15, ys - 0.06 * s - (2 - Math.abs(tk - 2)) * h * 0.08, 0.06 * s, 0, Math.PI * 2); ctx.fill(); }
      } else {                                                    // Säule aus Bausteinen
        var n = Math.round(o.h / 0.45);
        for (k = 0; k < n; k++) baustein(ctx, X - b / 2 + ((k % 2) - 0.5) * 0.08 * s, Y - k * 0.45 * s, b, 0.45 * s, STEIN_FARBEN[(o.v + k * 3) % 6], s);
      }
    }
  }

  /* Geisterwelt: freundliche Geister steigen 13 m vor dem Auto aus dem Boden,
     schweben kurz und verblassen, wenn das Auto vorbei ist. Sichtbarkeit nur aus der
     Position des Autos – keine Zeit nötig, im Geisterrennen für beide gleich. */
  function spukZustand(g, autoX) {
    var ein = Math.max(0, Math.min(1, (autoX - (g.x - 13)) / 4)), aus = Math.max(0, Math.min(1, (g.x + 6 - autoX) / 5));
    return Math.min(ein, aus);
  }
  function zeichneSpuk(ctx, K, gel, autoX, zeit) {
    var S = gel.spuk, s = K.s;
    for (var i = 0; i < S.length; i++) {
      var g = S[i], a = spukZustand(g, autoX);
      if (a <= 0) continue;
      var X = sx(K, g.x + Math.sin(zeit * 1.3 + g.v) * 0.4), Y = sy(K, gel.hoeheBei(g.x) + 0.6 + 2.2 * a + Math.sin(zeit * 2 + g.v) * 0.2), r = 0.75 * s;
      ctx.globalAlpha = 0.85 * a;
      ctx.fillStyle = "#f4f6ff";
      ctx.beginPath(); ctx.arc(X, Y, r, Math.PI, 0);
      ctx.lineTo(X + r, Y + r * 1.1);
      for (var k = 0; k < 4; k++) { var xw = X + r - (k + 0.5) * r / 2; ctx.quadraticCurveTo(xw, Y + r * (k % 2 ? 1.35 : 0.85) + Math.sin(zeit * 6 + k) * r * 0.08, xw - r / 4, Y + r * 1.1); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#2b2140";
      ctx.beginPath(); ctx.ellipse(X - r * 0.32, Y - r * 0.1, r * 0.13, r * 0.18, 0, 0, Math.PI * 2); ctx.ellipse(X + r * 0.32, Y - r * 0.1, r * 0.13, r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(X, Y + r * 0.35, r * 0.15, r * 0.2 * (0.6 + 0.4 * Math.abs(Math.sin(zeit * 4 + g.v))), 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,140,170,0.6)";
      ctx.beginPath(); ctx.arc(X - r * 0.55, Y + r * 0.2, r * 0.12, 0, Math.PI * 2); ctx.arc(X + r * 0.55, Y + r * 0.2, r * 0.12, 0, Math.PI * 2); ctx.fill();
      if (a > 0.7) {
        ctx.font = "800 " + Math.round(0.55 * s) + "px 'Baloo 2', sans-serif"; ctx.textAlign = "center";
        ctx.fillStyle = "#ffffff"; ctx.fillText("Buh!", X + r * 1.4, Y - r * 1.1);
      }
      ctx.globalAlpha = 1;
    }
  }

  /* 📞 Telefonzelle (Superheldenwelt): blaue Zelle mit Glasfenstern und Schild.
     „hinten“: Rückwand und Inneres (vor dem Auto gemalt), „vorn“: Rahmen und Dach
     (nach dem Auto) – so fährt das Auto sichtbar hindurch. */
  function zeichneZellen(ctx, K, gel, teil, x0, x1) {
    var Z = gel.zellen, s = K.s;
    for (var i = 0; i < Z.length; i++) {
      var z = Z[i];
      if (z.x < x0 - 4 || z.x > x1 + 4) continue;
      var L = sx(K, z.x - 0.4), R = sx(K, z.x + 3.4), Yb = sy(K, gel.hoeheBei(z.x)), Yo = Yb - 3.6 * s, d = 0.22 * s;
      if (teil === "hinten") {
        ctx.fillStyle = "#1f4fa8"; ctx.fillRect(L, Yo, R - L, Yb - Yo);
        ctx.fillStyle = z.benutzt ? "rgba(255,240,170,0.25)" : "rgba(255,240,170,0.55)";           // Licht innen
        ctx.fillRect(L + d, Yo + d * 2.2, R - L - 2 * d, Yb - Yo - d * 2.2);
        ctx.fillStyle = "#2a2f45"; ctx.fillRect(L + (R - L) * 0.62, Yo + 1.2 * s, 0.35 * s, 0.5 * s);   // Telefon
        ctx.strokeStyle = "#2a2f45"; ctx.lineWidth = 0.05 * s;
        ctx.beginPath(); ctx.moveTo(L + (R - L) * 0.62 + 0.17 * s, Yo + 1.7 * s); ctx.quadraticCurveTo(L + (R - L) * 0.55, Yo + 2.3 * s, L + (R - L) * 0.6, Yo + 2.6 * s); ctx.stroke();
      } else {
        ctx.fillStyle = "#2a63c9";
        ctx.fillRect(L, Yo, d, Yb - Yo); ctx.fillRect(R - d, Yo, d, Yb - Yo);                   // Pfosten
        ctx.fillRect(L - 0.1 * s, Yo - 0.15 * s, R - L + 0.2 * s, d * 2.2);                     // Dach
        ctx.fillStyle = "rgba(200,230,255,0.22)"; ctx.fillRect(L + d, Yo + d * 2.2, R - L - 2 * d, (Yb - Yo) * 0.45);   // Glas oben
        ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 0.04 * s;
        for (var k = 1; k < 3; k++) { var yy = Yo + d * 2.2 + (Yb - Yo) * 0.15 * k; ctx.beginPath(); ctx.moveTo(L + d, yy); ctx.lineTo(R - d, yy); ctx.stroke(); }
        ctx.fillStyle = "#ffe27a"; ctx.fillRect(L + (R - L) * 0.2, Yo - 0.05 * s, (R - L) * 0.6, d * 1.4);   // Schild
        ctx.fillStyle = "#1f2a4f"; ctx.font = "800 " + Math.round(0.26 * s) + "px 'Baloo 2', sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("📞 UMZIEHEN", (L + R) / 2, Yo + d * 0.65);
      }
    }
  }

  /* 🐱 Kätzchen auf dem Dach: sitzt auf einer Kiste, ruft „Hilfe!“ */
  function zeichneKatzen(ctx, K, gel, zeit, x0, x1, q) {
    var KZ = gel.katzen, s = K.s, spr = FF.Grafik.emojiSprite;
    for (var i = 0; i < KZ.length; i++) {
      var k = KZ[i];
      if (k.weg || k.x < x0 - 2 || k.x > x1 + 2) continue;
      var X = sx(K, k.x), Yb = sy(K, gel.hoeheBei(k.x)), Y = sy(K, k.y) + Math.sin(zeit * 3 + k.x) * 0.04 * s;
      ctx.fillStyle = "#b07a45"; ctx.fillRect(X - 0.35 * s, Yb - 0.3 * s, 0.7 * s, 0.3 * s);
      ctx.strokeStyle = "#6e4423"; ctx.lineWidth = Math.max(1, 0.04 * s); ctx.strokeRect(X - 0.35 * s, Yb - 0.3 * s, 0.7 * s, 0.3 * s);
      var g = spr("🐱", Math.max(16, Math.round(0.8 * s)), q);
      ctx.drawImage(g, X - 0.5 * s, Y - 0.62 * s, 1.0 * s, 1.0 * s);
      if (Math.sin(zeit * 2 + k.x) > 0.2) {
        ctx.font = "800 " + Math.round(0.36 * s) + "px 'Baloo 2', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.lineWidth = Math.max(2, 0.08 * s); ctx.strokeStyle = "#1e2c52"; ctx.strokeText("Hilfe!", X + 0.8 * s, Y - 0.75 * s);
        ctx.fillStyle = "#ffffff"; ctx.fillText("Hilfe!", X + 0.8 * s, Y - 0.75 * s);
      }
    }
  }

  /* Suchscheinwerfer am Abendhimmel (Superheldenwelt): Lichtkegel von unten, oben ein
     heller Kreis mit einem Blitz – ein allgemeines Helden-Zeichen, kein Logo */
  function zeichneScheinwerfer(ctx, K, zeit) {
    var bx = K.b * 0.18, by = K.h, w = Math.sin(zeit * 0.25) * 0.25, cx = K.b * (0.42 + 0.12 * Math.sin(zeit * 0.25)), cy = K.h * 0.2, r = K.h * 0.09;
    var g = ctx.createLinearGradient(bx, by, cx, cy);
    g.addColorStop(0, "rgba(255,250,210,0.05)"); g.addColorStop(1, "rgba(255,250,210,0.28)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(bx - 8, by); ctx.lineTo(bx + 8, by); ctx.lineTo(cx + r, cy); ctx.lineTo(cx - r, cy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,250,215,0.55)"; ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.25, r, w * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(40,40,80,0.75)";
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.15, cy - r * 0.8); ctx.lineTo(cx - r * 0.45, cy + r * 0.1); ctx.lineTo(cx - r * 0.02, cy + r * 0.1);
    ctx.lineTo(cx - r * 0.2, cy + r * 0.8); ctx.lineTo(cx + r * 0.45, cy - r * 0.15); ctx.lineTo(cx + r * 0.04, cy - r * 0.15); ctx.closePath(); ctx.fill();
  }

  /* Umdreh-Tor (Kopfüberwelt): großer Bogen mit wirbelndem Regenbogen-Rand und
     Dreh-Pfeilen. Wer hindurchfährt, dreht das Bild um (fahrt.pruefeTore). */
  var TOR_FARBEN = ["#ff5b8a", "#ffb13b", "#ffe14d", "#4fd18b", "#3fb6ff", "#9b6bff"];
  function zeichneTore(ctx, K, gel, zeit, x0, x1) {
    var T = gel.tore, s = K.s;
    for (var i = 0; i < T.length; i++) {
      var t = T[i];
      if (t.x < x0 - 4 || t.x > x1 + 4) continue;
      var X = sx(K, t.x), Yb = sy(K, gel.hoeheBei(t.x)), w = 1.9 * s, hgt = 5.2 * s, Ym = Yb - hgt + w;
      // schimmernde Fläche
      ctx.save();
      ctx.beginPath(); ctx.moveTo(X - w, Yb); ctx.lineTo(X - w, Ym); ctx.arc(X, Ym, w, Math.PI, 0); ctx.lineTo(X + w, Yb); ctx.closePath();
      var g = ctx.createLinearGradient(0, Ym - w, 0, Yb);
      g.addColorStop(0, "rgba(210,180,255," + (t.durch ? 0.12 : 0.32) + ")"); g.addColorStop(1, "rgba(150,230,255," + (t.durch ? 0.06 : 0.2) + ")");
      ctx.fillStyle = g; ctx.fill();
      ctx.clip();
      // wirbelnde Streifen in der Fläche
      ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 0.12 * s;
      for (var k = 0; k < 4; k++) {
        var r = ((zeit * 0.6 + k / 4) % 1) * w * 1.6;
        ctx.beginPath(); ctx.arc(X, Ym + w * 0.6, r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
      // Regenbogen-Rahmen
      TOR_FARBEN.forEach(function (fa, j) {
        var d = (j - 2.5) * 0.09 * s;
        ctx.strokeStyle = fa; ctx.lineWidth = 0.1 * s;
        ctx.beginPath(); ctx.moveTo(X - w - d, Yb); ctx.lineTo(X - w - d, Ym); ctx.arc(X, Ym, w + d, Math.PI, 0); ctx.lineTo(X + w + d, Yb); ctx.stroke();
      });
      // zwei Dreh-Pfeile oben (drehen sich)
      ctx.save(); ctx.translate(X, Ym - w - 0.9 * s); ctx.rotate(zeit * 2.5);
      ctx.strokeStyle = "#ffffff"; ctx.fillStyle = "#ffffff"; ctx.lineWidth = 0.14 * s; ctx.lineCap = "round";
      for (var a = 0; a < 2; a++) {
        ctx.rotate(Math.PI);
        ctx.beginPath(); ctx.arc(0, 0, 0.5 * s, 0.2, Math.PI - 0.5); ctx.stroke();
        var px = Math.cos(Math.PI - 0.5) * 0.5 * s, py = Math.sin(Math.PI - 0.5) * 0.5 * s;
        ctx.beginPath(); ctx.moveTo(px - 0.2 * s, py - 0.05 * s); ctx.lineTo(px + 0.12 * s, py - 0.22 * s); ctx.lineTo(px + 0.05 * s, py + 0.18 * s); ctx.fill();
      }
      ctx.restore();
    }
  }

  /* Katapult: Holzgestell auf Rädern, A-Bock mit Drehpunkt, Wurfarm mit Schale.
     Nach dem Schuss (k.schuss, Fahrtzeit) schwingt der Arm in 0,25 s nach oben. */
  function zeichneKatapulte(ctx, K, gel, fahrzeit) {
    var KA = gel.katapulte, s = K.s;
    for (var i = 0; i < KA.length; i++) {
      var k = KA[i], X = sx(K, k.x);
      if (X < -6 * s || X > K.b + 6 * s) continue;
      var yb = gel.hoeheBei(k.x), P = { x: k.x - 1.6, y: yb + 2.2 };
      var dt = fahrzeit - k.schuss, u = dt >= 0 && k.schuss > 0 ? Math.min(1, dt / 0.25) : 0;
      var ruhe = Math.atan2(yb + 0.9 - P.y, k.x + 0.6 - P.x), oben = 1.35;           // Arm zur Schale / steil nach oben
      var w = ruhe + (oben - ruhe) * (1 - (1 - u) * (1 - u)), L = 2.4;
      var cx = P.x + Math.cos(w) * L, cy = P.y + Math.sin(w) * L;
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.strokeStyle = "#6a4528"; ctx.lineWidth = Math.max(3, 0.24 * s);         // Gestell und A-Bock
      ctx.beginPath(); ctx.moveTo(sx(K, k.x - 2.9), sy(K, yb + 0.55)); ctx.lineTo(sx(K, k.x + 1.0), sy(K, yb + 0.55));
      ctx.moveTo(sx(K, P.x - 0.9), sy(K, yb + 0.55)); ctx.lineTo(sx(K, P.x), sy(K, P.y)); ctx.lineTo(sx(K, P.x + 0.9), sy(K, yb + 0.55)); ctx.stroke();
      ctx.strokeStyle = "#8a6238"; ctx.lineWidth = Math.max(3, 0.2 * s);          // Wurfarm
      ctx.beginPath(); ctx.moveTo(sx(K, P.x - Math.cos(w) * 0.7), sy(K, P.y - Math.sin(w) * 0.7)); ctx.lineTo(sx(K, cx), sy(K, cy)); ctx.stroke();
      ctx.fillStyle = "#5a3a22";                                                    // Schale
      ctx.beginPath(); ctx.arc(sx(K, cx), sy(K, cy), 0.55 * s, w - Math.PI * 0.1 + Math.PI / 2, w + Math.PI * 1.1 + Math.PI / 2); ctx.fill();
      ctx.strokeStyle = "#c9a26a"; ctx.lineWidth = Math.max(1, 0.06 * s);           // Spannseil
      ctx.beginPath(); ctx.moveTo(sx(K, P.x - Math.cos(w) * 0.7), sy(K, P.y - Math.sin(w) * 0.7)); ctx.lineTo(sx(K, k.x - 2.8), sy(K, yb + 0.6)); ctx.stroke();
      ctx.fillStyle = "#3a2a1a";                                                    // Räder und Drehpunkt
      [k.x - 2.3, k.x + 0.5].forEach(function (xr) { ctx.beginPath(); ctx.arc(sx(K, xr), sy(K, yb + 0.45), 0.45 * s, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = "#c9a26a";
      [k.x - 2.3, k.x + 0.5].forEach(function (xr) { ctx.beginPath(); ctx.arc(sx(K, xr), sy(K, yb + 0.45), 0.15 * s, 0, Math.PI * 2); ctx.fill(); });
      ctx.beginPath(); ctx.arc(sx(K, P.x), sy(K, P.y), 0.14 * s, 0, Math.PI * 2); ctx.fill();
      // Fahne mit Zielscheibe
      ctx.fillStyle = "#e8453c"; ctx.beginPath(); ctx.arc(sx(K, P.x), sy(K, P.y + 0.75), 0.32 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(sx(K, P.x), sy(K, P.y + 0.75), 0.2 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#e8453c"; ctx.beginPath(); ctx.arc(sx(K, P.x), sy(K, P.y + 0.75), 0.09 * s, 0, Math.PI * 2); ctx.fill();
    }
  }

  /* Scheune (Bauernhof): rote Scheune mit Mansard-Giebel, so breit wie die Scheune.
     Sie wird NACH dem Auto gemalt (teil "vorn") und ist geschlossen: Links steht das
     Scheunentor offen (dunkle Öffnung, Torflügel nach außen geklappt) – dort fährt das
     Auto hinein und ist weg, bis es rechts aus dem zweiten offenen Tor wieder
     herauskommt. teil "hinten" malt nur einen Schatten auf den Boden. */
  var SCHEUNE_ROT = "#c0392b", SCHEUNE_DACH = "#6b2f22", SCHEUNE_WEISS = "#fff4e6";
  function zeichneScheunen(ctx, K, gel, teil) {
    var S = gel.scheunen, s = K.s;
    for (var i = 0; i < S.length; i++) {
      var sc = S[i], X0 = sx(K, sc.x0), X1 = sx(K, sc.x1);
      if (X1 < -4 * s || X0 > K.b + 4 * s) continue;
      if (sc.y === undefined) sc.y = gel.hoeheBei((sc.x0 + sc.x1) / 2);
      var Yb = sy(K, sc.y) + 0.08 * s, H = sc.H * s, B = X1 - X0, Xm = (X0 + X1) / 2;
      var tb = 2.0 * s, th = 3.3 * s;                                   // Tor links und rechts: Breite, Höhe
      if (teil === "hinten") {
        ctx.fillStyle = "rgba(40,25,10,0.18)";
        ctx.beginPath(); ctx.ellipse(Xm, Yb, B * 0.56, 0.35 * s, 0, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      var dachU = H, dachK = H + 1.7 * s, first = H + 2.9 * s;
      var dachKurve = function (xx) {                                     // Höhe der Giebelkante bei xx [px]
        var u = (xx - X0) / B, d = u < 0.5 ? u : 1 - u;
        return d < 0.14 ? dachU + (dachK - dachU) * d / 0.14 : dachK + (first - dachK) * (d - 0.14) / 0.36;
      };
      // Wand (geschlossen)
      ctx.beginPath();
      ctx.moveTo(X0, Yb); ctx.lineTo(X0, Yb - dachU); ctx.lineTo(X0 + B * 0.14, Yb - dachK); ctx.lineTo(Xm, Yb - first);
      ctx.lineTo(X1 - B * 0.14, Yb - dachK); ctx.lineTo(X1, Yb - dachU); ctx.lineTo(X1, Yb); ctx.closePath();
      ctx.fillStyle = SCHEUNE_ROT; ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.13)"; ctx.lineWidth = Math.max(1, 0.05 * s);   // Bretter
      for (var xb = X0 + 0.45 * s; xb < X1; xb += 0.45 * s) { ctx.beginPath(); ctx.moveTo(xb, Yb); ctx.lineTo(xb, Yb - dachKurve(xb) + 0.05 * s); ctx.stroke(); }
      // Die zwei offenen Tore: innen dunkel, Heu am Boden, ein Lichtschein von innen
      [X0, X1 - tb].forEach(function (tx) {
        var gr = ctx.createLinearGradient(0, Yb - th, 0, Yb);
        gr.addColorStop(0, "#1c0e08"); gr.addColorStop(1, "#3a2010");
        ctx.fillStyle = gr; ctx.fillRect(tx, Yb - th, tb, th);
        ctx.fillStyle = "#c99a3a"; ctx.fillRect(tx, Yb - 0.18 * s, tb, 0.18 * s);
        ctx.fillStyle = "rgba(255,210,120,0.12)"; ctx.fillRect(tx + 0.2 * s, Yb - th + 0.2 * s, tb - 0.4 * s, th - 0.4 * s);
      });
      // Mitte: großes geschlossenes Tor mit weißem X
      var mb = Math.min(2.4 * s, (B - 2 * tb) * 0.3), mh = 3.0 * s;
      ctx.strokeStyle = SCHEUNE_WEISS; ctx.lineWidth = Math.max(2, 0.16 * s); ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.strokeRect(Xm - mb, Yb - mh, 2 * mb, mh);
      ctx.beginPath(); ctx.moveTo(Xm, Yb - mh); ctx.lineTo(Xm, Yb);
      ctx.moveTo(Xm - mb, Yb - mh); ctx.lineTo(Xm, Yb); ctx.moveTo(Xm, Yb - mh); ctx.lineTo(Xm - mb, Yb);
      ctx.moveTo(Xm, Yb - mh); ctx.lineTo(Xm + mb, Yb); ctx.moveTo(Xm + mb, Yb - mh); ctx.lineTo(Xm, Yb); ctx.stroke();
      // Torrahmen der offenen Tore und aufgeklappte Torflügel (nach außen)
      ctx.strokeRect(X0, Yb - th, tb, th); ctx.strokeRect(X1 - tb, Yb - th, tb, th);
      [[X0, -1], [X1, 1]].forEach(function (q) {
        var ax = q[0], d = q[1], fb = 1.0 * s;                          // Flügel schräg (perspektivisch)
        ctx.beginPath(); ctx.moveTo(ax, Yb - th); ctx.lineTo(ax + d * fb, Yb - th - 0.35 * s); ctx.lineTo(ax + d * fb, Yb + 0.2 * s); ctx.lineTo(ax, Yb); ctx.closePath();
        ctx.fillStyle = "#a83226"; ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ax, Yb - th); ctx.lineTo(ax + d * fb, Yb + 0.2 * s); ctx.moveTo(ax + d * fb, Yb - th - 0.35 * s); ctx.lineTo(ax, Yb); ctx.stroke();
      });
      // Dach-Kante (dunkel)
      ctx.strokeStyle = SCHEUNE_DACH; ctx.lineWidth = Math.max(3, 0.42 * s);
      ctx.beginPath(); ctx.moveTo(X0 - 0.3 * s, Yb - dachU + 0.1 * s); ctx.lineTo(X0 + B * 0.14, Yb - dachK); ctx.lineTo(Xm, Yb - first);
      ctx.lineTo(X1 - B * 0.14, Yb - dachK); ctx.lineTo(X1 + 0.3 * s, Yb - dachU + 0.1 * s); ctx.stroke();
      // Heuboden-Luke oben mit herausschauendem Heu
      var lb = 0.9 * s, ly = Yb - H - 0.2 * s;
      ctx.fillStyle = "#3a1c12"; ctx.fillRect(Xm - lb, ly - 1.1 * s, 2 * lb, 1.1 * s);
      ctx.fillStyle = "#f0cb5c";
      ctx.beginPath(); ctx.moveTo(Xm - lb, ly); ctx.quadraticCurveTo(Xm - lb * 0.5, ly - 0.7 * s, Xm, ly - 0.5 * s); ctx.quadraticCurveTo(Xm + lb * 0.5, ly - 0.8 * s, Xm + lb, ly); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = SCHEUNE_WEISS; ctx.lineWidth = Math.max(2, 0.14 * s);
      ctx.strokeRect(Xm - lb, ly - 1.1 * s, 2 * lb, 1.1 * s);
      ctx.strokeRect(X0, Yb - dachU, B, dachU);                           // Rand der Wand
      // Wetterhahn auf dem First
      ctx.strokeStyle = "#3a2a1a"; ctx.lineWidth = Math.max(1.5, 0.08 * s);
      ctx.beginPath(); ctx.moveTo(Xm, Yb - first); ctx.lineTo(Xm, Yb - first - 1.0 * s); ctx.stroke();
      ctx.fillStyle = "#3a2a1a";
      ctx.beginPath(); ctx.moveTo(Xm - 0.35 * s, Yb - first - 1.0 * s); ctx.quadraticCurveTo(Xm, Yb - first - 1.5 * s, Xm + 0.3 * s, Yb - first - 1.25 * s);
      ctx.lineTo(Xm + 0.4 * s, Yb - first - 1.0 * s); ctx.closePath(); ctx.fill();
    }
  }

  /* Röhren (Röhrenwelt): große Glasröhren entlang der Fahrlinie (gelaende.roehren).
     teil "hinten": Stützen und die getönte Rückseite; teil "vorn": Glas, Ränder, Ringe,
     Glanz. Kurven nach links (z > 0) machen die Röhre breiter, nach rechts schmaler. */
  var ROEHRE_R = 1.85;                                // Innenradius [m] – Monster-Max (2,65 m) passt hinein
  /* Chemiewelt: am dünnen Glasrohr ein Schliff (mattierte Muffe) dort, wo es durch die Glaswand
     geht, und ein Glashahn draußen. Der Griff steht quer (zu), solange niemand im Rohr ist, und
     dreht sich längs (auf), wenn das Auto hindurchfährt (R.offen, von grafik.js gesetzt). */
  function roehrenTeile(ctx, K, gel, R, RR, farbe, zeit) {
    var s = K.s, q = {};
    function mitte(sw) { gel.roehrenPunkt(R, sw, q); return { X: sx(K, q.x - Math.sin(q.a) * RR), Y: sy(K, q.y + Math.cos(q.a) * RR), a: q.a }; }
    if (R.wandS) {                                                   // Schliff: kurze, dickere, mattweiße Muffe
      var A = mitte(Math.max(0, R.wandS - 0.3)), B = mitte(Math.min(R.L, R.wandS + 0.3));
      ctx.lineCap = "butt"; ctx.strokeStyle = "rgba(236,246,252,0.38)"; ctx.lineWidth = 2 * RR * 1.14 * s;
      ctx.beginPath(); ctx.moveTo(A.X, A.Y); ctx.lineTo(B.X, B.Y); ctx.stroke();
      ctx.strokeStyle = "rgba(130,175,205,0.75)"; ctx.lineWidth = Math.max(1, 0.05 * s);
      [A, B].forEach(function (E) { var nx = -Math.sin(E.a), ny = Math.cos(E.a); ctx.beginPath(); ctx.moveTo(E.X + nx * RR * 1.14 * s, E.Y - ny * RR * 1.14 * s); ctx.lineTo(E.X - nx * RR * 1.14 * s, E.Y + ny * RR * 1.14 * s); ctx.stroke(); });
    }
    if (R.hahnS) {                                                   // Glashahn: Küken oben auf dem Rohr, Griff dreht sich
      var H = mitte(R.hahnS), nx = -Math.sin(H.a), ny = Math.cos(H.a), Xo = H.X + nx * RR * s, Yo = H.Y - ny * RR * s;
      var auf = R.offen || 0, wb = 0.32 * s;
      ctx.fillStyle = "rgba(225,242,252,0.95)"; ctx.strokeStyle = dunkel(farbe, 0.3); ctx.lineWidth = Math.max(1, 0.05 * s);
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(Xo - wb, Yo - 0.55 * s, 2 * wb, 0.7 * s, 0.12 * s); else ctx.rect(Xo - wb, Yo - 0.55 * s, 2 * wb, 0.7 * s);
      ctx.fill(); ctx.stroke();
      var lg = (0.25 + 0.75 * auf) * 0.75 * s;                       // längs = auf (ganz zu sehen), quer = zu (von vorn: kurz)
      ctx.strokeStyle = dunkel(farbe, 0.15); ctx.lineWidth = Math.max(2, 0.2 * s); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(Xo - lg, Yo - 0.6 * s); ctx.lineTo(Xo + lg, Yo - 0.6 * s); ctx.stroke();
      ctx.fillStyle = dunkel(farbe, 0.15); ctx.beginPath(); ctx.arc(Xo, Yo - 0.6 * s, 0.14 * s, 0, Math.PI * 2); ctx.fill();
    }
  }
  function zeichneRoehren(ctx, K, gel, welt, teil, zeit) {
    var RS = gel.roehren, s = K.s, F = welt.roehrenFarben || ["#3fc8ff"];
    for (var i = 0; i < RS.length; i++) {
      var R = RS[i], P = R.pfad;
      if (R.bx0 === undefined) {
        R.bx0 = R.x + Math.min.apply(null, P.x) - 3; R.bx1 = R.x + Math.max.apply(null, P.x) + 3;
        if (R.y0 === null) R.y0 = gel.hoeheBei(R.x);
      }
      if (sx(K, R.bx1) < 0 || sx(K, R.bx0) > K.b) continue;
      var farbe = F[R.farbe % F.length], n = P.x.length, schritt = R.duenn ? 1 : 2;
      var RR = ROEHRE_R * (R.duenn || 1), dn = R.duenn || 1;          // Chemiewelt: dünnes Glasrohr
      // Mittellinie und Radius auf dem Bildschirm (jeder 2. Abtastpunkt)
      var M = [];
      for (var j = 0; j < n; j += schritt) {
        var a = P.a[j], q = 1 + 0.22 * P.z[j], r = RR * q;
        M.push({ X: sx(K, R.x + P.x[j] - Math.sin(a) * RR), Y: sy(K, R.y0 + P.y[j] + Math.cos(a) * RR),
                 nx: -Math.sin(a), ny: Math.cos(a), r: r * s, z: P.z[j], fy: R.y0 + P.y[j], fx: R.x + P.x[j] });
      }
      if (j - schritt !== n - 1) { var al = P.a[n - 1]; M.push({ X: sx(K, R.x + P.x[n - 1] - Math.sin(al) * RR), Y: sy(K, R.y0 + P.y[n - 1] + Math.cos(al) * RR), nx: -Math.sin(al), ny: Math.cos(al), r: RR * s, z: 0, fy: R.y0, fx: R.x + P.x[n - 1] }); }
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      var dicke = function (lw, faktor, farbeF, alpha) {             // Röhre als dicker Strich, stückweise mit wachsendem Radius
        ctx.strokeStyle = farbeF; ctx.globalAlpha = alpha;
        for (var k = 0; k < M.length - 1; k += 3) {
          var e = Math.min(M.length - 1, k + 3);
          ctx.lineWidth = Math.max(1, 2 * M[k].r * faktor + lw);
          ctx.beginPath(); ctx.moveTo(M[k].X, M[k].Y);
          for (var m = k + 1; m <= e; m++) ctx.lineTo(M[m].X, M[m].Y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      };
      if (teil === "hinten" && R.duenn) { dicke(0, 1, dunkel(farbe, 0.3), 0.18); continue; }   // dünnes Glasrohr: keine Stützen
      if (teil === "hinten") {
        // Stützen: alle ≈ 4 m von unten an die Röhre, wo sie höher als 1,5 m über dem Boden ist
        ctx.strokeStyle = "#e9e4ff"; ctx.lineWidth = Math.max(2, 0.16 * s); ctx.lineCap = "butt";
        for (var k2 = 8; k2 < M.length - 8; k2 += 8) {
          var p2 = M[k2], hoch = p2.fy - gel.hoeheBei(p2.fx);
          if (hoch < 1.5 || p2.ny < 0.2) continue;                           // nur unter Stücken, die nach oben offen sind
          ctx.beginPath(); ctx.moveTo(p2.X, sy(K, gel.hoeheBei(p2.fx))); ctx.lineTo(p2.X, p2.Y + p2.r); ctx.stroke();
        }
        dicke(0, 1, dunkel(farbe, 0.4), 0.3);                                // getönte Rückwand
        continue;
      }
      dicke(0, 1, hell(farbe, 0.6), R.duenn ? 0.12 : 0.07);                  // Glas vorne (fast klar: das Auto soll man gut sehen)
      // Ränder: zwei Linien im Abstand des Radius
      ["+", "-"].forEach(function (seite) {
        var sg = seite === "+" ? 1 : -1;
        ctx.strokeStyle = farbe; ctx.lineWidth = Math.max(2, 0.2 * s * dn);
        ctx.beginPath();
        for (var k3 = 0; k3 < M.length; k3++) {
          var p3 = M[k3], X = p3.X + sg * p3.nx * p3.r, Y = p3.Y - sg * p3.ny * p3.r;
          if (k3) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
        }
        ctx.stroke();
      });
      // Glanzstreifen und Ringe
      ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = Math.max(1.5, 0.12 * s * dn);
      ctx.beginPath();
      for (var k4 = 0; k4 < M.length; k4++) { var p4 = M[k4], Xg = p4.X + p4.nx * p4.r * 0.6, Yg = p4.Y - p4.ny * p4.r * 0.6; if (k4) ctx.lineTo(Xg, Yg); else ctx.moveTo(Xg, Yg); }
      ctx.stroke();
      ctx.strokeStyle = farbe; ctx.globalAlpha = 0.5; ctx.lineWidth = Math.max(1.5, 0.11 * s * dn); ctx.lineCap = "butt";
      for (var k5 = 5; k5 < M.length - 2 && !R.duenn; k5 += 6) {
        var p5 = M[k5];
        ctx.beginPath(); ctx.moveTo(p5.X + p5.nx * p5.r * 1.04, p5.Y - p5.ny * p5.r * 1.04); ctx.lineTo(p5.X - p5.nx * p5.r * 1.04, p5.Y + p5.ny * p5.r * 1.04); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (R.duenn) roehrenTeile(ctx, K, gel, R, RR, farbe, zeit);     // Schliff an der Glaswand und Glashahn
      // Ein- und Ausgang: dicker Ring mit Pfeil-Schild davor
      [M[0], M[M.length - 1]].forEach(function (p6, w) {
        if (R.duenn && (w === 1) === (R.rolle === "rein")) return;          // Kolben: nur die Öffnung auf dem Laborboden bekommt einen Ring
        ctx.strokeStyle = dunkel(farbe, 0.25); ctx.lineWidth = Math.max(3, 0.45 * s * dn);
        ctx.beginPath(); ctx.ellipse(p6.X, p6.Y, 0.55 * p6.r, p6.r * 1.08, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = hell(farbe, 0.3); ctx.lineWidth = Math.max(1, 0.12 * s);
        ctx.beginPath(); ctx.ellipse(p6.X, p6.Y, 0.55 * p6.r, p6.r * 1.08, 0, Math.PI * 1.1, Math.PI * 1.6); ctx.stroke();
        if (w === 0 && R.rolle !== "raus") {                                 // Schild „🌀“ über der Einfahrt
          var sxp = p6.X - 0.6 * s, syp = p6.Y - p6.r - 1.1 * s, pul = 1 + 0.06 * Math.sin(zeit * 5);
          ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(sxp, syp, 0.5 * s * pul, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = farbe; ctx.lineWidth = Math.max(2, 0.12 * s); ctx.stroke();
          ctx.fillStyle = farbe; ctx.beginPath();
          ctx.moveTo(sxp - 0.25 * s, syp - 0.12 * s); ctx.lineTo(sxp + 0.1 * s, syp - 0.12 * s); ctx.lineTo(sxp + 0.1 * s, syp - 0.25 * s);
          ctx.lineTo(sxp + 0.32 * s, syp); ctx.lineTo(sxp + 0.1 * s, syp + 0.25 * s); ctx.lineTo(sxp + 0.1 * s, syp + 0.12 * s); ctx.lineTo(sxp - 0.25 * s, syp + 0.12 * s); ctx.fill();
        }
      });
    }
  }

  /* Schnee-Schlitten: die von der Schneekanone gelegte Schneedecke (25-cm-Raster, siehe
     fahrt.js schneeAnlegen) als weißes, leicht welliges Band auf dem Boden. Pro Bild nur die
     sichtbaren Zellen; zusammenhängende Stücke werden ein einziger Pfad. */
  function zeichneSchneeDecke(ctx, K, gel, raster, wasser) {
    var D = raster || gel.schneeDecke; if (!D) return;
    var b = sichtbereich(K, gel), Z = D.zelle, V = D.versatz, dat = D.daten;
    var j0 = Math.max(0, Math.floor(b[2] / Z) + V), j1 = Math.min(dat.length - 1, Math.floor(b[3] / Z) + V);
    var dick = wasser ? function (j) { return 0.04 + 0.02 * (FF.rauschen(j * 0.9, 31) * 0.5 + 0.5); }
                      : function (j) { return 0.1 + 0.05 * (FF.rauschen(j * 0.9, 31) * 0.5 + 0.5); };
    ctx.lineJoin = "round";
    for (var j = j0; j <= j1; j++) {
      if (dat[j] !== 1) continue;
      var s0 = j; while (j + 1 <= j1 && dat[j + 1] === 1) j++;
      var s1 = j + 1, k, x;
      ctx.beginPath();
      for (k = s0; k <= s1; k++) { x = (k - V) * Z; ctx.lineTo(sx(K, x), sy(K, gel.hoeheBei(x) + (k === s0 || k === s1 ? 0.02 : dick(k)))); }
      for (k = s1; k >= s0; k--) { x = (k - V) * Z; ctx.lineTo(sx(K, x), sy(K, gel.hoeheBei(x) - 0.06)); }
      ctx.closePath();
      ctx.fillStyle = wasser ? "rgba(90,170,235,0.7)" : "#fbfdff"; ctx.fill();          // Wasser: halb durchsichtige Pfütze
      ctx.strokeStyle = wasser ? "rgba(225,245,255,0.9)" : "rgba(150,190,230,0.75)"; ctx.lineWidth = Math.max(1, 0.03 * K.s); ctx.stroke();
    }
  }

  /* Chemiewelt: Glasbehälter mit bunter Flüssigkeit (gelaende.becken) – gezeichnet wie
     ein großes Becherglas aus dem Labor (Version 51), damit es nicht wie ein Teich aussieht:
     teil "mitte" (nach dem Gelände, vor dem Auto): das Innere ist klares Glas statt Erde –
       helle Rückwand, dicker Glasboden mit runden Ecken, Mixer, Rampen und Rutschen aus
       Metall auf Stelzen.
     teil "vorn" (nach dem Auto): durchsichtige Flüssigkeit mit Meniskus, Wellen, Blasen,
       Sprudel und Strömungspfeilen, Dampfwölkchen, dicke Glaswände mit Glanzstreifen,
       gerollter Rand und Ausguss, Messskala mit ml-Zahlen und ein aufgeklebtes Etikett. */
  function beckenRand(B) {                      // Oberkante der Glaswände [m]: Rampen-Behälter ragen heraus, versenkte enden bündig
    var versenkt = B.art === "tief" || B.art === "rutsche";
    return { l: B.rimL + (versenkt ? 0.02 : 0.35), r: B.rimR + (versenkt ? 0.02 : 0.35) };
  }
  function beckenUmriss(ctx, K, B, oben, rk) {   // U-Form: links oben → unten (runde Ecken) → rechts oben
    var X0 = sx(K, B.xl), X1 = sx(K, B.xr), YB = sy(K, B.yBoden - 0.25), R = rk * K.s;
    ctx.moveTo(X0, sy(K, oben.l));
    ctx.lineTo(X0, YB - R); ctx.quadraticCurveTo(X0, YB, X0 + R, YB);
    ctx.lineTo(X1 - R, YB); ctx.quadraticCurveTo(X1, YB, X1, YB - R);
    ctx.lineTo(X1, sy(K, oben.r));
  }
  /* Chemiewelt (Version 55): Kolben (gelaende.js Kolben) – Umriss als Pfad, außen (d = 0) oder
     innen (d = g). Die Punktlisten werden einmal je Kolben berechnet. */
  function kolbenPfad(ctx, K, B, innen, neu) {
    var P = innen ? (B.kI || (B.kI = FF.Kolben.kontur(B, B.g))) : (B.kA || (B.kA = FF.Kolben.kontur(B, 0)));
    if (neu !== false) ctx.beginPath();
    for (var i = 0; i < P.length; i++) {
      var X = sx(K, B.xc + P[i][0]), Y = sy(K, B.b + P[i][1]);
      if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
    }
  }
  /* teil "mitte": klares Glas innen (heller Hintergrund, zarte Glanzstreifen), Mixer am Boden.
     teil "glas" (nach der Flüssigkeit): dicke Glaswand mit Glanz, Hals mit Rand, Messstriche,
     Etikett, Dampf aus dem Hals. Die Flüssigkeit selbst malt zeichneBecken wie bisher. */
  function zeichneKolben(ctx, K, B, teil, zeit, i) {
    var s = K.s, f = B.fl.farbe, Yb = sy(K, B.b), Yt = sy(K, B.b + B.nTop), XL = sx(K, B.xc - FF.Kolben.breite(B)), XR = sx(K, B.xc + FF.Kolben.breite(B));
    if (teil === "mitte") {
      ctx.save();
      kolbenPfad(ctx, K, B, true); ctx.closePath(); ctx.clip();
      var gr0 = ctx.createLinearGradient(0, Yt, 0, Yb);
      gr0.addColorStop(0, "#f4fbff"); gr0.addColorStop(0.5, mische("#eaf6ff", f, 0.1)); gr0.addColorStop(1, mische("#d9ecf8", f, 0.25));
      ctx.fillStyle = gr0; ctx.fillRect(XL, Yt, XR - XL, Yb - Yt);
      // Rückwand: zarte Spiegelung (heller Bogen) – wirkt wie die gewölbte hintere Glaswand
      ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = 0.35 * s;
      ctx.beginPath(); ctx.ellipse(sx(K, B.xc + 0.25 * FF.Kolben.breite(B)), sy(K, B.b + B.ysRel * 0.55), 0.45 * FF.Kolben.breite(B) * s, 0.4 * B.ysRel * s, 0, -1.2, -0.2); ctx.stroke();
      ctx.restore();
      var M = B.mixer;                                     // Rührfisch: Magnetrührer dreht ihn am Boden
      if (M) {
        var MX = sx(K, M.x), MY = sy(K, M.y), wm = zeit * 7;
        ctx.strokeStyle = "#7d8597"; ctx.lineWidth = Math.max(2, 0.16 * s);
        ctx.beginPath(); ctx.moveTo(MX, sy(K, B.yBoden)); ctx.lineTo(MX, MY); ctx.stroke();
        for (var k = 0; k < 3; k++) {
          var wk = wm + k * 2 * Math.PI / 3, c = Math.cos(wk), sn = Math.sin(wk);
          ctx.fillStyle = sn > 0 ? "#e7ecf3" : "#aeb7c6";
          ctx.beginPath(); ctx.ellipse(MX + c * M.r * 0.5 * s, MY, Math.abs(c) * M.r * 0.5 * s + 1, 0.22 * s, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = "#5a6275"; ctx.beginPath(); ctx.arc(MX, MY, 0.2 * s, 0, Math.PI * 2); ctx.fill();
      }
      return;
    }
    // ---- Glas (vorn, nach der Flüssigkeit) ----
    // Glaswand: Raum zwischen Außen- und Innenumriss, durchscheinend hellblau
    ctx.save();
    kolbenPfad(ctx, K, B, false); ctx.closePath(); kolbenPfad(ctx, K, B, true, false); ctx.closePath();
    ctx.fillStyle = "rgba(190,228,248,0.55)"; ctx.fill("evenodd");
    ctx.restore();
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(95,150,190,0.9)"; ctx.lineWidth = Math.max(1, 0.05 * s);
    kolbenPfad(ctx, K, B, false); ctx.stroke();
    ctx.strokeStyle = "rgba(140,190,220,0.7)"; ctx.lineWidth = Math.max(1, 0.035 * s);
    kolbenPfad(ctx, K, B, true); ctx.stroke();
    // Glanz: ein langer weißer Lichtstreifen links an der Wölbung, ein kurzer rechts
    var A = B.kA || (B.kA = FF.Kolben.kontur(B, 0)), n = A.length;
    [[0.1, 0.36, 0.42, 0.9], [0.66, 0.78, 0.4, 0.5]].forEach(function (G) {
      ctx.strokeStyle = "rgba(255,255,255," + G[3] + ")"; ctx.lineWidth = Math.max(1.5, 0.13 * s);
      ctx.beginPath();
      for (var j = Math.floor(G[0] * n); j <= Math.floor(G[1] * n); j++) {
        var u = A[j][0], v = A[j][1], x = B.xc + u * (1 - G[2] / Math.max(1, Math.abs(u))), X = sx(K, x), Y = sy(K, B.b + v - 0.05);
        if (A[j][1] > B.nTop - 0.3 || A[j][1] < 0.6) continue;
        if (j === Math.floor(G[0] * n)) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
      }
      ctx.stroke();
    });
    // Rand oben am Hals: gerollter Glasrand
    var nb = B.nB, XN0 = sx(K, B.xc - nb - 0.12), XN1 = sx(K, B.xc + nb + 0.12), YN = sy(K, B.b + B.nTop);
    ctx.fillStyle = "#e9f6ff"; ctx.strokeStyle = "rgba(95,150,190,0.9)"; ctx.lineWidth = Math.max(1, 0.04 * s);
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(XN0, YN - 0.12 * s, XN1 - XN0, 0.3 * s, 0.15 * s); else ctx.rect(XN0, YN - 0.12 * s, XN1 - XN0, 0.3 * s);
    ctx.fill(); ctx.stroke();
    // Messstriche rechts innen an der Wand, ml-Zahlen wie auf echtem Laborglas
    var fsS = Math.max(8, Math.round(0.32 * s));
    ctx.font = "800 " + fsS + "px 'Nunito', sans-serif"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(1.2, 0.06 * s); ctx.lineCap = "butt";
    var obenSk = B.form === "rund" ? B.vc + 0.5 * (B.Rk - B.g) : B.form === "dreieck" ? 0.8 * B.Hk : B.hK;
    for (var vk = 1, nk = 1; vk < obenSk; vk += 0.5, nk++) {
      var hw = FF.Kolben.halb(B, vk, B.g);
      if (hw < 1.5) continue;
      var lang = nk % 2 === 0, XK = sx(K, B.xc + hw - 0.25), YK = sy(K, B.b + vk);
      ctx.strokeStyle = vk < B.ysRel ? "rgba(255,255,255,0.85)" : "rgba(110,150,185,0.85)";
      ctx.beginPath(); ctx.moveTo(XK, YK); ctx.lineTo(XK - (lang ? 0.8 : 0.45) * s, YK); ctx.stroke();
      if (lang && s > 14) { ctx.fillStyle = ctx.strokeStyle; ctx.fillText((nk / 2 * 100) + "", XK - 0.95 * s, YK); }
    }
    // Etikett oben im leeren Teil des Gefäßes: Name der Flüssigkeit
    if (B.fl.name) {
      var vE = B.form === "rund" ? B.vc + 0.55 * (B.Rk - B.g) : B.form === "dreieck" ? Math.min(B.Hk - 1.2, B.ysRel + 1.5) : Math.min(B.hK - 0.6, B.ysRel + 0.9);
      var fs = Math.max(9, Math.round(0.42 * s)), XE = sx(K, B.xc), YE = sy(K, B.b + vE);
      ctx.font = "800 " + fs + "px 'Nunito', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      var tx = "⚗️ " + B.fl.name, tw = ctx.measureText(tx).width + fs;
      if (tw < 2 * FF.Kolben.halb(B, vE, B.g) * s - 0.6 * s) {
        ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = f; ctx.lineWidth = Math.max(2, 0.09 * s);
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(XE - tw / 2, YE - fs * 0.8, tw, fs * 1.6, fs * 0.3); else ctx.rect(XE - tw / 2, YE - fs * 0.8, tw, fs * 1.6);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = dunkel(f, 0.45); ctx.fillText(tx, XE, YE + 1);
      }
    }
    // Dampf steigt aus dem Hals auf
    for (var kd = 0; kd < 4; kd++) {
      var ud = (zeit * (0.25 + 0.06 * zufall01(kd + i * 11, 71)) + zufall01(kd + i * 11, 72)) % 1;
      var xd = B.xc + (zufall01(kd + i * 11, 73) - 0.5) * nb + Math.sin(zeit * 1.3 + kd) * 0.6 * ud;
      ctx.globalAlpha = 0.5 * Math.sin(Math.PI * ud);
      ctx.fillStyle = mische("#ffffff", f, 0.3);
      ctx.beginPath(); ctx.arc(sx(K, xd), sy(K, B.b + B.nTop + 0.3 + 2.6 * ud), (0.3 + 0.6 * ud) * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function zeichneBecken(ctx, K, gel, welt, teil, zeit) {
    var L = gel.becken, s = K.s, sb = sichtbereich(K, gel);
    if (teil === "hinten") return;                    // (früher: Rückwand vor dem Gelände – jetzt in "mitte")
    for (var i = 0; i < L.length; i++) {
      var B = L[i];
      if (B.kolben) {
        var bk = FF.Kolben.breite(B);
        if (B.xc + bk < sb[2] - 3 || B.xc - bk > sb[3] + 3) continue;
        if (teil === "mitte") { zeichneKolben(ctx, K, B, "mitte", zeit, i); continue; }
      } else if (B.xr < sb[2] - 3 || B.xl > sb[3] + 3) continue;
      var xlF = B.kolben ? B.xc - B.hwS : B.xl, xrF = B.kolben ? B.xc + B.hwS : B.xr;   // Flüssigkeitsspiegel von … bis
      var f = B.fl.farbe, X0 = sx(K, xlF), X1 = sx(K, xrF), YB = sy(K, B.yBoden - 0.25);
      var oben = beckenRand(B), YO = sy(K, Math.max(oben.l, oben.r)), dw = 0.3 * s;
      var rk = Math.min(1.1, (B.ys - B.yBoden) * 0.3);   // Radius der unteren Ecken [m]
      var schritt = Math.max(0.25, Math.min(0.5, 6 / s)), x;
      var xa = Math.max(B.xl, sb[2] - 1), xb = Math.min(B.xr, sb[3] + 1);
      var Y = sy(K, B.ys);
      function welle(xw) { return Y + Math.sin(xw * 1.9 + zeit * 2.6 + B.phase) * 0.05 * s; }

      if (teil === "mitte") {
        // klares Glas statt Erde: Innenraum hell, oben zart, unten leicht in der Farbe der Flüssigkeit
        ctx.save();
        ctx.beginPath(); beckenUmriss(ctx, K, B, oben, rk); ctx.closePath(); ctx.clip();
        var gr0 = ctx.createLinearGradient(0, YO, 0, YB);
        gr0.addColorStop(0, "#f4fbff"); gr0.addColorStop(0.55, mische("#eaf6ff", f, 0.12)); gr0.addColorStop(1, mische("#d9ecf8", f, 0.28));
        ctx.fillStyle = gr0; ctx.fillRect(X0, YO - 2 * s, X1 - X0, YB - YO + 2 * s);
        // Rückwand: senkrechte Glanzstreifen, ganz zart
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        for (var kg = 0; kg < (B.xr - B.xl) / 9; kg++) {
          var xg = sx(K, B.xl + 4 + kg * 9 + 2 * zufall01(kg + i * 5, 61));
          ctx.fillRect(xg, YO, 0.18 * s, YB - YO); ctx.fillRect(xg + 0.4 * s, YO, 0.07 * s, YB - YO);
        }
        ctx.restore();
        // Glasboden (dick, mit runden Ecken)
        ctx.strokeStyle = "rgba(190,225,245,0.95)"; ctx.lineWidth = 0.22 * s; ctx.lineJoin = "round";
        ctx.beginPath(); beckenUmriss(ctx, K, B, { l: B.yBoden + rk, r: B.yBoden + rk }, rk); ctx.stroke();
        // Rampen und Rutschen im Inneren: Metallblech auf Stelzen (dort, wo der Boden über dem Glasboden liegt)
        ctx.strokeStyle = "#aab4c3"; ctx.lineWidth = Math.max(1.5, 0.1 * s); ctx.lineCap = "round";
        for (x = Math.ceil(xa / 1.6) * 1.6; x <= xb; x += 1.6) {
          var hs = gel.hoeheBei(x);
          if (hs - B.yBoden < 0.5 || x < B.xl + 0.4 || x > B.xr - 0.4) continue;
          ctx.beginPath(); ctx.moveTo(sx(K, x), sy(K, hs) + 0.1 * s); ctx.lineTo(sx(K, x), YB); ctx.stroke();
        }
        ctx.strokeStyle = "#8f9bb0"; ctx.lineWidth = Math.max(2, 0.16 * s); ctx.lineJoin = "round"; ctx.lineCap = "butt";
        ctx.beginPath();
        for (x = Math.max(xa, B.xl + 0.15); x <= Math.min(xb, B.xr - 0.15); x += schritt) {
          var hy = sy(K, gel.hoeheBei(x)) + 0.08 * s;
          if (x === Math.max(xa, B.xl + 0.15)) ctx.moveTo(sx(K, x), hy); else ctx.lineTo(sx(K, x), hy);
        }
        ctx.stroke();
        ctx.strokeStyle = "#dfe6ef"; ctx.lineWidth = Math.max(1, 0.05 * s); ctx.stroke();
        // Mixer: Welle vom Boden, drei Flügel drehen sich
        var M = B.mixer;
        if (M && M.x > sb[2] - 3 && M.x < sb[3] + 3) {
          var MX = sx(K, M.x), MY = sy(K, M.y), wm = zeit * 7;
          ctx.strokeStyle = "#7d8597"; ctx.lineWidth = Math.max(2, 0.16 * s);
          ctx.beginPath(); ctx.moveTo(MX, sy(K, B.yBoden)); ctx.lineTo(MX, MY); ctx.stroke();
          for (var k = 0; k < 3; k++) {
            var wk = wm + k * 2 * Math.PI / 3, c = Math.cos(wk), sn = Math.sin(wk);
            ctx.fillStyle = sn > 0 ? "#e7ecf3" : "#aeb7c6";
            ctx.beginPath(); ctx.ellipse(MX + c * M.r * 0.5 * s, MY, Math.abs(c) * M.r * 0.5 * s + 1, 0.22 * s, 0, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = "#5a6275"; ctx.beginPath(); ctx.arc(MX, MY, 0.2 * s, 0, Math.PI * 2); ctx.fill();
        }
        continue;
      }

      // ---- vorn ----
      // Flüssigkeit: Oberfläche mit Wellen und Meniskus an den Wänden, unten bis zum Glasboden
      ctx.save();
      if (B.kolben) { kolbenPfad(ctx, K, B, true); YB = sy(K, B.b - 0.5); }
      else { ctx.beginPath(); beckenUmriss(ctx, K, B, oben, rk); }
      ctx.closePath(); ctx.clip();
      var men = 0.22 * s;
      ctx.beginPath();
      if (B.kolben) {                                       // Kolben: unten ist das Glas breiter als der Spiegel (Clip schneidet zu)
        var bkF = FF.Kolben.breite(B) + 1;
        ctx.moveTo(sx(K, B.xc + bkF), YB + s); ctx.lineTo(sx(K, B.xc - bkF), YB + s); ctx.lineTo(sx(K, B.xc - bkF), Y); ctx.lineTo(X0, Y - men);
      } else ctx.moveTo(X0, Y - men);
      ctx.quadraticCurveTo(X0 + 0.15 * s, Y, X0 + 0.6 * s, Y);
      for (x = xlF + 0.6 + schritt; x < xrF - 0.6; x += schritt) ctx.lineTo(sx(K, x), welle(x));
      ctx.lineTo(X1 - 0.6 * s, Y); ctx.quadraticCurveTo(X1 - 0.15 * s, Y, X1, Y - men);
      if (B.kolben) { ctx.lineTo(sx(K, B.xc + bkF), Y); ctx.closePath(); }
      else { ctx.lineTo(X1, YB + s); ctx.lineTo(X0, YB + s); ctx.closePath(); }
      var gr = ctx.createLinearGradient(0, Y, 0, YB);
      gr.addColorStop(0, hell(f, 0.25)); gr.addColorStop(0.35, f); gr.addColorStop(1, dunkel(f, 0.3));
      ctx.globalAlpha = 0.58; ctx.fillStyle = gr; ctx.fill(); ctx.globalAlpha = 1;
      // Leuchten unter der Oberfläche
      var gl = ctx.createLinearGradient(0, Y, 0, Y + 0.9 * s);
      gl.addColorStop(0, "rgba(255,255,255,0.38)"); gl.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gl; ctx.fillRect(X0, Y, X1 - X0, 0.9 * s);
      // Blasen steigen auf (mehr oder weniger, je nach Flüssigkeit)
      var nB = Math.round((B.xr - B.xl) * (B.fl.blasen || 0.5) * 0.9);
      ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.fillStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = Math.max(1, 0.03 * s);
      for (var kb = 0; kb < nB; kb++) {
        var tb = (zeit * (0.18 + 0.12 * zufall01(kb + i * 7, 41)) + zufall01(kb + i * 7, 42)) % 1;
        var xbB = B.xl + 0.4 + (B.xr - B.xl - 0.8) * zufall01(kb + i * 7 + Math.floor(zeit * 0.25 + zufall01(kb, 43)) * 97, 44);
        if (xbB < xa - 1 || xbB > xb + 1) continue;
        var yBod = gel.hoeheBei(xbB);
        if (yBod > B.ys - 0.3) continue;
        var ybB = yBod + (B.ys - yBod) * tb, rb = (0.06 + 0.12 * zufall01(kb + i * 7, 45)) * (0.6 + 0.6 * tb);
        xbB += Math.sin(zeit * 3 + kb) * 0.12 + (B.strom || 0) * 0.3 * tb;
        if (xbB < B.xl + 0.2 || xbB > B.xr - 0.2) continue;
        ctx.beginPath(); ctx.arc(sx(K, xbB), sy(K, ybB), rb * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      if (B.sprudel) {                                       // Sprudel: Blasenschwaden direkt unter der Oberfläche
        for (var ks = 0; ks < (B.xr - B.xl) * 1.5; ks++) {
          var xsP = B.xl + 0.3 + (B.xr - B.xl - 0.6) * zufall01(ks + i * 3, 46), us = (zeit * 1.6 + zufall01(ks, 47)) % 1;
          if (xsP < xa - 1 || xsP > xb + 1 || gel.hoeheBei(xsP) > B.ys - 0.2) continue;
          ctx.globalAlpha = 1 - us;
          ctx.beginPath(); ctx.arc(sx(K, xsP), Y + (0.1 + 0.25 * (1 - us)) * s, (0.04 + 0.05 * us) * s, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      if (B.strom) {                                         // Strömung: wandernde Pfeile
        var rS = B.strom > 0 ? 1 : -1;
        ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = Math.max(1.5, 0.07 * s); ctx.lineCap = "round"; ctx.lineJoin = "round";
        for (var ka = 0; ka < (B.xr - B.xl) / 3.5; ka++) {
          var ua = ((zeit * 0.35 * rS + ka / ((B.xr - B.xl) / 3.5)) % 1 + 1) % 1, xpA = B.xl + 1 + (B.xr - B.xl - 2) * ua;
          var yb2 = gel.hoeheBei(xpA);
          if (yb2 > B.ys - 1) continue;
          var ypA = yb2 + (B.ys - yb2) * (0.35 + 0.3 * zufall01(ka, 48)), XA = sx(K, xpA), YA = sy(K, ypA), g = 0.3 * s * rS;
          ctx.globalAlpha = Math.sin(Math.PI * ua);
          ctx.beginPath(); ctx.moveTo(XA - g, YA - Math.abs(g)); ctx.lineTo(XA, YA); ctx.lineTo(XA - g, YA + Math.abs(g)); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (B.mixer) {                                         // Wirbel um den Mixer
        var MXw = sx(K, B.mixer.x), MYw = sy(K, B.mixer.y), wmw = zeit * 7;
        ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = Math.max(1, 0.05 * s);
        for (var kw = 0; kw < 2; kw++) { ctx.beginPath(); ctx.arc(MXw, MYw, (1.8 + kw * 0.9) * s, -wmw * 0.5 + kw * 2, -wmw * 0.5 + kw * 2 + 1.6); ctx.stroke(); }
      }
      // glänzende Oberfläche
      ctx.strokeStyle = hell(f, 0.6); ctx.lineWidth = Math.max(1.5, 0.08 * s); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(X0 + dw, Y - men * 0.5);
      for (x = xlF + 0.6; x < xrF - 0.6; x += schritt) { if (!B.kolben && gel.hoeheBei(x) > B.ys) break; ctx.lineTo(sx(K, x), welle(x)); }
      ctx.stroke();
      if (B.kolben) { ctx.restore(); zeichneKolben(ctx, K, B, "glas", zeit, i); continue; }
      // Messskalen auf der Vorderseite: Striche alle 0,5 m, Zahlen in ml – wie am Becherglas.
      // Lange Behälter haben mehrere, damit man auch mittendrin sieht, wo man ist.
      var fsS = Math.max(8, Math.round(0.36 * s));
      ctx.font = "800 " + fsS + "px 'Nunito', sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.lineWidth = Math.max(1.2, 0.06 * s); ctx.lineCap = "butt";
      for (var xSk = B.xl + 1.2; xSk < B.xr - 3; xSk += 16) {
        if (xSk < xa - 3 || xSk > xb + 1) continue;
        for (var yk = B.yBoden + 1, n = 1; yk < Math.max(oben.l, oben.r) - 0.4; yk += 0.5, n++) {
          if (gel.hoeheBei(xSk + 0.5) > yk - 0.2) continue;          // nicht durch Rampen hindurch
          var lang = n % 2 === 0, YK = sy(K, yk), unter = yk < B.ys;
          ctx.strokeStyle = unter ? "rgba(255,255,255,0.85)" : "rgba(120,160,195,0.8)";
          ctx.beginPath(); ctx.moveTo(sx(K, xSk), YK); ctx.lineTo(sx(K, xSk) + (lang ? 0.9 : 0.5) * s, YK); ctx.stroke();
          if (lang && s > 14) { ctx.fillStyle = ctx.strokeStyle; ctx.fillText((n / 2 * 100) + "", sx(K, xSk) + 1.05 * s, YK); }
        }
      }
      ctx.restore();
      // Dampf: Wölkchen steigen aus der Flüssigkeit auf und vergehen (Chemielabor!)
      var nD = Math.max(2, Math.round((B.xr - B.xl) / 6));
      for (var kd = 0; kd < nD; kd++) {
        var ud = (zeit * (0.22 + 0.08 * zufall01(kd + i * 11, 71)) + zufall01(kd + i * 11, 72)) % 1;
        var xd = B.xl + 1.5 + (B.xr - B.xl - 3) * zufall01(kd + i * 11, 73) + Math.sin(zeit * 1.3 + kd) * 0.4 * ud;
        if (xd < xa - 2 || xd > xb + 2 || gel.hoeheBei(xd) > B.ys - 0.3) continue;
        ctx.globalAlpha = 0.45 * Math.sin(Math.PI * ud);
        ctx.fillStyle = mische("#ffffff", f, 0.25);
        ctx.beginPath(); ctx.arc(sx(K, xd), sy(K, B.ys + 0.2 + 2.2 * ud), (0.3 + 0.55 * ud) * s, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // Glaswände: dick, durchscheinend, mit Glanzstreifen und gerolltem Rand
      [[B.xl, oben.l, 1], [B.xr, oben.r, -1]].forEach(function (W) {
        var XW = sx(K, W[0]), YT = sy(K, W[1]), xi = W[2] > 0 ? XW - dw * 0.5 : XW - dw * 0.5;
        var gw = ctx.createLinearGradient(xi, 0, xi + dw, 0);
        gw.addColorStop(0, "rgba(170,215,240,0.75)"); gw.addColorStop(0.45, "rgba(240,250,255,0.55)"); gw.addColorStop(1, "rgba(150,200,230,0.75)");
        ctx.fillStyle = gw; ctx.fillRect(xi, YT, dw, YB - YT - rk * s * 0.6);
        ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.fillRect(xi + dw * 0.3, YT + 0.35 * s, dw * 0.16, YB - YT - (0.6 + rk) * s);
        ctx.fillStyle = "#e9f6ff"; ctx.strokeStyle = "rgba(110,160,200,0.9)"; ctx.lineWidth = Math.max(1, 0.04 * s);   // gerollter Rand
        ctx.beginPath(); ctx.arc(XW, YT, dw * 0.62, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      ctx.strokeStyle = "rgba(110,160,200,0.85)"; ctx.lineWidth = Math.max(1, 0.04 * s);      // Außenkante mit runden Ecken
      ctx.beginPath(); beckenUmriss(ctx, K, { xl: B.xl - 0.15, xr: B.xr + 0.15, yBoden: B.yBoden - 0.12 }, oben, rk + 0.15); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = Math.max(1.5, 0.07 * s);       // Glanz am Boden
      ctx.beginPath(); ctx.moveTo(X0 + (rk + 0.4) * s, YB - 0.08 * s); ctx.lineTo(Math.min(X1 - rk * s, X0 + (rk + 4) * s), YB - 0.08 * s); ctx.stroke();
      // Ausguss: kleine Schnaupe rechts oben (nur bei herausragenden Behältern)
      if (oben.r > B.rimR + 0.1) {
        var XA2 = sx(K, B.xr), YA2 = sy(K, oben.r);
        ctx.fillStyle = "#e9f6ff"; ctx.strokeStyle = "rgba(110,160,200,0.9)"; ctx.lineWidth = Math.max(1, 0.04 * s);
        ctx.beginPath(); ctx.moveTo(XA2 - 0.1 * s, YA2 + 0.15 * s); ctx.quadraticCurveTo(XA2 + 0.35 * s, YA2 - 0.05 * s, XA2 + 0.7 * s, YA2 - 0.4 * s);
        ctx.lineTo(XA2 + 0.75 * s, YA2 - 0.22 * s); ctx.quadraticCurveTo(XA2 + 0.35 * s, YA2 + 0.2 * s, XA2 - 0.1 * s, YA2 + 0.4 * s); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      // Etikett auf dem Glas (oben links, wie aufgeklebt): Name der Flüssigkeit
      if (B.fl.name) {
        var fs = Math.max(9, Math.round(0.42 * s)), XE = sx(K, B.xl + 3.4);
        var YE = sy(K, Math.max(oben.l, oben.r) - 0.9);
        ctx.font = "800 " + fs + "px 'Nunito', sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        var tx = "⚗️ " + B.fl.name, tw = ctx.measureText(tx).width + fs;
        if (XE + tw < X1 - 0.5 * s) {
          ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = f; ctx.lineWidth = Math.max(2, 0.09 * s);
          ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(XE, YE - fs * 0.8, tw, fs * 1.6, fs * 0.3); else ctx.rect(XE, YE - fs * 0.8, tw, fs * 1.6);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = dunkel(f, 0.45); ctx.fillText(tx, XE + fs * 0.5, YE + 1);
        }
      }
    }
  }


  /* ❄️ Glatteis (Weihnachtswelt): blanke, bläuliche Eisfläche auf dem Boden mit Glanzstreifen, Eiskristallen am Rand
     und einem Warnschild davor. Die Fläche liegt in der Bodenoberfläche (ein dünnes Band darunter). */
  function zeichneEis(ctx, K, gel, x0, x1, zeit) {
    var E = gel.eisfelder, s = K.s;
    for (var i = 0; i < E.length; i++) {
      var e = E[i];
      if (e.x1 < x0 - 4 || e.x0 > x1 + 4) continue;
      var n = Math.max(4, Math.round((e.x1 - e.x0) / 0.6)), xs = [], k;
      for (k = 0; k <= n; k++) xs.push(e.x0 + (e.x1 - e.x0) * k / n);
      var gr = ctx.createLinearGradient(0, 0, 0, s * 0.5);
      ctx.save();
      ctx.beginPath();
      for (k = 0; k <= n; k++) ctx.lineTo(sx(K, xs[k]), sy(K, gel.hoeheBei(xs[k])) - 0.03 * s);
      for (k = n; k >= 0; k--) ctx.lineTo(sx(K, xs[k]), sy(K, gel.hoeheBei(xs[k])) + (0.45 + 0.12 * Math.sin(k * 1.7 + e.x0)) * s);
      ctx.closePath();
      var yTop = sy(K, gel.hoeheBei((e.x0 + e.x1) / 2));
      gr = ctx.createLinearGradient(0, yTop - 0.2 * s, 0, yTop + 0.5 * s);
      gr.addColorStop(0, "rgba(185,232,255,1)"); gr.addColorStop(1, "rgba(60,145,225,0.95)");
      ctx.fillStyle = gr; ctx.fill();
      ctx.clip();                                                                      // Glanzstreifen wandern über das Eis
      ctx.strokeStyle = "rgba(255,255,255,0.65)"; ctx.lineWidth = Math.max(1.5, 0.12 * s);
      var lauf = (zeit * 0.35) % 1, breite = e.x1 - e.x0;
      for (k = 0; k < 4; k++) {
        var gx = e.x0 + ((lauf + k / 4) % 1) * (breite + 2) - 1;
        ctx.beginPath(); ctx.moveTo(sx(K, gx), yTop - 0.6 * s); ctx.lineTo(sx(K, gx) - 0.5 * s, yTop + 0.6 * s); ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(1.5, 0.07 * s); ctx.lineCap = "round";   // glänzende Oberkante
      ctx.beginPath();
      for (k = 0; k <= n; k++) ctx.lineTo(sx(K, xs[k]), sy(K, gel.hoeheBei(xs[k])) - 0.03 * s);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.95)";                                                      // funkelnde Kristalle
      for (k = 1; k < n; k += 2) {
        var tw = Math.max(0, Math.sin(zeit * 3 + k * 1.9 + e.x0));
        if (tw < 0.5) continue;
        var kx = sx(K, xs[k]), ky = sy(K, gel.hoeheBei(xs[k])) - (0.18 + 0.22 * ((k * 7) % 3) / 2) * s, kr = (0.05 + 0.08 * tw) * s;
        ctx.beginPath(); ctx.moveTo(kx - kr * 1.8, ky); ctx.lineTo(kx, ky - kr); ctx.lineTo(kx + kr * 1.8, ky); ctx.lineTo(kx, ky + kr); ctx.closePath(); ctx.fill();
      }
      // Warnschild vor dem Eis: Dreieck mit Schneeflocke
      var Xs = sx(K, e.x0 - 3.2), Ys = sy(K, gel.hoeheBei(e.x0 - 3.2));
      ctx.fillStyle = "#6b4a2b"; ctx.fillRect(Xs - 0.04 * s, Ys - 1.5 * s, 0.08 * s, 1.5 * s + 2);
      ctx.fillStyle = "#e8312f"; ctx.beginPath(); ctx.moveTo(Xs, Ys - 2.2 * s); ctx.lineTo(Xs + 0.62 * s, Ys - 1.1 * s); ctx.lineTo(Xs - 0.62 * s, Ys - 1.1 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.moveTo(Xs, Ys - 2.0 * s); ctx.lineTo(Xs + 0.5 * s, Ys - 1.18 * s); ctx.lineTo(Xs - 0.5 * s, Ys - 1.18 * s); ctx.closePath(); ctx.fill();
      ctx.font = Math.round(0.5 * s) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#3b82c4";
      ctx.fillText("❄", Xs, Ys - 1.42 * s);
    }
  }

  /* 🎅 Weihnachtshimmel: ein paar funkelnde Sterne und – alle SANTA_ZYKLUS Sekunden – der Weihnachtsmann mit Schlitten
     und drei Rentieren (das vorderste mit leuchtender roter Nase), das langsam über den Himmel zieht und eine
     Funkenspur hinterlässt. Fahrtrichtung wechselt von Durchgang zu Durchgang. Alles nur aus der Zeit berechnet. */
  var SANTA_ZYKLUS = 40, SANTA_DAUER = 16, SANTA_START = 8;
  function santaPhase(zeit) {                       // { n: Durchgang, p: 0…1 während des Flugs, sonst −1 }
    var t = zeit - SANTA_START, n = Math.floor(t / SANTA_ZYKLUS), r = t - n * SANTA_ZYKLUS;
    return { n: n, p: t >= 0 && r < SANTA_DAUER ? r / SANTA_DAUER : -1 };
  }
  function rentier(ctx, u, zeit, ph, nase) {
    ctx.save();
    ctx.strokeStyle = "#5a3820"; ctx.lineCap = "round"; ctx.lineWidth = u * 0.13;                    // Beine im Galopp
    [[-0.5, 0], [-0.25, 1.6], [0.35, 0.8], [0.6, 2.4]].forEach(function (b) {
      var w = Math.sin(zeit * 7 + ph + b[1]);
      ctx.beginPath(); ctx.moveTo(b[0] * u, u * 0.2); ctx.lineTo(b[0] * u + w * u * 0.45, u * 0.75 - Math.abs(w) * u * 0.12); ctx.stroke();
    });
    ctx.fillStyle = "#8d5b36"; ctx.beginPath(); ctx.ellipse(0, 0, u * 0.78, u * 0.4, 0, 0, Math.PI * 2); ctx.fill();   // Körper
    ctx.fillStyle = "#f3dfc0"; ctx.beginPath(); ctx.ellipse(u * 0.1, u * 0.18, u * 0.45, u * 0.15, 0, 0, Math.PI * 2); ctx.fill();   // heller Bauch
    ctx.strokeStyle = "#8d5b36"; ctx.lineWidth = u * 0.28; ctx.beginPath(); ctx.moveTo(u * 0.5, -u * 0.1); ctx.lineTo(u * 0.85, -u * 0.5); ctx.stroke();   // Hals
    ctx.fillStyle = "#8d5b36"; ctx.beginPath(); ctx.ellipse(u * 1.02, -u * 0.58, u * 0.3, u * 0.22, 0.3, 0, Math.PI * 2); ctx.fill();   // Kopf
    ctx.strokeStyle = "#4a3020"; ctx.lineWidth = u * 0.06;                                                   // Geweih
    ctx.beginPath(); ctx.moveTo(u * 0.95, -u * 0.72); ctx.lineTo(u * 0.82, -u * 1.25); ctx.moveTo(u * 0.88, -u * 0.98); ctx.lineTo(u * 1.1, -u * 1.1);
    ctx.moveTo(u * 0.85, -u * 1.12); ctx.lineTo(u * 0.65, -u * 1.2); ctx.stroke();
    ctx.fillStyle = "#1a1020"; ctx.beginPath(); ctx.arc(u * 1.0, -u * 0.64, u * 0.04, 0, Math.PI * 2); ctx.fill();   // Auge
    if (nase) {                                                                                              // Rudolf: leuchtende Nase
      var gl = ctx.createRadialGradient(u * 1.3, -u * 0.55, 0, u * 1.3, -u * 0.55, u * 0.9);
      gl.addColorStop(0, "rgba(255,70,70,0.75)"); gl.addColorStop(1, "rgba(255,70,70,0)");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(u * 1.3, -u * 0.55, u * 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ff3030"; ctx.beginPath(); ctx.arc(u * 1.3, -u * 0.55, u * 0.12, 0, Math.PI * 2); ctx.fill();
    } else { ctx.fillStyle = "#2a1c14"; ctx.beginPath(); ctx.arc(u * 1.3, -u * 0.55, u * 0.07, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  function zeichneWeihnachtshimmel(ctx, K, welt, zeit) {
    var B = K.b, H = K.h, i;
    for (i = 0; i < 46; i++) {                                                  // Sterne (weit weg, kaum Parallaxe)
      var sxp = (((i * 197 + 31) % 1000) / 1000 * (B + 40) - himmelVersatz(K, 0.015) % (B + 40) + (B + 40) * 2) % (B + 40) - 20;
      var syp = (((i * 71 + 13) % 1000) / 1000) * H * 0.42, glanz = 0.35 + 0.55 * Math.abs(Math.sin(zeit * (0.8 + (i % 5) * 0.3) + i));
      ctx.fillStyle = "rgba(255,255,240," + glanz + ")"; ctx.fillRect(sxp, syp, 1.5 + (i % 3) * 0.5, 1.5 + (i % 3) * 0.5);
    }
    var P = santaPhase(zeit);
    if (P.p < 0) return;
    var u = H * 0.056, dir = P.n % 2 ? -1 : 1, lenZug = u * 15;
    var px = -lenZug + (B + 2 * lenZug) * P.p, X = dir > 0 ? px : B - px;
    var Y = H * (0.14 + 0.05 * Math.sin(P.p * Math.PI * 3 + P.n)), neig = Math.cos(P.p * Math.PI * 3 + P.n) * 0.07;
    // Funkenspur (liegt hinter dem Schlitten, also entgegen der Flugrichtung)
    for (i = 0; i < 26; i++) {
      var d = i * u * 0.75, tw = Math.max(0, Math.sin(zeit * 9 + i * 1.7)), fade = 1 - i / 26;
      var fx = X - dir * (u * 4 + d), fy = Y + Math.sin(i * 0.8 + zeit * 3) * u * 0.5 + d * 0.05;
      ctx.fillStyle = (i % 2 ? "rgba(255,235,140," : "rgba(255,255,255,") + (0.2 + 0.7 * tw) * fade + ")";
      ctx.beginPath(); ctx.arc(fx, fy, u * (0.05 + 0.08 * tw) * (0.5 + fade), 0, Math.PI * 2); ctx.fill();
    }
    ctx.save(); ctx.translate(X, Y); ctx.scale(dir, 1); ctx.rotate(neig);
    // Leinen
    ctx.strokeStyle = "#e8d49a"; ctx.lineWidth = Math.max(1, u * 0.04);
    ctx.beginPath(); ctx.moveTo(u * 1.5, u * 0.1); ctx.lineTo(u * 4.3, -u * 0.05); ctx.lineTo(u * 6.9, -u * 0.05); ctx.lineTo(u * 9.5, -u * 0.05); ctx.stroke();
    [[9.4, true], [6.8, false], [4.2, false]].forEach(function (r, j) { ctx.save(); ctx.translate(u * r[0], -u * 0.1); rentier(ctx, u, zeit, j * 1.3, r[1]); ctx.restore(); });
    // Schlitten
    ctx.fillStyle = "#c92a2a"; ctx.beginPath(); ctx.moveTo(-u * 1.4, -u * 0.2); ctx.lineTo(u * 1.6, -u * 0.3); ctx.quadraticCurveTo(u * 1.5, u * 0.7, u * 0.7, u * 0.8);
    ctx.lineTo(-u * 1.0, u * 0.8); ctx.quadraticCurveTo(-u * 1.6, u * 0.6, -u * 1.4, -u * 0.2); ctx.fill();
    ctx.strokeStyle = "#f2c94c"; ctx.lineWidth = u * 0.1; ctx.lineCap = "round";                           // goldene Kufe und Verzierung
    ctx.beginPath(); ctx.moveTo(-u * 1.3, u * 1.0); ctx.lineTo(u * 1.0, u * 1.0); ctx.quadraticCurveTo(u * 1.9, u * 1.0, u * 1.8, u * 0.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-u * 0.9, u * 0.8); ctx.lineTo(-u * 0.9, u * 1.0); ctx.moveTo(u * 0.7, u * 0.8); ctx.lineTo(u * 0.7, u * 1.0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-u * 1.2, u * 0.25); ctx.quadraticCurveTo(0, u * 0.45, u * 1.4, u * 0.15); ctx.stroke();
    ctx.fillStyle = "#8d5b36"; ctx.beginPath(); ctx.ellipse(-u * 1.1, -u * 0.5, u * 0.65, u * 0.55, 0, 0, Math.PI * 2); ctx.fill();   // Geschenkesack
    ctx.fillStyle = "#ff6fa8"; ctx.fillRect(-u * 1.5, -u * 1.15, u * 0.45, u * 0.4); ctx.fillStyle = "#4fc3ff"; ctx.fillRect(-u * 1.05, -u * 1.25, u * 0.4, u * 0.4);
    ctx.fillStyle = "#e8b27a"; ctx.beginPath(); ctx.arc(u * 0.45, -u * 0.55, u * 0.3, 0, Math.PI * 2); ctx.fill();   // Santa: Kopf, Bart, Mütze
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(u * 0.62, -u * 0.38, u * 0.28, 0, Math.PI); ctx.fill();
    ctx.fillStyle = "#d93030"; ctx.beginPath(); ctx.moveTo(u * 0.15, -u * 0.7); ctx.quadraticCurveTo(u * 0.25, -u * 1.5, u * 0.95, -u * 1.0 + Math.sin(zeit * 6) * u * 0.05); ctx.lineTo(u * 0.78, -u * 0.7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.fillRect(u * 0.13, -u * 0.74, u * 0.7, u * 0.12); ctx.beginPath(); ctx.arc(u * 0.98, -u * 1.0 + Math.sin(zeit * 6) * u * 0.05, u * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#d93030"; ctx.fillRect(u * 0.1, -u * 0.3, u * 0.7, u * 0.5);                          // Mantel
    ctx.restore();
  }

  FF.GrafikWelt = {
    zeichneEis: zeichneEis, zeichneWeihnachtshimmel: zeichneWeihnachtshimmel, santaPhase: santaPhase,
    zeichnePortale: zeichnePortale,
    zeichneSchneeDecke: zeichneSchneeDecke, zeichneZirkus: zeichneZirkus, zeichneZelt: zeichneZelt, zeichneReifen: zeichneReifen,
    zeichneScheunen: zeichneScheunen, zeichneRoehren: zeichneRoehren, ROEHRE_R: ROEHRE_R,
    zeichneBecken: zeichneBecken,
    zeichneHimmel: zeichneHimmel, zeichneWolken: zeichneWolken, zeichneBerge: zeichneBerge, bezugsHoehe: bezugsHoehe, zeichneDecke: zeichneDecke,
    zeichneGelaende: zeichneGelaende, zeichneWasser: zeichneWasser, zeichneTrampoline: zeichneTrampoline,
    zeichneNacht: zeichneNacht, windAktualisieren: windAktualisieren, KULISSE: KULISSE, zeichneBaender: zeichneBaender,
    zeichneSchwebezonen: zeichneSchwebezonen, zeichneObjekte: zeichneObjekte, zeichneSpuk: zeichneSpuk, zeichneKatapulte: zeichneKatapulte, zeichneTore: zeichneTore, zeichneZellen: zeichneZellen, zeichneKatzen: zeichneKatzen, baustein: baustein, STEIN_FARBEN: STEIN_FARBEN
  };
  FF.Grafik.Wetter = Wetter;
  FF.Grafik.himmelCss = himmelCss;
})();
