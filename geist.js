/* ===========================================================================
   Fiete Flitzer – geist.js
   ---------------------------------------------------------------------------
   Geisterrennen zu zweit: Die Fahrt des ersten Kindes wird aufgezeichnet,
   das zweite Kind fährt danach gegen den halbdurchsichtigen "Geist".

   Aufzeichnung: alle CONFIG.regeln.geistTakt Sekunden (20 Hz) die Lage der
   Karosserie, jedes Rad (lokale Lage + Drehwinkel), der Anhänger (Dampf-Lok), Gesichtsausdruck,
   Ballon-Hilfe und zurückgelegte Strecke.
   Wiedergabe:   lineare Interpolation zwischen den Proben. Der Geist hat ein
   eigenes Fahrzeug-Objekt nur zum Zeichnen – er nimmt an der Physik nicht
   teil (keine Zusammenstöße, Verzögerungen spielen keine Rolle).

   Beide Fahrten laufen auf derselben Strecke (gleicher Seed) und messen ihre
   Zeit mit fahrt.zeit ab dem eigenen Start – dadurch ist der Vergleich fair.

   Kein Browser nötig: wird auch von werkzeuge/testfahrt.js (Node) benutzt.
   =========================================================================== */

var FF = globalThis.FF = globalThis.FF || {};

(function () {
  "use strict";

  var AUSDRUECKE = ["normal", "freude", "staunen"];

  /* ---------- Aufnahme ---------- */
  function Aufnahme(info) {
    this.info = info || {};          // { kind, fahrzeugId, upgrades, aussehen }
    this.proben = [];
    this.naechste = 0;
    this.ergebnis = null;            // fahrt.ergebnis() am Ende (inkl. zielZeit)
  }

  Aufnahme.prototype.erfasse = function (fahrt, ausdruck) {
    if (fahrt.zeit + 1e-9 < this.naechste) return;
    this.naechste = fahrt.zeit + FF.CONFIG.regeln.geistTakt;
    var fz = fahrt.fz, C = fz.chassis, ca = Math.cos(C.a), sa = Math.sin(C.a);
    var r = [];
    fz.raeder.forEach(function (R) {
      var dx = R.k.x - C.x, dy = R.k.y - C.y;
      r.push(ca * dx + sa * dy, -sa * dx + ca * dy, R.k.a);
    });
    var an = null;                   // Anhänger (Dampf-Lok): Lage je Anhänger
    if (fz.anhaenger && fz.anhaenger.length) {
      an = [];
      fz.anhaenger.forEach(function (A) { an.push(A.chassis.x, A.chassis.y, A.chassis.a); });
    }
    this.proben.push({
      t: fahrt.zeit, x: C.x, y: C.y, a: C.a, vx: C.vx, vy: C.vy, r: r, an: an,
      h: fahrt.hilfe ? fahrt.hilfe.t / fahrt.hilfe.dauer : -1,
      g: Math.max(0, AUSDRUECKE.indexOf(ausdruck || "normal")),
      s: fahrt.strecke,
      b: fz.status && fz.status.radKontakte > 0 ? 1 : 0     // Räder am Boden (für die Vorhersage online)
    });
  };

  Aufnahme.prototype.abschliessen = function (fahrt, ausdruck) {
    this.naechste = 0;
    this.erfasse(fahrt, ausdruck);
    this.ergebnis = fahrt.ergebnis();
  };

  Aufnahme.prototype.dauer = function () {
    return this.proben.length ? this.proben[this.proben.length - 1].t : 0;
  };

  /* ---------- Wiedergabe ---------- */
  function Geist(aufnahme, gelaende, optionen) {
    var info = aufnahme.info;
    var werte = FF.berechneWerte(FF.fahrzeugDef(info.fahrzeugId), info.upgrades, "normal");
    this.aufnahme = aufnahme;
    this.def = FF.fahrzeugDef(info.fahrzeugId);
    this.fz = FF.Physik.baueFahrzeug(werte, 0, gelaende);
    this.index = 0;
    this.hilfe = null;
    this.ausdruck = "normal";
    this.strecke = 0;
    this.fertig = false;
    this.gelaende = gelaende;
    // Online: Liegt die letzte Probe zurück, wird höchstens so weit [s] vorhergesagt
    this.vorhersage = (optionen && optionen.vorhersage) || 0;
    this.vorhergesagt = 0;           // wie weit [s] die gezeigte Lage gerade geschätzt ist
    this.setzeZeit(0);
  }

  function mische(a, b, u) { return a + (b - a) * u; }

  Geist.prototype.setzeZeit = function (t) {
    var P = this.aufnahme.proben, n = P.length;
    if (!n) return;
    var i = Math.min(this.index, n - 1);
    while (i > 0 && P[i].t > t) i--;                       // zurückspulen (z. B. Neustart)
    while (i < n - 1 && P[i + 1].t <= t) i++;
    this.index = i;
    var a = P[i], b = P[Math.min(i + 1, n - 1)];
    var u = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0;
    this.fertig = t >= P[n - 1].t;
    this.vorhergesagt = 0;
    if (this.vorhersage > 0 && t > P[n - 1].t) {            // Online: über die letzte Probe hinaus schätzen
      var dt = Math.min(this.vorhersage, t - P[n - 1].t);
      a = b = this.schaetze(P[n - 1], dt);
      u = 0;
      this.vorhergesagt = dt;
    }

    var C = this.fz.chassis;
    C.x = mische(a.x, b.x, u); C.y = mische(a.y, b.y, u); C.a = mische(a.a, b.a, u);
    C.vx = mische(a.vx, b.vx, u); C.vy = mische(a.vy, b.vy, u);
    var ca = Math.cos(C.a), sa = Math.sin(C.a);
    this.fz.raeder.forEach(function (R, j) {
      var lx = mische(a.r[3 * j], b.r[3 * j], u), ly = mische(a.r[3 * j + 1], b.r[3 * j + 1], u);
      R.k.x = C.x + ca * lx - sa * ly;
      R.k.y = C.y + sa * lx + ca * ly;
      R.k.a = mische(a.r[3 * j + 2], b.r[3 * j + 2], u);
    });
    FF.Physik.stelleGlieder(this.fz);                    // Glieder (Kettenwagen) in Ruhelage zur Karosserie
    var AN = this.fz.anhaenger || [];
    if (AN.length && a.an && b.an) {
      AN.forEach(function (A, j) {
        var x = mische(a.an[3 * j], b.an[3 * j], u), y = mische(a.an[3 * j + 1], b.an[3 * j + 1], u);
        FF.Physik.stelleTeil(A, x, y, mische(a.an[3 * j + 2], b.an[3 * j + 2], u));
        A.raeder.forEach(function (R) { R.k.a = -x / R.r; });
      });
    } else if (AN.length) FF.Physik.folgeAnhaenger(this.fz, null);
    var h = u < 0.5 ? a.h : b.h;
    this.hilfe = h >= 0 ? { t: h * FF.CONFIG.regeln.hoppla.dauer, dauer: FF.CONFIG.regeln.hoppla.dauer } : null;
    this.ausdruck = AUSDRUECKE[u < 0.5 ? a.g : b.g] || "normal";
    this.strecke = mische(a.s, b.s, u);
  };

  /* Vorhersage („Dead Reckoning“): Wo ist das Auto dt Sekunden nach der Probe p?
     Am Boden fährt es mit seiner Geschwindigkeit die Strecke entlang (gleiche
     Höhe über dem Boden, Neigung folgt dem Hang), in der Luft fliegt es
     geradeaus weiter. Räder drehen passend mit. */
  Geist.prototype.schaetze = function (p, dt) {
    var gel = this.gelaende, x = p.x + p.vx * dt, y, a;
    if (p.b && gel && gel.hoeheBei) {
      y = p.y + gel.hoeheBei(x) - gel.hoeheBei(p.x);
      a = p.a + Math.atan(gel.steigungBei(x)) - Math.atan(gel.steigungBei(p.x));
    } else {
      y = p.y + p.vy * dt;
      a = p.a;
    }
    var r = p.r.slice(), dx = x - p.x;
    this.fz.raeder.forEach(function (R, j) { r[3 * j + 2] = p.r[3 * j + 2] - dx / (R.r || 0.4); });
    var an = null;
    if (p.an) {
      an = p.an.slice();
      for (var j = 0; j < an.length; j += 3) { an[j] += dx; an[j + 1] += y - p.y; }
    }
    return { t: p.t + dt, x: x, y: y, a: a, vx: p.vx, vy: p.vy, r: r, an: an, h: p.h, g: p.g, s: p.s + Math.abs(dx), b: p.b };
  };

  /* Strecke [m] einer Aufnahme zum Zeitpunkt t (ohne Vorhersage; null, wenn t
     nach der letzten Probe liegt). Für den fairen Vergleich „Wer führt?“. */
  function streckeBei(proben, t) {
    var n = proben.length;
    if (!n || t > proben[n - 1].t + 1e-6) return null;
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (proben[m].t <= t) lo = m; else hi = m; }
    var a = proben[lo], b = proben[hi];
    if (t <= a.t || b.t <= a.t) return a.s;
    return a.s + (b.s - a.s) * Math.min(1, (t - a.t) / (b.t - a.t));
  }

  /* Wer hat gewonnen? e0/e1 = fahrt.ergebnis() beider Fahrten.
     Rückgabe: 0 = erste Fahrt, 1 = zweite Fahrt, -1 = unentschieden.
     Beide im Ziel → kürzere Zeit; nur einer im Ziel → der; sonst weitere Strecke. */
  function vergleiche(e0, e1) {
    if (e0.ziel && e1.ziel) {
      if (Math.abs(e0.zielZeit - e1.zielZeit) < 0.05) return -1;
      return e0.zielZeit < e1.zielZeit ? 0 : 1;
    }
    if (e0.ziel !== e1.ziel) return e0.ziel ? 0 : 1;
    if (Math.abs(e0.strecke - e1.strecke) < 1) return -1;
    return e0.strecke > e1.strecke ? 0 : 1;
  }

  /* ---------- Rekord-Geist kompakt speichern (Version 65) ----------
     Eine Aufnahme mit allen Proben wäre als JSON gut 100 KB groß. Für den Rekord-Geist
     reicht jede zweite Probe (10 Hz), jede Größe als ganze Zahl in fester Auflösung
     (cm, mrad …), gespeichert als Unterschied zur vorigen Probe in Basis 36. So bleibt eine
     Minute Fahrt bei etwa 20 KB. Die Vorhersage (online) braucht der Rekord nicht. */
  var KANAL = [["t", 100], ["x", 100], ["y", 100], ["a", 1000], ["vx", 10], ["vy", 10], ["s", 10], ["g", 1]];
  function packe(aufnahme) {
    var P = aufnahme.proben, n = P.length;
    if (!n) return null;
    var nr = P[0].r.length, nan = P[0].an ? P[0].an.length : 0;
    var zahlen = [], alt = [];
    for (var i = 0; i < n; i++) {
      if (i % 2 && i !== n - 1) continue;              // 10 Hz, die letzte Probe immer
      var p = P[i], z = [];
      KANAL.forEach(function (k) { z.push(Math.round(p[k[0]] * k[1])); });
      z.push(p.h < 0 ? -1 : Math.round(p.h * 100));
      for (var j = 0; j < nr; j++) z.push(Math.round(p.r[j] * (j % 3 === 2 ? 100 : 1000)));
      for (j = 0; j < nan; j++) z.push(Math.round((p.an ? p.an[j] : 0) * (j % 3 === 2 ? 1000 : 100)));
      z.forEach(function (v, k) { zahlen.push((v - (alt[k] || 0)).toString(36)); });
      alt = z;
    }
    var e = aufnahme.ergebnis || {};
    return { v: 1, info: aufnahme.info, nr: nr, nan: nan, erg: { ziel: !!e.ziel, zielZeit: e.zielZeit || null, strecke: e.strecke || 0 },
             d: zahlen.join(",") };
  }
  function entpacke(daten) {
    if (!daten || daten.v !== 1 || typeof daten.d !== "string") return null;
    var nr = daten.nr | 0, nan = daten.nan | 0, breite = KANAL.length + 1 + nr + nan;
    var w = daten.d.split(","), alt = [], auf = new Aufnahme(daten.info || {});
    if (w.length % breite) return null;
    for (var i = 0; i < w.length; i += breite) {
      var z = [];
      for (var k = 0; k < breite; k++) z.push((alt[k] || 0) + parseInt(w[i + k], 36));
      alt = z;
      var p = { r: [], an: nan ? [] : null, b: 1 };
      KANAL.forEach(function (kn, k) { p[kn[0]] = z[k] / kn[1]; });
      var h = z[KANAL.length]; p.h = h < 0 ? -1 : h / 100;
      for (var j = 0; j < nr; j++) p.r.push(z[KANAL.length + 1 + j] / (j % 3 === 2 ? 100 : 1000));
      for (j = 0; j < nan; j++) p.an.push(z[KANAL.length + 1 + nr + j] / (j % 3 === 2 ? 1000 : 100));
      auf.proben.push(p);
    }
    auf.ergebnis = daten.erg || null;
    return auf.proben.some(function (p) { return !isFinite(p.x) || !isFinite(p.t); }) ? null : auf;
  }

  FF.Geist = { Aufnahme: Aufnahme, Geist: Geist, vergleiche: vergleiche, streckeBei: streckeBei, packe: packe, entpacke: entpacke };
})();
