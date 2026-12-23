/* ===========================================================================
   Fiete Flitzer – Pharaonenland (aegypten.js), seit Version 75
   ---------------------------------------------------------------------------
   Nur Grafik; Jagd und Pyramiden rechnen gelaende.js (Elemente verfolgung,
   pyramide) und fahrt.js (jagdSchritt):
     • zeichnePyramiden   Steinblöcke und goldene Spitze der befahrbaren Pyramiden
     • zeichneTore        Tempeltor am Anfang und Rettungstor am Ende jeder Jagd
                          (lage "hinten" und "vorn": das Auto fährt mittendurch)
     • zeichneKugel       die rollende Steinkugel mit eingemeißeltem Gesicht
     • Silhouetten "pyramiden" und "tempel" für die Kulisse
   ===========================================================================*/
(function () {
  "use strict";
  var FF = window.FF = window.FF || {};
  var H = FF.Grafik.hilfe, sx = H.sx, sy = H.sy;

  function zufall01(i, s) { var v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); }

  /* ---------- Kulisse ---------- */
  var KU = FF.GrafikWelt.KULISSE;
  KU.pyramiden = { abst: 30, male: function (ctx, x, y, s, R) {
    // eine große, daneben eine kleine; die rechte Seite liegt im Schatten
    var alt = ctx.fillStyle;
    var eine = function (xm, b, h) {
      var xs = xm + b * 0.3;
      ctx.fillStyle = H.hell(alt, 0.2); ctx.beginPath(); ctx.moveTo(xm - b, y + 3); ctx.lineTo(xm, y - h); ctx.lineTo(xs, y + 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = H.dunkel(alt, 0.12); ctx.beginPath(); ctx.moveTo(xs, y + 3); ctx.lineTo(xm, y - h); ctx.lineTo(xm + b, y + 3); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(120,70,20,0.14)"; ctx.lineWidth = Math.max(1, s * 0.012);
      for (var i = 1; i < 6; i++) { var u = i / 6, yy = y - h * u; ctx.beginPath(); ctx.moveTo(xm - b * (1 - u), yy); ctx.lineTo(xm + b * 0.3 * (1 - u), yy); ctx.lineTo(xm + b * (1 - u), yy); ctx.stroke(); }
    };
    var h = s * (0.75 + 0.5 * R());
    if (R() < 0.7) eine(x + h * 1.05, h * 0.62, h * 0.52);
    eine(x, h * 0.95, h);
    ctx.fillStyle = alt;
  } };
  KU.tempel = { abst: 22, male: function (ctx, x, y, s, R) {
    var alt = ctx.fillStyle, i;
    if (R() < 0.35) {                                               // Obelisk
      var ho = s * (0.9 + 0.4 * R());
      ctx.beginPath(); ctx.moveTo(x - s * 0.09, y + 3); ctx.lineTo(x - s * 0.055, y - ho); ctx.lineTo(x, y - ho - s * 0.12); ctx.lineTo(x + s * 0.055, y - ho); ctx.lineTo(x + s * 0.09, y + 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,225,140,0.7)"; ctx.beginPath(); ctx.moveTo(x - s * 0.055, y - ho); ctx.lineTo(x, y - ho - s * 0.12); ctx.lineTo(x + s * 0.055, y - ho); ctx.closePath(); ctx.fill();
      ctx.fillStyle = alt; return;
    }
    var n = 4 + Math.floor(R() * 3), ab = s * 0.24, h = s * (0.5 + 0.15 * R());
    for (i = 0; i < n; i++) {                                         // Säulenreihe mit Dach, manche Säule ist abgebrochen
      var xx = x + (i - (n - 1) / 2) * ab, kurz = R() < 0.18 ? 0.55 : 1;
      ctx.fillRect(xx - s * 0.045, y - h * kurz, s * 0.09, h * kurz + 3);
      if (kurz === 1) { ctx.beginPath(); ctx.moveTo(xx - s * 0.045, y - h * 0.86); ctx.lineTo(xx - s * 0.095, y - h); ctx.lineTo(xx + s * 0.095, y - h); ctx.lineTo(xx + s * 0.045, y - h * 0.86); ctx.fill(); }
    }
    ctx.fillRect(x - (n - 1) / 2 * ab - s * 0.14, y - h - s * 0.09, (n - 1) * ab + s * 0.28, s * 0.1);
    ctx.fillStyle = "rgba(255,240,200,0.18)"; ctx.fillRect(x - (n - 1) / 2 * ab - s * 0.14, y - h - s * 0.09, (n - 1) * ab + s * 0.28, s * 0.02);
    ctx.fillStyle = alt;
  } };

  /* ---------- Befahrbare Pyramide ---------- */
  function zeichnePyramiden(ctx, K, gel, zeit, x0, x1) {
    for (var n = 0; n < gel.pyramiden.length; n++) {
      var P = gel.pyramiden[n];
      if (P.x1 < x0 || P.x0 > x1) continue;
      var y0 = gel.hoeheBei(P.x0 - 0.5), y1 = gel.hoeheBei(P.x1 + 0.5), x, s = K.s, xa = P.x0 - 0.5, xb = P.x1 + 0.5;
      ctx.save();
      ctx.beginPath(); ctx.moveTo(sx(K, xa), sy(K, y0));
      for (x = xa; x <= xb; x += 0.5) ctx.lineTo(sx(K, x), sy(K, gel.hoeheBei(x)));
      ctx.lineTo(sx(K, xb), sy(K, y1)); ctx.closePath();
      var g = ctx.createLinearGradient(sx(K, xa), 0, sx(K, xb), 0);
      g.addColorStop(0, "#f8dc9a"); g.addColorStop(0.52, "#efc678"); g.addColorStop(0.56, "#cf9a52"); g.addColorStop(1, "#b87f3e");
      ctx.fillStyle = g; ctx.fill(); ctx.clip();
      // Steinblöcke: Reihen von 1,1 m, versetzt gemauert
      var reihe = 1.1, xm = (P.xa + P.xb) / 2, yu = Math.min(y0, y1), nR = Math.ceil((P.H + 2 + Math.abs(y1 - y0)) / reihe);
      ctx.strokeStyle = "rgba(120,75,30,0.38)"; ctx.lineWidth = Math.max(1, 0.05 * s); ctx.beginPath();
      for (var r = 0; r <= nR; r++) {
        var yr = yu + r * reihe, vers = r % 2 ? 1.1 : 0;
        ctx.moveTo(sx(K, Math.max(xa, x0 - 1)), sy(K, yr)); ctx.lineTo(sx(K, Math.min(xb, x1 + 1)), sy(K, yr));
        for (x = xm + vers + Math.ceil((Math.max(xa, x0) - xm) / 2.2) * 2.2; x < Math.min(xb, x1 + 1); x += 2.2) { ctx.moveTo(sx(K, x), sy(K, yr)); ctx.lineTo(sx(K, x), sy(K, yr + reihe)); }
      }
      ctx.stroke();
      ctx.fillStyle = "rgba(255,245,205,0.22)";                      // einzelne hellere Steine
      for (r = 0; r < nR; r++) for (x = xm + (r % 2 ? 1.1 : 0) - 22; x < xm + 22; x += 2.2) if (zufall01(Math.round(x * 5) + r * 31, 5) < 0.22) ctx.fillRect(sx(K, x), sy(K, yu + (r + 1) * reihe), 2.2 * s, reihe * s);
      // Eingang mit Hieroglyphen
      var Xe = sx(K, xm), Ye = sy(K, yu);
      ctx.fillStyle = "#5c3616"; ctx.beginPath(); ctx.moveTo(Xe - 1.1 * s, Ye + s); ctx.lineTo(Xe - 0.8 * s, Ye - 2.1 * s); ctx.lineTo(Xe + 0.8 * s, Ye - 2.1 * s); ctx.lineTo(Xe + 1.1 * s, Ye + s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#d9a452"; ctx.fillRect(Xe - 1.4 * s, Ye - 2.75 * s, 2.8 * s, 0.65 * s);
      auge(ctx, Xe, Ye - 2.43 * s, 0.34 * s, "#2f6f8f");
      // goldene Spitze
      var yg = gel.hoeheBei(xm) - 1.9;
      ctx.fillStyle = "#ffcf33"; ctx.fillRect(sx(K, P.xa - 6), sy(K, yg + 4), (P.xb - P.xa + 12) * s, 4 * s);
      ctx.fillStyle = "rgba(180,110,10,0.35)"; ctx.fillRect(sx(K, xm + 0.5), sy(K, yg + 4), 12 * s, 4 * s);
      ctx.fillStyle = "rgba(255,255,255," + (0.35 + 0.3 * Math.sin(zeit * 3)) + ")"; ctx.beginPath(); ctx.moveTo(sx(K, xm - 3.6), sy(K, yg)); ctx.lineTo(sx(K, xm - 2.9), sy(K, yg)); ctx.lineTo(sx(K, xm - 0.6), sy(K, yg + 4)); ctx.lineTo(sx(K, xm - 1.3), sy(K, yg + 4)); ctx.fill();
      ctx.restore();
      ctx.beginPath(); for (x = xa; x <= xb; x += 0.5) { if (x === xa) ctx.moveTo(sx(K, x), sy(K, gel.hoeheBei(x)) + 0.05 * s); else ctx.lineTo(sx(K, x), sy(K, gel.hoeheBei(x)) + 0.05 * s); }
      ctx.strokeStyle = "#fff0c4"; ctx.lineWidth = Math.max(2, 0.12 * s); ctx.lineJoin = "round"; ctx.stroke();
    }
  }
  /* Horusauge, breit r */
  function auge(ctx, x, y, r, farbe) {
    ctx.strokeStyle = farbe; ctx.lineWidth = r * 0.28; ctx.lineCap = "round";
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = farbe; ctx.beginPath(); ctx.arc(x, y, r * 0.36, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - r * 1.3, y - r * 0.7); ctx.quadraticCurveTo(x, y - r * 1.45, x + r * 1.35, y - r * 0.6); ctx.stroke();
  }

  /* ---------- Tore ---------- */
  function saeule(ctx, X, Y, s, h, b, farbe, streifen) {
    var g = ctx.createLinearGradient(X - b * s / 2, 0, X + b * s / 2, 0); g.addColorStop(0, H.hell(farbe, 0.3)); g.addColorStop(0.5, farbe); g.addColorStop(1, H.dunkel(farbe, 0.28));
    ctx.fillStyle = g; ctx.fillRect(X - b * s / 2, Y - h * s, b * s, (h + 0.3) * s);
    ctx.fillRect(X - b * 0.7 * s, Y - 0.35 * s, b * 1.4 * s, 0.65 * s);
    ctx.beginPath(); ctx.moveTo(X - b * 0.5 * s, Y - (h - 0.75) * s); ctx.quadraticCurveTo(X - b * 0.55 * s, Y - (h - 0.2) * s, X - b * 0.9 * s, Y - h * s); ctx.lineTo(X + b * 0.9 * s, Y - h * s); ctx.quadraticCurveTo(X + b * 0.55 * s, Y - (h - 0.2) * s, X + b * 0.5 * s, Y - (h - 0.75) * s); ctx.fill();
    for (var i = 0; i < 3; i++) { ctx.fillStyle = streifen[i % streifen.length]; ctx.fillRect(X - b * s / 2, Y - (h - 1.0 - i * 0.28) * s, b * s, 0.17 * s); }
  }
  function zeichneTore(ctx, K, gel, lage, zeit, x0, x1, jagd) {
    for (var n = 0; n < gel.jagden.length; n++) for (var k = 0; k < 2; k++) {
      var J = gel.jagden[n], xt = k ? J.x1 : J.x0;
      if (xt < x0 - 6 || xt > x1 + 6) continue;
      var y = gel.hoeheBei(xt), s = K.s, h = 5.4, rettung = k === 1, F = rettung ? "#59b98a" : "#d9964a", St = rettung ? ["#ffd23f", "#ffffff"] : ["#c0392b", "#2f6f8f"];
      var X = sx(K, xt), Y = sy(K, y), v = lage === "vorn" ? -1 : 1;
      saeule(ctx, X + v * 0.95 * s, Y + (v < 0 ? 0.35 : -0.1) * s, s, h, v < 0 ? 0.95 : 0.8, v < 0 ? F : H.dunkel(F, 0.18), St);
      if (v > 0) continue;
      // Querbalken mit Zeichen: vorn Achtung-Kugel, am Ende Schatztruhe/Auge mit Flügeln
      var Yb = Y - (h - 0.25) * s;
      ctx.fillStyle = H.dunkel(F, 0.12); ctx.fillRect(X - 1.9 * s, Yb - 1.35 * s, 3.8 * s, 1.35 * s);
      ctx.fillStyle = H.hell(F, 0.25); ctx.beginPath(); ctx.moveTo(X - 1.9 * s, Yb - 1.35 * s); ctx.quadraticCurveTo(X - 2.0 * s, Yb - 1.6 * s, X - 2.4 * s, Yb - 1.75 * s); ctx.lineTo(X + 2.4 * s, Yb - 1.75 * s); ctx.quadraticCurveTo(X + 2.0 * s, Yb - 1.6 * s, X + 1.9 * s, Yb - 1.35 * s); ctx.closePath(); ctx.fill();
      if (rettung) {
        var puls = 1 + 0.06 * Math.sin(zeit * 5);
        ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.moveTo(X - 1.6 * s, Yb - 0.95 * s); ctx.quadraticCurveTo(X - 0.8 * s, Yb - 1.05 * s, X, Yb - 0.45 * s); ctx.quadraticCurveTo(X + 0.8 * s, Yb - 1.05 * s, X + 1.6 * s, Yb - 0.95 * s); ctx.quadraticCurveTo(X + 1.0 * s, Yb - 0.2 * s, X, Yb - 0.25 * s); ctx.quadraticCurveTo(X - 1.0 * s, Yb - 0.2 * s, X - 1.6 * s, Yb - 0.95 * s); ctx.fill();
        ctx.fillStyle = "#e8443a"; ctx.beginPath(); ctx.arc(X, Yb - 0.68 * s, 0.33 * s * puls, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = "#8d7a63"; ctx.beginPath(); ctx.arc(X - 0.55 * s, Yb - 0.62 * s, 0.42 * s, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff3c8"; for (var q = 0; q < 3; q++) { ctx.beginPath(); ctx.moveTo(X + (0.15 + q * 0.42) * s, Yb - 0.95 * s); ctx.lineTo(X + (0.42 + q * 0.42) * s, Yb - 0.62 * s); ctx.lineTo(X + (0.15 + q * 0.42) * s, Yb - 0.3 * s); ctx.closePath(); ctx.fill(); }
      }
    }
  }

  /* ---------- Steinkugel ---------- */
  function zeichneKugel(ctx, K, J, gel, zeit) {
    var X = sx(K, J.x), Y = sy(K, J.y), r = J.r * K.s, i;
    if (X + r * 2 < 0) {                                            // hinter dem linken Bildrand: Warnpfeil
      if (!J.gelandet || J.frei) return;
      var Yp = Math.max(60, Math.min(K.h - 90, Y)), pu = 1 + 0.12 * Math.sin(zeit * 9), q = Math.max(16, K.h * 0.05) * pu;
      ctx.fillStyle = "rgba(232,68,58,0.92)"; ctx.beginPath(); ctx.moveTo(6, Yp); ctx.lineTo(6 + q, Yp - q * 0.75); ctx.lineTo(6 + q, Yp + q * 0.75); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#8d7a63"; ctx.beginPath(); ctx.arc(6 + q * 1.75, Yp, q * 0.62, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5; ctx.stroke();
      return;
    }
    var Yb = sy(K, gel.hoeheBei(J.x));
    ctx.fillStyle = "rgba(70,35,10,0.28)"; ctx.beginPath(); ctx.ellipse(X, Yb, r * 0.95, r * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    if (J.gelandet && J.v > 1) {                                     // Staubfahne
      for (i = 0; i < 6; i++) { var u = (zeit * 1.6 + i / 6) % 1; ctx.globalAlpha = 0.4 * (1 - u); ctx.fillStyle = "#f3d9a4"; ctx.beginPath(); ctx.arc(X - r * (0.7 + u * 1.5), Yb - r * (0.15 + 0.4 * u * zufall01(i, 3)), r * (0.18 + 0.3 * u), 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    ctx.save(); ctx.translate(X, Y);
    var g = ctx.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r); g.addColorStop(0, "#d8c4a2"); g.addColorStop(0.55, "#a89070"); g.addColorStop(1, "#6f5a41");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(60,40,22,0.75)"; ctx.lineWidth = Math.max(1.5, r * 0.045); ctx.stroke();
    ctx.rotate(-J.w);                                                // w < 0 heißt vorwärts rollen, im Bild rechtsherum
    ctx.beginPath(); ctx.arc(0, 0, r * 0.97, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = "rgba(70,48,28,0.6)"; ctx.lineWidth = r * 0.04; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-r, -r * 0.5); ctx.lineTo(-r * 0.6, -r * 0.62); ctx.lineTo(-r * 0.45, -r * 0.95); ctx.moveTo(r * 0.55, r * 0.95); ctx.lineTo(r * 0.62, r * 0.6); ctx.lineTo(r * 0.95, r * 0.45); ctx.moveTo(-r * 0.9, r * 0.35); ctx.lineTo(-r * 0.68, r * 0.5); ctx.stroke();
    // eingemeißeltes, grimmig-lustiges Gesicht
    ctx.fillStyle = "#4d3824";
    ctx.beginPath(); ctx.ellipse(-r * 0.32, -r * 0.12, r * 0.17, r * 0.2, 0, 0, Math.PI * 2); ctx.ellipse(r * 0.32, -r * 0.12, r * 0.17, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffe27a"; ctx.beginPath(); ctx.arc(-r * 0.27, -r * 0.08, r * 0.075, 0, Math.PI * 2); ctx.arc(r * 0.37, -r * 0.08, r * 0.075, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#4d3824"; ctx.lineWidth = r * 0.1; ctx.beginPath(); ctx.moveTo(-r * 0.58, -r * 0.46); ctx.lineTo(-r * 0.14, -r * 0.32); ctx.moveTo(r * 0.58, -r * 0.46); ctx.lineTo(r * 0.14, -r * 0.32); ctx.stroke();
    ctx.fillStyle = "#4d3824"; ctx.beginPath(); ctx.moveTo(-r * 0.46, r * 0.28); ctx.quadraticCurveTo(0, r * 0.42, r * 0.46, r * 0.28); ctx.quadraticCurveTo(r * 0.3, r * 0.68, 0, r * 0.68); ctx.quadraticCurveTo(-r * 0.3, r * 0.68, -r * 0.46, r * 0.28); ctx.fill();
    ctx.fillStyle = "#e9dabb"; for (i = -1; i <= 1; i++) ctx.fillRect(i * r * 0.2 - r * 0.075, r * 0.34, r * 0.15, r * 0.13);
    ctx.restore();
  }

  FF.Aegypten = { zeichnePyramiden: zeichnePyramiden, zeichneTore: zeichneTore, zeichneKugel: zeichneKugel };
})();
