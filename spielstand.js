/* ===========================================================================
   Fiete Flitzer – spielstand.js
   ---------------------------------------------------------------------------
   Der Spielstand: Profile der Kinder, Laden alter Stände (Migration) und der
   SPIELSTAND-CODE zum Sichern und Wiederherstellen (Einstellungen → 💾).

   Kein Browser nötig (kein window/document): spiel.js liest und schreibt den
   localStorage, werkzeuge/testfahrt.js --spielstand prüft den Code in Node.

   DER CODE
     Fortschritt beider Kinder (Münzen, Level und Sterne, Endlos-Rekorde,
     Fahrzeuge mit Tuning, Farben, Muster, Outfits, Look, Spuren, Statistik,
     Duell-Siege) wird Bit für Bit gepackt – Einstellungen gehören zum Gerät
     und bleiben draußen. Welten, Fahrzeuge, Farben … stehen als Nummer in der
     Reihenfolge von config.js; neue Einträge dürfen deshalb nur HINTEN
     angehängt werden (so wird es ohnehin gemacht), dann passen alte Codes.
     Am Ende steht eine 16-Bit-Prüfsumme (Fletcher-16): ein vertippter oder
     abgeschnittener Code wird erkannt statt halb geladen.
     Schrift: Crockford-Base32 (0–9 und A–Z ohne I, L, O, U), in Fünfergruppen.
     Groß-/Kleinschreibung, Leerzeichen und Bindestriche sind beim Eingeben
     egal; O wird als 0, I und L als 1 gelesen.
   =========================================================================== */

var FF = globalThis.FF = globalThis.FF || {};

(function () {
  "use strict";
  var C = FF.CONFIG;

  /* -------------------------------------------------------------------------
     Profile
     ------------------------------------------------------------------------- */
  function neuesFahrzeug(f) { return { gekauft: f.preis === 0, upgrades: {}, farbe: f.farbe, muster: "keins" }; }

  /* Teure Fahrzeuge kommen getunt aus dem Laden (config.startUpgrades). Gilt auch für früher gekaufte;
     eigene höhere Stufen bleiben. Aufgerufen beim Kaufen und beim Laden. */
  function startUpgrades(f, fs) {
    if (!fs || !fs.gekauft) return fs;
    if (!fs.upgrades || typeof fs.upgrades !== "object") fs.upgrades = {};
    var st = startStufe(f);
    ["motor", "tank"].forEach(function (u) { if (st && f.upgrades.indexOf(u) >= 0) fs.upgrades[u] = Math.max(fs.upgrades[u] || 0, st); });
    return fs;
  }
  function startStufe(f) {
    var S = C.startUpgrades.filter(function (s) { return f.preis >= s.ab; })[0];
    return S ? S.stufe : 0;
  }

  function neuesProfil() {
    var p = {
      muenzen: C.startMuenzen,
      fahrzeug: "flitzer",
      fahrzeuge: {},
      farben: C.farben.filter(function (f) { return f.preis === 0; }).map(function (f) { return f.id; }),
      muster: ["keins"],
      outfit: C.outfits[0].id,
      outfits: [C.outfits[0].id],
      look: null,                  // Variante aus kinder.js (z. B. Fiete mit Cap); null = Grundform
      spur: "keine",               // was hinter dem Auto herfliegt (config.spuren)
      spuren: ["keine"],
      felge: "standard",           // Felgen (config.felgen)
      felgen: ["standard"],
      beifahrer: "keiner",         // Tier, das mitfährt (config.beifahrer)
      beifahrerListe: ["keiner"],
      helmfarbe: "#e8413b",        // Sturzhelm auf Ein- und Zweirädern (Version 78, Einstellungen)
      level: {},
      endlos: {},
      freigeschaltet: [],          // Welten (ids), die offen bleiben – z. B. aus alten Spielständen
      statistik: { fahrten: 0, meter: 0, salti: 0, muenzen: 0, maxSalti: 0, maxLuft: 0, perfekt: 0 },   // max…/perfekt: Version 65 (Sticker)
      sticker: {}                  // Sticker-Album (Version 65): id → 2 neu, 1 angesehen
    };
    C.fahrzeuge.forEach(function (f) { p.fahrzeuge[f.id] = neuesFahrzeug(f); });
    return p;
  }

  function neuerSpielstand() {
    var s = {
      version: 3,
      aktiv: C.kinder[0].id,
      spieler: {},
      einstellungen: { ton: true, sprache: true, schwierigkeit: "normal", instrumente: true, kraefte: false, bruchlandung: false, tipps: true, ausrichtung: "quer", tonHandy: false, ruetteln: false, rekordGeist: true },
      duell: { welt: 0, stufe: 0, endlos: false, siege: {}, paar: ["fiete", "jonte"] },
      gesehen: {},                          // welche Tipps schon wie oft kamen (bleibt über Neustarts)
      entwickler: { alleOffen: false, editor: false, gasBremseAlt: false, startseite: "auto", aufloesung: "auto" },  // versteckter Entwickler-Bereich (Einstellungen → 7× auf die Version tippen)
      eigene: {}                            // eigene Charaktere (Version 38/40): Name und Aussehen je id
    };
    C.kinder.forEach(function (k) { if (k.eigen) s.eigene[k.id] = neuesEigen(); });
    C.kinder.forEach(function (k) { s.spieler[k.id] = neuesProfil(); s.duell.siege[k.id] = 0; });
    return s;
  }

  /* Eigener Charakter: aktiv = in der Spielerwahl als eigenes Kärtchen sichtbar */
  var EIGEN_WAHL = {
    geschlecht: ["m", "w"], haare: ["kurz", "mittel", "lang"],
    haarfarbe: ["blond", "rotblond", "rot", "hellbraun", "braun", "schwarz", "blau", "pink"],
    augen: ["braun", "blau", "gruen", "grau", "hasel"],
    // Reihenfolge = Wert im Spielstand-Code: die ersten vier wie früher, neue Töne hinten anhängen (ab Code-Version 7: 4 Bit)
    haut: ["hell", "mittel", "oliv", "dunkel", "porzellan", "pfirsich", "gelbbeige", "bronze", "karamell", "kakao", "schokolade", "ebenholz"],
    // Brille (Version 69): aus oder eine von vier Formen, Glastönung
    brille: ["aus", "rund", "eckig", "katze", "herz"], brilleGlas: ["klar", "blau", "rosa", "gruen", "gelb", "dunkel"]
  };
  function neuesEigen() { return { aktiv: false, name: "", geschlecht: "m", haare: "kurz", haarfarbe: "braun", augen: "braun", haut: "hell", brille: "aus", brilleGlas: "klar", brilleFarbe: "#1d1918" }; }
  function uebernimmEigen(ziel, d) {
    if (!d || typeof d !== "object") return;
    ziel.aktiv = d.aktiv === true;
    if (typeof d.name === "string") ziel.name = d.name.replace(/[<>&"]/g, "").trim().slice(0, 14);
    Object.keys(EIGEN_WAHL).forEach(function (k) { if (EIGEN_WAHL[k].indexOf(d[k]) >= 0) ziel[k] = d[k]; });
    if (hexOk(d.brilleFarbe)) ziel.brilleFarbe = d.brilleFarbe.toLowerCase();
  }

  /* Gespeicherte Daten vorsichtig in ein frisches Profil übernehmen */
  function uebernimmProfil(ziel, d) {
    if (!d || typeof d !== "object") return;
    Object.keys(ziel).forEach(function (k) {
      if (d[k] === undefined || d[k] === null) return;
      if (k === "fahrzeuge" || k === "statistik") {
        if (typeof d[k] === "object") Object.keys(d[k]).forEach(function (kk) { ziel[k][kk] = d[k][kk]; });
      } else ziel[k] = d[k];
    });
    C.fahrzeuge.forEach(function (f) { ziel.fahrzeuge[f.id] = startUpgrades(f, ziel.fahrzeuge[f.id] || neuesFahrzeug(f)); });
    var frisch = neuesProfil();
    ["farben", "muster", "outfits", "freigeschaltet", "spuren", "felgen", "beifahrerListe"].forEach(function (k) { if (!Array.isArray(ziel[k])) ziel[k] = frisch[k]; });
    if (ziel.felgen.indexOf("standard") < 0) ziel.felgen.unshift("standard");
    if (ziel.felgen.indexOf(ziel.felge) < 0) ziel.felge = "standard";
    if (ziel.beifahrerListe.indexOf("keiner") < 0) ziel.beifahrerListe.unshift("keiner");
    if (ziel.beifahrerListe.indexOf(ziel.beifahrer) < 0) ziel.beifahrer = "keiner";
    frisch.farben.forEach(function (f) { if (ziel.farben.indexOf(f) < 0) ziel.farben.push(f); });   // neue Gratis-Farben
    if (ziel.spuren.indexOf("keine") < 0) ziel.spuren.unshift("keine");
    if (ziel.spuren.indexOf(ziel.spur) < 0) ziel.spur = "keine";
    if (typeof ziel.muenzen !== "number" || !isFinite(ziel.muenzen) || ziel.muenzen < 0) ziel.muenzen = 0;
    if (!ziel.fahrzeuge[ziel.fahrzeug] || !ziel.fahrzeuge[ziel.fahrzeug].gekauft) ziel.fahrzeug = "flitzer";
    ziel.helmfarbe = hexOk(ziel.helmfarbe) ? ziel.helmfarbe.toLowerCase() : frisch.helmfarbe;
    if (ziel.outfits.indexOf(ziel.outfit) < 0) ziel.outfit = C.outfits[0].id;
    Object.keys(frisch.statistik).forEach(function (k) {             // Zähler: nur echte Zahlen ≥ 0
      var v = ziel.statistik[k]; if (typeof v !== "number" || !isFinite(v) || v < 0) ziel.statistik[k] = 0;
    });
    // Sticker: nur bekannte ids mit 1 oder 2 behalten (Unsinn aus alten oder kaputten Ständen fliegt raus)
    var st = ziel.sticker, sauber = {};
    if (st && typeof st === "object" && !Array.isArray(st)) {
      (C.sticker || []).forEach(function (s) { if (st[s.id] === 1 || st[s.id] === 2) sauber[s.id] = st[s.id]; });
    }
    ziel.sticker = sauber;
  }

  /* Bis Spielstand-Version 2 gab es diese acht Welten in dieser Reihenfolge (je
     drei Level). Damals öffnete Level 3 die nächste Welt. Inzwischen liegen
     Baustelle und Achterbahn-Park dazwischen – was schon offen war, bleibt offen. */
  var ALTE_WELTEN = ["wiese", "wueste", "schnee", "mond", "bonbon", "dschungel", "vulkan", "regenbogen"];
  function weltIndex(id) {
    for (var i = 0; i < C.welten.length; i++) if (C.welten[i].id === id) return i;
    return -1;
  }
  function alteFreischaltungen(p) {
    for (var k = 1; k < ALTE_WELTEN.length; k++) {
      var vorher = p.level[ALTE_WELTEN[k - 1] + "-3"];
      if (vorher && vorher.geschafft && p.freigeschaltet.indexOf(ALTE_WELTEN[k]) < 0) p.freigeschaltet.push(ALTE_WELTEN[k]);
    }
  }

  /* Spielstand aus dem gespeicherten Text (localStorage) – alles Kaputte wird ignoriert */
  function lade(roh) {
    var s = neuerSpielstand();
    try {
      if (roh) {
        var d = JSON.parse(roh);
        var alt = !d || !(d.version >= 3);
        if (d && d.spieler) {
          C.kinder.forEach(function (k) { uebernimmProfil(s.spieler[k.id], d.spieler[k.id]); });
          if (s.spieler[d.aktiv]) s.aktiv = d.aktiv;
          if (d.duell) {
            ["welt", "stufe", "endlos"].forEach(function (k) { if (d.duell[k] !== undefined) s.duell[k] = d.duell[k]; });
            // Welt per Name (ab Version 3), alte Stände: Index der alten Reihenfolge
            var wid = alt ? ALTE_WELTEN[d.duell.welt] : d.duell.weltId;
            if (wid && weltIndex(wid) >= 0) s.duell.welt = weltIndex(wid);
            if (!(s.duell.welt >= 0 && s.duell.welt < C.welten.length)) s.duell.welt = 0;
            if (!(s.duell.stufe >= 0 && s.duell.stufe < C.welten[s.duell.welt].level.length)) s.duell.stufe = 0;
            s.duell.endlos = s.duell.endlos === true;
            if (d.duell.siege) C.kinder.forEach(function (k) { s.duell.siege[k.id] = +d.duell.siege[k.id] || 0; });
            if (Array.isArray(d.duell.paar) && d.duell.paar.length === 2 && d.duell.paar.every(function (id) { return s.spieler[id]; })) s.duell.paar = d.duell.paar.slice();
          }
        } else if (d) {
          uebernimmProfil(s.spieler[C.kinder[0].id], d);       // alter Spielstand (v1) gehört Fiete
        }
        if (d && d.einstellungen) Object.keys(s.einstellungen).forEach(function (k) {
          if (d.einstellungen[k] !== undefined) s.einstellungen[k] = d.einstellungen[k];
        });
        if (d && d.gesehen && typeof d.gesehen === "object") Object.keys(d.gesehen).forEach(function (k) { s.gesehen[k] = +d.gesehen[k] || 0; });
        if (d && d.entwickler) { s.entwickler.alleOffen = d.entwickler.alleOffen === true; s.entwickler.editor = d.entwickler.editor === true; s.entwickler.gasBremseAlt = d.entwickler.gasBremseAlt === true;
          if (["auto", "voll", "spar"].indexOf(d.entwickler.startseite) >= 0) s.entwickler.startseite = d.entwickler.startseite;
          if (["auto", "voll", "halb"].indexOf(d.entwickler.aufloesung) >= 0) s.entwickler.aufloesung = d.entwickler.aufloesung; }
        if (d && Array.isArray(d.strecken)) s.strecken = d.strecken;
        if (d && d.eigen) uebernimmEigen(s.eigene.eigen, d.eigen);        // Version 38/39: nur ein eigener Charakter
        if (d && d.eigene) Object.keys(s.eigene).forEach(function (id) { uebernimmEigen(s.eigene[id], d.eigene[id]); });
        if (alt) C.kinder.forEach(function (k) { alteFreischaltungen(s.spieler[k.id]); });
      }
    } catch (e) { /* kaputter Speicher → frisch anfangen */ }
    return s;
  }

  function alsText(S) {
    S.duell.weltId = C.welten[S.duell.welt] ? C.welten[S.duell.welt].id : C.welten[0].id;
    return JSON.stringify(S);
  }

  /* -------------------------------------------------------------------------
     Spielstand-Code
     ------------------------------------------------------------------------- */
  var ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  var CODE_VERSION = 8;               // 2: Felgen/Beifahrer, 3: vier Upgrades, 4: eigener Charakter, 5: bis zu fünf eigene,
                                      // 6: bis 63 Beifahrer, eigene Farbe und Farbverlauf, 7: zwölf Hautfarben und Brille,
                                      // 8: Helmfarbe (ältere Codes werden weiter gelesen)
  /* Eigene Farben (Version 44): "#rrggbb" ↔ 24 Bit */
  function hexOk(t) { return typeof t === "string" && /^#[0-9a-f]{6}$/i.test(t); }
  function hexZahl(t) { return hexOk(t) ? parseInt(t.slice(1), 16) : 0; }
  function zahlHex(n) { var t = n.toString(16); while (t.length < 6) t = "0" + t; return "#" + t; }
  var UPG = ["motor", "reifen", "federung", "tank", "kreisel", "spoiler", "bremse", "leichtbau"];
  var UPG_ALT = UPG.slice(0, 4);       // Codes bis Version 2

  function Schreiber() { this.bits = []; }
  Schreiber.prototype.bit = function (v) { this.bits.push(v ? 1 : 0); };
  Schreiber.prototype.feld = function (v, n) { for (var i = n - 1; i >= 0; i--) this.bits.push((v >>> i) & 1); };
  // Zahl beliebiger Größe: erst die Bitlänge (5 Bit), dann die Bits
  Schreiber.prototype.zahl = function (v) {
    v = Math.max(0, Math.min(2147483647, Math.floor(+v || 0)));
    var n = 0; while (n < 31 && (v >>> n) > 0) n++;
    this.feld(n, 5); this.feld(v, n);
  };
  Schreiber.prototype.text = function (t) {
    t = String(t || "").replace(/[^\x20-\x7e]/g, "").slice(0, 15);
    this.feld(t.length, 4);
    for (var i = 0; i < t.length; i++) this.feld(t.charCodeAt(i), 7);
  };
  Schreiber.prototype.maske = function (liste, haben) {
    for (var i = 0; i < liste.length; i++) this.bit(haben.indexOf(liste[i].id) >= 0);
  };

  function Leser(bits) { this.bits = bits; this.i = 0; }
  Leser.prototype.bit = function () { if (this.i >= this.bits.length) throw new Error("zu kurz"); return this.bits[this.i++]; };
  Leser.prototype.feld = function (n) { var v = 0; for (var k = 0; k < n; k++) v = v * 2 + this.bit(); return v; };
  Leser.prototype.zahl = function () { return this.feld(this.feld(5)); };
  Leser.prototype.text = function () { var n = this.feld(4), t = ""; for (var k = 0; k < n; k++) t += String.fromCharCode(this.feld(7)); return t; };
  Leser.prototype.maske = function (n, liste) {
    var aus = [];
    for (var k = 0; k < n; k++) if (this.bit() && liste[k]) aus.push(liste[k].id);
    return aus;
  };

  function index(liste, id) { for (var i = 0; i < liste.length; i++) if (liste[i].id === id) return i; return 0; }

  function pruefsumme(bytes) {                          // Fletcher-16
    var a = 0, b = 0;
    for (var i = 0; i < bytes.length; i++) { a = (a + bytes[i]) % 255; b = (b + a) % 255; }
    return (b << 8) | a;
  }

  function zuBytes(bits) {
    var bytes = [];
    for (var i = 0; i < bits.length; i += 8) {
      var v = 0;
      for (var k = 0; k < 8; k++) v = v * 2 + (bits[i + k] || 0);
      bytes.push(v);
    }
    return bytes;
  }

  /* Ein eigener Platz zählt, wenn er sichtbar ist oder schon Münzen/Fahrten hat */
  function genutzt(S, id) {
    var E = S.eigene && S.eigene[id], p = S.spieler[id];
    return !!(E && E.aktiv) || !!(p && (p.muenzen > 0 || p.statistik.fahrten > 0));
  }

  /* Code aus dem Spielstand S (alle Kinder) */
  function codeErzeugen(S) {
    var w = new Schreiber(), F = C.fahrzeuge, W = C.welten;
    w.feld(CODE_VERSION, 4);
    w.feld(C.kinder.length, 3); w.feld(W.length, 7); w.feld(F.length, 5);
    w.feld(C.farben.length, 5); w.feld(C.muster.length, 4); w.feld(C.outfits.length, 4); w.feld(C.spuren.length, 4);
    w.feld(C.felgen.length, 4); w.feld(C.beifahrer.length, 6);
    w.feld(index(C.kinder, S.aktiv), 3);
    C.kinder.forEach(function (kind) {
      var p = S.spieler[kind.id];
      // ab Version 5: ein Bit, ob das Profil dabei ist (unbenutzte eigene Plätze kosten keinen Platz)
      var dabei = !kind.eigen || genutzt(S, kind.id);
      w.bit(dabei);
      if (!dabei) return;
      w.zahl(p.muenzen);
      w.feld(index(F, p.fahrzeug), 5);
      F.forEach(function (f) {
        var fs = p.fahrzeuge[f.id] || neuesFahrzeug(f);
        w.bit(fs.gekauft);
        if (!fs.gekauft) return;
        UPG.forEach(function (u) { w.feld(Math.min(7, fs.upgrades[u] || 0), 3); });
        w.bit(fs.upgrades.allrad);
        w.feld(index(C.farben, fs.farbe), 5); w.feld(index(C.muster, fs.muster), 4);
        if (fs.farbe === "eigene") w.feld(hexZahl(fs.eigeneFarbe), 24);
        if (fs.farbe === "verlauf") { var V = fs.verlauf || {}; w.feld(hexZahl(V.a), 24); w.feld(hexZahl(V.b), 24); w.bit(V.r === "ou"); }
      });
      w.maske(C.farben, p.farben); w.maske(C.muster, p.muster);
      w.maske(C.outfits, p.outfits); w.feld(index(C.outfits, p.outfit), 4);
      w.text(p.look || "");
      w.maske(C.spuren, p.spuren || ["keine"]); w.feld(index(C.spuren, p.spur), 4);
      w.maske(C.felgen, p.felgen || ["standard"]); w.feld(index(C.felgen, p.felge), 4);
      w.maske(C.beifahrer, p.beifahrerListe || ["keiner"]); w.feld(index(C.beifahrer, p.beifahrer), 6);
      W.forEach(function (welt) {
        for (var li = 0; li < 4; li++) {
          var l = p.level[welt.id + "-" + (li + 1)] || {};
          w.bit(l.geschafft); w.feld(Math.min(3, l.sterne || 0), 2);
        }
        w.bit(p.freigeschaltet.indexOf(welt.id) >= 0);
        var e = p.endlos[welt.id] || 0;
        w.bit(e > 0); if (e > 0) w.zahl(e);
      });
      ["fahrten", "meter", "salti", "muenzen"].forEach(function (k) { w.zahl(p.statistik[k]); });
      w.zahl(S.duell.siege[kind.id]);
      w.feld(hexZahl(p.helmfarbe), 24);
    });
    // Aussehen der eigenen Charaktere (ihre Profile stehen oben mit den Kindern)
    C.kinder.forEach(function (kind) {
      if (!kind.eigen || !genutzt(S, kind.id)) return;
      var E = S.eigene[kind.id] || neuesEigen();
      w.bit(E.aktiv); w.text(E.name || "");
      Object.keys(EIGEN_WAHL).forEach(function (k) { w.feld(Math.max(0, EIGEN_WAHL[k].indexOf(E[k])), k === "haut" ? 4 : 3); });
      w.feld(hexZahl(hexOk(E.brilleFarbe) ? E.brilleFarbe : "#1d1918"), 24);
    });
    var bytes = zuBytes(w.bits), ps = pruefsumme(bytes);
    bytes.push(ps >> 8, ps & 255);
    // Bytes → Base32 (5 Bit je Zeichen)
    var bits = [], t = "";
    bytes.forEach(function (b) { for (var k = 7; k >= 0; k--) bits.push((b >> k) & 1); });
    for (var i = 0; i < bits.length; i += 5) {
      var v = 0;
      for (var k = 0; k < 5; k++) v = v * 2 + (bits[i + k] || 0);
      t += ALPHABET[v];
    }
    return t.match(/.{1,5}/g).join("-");
  }

  /* Code → Spielstand-Teile. Rückgabe { ok, spieler, siege, aktiv } oder { ok: false, fehler } */
  function codeLesen(text, alterStand) {
    var rein = String(text || "").toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^0-9A-Z]/g, "");
    if (rein.length < 20) return { ok: false, fehler: "Der Code ist zu kurz." };
    var bits = [];
    for (var i = 0; i < rein.length; i++) {
      var v = ALPHABET.indexOf(rein[i]);
      if (v < 0) return { ok: false, fehler: "Im Code ist ein falsches Zeichen: " + rein[i] };
      for (var k = 4; k >= 0; k--) bits.push((v >> k) & 1);
    }
    var bytes = zuBytes(bits.slice(0, Math.floor(bits.length / 8) * 8));
    // Die Füllbits am Ende (weniger als 5) ergeben kein ganzes Byte – die letzten zwei Bytes sind die Prüfsumme
    var daten = bytes.slice(0, -2), ps = (bytes[bytes.length - 2] << 8) | bytes[bytes.length - 1];
    if (pruefsumme(daten) !== ps) return { ok: false, fehler: "Der Code stimmt nicht – bitte genau vergleichen (ein Zeichen falsch oder fehlt)." };
    var bitsDaten = [];
    daten.forEach(function (b) { for (var k = 7; k >= 0; k--) bitsDaten.push((b >> k) & 1); });
    try {
      var r = new Leser(bitsDaten);
      var version = r.feld(4);
      if (version < 1 || version > CODE_VERSION) return { ok: false, fehler: "Dieser Code ist von einer neueren Version des Spiels. Bitte erst die App aktualisieren." };
      var nK = r.feld(version >= 5 ? 3 : 2), nW = r.feld(7), nF = r.feld(5), nFarben = r.feld(5), nMuster = r.feld(4), nOutfits = r.feld(4), nSpuren = r.feld(4);
      var nFelgen = version >= 2 ? r.feld(4) : 0, nBeif = version >= 2 ? r.feld(version >= 6 ? 6 : 4) : 0;
      var aktiv = r.feld(version >= 5 ? 3 : 2), dabeiListe = [];
      var S = neuerSpielstand();
      if (alterStand) {                                   // Einstellungen des Geräts behalten
        S.einstellungen = alterStand.einstellungen; S.gesehen = alterStand.gesehen || {};
        S.entwickler = alterStand.entwickler; if (alterStand.strecken) S.strecken = alterStand.strecken;
      }
      for (var ki = 0; ki < nK; ki++) {
        var kind = C.kinder[ki], p = neuesProfil();
        if (version >= 5 && !r.bit()) continue;          // Platz nicht benutzt
        dabeiListe.push(ki);
        p.muenzen = r.zahl();
        var fzI = r.feld(5);
        for (var fi = 0; fi < nF; fi++) {
          var f = C.fahrzeuge[fi], fs = f ? neuesFahrzeug(f) : {};
          fs.gekauft = !!r.bit();
          if (fs.gekauft) {
            fs.upgrades = {};
            (version >= 3 ? UPG : UPG_ALT).forEach(function (u) { var st = r.feld(3); if (st) fs.upgrades[u] = st; });
            if (r.bit()) fs.upgrades.allrad = 1;
            var fa = C.farben[r.feld(5)], mu = C.muster[r.feld(4)];
            if (fa) fs.farbe = fa.id;
            if (mu) fs.muster = mu.id;
            if (version >= 6 && fa && fa.id === "eigene") fs.eigeneFarbe = zahlHex(r.feld(24));
            if (version >= 6 && fa && fa.id === "verlauf") fs.verlauf = { a: zahlHex(r.feld(24)), b: zahlHex(r.feld(24)), r: r.bit() ? "ou" : "vh" };
          } else if (f && f.preis === 0) fs.gekauft = true;
          if (f) p.fahrzeuge[f.id] = startUpgrades(f, fs);
        }
        p.farben = r.maske(nFarben, C.farben); p.muster = r.maske(nMuster, C.muster);
        p.outfits = r.maske(nOutfits, C.outfits);
        var oI = r.feld(4); if (C.outfits[oI]) p.outfit = C.outfits[oI].id;
        p.look = r.text() || null;
        p.spuren = r.maske(nSpuren, C.spuren);
        var sI = r.feld(4); if (C.spuren[sI]) p.spur = C.spuren[sI].id;
        if (version >= 2) {
          p.felgen = r.maske(nFelgen, C.felgen); var feI = r.feld(4); if (C.felgen[feI]) p.felge = C.felgen[feI].id;
          p.beifahrerListe = r.maske(nBeif, C.beifahrer); var bI = r.feld(version >= 6 ? 6 : 4); if (C.beifahrer[bI]) p.beifahrer = C.beifahrer[bI].id;
        }
        for (var wi = 0; wi < nW; wi++) {
          var welt = C.welten[wi];
          for (var li = 0; li < 4; li++) {
            var geschafft = r.bit(), sterne = r.feld(2);
            if (welt && (geschafft || sterne)) p.level[welt.id + "-" + (li + 1)] = { geschafft: !!geschafft, sterne: sterne };
          }
          if (r.bit() && welt) p.freigeschaltet.push(welt.id);
          if (r.bit()) { var e = r.zahl(); if (welt) p.endlos[welt.id] = e; }
        }
        p.statistik = { fahrten: r.zahl(), meter: r.zahl(), salti: r.zahl(), muenzen: r.zahl() };
        var siege = r.zahl();
        if (version >= 8) p.helmfarbe = zahlHex(r.feld(24));
        if (kind) {
          if (C.fahrzeuge[fzI]) p.fahrzeug = C.fahrzeuge[fzI].id;
          var sauber = neuesProfil(); uebernimmProfil(sauber, p);     // gleiche Prüfungen wie beim Laden
          S.spieler[kind.id] = sauber; S.duell.siege[kind.id] = siege;
        }
      }
      var liesEigen = function () {
        var ed = { aktiv: !!r.bit(), name: r.text() };
        Object.keys(EIGEN_WAHL).forEach(function (k) {
          if (version < 7 && (k === "brille" || k === "brilleGlas")) return;        // gab es noch nicht
          ed[k] = EIGEN_WAHL[k][r.feld(k === "haut" && version >= 7 ? 4 : 3)];
        });
        if (version >= 7) ed.brilleFarbe = zahlHex(r.feld(24));
        return ed;
      };
      if (version >= 5) {
        dabeiListe.forEach(function (ki) { var k = C.kinder[ki]; if (k && k.eigen) uebernimmEigen(S.eigene[k.id], liesEigen()); });
      } else if (version === 4) {
        uebernimmEigen(S.eigene.eigen, liesEigen());
      }
      if (version < 5 && alterStand && alterStand.eigene) {   // ältere Codes: weitere eigene Charaktere vom Gerät behalten
        C.kinder.forEach(function (k, ki) {
          if (!k.eigen || ki < nK) return;
          uebernimmEigen(S.eigene[k.id], alterStand.eigene[k.id]);
          if (alterStand.spieler && alterStand.spieler[k.id]) S.spieler[k.id] = alterStand.spieler[k.id];
        });
      }
      if (C.kinder[aktiv]) S.aktiv = C.kinder[aktiv].id;
      return { ok: true, stand: S };
    } catch (e) {
      return { ok: false, fehler: "Der Code ist unvollständig." };
    }
  }

  FF.Spielstand = {
    neuesFahrzeug: neuesFahrzeug, startUpgrades: startUpgrades, startStufe: startStufe, neuesProfil: neuesProfil, neuerSpielstand: neuerSpielstand,
    uebernimmProfil: uebernimmProfil, weltIndex: weltIndex, lade: lade, alsText: alsText,
    codeErzeugen: codeErzeugen, codeLesen: codeLesen, EIGEN_WAHL: EIGEN_WAHL, neuesEigen: neuesEigen
  };
})();
