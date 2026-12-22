/* ===========================================================================
   Fiete Flitzer – Surf-Bucht (surf.js), seit Version 71
   ---------------------------------------------------------------------------
   Nur Grafik; die Wellen selbst rechnet gelaende.js (welleBei), das Wellenreiten
   fahrt.js (surfSchritt):
     • zeichneHorizont  offenes Meer hinter den Dünen: Glitzer, Segelboote, Inseln,
                        Leuchtturm (Parallaxe wie die Berge der anderen Welten)
     • zeichneMeer      die befahrbaren Wellen: "hinten" (hintere Welle, Wasser mit
                        Schaumkronen, vor dem Auto gemalt) und "vorn" (dünner,
                        durchsichtiger Streifen vor dem Auto, damit es im Wasser liegt)
     • zeichneBrett     das Surfbrett unter jedem Fahrzeug
   Die Wellen hängen von der Fahrtzeit t ab (Physik), das Glitzern von der Bildzeit z.
   ===========================================================================*/
(function () {
  "use strict";
  var FF = window.FF = window.FF || {};
  var H = FF.Grafik.hilfe, sx = H.sx, sy = H.sy, TINTE = H.TINTE;

  function zufall01(i, s) { var v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); }

  /* ---------- Hintergrund ---------- */
  function segelboot(ctx, x, y, s, farbe, wipp) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(wipp);
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.moveTo(0.04 * s, -0.16 * s); ctx.lineTo(0.04 * s, -s); ctx.quadraticCurveTo(0.42 * s, -0.5 * s, 0.4 * s, -0.16 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = farbe; ctx.beginPath(); ctx.moveTo(-0.02 * s, -0.16 * s); ctx.lineTo(-0.02 * s, -0.86 * s); ctx.lineTo(-0.32 * s, -0.16 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#8a4b2c"; ctx.beginPath(); ctx.moveTo(-0.42 * s, -0.12 * s); ctx.lineTo(0.5 * s, -0.12 * s); ctx.lineTo(0.34 * s, 0.05 * s); ctx.lineTo(-0.3 * s, 0.05 * s); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function insel(ctx, x, y, s, k) {
    ctx.fillStyle = "#f2dca4"; ctx.beginPath(); ctx.ellipse(x, y, s * 1.15, s * 0.14, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = "#6cc3a0"; ctx.beginPath(); ctx.moveTo(x - s * 0.95, y - s * 0.06);
    ctx.quadraticCurveTo(x - s * 0.5, y - s * (0.45 + 0.25 * zufall01(k, 3)), x - s * 0.1, y - s * 0.3);
    ctx.quadraticCurveTo(x + s * 0.35, y - s * (0.7 + 0.3 * zufall01(k, 4)), x + s * 0.95, y - s * 0.06); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.beginPath(); ctx.moveTo(x + s * 0.1, y - s * 0.38); ctx.quadraticCurveTo(x + s * 0.35, y - s * 0.62, x + s * 0.6, y - s * 0.32); ctx.quadraticCurveTo(x + s * 0.35, y - s * 0.4, x + s * 0.1, y - s * 0.38); ctx.fill();
  }
  function leuchtturm(ctx, x, y, s, zeit) {
    ctx.fillStyle = "#7d8b8f"; ctx.beginPath(); ctx.moveTo(x - s * 0.75, y + 2); ctx.quadraticCurveTo(x - s * 0.5, y - s * 0.3, x - s * 0.1, y - s * 0.24); ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.3, x + s * 0.7, y + 2); ctx.closePath(); ctx.fill();
    var y0 = y - s * 0.22, h = s * 1.15, bu = s * 0.17, bo = s * 0.11;
    for (var i = 0; i < 5; i++) {                                     // rot-weiß geringelt, nach oben schmaler
      var a = i / 5, b = (i + 1) / 5, wa = bu + (bo - bu) * a, wb = bu + (bo - bu) * b;
      ctx.fillStyle = i % 2 ? "#ffffff" : "#e4473f";
      ctx.beginPath(); ctx.moveTo(x - wa, y0 - h * a); ctx.lineTo(x + wa, y0 - h * a); ctx.lineTo(x + wb, y0 - h * b); ctx.lineTo(x - wb, y0 - h * b); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "rgba(0,0,0,0.1)"; ctx.fillRect(x + bo * 0.35, y0 - h, bo * 0.65, h);
    ctx.fillStyle = "#33435e"; ctx.fillRect(x - bo * 1.35, y0 - h - s * 0.03, bo * 2.7, s * 0.05);
    ctx.fillStyle = "#fff2a8"; ctx.fillRect(x - bo * 0.75, y0 - h - s * 0.17, bo * 1.5, s * 0.14);
    ctx.fillStyle = "#e4473f"; ctx.beginPath(); ctx.moveTo(x - bo, y0 - h - s * 0.17); ctx.lineTo(x, y0 - h - s * 0.33); ctx.lineTo(x + bo, y0 - h - s * 0.17); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.25 + 0.2 * Math.sin(zeit * 2); ctx.fillStyle = "#fff6c0"; ctx.beginPath(); ctx.arc(x, y0 - h - s * 0.1, s * 0.22, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  }

  function zeichneHorizont(ctx, K, gel, welt, zeit) {
    var zoom = K.zoom || 1, S0 = K.s / zoom, GR = K.h * 0.2;
    var relief = K.y - FF.GrafikWelt.bezugsHoehe(gel, K.x), yh = K.h * 0.47 + GR * Math.tanh(relief * S0 * 0.06 / GR);
    var M = welt.farben.meer, i, x;
    var schiebe = function (par, abst, male) {                         // alle Dinge einer Ebene: par = Parallaxe, abst = Abstand in Metern
      var S = S0, ax = K.b * (K.ankerX === undefined ? 0.5 : K.ankerX), u = K.x * par, von = Math.floor((u - (ax + 260) / S) / abst), bis = Math.ceil((u + (K.b - ax + 260) / S) / abst);
      for (var k = von; k <= bis; k++) male(ax + ((k + 0.6 * zufall01(k, abst)) * abst - u) * S, k);
    };
    schiebe(0.03, 13, function (X, k) { if (zufall01(k, 9) < 0.75) insel(ctx, X, yh + 1, K.h * (0.11 + 0.07 * zufall01(k, 2)), k); });
    var g = ctx.createLinearGradient(0, yh, 0, K.h);
    g.addColorStop(0, H.hell(M[0], 0.35)); g.addColorStop(0.18, M[0]); g.addColorStop(0.75, M[1]); g.addColorStop(1, M[1]);
    ctx.fillStyle = g; ctx.fillRect(0, yh, K.b, K.h - yh);
    ctx.fillStyle = "rgba(255,255,255,0.65)"; ctx.fillRect(0, yh, K.b, 1.5);
    // Glitzer: kurze Striche, vorn größer; wandern langsam mit
    ctx.strokeStyle = "#ffffff"; ctx.lineCap = "round";
    for (i = 0; i < 46; i++) {
      var t = zufall01(i, 21), y = yh + 5 + t * t * K.h * 0.3, par = 0.03 + 0.2 * t, b = K.b + 80;
      x = ((zufall01(i, 22) * b - K.x * par * S0 + zeit * 4 * (0.5 + t)) % b + b) % b - 40;
      ctx.globalAlpha = 0.15 + 0.4 * Math.abs(Math.sin(zeit * 1.3 + i * 2.1)); ctx.lineWidth = 1 + 1.6 * t;
      var l = 5 + 20 * t; ctx.beginPath(); ctx.moveTo(x - l, y); ctx.quadraticCurveTo(x, y - 1 - 2 * t, x + l, y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    schiebe(0.07, 9, function (X, k) {
      if (zufall01(k, 5) < 0.55) segelboot(ctx, X + zeit * 1.5 * (k % 2 ? 1 : -1) % 40, yh + K.h * (0.035 + 0.03 * zufall01(k, 6)), K.h * (0.07 + 0.04 * zufall01(k, 7)), ["#ff6b4a", "#ffd23f", "#4a7dff", "#ff7fb5"][((k % 4) + 4) % 4], 0.06 * Math.sin(zeit * 1.4 + k));
    });
    schiebe(0.13, 34, function (X) { leuchtturm(ctx, X, yh + K.h * 0.115, K.h * 0.17, zeit); });
    // Möwen
    ctx.strokeStyle = "rgba(60,80,110,0.7)"; ctx.lineWidth = Math.max(1.2, K.h * 0.004);
    for (i = 0; i < 4; i++) {
      var bm = K.b + 200, xm = ((zufall01(i, 41) * bm - K.x * 0.1 * S0 + zeit * (14 + 6 * i)) % bm + bm) % bm - 100, ym = K.h * (0.16 + 0.2 * zufall01(i, 42)) + Math.sin(zeit * 0.8 + i) * 8, sp = K.h * 0.022, fl = Math.sin(zeit * 5 + i * 2) * 0.5;
      ctx.beginPath(); ctx.moveTo(xm - sp, ym - sp * fl); ctx.quadraticCurveTo(xm - sp * 0.4, ym - sp * 0.6, xm, ym); ctx.quadraticCurveTo(xm + sp * 0.4, ym - sp * 0.6, xm + sp, ym - sp * fl); ctx.stroke();
    }
    // flache Dünen vor dem Meer
    ctx.beginPath(); ctx.moveTo(-5, K.h + 5);
    var par2 = 0.3, yb = K.h * 0.72 + GR * Math.tanh(relief * S0 * 0.2 / GR);
    for (x = -5; x <= K.b + 20; x += 14) { var u2 = K.x * par2 + x / S0; ctx.lineTo(x, yb - K.h * 0.055 * FF.rauschen(u2 / 9, 71) - K.h * 0.02 * FF.rauschen(u2 / 3, 72)); }
    ctx.lineTo(K.b + 20, K.h + 5); ctx.closePath(); ctx.fillStyle = "#e9cf94"; ctx.fill();
  }

  /* ---------- Das befahrbare Meer ---------- */
  /* Wasserlinie einer Lage: dy höher [m], dx versetzt [m]; feines Kräuseln nur im Bild */
  function linie(gel, Z, x, t, z, dx, dy) {
    var k = Math.max(0, Math.min(Z.ruhe.length - 1, Math.round((x - gel.x0) / gel.dx) - Z.i0)), m = gel.meerBei(x);
    return Z.ruhe[k] + gel.welleBei(x + dx, t) * (dx ? m : 1) + dy * m + 0.035 * m * Math.sin(x * 2.1 + z * 2.6);
  }
  function flaeche(ctx, K, gel, Z, xa, xb, st, t, z, dx, dy) {
    ctx.beginPath(); ctx.moveTo(sx(K, xa), sy(K, linie(gel, Z, xa, t, z, dx, dy)));
    for (var x = xa + st; x < xb; x += st) ctx.lineTo(sx(K, x), sy(K, linie(gel, Z, x, t, z, dx, dy)));
    ctx.lineTo(sx(K, xb), sy(K, linie(gel, Z, xb, t, z, dx, dy)));
  }
  function zeichneMeer(ctx, K, gel, welt, lage, t, z, x0, x1, surft) {
    var B = welt.brandung, M = welt.farben.meer;
    for (var n = 0; n < gel.brandung.length; n++) {
      var Z = gel.brandung[n];
      if (Z.i0 < 0 || Z.x1 < x0 || Z.x0 > x1) continue;
      var xa = Math.max(Z.x0, x0), xb = Math.min(Z.x1, x1), st = Math.max(0.4, 7 / K.s), x, i, yR = Z.ruhe[Z.ruhe.length >> 1];
      if (lage === "vorn") {
        // durchsichtiger Streifen vor dem Auto: Brett und Reifen liegen im Wasser
        flaeche(ctx, K, gel, Z, xa, xb, st, t, z, 0, -0.26);
        for (x = xb; x > xa; x -= st) ctx.lineTo(sx(K, x), sy(K, linie(gel, Z, x, t, z, 0, -0.26) - 0.9 * gel.meerBei(x)));
        ctx.closePath();
        ctx.globalAlpha = 0.34; ctx.fillStyle = M[1]; ctx.fill(); ctx.globalAlpha = 1;
        continue;
      }
      // hintere Welle: heller, etwas höher und versetzt
      flaeche(ctx, K, gel, Z, xa, xb, st, t * 0.92, z, 7, 0.45);
      for (x = xb; x > xa; x -= st) ctx.lineTo(sx(K, x), sy(K, linie(gel, Z, x, t, z, 0, -0.4)));
      ctx.closePath(); ctx.globalAlpha = 0.55; ctx.fillStyle = H.hell(M[0], 0.3); ctx.fill(); ctx.globalAlpha = 1;
      // Wasser bis zum Meeresboden
      flaeche(ctx, K, gel, Z, xa, xb, st, t, z, 0, 0);
      for (x = xb; x > xa; x -= st) ctx.lineTo(sx(K, x), sy(K, gel.hoeheBildBei(x) - 0.02));
      ctx.lineTo(sx(K, xa), sy(K, gel.hoeheBildBei(xa) - 0.02)); ctx.closePath();
      var gr = ctx.createLinearGradient(0, sy(K, yR + B.hoehe), 0, sy(K, yR - B.tiefe));
      gr.addColorStop(0, H.hell(M[0], 0.25)); gr.addColorStop(0.35, M[0]); gr.addColorStop(0.75, M[1]); gr.addColorStop(1, M[2]);
      ctx.globalAlpha = 0.86; ctx.fillStyle = gr; ctx.fill(); ctx.globalAlpha = 1;
      // Lichtlinien, die der Welle in der Tiefe folgen
      ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#ffffff";
      for (i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.2 - 0.05 * i; ctx.lineWidth = Math.max(1, 0.06 * K.s);
        ctx.setLineDash([(1.6 + i) * K.s, (2.4 + 1.3 * i) * K.s]); ctx.lineDashOffset = (xa - x0 + K.x - t * B.tempo * (0.9 - 0.15 * i)) * K.s;
        ctx.beginPath();
        for (x = xa + 5; x < xb - 5; x += st * 1.5) { var yl = linie(gel, Z, x, t, z, 0, 0), yb = gel.hoeheBildBei(x); var y = yl + (yb - yl) * (0.2 + 0.2 * i); if (x === xa + 5) ctx.moveTo(sx(K, x), sy(K, y)); else ctx.lineTo(sx(K, x), sy(K, y)); }
        ctx.stroke();
      }
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      // helle Oberkante
      flaeche(ctx, K, gel, Z, xa, xb, st, t, z, 0, -0.03);
      ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = Math.max(1.5, 0.09 * K.s); ctx.stroke();
      // goldene Linie vorne an jeder Welle: Hier surft man (Version 72); beim Surfen leuchtet sie grün
      ctx.lineCap = "round"; ctx.strokeStyle = surft ? "#7dffb0" : "#ffd84a";
      for (var kg = Math.floor((xa - B.tempo * t) / B.laenge) - 1; kg <= (xb - B.tempo * t) / B.laenge + 1; kg++) {
        var ga = Math.max(xa, B.tempo * t + (kg + 0.57) * B.laenge), ge = Math.min(xb, B.tempo * t + (kg + 0.86) * B.laenge);
        if (ge - ga < 1 || gel.meerBei((ga + ge) / 2) < 0.6) continue;
        for (i = 0; i < 2; i++) {
          ctx.globalAlpha = i ? 0.95 : 0.3 + 0.12 * Math.sin(z * 5); ctx.lineWidth = Math.max(2, (i ? 0.13 : 0.5) * K.s);
          flaeche(ctx, K, gel, Z, ga, ge, st, t, z, 0, 0); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      // Schaumkronen: Kamm bei u = 0,5; Bläschen laufen vorn (rechts) herunter
      var k0 = Math.floor((xa - B.tempo * t) / B.laenge) - 1, k1 = Math.ceil((xb - B.tempo * t) / B.laenge) + 1;
      for (var k = k0; k <= k1; k++) {
        var xk = B.tempo * t + (k + 0.5) * B.laenge;
        for (i = 0; i < 15; i++) {
          var u = (zufall01(i, k + 7) + z * (0.35 + 0.25 * zufall01(i, 3))) % 1, xs = xk - 2.6 + 6.4 * (i / 14) + 0.5 * u, m = gel.meerBei(xs);
          if (m < 0.25 || xs < xa || xs > xb) continue;
          var r = (0.34 - 0.2 * Math.abs(i / 14 - 0.35)) * m * (0.75 + 0.4 * Math.sin(z * 3 + i)) * K.s;
          ctx.globalAlpha = 0.92 * m; ctx.fillStyle = i % 3 ? "#ffffff" : "#dff6ff";
          ctx.beginPath(); ctx.arc(sx(K, xs), sy(K, linie(gel, Z, xs, t, z, 0, 0.02)), Math.max(1, r), 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      // Saum am Strand: Wasser schwappt vor und zurück
      [[Z.x0, 1], [Z.x1, -1]].forEach(function (E) {
        if (E[0] < x0 - 3 || E[0] > x1 + 3) return;
        var w = 1.2 + 1.0 * Math.sin(z * 1.1 + E[0]);
        ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = Math.max(2, 0.14 * K.s); ctx.beginPath();
        for (i = 0; i <= 8; i++) { var xq = E[0] - E[1] * w + E[1] * i * 0.6; ctx.lineTo(sx(K, xq), sy(K, gel.hoeheBei(xq) + 0.02 + 0.03 * Math.sin(i * 2 + z * 3))); }
        ctx.stroke();
      });
    }
  }

  /* ---------- Surfbrett ---------- */
  var BRETT = [["#ff6b4a", "#ffe27a"], ["#2fb7d9", "#ffffff"], ["#8b5cf6", "#ffd23f"], ["#3cc35a", "#fff3c0"]];
  function einBrett(ctx, K, x0, x1, y0, y1, ein, farben) {
    var L = Math.hypot(x1 - x0, y1 - y0) / 2 + 0.95, w = Math.atan2(y1 - y0, x1 - x0);
    ctx.save(); ctx.translate(sx(K, (x0 + x1) / 2), sy(K, (y0 + y1) / 2)); ctx.rotate(-w); ctx.scale(K.s * (0.4 + 0.6 * ein), -K.s); ctx.globalAlpha = Math.min(1, ein * 1.6);
    ctx.fillStyle = "#33435e"; ctx.beginPath(); ctx.moveTo(-L * 0.8, -0.14); ctx.lineTo(-L * 0.92, -0.5); ctx.lineTo(-L * 0.6, -0.14); ctx.closePath(); ctx.fill();   // Finne
    var form = function () { ctx.beginPath(); ctx.moveTo(-L, 0.05); ctx.quadraticCurveTo(-L * 0.4, 0, L * 0.55, 0.01); ctx.quadraticCurveTo(L * 0.92, 0.05, L * 1.14, 0.36); ctx.quadraticCurveTo(L * 0.9, -0.2, L * 0.45, -0.25); ctx.lineTo(-L * 0.9, -0.22); ctx.quadraticCurveTo(-L * 1.05, -0.1, -L, 0.05); ctx.closePath(); };
    form(); ctx.fillStyle = farben[0]; ctx.fill(); ctx.strokeStyle = TINTE; ctx.lineWidth = 0.055; ctx.lineJoin = "round"; ctx.stroke();
    ctx.save(); form(); ctx.clip(); ctx.fillStyle = farben[1]; ctx.fillRect(-L * 1.1, -0.17, L * 2.3, 0.07);
    [[-0.5, 0.1], [-0.34, 0.05], [0.62, 0.1]].forEach(function (p) { ctx.fillRect(L * p[0], -0.3, L * p[1], 0.6); });
    ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(-L, -0.03, L * 1.5, 0.035);
    ctx.restore(); ctx.restore();
  }
  /* unter allen Rädern einer Karosserie, blendet am Strand ein und aus (nur vom Ort abhängig, darum auch beim Geist richtig) */
  function zeichneBrett(ctx, K, fz, gel, nr) {
    [fz].concat(fz.anhaenger || []).forEach(function (T, i) {
      var RR = T.raeder; if (!RR || !RR.length) return;
      var C = T.chassis, ein = Math.min(1, gel.meerBei(C.x) / 0.5);
      if (ein <= 0.02) return;
      var a = RR[0], b = RR[0];
      RR.forEach(function (R) { if (R.k.x < a.k.x) a = R; if (R.k.x > b.k.x) b = R; });
      var qx = Math.sin(C.a), qy = -Math.cos(C.a);                     // Fahrzeug-„unten“
      einBrett(ctx, K, a.k.x + qx * (a.r + 0.02), b.k.x + qx * (b.r + 0.02), a.k.y + qy * (a.r + 0.02), b.k.y + qy * (b.r + 0.02), ein, BRETT[((nr || 0) + i) % BRETT.length]);
    });
  }

  FF.Surf = { zeichneHorizont: zeichneHorizont, zeichneMeer: zeichneMeer, zeichneBrett: zeichneBrett };
})();
