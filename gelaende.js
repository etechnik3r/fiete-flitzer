/* ===========================================================================
   Fiete Flitzer – gelaende.js
   ---------------------------------------------------------------------------
   Erzeugt die Strecke: ein Höhenprofil y(x) aus Rauschen + Bau-Elementen
   und verteilt darauf Münzen, Benzinkanister, Deko und Meter-Schilder.

   Bau-Elemente – jedes verlangt etwas anderes vom Fahrer:
     schanze  kleine Rampe mit Kante              → kurzer Sprung
     buckel   kleine Hubbel                        → Federung
     steil    Steilhang mit Plateau                → Schwung holen
     tal      Mulde                                → runter und wieder rauf
     berg     großer, steiler Berg mit Kuppe       → Gas dosieren (sonst Überschlag
                                                     nach hinten), oben abheben, bergab bremsen
     sprung   große Rampe, Abbruchkante, Landehang → in der Luft mit Gas/Bremse
                                                     die Nase passend zum Hang stellen
     wellen   große Wellen                         → bei Tempo hüpft das Auto, Nase halten
     klippe   Plateau mit Abbruch                  → Fall: Nase hochhalten (Gas)
     rampe    kurze Steilrampe (bis 50°)           → mit Vollgas Wheelie und Überschlag nach
                                                     hinten: Gas wegnehmen oder kurz bremsen
     kuppe    scharfe Kuppe vor steilem Abhang     → bei Tempo dreht das Auto im Flug nach vorn
                                                     (ω ≈ v/R): vorher bremsen, in der Luft Gas
     becken   Chemiewelt: tiefer Glasbehälter mit  → hineinplumpsen, -springen oder -rutschen,
              bunter Flüssigkeit                     unten wie unter Wasser weiterfahren, über
                                                     eine Rampe oder durch ein Glasrohr hinaus

   Ablauf pro Abtastpunkt (alle 0,5 m):
     1. Rohhöhe   = große Hügel + kleine Wellen + Trend + Bau-Elemente
     2. Slew-Rate-Begrenzer: Steigung höchstens maxAuf, Gefälle höchstens maxAb
        (garantiert, dass jeder Berg mit genug Kraft/Grip befahrbar bleibt)
     3. Zweifacher Tiefpass 1. Ordnung (wie ein RC-Glied) rundet Kanten ab
   Alles ist deterministisch (Seed) – dasselbe Level sieht immer gleich aus.

   Kein Browser nötig: wird auch von werkzeuge/testfahrt.js (Node) benutzt.
   =========================================================================== */

var FF = globalThis.FF = globalThis.FF || {};

(function () {
  "use strict";

  /* ---------- Zufall mit Seed (mulberry32) ---------- */
  function zufallsQuelle(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Ganzzahl-Hash → 0..1 (für das Werte-Rauschen) */
  function hash01(i, seed) {
    var h = (Math.imul(i, 374761393) + Math.imul(seed, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  /* Glattes 1D-Werte-Rauschen, Ergebnis -1..1 (quintische Interpolation) */
  function rauschen(x, seed) {
    var i = Math.floor(x), f = x - i;
    var a = hash01(i, seed) * 2 - 1, b = hash01(i + 1, seed) * 2 - 1;
    var u = f * f * f * (f * (f * 6 - 15) + 10);
    return a + (b - a) * u;
  }

  function glatt(a, b, x) {          // smoothstep
    var t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  var GRAD = Math.PI / 180;

  /* =========================================================================
     Gelaende
     optionen: { endlos, stufe (0..3), laenge, seed, strecke }
     strecke: selbst gemalte Strecke aus dem Editor { dx, h: [Höhen in m] } –
     dann kommt die Rohhöhe aus h statt aus Rauschen und Bau-Elementen. Der
     Steigungsbegrenzer und der Tiefpass machen daraus eine befahrbare Strecke,
     Münzen, Kanister und Deko werden wie sonst verteilt.
     ========================================================================= */
  /* ---------- Röhren (Röhrenwelt) ----------
     Die Fahrlinie ist der Boden der Röhre, relativ zur Einfahrt (x = 0, y = 0, Richtung
     nach rechts). Gebaut wird sie wie mit einer Schildkröte aus geraden Stücken und
     Bögen; z ist die Tiefe (+1 = Kurve nach links zum Betrachter hin, −1 = nach rechts,
     weiter weg) – nur für die Grafik, das Auto wird dort größer oder kleiner.
     Ablauf: Einfahrt, Bogen senkrecht nach oben, hoch, oben zur Seite, zwei Figuren
     (Looping nach oben, Sturz-Looping nach unten, Schlangenkurven – nie zwei gleiche,
     nichts überdeckt sich), weich zurück zum Boden. */
  var ROEHRE_DS = 0.25;              // Abtastabstand der Fahrlinie [m]
  var ROEHRE_RI = 1.85;              // Innenradius der Röhre [m] (wie grafik-welt.js ROEHRE_R)
  function baueRoehre(r, wild) {
    // Erst würfeln (immer gleich viele Zufallszahlen), dann bauen. Zwei Figuren aus
    // Looping (nach oben), Sturz-Looping (nach unten) und Schlange – nie zweimal
    // dieselbe, also nie zwei Loopings übereinander.
    var plan = { hoch: 1.5 + 2.5 * r() + 1.5 * wild, figuren: [], lr: [] };
    var figuren = ["looping", "schlange", "sturz"];
    var f1 = figuren[Math.floor(r() * 3)], f2 = figuren[Math.floor(r() * 3)];
    if (f2 === f1) f2 = figuren[(figuren.indexOf(f1) + 1 + Math.floor(r() * 2)) % 3];
    plan.figuren = [f1, f2];
    plan.lr = [r() < 0.5 ? 1 : -1, r() < 0.5 ? 1 : -1];
    // Abstände zwischen den Teilen so lange vergrößern, bis sich keine zwei Teile
    // der Röhre überdecken und nichts im Boden steckt
    // (der Sturz-Looping geht nach unten: dafür notfalls höher hinauf)
    var hoch0 = plan.hoch;
    for (var extra = 0; extra < 4; extra++) {
      plan.hoch = hoch0 + 2.5 * extra;
      for (var versuch = 0; versuch < 9; versuch++) {
        var P = roehrenPfad(plan, 1.5 + 1.5 * versuch);
        if (!roehreUeberlappt(P)) return P;
      }
    }
    plan.hoch = hoch0;
    plan.figuren = ["schlange"];                         // Notlösung: nur die Schlange
    return roehrenPfad(plan, 3);
  }

  /* Glasrohr aus einem tiefen Behälter (Chemiewelt): direkt vor der rechten Wand vom
     Behälterboden steil hinauf (72°, vor der Wand und dem Boden dahinter), oben waagrecht weiter. Steigt um "hoch" [m]; P.oben = x,
     an dem die Fahrlinie oben ankommt. Gleiches Format wie roehrenPfad. */
  function schlauchPfad(hoch) {
    var P = { x: [0], y: [0], z: [0], a: [0], s: [0], g: [0], loops: [], fuss: [] }, x = 0, y = 0, a = 0, s = 0;
    function punkt() { P.x.push(x); P.y.push(y); P.z.push(0); P.a.push(a); P.s.push(s); P.g.push(0); }
    function gerade(L) {
      var n = Math.max(1, Math.round(L / ROEHRE_DS));
      for (var i = 1; i <= n; i++) { x += Math.cos(a) * L / n; y += Math.sin(a) * L / n; s += L / n; punkt(); }
    }
    function bogen(R, dA) {
      var L = R * Math.abs(dA), n = Math.max(2, Math.round(L / ROEHRE_DS));
      for (var i = 1; i <= n; i++) {
        var a1 = a + dA / n, sm = (a + a1) / 2, c = 2 * R * Math.sin(Math.abs(dA) / n / 2);
        x += Math.cos(sm) * c; y += Math.sin(sm) * c; a = a1; s += L / n; punkt();
      }
    }
    var th = 72 * GRAD, R = 2.4, L = Math.max(0.5, (hoch - 2 * R * (1 - Math.cos(th))) / Math.sin(th));
    gerade(1); bogen(R, th); gerade(L); bogen(R, -th);
    a = 0; P.oben = x;
    gerade(4.5);
    return P;
  }

  /* ---------- Chemiewelt (Version 55): Kolben mit dünnen Glasrohren ----------
     Ein Glasgefäß steht auf dem Laborboden. Links führt ein dünnes Glasrohr vom Boden unten
     seitlich hinein (Einlass), rechts eins wieder hinaus (Auslass, genau gespiegelt). Man kann
     nicht drüberspringen: Wer an die Rohröffnung kommt, wird immer hineingezogen (fahrt.js
     zwangBis). Drinnen fährt man durch die Flüssigkeit wie unter Wasser (physik.js beckenBei),
     oben hält die Glaswand (glasDeckeBei) das Auto im Gefäß.
     Formen (B.form), alle symmetrisch um xc, Höhen v relativ zum Laborboden b, Glas g dick:
       rund     Stehkolben: Kugel mit flachem Boden, enger Hals
       dreieck  Erlenmeyerkolben: flacher Boden, schräge Wände, Hals
       flasche  Standflasche: senkrechte Wände, runde Schultern, Hals
     Kolben.boden(B, u) = innerer Boden, Kolben.decke(B, u) = Glas oben innen, Kolben.kontur(B, d)
     = Umriss (d = 0 außen, d = g innen) als Liste [u, v] – auch für grafik-welt.js. */
  var ROHR_DUENN = 0.55;             // dünne Rohre: Radius und Auto 0,55-mal so groß wie in der Röhrenwelt
  var Kolben = {
    boden: function (B, u) {
      if (B.form === "rund") { var Ri = B.Rk - B.g; return Math.max(B.g, B.vc - Math.sqrt(Math.max(0, Ri * Ri - u * u))); }
      return B.g;
    },
    decke: function (B, u) {
      var au = Math.abs(u), nb = B.nB - B.g;
      if (au < nb) return B.nTop;
      if (B.form === "rund") { var Ri = B.Rk - B.g; return B.vc + Math.sqrt(Math.max(0, Ri * Ri - u * u)); }
      if (B.form === "dreieck") { var wbi = B.wB - 1.15 * B.g; return B.g + (B.Hk - B.g) * Math.max(0, wbi - au) / (wbi - nb); }
      var wfi = B.wF - B.g, q = Math.min(1, (au - nb) / (wfi - nb));
      return B.hK + B.hS * Math.sqrt(Math.max(0, 1 - q * q));
    },
    kontur: function (B, d) {
      var P = [], k, n = B.nB - d;
      function eck(p0, p1, p2, N) {                    // Ecke p1 rund (quadratische Kurve), ohne p0/p2
        for (var i = 1; i < N; i++) { var t = i / N, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t; P.push([a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]]); }
      }
      function zu(p, q, t) { return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }
      P.push([-n, B.nTop]);
      if (B.form === "rund") {
        var R = B.Rk - d, w0 = Math.asin(Math.min(0.99, n / R));
        for (k = 0; k <= 64; k++) { var w = Math.PI / 2 + w0 + (2 * Math.PI - 2 * w0) * k / 64; P.push([R * Math.cos(w), Math.max(d, B.vc + R * Math.sin(w))]); }
      } else if (B.form === "dreieck") {
        var wb = B.wB - 1.15 * d, sL = [-n, B.Hk], uL = [-wb, d], uR = [wb, d], sR = [n, B.Hk];
        var sh = Math.min(0.12, 0.6 / B.Hk), ec = Math.min(0.12, 0.9 / Math.hypot(wb - n, B.Hk));
        P.push([-n, B.Hk + 0.5]); eck([-n, B.Hk + 0.5], sL, zu(sL, uL, sh), 6);
        P.push(zu(sL, uL, sh)); P.push(zu(sL, uL, 1 - ec)); eck(zu(sL, uL, 1 - ec), uL, zu(uL, uR, 0.06), 6);
        P.push(zu(uL, uR, 0.06)); P.push(zu(uL, uR, 0.94)); eck(zu(uL, uR, 0.94), uR, zu(uR, sR, ec), 6);
        P.push(zu(uR, sR, ec)); P.push(zu(uR, sR, 1 - sh)); eck(zu(uR, sR, 1 - sh), sR, [n, B.Hk + 0.5], 6); P.push([n, B.Hk + 0.5]);
      } else {
        var wf = B.wF - d, re = 0.8;
        for (k = 0; k <= 10; k++) { var t1 = Math.PI / 2 * k / 10; P.push([-n - (wf - n) * Math.sin(t1), B.hK + B.hS * Math.cos(t1)]); }
        P.push([-wf, d + re]); eck([-wf, d + re], [-wf, d], [-wf + re, d], 5); P.push([-wf + re, d]);
        P.push([wf - re, d]); eck([wf - re, d], [wf, d], [wf, d + re], 5); P.push([wf, d + re]);
        for (k = 0; k <= 10; k++) { var t2 = Math.PI / 2 * k / 10; P.push([n + (wf - n) * Math.cos(t2), B.hK + B.hS * Math.sin(t2)]); }
      }
      P.push([n, B.nTop]);
      return P;
    },
    // halbe Breite des Umrisses (d = 0 außen, d = g innen) in der Höhe v, −1 außerhalb
    halb: function (B, v, d) {
      var n = B.nB - d;
      if (v < d || v > B.nTop) return -1;
      if (B.form === "rund") { var R = B.Rk - d, q = R * R - (v - B.vc) * (v - B.vc); return q > n * n ? Math.sqrt(q) : n; }
      if (B.form === "dreieck") { var wb = B.wB - 1.15 * d; return v >= B.Hk ? n : wb - (v - d) * (wb - n) / (B.Hk - d); }
      var wf = B.wF - d;
      if (v <= B.hK) return wf;
      if (v >= B.hK + B.hS) return n;
      var t = (v - B.hK) / B.hS; return n + (wf - n) * Math.sqrt(1 - t * t);
    },
    // Bodenlinie des Einlassrohrs bei u (u0 ≤ u ≤ −uE), gerade Linie zwischen den dichten Punkten
    rohrBoden: function (B, u) {
      var U = B.rohrU, V = B.rohrV, lo = 0, hi = U.length - 1;
      if (u <= U[0]) return V[0];
      if (u >= U[hi]) return V[hi];
      while (hi - lo > 1) { var m = (lo + hi) >> 1; if (U[m] <= u) lo = m; else hi = m; }
      var t = (u - U[lo]) / Math.max(1e-6, U[hi] - U[lo]);
      return V[lo] + (V[hi] - V[lo]) * t;
    },
    // halbe Außenbreite in Bodennähe (dort kommt das Rohr an)
    breite: function (B) { return B.form === "rund" ? B.Rk : B.form === "dreieck" ? B.wB : B.wF; }
  };

  /* Einlass-Rohr als dichte Punktliste [u, v] (absolut): 1,2 m gerade auf dem Boden, dann
     weich (Hermite-Kurve) zum Einlass (uI, vI) im Gefäß, dort in Richtung aI des inneren
     Bodens, noch 0,3 m weiter. Der Auslass ist dieselbe Linie gespiegelt und rückwärts –
     so passt er bei symmetrischen Gefäßen von selbst. */
  function kolbenRohrDicht(B) {
    var L = [], u0 = B.u0, k, n = 160;
    for (k = 0; k <= 12; k++) L.push([u0 + 1.2 * k / 12, 0]);
    var x0 = u0 + 1.2, x1 = B.uH !== undefined ? B.uH : B.uI, y1 = B.vI, d = Math.hypot(x1 - x0, y1), kt = 0.8 * d;
    var t0x = kt, t0y = 0, t1x = kt * Math.cos(B.aI), t1y = kt * Math.sin(B.aI);
    for (k = 1; k <= n; k++) {
      var t = k / n, t2 = t * t, t3 = t2 * t;
      var h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
      L.push([h00 * x0 + h10 * t0x + h01 * x1 + h11 * t1x, h10 * t0y + h01 * y1 + h11 * t1y]);
    }
    for (k = 1; k <= 20 && x1 < B.uI; k++) L.push([x1 + (B.uI - x1) * k / 20, y1]);   // flache Gefäße: auf dem Glasboden weiter
    x1 = B.uI;
    for (k = 1; k <= 6; k++) L.push([x1 + 0.3 * k / 6 * Math.cos(B.aI), y1 + 0.3 * k / 6 * Math.sin(B.aI)]);
    return L;
  }
  /* dichte Punktliste → Fahrlinie im Format von roehrenPfad (relativ zum ersten Punkt) */
  function pfadAusPunkten(L) {
    var P = { x: [0], y: [0], z: [0], a: [0], s: [0], g: [0], loops: [], fuss: [] };
    var u0 = L[0][0], v0 = L[0][1], s = 0, rest = 0, px = u0, py = v0;
    for (var i = 1; i < L.length; i++) {
      var ds = Math.hypot(L[i][0] - px, L[i][1] - py);
      rest += ds; px = L[i][0]; py = L[i][1];
      if (rest >= ROEHRE_DS || i === L.length - 1) {
        var n = P.x.length - 1, a = Math.atan2(py - v0 - P.y[n], px - u0 - P.x[n]);
        s += rest; rest = 0;
        P.x.push(px - u0); P.y.push(py - v0); P.z.push(0); P.a.push(a); P.s.push(s); P.g.push(0);
      }
    }
    P.a[0] = P.a[1];
    return P;
  }

  /* Prüft, ob sich zwei verschiedene Teile (Anstieg, Figur 1, Figur 2, Abstieg) der
     Röhre überdecken oder die Röhre in den Boden ragt. Innerhalb eines Loopings
     kreuzt sich die Röhre natürlich selbst – das zählt nicht. */
  function roehreUeberlappt(P) {
    var n = P.x.length, cx = [], cy = [], i, j, min = 2 * ROEHRE_RI + 0.4;
    function amFuss(k) {                                 // Kreuzung unten am Looping: gehört dazu
      for (var f = 0; f < P.fuss.length; f++) if (Math.hypot(P.x[k] - P.fuss[f][0], P.y[k] - P.fuss[f][1]) < 6) return true;
      return false;
    }
    for (i = 0; i < n; i++) { cx.push(P.x[i] - Math.sin(P.a[i]) * ROEHRE_RI); cy.push(P.y[i] + Math.cos(P.a[i]) * ROEHRE_RI); }
    for (i = 0; i < n; i += 2) {
      if (cy[i] < ROEHRE_RI - 0.2) return true;                       // steckt im Boden
      for (j = i + 2; j < n; j += 2) {
        if (P.g[i] === P.g[j] || P.s[j] - P.s[i] < 9) continue;
        var dx = cx[i] - cx[j], dy = cy[i] - cy[j];
        if (dx * dx + dy * dy < min * min && !amFuss(i) && !amFuss(j)) return true;
      }
    }
    return false;
  }

  function roehrenPfad(plan, luecke) {
    var P = { x: [0], y: [0], z: [0], a: [0], s: [0], g: [0], loops: [], fuss: [] }, x = 0, y = 0, a = 0, s = 0, gruppe = 0;
    function punkt(z) { P.x.push(x); P.y.push(y); P.z.push(z); P.a.push(a); P.s.push(s); P.g.push(gruppe); }
    // zAmp: Tiefe wölbt sich im Stück einmal hin und zurück
    function gerade(L, zAmp) {
      var n = Math.max(1, Math.round(L / ROEHRE_DS));
      for (var i = 1; i <= n; i++) {
        x += Math.cos(a) * L / n; y += Math.sin(a) * L / n; s += L / n;
        punkt((zAmp || 0) * Math.sin(Math.PI * i / n));
      }
    }
    function bogen(R, dA, zAmp) {
      var L = R * Math.abs(dA), n = Math.max(2, Math.round(L / ROEHRE_DS));
      for (var i = 1; i <= n; i++) {
        var a1 = a + dA / n;
        // Sehne des Kreisbogens (exakt, damit sich Loopings wirklich schließen)
        var sm = (a + a1) / 2, c = 2 * R * Math.sin(Math.abs(dA) / n / 2);
        x += Math.cos(sm) * c; y += Math.sin(sm) * c; a = a1; s += L / n;
        punkt((zAmp || 0) * Math.sin(Math.PI * i / n));
        // nach jeder ganzen Umdrehung: ein Looping geschafft (fahrt.js zählt ihn)
        if (Math.floor(Math.abs(dA) * i / n / (2 * Math.PI) + 1e-6) > Math.floor(Math.abs(dA) * (i - 1) / n / (2 * Math.PI) + 1e-6)) P.loops.push(s);
      }
    }
    var G = Math.PI / 180;
    gerade(2.5);
    bogen(4.5, 90 * G);                              // hinauf …
    gerade(plan.hoch);                               // … senkrecht
    bogen(3.5, -90 * G, 0.5);                        // oben zur Seite (Kurve nach links)
    gruppe = 1;                                      // Gerade vor und nach einer Figur gehört zur Figur
    gerade(luecke);                                  // (unten am Looping liegt sie natürlich doppelt)
    plan.figuren.forEach(function (f, k) {
      gruppe = k + 1;
      var lr = plan.lr[k];                           // Kurve nach links oder nach rechts
      if (f !== "schlange") P.fuss.push([x, y]);    // hier kreuzt sich der Looping selbst
      if (f === "looping") bogen(4.2, 360 * G, 0.9 * lr);
      else if (f === "sturz") bogen(3.6, -360 * G, -0.9 * lr);
      else { bogen(6, -35 * G, 0.8 * lr); bogen(6, 70 * G, -0.8 * lr); bogen(6, -70 * G, 0.8 * lr); bogen(6, 35 * G, -0.8 * lr); }
      gerade(luecke);
    });
    gruppe = plan.figuren.length + 1;
    // Weich zurück zum Boden (Hermite-Kurve: waagrecht hinein, waagrecht hinaus)
    var h = y, x0 = x, a0 = a, d = Math.max(12, 1.7 * h), k1 = d * 1.1;
    var t0x = Math.cos(a0) * k1, t0y = Math.sin(a0) * k1, n = 400, px = x, py = y, letzt = 0;
    for (var i = 1; i <= n; i++) {
      var t = i / n, t2 = t * t, t3 = t2 * t;
      var h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
      var qx = h00 * x0 + h10 * t0x + h01 * (x0 + d) + h11 * k1, qy = h00 * h + h10 * t0y;
      var ds = Math.hypot(qx - px, qy - py);
      letzt += ds;
      if (letzt >= ROEHRE_DS || i === n) {
        var aNeu = Math.atan2(qy - P.y[P.y.length - 1], qx - P.x[P.x.length - 1]);
        a += Math.atan2(Math.sin(aNeu - a), Math.cos(aNeu - a));   // ohne Sprung um 360° (nach Loopings)
        x = qx; y = qy; s += letzt; letzt = 0;
        punkt(0);
      }
      px = qx; py = qy;
    }
    a = Math.round(a / (2 * Math.PI)) * 2 * Math.PI; y = 0;
    gerade(4);                                       // Ausfahrt auf dem Boden
    return P;
  }

  function Gelaende(welt, optionen) {
    var C = FF.CONFIG;
    this.welt = welt;
    this.endlos = !!optionen.endlos;
    this.stufe = this.endlos ? 1 : optionen.stufe;
    this.ziel = this.endlos ? Infinity : optionen.laenge;

    var st = C.levelStufen[this.endlos ? 1 : optionen.stufe];
    var g = welt.gelaende, wild = Math.min(1.6, st.wild + (g.wildBasis || 0));
    this.p = {
      amp: g.amp * st.amp, welle: g.welle,
      holperAmp: g.holperAmp, holperWelle: g.holperWelle, trend: g.trend,
      // Auf rutschigem Boden wird es mit dem Level weniger steil schwerer als auf griffigem,
      // und kein Berg ist steiler, als die Reifen dort halten (µ·0,85, plus 3° für Schwung)
      maxAuf: Math.min(g.maxAuf + st.auf * Math.min(1, welt.grip), Math.atan(0.85 * welt.grip) / GRAD + 3) * GRAD,
      maxAb: (g.maxAb + st.ab) * GRAD,
      gewichte: { schanze: g.schanzen, buckel: g.buckel, steil: g.steil * st.steil, tal: g.taeler,
                  berg: g.berg * wild, sprung: g.sprung * wild, wellen: g.wellen * wild, klippe: g.klippe * wild,
                  rampe: (g.rampe || 0) * wild, kuppe: (g.kuppe || 0) * wild, stufe: (g.stufe || 0) * wild,
                  looping: (g.looping || 0) * (0.6 + wild), luecke: (g.luecke || 0) * (0.6 + wild),
                  trampolin: (g.trampolin || 0) * (0.6 + wild), band: (g.band || 0) * (0.6 + wild),
                  schwebe: (g.schwebe || 0) * (0.6 + wild), katapult: (g.katapult || 0) * (0.6 + wild),
                  scheune: 0, seil: (g.seil || 0) * (0.7 + wild), wippe: (g.wippe || 0) * (0.7 + wild),
                  hochseil: (g.hochseil || 0) * (0.7 + wild), klapprampe: (g.klapprampe || 0) * (0.7 + wild),
                  wippenkette: (g.wippenkette || 0) * (0.7 + wild), podeste: (g.podeste || 0) * (0.7 + wild),
                  becken: (g.becken || 0) * (0.7 + wild),
                  ladebalken: (g.ladebalken || 0) * (0.7 + wild), portal: (g.portal || 0) * (0.7 + wild),
                  raketenstart: (g.raketenstart || 0) * (0.7 + wild), brandung: (g.brandung || 0) * (0.7 + wild),
                  klavier: (g.klavier || 0) * (0.7 + wild), equalizer: (g.equalizer || 0) * (0.7 + wild),
                  verfolgung: (g.verfolgung || 0) * (0.7 + wild), pyramide: (g.pyramide || 0) * (0.7 + wild) },
      // Bauernhof: Scheunen gleichmäßig über das Level verteilt (nicht zufällig)
      scheuneAbstand: g.scheunen ? (this.endlos ? 150 : (optionen.laenge - 150) / g.scheunen) : 0,
      scheunenAnzahl: g.scheunen || 0,
      roehreAbstand: g.roehreAbstand || 0,        // Röhrenwelt: nach so viel Gelände [m] kommt immer die nächste Röhre
      abwechselnd: g.abwechselnd || null,         // Datenwelt: diese Typen kommen reihum, …
      abwechselndJedes: g.abwechselndJedes || 3,  // … spätestens als jedes n-te Element
      wild: wild,
      abstand: g.abstandElemente * (1 - 0.25 * wild)
    };
    // Ausfahrt aus Tälern und Sprung-Mulden: flacher, weil man dort oft ohne Anlauf startet
    this.p.ausfahrt = Math.max(16 * GRAD, this.p.maxAuf - 7 * GRAD);
    this.tankAbstand = welt.tankAbstand * st.tank;
    this.muenzAbstand = welt.muenzAbstand;

    this.seed = optionen.seed | 0;
    this.eigene = optionen.strecke && optionen.strecke.h && optionen.strecke.h.length > 1 ? optionen.strecke : null;
    this.rnd = zufallsQuelle(this.seed * 7919 + 17);
    this.s1 = this.seed * 13 + 1; this.s2 = this.seed * 13 + 2; this.s3 = this.seed * 13 + 3;

    this.dx = 0.5;                 // Abtastabstand [m]
    this.x0 = -40;                 // erster Abtastpunkt (Anlauf hinter dem Start)
    this.h = [];                   // Höhen

    // Zustand des Generators
    this.aus = 0; this.tp1 = 0; this.tp2 = 0;
    this.elemente = [];            // aktive Bau-Elemente
    this.bauplan = [];             // alle Bau-Elemente der Strecke (nur endliche Level)
    this.naechstesElement = 48 + this.rnd() * 20;

    // Inhalte
    this.muenzen = [];             // {x, y, wert, weg}
    this.tanks = [];               // {x, y, weg}
    this.raketen = [];             // 🚀 Raketen-Kanister für den Boost {x, y, weg} – nur ein, zwei pro Level
    this.deko = [];                // {x, y, emoji, groesse, spiegeln}
    this.schilder = [];            // {x, y, text}
    this.lippen = [];              // Schanzen-Kanten {x, hoehe, platziert}
    this.gipfel = [];              // Plateaus großer Hügel {x, platziert}
    this.deckeCache = null; this.deckeAnzahl = 0;   // Höhlendecke (deckeBei)
    this.loopings = [];            // Loopings {xc, R, …} – Kreisbahn, die das Auto von innen fährt (fahrt.js)
    this.sperrzonen = [];          // [von, bis]: dort setzt der Ballon nie ab, dort liegt kein Kanister (Grube, Looping)
    this.trampoline = [];          // Hüpfpilze {x0, x1, H, v, …} – wer drauffährt, fliegt hoch (fahrt.js)
    this.baender = [];             // Förderbänder {x0, x1, v} – der Boden bewegt sich mit v [m/s] (physik.js)
    this.schwebezonen = [];        // Schwebe-Säulen {x0, x1, f} – dort wirkt nur f · Schwerkraft (physik.js)
    this.objekte = [];             // Dinge auf der Strecke, die man umfährt (welt.objekte): Glas, Bausteine, Säulen
    this.objektX = 35;             // bis hierhin sind Objekte verteilt
    this.eisfelder = [];           // Glatteis (welt.eis) {x0, x1}: dort haben die Reifen nur noch einen Bruchteil des Grips (physik.js)
    this.eisX = 40;                // bis hierhin ist Glatteis verteilt
    this.zellen = [];              // Telefonzellen (welt.held.zelle) {x, benutzt}: Heldenumhang
    this.katzen = [];              // Kätzchen zum Retten (welt.held.katze) {x, y, weg}
    this.zelleX = 45; this.katzeX = 30;
    this.tore = [];                // Umdreh-Tore (welt.kopfueber) {x, durch}: drehen das Bild um
    this.torX = welt.kopfueber ? welt.kopfueber.start : Infinity;
    this.spuk = [];                // Geister (welt.spuk), die kurz vor dem Auto auftauchen {x, gesehen}
    this.katapulte = [];           // Katapulte {x, v, winkel, …}: halten das Auto fest und schleudern es über den Graben (fahrt.js)
    this.startrampen = [];         // Silvesterwelt: Riesenraketen auf Startrampen {x, benutzt, start}: tragen das Auto in den Himmel (fahrt.js rittSchritt)
    this.spukX = 60;
    this.scheuneEnde = -40;        // letzte Scheune (für scheuneAbstand)
    this.scheunen = [];            // Scheunen {x0, x1, …}: hinein, durch, hinten fliegt Stroh (fahrt.js pruefeScheunen)
    this.roehren = [];             // Röhren {x, pfad, …}: das Auto fährt automatisch hindurch (fahrt.js roehrenSchritt)
    this.roehreEnde = 18;          // Ausgang der letzten Röhre (für roehreAbstand)
    this.obst = [];                // Obst {x, y, art, weg}: Einsammeln gibt einen Mini-Turbo (welt.obst)
    this.obstX = 34;               // bis hierhin ist Obst verteilt
    this.verdeckt = [];            // [von, bis]: dort fährt man nicht über den Boden (Röhre) oder sieht ihn nicht (Scheune) – keine Münz-Reihen, keine Kanister
    this.pfuetzen = [];            // Wasser in Mulden {x0, x1, y} (nur Welten mit welt.wasser), nach x sortiert
    this.pfuetzenI = 0;            // bis zu diesem Abtastpunkt ist nach Pfützen gesucht
    this.becken = [];              // Chemiewelt: Behälter mit Flüssigkeit {xl, xr, ys, yBoden, fl, …}, nach x sortiert (beckenBei)
    this.portale = [];             // Datenwelt: Kopieren-Einfügen-Portale {x1, y1, x2, y2, r, …} (fahrt.js pruefePortale)
    this.muenzWertGesamt = 0;

    this.platziertBis = this.x0;
    this.naechsteMuenze = 22;
    this.tankX = 0;                                // bis hierhin ist der Benzin-Aufwand verbucht
    this.tankRest = this.tankAbstand * (0.75 + 0.15 * this.rnd());   // Aufwand bis zum nächsten Kanister
    this.naechsterTank = this.tankRest;            // ungefähre Stelle des nächsten Kanisters (für die Münzen)
    this.naechsteDeko = this.x0 + 2;
    // Raketen-Kanister: eigene Zufallsquelle, damit Münzen und Kanister der Level gleich bleiben
    var X = C.regeln.extras, rr = zufallsQuelle(this.seed * 4513 + 29);
    this.raketenPlan = [];
    if (this.endlos) this.naechsteRakete = 260;
    else {
      var nR = X.raketenProLevel[optionen.stufe] || 1;
      for (var k = 0; k < nR; k++) this.raketenPlan.push(40 + (this.ziel - 90) * (k + 0.3 + 0.4 * rr()) / nR);
    }
    this.naechstesSchild = 100;
    // Wolkeninseln (welt.wolken): eigene Strecke aus einzelnen Wolken mit Lücken dazwischen
    this.wolken = [];              // {x0, x1, y, schanze, sink, last, …} – nach x sortiert
    this.dyn = [];                 // bewegliche Fahrflächen (Zirkus): Seilbrücken, Wippen, Hochseile, Klapprampen (dynSchritt)
    this.brandung = [];            // Surf-Bucht: Meeresstücke {x0, x1, …} mit laufenden Wellen (brandungSchritt), nach x sortiert
    this.klaviere = [];            // Musikwelt: Klavierstraßen {x0, x1, tasten:[{x0, x1, noten, …}], lied, teil} (fahrt.js klavierSchritt)
    this.tanz = [];                // Musikwelt: Equalizer-Straßen {x0, x1, ruhe, …}, deren Boden im Takt auf und ab geht (tanzSchritt)
    this.jagden = [];              // Pharaonenland: Verfolgungsjagden {x0, x1, benutzt, …} (fahrt.js jagdSchritt)
    this.pyramiden = [];           // Pharaonenland: große Pyramiden, über die man fährt {x0, x1, xs, H, …} (Grafik, Gipfel-Bonus)
    this.reifen = [];              // Zirkus: Feuerreifen (nur Grafik, Münzen hindurch)
    this.hBild = welt.becken && welt.becken.kolben ? [] : null;   // Boden für die Grafik, wenn die Fahrfläche (h) davon abweicht (Brücke über der Manege)
    this.stufe = this.endlos ? 1 : optionen.stufe;
    if (welt.wolken) this.wolkenRnd = zufallsQuelle(this.seed * 6007 + 41);

    this.erweitereBis(this.endlos ? 400 : this.ziel + 140);
  }

  /* x-Koordinate des letzten berechneten Punkts */
  Gelaende.prototype.xEnde = function () {
    return this.x0 + (this.h.length - 1) * this.dx;
  };

  /* Fortschrittsfaktor: Hügel werden zum Ende hin höher */
  Gelaende.prototype.fortschritt = function (x) {
    if (this.endlos) {
      var E = FF.CONFIG.endlos;
      return Math.min(E.ampMax, 0.6 + (E.ampMax - 0.6) * Math.max(0, x) / E.ampStrecke);
    }
    return 0.5 + 0.5 * Math.min(1, Math.max(0, x) / this.ziel);
  };

  /* ---------- Bau-Elemente ---------- */
  var TYPEN = ["schanze", "buckel", "steil", "tal", "berg", "sprung", "wellen", "klippe", "rampe", "kuppe", "stufe",
               "looping", "luecke", "trampolin", "band", "schwebe", "katapult", "scheune", "seil", "wippe", "hochseil", "klapprampe", "wippenkette", "podeste", "becken",
               "ladebalken", "portal", "raketenstart", "brandung",
               "klavier", "equalizer", "verfolgung", "pyramide"];

  Gelaende.prototype.neuesElement = function (xs) {
    var p = this.p, r = this.rnd, f = this.fortschritt(xs);
    var w = p.gewichte, summe = 0, i;
    for (i = 0; i < TYPEN.length; i++) summe += w[TYPEN[i]] || 0;
    var z = r() * summe, typ = null;
    for (i = 0; i < TYPEN.length; i++) { if ((z -= w[TYPEN[i]] || 0) < 0) { typ = TYPEN[i]; break; } }
    // Rundungsfehler: dann der letzte Typ, den es in dieser Welt gibt
    for (i = TYPEN.length - 1; !typ && i >= 0; i--) if (w[TYPEN[i]] > 0) typ = TYPEN[i];
    typ = typ || "buckel";
    // Röhrenwelt: regelmäßig eine Röhre (nicht zufällig), aber nie so kurz vor dem Ziel,
    // dass sie dahinter enden würde
    // – und dazwischen immer mindestens ein Hügel oder eine Schanze zum Springen
    if (p.roehreAbstand && (this.endlos || xs + 120 < this.ziel) &&
        (this.seitRoehre >= 2 || (this.seitRoehre >= 1 && xs - this.roehreEnde >= p.roehreAbstand * (0.8 + 0.4 * r())))) typ = "roehre";
    this.seitRoehre = typ === "roehre" ? 0 : (this.seitRoehre || 0) + 1;
    // Datenwelt: jedes n-te Element ist abwechselnd eine der Besonderheiten (Ladebalken, Portal)
    if (p.abwechselnd) {
      this.seitSpezial = (this.seitSpezial || 0) + 1;
      if (p.abwechselnd.indexOf(typ) >= 0 || this.seitSpezial >= p.abwechselndJedes) {
        typ = p.abwechselnd[(this.spezialNr = (this.spezialNr || 0) + 1) % p.abwechselnd.length];
        this.seitSpezial = 0;
      }
    }
    if (typ === "becken" && !this.endlos && xs + 100 > this.ziel) typ = "buckel";   // Behälter nie hinter dem Ziel
    if ((typ === "portal" && xs + 120 > this.ziel || typ === "ladebalken" && xs + 70 > this.ziel || typ === "raketenstart" && xs + 110 > this.ziel) && !this.endlos) typ = "buckel";
    if (typ === "brandung" && !this.endlos && xs + this.welt.brandung.lang + 60 > this.ziel) typ = "schanze";   // Meer nie über das Ziel hinaus
    // Musikwelt und Pharaonenland: nichts davon ragt über das Ziel hinaus
    if (!this.endlos && (typ === "klavier" && xs + 125 > this.ziel || typ === "equalizer" && xs + 95 > this.ziel)) typ = "schanze";
    if (!this.endlos && typ === "verfolgung" && xs + 205 > this.ziel) typ = "pyramide";
    if (!this.endlos && typ === "pyramide" && xs + 95 > this.ziel) typ = "schanze";
    if (p.scheuneAbstand && xs - this.scheuneEnde >= p.scheuneAbstand * 0.72 && (this.endlos || (xs + 60 < this.ziel && this.scheunen.length < p.scheunenAnzahl))) typ = "scheune";
    var stark = Math.min(1.5, f + 0.2) * (0.85 + 0.3 * p.wild);   // Elemente wachsen mit Strecke und Level

    var el = { typ: typ, xs: xs };
    var dicht = this.welt.gelaende.dicht || 1;             // Zirkus: Kunststücke dicht hintereinander
    if (typ === "brandung") {
      // Surf-Bucht: ebener Strand, dann ein Stück Meer mit laufenden Wellen, dann wieder Strand
      el.flach = true;
      el.La = 6; el.Lm = this.welt.brandung.lang * (0.85 + 0.3 * r());
      el.Lflach = el.La + el.Lm + 6; el.Lo = 14;
      el.xe = xs + el.Lflach + el.Lo;
      this.brandung.push({ x0: xs + el.La, x1: xs + el.La + el.Lm, i0: -1 });
    } else if (typ === "klavier") {
      this.baueKlavier(el, xs);
    } else if (typ === "equalizer") {
      // Musikwelt: Equalizer-Straße. Der Boden besteht aus Säulen, die im Takt auf und ab gehen (tanzSchritt)
      el.flach = true;
      el.La = 8; el.Lm = this.welt.equalizer.lang * (0.85 + 0.3 * r());
      el.Lflach = el.La + el.Lm + 16; el.Lo = 14;
      el.xe = xs + el.Lflach + el.Lo;
      this.tanz.push({ x0: xs + el.La, x1: xs + el.La + el.Lm, i0: -1, drin: false });
    } else if (typ === "verfolgung") {
      // Pharaonenland: Schlucht mit runden Hügeln zwischen zwei Toren. Hinter dem ersten Tor löst
      // sich eine riesige Steinkugel und rollt dem Auto hinterher (fahrt.js jagdSchritt)
      el.flach = true;
      el.La = 14; el.huegel = [];
      var sH = el.La + 16, nH = 3 + (p.wild > 0.5 ? 1 : 0);
      for (var kH = 0; kH < nH; kH++) {
        var hu = { s: sH, P: 17 + 6 * r(), A: (1.0 + 0.8 * r()) * (0.8 + 0.3 * p.wild) };
        el.huegel.push(hu); sH += hu.P + 5 + 5 * r();
      }
      el.Lj = sH + 4 - el.La;
      el.Lflach = el.La + el.Lj + 16; el.Lo = 14;
      el.xe = xs + el.Lflach + el.Lo;
      this.jagden.push({ x0: xs + el.La, x1: xs + el.La + el.Lj, benutzt: false, fertig: false });
      this.sperrzonen.push([xs + el.La - 1, xs + el.La + 1.5], [xs + el.La + el.Lj - 1, xs + el.La + el.Lj + 1.5]);
    } else if (typ === "pyramide") {
      // Pharaonenland: eine große Pyramide mit goldener Spitze, gerade Flanken wie in echt
      el.flach = true;
      el.La = 10;
      el.H = (6.0 + 1.6 * r()) * (0.8 + 0.3 * p.wild);
      el.tU = Math.tan(Math.min(p.maxAuf * 0.92, 27 * GRAD));
      el.tD = Math.tan(30 * GRAD);
      el.Lp = 1.8;
      el.sA = el.La + el.H / el.tU; el.sB = el.sA + el.Lp; el.sE = el.sB + el.H / el.tD;
      el.Lflach = el.sE + 10; el.Lo = 14;
      el.xe = xs + el.Lflach + el.Lo;
      this.pyramiden.push({ x0: xs + el.La, xa: xs + el.sA, xb: xs + el.sB, x1: xs + el.sE, H: el.H, y: null, oben: false, platziert: false });
    } else if (typ === "schanze") {
      el.L = 7 + r() * 5;                        // Anlauf-Rampe
      el.H = (1.0 + r() * 1.3) * Math.min(1.4, f + 0.2);
      el.Ld = 1.4;                               // steile Kante nach der Lippe
      el.xe = xs + el.L + el.Ld;
      this.lippen.push({ x: xs + el.L, hoehe: el.H, platziert: false });
    } else if (typ === "buckel") {
      el.n = 3 + Math.floor(r() * 4);
      el.P = 3.2 + r() * 2.2;
      el.A = 0.3 + r() * 0.35;
      el.xe = xs + el.n * el.P;
    } else if (typ === "steil") {
      el.H = (3 + r() * 5) * f;
      el.Lu = 1.5 * el.H / Math.tan(p.maxAuf);   // smoothstep hat 1,5-fache Maximalsteigung
      el.Lp = 6 + r() * 9;
      el.Ld = 1.5 * el.H / Math.tan(30 * GRAD);
      el.xe = xs + el.Lu + el.Lp + el.Ld;
      this.gipfel.push({ x: xs + el.Lu + el.Lp * 0.5, platziert: false });
    } else if (typ === "tal") {
      el.D = (2.5 + r() * 3) * f;
      el.Ld = 1.5 * el.D / Math.tan(35 * GRAD);
      el.Lb = 4 + r() * 5;
      el.Lu = 1.5 * el.D / Math.tan(p.ausfahrt);
      el.xe = xs + el.Ld + el.Lb + el.Lu;
    } else if (typ === "berg") {
      // großer Berg: steil hinauf (Gas dosieren!), kurze Kuppe, steil hinunter (bremsen!)
      el.H = (4.5 + r() * 4) * stark;
      el.Lu = 1.5 * el.H / Math.tan(p.maxAuf);
      el.Lp = 1.5 + r() * 2.5;
      el.Ld = 1.5 * el.H / Math.tan(Math.min(p.maxAb, p.maxAuf + 8 * GRAD));
      el.xe = xs + el.Lu + el.Lp + el.Ld;
      this.gipfel.push({ x: xs + el.Lu + el.Lp * 0.5, platziert: false });
    } else if (typ === "sprung") {
      // Rampe → Abbruchkante → langer Landehang → Mulde → wieder hinauf
      el.L = (9 + r() * 5) * (1 - 0.15 * p.wild);   // je wilder, desto steiler die Lippe
      el.H = (1.8 + r() * 1.6) * stark;
      el.Lk = 0.35 * el.H;                         // Abbruchkante (steil)
      el.D = (2.5 + r() * 3) * stark;              // so tief liegt die Mulde unter dem Start
      el.Lf = 12 + r() * 8;                        // Landehang
      el.Lb = 4 + r() * 4;
      el.Lu = 1.5 * el.D / Math.tan(p.ausfahrt);
      el.xe = xs + el.L + el.Lf + el.Lb + el.Lu;
      this.lippen.push({ x: xs + el.L, hoehe: el.H, platziert: false });
    } else if (typ === "wellen") {
      el.n = 3 + Math.floor(r() * 3);
      el.P = 11 + r() * 6;
      el.A = (0.8 + r() * 0.9) * stark;
      el.xe = xs + el.n * el.P;
    } else if (typ === "rampe") {
      // kurze Steilrampe: steiler als die normalen Berge – Gas dosieren! Auf rutschigem
      // Boden weniger steil; die Einfahrt ist rund (Le), sonst prallt man gegen eine Wand
      el.th = Math.min((38 + 12 * Math.min(1, this.welt.grip)) * GRAD, p.maxAuf + (8 + 6 * r() + 4 * p.wild) * GRAD);
      el.H = (2.0 + 2.2 * r()) * stark;
      el.Le = 5;
      el.Lr = el.H / Math.tan(el.th) + el.Le / 2;
      el.Lp = 2.5 + 3 * r();
      el.Ld = 1.5 * el.H / Math.tan(32 * GRAD);
      el.xe = xs + el.Lr + el.Lp + el.Ld;
      this.gipfel.push({ x: xs + el.Lr + el.Lp * 0.5, platziert: false });
    } else if (typ === "stufe") {
      // Stufen (wie Bordsteine/Felsstufen): das Vorderrad wird hochgeschlagen, die
      // Nase dreht nach oben – bei Tempo hebt das Auto ab und muss mit der Bremse
      // wieder gerade gestellt werden
      el.n = 1 + Math.floor(r() * 3);
      el.Hs = (0.5 + 0.5 * r()) * Math.min(1.4, stark);
      el.Ls = 7 + r() * 6;                          // Abstand der Stufen
      el.Ld = 1.5 * el.n * el.Hs / Math.tan(25 * GRAD);
      el.xe = xs + el.n * el.Ls + el.Ld;
    } else if (typ === "kuppe") {
      // scharfe Kuppe (Radius R) vor einem steilen Abhang: Wer schnell drüberfährt,
      // hebt ab und dreht sich mit ω ≈ v/R nach vorn
      var thU = (22 + 8 * r() + 4 * p.wild) * GRAD, thD = (40 + 8 * r() + 6 * p.wild) * GRAD;
      thU = Math.min(thU, p.maxAuf);
      el.Hap = (1.6 + 1.8 * r()) * stark;
      el.Dd = el.Hap + (1.5 + 3 * r()) * stark;
      el.Rc = 4 + 3 * r();
      el.tU = Math.tan(thU); el.tD = Math.tan(thD);
      el.sA = el.Hap / el.tU;                       // Spitze (ohne Rundung)
      var dK = el.Rc * Math.tan((thU + thD) / 2);   // Abstand der Rundungs-Enden von der Spitze
      el.x1 = el.sA - dK * Math.cos(thU);
      el.x2 = el.sA + dK * Math.cos(thD);
      el.cx = el.x1 + el.Rc * Math.sin(thU);
      el.cy = el.Hap - dK * Math.sin(thU) - el.Rc * Math.cos(thU);
      el.sB = el.sA + el.Dd / el.tD;                // Fuß des Abhangs
      el.tief = el.Hap - el.Dd;                     // < 0: so tief unter dem Start
      el.Lb = 3 + 0.6 * el.Dd;                      // flacher Auslauf (sonst verkeilen sich lange Autos)
      el.Lo = 1.5 * -el.tief / Math.tan(p.ausfahrt);
      el.xe = xs + el.sB + el.Lb + el.Lo;
      this.lippen.push({ x: xs + el.sA, hoehe: el.Hap, platziert: false });
    } else if (typ === "looping") {
      // Looping (ein oder zwei hintereinander) auf ebenem Boden: langer, flacher Anlauf,
      // denn oben braucht man v² > g·R – also mit Vollgas durch!
      el.flach = true;
      el.R = 4.5;
      el.n = r() < 0.3 + 0.3 * p.wild ? 2 : 1;
      el.La = 42;                                   // Anlauf
      el.abstandL = 2 * el.R + 7;                   // Abstand der Mittelpunkte beim Doppel-Looping
      el.Lflach = el.La + (el.n - 1) * el.abstandL + el.R + 14;
      el.Lo = 25;                                   // danach sanfter Übergang ins Gelände
      el.xe = xs + el.Lflach + el.Lo;
      for (var k = 0; k < el.n; k++) {
        var xc = xs + el.La + k * el.abstandL;
        this.loopings.push({ xc: xc, R: el.R, yc: null });
        this.sperrzonen.push([xc - el.R - 1, xc + el.R + 1]);
      }
    } else if (typ === "luecke") {
      // Lückensprung: Anlauf, steile Schanze, Grube, Landehang auf der anderen Seite
      el.flach = true;
      el.La = 28;
      el.Lk = 8 + 2 * r();                          // Schanze (wird zur Lippe hin steiler)
      el.H = 2.6 + 0.8 * r();
      el.G = 8 + 3 * r() + 2 * p.wild;              // Breite der Grube
      el.D = 3.5;                                   // so tief liegt der Grubenboden unter dem Anlauf
      el.Hl = el.H - 0.5;                           // Landedeck
      el.Lp = 3; el.Lf = 14;
      el.Lflach = el.La + el.Lk + el.G + el.Lp + el.Lf + 8;
      el.Lo = 25;
      el.xe = xs + el.Lflach + el.Lo;
      var xg = xs + el.La + el.Lk;
      this.sperrzonen.push([xg - 1, xg + el.G + 1]);
      this.lippen.push({ x: xg, hoehe: el.H, platziert: false });
    } else if (typ === "trampolin") {
      // Hüpfpilz: flacher Anlauf, ein rot-weißer Pilzhut als Kuppel (Trampolin), dann
      // eine lange, flache Landewiese – wer drauffährt, fliegt hoch (fahrt.js pruefeTrampolin)
      el.flach = true;
      el.La = (12 + 4 * r()) * dicht;               // Anlauf
      el.Lt = 5.5;                                  // Breite des Pilzhuts
      el.Ht = 0.75;                                 // Höhe der Kuppel
      // Zirkus: Trampolin-Kette – 2 oder 3 Trampoline im Abstand eines Sprungs. Wer das richtige
      // Tempo hat (≈ 6–8 m/s), landet auf dem nächsten und hüpft weiter.
      var nT = dicht < 1 && p.wild > 0.5 ? 2 + (r() < 0.3 * p.wild ? 1 : 0) : 1, abT = 13 + 2 * r();
      el.Lf = dicht < 1 ? 16 : 28;                  // flache Landewiese
      el.Lflach = el.La + el.Lt + (nT - 1) * abT + el.Lf;
      el.Lo = 22 * dicht;
      el.xe = xs + el.Lflach + el.Lo;
      for (var kT = 0; kT < nT; kT++) {
        var xt = xs + el.La + kT * abT;
        this.trampoline.push({ x0: xt, x1: xt + el.Lt, H: el.Ht, v: 9.5 + 1.5 * p.wild, benutzt: false, platziert: false, boing: -9 });
        this.sperrzonen.push([xt - 1, xt + el.Lt + 1]);
      }
      el.trampKette = { n: nT, ab: abT };
    } else if (typ === "katapult") {
      // Katapult vor einem Burggraben: Schale (Lc), Graben (G, steile Wände), Landewiese (Lf)
      el.flach = true;
      el.La = 14; el.Lc = 4;
      el.G = 13 + 3 * r() + 2 * p.wild; el.D = 3.2;
      el.Lf = 40;
      el.Lflach = el.La + el.Lc + el.G + el.Lf;
      el.Lo = 20;
      el.xe = xs + el.Lflach + el.Lo;
      var xkp = xs + el.La + 1.5, weite = el.Lc - 1.5 + el.G + 10, wink = 0.75;
      var g0 = this.welt.schwerkraft;
      this.katapulte.push({ x: xkp, winkel: wink, v: Math.sqrt(weite * g0 / Math.sin(2 * wink)), benutzt: false, schuss: -9, platziert: false });
      this.sperrzonen.push([xs + el.La - 1, xs + el.La + el.Lc + el.G + 1]);
    } else if (typ === "raketenstart") {
      // Silvesterwelt: Startrampe mit Riesenrakete auf ebenem Boden, dahinter eine lange, flache
      // Landewiese. Die Rakete trägt das Auto ≈ 22 m weit und 13 m hoch, der Fallschirm bringt es
      // nach weiteren ≈ 30 m herunter (fahrt.js rittSchritt). Wer nach oben lenkt, landet früher.
      el.flach = true;
      el.La = 16;
      el.Lf = 64;
      el.Lflach = el.La + el.Lf;
      el.Lo = 20;
      el.xe = xs + el.Lflach + el.Lo;
      var xrs = xs + el.La;
      this.startrampen.push({ x: xrs, benutzt: false, start: -9, platziert: false, v: Math.floor(r() * 1000) });
      this.sperrzonen.push([xrs - 2, xrs + 3]);
    } else if (typ === "scheune") {
      // Scheune auf ebenem Boden: Anlauf, mitten hindurch (vorne offenes Tor), dahinter
      // flacher Auslauf – beim Hinausfahren fliegt Stroh hoch (fahrt.js pruefeScheunen)
      el.flach = true;
      el.La = 14; el.Ls = 10 + 2.5 * r(); el.Lf = 12;
      el.Lflach = el.La + el.Ls + el.Lf;
      el.Lo = 18;
      el.xe = xs + el.Lflach + el.Lo;
      var xs0 = xs + el.La, xs1 = xs0 + el.Ls;
      this.scheunen.push({ x: xs0, x0: xs0, x1: xs1, H: 3.9, v: Math.floor(r() * 1000), drin: false, durch: false });
      this.sperrzonen.push([xs0 - 1, xs1 + 1]);
      this.verdeckt.push([xs0 + 0.3, xs1 - 0.3]);
      this.scheuneEnde = xs0;
    } else if (typ === "roehre") {
      // Röhre: Einfahrt auf ebenem Boden, dann senkrecht hoch, Loopings, Kurven (nach
      // vorn und hinten) und zurück auf den Boden. Die Fahrlinie (Boden der Röhre)
      // steht in pfad, relativ zum Einfahrtspunkt; dort ist der Boden eben.
      el.flach = true;
      el.La = 12;
      var pf = baueRoehre(r, p.wild);
      el.span = pf.x[pf.x.length - 1];
      el.Lflach = el.La + el.span + 8;
      el.Lo = 14;
      el.xe = xs + el.Lflach + el.Lo;
      var xr = xs + el.La;
      this.roehren.push({ x: xr, pfad: pf, L: pf.s[pf.s.length - 1], span: el.span, y0: null, farbe: Math.floor(r() * 1000), platziert: false });
      this.sperrzonen.push([xr - 1, xr + el.span + 2]);
      this.verdeckt.push([xr + 0.5, xr + el.span - 0.5]);
      this.roehreEnde = xr + el.span;
    } else if (typ === "becken" && (this.welt.becken || {}).kolben) {
      this.baueKolben(el, xs, r, p);              // Chemiewelt (Version 55): Kolben mit dünnen Glasrohren
    } else if (typ === "becken") {
      // Chemiewelt (Version 49–54, mit welt.becken.kolben abgeschaltet): Glasbehälter mit bunter Flüssigkeit. Darin fährt man wie unter
      // Wasser (physik.js beckenBei). Vier Arten hineinzukommen und wieder heraus:
      //   rampe    Rampe hinauf auf den Rand, hineinplumpsen; innen eine Rampe hinaus, außen hinunter
      //   schanze  Sprungschanze am Rand: weit hinein (Platsch!), langer Behälter, Rampe hinaus
      //   tief     Behälter im Boden versenkt, sehr tief: über die Kante hinunter, unten entlang,
      //            am Ende trägt ein Glasrohr das Auto wieder hinauf (Röhren-Mechanik, fahrt.js)
      //   rutsche  Rutsche schräg hinein, unten entlang, Rampe wieder hinauf auf den Boden
      // Das Profil wird EXAKT so gebaut (ohne Steigungsbegrenzer und Tiefpass, aus.exakt), damit
      // die Glaswände senkrecht stehen. s = Abstand zu xs, Höhen relativ zum eingefrorenen Boden.
      el.flach = true;
      el.basis = this.rohRauschen(xs);
      var BW = this.welt.becken || {}, FLs = BW.fluessigkeiten || [{ farbe: "#5fe03a", zaeh: 6, schwere: 0.45, blasen: 0.6 }];
      var arten = BW.arten || ["rampe", "schanze", "tief", "rutsche"];
      var art = arten[Math.floor(r() * arten.length)], fl = FLs[Math.floor(r() * FLs.length)];
      var tG = function (grad) { return Math.tan(grad * GRAD); }, schlauch = null, sT = 0;
      el.art = art; el.La = art === "rampe" || art === "schanze" ? 5 : 10;   // Rampe/Schanze: kurzer Anlauf (mehr Flüssigkeit, Version 51); über die Kante: ruhig anfahren
      var a0 = el.La, ysRel, rimL, rimR;
      if (art === "rampe" || art === "schanze") {
        if (art === "rampe") {
          el.Hr = 1.8 + 0.7 * r(); el.Lr = 1.5 * el.Hr / tG(17); el.sL = a0 + el.Lr + 0.8; rimL = el.Hr;
          el.D = 2.4 + 1.3 * r(); el.Lb = 34 + 12 * r() + 4 * p.wild;
        } else {
          el.Hk = 2.4 + 0.8 * r(); el.Lk = 9 + 2 * r(); el.Hr = el.Hk - 0.6 - 0.3 * r(); el.sL = a0 + el.Lk; rimL = el.Hk;
          el.D = 2.8 + 1.4 * r(); el.Lb = 42 + 12 * r() + 5 * p.wild;   // länger als der weiteste Sprung
        }
        el.sF = el.sL + el.Lb;
        el.Li = 1.5 * (el.Hr + el.D) / tG(25);
        el.sR = el.sF + el.Li + 0.6;
        el.Ld = 1.5 * el.Hr / tG(24);
        el.sE = el.sR + 0.6 + el.Ld;
        ysRel = el.Hr - 0.55; rimR = el.Hr;
      } else if (art === "tief") {
        el.sL = a0 + 4; el.D = 7.5 + 3 * r() + 1.5 * p.wild;
        schlauch = schlauchPfad(el.D + 0.25);
        el.Lb = 36 + 12 * r() + 4 * p.wild;
        el.sR = el.sL + el.Lb;
        sT = el.sR - 2;                                   // Einfahrt ins Glasrohr: auf dem Boden kurz vor der Wand
        el.sF = sT;
        el.sE = sT + schlauch.x[schlauch.x.length - 1] + 0.5;
        ysRel = -1.0; rimL = rimR = 0;
      } else {                                            // rutsche
        el.sL = a0 + 3; el.D = 4.2 + 2 * r();
        el.Lc = 1.5 * el.D / tG(32);
        el.Lb = 26 + 10 * r() + 3 * p.wild;
        el.sF = el.sL + el.Lc + el.Lb;
        el.Li = 1.5 * el.D / tG(23);
        el.sR = el.sF + el.Li;
        el.sE = el.sR + 1;
        ysRel = -0.7; rimL = rimR = 0;
      }
      el.Lflach = el.sE + 2;
      // Auslauf: lang genug, dass der Boden danach sanft (≤ 11°) wieder zum Gelände findet –
      // sonst entsteht beim nächsten Behälter eine Kante, die man nicht hinaufkommt (Version 52)
      el.Lo = 6;
      for (var it = 0; it < 2; it++) el.Lo = Math.max(6, Math.min(36, Math.abs(this.rohRauschen(xs + el.Lflach + el.Lo) - el.basis) / 0.19));
      el.xe = xs + el.Lflach + el.Lo;
      var y0b = el.basis, xl = xs + el.sL, xr = xs + el.sR;
      var bk = { art: art, fl: fl, xl: xl, xr: xr, ys: y0b + ysRel, yBoden: y0b - el.D, rimL: y0b + rimL, rimR: y0b + rimR,
                 strom: fl.strom || 0, sprudel: fl.sprudel || 0, mixer: null, phase: r() * 100, drin: false };
      if (fl.mixer) bk.mixer = { x: (xl + xs + el.sF) / 2, y: y0b - el.D + 1.7, r: 1.35 };
      this.becken.push(bk);
      this.sperrzonen.push([xl - 1, xr + 2]);
      if (schlauch) {
        var xRohr = xs + sT;
        this.roehren.push({ x: xRohr, pfad: schlauch, L: schlauch.s[schlauch.s.length - 1], span: schlauch.x[schlauch.x.length - 1],
                            y0: null, farbe: Math.floor(r() * 1000), platziert: false, schlauch: true });
        this.verdeckt.push([xRohr + 0.5, xRohr + schlauch.x[schlauch.x.length - 1] - 0.5]);
        this.sperrzonen.push([xRohr - 1, xRohr + schlauch.x[schlauch.x.length - 1] + 2]);
        bk.rohr = xRohr;
      }
    } else if (typ === "ladebalken") {
      // Datenwelt (Version 52): Ladebalken-Brücke über einer Grube („Papierkorb“). Kommt das Auto
      // näher, lädt die Brücke Stück für Stück von links nach rechts (dynSchritt, typ "laden") –
      // mit festem Tempo, kurz vor Schluss stockt sie („99 %“). Wer schneller fährt als der
      // Balken lädt, fällt in den Papierkorb und wird vor die Brücke zurückgesetzt (fahrt.js).
      // Andere Fahrweise: abwarten, Tempo anpassen, dem Balken hinterherfahren.
      el.flach = true;
      el.La = 16; el.G = 15 + 6 * r() + 5 * p.wild; el.D = 3.4; el.Lf = 10;
      el.Lflach = el.La + el.G + el.Lf; el.Lo = 16;
      el.xe = xs + el.Lflach + el.Lo;
      var xla = xs + el.La, xlb = xla + el.G;
      this.dyn.push({ typ: "laden", a: xla, b: xlb, x0: xla - 0.3, x1: xlb + 9, i0: -1,
                      v: 8.5 - 1.2 * p.wild - 1.2 * r(),                 // Ladetempo [m/s]: Level 1 ≈ 8, Level 4 ≈ 6
                      stock: 0.95 + 0.04 * r(), stockDauer: 0.8 + 0.8 * r() + 0.5 * p.wild,   // stockt kurz vor Schluss („99 %“)
                      front: xla, gestartet: false, fertig: false, gestockt: 0 });
      this.sperrzonen.push([xla - 1.5, xlb + 9]);
      this.verdeckt.push([xla + 0.3, xlb + 9]);          // keine Münzen unter der Brücke (auch nicht am Gegenhang)
    } else if (typ === "portal") {
      // Datenwelt (Version 52): Kopieren & Einfügen. Eine Sprungrampe, dahinter schwebt der
      // „Kopieren“-Ring, dann kommt eine hohe Firewall (steiler Berg). Wer durch den Ring springt,
      // wird hinter die Firewall „eingefügt“ – mit demselben Tempo aus dem Einfügen-Ring heraus.
      // Wer den Ring verfehlt, muss über die Firewall. Andere Fahrweise: mit dem richtigen Tempo
      // zielen (zu langsam: unter dem Ring durch, zu schnell: drüber).
      el.flach = true;
      el.La = 12; el.Lk = 7; el.Hk = 1.3 + 0.2 * r();
      el.Ld = 1.4; el.Lr = 7;
      el.Hf = (6.5 + 2 * r() + 2.2 * p.wild); el.Lu = 1.5 * el.Hf / Math.tan(31 * GRAD); el.Lp = 4 + 2 * r(); el.Ldn = 1.5 * el.Hf / Math.tan(30 * GRAD);
      el.Lf = 26;
      var sLip = el.La + el.Lk, sF = sLip + el.Ld + el.Lr;
      el.sF = sF;
      el.Lflach = sF + el.Lu + el.Lp + el.Ldn + el.Lf; el.Lo = 16;
      el.xe = xs + el.Lflach + el.Lo;
      var thK = Math.atan(2 * el.Hk / el.Lk), dR = 6.5, hR = el.Hk + 1.3;      // Ring 6,5 m hinter der Lippe, 1,3 m über der Lippe
      var vR = Math.sqrt(this.welt.schwerkraft * dR * dR / (2 * Math.cos(thK) * Math.cos(thK) * (dR * Math.tan(thK) - 1.3)));
      el.basis = this.rohRauschen(xs);
      this.portale.push({ x1: xs + sLip + dR, y1: el.basis + hR, r: 2.1, vRing: vR, lippe: xs + sLip,
                          x2: xs + sF + el.Lu + el.Lp + el.Ldn + 5, y2: el.basis + 3.2, firewall: [xs + sF, xs + sF + el.Lu + el.Lp + el.Ldn],
                          hf: el.Hf, benutzt: false, zeit: -9, platziert: false });
      this.sperrzonen.push([xs + sLip - 1, xs + sF + el.Lu + el.Lp + el.Ldn + 12]);   // kein Kanister unterm Ring und auf der Firewall
    } else if (typ === "schwebe") {
      // Schwebe-Säule: kleine Sprungkante, dann wird die Schwerkraft fast ausgeschaltet –
      // darunter eine Senke, oben hängen Münzen, die man nur schwebend erreicht
      el.flach = true;
      el.La = 12;
      el.Lk = 6; el.H = 1.0 + 0.4 * r();             // Sprungkante
      el.Lz = 26 + 8 * r() + 4 * p.wild;             // Länge der Säule hinter der Kante
      el.D = 2.5 + 1.5 * r();                        // Senke darunter
      el.Lu = 1.5 * (el.D + el.H) / Math.tan(p.ausfahrt);
      el.Lflach = el.La + el.Lk + el.Lz + el.Lu + 4;
      el.Lo = 18;
      el.xe = xs + el.Lflach + el.Lo;
      var xk = xs + el.La + el.Lk;
      this.schwebezonen.push({ x0: xk - 1, x1: xk + el.Lz, f: 0.18, platziert: false });
      this.sperrzonen.push([xk - 4, xk + el.Lz + 22]);  // dort kein Kanister (man schwebt drüber und landet erst danach), kein Ballon-Absetzen
    } else if (typ === "seil") {
      // Hochseil-Brücke über einer Grube (Manege mit Netz): Anlauf, Brücke (G), Auslauf. Die
      // Brücke hängt unter der Last durch und schwingt nach (dynSchritt).
      el.flach = true;
      el.La = 14; el.G = 12 + 5 * r() + 4 * p.wild; el.D = 4; el.Lf = 12;
      el.Lflach = el.La + el.G + el.Lf; el.Lo = 18;
      el.xe = xs + el.Lflach + el.Lo;
      var xa = xs + el.La, xb = xa + el.G;
      this.dyn.push({ typ: "seil", a: xa - 0.8, b: xb + 0.8, ruhe: 0.25, tief: (1.7 + 0.6 * r()) * (0.85 + 0.25 * p.wild),
                      d: 0, v: 0, xl: (xa + xb) / 2, i0: -1 });
      this.sperrzonen.push([xa - 1.5, xb + 1.5]);
    } else if (typ === "wippe") {
      // Wippe: ein langes Brett auf einem Bock. Man fährt auf das untere Ende hinauf; über der
      // Mitte kippt sie. Wer zu schnell ist, fliegt vom hohen Ende – also vorsichtig!
      el.flach = true;
      var dichtW = dicht;
      el.La = 12 * dichtW; var Lw = 10 + 2 * r(), Hp = 1.6 + 0.4 * r() + 0.3 * p.wild;
      el.Lw = Lw; el.Lf = 8 + 6 * dichtW;
      el.Lflach = el.La + Lw + el.Lf; el.Lo = 16 * dichtW;
      el.xe = xs + el.Lflach + el.Lo;
      var th = Math.asin(Hp / (Lw / 2)), xp = xs + el.La + Lw / 2 * Math.cos(th);
      this.dyn.push({ typ: "wippe", xp: xp, Hp: Hp, Lw: Lw, thMax: th, th: th, w: 0, a: xp - Lw / 2 - 0.5, b: xp + Lw / 2 + 0.5, i0: -1 });
      this.sperrzonen.push([xp - Lw / 2 - 1, xp + Lw / 2 + 2]);
    } else if (typ === "hochseil") {
      // Hochseil (Version 44): Holzrampe hinauf auf einen Turm (Höhe H), über das erste Seil
      // hinauf zu einem etwas höheren Mittelturm, dann eine LÜCKE (2,5–3,5 m) – mit Schwung
      // hinüber aufs zweite Seil. Die Seile federn stark nach (wer wild fährt, schaukelt sich
      // hoch und fliegt herunter). Am letzten Turm Sprung durch den Feuerreifen. Wer
      // herunterfällt, landet im Netz unten in der Manege und fährt unten weiter (ohne die
      // Münzen und Sterne oben).
      el.flach = true;
      var H = 3.2 + 0.8 * r() + 0.6 * p.wild, Lr = 10 + 2 * r();
      var G1 = 10 + 4 * r() + 2 * p.wild, G2 = 10 + 4 * r() + 3 * p.wild, luecke = 2.5 + 0.6 * r() + 0.5 * p.wild, dH = 0.35 + 0.2 * r();
      el.La = 6 * dicht;
      var xr = xs + el.La, s1a = xr + Lr + 2.5, s1b = s1a + G1, m1 = s1b + 2.2, s2a = m1 + luecke + 1.6, s2b = s2a + G2;
      el.Lflach = s2b + 2 - xs + 16; el.Lo = 14 * dicht;
      el.xe = xs + el.Lflach + el.Lo;
      var federn = { ruhe: 0.12, tief: 0.9 + 0.4 * r() + 0.3 * p.wild, zeta: 0.07 };
      this.dyn.push({ typ: "hochseil", x0: xr - 0.3, x1: m1 + 0.05, rampe: xr, Lr: Lr, H: H, dH: dH, a: s1a, b: s1b, ende: m1,
                      ruhe: federn.ruhe, tief: federn.tief, zeta: federn.zeta, d: 0, v: 0, xl: (s1a + s1b) / 2, i0: -1 });
      this.dyn.push({ typ: "hochseil", x0: s2a - 1.6, x1: s2b + 2.05, rampe: s2a - 1.6, Lr: 0, H: H, dH: -0.05, a: s2a, b: s2b, ende: s2b + 2,
                      ruhe: federn.ruhe, tief: federn.tief * 1.1, zeta: federn.zeta, d: 0, v: 0, xl: (s2a + s2b) / 2, i0: -1, letztes: true });
      this.reifen.push({ x: s2b + 2 + 3.2 + 0.4 * H, hoch: H * 0.55, r: 1.5 });
      this.sperrzonen.push([xr - 1, s2b + 4]);
    } else if (typ === "wippenkette") {
      // Wippen-Kette: 2–4 Wippen direkt hintereinander. Das hohe Ende der einen liegt kurz vor
      // dem unteren Ende der nächsten – wer das Tempo nicht dosiert, fliegt über die nächste
      // hinweg oder knallt auf ihr hohes Ende.
      el.flach = true;
      var nW = 2 + Math.floor(r() * (1.6 + 1.4 * p.wild)), xw = xs + 6 * dicht;
      for (var kW = 0; kW < nW; kW++) {
        var LwK = 9 + 2 * r(), HpK = 1.3 + 0.5 * r() + 0.3 * p.wild, thK = Math.asin(HpK / (LwK / 2));
        var xpK = xw + LwK / 2 * Math.cos(thK);
        this.dyn.push({ typ: "wippe", xp: xpK, Hp: HpK, Lw: LwK, thMax: thK, th: thK, w: 0, a: xpK - LwK / 2 - 0.5, b: xpK + LwK / 2 + 0.5, i0: -1 });
        xw = xpK + LwK / 2 * Math.cos(thK) + 1.2 + 1.3 * r();
      }
      this.sperrzonen.push([xs + 6 * dicht - 1, xw + 1]);
      el.Lflach = xw - xs + 12; el.Lo = 12 * dicht;
      el.xe = xs + el.Lflach + el.Lo;
    } else if (typ === "podeste") {
      // Hocker-Springen: eine kurze Rampe auf den ersten Elefanten-Hocker, dann 4–6 Hocker
      // (1–2,8 m hoch) mit Lücken dazwischen. Zu langsam: man fällt in die Lücke und hängt
      // zwischen den Hockern (der Ballon hilft). Am Ende Sprung hinunter in die Manege.
      el.flach = true;
      // Jeder Hocker liegt 0,35–0,55 m tiefer als der vorige (gleich hohe Hocker: das Vorderrad
      // schlägt an der Kante an) – darum geht es oben los und stufenweise hinunter
      // Level 1: kleine Lücken und Stufen, Level 4: bis 2,5 m Lücke und 0,6 m Stufe
      var nP = 3 + Math.floor(r() * (1.5 + 1.2 * p.wild)), xP = xs + 6 * dicht, hP = 0.9 + nP * 0.45 + 0.3 * r(), hoc = [];
      var rampeP = { x0: xP, x1: xP + 5 + hP * 2.2, y: hP };
      xP = rampeP.x1;
      for (var kP = 0; kP < nP; kP++) {
        var bP = 3.0 + 1.2 * r();
        hoc.push({ x0: xP, x1: xP + bP, H: hP });
        xP += bP + 0.8 + 0.5 * r() + 0.75 * p.wild;                      // Lücke 1,0–2,5 m
        hP -= 0.3 + 0.15 * r() + 0.1 * p.wild;                            // nächster Hocker tiefer
      }
      var xEndeP = hoc[hoc.length - 1].x1;
      this.dyn.push({ typ: "podest", rampe: rampeP, hocker: hoc, x0: rampeP.x0 - 0.3, x1: xEndeP + 0.3, a: rampeP.x0, b: xEndeP, i0: -1, statisch: true });
      this.sperrzonen.push([rampeP.x0 - 1, xEndeP + 2]);
      el.Lflach = xEndeP - xs + 16; el.Lo = 12 * dicht;
      el.xe = xs + el.Lflach + el.Lo;
    } else if (typ === "klapprampe") {
      // Klapprampe: Brett mit Scharnier unten, eine Feder hält es schräg hoch. Fährt man hinauf,
      // klappt es unter dem Gewicht herunter – langsam: flach drüber; schnell: hoher Absprung.
      el.flach = true;
      var Lk = 6 + 1.5 * r(), th0 = 0.38 + 0.08 * r() + 0.05 * p.wild;
      el.La = 8 * dicht; el.Lflach = el.La + Lk + 10 + 6 * dicht; el.Lo = 12 * dicht;
      el.xe = xs + el.Lflach + el.Lo;
      var xh = xs + el.La;
      this.dyn.push({ typ: "klapp", xh: xh, Lk: Lk, th0: th0, th: th0, w: 0, x0: xh - 0.3, x1: xh + Lk + 0.6, a: xh, b: xh + Lk, i0: -1 });
      this.sperrzonen.push([xh - 1, xh + Lk + 2]);
    } else if (typ === "band") {
      // Förderband auf ebenem Boden: vorwärts (schiebt mit) oder rückwärts (dagegen anfahren!).
      // Rückwärts nur so schnell, dass jedes Fahrzeug dagegen ankommt.
      el.flach = true;
      el.La = 8;
      el.Lb = 16 + 12 * r() + 6 * p.wild;
      var vor = r() < 0.62;
      el.v = vor ? 7 + 3.5 * r() : -Math.min(6.5, 3.6 + 1.8 * r() + 1.2 * p.wild);   // v29: etwas schneller (vorher 5–8 bzw. 3–5,5)
      if (this.welt.schleimbach) el.v = -(2.5 + 2 * Math.abs(el.v % 1));               // Schleimbach: fließt immer entgegen, langsamer
      if (this.welt.datenstrom) el.v = 7.5 + 3 * Math.abs(el.v % 1);                     // Datenstrom: fließt immer mit (ohne weiteren Zufall: Strecke bleibt gleich)
      el.Lflach = el.La + el.Lb + 6;
      el.Lo = 18;
      el.xe = xs + el.Lflach + el.Lo;
      this.baender.push({ x0: xs + el.La, x1: xs + el.La + el.Lb, v: el.v });
    } else {
      // Klippe: hinauf auf ein Plateau, dann senkrecht hinunter
      el.D = (2.6 + r() * 2.6) * stark;
      el.Lu = 1.5 * el.D / Math.tan(p.ausfahrt);    // der Aufstieg ist nicht die Aufgabe, der Abbruch schon
      el.Lp = 6 + r() * 6;
      el.Ld = 0.35 * el.D;
      el.xe = xs + el.Lu + el.Lp + el.Ld;
      this.lippen.push({ x: xs + el.Lu + el.Lp, hoehe: el.D, platziert: false });
    }
    return el;
  };

  /* Chemiewelt (Version 55): ein Kolben (Form siehe Kolben oben) mit Einlass- und Auslassrohr.
     Anlauf La, dann das Einlassrohr ab B.u0 links vom Gefäß, das Gefäß um xc, das Auslassrohr
     endet rechts bei −B.u0 wieder auf dem Boden. Die Fahrfläche (h) ist innen der Glasboden mit
     daneben die Bodenlinie der Rohre; das Bild des Laborbodens (hBild) bleibt flach darunter. */
  Gelaende.prototype.baueKolben = function (el, xs, r, p) {
    var BW = this.welt.becken, FLs = BW.fluessigkeiten, formen = BW.arten || ["rund", "dreieck", "flasche"];
    var form = formen[Math.floor(r() * formen.length)], fl = FLs[Math.floor(r() * FLs.length)];
    var g = 0.3, B = { form: form, g: g, fl: fl, nB: 1.45, kolben: true, decke: true }, Ri, d;
    // uW: so weit reicht innen der nutzbare Boden. Das Rohr endet 3,2 m davor, damit auch lange
    // Fahrzeuge beim Herauskommen ganz im Gefäß sind (Rundkolben: Einlass auf halbem Radius).
    if (form === "rund") {
      // Stehkolben: Kugel mit flachem Boden (unten abgeschnitten) – so kommt man auch ohne Anlauf zum Auslass
      B.Rk = 5.4 + 0.7 * r() + 0.25 * p.wild; B.vc = 0.78 * B.Rk;
      B.nTop = B.vc + Math.sqrt(B.Rk * B.Rk - B.nB * B.nB) + 2.3;
      // Das Rohr kommt waagrecht durch die Kugelwand und endet knapp einen Meter über dem Boden:
      // man plumpst hinein (schräg herauszukommen bohrte lange Autos in den gewölbten Boden)
      Ri = B.Rk - g; B.uI = -0.5 * Ri; B.vI = 1.1; B.aI = 0; B.uH = -B.Rk - 0.3;
      B.ysRel = B.vc + 0.25 * Ri; B.bodenTief = g;
    } else if (form === "dreieck") {
      B.wB = 8.6 + 1.2 * r() + 0.4 * p.wild; B.Hk = 7.4 + 0.8 * r(); B.nTop = B.Hk + 2.2;
      d = B.wB - 1.15 * g; B.uW = d - 1.3; B.uI = -(B.uW - 3.2);
      B.vI = g + 0.03; B.aI = 0; B.ysRel = 0.5 * B.Hk; B.bodenTief = g;
    } else {
      B.wF = 7.2 + 1.2 * r() + 0.3 * p.wild; B.hK = 5.8 + 0.8 * r(); B.hS = 1.7; B.nTop = B.hK + B.hS + 1.9;
      B.uW = B.wF - g - 0.6; B.uI = -(B.uW - 3.2);
      B.vI = g + 0.03; B.aI = 0; B.ysRel = 0.78 * B.hK; B.bodenTief = g;
    }
    B.u0 = -(Kolben.breite(B) + 4.2);                                     // Rohr beginnt 4,2 m vor dem Glas
    if (form !== "rund") B.uH = -Kolben.breite(B) - 0.3;                  // schon vor der Wand auf Endhöhe, dann waagrecht hinein
    el.flach = true; el.kolben = true; el.bk = B; el.art = form;
    el.basis = this.rohRauschen(xs);
    el.La = 14;                                   // langer, sanfter Anlauf: niemand soll kurz vor dem Rohr springen
    el.sE = el.La - 2 * B.u0 + 1;
    el.Lflach = el.sE + 2;
    el.Lo = 6;
    for (var it = 0; it < 2; it++) el.Lo = Math.max(6, Math.min(36, Math.abs(this.rohRauschen(xs + el.Lflach + el.Lo) - el.basis) / 0.19));
    el.xe = xs + el.Lflach + el.Lo;
    // Fahrfläche (nur Physik): innen der Glasboden bis zu den Rohrenden ±uE, davor und dahinter
    // die Bodenlinie der Rohre – so stehen auch Anhänger beim Herauskommen auf festem Grund
    var dicht = kolbenRohrDicht(B), ende = dicht[dicht.length - 1];
    B.uE = -ende[0]; B.rohrU = dicht.map(function (q) { return q[0]; }); B.rohrV = dicht.map(function (q) { return q[1] - 0.02; });
    var b = el.basis, xc = xs + el.La - B.u0;
    B.b = b; B.xc = xc; B.xl = xc - B.uE - 1; B.xr = xc + B.uE + 1; B.ys = b + B.ysRel; B.yBoden = b + B.bodenTief;
    B.rimL = B.rimR = b + B.nTop;
    B.strom = fl.strom || 0; B.sprudel = fl.sprudel || 0; B.mixer = fl.mixer ? { x: xc, y: B.yBoden + 1.7, r: 1.35 } : null;
    B.phase = r() * 100; B.drin = false;
    this.becken.push(B);
    // Rohre: Einlass dicht gerechnet, Auslass gespiegelt und rückwärts
    B.hwS = Kolben.halb(B, B.ysRel, g);                                     // halbe Breite des Flüssigkeitsspiegels
    var ein = pfadAusPunkten(dicht), aus = pfadAusPunkten(dicht.slice().reverse().map(function (q) { return [-q[0], q[1]]; }));
    var spanE = Math.max.apply(null, ein.x), spanA = Math.max.apply(null, aus.x), farbe = Math.floor(r() * 1000);
    this.roehren.push({ x: xc + B.u0, y0: b, pfad: ein, L: ein.s[ein.s.length - 1], span: spanE, farbe: farbe, platziert: false,
                        schlauch: true, duenn: ROHR_DUENN, rolle: "rein", zwangBis: xc - B.uE - 1, bremsAus: 5.5, bk: B });
    this.roehren.push({ x: xc - ende[0], y0: b + ende[1], pfad: aus, L: aus.s[aus.s.length - 1], span: spanA, farbe: farbe, platziert: false,
                        schlauch: true, duenn: ROHR_DUENN, rolle: "raus", zwangBis: xc - B.u0, bk: B });
    // wo das Rohr durch die Glaswand geht (Rohrmitte erreicht den Umriss): dort sitzt der Schliff (Grafik)
    var rm = 1.85 * ROHR_DUENN, wS = 0;
    for (var iw = 0; iw < ein.x.length; iw++) {
      var uw = B.u0 + ein.x[iw] - Math.sin(ein.a[iw]) * rm, vw = ein.y[iw] + Math.cos(ein.a[iw]) * rm;
      if (Math.abs(uw) <= Kolben.halb(B, vw, 0)) { wS = ein.s[iw]; break; }
    }
    var RE = this.roehren[this.roehren.length - 2], RA = this.roehren[this.roehren.length - 1];
    RE.wandS = wS; RA.wandS = RA.L - wS; RE.hahnS = 0.9; RA.hahnS = RA.L - 0.9;
    this.sperrzonen.push([xc + B.u0 - 1, xc - B.u0 + 2]);
    this.verdeckt.push([xc + B.u0 + 0.3, xc - B.uE + 0.4]);
    this.verdeckt.push([xc + B.uE - 0.4, xc - B.u0 - 0.3]);
  };

  /* Chemiewelt: Glas oben innen über x (Kolben), sonst Infinity – fahrt.js deckenStoss.
     Mindestens 2,8 m über dem Boden, damit das Auto in den Ecken nicht eingeklemmt wird. */
  Gelaende.prototype.glasDeckeBei = function (x) {
    for (var i = 0; i < this.becken.length; i++) {
      var B = this.becken[i];
      if (!B.kolben || x < B.xc - B.uE || x > B.xc + B.uE) continue;
      var u = x - B.xc;
      return B.b + Math.max(Kolben.decke(B, u), Kolben.boden(B, u) + 2.8);
    }
    return Infinity;
  };

  /* Beitrag eines Elements an der Stelle x (und ob dort steiles Gefälle erlaubt ist) */
  function elementBeitrag(el, x, aus) {
    var s = x - el.xs;
    aus.steilAb = false; aus.steilAuf = false; aus.exakt = false; aus.angleich = null; aus.nurPhysik = false;
    if (s < 0 || x > el.xe) return 0;
    switch (el.typ) {
      case "schanze":
        if (s <= el.L) { var q = s / el.L; return el.H * q * q; }
        aus.steilAb = true;
        return el.H * Math.max(0, 1 - (s - el.L) / el.Ld);
      case "buckel":
        var sn = Math.sin(Math.PI * s / el.P);
        return el.A * sn * sn;
      case "steil":
      case "berg":
        if (s < el.Lu) return el.H * glatt(0, el.Lu, s);
        if (s < el.Lu + el.Lp) return el.H;
        return el.H * (1 - glatt(0, el.Ld, s - el.Lu - el.Lp));
      case "tal":
        if (s < el.Ld) return -el.D * glatt(0, el.Ld, s);
        if (s < el.Ld + el.Lb) return -el.D;
        return -el.D * (1 - glatt(0, el.Lu, s - el.Ld - el.Lb));
      case "sprung":
        if (s <= el.L) { var u = s / el.L; return el.H * u * u; }
        var sf = s - el.L;
        if (sf < el.Lf) {
          if (sf < el.Lk) aus.steilAb = true;
          var kante = el.H * Math.max(0, 1 - sf / el.Lk) * 0.55;   // Abbruchkante: gut die Hälfte fällt sofort
          return kante + (el.H * 0.45 + el.D) * (1 - glatt(0, el.Lf, sf)) - el.D;
        }
        sf -= el.Lf;
        if (sf < el.Lb) return -el.D;
        return -el.D * (1 - glatt(0, el.Lu, sf - el.Lb));
      case "wellen":
        var sw = Math.sin(Math.PI * s / el.P);
        return el.A * sw * sw;
      case "rampe":
        if (s < el.Le) return Math.tan(el.th) * s * s / (2 * el.Le);         // Steigung wächst gleichmäßig
        if (s < el.Lr) { aus.steilAuf = true; return Math.tan(el.th) * (s - el.Le / 2); }
        if (s < el.Lr + el.Lp) return el.H;
        return el.H * (1 - glatt(0, el.Ld, s - el.Lr - el.Lp));
      case "stufe":
        var k = Math.floor(s / el.Ls);
        if (k < el.n) {
          var sk = s - k * el.Ls;
          if (sk < 0.35) aus.steilAuf = true;
          return el.Hs * (k + Math.min(1, sk / 0.35));
        }
        return el.n * el.Hs * (1 - glatt(0, el.Ld, s - el.n * el.Ls));
      case "kuppe":
        if (s < el.x1) return s * el.tU;
        if (s < el.x2) { var dxk = s - el.cx; return el.cy + Math.sqrt(Math.max(0, el.Rc * el.Rc - dxk * dxk)); }
        if (s < el.sB) { aus.steilAb = true; return el.Hap - (s - el.sA) * el.tD; }
        if (s < el.sB + el.Lb) return el.tief;
        return el.tief * (1 - glatt(0, el.Lo, s - el.sB - el.Lb));
      case "looping":
        return 0;                                   // nur ebener Boden – die Kreisbahn selbst steht in loopings
      case "luecke":
        var sl = s - el.La;
        if (sl < 0) return 0;
        if (sl < el.Lk) { var ul = sl / el.Lk; if (ul > 0.6) aus.steilAuf = true; return el.H * ul * ul * (0.4 + 0.6 * ul); }
        sl -= el.Lk;
        if (sl < el.G) {                            // Grube mit steilen Wänden
          if (sl < 3) aus.steilAb = true;
          if (sl > el.G - 1.2) aus.steilAuf = true;
          return sl < 0.6 ? el.H : (sl > el.G - 0.6 ? el.Hl : -el.D);
        }
        sl -= el.G;
        if (sl < el.Lp) { aus.steilAuf = true; return el.Hl; }
        sl -= el.Lp;
        if (sl < el.Lf) return el.Hl * (1 - glatt(0, el.Lf, sl));
        return 0;
      case "band":
        return 0;                                   // nur ebener Boden – das Band selbst steht in baender
      case "wippe":
      case "hochseil":
      case "klapprampe":
      case "wippenkette":
      case "podeste":
        return 0;                                   // ebener Boden – Wippe, Hochseil, Klapprampe stehen in dyn
      case "seil":
        var ss = s - el.La;                         // Grube unter der Brücke (Manege mit Netz)
        if (ss < 0 || ss > el.G) return 0;
        if (ss < 1.2) aus.steilAb = true;
        if (ss > el.G - 1.2) aus.steilAuf = true;
        return ss < 0.6 || ss > el.G - 0.6 ? 0 : -el.D;
      case "scheune":
      case "roehre":
      case "raketenstart":
      case "brandung":
      case "klavier":
      case "equalizer":
        return 0;                                   // nur ebener Boden – Scheune und Röhre stehen in scheunen/roehren
      case "verfolgung":
        for (var ih = 0; ih < el.huegel.length; ih++) {
          var hu = el.huegel[ih], uh = (s - hu.s) / hu.P;
          if (uh > 0 && uh < 1) { var sih = Math.sin(Math.PI * uh); return hu.A * sih * sih; }
        }
        return 0;
      case "pyramide":
        if (s < el.La) return 0;
        if (s < el.sA) return (s - el.La) * el.tU;
        if (s < el.sB) return el.H + 0.35 * Math.sin(Math.PI * (s - el.sA) / el.Lp);
        return Math.max(0, el.H - (s - el.sB) * el.tD);
      case "ladebalken":
        var sl2 = s - el.La;                        // Papierkorb-Grube unter der Ladebalken-Brücke
        if (sl2 < 0 || sl2 > el.G) return 0;
        if (sl2 < 1.2) aus.steilAb = true;
        if (sl2 > el.G - 1.2) aus.steilAuf = true;
        return sl2 < 0.6 || sl2 > el.G - 0.6 ? 0 : -el.D;
      case "portal":
        var sp = s - el.La;                         // Sprungrampe, Firewall-Berg, Landewiese
        if (sp < 0) return 0;
        if (sp < el.Lk) { var qp = sp / el.Lk; return el.Hk * qp * qp; }
        sp -= el.Lk;
        if (sp < el.Ld) { aus.steilAb = true; return el.Hk * (1 - sp / el.Ld); }
        sp = s - el.sF;
        if (sp < 0) return 0;
        if (sp < el.Lu) return el.Hf * glatt(0, el.Lu, sp);
        if (sp < el.Lu + el.Lp) return el.Hf;
        sp -= el.Lu + el.Lp;
        if (sp < el.Ldn) return el.Hf * (1 - glatt(0, el.Ldn, sp));
        return 0;
      case "katapult":
        var sk2 = s - el.La - el.Lc;
        if (sk2 < 0 || sk2 > el.G) return 0;
        if (sk2 < 1.2) aus.steilAb = true;
        if (sk2 > el.G - 1.2) aus.steilAuf = true;
        return sk2 < 0.6 || sk2 > el.G - 0.6 ? 0 : -el.D;
      case "becken":
        if (s < el.La) { aus.angleich = el; return 0; }   // Anlauf: gleichmäßig auf die Höhe des Behälters
        if (s > el.sE) return 0;
        aus.exakt = true;
        if (el.kolben) {                                  // Kolben: innen Glasboden, an den Seiten senkrechte Wand
          var Bk = el.bk, uk = x - Bk.xc, auk = Math.abs(uk);
          if (auk <= Bk.uE) { aus.nurPhysik = true; return Kolben.boden(Bk, uk); }
          if (auk < -Bk.u0) { aus.nurPhysik = true; return Kolben.rohrBoden(Bk, -auk); }
          return 0;
        }
        if (el.art === "rampe" || el.art === "schanze") {
          if (s < el.sL) {
            if (el.art === "rampe") return el.Hr * glatt(el.La, el.La + el.Lr, s);
            var qk = (s - el.La) / el.Lk; return el.Hk * qk * qk;
          }
          if (s < el.sF) return -el.D;
          if (s < el.sF + el.Li) return -el.D + (el.Hr + el.D) * glatt(el.sF, el.sF + el.Li, s);
          if (s < el.sR + 0.6) return el.Hr;
          return el.Hr * (1 - glatt(el.sR + 0.6, el.sE, s));
        }
        if (el.art === "tief") return s >= el.sL && s < el.sR ? -el.D : 0;
        if (s < el.sL) return 0;
        if (s < el.sL + el.Lc) return -el.D * glatt(el.sL, el.sL + el.Lc, s);
        if (s < el.sF) return -el.D;
        return -el.D * (1 - glatt(el.sF, el.sR, s));
      case "schwebe":
        var sz = s - el.La;
        if (sz < 0) return 0;
        if (sz < el.Lk) { var uk = sz / el.Lk; return el.H * uk * uk; }
        sz -= el.Lk;
        if (sz < el.Lz) return el.H - (el.H + el.D) * glatt(0, el.Lz * 0.45, sz);
        sz -= el.Lz;
        return -el.D * (1 - glatt(0, el.Lu, sz));
      case "trampolin":
        var sk = s - el.La;
        if (el.trampKette) { var nk = Math.floor(sk / el.trampKette.ab); if (nk > 0 && nk < el.trampKette.n) sk -= nk * el.trampKette.ab; }
        var st = sk / el.Lt;
        return st > 0 && st < 1 ? el.Ht * Math.sin(Math.PI * st) : 0;
      default: // klippe
        if (s < el.Lu) return el.D * glatt(0, el.Lu, s);
        if (s < el.Lu + el.Lp) return el.D;
        aus.steilAb = true;
        return el.D * Math.max(0, 1 - (s - el.Lu - el.Lp) / el.Ld);
    }
  }

  /* ---------- Höhenprofil berechnen ---------- */
  Gelaende.prototype.erweitereBis = function (xBis) {
    if (this.welt.wolken) { this.erweitereWolken(xBis); return; }
    var p = this.p, dx = this.dx, hilf = { steilAb: false, steilAuf: false };
    var alpha = 0.4;                                   // Tiefpass-Koeffizient pro Abtastschritt
    var tanAuf = Math.tan(p.maxAuf), tanAb = Math.tan(p.maxAb), tanKante = Math.tan(68 * GRAD);
    var tanEben = Math.tan(1.5 * GRAD);

    while (this.xEnde() < xBis || this.h.length === 0) {
      var x = this.x0 + this.h.length * this.dx;

      // neue Bau-Elemente einplanen
      var zielZone = !this.endlos && x > this.ziel - 70;
      if (x >= this.naechstesElement && !zielZone && !this.eigene) {
        var el = this.neuesElement(x);
        this.elemente.push(el);
        if (!this.endlos) this.bauplan.push(el);       // für Analyse und Tests (werkzeuge/)
        this.naechstesElement = el.xe + p.abstand * (0.45 + this.rnd() * 0.9);
      }

      // 1) Rohhöhe
      var start = glatt(8, 45, x);
      var A = p.amp * this.fortschritt(x) * start;
      var roh = this.eigene ? this.eigeneHoehe(x) : this.rohRauschen(x);
      // Loopings und Lückensprünge brauchen ebenen Boden: dort ist das Rauschen eingefroren
      for (var j = 0; j < this.elemente.length; j++) {
        var ef = this.elemente[j];
        if (!ef.flach || x < ef.xs || x > ef.xe) continue;
        if (ef.basis === undefined) ef.basis = this.rohRauschen(ef.xs);
        var m = glatt(ef.xs + ef.Lflach, ef.xe, x);
        roh = ef.basis * (1 - m) + roh * m;
      }
      var steilAb = false, steilAuf = false, exakt = false, angleich = null, bildAbzug = 0;
      for (var i = this.elemente.length - 1; i >= 0; i--) {
        var e = this.elemente[i];
        if (e.xe < x - 1) { this.elemente.splice(i, 1); continue; }
        var beitrag = elementBeitrag(e, x, hilf);
        roh += beitrag;
        if (hilf.nurPhysik) bildAbzug += beitrag;      // Kolben: nur die Fahrfläche, der Laborboden bleibt flach
        if (hilf.steilAb) steilAb = true;
        if (hilf.steilAuf) steilAuf = true;
        if (hilf.exakt) exakt = true;
        if (hilf.angleich) angleich = hilf.angleich;
      }
      if (angleich && !exakt && this.h.length) {      // vor einem Behälter: geradlinig auf seine Höhe, ohne Kante am Anfang (Version 52)
        var rest = angleich.xs + angleich.La - x, hv = this.h[this.h.length - 1];
        this.aus = this.tp1 = this.tp2 = hv + (roh - hv) * Math.min(1, dx / Math.max(dx, rest));
        this.h.push(this.aus);
        if (this.hBild) this.hBild.push(this.aus);
        continue;
      }
      if (exakt) {                                     // Behälter (Chemiewelt): Profil genau so, senkrechte Wände
        this.aus = this.tp1 = this.tp2 = roh;
        this.h.push(roh);
        if (this.hBild) this.hBild.push(roh - bildAbzug);
        continue;
      }

      // 2) Slew-Rate-Begrenzer
      var auf = (steilAuf ? tanKante : tanAuf) * dx, ab = (steilAb ? tanKante : tanAb) * dx;
      if (!this.endlos && x > this.ziel - 14) { auf = ab = tanEben * dx; }
      if (this.h.length === 0) { this.aus = roh; this.tp1 = roh; this.tp2 = roh; }
      this.aus = Math.min(this.aus + auf, Math.max(this.aus - ab, roh));

      // 3) zweifacher Tiefpass
      this.tp1 += alpha * (this.aus - this.tp1);
      this.tp2 += alpha * (this.tp1 - this.tp2);
      this.h.push(this.tp2);
      if (this.hBild) this.hBild.push(this.tp2);
    }
    this.dynAnlegen();
    if (this.brandung.length) this.brandungAnlegen();
    if (this.tanz.length) this.tanzAnlegen();
    this.platziereInhalte(this.xEnde() - 40);
  };

  /* =========================================================================
     MUSIKWELT (Version 75)
     Klavierstraße: ebene Straße aus Tasten. Jede Taste ist eine Note des Liedes, ihre Breite ist
     die Dauer der Note (welt.klavier.meter je Schlag). Wer gleichmäßig fährt, spielt das Lied richtig.
     Equalizer-Straße: stehende Welle, nur vom Ort und der Fahrtzeit abhängig (Geist und Online gleich):
         y(x, t) = Ruhe + A · Rand(x) · (1 + sin(2π·x/L) · sin(ω·t)) / 2
     ========================================================================= */
  Gelaende.prototype.baueKlavier = function (el, xs) {
    var KW = this.welt.klavier, LL = KW.lieder;
    var nr = this.klavierNr = (this.klavierNr || 0) + 1;                       // Endlos: alle Lieder reihum
    var lied = LL[(this.endlos ? Math.floor((nr - 1) / 2) : this.stufe + Math.floor((nr - 1) / 2)) % LL.length], teil = (nr - 1) % lied.teile.length;
    el.flach = true;
    el.La = 10;
    var x = xs + el.La, T = [];
    lied.teile[teil].split(" ").forEach(function (n) {
      var q = n.split(":"), b = (+q[1] || 1) * KW.meter;
      T.push({ x0: x, x1: x + b, note: +q[0], an: -9 });
      x += b;
    });
    this.klaviere.push({ x0: xs + el.La, x1: x, tasten: T, lied: lied.name, teil: teil, i: 0, treffer: 0, begonnen: false, fertig: false });
    el.Lflach = x - xs + 6; el.Lo = 14;
    el.xe = xs + el.Lflach + el.Lo;
  };
  var RAND_TANZ = 7;
  Gelaende.prototype.tanzAnlegen = function () {
    for (var n = 0; n < this.tanz.length; n++) {
      var Z = this.tanz[n];
      if (Z.i0 >= 0 || Z.x1 + 1 > this.xEnde()) continue;
      if (!this.hBild) this.hBild = this.h.slice();
      Z.i0 = Math.ceil((Z.x0 - this.x0) / this.dx); Z.i1 = Math.floor((Z.x1 - this.x0) / this.dx);
      Z.ruhe = this.h.slice(Z.i0, Z.i1 + 1);
    }
  };
  /* Höhe der Säulen über der Straße (tempo = true: ∂y/∂t) */
  Gelaende.prototype.tanzBei = function (x, t, tempo) {
    for (var i = 0; i < this.tanz.length; i++) {
      var Z = this.tanz[i];
      if (x <= Z.x0 || x >= Z.x1) continue;
      var E = this.welt.equalizer, om = E.takt * 2 * Math.PI;
      var A = E.hoehe[this.stufe] / 2 * glatt(0, RAND_TANZ, Math.min(x - Z.x0, Z.x1 - x)), s = Math.sin(2 * Math.PI * (x - Z.x0) / E.laenge);
      return tempo ? A * s * om * Math.cos(om * t) : A * (1 + s * Math.sin(om * t));
    }
    return 0;
  };
  /* Wie brandungSchritt: Boden um das Auto jeden Schritt, weiter weg und die Münzen darauf jeden vierten */
  Gelaende.prototype.tanzSchritt = function (t, x) {
    this.tanzZeit = t;
    this.tanzNr = ((this.tanzNr || 0) + 1) % 4;
    var weit = this.tanzNr === 1, xa = x - (weit ? 45 : 20), xb = x + (weit ? 60 : 12), nah = false, n, i;
    for (n = 0; n < this.tanz.length; n++) {
      var Z = this.tanz[n];
      if (Z.i0 < 0 || Z.x1 < xa || Z.x0 > xb) continue;
      nah = true;
      i = Math.max(Z.i0, Math.floor((xa - this.x0) / this.dx));
      for (var bis = Math.min(Z.i1, Math.ceil((xb - this.x0) / this.dx)); i <= bis; i++) this.h[i] = Z.ruhe[i - Z.i0] + this.tanzBei(this.x0 + i * this.dx, t);
    }
    if (!weit || !nah) return;
    var L = [this.muenzen, this.tanks, this.raketen, this.schilder];
    for (n = 0; n < L.length; n++) for (i = 0; i < L[n].length; i++) {
      var o = L[n][i];
      if (o.x < xa || o.x > xb || o.weg) continue;
      var dy = this.tanzBei(o.x, t);
      if (!dy && o.yRuhe === undefined) continue;
      if (o.yRuhe === undefined) o.yRuhe = o.y;
      o.y = o.yRuhe + dy;
    }
  };

  /* =========================================================================
     SURF-BUCHT (Version 71): Die Autos fahren auf dem Wasser, und die Wellen laufen mit.
     h ist die Wasseroberfläche und wird jeden Schritt um das Auto herum neu berechnet, hBild
     ist der Meeresboden (nur Grafik). Die Welle ist eine reine Funktion von Ort und Fahrtzeit:
         y(x, t) = Ruhe + A · Rand(x) · sin²(π · ((x − c·t)/L mod 1))
     Darum sehen Geist und Online-Rennen dieselben Wellen. Die Oberfläche hebt und senkt sich mit
     ∂y/∂t = −c · ∂y/∂x; das gibt flaechenTempo an die Kontakte weiter (physik.js vFl), sonst würde
     die Welle durch das Auto hindurchlaufen, statt es mitzunehmen.
     ========================================================================= */
  var RAND_MEER = 15;                                        // auf den ersten und letzten 15 m wächst die Welle
  Gelaende.prototype.brandungAnlegen = function () {
    for (var n = 0; n < this.brandung.length; n++) {
      var Z = this.brandung[n];
      if (Z.i0 >= 0 || Z.x1 + 1 > this.xEnde()) continue;
      if (!this.hBild) this.hBild = this.h.slice();
      Z.i0 = Math.ceil((Z.x0 - this.x0) / this.dx); Z.i1 = Math.floor((Z.x1 - this.x0) / this.dx);
      Z.ruhe = this.h.slice(Z.i0, Z.i1 + 1);                    // Wasserspiegel ohne Welle
      for (var i = Z.i0; i <= Z.i1; i++) this.hBild[i] = this.h[i] - this.welt.brandung.tiefe * this.meerBei(this.x0 + i * this.dx) * (0.9 + 0.1 * Math.sin(i * 0.21));
    }
  };
  /* 0 = Strand, 1 = offenes Meer, dazwischen weich */
  Gelaende.prototype.meerBei = function (x) {
    for (var i = 0; i < this.brandung.length; i++) {
      var Z = this.brandung[i];
      if (x > Z.x0 && x < Z.x1) return glatt(0, RAND_MEER, Math.min(x - Z.x0, Z.x1 - x));
    }
    return 0;
  };
  /* Höhe der Welle über dem ruhigen Wasser zur Zeit t */
  Gelaende.prototype.welleBei = function (x, t) {
    var m = this.meerBei(x);
    if (!m) return 0;
    var B = this.welt.brandung, s = Math.sin(Math.PI * (x - B.tempo * t) / B.laenge);
    return B.hoehe * m * s * s;
  };
  /* So schnell [m/s] hebt sich der Boden bei x gerade (∂y/∂t): Wellen der Surf-Bucht, sinkende Wolken.
     Ohne das schwebte das Auto auf einer sinkenden Wolke 2 cm über ihr und galt als „in der Luft“. */
  Gelaende.prototype.flaechenTempo = function (x) {
    if (this.wolken.length) {
      var w = this.wolkeBei(x);
      return !w ? 0 : w.last ? -w.rate : w.sink > 0 ? this.welt.wolken.heben : 0;
    }
    if (this.tanz.length) return this.tanzBei(x, this.tanzZeit || 0, true);
    var m = this.meerBei(x), B = this.welt.brandung;
    return m ? -B.hoehe * m * Math.PI * B.tempo / B.laenge * Math.sin(2 * Math.PI * (x - B.tempo * this.wellenZeit) / B.laenge) : 0;
  };
  /* Wellen um das Auto (Mitte x) zur Fahrtzeit t in h eintragen. Weiter vorn (dort schaut nur der
     Roboter hin) und die schwimmenden Münzen, Kanister und Schilder nur jeden vierten Schritt. */
  Gelaende.prototype.brandungSchritt = function (t, x) {
    this.wellenZeit = t;
    this.wellenNr = ((this.wellenNr || 0) + 1) % 4;
    var weit = this.wellenNr === 1, xa = x - (weit ? 45 : 20), xb = x + (weit ? 60 : 12), nah = false;
    for (var n = 0; n < this.brandung.length; n++) {
      var Z = this.brandung[n];
      if (Z.i0 < 0 || Z.x1 < xa || Z.x0 > xb) continue;
      nah = true;
      var i = Math.max(Z.i0, Math.floor((xa - this.x0) / this.dx)), bis = Math.min(Z.i1, Math.ceil((xb - this.x0) / this.dx));
      for (; i <= bis; i++) this.h[i] = Z.ruhe[i - Z.i0] + this.welleBei(this.x0 + i * this.dx, t);
    }
    if (!weit || !nah) return;
    var L = [this.muenzen, this.tanks, this.raketen, this.schilder];
    for (n = 0; n < L.length; n++) for (i = 0; i < L[n].length; i++) {
      var o = L[n][i];
      if (o.x < xa || o.x > xb || o.weg || !this.meerBei(o.x)) continue;
      if (o.yRuhe === undefined) o.yRuhe = o.y;
      o.y = o.yRuhe + this.welleBei(o.x, t);
    }
  };

  /* =========================================================================
     ZIRKUS: bewegliche Fahrflächen. Die Physik fährt auf h; dort wird über dem Boden (hBild)
     die Brücke bzw. das Wippbrett eingetragen und jeden Schritt neu berechnet.
     ========================================================================= */
  Gelaende.prototype.dynAnlegen = function () {
    for (var n = 0; n < this.dyn.length; n++) {
      var D = this.dyn[n];
      var xa = D.x0 !== undefined ? D.x0 : D.a, xb = D.x1 !== undefined ? D.x1 : D.b;
      if (D.i0 >= 0 || xb + 1 > this.xEnde()) continue;
      if (!this.hBild) this.hBild = this.h.slice();
      D.i0 = Math.max(0, Math.floor((xa - this.x0) / this.dx)); D.i1 = Math.ceil((xb - this.x0) / this.dx);
      D.yA = this.hBild[D.i0]; D.yB = this.hBild[D.i1];
      if (D.typ === "wippe") D.yP = this.hoeheBildBei(D.xp) + D.Hp;
      if (D.typ === "hochseil") { D.yG = this.hoeheBildBei(D.rampe); D.yA = D.yG + D.H; D.yB = D.yA + (D.dH || 0); }
      if (D.typ === "podest") D.yG = this.hoeheBildBei(D.a);
      if (D.typ === "klapp") D.yH = this.hoeheBildBei(D.xh);
      if (D.typ === "laden") {                                   // Brücke reicht, bis der Boden drüben wieder oben ist
        D.yA = this.hoeheBildBei(D.a - 0.5);
        for (; D.b < D.x1 - 0.5 && this.hoeheBildBei(D.b) < D.yA - 0.06; D.b += 0.25);
      }
      this.dynEintragen(D);
    }
  };
  Gelaende.prototype.hoeheBildBei = function (x) {
    var hb = this.hBild || this.h, f = (x - this.x0) / this.dx, i = Math.max(0, Math.min(hb.length - 2, Math.floor(f))), t = f - i;
    return hb[i] * (1 - t) + hb[i + 1] * t;
  };
  /* Fahrfläche der Seilbrücke bei x: gerade Linie zwischen den Ankern, in Ruhe leicht
     durchhängend, unter Last ein „V“ mit der tiefsten Stelle unter dem Auto (Seil mit
     Einzellast), Tiefe d schwingt (dynSchritt) */
  Gelaende.prototype.seilY = function (D, x) {
    var L = D.b - D.a, u = Math.max(0, Math.min(1, (x - D.a) / L));
    var ul = Math.max(0.05, Math.min(0.95, (D.xl - D.a) / L));
    var v = u < ul ? u / ul : (1 - u) / (1 - ul);
    v = 0.75 * v + 0.25 * Math.sin(Math.PI * u);                     // etwas runder
    return D.yA + (D.yB - D.yA) * u - D.ruhe * 4 * u * (1 - u) - D.d * v;
  };
  Gelaende.prototype.wippeY = function (D, x) { return D.yP + (x - D.xp) * Math.tan(D.th); };
  /* Hochseil: Rampe (weich ansteigend), Turm, Seil, Turm – danach geht es senkrecht hinunter */
  Gelaende.prototype.hochseilY = function (D, x) {
    if (x < D.rampe) return null;
    if (D.Lr > 0 && x < D.rampe + D.Lr) { var u = (x - D.rampe) / D.Lr; return D.yG + D.H * u * u * (3 - 2 * u); }
    if (x < D.a) return D.yA;
    if (x > D.b) return x <= D.ende ? D.yB : null;
    return this.seilY(D, x);
  };
  /* Hocker-Springen: Rampe hinauf, dann die Hocker (dazwischen der Boden) */
  Gelaende.prototype.podestY = function (D, x) {
    var R = D.rampe;
    if (x >= R.x0 && x <= R.x1) return D.yG + R.y * (x - R.x0) / (R.x1 - R.x0);
    for (var k = 0; k < D.hocker.length; k++) {
      var P = D.hocker[k];
      // vordere Kante abgeschrägt (0,45 m, 0,35 m tief): ein knapp zu tief ankommendes Rad rollt hinauf
      if (x >= P.x0 && x <= P.x1) return D.yG + P.H - (k > 0 ? 0.35 * Math.max(0, 1 - (x - P.x0) / 0.45) : 0);
    }
    return null;
  };
  Gelaende.prototype.klappY = function (D, x) {
    var c = D.Lk * Math.cos(D.th);
    return x >= D.xh && x <= D.xh + c ? D.yH + (x - D.xh) * Math.tan(D.th) : null;
  };
  Gelaende.prototype.dynEintragen = function (D) {
    for (var i = D.i0; i <= D.i1; i++) {
      var x = this.x0 + i * this.dx, boden = this.hBild[i];
      if (D.typ === "seil") this.h[i] = x > D.a + 0.6 && x < D.b - 0.6 ? this.seilY(D, x) : boden;
      else if (D.typ === "hochseil") { var yh = this.hochseilY(D, x); this.h[i] = yh === null ? boden : Math.max(boden, yh); }
      else if (D.typ === "klapp") { var yk = this.klappY(D, x); this.h[i] = yk === null ? boden : Math.max(boden, yk); }
      else if (D.typ === "podest") { var yp = this.podestY(D, x); this.h[i] = yp === null ? boden : Math.max(boden, yp); }
      else if (D.typ === "laden") this.h[i] = x <= D.front && x < D.b ? Math.max(boden, D.yA) : boden;
      else {
        var c = D.Lw / 2 * Math.cos(D.th);
        this.h[i] = Math.abs(x - D.xp) <= c ? Math.max(boden, this.wippeY(D, x)) : boden;
      }
    }
  };
  /* Ein Schritt: Last (Auto mit Rädern auf der Fläche) → Seil-Tiefe / Wippen-Winkel.
     masse = Gesamtmasse des Autos [kg], xl = Lastpunkt (Mitte der Räder auf der Fläche) */
  Gelaende.prototype.dynSchritt = function (h, fz, melde) {
    var g = this.welt.schwerkraft;
    for (var n = 0; n < this.dyn.length; n++) {
      var D = this.dyn[n];
      if (D.i0 < 0 || D.statisch) continue;
      if (D.typ === "laden") { if (this.ladenSchritt(D, h, fz, melde)) this.dynEintragen(D); continue; }
      var sx = 0, k = 0;
      for (var j = 0; j < fz.raeder.length; j++) {
        var R = fz.raeder[j];
        if (R.kontakt.aktiv && R.kontakt.pen > -0.08 && R.k.x > D.a + 0.3 && R.k.x < D.b - 0.3 &&
            (D.typ !== "hochseil" || R.k.y > D.yA - 2)) { sx += R.k.x; k++; }
      }
      var last = k > 0, xl = last ? sx / k : 0, m = fz.masseGesamt || 250;
      if (D.typ === "klapp") {
        // Klapprampe: J·θ'' = −m·g·r·cos θ + k·(θ0 − θ) − c·θ'. Die Feder hält das leere Brett
        // (und den Anfang der Auffahrt), weiter oben drückt das Auto es herunter.
        var rK = last ? Math.max(0, xl - D.xh) : 0, JK = 40 * D.Lk * D.Lk / 3 + (last ? m * rK * rK : 0);
        var kF = 0.55 * 250 * g * D.Lk * 0.5 / D.th0;
        D.w += ((-(last ? m * g * rK * Math.cos(D.th) : 0) + kF * (D.th0 - D.th)) / JK - 1.2 * D.w) * h;
        D.th += D.w * h;
        if (D.th < 0) { if (D.w < -0.4) melde("wippe", { x: D.xh + D.Lk, staerke: Math.min(1, -D.w / 2) }); D.th = 0; D.w = 0; }
        if (D.th > D.th0) { D.th = D.th0; D.w = Math.min(0, D.w); }
        this.dynEintragen(D);
        continue;
      }
      if (D.typ === "seil" || D.typ === "hochseil") {
        // Seil mit Einzellast: Durchhang ∝ u(1−u); schwer = tiefer. Feder-Dämpfer (≈ 1,1 Hz, ζ 0,18)
        var L = D.b - D.a;
        if (last) D.xl = xl;
        var u = (D.xl - D.a) / L, ziel = last ? D.tief * 4 * u * (1 - u) * Math.min(1.4, Math.pow(m / 250, 0.35)) : 0;
        var om = 2 * Math.PI * 1.1, ze = D.zeta || 0.18;          // Hochseil federt stärker nach (ζ 0,07)
        D.v += (om * om * (ziel - D.d) - 2 * ze * om * D.v) * h;
        D.d += D.v * h;
        if (D.d < -0.3) { D.d = -0.3; D.v = 0; }
        if (Math.abs(D.v) > 0.6 && last && !D.knarz) { D.knarz = true; melde("seil", { x: xl, staerke: Math.min(1, Math.abs(D.v) / 3) }); }
        if (Math.abs(D.v) < 0.2) D.knarz = false;
        if (D.typ === "hochseil") {                                   // vom Hochseil gefallen → „Ins Netz!“
          var C = fz.chassis;
          if (last) D.oben = true;
          else if (D.oben && C.x > D.a && C.x < D.b && C.y < D.yA - 2.2) { D.oben = false; melde("netz", { x: C.x, y: C.y }); }
        }
      } else {
        // Wippe: J·θ'' = −m·g·(x − xp)·cos θ − Dämpfung; Brett 60 kg
        var r = last ? xl - D.xp : 0, J = 60 * D.Lw * D.Lw / 12 + (last ? m * r * r : 0);
        D.w += ((last ? -m * g * r * Math.cos(D.th) : 0) / J - 0.8 * D.w) * h;
        D.th += D.w * h;
        if (D.th > D.thMax || D.th < -D.thMax) {
          if (Math.abs(D.w) > 0.4) melde("wippe", { x: D.xp + Math.sign(D.th) * -D.Lw / 2, staerke: Math.min(1, Math.abs(D.w) / 2) });
          D.th = Math.max(-D.thMax, Math.min(D.thMax, D.th)); D.w = -0.15 * D.w;       // Anschlag: kleiner Rückprall
        }
      }
      this.dynEintragen(D);
    }
  };

  /* Ladebalken-Brücke (Datenwelt): startet, wenn das Auto 24 m davor ist, lädt mit D.v [m/s],
     stockt bei D.stock (Anteil) für D.stockDauer s. Steckt das Auto im Papierkorb darunter,
     wartet der Balken (sonst wüchse die Brücke durch das Auto). true = Fläche geändert. */
  Gelaende.prototype.ladenSchritt = function (D, h, fz, melde) {
    var C = fz.chassis;
    if (D.fertig) return false;
    if (!D.gestartet) {
      if (C.x < D.a - 24 || C.x > D.b) return false;
      D.gestartet = true; melde("ladebalken", { x: D.a, y: D.yA });
    }
    if (C.x > D.a - 1 && C.x < D.b + 1 && C.y < D.yA - 1) return false;       // im Papierkorb: warten
    var anteil = (D.front - D.a) / (D.b - D.a);
    D.stockt = anteil >= D.stock && D.gestockt < D.stockDauer;
    if (D.stockt) { D.gestockt += h; return false; }
    D.front = Math.min(D.b, D.front + D.v * h);
    if (D.front >= D.b) { D.fertig = true; melde("ladebalkenFertig", { x: (D.a + D.b) / 2, y: D.yA }); }
    return true;
  };

  /* =========================================================================
     WOLKENINSELN (welt.wolken)
     Die Strecke besteht aus einzelnen Wolken mit Lücken dazwischen. Man springt von Wolke zu
     Wolke: Liegt die nächste tiefer, reicht Schwung; manche Wolken enden in einer Schanze,
     dann ist die Lücke breiter und die nächste Wolke darf höher liegen. Unter Last sinkt eine
     Wolke (immer schneller) – wer trödelt, liegt bald tiefer als die nächste Wolke und kommt
     nicht mehr hinüber. Leere Wolken steigen langsam wieder auf (wolkenSchritt).
     Lücken: Boden 40 m tiefer, Sperrzone (kein Kanister, kein Ballon-Absetzen) und „verdeckt“
     (keine Münz-Reihen). Wer hineinfällt, den trägt der Ballon auf die nächste Wolke (fahrt.js).
     Die Sprungweiten sind mit einer Referenz-Absprunggeschwindigkeit vRef ausgelegt (Wurf-
     parabel), je Level mit einem größeren Anteil der möglichen Weite.
     ========================================================================= */
  Gelaende.prototype.planeWolke = function () {
    var W = this.welt.wolken, r = this.wolkenRnd, g = this.welt.schwerkraft, st = this.stufe;
    var L = this.wolken, vor = L[L.length - 1];
    if (!vor) {                                            // Start: lange, ruhige Wolke
      L.push(this.neueWolke(this.x0, 85, 0, null));         // reicht bis 45 m hinter den Start
      return;
    }
    var anteil = W.anteil[st];                             // so viel der möglichen Sprungweite wird verlangt
    var schanze = !!vor.schanze;                           // endet die Wolke mit einer Schanze, ist der Sprung weit
    // So tief ist die Wolke gesunken, wenn man sie mit vRef überquert (wer langsamer ist,
    // sinkt tiefer – dann wird der Sprung knapp). Die Sprünge sind ab dieser Höhe ausgelegt.
    var tAuf = (vor.x1 - vor.x0) / W.vRef, sMax = W.sinkMax[st], sb = W.sinkBeschl[st];
    var tVoll = Math.max(0, (sMax - W.sinkStart) / sb);
    var sExp = vor === L[0] ? 0 : (tAuf < tVoll ? W.sinkStart * tAuf + 0.5 * sb * tAuf * tAuf
                                               : W.sinkStart * tVoll + 0.5 * sb * tVoll * tVoll + sMax * (tAuf - tVoll));
    var yAb = vor.y - sExp + (vor.schanze ? vor.schanze.H : 0);   // Absprunghöhe (Lippe)
    var G, y;
    if (schanze) {
      // Absprung mit ≈ 26° von der Lippe; nächste Wolke bis 1,5 m höher als die Lippe
      var dy = 0.2 + 1.6 * r(), v = W.vRef * 0.85, th = 0.42;          // nächste Wolke liegt etwas tiefer als die Lippe
      var vx = v * Math.cos(th), vy = v * Math.sin(th);
      var t = (vy + Math.sqrt(vy * vy + 2 * g * Math.max(-vy * vy / (2 * g) + 0.01, dy))) / g;   // Fallzeit bis dy unter die Lippe
      // Das ganze Auto (≈ 3 m) muss hinter der Kante landen, sonst schlägt das Hinterrad an
      G = Math.max(2.6, anteil * vx * t - W.autoLaenge);
      y = yAb - dy;
    } else {
      var fall = W.fall[0] + (W.fall[1] - W.fall[0]) * r();   // nächste Wolke liegt so viel tiefer
      fall = Math.max(W.fall[0], fall + 0.06 * Math.min(0, yAb));   // tief unten: kleinere Stufen (nie weniger als fall[0])
      var tf = Math.sqrt(2 * fall / g);
      G = Math.max(2.4, anteil * W.vRef * tf - W.autoLaenge);
      y = yAb - fall;
    }
    var len = W.laenge[0] + (W.laenge[1] - W.laenge[0]) * r();
    len *= 1 - 0.12 * st;
    var x0 = vor.x1 + G;
    // Schanzen-Wolken bringen einen wieder nach oben (die nächste liegt nur knapp unter der Lippe);
    // je tiefer man ist, desto öfter kommen sie
    var pS = W.schanzen[st] + Math.min(0.4, Math.max(0, -y - 6) * 0.04);
    var sch = r() < pS ? { L: 7 + 3 * r(), H: 1.3 + 0.8 * r() } : null;
    var w = this.neueWolke(x0, len, y, sch);
    this.sperrzonen.push([vor.x1 - 1.8, x0 + 2.5]);
    this.verdeckt.push([vor.x1 - 0.3, x0 + 0.3]);
    this.lippen.push({ x: vor.x1 - 0.4, hoehe: 1, platziert: false });    // Münz-Bogen über die Lücke
    L.push(w);
    this.wolkeGrund = Math.min(this.wolkeGrund || 0, y);
  };
  Gelaende.prototype.neueWolke = function (x0, len, y, schanze) {
    // Ziel: die letzte Wolke reicht sicher über die Ziellinie hinaus
    if (!this.endlos && x0 + len > this.ziel - 30) { len = Math.max(len, this.ziel + 300 - x0); schanze = null; }
    return { x0: x0, x1: x0 + len, y: y, schanze: schanze, sink: 0, rate: 0, last: false, form: Math.floor(this.wolkenRnd() * 1000) };
  };
  /* Höhe der unbelasteten Wolke w an der Stelle x: Grundhöhe, kleine Puffel, runde Kanten,
     am Ende evtl. die Schanze */
  Gelaende.prototype.wolkenProfil = function (w, x) {
    var s = x - w.x0, e = w.x1 - x, y = w.y + 0.12 * rauschen(x / 2.6, w.form) ;
    if (w.schanze) {
      var a = w.x1 - w.schanze.L - 0.8;
      if (x > a) { var u = Math.min(1, (x - a) / w.schanze.L); y += w.schanze.H * u * u; }
    }
    var R = s < e ? 0.3 : 0.3, d = Math.min(s, e);            // Kanten nur leicht gerundet (sonst taucht die Nase ab / prallt das Rad ab)
    if (d < R && !(s < R && w === this.wolken[0])) y -= R - Math.sqrt(Math.max(0, R * R - (R - d) * (R - d)));
    return y;
  };
  Gelaende.prototype.wolkeBei = function (x) {
    var L = this.wolken;
    for (var i = L.length - 1; i >= 0; i--) { if (x >= L[i].x0) return x <= L[i].x1 ? L[i] : null; }
    return null;
  };
  /* Unterkante, unter der man aus einer Lücke gerettet wird, und das Ende dieser Lücke */
  Gelaende.prototype.wolkenLuecke = function (x) {
    var L = this.wolken;
    for (var i = 0; i < L.length - 1; i++) {
      if (x > L[i].x1 && x < L[i + 1].x0) return { unten: Math.min(L[i].y - L[i].sink, L[i + 1].y - L[i + 1].sink) - 6, ende: L[i + 1].x0 };
    }
    return null;
  };
  Gelaende.prototype.erweitereWolken = function (xBis) {
    while (this.xEnde() < xBis || this.h.length === 0) {
      var x = this.x0 + this.h.length * this.dx;
      while (!this.wolken.length || this.wolken[this.wolken.length - 1].x1 < x + 60) this.planeWolke();
      var w = this.wolkeBei(x);
      if (w) {
        if (w.i0 === undefined) { w.i0 = this.h.length; w.prof = []; }
        var hp = this.wolkenProfil(w, x);
        w.prof.push(hp); w.i1 = this.h.length;
        this.h.push(hp - w.sink);
      } else this.h.push((this.wolkeGrund || 0) - 40);
    }
    this.platziereInhalte(this.xEnde() - 40);
  };
  /* Wolken sinken unter Last und steigen leer wieder auf. belastet = Wolke unter dem Auto
     (oder null). Mit der Wolke bewegen sich Münzen, Kanister und Deko darauf. */
  Gelaende.prototype.wolkenSchritt = function (h, belastet) {
    var W = this.welt.wolken, L = this.wolken, st = this.stufe;
    for (var i = 0; i < L.length; i++) {
      var w = L[i];
      if (w.i0 === undefined) continue;
      var alt = w.sink;
      if (w === belastet && w !== L[0]) {
        w.rate = Math.min(W.sinkMax[st], Math.max(w.rate, W.sinkStart) + W.sinkBeschl[st] * h);
        w.sink += w.rate * h;
      } else {
        w.rate = 0;
        if (w.sink > 0) w.sink = Math.max(0, w.sink - W.heben * h);
      }
      w.last = w === belastet;
      var d = w.sink - alt;
      if (!d) continue;
      for (var k = w.i0; k <= w.i1 && k - w.i0 < w.prof.length; k++) this.h[k] = w.prof[k - w.i0] - w.sink;
      var verschiebe = function (liste) { for (var j = 0; j < liste.length; j++) { var o = liste[j]; if (o.x >= w.x0 && o.x <= w.x1) { o.y -= d; if (o.fuss !== undefined) o.fuss -= d; } } };
      verschiebe(this.muenzen); verschiebe(this.tanks); verschiebe(this.raketen); verschiebe(this.deko); verschiebe(this.schilder);
    }
  };

  /* Rohhöhe aus Rauschen und Trend (ohne Bau-Elemente) */
  Gelaende.prototype.rohRauschen = function (x) {
    var p = this.p, start = glatt(8, 45, x), A = p.amp * this.fortschritt(x) * start;
    return A * (rauschen(x / p.welle, this.s1) + 0.45 * rauschen(x / (p.welle * 0.43), this.s2))
         + p.holperAmp * start * rauschen(x / p.holperWelle, this.s3)
         + p.trend * Math.max(0, x - 8) * start;
  };

  /* Selbst gemalte Strecke: Höhe bei x (Anfang und Ende je 12 m eben) */
  Gelaende.prototype.eigeneHoehe = function (x) {
    var E = this.eigene, L = (E.h.length - 1) * E.dx;
    var f = Math.max(12, Math.min(L - 12, x)) / E.dx, i = Math.min(E.h.length - 2, Math.floor(f)), t = f - i;
    return E.h[i] * (1 - t) + E.h[i + 1] * t;
  };

  /* Datenwelt: liegt x an einer Ladebalken-Brücke (Anfahrt oder Brücke)? */
  Gelaende.prototype.anLadebalken = function (x) {
    for (var i = 0; i < this.dyn.length; i++) { var D = this.dyn[i]; if (D.typ === "laden" && x > D.a - 24 && x < D.b) return true; }
    return false;
  };

  /* Chemiewelt: liegt x über einem Behälter (zwischen den Glaswänden)? */
  Gelaende.prototype.imBecken = function (x) {
    for (var i = 0; i < this.becken.length; i++) if (x > this.becken[i].xl && x < this.becken[i].xr) return true;
    return false;
  };

  /* Chemiewelt: 0 = kein Kolben bei x, 1 = Glasrohr (Ein- oder Auslass), 2 = im Kolben */
  Gelaende.prototype.kolbenTeil = function (x) {
    for (var i = 0; i < this.becken.length; i++) {
      var B = this.becken[i];
      if (!B.kolben) continue;
      var au = Math.abs(x - B.xc);
      if (au <= B.uE) return 2;
      if (au < -B.u0) return 1;
    }
    return 0;
  };

  /* Liegt x in einer Sperrzone (Grube, Looping)? */
  Gelaende.prototype.gesperrt = function (x) {
    for (var i = 0; i < this.sperrzonen.length; i++) if (x > this.sperrzonen[i][0] && x < this.sperrzonen[i][1]) return true;
    return false;
  };

  /* Liegt x unter einer Röhre oder in einer Scheune? Dann Ende der Zone, sonst 0 */
  Gelaende.prototype.verdecktBis = function (x) {
    for (var i = 0; i < this.verdeckt.length; i++) if (x > this.verdeckt[i][0] && x < this.verdeckt[i][1]) return this.verdeckt[i][1];
    return 0;
  };

  /* Röhre: Punkt der Fahrlinie bei Weglänge s (linear zwischen den Abtastpunkten),
     in Weltkoordinaten: {x, y, z, a} */
  Gelaende.prototype.roehrenPunkt = function (R, s, aus) {
    var P = R.pfad, n = P.s.length;
    if (R.y0 === null) R.y0 = this.hoeheBei(R.x);
    var f = Math.max(0, Math.min(n - 1.000001, s / ROEHRE_DS)), i = Math.floor(f), t = f - i;
    // Abtastpunkte liegen fast genau ROEHRE_DS auseinander (nur der Abstieg weicht etwas ab)
    while (i > 0 && P.s[i] > s) i--;
    while (i < n - 2 && P.s[i + 1] < s) i++;
    var d = P.s[i + 1] - P.s[i];
    t = d > 0 ? Math.max(0, Math.min(1, (s - P.s[i]) / d)) : 0;
    aus = aus || {};
    aus.x = R.x + P.x[i] + (P.x[i + 1] - P.x[i]) * t;
    aus.y = R.y0 + P.y[i] + (P.y[i + 1] - P.y[i]) * t;
    aus.z = P.z[i] + (P.z[i + 1] - P.z[i]) * t;
    aus.a = P.a[i] + (P.a[i + 1] - P.a[i]) * t;
    return aus;
  };

  /* Mittelpunkt eines Loopings (der Boden darunter ist eben) */
  Gelaende.prototype.loopMitte = function (L) {
    if (L.yc === null) L.yc = this.hoeheBei(L.xc) + L.R;
    return L.yc;
  };

  /* ---------- Abfragen ---------- */
  Gelaende.prototype.hoeheBei = function (x) {
    var f = (x - this.x0) / this.dx;
    if (f <= 0) return this.h[0];
    var i = Math.floor(f), n = this.h.length;
    if (i >= n - 1) return this.h[n - 1];
    var t = f - i;
    return this.h[i] * (1 - t) + this.h[i + 1] * t;
  };

  /* Höhlendecke [m] über x: höchster Boden in ±fenster (zum Rand hin etwas
     abgeschwächt, damit sie weich verläuft) + abstand + leichte Wellen. Je 1 m
     zwischengespeichert, dazwischen linear. Ohne welt.decke: Infinity. */
  Gelaende.prototype.deckeBei = function (x) {
    if (!this.welt.decke) return Infinity;
    var f = x - this.x0, k = Math.floor(f), t = f - k;
    return this.deckeRoh(k) * (1 - t) + this.deckeRoh(k + 1) * t;
  };
  Gelaende.prototype.deckeRoh = function (k) {
    var c = this.deckeCache || (this.deckeCache = {});
    if (c[k] !== undefined) return c[k];
    var D = this.welt.decke, x = this.x0 + k, m = -Infinity;
    for (var d = -D.fenster; d <= D.fenster; d += 1) m = Math.max(m, this.hoeheBei(x + d) - Math.abs(d) * 0.15);
    var v = m + D.abstand + D.wellig * rauschen(x / 11, this.seed + 77);
    if (x + D.fenster < this.x0 + (this.h.length - 1) * this.dx) {     // Boden dort schon fertig gebaut
      if (++this.deckeAnzahl > 20000) { this.deckeCache = c = {}; this.deckeAnzahl = 0; }
      c[k] = v;
    }
    return v;
  };

  /* Wind [m/s²] an der Stelle x (nur Welten mit welt.wind): > 0 Rückenwind, < 0 Gegenwind.
     Zonen aus glattem Rauschen, kräftig verstärkt und begrenzt → mal Sturm von hinten,
     mal von vorn, dazwischen kurz ruhig. Am Start und kurz vor dem Ziel ist es windstill.
     Nur vom Ort abhängig (nicht von der Zeit) – im Geisterrennen für beide gleich. */
  Gelaende.prototype.windBei = function (x) {
    var W = this.welt.wind;
    if (!W) return 0;
    var n = rauschen(x / W.laenge, this.seed + 91) + 0.4 * rauschen(x / (W.laenge * 0.37), this.seed + 92);
    var v = Math.max(-1, Math.min(1, 1.8 * n + (W.bias || 0)));
    var ruhig = glatt(25, 70, x) * (this.endlos ? 1 : 1 - glatt(this.ziel - 40, this.ziel - 10, x));
    return W.staerke * v * ruhig;
  };

  /* Geschwindigkeit des Förderbands bei x [m/s] (0: kein Band) */
  Gelaende.prototype.bandBei = function (x) {
    var B = this.baender;
    for (var i = 0; i < B.length; i++) {
      // an den Enden steigt das Tempo über 3 m an – ein Sprung würde das Auto aushebeln
      if (x >= B[i].x0 && x <= B[i].x1) return B[i].v * Math.min(1, (x - B[i].x0) / 3, (B[i].x1 - x) / 3);
    }
    return 0;
  };

  /* Glatteis: Reibungsfaktor der Reifen bei x (1 = normal, kleiner = rutschig; 2 m weicher Rand) */
  Gelaende.prototype.eisBei = function (x) {
    var E = this.eisfelder, f = this.welt.eis ? this.welt.eis.faktor : 1;
    for (var i = 0; i < E.length; i++) {
      if (x >= E[i].x0 - 1 && x <= E[i].x1 + 1) return 1 - (1 - f) * Math.min(1, (x - E[i].x0 + 1) / 2, (E[i].x1 + 1 - x) / 2);
    }
    return 1;
  };

  /* Schwerkraft-Faktor bei x (Schwebe-Säulen: f, mit 3 m weichem Rand; sonst 1) */
  Gelaende.prototype.schwereBei = function (x) {
    var Z = this.schwebezonen;
    for (var i = 0; i < Z.length; i++) {
      var z = Z[i];
      if (x > z.x0 - 3 && x < z.x1 + 3) {
        var u = Math.min(1, (x - z.x0 + 3) / 3, (z.x1 + 3 - x) / 3);
        return 1 - (1 - z.f) * u;
      }
    }
    return 1;
  };

  /* Chemiewelt: Behälter, in dessen Flüssigkeit der Punkt (x, y) steckt, sonst null.
     this.beckenU = wie tief (0…1): ab 0,6 m unter dem Spiegel ganz, 0,4 m darüber gar nicht. */
  Gelaende.prototype.beckenBei = function (x, y) {
    var L = this.becken;
    for (var i = 0; i < L.length; i++) {
      var b = L[i];
      if (x < b.xl) return null;
      if (x > b.xr) continue;
      var u = (b.ys - y) + 0.4;
      if (u <= 0) return null;
      this.beckenU = Math.min(1, u);
      return b;
    }
    return null;
  };

  /* Wasserspiegel einer Pfütze bei x, sonst -Infinity */
  Gelaende.prototype.wasserBei = function (x) {
    var P = this.pfuetzen, lo = 0, hi = P.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (P[mid].x1 < x) lo = mid + 1; else hi = mid; }
    return lo < P.length && P[lo].x0 <= x ? P[lo].y : -Infinity;
  };

  /* Pfützen suchen (welt.wasser): In jeder Mulde steht Wasser bis "tiefe" über dem
     tiefsten Punkt – aber nur so hoch, dass die Pfütze höchstens maxBreite breit wird
     und der niedrigere Rand nicht überläuft. Zu flache Mulden (kleine Holper) bleiben
     trocken. Kein Zufall: Strecke, Münzen und Kanister bleiben dieselben. */
  Gelaende.prototype.suchePfuetzen = function (bis) {
    var W = this.welt.wasser;
    if (!W) return;
    var h = this.h, dx = this.dx, x0 = this.x0, n = h.length;
    var iBis = Math.min(n - 2, Math.floor((bis - x0) / dx));
    var iStart = Math.max(this.pfuetzenI, Math.ceil((12 - x0) / dx));
    var maxN = Math.round(W.maxBreite / dx), ende = this.endlos ? Infinity : this.ziel - 25;
    for (var i = Math.max(1, iStart); i <= iBis; i++) {
      if (!(h[i] <= h[i - 1] && h[i] <= h[i + 1])) continue;
      var x = x0 + i * dx;
      if (x > ende) break;
      var tiefe = W.tiefe, l = i, r = i;
      for (; tiefe >= 0.3; tiefe -= 0.05) {
        var L = h[i] + tiefe;
        for (l = i; l > 0 && h[l - 1] < L && i - l <= maxN; l--);
        for (r = i; r < n - 1 && h[r + 1] < L && r - i <= maxN; r++);
        if (r - l <= maxN && l > 0 && r < n - 1) break;
      }
      if (tiefe < 0.3) continue;
      if (r - l < 3 || this.gesperrt(x)) { this.pfuetzenI = r + 1; i = r; continue; }
      // Ränder genau dort, wo der Boden den Wasserspiegel schneidet
      var y = h[i] + tiefe;
      var xl = x0 + (l - 1) * dx + dx * (y - h[l - 1]) / (h[l] - h[l - 1] || 1);
      var xr = x0 + r * dx + dx * (h[r] - y) / (h[r] - h[r + 1] || 1);
      if (xr > ende) break;
      this.pfuetzen.push({ x0: xl, x1: xr, y: y });
      i = r;
      this.pfuetzenI = r + 1;
    }
    this.pfuetzenI = Math.max(this.pfuetzenI, iBis - Math.round(2 * W.maxBreite / dx));
  };

  Gelaende.prototype.steigungBei = function (x) {
    var f = (x - this.x0) / this.dx;
    var i = Math.max(0, Math.min(this.h.length - 2, Math.floor(f)));
    return (this.h[i + 1] - this.h[i]) / this.dx;
  };

  /* Kreis (Rad, Kopf) gegen Streckenzug. Füllt aus = {pen, nx, ny}; true bei (nahem) Kontakt.
     pen > 0: Eindringtiefe, pen < 0: Abstand (spekulativer Kontakt). */
  Gelaende.prototype.kreisKontakt = function (cx, cy, r, rand, aus, ohneLoop) {
    var dx = this.dx, x0 = this.x0, h = this.h, n = h.length;
    var i0 = Math.max(0, Math.floor((cx - r - rand - x0) / dx) - 1);
    var i1 = Math.min(n - 2, Math.ceil((cx + r + rand - x0) / dx) + 1);
    var best = Infinity, qx = 0, qy = 0;
    for (var i = i0; i <= i1; i++) {
      var ax = x0 + i * dx, ay = h[i], bx = ax + dx, by = h[i + 1];
      var ex = bx - ax, ey = by - ay;
      var t = ((cx - ax) * ex + (cy - ay) * ey) / (ex * ex + ey * ey);
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      var px = ax + t * ex, py = ay + t * ey;
      var d2 = (cx - px) * (cx - px) + (cy - py) * (cy - py);
      if (d2 < best) { best = d2; qx = px; qy = py; }
    }
    var boden = this.hoeheBei(cx);
    var d = Math.sqrt(best);
    if (cy < boden || d < 1e-6) {
      // Mittelpunkt unter der Oberfläche (sollte praktisch nie passieren): nach oben schieben
      var s = this.steigungBei(cx), l = Math.sqrt(1 + s * s);
      aus.nx = -s / l; aus.ny = 1 / l;
      aus.pen = r + (boden - cy) / l;
      return true;
    }
    var treffer = d <= r + rand;
    if (treffer) { aus.nx = (cx - qx) / d; aus.ny = (cy - qy) / d; aus.pen = r - d; }
    return (!ohneLoop && this.loopKontakt(cx, cy, r, rand, aus, treffer)) || treffer;
  };

  /* Rad von innen gegen die aktive Looping-Bahn; nimmt den
     tieferen Kontakt, falls schon einer mit dem Boden besteht */
  Gelaende.prototype.loopKontakt = function (cx, cy, r, rand, aus, schonKontakt) {
    var L = this.aktiverLoop;
    if (!L) return false;
    var ycL = this.loopMitte(L), dx = cx - L.xc, dy = cy - ycL, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1e-6) return false;
    var pen = d + r - L.R;
    // weit außerhalb des Rings (z. B. nach Versetzen) ist kein Kontakt
    if (pen < -rand || pen > 1 || (schonKontakt && pen <= aus.pen)) return false;
    aus.nx = -dx / d; aus.ny = -dy / d; aus.pen = pen;
    return true;
  };

  /* Punkt (Karosserie-Ecke) gegen Boden */
  Gelaende.prototype.punktKontakt = function (px, py, rand, aus) {
    var boden = this.hoeheBei(px);
    var s = this.steigungBei(px), l = Math.sqrt(1 + s * s);
    var abstand = (py - boden) / l;
    var treffer = abstand <= rand;
    // Wolkeninseln: An den fast senkrechten Wänden der Lücken wäre der Lot-Abstand winzig, obwohl
    // der Punkt hoch über dem Lückengrund schwebt – dort zählt der senkrechte Abstand
    var wand = (this.wolken && this.wolken.length) || s > 4 || s < -4;                  // fast senkrechte Kante (Wolke, Hochseil-Turm, Rampenende)
    if (treffer && wand && py - boden > rand + 0.05) treffer = false;
    if (treffer && wand && -abstand > 0.2) abstand = -0.2;   // tief in der Wand: nicht wegschleudern, nur sanft herausschieben
    if (treffer) { aus.nx = -s / l; aus.ny = 1 / l; aus.pen = -abstand; }
    return treffer;                                 // die Karosserie streift die Looping-Bahn nicht (nur die Räder fahren darauf)
  };

  /* ---------- Münzen, Kanister, Deko, Schilder ---------- */
  Gelaende.prototype.neueMuenze = function (x, y, wert) {
    this.muenzen.push({ x: x, y: y, wert: wert, weg: false, phase: x * 0.7 });
    if (!this.endlos) this.muenzWertGesamt += wert;
  };

  Gelaende.prototype.neueRakete = function (x) {
    for (var i = 0; i < this.tanks.length; i++) if (Math.abs(this.tanks[i].x - x) < 14) x = this.tanks[i].x + 16;
    var xr = this.tankPlatz(x);
    this.raketen.push({ x: xr, y: Math.max(this.hoeheBei(xr), this.wasserBei(xr)), weg: false });
  };

  Gelaende.prototype.nahAnTank = function (x, abstand) {
    for (var r = this.raketen.length - 1; r >= 0 && r >= this.raketen.length - 2; r--) {
      if (Math.abs(this.raketen[r].x - x) < abstand) return true;
    }
    for (var i = this.tanks.length - 1; i >= 0 && i >= this.tanks.length - 3; i--) {
      if (Math.abs(this.tanks[i].x - x) < abstand) return true;
    }
    return Math.abs(this.naechsterTank - x) < abstand;
  };

  /* Kanister nicht dorthin legen, wo man drüberfliegt (Kuppen, hinter Schanzen).
     Gesucht wird kurz davor (bis 18 m) oder dahinter (bis 6 m) eine flache Stelle
     oder Mulde, wo die Räder sicher am Boden sind. */
  Gelaende.prototype.tankPlatz = function (x) {
    var beste = x, besteWertung = Infinity;
    for (var xp = Math.max(30, x - 18); xp <= x + 6; xp += 1) {
      var kuppe = this.steigungBei(xp - 4) - this.steigungBei(xp + 4);        // > 0: Kuppe, < 0: Mulde
      var w = Math.abs(this.steigungBei(xp)) + 3 * Math.max(0, kuppe + 0.05) +
              1.5 * Math.max(0, this.flughoehe(xp) - 0.6) + 0.004 * Math.abs(xp - x);
      if (this.gesperrt(xp)) w += 50;
      if (w < besteWertung) { besteWertung = w; beste = xp; }
    }
    // Unter einer Röhre oder in einer Scheune: gleich dahinter
    var vb = this.verdecktBis(beste);
    if (vb) return vb + 3;
    // Raumstation: liegt alles in einer Schwebe-Zone, dann gleich hinter ihr Ende
    // (nur dort – in anderen Welten bleiben die Kanister, wo sie immer waren)
    if (this.schwebezonen.length && this.gesperrt(beste)) {
      for (var i = 0; i < this.sperrzonen.length; i++) {
        var z = this.sperrzonen[i];
        if (beste > z[0] && beste < z[1]) return z[1] + 1.5;
      }
    }
    return beste;
  };

  /* So hoch [m] fliegt ein Auto mit typischem Tempo höchstens über die Stelle xp,
     wenn es bis zu 30 m davor abhebt (Wurfparabel ab der Hangneigung). */
  Gelaende.prototype.flughoehe = function (xp) {
    var v = 17, k = this.welt.schwerkraft / (2 * v * v), yp = this.hoeheBei(xp), hoch = 0;
    for (var d = 2; d <= 30; d++) {
      var xl = xp - d, sl = this.steigungBei(xl), yl = this.hoeheBei(xl), q = k * (1 + sl * sl), frei = true;
      for (var e = 1; e < d && frei; e++) frei = yl + sl * e - q * e * e > this.hoeheBei(xl + e) - 0.05;
      if (frei) hoch = Math.max(hoch, yl + sl * d - q * d * d - yp);
    }
    return hoch;
  };

  Gelaende.prototype.platziereInhalte = function (bis) {
    var r = this.rnd, welt = this.welt, ende = this.endlos ? Infinity : this.ziel - 12;
    var g = welt.schwerkraft;
    bis = Math.min(bis, this.endlos ? bis : this.ziel + 120);
    if (bis <= this.platziertBis) return;
    this.suchePfuetzen(bis);

    // Benzinkanister nach Aufwand verteilt: Bergauf kostet jeder Meter mehr Benzin
    // (langsamer und volle Last), bergab weniger. Darum liegen die Kanister am Berg
    // dichter, und jeder Abschnitt verlangt ungefähr gleich viel Benzin.
    // (Im Endlos-Modus werden die Abstände langsam größer.)
    while (this.tankX < bis && this.tankX < ende - 10) {
      var sl = this.wolken.length && this.verdecktBis(this.tankX) ? 0 : this.steigungBei(this.tankX);   // Wolken: die Lückenwände zählen nicht
      var zaeh = this.becken.length && this.imBecken(this.tankX) ? 2 : 1;   // Chemiewelt: in der Brühe kommt man langsamer voran
      var kt = this.becken.length ? this.kolbenTeil(this.tankX) : 0;      // Kolben: im Glasrohr kostet es nichts, in der Brühe viel
      if (kt) { sl = 0; zaeh = kt === 1 ? 0.3 : 2.5; }
      if (this.welt.gelaende.ladebalken && this.anLadebalken(this.tankX)) zaeh = 2.5;   // Datenwelt: Warten und Bremsen vor der Brücke kostet auch
      this.tankRest -= zaeh * this.dx * Math.max(0.4, 1 + 3 * Math.max(0, sl) - 0.6 * Math.max(0, -sl)) / 1.3;
      this.tankX += this.dx;
      if (this.tankRest <= 0) {
        var xt = this.tankPlatz(this.tankX);
        this.tanks.push({ x: xt, y: Math.max(this.hoeheBei(xt), this.wasserBei(xt)), weg: false });   // in der Pfütze schwimmt er
        var zuwachs = this.endlos ? 1 + xt / FF.CONFIG.endlos.tankZuwachsStrecke : 1;
        this.tankRest = this.tankAbstand * (0.88 + 0.24 * r()) * zuwachs;
        this.tankX = xt;                           // Aufwand zählt ab dem neuen Kanister
      }
      this.naechsterTank = this.tankX + this.tankRest / 2;
    }

    // Raketen-Kanister (Boost)
    if (this.endlos) {
      while (this.naechsteRakete < bis) {
        this.neueRakete(this.naechsteRakete);
        this.naechsteRakete += FF.CONFIG.regeln.extras.raketenAbstandEndlos;
      }
    } else {
      while (this.raketenPlan.length && this.raketenPlan[0] < bis) this.neueRakete(this.raketenPlan.shift());
    }

    // Münz-Reihen entlang des Bodens
    while (this.naechsteMuenze < bis && this.naechsteMuenze < ende) {
      var xm = this.naechsteMuenze;
      if (this.nahAnTank(xm, 9)) { this.naechsteMuenze += 10; continue; }
      var vbm = this.verdecktBis(xm) || this.verdecktBis(xm + 8);
      if (vbm) { this.naechsteMuenze = Math.max(xm + 3, vbm + 3); continue; }   // unter der Röhre / in der Scheune fährt man nicht
      // Auf einer Kuppe (Steigung kippt von bergauf nach bergab) liegt die Reihe als
      // Bogen in der Luft – die erwischt nur, wer mit Schwung drüberhüpft.
      var kuppe = this.steigungBei(xm - 3) - this.steigungBei(xm + 7) > 0.28;
      var gold = !kuppe && r() < 0.2;
      var anzahl = gold ? 3 : 5 + Math.floor(r() * 3);
      var wert = gold ? 25 : (kuppe ? 10 : 5);
      for (var k = 0; k < anzahl; k++) {
        var x = xm + k * 1.2;
        var hoch = kuppe ? 1.2 + 1.7 * Math.sin(Math.PI * (k + 0.5) / anzahl) : 1.0;
        this.neueMuenze(x, this.hoeheBei(x) + hoch, wert);
      }
      this.naechsteMuenze += anzahl * 1.2 + this.muenzAbstand * (0.6 + 0.8 * r());
    }

    // Münz-Bögen hinter Schanzen (Wurfparabel) – nur für Mutige!
    for (var i = 0; i < this.lippen.length; i++) {
      var lp = this.lippen[i];
      if (lp.platziert || lp.x > bis - 30) continue;
      lp.platziert = true;
      if (lp.x > ende - 20) continue;
      var y0 = this.hoeheBei(lp.x) + 0.9;
      var wink = Math.atan(this.steigungBei(lp.x - 0.8));
      var v0 = Math.min(11, Math.sqrt(2 * g * 4.5) / Math.max(0.3, Math.sin(wink + 0.15)));
      var vx = v0 * Math.cos(wink + 0.1), vy = v0 * Math.sin(wink + 0.1);
      var tGipfel = vy / g, n = 0;
      for (var t = 0.18; n < 7; t += 1.3 / v0) {
        var px = lp.x + vx * t, py = y0 + vy * t - 0.5 * g * t * t;
        if (py < this.hoeheBei(px) + 1.0) break;
        var spitze = Math.abs(t - tGipfel) < 0.65 / v0 && r() < 0.6;
        this.neueMuenze(px, py, spitze ? 100 : 25);
        n++;
      }
    }

    // Objekte auf der Strecke (Glasblöcke, Bausteine, Säulen): eigener Zufall aus der Position,
    // damit Münzen und Kanister gleich bleiben; nur auf flachem Boden, nie in Sperrzonen
    var OB = welt.objekte;
    while (OB && this.objektX < bis - 10 && this.objektX < ende - 25) {
      var xo = this.objektX, ho = hash01(Math.round(xo * 7), this.seed + 61), ho2 = hash01(Math.round(xo * 7), this.seed + 62);
      var saeule = OB.saeule && ho2 < OB.saeule;
      this.objektX += OB.abstand * (0.55 + 0.9 * ho) * (saeule ? 1.6 : 1);
      var flach = Math.abs(this.steigungBei(xo - 1)) < 0.3 && Math.abs(this.steigungBei(xo + 1)) < 0.3;
      if (!flach || this.gesperrt(xo) || this.wasserBei(xo) > -Infinity || this.nahAnTank(xo, 5) || this.eisBei(xo) < 1) continue;
      var art = saeule ? "saeule" : OB.art, ob = { x: xo, y: this.hoeheBei(xo), art: art, kaputt: false, v: Math.floor(ho2 * 1000) };
      if (art === "glas") { ob.form = ["block", "kugel", "turm"][Math.floor(ho * 3)]; ob.b = 0.9 + 0.6 * ho2; ob.h = ob.form === "turm" ? 1.8 + ho : 0.9 + 0.6 * ho; }
      else if (art === "stein") { ob.b = 0.7 + 0.5 * ho2; ob.h = 0.38 * (1 + Math.floor(ho * 3)); }
      else if (art === "lebkuchen") { ob.b = 2.5 + 0.7 * ho2; ob.h = 1.7 + 0.4 * ho; ob.v = Math.floor(ho2 * 1000); }   // Lebkuchenhaus
      else { ob.b = 1.3; ob.h = 3.6 + 1.6 * ho; }                    // Säule
      this.objekte.push(ob);
    }

    // Glatteis (welt.eis): eigener Zufall aus der Position, nur auf ebenem Boden ohne Pfütze, Tank oder Objekt,
    // nie vor dem ersten Hindernis (vonLevel: Level 1 ist noch ohne Eis)
    var EI = welt.eis;
    while (EI && this.eisX < bis - 45 && this.eisX < ende - 40) {
      var xe = this.eisX, he = hash01(Math.round(xe * 7), this.seed + 91), he2 = hash01(Math.round(xe * 7), this.seed + 92);
      this.eisX += EI.abstand * (0.6 + 0.8 * he) * [2.2, 1.2, 0.75, 0.5][this.stufe];   // Level 1: seltener, Level 4: öfter (später ist der Boden selten flach genug)
      if (this.stufe < (EI.vonLevel || 0)) continue;
      var le = EI.laenge[0] + (EI.laenge[1] - EI.laenge[0]) * he2, ok = false;
      // vom Wunschplatz aus bis 70 m weiter nach einem ebenen Stück suchen (Steigung ≤ 18 %, nie bei Pfütze, Tank, Objekt)
      for (var vs = 0; vs <= 70 && !ok; vs += 2) {
        var xa = xe + vs; ok = true;
        for (var xq = xa - 3; xq <= xa + le + 3 && ok; xq += 1.5) {
          if (Math.abs(this.steigungBei(xq)) > 0.18 || this.gesperrt(xq) || this.wasserBei(xq) > -Infinity || this.nahAnTank(xq, 3)) ok = false;
        }
        for (var oe = 0; oe < this.objekte.length && ok; oe++) if (this.objekte[oe].x > xa - 4 && this.objekte[oe].x < xa + le + 4) ok = false;
        if (ok) { xe = xa; }
      }
      if (!ok) continue;
      this.eisfelder.push({ x0: xe, x1: xe + le, x: xe });
      this.eisX = Math.max(this.eisX, xe + le + 14);
    }

    // Röhren: Münzen entlang der Fahrlinie (man fährt sicher hindurch), am höchsten Punkt ein Stern
    for (i = 0; i < this.roehren.length; i++) {
      var Rr = this.roehren[i];
      if (Rr.platziert || Rr.x + Rr.span > bis - 5) continue;
      Rr.platziert = true;
      if (Rr.duenn) {                                 // Kolben: keine Münzen im kurzen Rohr, dafür ein Bogen in der Flüssigkeit
        var Bm = Rr.bk;
        if (Rr.rolle === "rein") for (var km = 0; km < 5; km++) {
          var um = Bm.uI + 1.6 + (-2 * Bm.uI - 3.2) * km / 4, vm = Kolben.boden(Bm, um) + 1.2 + 1.3 * Math.sin(Math.PI * km / 4);
          this.neueMuenze(Bm.xc + um, Bm.b + Math.min(vm, Bm.ysRel - 0.6), km === 2 ? 10 : 5);
        }
        continue;
      }
      var Pf = Rr.pfad, oben = 0, q = {};
      for (var j0 = 1; j0 < Pf.y.length; j0++) if (Pf.y[j0] > Pf.y[oben]) oben = j0;
      for (var sr = 7; sr < Rr.L - 6; sr += 6.5) {
        this.roehrenPunkt(Rr, sr, q);
        this.neueMuenze(q.x - Math.sin(q.a) * 1.0, q.y + Math.cos(q.a) * 1.0, 5);
      }
      this.roehrenPunkt(Rr, Pf.s[oben], q);
      this.neueMuenze(q.x - Math.sin(q.a) * 1.0, q.y + Math.cos(q.a) * 1.0, 25);
    }

    // Obst (welt.obst): eigener Zufall aus der Position, auf ebenem Boden, wo man nicht drüberfliegt
    var OS = welt.obst;
    while (OS && this.obstX < bis - 5 && this.obstX < ende - 15) {
      var xf = this.obstX, hf = hash01(Math.round(xf * 7), this.seed + 81), hf2 = hash01(Math.round(xf * 7), this.seed + 82);
      this.obstX += OS.abstand * (0.6 + 0.8 * hf);
      var eben = Math.abs(this.steigungBei(xf - 1)) < 0.35 && Math.abs(this.steigungBei(xf + 1)) < 0.35;
      if (!eben || this.gesperrt(xf) || this.verdecktBis(xf) || this.wasserBei(xf) > -Infinity || this.nahAnTank(xf, 5) || this.flughoehe(xf) > 1.0) {
        this.obstX = xf + 4 + 6 * hf2;                          // gleich dahinter nochmal versuchen
        continue;
      }
      this.obst.push({ x: xf, y: this.hoeheBei(xf) + 0.95, art: Math.floor(hf2 * 7), weg: false });
    }

    // Superheldenwelt: Telefonzellen und Kätzchen auf ebenem Boden, eigener Zufall
    var HE = welt.held;
    while (HE && this.zelleX < bis - 5 && this.zelleX < ende - 25) {
      var xz = this.zelleX, hz = hash01(Math.round(xz * 5), this.seed + 95);
      var ebenZ = Math.abs(this.steigungBei(xz - 1.5)) < 0.2 && Math.abs(this.steigungBei(xz + 1.5)) < 0.2;
      if (!ebenZ || this.gesperrt(xz) || this.verdecktBis(xz) || this.flughoehe(xz) > 0.6 || this.nahAnTank(xz, 6)) { this.zelleX = xz + 5; continue; }
      this.zellen.push({ x: xz, benutzt: false });
      this.zelleX = xz + HE.zelle.abstand * (0.75 + 0.5 * hz);
    }
    while (HE && this.katzeX < bis - 5 && this.katzeX < ende - 15) {
      var xk = this.katzeX, hk = hash01(Math.round(xk * 5), this.seed + 96);
      var ebenK = Math.abs(this.steigungBei(xk - 1)) < 0.3 && Math.abs(this.steigungBei(xk + 1)) < 0.3;
      if (!ebenK || this.gesperrt(xk) || this.verdecktBis(xk) || this.flughoehe(xk) > 1.0 || this.nahAnTank(xk, 4) ||
          this.zellen.some(function (z) { return Math.abs(z.x - xk) < 8; })) { this.katzeX = xk + 4; continue; }
      this.katzen.push({ x: xk, y: this.hoeheBei(xk) + 0.7, weg: false });
      this.katzeX = xk + HE.katze.abstand * (0.6 + 0.8 * hk);
    }

    // Umdreh-Tore (Kopfüberwelt): das erste gleich nach dem Start, dann alle 130–200 m
    var KU = welt.kopfueber;
    while (KU && this.torX < bis && this.torX < ende - 30) {
      var xt = this.torX;
      if (this.gesperrt(xt)) { this.torX += 5; continue; }
      this.tore.push({ x: xt, durch: false });
      this.torX += KU.abstand + KU.streuung * hash01(Math.round(xt), this.seed + 91);
    }

    // Geister (nur Grafik und Klang): alle ~40–70 m einer, eigener Zufall
    while (welt.spuk && this.spukX < bis && this.spukX < ende - 20) {
      this.spuk.push({ x: this.spukX, gesehen: false, v: Math.floor(hash01(Math.round(this.spukX), this.seed + 71) * 1000) });
      this.spukX += 40 + 30 * hash01(Math.round(this.spukX), this.seed + 72);
    }

    // Kopieren-Einfügen-Portale: Münzbogen zum Ring hin, hinter dem Einfügen-Ring eine Münzspur
    for (i = 0; i < this.portale.length; i++) {
      var po = this.portale[i];
      if (po.platziert || po.x2 > bis - 40) continue;
      po.platziert = true;
      if (po.x2 > ende - 30) continue;
      var vxp = po.vRing * 0.93, vyp = po.vRing * 0.37, yl = po.y1 - 1.3, tp2 = 1.2 * vyp / g;
      for (var kq = 1; kq <= 3; kq++) { var tq = (6.5 / vxp) * kq / 4; this.neueMuenze(po.lippe + vxp * tq, yl + vyp * tq - 0.5 * g * tq * tq + 0.3, 10); }
      for (var kr = 1; kr <= 5; kr++) { var tr = 0.12 * kr; this.neueMuenze(po.x2 + 13 * tr, po.y2 + 0.2 + 1.5 * tr - 0.5 * g * tr * tr, kr === 3 ? 100 : 10); }
    }

    // Katapulte: Münzen entlang der Flugbahn, oben ein Diamant
    for (i = 0; i < this.katapulte.length; i++) {
      var kp = this.katapulte[i];
      if (kp.platziert || kp.x > bis - 60) continue;
      kp.platziert = true;
      if (kp.x > ende - 40) continue;
      var vxk = kp.v * Math.cos(kp.winkel), vyk = kp.v * Math.sin(kp.winkel), yk = this.hoeheBei(kp.x) + 1.6, tg = vyk / g;
      for (var kk = 1; kk <= 7; kk++) { var tk = tg * 2 * kk / 8; this.neueMuenze(kp.x + vxk * tk, yk + vyk * tk - 0.5 * g * tk * tk, kk === 4 ? 100 : 10); }
    }

    // Riesenraketen (Silvesterwelt): Münzen auf der Bahn, die die Rakete ohne Lenken fliegt, am
    // Ende ein Diamant. Wer lenkt, holt sie trotzdem, wenn er die Nase ruhig hält.
    for (i = 0; i < this.startrampen.length; i++) {
      var sr = this.startrampen[i], HR = welt.himmelsrakete;
      if (sr.platziert || sr.x > bis - 70) continue;
      sr.platziert = true;
      if (!HR || sr.x > ende - 60) continue;
      var wr = HR.winkel * Math.PI / 180, yr = this.hoeheBei(sr.x) + 1.1;
      for (var kr2 = 1; kr2 <= 6; kr2++) {
        var srr = HR.tempo * HR.dauer * (0.18 + 0.13 * kr2);
        this.neueMuenze(sr.x + 1 + srr * Math.cos(wr), Math.min(yr + srr * Math.sin(wr), yr + HR.maxHoehe - 1), kr2 === 6 ? 100 : 10);
      }
    }

    // Hüpfpilze: Münzen steigen über dem Hut auf (früh im Flug liegen alle Flugbahnen
    // nah beieinander – egal wie schnell man kommt), oben ein Stern
    for (i = 0; i < this.trampoline.length; i++) {
      var tp = this.trampoline[i];
      if (tp.platziert || tp.x1 > bis - 30) continue;
      tp.platziert = true;
      if (tp.x1 > ende - 20) continue;
      var xm0 = (tp.x0 + tp.x1) / 2 + 0.8, ym0 = this.hoeheBei(xm0) + 1.3;
      for (var kt = 0; kt < 5; kt++) {
        var tt = 0.12 + kt * 0.14;
        this.neueMuenze(xm0 + 9 * tt, ym0 + tp.v * tt - 0.5 * g * tt * tt, kt === 4 ? 25 : 10);
      }
    }

    // Pyramiden: auf der goldenen Spitze liegt immer ein Diamant, an der Flanke hinauf Goldmünzen
    for (i = 0; i < this.pyramiden.length; i++) {
      var py = this.pyramiden[i];
      if (py.platziert || py.x1 > bis - 5) continue;
      py.platziert = true;
      py.y = this.hoeheBei(py.x0 - 1);
      this.neueMuenze((py.xa + py.xb) / 2, this.hoeheBei((py.xa + py.xb) / 2) + 1.4, 100);
    }

    // Schwebe-Säulen: Münzen hoch oben im Bogen, in der Mitte ein Diamant
    for (i = 0; i < this.schwebezonen.length; i++) {
      var zs = this.schwebezonen[i];
      if (zs.platziert || zs.x1 > bis - 20) continue;
      zs.platziert = true;
      if (zs.x1 > ende - 15) continue;
      var yb = this.hoeheBei(zs.x0 + 1);
      for (var kz = 0; kz < 7; kz++) {
        var uz = (kz + 0.5) / 7, xz = zs.x0 + 3 + (zs.x1 - zs.x0 - 6) * uz;
        this.neueMuenze(xz, yb + 3 + 4 * Math.sin(Math.PI * uz), kz === 3 ? 100 : 10);
      }
    }

    // Große 100er-Münze auf manchem Gipfel
    for (i = 0; i < this.gipfel.length; i++) {
      var gp = this.gipfel[i];
      if (gp.platziert || gp.x > bis) continue;
      gp.platziert = true;
      if (gp.x < ende - 10 && r() < 0.65 && !this.nahAnTank(gp.x, 4)) {
        this.neueMuenze(gp.x, this.hoeheBei(gp.x) + 1.4, 100);
      }
    }

    // Deko (Bäume, Blumen …) – reine Kulisse
    while (this.naechsteDeko < bis) {
      var xd = this.naechsteDeko;
      var wahl = Math.floor(r() * welt.deko.length);
      if (wahl === this.letzteDeko) wahl = (wahl + 1) % welt.deko.length;   // nie zweimal dasselbe hintereinander
      this.letzteDeko = wahl;
      var teile = welt.deko[wahl].split(":");
      var groesse = (+teile[1] || 1.2) * (0.8 + 0.4 * r());
      r();                         // ehemals Neigung – Zufallsfolge bleibt gleich, Strecken unverändert
      // Requisiten ("@art") aus requisiten.js: Variante und Beiwerk aus der Position (eigener Zufall,
      // damit Münzen und Kanister der Level gleich bleiben)
      var h1 = hash01(Math.round(xd * 10), this.seed + 3), h2 = hash01(Math.round(xd * 10), this.seed + 4);
      var typ = teile[0].charAt(0) === "@" ? teile[0].slice(1) : null;
      var spiegeln = r() < 0.5, nass = this.wasserBei(xd) > this.hoeheBei(xd) - 0.05;
      if (welt.wolken && (!this.wolkeBei(xd) || !this.wolkeBei(xd + 1) || !this.wolkeBei(xd - 1))) { this.naechsteDeko += 2 + r() * 3; continue; }   // nicht über der Lücke
      if (this.tanz.length && this.tanz.some(function (T) { return xd > T.x0 - 1.5 && xd < T.x1 + 1.5; })) { this.naechsteDeko += 3 + r() * 7; continue; }   // Musikwelt: nichts auf den tanzenden Säulen
      if (this.brandung.length && this.meerBei(xd) > 0) {              // Meer: Bojen, Boote und Bälle schwimmen auf den Wellen (grafik.js)
        var sd = welt.brandung.deko[Math.floor(h1 * 977) % welt.brandung.deko.length].split(":");
        if (this.meerBei(xd) > 0.6) this.deko.push({ x: xd, y: this.hoeheBei(xd), emoji: sd[0].charAt(0) === "@" ? null : sd[0], typ: sd[0].charAt(0) === "@" ? sd[0].slice(1) : null,
          variante: Math.floor(h2 * 1000), groesse: +sd[1] * (0.85 + 0.3 * h2), spiegeln: spiegeln, meer: this.hoeheBei(xd) });
        this.naechsteDeko += 9 + r() * 12;
        continue;
      }
      if (nass) {
        // In der Pfütze steht kein Baum – dort schwimmt ab und zu eine Ente (im Matsch: ein Schwein suhlt sich)
        var tier = welt.wasser.tier, gt = tier ? 0.95 : 0.75;
        if (h1 < 0.45) this.deko.push({ x: xd, y: this.wasserBei(xd), fuss: this.wasserBei(xd) - (tier ? 0.3 : 0.12), emoji: tier || "🦆", typ: null, variante: 0,
                                        groesse: gt, spiegeln: spiegeln, schwimmt: true });
        this.naechsteDeko += 3 + r() * 7;
        continue;
      }
      // "Emoji:Größe:Höhe" – schwebt so hoch über dem Boden (Fische, Bienen …)
      this.deko.push({ x: xd, y: this.hBild ? this.hoeheBildBei(xd) : this.hoeheBei(xd), emoji: typ ? null : teile[0], typ: typ, variante: Math.floor(h1 * 1000),   // Zirkus: am Manegenboden, nicht auf Seil/Rampe
                       groesse: groesse, spiegeln: spiegeln, hoch: teile[2] ? +teile[2] * (0.8 + 0.4 * h2) : 0 });
      if (welt.beiwerk && welt.beiwerk.length && h2 < 0.35) {            // kleines Beiwerk daneben (Gras, Steinchen …)
        var bw = welt.beiwerk[Math.floor(h1 * 7919) % welt.beiwerk.length].split(":"), xb = xd + (h2 < 0.17 ? -1 : 1) * (0.8 + h2 * 3);
        if (!(this.brandung.length && this.meerBei(xb) > 0) && !(this.wasserBei(xb) > this.hoeheBei(xb) - 0.05)) this.deko.push({ x: xb, y: this.hoeheBei(xb), emoji: null, typ: bw[0].slice(1), variante: Math.floor(h2 * 1000),
                         groesse: (+bw[1] || 0.4) * (0.7 + h1 * 0.6), spiegeln: h1 < 0.5 });
      }
      this.naechsteDeko += 3 + r() * 7;
    }

    // Meter-Schilder
    while (this.naechstesSchild < bis && this.naechstesSchild < (this.endlos ? Infinity : this.ziel - 20)) {
      var xs = this.naechstesSchild;
      if (welt.wolken && this.verdecktBis(xs - 1)) xs = this.verdecktBis(xs - 1) + 2.5;
      this.schilder.push({ x: xs, y: this.hoeheBei(xs), text: this.naechstesSchild + " m" });
      this.naechstesSchild += 100;
    }

    this.muenzen.sort(function (a, b) { return a.x - b.x; });
    this.platziertBis = bis;
  };

  /* Altes Zeug im Endlos-Modus wegräumen (spart Speicher) */
  Gelaende.prototype.aufraeumen = function (xHinten) {
    if (!this.endlos) return;
    function filter(liste) {
      var i = 0;
      while (i < liste.length && liste[i].x < xHinten) i++;
      if (i > 0) liste.splice(0, i);
    }
    filter(this.muenzen); filter(this.tanks); filter(this.raketen); filter(this.deko); filter(this.schilder);
    filter(this.objekte); filter(this.eisfelder); filter(this.spuk); filter(this.obst); filter(this.tore); filter(this.zellen); filter(this.katzen);
    while (this.scheunen.length && this.scheunen[0].x1 < xHinten) this.scheunen.shift();
    while (this.wolken.length > 3 && this.wolken[1].x1 < xHinten - 60) this.wolken.shift();
    while (this.dyn.length && this.dyn[0].b < xHinten) this.dyn.shift();
    while (this.reifen.length && this.reifen[0].x < xHinten) this.reifen.shift();
    while (this.brandung.length && this.brandung[0].x1 < xHinten) this.brandung.shift();
    while (this.klaviere.length && this.klaviere[0].x1 < xHinten - 20) this.klaviere.shift();
    while (this.tanz.length && this.tanz[0].x1 < xHinten) this.tanz.shift();
    while (this.jagden.length && this.jagden[0].x1 < xHinten - 40) this.jagden.shift();
    while (this.pyramiden.length && this.pyramiden[0].x1 < xHinten) this.pyramiden.shift();
    while (this.portale.length && this.portale[0].x2 < xHinten) this.portale.shift();
    while (this.startrampen.length && this.startrampen[0].x < xHinten) this.startrampen.shift();
    while (this.roehren.length && this.roehren[0].x + this.roehren[0].span < xHinten) this.roehren.shift();
    while (this.becken.length && this.becken[0].xr < xHinten) this.becken.shift();
    var n = 0;
    while (n < this.pfuetzen.length && this.pfuetzen[n].x1 < xHinten) n++;
    if (n > 0) this.pfuetzen.splice(0, n);
  };

  FF.Gelaende = Gelaende;
  FF.Kolben = Kolben;
  FF.zufallsQuelle = zufallsQuelle;
  FF.rauschen = rauschen;
})();
