/* ===========================================================================
   Fiete Flitzer – Feuerwerk (feuerwerk.js), Silvesterwelt seit Version 67
   ---------------------------------------------------------------------------
   Alles, was in der Silvesterwelt leuchtet und knallt, nur Grafik und Klang:
     • Raketen und Sterne in der Welt (Meter, wie die Partikel): steigen auf,
       platzen in eine von mehreren Bombenarten, die Sterne werden von der Luft
       gebremst (v·e^(−k·t)), sinken und verglühen. Gemalt mit "lighter", damit
       sich überlappende Funken aufhellen wie echtes Licht.
     • Fernes Feuerwerk über der Stadt im Hintergrund (Bildpunkte, kleine Parallaxe).
     • Kulisse "silvesterstadt" mit Turmuhr, die bis zum Ziel auf 0:00 läuft.
     • Startrampe mit Riesenrakete, Rakete auf dem Auto, Fallschirm, Feuerwerks-Batterie
       als Trampolin.
   Die Spielregeln (wann wie viele Raketen, Münzen, Ritt) stehen in fahrt.js. Hier wird
   Math.random benutzt: Das Feuerwerk muss im Geisterrennen nicht gleich aussehen.
   ===========================================================================*/
(function () {
  "use strict";
  var FF = window.FF = window.FF || {};
  var H = FF.Grafik.hilfe, sx = H.sx, sy = H.sy;

  // [Kern, Ausklang]: Sterne leuchten erst in der Kernfarbe, zum Ende in der zweiten
  var FARBEN = [["#ff4d6d", "#ffb3c4"], ["#ffd23f", "#fff0a6"], ["#4fc3ff", "#c8eeff"], ["#6dff8a", "#d8ffe0"],
                ["#c77dff", "#ecd6ff"], ["#ff8a3c", "#ffd7b5"], ["#ff5fd2", "#ffd0f3"], ["#ffffff", "#e8f0ff"]];
  var GOLD = ["#ffc35a", "#ffe9b0"], SILBER = ["#eef4ff", "#b8c8ff"];
  var MAX_FUNKEN = 650, MAX_FERN = 220;
  var G_STERN = 2.6;                  // Sterne sind leicht und werden stark gebremst: sinken langsam [m/s²]
  var G_RAKETE = 13;                  // Raketen werden schnell langsamer (Schub aus, Luft bremst) [m/s²]

  function zufall(a, b) { return a + Math.random() * (b - a); }
  function wahl(L) { return L[Math.floor(Math.random() * L.length)]; }
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  var rgbCache = {};
  function mischRgb(a, b, u) {
    var A = rgbCache[a] || (rgbCache[a] = rgb(a)), B = rgbCache[b] || (rgbCache[b] = rgb(b));
    return "rgb(" + Math.round(A[0] + (B[0] - A[0]) * u) + "," + Math.round(A[1] + (B[1] - A[1]) * u) + "," + Math.round(A[2] + (B[2] - A[2]) * u) + ")";
  }

  /* Bombenarten. n: Sterne, v: Starttempo [m/s], k: Luftbremse [1/s], dauer [s], spur: Streifenlänge
     [s] (Strich entgegen der Bewegung), schweif: Funken, die ein Stern hinter sich lässt (Abstand [s]) */
  var ARTEN = {
    paeonie:      { n: 64, v: 7.5, k: 2.2, dauer: 1.6, spur: 0.05 },
    chrysantheme: { n: 54, v: 7.5, k: 2.0, dauer: 1.8, spur: 0.07, schweif: 0.035 },
    weide:        { n: 46, v: 6.1, k: 1.6, dauer: 3.0, spur: 0.12, schweif: 0.03, g: 4.2, gold: true },
    palme:        { n: 9, v: 8.2, k: 1.5, dauer: 2.2, spur: 0.1, schweif: 0.018, dick: true, gold: true },
    ring:         { n: 40, v: 6.8, k: 2.2, dauer: 1.5, spur: 0.04, ring: true },
    doppel:       { n: 56, v: 7.5, k: 2.2, dauer: 1.7, spur: 0.05, innen: true },
    knister:      { n: 40, v: 6.1, k: 2.0, dauer: 1.3, spur: 0.04, knister: true, gold: true },
    blinker:      { n: 50, v: 6.8, k: 2.3, dauer: 2.0, spur: 0.02, blinken: true },
    herz:         { n: 44, v: 5.1, k: 1.9, dauer: 1.9, spur: 0.04, form: "herz" },
    stern:        { n: 50, v: 5.4, k: 1.9, dauer: 1.9, spur: 0.04, form: "stern" },
    riese:        { n: 110, v: 7.5, k: 1.9, dauer: 2.4, spur: 0.08, schweif: 0.05, innen: true }
  };
  var NORMAL = ["paeonie", "paeonie", "chrysantheme", "weide", "palme", "ring", "doppel", "knister", "blinker"];

  function Feuerwerk() {
    this.raketen = []; this.funken = []; this.rauch = [];
    this.fern = []; this.fernRaketen = []; this.fernNaechste = 1.5; this.letztesKx = null;
    this.blitz = 0; this.blitzFarbe = [255, 255, 255];
    this.zeit = 0; this.letzterKnall = -1; this.letztesPfeifen = -1;
    this.uhr = 0;                     // Turmuhr: Anteil der letzten fünf Minuten vor Mitternacht (0 … 1)
    this.aktiv = false;               // nur in Welten mit Feuerwerk rechnen
  }

  Feuerwerk.prototype.leeren = function () {
    this.raketen.length = 0; this.funken.length = 0; this.rauch.length = 0;
    this.fern.length = 0; this.fernRaketen.length = 0; this.blitz = 0; this.letztesKx = null;
  };

  /* Eine Rakete starten. o: { x, y (Boden), ziel (Höhe des Platzens, Welt), art, farbe, verz [s], vx, gross } */
  Feuerwerk.prototype.rakete = function (o) {
    var h = Math.max(2.5, o.ziel - o.y);
    this.raketen.push({ x: o.x, y: o.y + 0.2, vx: o.vx || 0, vy: Math.sqrt(2 * G_RAKETE * h), verz: o.verz || 0,
                        art: o.art || wahl(NORMAL), farbe: o.farbe || wahl(FARBEN), gross: o.gross || 1, funke: 0, laut: o.laut !== false });
  };

  /* Sterne einer platzenden Bombe. Richtung zufällig auf einer Kugel, auf die Bildebene
     projiziert – so sieht die Bombe rund und räumlich aus (am Rand dichter). */
  Feuerwerk.prototype.platzen = function (x, y, artName, farbe, gross) {
    var A = ARTEN[artName] || ARTEN.paeonie, F = A.gold ? GOLD : farbe || wahl(FARBEN), g = gross || 1;
    var n = Math.round(A.n * Math.min(1.4, 0.75 + 0.25 * g)), frei = MAX_FUNKEN - this.funken.length;
    if (frei < 12) return;
    n = Math.min(n, frei);
    var kipp = zufall(-0.6, 0.6), stauch = zufall(0.25, 0.5);
    for (var i = 0; i < n; i++) {
      var dx, dy, v = A.v * g * zufall(0.9, 1.05);
      if (A.form === "herz") {
        var t = (i / n) * Math.PI * 2;
        dx = 16 * Math.pow(Math.sin(t), 3) / 16; dy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16;
        v *= 0.95;
      } else if (A.form === "stern") {
        var w = (i / n) * Math.PI * 2, spitze = Math.pow(Math.abs(Math.cos(2.5 * (w + Math.PI / 2))), 6);
        dx = Math.cos(w) * (0.45 + 0.55 * spitze); dy = Math.sin(w) * (0.45 + 0.55 * spitze);
      } else if (A.ring) {
        var wr = (i / n) * Math.PI * 2, rx = Math.cos(wr), ry = Math.sin(wr) * stauch;
        dx = rx * Math.cos(kipp) - ry * Math.sin(kipp); dy = rx * Math.sin(kipp) + ry * Math.cos(kipp);
      } else {
        var z = zufall(-1, 1), ph = zufall(0, Math.PI * 2), q = Math.sqrt(1 - z * z);
        dx = q * Math.cos(ph); dy = q * Math.sin(ph);
      }
      var innen = A.innen && i % 3 === 0, Fi = innen ? (F === GOLD ? wahl(FARBEN) : SILBER) : F;
      if (innen) v *= 0.45;
      this.funken.push({ x: x, y: y, vx: dx * v, vy: dy * v, t: 0, dauer: A.dauer * zufall(0.85, 1.15) * (innen ? 0.8 : 1), k: A.k, g: A.g || G_STERN,
                         f0: Fi[0], f1: Fi[1], spur: A.spur, schweif: A.schweif || 0, naechst: 0, dick: A.dick ? 2.2 : 1,
                         knister: A.knister, blinken: A.blinken, phase: Math.random() * 10 });
    }
    // ein heller Blitz in der Mitte, etwas Rauch und Licht am Himmel
    this.funken.push({ x: x, y: y, vx: 0, vy: 0, t: 0, dauer: 0.28, k: 0, g: 0, f0: "#ffffff", f1: F[1], spur: 0, schweif: 0, kern: 1.3 * g });
    for (var r = 0; r < 4; r++) this.rauch.push({ x: x + zufall(-1.5, 1.5), y: y + zufall(-1.5, 1), vx: zufall(-0.3, 0.3), vy: zufall(-0.2, 0.2), t: 0, dauer: zufall(3, 5), r0: 0.8 * g, r1: 2.6 * g });
    if (this.rauch.length > 60) this.rauch.splice(0, this.rauch.length - 60);
    this.blitz = Math.min(1, this.blitz + 0.35 * g); this.blitzFarbe = rgb(F[0]);
    if (this.beiKnall && this.zeit - this.letzterKnall > 0.11) { this.letzterKnall = this.zeit; this.beiKnall(Math.min(1, 0.35 + 0.3 * g), A.knister); }
  };

  /* Nach der Landung: n Raketen. Sie steigen nicht dort auf, wo der Sprung begann (das liegt
     meist schon links außerhalb des Bilds), sondern dort, wo das Auto beim Platzen ungefähr sein
     wird (Tempo · Zeit bis zum Platzen), mal etwas dahinter, mal davor. Platzhöhe unter dem
     oberen Bildrand, damit die Bombe ganz zu sehen ist. */
  Feuerwerk.prototype.landung = function (e, gel, K, vx) {
    var n = e.n + (e.salti || 0), oben = this.oben(K), v = Math.max(0, vx || 0);
    for (var i = 0; i < n; i++) {
      var verz = 0.05 + i * 0.11, art = i >= e.n ? wahl(["herz", "stern", "weide"]) : (e.kette >= 2 && i % 2 ? "doppel" : undefined);
      if (e.blind) {                                         // Blindgänger: zischen ein Stück hoch und verpuffen
        var xb = e.x1 + v * (verz + 0.3) + zufall(-2, 4);
        this.raketen.push({ x: xb, y: gel.hoeheBei(xb) + 0.2, vx: zufall(-1, 1), vy: zufall(4, 6), verz: verz, blind: true, art: "paeonie", farbe: SILBER, gross: 0.3, funke: 0 });
        continue;
      }
      var xs = e.x1 + v * (verz + 0.9) + zufall(-4, 7), yb = gel.hoeheBei(xs);
      this.rakete({ x: xs, y: yb, ziel: Math.max(yb + 3.5, Math.min(yb + zufall(5, 8), oben - 3)), art: art,
                    verz: verz, vx: v * 0.15 + zufall(-0.6, 0.6), gross: e.kette >= 3 ? 1.2 : 1 });
    }
    if (e.perfekt && !e.blind) {
      var tp = 0.15 + n * 0.11, xp = e.x1 + v * (tp + 1) + 4, yp = gel.hoeheBei(xp);
      this.rakete({ x: xp, y: yp, ziel: Math.min(yp + 8, oben - 3.5), art: "weide", verz: tp, gross: 1.3 });
    }
  };

  /* Großes Feuerwerk (Ziel, Mitternacht): viele Raketen über das ganze Bild verteilt */
  Feuerwerk.prototype.finale = function (x, gel, K, n) {
    var oben = this.oben(K), links = x - 6, rechts = x + 18;
    for (var i = 0; i < (n || 26); i++) {
      var xr = zufall(links, rechts), yb = gel.hoeheBei(xr);
      this.rakete({ x: xr, y: yb, ziel: Math.max(yb + 4, Math.min(yb + zufall(6, 11), oben - 3)), verz: i * 0.13 + zufall(0, 0.1),
                    art: i % 7 === 6 ? "riese" : undefined, gross: zufall(1, 1.35) });
    }
  };

  /* Oberkante des Bilds in Weltkoordinaten */
  Feuerwerk.prototype.oben = function (K) { return K.y + K.h * K.ankerY / K.s; };

  Feuerwerk.prototype.aktualisiere = function (dt, K, fahrt) {
    this.zeit += dt;
    this.blitz *= Math.exp(-5 * dt);
    if (fahrt && fahrt.welt.mitternacht) {
      var g = fahrt.gelaende;
      this.uhr = g.endlos ? (fahrt.strecke % 500) / 500 : Math.min(1, fahrt.strecke / g.ziel);
      uhrStand = this.uhr;
    }
    this.aktiv = !!(fahrt && fahrt.welt.feuerwerk);
    var i, p;
    for (i = this.raketen.length - 1; i >= 0; i--) {
      p = this.raketen[i];
      if (p.verz > 0) {
        p.verz -= dt;
        if (p.verz <= 0 && p.laut !== false && this.beiStart && this.zeit - this.letztesPfeifen > 0.25) { this.letztesPfeifen = this.zeit; this.beiStart(p.blind); }
        continue;
      }
      p.vy -= G_RAKETE * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.funke -= dt;
      if (p.funke <= 0 && this.funken.length < MAX_FUNKEN) {      // Treibsatz: goldener Funkenschweif
        p.funke = 0.025;
        this.funken.push({ x: p.x + zufall(-0.05, 0.05), y: p.y - 0.15, vx: zufall(-0.6, 0.6), vy: zufall(-2.5, -0.5), t: 0, dauer: zufall(0.25, 0.5),
                           k: 3, g: 6, f0: "#fff2c0", f1: "#ff9a3c", spur: 0.03, schweif: 0, klein: true });
      }
      if (p.vy < 1.2) {
        this.raketen.splice(i, 1);
        if (p.blind) {
          for (var b = 0; b < 3; b++) this.rauch.push({ x: p.x, y: p.y, vx: zufall(-0.3, 0.3), vy: 0.2, t: 0, dauer: 1.5, r0: 0.2, r1: 0.7 });
          continue;
        }
        this.platzen(p.x, p.y, p.art, p.farbe, p.gross);
      }
    }
    for (i = this.funken.length - 1; i >= 0; i--) {
      p = this.funken[i];
      p.t += dt;
      if (p.t >= p.dauer) {
        if (p.knister && !p.geknistert && this.funken.length < MAX_FUNKEN) {   // Knistern: am Ende zerplatzt jeder Stern in Blitzchen
          p.geknistert = true; p.t = p.dauer - 0.001; p.knisterZeit = 0.2;
          for (var c = 0; c < 3; c++) this.funken.push({ x: p.x, y: p.y, vx: zufall(-2, 2), vy: zufall(-2, 2), t: 0, dauer: zufall(0.06, 0.16), k: 4, g: 0,
                                                         f0: "#ffffff", f1: "#fff6d0", spur: 0, schweif: 0, klein: true, punkt: true });
          if (this.beiKnister && this.zeit - (this.letztesKnistern || -1) > 0.5) { this.letztesKnistern = this.zeit; this.beiKnister(); }
        }
        this.funken.splice(i, 1); continue;
      }
      var d = Math.exp(-p.k * dt);
      p.vx *= d; p.vy = p.vy * d - p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.schweif && (p.naechst -= dt) <= 0 && this.funken.length < MAX_FUNKEN) {
        p.naechst = p.schweif;
        this.funken.push({ x: p.x, y: p.y, vx: p.vx * 0.05, vy: p.vy * 0.05 - 0.3, t: 0, dauer: zufall(0.35, 0.7) * (p.dick > 1 ? 1.4 : 1), k: 2, g: 1.2,
                           f0: p.f1, f1: "#ff8a3c", spur: 0, schweif: 0, klein: true, glitzer: true, phase: Math.random() * 10 });
      }
    }
    for (i = this.rauch.length - 1; i >= 0; i--) {
      p = this.rauch[i]; p.t += dt;
      if (p.t >= p.dauer) { this.rauch.splice(i, 1); continue; }
      p.x += (p.vx + 0.25) * dt; p.y += p.vy * dt;
    }
    if (fahrt && fahrt.fz.ritt > 0) this.rittFunken(fahrt);
    if (K && this.aktiv) this.fernSchritt(dt, K);
  };

  /* Funken und Qualm aus der Düse der Riesenrakete auf dem Auto */
  Feuerwerk.prototype.rittFunken = function (fahrt) {
    var C = fahrt.fz.chassis, hr = fahrt.welt.himmelsrakete, P = rakPose(fahrt);
    var a = P.a, ca = Math.cos(a), sa = Math.sin(a), xd = P.x - ca * 1.55, yd = P.y - sa * 1.55;
    for (var k = 0; k < 3 && this.funken.length < MAX_FUNKEN; k++) {
      var w = a + Math.PI + zufall(-0.35, 0.35), v = zufall(5, 11);
      this.funken.push({ x: xd, y: yd, vx: C.vx * 0.3 + Math.cos(w) * v, vy: C.vy * 0.3 + Math.sin(w) * v, t: 0, dauer: zufall(0.25, 0.55), k: 3, g: 5,
                         f0: "#fff6d0", f1: k ? "#ff9a3c" : "#ff4d6d", spur: 0.04, schweif: 0, klein: true });
    }
    if (Math.random() < 0.5) this.rauch.push({ x: xd, y: yd, vx: -ca * 1.5, vy: -sa * 1.5 + 0.3, t: 0, dauer: zufall(1.2, 2), r0: 0.3, r1: 1.4 });
    if (this.rauch.length > 60) this.rauch.shift();
    return hr;
  };

  /* Lage der Rakete auf dem Auto: über dem Dach, in Schubrichtung geneigt */
  function rakPose(fahrt) {
    var C = fahrt.fz.chassis, hr = fahrt.welt.himmelsrakete, hoch = fahrt.werte.groesse.hoehe * 0.6 + 0.9;
    return { x: C.x - Math.sin(C.a) * hoch, y: C.y + Math.cos(C.a) * hoch, a: C.a + (hr ? hr.winkel : 30) * Math.PI / 180 };
  }

  /* Fernes Feuerwerk über der Stadt: in Bildpunkten, verschiebt sich kaum mit der Kamera */
  Feuerwerk.prototype.fernSchritt = function (dt, K) {
    var dx = this.letztesKx === null ? 0 : (K.x - this.letztesKx) * K.s * 0.05, i, p, gross = K.h / 420;
    this.letztesKx = K.x;
    this.fernNaechste -= dt;
    if (this.fernNaechste <= 0) {
      this.fernNaechste = zufall(0.5, 1.6);
      var y0 = K.h * zufall(0.55, 0.66);
      this.fernRaketen.push({ x: K.b * zufall(0.05, 0.95), y: y0, vy: -K.h * zufall(0.55, 0.75), ziel: K.h * zufall(0.1, 0.32), farbe: wahl(FARBEN),
                              art: wahl(["paeonie", "ring", "weide", "chrysantheme", "doppel"]) });
    }
    for (i = this.fernRaketen.length - 1; i >= 0; i--) {
      p = this.fernRaketen[i];
      p.x -= dx; p.y += p.vy * dt; p.vy += K.h * 0.5 * dt;
      if (p.y > p.ziel && p.vy < 0) continue;
      this.fernRaketen.splice(i, 1);
      var A = ARTEN[p.art], F = A.gold ? GOLD : p.farbe, n = Math.min(Math.round(A.n * 0.6), MAX_FERN - this.fern.length);
      for (var k = 0; k < n; k++) {
        var z = zufall(-1, 1), ph = zufall(0, Math.PI * 2), q = Math.sqrt(1 - z * z), v = K.h * 0.18 * gross * zufall(0.9, 1.05) * A.v / 7.5;
        if (A.ring) { q = 1; ph = k / n * Math.PI * 2; }
        this.fern.push({ x: p.x, y: p.y, vx: q * Math.cos(ph) * v, vy: q * Math.sin(ph) * v * (A.ring ? 0.4 : 1), t: 0, dauer: A.dauer * zufall(0.8, 1.1),
                         k: A.k, f0: F[0], f1: F[1], g: K.h * 0.02 * (A.g || G_STERN) });
      }
    }
    for (i = this.fern.length - 1; i >= 0; i--) {
      p = this.fern[i]; p.t += dt;
      if (p.t >= p.dauer) { this.fern.splice(i, 1); continue; }
      var d = Math.exp(-p.k * dt);
      p.vx *= d; p.vy = p.vy * d + p.g * dt;
      p.x += p.vx * dt - dx; p.y += p.vy * dt;
    }
  };

  Feuerwerk.prototype.zeichneFern = function (ctx, K) {
    if (!this.fern.length && !this.fernRaketen.length) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    var i, p;
    ctx.fillStyle = "rgba(255,214,140,0.8)";
    for (i = 0; i < this.fernRaketen.length; i++) { p = this.fernRaketen[i]; ctx.fillRect(p.x - 1, p.y, 2, 3); }
    for (i = 0; i < this.fern.length; i++) {
      p = this.fern[i];
      var u = p.t / p.dauer;
      ctx.globalAlpha = 0.75 * (1 - u) * (1 - u);
      ctx.fillStyle = mischRgb(p.f0, p.f1, Math.min(1, u * 1.5));
      ctx.fillRect(p.x - 1.3, p.y - 1.3, 2.6, 2.6);
    }
    ctx.restore();
  };

  /* Funken, Sterne, Raketen und Rauch in der Welt. Erst der Rauch (normal gemalt), dann alles
     Leuchtende mit "lighter". */
  Feuerwerk.prototype.zeichne = function (ctx, K) {
    var i, p, u, X, Y;
    if (!this.funken.length && !this.raketen.length && !this.rauch.length && this.blitz < 0.02) return;
    ctx.save();
    for (i = 0; i < this.rauch.length; i++) {
      p = this.rauch[i]; u = p.t / p.dauer;
      ctx.globalAlpha = 0.16 * Math.sin(Math.PI * Math.min(1, u * 1.2 + 0.1));
      ctx.fillStyle = "#8a8fb0";
      ctx.beginPath(); ctx.arc(sx(K, p.x), sy(K, p.y), (p.r0 + (p.r1 - p.r0) * u) * K.s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = "lighter";
    if (this.blitz > 0.02) {                                  // der Himmel leuchtet kurz in der Farbe der Bombe auf
      var B = this.blitzFarbe;
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(" + B[0] + "," + B[1] + "," + B[2] + "," + (0.1 * this.blitz).toFixed(3) + ")";
      ctx.fillRect(0, 0, K.b, K.h);
    }
    ctx.lineCap = "round";
    var lw = Math.max(1.5, 0.07 * K.s);
    for (i = 0; i < this.raketen.length; i++) {
      p = this.raketen[i];
      if (p.verz > 0) continue;
      X = sx(K, p.x); Y = sy(K, p.y);
      ctx.globalAlpha = 1; ctx.fillStyle = "#fff6d8";
      ctx.beginPath(); ctx.arc(X, Y, lw * 1.1, 0, Math.PI * 2); ctx.fill();
    }
    for (i = 0; i < this.funken.length; i++) {
      p = this.funken[i]; u = p.t / p.dauer;
      X = sx(K, p.x); Y = sy(K, p.y);
      if (X < -60 || X > K.b + 60 || Y < -60 || Y > K.h + 60) continue;
      if (p.kern) {                                           // Blitz beim Platzen
        var rk = p.kern * K.s * 1.6 * (1 - u * 0.5), gk = ctx.createRadialGradient(X, Y, 0, X, Y, rk);
        gk.addColorStop(0, "rgba(255,255,255," + (0.9 * (1 - u)).toFixed(3) + ")"); gk.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = 1; ctx.fillStyle = gk; ctx.beginPath(); ctx.arc(X, Y, rk, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      var hell = (1 - u * u) * (u < 0.08 ? 1 : 0.95);
      if (p.blinken && u > 0.35) hell *= Math.sin(this.zeit * 40 + p.phase) > 0 ? 1 : 0.08;
      if (p.glitzer) hell *= 0.45 + 0.55 * Math.abs(Math.sin(this.zeit * 31 + p.phase));
      if (hell < 0.03) continue;
      ctx.globalAlpha = hell;
      var farbe = u < 0.08 ? "#ffffff" : mischRgb(p.f0, p.f1, Math.min(1, (u - 0.08) * 1.4));
      if (p.punkt || !p.spur) {
        ctx.fillStyle = farbe;
        var r = (p.klein ? 0.035 : 0.05) * K.s * (p.dick || 1);
        ctx.fillRect(X - r, Y - r, 2 * r + 0.8, 2 * r + 0.8);
        continue;
      }
      ctx.strokeStyle = farbe; ctx.lineWidth = (p.klein ? 0.6 : 1) * lw * (p.dick || 1);
      ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X - p.vx * p.spur * K.s, Y + p.vy * p.spur * K.s); ctx.stroke();
    }
    ctx.restore();
  };

  /* ---------- Riesenrakete auf der Startrampe, auf dem Auto, Fallschirm ---------- */
  function rakete(ctx, X, Y, a, L, s, flamme, zeit) {      // a: Winkel in der Welt (Bild: gespiegelt), L: Länge [m]
    var r = L * 0.11 * s, l = L * s;
    ctx.save(); ctx.translate(X, Y); ctx.rotate(-a);
    if (flamme > 0) {                                       // Flamme hinten
      var fl = l * (0.35 + 0.2 * Math.sin(zeit * 47) + 0.1 * Math.sin(zeit * 31)) * flamme;
      var gf = ctx.createLinearGradient(-l / 2, 0, -l / 2 - fl, 0);
      gf.addColorStop(0, "rgba(255,255,220,0.95)"); gf.addColorStop(0.4, "rgba(255,170,60,0.85)"); gf.addColorStop(1, "rgba(255,60,40,0)");
      ctx.fillStyle = gf; ctx.beginPath(); ctx.moveTo(-l / 2, -r * 0.8); ctx.quadraticCurveTo(-l / 2 - fl * 0.6, -r * 0.5, -l / 2 - fl, 0);
      ctx.quadraticCurveTo(-l / 2 - fl * 0.6, r * 0.5, -l / 2, r * 0.8); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#c8282f";                              // Leitwerk
    ctx.beginPath(); ctx.moveTo(-l * 0.32, -r); ctx.lineTo(-l * 0.52, -r * 2.1); ctx.lineTo(-l * 0.5, -r); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-l * 0.32, r); ctx.lineTo(-l * 0.52, r * 2.1); ctx.lineTo(-l * 0.5, r); ctx.closePath(); ctx.fill();
    var gk = ctx.createLinearGradient(0, -r, 0, r);         // Rumpf, rund schattiert
    gk.addColorStop(0, "#ffffff"); gk.addColorStop(0.55, "#e8e4f2"); gk.addColorStop(1, "#a9a3c2");
    ctx.fillStyle = gk; ctx.fillRect(-l / 2, -r, l * 0.78, 2 * r);
    ctx.fillStyle = "#e8312f";                              // Ringel
    for (var i = 0; i < 4; i++) ctx.fillRect(-l / 2 + l * (0.06 + i * 0.18), -r, l * 0.07, 2 * r);
    ctx.fillStyle = "#ffd23f";                              // goldene Spitze
    ctx.beginPath(); ctx.moveTo(l * 0.28, -r); ctx.quadraticCurveTo(l * 0.45, -r * 0.8, l * 0.5, 0); ctx.quadraticCurveTo(l * 0.45, r * 0.8, l * 0.28, r); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.fillRect(-l / 2, -r * 0.7, l * 0.78, r * 0.25);
    ctx.strokeStyle = "rgba(40,30,70,0.6)"; ctx.lineWidth = Math.max(1, s * 0.03); ctx.strokeRect(-l / 2, -r, l * 0.78, 2 * r);
    ctx.font = Math.round(r * 1.3) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#1b1640";
    ctx.fillText("★", l * 0.12, r * 0.05);
    ctx.restore();
  }

  Feuerwerk.prototype.zeichneStartrampen = function (ctx, K, gel, fahrzeit, zeit) {
    var SR = gel.startrampen, s = K.s;
    for (var i = 0; i < SR.length; i++) {
      var sr = SR[i], X = sx(K, sr.x);
      if (X < -6 * s || X > K.b + 4 * s) continue;
      var yb = gel.hoeheBei(sr.x), Yb = sy(K, yb);
      ctx.fillStyle = "#3a3f55";                            // Rampenplatte mit Warnstreifen
      ctx.fillRect(X - 1.2 * s, Yb - 0.12 * s, 3.6 * s, 0.16 * s);
      ctx.fillStyle = "#ffd23f";
      for (var w = 0; w < 6; w++) ctx.fillRect(X - 1.1 * s + w * 0.6 * s, Yb - 0.12 * s, 0.25 * s, 0.05 * s);
      ctx.strokeStyle = "#596079"; ctx.lineWidth = Math.max(1.5, 0.08 * s); ctx.lineCap = "round";   // Gerüst
      ctx.beginPath(); ctx.moveTo(X - 0.9 * s, Yb - 0.1 * s); ctx.lineTo(X - 0.9 * s, Yb - 2.3 * s); ctx.lineTo(X + 0.3 * s, Yb - 2.9 * s);
      ctx.moveTo(X - 0.9 * s, Yb - 1.2 * s); ctx.lineTo(X - 0.2 * s, Yb - 1.6 * s); ctx.stroke();
      var seit = fahrzeit - sr.start;
      if (!sr.benutzt) {
        rakete(ctx, X + 0.2 * s, Yb - 2.35 * s, 30 * Math.PI / 180, 3.2, s, 0, zeit);
        var zx = X - 1.2 * s, zy = Yb - 1.6 * s, fun = 0.5 + 0.5 * Math.sin(zeit * 23);   // glimmende Lunte
        ctx.strokeStyle = "#3b2a1a"; ctx.lineWidth = Math.max(1, 0.03 * s);
        ctx.beginPath(); ctx.moveTo(zx + 0.15 * s, zy + 0.05 * s); ctx.quadraticCurveTo(zx - 0.2 * s, zy + 0.4 * s, zx - 0.1 * s, zy + 0.7 * s); ctx.stroke();
        ctx.fillStyle = "rgba(255," + Math.round(180 + 60 * fun) + ",80," + (0.6 + 0.4 * fun) + ")";
        ctx.beginPath(); ctx.arc(zx - 0.1 * s, zy + 0.7 * s, (0.05 + 0.04 * fun) * s, 0, Math.PI * 2); ctx.fill();
        ctx.font = "800 " + Math.round(0.45 * s) + "px 'Baloo 2', sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#ffe27a";
        ctx.fillText("🚀", X + 1.6 * s, Yb - 0.45 * s);
      } else if (seit >= 0 && seit < 1.2) {                 // gerade gezündet: Feuerschein am Boden
        var gs = ctx.createRadialGradient(X, Yb, 0, X, Yb, 2.5 * s);
        gs.addColorStop(0, "rgba(255,200,90," + (0.7 * (1 - seit / 1.2)).toFixed(3) + ")"); gs.addColorStop(1, "rgba(255,120,40,0)");
        ctx.fillStyle = gs; ctx.beginPath(); ctx.arc(X, Yb, 2.5 * s, 0, Math.PI * 2); ctx.fill();
      }
    }
  };

  /* Rakete auf dem Dach (während des Ritts) und Fallschirm (danach) */
  Feuerwerk.prototype.zeichneAmAuto = function (ctx, K, fahrt, zeit) {
    var fz = fahrt.fz, C = fz.chassis, s = K.s;
    if (fz.ritt > 0) {
      var P = rakPose(fahrt), X = sx(K, P.x), Y = sy(K, P.y);
      var hoch = fahrt.werte.groesse.hoehe * 0.55;                // zwei Halteklammern zum Dach
      ctx.strokeStyle = "#596079"; ctx.lineWidth = Math.max(1.5, 0.07 * s); ctx.lineCap = "round";
      [-0.5, 0.5].forEach(function (q) {
        var bx = C.x + Math.cos(C.a) * q - Math.sin(C.a) * hoch, by = C.y + Math.sin(C.a) * q + Math.cos(C.a) * hoch;
        ctx.beginPath(); ctx.moveTo(sx(K, bx), sy(K, by)); ctx.lineTo(X + Math.cos(P.a) * q * s, Y - Math.sin(P.a) * q * s); ctx.stroke();
      });
      rakete(ctx, X, Y, P.a, 3.2, s, 1, zeit);
    }
    if (fz.schirm > 0) {
      var o = fz.schirm, R = 2.3 * o, hoehe = fahrt.werte.groesse.hoehe * 0.5, L = fahrt.werte.groesse.laenge * 0.4;
      var cx = C.x, cy = C.y + hoehe + 3.2 * o, Xc = sx(K, cx), Yc = sy(K, cy), pend = Math.sin(zeit * 2.2) * 0.06;
      ctx.save();
      ctx.strokeStyle = "rgba(240,240,255,0.8)"; ctx.lineWidth = Math.max(1, 0.025 * s);
      [-L, -L * 0.3, L * 0.3, L].forEach(function (q, j) {      // Leinen von den Ecken des Dachs zum Schirmrand
        var bx = C.x + Math.cos(C.a) * q - Math.sin(C.a) * hoehe, by = C.y + Math.sin(C.a) * q + Math.cos(C.a) * hoehe;
        var wr = Math.PI * (1 - j / 3);
        ctx.beginPath(); ctx.moveTo(sx(K, bx), sy(K, by)); ctx.lineTo(Xc + Math.cos(wr + pend) * R * s, Yc - Math.sin(wr + pend) * R * s * 0.25); ctx.stroke();
      });
      ctx.translate(Xc, Yc); ctx.rotate(pend);
      var F = ["#e8312f", "#ffd23f", "#4fc3ff", "#6dff8a", "#ff5fd2", "#ffffff"];
      for (var b = 0; b < 6; b++) {                            // Kappe aus sechs bunten Bahnen
        var a0 = Math.PI + b * Math.PI / 6, a1 = a0 + Math.PI / 6;
        ctx.fillStyle = F[b];
        ctx.beginPath(); ctx.moveTo(0, R * s * 0.08);
        ctx.ellipse(0, 0, R * s, R * s * 0.75, 0, a0, a1); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = "rgba(30,20,60,0.5)"; ctx.lineWidth = Math.max(1, 0.03 * s);
      ctx.beginPath(); ctx.ellipse(0, 0, R * s, R * s * 0.75, 0, Math.PI, 2 * Math.PI); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.25)"; ctx.beginPath(); ctx.ellipse(-R * s * 0.3, -R * s * 0.45, R * s * 0.3, R * s * 0.12, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  };

  /* Feuerwerks-Batterie als Trampolin: Kiste mit Abschussrohren, deren Deckel der Kuppel folgt */
  Feuerwerk.prototype.zeichneBatterie = function (ctx, K, t, basis, top, dt) {
    var s = K.s, X0 = sx(K, t.x0 - 0.3), X1 = sx(K, t.x1 + 0.3), Yb = sy(K, basis), hk = 0.45 * s;
    var leucht = dt >= 0 && dt < 0.8 ? 1 - dt / 0.8 : 0, x;
    ctx.beginPath(); ctx.moveTo(X0, Yb + 0.05 * s); ctx.lineTo(X0, Yb - hk);                 // Kiste: unten gerade, oben wie die Kuppel
    for (x = t.x0 - 0.3; x <= t.x1 + 0.3; x += 0.25) ctx.lineTo(sx(K, x), Math.min(Yb - hk, sy(K, top(x))));
    ctx.lineTo(X1, Yb - hk); ctx.lineTo(X1, Yb + 0.05 * s); ctx.closePath();
    var gk = ctx.createLinearGradient(0, sy(K, basis + t.H + 0.2), 0, Yb);
    gk.addColorStop(0, leucht ? "#ff8a6a" : "#e8312f"); gk.addColorStop(1, "#8e1622");
    ctx.fillStyle = gk; ctx.fill();
    ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = Math.max(1.5, 0.07 * s); ctx.stroke();
    ctx.fillStyle = "#ffd23f"; ctx.fillRect(X0, Yb - hk * 0.55, X1 - X0, Math.max(2, 0.08 * s));   // Banderole
    var n = 6;                                                                               // Rohre oben
    for (var i = 0; i < n; i++) {
      var xr = t.x0 + (t.x1 - t.x0) * (i + 0.5) / n, Yr = sy(K, top(xr)) + 0.05 * s, rr = 0.26 * s;
      ctx.fillStyle = "#2a1f3a"; ctx.beginPath(); ctx.ellipse(sx(K, xr), Yr, rr, rr * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      if (leucht) {
        ctx.fillStyle = "rgba(255,230,140," + leucht.toFixed(3) + ")";
        ctx.beginPath(); ctx.ellipse(sx(K, xr), Yr, rr * 0.8, rr * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.font = Math.round(0.6 * s) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("🎆", (X0 + X1) / 2, Yb - hk * 0.2);
  };

  /* Salve aus einer Batterie: Raketen steigen fächerförmig auf */
  Feuerwerk.prototype.salve = function (x, y, K, n) {
    var oben = this.oben(K);
    for (var i = 0; i < n; i++) {
      this.rakete({ x: x + 3 + i * 1.5, y: y + 0.6, ziel: Math.max(y + 4, Math.min(y + zufall(6, 9), oben - 3)),
                    vx: (i - (n - 1) / 2) * 1.0 + 5, verz: i * 0.12, art: wahl(["paeonie", "ring", "blinker", "doppel", "knister"]) });
    }
  };

  /* ---------- Kulisse: Stadt in der Silvesternacht mit Turmuhr ---------- */
  var uhrStand = 0;
  function kulisseStadt(ctx, x, y, s, R, f, zeit, k) {
    var alt = ctx.fillStyle, turm = R() < 0.4, i;
    var haus = [];
    for (i = 0; i < 4; i++) {
      var b = s * (0.12 + 0.08 * R()), h = s * (0.18 + 0.25 * R()), xx = x + (i - 1.5) * s * 0.24;
      haus.push([xx, b, h]);
      ctx.fillRect(xx - b, y - h, 2 * b, h + 2);
      ctx.beginPath(); ctx.moveTo(xx - b * 1.08, y - h); ctx.lineTo(xx, y - h - b * 0.7); ctx.lineTo(xx + b * 1.08, y - h); ctx.closePath(); ctx.fill();
    }
    var tx = x + s * 0.05, tb = s * 0.08, th = s * 0.72;
    if (turm) {                                                 // Rathausturm mit Spitze
      ctx.fillRect(tx - tb, y - th, 2 * tb, th + 2);
      ctx.beginPath(); ctx.moveTo(tx - tb * 1.2, y - th); ctx.lineTo(tx, y - th - s * 0.22); ctx.lineTo(tx + tb * 1.2, y - th); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = f.fenster || "#ffd66a";                     // warme Fenster, manche gehen an und aus
    haus.forEach(function (H2, j) {
      for (var r = 0; r < 3; r++) for (var c = 0; c < 2; c++) {
        if (R() < 0.45) continue;
        ctx.globalAlpha = 0.55 + 0.35 * Math.max(0, Math.sin(zeit * 0.4 + j * 3 + r * 1.7 + c + k));
        var fw = H2[1] * 0.32;
        ctx.fillRect(H2[0] - H2[1] * 0.6 + c * H2[1] * 0.75, y - H2[2] + H2[2] * (0.18 + r * 0.27), fw, fw * 1.2);
      }
    });
    ctx.globalAlpha = 1;
    if (turm) {                                                 // Zifferblatt: 23:55 bis 0:00
      var ur = tb * 0.85, uy = y - th + tb * 1.3;
      var gl = ctx.createRadialGradient(tx, uy, ur * 0.4, tx, uy, ur * 2.4);
      gl.addColorStop(0, "rgba(255,240,190,0.45)"); gl.addColorStop(1, "rgba(255,240,190,0)");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(tx, uy, ur * 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff6d6"; ctx.beginPath(); ctx.arc(tx, uy, ur, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#3a2d1a"; ctx.lineCap = "round";
      var min = 55 + 5 * uhrStand, wm = min / 60 * Math.PI * 2 - Math.PI / 2, wh = (11 + min / 60) / 12 * Math.PI * 2 - Math.PI / 2;
      ctx.lineWidth = Math.max(1, ur * 0.16); ctx.beginPath(); ctx.moveTo(tx, uy); ctx.lineTo(tx + Math.cos(wh) * ur * 0.55, uy + Math.sin(wh) * ur * 0.55); ctx.stroke();
      ctx.lineWidth = Math.max(1, ur * 0.1); ctx.beginPath(); ctx.moveTo(tx, uy); ctx.lineTo(tx + Math.cos(wm) * ur * 0.85, uy + Math.sin(wm) * ur * 0.85); ctx.stroke();
    }
    ctx.fillStyle = alt;
  }
  if (FF.GrafikWelt && FF.GrafikWelt.KULISSE) FF.GrafikWelt.KULISSE.silvesterstadt = { abst: 16, male: kulisseStadt };

  FF.Feuerwerk = Feuerwerk;
})();
