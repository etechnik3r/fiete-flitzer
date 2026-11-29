/* ===========================================================================
   Fiete Flitzer – netz.js
   ---------------------------------------------------------------------------
   Verbindung zum kleinen Online-Vermittler (mehrspieler-api.php).

     FF.Netz.liste()                     → Promise<[offene Rennen]>
     FF.Netz.erstellen(einst, info)      → Promise<Verbindung>
     FF.Netz.beitreten(raumId, info)     → Promise<Verbindung>

   Eine Verbindung fragt regelmäßig beim Server nach („sync“): Sie schickt ihr
   Lebenszeichen, die eigene Spieler-Info (Aussehen, Auto, bereit …), beim
   Gastgeber den Start, und gesammelte Nachrichten (Lage für den Geist,
   Ergebnis). Zurück kommen der Zustand des Raums und die Nachrichten des
   anderen. Dabei wird die Uhr des Servers geschätzt (wie bei NTP), damit
   beide Ampeln gleichzeitig auf Grün springen.

   Kein Browser-Spezifikum außer fetch/sendBeacon – keine Fremddienste.
   =========================================================================== */

var FF = globalThis.FF = globalThis.FF || {};

(function () {
  "use strict";

  var ADRESSE = "mehrspieler-api.php";

  function anfrage(daten) {
    return fetch(ADRESSE, {
      method: "POST", cache: "no-store",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(daten)
    }).catch(function () {
      throw new Error("Netz: Server nicht erreichbar");
    }).then(function (r) {
      return r.text().then(function (t) {
        var j = null;
        try { j = JSON.parse(t); } catch (e) { /* kein JSON */ }
        if (!r.ok) throw new Error("HTTP " + r.status + (j && j.fehler ? ": " + j.fehler : ""));
        if (!j) throw new Error("Antwort ist kein JSON: " + t.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 80));
        return j;
      });
    });
  }

  /* Server-Uhr schätzen: Versatz aus der Anfrage mit der kürzesten Laufzeit */
  function Uhr() { this.versatz = 0; this.proben = []; }
  Uhr.prototype.probe = function (t0, t1, server) {
    if (typeof server !== "number") return;
    this.proben.push({ rtt: t1 - t0, v: server - (t0 + t1) / 2 });
    if (this.proben.length > 12) this.proben.shift();
    var best = this.proben[0];
    this.proben.forEach(function (p) { if (p.rtt < best.rtt) best = p; });
    this.versatz = best.v;
    this.ping = best.rtt;
  };
  Uhr.prototype.jetzt = function () { return Date.now() + this.versatz; };       // geschätzte Server-Zeit [ms]
  Uhr.prototype.lokal = function (server) { return server - this.versatz; };     // Server-Zeit → Date.now()-Zeit

  /* ---------- Verbindung zu einem Raum ---------- */
  function Verbindung(raum, token, rolle) {
    this.raumId = raum;
    this.token = token;
    this.rolle = rolle;                // "h" Gastgeber, "g" Gast
    this.uhr = new Uhr();
    this.takt = 400;                   // ms zwischen zwei Anfragen
    this.seit = 0;
    this.ausgang = [];
    this.info = null; this.infoNeu = false;
    this.start = undefined;            // nur Gastgeber: zu sendender Start
    this.zustand = null;               // letzte Sicht auf den Raum
    this.beiZustand = null; this.beiNachricht = null; this.beiFehler = null; this.beiWeg = null;
    this.fehlerSeit = 0;
    this.statistik = [];
    this.vorSync = null;
    this.laeuft = true;
    this.timer = null;
    var self = this;
    this.beimSchliessen = function () { self.verlassen(true); };
    window.addEventListener("pagehide", this.beimSchliessen);
    this.planen(0);
  }

  Verbindung.prototype.planen = function (ms) {
    var self = this;
    clearTimeout(this.timer);
    if (this.laeuft) this.timer = setTimeout(function () { self.sync(); }, ms);
  };

  Verbindung.prototype.setzeInfo = function (info) { this.info = info; this.infoNeu = true; };
  Verbindung.prototype.setzeStart = function (start) { this.start = start; };
  Verbindung.prototype.sende = function (n) { this.ausgang.push(n); };
  Verbindung.prototype.setzeTakt = function (ms) {
    var schneller = ms < this.takt;
    this.takt = ms;
    if (schneller && !this.unterwegs) this.planen(0);
  };

  Verbindung.prototype.sync = function () {
    if (!this.laeuft || this.unterwegs) return;
    if (this.vorSync) this.vorSync();               // z. B. die neueste eigene Lage noch mitnehmen
    var self = this, raus = this.ausgang.splice(0, 12);
    var daten = { aktion: "sync", raum: this.raumId, token: this.token, seit: this.seit, nachrichten: raus };
    var infoGesendet = this.infoNeu;
    if (this.infoNeu) { daten.info = this.info; this.infoNeu = false; }
    if (this.start !== undefined) { daten.start = this.start; }
    var startGesendet = this.start;
    this.unterwegs = true;
    var t0 = Date.now();
    anfrage(daten).then(function (a) {
      self.unterwegs = false;
      if (!self.laeuft) return;
      var t1 = Date.now();
      self.uhr.probe(t0, t1, a.jetzt);
      self.statistik.push(t1 - t0);                  // Laufzeiten für Messungen (letzte 200)
      if (self.statistik.length > 200) self.statistik.shift();
      if (a.fehler === "weg") { self.laeuft = false; self.aufraeumen(); if (self.beiWeg) self.beiWeg(); return; }
      if (a.fehler) throw new Error(a.fehler);
      self.fehlerSeit = 0;
      if (self.start === startGesendet) self.start = undefined;
      self.seit = a.letzte;
      self.zustand = a.raum;
      (a.nachrichten || []).forEach(function (n) { if (self.beiNachricht) self.beiNachricht(n.d); });
      if (self.beiZustand) self.beiZustand(a.raum);
      self.planen(self.ausgang.length ? 30 : self.takt);
    }).catch(function (e) {
      self.unterwegs = false;
      if (!self.laeuft) return;
      // Nichts verlieren: Nachrichten und Info beim nächsten Mal nochmal schicken
      self.ausgang = raus.concat(self.ausgang).slice(-200);
      if (infoGesendet) self.infoNeu = true;
      if (!self.fehlerSeit) self.fehlerSeit = Date.now();
      if (self.beiFehler) self.beiFehler(e, Date.now() - self.fehlerSeit);
      self.planen(Math.min(2000, self.takt * 2));
    });
  };

  Verbindung.prototype.aufraeumen = function () {
    clearTimeout(this.timer);
    window.removeEventListener("pagehide", this.beimSchliessen);
  };

  /* Raum verlassen. still = beim Schließen der Seite (sendBeacon) */
  Verbindung.prototype.verlassen = function (still) {
    if (!this.laeuft && !still) return;
    this.laeuft = false;
    this.aufraeumen();
    var daten = JSON.stringify({ aktion: "verlassen", raum: this.raumId, token: this.token });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(ADRESSE, new Blob([daten], { type: "text/plain" }))) return;
    } catch (e) { /* weiter mit fetch */ }
    try { fetch(ADRESSE, { method: "POST", body: daten, keepalive: true }).catch(function () {}); } catch (e) { /* egal */ }
  };

  /* ---------- Lobby ---------- */
  function liste() {
    return anfrage({ aktion: "liste" }).then(function (a) {
      if (!a || !Array.isArray(a.rennen)) throw new Error((a && a.fehler) || "keine Liste");
      return a.rennen;
    });
  }

  function erstellen(einst, info) {
    return anfrage({ aktion: "erstellen", einst: einst, info: info }).then(function (a) {
      if (!a.raum) throw new Error(a.fehler || "nicht erstellt");
      var v = new Verbindung(a.raum, a.token, "h");
      v.info = info;
      return v;
    });
  }

  function beitreten(raum, info) {
    return anfrage({ aktion: "beitreten", raum: raum, info: info }).then(function (a) {
      if (!a.raum) { var f = new Error(a.fehler || "nicht beigetreten"); f.weg = a.fehler === "weg"; throw f; }
      var v = new Verbindung(a.raum, a.token, "g");
      v.info = info;
      return v;
    });
  }

  FF.Netz = { liste: liste, erstellen: erstellen, beitreten: beitreten, Verbindung: Verbindung };
})();
