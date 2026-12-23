/* ===========================================================================
   Fiete Flitzer – Musikwelt (musik.js), seit Version 75
   ---------------------------------------------------------------------------
   Nur Grafik; Tasten, Scheinwerfer und Equalizer rechnen gelaende.js
   (baueKlavier, tanzBei) und fahrt.js (klavierSchritt):
     • zeichneBuehne      Lichtkegel der Konzertbühne am Himmel, Girlanden
     • zeichneStrassen    Klaviertasten und Equalizer-Säulen in der Straße
     • zeichneLicht       der Scheinwerfer mit der dirigierenden Note
     • zeichneTrommel     große Trommel als Trampolin (trampolinStil "trommel")
     • Silhouetten "konzerthalle", "orgel", "publikum" für die Kulisse
   Jeder Ton hat eine feste Farbe (wie bei einem bunten Kinder-Glockenspiel).
   ===========================================================================*/
(function () {
  "use strict";
  var FF = window.FF = window.FF || {};
  var H = FF.Grafik.hilfe, sx = H.sx, sy = H.sy;
  var TON_FARBE = ["#ff4d4d", "#ff6f3d", "#ff9a2e", "#ffb92e", "#ffd92e", "#4fcf5a", "#2fc6a0", "#2fb4ef", "#4a86ff", "#6a63f5", "#8d57ee", "#e65cc8"];
  var TON_NAME = ["C", "", "D", "", "E", "F", "", "G", "", "A", "", "H"];

  function zufall01(i, s) { var v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); }
  function rund(ctx, x, y, b, h, r) {
    r = Math.min(r, b / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + b, y, x + b, y + h, r); ctx.arcTo(x + b, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + b, y, r); ctx.closePath();
  }

  /* ---------- Bühne am Himmel ---------- */
  function zeichneBuehne(ctx, K, zeit) {
    var F = ["255,120,200", "120,200,255", "255,220,110", "150,255,190"], i;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (i = 0; i < 5; i++) {                                        // Lichtkegel von unten, schwenken langsam
      var x0 = K.b * (0.08 + 0.21 * i) - (K.x * 0.6) % (K.b * 0.21), w = -Math.PI / 2 + 0.45 * Math.sin(zeit * 0.5 + i * 1.7), l = K.h * 0.95, o = 0.09;
      var xa = x0, ya = K.h * 0.72, g = ctx.createLinearGradient(xa, ya, xa + Math.cos(w) * l, ya + Math.sin(w) * l);
      g.addColorStop(0, "rgba(" + F[i % 4] + ",0.34)"); g.addColorStop(1, "rgba(" + F[i % 4] + ",0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xa + Math.cos(w - o) * l, ya + Math.sin(w - o) * l); ctx.lineTo(xa + Math.cos(w + o) * l, ya + Math.sin(w + o) * l); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // Lichterketten oben am Bild: hängen in Bögen, die Lämpchen blinken der Reihe nach
    var bogen = Math.max(150, K.h * 0.42), v = (K.x * K.s / (K.zoom || 1) * 0.05) % bogen;
    ctx.strokeStyle = "rgba(30,15,60,0.5)"; ctx.lineWidth = 1.5;
    for (var xb = -v - bogen; xb < K.b + bogen; xb += bogen) {
      ctx.beginPath(); ctx.moveTo(xb, -4); ctx.quadraticCurveTo(xb + bogen / 2, K.h * 0.13, xb + bogen, -4); ctx.stroke();
      for (i = 1; i < 7; i++) {
        var u = i / 7, X = xb + bogen * u, Y = -4 * (1 - u) * (1 - u) + 2 * u * (1 - u) * K.h * 0.13 - 4 * u * u, an = Math.floor(zeit * 3 + i) % 3 !== 0;
        ctx.globalAlpha = an ? 1 : 0.45; ctx.fillStyle = TON_FARBE[(i * 2) % 12];
        ctx.beginPath(); ctx.arc(X, Y + 3, K.h * 0.008 + 1.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  /* ---------- Kulisse ---------- */
  var KU = FF.GrafikWelt.KULISSE;
  KU.konzerthalle = { abst: 34, male: function (ctx, x, y, s, R, f, zeit) {
    // muschelförmige Bühne mit Strahlenkranz aus Lämpchen
    var r = s * (0.75 + 0.25 * R()), alt = ctx.fillStyle, i;
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI, 0); ctx.fill();
    ctx.fillStyle = "rgba(255,210,240,0.16)";
    for (i = 3; i > 0; i--) { ctx.beginPath(); ctx.arc(x, y, r * (0.2 + 0.2 * i), Math.PI, 0); ctx.fill(); }
    ctx.fillStyle = "#ffe27a";
    for (i = 0; i <= 8; i++) { var w = Math.PI + Math.PI * i / 8; ctx.globalAlpha = Math.floor(zeit * 2.5 + i) % 2 ? 0.95 : 0.4; ctx.beginPath(); ctx.arc(x + Math.cos(w) * r * 0.92, y + Math.sin(w) * r * 0.92, Math.max(1, s * 0.02), 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1; ctx.fillStyle = alt;
  } };
  KU.orgel = { abst: 24, male: function (ctx, x, y, s, R) {
    // Orgelpfeifen, in der Mitte am höchsten
    var n = 9, b = s * 0.105, hm = s * (0.9 + 0.35 * R());
    for (var i = 0; i < n; i++) {
      var h = hm * (1 - 0.09 * Math.abs(i - 4)), xx = x + (i - 4) * b * 1.14;
      ctx.fillRect(xx - b / 2, y - h, b, h + 3);
      ctx.beginPath(); ctx.moveTo(xx - b / 2, y - h + 1); ctx.lineTo(xx, y - h - b * 0.7); ctx.lineTo(xx + b / 2, y - h + 1); ctx.fill();
      ctx.save(); ctx.fillStyle = "rgba(255,220,255,0.16)"; ctx.fillRect(xx - b * 0.3, y - h, b * 0.18, h); ctx.fillStyle = "rgba(20,5,50,0.35)"; ctx.beginPath(); ctx.ellipse(xx, y - h * 0.32, b * 0.22, b * 0.34, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  } };
  KU.publikum = { abst: 5, male: function (ctx, x, y, s, R, f, zeit, k) {
    // Zuschauer: Köpfe, manche mit hochgereckten Armen und Leuchtstab, alle wippen im Takt
    var alt = ctx.fillStyle;
    for (var i = 0; i < 4; i++) {
      var xx = x + (i - 1.5) * s * 0.33, wi = Math.abs(Math.sin(zeit * Math.PI + i * 0.9 + k)) * s * 0.07, h = s * (0.34 + 0.12 * R()) + wi, r = s * 0.1;
      ctx.beginPath(); ctx.arc(xx, y - h, r, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(xx, y + s * 0.02, s * 0.17, h - r * 0.7, 0, Math.PI, 0); ctx.fill();
      if (R() < 0.5) {
        var a = Math.sin(zeit * 2 + k + i) * 0.35, xh = xx + Math.sin(a) * s * 0.42 + s * 0.08, yh = y - h - Math.cos(a) * s * 0.3;
        ctx.strokeStyle = alt; ctx.lineWidth = Math.max(1, s * 0.05); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(xx + s * 0.08, y - h * 0.65); ctx.lineTo(xh, yh); ctx.stroke();
        ctx.strokeStyle = TON_FARBE[(k * 5 + i * 3 & 15) % 12]; ctx.lineWidth = Math.max(1.5, s * 0.035); ctx.beginPath(); ctx.moveTo(xh, yh); ctx.lineTo(xh + Math.sin(a) * s * 0.2, yh - Math.cos(a) * s * 0.2); ctx.stroke();
      }
    }
    ctx.fillStyle = alt; ctx.strokeStyle = alt;
  } };

  /* ---------- Straßen ---------- */
  function zeichneStrassen(ctx, K, gel, t, x0, x1) {
    var i, j, n;
    for (n = 0; n < gel.klaviere.length; n++) {
      var S = gel.klaviere[n];
      if (S.x1 < x0 - 2 || S.x0 > x1 + 2) continue;
      var y = gel.hoeheBei(S.x0 + 1), Y = sy(K, y), s = K.s, tief = 2.1 * s;
      ctx.fillStyle = "#1c1330"; rund(ctx, sx(K, S.x0 - 0.7), Y - 0.02 * s, (S.x1 - S.x0 + 1.4) * s, tief + 0.55 * s, 0.35 * s); ctx.fill();   // Gehäuse
      ctx.fillStyle = "#c22f4e"; ctx.fillRect(sx(K, S.x0 - 0.05), Y + 0.01 * s, (S.x1 - S.x0 + 0.1) * s, 0.12 * s);                              // roter Filz
      for (i = 0; i < S.tasten.length; i++) {
        var T = S.tasten[i];
        if (T.x1 < x0 || T.x0 > x1) continue;
        var pc = T.note % 12, farbe = TON_FARBE[pc], alter = t - T.an, an = alter >= 0 && alter < 0.7 ? 1 - alter / 0.7 : 0, gespielt = T.an >= 0;
        var X = sx(K, T.x0) + 0.03 * s, B = (T.x1 - T.x0) * s - 0.06 * s, yT = Y + (an > 0.6 ? 0.09 : 0.02) * s;
        ctx.fillStyle = gespielt ? H.mische("#fffdf6", farbe, 0.35 + 0.65 * an) : "#fffdf6";
        rund(ctx, X, yT, B, tief, 0.2 * s); ctx.fill();
        ctx.fillStyle = "rgba(60,40,100,0.13)"; ctx.fillRect(X + B - 0.1 * s, yT + 0.1 * s, 0.07 * s, tief - 0.35 * s);
        // farbiger Punkt mit dem Namen der Note (H wie im deutschen Liederbuch)
        var r = Math.min(0.42 * s, B * 0.36), yp = yT + tief - 0.62 * s;
        ctx.fillStyle = farbe; ctx.beginPath(); ctx.arc(X + B / 2, yp, r, 0, Math.PI * 2); ctx.fill();
        if (r > 6) { ctx.fillStyle = "#ffffff"; ctx.font = "900 " + Math.round(r * 1.25) + "px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(TON_NAME[pc], X + B / 2, yp + r * 0.06); }
        if (an > 0) {                                                 // Ton klingt: Farbschein nach oben
          var g = ctx.createLinearGradient(0, Y, 0, Y - 3 * s);
          ctx.globalAlpha = an * (T.licht ? 0.6 : 0.35); g.addColorStop(0, farbe); g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = g; ctx.fillRect(X, Y - 3 * s, B, 3 * s); ctx.globalAlpha = 1;
        }
      }
      ctx.fillStyle = "#1c1330";                                    // schwarze Tasten sitzen auf den Fugen (nicht zwischen E–F und H–C)
      for (i = 1; i < S.tasten.length; i++) {
        T = S.tasten[i]; var vor = S.tasten[i - 1].note % 12, jetzt = T.note % 12;
        if (T.x0 < x0 - 1 || T.x0 > x1 + 1 || vor === jetzt || Math.min(vor, jetzt) === 4 && Math.max(vor, jetzt) === 5) continue;
        rund(ctx, sx(K, T.x0 - 0.3), Y + 0.13 * s, 0.6 * s, 1.0 * s, 0.1 * s); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(sx(K, T.x0 - 0.2), Y + 0.2 * s, 0.09 * s, 0.75 * s); ctx.fillStyle = "#1c1330";
      }
    }
    for (n = 0; n < gel.tanz.length; n++) {
      var Z = gel.tanz[n];
      if (Z.i0 < 0 || Z.x1 < x0 || Z.x0 > x1) continue;
      var basis = Z.ruhe[Z.ruhe.length >> 1], TIEF = 2.4, breite = 1.0;
      ctx.fillStyle = "#1a1030"; rund(ctx, sx(K, Z.x0 + 0.6), sy(K, basis) + 0.02 * K.s, (Z.x1 - Z.x0 - 1.2) * K.s, (TIEF + 0.35) * K.s, 0.3 * K.s); ctx.fill();
      for (var x = Math.max(Z.x0 + 1, Math.floor((x0 - Z.x0)) + Z.x0); x + breite <= Math.min(Z.x1 - 1, x1 + 1) + 0.01; x += breite) {
        // Oberkante folgt der Fahrfläche (schräg), darunter Leuchtfelder grün → gelb → rot
        var ya = basis + gel.tanzBei(x + 0.06, t), yb = basis + gel.tanzBei(x + breite - 0.06, t), Xa = sx(K, x + 0.06), Xb = sx(K, x + breite - 0.06);
        for (j = 0; j < 10; j++) {
          var hu = -TIEF + 0.12 + j * 0.45, ho = hu + 0.37;
          if (basis + hu > Math.min(ya, yb) - 0.05) break;
          var c = j < 5 ? "#3ddc6a" : j < 7 ? "#ffd92e" : "#ff5a5a";
          ctx.fillStyle = c; ctx.globalAlpha = 0.92;
          ctx.beginPath(); ctx.moveTo(Xa, sy(K, basis + hu)); ctx.lineTo(Xb, sy(K, basis + hu)); ctx.lineTo(Xb, sy(K, Math.min(yb, basis + ho))); ctx.lineTo(Xa, sy(K, Math.min(ya, basis + ho))); ctx.closePath(); ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(2, 0.13 * K.s); ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(Xa + ctx.lineWidth / 2, sy(K, ya) + 0.06 * K.s); ctx.lineTo(Xb - ctx.lineWidth / 2, sy(K, yb) + 0.06 * K.s); ctx.stroke();
      }
    }
  }

  /* ---------- Scheinwerfer ---------- */
  function zeichneLicht(ctx, K, f, zeit) {
    if (!f.licht || !f.klavier) return;
    var li = f.licht, R = f.welt.klavier.radius, y = f.gelaende.hoeheBei(li.x), X = sx(K, li.x), Y = sy(K, y), s = K.s, oben = Math.min(-10, Y - 13 * s);
    var c = f.imLicht ? "255,236,140" : "190,215,255", a = f.imLicht ? 0.42 : 0.26;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    var g = ctx.createLinearGradient(0, oben, 0, Y); g.addColorStop(0, "rgba(" + c + ",0.06)"); g.addColorStop(1, "rgba(" + c + "," + a + ")");
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(X - 0.6 * s, oben); ctx.lineTo(X + 0.6 * s, oben); ctx.lineTo(X + R * s, Y); ctx.lineTo(X - R * s, Y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(" + c + ",0.55)"; ctx.beginPath(); ctx.ellipse(X, Y + 0.05 * s, R * s, 0.24 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // die Note dirigiert über dem Licht; läuft das Licht aus dem Bild, wartet sie am Rand und winkt
    X = Math.max(1.6 * s, Math.min(K.b - 1.6 * s, X));
    var u = 1.15 * s, takt = Math.sin(zeit * Math.PI * 3), Yn = Y - 4.4 * s + Math.abs(takt) * -0.25 * s;
    ctx.save(); ctx.translate(X, Yn); ctx.rotate(takt * 0.1);
    ctx.strokeStyle = "#2b1a4a"; ctx.lineCap = "round"; ctx.lineWidth = 0.13 * u;
    ctx.beginPath(); ctx.moveTo(0.42 * u, -0.05 * u); ctx.lineTo(0.42 * u, -1.35 * u); ctx.quadraticCurveTo(0.95 * u, -1.1 * u, 0.85 * u, -0.6 * u); ctx.stroke();   // Hals und Fähnchen
    ctx.fillStyle = "#2b1a4a"; ctx.beginPath(); ctx.ellipse(0, 0, 0.52 * u, 0.42 * u, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(-0.14 * u, -0.07 * u, 0.12 * u, 0, Math.PI * 2); ctx.arc(0.17 * u, -0.1 * u, 0.12 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#1a1030"; ctx.beginPath(); ctx.arc(-0.12 * u, -0.05 * u, 0.055 * u, 0, Math.PI * 2); ctx.arc(0.19 * u, -0.08 * u, 0.055 * u, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ff8fb8"; ctx.lineWidth = 0.06 * u; ctx.beginPath(); ctx.arc(0.02 * u, 0.06 * u, 0.17 * u, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.strokeStyle = "#2b1a4a"; ctx.lineWidth = 0.08 * u; var ax = -0.95 * u, ay = -0.35 * u + takt * 0.4 * u;                          // Arm mit Taktstock
    ctx.beginPath(); ctx.moveTo(-0.46 * u, 0.05 * u); ctx.lineTo(ax, ay); ctx.stroke();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.055 * u; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax - 0.35 * u, ay - 0.5 * u - takt * 0.15 * u); ctx.stroke();
    ctx.restore();
  }

  /* ---------- Trommel als Trampolin ---------- */
  function zeichneTrommel(ctx, K, t, basis, top, dt) {
    var s = K.s, Xa = sx(K, t.x0 - 0.1), Xb = sx(K, t.x1 + 0.1), Yb = sy(K, basis - 1.0), Xm = (Xa + Xb) / 2, x, i;
    var kante = function (oben) { for (x = t.x0; x <= t.x1 + 0.01; x += 0.25) { var Y = sy(K, top(x)) + oben; if (x === t.x0) ctx.moveTo(sx(K, x), Y); else ctx.lineTo(sx(K, x), Y); } };
    ctx.beginPath(); kante(0); ctx.lineTo(Xb, Yb); ctx.quadraticCurveTo(Xm, Yb + 0.35 * s, Xa, Yb); ctx.closePath();
    var g = ctx.createLinearGradient(Xa, 0, Xb, 0); g.addColorStop(0, "#d92f4a"); g.addColorStop(0.35, "#ff6277"); g.addColorStop(1, "#a51c38");
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip(); ctx.strokeStyle = "#ffe27a"; ctx.lineWidth = Math.max(1.5, 0.08 * s); ctx.beginPath();                    // Schnüre im Zickzack
    for (i = 0; i <= 8; i++) { var X = Xa + (Xb - Xa) * i / 8, Y = i % 2 ? Yb + 0.1 * s : sy(K, basis + 0.35); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }
    ctx.stroke(); ctx.restore();
    ctx.strokeStyle = "#ffcf4a"; ctx.lineWidth = Math.max(3, 0.22 * s); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(Xa, Yb); ctx.quadraticCurveTo(Xm, Yb + 0.35 * s, Xb, Yb); ctx.stroke();
    ctx.beginPath(); kante(0.12 * s); ctx.stroke();
    ctx.strokeStyle = "#fffaf0"; ctx.lineWidth = Math.max(3, 0.18 * s); ctx.beginPath(); kante(0); ctx.stroke();                     // Fell
    if (dt >= 0 && dt < 0.5) {                                       // Schallringe
      ctx.strokeStyle = "rgba(255,255,255," + (0.7 * (1 - dt / 0.5)) + ")"; ctx.lineWidth = 0.1 * s;
      for (i = 0; i < 2; i++) { ctx.beginPath(); ctx.ellipse(Xm, sy(K, basis + t.H + 0.3 + dt * 2 + i * 0.5), (2 + dt * 5) * s, (0.35 + dt) * s, 0, Math.PI, 0); ctx.stroke(); }
    }
  }

  FF.Musik = { zeichneBuehne: zeichneBuehne, zeichneStrassen: zeichneStrassen, zeichneLicht: zeichneLicht, zeichneTrommel: zeichneTrommel, TON_FARBE: TON_FARBE };
})();
