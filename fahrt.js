/* ===========================================================================
   Fiete Flitzer – fahrt.js
   ---------------------------------------------------------------------------
   Die Spielregeln EINER Fahrt (unabhängig von Grafik, Ton und Menüs):
     • Pedale → Motor/Bremse/Rückwärtsgang an den Rädern
     • Tankverbrauch, Benzinkanister, Münzen einsammeln
     • Luftsteuerung, Saltos und Luftsprünge erkennen
     • Überschlag = "Hoppla!" → ein Ballon stellt das Auto wieder hin
       (kein Game Over, nur etwas Benzin weg – kindgerecht)
     • Bruchlandung: nach einem Sprung zu schief zum Hang gelandet → ebenso
       Ballon-Hilfe (siehe CONFIG.schwierigkeit.bruchWinkel)
     • Ziel erreicht / Tank leer → Ergebnis
     • Besondere Welten: Pfützen (bremsen, spritzen), Hüpfpilze (Trampolin),
       Sturm (Meldung bei Rücken-/Gegenwind; die Kraft selbst rechnet physik.js)

   Was passiert, wird als Ereignis in fahrt.ereignisse gemeldet
   (z. B. {typ:"muenze", wert:5}); spiel.js macht daraus Ton und Effekte.

   Kein Browser nötig: wird auch von werkzeuge/testfahrt.js (Node) benutzt.
   =========================================================================== */

var FF = globalThis.FF = globalThis.FF || {};

(function () {
  "use strict";

  var ZWEI_PI = Math.PI * 2;

  function normWinkel(a) {
    a = (a + Math.PI) % ZWEI_PI;
    if (a < 0) a += ZWEI_PI;
    return a - Math.PI;
  }

  function fahrzeugDef(id) {
    var liste = FF.CONFIG.fahrzeuge;
    for (var i = 0; i < liste.length; i++) if (liste[i].id === id) return liste[i];
    return liste[0];
  }

  /* Basiswerte + Upgrades + Schwierigkeit → wirksame Fahrzeugwerte */
  function berechneWerte(def, upg, schwierigkeitId) {
    var U = FF.CONFIG.upgradeWirkung;
    var S = FF.CONFIG.schwierigkeit[schwierigkeitId] || FF.CONFIG.schwierigkeit.normal;
    upg = upg || {};
    var w = JSON.parse(JSON.stringify(def));
    var m = upg.motor || 0, re = upg.reifen || 0, fe = upg.federung || 0, ta = upg.tank || 0;
    w.motor.drehmoment *= 1 + U.motorDrehmoment * m;
    w.motor.vmax *= 1 + U.motorTempo * m;
    w.grip += U.reifenGrip * re;
    w.federung.daempfung += U.federDaempfung * fe;
    w.federung.weg *= 1 + U.federWeg * fe;
    w.tankSekunden *= (1 + U.tank * ta) * S.tank;
    // Version 32: Luft-Kreisel, Spoiler, Bremsen, Leichtbau
    var kr = upg.kreisel || 0, sp = upg.spoiler || 0, br = upg.bremse || 0, lb = def.upgrades && def.upgrades.indexOf("leichtbau") < 0 ? 0 : upg.leichtbau || 0;
    if (w.maxDrehung) w.maxDrehung *= 1 + U.kreisel * kr * 0.5;           // Zug: auch etwas schneller drehen
    w.abtrieb = (w.abtrieb || 0) + U.spoilerAbtrieb * sp;
    w.motor.vmax *= 1 + U.spoilerTempo * sp;
    w.bremse *= 1 + U.bremse * br;
    w.rueckMal = 1 + U.rueckwaerts * br;
    w.masse *= 1 - U.leichtbau * lb;
    w.spoiler = sp;                                                         // für die Grafik
    w.kreisel = kr;
    if (upg.allrad) w.raeder.forEach(function (r) { r.antrieb = true; });
    (w.glieder || []).forEach(function (g) {                               // Kettenwagen: Federung-Upgrade wirkt auf die Kabinenfeder
      if (g.feder) { g.feder.daempfung += U.federDaempfung * fe; g.feder.weg *= 1 + U.federWeg * fe; }
    });
    if (w.wanne) {                                                          // Badewanne: Motor-Upgrade = kräftigerer, schnellerer Strahl
      w.wanne.schub *= 1 + 0.6 * U.motorDrehmoment * m;
      w.wanne.vmax *= 1 + U.motorTempo * m;
    }
    if (w.zauber) {                                                         // Teppich: Zauberkraft, Stoffqualität
      w.zauber.schub *= 1 + 0.6 * U.motorDrehmoment * m;
      w.zauber.vmax *= 1 + U.motorTempo * m;
      w.schweben.mu += w.schweben.stoff * re;                               // feiner gewebt: hält besser am Hang …
      w.schweben.flattern *= 1 - 0.12 * re;                                 // … und flattert weniger
    }
    if (w.feuer) {                                                          // Feuerkutsche: größeres Feuerrohr
      w.feuer.schub = Math.min(9, w.feuer.schub * (1 + 0.3 * U.motorDrehmoment * m));   // nie stärker als die Schwerkraft: keine Rakete
      w.feuer.vmax *= 1 + U.motorTempo * m;
    }
    if (w.luftkissen) {                                                     // Luftkissenboot: Propeller, Gummischürze
      w.luftkissen.schub *= 1 + 0.6 * U.motorDrehmoment * m;
      w.luftkissen.vmax *= 1 + U.motorTempo * m;
      w.schweben.mu += w.schweben.stoff * re;
    }
    if (w.pogo) {                                                           // Pogo-Stab: Motor-Upgrade = stärkere Sprungfeder
      for (var hi = 0; hi < 3; hi++) w.pogo.hop[hi] *= 1 + 0.5 * U.motorTempo * m;
      w.pogo.schub *= 1 + 0.6 * U.motorDrehmoment * m;
    }
    if (w.propeller) {                                                      // Schlitten: Motor-Upgrade = stärkerer Propeller
      w.propeller.schub *= 1 + 0.6 * U.motorDrehmoment * m;
      w.propeller.vmax *= 1 + U.motorTempo * m;
    }
    w.luftsteuerung *= S.luftsteuerung;
    w.stabilisator = S.stabilisator;
    return w;
  }

  /* -------------------------------------------------------------------------
     Virtuelles Getriebe – für Drehzahlmesser und Motorklang (klang.js)
     Gang nach Fahrtempo (mit Hysterese), Motordrehzahl aus der Raddrehzahl,
     beim Anfahren schleift die Kupplung. Elektromotoren haben einen Gang.
     klang = Klang-Profil des Fahrzeugs (leerlauf, max, gaenge, traegheit, art)
     ------------------------------------------------------------------------- */
  function Getriebe(klang) {
    this.P = klang || {};
    this.elektro = this.P.art === "elektro";
    this.turbine = this.P.art === "turbine" || this.P.art === "propeller" || this.P.art === "wasser" || this.P.art === "zauber";   // Drehzahl folgt dem Hochlaufen, nicht den Rädern
    this.propeller = this.P.art === "propeller";
    this.dampf = this.P.art === "dampf";                // Dampfmaschine: kein Getriebe, Drehzahl = Raddrehzahl
    this.gaenge = this.elektro || this.dampf ? 1 : (this.P.gaenge || 4);
    this.leerlauf = this.elektro ? 0 : (this.P.leerlauf || 800);
    this.max = this.P.max || (this.elektro ? 12000 : 6000);
    if (this.turbine) { this.gaenge = 1; this.leerlauf = this.P.leerlauf != null ? this.P.leerlauf : 8000; }   // Gasbrenner: 0 (aus ist aus)
    if (this.dampf) { this.leerlauf = 0; this.max = this.P.max || 400; }
    this.gang = 1; this.schaltZeit = 0;
    this.rf = 0;                  // Drehzahl relativ zur Höchstdrehzahl im Gang (> 1: Begrenzer)
    this.schalten = false; this.begrenzer = false;
    this.rpm = 0;                 // Motordrehzahl [U/min], mit Trägheit
  }
  /* r = Raddrehzahl/Höchstdrehzahl, v = Tempo/vmax, gas 0..1, boden, laeuft, dt [s] */
  Getriebe.prototype.schritt = function (r, v, gas, boden, laeuft, dt) {
    var G = this.gaenge;
    function gangOben(k) { return Math.pow(k / G, 0.8); }
    this.schaltZeit = Math.max(0, this.schaltZeit - dt);
    if (this.gang < G && v > 0.9 * gangOben(this.gang) && boden) { this.gang++; this.schaltZeit = 0.13; }
    else if (this.gang > 1 && v < 0.62 * gangOben(this.gang - 1)) { this.gang--; this.schaltZeit = 0.08; }
    var rf = r / gangOben(this.gang);
    if (this.gang === 1 && !this.elektro && !this.dampf) rf = Math.max(rf, gas * 0.42);   // Kupplung schleift beim Anfahren
    this.rf = rf;
    this.schalten = this.schaltZeit > 0;
    this.begrenzer = rf > 1 && gas > 0.5;
    var ziel = laeuft ? this.leerlauf + (this.max - this.leerlauf) * Math.min(1, rf) : 0;
    var tr = !laeuft ? 2.5 : this.begrenzer ? 30 : (this.P.traegheit || 10);
    this.rpm += (ziel - this.rpm) * Math.min(1, dt * tr);
    return this;
  };

  /* -------------------------------------------------------------------------
     Fahrt
     o = { weltIndex, stufe (0..3), endlos, fahrzeugId, upgrades, schwierigkeit, strecke }
     ------------------------------------------------------------------------- */
  function Fahrt(o) {
    var C = FF.CONFIG;
    this.weltIndex = o.weltIndex;
    this.ballonTempo = o.ballonTempo > 0 ? o.ballonTempo : 1;   // Online-Rennen < 1: Ballon kommt früher und fliegt schneller
    this.gasBremseAlt = !!o.gasBremseAlt;     // Entwickler: alte Wirkung von Gas + Bremse zugleich
    this.welt = C.welten[o.weltIndex];
    this.endlos = !!o.endlos;
    this.stufe = o.stufe || 0;
    var lv = this.endlos ? null : this.welt.level[this.stufe];
    this.strecke = o.strecke || null;              // selbst gemalt (Strecken-Editor): { dx, h, laenge }
    if (this.strecke) { this.endlos = false; lv = { laenge: this.strecke.laenge, seed: 4242 }; }
    this.gelaende = new FF.Gelaende(this.welt, {
      endlos: this.endlos, stufe: this.stufe,
      laenge: lv ? lv.laenge : 0,
      seed: lv ? lv.seed : (o.seed || 9000 + o.weltIndex * 31),
      strecke: this.strecke
    });
    this.def = fahrzeugDef(o.fahrzeugId);
    this.werte = berechneWerte(this.def, o.upgrades, o.schwierigkeit);
    this.schw = C.schwierigkeit[o.schwierigkeit] || C.schwierigkeit.normal;
    this.rueckenwind = 0;
    if (o.rueckenwind > 0) {                     // nach Fehlversuchen: mehr Benzin, günstigerer Ballon
      var RW = C.regeln.rueckenwind, rs = Math.min(o.rueckenwind, RW.tank.length) - 1;
      this.rueckenwind = rs + 1;
      this.werte.tankSekunden *= RW.tank[rs];
      this.schw = Object.assign({}, this.schw, { hopplaTank: this.schw.hopplaTank * RW.ballon[rs] });
    }
    this.bruchAn = o.bruchlandung !== false;   // Einstellung „Bruchlandung“ (aus: Auto prallt ab und fährt weiter)
    this.fz = FF.Physik.baueFahrzeug(this.werte, 0, this.gelaende);
    this.zugHinten = FF.Physik.zugHinten(this.werte);   // Zug (Dampf-Lok): so weit [m] reicht er hinter die Lok

    var rSumme = 0, nA = 0;
    this.fz.raeder.forEach(function (R) { if (R.antrieb) { rSumme += R.r; nA++; } });
    this.nAntrieb = nA;
    this.eck = this.werte.motor.eck || C.steuerung.eckDrehzahl;
    this.leistungMax = this.werte.motor.drehmoment * this.eck * this.werte.motor.vmax / (rSumme / nA);
    this.geladen = 0;              // Elektroauto: durch Bremsen zurückgewonnen (Anteil Akku)
    this.getriebe = new Getriebe(this.def.klang);

    this.tank = 1;
    this.gas = 0; this.bremse = 0; this.rueckwaerts = false;
    this.muenzen = 0; this.bonus = 0;
    this.salti = 0; this.hoppla = 0; this.besteLuftzeit = 0; this.landungen = 0; this.perfekte = 0; this.landeSchub = 0;
    this.zeit = 0; this.strecke = 0; this.akku = 0; this.kopf = false;
    this.zustand = "fahrt";        // fahrt | hilfe | ziel | ende
    this.grund = null;             // "ziel" | "leer"
    this.ereignisse = [];
    this.luftZeit = 0; this.luftDrehung = 0; this.flug = null;
    this.leerZeit = 0; this.stillZeit = 0; this.liegeZeit = 0; this.seitenZeit = 0;
    this.klemmZeit = 0; this.letzterTipp = -99; this.festZeit = 0; this.weitesterX = 0;
    this.tankGewarnt = false; this.leerGemeldet = false; this.kopfGemeldet = false;
    this.hilfe = null;
    this.zielZeit = null;            // Zeitpunkt der Zieldurchfahrt [s]
    this.nachZielZeit = 0;           // wie lange schon hinter dem Ziel
    this.naechsterMeilenstein = 500;
    // Zusatz-Knöpfe: 🚀 Boost (Ladungen aus Raketen-Kanistern), 🦘 Sprungfeder (lädt sich mit Saltos auf)
    this.boostLadung = 0; this.boostZeit = 0;
    this.tritt = 0; this.gasA = 0; this.trittWar = false; this.trittZeit = 0;   // Einrad: Trittfrequenz (0…1), Antriebs-Gas, Gas war im letzten Schritt gedrückt, Zeit seit dem letzten Tipp
    this.surfZeit = 0; this.surfLos = 0; this.surfSek = 0; this.surfBeste = 0; this.surft = false; this.imMeer = false; this.gasWeg = 0; this.welleNah = 0;   // Surf-Bucht (surfSchritt)
    this.klavier = null; this.licht = null; this.imLicht = false; this.imTanz = false;   // Musikwelt (klavierSchritt)
    this.jagd = null; this.entkommen = 0; this.erwischt = 0;                             // Pharaonenland (jagdSchritt)
    this.spann = 0; this.schuss = 0; this.gasT = 0; this.losT = 0; this.vollZeit = 0; this.haemmern = 0; this.letzterDruck = -9;   // Aufzieh-Flitzer (federAntrieb)
    this.federZieht = false; this.kurbelt = false; this.kriecht = false;
    this.pogoKette = 0; this.pogoLuftLos = false;   // Pogo-Stab: Takt-Kette (0…max) und „Gas seit dem letzten Hüpfer losgelassen?“
    this.federLadung = 0; this.federZeit = 0; this.federSperre = 0;
    this.imWasser = false; this.letztesPlatsch = -9;
    this.aufEis = 0;               // Weihnachtswelt: Zeitpunkt, zu dem zuletzt ein Rad auf Glatteis war (0 = nicht auf Eis)
    this.ritt = null;              // Silvesterwelt: Riesenrakete trägt das Auto {sr, t, geplatzt}
    this.schirm = false;           // … danach Fallschirm bis zur Landung
    this.kette = 0; this.letzteLandung = -9; this.raketenGezuendet = 0;   // Luftzeit-Feuerwerk
    this.imBecken = null;          // Chemiewelt: Behälter, in dessen Flüssigkeit das Auto gerade steckt
    this.windZone = 0; this.letzterWind = -99;
    this.roehre = null;            // Röhrenwelt: gerade in einer Röhre unterwegs {R, s, v, …}
    this.miniZeit = 0;             // Obstplantage: Mini-Turbo nach dem Einsammeln von Obst [s]
    this.umhangZeit = 0;           // Superheldenwelt: Heldenumhang nach der Telefonzelle [s]
    this.fz.masseGesamt = this.werte.masse + this.werte.raeder.reduce(function (s, r) { return s + r.masse; }, 0) +
      (this.werte.glieder || []).reduce(function (s, g) { return s + g.masse; }, 0);
    if (this.werte.kufen) this.schneeAnlegen();
    if (this.werte.wanne) this.wanneAnlegen();
    if (this.werte.luftkissen) this.luftkissenAnlegen();
  }

  /* -------------------------------------------------------------------------
     Schnee-Schlitten: Schneedecke, Schneekanone, Propeller
     Die Schneedecke ist ein Raster mit 25 cm Zellen (1 = Schnee liegt), über die absolute
     x-Position adressiert. gel.schneeBei(x) fragt physik.js für die Kufen-Reibung ab.
     ------------------------------------------------------------------------- */
  var SCHNEE_ZELLE = 0.25, SCHNEE_VERSATZ = 400;          // 400 Zellen = 100 m Platz hinter dem Start
  /* Spur-Raster (Schnee des Schlittens, Wasser der Badewanne): 25-cm-Zellen über die absolute
     x-Position, 1 = belegt. bei(x) fragt ab, legen(xa, xb) belegt (wächst im Endlos-Modus mit). */
  function SpurRaster() {
    this.daten = new Uint8Array(8192); this.zelle = SCHNEE_ZELLE; this.versatz = SCHNEE_VERSATZ;
  }
  SpurRaster.prototype.bei = function (x) {
    var i = Math.floor(x / SCHNEE_ZELLE) + SCHNEE_VERSATZ;
    return i >= 0 && i < this.daten.length && this.daten[i] === 1;
  };
  SpurRaster.prototype.legen = function (xa, xb) {
    var i0 = Math.max(0, Math.floor(xa / SCHNEE_ZELLE) + SCHNEE_VERSATZ), i1 = Math.floor(xb / SCHNEE_ZELLE) + SCHNEE_VERSATZ;
    if (i1 >= this.daten.length) {
      var neu = new Uint8Array(Math.max(this.daten.length * 2, i1 + 1024));
      neu.set(this.daten); this.daten = neu;
    }
    for (var i = i0; i <= i1; i++) this.daten[i] = 1;
  };
  FF.SpurRaster = SpurRaster;

  Fahrt.prototype.schneeAnlegen = function () {
    var gel = this.gelaende, D = new SpurRaster();
    gel.schneeDecke = D;
    gel.schneeBei = function (x) { return D.bei(x); };
    this.kanoneAn = false; this.propLauf = 0; this.turbinenLauf = 0;
    this.schneeLegen(this.fz.chassis.x - 1.6, this.fz.chassis.x + 1.6);   // am Start steht er schon auf Schnee
  };
  Fahrt.prototype.schneeLegen = function (xa, xb) { this.gelaende.schneeDecke.legen(xa, xb); };

  /* -------------------------------------------------------------------------
     Badewanne: Aus dem Abfluss hinten spritzt ein Wasserstrahl nach hinten und schiebt die
     Wanne (Rückstoß, wanne.schub [m/s²] entlang der Wanne, auch in der Luft). Der „Tank“ ist
     das Badewasser: Der Strahl verbraucht es, und beim Schwappen läuft es über den Rand.
     Schwappen: Die Wasseroberfläche ist ein gedämpftes Pendel (Winkel phi im Wannen-
     Koordinatensystem), das der scheinbaren Schwerkraft g_s = g − a folgt. Steht sie
     schiefer als der Rand erlaubt (randWinkel, je voller desto kleiner), läuft Wasser aus.
     Im freien Flug ist g_s ≈ 0: Das Wasser schwebt, und beim Aufsetzen schwappt es heftig.
     Kopfüber (Looping, Überschlag) läuft es schnell aus. Wasser, das herauskommt, bleibt
     als Pfütze auf dem Boden liegen (gel.wasserDecke). */
  Fahrt.prototype.wanneAnlegen = function () {
    var gel = this.gelaende, D = new SpurRaster();
    gel.wasserDecke = D;
    this.wanne = { phi: 0, om: 0, vx: this.fz.chassis.vx, vy: this.fz.chassis.vy, lauf: 0, verlust: 0, rand: 0 };
    this.turbinenLauf = 0;
  };
  Fahrt.prototype.wanneSchritt = function (h) {
    var W = this.werte.wanne, B = this.wanne, fz = this.fz, C = fz.chassis, st = fz.status;
    var laeuft = this.zustand === "fahrt" && this.tank > 0;
    // Strahl: dreht mit Gas auf (Wasserhahn), rückwärts gibt es nicht – Bremse bremst nur
    var ziel = laeuft ? this.gas : 0;
    B.lauf += Math.max(-h / W.anlauf, Math.min(h / W.anlauf, ziel - B.lauf));
    this.turbinenLauf = B.lauf; fz.strahl = B.lauf;
    var gRel = Math.min(1, this.welt.schwerkraft / 9.81);
    var schub = W.schub * B.lauf * (0.4 + 0.6 * gRel);
    if (schub > 0.01 && st.vorwaerts < W.vmax) {
      var ax = Math.cos(C.a) * schub, ay = Math.sin(C.a) * schub;
      C.vx += ax * h; C.vy += ay * h;
      fz.raeder.forEach(function (R) { R.k.vx += ax * h; R.k.vy += ay * h; });
    }
    // scheinbare Schwerkraft im Wannen-System (x = vorn, y = oben)
    // Beschleunigung gefiltert (Tiefpass ≈ 0,1 s): einzelne Kontakt-Stöße der Federung zählen nicht
    var f = Math.min(1, h / 0.1);
    B.ax = (B.ax || 0) + f * ((C.vx - B.vx) / h - (B.ax || 0)); B.ay = (B.ay || 0) + f * ((C.vy - B.vy) / h - (B.ay || 0));
    B.vx = C.vx; B.vy = C.vy;
    var g = this.welt.schwerkraft, gx = -B.ax, gy = -g - B.ay;
    var ca = Math.cos(C.a), sa = Math.sin(C.a);
    var gxl = gx * ca + gy * sa, gyl = -gx * sa + gy * ca;          // in Wannen-Koordinaten
    var gs = Math.hypot(gxl, gyl);
    // Gleichgewicht: Oberfläche senkrecht zu g_s; phi > 0 = Wasser schwappt nach hinten hoch
    var phiZiel = gs > 1.5 ? Math.atan2(-gxl, -gyl) : B.phi;
    var k = W.schwapp * W.schwapp * Math.min(1, gs / 9.81 + 0.15), d = 2 * 0.18 * W.schwapp;
    B.om += (-k * normWinkel(B.phi - phiZiel) - d * B.om) * h;
    B.om = Math.max(-12, Math.min(12, B.om));
    B.phi = normWinkel(B.phi + B.om * h);
    fz.wasserWinkel = B.phi; fz.wasserStand = this.tank;
    // Im Looping hält die Fliehkraft das Wasser zwar in der Wanne, aber es schwappt wild hin und her
    if (this.imLooping) B.om += Math.sin(this.zeit * 11) * W.loopSchwapp * h;
    // Auslaufen: je voller, desto früher. Kopfüber (|phi| > 90°) läuft es in Strömen
    var rand = W.randWinkel * (0.75 + 1.2 * (1 - this.tank));             // voll: ≈ 21°, halb: ≈ 38°, fast leer: kaum noch
    B.rand = rand;
    var ueber = Math.abs(B.phi) - rand;
    // Im freien Flug (g_s fast 0) schwebt das Wasser mit der Wanne – es läuft erst beim Aufsetzen über
    if (this.zustand === "fahrt" && this.tank > 0 && ueber > 0 && gs > 3) {
      var rate = Math.min(W.auslaufMax, W.auslauf * ueber * ueber * 4 + (Math.abs(B.phi) > 1.6 ? W.auslaufMax : 0));
      if (this.imLooping) rate = Math.min(rate, W.loopAuslauf);          // Looping: es schwappt, aber nur ein paar Prozent je Runde
      if (st.dachKontakt || st.kopfKontakt || Math.cos(C.a) < 0 && st.huellKontakt) rate = Math.min(rate, W.auslaufDach);   // liegt sie umgekippt da, bleibt genug übrig, bis der Ballon hilft (Version 74)
      var weg = Math.min(this.tank, rate * h);
      this.tank -= weg; B.verlust += weg;
      // die Seite, über die es läuft: phi > 0 → hinten, phi < 0 → vorne
      var xr = B.phi > 0 ? W.hinten : W.vorne, yr = W.randHoehe;
      fz.schwapp = { x: C.x + ca * xr - sa * yr, y: C.y + sa * xr + ca * yr, seite: B.phi > 0 ? -1 : 1, zeit: this.zeit };
      if (B.verlust > 0.02) { this.melde("schwapp", { x: fz.schwapp.x, y: fz.schwapp.y, menge: B.verlust }); B.verlust = 0; }
    }
    // Wasser landet auf dem Boden und bleibt liegen: der Strahl hinter der Wanne, Schwapp-Wasser unter dem Rand
    if (B.lauf > 0.15 && laeuft) {
      var xs = C.x + ca * W.hinten - B.lauf * (1.2 + 0.08 * Math.max(0, st.vorwaerts));
      this.gelaende.wasserDecke.legen(xs - 0.5, xs + 0.4);
    }
    if (fz.schwapp && this.zeit - fz.schwapp.zeit < 0.05) this.gelaende.wasserDecke.legen(fz.schwapp.x - 0.4, fz.schwapp.x + 0.4);
  };

  /* Fliegender Teppich: Der Zauberwind schiebt entlang des Teppichs (wie der Propeller des
     Schlittens, auch in der Luft). Die Bremse drückt die Kissen an (schweben.bremsMu).
     Über Pfützen trägt das Luftkissen auf der Wasseroberfläche. In der Luft flattert der
     Teppich (kleines, unruhiges Drehmoment), und eine leichte Brise schiebt ihn hin und her. */
  Fahrt.prototype.teppichSchritt = function (h) {
    var w = this.werte, Z = w.zauber, S = w.schweben, fz = this.fz, C = fz.chassis, st = fz.status, gel = this.gelaende;
    var laeuft = this.zustand === "fahrt" && this.tank > 0;
    var ziel = laeuft ? (this.gas > 0.01 ? this.gas : this.rueckwaerts ? -Z.rueck * this.bremse : 0) : 0;
    var lauf = this.zauberLauf || 0;
    lauf += Math.max(-h / Z.anlauf, Math.min(h / Z.anlauf, ziel - lauf));
    this.zauberLauf = lauf; this.turbinenLauf = Math.abs(lauf); fz.zauber = lauf;
    var gRel = Math.min(1, this.welt.schwerkraft / 9.81);
    var schub = Z.schub * lauf * (0.4 + 0.6 * gRel);
    if ((schub > 0 && st.vorwaerts < Z.vmax) || (schub < 0 && st.vorwaerts > -3)) {
      var ax = Math.cos(C.a) * schub, ay = Math.sin(C.a) * schub;
      C.vx += ax * h; C.vy += ay * h;
      fz.raeder.forEach(function (R) { R.k.vx += ax * h; R.k.vy += ay * h; });
    }
    fz.kufenBremse = this.rueckwaerts ? 0 : this.bremse;
    // Über Wasser: das Kissen hält sich an der Oberfläche (sanft nach oben, nie hineintauchen)
    if (this.welt.wasser) fz.raeder.forEach(function (R) {
      var ws = gel.wasserBei(R.k.x);
      if (ws === -Infinity) return;
      var d = ws + 0.03 - (R.k.y - R.r);
      if (d > 0) { R.k.vy = Math.max(R.k.vy, Math.min(4, d * 14)); }
    });
    // In der Luft: Flattern und Brise (deterministisch, damit Geist und Tests gleich bleiben)
    var luft = st.radKontakte === 0 && !st.huellKontakt;
    var t = this.zeit, f = S.flattern;
    fz.flattern = luft ? Math.min(1, (fz.flattern || 0) + h * 3) : Math.max(0, (fz.flattern || 0) - h * 2);
    if (luft && this.zustand === "fahrt") {
      C.w += f * (1.3 * Math.sin(t * 7.3) + 0.8 * Math.sin(t * 12.1 + 1.3)) * h;
      var brise = f * 0.7 * Math.sin(t * 0.83) * Math.sin(t * 2.1 + 0.5);
      C.vx += brise * h; fz.raeder.forEach(function (R) { R.k.vx += brise * h; });
    }
  };

  /* Luftkissenboot: Das Gebläse bläst das Kissen nur auf, solange der Propeller läuft (Gas,
     oder rückwärts mit der Bremse). Dann schweben die Kissen eine Handbreit über dem Boden und
     gleiten (schweben.mu). Ohne Gas sinkt das Boot langsam auf die Gummischürze und schleift
     (muAbgesetzt). Physikalisch wird dafür die Ruhelänge der Kissen-Federn verkürzt – das Boot
     sinkt also wirklich ab. Der Propeller schiebt entlang des Bootes (wie beim Schlitten). */
  Fahrt.prototype.luftkissenAnlegen = function () {
    this.propLauf = 0; this.kissenLuft = 0; this.turbinenLauf = 0;
    this.kissenSetzen(0);
    FF.Physik.setzeAufBoden(this.fz, this.gelaende, this.fz.chassis.x, 0);   // startet abgesetzt
  };
  Fahrt.prototype.kissenSetzen = function (luft) {
    var L = this.werte.luftkissen, S = this.werte.schweben, fz = this.fz;
    fz.raeder.forEach(function (R) { R.L0 = R.Lmax - L.absenkung * (1 - luft); });
    fz.kissenLuft = luft;
    fz.schwebeMu = S.mu + (L.muAbgesetzt - S.mu) * (1 - luft) * (1 - luft);
  };
  Fahrt.prototype.luftkissenSchritt = function (h) {
    var w = this.werte, L = w.luftkissen, fz = this.fz, C = fz.chassis, st = fz.status, gel = this.gelaende;
    var laeuft = this.zustand === "fahrt" && this.tank > 0;
    var ziel = laeuft ? (this.gas > 0.01 ? this.gas : this.rueckwaerts ? -L.rueck * this.bremse : 0) : 0;
    var lauf = this.propLauf;
    lauf += Math.max(-h / L.anlauf, Math.min(h / L.anlauf, ziel - lauf));
    this.propLauf = lauf; this.turbinenLauf = Math.abs(lauf); fz.luftProp = lauf;
    // Kissen: aufblasen, solange der Propeller läuft – sonst langsam absinken
    var blasen = laeuft && Math.abs(ziel) > 0.01;
    var luft = this.kissenLuft + (blasen ? h / L.anheben : -h / L.absinken);
    this.kissenLuft = luft = Math.max(0, Math.min(1, luft));
    this.kissenSetzen(luft);
    var gRel = Math.min(1, this.welt.schwerkraft / 9.81);
    var schub = L.schub * lauf * (0.4 + 0.6 * gRel);
    if ((schub > 0 && st.vorwaerts < L.vmax) || (schub < 0 && st.vorwaerts > -3)) {
      var ax = Math.cos(C.a) * schub, ay = Math.sin(C.a) * schub;
      C.vx += ax * h; C.vy += ay * h;
      fz.raeder.forEach(function (R) { R.k.vx += ax * h; R.k.vy += ay * h; });
      // Der Schub greift an der Propellernabe an, schubHebel über dem Schwerpunkt: Moment
      // −Hebel·F (F entlang der Längsachse) – Gas drückt die Nase aufs Kissen. Nur solange das
      // Kissen trägt; in der Luft bleibt es bei der Spiel-Regel „Gas = Nase hoch“.
      if (st.radKontakte > 0) C.w += -L.schubHebel * schub * fz.masseGesamt * C.iJ * h;
    }
    fz.kufenBremse = this.rueckwaerts ? 0 : this.bremse;
    // Über Wasser hält sich das Kissen an der Oberfläche (wie der Teppich)
    if (this.welt.wasser) fz.raeder.forEach(function (R) {
      var ws = gel.wasserBei(R.k.x);
      if (ws === -Infinity) return;
      var d = ws + 0.03 - (R.k.y - R.r);
      if (d > 0) { R.k.vy = Math.max(R.k.vy, Math.min(4, d * 14)); }
    });
  };

  Fahrt.prototype.schlittenSchritt = function (h) {
    var w = this.werte, P = w.propeller, KA = w.kanone, fz = this.fz, C = fz.chassis, st = fz.status, gel = this.gelaende;
    var laeuft = this.zustand === "fahrt" && this.tank > 0;
    // Propeller: dreht mit Gas hoch, rückwärts mit der Bremse im Stand
    var ziel = laeuft ? (this.gas > 0.01 ? this.gas : this.rueckwaerts ? -P.rueck * this.bremse : 0) : 0;
    var lauf = this.propLauf;
    lauf += Math.max(-h / P.anlauf, Math.min(h / P.anlauf, ziel - lauf));
    this.propLauf = lauf; this.turbinenLauf = Math.abs(lauf); fz.propeller = lauf;
    var gRel = Math.min(1, this.welt.schwerkraft / 9.81);
    var schub = P.schub * lauf * (0.4 + 0.6 * gRel);
    if ((schub > 0 && st.vorwaerts < P.vmax) || (schub < 0 && st.vorwaerts > -3)) {
      var ax = Math.cos(C.a) * schub, ay = Math.sin(C.a) * schub;
      C.vx += ax * h; C.vy += ay * h;
      fz.raeder.forEach(function (R) { R.k.vx += ax * h; R.k.vy += ay * h; });
    }
    // Bremskralle (nur vorwärts, nicht beim Rückwärtsfahren)
    fz.kufenBremse = this.rueckwaerts ? 0 : this.bremse;

    // Schneekanone: an, wenn die Kufen auf dem Boden sind oder der Schlitten gleich landet.
    // Aus: in der Luft, kopfüber, im Looping, in Schneewelten, ohne Tank.
    var an = false, xa = 0, xb = 0, za = 0, zb = 0;
    if (laeuft && !this.welt.schneeBoden) {
      var ca = Math.cos(C.a), sa = Math.sin(C.a);
      var schief = Math.abs(normWinkel(C.a - Math.atan(gel.steigungBei(C.x))));
      var xv = C.x + ca * 1.15, yv = C.y + sa * 1.15 - ca * 0.3;          // Kufenspitze vorn
      var hoehe = yv - gel.hoeheBei(xv);
      var aufLoop = false;
      fz.raeder.forEach(function (R) { if (R.kontakt.aktiv && R.kontakt.ny < 0.35) aufLoop = true; });
      if (schief < 0.9 && !aufLoop && ca > 0.3) {
        if (hoehe < 0.45 || st.radKontakte > 0) {        // Kufen am Boden (oder knapp darüber):
          // Schnee nur unmittelbar vor die Kufen. Die Flocken (Grafik) fliegen im Bogen und landen
          // dort, wo die Kufenspitze nach „flug“ Sekunden ist – also immer kurz vor dem Schlitten.
          an = true; xa = xv - 0.1; xb = xv + KA.reichweite;
          var xs = xv + C.vx * KA.flug; za = xs + 0.1; zb = xs + KA.reichweite;
        } else if (C.vy < -0.5 && hoehe / -C.vy < KA.vorlauf) {   // gleich landen: Schnee auf den Landeplatz
          var tl = hoehe / -C.vy, xl = xv + C.vx * tl;
          an = true; xa = xl - 1.6; xb = xl + KA.reichweite; za = xl - 0.8; zb = xl + KA.reichweite;
        }
      }
    }
    if (an) this.schneeLegen(xa, xb);
    if (an !== this.kanoneAn) this.melde(an ? "kanoneAn" : "kanoneAus");
    this.kanoneAn = an; fz.kanone = an; fz.kanoneZiel = an ? [za, zb] : null;   // Grafik: dort landen die Flocken
  };

  /* Zusatz-Knopf gedrückt: "boost" oder "feder". Gibt true zurück, wenn es losging. */
  /* Geht der Knopf JETZT? (Nur dann leuchtet er bunt.) */
  Fahrt.prototype.extraMoeglich = function (art) {
    if (this.zustand !== "fahrt") return false;
    if (art === "boost") return this.boostLadung >= 1 && this.boostZeit <= 0;
    return this.federLadung >= FF.CONFIG.regeln.extras.federSalti && this.federSperre <= 0 && this.fz.status.radKontakte > 0 && !this.roehre && !this.katapult;
  };

  Fahrt.prototype.zuende = function (art) {
    var X = FF.CONFIG.regeln.extras, fz = this.fz, C = fz.chassis;
    if (!this.extraMoeglich(art)) return false;
    if (art === "boost") {
      this.boostLadung--; this.boostZeit = X.boostDauer;
      this.melde("boost");
      return true;
    }
    if (art === "feder") {
      // nur mit den Rädern am Boden – dann katapultiert die Feder das Auto senkrecht zum Auto-Boden hoch
      this.federLadung = 0; this.federZeit = 0.6; this.federSperre = X.federPause;
      var nx = -Math.sin(C.a), ny = Math.cos(C.a), dv = X.federSprung;
      FF.Physik.stoss(fz, nx * dv, ny * dv);
      this.melde("feder", { x: C.x, y: C.y });
      return true;
    }
    return false;
  };

  /* 0…1 für die Knopf-Anzeige */
  Fahrt.prototype.extraStand = function () {
    var X = FF.CONFIG.regeln.extras;
    var laeuft = this.zustand !== "ende";
    return { boost: this.boostLadung, boostAn: this.boostZeit > 0 && laeuft ? this.boostZeit / X.boostDauer : 0,
             feder: Math.min(1, this.federLadung / X.federSalti), federSalti: this.federLadung, federNoetig: X.federSalti,
             boostBereit: this.extraMoeglich("boost"), federBereit: this.extraMoeglich("feder"), federSperre: this.federSperre };
  };

  Fahrt.prototype.federLaden = function (n) {
    var X = FF.CONFIG.regeln.extras, vorher = this.federLadung;
    if (this.federSperre > 0) return;                    // Abkühlzeit nach dem Sprung: Saltos zählen nicht
    this.federLadung = Math.min(X.federSalti, this.federLadung + n);
    if (vorher < X.federSalti && this.federLadung >= X.federSalti) this.melde("extraBereit", { art: "feder" });
  };

  Fahrt.prototype.melde = function (typ, daten) {
    var e = daten || {};
    e.typ = typ;
    this.ereignisse.push(e);
  };

  /* Haupt-Update: dt [s], eingabe = {gas: bool, bremse: bool} */
  Fahrt.prototype.aktualisiere = function (dt, eingabe) {
    if (this.zustand === "ende") {
      // Fahrt vorbei: ein noch laufender Turbo ist aus (sonst bliebe der Raketen-Knopf halb orange und wackelnd stehen)
      if (this.boostZeit > 0 || this.miniZeit > 0) { this.boostZeit = 0; this.miniZeit = 0; this.fz.duese = 0; this.fz.mini = 0; }
      return;
    }
    var h = FF.CONFIG.physik.schrittweite;
    this.akku += Math.min(dt, 0.05);
    while (this.akku >= h) {
      this.akku -= h;
      this.schritt(h, eingabe);
      if (this.zustand === "ende") break;
    }
    var st = this.fz.status, hilfe = this.zustand === "hilfe";
    this.getriebe.schritt(hilfe ? 0 : st.drehzahl, hilfe ? 0 : st.tempo / this.werte.motor.vmax,
                          this.gas + (this.rueckwaerts ? 0.6 * this.bremse : 0), !hilfe && st.radKontakte > 0,
                          this.tank > 0 && this.zustand !== "ende", Math.min(dt, 0.05));
    if (this.getriebe.turbine) {                        // Turbine: Drehzahl folgt dem Hochlaufen, nicht den Rädern
      var Gt = this.getriebe, an = this.tank > 0 && this.zustand !== "ende";
      Gt.rpm = an ? Gt.leerlauf + (Gt.max - Gt.leerlauf) * this.turbinenLauf : Gt.rpm * 0.95;
      Gt.rf = this.turbinenLauf; Gt.begrenzer = false;
    }
    this.sammle();
    if (this.endlos) {
      var x = this.fz.chassis.x;
      this.gelaende.erweitereBis(x + 260);
      this.gelaende.aufraeumen(x - 80);
    }
  };

  Fahrt.prototype.schritt = function (h, eingabe) {
    var S = FF.CONFIG.steuerung, Rg = FF.CONFIG.regeln;
    var fz = this.fz, C = fz.chassis, st = fz.status, w = this.werte;
    this.zeit += h;

    // Pedale weich nachführen
    var zielGas = eingabe.gas && this.zustand === "fahrt" ? 1 : 0;
    var zielBremse = eingabe.bremse && this.zustand === "fahrt" ? 1 : 0;
    if (this.zustand === "ziel") { zielGas = 0; zielBremse = 1; }
    this.gas = naehern(this.gas, zielGas, (zielGas > this.gas ? S.gasAnstieg : S.gasAbfall) * h);
    this.bremse = naehern(this.bremse, zielBremse, (zielBremse > this.bremse ? S.gasAnstieg : S.gasAbfall) * h);

    if (w.tritt) this.trittSchritt(h, eingabe); else this.gasA = this.gas;
    if (w.aufzieh) this.gasA = this.kurbelt ? this.gas : 0;             // Puste kostet nur das Aufziehen
    if (this.gelaende.brandung.length) this.surfSchritt(h);
    if (this.gelaende.tanz.length) this.tanzPruefen();
    if (this.gelaende.klaviere.length) this.klavierSchritt(h);
    if (this.gelaende.jagden.length) this.jagdSchritt(h);
    if (this.zustand === "hilfe") { this.hilfeSchritt(h); return; }
    if (this.katapult) { this.katapultSchritt(h, eingabe); return; }
    if (this.roehre) { this.imBecken = null; this.roehrenSchritt(h, eingabe); return; }

    this.setzeAntrieb();
    if (w.aufzieh) this.federAntrieb(h, eingabe);
    this.setzeZusatzMoment();
    if (this.boostZeit > 0) {
      // Raketen-Schub entlang der Längsachse (auch in der Luft), bis gut doppelt so schnell wie sonst
      var X = FF.CONFIG.regeln.extras;
      this.boostZeit = Math.max(0, this.boostZeit - h);
      if (st.vorwaerts < X.boostTempoMax * w.motor.vmax) {
        C.vx += Math.cos(C.a) * X.boostBeschl * h;
        C.vy += Math.sin(C.a) * X.boostBeschl * h;
      }
    }
    if (this.miniZeit > 0) {
      // Obst: kleiner Raketen-Schub (kürzer, schwächer und nicht so schnell wie der Turbo)
      var O = this.welt.obst || this.welt.held.turbo;
      this.miniZeit = Math.max(0, this.miniZeit - h);
      if (this.boostZeit <= 0 && st.vorwaerts < O.tempoMax * w.motor.vmax) {
        C.vx += Math.cos(C.a) * O.beschl * h;
        C.vy += Math.sin(C.a) * O.beschl * h;
      }
    }
    fz.mini = this.miniZeit;                    // für die Grafik: kleine Rakete
    if (this.landeSchub > 0) {
      // Perfekte Landung: kurzer Schwung nach vorn, nur am Boden und nicht während Turbo oder Obst
      var LS = FF.CONFIG.regeln.landung;
      this.landeSchub = Math.max(0, this.landeSchub - h);
      if (st.radKontakte > 0 && this.boostZeit <= 0 && this.miniZeit <= 0 && st.vorwaerts > 0 && st.vorwaerts < LS.schwungTempoMax * w.motor.vmax) {
        C.vx += Math.cos(C.a) * LS.schwungBeschl * h;
        C.vy += Math.sin(C.a) * LS.schwungBeschl * h;
      }
    }
    if (this.umhangZeit > 0) {
      // Heldenumhang (Superheldenwelt): in der Luft sinkt man höchstens mit sinkMax [m/s] –
      // auf alle Körper gleich, damit die Federn nicht gedehnt werden
      this.umhangZeit = Math.max(0, this.umhangZeit - h);
      var sinkMax = this.welt.held.zelle.sinkMax;
      if (st.radKontakte === 0 && C.vy < -sinkMax) {
        var dvU = Math.min(-sinkMax - C.vy, 2.2 * this.welt.schwerkraft * h);
        C.vy += dvU; fz.raeder.forEach(function (R) { R.k.vy += dvU; });
      }
    }
    fz.umhang = this.umhangZeit;                // für die Grafik: großer Umhang
    if (this.ritt || this.schirm) this.rittSchritt(h);
    fz.ritt = this.ritt && !this.ritt.geplatzt ? this.ritt.t / this.welt.himmelsrakete.dauer : 0;   // für die Grafik
    fz.schirm = this.schirm ? Math.min(1, (fz.schirm || 0) + h * 2.5) : 0;
    if (this.federZeit > 0) this.federZeit = Math.max(0, this.federZeit - h);
    if (this.federSperre > 0) this.federSperre = Math.max(0, this.federSperre - h);
    fz.duese = this.boostZeit;                  // für die Grafik: Düsen und Flammen
    fz.feder = this.federZeit;                  // … ausgefahrene Sprungfedern
    if (this.welt.wasser && !w.schweben) this.wasser(h);      // der Teppich schwebt darüber
    if (this.gelaende.becken.length || this.imBecken) this.beckenPruefen();
    if (w.auftrieb) this.fliegen(h);
    if (w.turbine) this.turbinenSchub(h);
    if (w.feuer) this.feuerSchub(h);
    if (w.kufen) this.schlittenSchritt(h);
    if (w.wanne) this.wanneSchritt(h);
    if (w.zauber) this.teppichSchritt(h);
    if (w.luftkissen) this.luftkissenSchritt(h);
    if (w.pogo) this.pogoSchritt(h);
    if (w.lauf) { this.mechBeine(h); this.mechRutschSprung(h); this.mechHaftung(h); }
    if (this.gelaende.dyn.length) { var self = this; this.gelaende.dynSchritt(h, fz, function (t, d) { self.melde(t, d); }); }
    var vVor = Math.hypot(fz.chassis.vx, fz.chassis.vy);
    FF.Physik.schritt(fz, this.gelaende, this.welt, h);
    var vNach = Math.hypot(fz.chassis.vx, fz.chassis.vy);
    // Ein Stoß kann kein Tempo erzeugen: Klemmt das Auto zwischen zwei bewegten Kanten (Wolken), rechnete der Löser
    // sonst bis 231 m/s aus. Mehr als 10 m/s Zuwachs in einem Physikschritt (1/240 s) wird gekappt (Version 73)
    if (vNach > vVor + 10) FF.Physik.bremseAlle(fz, (vVor + 10) / vNach);
    if (w.lauf) this.mechSchritt();
    if (this.welt.wolken) this.wolkenPruefen(h);
    if (C.x < S.rueckGrenzeWand && C.vx < 0) {               // unsichtbare Wand am Weltanfang (auch im Flug)
      C.vx = 0;
      fz.raeder.forEach(function (R) { if (R.k.vx < 0) R.k.vx = 0; });
    }
    if (this.welt.decke) this.deckenStoss();
    else if (this.gelaende.becken.length && this.gelaende.glasDeckeBei(this.fz.chassis.x) < Infinity) this.deckenStoss(true);   // Kolben: oben ist Glas
    if (this.gelaende.trampoline.length) this.pruefeTrampolin();
    if (this.welt.wind) this.pruefeWind();
    if (this.gelaende.baender.length) this.pruefeBand();
    if (this.gelaende.objekte.length) this.pruefeObjekte();
    if (this.gelaende.eisfelder.length) this.pruefeEis();
    if (this.gelaende.tore.length) this.pruefeTore();
    if (this.gelaende.katapulte.length && this.zustand === "fahrt") {          // in die Katapult-Schale gefahren?
      var KA = this.gelaende.katapulte;
      for (var ki = 0; ki < KA.length; ki++) {
        if (!KA[ki].benutzt && C.x > KA[ki].x - 0.6 && C.x < KA[ki].x + 1.5 && st.radKontakte > 0) {
          KA[ki].benutzt = true;
          this.katapult = { k: KA[ki], zeit: 0, gasVorher: eingabe.gas };
          this.melde("katapultBereit", { x: KA[ki].x });
          break;
        }
      }
    }
    if (this.gelaende.startrampen.length && this.zustand === "fahrt" && !this.ritt) this.pruefeStartrampen();
    for (var pyi = 0; pyi < this.gelaende.pyramiden.length; pyi++) {           // Pharaonenland: oben auf der Pyramide
      var PY = this.gelaende.pyramiden[pyi];
      if (!PY.oben && C.x > PY.xa && C.x < PY.xb + 6 && this.zustand === "fahrt") { PY.oben = true; this.melde("pyramide", { x: C.x, y: C.y }); }
    }
    if (this.gelaende.scheunen.length) this.pruefeScheunen();
    if (this.gelaende.roehren.length && this.zustand === "fahrt") this.pruefeRoehren();
    if (this.gelaende.portale.length && this.zustand === "fahrt") this.pruefePortale();
    if (this.gelaende.dyn.length && this.zustand === "fahrt") this.pruefePapierkorb(h);
    var SP = this.gelaende.spuk;                              // Geisterwelt: Geist taucht auf
    for (var si = 0; si < SP.length; si++) {
      if (!SP[si].gesehen && C.x > SP[si].x - 13 && C.x < SP[si].x) { SP[si].gesehen = true; this.melde("spuk", { x: SP[si].x }); }
    }
    if (this.gelaende.schwebezonen.length) {                 // Schwebe-Säule betreten?
      var leicht = this.gelaende.schwereBei(C.x) < 0.5;
      if (leicht && !this.schwebt && this.zustand === "fahrt") this.melde("schwebe", { x: C.x, y: C.y });
      this.schwebt = leicht;
    }

    // Tankverbrauch: Leerlauf + Gasstellung + abgegebene Leistung. Auf der Riesenrakete und am
    // Fallschirm (Silvesterwelt) nichts: Dort trägt die Rakete, Gas und Bremse lenken nur.
    if (this.zustand === "fahrt" && this.tank > 0 && !this.ritt && !this.schirm) {
      var gasWirk = this.gasA + (this.rueckwaerts ? 0.6 * this.bremse : 0);
      var pAnteil = Math.min(1, st.leistung / this.leistungMax);
      var L = w.leerlauf !== undefined ? w.leerlauf : Rg.leerlaufAnteil;
      var last = w.turbine ? 0.25 + 0.75 * (this.turbinenLauf || 0) : 0.55 * Math.min(1, gasWirk) + 0.45 * pAnteil;   // Turbine: Verbrauch nach Drehzahl
      if (w.kufen) last = 0.7 * Math.abs(this.propLauf) + (this.kanoneAn ? w.kanone.verbrauch : 0);          // Schlitten: Propeller + Schneekanone
      if (w.wanne) last = this.wanne.lauf;                                                                   // Badewanne: nur der Strahl (Schwappen rechnet wanneSchritt)
      if (w.zauber) last = 0.8 * Math.abs(this.zauberLauf || 0);                                             // Teppich: Zauberwind
      if (w.luftkissen) last = 0.8 * Math.abs(this.propLauf);
      if (w.feuer) last = this.turbinenLauf;                                                                 // Feuerkutsche: nach Gasstellung, beim Anfahren nicht mehr                                                // Luftkissenboot: Propeller (Gebläse inklusive)
      this.tank -= (L + (1 - L) * last) / w.tankSekunden * h;
      if (!this.tankGewarnt && this.tank < Rg.tankWarnung) { this.tankGewarnt = true; this.melde("tankWarnung"); }
      if (this.tank <= 0) { this.tank = 0; }
    }
    // Puste (Seifenkiste): Wer ohne Gas rollt, verschnauft – die Puste kommt langsam zurück
    if (w.puste && this.zustand === "fahrt" && this.tank > 0 && this.gas < 0.05 && (st.vorwaerts > 2 || w.pogo)) {
      var vorP = this.tank;
      this.tank = Math.min(1, this.tank + w.puste.erholung / w.tankSekunden * h);
      this.geladen += this.tank - vorP;
      if (this.geladen >= 0.04) { this.melde("geladen", { anteil: this.geladen }); this.geladen = 0; }
    }
    // Füße der Seifenkiste (nur Grafik): Laufschritt nach zurückgelegtem Weg
    if (w.fussAntrieb) {
      fz.lauf = (fz.lauf || 0) + Math.abs(st.vorwaerts) * h * 2.2;
      fz.laeuft = this.gas > 0.1 && st.radKontakte > 0 && this.tank > 0;
    }
    // Rekuperation (Elektroauto): Bremsleistung P = M·ω fließt zum Teil zurück in den Akku –
    // beim Bremsen und beim Rollen ohne Pedal (dann bremst der Motor als Generator)
    if (w.rekuperation && this.zustand === "fahrt" && this.tank > 0 && (this.bremse > 0.05 || this.gas < 0.01) &&
        !this.rueckwaerts && st.vorwaerts > 1) {
      var pBrems = 0;
      fz.raeder.forEach(function (R) { if (R.motorZiel === 0) pBrems += Math.abs(R.jMotor / h * (R.k.w - C.w)); });
      var vorher = this.tank;
      this.tank = Math.min(1, this.tank + w.rekuperation * Math.min(1, pBrems / this.leistungMax) / w.tankSekunden * h);
      this.geladen += this.tank - vorher;                  // nur was wirklich in den Akku passt
      if (this.geladen >= 0.02) { this.melde("geladen", { anteil: this.geladen }); this.geladen = 0; }
      if (this.tank >= Rg.tankWarnung) this.tankGewarnt = false;
    }

    // Strecke
    if (C.x > this.strecke) this.strecke = C.x;
    if (this.endlos && this.strecke >= this.naechsterMeilenstein) {
      this.bonus += 100;
      this.melde("meilenstein", { meter: this.naechsterMeilenstein, bonus: 100 });
      this.naechsterMeilenstein += 500;
    }

    this.pruefeLooping(h);
    this.pruefeLuft(h);
    if (this.zustand === "fahrt") this.pruefeHoppla(h);
    this.pruefeEnde(h);
  };

  function naehern(wert, ziel, schritt) {
    if (wert < ziel) return Math.min(ziel, wert + schritt);
    return Math.max(ziel, wert - schritt);
  }

  /* Motor, Bremse, Rückwärtsgang → Motor-Bindung an jedem Rad */
  Fahrt.prototype.setzeAntrieb = function () {
    var S = FF.CONFIG.steuerung, w = this.werte, fz = this.fz, C = fz.chassis;
    var motorAn = this.tank > 0 && this.zustand === "fahrt";
    var halten = this.zustand === "ziel";
    // Bei wenig Schwerkraft (Mond) regelt die Motorsteuerung die Kraft herunter, sonst
    // überschlägt sich ein starkes Fahrzeug schon beim Anfahren auf ebener Strecke
    var gRel = Math.min(1, this.welt.schwerkraft / 9.81);
    var nA = this.nAntrieb, nAlle = fz.raeder.length, Tmax = w.motor.drehmoment * (0.4 + 0.6 * gRel);
    this.rueckwaerts = false;
    var bremsen = this.bremse > 0.01 && (halten || !motorAn || fz.status.vorwaerts > S.rueckwaertsSchwelle || !!w.lauf);   // Mech: nie rückwärts, Bremse hält ihn im Stand
    if (!bremsen && this.bremse > 0.01 && this.gasA <= 0.01) this.rueckwaerts = true;

    // Weltanfang: hinter dem Start ist nach gut einem Bildschirm Schluss. Kein Rückwärtsgang
    // mehr, und wer rückwärts rollt, wird kräftig abgebremst (sonst fällt das Auto von der Welt)
    var bremsKraft = this.bremse;
    if (C.x < S.rueckGrenzeBremse && this.gasA <= 0.01) {
      this.rueckwaerts = false;
      if (C.vx < 0.05) { bremsen = true; bremsKraft = 1; }
      else bremsen = this.bremse > 0.01;                     // Bremspedal bremst hier nur noch
    }

    for (var i = 0; i < nAlle; i++) {
      var R = fz.raeder[i];
      if (w.kufen || w.schweben) { R.motorZiel = 0; R.motorMax = 1e5; continue; }   // Kufen, Schwebekissen: drehen sich nicht (Gleitreibung)
      var rel = Math.abs(R.k.w - (R.mk || R.tr || C).w);   // relativ zum Motorträger
      var wEck = this.eck * R.wMax;
      var Tkurve = rel <= wEck ? Tmax : Tmax * wEck / rel;   // konstantes Moment, dann konstante Leistung
      if (w.lauf) Tkurve *= w.lauf.anlaufGrip + (1 - w.lauf.anlaufGrip) * Math.max(0, Math.min(1, fz.status.vorwaerts / w.lauf.anlaufTempo));   // Mech: die schweren Füße rutschen beim Anfahren durch
      if (this.gasA > 0.01 && motorAn) {
        R.motorZiel = -R.wMax * (w.tritt ? this.gasA : 1);   // vorwärts = Rad dreht im Uhrzeigersinn (Einrad: Wunschtempo = Trittfrequenz)
        R.motorMax = R.antrieb ? Tkurve * this.gasA / nA : 0;
        if (w.segway && R.antrieb) {                         // Einrad (Segway-Prinzip): das Rad zieht nur, wenn das Kind vorn liegt
          var vorlage = -normWinkel(C.a - Math.atan(this.gelaende.steigungBei(C.x)));
          R.motorMax *= Math.max(w.segway.anlauf, Math.min(1, vorlage / w.segway.voll));
        }
      } else if (bremsen) {
        R.motorZiel = 0;
        R.motorMax = w.bremse * bremsKraft / nAlle * (w.lauf ? 0.25 : 1);   // Mech: die Füße rutschen (mechRutschSprung), die Räder bremsen nur wenig
      } else if (this.rueckwaerts && motorAn) {
        R.motorZiel = R.wMax * S.rueckwaertsTempo;
        R.motorMax = R.antrieb ? Tkurve * S.rueckwaertsKraft * (w.rueckMal || 1) * this.bremse / nA : 0;
      } else {
        // ohne Pedal: Motorbremse – beim Elektroauto stärker (Generator lädt den Akku).
        // Seifenkiste (freilauf): rollt ganz frei
        R.motorZiel = 0;
        R.motorMax = R.antrieb && motorAn && !w.freilauf ? Tmax * (w.rekuperation ? S.motorBremseElektro : S.motorBremse) / nA : 0;
      }
    }
    // Anhänger (Dampf-Lok): rollen frei, beim Bremsen bremsen sie mit
    fz.anhaenger.forEach(function (A) {
      A.raeder.forEach(function (R) {
        R.motorZiel = 0;
        R.motorMax = bremsen ? w.bremse * bremsKraft / nAlle * 0.6 : 0;
      });
    });
  };

  /* Aufzieh-Flitzer (Version 71): Gas halten = Feder aufziehen, loslassen = sie treibt.
       spann       Spannung der Feder 0 … 1
       schuss      Spannung in dem Moment, in dem losgelassen wurde: bestimmt das Drehmoment
       federZieht  die Feder treibt gerade; kurbelt: es wird aufgezogen (kostet Puste)
     Ohne Zug rollt das Auto frei, eine Sperrklinke verhindert das Zurückrollen (auch am Steilhang
     kann man in Ruhe aufziehen). In der Luft bleibt die Spannung erhalten. Bremse und
     Rückwärtsgang laufen wie bei jedem Auto über setzeAntrieb, die Feder bleibt dabei gespannt. */
  Fahrt.prototype.federAntrieb = function (h, eingabe) {
    var A = this.werte.aufzieh, fz = this.fz, st = fz.status, C = fz.chassis, nA = this.nAntrieb, voll = this.spann >= 1;
    var gas = !!eingabe.gas && this.tank > 0 && this.zustand === "fahrt";
    if (gas && !this.gasT) {                                      // frisch gedrückt: zählt schnelle kurze Tipps (Hämmern)
      this.haemmern = this.zeit - this.letzterDruck < 0.5 ? this.haemmern + 1 : 0;
      this.letzterDruck = this.zeit;
    }
    this.gasT = gas ? this.gasT + h : 0; this.losT = gas ? 0 : this.losT + h;
    var warZug = this.federZieht;
    this.federZieht = this.kurbelt = false;
    fz.spann = this.spann;                                        // für die Grafik (Schlüssel)
    if (this.zustand !== "fahrt" || this.bremse > 0.05) { this.vollZeit = 0; return; }
    var gRel = 0.4 + 0.6 * Math.min(1, this.welt.schwerkraft / 9.81), Tmax = this.werte.motor.drehmoment * gRel;
    this.kurbelt = gas && !voll;
    if (gas && this.gasT > A.totzeit && !voll) {
      var stufe = Math.floor(this.spann * 8);
      this.spann = Math.min(1, this.spann + h / A.laden);
      if (Math.floor(this.spann * 8) > stufe) this.melde("ratsche", { stand: this.spann, x: C.x, y: C.y });
    }
    this.vollZeit = gas && voll ? this.vollZeit + h : 0;
    var hammer = this.haemmern >= 3 && this.zeit - this.letzterDruck < 0.5;
    var kriech = this.vollZeit > A.rutsch || hammer;
    var zieht = !gas && !hammer && this.losT > A.totzeit && this.spann > 0 && st.radKontakte > 0;
    if (zieht) {
      if (!warZug && this.schuss > 0.2) this.melde("federLos", { schuss: this.schuss, x: C.x, y: C.y });
      this.spann = Math.max(0, this.spann - h / A.treiben);
      this.federZieht = true;
    } else if (gas || st.radKontakte === 0) this.schuss = this.spann;
    var M = A.min + (1 - A.min) * this.schuss;
    this.kriecht = kriech;
    fz.raeder.forEach(function (R) {
      var w = -(R.k.w - C.w), eck = R.wMax * this.eck, T = Math.abs(w) <= eck ? Tmax : Tmax * eck / Math.abs(w);
      if (zieht) { R.motorZiel = -R.wMax; R.motorMax = R.antrieb ? T * M / nA : 0; }
      else if (kriech) { R.motorZiel = -R.wMax * A.kriech; R.motorMax = R.antrieb && w < R.wMax * A.kriech ? Tmax * 0.45 / nA : 0; }
      else { R.motorZiel = 0; R.motorMax = R.antrieb && w < 0 ? 4000 : 0; }           // Freilauf vorwärts, Sperrklinke rückwärts
    }, this);
  };

  /* Luftsteuerung (Spiel-Hilfe) und – im Modus "Leicht" – ein sanfter Stabilisator */
  Fahrt.prototype.setzeZusatzMoment = function () {
    var fz = this.fz, C = fz.chassis, st = fz.status, w = this.werte, J = C.J;
    var M = 0;
    var inDerLuft = st.radKontakte === 0 && !st.huellKontakt && !st.kopfKontakt && !st.anhaengerBoden;
    // Hinter dem Ziel (Version 78): Das Kind balanciert weiter, bis die Fahrt zu Ende ist. Zurückgelehnt wird nur,
    // solange noch gebremst wird – im Stand steht es gerade. Vorher war die Balance ab der Ziellinie aus:
    // Pogo-Stab und Einrad klatschten nach jedem Ziel hin.
    var imZiel = this.zustand === "ziel", bremsLehne = this.bremse * (imZiel ? Math.min(1, Math.abs(st.vorwaerts) / 4) : 1);
    if (w.pogo) {
      // Pogo-Stab: das Kind hält den Stab selbst gerade – am Boden zum Hang, in der Luft zur Landestelle
      // (etwas weiter vorn). Gas lehnt nach vorn, Bremse nach hinten. Keine Saltos.
      var PG = w.pogo, hang = Math.atan(this.gelaende.steigungBei(C.x + (inDerLuft ? Math.max(0, Math.min(2.5, C.vx * 0.35)) : 0)));
      var soll = hang - PG.neigung * this.gas * (this.tank > 0 ? 1 : 0) + PG.neigung * 0.8 * bremsLehne;
      var dA = normWinkel(C.a - soll);
      // am Boden steht der Stab auf der Spitze wie ein umgekehrtes Pendel (Trägheit m·L² um die Spitze statt J)
      var Lp = -(fz.raeder[0].ankerY - fz.raeder[0].L0), Jp = inDerLuft ? J : J + C.m * Lp * Lp;
      M = Math.max(-Jp * 22, Math.min(Jp * 22, (-dA * 38 - C.w * 7) * Jp));
      fz.zusatzMoment = this.zustand === "fahrt" || imZiel ? M : 0;
      return;
    }
    if (w.aufzieh && inDerLuft && this.zustand === "fahrt" && this.bremse < 0.05) {
      // Aufzieh-Flitzer: Gas zieht im Flug nur die Feder auf, das Schwungrad stellt das Auto zum Hang an der Landestelle
      var hangA = Math.atan(this.gelaende.steigungBei(C.x + Math.max(0, Math.min(8, C.vx * 0.5)))), kA = 1 + 0.12 * (w.kreisel || 0);
      fz.zusatzMoment = Math.max(-J * 9 * kA, Math.min(J * 9 * kA, (-normWinkel(C.a - hangA) * 14 * kA - C.w * 4) * J));
      return;
    }
    if (w.aufzieh && st.radKontakte > 0 && this.zustand === "fahrt") {
      // Am Boden drückt dasselbe Schwungrad die Nase herunter, sobald sie beim Losschießen steigt (nur nach unten,
      // Version 72). Bis 0,06 rad darf er vorn sichtbar einfedern. Vorher stieg er ab Tuning-Stufe 3 bis 85°.
      var rR = fz.raeder[0].k.x, rV = fz.raeder[fz.raeder.length - 1].k.x, gelA = this.gelaende;
      var hangB = Math.max(Math.atan(gelA.steigungBei(C.x)), Math.atan2(gelA.hoeheBei(rV) - gelA.hoeheBei(rR), Math.max(0.5, Math.abs(rV - rR))));
      var hoch = normWinkel(C.a - hangB) - 0.06;
      if (hoch + C.w * 0.12 > 0 && hoch > -0.1 && hoch < 2) { fz.zusatzMoment = -J * Math.min(w.aufzieh.nase, Math.max(0, hoch * 90 + C.w * 14)); return; }
    }
    if (w.segway && inDerLuft && (this.zustand === "fahrt" || imZiel)) {
      // Einrad in der Luft: das Kind streckt sich zur Landestelle aus (Soll = Hangwinkel dort), Gas/Bremse verstellen
      // den Soll-Winkel um bis zu ±0,5 rad (Nase hoch/runter) – wie ein Kreisel, aber ohne Saltos von allein
      var hangL = Math.atan(this.gelaende.steigungBei(C.x + Math.max(0, Math.min(3, C.vx * 0.4))));
      var sollL = hangL + (imZiel ? 0 : 0.5) * (this.gas - this.bremse) * (this.tank > 0 ? 1 : 0.4);
      fz.zusatzMoment = Math.max(-J * 16, Math.min(J * 16, (-normWinkel(C.a - sollL) * 16 - C.w * 3.5) * J));
      return;
    }
    if (w.balance && fz.raeder.length === 1 && !inDerLuft) {
      // Einrad: EIN Rad, das Kind ist ein umgekehrtes Pendel (Trägheit m·L² um die Radachse) und hält sich selbst aufrecht
      // – etwas lockerer als der Scooter (kp 22 statt festem Anschlag), darum wackelt es sichtbar
      var Le = -(fz.raeder[0].ankerY - fz.raeder[0].L0), Je = J + C.m * Le * Le;
      // Segway-Prinzip: Wer Gas gibt, LEHNT sich nach vorn (Soll-Winkel), erst dadurch zieht das Rad los
      // (setzeAntrieb: das Drehmoment wächst mit der Vorlage). Bremse = nach hinten lehnen.
      var SG = w.segway, hang0 = Math.atan(this.gelaende.steigungBei(C.x));
      var lehne = SG ? (-SG.vor * this.gasA * (this.tank > 0 ? 1 : 0) * (1 - 0.6 * Math.max(0, Math.min(1, st.vorwaerts / w.motor.vmax))) + SG.zurueck * bremsLehne) : 0;   // bei Reisetempo reicht eine leichte Vorlage
      var dE = normWinkel(C.a - (hang0 + lehne));
      M = Math.max(-Je * 20, Math.min(Je * 20, (-dE * 40 * w.balance - C.w * 7) * Je));
      fz.zusatzMoment = this.zustand === "fahrt" || imZiel ? M : 0;
      return;
    }
    if (imZiel && !this.imLooping) {
      // Alle anderen Fahrzeuge: hinter dem Ziel hilft eine unsichtbare Hand, sauber auf den Rädern stehen zu bleiben
      // (in der Luft zur Landestelle ausrichten, am Boden erst ab 0,1 rad Schräglage). Das Ziel ist geschafft, die Fahrt
      // schon gewertet – umkippen soll hier niemand mehr (z. B. bei Vollbremsung auf dem Mond).
      var dZ = normWinkel(C.a - Math.atan(this.gelaende.steigungBei(C.x + (inDerLuft ? Math.max(0, Math.min(5, C.vx * 0.4)) : 0)))), freiZ = inDerLuft ? 0 : 0.1;
      if (Math.abs(dZ) > freiZ) M = Math.max(-J * 28, Math.min(J * 28, (-(dZ - Math.sign(dZ) * freiZ) * 24 - C.w * 7) * J));
    } else if (this.zustand === "fahrt" && inDerLuft) {
      // Gas und Bremse zugleich: Gas hat Vorrang (wie am Boden). Früher (bis Version 35)
      // hoben sich beide auf (steuer = 0), und Stabilisator bzw. Luft-Kreisel hielten das
      // Auto dann ruhig, während am Boden Vollgas lief – mit beiden Pedalen gelang jeder
      // Sprung von allein. Wieder einschalten: Entwickler-Bereich „Gas+Bremse alt“.
      var beide = this.gas > 0.1 && this.bremse > 0.1;
      var steuer = beide && !this.gasBremseAlt ? this.gas : this.gas - this.bremse;   // + = Nase hoch
      var losgelassen = this.gasBremseAlt ? Math.abs(steuer) < 0.1 : this.gas < 0.1 && this.bremse < 0.1;
      M = steuer * w.luftsteuerung * J;
      if ((steuer > 0 && C.w > 5.5) || (steuer < 0 && C.w < -5.5)) M = 0;
      if (this.imBecken) {
        // Chemiewelt: in der Flüssigkeit dreht sich das Auto nur halb so stark, und der Auftrieb
        // richtet es langsam wieder auf (sonst landet es nach dem Hineinplumpsen auf dem Dach)
        M = M * 0.45 + (-2.2 * normWinkel(C.a) - 1.2 * C.w) * J;
      }
      if (w.stabilisator && losgelassen) {
        M += (-3 * normWinkel(C.a) - 1.5 * C.w) * J * w.stabilisator;
      }
      // Luft-Kreisel (Upgrade): hält das Auto in der Luft ruhig wie ein Kreiselinstrument.
      // Ohne Pedal dämpft er die Drehung, beim Gegensteuern fängt er sie schneller ab.
      // (Mehr Drehkraft in Drehrichtung wäre schlecht: Wer Gas hält, überschlägt sich dann öfter.)
      if (w.kreisel) {
        var UK = FF.CONFIG.upgradeWirkung;
        if (losgelassen) M -= C.w * J * UK.kreiselRuhe * w.kreisel;
        else if (steuer * C.w < 0) M *= 1 + UK.kreisel * w.kreisel;          // Gegensteuern wirkt stärker
      }
    } else if ((w.stabilisator || w.balance) && st.radKontakte > 0 && (!this.imLooping || w.segway)) {   // im Looping nicht: sonst hielte die Balance das Fahrzeug waagerecht (Mech: siehe mechHaftung)
      // Stabilisator (Leicht) bzw. Gleichgewichtssinn (Skateboard: das Kind balanciert)
      var d = normWinkel(C.a - Math.atan(this.gelaende.steigungBei(C.x)) + (w.lauf ? 0.1 * this.gas - 0.16 * (fz.mech ? fz.mech.rutsch : 0) : 0));   // Mech: beim Laufen leicht nach vorn gebeugt, beim Rutschen zurückgelehnt
      // Beim Skateboard lehnt sich das Kind kräftig vor: früher und stärker (bis 28 rad/s²),
      // so bleibt das Brett bergauf auch mit Gas meist unten – nur steil muss man kurz lupfen
      var balanciert = !!w.balance;      // auch bei „Leicht“ (bis Version 76 war die Hilfe dort schwächer als bei „Normal“)
      var frei = balanciert ? 0.1 : 0.4, stab = Math.max(w.stabilisator || 0, w.balance || 0), grenze = balanciert ? 28 : 12;
      if (Math.abs(d) > frei) {
        var M2 = (-(d - Math.sign(d) * frei) * 20 - C.w * (balanciert ? 7 : 3)) * J * stab;
        M += Math.max(-J * grenze, Math.min(J * grenze, M2));
      }
    }
    if (fz.anhaenger.length) {
      // Zug: als Ganzes drehen (physik.js zugDrehen), selbst nur bis maxDrehung [rad/s] –
      // so lässt sich die Nase zur Landung stellen, aber Saltos gehen nicht
      var alpha = M / J, wm = w.maxDrehung || 1;
      if ((alpha > 0 && C.w > wm) || (alpha < 0 && C.w < -wm)) alpha = 0;
      fz.zusatzAlpha = alpha; M = 0;
    } else if (fz.glieder.length) {
      // Fahrzeug aus mehreren Körpern (Kettenwagen): alle Körper drehen gemeinsam um den
      // gemeinsamen Schwerpunkt – sonst müsste die Kabine allein Rahmen und Kettenblöcke mitreißen
      fz.zusatzAlpha = M / J; M = 0;
    }
    fz.zusatzMoment = M;
  };

  /* Einrad-Treten (Version 69): Das Einrad fährt nur, wenn man das Gas ANTIPPT – jedes Antippen ist ein Pedaltritt.
     `tritt` (0…1) ist die Trittfrequenz: jeder Tipp erhöht sie um T.schlag, sie fällt von allein mit T.abfall · tritt [1/s]
     (Bremse bremst sie zusätzlich). Im Gleichgewicht ist tritt ≈ Tipps/s · schlag / abfall, voll bei etwa 4 Tipps pro Sekunde.
     Version 71: Der Abfall ist proportional zu tritt (vorher konstant). Vorher blieb bei 3 Tipps/s fast nichts übrig, bei 4 war
     sofort alles voll; jetzt heißt langsamer tippen wirklich nur langsamer fahren.
     Gezählt wird jeder Finger (eingabe.gasTipps, spiel.js zeigerRunter): Beim schnellen Tippen mit zwei Daumen überlappen sich
     die Berührungen, das Gas geht dann nie auf null und eine Flanke gäbe es nicht. Tastatur und Roboter laufen über die Flanke.
     Das Wunschtempo des Rads ist tritt · vmax, das Drehmoment wächst mit tritt. Das Gas einfach nur festzuhalten ergibt
     nur ein Kriechtempo (T.halten). Ohne Puste (Tank leer) wird nicht mehr getreten. */
  Fahrt.prototype.trittSchritt = function (h, eingabe) {
    var T = this.werte.tritt, an = !!eingabe.gas && this.zustand === "fahrt", muede = this.tank <= 0;
    this.trittZeit += h;
    var n = eingabe.gasTipps, finger = n !== undefined && this.tippStand !== undefined ? n - this.tippStand : 0;
    this.tippStand = n;
    var tritte = Math.max(an && !this.trittWar ? 1 : 0, finger);  // Flanke und Finger desselben Tipps nicht doppelt zählen
    if (tritte > 0 && this.zustand === "fahrt" && !muede) {
      this.tritt = Math.min(1, this.tritt + T.schlag * tritte);
      this.trittZeit = 0;
      this.melde("tritt", { x: this.fz.chassis.x, y: this.fz.chassis.y, tritt: this.tritt });
    }
    this.trittWar = an;
    this.tritt = Math.max(0, this.tritt - (T.abfall * Math.max(0.1, this.tritt) * (this.fz.status.radKontakte > 0 ? 1 : 0.25) + 3 * this.bremse) * h);   // in der Luft schwungvoll: die Frequenz sinkt nur langsam
    if (muede || this.zustand !== "fahrt") this.tritt = Math.max(0, this.tritt - 2 * h);
    var halten = muede || this.zustand !== "fahrt" ? 0 : T.halten * this.gas;   // Gas nur festhalten: langsames Kriechen
    this.gasA = Math.max(this.tritt, halten);
    this.fz.tritt = this.tritt;                                   // für die Grafik
  };

  /* Pogo-Stab (Version 57): Der Stab federt von selbst (weiche Feder mit langem Federweg, physik.js).
     Beim Abheben gibt das Kind einen Schubs, damit er immer weiterhüpft:
       – senkrecht zum Hang (W.hop[0..2] ohne Pedal / Gas / Bremse), bei steilem Hang voraus mehr
       – in Fahrtrichtung: Gas gibt schub [m/s] pro Hüpfer bis motor.vmax, Bremse nimmt brems weg
         (rückwärts hüpfen, wenn man steht und bremst), ohne Pedal reibt es auf der Stelle aus
     Ohne Puste (Tank leer) bleibt nur ein kleines Hüpfen auf der Stelle. */
  Fahrt.prototype.pogoSchritt = function (h) {
    var W = this.werte.pogo, KC = W.kette, fz = this.fz, C = fz.chassis, st = fz.status, boden = st.radKontakte > 0, w = this.werte;
    if (boden) this.pogoStand = (this.pogoStand || 0) + h; else if (this.pogoWarBoden) this.pogoStand = this.pogoStand || 0;
    if (this.gas > 0.3) this.pogoGasZuletzt = this.zeit;           // ein Tipp gilt noch 0,2 s nach (Version 77): kleine Ungenauigkeit verzeihen
    if (this.gas < 0.3) { this.pogoLuftLos = true; this.pogoGasSeit = 0; } else this.pogoGasSeit = (this.pogoGasSeit || 0) + h;   // wie lange das Gas schon gedrückt ist
    // Schubs: wenn die Feder nach der Landung durchgefedert hat (pogoStand ≥ 0,28 s) oder beim Abheben, höchstens einmal je Hüpfer
    var abgehoben = this.pogoWarBoden && !boden;
    if (this.zustand === "fahrt" && !this.pogoGeschubst && (abgehoben || (boden && this.pogoStand >= 0.28))) {
      this.pogoGeschubst = true;
      var muede = this.tank <= 0, gas = muede ? 0 : this.zeit - this.pogoGasZuletzt < 0.2 ? 1 : this.gas, br = this.bremse;
      // Takt-Kette: Gas nach dem Loslassen wieder drücken = Treffer
      var vorher = this.pogoKette, treffer = gas > 0.3 && (this.pogoLuftLos || this.pogoGasSeit < 0.4);   // frisch gedrückt (bei kurzen Prellern reicht das) oder zwischendurch losgelassen
      if (muede || br > 0.3) this.pogoKette = 0;
      else if (treffer) this.pogoKette = Math.min(KC.max, vorher + 1);
      else this.pogoKette = Math.max(0, vorher - 1);
      this.pogoLuftLos = false;
      var kette = this.pogoKette, vmaxK = w.motor.vmax * (1 + KC.tempo * kette);
      var v = W.hop[gas > 0.3 ? 1 : br > 0.3 ? 2 : 0] * (1 + KC.hoehe * kette), sl = this.gelaende.steigungBei(C.x + 1.5);
      v += W.hangZuschlag * Math.max(0, Math.min(1, sl / 0.5)) * (muede ? 0 : 1);
      var ts = Math.atan(this.gelaende.steigungBei(C.x)), tx = Math.cos(ts), ty = Math.sin(ts);
      var ux = -ty, uy = tx, vu = C.vx * ux + C.vy * uy;           // senkrecht zum Hang (die Neigung des Stabs ist nur fürs Auge)
      var dv = Math.max(0, v - vu);
      var vt = C.vx * tx + C.vy * ty, dt2 = 0;
      var bergauf = Math.max(0, Math.min(KC.bergMax * (1 + KC.hang * kette), 2 * v * Math.tan(ts) + 0.3 * this.welt.schwerkraft * Math.sin(ts)));   // gleicht aus, was der Hang im Flug und beim Einfedern wieder abzieht
      if (gas > 0.3) dt2 = Math.max(0, Math.min(W.schub * (1 + KC.schub * kette) + bergauf, vmaxK - vt));
      else if (br > 0.3) {
        if (vt > 0.8) dt2 = -Math.min(W.brems, vt);
        else dt2 = -Math.max(0, Math.min(W.schub * 0.6, w.motor.vmax * 0.4 + vt));          // stehen: rückwärts hüpfen
      } else dt2 = -Math.max(-W.reibung, Math.min(W.reibung, vt));   // ausrollen
      if (vt > vmaxK * 1.15) dt2 = Math.min(dt2, vmaxK * 1.15 - vt);            // bergab: mit den Beinen abfedern
      var dvx = ux * dv + tx * dt2, dvy = uy * dv + ty * dt2;
      C.vx += dvx; C.vy += dvy;
      fz.raeder.forEach(function (R) { R.k.vx += dvx; R.k.vy += dvy; });
      this.melde("hop", { x: C.x, y: C.y, staerke: Math.min(1, v / 6), kette: kette });
      if (treffer && !muede && br <= 0.3) this.melde("takt", { x: C.x, y: C.y, kette: kette, neu: kette > vorher });
      else if (vorher >= 2 && kette < vorher) this.melde("taktWeg", { x: C.x, y: C.y, kette: kette });
    }
    if (!boden) { if (this.pogoLuft === undefined) this.pogoLuft = 0; this.pogoLuft += h; if (this.pogoLuft > 0.12) { this.pogoStand = 0; this.pogoGeschubst = false; } }
    else this.pogoLuft = 0;
    this.pogoWarBoden = boden;
    fz.pogoKette = this.pogoKette;                               // für die Grafik
  };

  /* Lauf-Mech (Version 61): drei Dinge, die nur der Mech kann.
     1) Bremse (ohne Gas, bei Tempo): Die Füße werden in den Boden gerammt, der Mech rutscht mit lauf.rutsch m/s²
        aus (Staub, Schleifgeräusch); die Füße stehen dabei vorn, der Körper lehnt sich zurück (fz.mech.rutsch 0…1).
     2) Anfahren: unter lauf.anlaufTempo greifen die Füße nur zu lauf.anlaufGrip (setzeAntrieb), dazu Staub.
     3) Gas + Bremse zusammen am Boden: kurz in die Knie (lauf.sprungLadung s), dann Sprung nach oben und vorn
        (sprungV, sprungVor), kostet etwas Akku; danach lauf.sprungPause s Pause. fz.mech.sprungBereit (0…1) und
        .ladung (0…1) für die Anzeige. Ereignisse „rutsch“, „anfahren“, „sprung“, „mechLandung“. */
  Fahrt.prototype.mechRutschSprung = function (h) {
    var L = this.werte.lauf, fz = this.fz, C = fz.chassis, st = fz.status, boden = st.radKontakte > 0, fahrt = this.zustand === "fahrt";
    var M = fz.mech || (fz.mech = { fuesse: [{ x: C.x, y: 0, luft: 0 }, { x: C.x, y: 0, luft: 0 }], zaehler: Math.floor(2 * C.x / L.schritt) });
    var v = st.vorwaerts, ts = Math.atan(this.gelaende.steigungBei(C.x)), tx = Math.cos(ts), ty = Math.sin(ts);
    var schieben = function (dvx, dvy) { C.vx += dvx; C.vy += dvy; fz.raeder.forEach(function (R) { R.k.vx += dvx; R.k.vy += dvy; }); };
    // Version 65: Die Pause bis zum nächsten Sprung läuft erst nach der Landung (vorher ab dem Absprung;
    // sie war damit schon in der Luft vorbei, und mit Gas + Bremse hüpfte der Mech pausenlos durchs Level)
    if (!this.mechImSprung) this.mechSprungWarte = Math.max(0, (this.mechSprungWarte || 0) - h);
    this.mechSprungZeit = Math.max(0, (this.mechSprungZeit || 0) - h);
    // 3) Sprung
    var beide = fahrt && this.gas > 0.5 && this.bremse > 0.5 && this.tank > 0;
    if (beide && boden && this.mechSprungWarte <= 0) {
      this.mechLadung = (this.mechLadung || 0) + h;
      if (this.mechLadung >= L.sprungLadung) {
        this.mechLadung = 0; this.mechSprungWarte = L.sprungPause; this.mechSprungZeit = 0.5; this.mechImSprung = true;
        C.w = 0; schieben(L.sprungVor, L.sprungV);
        this.tank = Math.max(0, this.tank - L.sprungKosten);
        this.melde("sprung", { x: C.x, y: C.y - 1.2 });
      }
    } else this.mechLadung = Math.max(0, (this.mechLadung || 0) - 2 * h);
    if (this.mechImSprung && !boden) C.w += (-6 * normWinkel(C.a) - 3 * C.w) * h;      // im Sprung hält der Mech sich von selbst aufrecht
    if (this.mechImSprung && !boden && C.vy < -3.5 && C.y - this.gelaende.hoeheBei(C.x) < 3.4) {   // Landung: die Beine federn den Fall ab
      var dvL = Math.min(-3.5 - C.vy, 45 * h); schieben(0, dvL);
    }
    if (this.mechImSprung && boden && this.mechSprungZeit <= 0) {
      this.mechImSprung = false;
      this.melde("mechLandung", { x: C.x, y: C.y - 1.2, tempo: Math.abs(C.vy) });
    }
    // 1) Rutschen beim Bremsen
    var vt = C.vx * tx + C.vy * ty, rutscht = fahrt && boden && this.gas < 0.05 && this.bremse > 0.05 && Math.abs(vt) > 0.5 && this.mechSprungZeit <= 0;
    if (rutscht) {
      var dv = Math.min(Math.abs(vt), L.rutsch * h) * (vt > 0 ? 1 : -1);        // volle Verzögerung sofort
      schieben(-tx * dv, -ty * dv);
      this.mechStaub = (this.mechStaub || 0) - h;
      if (this.mechStaub <= 0) { this.mechStaub = 0.07; this.melde("rutsch", { x: C.x + 1.2, y: C.y - 1.35, tempo: v, neu: !this.mechRutschte }); }
      this.mechRutschte = true;
    } else if (Math.abs(vt) < 0.5 || !this.bremse) this.mechRutschte = false;
    M.rutsch = Math.max(0, Math.min(1, (M.rutsch || 0) + (rutscht ? 9 : -2.5) * h));
    // 2) Durchrutschen beim Anfahren: Staub hinter den Füßen
    if (fahrt && boden && this.gas > 0.5 && this.tank > 0 && v < L.anlaufTempo) {
      this.mechAnStaub = (this.mechAnStaub || 0) - h;
      if (this.mechAnStaub <= 0) { this.mechAnStaub = 0.1; this.melde("anfahren", { x: C.x - 1.0, y: C.y - 1.35, tempo: v }); }
    }
    M.sprungBereit = this.mechSprungWarte > 0 ? 1 - this.mechSprungWarte / L.sprungPause : 1;
    M.ladung = Math.min(1, (this.mechLadung || 0) / L.sprungLadung);
    M.sprung = this.mechImSprung ? 1 : 0;
  };

  /* Lauf-Mech: Die Beine halten Bodenkontakt. Der Roboter darf Kuppen und Brocken nicht wie ein Auto als Schanze
     benutzen: Am Boden wird die Aufwärtsgeschwindigkeit auf das begrenzt, was der Hang verlangt (+ lauf.hopMax),
     und in den ersten 0,45 s nach dem Verlust des Kontakts drücken die Beine ihn mit zusätzlicher Beschleunigung
     (lauf.zug m/s²) nach unten – echte Sprünge (große Schanzen, hohes Tempo) bleiben möglich. */
  /* Vor und im Looping geht der Mech in die Knie (lauf.loopBeine, Version 77): Mit langen Beinen kippt er in der Röhre um. */
  Fahrt.prototype.mechBeine = function (h) {
    var Ls = this.gelaende.loopings, x = this.fz.chassis.x, tief = !!this.imLooping;
    if (!Ls.length) return;
    for (var i = 0; i < Ls.length && !tief; i++) tief = !Ls[i].fertig && x > Ls[i].xc - 9 && x < Ls[i].xc + 1.5;
    var mal = tief ? this.werte.lauf.loopBeine : 1;
    this.fz.raeder.forEach(function (R) {
      if (R.L0lang === undefined) R.L0lang = R.L0;
      R.L0 += Math.max(-2.5 * h, Math.min(2.5 * h, R.L0lang * mal - R.L0));
    });
  };
  Fahrt.prototype.mechHaftung = function (h) {
    var L = this.werte.lauf, fz = this.fz, C = fz.chassis, boden = fz.status.radKontakte > 0;
    if (this.zustand !== "fahrt") return;
    var Lo = this.imLooping && this.gelaende.aktiverLoop;
    if (Lo) {                                                            // Looping (Version 77): Magnetfüße drücken an die Röhre, mit Gas läuft er mindestens loopTempo
      this.mechLuft = 0;
      var px = Math.sin(Lo.phi), py = -Math.cos(Lo.phi), vt = -C.vx * py + C.vy * px;
      var ax = px * L.loopMagnet, ay = py * L.loopMagnet;
      if (this.gas > 0.3 && this.tank > 0 && boden && Lo.summe > 0.1 && vt < L.loopTempo) { ax += -py * 18; ay += px * 18; }
      C.vx += ax * h; C.vy += ay * h; fz.raeder.forEach(function (R) { R.k.vx += ax * h; R.k.vy += ay * h; });
      // Beide Füße an der Röhre: Der Körper dreht mit der Bahn mit (als Ganzes, sonst drückt er einen Fuß weg)
      if (Lo.summe > 0.1) {
        var rx = C.x - Lo.xc, ry = C.y - Lo.yc, om = vt / Math.max(1, Math.sqrt(rx * rx + ry * ry)) - 8 * Math.max(-0.5, Math.min(0.5, normWinkel(C.a - Lo.phi)));
        var dw = (om - C.w) * Math.min(1, 25 * h);
        C.w += dw;
        fz.raeder.forEach(function (R) { R.k.vx -= dw * (R.k.y - C.y); R.k.vy += dw * (R.k.x - C.x); });
      }
      return;
    }
    if (this.mechSprungZeit > 0) { this.mechLuft = 1; return; }          // beim Sprung nicht festhalten
    if (boden) {
      this.mechLuft = 0;
      var sl = this.gelaende.steigungBei(C.x), lim = C.vx * sl + L.hopMax + (this.gelaende.brandung.length || this.gelaende.tanz.length ? this.gelaende.flaechenTempo(C.x) : 0);   // Surf-Bucht: die Welle hebt mit
      if (isFinite(lim) && Math.abs(sl) < 0.45 && C.vy > lim) { var d = C.vy - lim; C.vy -= d; fz.raeder.forEach(function (R) { R.k.vy -= d; }); }
    } else {
      this.mechLuft = (this.mechLuft || 0) + h;
      if (this.mechLuft < 0.45) { var dv = L.zug * h; C.vy -= dv; fz.raeder.forEach(function (R) { R.k.vy -= dv; }); }
    }
  };

  /* Lauf-Mech (Version 57): Beine laufen nach dem zurückgelegten Weg. Zwei Füße, um eine halbe Schrittperiode
     versetzt: Standphase (Fuß bleibt am Boden stehen, der Körper schreitet darüber hinweg), Schwungphase
     (Fuß hebt ab, schwingt vor, setzt wieder auf). Fußhöhe = Gelände. Ergebnis: fz.mech = { fuesse:
     [{ x, y, luft }, …] (Weltkoordinaten), schritt } – die Grafik berechnet die Gelenke. Jeder Aufsetzer
     meldet „schritt“ (Stampfen, Staub). */
  Fahrt.prototype.mechSchritt = function () {
    var L = this.werte.lauf, fz = this.fz, C = fz.chassis, gel = this.gelaende, st = fz.status;
    var M = fz.mech || (fz.mech = { fuesse: [{ x: C.x, y: 0, luft: 0 }, { x: C.x, y: 0, luft: 0 }], zaehler: Math.floor(2 * C.x / L.schritt) });
    var boden = st.radKontakte > 0, v = st.vorwaerts, Lo = this.imLooping && gel.aktiverLoop;
    // Sprung: Beine nicht mehr nach dem Weg, sondern fest am Körper – leicht angewinkelt nach vorn gestreckt, zur weichen Landung bereit
    var hoeheUeber = C.y - gel.hoeheBei(C.x), nah = Math.max(0, Math.min(1, (3.4 - hoeheUeber) / 1.4));
    var jetztLuft = M.sprung && !boden;
    M.luftBlend = Math.max(0, Math.min(1, (M.luftBlend || 0) + (jetztLuft ? 5 : -6) * FF.CONFIG.physik.schrittweite));
    var lb = M.luftBlend;
    // Anfahren: die Füße drehen durch (0…1, je langsamer, desto mehr). Die Schrittphase läuft dann schneller als der Weg –
    // die aufgesetzten Füße schrubben also nach hinten über den Boden, während der Körper nur langsam vorankommt.
    var an = this.zustand === "fahrt" && boden && this.gas > 0.3 && this.tank > 0 ? Math.max(0, 1 - v / L.anlaufTempo) : 0;
    M.anlauf = (M.anlauf || 0) + (an - (M.anlauf || 0)) * 0.04;
    var h = FF.CONFIG.physik.schrittweite;
    if (M.q === undefined || Math.abs(C.x - M.xAlt) > 3) M.q = C.x / L.schritt;           // Start / Wiederaufsetzen: Phase neu
    else M.q += (Lo ? (this.gas > 0.3 || v > 0.5 ? Math.max(-0.2, normWinkel(Lo.phi - (M.phiAlt === undefined ? Lo.phi : M.phiAlt))) * Lo.R : 0) : C.x - M.xAlt) / L.schritt + M.anlauf * L.durchdreh * h;
    M.phiAlt = Lo ? Lo.phi : undefined;
    M.xAlt = C.x;
    // Stehen: ohne Gas und Tempo nimmt der Mech beide Füße nebeneinander auf den Boden (kein Fuß in der Luft)
    var steht = this.zustand !== "ende" && boden && this.gas < 0.05 && Math.abs(v) < 0.6 && !(M.rutsch > 0.05) && !lb;
    M.steh = Math.max(0, Math.min(1, (M.steh || 0) + (steht ? 4 : -6) * h));
    if (M.steh >= 1) {                                                          // im Stand die Phase auf „beide Füße am Boden“ legen
      M.q = Math.floor(M.q) + L.standPhase; M.zaehler = Math.floor(2 * M.q);
    }
    var q = M.q, sa0 = L.standanteil, halb = sa0 * L.schritt / 2;               // halb: so weit reicht der Fuß vor und zurück
    var ca = Math.cos(C.a), sa = Math.sin(C.a);
    for (var i = 0; i < 2; i++) {
      var u = q + 0.5 * i; u -= Math.floor(u);
      var rel, hub = 0, sw = -1;                                               // sw: Schwungphase 0…1 (sonst −1)
      if (u < sa0) rel = halb * (1 - 2 * u / sa0);                             // Standphase: Fuß bleibt stehen, der Körper schreitet darüber (vorn → hinten)
      else { sw = (u - sa0) / (1 - sa0); rel = -halb + 2 * halb * (0.6 * sw + 0.2 - 0.2 * Math.cos(Math.PI * sw)); hub = L.hub * Math.sin(Math.PI * sw); }   // Schwung: weich beschleunigen und bremsen
      var rs = M.rutsch || 0;
      if (rs > 0) { rel += rs * ((i ? 0.4 : 1.05) - rel); hub *= 1 - rs; }      // Rutschen: beide Füße stehen vorn im Boden
      var stb = M.steh || 0;
      if (stb > 0) { rel += stb * ((i ? -0.38 : 0.38) - rel); hub *= 1 - stb; }   // Stehen: unter den Hüften
      var fx = C.x + rel, fy = gel.hoeheBei(fx) + 0.1 + hub * (boden ? 1 : 0.5);
      var fw = Math.atan(gel.steigungBei(fx)) + (sw >= 0 ? -0.3 * Math.sin(2 * Math.PI * sw) : 0);   // Fußplatte folgt dem Hang, beim Schwung leicht gekippt
      if (Lo) {                                                                // Looping: Die Magnetfüße stehen auf der Röhre
        var th = Lo.phi + 0.6 * rel / Lo.R, rr = Lo.R - 0.1 - hub, sanft = Math.max(0, Math.min(1, Lo.summe / 0.5)) * Math.max(0, Math.min(1, (2 * Math.PI - Lo.summe) / 0.5));
        fx += sanft * (Lo.xc + Math.sin(th) * rr - fx); fy += sanft * (Lo.yc - Math.cos(th) * rr - fy); fw += sanft * normWinkel(th - fw);
      }
      if (lb > 0) {                                                            // Luft-Haltung in Körper-Koordinaten (Hüfte bei y = −0,72)
        var lx = (i ? 0.75 : 1.2) + 0.15 * nah, ly = -2.05 - 0.3 * nah;
        var ex = C.x + ca * lx - sa * ly, ey = C.y + sa * lx + ca * ly;
        fx += lb * (ex - fx); fy += lb * (ey - fy); fw += lb * ((C.a + 0.12) - fw);
      }
      M.fuesse[i].x = fx; M.fuesse[i].y = fy; M.fuesse[i].luft = boden ? 0 : 1; M.fuesse[i].w = fw;
    }
    var n = Math.floor(2 * q);
    if (n !== M.zaehler) {
      M.stampfT = (M.stampfT || 0);
      if (this.zustand === "fahrt" && boden && (Math.abs(C.vx) > 0.3 || M.anlauf > 0.3) && !(M.rutsch > 0.3) && this.zeit - M.stampfT > 0.17) {
        M.stampfT = this.zeit;
        var fu = M.fuesse[(n % 2 + 2) % 2 === 0 ? 0 : 1];
        this.melde("schritt", { x: fu.x, y: fu.y, tempo: Math.abs(C.vx) });
      }
      M.zaehler = n;
    }
  };

  /* Wolkeninseln: Die Wolke unter dem Auto sinkt (gelaende.wolkenSchritt). Wer in eine Lücke
     fällt, den trägt der Ballon auf die nächste Wolke (kostet Benzin wie ein Überschlag). */
  Fahrt.prototype.wolkenPruefen = function (h) {
    var gel = this.gelaende, fz = this.fz, C = fz.chassis, last = null;
    if (this.zustand === "fahrt") {
      for (var i = 0; i < fz.raeder.length && !last; i++) {
        var R = fz.raeder[i];
        if (R.kontakt.aktiv && R.kontakt.pen > -0.05) last = gel.wolkeBei(R.k.x);
      }
      if (!last && (fz.status.huellKontakt || fz.status.kopfKontakt)) last = gel.wolkeBei(C.x);
    }
    var vorher = this.wolkeLast;
    gel.wolkenSchritt(h, last);
    if (last && last !== vorher && last !== gel.wolken[0]) this.melde("wolke", { x: C.x, y: C.y });
    this.wolkeLast = last;
    if (this.zustand !== "fahrt") return;
    var L = gel.wolkenLuecke(C.x);
    if (L && C.y < L.unten) { this.melde("wolkeFall", { x: C.x, y: C.y }); this.starteHilfe(L.ende); }
  };

  /* Höhle: Wer bis an die Decke fliegt, prallt sanft nach unten ab. Geprüft
     werden alle Umrisspunkte und der Kopf (auch bei hochkant stehendem Auto). */
  Fahrt.prototype.deckenStoss = function (glas) {
    var fz = this.fz, C = fz.chassis, gel = this.gelaende, ca = Math.cos(C.a), sa = Math.sin(C.a);
    var tief = -Infinity, px = 0, py = 0;
    var punkte = fz.huelle.concat([{ x: fz.kopf.x, y: fz.kopf.y + fz.kopf.r }]);
    for (var i = 0; i < punkte.length; i++) {
      var p = punkte[i], wx = C.x + ca * p.x - sa * p.y, wy = C.y + sa * p.x + ca * p.y;
      var pen = wy - (glas ? gel.glasDeckeBei(wx) : gel.deckeBei(wx)) + 0.15;
      if (pen > tief) { tief = pen; px = wx; py = wy; }
    }
    if (tief <= 0) return;
    var vyPunkt = C.vy + C.w * (px - C.x);              // Geschwindigkeit des Punktes nach oben
    if (tief > 0.05) {                                   // aus der Decke herausschieben
      var d = Math.min(tief, 0.3);
      C.y -= d; fz.raeder.forEach(function (R) { R.k.y -= d; });
    }
    if (vyPunkt > 0) {
      C.vy -= 1.3 * vyPunkt; C.w *= 0.5;
      fz.raeder.forEach(function (R) { if (R.k.vy > C.vy) R.k.vy = C.vy; });
      if (vyPunkt > 1.5) this.melde("decke", { x: px, y: py, staerke: Math.min(1, vyPunkt / 8) });
    }
  };

  /* Turbinen-Sofa: Die Turbine dreht mit Gas langsam hoch (turbine.anlauf Sekunden bis
     voll), ohne Gas langsam herunter – sie schiebt also noch nach, wenn man loslässt.
     Schub entlang der Sofa-Längsachse, auch in der Luft, bis turbine.vmax. */
  Fahrt.prototype.turbinenSchub = function (h) {
    var T = this.werte.turbine, fz = this.fz, C = fz.chassis, st = fz.status;
    var ziel = this.zustand === "fahrt" && this.tank > 0 ? this.gas : 0;
    var lauf = this.turbinenLauf || 0;
    lauf += (ziel > lauf ? h / T.anlauf : -h / (T.anlauf * 1.8)) ;
    lauf = Math.max(0, Math.min(1, lauf)); if (ziel > lauf - 0.001 && ziel < lauf) lauf = ziel;
    this.turbinenLauf = lauf; fz.turbine = lauf;
    var gRel = Math.min(1, this.welt.schwerkraft / 9.81);
    var schub = T.schub * Math.pow(lauf, 1.6) * (0.4 + 0.6 * gRel);   // erst wenig, dann kräftig; bei wenig Schwerkraft gedrosselt
    if (schub < 0.01 || st.vorwaerts > T.vmax) return;
    var ax = Math.cos(C.a) * schub, ay = Math.sin(C.a) * schub;
    C.vx += ax * h; C.vy += ay * h;
    fz.raeder.forEach(function (R) { R.k.vx += ax * h; R.k.vy += ay * h; });
  };

  /* Fietes Feuerkutsche: Das Feuerrohr zündet sofort (feuer.anlauf) und schiebt entlang der
     Kutsche, auch in der Luft. Volle Kraft bis eck·vmax, darüber lässt sie linear nach, bei vmax
     ist Schluss. fz.feuer (0…1) = wie groß die Flamme gerade ist (Grafik, Rauch): beim Anfahren
     riesig, bei Tempo nur noch ein Flämmchen. */
  Fahrt.prototype.feuerSchub = function (h) {
    var F = this.werte.feuer, fz = this.fz, C = fz.chassis, st = fz.status;
    var ziel = this.zustand === "fahrt" && this.tank > 0 ? this.gas : 0;
    var lauf = this.turbinenLauf || 0;
    lauf += Math.max(-h / F.anlauf, Math.min(h / F.anlauf, ziel - lauf));
    this.turbinenLauf = lauf;
    var v = Math.max(0, st.vorwaerts), vEck = F.eck * F.vmax;
    var kurve = v <= vEck ? 1 : Math.max(0, (F.vmax - v) / (F.vmax - vEck));
    fz.feuer = lauf * (0.2 + 0.8 * kurve);
    var gRel = Math.min(1, this.welt.schwerkraft / 9.81);
    var amBoden = st.radKontakte > 0 || st.huellKontakt;
    var schub = F.schub * lauf * kurve * (0.4 + 0.6 * gRel) * (amBoden ? 1 : F.luft);   // in der Luft schiebt die Flamme kaum
    if (schub < 0.01) return;
    var ax = Math.cos(C.a) * schub, ay = Math.sin(C.a) * schub;
    C.vx += ax * h; C.vy += ay * h;
    fz.raeder.forEach(function (R) { R.k.vx += ax * h; R.k.vy += ay * h; });
  };

  /* Flugzeug: Bodeneffekt-Auftrieb und Propeller. Auftrieb a = g · max · (v/vRef)²,
     voll bis 1 m über der normalen Höhe, bis „hoehe“ linear weg – darüber trägt nichts.
     Ohne Luft (Mond) kein Auftrieb. In der Luft schiebt der Propeller mit Gas. */
  Fahrt.prototype.fliegen = function (h) {
    var A = this.werte.auftrieb, fz = this.fz, C = fz.chassis, gel = this.gelaende, st = fz.status;
    var luft = Math.min(1, this.welt.luftdichte / 1.2);
    if (!luft || this.zustand !== "fahrt") return;
    var frei = C.y - gel.hoeheBei(C.x) - A.boden;
    var nah = frei < 1 ? 1 : Math.max(0, 1 - (frei - 1) / (A.hoehe - 1));
    var v = Math.max(0, st.vorwaerts), g = this.welt.schwerkraft * (gel.schwereBei ? gel.schwereBei(C.x) : 1);
    var a = g * A.max * Math.min(1, (v / A.vRef) * (v / A.vRef)) * nah * luft, ax = 0, ay = a;
    if (st.radKontakte === 0 && this.gas > 0.05 && this.tank > 0 && st.vorwaerts < this.werte.motor.vmax * 1.15) {
      ax += Math.cos(C.a) * this.werte.schub * this.gas; ay += Math.sin(C.a) * this.werte.schub * this.gas;
    }
    C.vx += ax * h; C.vy += ay * h;
    fz.raeder.forEach(function (R) { R.k.vx += ax * h; R.k.vy += ay * h; });
  };

  /* Silvesterwelt: Riesenrakete. Fährt das Auto über die Startrampe, packt die Rakete es und
     zündet. Einmal je Rakete. */
  Fahrt.prototype.pruefeStartrampen = function () {
    var SR = this.gelaende.startrampen, C = this.fz.chassis, st = this.fz.status;
    for (var i = 0; i < SR.length; i++) {
      var sr = SR[i];
      if (sr.benutzt || C.x < sr.x - 0.8 || C.x > sr.x + 2.2 || st.radKontakte === 0 || st.vorwaerts < -0.5) continue;
      sr.benutzt = true; sr.start = this.zeit;
      this.ritt = { sr: sr, t: 0, geplatzt: false };
      this.schirm = false;
      FF.Physik.stoss(this.fz, 0, 3);                       // abheben, sonst schleift sie erst über den Boden
      this.melde("zuendung", { x: sr.x, y: this.gelaende.hoeheBei(sr.x) });
      return;
    }
  };

  /* Ritt auf der Riesenrakete: Die Rakete zieht das Auto mit festem Tempo in die Richtung, in die
     sie zeigt (Längsachse + winkel). Weil Gas und Bremse in der Luft die Nase drehen, lenkt man
     damit. Geregelt wird das Tempo (Anpassung mit „anpassen“ [1/s], die Schwerkraft wird
     ausgeglichen), sonst würde sie mit jedem Fahrzeug anders fliegen. Über maxHoehe steigt sie
     nicht weiter. Nach „dauer“ platzt sie (großes Feuerwerk) und ein Fallschirm öffnet sich: Er
     begrenzt das Sinken, bremst auf höchstens 7 m/s nach vorn und richtet das Auto sanft gerade,
     solange man nichts drückt. Am Boden ist der Schirm wieder weg. */
  Fahrt.prototype.rittSchritt = function (h) {
    var HR = this.welt.himmelsrakete, fz = this.fz, C = fz.chassis, st = fz.status, gel = this.gelaende;
    var g = this.welt.schwerkraft, R = this.ritt;
    if (this.zustand !== "fahrt") { this.ritt = null; this.schirm = false; return; }
    if (R && !R.geplatzt) {
      R.t += h;
      var amBoden = st.radKontakte > 0 || st.huellKontakt || st.kopfKontakt;
      if (R.t >= HR.dauer || (amBoden && R.t > 0.6)) {
        R.geplatzt = true; this.ritt = null;
        this.schirm = !amBoden;
        this.melde("rittEnde", { x: C.x, y: C.y, schirm: this.schirm });
        return;
      }
      var a = C.a + HR.winkel * Math.PI / 180, vx = Math.cos(a) * HR.tempo, vy = Math.sin(a) * HR.tempo;
      var frei = C.y - gel.hoeheBei(C.x);
      if (frei > HR.maxHoehe && vy > 0) vy *= Math.max(0, 1 - (frei - HR.maxHoehe));
      var k = Math.min(1, HR.anpassen * h);
      FF.Physik.stoss(fz, (vx - C.vx) * k, (vy - C.vy) * k + g * h);
      if (this.gas < 0.05 && this.bremse < 0.05) C.w -= C.w * Math.min(1, 2 * h);   // ohne Lenken: ruhig fliegen
      return;
    }
    if (!this.schirm) return;
    if (st.radKontakte > 0 || st.huellKontakt || st.kopfKontakt) { this.schirm = false; return; }
    var dvy = C.vy < -HR.sinken ? Math.min(-HR.sinken - C.vy, 2.2 * g * h) : 0;
    var dvx = C.vx > 7 ? -(C.vx - 7) * Math.min(1, 1.2 * h) : 0;
    if (dvx || dvy) FF.Physik.stoss(fz, dvx, dvy);
    if (this.gas < 0.05 && this.bremse < 0.05) {
      var ziel = Math.atan(gel.steigungBei(C.x + C.vx * 0.5));
      C.w += (-3 * normWinkel(C.a - ziel) - C.w) * Math.min(1, 3 * h);
    }
  };

  /* Katapult: Das Auto liegt in der Schale (Lage fest, Nase leicht hoch). Gas drücken
     (neu drücken – wer schon Gas hält, lässt kurz los) schleudert es los; spätestens
     nach 4 s geht es von selbst, damit niemand hängen bleibt. */
  Fahrt.prototype.katapultSchritt = function (h, eingabe) {
    var K = this.katapult, k = K.k, fz = this.fz, gel = this.gelaende;
    K.zeit += h;
    // Raketen-/Obst-Timer laufen auch im Katapult weiter (sonst bleibt der Raketen-Knopf mitten im Turbo hängen)
    if (this.boostZeit > 0) this.boostZeit = Math.max(0, this.boostZeit - h);
    if (this.miniZeit > 0) this.miniZeit = Math.max(0, this.miniZeit - h);
    fz.duese = this.boostZeit; fz.mini = this.miniZeit;
    var a = 0.18;
    FF.Physik.setzePose(fz, k.x, gel.hoeheBei(k.x) + 1.2 + this.werte.groesse.hoehe * 0.3, a);
    fz.status.tempo = 0; fz.status.vorwaerts = 0; fz.status.drehzahl = 0;
    var neu = eingabe.gas && !K.gasVorher;
    K.gasVorher = eingabe.gas;
    if (!((neu && K.zeit > 0.35) || K.zeit > 4)) return;
    this.katapult = null; k.schuss = this.zeit;
    var vx = k.v * Math.cos(k.winkel), vy = k.v * Math.sin(k.winkel), C = fz.chassis;
    C.vx = vx; C.vy = vy; C.w = 0;
    fz.raeder.forEach(function (R) { R.k.vx = vx; R.k.vy = vy; });
    FF.Physik.anhaengerTempo(fz);
    this.melde("katapult", { x: k.x, y: C.y });
  };

  /* Datenwelt: Kopieren & Einfügen. Fliegt der Schwerpunkt durch den Kopieren-Ring, wird das
     ganze Auto hinter die Firewall versetzt – Tempo, Drehung und Lage bleiben, wie sie sind. */
  Fahrt.prototype.pruefePortale = function () {
    var PO = this.gelaende.portale, fz = this.fz, C = fz.chassis;
    for (var i = 0; i < PO.length; i++) {
      var P = PO[i];
      if (C.x < P.x1 - P.r || C.x > P.x1 + P.r) continue;
      if (P.benutzt || Math.hypot(C.x - P.x1, (C.y - P.y1) * 0.85) > P.r) continue;
      P.benutzt = true; P.zeit = this.zeit;
      var dx = P.x2 - P.x1, dy = P.y2 - P.y1;
      var v = { vx: C.vx, vy: C.vy, w: C.w, rw: fz.raeder.map(function (R) { return R.k.w; }) };
      FF.Physik.setzePose(fz, C.x + dx, C.y + dy, C.a);
      C.vx = v.vx; C.vy = v.vy; C.w = v.w;
      fz.raeder.forEach(function (R, k) { R.k.vx = v.vx; R.k.vy = v.vy; R.k.w = v.rw[k]; });
      if (fz.anhaenger && fz.anhaenger.length) FF.Physik.anhaengerTempo(fz);
      this.weitesterX = Math.max(this.weitesterX, C.x);
      this.melde("portal", { x1: P.x1, y1: P.y1, x2: P.x2, y2: P.y2 });
      return;
    }
  };

  /* Datenwelt: In den Papierkorb unter einer Ladebalken-Brücke gefallen? Kurz darauf setzt
     der Ballon das Auto vor die Brücke zurück („Wiederherstellen“) – dort kann man warten. */
  Fahrt.prototype.pruefePapierkorb = function (h) {
    var DY = this.gelaende.dyn, C = this.fz.chassis;
    for (var i = 0; i < DY.length; i++) {
      var D = DY[i];
      if (D.typ !== "laden" || D.i0 < 0 || C.x < D.a || C.x > D.b) continue;
      if (C.y > D.yA - 1.2) { this.papierZeit = 0; return; }
      this.papierZeit = (this.papierZeit || 0) + h;
      if (this.papierZeit > 0.7) {
        this.papierZeit = 0;
        this.melde("papierkorb", { x: C.x, y: C.y });
        this.starteHilfe(undefined, D.a - 7);
      }
      return;
    }
  };

  /* Scheune: Meldung beim Hineinfahren und beim Hinausfahren (dann fliegt Stroh, spiel.js) */
  Fahrt.prototype.pruefeScheunen = function () {
    var S = this.gelaende.scheunen, C = this.fz.chassis;
    if (this.zustand !== "fahrt" && this.zustand !== "ziel") return;
    for (var i = 0; i < S.length; i++) {
      var sc = S[i];
      if (C.x < sc.x0 - 2 || C.x > sc.x1 + 8) continue;
      if (!sc.drin && C.x > sc.x0 && C.x < sc.x1) { sc.drin = true; this.melde("scheune", { x: sc.x0, y: this.gelaende.hoeheBei(sc.x0) }); }
      if (sc.drin && !sc.durch && C.x > sc.x1 + 0.2) {
        sc.durch = true;
        this.melde("stroh", { x: sc.x1, y: this.gelaende.hoeheBei(sc.x1), tempo: Math.abs(C.vx) });
      }
    }
  };

  /* Röhre: Wer am Boden (oder knapp darüber) in die Öffnung fährt, wird von der Röhre
     übernommen. Fliegt man hoch über die Öffnung, fährt man unten weiter. */
  Fahrt.prototype.pruefeRoehren = function () {
    var RS = this.gelaende.roehren, fz = this.fz, C = fz.chassis, st = fz.status, gel = this.gelaende;
    for (var i = 0; i < RS.length; i++) {
      var R = RS[i];
      // Chemiewelt (Kolben): bis zwangBis wird man immer eingefangen, auch von hoch oben – drüberspringen geht nicht
      // Auslass im Kolben: sobald die Nase an der Öffnung ist (sonst stieße sie an die Stufe davor)
      var vor = 0.3;
      if (R.rolle === "raus") { vor = 0.8; for (var hp = 0; hp < fz.huelle.length; hp++) vor = Math.max(vor, fz.huelle[hp].x * Math.cos(C.a) + 0.8); }
      if (C.x < R.x - vor || C.x > (R.zwangBis || R.x + 3)) continue;
      if (st.vorwaerts < 0.5 || (!R.zwangBis && C.y - gel.hoeheBei(R.x) > 3.6)) continue;
      // Lauf-Mech (Version 65): Seit Version 61 sind die Beine 1,4 m lang (vorher 0,95 m), ausgestreckt war er damit
      // 3,75 m hoch und ragte aus der Röhre (Ø 3,7 m). In der Röhre geht er in die Knie
      // (Beine auf die kürzeste Federlänge, 2,95 m hoch); draußen federn sie wieder aus.
      var beine = this.werte.lauf ? fz.raeder.map(function (Rd) { return Rd.L0; }) : null;
      if (beine) fz.raeder.forEach(function (Rd) { Rd.L0 = Rd.Lmin; });
      var hc = 0;                                   // Abstand Schwerpunkt ↔ Unterkante der Räder (Räder ausgefedert)
      fz.raeder.forEach(function (Rd) { hc = Math.max(hc, Rd.r + Rd.L0 - Rd.cy); });
      this.roehre = { R: R, s: Math.max(0, Math.min(R.zwangBis ? 0.6 : Infinity, C.x - R.x)), v: Math.max(R.duenn ? 6 : 8, st.vorwaerts), hc: hc, t: 0, loopI: 0,
                      dx: 0, dy: 0, da: 0, z: 0, aVorher: null, beine: beine };
      var P0 = gel.roehrenPunkt(R, this.roehre.s), K = this.roehre;
      K.dx = C.x - (P0.x - Math.sin(P0.a) * hc); K.dy = C.y - (P0.y + Math.cos(P0.a) * hc); K.da = normWinkel(C.a - P0.a);
      while (K.loopI < R.pfad.loops.length && R.pfad.loops[K.loopI] <= K.s) K.loopI++;
      this.luftZeit = 0; this.luftDrehung = 0; this.flug = null;
      this.melde("roehre", { x: R.x, y: R.y0 !== null ? R.y0 : gel.hoeheBei(R.x), schlauch: !!R.schlauch, rolle: R.rolle || "" });
      return;
    }
  };

  /* In der Röhre: Das Auto gleitet die Fahrlinie entlang (nicht ganz echte Physik).
     Bergauf wird es nur etwas langsamer, ein Gebläse hält es auf ≈ 13 m/s (mit Gas
     16 m/s), nie unter 7 m/s – niemand bleibt stecken. Kein Benzinverbrauch. */
  Fahrt.prototype.roehrenSchritt = function (h, eingabe) {
    var K = this.roehre, R = K.R, fz = this.fz, C = fz.chassis, st = fz.status, gel = this.gelaende;
    K.t += h;
    var P = gel.roehrenPunkt(R, K.s);
    var vZiel = (eingabe.gas ? 16 : 13) + (this.boostZeit > 0 ? 5 : 0) + (this.miniZeit > 0 ? 3 : 0);
    if (R.duenn) vZiel *= 0.65;                     // dünnes Glasrohr (Chemiewelt): gemächlicher, man soll das Hineinflutschen sehen
    K.v += (-this.welt.schwerkraft * Math.sin(P.a) * 0.45 + (vZiel - K.v) * 0.9) * h;
    K.v = Math.max(R.duenn ? 5 : 7, Math.min(24, K.v));
    if (this.boostZeit > 0) this.boostZeit = Math.max(0, this.boostZeit - h);
    if (this.miniZeit > 0) this.miniZeit = Math.max(0, this.miniZeit - h);
    if (this.federSperre > 0) this.federSperre = Math.max(0, this.federSperre - h);
    fz.duese = this.boostZeit; fz.mini = this.miniZeit; fz.feder = 0;
    K.s += K.v * h;
    while (K.loopI < R.pfad.loops.length && R.pfad.loops[K.loopI] <= K.s) {
      K.loopI++;
      var b = FF.CONFIG.regeln.roehrenLoopBonus;
      this.bonus += b; this.loopings = (this.loopings || 0) + 1;
      this.federLaden(1);
      this.melde("roehrenLoop", { bonus: b, x: C.x, y: C.y });
    }
    var fertig = K.s >= R.L;
    if (fertig) { K.s = R.L; if (R.bremsAus) K.v = Math.min(K.v, R.bremsAus); }   // in die Flüssigkeit: nicht quer hindurchschießen
    P = gel.roehrenPunkt(R, K.s);
    var Pv = gel.roehrenPunkt(R, Math.max(0, K.s - 0.5));
    var kr = (P.a - Pv.a) / Math.max(0.01, Math.min(0.5, K.s));     // Krümmung [rad/m]
    var blend = Math.max(0, 1 - K.t / 0.3); blend = blend * blend;  // erst sanft in die Fahrlinie gleiten
    // Mech: Beine im selben Takt einziehen, in dem der Körper auf die Fahrlinie sinkt (Füße bleiben unten)
    if (K.beine) fz.raeder.forEach(function (Rd, i) { Rd.L0 = Rd.Lmin + (K.beine[i] - Rd.Lmin) * blend; });
    var a = P.a + K.da * blend;
    var x = P.x - Math.sin(P.a) * K.hc + K.dx * blend, y = P.y + Math.cos(P.a) * K.hc + K.dy * blend;
    if (fertig) a = normWinkel(P.a);
    FF.Physik.setzePose(fz, x, y, a);
    var ca = Math.cos(P.a), sa = Math.sin(P.a);
    C.vx = K.v * ca; C.vy = K.v * sa; C.w = fertig ? 0 : kr * K.v;
    var nA = 0, dz = 0;
    fz.raeder.forEach(function (Rd) {
      Rd.k.vx = C.vx; Rd.k.vy = C.vy;
      Rd.k.w = C.w - K.v / Rd.r; Rd.k.a += Rd.k.w * h;
      if (Rd.antrieb) { dz += (K.v / Rd.r) / Rd.wMax; nA++; }
    });
    FF.Physik.anhaengerTempo(fz);
    K.z = P.z;
    st.radKontakte = fz.raeder.length; st.luftZeit = 0; st.tempo = K.v; st.vorwaerts = K.v; st.leistung = 0;
    st.drehzahl = nA ? dz / nA : 0; st.huellKontakt = st.dachKontakt = st.kopfKontakt = false;
    if (C.x > this.strecke) this.strecke = C.x;
    if (!fertig) return;
    if (K.beine) fz.raeder.forEach(function (Rd, i) { Rd.L0 = K.beine[i]; });   // Mech: Beine federn wieder aus
    this.roehre = null;
    this.luftZeit = 0; this.luftDrehung = 0; this.flug = null;
    this.weitesterX = Math.max(this.weitesterX, C.x); this.festZeit = 0;
    this.melde("roehreAus", { x: C.x, y: C.y });
  };

  /* Chemiewelt: Eintauchen in einen Behälter (Ereignis "eintauchen": Platsch, Tipp) und
     wieder Auftauchen. Im Glasrohr ist man nicht mehr in der Flüssigkeit. */
  Fahrt.prototype.beckenPruefen = function () {
    var gel = this.gelaende, C = this.fz.chassis;
    var bk = this.roehre ? null : gel.beckenBei(C.x, C.y);
    if (bk && gel.beckenU < 0.5) bk = this.imBecken === bk ? bk : null;   // Hysterese am Spiegel
    if (bk && bk !== this.imBecken && this.zustand === "fahrt")
      this.melde("eintauchen", { x: C.x, y: bk.ys, staerke: Math.min(1, Math.abs(C.vy) / 7 + Math.abs(C.vx) / 16), bk: bk });
    else if (!bk && this.imBecken && this.zustand === "fahrt" && !this.roehre)
      this.melde("auftauchen", { x: C.x, y: this.imBecken.ys, bk: this.imBecken });
    this.imBecken = bk;
  };

  function v_quadrat(v) { return v * v; }

  /* Surf-Bucht (Version 71): Wellen weiterlaufen lassen, Wasserwiderstand und das Wellenreiten.
     Eine einzige Regel (Version 72): GAS LOSLASSEN, dann nimmt die nächste Welle das Auto mit und hält es an der
     guten Stelle vorne an der Welle (Feder-Dämpfer auf Ort und Tempo der Welle, egal wie schnell man vorher war).
     Bis sie da ist, gleitet das Auto aus. Mit Gas fährt man der Welle davon. Wer länger als eine Sekunde
     darauf bleibt, bekommt jede weitere Sekunde Münzen (surf-Ereignis), 0,6 s Kulanz bei Hüpfern. */
  Fahrt.prototype.surfSchritt = function (h) {
    var gel = this.gelaende, B = this.welt.brandung, fz = this.fz, C = fz.chassis, st = fz.status;
    gel.brandungSchritt(this.zeit, C.x);
    var m = gel.meerBei(C.x), drauf = m > 0.4 && st.radKontakte > 0 && this.zustand === "fahrt";
    if (m > 0 && !this.imMeer && this.zustand === "fahrt" && st.radKontakte > 0) this.melde("meer", { x: C.x, y: C.y });
    this.imMeer = m > 0;
    if (st.radKontakte > 0 && m > 0 && !this.werte.schweben) {              // Wasser bremst mit v²
      var vr = C.vx - B.stroemung, dv = -Math.min(Math.abs(vr) * 0.5, B.bremse * m * vr * vr * h) * (vr > 0 ? 1 : -1);
      if (vr < 0) dv -= vr * 0.8 * m * h;                                   // Strömung zum Ziel: Wer langsam ist oder keinen Tank mehr hat, treibt weiter
      FF.Physik.stoss(fz, dv, 0);
    }
    if (m > 0 && (st.radKontakte > 0 || st.huellKontakt || st.kopfKontakt)) {   // das Brett richtet das Auto auf dem Wasser auf (nicht in der Luft: Saltos bleiben möglich)
      var schief = normWinkel(C.a - Math.atan(gel.steigungBei(C.x)));
      C.w += Math.max(-B.aufrichten, Math.min(B.aufrichten, -schief * 14 - C.w * 3)) * m * h;
    }
    // Wo sitzt das Auto auf der Welle? hinter = so weit [m] ist die gute Stelle vorne an der Welle noch hinter ihm
    this.gasWeg = this.gas > 0.1 || this.bremse > 0.1 ? 0 : this.gasWeg + h;
    var ph = (C.x - B.tempo * this.zeit) / B.laenge - B.platz, hinter = (ph - Math.floor(ph)) * B.laenge;
    this.welleNah = 1 - hinter / B.laenge;                                   // 0 … 1, für die Anzeige
    var vorn = gel.steigungBei(C.x) < -0.04, steht = Math.cos(C.a) > 0.5;
    if (drauf && steht && this.gasWeg > 0.1) {
      if (hinter > B.laenge * 0.5 && hinter > B.laenge - B.laenge * (B.platz - 0.5)) hinter -= B.laenge;   // knapp unter dem Kamm: nach vorn schieben
      var a = vorn && Math.abs(hinter) < 9 ? Math.max(-B.fangMax, Math.min(B.fangMax, (B.tempo - C.vx) * 2.5 - hinter * 1.5))
                                           : C.vx > B.stroemung ? (B.stroemung - C.vx) * B.warten : 0;      // zwischen den Wellen: ausgleiten, dann holt die nächste schneller auf
      FF.Physik.stoss(fz, a * m * h, 0);
    }
    var surft = drauf && Math.abs(C.vx - B.tempo) < B.toleranz && vorn && steht;
    if (surft && this.gasWeg === 0) {
      FF.Physik.stoss(fz, (B.tempo - C.vx) * B.halt * h, 0);               // mit Gas hält die Welle nur schwach: Man fährt ihr davon
    }
    if (surft) {
      this.surfLos = 0;
      this.surfZeit += h;
    } else if (this.surfZeit > 0 && (this.surfLos += h) > 0.6) {
      if (this.surfZeit >= 1) this.melde("surfEnde", { dauer: this.surfZeit });
      this.surfZeit = 0; this.surfSek = 0;
    }
    this.surft = surft;
    this.surfBeste = Math.max(this.surfBeste, this.surfZeit);
    if (Math.floor(this.surfZeit) > this.surfSek) {
      this.surfSek++;
      var b = Math.min(B.bonusMax, B.bonus * this.surfSek);
      this.bonus += b;
      this.melde("surf", { sek: this.surfSek, bonus: b, x: C.x, y: C.y });
    }
  };

  /* Musikwelt, Equalizer-Straße: Boden im Takt bewegen */
  Fahrt.prototype.tanzPruefen = function () {
    var gel = this.gelaende, x = this.fz.chassis.x, drin = false;
    gel.tanzSchritt(this.zeit, x);
    for (var i = 0; i < gel.tanz.length; i++) if (x > gel.tanz[i].x0 && x < gel.tanz[i].x1) {
      drin = true;
      if (!gel.tanz[i].drin && this.zustand === "fahrt") { gel.tanz[i].drin = true; this.melde("equalizer", { x: x, y: this.fz.chassis.y }); }
    }
    this.imTanz = drin;
  };

  /* Musikwelt, Klavierstraße: Jede Taste, über die das Auto fährt (höchstens hoeheMax über der Straße), spielt
     ihre Note. Ein Scheinwerfer fährt im Tempo des Liedes voraus: Er übernimmt am Anfang das Tempo des Autos und
     geht weich auf das Liedtempo. Noten im Licht zählen mehr und klingen voller. Wer das Licht verliert, bekommt es
     wieder: Es läuft höchstens warten m weg. Wirkt nur auf Münzen und Klang, nie auf die Physik. */
  Fahrt.prototype.klavierSchritt = function (h) {
    var KW = this.welt.klavier, C = this.fz.chassis, L = this.gelaende.klaviere, S = null;
    for (var i = 0; i < L.length; i++) if (C.x > L[i].x0 && C.x < L[i].x1 + 1.5) { S = L[i]; break; }
    if (this.klavier && this.klavier !== S) { this.klavier = null; this.licht = null; this.imLicht = false; }
    if (!S || S.fertig || this.zustand !== "fahrt") return;
    var vLied = Math.max(KW.tempo[0], Math.min(KW.tempo[1], KW.anteil * this.werte.motor.vmax));
    if (!this.klavier) {
      this.klavier = S; this.licht = { x: C.x, v: Math.max(vLied * 0.8, C.vx) };
      if (!S.begonnen) { S.begonnen = true; this.melde("klavier", { x: C.x, y: C.y, lied: S.lied, teil: S.teil }); }
    }
    var li = this.licht, vor = li.x - C.x;
    var soll = vor > KW.warten ? Math.min(vLied, Math.max(0, C.vx)) : vor < -KW.warten ? Math.max(vLied, C.vx) : vLied;
    li.v += (soll - li.v) * Math.min(1, h / KW.traege);
    if (Math.abs(vor) > KW.warten + 2) li.x = C.x + (vor > 0 ? 1 : -1) * (KW.warten + 2);
    li.x = Math.min(S.x1, li.x + li.v * h);
    this.lichtVor = li.x - C.x;                                           // für die Anzeige: + = Licht ist voraus
    this.imLicht = Math.abs(this.lichtVor) < KW.radius;
    while (S.i < S.tasten.length && C.x >= S.tasten[S.i].x0) {
      var T = S.tasten[S.i++];
      if (C.y - this.gelaende.hoeheBei(C.x) > KW.hoeheMax) continue;       // drübergeflogen: Note fehlt
      T.an = this.zeit; T.licht = this.imLicht;
      if (this.imLicht) S.treffer++;
      var b = this.imLicht ? KW.imLicht : KW.muenzen;
      this.bonus += b;
      this.melde("taste", { x: T.x0, y: C.y, note: T.note, laenge: (T.x1 - T.x0) / KW.meter, licht: this.imLicht, bonus: b });
    }
    if (S.i >= S.tasten.length && C.x >= S.x1) {
      S.fertig = true;
      var q = S.treffer / S.tasten.length, sterne = q >= 0.75 ? 2 : q >= 0.4 ? 1 : 0, bon = KW.schluss[sterne];
      this.bonus += bon;
      this.melde("klavierEnde", { x: C.x, y: C.y, quote: q, stufe: sterne, bonus: bon });
      this.klavier = null; this.licht = null; this.imLicht = false;
    }
  };

  /* Pharaonenland, Verfolgungsjagd: Hinter dem ersten Tor fällt eine riesige Steinkugel auf die Strecke und rollt
     dem Auto nach. Ihr Grundtempo hängt vom Fahrzeug ab (fair für alle), ein Gummiband hält sie in der Nähe: weit weg
     rollt sie schneller, direkt hinter dem Auto langsamer. Je 10 m Vorsprung wächst der Schatz; am zweiten Tor
     zerschellt sie und man bekommt ihn ganz. Holt sie das Auto ein, zerfällt sie zu Sand: Der halbe Schatz ist weg,
     sonst passiert nichts. Die Kugel ist rein kinematisch (kein Kontakt in der Physik). */
  Fahrt.prototype.jagdSchritt = function (h) {
    var JW = this.welt.jagd, gel = this.gelaende, C = this.fz.chassis, L = gel.jagden, J = this.jagd, i;
    if (!J) {
      if (this.zustand !== "fahrt") return;
      for (i = 0; i < L.length; i++) if (!L[i].benutzt && C.x > L[i].x0 && C.x < L[i].x0 + 20) {
        L[i].benutzt = true;
        var xk = C.x - JW.abstand - (this.zugHinten || 0);
        this.jagd = { ort: L[i], x: xk, r: JW.radius, y: gel.hoeheBei(xk) + JW.radius + 9, vy: 0, v: Math.max(0, C.vx) * 0.8, w: 0, t: 0, schatz: 0, meter: 0, naehe: 0, frei: false };
        this.melde("jagd", { x: C.x, y: C.y });
        break;
      }
      return;
    }
    J.t += h;
    // Kugel: erst fallen, dann rollen
    var boden = gel.hoeheBei(J.x) + J.r;
    if (!J.gelandet) {
      J.vy -= 1.6 * 9.81 * h; J.y += J.vy * h; J.x += J.v * h;             // fällt schräg mit, sonst landet sie bei schnellen Autos außerhalb des Bildes
      if (J.y <= boden) { J.y = boden; J.gelandet = true; this.melde("kugelLandet", { x: J.x, y: J.y - J.r }); }
      else return;
    }
    var heck = 1.2 + (this.zugHinten || 0), lueckeK = C.x - heck - (J.x + J.r);
    var vFair = Math.min(JW.tempoMax, Math.max(JW.tempoMin, JW.anteil * this.werte.motor.vmax)) * JW.stufe[this.stufe] * (this.werte.aufzieh ? JW.aufzieh : 1);
    var fern = (J.t % JW.schub.takt) > JW.schub.takt - JW.schub.dauer ? JW.schub.nah : JW.fern;
    var soll = J.frei ? Math.max(J.v, vFair)
             : lueckeK > fern ? Math.max(vFair, C.vx + (lueckeK - fern) * 1.2)          // abgehängt: bleibt im Bild
             : lueckeK < JW.nah ? vFair * JW.gnade : vFair;                                    // direkt dahinter: es bleibt eine Chance
    J.v += (soll - J.v) * Math.min(1, h * (soll > J.v ? 3 : 1.8));
    J.x += J.v * h; J.w -= J.v * h / J.r;
    J.y = gel.hoeheBei(J.x) + J.r;
    J.naehe = Math.max(0, Math.min(1, 1 - lueckeK / (JW.fern * 1.6)));
    if (J.frei) {
      if (J.x + J.r > J.ort.x1) { this.melde("kugelBruch", { x: J.x, y: J.y, r: J.r }); this.jagd = null; }
      return;
    }
    if (C.x > J.ort.x0 + (J.meter + 1) * 10) {
      J.meter++; J.schatz += JW.schatz;
      this.melde("schatz", { x: C.x, y: C.y, schatz: J.schatz });
    }
    if (C.x >= J.ort.x1) {
      J.frei = true; this.entkommen++;
      J.schatz += JW.entkommen; this.bonus += J.schatz;
      this.melde("entkommen", { x: C.x, y: C.y, bonus: J.schatz });
      return;
    }
    if (this.zustand !== "fahrt" || lueckeK <= 0) {
      this.erwischt++;
      var rest = Math.floor(J.schatz / 2);
      this.bonus += rest;
      this.melde("erwischt", { x: J.x, y: J.y, r: J.r, bonus: rest });
      if (this.zustand === "fahrt") FF.Physik.stoss(this.fz, JW.schubs, 1.2);
      this.jagd = null;
    }
  };

  /* Pfützen: Räder, die ins Wasser tauchen, spritzen (Ereignis "platsch") und
     bremsen das Auto: a = bremse · v² · Eintauchtiefe (Mittel über alle Räder).
     Die Bremse wirkt auf Karosserie und Räder gleich (wie die Schwerkraft). */
  Fahrt.prototype.wasser = function (h) {
    var gel = this.gelaende, W = this.welt.wasser, fz = this.fz, C = fz.chassis, self = this, tief = 0;
    fz.raeder.forEach(function (R) {
      var d = gel.wasserBei(R.k.x) - (R.k.y - R.r), drin = d > 0.03;
      if (drin) tief += Math.min(1, d / (1.4 * R.r));
      if (drin && !R.imWasser && Math.abs(R.k.vx) > 2.5 && self.zeit - self.letztesPlatsch > 0.3 && self.zustand === "fahrt") {
        self.letztesPlatsch = self.zeit;
        self.melde("platsch", { x: R.k.x, y: gel.wasserBei(R.k.x), staerke: Math.min(1, Math.abs(R.k.vy) / 6 + Math.abs(R.k.vx) / 14) });
      }
      R.imWasser = drin;
    });
    this.imWasser = tief > 0;
    if (!tief) return;
    tief /= fz.raeder.length;
    var a = W.bremse * tief * v_quadrat(C.vx);
    if (W.kleben) a += W.kleben * Math.min(1, tief / 0.3);   // Schleim klebt: bremst auch langsame Autos
    if (this.werte.matschFest) a *= this.werte.matschFest;     // Donner-Truck: pflügt hindurch
    var v = C.vx, dv = Math.min(Math.abs(v), a * h) * (v > 0 ? -1 : 1);
    C.vx += dv;
    fz.raeder.forEach(function (R) { R.k.vx += dv; });
  };

  /* Hüpfpilz (Trampolin): Berührt ein Rad den Pilzhut, fliegt das Auto senkrecht mit
     T.v hoch und mindestens mit 6 m/s nach vorn (damit es nicht auf demselben Pilz
     landet und ewig hüpft). Die Drehung wird gedämpft, damit es gerade hochgeht.
     Erst nach dem Abflug oder wenn das Auto den Pilz verlassen hat, geht er wieder. */
  Fahrt.prototype.pruefeTrampolin = function () {
    var T = this.gelaende.trampoline, fz = this.fz, C = fz.chassis;
    if (this.zustand !== "fahrt") return;
    for (var i = 0; i < T.length; i++) {
      var t = T[i];
      if (C.x < t.x0 - 8 || C.x > t.x1 + 8) { t.benutzt = false; continue; }
      if (t.benutzt) { if (this.luftZeit > 0.6) t.benutzt = false; continue; }
      var drauf = fz.raeder.some(function (R) { return R.kontakt.aktiv && R.kontakt.pen > -0.02 && R.k.x > t.x0 + 0.3 && R.k.x < t.x1 - 0.3; });
      if (!drauf) continue;
      t.benutzt = true; t.boing = this.zeit;
      var vx = C.vx < -1 ? Math.min(C.vx, -4) : Math.max(C.vx, 6), dvx = vx - C.vx, dvy = t.v - C.vy;
      FF.Physik.stoss(fz, dvx, dvy); C.w *= 0.3;
      this.melde("boing", { x: (t.x0 + t.x1) / 2, y: this.gelaende.hoeheBei((t.x0 + t.x1) / 2) });
    }
  };

  /* Objekte auf der Strecke: Wer hindurchfährt (nicht drüberfliegt), zerbricht sie.
     Glas zerspringt (das Auto verliert 7 % Tempo), kleine Bausteine fliegen weg (3 %),
     eine Baustein-Säule hält das Auto fast an (70 % Tempo weg) und zerfällt. */
  var OBJEKT_BREMSE = { glas: 0.93, stein: 0.97, saeule: 0.3, lebkuchen: 0.55 };
  Fahrt.prototype.pruefeObjekte = function () {
    var O = this.gelaende.objekte, fz = this.fz, C = fz.chassis, L = this.werte.groesse.laenge * 0.5;
    if (this.zustand !== "fahrt" && this.zustand !== "ziel") return;
    var unten = Infinity;
    fz.raeder.forEach(function (R) { unten = Math.min(unten, R.k.y - R.r); });
    unten = Math.min(unten, C.y - 0.2);
    for (var i = 0; i < O.length; i++) {
      var o = O[i];
      if (o.kaputt || o.x + o.b / 2 < C.x - L || o.x - o.b / 2 > C.x + L) continue;
      if (unten > o.y + o.h - 0.05) continue;                     // drübergeflogen
      o.kaputt = true;
      var f = OBJEKT_BREMSE[o.art] || 1;
      if (C.vx > 0) { var dv = C.vx * (f - 1); C.vx += dv; fz.raeder.forEach(function (R) { R.k.vx += dv; R.k.w *= f; }); }
      this.melde("objekt", { art: o.art, x: o.x, y: o.y, b: o.b, h: o.h, v: o.v, tempo: Math.abs(C.vx) });
    }
  };

  /* Glatteis: Meldung beim Auffahren (Tipp, Klang), ohne Rad am Eis keine Meldung; nach 3 s ohne Eis wieder scharf */
  Fahrt.prototype.pruefeEis = function () {
    if (this.zustand !== "fahrt") return;
    var f = this.gelaende.eisBei(this.fz.chassis.x), amBoden = this.fz.status.radKontakte > 0;
    if (f < 0.6 && amBoden) {
      if (!this.aufEis) this.melde("eis", { x: this.fz.chassis.x, faktor: f });
      this.aufEis = this.zeit;
    } else if (this.aufEis && this.zeit - this.aufEis > 3) this.aufEis = 0;
  };

  /* Förderband: Meldung beim Auffahren (Richtung und Tempo zeigt spiel.js) */
  Fahrt.prototype.pruefeBand = function () {
    var v = this.fz.status.radKontakte > 0 ? this.gelaende.bandBei(this.fz.chassis.x) : 0;
    if (v && !this.letztesBand && this.zustand === "fahrt") this.melde("band", { v: v });   // nur beim Auffahren
    if (v || this.fz.status.radKontakte > 0) this.letztesBand = v;
  };

  /* Sturm: Meldung, wenn kräftiger Rücken- oder Gegenwind beginnt (höchstens alle 6 s) */
  Fahrt.prototype.pruefeWind = function () {
    var n = this.gelaende.windBei(this.fz.chassis.x) / this.welt.wind.staerke;
    var zone = n > 0.6 ? 1 : (n < -0.6 ? -1 : (Math.abs(n) < 0.25 ? 0 : this.windZone));
    if (zone !== this.windZone) {
      if (zone && this.zeit - this.letzterWind > 6 && this.zustand === "fahrt") { this.letzterWind = this.zeit; this.melde("wind", { richtung: zone }); }
      this.windZone = zone;
    }
  };

  /* Flugphasen: Saltos und Luftsprünge.
     Ein Flug beginnt beim Abheben und endet erst, wenn das Auto wieder ruhig auf den
     Rädern steht – kurzes Aufsetzen mit Karosserie oder Kopf und Abpraller gehören
     noch zum Flug. Gezählt wird die Drehung RELATIV ZUM GELÄNDE: Wer mit erhobener
     Nase von der Schanze springt und auf dem Abhang landet, dreht sich bei einem
     Rückwärts-Salto absolut nur gut 290°, gegenüber dem Boden aber ganz herum. */
  Fahrt.prototype.pruefeLuft = function (h) {
    var st = this.fz.status, C = this.fz.chassis, Rg = FF.CONFIG.regeln, gel = this.gelaende;
    // Zug: solange ein Anhänger noch am Boden ist, fliegt er nicht (hängt nur über der Kante)
    var amBoden = st.radKontakte > 0 || st.huellKontakt || st.kopfKontakt || st.anhaengerBoden;
    if (!amBoden) {
      if (!this.flug) {
        // Bezug: der Hang unter dem hintersten Rad – das verlässt die Schanze zuletzt
        var xHinten = Infinity;
        this.fz.raeder.forEach(function (R) { xHinten = Math.min(xHinten, R.k.x); });
        this.flug = { zeit: 0, drehung: 0, boden0: Math.atan(gel.steigungBei(xHinten - 0.3)), ruhig: 0, nach: 0, x0: C.x };
        if (this.welt.feuerwerk) this.flug.kette = this.zeit - this.letzteLandung < this.welt.feuerwerk.ketteFenster ? Math.min(this.welt.feuerwerk.ketteMax, this.kette + 1) : 1;
      }
      this.luftZeit += h;
      this.flug.zeit += h; this.flug.drehung += C.w * h; this.flug.ruhig = 0; this.flug.nach = 0;
      this.luftDrehung = this.flug.drehung;
      return;
    }
    var schief = normWinkel(C.a - Math.atan(gel.steigungBei(C.x)));   // + = Nase zu hoch
    if (this.luftZeit > 0) {
      if (this.flug && this.flug.lande === undefined) this.flug.lande = schief;   // erstes Aufsetzen zählt für die Landung
      if (this.luftZeit > 0.3) this.melde("landung", { staerke: Math.min(1, this.luftZeit / 1.5) });
      // Bruchlandung: viel zu schief zum Hang aufgekommen (nicht im Behälter: dort landet man weich)
      if (this.bruchAn && this.zustand === "fahrt" && this.luftZeit > 0.45 && !this.imBecken && Math.abs(schief) > ((this.schw.bruchWinkel || 90) + (this.werte.bruchExtra || 0)) * Math.PI / 180) {
        if (this.welt.feuerwerk) this.feuerwerkZuenden(this.flug, 0, false);
        this.luftZeit = 0; this.luftDrehung = 0; this.flug = null;
        this.melde("bruch", { nase: schief > 0 ? "hoch" : "tief" });
        this.starteHilfe();
        return;
      }
      if (this.luftZeit > this.besteLuftzeit) this.besteLuftzeit = this.luftZeit;
      this.luftZeit = 0;
    }
    var F = this.flug;
    if (!F) return;
    F.drehung += C.w * h; F.nach += h;
    var aufrecht = st.radKontakte > 0 && !st.kopfKontakt && Math.abs(schief) < 1.1;
    F.ruhig = aufrecht ? F.ruhig + h : 0;
    if (F.ruhig < 0.1 && F.nach < 1.5) return;          // noch nicht entschieden (Abpraller, Aufsetzen)
    this.flug = null; this.luftDrehung = 0;
    if (!aufrecht || this.zustand !== "fahrt") {        // auf Dach oder Seite gelandet: kein Salto
      if (this.welt.feuerwerk && this.zustand === "fahrt") this.feuerwerkZuenden(F, 0, false);
      return;
    }
    var relativ = F.drehung - (Math.atan(gel.steigungBei(C.x)) - F.boden0);
    var n = Math.floor((Math.abs(relativ) + 0.8) / ZWEI_PI);
    if (n >= 1) {
      var b = n * Rg.saltoBonus;
      this.salti += n; this.bonus += b;
      this.melde("salto", { anzahl: n, rueckwaerts: relativ > 0, bonus: b });
      this.federLaden(n);
    }
    var gFaktor = Math.sqrt(this.welt.schwerkraft / 9.81);   // auf dem Mond fliegt man länger
    var tWirk = F.zeit * gFaktor;
    if (tWirk >= Rg.luftZeitMin) {
      var lb = Math.round(tWirk * Rg.luftBonusProSekunde);
      this.bonus += lb;
      this.melde("luftsprung", { zeit: F.zeit, bonus: lb });
    }
    var perfekt = this.landungBewerten(F, tWirk);
    if (this.welt.feuerwerk) this.feuerwerkZuenden(F, n, true, tWirk, perfekt);
  };

  /* Silvesterwelt: Luftzeit-Feuerwerk. Nach der Landung steigen entlang der Flugstrecke Raketen
     auf, je länger der Flug, desto mehr; Saltos bringen Extra-Raketen. Die Münzen werden hier
     sofort gutgeschrieben (Geisterrennen bleibt fair), die Raketen malt spiel.js. Wer kurz nach
     der Landung wieder abhebt, verlängert die Kette (F.kette) und bekommt ein Vielfaches.
     Bruchlandung oder Landung auf dem Dach: Blindgänger, keine Münzen, Kette vorbei. */
  Fahrt.prototype.feuerwerkZuenden = function (F, salti, gut, tWirk, perfekt) {
    var FW = this.welt.feuerwerk, C = this.fz.chassis;
    if (!F) return;
    if (tWirk === undefined) tWirk = F.zeit * Math.sqrt(this.welt.schwerkraft / 9.81);
    if (tWirk < FW.abLuftzeit) { if (gut) { this.letzteLandung = this.zeit; this.kette = Math.max(1, F.kette || 1); } return; }
    var n = Math.min(FW.max, 1 + Math.floor((tWirk - FW.abLuftzeit) * FW.proSekunde));
    if (!gut) {
      this.kette = 0; this.letzteLandung = -9;
      this.melde("feuerwerk", { x0: F.x0, x1: C.x, n: Math.min(4, n), salti: 0, kette: 0, bonus: 0, blind: true });
      return;
    }
    var kette = F.kette || 1, extra = salti * FW.saltoRaketen, b = (n + extra) * FW.muenzen * kette;
    this.kette = kette; this.letzteLandung = this.zeit;
    this.bonus += b; this.raketenGezuendet += n + extra;
    this.melde("feuerwerk", { x0: F.x0, x1: C.x, n: n, salti: extra, kette: kette, bonus: b, perfekt: !!perfekt });
  };

  /* Saubere Landung (seit Version 65): Lage zum Hang beim ersten Aufsetzen. Pogo-Stab und
     Einrad richten sich in der Luft selbst zum Hang aus, darum zählt es bei ihnen nicht. */
  Fahrt.prototype.landungBewerten = function (F, tWirk) {
    var L = FF.CONFIG.regeln.landung, w = this.werte;
    if (!L || F.lande === undefined || tWirk < L.zeitMin || w.pogo || w.segway || this.imBecken) return;
    var grad = Math.abs(F.lande) * 180 / Math.PI;
    if (grad > L.sauber) return;
    var perfekt = grad <= L.perfekt, b = perfekt ? L.bonusPerfekt : L.bonusSauber;
    this.bonus += b; this.landungen++; if (perfekt) this.perfekte++;
    if (perfekt) this.landeSchub = L.schwungDauer;
    this.melde("saubereLandung", { perfekt: perfekt, bonus: b, grad: grad });
    return perfekt;
  };

  /* Looping: Fährt das Auto unten in einen Looping hinein, wird die Kreisbahn aktiv
     (gelaende.loopKontakt) – bis es einmal ganz herum ist, rückwärts hinausrollt oder
     oben zu langsam war und herunterfällt (dann unten wieder ganz normal weiter). */
  Fahrt.prototype.pruefeLooping = function (h) {
    var gel = this.gelaende, Ls = gel.loopings;
    if (!Ls.length) return;
    var C = this.fz.chassis, st = this.fz.status, L = gel.aktiverLoop;
    if (!L) {
      if (this.zustand !== "fahrt" || st.radKontakte === 0 || st.vorwaerts < 2) return;
      for (var i = 0; i < Ls.length; i++) {
        var K = Ls[i];
        if (K.fertig || C.x < K.xc - 0.4 || C.x > K.xc + 1.2 || C.y > gel.loopMitte(K)) continue;
        if (this.fz.anhaenger.length) {              // Zug: viel zu lang für den Looping – rollt unten durch
          K.fertig = true;
          this.melde("zuLang", { x: C.x, y: C.y });
          continue;
        }
        gel.aktiverLoop = L = K;
        L.phi = Math.atan2(C.x - L.xc, -(C.y - L.yc)); L.summe = 0; L.ohneKontakt = 0; L.gefallen = false;
        this.imLooping = true;
        return;
      }
      return;
    }
    var phi = Math.atan2(C.x - L.xc, -(C.y - L.yc));
    L.summe += normWinkel(phi - L.phi); L.phi = phi;
    if (st.radKontakte === 0 && L.summe > 1.2 && L.summe < 5.2) L.ohneKontakt += h; else L.ohneKontakt = 0;
    if (L.ohneKontakt > 0.2) L.gefallen = true;              // oben zu langsam: fällt herunter
    var ende = null;
    if (L.summe >= 2 * Math.PI - 0.15) ende = "geschafft";
    else if (L.summe < -0.8) ende = "zurueck";
    else if (L.gefallen && st.radKontakte > 0 && C.y < L.yc - 0.5 * L.R) ende = "gefallen";
    else if (this.zustand !== "fahrt") ende = "hilfe";
    if (!ende) return;
    gel.aktiverLoop = null; this.imLooping = false;
    if (ende !== "zurueck") L.fertig = true;
    if (ende === "geschafft") {
      var b = FF.CONFIG.regeln.loopingBonus;
      this.bonus += b; this.loopings = (this.loopings || 0) + 1;
      this.melde("looping", { bonus: b, x: C.x, y: C.y });
      this.federLaden(1);
    }
  };

  /* Liegt das Auto auf dem Dach / Kopf / der Seite? → Ballon-Hilfe */
  Fahrt.prototype.pruefeHoppla = function (h) {
    var st = this.fz.status, C = this.fz.chassis, H = FF.CONFIG.regeln.hoppla;
    var kopfOderDach = st.kopfKontakt || st.dachKontakt;
    if (kopfOderDach) {
      this.liegeZeit += h;
      if (!this.kopfGemeldet) {
        this.kopfGemeldet = true;
        // nach hinten gekippt (Nase oben/hinten) und am Berg? → zu viel Gas am Berg
        this.melde("hoppla", { rueckwaerts: normWinkel(C.a) > 0.6, bergauf: this.gelaende.steigungBei(C.x) > 0.25 });
      }
    } else {
      this.liegeZeit = Math.max(0, this.liegeZeit - 2 * h);
      if (this.liegeZeit === 0) this.kopfGemeldet = false;
    }
    // Hochkant oder auf der Seite und es geht nicht mehr weiter?
    var aufDerSeite = Math.abs(normWinkel(C.a)) > H.seitenWinkel && (st.huellKontakt || st.radKontakte > 0) && st.tempo < 1.2;
    this.seitenZeit = aufDerSeite ? this.seitenZeit + h : 0;
    // Der Ballon kommt erst, wenn das Auto wirklich festliegt (Dach, Kopf, hochkant) –
    // nach 2 s ohne Pedal, oder nach 4 s, wenn man noch versucht, selbst freizukommen
    var pedal = this.gas > 0.5 || this.bremse > 0.5 || this.tritt > 0.3;
    var warte = (pedal ? H.liegezeitMitPedal : H.liegezeit) * this.ballonTempo;
    if ((kopfOderDach && this.liegeZeit > warte) || this.seitenZeit > warte) this.starteHilfe();

    // Hängt das Auto fest oder rutscht es immer wieder den Steilhang hinunter? Gemessen
    // am Fortschritt: Kommt es trotz Pedal nicht über seinen weitesten Punkt hinaus, gibt
    // es erst einen Tipp, dann trägt der Ballon es über das Hindernis (kostet Benzin
    // wie ein Hoppla, aber kein Kind bleibt für immer stecken)
    var F = FF.CONFIG.regeln.fest;
    if (C.x > this.weitesterX + F.schritt) { this.weitesterX = C.x; this.festZeit = 0; }
    else if ((this.gas > 0.5 || this.bremse > 0.5 || this.tritt > 0.3 || this.federZieht) && this.tank > 0) this.festZeit += h;   // auch Anlauf-Versuche zählen
    else if (this.tank > 0 && Math.abs(C.vx) < 0.3 && (st.radKontakte > 0 || st.huellKontakt) &&
             (st.radKontakte === 0 || Math.abs(normWinkel(C.a - Math.atan(this.gelaende.steigungBei(C.x)))) > 0.35)) this.festZeit += h;   // verkeilt (z. B. zwischen Zirkus-Hockern): der Ballon hilft auch ohne Pedal (Version 73)
    var klemmt = (this.werte.tritt ? this.tritt > 0.8 : this.werte.aufzieh ? this.kriecht || this.federZieht : this.gas > 0.9) && st.tempo < 0.6 && this.tank > 0 && st.radKontakte > 0;
    this.klemmZeit = klemmt ? this.klemmZeit + h : 0;
    if ((this.klemmZeit > 3 || this.festZeit > F.tipp) && this.zeit - this.letzterTipp > 12) {
      this.letzterTipp = this.zeit; this.klemmZeit = 0;
      this.melde("tipp", { text: "Nimm Anlauf! Fahr ein Stück zurück 🔙" });
    }
    if (this.festZeit > Math.min(this.welt.wolken ? this.welt.wolken.festHilfe : this.welt.festHilfe || 99, this.werte.stabilisator ? F.hilfeLeicht : F.hilfe) * this.ballonTempo) { this.starteHilfe(this.weitesterX); }   // Wolken: hängt man an der nächsten Wolke fest, hilft der Ballon schnell
  };

  /* Wo setzt der Ballon ab? Nicht mitten in einen Steilhang (von dort kommt
     man ohne Anlauf nicht weg), sondern auf eine flache Stelle: nach einem
     Überschlag oder einer Bruchlandung die nächste in der Nähe, sonst zurück an
     den Fuß des Hangs (dort kann man Anlauf nehmen – der Ballon ist keine
     Abkürzung). Wer festhängt (vorwaerts), wird über das Hindernis getragen;
     die längsten Steilstücke sind gut 35 m lang. */
  Fahrt.prototype.landeplatz = function (x, vorwaerts) {
    var gel = this.gelaende, ziel = this.endlos ? Infinity : gel.ziel - 2, d;
    var hinten = 1.5 + (this.zugHinten || 0);    // Zug: auch unter den Anhängern muss es passen
    function flach(xp) {                          // unter dem ganzen Auto höchstens ≈ 20° bergauf, 27° bergab
      for (var k = -hinten; k <= 1.5; k += 0.5) {
        var sk = gel.steigungBei(xp + k);
        if (sk > 0.36 || sk < -0.5 || gel.gesperrt(xp + k)) return false;
      }
      return true;
    }
    for (d = 0; d <= (vorwaerts ? 45 : 8) && x + d < ziel; d += 0.5) if (flach(x + d)) return x + d;
    for (d = 0.5; d <= 40 && x - d > 0; d += 0.5) if (flach(x - d)) return x - d;
    for (d = 0; d <= 45 && x + d < ziel; d += 0.5) if (flach(x + d)) return x + d;
    return x;
  };

  /* Ballon-Hilfe; ueberX: festgefahren → hinter diesem Punkt (weitester Fortschritt) absetzen */
  Fahrt.prototype.starteHilfe = function (ueberX, zurueckX) {
    var C = this.fz.chassis, gel = this.gelaende, H = FF.CONFIG.regeln.hoppla;
    this.boostZeit = 0; this.fz.duese = 0; this.miniZeit = 0; this.fz.mini = 0; this.landeSchub = 0; this.umhangZeit = 0; this.fz.umhang = 0;
    this.ritt = null; this.schirm = false; this.fz.ritt = 0; this.fz.schirm = 0;
    var x1 = ueberX !== undefined ? this.landeplatz(Math.max(C.x, ueberX + 3 + this.zugHinten), true) : this.landeplatz(C.x);
    if (this.imBecken) x1 = this.landeplatz(Math.max(C.x, this.imBecken.xr + 2), true);   // Chemiewelt: aus dem Behälter hinaus
    if (zurueckX !== undefined) x1 = this.landeplatz(zurueckX);                           // Datenwelt: vor die Ladebalken-Brücke zurück
    this.imBecken = null;
    var zielA = Math.atan(gel.steigungBei(x1));
    // auf kürzestem Weg aufrichten
    var a0 = C.a, d = normWinkel(zielA - a0);
    this.hilfe = {
      t: 0, dauer: H.dauer * Math.max(0.5, this.ballonTempo),
      x: C.x, x0: C.x, x1: x1, y0: C.y, a0: a0, a1: a0 + d,
      yHoch: Math.max(C.y, gel.hoeheBei(C.x), gel.hoeheBei(x1)) + 2.6
    };
    // Höhle: Ballon samt Auto bleibt unter der Decke
    var unterDecke = Math.min(gel.deckeBei(C.x), gel.deckeBei(x1), gel.deckeBei((C.x + x1) / 2)) - this.werte.groesse.hoehe - 2.4;
    this.hilfe.yHoch = Math.max(Math.min(this.hilfe.yHoch, unterDecke), Math.max(gel.hoeheBei(C.x), gel.hoeheBei(x1)) + 1.2);
    this.zustand = "hilfe";
    if (gel.aktiverLoop) { gel.aktiverLoop.fertig = true; gel.aktiverLoop = null; this.imLooping = false; }
    if (zurueckX === undefined) this.hoppla++;                // Papierkorb (Datenwelt): „Wiederherstellen“ zählt nicht als Hoppla
    this.liegeZeit = 0; this.seitenZeit = 0; this.kopfGemeldet = false;
    this.klemmZeit = 0; this.festZeit = 0; this.weitesterX = Math.max(this.weitesterX, x1);
    this.luftZeit = 0; this.luftDrehung = 0; this.flug = null;
    var abzug = zurueckX === undefined ? this.schw.hopplaTank : 0;   // … und kostet kein Benzin
    this.tank = Math.max(0, this.tank - abzug);
    this.melde("hilfe", { abzug: abzug });
  };

  function weich(t) { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }

  Fahrt.prototype.hilfeSchritt = function (h) {
    var hf = this.hilfe, fz = this.fz;
    hf.t += h;
    var u = hf.t / hf.dauer;
    if (u < 0.28) return;                          // Ballon schwebt herunter
    if (u < 0.68) {                                // anheben, aufrichten, zum Landeplatz schweben
      var q = weich((u - 0.28) / 0.4);
      hf.x = hf.x0 + (hf.x1 - hf.x0) * q;
      FF.Physik.setzePose(fz, hf.x, hf.y0 + (hf.yHoch - hf.y0) * q, hf.a0 + (hf.a1 - hf.a0) * q);
      return;
    }
    if (u < 1) {                                   // sanft absetzen
      if (this.gelaende.tanz.length) this.gelaende.tanzSchritt(this.zeit, hf.x);
      if (hf.yBoden === undefined || this.gelaende.meerBei(hf.x) > 0 || this.gelaende.tanzBei(hf.x, 0)) {      // Surf-Bucht: das Wasser hebt und senkt sich weiter
        FF.Physik.setzeAufBoden(fz, this.gelaende, hf.x, hf.a1);
        hf.yBoden = fz.chassis.y;
      }
      var q2 = weich((u - 0.68) / 0.32);
      FF.Physik.setzePose(fz, hf.x, hf.yHoch + (hf.yBoden - hf.yHoch) * q2, hf.a1);
      return;
    }
    FF.Physik.setzeAufBoden(fz, this.gelaende, hf.x, hf.a1);
    this.gelaende.klaviere.forEach(function (S) {                      // Tasten, über die der Ballon getragen hat, klingen nicht alle auf einmal nach
      while (S.i < S.tasten.length && hf.x >= S.tasten[S.i].x0) S.i++;
    });
    this.hilfe = null;
    this.zustand = "fahrt";
    if (this.werte.kufen) this.schneeLegen(hf.x - 1.4, hf.x + 1.4);    // Schlitten: der Ballon setzt ihn auf ein Schneefeld
    this.melde("hilfeFertig");
  };

  /* Ziel erreicht? Tank leer? */
  Fahrt.prototype.pruefeEnde = function (h) {
    var Rg = FF.CONFIG.regeln, C = this.fz.chassis, st = this.fz.status;
    if (this.zustand === "fahrt" && !this.endlos && C.x >= this.gelaende.ziel) {
      this.zustand = "ziel";
      this.grund = "ziel";
      this.zielZeit = this.zeit;                       // exakter Zeitschritt der Zieldurchfahrt
      this.melde("ziel");
      return;
    }
    if (this.zustand === "ziel") {
      this.nachZielZeit += h;
      if (this.nachZielZeit > 2.2) { this.zustand = "ende"; this.melde("ende", { grund: "ziel" }); }
      return;
    }
    if (this.zustand !== "fahrt") return;
    if (this.tank <= 0) {
      if (!this.leerGemeldet) { this.leerGemeldet = true; this.melde("tankLeer"); }
      this.leerZeit += h;
      this.stillZeit = st.tempo < 0.35 ? this.stillZeit + h : 0;
      if (this.stillZeit > Rg.stillstandBisEnde || this.leerZeit > Rg.maxRollzeitLeer) {
        this.zustand = "ende"; this.grund = "leer";
        this.melde("ende", { grund: "leer" });
      }
    } else {
      this.leerZeit = 0; this.stillZeit = 0;
    }
  };

  /* Münzen und Kanister einsammeln */
  function untereGrenze(liste, x) {
    var lo = 0, hi = liste.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (liste[mid].x < x) lo = mid + 1; else hi = mid; }
    return lo;
  }

  Fahrt.prototype.sammelPunkte = function () {
    var fz = this.fz, C = fz.chassis, ca = Math.cos(C.a), sa = Math.sin(C.a);
    var pkt = [], L = this.werte.groesse.laenge, H = this.werte.groesse.hoehe;
    fz.raeder.forEach(function (R) { pkt.push(R.k.x, R.k.y, R.r); });
    var kp = fz.kopf;
    pkt.push(C.x + ca * kp.x - sa * kp.y, C.y + sa * kp.x + ca * kp.y, kp.r + 0.1);
    for (var s = -0.35; s <= 0.36; s += 0.35) {
      var lx = s * L, ly = 0.15 * H;
      pkt.push(C.x + ca * lx - sa * ly, C.y + sa * lx + ca * ly, Math.min(0.7, H * 0.5));
    }
    return pkt;
  };

  Fahrt.prototype.sammle = function () {
    if (this.zustand === "ende") return;
    var gel = this.gelaende, C = this.fz.chassis, Rad = FF.CONFIG.regeln.sammelRadius;
    var pkt = this.sammelPunkte(), reichweite = this.werte.groesse.laenge * 0.5 + 2;
    var M = gel.muenzen, i, j, m, d;
    for (i = untereGrenze(M, C.x - reichweite); i < M.length && M[i].x < C.x + reichweite; i++) {
      m = M[i];
      if (m.weg) continue;
      for (j = 0; j < pkt.length; j += 3) {
        d = Math.hypot(m.x - pkt[j], m.y - pkt[j + 1]);
        if (d < Rad + pkt[j + 2] * 0.6) {
          m.weg = true;
          this.muenzen += m.wert;
          this.melde("muenze", { wert: m.wert, x: m.x, y: m.y });
          break;
        }
      }
    }
    var T = gel.tanks;
    for (i = 0; i < T.length; i++) {
      var t = T[i];
      if (t.weg || Math.abs(t.x - C.x) > reichweite) continue;
      // Überflogen zählt auch (Version 74): Mit starkem Motor sprangen Autos über den Kanister und blieben danach leer liegen
      var drueber = this.zustand === "fahrt" && Math.abs(t.x - C.x) < 1.2 && C.y > t.y && C.y - t.y < FF.CONFIG.regeln.kanisterHoehe;
      for (j = 0; j < pkt.length; j += 3) {
        d = Math.hypot(t.x - pkt[j], t.y + 0.45 - pkt[j + 1]);
        if (drueber || d < Rad + 0.8 + pkt[j + 2] * 0.6) {         // großzügig: knapp drüber fliegen zählt auch
          t.weg = true;
          this.tank = 1;
          this.tankGewarnt = false; this.leerGemeldet = false;
          this.melde("tank", { x: t.x, y: t.y, hoch: d > 3 ? C.y - t.y : 0 });
          break;
        }
      }
    }
    var X = FF.CONFIG.regeln.extras, RK = gel.raketen;
    for (i = 0; i < RK.length; i++) {
      var rk = RK[i];
      if (rk.weg || Math.abs(rk.x - C.x) > reichweite) continue;
      for (j = 0; j < pkt.length; j += 3) {
        d = Math.hypot(rk.x - pkt[j], rk.y + 0.45 - pkt[j + 1]);
        if (d < Rad + 0.8 + pkt[j + 2] * 0.6) {
          rk.weg = true;
          var neu = this.boostLadung < X.boostMax;
          if (neu) this.boostLadung++;
          this.melde("rakete", { x: rk.x, y: rk.y, voll: !neu });
          break;
        }
      }
    }
    var KZ = gel.katzen;                             // Superheldenwelt: Kätzchen retten
    for (i = 0; i < KZ.length; i++) {
      var kz = KZ[i];
      if (kz.weg || Math.abs(kz.x - C.x) > reichweite) continue;
      for (j = 0; j < pkt.length; j += 3) {
        if (Math.hypot(kz.x - pkt[j], kz.y - pkt[j + 1]) < Rad + 0.5 + pkt[j + 2] * 0.6) {
          kz.weg = true;
          this.muenzen += this.welt.held.katze.muenzen;
          this.melde("katze", { x: kz.x, y: kz.y, wert: this.welt.held.katze.muenzen });
          break;
        }
      }
    }
    var ZE = gel.zellen;                             // Telefonzelle: hindurchfahren (am Boden)
    for (i = 0; i < ZE.length; i++) {
      var ze = ZE[i];
      if (ze.benutzt || C.x < ze.x || C.x > ze.x + 3 || C.y - gel.hoeheBei(ze.x) > 3) continue;
      ze.benutzt = true;
      var HZ = this.welt.held;
      this.umhangZeit = HZ.zelle.dauer;
      this.miniZeit = HZ.turbo.dauer;
      this.melde("zelle", { x: ze.x, y: gel.hoeheBei(ze.x) });
    }
    var OB = gel.obst;                               // Obst: kurzer Mini-Turbo
    for (i = 0; i < OB.length; i++) {
      var ob = OB[i];
      if (ob.weg || Math.abs(ob.x - C.x) > reichweite) continue;
      for (j = 0; j < pkt.length; j += 3) {
        d = Math.hypot(ob.x - pkt[j], ob.y - pkt[j + 1]);
        if (d < Rad + 0.5 + pkt[j + 2] * 0.6) {
          ob.weg = true;
          this.miniZeit = this.welt.obst.dauer;
          this.melde("obst", { x: ob.x, y: ob.y, art: ob.art });
          break;
        }
      }
    }
  };

  /* Kopfüberwelt: Wer durch ein Umdreh-Tor fährt (auch im Flug), dreht das Bild um.
     Nur die Grafik dreht sich (spiel.js, grafik.js), die Physik bleibt gleich. */
  Fahrt.prototype.pruefeTore = function () {
    var T = this.gelaende.tore, x = this.fz.chassis.x;
    for (var i = 0; i < T.length; i++) {
      if (T[i].durch || x < T[i].x) continue;
      T[i].durch = true;
      this.kopf = !this.kopf;
      this.melde("umdrehen", { x: T[i].x, y: this.gelaende.hoeheBei(T[i].x), kopf: this.kopf });
    }
  };

  /* Ergebnis der Fahrt (für den Ergebnis-Bildschirm und das Konto) */
  Fahrt.prototype.ergebnis = function () {
    var Rg = FF.CONFIG.regeln;
    var ziel = this.grund === "ziel";
    var anteil = this.gelaende.muenzWertGesamt > 0 ? this.muenzen / this.gelaende.muenzWertGesamt : 0;
    var sterne = 0;
    if (ziel) sterne = 1 + (anteil >= Rg.sterne2 ? 1 : 0) + (anteil >= Rg.sterne3 ? 1 : 0);
    var zielBonus = ziel ? (Rg.zielBonusBasis + this.weltIndex * Rg.zielBonusZuschlag) * sterne : 0;
    return {
      grund: this.grund || "abbruch", ziel: ziel, endlos: this.endlos,
      muenzen: this.muenzen, bonus: this.bonus, zielBonus: zielBonus,
      gesamt: this.muenzen + this.bonus + zielBonus,
      sterne: sterne, anteil: anteil,
      strecke: Math.max(0, Math.round(this.strecke)), zeit: this.zeit,
      salti: this.salti, hoppla: this.hoppla, luftzeit: this.besteLuftzeit, landungen: this.landungen, perfekte: this.perfekte,
      zielZeit: ziel ? this.zielZeit : null
    };
  };

  /* Fortschritt 0..1 (für die Anzeige oben) */
  Fahrt.prototype.fortschritt = function () {
    if (this.endlos) return 0;
    return Math.max(0, Math.min(1, this.fz.chassis.x / this.gelaende.ziel));
  };

  FF.Fahrt = Fahrt;
  FF.Getriebe = Getriebe;
  FF.berechneWerte = berechneWerte;
  FF.fahrzeugDef = fahrzeugDef;
  FF.normWinkel = normWinkel;
})();
