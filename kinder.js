/* ===========================================================================
   Fiete Flitzer – kinder.js
   ---------------------------------------------------------------------------
   So sehen Fiete und Jonte aus: Gesicht, Haare, Augen, Brille.
   Nachgebaut nach einem Foto der beiden (Steckbrief: docs/KINDER.md).

   Die Datei ist eigenständig. Sie braucht nur einen Canvas-2D-Kontext und
   keine andere Spieldatei. Die Vorschau werkzeuge/kinder-vorschau.html
   zeigt beide Kinder in allen Größen.

   Koordinaten wie im Spiel: Meter, y nach oben, das Kind schaut nach +x
   (Dreiviertel-Ansicht). Gezeichnet wird in „Kopf-Einheiten“: 1 = Kopfradius r.
   Dadurch skalieren auch Linienbreiten und Verläufe mit dem Kopf.

   Schnittstelle (FF.Kinder):
     zeichneKopf(ctx, x, y, r, ausdruck, raumhelm, kind, wind, zeit)
         Kopf mit Mittelpunkt (x, y) und Radius r. Gleiche Parameter wie das
         bisherige zeichneKind() in grafik.js, also direkt austauschbar.
           ausdruck  "normal" | "freude" | "staunen"
           kind      Eintrag aus CONFIG.kinder (wichtig ist nur kind.id)
           wind      0..1 Fahrtwind (Haare wehen), zeit in Sekunden
     zeichneKopfbild(ctx, b, h, kind, ausdruck, zeit)
         Nur-Kopf-Bild in einem Rechteck b × h (Bildschirm-Pixel, y nach
         unten). Beide Kinder haben darin dieselbe Kopfgröße.
     aussehenVon(kind)   Steckbrief-Daten des Kindes (Farben, Frisur …),
                         mit kind.variante schon passend zur gewählten Variante
     AUSSEHEN            alle Steckbriefe, nach id
     VARIANTEN           wählbare Varianten je Kind (Garage → „Look“), nach id
   =========================================================================== */

var FF = globalThis.FF = globalThis.FF || {};

(function () {
  "use strict";

  /* =========================================================================
     1) STECKBRIEFE – hier ändert man das Aussehen
       haut, hautRand        Hautfarbe und Kontur (auch für Hals und Hände)
       wangen                Farbe der Bäckchen
       haar, haarHell,       Haarfarbe: Grundton, Glanz/Spitzen, Schatten
       haarDunkel
       brauen, augen         Augenbrauen, Iris
       frisur                "pony" (Fiete) | "dutt" | "lang" (Jonte)
       gesicht.breite        < 1 = schmaleres Gesicht
       gesicht.hoehe         > 1 = längeres Gesicht (Kinn tiefer)
       gesicht.kinn          0..0.3: Kinn schmaler, spitzer; < 0: breiterer, kantiger Kiefer
       brauenDicke           Dicke der Augenbrauen (1 = normal), brauenBogen: 1 = gewölbt, 0 = gerade
       wimpern               Stärke des Wimpernkranzes (1 = normal)
       ohr                   Ohrgröße (1 = normal, größer = abstehend)
       brille                null = keine, sonst Rahmen- und Glasfarbe
       mund                  "verschmitzt" | "schief" | "lachen" (Form des Lächelns)
     Nur wenn nötig (sonst gilt die Grundform):
       linie                 Dicke der Konturen in Kopf-Einheiten (normal 0.085)
       augenForm             "klar" = kleiner, ohne Lidstrich und Rand
       brille.gross          true = größere Gläser mit dünnerem Rahmen
       dutt                  "klein" = kleiner, unregelmäßiger Dutt oben auf dem Kopf
       nackenFrei            true = beim Dutt sind die Haare aus dem Nacken hochgebunden
       haarLaenge            offene Haare: 1 = bis zur Rückenmitte, kleiner = kürzer
       haerchen              false = keine losen Härchen und kein Glanzstreifen
       gesicht.umriss        eigene Punktliste statt Kreis mit Kinn
     ========================================================================= */
  var AUSSEHEN = {
    // Fiete: rotblond (Kupfergold mit dunklerem Ansatz), Pony seitlich in die
    // Stirn gekämmt, Ohren halb unter den Haaren, rundes Gesicht, braune Augen
    fiete: {
      haut: "#ffdcc6", hautRand: "#d99a7c", wangen: "rgba(255,112,100,0.34)",
      haar: "#dc9a52", haarHell: "#f6cd8c", haarDunkel: "#a2622d",
      brauen: "#c08a55", augen: "#5c3519",
      frisur: "pony",
      gesicht: { breite: 1, hoehe: 1, kinn: 0.04 },
      ohr: 1,
      brille: null,
      mund: "verschmitzt"
    },
    // Jonte (Version 82, nach neuen Fotos): braune Haare, oben zum kleinen Dutt
    // gebunden, Nacken und hohe Stirn frei, große runde Brille mit dünnem
    // schwarzem Rahmen, feine helle Augenbrauen, braune Augen, breites Lachen.
    // Bewusst ohne Lidstrich, Bäckchen und rote Lippen: Er ist ein Junge
    jonte: {
      haut: "#ffdcc9", hautRand: "#d69c84", wangen: null,
      haar: "#8a684c", haarHell: "#b08d6c", haarDunkel: "#5a4030",
      brauen: "#a5805f", augen: "#563520", brauenBogen: 0.4, augenForm: "klar",
      frisur: "dutt",                // "dutt" oder "lang" = offen, glatt bis über die Schulter
      dutt: "klein", nackenFrei: true, haarLaenge: 0.72, haerchen: false,
      linie: 0.06,
      gesicht: { breite: 0.96, hoehe: 1.02, kinn: 0, umriss: [
        [1, 0], [0.96, -0.3], [0.88, -0.6], [0.74, -0.85], [0.52, -1.0], [0.22, -1.04], [-0.12, -0.99], [-0.46, -0.83], [-0.79, -0.55],
        [-1, 0], [-0.92, 0.38], [-0.71, 0.71], [-0.38, 0.92], [0, 1], [0.38, 0.92], [0.71, 0.71], [0.92, 0.38]
      ] },
      ohr: 1.12,
      brille: { rahmen: "#1d1918", glas: "rgba(214,236,255,0.18)", gross: true },
      mund: "lachen"
    }
  };

  /* Varianten, die man in der Garage wählen kann („Look“). Die erste ist die
     Grundform. Felder einer Variante ergänzen bzw. überschreiben den Steckbrief.
       kappe   schwarze Baseball-Cap (Farben: Stoff, Schatten, Glanz, Schirm) */
  var VARIANTEN = {
    fiete: [
      { id: "pony", name: "Ohne Cap", icon: "👦" },
      { id: "cap", name: "Mit Cap", icon: "🧢",
        kappe: { stoff: "#2b2b31", schatten: "#121216", glanz: "#5a5a66", schirm: "#1a1a1f" } }
    ],
    jonte: [
      { id: "dutt", name: "Mit Dutt", icon: "🍩", frisur: "dutt" },
      { id: "lang", name: "Haare offen", icon: "💇", frisur: "lang" }
    ]
  };
  /* Eigener Charakter (Version 38): Auswahl im Spiel → Steckbrief.
     Haare: kurz = Pony wie Fiete, mittel = Pony mit Haaren bis zum Kinn,
     lang = offen bis zur Rückenmitte. */
  var EIGEN_FARBEN = {
    haar: {
      blond:     { name: "Blond",      farbe: ["#e8c36a", "#f8e2a0", "#b48a3c"] },
      rotblond:  { name: "Rotblond",   farbe: ["#dc9a52", "#f6cd8c", "#a2622d"] },
      rot:       { name: "Rot",        farbe: ["#c4532a", "#e8834f", "#8a3216"] },
      hellbraun: { name: "Hellbraun",  farbe: ["#9a7a5e", "#c6a888", "#64493a"] },
      braun:     { name: "Braun",      farbe: ["#6b4630", "#916650", "#432a1b"] },
      schwarz:   { name: "Schwarz",    farbe: ["#2e2724", "#55493f", "#141110"] },
      blau:      { name: "Blau",       farbe: ["#3f7fe0", "#8fc0ff", "#22509e"] },
      pink:      { name: "Pink",       farbe: ["#ff7ab8", "#ffb6da", "#c94487"] }
    },
    augen: {
      braun: { name: "Braun", farbe: "#5c3519" }, blau: { name: "Blau", farbe: "#3a78c8" },
      gruen: { name: "Grün", farbe: "#3f8f4a" }, grau: { name: "Grau", farbe: "#6f7f8f" },
      hasel: { name: "Haselnuss", farbe: "#8a6a2f" }
    },
    // Hautfarben von sehr hell bis sehr dunkel (Version 69: zwölf Töne; die Reihenfolge im Spielstand-Code steht in spielstand.js)
    haut: {
      porzellan:  { name: "Porzellan",   farbe: ["#fde7dc", "#dea58e"] },
      hell:       { name: "Hell",        farbe: ["#ffdcc6", "#d99a7c"] },
      pfirsich:   { name: "Pfirsich",    farbe: ["#f8cfae", "#d0916b"] },
      mittel:     { name: "Mittel",      farbe: ["#f0c19c", "#c48a64"] },
      gelbbeige:  { name: "Gelbbeige",   farbe: ["#f2d0a0", "#c99d62"] },
      oliv:       { name: "Oliv",        farbe: ["#d9a578", "#a87148"] },
      bronze:     { name: "Bronze",      farbe: ["#c98d5f", "#96603a"] },
      karamell:   { name: "Karamell",    farbe: ["#b57a4e", "#865229"] },
      dunkel:     { name: "Dunkel",      farbe: ["#9c6a45", "#6d4529"] },
      kakao:      { name: "Kakao",       farbe: ["#7e5233", "#563620"] },
      schokolade: { name: "Schokolade",  farbe: ["#5f3b25", "#412618"] },
      ebenholz:   { name: "Ebenholz",    farbe: ["#43281a", "#2c1810"] }
    },
    // Brillengläser (Version 69): Tönung als rgba, anzeige = Farbe für den Auswahlknopf
    glas: {
      klar:  { name: "Klar",        farbe: "#d6ecff", glas: "rgba(214,236,255,0.22)" },
      blau:  { name: "Blau",        farbe: "#6eaaff", glas: "rgba(110,170,255,0.45)" },
      rosa:  { name: "Rosa",        farbe: "#ff8cc8", glas: "rgba(255,140,200,0.45)" },
      gruen: { name: "Grün",        farbe: "#6edc96", glas: "rgba(110,220,150,0.45)" },
      gelb:  { name: "Gelb",        farbe: "#ffd23f", glas: "rgba(255,210,63,0.42)" },
      dunkel:{ name: "Sonnenbrille", farbe: "#1e1e28", glas: "rgba(25,25,35,0.78)" }
    },
    // Brillenformen: rund (wie Jontes Brille), eckig, Katzenauge, Herz
    brille: ["rund", "eckig", "katze", "herz"],
    // Rahmenfarben zur Schnellwahl (frei wählbar ist jede Farbe)
    rahmen: ["#1d1918", "#6b4630", "#e03a3a", "#ff7ab8", "#ff9f1c", "#ffd23f", "#3fbf5a", "#3f7fe0", "#8a4fd8", "#ffffff", "#b8c0cc", "#d9a441"]
  };
  function setzeEigenes(id, e) {
    if (typeof id === "object") { e = id; id = "eigen"; }
    e = e || {};
    var H = (EIGEN_FARBEN.haar[e.haarfarbe] || EIGEN_FARBEN.haar.braun).farbe;
    var Au = (EIGEN_FARBEN.augen[e.augen] || EIGEN_FARBEN.augen.braun).farbe;
    var Ht = (EIGEN_FARBEN.haut[e.haut] || EIGEN_FARBEN.haut.hell).farbe;
    var maedchen = e.geschlecht === "w";
    var hatBrille = EIGEN_FARBEN.brille.indexOf(e.brille) >= 0;
    var BG = (EIGEN_FARBEN.glas[e.brilleGlas] || EIGEN_FARBEN.glas.klar).glas;
    AUSSEHEN[id] = {
      haut: Ht[0], hautRand: Ht[1], wangen: maedchen ? "rgba(255,112,110,0.36)" : "rgba(255,120,110,0.16)",
      haar: H[0], haarHell: H[1], haarDunkel: H[2],
      brauen: H[2], augen: Au,
      brauenDicke: maedchen ? 0.9 : 1.4, brauenBogen: maedchen ? 1 : 0.4, wimpern: maedchen ? 1.3 : 0.5,
      frisur: e.haare === "lang" ? "lang" : e.haare === "mittel" ? "mittel" : "pony",
      gesicht: maedchen ? { breite: 0.97, hoehe: 1.0, kinn: 0.1 } : { breite: 0.98, hoehe: 1.02, kinn: -0.03 },
      ohr: 1, mund: maedchen ? "verschmitzt" : "schief",
      brille: hatBrille ? { form: e.brille, rahmen: /^#[0-9a-f]{6}$/i.test(e.brilleFarbe) ? e.brilleFarbe : "#1d1918", glas: BG } : null
    };
    mitVariante = {};
  }

  function varianteVon(id, vid) {
    var L = VARIANTEN[id] || [];
    for (var i = 0; i < L.length; i++) if (L[i].id === vid) return L[i];
    return null;
  }

  // Steckbrief + gewählte Variante (zwischengespeichert, denn das läuft in jedem Bild)
  var mitVariante = {};
  ["eigen", "eigen2", "eigen3", "eigen4", "eigen5"].forEach(function (id) { setzeEigenes(id, {}); });   // Grundform der eigenen Charaktere
  function aussehenVon(kind) {
    var A = grundAussehen(kind), v = kind && kind.variante ? varianteVon(kind.id, kind.variante) : null;
    if (!v || v === (VARIANTEN[kind.id] || [])[0]) return A;
    var key = kind.id + "|" + v.id;
    if (!mitVariante[key]) {
      var M = {}, k;
      for (k in A) M[k] = A[k];
      for (k in v) if (k !== "id" && k !== "name" && k !== "icon") M[k] = v[k];
      mitVariante[key] = M;
    }
    return mitVariante[key];
  }

  // Ältere oder neue Einträge ohne Steckbrief: aus den CONFIG-Feldern ableiten
  function grundAussehen(kind) {
    if (kind && AUSSEHEN[kind.id]) return AUSSEHEN[kind.id];
    if (!kind || !kind.haar) return AUSSEHEN.fiete;
    return {
      haut: kind.haut, hautRand: kind.hautRand, wangen: "rgba(255,120,110,0.3)",
      haar: kind.haar, haarHell: kind.haarHell || kind.haar, haarDunkel: kind.haarDunkel,
      brauen: kind.haarDunkel, augen: kind.augen,
      frisur: kind.frisur === "lang" ? "lang" : "pony",
      gesicht: { breite: 0.5 + 0.5 * (kind.breite || 1), hoehe: 1, kinn: 0.05 },
      ohr: 1, brille: null, mund: "verschmitzt"
    };
  }

  /* =========================================================================
     2) HELFER
     ========================================================================= */
  var GRAD = Math.PI / 180;

  // Punkt auf einem Kreis um den Kopfmittelpunkt (Winkel in Grad, Radius in r)
  function pol(w, rr, spitz) { return [Math.cos(w * GRAD) * rr, Math.sin(w * GRAD) * rr, spitz]; }

  // Glatte Kurve durch Punkte [x, y, spitz?] (Catmull-Rom als Bézier).
  // spitz = true macht an diesem Punkt eine Ecke (Haarspitzen).
  function kurve(ctx, P, geschlossen) {
    var n = P.length, k = 1 / 6;
    function pt(i) {
      if (geschlossen) return P[(i + n) % n];
      return P[Math.max(0, Math.min(n - 1, i))];
    }
    ctx.moveTo(P[0][0], P[0][1]);
    for (var i = 0; i < (geschlossen ? n : n - 1); i++) {
      var p0 = pt(i - 1), p1 = pt(i), p2 = pt(i + 1), p3 = pt(i + 2);
      var c1x = p1[2] ? p1[0] : p1[0] + (p2[0] - p0[0]) * k, c1y = p1[2] ? p1[1] : p1[1] + (p2[1] - p0[1]) * k;
      var c2x = p2[2] ? p2[0] : p2[0] - (p3[0] - p1[0]) * k, c2y = p2[2] ? p2[1] : p2[1] - (p3[1] - p1[1]) * k;
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p2[0], p2[1]);
    }
    if (geschlossen) ctx.closePath();
  }
  function strich(ctx, P) { ctx.beginPath(); kurve(ctx, P, false); ctx.stroke(); }

  // Punktliste verschieben (z. B. für wehende Haare)
  function verschiebe(P, fn) { return P.map(function (p) { var d = fn(p); return [p[0] + d[0], p[1] + d[1], p[2]]; }); }

  function radial(ctx, x, y, r, stopps) {
    var v = ctx.createRadialGradient(x, y, 0, x, y, r);
    stopps.forEach(function (s) { v.addColorStop(s[0], s[1]); });
    return v;
  }

  // Wie viele Gerätepixel ist eine Kopf-Einheit groß? Kleine Köpfe (im Auto,
  // in der Fortschrittsleiste) bekommen dickere Linien und weniger Details.
  function pixelJeEinheit(ctx) {
    if (!ctx.getTransform) return 100;
    var t = ctx.getTransform();
    return Math.hypot(t.a, t.b);
  }

  /* =========================================================================
     3) GESICHT, OHR, AUGEN, MUND
     ========================================================================= */
  function gesichtUmriss(G) {
    if (G.umriss) return G.umriss;
    var P = [];
    for (var i = 0; i < 20; i++) {
      var t = i / 20 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      if (s < 0) {
        var u = s * s;
        P.push([c * (1 - G.kinn * u) + 0.06 * u, s * G.hoehe]);    // Kinn etwas nach vorne
      } else P.push([c, s]);
    }
    return P;
  }

  function zeichneGesicht(ctx, A, lw) {
    var G = A.gesicht;
    ctx.beginPath(); kurve(ctx, gesichtUmriss(G), true);
    // weicher Verlauf: vorne heller, zum Hinterkopf etwas dunkler
    ctx.fillStyle = radial(ctx, 0.38, 0.12, 1.5, [[0, A.haut], [0.55, A.haut], [1, A.hautRand]]);
    ctx.fill();
    ctx.strokeStyle = A.hautRand; ctx.lineWidth = lw; ctx.stroke();
    // Nase (kleine Stupsnase am vorderen Rand)
    ctx.fillStyle = A.haut;
    ctx.beginPath(); ctx.moveTo(0.985, 0.08);
    ctx.quadraticCurveTo(1.19, -0.06, 0.96, -0.17); ctx.fill(); ctx.stroke();
  }

  function zeichneOhr(ctx, A, x, y, lw) {
    var f = A.ohr;
    ctx.save();
    ctx.translate(x, y); ctx.rotate((1 - f) * 0.7);            // abstehendes Ohr leicht gekippt
    ctx.fillStyle = A.haut; ctx.strokeStyle = A.hautRand; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.ellipse(0, 0, 0.17 * f, 0.23 * f, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(214,120,100,0.28)";
    ctx.beginPath(); ctx.ellipse(0.01, -0.01, 0.09 * f, 0.14 * f, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -0.01, 0.085 * f, -1.2, 1.25); ctx.stroke();
    ctx.restore();
  }

  // Augen: das vordere groß, das hintere etwas kleiner (Dreiviertel-Ansicht)
  function zeichneAugen(ctx, A, augen, ausdruck, lw) {
    var kreis = function (x, y, r, farbe) { ctx.fillStyle = farbe; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
    augen.forEach(function (a) {
      var ax = a[0], ay = a[1], f = a[2];
      if (A.augenForm === "klar" && ausdruck !== "freude") {
        // Jonte: offene Augen ohne Lidstrich und Rand
        var st = ausdruck === "staunen" ? 1.12 : 1;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.ellipse(ax, ay, 0.155 * f * st, 0.17 * f * st, 0, 0, Math.PI * 2); ctx.fill();
        kreis(ax + 0.03 * f, ay, 0.115 * f, A.augen);
        kreis(ax + 0.035 * f, ay, 0.065 * f, "#1f120a");
        kreis(ax + 0.075 * f, ay + 0.045, 0.03 * f, "#ffffff");
        return;
      }
      if (ausdruck === "freude") {
        ctx.strokeStyle = "#3b2416"; ctx.lineWidth = lw * 1.4;
        ctx.beginPath(); ctx.arc(ax, ay - 0.07, 0.12 * f, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
        return;
      }
      var gr = ausdruck === "staunen" ? 1.2 : 1;
      var rx = 0.16 * f * gr, ry = 0.2 * f * gr;
      ctx.fillStyle = "#ffffff"; ctx.strokeStyle = A.hautRand; ctx.lineWidth = lw * 0.55;
      ctx.beginPath(); ctx.ellipse(ax, ay, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      var iris = (ausdruck === "staunen" ? 0.1 : 0.125) * f;
      ctx.save();
      ctx.beginPath(); ctx.ellipse(ax, ay, rx, ry, 0, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = radial(ctx, ax + 0.04 * f, ay - 0.02, iris, [[0, A.augen], [0.75, A.augen], [1, "#2e1a0c"]]);
      ctx.beginPath(); ctx.arc(ax + 0.04 * f, ay - 0.02, iris, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = "#1f120a";
      ctx.beginPath(); ctx.arc(ax + 0.055 * f, ay - 0.02, 0.055 * f, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(ax + 0.09 * f, ay + 0.04, 0.035 * f, 0, Math.PI * 2); ctx.fill();
      // Wimpernkranz oben
      ctx.strokeStyle = "#3b2416"; ctx.lineWidth = lw * 0.9 * (A.wimpern === undefined ? 1 : A.wimpern);
      ctx.beginPath(); ctx.ellipse(ax, ay, rx, ry, 0, Math.PI * 0.18, Math.PI * 0.82); ctx.stroke();
    });
  }

  function zeichneBrauen(ctx, A, brauen, ausdruck, lw) {
    var hoch = ausdruck === "staunen" ? 0.07 : 0;
    var bogen = A.brauenBogen === undefined ? 1 : A.brauenBogen;
    ctx.strokeStyle = A.brauen; ctx.lineWidth = lw * 1.15 * (A.brauenDicke || 1);
    brauen.forEach(function (b) {
      ctx.beginPath(); ctx.moveTo(b[0], b[1] + hoch);
      ctx.quadraticCurveTo((b[0] + b[2]) / 2, Math.max(b[1], b[3]) + 0.06 * bogen + hoch, b[2], b[3] + hoch); ctx.stroke();
    });
  }

  /* Jonte: breites Lachen mit Zahnreihe, schmale braune Kontur (keine roten Lippen) */
  function zeichneLachen(ctx, ausdruck, lw) {
    ctx.fillStyle = "#7a3430";
    if (ausdruck === "staunen") {
      ctx.beginPath(); ctx.ellipse(0.6, -0.56, 0.07, 0.09, 0, 0, Math.PI * 2); ctx.fill();
      return;
    }
    var auf = ausdruck === "freude" ? 0.2 : 0.1;      // wie weit der Mund offen ist
    function form() {
      ctx.beginPath(); ctx.moveTo(0.36, -0.47);
      ctx.quadraticCurveTo(0.6, -0.57, 0.86, -0.43);
      ctx.quadraticCurveTo(0.8, -0.55 - auf, 0.6, -0.56 - auf);
      ctx.quadraticCurveTo(0.44, -0.55 - auf * 0.8, 0.36, -0.47); ctx.closePath();
    }
    ctx.save();
    form(); ctx.fill(); ctx.clip();
    ctx.fillStyle = "#ffffff";                         // obere Zahnreihe
    ctx.beginPath(); ctx.moveTo(0.3, -0.4); ctx.lineTo(0.9, -0.36); ctx.lineTo(0.9, -0.55);
    ctx.quadraticCurveTo(0.6, -0.7, 0.3, -0.56); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "#7a5040"; ctx.lineWidth = lw * 0.6;
    form(); ctx.stroke();
  }

  function zeichneMund(ctx, A, ausdruck, lw) {
    if (A.mund === "lachen") { zeichneLachen(ctx, ausdruck, lw); return; }
    ctx.strokeStyle = "#b45a46"; ctx.lineWidth = lw * 1.2;
    if (ausdruck === "staunen") {
      ctx.fillStyle = "#b8323c";
      ctx.beginPath(); ctx.ellipse(0.66, -0.47, 0.08, 0.11, 0, 0, Math.PI * 2); ctx.fill();
    } else if (ausdruck === "freude") {
      ctx.fillStyle = "#b8323c";
      ctx.beginPath(); ctx.moveTo(0.38, -0.33);
      ctx.quadraticCurveTo(0.64, -0.8, 0.9, -0.3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.moveTo(0.44, -0.35); ctx.lineTo(0.84, -0.33);
      ctx.lineTo(0.8, -0.41); ctx.lineTo(0.48, -0.43); ctx.closePath(); ctx.fill();
    } else if (A.mund === "schief") {
      // Jungen (eigener Charakter): schiefes Lächeln, rechts höher, Mund einen Spalt offen
      ctx.fillStyle = "#a83a3c";
      ctx.beginPath(); ctx.moveTo(0.44, -0.47);
      ctx.quadraticCurveTo(0.66, -0.62, 0.88, -0.34);
      ctx.quadraticCurveTo(0.66, -0.5, 0.44, -0.47); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.moveTo(0.56, -0.49); ctx.quadraticCurveTo(0.7, -0.51, 0.8, -0.42);
      ctx.quadraticCurveTo(0.68, -0.47, 0.56, -0.49); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0.4, -0.45);
      ctx.quadraticCurveTo(0.66, -0.64, 0.9, -0.32); ctx.stroke();
    } else {
      // Fiete: Lippen zusammen, verschmitzt, ein Mundwinkel etwas höher
      ctx.beginPath(); ctx.moveTo(0.43, -0.4);
      ctx.quadraticCurveTo(0.63, -0.56, 0.87, -0.33); ctx.stroke();
      ctx.lineWidth = lw * 0.8;
      ctx.beginPath(); ctx.moveTo(0.85, -0.29); ctx.lineTo(0.9, -0.36); ctx.stroke();
    }
  }

  /* =========================================================================
     4) FRISUREN
     ========================================================================= */

  /* Fiete: voller, weicher Schopf. Der Pony fällt seitlich in die Stirn und
     läuft nach vorne in Spitzen aus; die Haare bedecken die Ohren halb. */
  function haarePony(ctx, A, wind, zeit, lw, detail) {
    var w = wind * 0.12, wackel = Math.sin(zeit * 11) * 0.03 * wind;
    var P = [
      pol(38, 1.12), pol(60, 1.2), pol(84, 1.23), pol(108, 1.22), pol(130, 1.2),     // Oberkopf
      pol(150, 1.19, true), pol(161, 1.15), pol(174, 1.18, true), pol(186, 1.13),    // lockere Büschel hinten
      pol(199, 1.14, true), pol(209, 1.09),
      [-0.7, -0.78, true], [-0.58, -0.68], [-0.47, -0.9, true],                      // Nacken
      [-0.38, -0.5], [-0.32, -0.12], [-0.14, -0.04], [0.02, -0.04],                  // über dem Ohr
      [0.04, -0.16, true], [0.06, 0.16], [0.14, 0.44],                               // Koteletten, Schläfe
      [0.32, 0.37, true], [0.36, 0.53], [0.56, 0.34, true], [0.6, 0.5],              // Pony: Strähnen nach vorne gekämmt
      [0.8, 0.31, true], [0.84, 0.47], [1.03, 0.3, true], [1.06, 0.48]
    ];
    // Fahrtwind drückt den Hinterkopf-Schopf nach hinten
    P = verschiebe(P, function (p) {
      var hinten = Math.max(0, -p[0]);
      return [-w * hinten - wackel * hinten, 0];
    });
    ctx.beginPath(); kurve(ctx, P, true);
    ctx.fillStyle = radial(ctx, 0.5, 0.78, 2.0, [[0, A.haarHell], [0.3, A.haarHell], [0.62, A.haar], [1, A.haarDunkel]]);
    ctx.fill();
    ctx.strokeStyle = A.haarDunkel; ctx.lineWidth = lw; ctx.stroke();
    if (!detail) return;
    // Strähnen: vom Scheitel schwungvoll nach vorne in die Pony-Spitzen …
    ctx.strokeStyle = A.haarDunkel; ctx.lineWidth = lw * 0.5; ctx.globalAlpha = 0.75 * detail;
    [
      [[-0.32, 1.02], [0.0, 0.9], [0.22, 0.6], [0.3, 0.4]],
      [[-0.18, 1.1], [0.24, 0.98], [0.48, 0.66], [0.54, 0.37]],
      [[0.02, 1.15], [0.48, 1.04], [0.74, 0.7], [0.78, 0.34]],
      [[0.3, 1.14], [0.76, 0.96], [0.96, 0.62], [1.0, 0.34]],
      // … und nach hinten zum Nacken
      [[-0.42, 1.0], [-0.8, 0.74], [-1.0 - w, 0.24]],
      [[-0.38, 0.8], [-0.74, 0.42], [-0.86 - w, -0.18]],
      [[-0.12, 0.6], [-0.3, 0.3], [-0.3, 0.02]]
    ].forEach(function (S) { strich(ctx, S); });
    ctx.globalAlpha = detail;
    ctx.strokeStyle = "rgba(255,250,232,0.6)"; ctx.lineWidth = lw * 0.9;
    strich(ctx, [[-0.2, 1.1], [0.14, 1.1], [0.42, 1.0]]);
    strich(ctx, [[0.36, 0.9], [0.56, 0.74], [0.64, 0.56]]);
    ctx.globalAlpha = 1;
  }

  /* Jonte: Haare glatt nach hinten gekämmt (Ansatz sichtbar, Stirn frei),
     Ohr frei. Wird von "dutt" und "lang" gemeinsam benutzt. */
  function haarKappe(ctx, A, lw, detail, aussen) {
    var P = [
      pol(48, 1.02), pol(70, aussen), pol(95, aussen + 0.01), pol(120, aussen + 0.01),
      pol(145, aussen), pol(170, aussen - 0.01), pol(195, aussen - 0.02), pol(220, 1.02),
      [-0.5, -0.88, true], [-0.42, -0.6], [-0.4, -0.2], [-0.37, 0.18],               // hinter dem Ohr
      [-0.2, 0.36], [0.02, 0.4], [0.16, 0.45, true],                                 // über dem Ohr zur Schläfe
      [0.28, 0.64], [0.46, 0.78]                                                     // Haaransatz über der Stirn
    ];
    var frei = A.nackenFrei && A.frisur === "dutt";
    // hochgebunden: Haaransatz läuft vom Ohr schräg zum Hinterkopf statt bis zum Kiefer
    if (frei) P = P.slice(0, 5).concat([pol(168, 1.03), pol(186, 1.02), pol(200, 1.01, true), [-0.72, -0.22], [-0.5, -0.12], [-0.38, 0.06]], P.slice(12));
    ctx.beginPath(); kurve(ctx, P, true);
    ctx.fillStyle = radial(ctx, 0.15, 0.95, 1.6, [[0, A.haarHell], [0.4, A.haar], [1, A.haarDunkel]]);
    ctx.fill();
    ctx.strokeStyle = A.haarDunkel; ctx.lineWidth = lw; ctx.stroke();
    if (!detail) return;
    // nach hinten gekämmte Strähnen
    ctx.strokeStyle = A.haarDunkel; ctx.lineWidth = lw * 0.5; ctx.globalAlpha = 0.75 * detail;
    [
      [[0.52, 0.82], [0.12, 1.0], [-0.36, 0.92]],
      [[0.34, 0.66], [0.0, 0.82], [-0.4, 0.82]],
      [[0.18, 0.5], [-0.1, 0.62], [-0.44, 0.72]],
      [[-0.32, 0.2], [-0.48, 0.48], [-0.5, 0.68]],
      frei ? [[-0.72, -0.1], [-0.76, 0.25], [-0.62, 0.64]] : [[-0.44, -0.56], [-0.62, 0.1], [-0.6, 0.64]]
    ].forEach(function (S) { strich(ctx, S); });
    if (A.haerchen !== false) {
      ctx.globalAlpha = detail;
      ctx.strokeStyle = "rgba(255,248,236,0.5)"; ctx.lineWidth = lw * 0.9;
      strich(ctx, [[0.36, 0.94], [0.0, 1.04], [-0.3, 1.0]]);
    }
    ctx.globalAlpha = 1;
  }

  // feine abstehende Härchen (wie auf dem Foto an Schläfe, Ohr und Nacken)
  function haerchen(ctx, A, wind, zeit, lw, detail) {
    var z = Math.sin(zeit * 13) * 0.04 * (0.3 + wind);
    ctx.strokeStyle = A.haarHell; ctx.lineWidth = lw * 0.4; ctx.globalAlpha = 0.85 * detail;
    [
      [[0.17, 0.46], [0.11, 0.3], [0.18 - z, 0.12]],
      [[0.22, 0.52], [0.2, 0.36], [0.27 - z, 0.24]],
      [[0.46, 0.8], [0.54, 0.92 + z], [0.64, 0.95]],
      [[0.58, 0.86], [0.68, 0.96 + z], [0.78, 0.93]],
      [[-0.37, 0.1], [-0.43, -0.04], [-0.4 - z, -0.18]],
      [[-0.47, -0.7], [-0.55 - z, -0.84], [-0.52, -0.96]]
    ].forEach(function (S) { strich(ctx, S); });
    ctx.globalAlpha = 1;
  }

  /* Kleiner, locker gebundener Dutt oben auf dem Kopf (Jonte) */
  var DUTT_KLEIN = [0.27, 0.25, 0.29, 0.26, 0.28, 0.25, 0.28, 0.26, 0.27, 0.26, 0.27];   // Radien rundum, leicht unregelmäßig
  function haareDuttKlein(ctx, A, wind, lw, detail) {
    var x = -0.3 - wind * 0.04, y = 1.1;
    ctx.beginPath();
    kurve(ctx, DUTT_KLEIN.map(function (r, i) {
      var w = i / DUTT_KLEIN.length * Math.PI * 2;
      return [x + Math.cos(w) * r, y + Math.sin(w) * r * 0.86];
    }), true);
    ctx.fillStyle = radial(ctx, x + 0.08, y + 0.1, 0.36, [[0, A.haarHell], [0.5, A.haar], [1, A.haarDunkel]]);
    ctx.fill();
    ctx.strokeStyle = A.haarDunkel; ctx.lineWidth = lw; ctx.stroke();
    if (!detail) return;
    ctx.lineWidth = lw * 0.5; ctx.globalAlpha = detail;
    strich(ctx, [[x - 0.17, y - 0.03], [x - 0.02, y + 0.12], [x + 0.15, y + 0.05]]);
    strich(ctx, [[x - 0.1, y - 0.12], [x + 0.03, y], [x + 0.17, y - 0.07]]);
    ctx.globalAlpha = 1;
  }

  /* Dutt hinten oben, mit Haargummi */
  function haareDutt(ctx, A, wind, lw, detail, teil) {
    if (A.dutt === "klein") { if (teil === "hinten") haareDuttKlein(ctx, A, wind, lw, detail); return; }
    var bx = -0.5 - wind * 0.04, by = 0.97, br = 0.34;
    if (teil === "hinten") {
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = radial(ctx, bx + 0.1, by + 0.12, br * 1.2, [[0, A.haarHell], [0.5, A.haar], [1, A.haarDunkel]]);
      ctx.fill();
      ctx.strokeStyle = A.haarDunkel; ctx.lineWidth = lw; ctx.stroke();
      if (detail) {
        ctx.lineWidth = lw * 0.6; ctx.globalAlpha = detail;
        ctx.beginPath(); ctx.arc(bx + 0.03, by + 0.02, br * 0.62, 0.3, 3.6); ctx.stroke();
        ctx.beginPath(); ctx.arc(bx + 0.05, by + 0.04, br * 0.3, 1.2, 4.6); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      return;
    }
    // Haargummi: dunkles Band, wo der Dutt aus der Kappe kommt
    ctx.strokeStyle = "#4a3934"; ctx.lineWidth = lw * 1.1;
    ctx.beginPath(); ctx.arc(bx, by, br * 0.94, 4.35, 5.0); ctx.stroke();
  }

  /* Offene lange Haare: glatt hinter dem Kopf über den Rücken bis etwa zur
     Rückenmitte, unten leicht ungleiche Spitzen; wehen bei Tempo nach hinten.
     Vorne wie "dutt" hinters Ohr gestrichen. */
  function haareLangHinten(ctx, A, wind, zeit, lw, kurzer) {
    var w = wind * 0.5, u = wind * 0.35, welle = Math.sin(zeit * 9) * 0.08 * wind;
    var P = [
      pol(95, 1.06), pol(140, 1.13), [-1.13, 0.12], [-1.12, -0.6], [-1.08, -1.4],
      [-1.02, -2.02, true], [-0.88, -1.9], [-0.76, -2.08, true], [-0.62, -1.92], [-0.5, -2.0, true],
      [-0.38, -1.5], [-0.32, -0.7], [-0.3, -0.1], [0.1, 0.6]
    ];
    // „mittel“ (eigener Charakter): nur bis zum Kinn – die Punkte unter y = 0 werden gestaucht
    if (kurzer) P = P.map(function (p) { return p[1] < 0 ? [p[0] * (p[1] < -0.3 ? 1.02 : 1), p[1] * 0.42 - 0.05, p[2]] : p; });
    else if (A.haarLaenge) P = P.map(function (p) { return p[1] < 0 ? [p[0], p[1] * A.haarLaenge, p[2]] : p; });
    P = verschiebe(P, function (p) {
      var t = Math.max(0, Math.min(1, (0.2 - p[1]) / 2.2));              // unten weht es am stärksten
      return [-w * t + welle * t, u * t * t];
    });
    ctx.beginPath(); kurve(ctx, P, true);
    ctx.fillStyle = radial(ctx, -0.6, 0.4, 1.6, [[0, A.haar], [1, A.haarDunkel]]);
    ctx.fill();
    ctx.strokeStyle = A.haarDunkel; ctx.lineWidth = lw; ctx.stroke();
  }

  /* Schwarze Baseball-Cap (Fiete, Variante "cap"): Krone mit Nähten und Knopf,
     Schirm zeigt nach vorne. Die Kappe sitzt auf dem Haar: Pony und Nacken
     schauen darunter hervor. */
  function zeichneKappe(ctx, K, lw, detail) {
    var krone = [
      [0.84, 0.48, true], [0.97, 0.72], [0.84, 1.03], [0.5, 1.25], [0.02, 1.33], [-0.46, 1.25],
      [-0.85, 0.98], [-1.09, 0.6], [-1.12, 0.34, true], [-0.62, 0.33], [0.0, 0.38], [0.48, 0.44]
    ];
    ctx.beginPath(); kurve(ctx, krone, true);
    ctx.fillStyle = radial(ctx, 0.45, 1.05, 1.9, [[0, K.glanz], [0.35, K.stoff], [1, K.schatten]]);
    ctx.fill();
    ctx.strokeStyle = K.schatten; ctx.lineWidth = lw; ctx.stroke();
    if (detail) {
      // Nähte vom Knopf zum Rand und das Verschlussband hinten
      ctx.globalAlpha = 0.9 * detail; ctx.strokeStyle = K.schatten; ctx.lineWidth = lw * 0.5;
      strich(ctx, [[0.02, 1.32], [0.5, 1.02], [0.74, 0.5]]);
      strich(ctx, [[0.02, 1.32], [-0.18, 0.92], [-0.24, 0.38]]);
      strich(ctx, [[0.02, 1.32], [-0.62, 1.0], [-0.86, 0.36]]);
      ctx.beginPath(); ctx.ellipse(-0.98, 0.46, 0.1, 0.07, 0.3, Math.PI, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = lw * 0.9;
      strich(ctx, [[-0.3, 1.24], [0.2, 1.28], [0.58, 1.12]]);
      ctx.globalAlpha = 1;
    }
    // Knopf oben
    ctx.fillStyle = K.stoff; ctx.strokeStyle = K.schatten; ctx.lineWidth = lw * 0.7;
    ctx.beginPath(); ctx.ellipse(0.02, 1.35, 0.08, 0.05, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Schirm: leicht gebogen, Unterseite dunkler
    var schirm = [[0.5, 0.5, true], [0.84, 0.57], [1.18, 0.55], [1.4, 0.45, true], [1.32, 0.37], [1.0, 0.36], [0.62, 0.42]];
    ctx.beginPath(); kurve(ctx, schirm, true);
    ctx.fillStyle = K.schirm; ctx.fill();
    ctx.strokeStyle = K.schatten; ctx.lineWidth = lw; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.28)"; ctx.lineWidth = lw * 0.8;
    strich(ctx, [[0.72, 0.54], [1.04, 0.56], [1.3, 0.47]]);
  }

  /* Hüte der Outfits (Version 68, CONFIG.outfits[].hut). Sitzen über Haar und Cap, vorne bleiben Augen und Brauen frei.
     Rein Kulisse: die Physik kennt sie nicht, sie ragen nur ein Stück über den Kopf. */
  function zeichneHut(ctx, hut, lw) {
    if (hut !== "cowboy") return;
    var braun = "#a8743f", dunkel = "#6d4521", hell = "#c9955a", band = "#4a2f17";
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    // Krempe: breite Linse, die Enden zeigen nach oben
    ctx.beginPath();
    ctx.moveTo(-1.5, 0.92); ctx.quadraticCurveTo(-0.7, 0.42, 0.1, 0.46); ctx.quadraticCurveTo(0.95, 0.5, 1.58, 0.95);
    ctx.quadraticCurveTo(0.9, 0.78, 0.1, 0.8); ctx.quadraticCurveTo(-0.7, 0.8, -1.5, 0.92); ctx.closePath();
    ctx.fillStyle = braun; ctx.fill(); ctx.strokeStyle = dunkel; ctx.lineWidth = lw; ctx.stroke();
    // Krone: oben mit Delle (Cowboy-Form)
    ctx.beginPath();
    ctx.moveTo(-0.7, 0.8); ctx.lineTo(-0.58, 1.52); ctx.quadraticCurveTo(-0.34, 1.78, -0.02, 1.5);
    ctx.quadraticCurveTo(0.3, 1.78, 0.58, 1.5); ctx.lineTo(0.72, 0.8); ctx.quadraticCurveTo(0.05, 0.9, -0.7, 0.8); ctx.closePath();
    ctx.fillStyle = hell; ctx.fill(); ctx.stroke();
    // dunkles Hutband mit goldener Schnalle
    ctx.beginPath(); ctx.moveTo(-0.69, 0.82); ctx.quadraticCurveTo(0.05, 0.94, 0.71, 0.82); ctx.lineTo(0.69, 1.02);
    ctx.quadraticCurveTo(0.05, 1.12, -0.67, 1.02); ctx.closePath(); ctx.fillStyle = band; ctx.fill();
    ctx.fillStyle = "#ffd23f"; ctx.fillRect(0.3, 0.88, 0.2, 0.2);
    ctx.fillStyle = band; ctx.fillRect(0.34, 0.92, 0.12, 0.12);
    ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.lineWidth = lw * 0.7;
    ctx.beginPath(); ctx.moveTo(-0.45, 1.3); ctx.quadraticCurveTo(-0.38, 1.5, -0.2, 1.55); ctx.stroke();
  }

  /* Sturzhelm (Version 78): auf Ein- und Zweirädern (config.fahrzeuge[].sturzhelm). Sitzt statt Cap, Hut und Dutt auf dem Haar,
     Augen und Brauen bleiben frei. farbe: "#rrggbb" (Einstellungen → Helmfarbe), Schatten und Glanz liegen halb durchsichtig darüber. */
  var HELM_FARBE = "#e8413b";
  function helmPfad(ctx) {
    ctx.beginPath(); kurve(ctx, [
      [1.06, 0.5, true], [1.08, 0.78], [0.88, 1.14], [0.48, 1.38], [-0.02, 1.46], [-0.54, 1.36],
      [-0.98, 1.04], [-1.24, 0.56], [-1.26, 0.08, true], [-0.94, -0.02], [-0.6, 0.16], [-0.3, 0.42], [0.1, 0.5], [0.6, 0.5]
    ], true);
  }
  function zeichneSturzhelm(ctx, farbe, lw, detail) {
    var rand = "#2b2f3a";
    // Kinnriemen: vom Ohr zum Kinn
    ctx.strokeStyle = rand; ctx.lineWidth = lw * 1.1;
    strich(ctx, [[-0.42, 0.28], [-0.2, -0.42], [0.2, -0.93]]);
    strich(ctx, [[0.06, 0.46], [-0.06, -0.1], [-0.2, -0.42]]);
    // Schale
    helmPfad(ctx); ctx.fillStyle = farbe; ctx.fill();
    ctx.save(); helmPfad(ctx); ctx.clip();
    ctx.fillStyle = radial(ctx, 0.4, 1.0, 2.0, [[0, "rgba(255,255,255,0.38)"], [0.35, "rgba(255,255,255,0)"], [0.6, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,0.36)"]]);
    ctx.fillRect(-1.6, -0.4, 3.2, 2.2);
    // heller Streifen am unteren Rand
    ctx.strokeStyle = "rgba(255,255,255,0.88)"; ctx.lineWidth = 0.13;
    ctx.beginPath(); ctx.moveTo(1.2, 0.68); ctx.quadraticCurveTo(0.2, 0.76, -0.3, 0.62); ctx.quadraticCurveTo(-0.8, 0.36, -1.35, 0.26); ctx.stroke();
    ctx.restore();
    // Lüftungsschlitze
    ctx.fillStyle = "rgba(25,28,40,0.8)";
    [[0.56, 1.06, -0.55], [0.08, 1.16, -0.12], [-0.42, 1.04, 0.35]].forEach(function (s) {
      ctx.beginPath(); ctx.ellipse(s[0], s[1], 0.19, 0.07, s[2], 0, Math.PI * 2); ctx.fill();
    });
    helmPfad(ctx); ctx.strokeStyle = rand; ctx.lineWidth = lw; ctx.stroke();
    if (detail) {
      ctx.globalAlpha = detail; ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = lw * 0.9;
      strich(ctx, [[-0.3, 1.33], [0.1, 1.36], [0.45, 1.28]]); ctx.globalAlpha = 1;
    }
  }

  /* =========================================================================
     5) BRILLE – runde Gläser, kräftiger schwarzer Rahmen
     ========================================================================= */
  /* Pfad eines Brillenglases. u = +1: Außenseite (Ohr) rechts, −1: links */
  function linsenPfad(ctx, form, cx, cy, rx, ry, u) {
    ctx.beginPath();
    if (form === "eckig") {
      var w = rx * 1.02, hh = ry * 0.84, k = Math.min(w, hh) * 0.3;
      ctx.moveTo(cx - w + k, cy - hh); ctx.lineTo(cx + w - k, cy - hh); ctx.quadraticCurveTo(cx + w, cy - hh, cx + w, cy - hh + k);
      ctx.lineTo(cx + w, cy + hh - k); ctx.quadraticCurveTo(cx + w, cy + hh, cx + w - k, cy + hh);
      ctx.lineTo(cx - w + k, cy + hh); ctx.quadraticCurveTo(cx - w, cy + hh, cx - w, cy + hh - k);
      ctx.lineTo(cx - w, cy - hh + k); ctx.quadraticCurveTo(cx - w, cy - hh, cx - w + k, cy - hh);
    } else if (form === "katze") {                       // Katzenauge: Außenecke oben spitz nach oben gezogen
      ctx.moveTo(cx - u * rx, cy + ry * 0.2);
      ctx.quadraticCurveTo(cx - u * rx, cy - ry * 0.7, cx - u * rx * 0.1, cy - ry * 0.75);
      ctx.quadraticCurveTo(cx + u * rx * 0.8, cy - ry * 0.85, cx + u * rx * 1.15, cy - ry * 1.15);
      ctx.quadraticCurveTo(cx + u * rx * 1.15, cy + ry * 0.3, cx + u * rx * 0.2, cy + ry * 0.8);
      ctx.quadraticCurveTo(cx - u * rx * 0.9, cy + ry * 1.0, cx - u * rx, cy + ry * 0.2);
    } else if (form === "herz") {
      ctx.moveTo(cx, cy + ry * 0.92);
      ctx.bezierCurveTo(cx - rx * 1.55, cy + ry * 0.1, cx - rx * 1.05, cy - ry * 1.1, cx, cy - ry * 0.35);
      ctx.bezierCurveTo(cx + rx * 1.05, cy - ry * 1.1, cx + rx * 1.55, cy + ry * 0.1, cx, cy + ry * 0.92);
    } else ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);   // rund
    ctx.closePath();
  }

  function zeichneBrille(ctx, B, augen, lw, detail) {
    var v = augen[0], h = augen[1], form = B.form || "rund";
    var rv = B.gross ? 0.29 : 0.25, rhx = B.gross ? 0.2 : 0.17, rhy = rv;
    // Bügel zum Ohr
    ctx.strokeStyle = B.rahmen; ctx.lineWidth = lw * 0.8;
    ctx.beginPath(); ctx.moveTo(v[0] - rv + 0.02, v[1] + 0.06); ctx.lineTo(-0.1, v[1] + 0.09); ctx.stroke();
    // Gläser
    ctx.fillStyle = B.glas;
    linsenPfad(ctx, form, v[0], v[1], rv, rv, -1); ctx.fill();
    linsenPfad(ctx, form, h[0], h[1], rhx, rhy, 1); ctx.fill();
    // Rahmen
    ctx.lineWidth = lw;
    linsenPfad(ctx, form, v[0], v[1], rv, rv, -1); ctx.stroke();
    linsenPfad(ctx, form, h[0], h[1], rhx, rhy, 1); ctx.stroke();
    // Steg über der Nase
    ctx.beginPath(); ctx.moveTo(v[0] + rv * 0.96, v[1] + 0.07);
    ctx.quadraticCurveTo((v[0] + rv + h[0] - rhx) / 2, v[1] + 0.13, h[0] - rhx * 0.97, h[1] + 0.07); ctx.stroke();
    if (!detail) return;
    // Lichtreflex auf den Gläsern
    ctx.globalAlpha = detail;
    ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = lw * 0.6;
    ctx.beginPath(); ctx.arc(v[0], v[1], rv * 0.72, -0.15 + Math.PI * 0.18, Math.PI * 0.42); ctx.stroke();
    ctx.strokeStyle = "rgba(150,210,255,0.7)";
    ctx.beginPath(); ctx.ellipse(h[0], h[1], rhx * 0.68, rhy * 0.72, 0, Math.PI * 0.22, Math.PI * 0.42); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /* =========================================================================
     6) DER GANZE KOPF
     ========================================================================= */
  function zeichneKopf(ctx, x, y, r, ausdruck, raumhelm, kind, wind, zeit, hut, helm) {
    var A = aussehenVon(kind);
    if (raumhelm) helm = null;                          // Raum- und Taucherhelm sind schon ein Helm
    wind = wind || 0; zeit = zeit || 0; ausdruck = ausdruck || "normal";
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r * A.gesicht.breite, r);
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    var px = pixelJeEinheit(ctx);
    // Strähnen, Härchen und Reflexe werden zwischen 18 und 30 px Kopfradius
    // weich eingeblendet (kein Aufblitzen, wenn die Kamera zoomt)
    var detail = Math.max(0, Math.min(1, (px - 18) / 12));
    var lw = Math.max(A.linie || 0.085, 1.2 / px);              // Konturen nie dünner als ~1 Gerätepixel
    var brille = A.brille;
    // Augen und Brauen: mit Brille etwas weiter auseinander, Brauen über dem Rahmen
    var augen = brille ? [[0.32, 0.1, 0.86], [0.8, 0.11, 0.72]] : [[0.36, 0.08, 1], [0.74, 0.09, 0.8]];
    var brauen = brille ? [[0.2, 0.39, 0.46, 0.4], [0.68, 0.4, 0.88, 0.38]] : [[0.27, 0.32, 0.52, 0.33], [0.66, 0.33, 0.85, 0.31]];
    if (brille && brille.gross) {
      augen = [[0.27, 0, 0.8], [0.78, 0.01, 0.7]];
      brauen = [[0.1, 0.37, 0.4, 0.385], [0.7, 0.385, 0.88, 0.365]];
    }

    if (A.frisur === "lang") haareLangHinten(ctx, A, wind, zeit, lw);
    if (A.frisur === "mittel") haareLangHinten(ctx, A, wind, zeit, lw, true);
    if (A.frisur === "dutt" && !helm) haareDutt(ctx, A, wind, lw, detail, "hinten");
    zeichneGesicht(ctx, A, lw);
    if (A.frisur === "pony" || A.frisur === "mittel") {
      zeichneOhr(ctx, A, -0.14, -0.12, lw);
      haarePony(ctx, A, A.kappe ? wind * 0.4 : wind, zeit, lw, detail);
      if (A.kappe && !helm) zeichneKappe(ctx, A.kappe, lw, detail);
    } else {
      haarKappe(ctx, A, lw, detail, A.frisur === "lang" ? 1.07 : 1.04);
      if (A.frisur === "dutt" && !helm) haareDutt(ctx, A, wind, lw, detail, "vorne");
      zeichneOhr(ctx, A, -0.13, -0.05, lw);
      if (detail && !helm && A.haerchen !== false) haerchen(ctx, A, wind, zeit, lw, detail);
    }
    zeichneAugen(ctx, A, augen, ausdruck, lw);
    zeichneBrauen(ctx, A, brauen, ausdruck, lw);
    if (brille) zeichneBrille(ctx, brille, augen, Math.max(brille.gross ? 0.055 : 0.07, 1.8 / px), detail);
    zeichneMund(ctx, A, ausdruck, lw);
    // Bäckchen
    if (A.wangen) {
      ctx.fillStyle = A.wangen;
      ctx.beginPath(); ctx.arc(0.3, -0.3, 0.13, 0, Math.PI * 2); ctx.fill();
    }
    if (helm) zeichneSturzhelm(ctx, helm, lw, detail);
    else if (hut && !raumhelm) zeichneHut(ctx, hut, lw);        // unter einem Raum-/Taucherhelm gibt es keinen Hut
    ctx.restore();

    if (raumhelm) {
      ctx.fillStyle = "rgba(200,235,255,0.28)";
      ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = r * 0.133;
      ctx.beginPath(); ctx.arc(x + r * 0.1, y + r * 0.1, r * 1.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = r * 0.167;
      ctx.beginPath(); ctx.arc(x + r * 0.1, y + r * 0.1, r * 1.25, Math.PI * 0.55, Math.PI * 0.85); ctx.stroke();
    }
  }

  /* Nur der Kopf, eingepasst in ein Rechteck b × h (Pixel, y nach unten).
     Fester Rahmen für alle Kinder, damit beide gleich groß erscheinen. */
  var RAHMEN = { links: -1.3, rechts: 1.42, oben: 1.38, unten: -1.3 };      // rechts: Schirm der Cap
  function zeichneKopfbild(ctx, b, h, kind, ausdruck, zeit, hut, helm) {
    var R = helm ? { links: -1.4, rechts: 1.4, oben: 1.55, unten: -1.3 } : hut ? { links: -1.55, rechts: 1.62, oben: 1.82, unten: -1.3 } : RAHMEN, bw = R.rechts - R.links, bh = R.oben - R.unten;
    var s = Math.min(b / bw, h / bh);
    ctx.save();
    ctx.translate(b / 2 - (R.links + bw / 2) * s, h / 2 + (R.unten + bh / 2) * s);
    ctx.scale(1, -1);
    zeichneKopf(ctx, 0, 0, s, ausdruck, false, kind, 0, zeit || 0, hut, helm);
    ctx.restore();
  }

  FF.Kinder = {
    AUSSEHEN: AUSSEHEN,
    VARIANTEN: VARIANTEN,
    aussehenVon: aussehenVon,
    zeichneKopf: zeichneKopf,
    zeichneKopfbild: zeichneKopfbild,
    HELM_FARBE: HELM_FARBE,
    EIGEN_FARBEN: EIGEN_FARBEN, setzeEigenes: setzeEigenes
  };
})();
