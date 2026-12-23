/* ===========================================================================
   Fiete Flitzer – klang.js
   ---------------------------------------------------------------------------
   Alle Töne entstehen live per WebAudio (keine Sound-Dateien nötig):
     • Motor: je Fahrzeug ein eigener Klang (Verbrenner mit Zündtakt,
       Auspuff-Resonanz und Gängen, oder Elektromotor mit Surren und
       Fußgänger-Warnklang), dazu Abroll- und Windgeräusche – siehe unten.
     • Kurze Effekte: Münze, Kanister ("gluck-gluck"), Salto-Fanfare,
       Landung, Ballon-Hilfe, Ziel-Fanfare, Tank-Warnung …
   Bewusst KEINE erschreckenden oder ekligen Geräusche – alles freundlich.

   Sprachausgabe (Vorlesen für Kinder, die noch nicht lesen) läuft über die
   Sprachsynthese des Browsers.

   EIGENE SOUNDS: in spiele() einfach eine Audio-Datei abspielen.
   =========================================================================== */

var FF = globalThis.FF = globalThis.FF || {};

(function () {
  "use strict";

  var ctx = null, master = null, motor = null, dumpf = null;
  var an = true, sprachAn = true;
  /* Handy-Ton (Einstellung „📱 Handy-Ton“, für ältere Android-Handys, z. B. Moto G6):
     Manche Geräte geben über den schnellen WebAudio-Ausgang (AAudio, niedrige Latenz)
     nichts aus, obwohl alles „läuft“. Dann geht der Klang über einen MediaStream in ein
     gewöhnliches <audio>-Element (derselbe Weg wie bei Videos) und der Kontext wird mit
     latencyHint "playback" angelegt (größerer Puffer, anderer Ausgabeweg). */
  var handyTon = false, audioEl = null, streamZiel = null;
  /* Version 42: Der MediaStream-Weg hat auf dem Moto G6 nicht geholfen. Darum spielt der
     Handy-Ton jetzt GANZ OHNE WebAudio-Ausgabe: Jeder Klang wird vorab in einem
     OfflineAudioContext berechnet (braucht keinen Lautsprecher), als WAV-Datei verpackt und
     über gewöhnliche <audio>-Elemente abgespielt – genau wie ein Video oder ein Klingelton.
     Der Motor ist dann eine kurze, nahtlose WAV-Schleife, deren Tonhöhe (playbackRate) und
     Lautstärke der Drehzahl und dem Gas folgen. */
  var wavModus = false, wavCache = {}, wavPool = [], wavMotor = null, wavFehler = "";

  function init() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { ctx = handyTon ? new AC({ latencyHint: "playback" }) : new AC(); } catch (e) { ctx = new AC(); }
      master = ctx.createGain();
      master.gain.value = an ? 0.8 : 0;
      // Tiefpass hinter allem: offen (unhörbar) – unter Wasser klingt alles dumpf
      dumpf = ctx.createBiquadFilter(); dumpf.type = "lowpass"; dumpf.frequency.value = Math.min(20000, ctx.sampleRate * 0.45); dumpf.Q.value = 0.7;
      master.connect(dumpf);
      verbindeAusgang();
    }
    wecke();
  }

  /* Ausgang: direkt an die Lautsprecher oder (Handy-Ton) über ein <audio>-Element */
  function verbindeAusgang() {
    if (!ctx) return;
    try { dumpf.disconnect(); } catch (e) { /* war nicht verbunden */ }
    if (handyTon && ctx.createMediaStreamDestination) {
      if (!streamZiel) streamZiel = ctx.createMediaStreamDestination();
      dumpf.connect(streamZiel);
      if (!audioEl) { audioEl = document.createElement("audio"); audioEl.setAttribute("playsinline", ""); audioEl.autoplay = true; }
      if (audioEl.srcObject !== streamZiel.stream) audioEl.srcObject = streamZiel.stream;
    } else {
      dumpf.connect(ctx.destination);
      if (audioEl) audioEl.pause();
    }
  }

  /* Aufwecken – nur innerhalb einer Berührung/eines Klicks erlaubt der Browser das.
     Wichtig auf Android: „pointerdown“ beim Antippen zählt in Chrome NICHT als
     Nutzer-Geste (erst „touchend“/„click“). Deshalb lauscht unten ein Wächter auf
     diese Ereignisse, bis der Ton wirklich läuft. Dazu ein stiller Mini-Puffer:
     manche Android- und iOS-Versionen geben den Ausgang erst damit frei. */
  function wecke() {
    if (!ctx) return;
    if (ctx.state !== "running" && ctx.resume) {
      try { var p = ctx.resume(); if (p && p.catch) p.catch(function () { /* nächste Geste */ }); } catch (e) { /* egal */ }
    }
    try {
      var q = ctx.createBufferSource(); q.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      q.connect(ctx.destination); q.start(0);
    } catch (e) { /* egal */ }
    if (handyTon && audioEl && audioEl.paused) {
      try { var p2 = audioEl.play(); if (p2 && p2.catch) p2.catch(function () { /* nächste Geste */ }); } catch (e) { /* egal */ }
    }
  }
  function laeuft() { return !!ctx && ctx.state === "running" && (!handyTon || !audioEl || !audioEl.paused); }

  if (typeof document !== "undefined" && document.addEventListener) {
    ["touchend", "click", "keydown", "mousedown"].forEach(function (art) {
      document.addEventListener(art, function () { if (!laeuft()) init(); }, true);
    });
    // zurück aus dem Hintergrund / nach einem Anruf („interrupted“): nächste Geste weckt
    document.addEventListener("visibilitychange", function () { if (!document.hidden && ctx) wecke(); });
  }

  function setzeHandyTon(wert) {
    wert = !!wert;
    wavModus = wert;                 // Handy-Ton = Klänge als WAV über <audio> (siehe oben)
    if (wert === handyTon) return;
    handyTon = false;                // der alte MediaStream-Weg bleibt aus
    var m = motor; if (m) { motor.stopp(); motor = null; }
    wavMotorStopp();
  }

  /* Für den Knopf „🔈 Ton testen“: Zustand in Worten (hilft bei der Fehlersuche) */
  function tonZustand() {
    if (wavModus && !ctx) return "Handy-Ton (WAV) " + (wavFehler ? "Fehler: " + wavFehler : "bereit");
    if (!(window.AudioContext || window.webkitAudioContext)) return "Dieser Browser kann keinen WebAudio-Ton.";
    if (!ctx) return "Ton noch nicht gestartet.";
    var t = "WebAudio: " + ({ running: "läuft", suspended: "angehalten", interrupted: "unterbrochen", closed: "geschlossen" }[ctx.state] || ctx.state) +
            " · " + ctx.sampleRate + " Hz";
    if (ctx.baseLatency) t += " · " + Math.round(ctx.baseLatency * 1000) + " ms";
    t += wavModus ? " · Handy-Ton (WAV) " + (wavFehler ? "Fehler: " + wavFehler : "bereit") : " · direkt";
    return t;
  }

  function setzeAn(wert) {
    an = wert;
    if (master) master.gain.setTargetAtTime(an ? 0.8 : 0, ctx.currentTime, 0.05);
  }

  /* ---------- Bausteine ---------- */
  function ton(frequenz, start, dauer, typ, lautstaerke, zielFrequenz) {
    if (!ctx) return;
    var t = ctx.currentTime + (start || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = typ || "sine";
    o.frequency.setValueAtTime(frequenz, t);
    if (zielFrequenz) o.frequency.exponentialRampToValueAtTime(zielFrequenz, t + dauer);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(lautstaerke || 0.2, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dauer + 0.05);
  }

  var rauschPuffer = null;
  function rauschen(start, dauer, lautstaerke, filterFrequenz) {
    if (!ctx) return;
    if (!rauschPuffer) {
      rauschPuffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      var d = rauschPuffer.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var t = ctx.currentTime + (start || 0);
    var q = ctx.createBufferSource(); q.buffer = rauschPuffer;
    var f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = filterFrequenz || 400;
    var g = ctx.createGain();
    g.gain.setValueAtTime(lautstaerke || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    q.connect(f); f.connect(g); g.connect(master);
    q.start(t); q.stop(t + dauer + 0.05);
  }

  /* =========================================================================
     MOTOR
     Verbrenner – nach dem Puls-Resonator-Prinzip (vgl. Baldan et al. 2015;
     Doerfler & Wyse 2026):
       • Ein Arbeitsspiel (4-Takt: zwei Kurbelwellen-Umdrehungen) wird als
         Wellenform gebaut: je Zylinder ein Auspuff-Druckstoß (schneller
         Anstieg, abklingend), leicht ungleich wie bei echten Motoren
         ("Blubbern"). Per Fourier-Reihe → PeriodicWave. Der Oszillator läuft
         mit der Arbeitsspiel-Frequenz f = n/120 (4-Takt) bzw. n/60 (2-Takt),
         n in U/min; die Zündfrequenz ist f · Zylinderzahl.
       • Auspuffrohr = Kammfilter mit Rückkopplung (Laufzeit ≈ 2·Rohrlänge/c):
         feste Resonanzen, die NICHT mit der Drehzahl wandern – deshalb klingt
         es nach Motor statt nach Synthesizer. Dazu eine Körperresonanz,
         Sättigung unter Last und ein Tiefpass, der mit der Drehzahl öffnet.
       • Verbrennungsrauschen im Takt der Druckstöße (Diesel: "Nageln").
       • Virtuelles Getriebe (FF.Getriebe in fahrt.js, dieselbe Drehzahl
         zeigt der Drehzahlmesser): Gang nach Fahrtempo, Drehzahl aus der
         Raddrehzahl → hörbares Schalten; in der Luft dreht der Motor in den
         Drehzahlbegrenzer. Zufällige Schwankungen je Arbeitsspiel.
     Elektro: leises Motor-Surren (Ton ∝ Drehzahl, gleitet mit der Trägheit
       des Rotors), Getriebe-Heulen, Umrichter-Pfeifen beim Anfahren und unter
       20 km/h ein Warnklang (AVAS, EU 540/2014).
     Fahrgeräusche für alle: Abrollen und Reifenrauschen (nur mit Bodenkontakt)
       und Fahrtwind (∝ v², nur wo es Luft gibt – auf dem Mond bleibt es still).
     Die Klang-Profile stehen in config.js bei jedem Fahrzeug unter "klang".
     ========================================================================= */
  var rauschPuffer2 = {};
  function rauschQuelle(ac) {
    var b = rauschPuffer2[ac.sampleRate];
    if (!b) {
      b = rauschPuffer2[ac.sampleRate] = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      var d = b.getChannelData(0), z = 1;
      for (var i = 0; i < d.length; i++) { z = (z * 16807) % 2147483647; d[i] = z / 1073741823.5 - 1; }
    }
    var q = ac.createBufferSource(); q.buffer = b; q.loop = true;
    return q;
  }

  /* Ein Arbeitsspiel als PeriodicWave (je Fahrzeug einmal berechnet) */
  var wellenCache = typeof WeakMap === "function" ? new WeakMap() : null;
  function zyklusWelle(ac, P) {
    var key = [P.zylinder, P.abkling, P.ungleich, P.v8 ? 1 : 0, P.leerlauf].join("|");
    var proAc = wellenCache && wellenCache.get(ac);
    if (proAc && proAc[key]) return proAc[key];
    var M = 2048, x = new Float32Array(M), n = P.zylinder, z = 4242 + n * 977 + P.leerlauf;
    function zuf() { z = (z * 16807) % 2147483647; return z / 2147483647; }
    for (var k = 0; k < n; k++) {
      var phase = (k + (zuf() - 0.5) * 0.14 * P.ungleich) / n;
      var amp = 1 + (zuf() - 0.5) * 0.9 * P.ungleich;
      if (P.v8) amp *= k % 2 ? 0.78 : 1.18;              // Kreuzebenen-V8: Bänke ungleich → Bollern
      for (var m = 0; m < M; m++) {
        var t = m / M - phase; t -= Math.floor(t); t *= n;   // Zeit seit der Zündung in Zündabständen
        x[m] += amp * (1 - Math.exp(-t * 30)) * Math.exp(-t * P.abkling);
      }
    }
    var N = 220, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
    var cos = new Float32Array(M), sin = new Float32Array(M);
    for (m = 0; m < M; m++) { cos[m] = Math.cos(2 * Math.PI * m / M); sin[m] = Math.sin(2 * Math.PI * m / M); }
    for (var h = 1; h <= N; h++) {
      var a = 0, b = 0;
      for (m = 0; m < M; m++) { var j = (h * m) % M; a += x[m] * cos[j]; b += x[m] * sin[j]; }
      re[h] = a / M; im[h] = b / M;
    }
    var welle = ac.createPeriodicWave(re, im);
    if (wellenCache) { if (!proAc) wellenCache.set(ac, proAc = {}); proAc[key] = welle; }
    return welle;
  }

  function saettigung(staerke) {
    var n = 1024, c = new Float32Array(n), k = staerke;
    for (var i = 0; i < n; i++) { var x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
    return c;
  }

  /* Ein Motor-Klang an einem AudioContext (live oder offline zum Testen).
     P = Klang-Profil aus config.js, ziel = Ausgang (GainNode). */
  function Motor(ac, ziel, P) {
    this.ac = ac; this.P = P;
    this.bus = ac.createGain(); this.bus.gain.value = 1; this.bus.connect(ziel);
    this.quellen = [];
    this.rpm = 0; this.t0 = ac.currentTime;
    this.zz = 99991;
    if (P.art === "elektro") this.baueElektro(); else if (P.brenner) this.baueBrenner(); else if (P.art === "turbine") this.baueTurbine();
    else if (P.art === "propeller") this.bauePropeller();
    else if (P.art === "wasser") this.baueWasser();
    else if (P.art === "zauber") this.baueZauber();
    else if (P.art === "dampf") this.baueDampf(); else this.baueVerbrenner();
    this.baueFahrgeraeusch();
  }
  Motor.prototype.zufall = function () { this.zz = (this.zz * 16807) % 2147483647; return this.zz / 2147483647; };
  Motor.prototype.starte = function (q) { q.start(); this.quellen.push(q); return q; };

  Motor.prototype.baueVerbrenner = function () {
    var ac = this.ac, P = this.P;
    var osc = ac.createOscillator(); osc.setPeriodicWave(zyklusWelle(ac, P)); osc.frequency.value = 5;
    var vor = ac.createGain(); vor.gain.value = 1;
    var form = ac.createWaveShaper(); form.curve = saettigung(2.2); form.oversample = "2x";
    var rohrEin = ac.createGain();
    var rohr = ac.createDelay(0.05); rohr.delayTime.value = P.rohr;
    var rueck = ac.createGain(); rueck.gain.value = P.rueck;
    var hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 32;
    var koerper = ac.createBiquadFilter(); koerper.type = "peaking"; koerper.frequency.value = P.koerper; koerper.Q.value = 1.1; koerper.gain.value = 7;
    var tp = ac.createBiquadFilter(); tp.type = "lowpass"; tp.frequency.value = 800; tp.Q.value = 0.8;
    var laut = ac.createGain(); laut.gain.value = 0;
    osc.connect(vor); vor.connect(form); form.connect(rohrEin);
    rohrEin.connect(rohr); rohr.connect(rueck); rueck.connect(rohrEin);
    rohrEin.connect(hp); hp.connect(koerper); koerper.connect(tp); tp.connect(laut); laut.connect(this.bus);

    // Verbrennungsrauschen, im Takt der Druckstöße moduliert (Diesel: Nageln)
    var rq = rauschQuelle(ac);
    var rbp = ac.createBiquadFilter(); rbp.type = "bandpass"; rbp.frequency.value = P.diesel > 0.4 ? 2600 : 1500; rbp.Q.value = 0.9;
    var rg = ac.createGain(); rg.gain.value = 0;
    var am = ac.createGain(); am.gain.value = 0;
    rq.connect(rbp); rbp.connect(rg); rg.connect(rohrEin);
    osc.connect(am); am.connect(rg.gain);

    // Tiefe Grundschwingung für "Wumms" (Zündfrequenz, beim V8 die halbe)
    var sub = ac.createOscillator(); sub.type = "sine"; sub.frequency.value = 20;
    var subG = ac.createGain(); subG.gain.value = 0;
    sub.connect(subG); subG.connect(laut);

    // Anlasser (nur kurz beim Start)
    var anl = ac.createOscillator(); anl.type = "sawtooth"; anl.frequency.value = 95;
    var anlTp = ac.createBiquadFilter(); anlTp.type = "lowpass"; anlTp.frequency.value = 900;
    var anlG = ac.createGain(); anlG.gain.value = 0;
    anl.connect(anlTp); anlTp.connect(anlG); anlG.connect(this.bus);
    var t = ac.currentTime;
    anlG.gain.setValueAtTime(0, t);
    anlG.gain.linearRampToValueAtTime(0.035, t + 0.05);
    anlG.gain.setValueAtTime(0.035, t + 0.42);
    anlG.gain.linearRampToValueAtTime(0, t + 0.5);
    anl.frequency.setValueAtTime(70, t); anl.frequency.linearRampToValueAtTime(115, t + 0.45);
    anl.start(t); anl.stop(t + 0.55);

    [osc, rq, sub].forEach(this.starte, this);
    this.v = { osc: osc, vor: vor, tp: tp, laut: laut, rg: rg, am: am, sub: sub, subG: subG };
  };

  Motor.prototype.baueElektro = function () {
    var ac = this.ac, P = this.P;
    var surr = ac.createOscillator(); surr.type = "sine";
    var heul = ac.createOscillator(); heul.type = "triangle";
    var pwm = ac.createOscillator(); pwm.type = "square";
    var pwmBp = ac.createBiquadFilter(); pwmBp.type = "bandpass"; pwmBp.Q.value = 7; pwmBp.frequency.value = 2400;
    var gS = ac.createGain(), gH = ac.createGain(), gP = ac.createGain();
    [gS, gH, gP].forEach(function (g) { g.gain.value = 0; });
    var hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 50;
    surr.connect(gS); heul.connect(gH); pwm.connect(pwmBp); pwmBp.connect(gP);
    gS.connect(hp); gH.connect(hp); gP.connect(hp); hp.connect(this.bus);
    // Leises Wabern (Mondmobil: "Weltraum"-Klang)
    var lfo = ac.createOscillator(); lfo.frequency.value = P.weltraum ? 5.5 : 0.7;
    var lfoG = ac.createGain(); lfoG.gain.value = P.weltraum ? 30 : 6;   // Cent
    lfo.connect(lfoG); lfoG.connect(surr.detune); lfoG.connect(heul.detune);
    // AVAS: zwei weiche Töne (Quinte) mit Tremolo, nur langsam unterwegs
    var a1 = ac.createOscillator(), a2 = ac.createOscillator(); a1.type = a2.type = "sine";
    a1.frequency.value = P.avasTon; a2.frequency.value = P.avasTon * 1.5;
    var aG = ac.createGain(); aG.gain.value = 0;
    var trem = ac.createOscillator(); trem.frequency.value = 3.2;
    var tremG = ac.createGain(); tremG.gain.value = 0;
    trem.connect(tremG); tremG.connect(aG.gain);
    a1.connect(aG); a2.connect(aG); aG.connect(this.bus);
    // Einschalt-Klang ("Bereit!")
    var t = ac.currentTime;
    var ein = ac.createOscillator(), einG = ac.createGain(); ein.type = "sine";
    ein.frequency.setValueAtTime(P.avasTon * 0.75, t); ein.frequency.exponentialRampToValueAtTime(P.avasTon * 2, t + 0.35);
    einG.gain.setValueAtTime(0.0001, t); einG.gain.exponentialRampToValueAtTime(0.06, t + 0.04); einG.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    ein.connect(einG); einG.connect(this.bus); ein.start(t); ein.stop(t + 0.55);
    [surr, heul, pwm, lfo, a1, a2, trem].forEach(this.starte, this);
    this.v = { surr: surr, heul: heul, pwm: pwm, gS: gS, gH: gH, gP: gP, aG: aG, a1: a1, a2: a2, tremG: tremG };
    if (P.brennstoffzelle) {
      // Brennstoffzelle: der Luft-Kompressor heult mit der Last hoch (Rauschen + hoher Ton),
      // beim Gaswegnehmen zischt das Ablassventil („Pssst“)
      var kq = rauschQuelle(ac), kbp = ac.createBiquadFilter(); kbp.type = "bandpass"; kbp.Q.value = 1.4; kbp.frequency.value = 1500;
      var kG = ac.createGain(); kG.gain.value = 0;
      var kt = ac.createOscillator(); kt.type = "sine"; kt.frequency.value = 2400;
      var ktG = ac.createGain(); ktG.gain.value = 0;
      kq.connect(kbp); kbp.connect(kG); kG.connect(this.bus); kt.connect(ktG); ktG.connect(this.bus);
      this.starte(kq); this.starte(kt);
      this.v.kbp = kbp; this.v.kG = kG; this.v.kt = kt; this.v.ktG = ktG; this.kompr = 0; this.gasAlt = 0;
    }
  };

  /* Flugzeugturbine (Turbinen-Sofa): hohes Jaulen der Welle, das mit der Drehzahl
     steigt (zwei Töne, leicht verstimmt), Fauchen des Abgasstrahls (Bandpass-Rauschen,
     ∝ Drehzahl²) und tiefes Grollen. Die Drehzahl kommt aus fahrt.turbinenLauf. */
  Motor.prototype.baueTurbine = function () {
    var ac = this.ac;
    var j1 = ac.createOscillator(), j2 = ac.createOscillator(); j1.type = "sine"; j2.type = "triangle";
    var gJ = ac.createGain(); gJ.gain.value = 0;
    j1.connect(gJ); j2.connect(gJ); gJ.connect(this.bus);
    var q = rauschQuelle(ac);
    var bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.7; bp.frequency.value = 500;
    var gF = ac.createGain(); gF.gain.value = 0;
    var tp = ac.createBiquadFilter(); tp.type = "lowpass"; tp.frequency.value = 140;
    var gG = ac.createGain(); gG.gain.value = 0;
    q.connect(bp); bp.connect(gF); gF.connect(this.bus);
    q.connect(tp); tp.connect(gG); gG.connect(this.bus);
    [j1, j2, q].forEach(this.starte, this);
    this.v = { j1: j1, j2: j2, gJ: gJ, bp: bp, gF: gF, gG: gG };
  };
  Motor.prototype.setzeTurbine = function (z, gt, t) {
    var P = this.P, V = this.v, L = P.lautstaerke || 1;
    var rel = z.laeuft ? Math.max(0, Math.min(1, (gt.rpm - P.leerlauf) / (P.max - P.leerlauf))) : 0;
    var an = z.laeuft ? 1 : Math.max(0, gt.rpm / P.max);
    V.j1.frequency.setTargetAtTime(500 + 3600 * Math.max(rel, 0.05), t, 0.05);
    V.j2.frequency.setTargetAtTime((500 + 3600 * Math.max(rel, 0.05)) * 1.51, t, 0.05);
    V.gJ.gain.setTargetAtTime(L * an * (0.006 + 0.012 * rel), t, 0.08);
    V.bp.frequency.setTargetAtTime(400 + 1400 * rel, t, 0.1);
    V.gF.gain.setTargetAtTime(L * an * (0.015 + 0.16 * rel * rel), t, 0.1);
    V.gG.gain.setTargetAtTime(L * an * 0.12 * rel, t, 0.1);
  };

  /* Gasbrenner (Fietes Feuerkutsche, Version 49): Fauchen einer großen Flamme statt einer
     Turbine. Drei Rauschanteile: das Fauchen (Bandpass, mit der Flamme lauter und heller),
     tiefes Brodeln der Verbrennung (Tiefpass) und das Zischen des Gasstrahls (Hochpass).
     Ein zweites, langsames Rauschen (Tiefpass ≈ 7 Hz) lässt die Flamme unregelmäßig flackern.
     Ohne Gas ist alles still; beim Gasgeben klickt der Piezo-Zünder zweimal, dann zündet die
     Flamme mit einem dumpfen „Wumm“ (zuenden). Stärke = fahrt.turbinenLauf (gt.rf, 0…1). */
  Motor.prototype.baueBrenner = function () {
    var ac = this.ac;
    var q = rauschQuelle(ac);
    var bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.55; bp.frequency.value = 400;
    var tpF = ac.createBiquadFilter(); tpF.type = "lowpass"; tpF.frequency.value = 2200;
    var gF = ac.createGain(); gF.gain.value = 0;
    q.connect(bp); bp.connect(tpF); tpF.connect(gF); gF.connect(this.bus);
    var tpB = ac.createBiquadFilter(); tpB.type = "lowpass"; tpB.frequency.value = 110; tpB.Q.value = 1.2;
    var gB = ac.createGain(); gB.gain.value = 0;
    q.connect(tpB); tpB.connect(gB); gB.connect(this.bus);
    var hpZ = ac.createBiquadFilter(); hpZ.type = "highpass"; hpZ.frequency.value = 3500;
    var gZ = ac.createGain(); gZ.gain.value = 0;
    q.connect(hpZ); hpZ.connect(gZ); gZ.connect(this.bus);
    // Flackern: eigenes, langsam abgespieltes Rauschen moduliert Fauchen und Brodeln
    var fq = rauschQuelle(ac); fq.playbackRate.value = 0.37;
    var ftp = ac.createBiquadFilter(); ftp.type = "lowpass"; ftp.frequency.value = 7;
    var fG = ac.createGain(), fGB = ac.createGain(); fG.gain.value = 0; fGB.gain.value = 0;
    fq.connect(ftp); ftp.connect(fG); fG.connect(gF.gain); ftp.connect(fGB); fGB.connect(gB.gain);
    [q, fq].forEach(this.starte, this);
    this.v = { bp: bp, tpF: tpF, gF: gF, gB: gB, tpB: tpB, gZ: gZ, fG: fG, fGB: fGB };
    this.flamme = 0; this.ausSeit = 9;
  };
  Motor.prototype.zuenden = function (t, L) {
    var ac = this.ac, bus = this.bus;
    [0, 0.07].forEach(function (d) {                                // Piezo-Zünder: „Tick-tick“
      var o = ac.createOscillator(), g = ac.createGain(); o.type = "square"; o.frequency.value = 2600;
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.05 * L, t + d + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.018);
      o.connect(g); g.connect(bus); o.start(t + d); o.stop(t + d + 0.03);
    });
    var t1 = t + 0.12;                                              // „Wumm“: das Gas entzündet sich
    var q = rauschQuelle(ac), tp = ac.createBiquadFilter(), gq = ac.createGain();
    tp.type = "lowpass"; tp.Q.value = 0.9;
    tp.frequency.setValueAtTime(2400, t1); tp.frequency.exponentialRampToValueAtTime(220, t1 + 0.4);
    gq.gain.setValueAtTime(0.0001, t1); gq.gain.exponentialRampToValueAtTime(0.42 * L, t1 + 0.025); gq.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.5);
    q.connect(tp); tp.connect(gq); gq.connect(bus); q.start(t1, Math.random()); q.stop(t1 + 0.55);
    var o2 = ac.createOscillator(), g2 = ac.createGain(); o2.type = "sine";
    o2.frequency.setValueAtTime(95, t1); o2.frequency.exponentialRampToValueAtTime(40, t1 + 0.3);
    g2.gain.setValueAtTime(0.0001, t1); g2.gain.exponentialRampToValueAtTime(0.35 * L, t1 + 0.02); g2.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.35);
    o2.connect(g2); g2.connect(bus); o2.start(t1); o2.stop(t1 + 0.4);
    return t1;
  };
  Motor.prototype.setzeBrenner = function (z, gt, t) {
    var P = this.P, V = this.v, L = P.lautstaerke || 1, dt = Math.min(0.1, z.dt || 1 / 60);
    var rel = z.laeuft ? Math.max(0, Math.min(1, gt.rf || 0)) : 0;
    var an = rel > 0.03;
    if (!an) { this.ausSeit += dt; this.zuendung = 0; }
    else if (this.ausSeit > 0.25) { this.zuendung = this.zuenden(t, L); this.ausSeit = 0; }   // nach einer Pause neu zünden
    else this.ausSeit = 0;
    var ab = this.zuendung && t < this.zuendung ? this.zuendung : t; // bis zum Wumm bleibt es still
    var f = an ? 0.25 + 0.75 * rel : 0;
    if (ab > t) { V.gF.gain.setTargetAtTime(0, t, 0.02); V.gB.gain.setTargetAtTime(0, t, 0.02); V.gZ.gain.setTargetAtTime(an ? 0.012 * L : 0, t, 0.02); }
    else {
      V.gF.gain.setTargetAtTime(L * f * (0.13 + 0.2 * rel), t, an ? 0.06 : 0.05);
      V.gB.gain.setTargetAtTime(L * f * (0.16 + 0.16 * rel), t, an ? 0.08 : 0.05);
      V.gZ.gain.setTargetAtTime(L * f * (0.008 + 0.02 * rel), t, 0.06);
    }
    V.fG.gain.setTargetAtTime(L * f * (0.08 + 0.22 * rel), t, 0.1);  // Flackern: tiefer, je größer die Flamme
    V.fGB.gain.setTargetAtTime(L * f * (0.1 + 0.25 * rel), t, 0.1);
    V.bp.frequency.setTargetAtTime(260 + 900 * rel, t, 0.1);
    V.tpF.frequency.setTargetAtTime(1400 + 2400 * rel, t, 0.1);
    V.tpB.frequency.setTargetAtTime(80 + 90 * rel, t, 0.1);
  };

  /* Alter Holzpropeller (Schnee-Schlitten): Jedes Blatt, das vorbeiwischt, drückt einen
     Luftstoß – das typische „Wop-wop-wop“. Rauschen (Tiefpass) wird mit der Blattfrequenz
     f_B = Blätter · Drehzahl/60 moduliert, dazu ein weicher Brummton bei f_B und ein kleiner
     knatternder Einzylinder (Sägezahn mit Tiefpass, Zündfrequenz = Drehzahl/60).
     Holz klingt weicher als Metall: Rauschen nur bis ≈ 700 Hz. Drehzahl aus fahrt.turbinenLauf. */
  Motor.prototype.bauePropeller = function () {
    var ac = this.ac;
    var q = rauschQuelle(ac);
    var tp = ac.createBiquadFilter(); tp.type = "lowpass"; tp.frequency.value = 350; tp.Q.value = 0.8;
    var am = ac.createGain(); am.gain.value = 0;                     // wird von der Blatt-Schwingung moduliert
    var lfo = ac.createOscillator(); lfo.type = "sine"; lfo.frequency.value = 10;
    var lfoG = ac.createGain(); lfoG.gain.value = 0;
    lfo.connect(lfoG); lfoG.connect(am.gain);
    var gW = ac.createGain(); gW.gain.value = 1;
    q.connect(tp); tp.connect(am); am.connect(gW); gW.connect(this.bus);
    var br = ac.createOscillator(); br.type = "triangle"; br.frequency.value = 20;   // Brummen bei f_B
    var gB = ac.createGain(); gB.gain.value = 0; br.connect(gB); gB.connect(this.bus);
    var mo = ac.createOscillator(); mo.type = "sawtooth"; mo.frequency.value = 15;  // kleiner Motor
    var mtp = ac.createBiquadFilter(); mtp.type = "lowpass"; mtp.frequency.value = 600; mtp.Q.value = 1.5;
    var gM = ac.createGain(); gM.gain.value = 0; mo.connect(mtp); mtp.connect(gM); gM.connect(this.bus);
    [q, lfo, br, mo].forEach(this.starte, this);
    this.v = { tp: tp, am: am, lfo: lfo, lfoG: lfoG, br: br, gB: gB, mo: mo, mtp: mtp, gM: gM };
  };
  Motor.prototype.setzePropeller = function (z, gt, t) {
    var P = this.P, V = this.v, L = P.lautstaerke || 1, n = P.blaetter || 2;
    var rpm = Math.max(0, gt.rpm), rel = z.laeuft ? Math.max(0, Math.min(1, (rpm - P.leerlauf) / (P.max - P.leerlauf))) : 0;
    var an = z.laeuft ? 1 : Math.max(0, rpm / P.max);
    var fB = Math.max(4, n * rpm / 60);                               // Blattfrequenz [Hz]
    V.lfo.frequency.setTargetAtTime(fB, t, 0.06);
    V.br.frequency.setTargetAtTime(fB, t, 0.06);
    V.mo.frequency.setTargetAtTime(Math.max(8, rpm / 60) * 2, t, 0.05);
    V.tp.frequency.setTargetAtTime(260 + 450 * rel, t, 0.1);
    var wop = L * an * (0.05 + 0.3 * rel);                            // Stärke der Luftstöße
    V.am.gain.setTargetAtTime(wop * 0.55, t, 0.08);                   // Grundpegel …
    V.lfoG.gain.setTargetAtTime(wop * 0.5, t, 0.08);                  // … plus Wop-Modulation
    V.gB.gain.setTargetAtTime(L * an * (0.02 + 0.05 * rel), t, 0.1);
    V.mtp.frequency.setTargetAtTime(400 + 700 * rel, t, 0.1);
    V.gM.gain.setTargetAtTime(L * an * (0.012 + 0.02 * rel), t, 0.1);
  };

 /* Badewanne: Rauschen des Wasserstrahls (Bandpass, wird mit dem Strahl lauter und heller)
     und ein Gluckern im Abfluss (Rauschen mit langsam wechselnder Resonanz, moduliert). */
  Motor.prototype.baueWasser = function () {
    var ac = this.ac, q = rauschQuelle(ac);
    var bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1500; bp.Q.value = 0.6;
    var gS = ac.createGain(); gS.gain.value = 0;
    q.connect(bp); bp.connect(gS); gS.connect(this.bus);
    var res = ac.createBiquadFilter(); res.type = "bandpass"; res.frequency.value = 420; res.Q.value = 9;
    var gG = ac.createGain(); gG.gain.value = 0;
    var lfo = ac.createOscillator(); lfo.frequency.value = 7; var lfoG = ac.createGain(); lfoG.gain.value = 0;
    lfo.connect(lfoG); lfoG.connect(gG.gain);
    var lfo2 = ac.createOscillator(); lfo2.frequency.value = 2.3; var lfo2G = ac.createGain(); lfo2G.gain.value = 160;
    lfo2.connect(lfo2G); lfo2G.connect(res.frequency);
    q.connect(res); res.connect(gG); gG.connect(this.bus);
    [q, lfo, lfo2].forEach(this.starte, this);
    this.v = { bp: bp, gS: gS, gG: gG, lfoG: lfoG, lfo: lfo };
  };
  Motor.prototype.setzeWasser = function (z, gt, t) {
    var P = this.P, V = this.v, L = P.lautstaerke || 1;
    var s = z.probe ? Math.min(1, z.drehzahl || 0) * (z.gas ? 1 : 0.2) : (gt.rf || 0);
    var an = z.laeuft ? 1 : 0;
    V.bp.frequency.setTargetAtTime(900 + 1600 * s, t, 0.1);
    V.gS.gain.setTargetAtTime(L * an * 0.22 * s, t, 0.08);
    V.lfo.frequency.setTargetAtTime(5 + 6 * s, t, 0.2);
    V.gG.gain.setTargetAtTime(L * an * (0.05 + 0.25 * s), t, 0.1);
    V.lfoG.gain.setTargetAtTime(L * an * (0.05 + 0.25 * s), t, 0.1);
  };

  /* Fliegender Teppich: ein warmer, schwebender Zauberklang – zwei leicht verstimmte
     Dreiecksschwingungen im Quintabstand (Schwebung ≈ 1,5 Hz), die mit dem Zauberwind
     höher und lauter werden, dazu ein luftiges Rauschen (Hochpass) und ein langsames Tremolo
     wie ein flatterndes Tuch. */
  Motor.prototype.baueZauber = function () {
    var ac = this.ac;
    var o1 = ac.createOscillator(); o1.type = "triangle"; o1.frequency.value = 220;
    var o2 = ac.createOscillator(); o2.type = "triangle"; o2.frequency.value = 331.5;
    var o3 = ac.createOscillator(); o3.type = "sine"; o3.frequency.value = 440;
    var gT = ac.createGain(); gT.gain.value = 0;
    var trem = ac.createOscillator(); trem.frequency.value = 3.2; var tremG = ac.createGain(); tremG.gain.value = 0;
    trem.connect(tremG); tremG.connect(gT.gain);
    [o1, o2, o3].forEach(function (o) { o.connect(gT); });
    var tp = ac.createBiquadFilter(); tp.type = "lowpass"; tp.frequency.value = 1200;
    gT.connect(tp); tp.connect(this.bus);
    var q = rauschQuelle(ac);
    var hp = ac.createBiquadFilter(); hp.type = "bandpass"; hp.frequency.value = 2500; hp.Q.value = 0.5;
    var gR = ac.createGain(); gR.gain.value = 0;
    q.connect(hp); hp.connect(gR); gR.connect(this.bus);
    [o1, o2, o3, trem, q].forEach(this.starte, this);
    this.v = { o1: o1, o2: o2, o3: o3, gT: gT, tremG: tremG, trem: trem, tp: tp, hp: hp, gR: gR };
  };
  Motor.prototype.setzeZauber = function (z, gt, t) {
    var P = this.P, V = this.v, L = P.lautstaerke || 1;
    var s = z.probe ? Math.min(1, z.drehzahl || 0) * (z.gas ? 1 : 0.25) : Math.max(0, Math.min(1, gt.rf || 0));
    var an = z.laeuft ? 1 : 0, f = 220 * (1 + 0.5 * s);
    V.o1.frequency.setTargetAtTime(f, t, 0.15);
    V.o2.frequency.setTargetAtTime(f * 1.5 + 1.5, t, 0.15);
    V.o3.frequency.setTargetAtTime(f * 2 - 0.8, t, 0.15);
    V.tp.frequency.setTargetAtTime(700 + 1500 * s, t, 0.15);
    var pegel = L * an * (0.025 + 0.05 * s);
    V.gT.gain.setTargetAtTime(pegel, t, 0.12);
    V.tremG.gain.setTargetAtTime(pegel * 0.45, t, 0.12);
    V.trem.frequency.setTargetAtTime(2.5 + 4 * s, t, 0.2);
    V.hp.frequency.setTargetAtTime(1800 + 2400 * s, t, 0.15);
    V.gR.gain.setTargetAtTime(L * an * (0.01 + 0.07 * s), t, 0.1);
  };

  /* Dampf-Lok: „Tschu-tschu" – jeder Kolbenhub stößt Dampf aus dem Schornstein. Bei
     zwei doppelt wirkenden Zylindern sind das 4 Stöße je Radumdrehung, also
     f = 4 · v / (2π · r). Jeder Stoß ist ein kurzer Rauschimpuls (Bandpass, dazu ein
     dumpfer Anteil), betont im Takt TSCHU-tschu-TSCHU-tschu. Dazu leises Zischen
     (Sicherheitsventil, beim Gasgeben lauter) und beim Start ein Pfiff. */
  Motor.prototype.baueDampf = function () {
    var ac = this.ac, P = this.P;
    var q = rauschQuelle(ac);
    var hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 250;
    var bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1100; bp.Q.value = 0.7;
    var gC = ac.createGain(); gC.gain.value = 0;
    q.connect(hp); hp.connect(bp); bp.connect(gC); gC.connect(this.bus);
    var tp = ac.createBiquadFilter(); tp.type = "lowpass"; tp.frequency.value = 220;
    var gT = ac.createGain(); gT.gain.value = 0;
    q.connect(tp); tp.connect(gT); gT.connect(this.bus);
    var zh = ac.createBiquadFilter(); zh.type = "highpass"; zh.frequency.value = 3500;
    var gZ = ac.createGain(); gZ.gain.value = 0;
    q.connect(zh); zh.connect(gZ); gZ.connect(this.bus);
    this.starte(q);
    this.v = { gC: gC, gT: gT, gZ: gZ, bp: bp };
    this.dampfTakt = 0; this.naechsterStoss = null;
    if (P.pfiff !== false) this.pfeife(0.15);
  };

  /* Pfiff der Dampf-Lok (zwei Töne, kleine Terz, mit leichtem Vibrato) */
  Motor.prototype.pfeife = function (verz) {
    var ac = this.ac, t = ac.currentTime + (verz || 0), L = this.P.lautstaerke || 1;
    var g = ac.createGain(); g.gain.value = 0; g.connect(this.bus);
    var vib = ac.createOscillator(), vibG = ac.createGain(); vib.frequency.value = 6; vibG.gain.value = 9;
    vib.connect(vibG);
    [740, 880].forEach(function (f) {
      var o = ac.createOscillator(); o.type = "triangle"; o.frequency.value = f;
      vibG.connect(o.detune); o.connect(g); o.start(t); o.stop(t + 1.0);
    });
    vib.start(t); vib.stop(t + 1.0);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03 * L, t + 0.06);
    g.gain.setValueAtTime(0.03 * L, t + 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
  };

  Motor.prototype.setzeDampf = function (z, tempo, gas, t, dt) {
    var P = this.P, V = this.v, L = P.lautstaerke || 1;
    var rate = z.laeuft ? 4 * tempo / (2 * Math.PI * (P.rad || 0.42)) : 0;     // Dampfstöße pro Sekunde
    if (z.laeuft && !z.probe && gas > 0.05 && rate < 1.2) rate = 1.2 * gas;    // Anfahren: die ersten Stöße
    if (z.probe) rate = gas > 0 ? 2 + 8 * Math.min(1, z.drehzahl || 0) : 0;   // Garage: im Stand „anfahren“
    V.gZ.gain.setTargetAtTime(z.laeuft ? L * (0.004 + 0.01 * gas * Math.max(0, 1 - tempo / 6)) : 0, t, 0.1);
    if (rate < 0.3) { this.naechsterStoss = null; return; }
    var abst = 1 / rate, dauer = Math.min(0.17, 0.8 * abst);
    if (this.naechsterStoss === null || this.naechsterStoss < t) this.naechsterStoss = t + 0.01;
    V.bp.frequency.setTargetAtTime(900 + 25 * Math.min(rate, 30), t, 0.1);
    var last = z.probe ? 0.3 + 0.6 * gas : gas;
    while (this.naechsterStoss < t + dt + 0.04) {
      var ts = this.naechsterStoss, betont = this.dampfTakt % 2 === 0 ? 1 : 0.6;
      var spitze = L * (0.05 + 0.2 * last) * betont * (rate > 14 ? 0.75 : 1);
      V.gC.gain.setValueAtTime(0.0001, ts);
      V.gC.gain.linearRampToValueAtTime(spitze, ts + 0.008);
      V.gC.gain.exponentialRampToValueAtTime(0.0001, ts + dauer);
      V.gT.gain.setValueAtTime(0.0001, ts);
      V.gT.gain.linearRampToValueAtTime(spitze * 1.6, ts + 0.01);
      V.gT.gain.exponentialRampToValueAtTime(0.0001, ts + dauer * 0.8);
      this.dampfTakt++;
      this.naechsterStoss += abst;
    }
  };

  Motor.prototype.baueFahrgeraeusch = function () {
    var ac = this.ac;
    var q = rauschQuelle(ac);
    var rTp = ac.createBiquadFilter(); rTp.type = "lowpass"; rTp.frequency.value = 200; rTp.Q.value = 0.5;
    var rG = ac.createGain(); rG.gain.value = 0;
    // Reifen auf der Straße: breites Rauschen um 1 kHz (beim E-Auto das lauteste Fahrgeräusch)
    var pBp = ac.createBiquadFilter(); pBp.type = "bandpass"; pBp.frequency.value = 900; pBp.Q.value = 0.45;
    var pG = ac.createGain(); pG.gain.value = 0;
    var wBp = ac.createBiquadFilter(); wBp.type = "bandpass"; wBp.frequency.value = 600; wBp.Q.value = 0.6;
    var wG = ac.createGain(); wG.gain.value = 0;
    q.connect(rTp); rTp.connect(rG); rG.connect(this.bus);
    q.connect(pBp); pBp.connect(pG); pG.connect(this.bus);
    q.connect(wBp); wBp.connect(wG); wG.connect(this.bus);
    this.starte(q);
    this.f = { rTp: rTp, rG: rG, pBp: pBp, pG: pG, wBp: wBp, wG: wG };
  };

  /* z = { drehzahl (Raddrehzahl/Höchstdrehzahl), gas (Motorlast 0..1, auch rückwärts),
           bremse, rueckwaerts, laeuft, tempo [m/s], vmax [m/s], boden (Räder am Boden),
           luft (Luft vorhanden), getriebe (FF.Getriebe der Fahrt – dieselbe Drehzahl wie
           der Drehzahlmesser; fehlt es, rechnet der Klang selbst), probe (Garage: Leerlauf
           ohne Gang), stumm, dt [s] } */
  Motor.prototype.setze = function (z) {
    var ac = this.ac, t = ac.currentTime, P = this.P, dt = Math.min(0.1, z.dt || 1 / 60);
    this.bus.gain.setTargetAtTime(z.stumm ? 0 : 1, t, 0.04);
    if (z.stumm) return;
    var tempo = Math.max(0, z.tempo || 0), vmax = z.vmax || 15;
    var r = Math.max(0, z.drehzahl || 0), v = tempo / vmax;
    var gas = z.laeuft ? (z.gas || 0) : 0;

    // Fahrgeräusche
    var ab = P.abrollen || 1;
    this.f.rG.gain.setTargetAtTime(z.boden ? 0.05 * Math.min(1, tempo / 14) * ab : 0, t, 0.08);
    this.f.rTp.frequency.setTargetAtTime(170 + 32 * tempo, t, 0.1);
    this.f.pG.gain.setTargetAtTime(z.boden ? 0.02 * Math.min(1, tempo / 18) * ab : 0, t, 0.08);
    this.f.pBp.frequency.setTargetAtTime(650 + 18 * tempo, t, 0.1);
    this.f.wG.gain.setTargetAtTime(z.luft === false ? 0 : 0.04 * Math.min(1, Math.pow(tempo / 24, 2)), t, 0.15);
    this.f.wBp.frequency.setTargetAtTime(380 + 48 * tempo, t, 0.15);

    // Getriebe: aus der Fahrt (dieselbe Drehzahl wie der Drehzahlmesser), sonst ein eigenes
    var gt = z.probe ? this.leerlaufGetriebe(r, dt)
           : z.getriebe || (this.getriebe = this.getriebe || new FF.Getriebe(P)).schritt(r, v, gas, z.boden, z.laeuft, dt);
    if (P.art === "elektro") return this.setzeElektro(z, gt, tempo, gas, t, dt);
    if (P.brenner) return this.setzeBrenner(z, gt, t);
    if (P.art === "turbine") return this.setzeTurbine(z, gt, t);
    if (P.art === "propeller") return this.setzePropeller(z, gt, t);
    if (P.art === "wasser") return this.setzeWasser(z, gt, t);
    if (P.art === "zauber") return this.setzeZauber(z, gt, t);
    if (P.art === "dampf") return this.setzeDampf(z, tempo, gas, t, dt);

    var abgeregelt = gt.begrenzer && Math.sin(t * 2 * Math.PI * 12) < 0;   // Begrenzer unterbricht die Zündung
    var last = gt.schalten ? gas * 0.45 : (abgeregelt ? gas * 0.3 : gas);

    var seitStart = t - this.t0, ziel;
    if (!z.laeuft) ziel = gt.rpm;
    else if (seitStart < 0.45) ziel = 230;                        // Anlasser dreht den Motor durch
    else if (seitStart < 0.75) ziel = P.leerlauf * 1.7;           // springt an: kurz hochdrehen
    else ziel = gt.rpm * (abgeregelt ? 0.95 : 1);
    this.rpm += (ziel - this.rpm) * Math.min(1, dt * (seitStart < 0.75 ? P.traegheit : 40));
    var rpm = Math.max(0, this.rpm);
    var fZyklus = rpm / (P.takte === 2 ? 60 : 120);
    var fZuend = fZyklus * P.zylinder;
    var V = this.v, rel = Math.max(0, Math.min(1, (rpm - P.leerlauf) / (P.max - P.leerlauf)));

    // Unruhe und Lautstärke schwanken von Arbeitsspiel zu Arbeitsspiel (im Leerlauf mehr) –
    // neu ausgewürfelt wird je Arbeitsspiel, nicht je Bild (sonst hinge es von der Bildrate ab)
    this.zyklus = (this.zyklus || 0) + fZyklus * dt;
    if (this.zyklus >= 1 || this.unruheWert === undefined) {
      this.zyklus %= 1;
      this.unruheWert = this.zufall() - 0.5;
      this.lautWert = this.zufall() - 0.5;
    }
    V.osc.frequency.setTargetAtTime(Math.max(1, fZyklus), t, 0.012);
    V.osc.detune.setTargetAtTime(this.unruheWert * 2 * P.unruhe * (1.6 - rel), t, 0.02);
    V.sub.frequency.setTargetAtTime(Math.max(1, P.v8 ? fZuend / 2 : fZuend), t, 0.015);
    V.vor.gain.setTargetAtTime(0.55 + 1.9 * last, t, 0.03);
    V.tp.frequency.setTargetAtTime(Math.min(9000, P.hell * (520 + 2900 * Math.pow(rel, 0.8) + 1700 * last)), t, 0.04);
    var laut = rpm < 60 ? 0 : P.lautstaerke * (0.45 + 0.55 * last) * (0.65 + 0.35 * rel);
    laut *= 1 + this.lautWert * 0.14 * (1.3 - rel);
    if (seitStart < 0.45 && z.laeuft) laut *= 0.35;
    if (!z.laeuft) laut *= Math.min(1, rpm / P.leerlauf);
    V.laut.gain.setTargetAtTime(0.045 * laut, t, gt.schalten ? 0.015 : 0.035);
    V.subG.gain.setTargetAtTime(0.5 * laut * (P.v8 ? 1.3 : P.diesel > 0.4 ? 1.0 : 0.7), t, 0.04);
    var nageln = (0.12 + P.diesel) * (0.35 + 0.65 * last);
    V.am.gain.setTargetAtTime(0.5 * nageln, t, 0.03);
    V.rg.gain.setTargetAtTime(0.25 * nageln, t, 0.03);

    // Fehlzündung beim Gaswegnehmen (nur sportliche Motoren, freundlich leise),
    // im Mittel knallen·3 Mal pro Sekunde – unabhängig von der Bildrate
    if (P.knallen && gas < 0.05 && rel > 0.45 && z.laeuft && this.zufall() < P.knallen * 3 * dt) this.puff();
  };

  /* Garage: Motor im Leerlauf hochdrehen (kein Gang, kein Begrenzer) */
  Motor.prototype.leerlaufGetriebe = function (r, dt) {
    var P = this.P, g = this.leer || (this.leer = { rpm: P.leerlauf || 0, rf: 0, schalten: false, begrenzer: false, gang: 0 });
    g.rf = Math.min(1, r);
    var ziel = (P.leerlauf || 0) + ((P.max || 10000) - (P.leerlauf || 0)) * g.rf;
    g.rpm += (ziel - g.rpm) * Math.min(1, dt * (P.traegheit || 10));
    return g;
  };

  Motor.prototype.puff = function () {
    var ac = this.ac, t = ac.currentTime;
    var q = rauschQuelle(ac), tp = ac.createBiquadFilter(), g = ac.createGain();
    tp.type = "lowpass"; tp.frequency.value = 700;
    g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    q.connect(tp); tp.connect(g); g.connect(this.bus);
    q.start(t); q.stop(t + 0.09);
  };

  Motor.prototype.setzeElektro = function (z, gt, tempo, gas, t, dt) {
    var P = this.P, V = this.v;
    // Motordrehzahl ∝ Raddrehzahl (ein Gang); der Rotor ist träge – dreht ein Rad in der
    // Luft frei hoch, gleitet der Ton, statt zu springen
    var rmZiel = Math.min(1.3, gt.rf);
    this.rm = (this.rm || 0) + (rmZiel - (this.rm || 0)) * Math.min(1, dt * 5);
    var rm = this.rm;
    var regen = z.laeuft && !z.rueckwaerts && (z.bremse || 0) > 0.05 && tempo > 1 ? z.bremse : 0;
    var strom = Math.max(gas, regen * 0.6);
    var an = z.laeuft && rm > 0.01 ? Math.min(1, rm * 6) : 0;
    V.surr.frequency.setTargetAtTime(60 + P.surren * rm, t, 0.03);
    V.heul.frequency.setTargetAtTime((60 + P.surren * rm) * 1.5, t, 0.03);
    // Umrichter: Taktfrequenz springt bei kleiner Drehzahl in Stufen (wie bei manchen E-Autos und Bahnen)
    var stufe = Math.min(4, Math.floor(rm * 12));
    V.pwm.frequency.setTargetAtTime(700 * Math.pow(1.26, stufe), t, 0.01);
    // leise: das Surren liegt knapp über den Reifen, nicht darüber (E-Autos sind leise!)
    var L = P.lautstaerke || 1;
    V.gS.gain.setTargetAtTime(L * 0.012 * an * (0.3 + 0.7 * strom), t, 0.04);
    V.gH.gain.setTargetAtTime(L * 0.0045 * an * (0.2 + 0.8 * strom), t, 0.04);
    V.gP.gain.setTargetAtTime(L * 0.004 * an * strom * (1 - Math.min(1, rm * 2)), t, 0.04);
    // AVAS: hörbar von 0 bis ca. 20 km/h (5,6 m/s), danach übertönen Reifen und Wind
    // Im Stand ist ein Elektromotor still (kein „Standgas“); der Warnton setzt erst beim Rollen ein
    var kmh = tempo * 3.6, avas = z.laeuft && !z.probe ? Math.max(0, 1 - kmh / 20) * Math.min(1, Math.max(0, (kmh - 0.8) / 2.5)) : 0;
    V.aG.gain.setTargetAtTime(L * 0.013 * avas, t, 0.1);
    V.tremG.gain.setTargetAtTime(L * 0.005 * avas, t, 0.1);
    V.a1.frequency.setTargetAtTime(P.avasTon * (1 + 0.25 * Math.min(1, kmh / 20)), t, 0.1);
    V.a2.frequency.setTargetAtTime(P.avasTon * 1.5 * (1 + 0.25 * Math.min(1, kmh / 20)), t, 0.1);
    if (P.brennstoffzelle) {
      var last = z.laeuft ? gas : 0;
      this.kompr += (last - this.kompr) * Math.min(1, dt * (last > this.kompr ? 2.5 : 1.2));   // Kompressor ist träge
      var k = this.kompr;
      V.kbp.frequency.setTargetAtTime(900 + 2600 * k, t, 0.05);
      V.kG.gain.setTargetAtTime(L * 0.016 * k, t, 0.05);
      V.kt.frequency.setTargetAtTime(1800 + 3200 * k, t, 0.05);
      V.ktG.gain.setTargetAtTime(L * 0.003 * k, t, 0.05);
      if (this.gasAlt > 0.5 && gas < 0.1 && z.laeuft) this.zisch();
      this.gasAlt = gas;
    }
  };
  Motor.prototype.zisch = function () {           // Ablassventil der Brennstoffzelle
    var ac = this.ac, t = ac.currentTime;
    var q = rauschQuelle(ac), hp = ac.createBiquadFilter(), g = ac.createGain();
    hp.type = "highpass"; hp.frequency.value = 3200;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    q.connect(hp); hp.connect(g); g.connect(this.bus); q.start(t); q.stop(t + 0.45);
  };

  Motor.prototype.stopp = function () {
    var ac = this.ac, t = ac.currentTime, q = this.quellen;
    this.bus.gain.setTargetAtTime(0, t, 0.05);
    q.forEach(function (x) { try { x.stop(t + 0.4); } catch (e) { /* schon gestoppt */ } });
  };

  /* --- Live-Schnittstelle für das Spiel --- */
  var probe = null;                    // Garage: "Motor anhören"
  function motorStart(profil, vmax) {
    if (wavModus) { if (motor) { motor.stopp(); motor = null; } wavMotorStart(profil, vmax); return; }
    if (!ctx) return;
    if (motor) motor.stopp();
    if (probe) { clearInterval(probe.timer); probe.m.stopp(); probe = null; }
    motor = new Motor(ctx, master, profil || FF.CONFIG.fahrzeuge[0].klang);
  }
  function motorSetze(z) {
    if (wavModus) { wavMotorSetze(z); return; }
    if (motor) motor.setze(z);
    if (umgebung) umgebung.g.gain.setTargetAtTime(z.stumm ? 0 : umgebung.laut * umgebung.staerke, ctx.currentTime, 0.2);
  }
  function motorStopp() { wavMotorStopp(); if (motor) { motor.stopp(); motor = null; } setzeUmgebung(null); }

  /* Umgebungsgeräusch einer Welt (Rauschen, gefiltert, als Schleife):
     regen = Prasseln, wind = Sturm (Stärke folgt dem Wind), meer = tiefes Rauschen.
     Unter Wasser schließt sich außerdem der Tiefpass "dumpf" (alles klingt gedämpft). */
  var umgebung = null;
  var UMGEBUNG = { regen: ["bandpass", 2600, 0.5, 0.05], wind: ["lowpass", 520, 0.8, 0.06], meer: ["lowpass", 260, 0.7, 0.07], brandung: ["lowpass", 700, 0.6, 0.055] };     // brandung: Surf-Bucht, Wellenrauschen am Strand
  function setzeUmgebung(art) {
    if (!ctx || wavModus) return;
    if (umgebung) { var alt = umgebung; alt.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); setTimeout(function () { try { alt.q.stop(); } catch (e) { /* schon aus */ } }, 600); umgebung = null; }
    dumpf.frequency.setTargetAtTime(art === "meer" ? 750 : 20000, ctx.currentTime, 0.1);
    var U = UMGEBUNG[art];
    if (!U) return;
    var q = rauschQuelle(ctx), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = U[0]; f.frequency.value = U[1]; f.Q.value = U[2]; g.gain.value = 0;
    q.connect(f); f.connect(g); g.connect(master); q.start();
    umgebung = { q: q, f: f, g: g, laut: U[3], staerke: 1, art: art };
  }
  /* Sturm: 0 … 1 (Betrag des Windes); der Filter öffnet bei starkem Wind */
  function umgebungStaerke(v) {
    if (!umgebung) return;
    umgebung.staerke = 0.3 + 0.7 * v;
    if (umgebung.art === "wind") umgebung.f.frequency.setTargetAtTime(380 + 500 * v, ctx.currentTime, 0.3);
  }

  /* Garage: Motor kurz anhören – im Leerlauf (kein Gang): anlassen, zweimal
     Gas geben, ausdrehen lassen */
  function motorProbe(profil, vmax) {
    if (wavModus) { if (!an) return; wavMotorStart(profil, vmax); var z0 = performance.now();
      var tm = setInterval(function () { var s = (performance.now() - z0) / 1000, gas = (s > 1.0 && s < 1.6) || (s > 2.1 && s < 2.9) ? 1 : 0;
        wavMotorSetze({ drehzahl: gas ? 0.8 : 0.1, gas: gas, laeuft: true }); if (s > 3.8) { clearInterval(tm); wavMotorStopp(); } }, 50); return; }
    if (!ctx || !an) return;
    if (probe) { clearInterval(probe.timer); probe.m.stopp(); }
    var m = new Motor(ctx, master, profil || FF.CONFIG.fahrzeuge[0].klang), t0 = performance.now(), letzte = t0;
    probe = { m: m, timer: setInterval(function () {
      var jetzt = performance.now(), s = (jetzt - t0) / 1000, dt = (jetzt - letzte) / 1000;
      letzte = jetzt;
      var gas = (s > 1.0 && s < 1.6) || (s > 2.1 && s < 2.9) ? 1 : 0;
      var r = gas ? Math.min(0.85, (s > 2.1 ? s - 2.1 : s - 1.0) * 1.2) : 0;
      m.setze({ drehzahl: r, gas: gas, laeuft: true, tempo: 0, vmax: vmax, boden: true, luft: true, probe: true, dt: dt });
      if (s > 3.8) { clearInterval(probe.timer); m.stopp(); probe = null; }
    }, 33) };
  }

  /* ---------- Effekte ---------- */
  /* ---------- Handy-Ton: WAV statt WebAudio-Ausgabe ---------- */
  function alsWav(buf) {
    var d = buf.getChannelData(0), n = d.length, sr = buf.sampleRate, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
    function txt(o, t) { for (var i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); }
    txt(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); txt(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    txt(36, "data"); v.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
    return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
  }
  function offlineKontext(sek) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    return OAC ? new OAC(1, Math.ceil(22050 * sek), 22050) : null;
  }
  /* Ein Effekt offline berechnen: ctx/master kurz auf den Offline-Kontext umbiegen */
  function wavEffekt(typ, wert) {
    var key = typ + "|" + Math.round((wert || 0) * 4);
    if (wavCache[key]) { wavAbspielen(wavCache[key]); return; }
    if (wavCache[key] === null) return;                     // wird gerade berechnet
    var off = offlineKontext(1.8); if (!off) return;
    wavCache[key] = null;
    var altC = ctx, altM = master, altR = rauschPuffer;
    ctx = off; master = off.createGain(); master.gain.value = 0.8; master.connect(off.destination); rauschPuffer = null;
    try { spieleIntern(typ, wert); } catch (e) { wavFehler = String(e); }
    ctx = altC; master = altM; rauschPuffer = altR;
    off.startRendering().then(function (buf) {
      // hinten die Stille abschneiden (kürzere Dateien)
      var d = buf.getChannelData(0), ende = d.length;
      while (ende > 2205 && Math.abs(d[ende - 1]) < 0.0005) ende--;
      var kurz = off.createBuffer ? off.createBuffer(1, Math.max(2205, ende + 1100), buf.sampleRate) : buf;
      if (kurz !== buf) kurz.getChannelData(0).set(d.subarray(0, Math.min(d.length, kurz.length)));
      wavCache[key] = alsWav(kurz);
      wavAbspielen(wavCache[key]);
    }).catch(function (e) { wavFehler = String(e); delete wavCache[key]; });
  }
  function wavAbspielen(url) {
    if (!an) return;
    var a = null;
    for (var i = 0; i < wavPool.length; i++) if (wavPool[i].ended || wavPool[i].paused) { a = wavPool[i]; break; }
    if (!a) { if (wavPool.length >= 8) a = wavPool[0]; else { a = new Audio(); wavPool.push(a); } }
    try { a.src = url; a.volume = 0.9; var p = a.play(); if (p && p.catch) p.catch(function (e) { wavFehler = String(e && e.name || e); }); } catch (e) { wavFehler = String(e); }
  }
  /* Motor als Schleife: 2,4 s offline bei mittlerer Drehzahl, die mittlere Sekunde mit
     weicher Überblendung (60 ms) als nahtlose Schleife */
  function wavMotorStart(profil, vmax) {
    wavMotorStopp();
    var off = offlineKontext(2.4); if (!off) return;
    var P = profil || FF.CONFIG.fahrzeuge[0].klang, m = new Motor(off, off.destination, P), M = { a: null, P: P };
    wavMotor = M;
    var G = new FF.Getriebe(P);
    for (var k = 1; k < 2.4 * 30; k++) (function (t) {
      off.suspend(t).then(function () {
        G.schritt(0.45, 0.45, 0.6, true, true, 1 / 30);
        if (G.turbine) { G.rpm = (G.leerlauf || 0) + ((G.max || 1) - (G.leerlauf || 0)) * 0.45; G.rf = 0.45; }
        m.setze({ drehzahl: 0.45, gas: 0.6, laeuft: true, tempo: 0.45 * (vmax || 15), vmax: vmax || 15, boden: true, luft: true, getriebe: G, dt: 1 / 30 });
        off.resume();
      });
    })(k / 30);
    off.startRendering().then(function (buf) {
      if (wavMotor !== M) return;
      var sr = buf.sampleRate, d = buf.getChannelData(0), n = sr, x = Math.round(0.06 * sr), a0 = Math.round(1.0 * sr);
      var aus = off.createBuffer(1, n, sr), o = aus.getChannelData(0);
      for (var i = 0; i < n; i++) {
        var w = i < x ? i / x : 1;                                  // Anfang weich einblenden …
        o[i] = d[a0 + i] * w + (i < x ? d[a0 + n + i] * (1 - w) : 0);   // … mit dem Ende der Schleife überblendet
      }
      var a = new Audio(alsWav(aus)); a.loop = true; a.volume = 0;
      a.preservesPitch = false; a.mozPreservesPitch = false; a.webkitPreservesPitch = false;
      M.a = a;
      var p = a.play(); if (p && p.catch) p.catch(function (e) { wavFehler = String(e && e.name || e); });
    }).catch(function (e) { wavFehler = String(e); });
  }
  function wavMotorSetze(z) {
    var M = wavMotor; if (!M || !M.a) return;
    var r = Math.max(0, Math.min(1.2, z.getriebe && z.getriebe.rf !== undefined ? z.getriebe.rf : z.drehzahl || 0));
    var gas = z.laeuft ? (z.gas || 0) : 0;
    try {
      M.a.playbackRate = Math.max(0.5, Math.min(2.2, 0.55 + 1.15 * r));
      M.a.volume = z.stumm || !an || !z.laeuft ? 0 : Math.min(1, 0.25 + 0.5 * gas + 0.2 * r) * (M.P.lautstaerke || 1) * 0.8;
    } catch (e) { /* egal */ }
  }
  function wavMotorStopp() { if (wavMotor && wavMotor.a) { try { wavMotor.a.pause(); } catch (e) { /* egal */ } } wavMotor = null; }

  function spiele(typ, wert) {
    if (wavModus) { if (an) wavEffekt(typ, wert); return; }
    spieleIntern(typ, wert);
  }
  function spieleIntern(typ, wert) {
    if (!ctx || !an) return;
    switch (typ) {
      case "muenze":
        ton(988, 0, 0.08, "square", 0.06); ton(1319, 0.06, 0.16, "square", 0.06);
        break;
      case "muenzeGross":
        ton(1047, 0, 0.08, "square", 0.07); ton(1319, 0.06, 0.08, "square", 0.07); ton(1568, 0.12, 0.22, "square", 0.07);
        break;
      case "diamant":
        [1319, 1568, 1976, 2637].forEach(function (f, i) { ton(f, i * 0.05, 0.2, "triangle", 0.12); });
        break;
      case "tank":
        ton(420, 0, 0.12, "sine", 0.3, 260); ton(380, 0.13, 0.12, "sine", 0.3, 230); ton(340, 0.26, 0.14, "sine", 0.3, 200);
        ton(784, 0.42, 0.2, "triangle", 0.15); ton(1047, 0.5, 0.3, "triangle", 0.15);
        break;
      case "laden":
        ton(330, 0, 0.35, "sawtooth", 0.04, 1320);
        [784, 988, 1319].forEach(function (f, i) { ton(f, 0.3 + i * 0.07, 0.18, "triangle", 0.13); });
        break;
      case "salto":
        [523, 659, 784, 1047, 1319].forEach(function (f, i) { ton(f, i * 0.07, 0.18, "triangle", 0.16); });
        break;
      case "luftsprung":
        ton(600, 0, 0.25, "sine", 0.12, 1200);
        break;
      case "landung":
        rauschen(0, 0.18 + 0.15 * (wert || 0.5), 0.15 + 0.25 * (wert || 0.5), 260);
        ton(90, 0, 0.15, "sine", 0.2 * (wert || 0.5), 50);
        break;
      case "hoppla":
        ton(392, 0, 0.18, "triangle", 0.2); ton(330, 0.2, 0.28, "triangle", 0.2);
        break;
      case "hilfe":
        ton(300, 0, 0.5, "sine", 0.15, 900); ton(1200, 0.45, 0.15, "triangle", 0.1);
        break;
      case "hilfeFertig":
        ton(500, 0, 0.12, "sine", 0.15, 300); ton(659, 0.1, 0.18, "triangle", 0.12);
        break;
      case "ziel":
        [523, 659, 784].forEach(function (f, i) { ton(f, i * 0.14, 0.16, "square", 0.08); });
        ton(1047, 0.42, 0.6, "square", 0.09);
        ton(523, 0.42, 0.6, "triangle", 0.1); ton(659, 0.42, 0.6, "triangle", 0.08);
        break;
      case "tankWarnung":
        ton(880, 0, 0.1, "square", 0.05); ton(880, 0.18, 0.1, "square", 0.05);
        break;
      case "tankLeer":
        ton(220, 0, 0.5, "sawtooth", 0.08, 70);
        ton(160, 0.55, 0.25, "sawtooth", 0.05, 60);
        break;
      case "stern":
        ton(1568 + (wert || 0) * 220, 0, 0.35, "triangle", 0.16);
        ton(2093 + (wert || 0) * 220, 0.05, 0.4, "sine", 0.08);
        break;
      case "zaehlen":
        ton(1400, 0, 0.03, "square", 0.025);
        break;
      case "klick":
        ton(660, 0, 0.05, "triangle", 0.1);
        break;
      case "kauf":
        [784, 988, 1175, 1568].forEach(function (f, i) { ton(f, i * 0.06, 0.2, "triangle", 0.14); });
        rauschen(0.25, 0.1, 0.05, 4000);
        break;
      case "fehler":
        ton(220, 0, 0.14, "triangle", 0.15); ton(196, 0.15, 0.2, "triangle", 0.15);
        break;
      case "ampel":                    // Countdown 3, 2, 1
        ton(523, 0, 0.18, "square", 0.08);
        break;
      case "ampelLos":                 // grün: LOS!
        ton(1047, 0, 0.45, "square", 0.09); ton(1568, 0.02, 0.4, "triangle", 0.08);
        break;
      case "boost":                    // Raketen-Düsen: Fauchen + aufsteigender Heulton
        rauschen(0, 1.5, 0.35, 700);
        ton(110, 0, 1.4, "sawtooth", 0.07, 330);
        break;
      case "feder":                    // Boooing!
        ton(150, 0, 0.45, "sine", 0.32, 700); ton(300, 0.02, 0.35, "triangle", 0.12, 1200);
        break;
      case "rakete":                   // Raketen-Kanister eingesammelt
        [523, 784, 1047, 1568].forEach(function (f, i) { ton(f, i * 0.05, 0.16, "square", 0.06); });
        break;
      case "extraBereit":              // Knopf ist voll aufgeladen
        ton(1047, 0, 0.1, "triangle", 0.14); ton(1568, 0.09, 0.25, "triangle", 0.14);
        break;
      case "eintauchen":               // Chemiewelt: Platsch in einen Behälter, dann blubbert es
        var we = wert === undefined ? 0.6 : wert;
        rauschen(0, 0.35 + 0.3 * we, 0.18 + 0.25 * we, 900);
        ton(140, 0, 0.3, "sine", 0.22 * (0.5 + we), 60);
        [420, 610, 380, 720, 540].forEach(function (f, i) { ton(f, 0.15 + i * 0.09, 0.07, "sine", 0.07, f * 1.8); });
        break;
      case "auftauchen":               // wieder heraus: kurzes Schlürfen und Tropfen
        ton(300, 0, 0.18, "sine", 0.08, 900); ton(900, 0.12, 0.06, "sine", 0.05, 500); ton(760, 0.22, 0.05, "sine", 0.04, 420);
        break;
      case "platsch":                  // durch eine Pfütze: Spritzen + ein paar Tropfen
        rauschen(0, 0.25 + 0.2 * (wert || 0.5), 0.12 + 0.2 * (wert || 0.5), 1400);
        ton(520, 0.02, 0.09, "sine", 0.08, 260); ton(780, 0.09, 0.07, "sine", 0.06, 420); ton(640, 0.16, 0.06, "sine", 0.05, 330);
        break;
      case "boing":                    // Hüpfpilz
        ton(110, 0, 0.55, "sine", 0.32, 520); ton(220, 0.03, 0.45, "triangle", 0.1, 900);
        ton(523, 0.1, 0.12, "triangle", 0.08); ton(784, 0.18, 0.16, "triangle", 0.08);
        break;
      case "band":                     // Förderband: Rattern, auf- oder absteigend
        for (var bi = 0; bi < 5; bi++) ton(wert ? 300 + bi * 60 : 540 - bi * 60, bi * 0.06, 0.05, "square", 0.04);
        break;
      case "daten":                    // Datenstrom: schnelles Computer-Piepen (Bits), aufsteigend
        [880, 1320, 990, 1760, 1175, 1568, 2093].forEach(function (f, i) { ton(f, i * 0.045, 0.04, "square", 0.035); });
        rauschen(0, 0.35, 0.05, 3000);
        break;
      case "enter":                    // Enter-Knopf: Klick + Boing nach oben
        ton(1800, 0, 0.03, "square", 0.07); ton(900, 0.03, 0.03, "square", 0.05);
        ton(200, 0.05, 0.45, "square", 0.08, 900); ton(400, 0.08, 0.35, "triangle", 0.1, 1600);
        break;
      case "schwebe":                  // schwerelos: sanft aufsteigender Klang
        ton(330, 0, 0.9, "sine", 0.12, 990); ton(495, 0.08, 0.8, "triangle", 0.05, 1480); ton(1320, 0.3, 0.5, "sine", 0.04);
        break;
      case "spuk":                     // freundliches „Huuu“ mit Vibrato
        ton(330, 0, 0.7, "sine", 0.1, 520); ton(495, 0.05, 0.6, "triangle", 0.04, 700);
        break;
      case "spannen":                  // Katapult spannt: knarzendes Ratschen
        for (var sp = 0; sp < 6; sp++) ton(180 + sp * 25, sp * 0.07, 0.05, "sawtooth", 0.05);
        break;
      case "klirr":                    // Glas zerspringt
        rauschen(0, 0.35, 0.12, 6000);
        [2637, 3136, 2349, 3520, 2794].forEach(function (f, i) { ton(f, i * 0.035, 0.18, "triangle", 0.05); });
        break;
      case "klack":                    // Bausteine fliegen weg
        ton(900, 0, 0.04, "square", 0.06); ton(700, 0.05, 0.04, "square", 0.05);
        break;
      case "einsturz":                 // Baustein-Säule zerfällt
        rauschen(0, 0.5, 0.25, 900);
        for (var ei = 0; ei < 7; ei++) ton(500 + ((ei * 173) % 600), ei * 0.05, 0.04, "square", 0.05);
        break;
      case "pogoHop":                  // Pogo-Stab springt ab: Feder entspannt sich mit kurzem „Boing“
        ton(180, 0, 0.16, "sine", 0.12 * (0.5 + (wert || 0.5)), 520); ton(330, 0.02, 0.1, "triangle", 0.05, 760);
        break;
      case "pogoTakt":                 // Pogo-Stab: Takt getroffen – der Ton steigt mit der Kette (wert = 1…5)
        var kn = Math.max(1, Math.min(5, wert || 1));
        ton(520 * Math.pow(1.122, kn * 2), 0, 0.09, "triangle", 0.1, 700 * Math.pow(1.122, kn * 2)); ton(1040 * Math.pow(1.122, kn * 2), 0.05, 0.12, "sine", 0.06);
        if (kn >= 5) ton(1568, 0.1, 0.18, "sine", 0.07);
        break;
      case "note":                     // Musikwelt: Klaviertaste (wert = MIDI-Nummer; + 200 = mit Begleitung; + 1000 bzw. 2000 = länger gehalten)
        var halt = Math.floor(wert / 1000), rest = wert % 1000, voll = rest >= 200, mi = voll ? rest - 200 : rest, nd = [0.75, 1.4, 2.1][halt], fm = 440 * Math.pow(2, (mi - 69) / 12);
        ton(fm, 0, nd, "triangle", 0.2); ton(fm * 2, 0, nd * 0.55, "sine", 0.07); ton(fm * 3, 0, 0.16, "sine", 0.03); rauschen(0, 0.02, 0.03, 3000);
        if (voll) {                                                    // Akkord dazu: F für F und A, G für D und H, sonst C
          var ak = { 5: [41, 57, 60], 9: [41, 57, 65], 2: [43, 59, 67], 11: [43, 55, 62] }[mi % 12] || [36, 55, 64];
          ak.forEach(function (m, ai) { ton(440 * Math.pow(2, (m - 69) / 12), 0, (ai ? 0.5 : 0.7) * (1 + halt * 0.6), "sine", ai ? 0.045 : 0.12); });
        }
        break;
      case "applaus":                  // Musikwelt: Lied zu Ende, wert = 0 … 2
        var kl = 14 + 14 * (wert || 0);
        for (var ap = 0; ap < kl; ap++) rauschen(0.03 * ap + ((ap * 53) % 17) * 0.004, 0.05, 0.05 + 0.02 * ((ap * 7) % 3), 1800 + ((ap * 131) % 1500));
        if (wert > 0) [523, 659, 784, 1047].forEach(function (f, i) { ton(f, i * 0.09, 0.35, "triangle", 0.11); });
        break;
      case "trommel":                  // Musikwelt: große Trommel
        ton(130, 0, 0.45, "sine", 0.34, 48); rauschen(0, 0.09, 0.14, 1200); ton(65, 0.02, 0.5, "triangle", 0.12, 40);
        break;
      case "bumm":                     // Equalizer: Bassschlag und Hi-Hat, wert 0/1
        if (wert) rauschen(0, 0.05, 0.035, 7000); else { ton(95, 0, 0.22, "sine", 0.2, 45); rauschen(0, 0.03, 0.04, 900); }
        break;
      case "gong":                     // Pharaonenland: Tempelgong, die Jagd beginnt
        [98, 147, 233, 311].forEach(function (f, i) { ton(f, 0, 1.5 - i * 0.25, "sine", 0.13 - i * 0.025); }); rauschen(0, 0.3, 0.06, 1500);
        break;
      case "kugelLandet":
        ton(60, 0, 0.6, "sine", 0.38, 28); rauschen(0, 0.5, 0.26, 420); rauschen(0.08, 0.35, 0.1, 1600);
        break;
      case "kugelRollt":               // tiefes Grollen, wert = Nähe 0 … 1
        rauschen(0, 0.7, 0.06 + 0.14 * (wert || 0), 170 + 130 * (wert || 0)); ton(42 + 10 * (wert || 0), 0, 0.6, "triangle", 0.06 + 0.08 * (wert || 0), 36);
        break;
      case "kugelBruch":
        ton(80, 0, 0.5, "sine", 0.3, 30); for (var kb = 0; kb < 9; kb++) rauschen(kb * 0.05, 0.12, 0.2 - kb * 0.017, 900 - kb * 60);
        break;
      case "sand":                     // Kugel zerfällt zu Sand: weiches Puff
        rauschen(0, 0.7, 0.16, 2200); ton(220, 0, 0.3, "sine", 0.08, 90);
        break;
      case "schatz":                   // Jagd: wieder 10 m geschafft (wert = Meter/10, steigt)
        ton(660 * Math.pow(2, Math.min(12, wert || 0) / 12), 0, 0.14, "triangle", 0.09);
        break;
      case "surf":                     // Surf-Bucht: jede Sekunde auf der Welle eine Stufe höher (Dur-Tonleiter), dazu Rauschen
        var sfN = Math.max(1, Math.min(8, wert || 1)), sfT = [0, 2, 4, 5, 7, 9, 11, 12][sfN - 1], sf = 523 * Math.pow(2, sfT / 12);
        ton(sf, 0, 0.16, "triangle", 0.13); ton(sf * 1.5, 0.07, 0.22, "sine", 0.07); rauschen(0, 0.35, 0.05, 1800);
        break;
      case "ratsche":                  // Aufzieh-Flitzer: Sperrklinke, wird mit der Spannung höher (wert = 1…8)
        var rn = Math.max(1, Math.min(8, wert || 1));
        ton(1500 + 130 * rn, 0, 0.025, "square", 0.05); ton(700 + 90 * rn, 0.03, 0.03, "square", 0.045); rauschen(0, 0.03, 0.05, 5000);
        if (rn >= 8) ton(1976, 0.06, 0.22, "sine", 0.08);
        break;
      case "federLos":                 // Aufzieh-Flitzer: die Feder schnurrt ab (wert = 1…4, je voller desto länger)
        var fk = Math.max(1, Math.min(4, wert || 1));
        ton(300, 0, 0.12, "triangle", 0.1, 900);
        for (var fi = 0; fi < 6 + fk * 4; fi++) ton(1500 + 40 * fk - fi * 32, 0.05 + fi * (0.038 + fi * 0.0016), 0.02, "square", 0.03);
        break;
      case "pogoTaktWeg":              // Takt verpasst: weicher, tiefer „Plopp“
        ton(260, 0, 0.14, "sine", 0.09, 140);
        break;
      case "stampf":                   // Lauf-Mech setzt einen Fuß auf: dumpfer Tritt und Metallklang
        rauschen(0, 0.2, 0.1 + 0.08 * (wert || 0.5), 380);
        ton(75, 0, 0.14, "sine", 0.22, 45); ton(420, 0.01, 0.06, "square", 0.025, 300); ton(210, 0.03, 0.08, "triangle", 0.03);
        break;
      case "rutsch":                   // Lauf-Mech bremst: Metallfüße schleifen über den Boden
        rauschen(0, 0.7, 0.16, 1400); rauschen(0.05, 0.6, 0.1, 3200); ton(95, 0, 0.5, "sawtooth", 0.05, 55);
        break;
      case "mechSprung":               // Lauf-Mech springt: Hydraulik zischt, Servos heulen auf
        rauschen(0, 0.35, 0.2, 5200); ton(140, 0, 0.3, "sawtooth", 0.07, 520); ton(70, 0, 0.18, "sine", 0.25, 40); ton(880, 0.05, 0.2, "triangle", 0.03, 1500);
        break;
      case "knusper":                  // Lebkuchenhaus kracht: Knuspern, Brechen, ein paar Klicks
        rauschen(0, 0.5, 0.2, 2600); rauschen(0.05, 0.35, 0.12, 5200);
        for (var ki = 0; ki < 6; ki++) ton(380 + ((ki * 137) % 500), ki * 0.045, 0.04, "square", 0.045);
        ton(120, 0, 0.18, "sine", 0.2, 60);
        break;
      // Silvesterwelt (Version 67). Knall bewusst gedämpft (Tiefpass, kurzer Wumms statt Peitschenknall),
      // es knallt oft und Kinder spielen mit Kopfhörern
      case "knall":                    // Bombe platzt: dumpfer Wumms und Rauschen, wert = Größe 0 … 1
        var wk = wert === undefined ? 0.6 : wert;
        ton(85, 0, 0.4, "sine", 0.16 + 0.12 * wk, 40); rauschen(0, 0.45, 0.08 + 0.08 * wk, 800 + 700 * wk); rauschen(0.02, 0.22, 0.04, 4200);
        break;
      case "pfeifen":                  // Rakete steigt: Zischen und ein steigender Pfeifton
        rauschen(0, 0.4, 0.035, 3200); ton(700 + Math.random() * 300, 0, 0.75, "sine", 0.03, 2200 + Math.random() * 600);
        break;
      case "pfff":                     // Blindgänger
        rauschen(0, 0.45, 0.07, 1600); ton(480, 0, 0.4, "sine", 0.03, 150);
        break;
      case "knistern":                 // Knistersterne: viele winzige Knackser
        for (var kn = 0; kn < 16; kn++) rauschen(kn * 0.03 + ((kn * 37) % 11) * 0.004, 0.02, 0.05, 7000);
        break;
      case "zuendung":                 // Riesenrakete: Lunte zischt, dann faucht der Treibsatz los
        rauschen(0, 0.25, 0.06, 5200); rauschen(0.22, 0.5, 0.2, 800); rauschen(0.6, 0.5, 0.14, 650);
        ton(120, 0.22, 1.0, "sawtooth", 0.05, 60); ton(500, 0.22, 1.1, "sine", 0.03, 1600);
        break;
      case "schirm":                   // Fallschirm geht auf: Plopp und Flattern
        ton(320, 0, 0.09, "triangle", 0.08, 640); rauschen(0, 0.3, 0.08, 2500);
        break;
      case "glocken":                  // Turmuhr schlägt zwölf
        for (var gk = 0; gk < 12; gk++) {
          var tg = gk * 0.32;
          ton(392, tg, 1.1, "sine", 0.1); ton(196, tg, 1.2, "sine", 0.05); ton(392 * 2.76, tg, 0.5, "sine", 0.03); ton(392 * 5.4, tg, 0.25, "sine", 0.015);
        }
        break;
      case "eis":                      // Glatteis: hohes, glasiges Schlittern
        rauschen(0, 0.4, 0.14, 6500); ton(2300, 0, 0.35, "sine", 0.04, 3200); ton(3100, 0.05, 0.25, "triangle", 0.025, 2400);
        break;
      case "schellen":                 // Schlittenglöckchen: viele helle, kurze Töne im schnellen Wechsel
        for (var sg = 0; sg < 14; sg++) {
          var fg = [2093, 2637, 3136, 2349, 3520][sg % 5] * (1 + ((sg * 37) % 7) * 0.004);
          ton(fg, sg * 0.075, 0.22, "sine", 0.045 * (1 - sg / 18)); ton(fg * 2.41, sg * 0.075, 0.1, "sine", 0.02 * (1 - sg / 18));
        }
        break;
      case "matsch":                   // durch Matsch: dumpfes Schmatzen und Blubbern
        rauschen(0, 0.3 + 0.2 * (wert || 0.5), 0.14 + 0.18 * (wert || 0.5), 420);
        ton(140, 0.02, 0.16, "sine", 0.16, 70); ton(220, 0.12, 0.1, "sine", 0.08, 120); ton(180, 0.22, 0.08, "sine", 0.06, 110);
        break;
      case "scheune":                  // in die Scheune: Hühner gackern (kurze, hohe Stöße)
        [0, 0.09, 0.2, 0.27].forEach(function (t, i) { ton(i % 2 ? 980 : 1180, t, 0.06, "square", 0.035, i % 2 ? 700 : 820); });
        break;
      case "stroh":                    // Stroh fliegt: Rascheln
        rauschen(0, 0.55, 0.16, 3200); rauschen(0.08, 0.35, 0.08, 1800);
        break;
      case "obst":                     // Obst eingesammelt: Plopp + kurzes Fauchen der Mini-Rakete
        ton(660, 0, 0.08, "sine", 0.14, 990); ton(990, 0.06, 0.1, "triangle", 0.08);
        rauschen(0.05, 0.7, 0.18, 900); ton(150, 0.05, 0.7, "sawtooth", 0.04, 300);
        break;
      case "roehre":                   // hinein in die Röhre: Hui! (aufsteigendes Rauschen)
        rauschen(0, 0.8, 0.16, 1200); ton(300, 0, 0.6, "sine", 0.1, 900);
        break;
      case "roehreAus":                // Röhre zu Ende: absteigendes Wusch
        rauschen(0, 0.4, 0.12, 800); ton(700, 0, 0.35, "sine", 0.08, 260);
        break;
      case "windstoss":                // Wind dreht: kurzes Rauschen
        rauschen(0, 0.9, 0.12, 600);
        break;
      case "tapp":                     // Seifenkiste: Schritt auf dem Boden
        rauschen(0, 0.05, 0.05, 900); ton(140, 0, 0.05, "sine", 0.05, 90);
        break;
      case "schlurp":                  // Schleim: glibberiges Schlurpen (Ton gleitet hinunter, dazu Blubbern)
        rauschen(0, 0.25 + 0.2 * (wert || 0.5), 0.1 + 0.12 * (wert || 0.5), 600);
        ton(520, 0, 0.18, "sine", 0.12, 160); ton(300, 0.12, 0.1, "sine", 0.07, 520); ton(240, 0.22, 0.08, "sine", 0.05, 420);
        break;
      case "held":                     // Heldenumhang: Fanfare + Wusch
        rauschen(0, 0.5, 0.12, 1800);
        [392, 523, 659, 784].forEach(function (f, i) { ton(f, 0.05 + i * 0.09, 0.22, "square", 0.06); });
        ton(1047, 0.42, 0.5, "triangle", 0.09);
        break;
      case "miau":                     // Kätzchen: kleines Miau (Ton gleitet hoch und runter)
        ton(700, 0, 0.16, "triangle", 0.08, 1100); ton(1100, 0.15, 0.22, "triangle", 0.07, 650);
        break;
      case "umdrehen":                 // Umdreh-Tor: Wusch + Glissando hinauf (kopfüber) bzw. hinunter
        rauschen(0, 0.7, 0.14, 1400);
        if (wert) { ton(330, 0, 0.55, "sine", 0.12, 1320); ton(660, 0.08, 0.5, "triangle", 0.06, 1980); }
        else { ton(1320, 0, 0.55, "sine", 0.12, 330); ton(1980, 0.08, 0.5, "triangle", 0.06, 660); }
        break;
      case "pups":                     // Pupswolken-Spur: kurzes, leises „Pfff“ (freundlich, nicht eklig)
        rauschen(0, 0.22, 0.05, 700); ton(120, 0, 0.18, "sawtooth", 0.025, 80);
        break;
      case "heulen":                   // Wolf-Beifahrer nach dem Salto: „Auuu!“
        (function () {
          if (!ctx) return;
          var t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), v = ctx.createOscillator(), vg = ctx.createGain();
          o.type = "triangle"; o.frequency.setValueAtTime(420, t);
          o.frequency.exponentialRampToValueAtTime(760, t + 0.35); o.frequency.setValueAtTime(760, t + 0.8);
          o.frequency.exponentialRampToValueAtTime(380, t + 1.3);
          v.frequency.value = 6; vg.gain.value = 14; v.connect(vg); vg.connect(o.frequency);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.15);
          g.gain.setValueAtTime(0.09, t + 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
          o.connect(g); g.connect(master); o.start(t); v.start(t); o.stop(t + 1.4); v.stop(t + 1.4);
        })();
        break;
      case "meilenstein":
        ton(784, 0, 0.12, "triangle", 0.14); ton(1175, 0.1, 0.25, "triangle", 0.14);
        break;
      case "landungGut":                  // saubere Landung: kurzer Zweiklang nach oben
        ton(880, 0, 0.1, "triangle", 0.12); ton(1319, 0.08, 0.18, "triangle", 0.12);
        break;
      case "landungPerfekt":              // perfekte Landung: Dreiklang und ein Wusch für den Schwung
        [880, 1109, 1319].forEach(function (f, i) { ton(f, i * 0.06, 0.16, "triangle", 0.13); });
        rauschen(0.1, 0.35, 0.12, 1800);
        break;
    }
  }

  /* ---------- Vorlesen ---------- */
  var stimme = null;
  function waehleStimme() {
    if (!window.speechSynthesis) return;
    var liste = window.speechSynthesis.getVoices();
    for (var i = 0; i < liste.length; i++) {
      if (/^de/i.test(liste[i].lang)) { stimme = liste[i]; if (/female|frau|anna|petra|helena/i.test(liste[i].name)) break; }
    }
  }
  if (typeof window !== "undefined" && window.speechSynthesis) {
    waehleStimme();
    window.speechSynthesis.onvoiceschanged = waehleStimme;
  }

  function sprich(text) {
    if (!sprachAn || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, ""));
      u.lang = "de-DE"; u.rate = 1.0; u.pitch = 1.15;
      if (stimme) u.voice = stimme;
      window.speechSynthesis.speak(u);
    } catch (e) { /* Vorlesen ist nur ein Extra */ }
  }

  FF.Klang = {
    init: init,
    setzeAn: setzeAn,
    setzeHandyTon: setzeHandyTon, tonZustand: tonZustand,
    setzeSprache: function (wert) { sprachAn = wert; if (!wert && window.speechSynthesis) window.speechSynthesis.cancel(); },
    motorStart: motorStart, motorSetze: motorSetze, motorStopp: motorStopp, motorProbe: motorProbe,
    setzeUmgebung: setzeUmgebung, umgebungStaerke: umgebungStaerke,
    Motor: Motor,                       // für Tests (OfflineAudioContext)
    wavInfo: function () {              // für Tests: Zustand des Handy-Tons (WAV über <audio>)
      return { cache: Object.keys(wavCache).filter(function (k) { return wavCache[k]; }).length, pool: wavPool.length,
               motor: !!(wavMotor && wavMotor.a && !wavMotor.a.paused), rate: wavMotor && wavMotor.a ? wavMotor.a.playbackRate : 0,
               lautst: wavMotor && wavMotor.a ? wavMotor.a.volume : 0, fehler: wavFehler };
    },
    spiele: spiele,
    sprich: sprich
  };
})();
