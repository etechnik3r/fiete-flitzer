# Befunde und Vorschläge (nach Version 67)

Stand: Prüfung deiner drei Beobachtungen am Code. Nur der Raketen-Knopf ist schon korrigiert (Abschnitt 3). Pogo-Stab und Online-Zufall sind **Vorschläge zur Freigabe**, dort ist noch nichts geändert.

---

## 1. Pogo-Stab: warum er langsam und langweilig ist

### Befund (`config.js` Zeile 833 ff., `fahrt.js` `pogoSchritt`)

| Wert | Pogo | Zum Vergleich |
|---|---|---|
| `motor.vmax` | **6 m/s** (22 km/h), harte Obergrenze | Flitzer 16, Einrad 8,5, Seifenkiste 9,5, E-Scooter 10 |
| `schub` | 1,9 m/s pro Hüpfer | |
| Hüpfdauer | ca. 1,2 s (0,9 s Flug + 0,28 s Einfedern) | |

- Nach ca. 4 Hüpfern (≈ 5 s) ist die Obergrenze erreicht, danach bringt Gas nichts mehr. Er ist das langsamste Fahrzeug im Spiel.
- Gas ist immer richtig: Es gibt keine Entscheidung und keine Geschicklichkeit. Der Schub kommt automatisch beim Abheben, egal wann man Gas drückt (`gas > 0.3` zum Absprungzeitpunkt genügt).
- Die Eigenart „Matsch bremst nicht“ ist nett, reicht aber nicht als Spielspaß.
- Die Puste (Tank) wird beim Hüpfen kaum zum Thema: 65 s, und sie erholt sich schon, sobald `gas < 0.05`. Wer durchgehend Gas hält, verliert aber nichts Spürbares.

### Ziel
Der Pogo soll sich **anders** anfühlen als die anderen Fahrzeuge: nicht „Gas halten und lenken“, sondern **Rhythmus**. Wer den Takt trifft, wird richtig schnell (so schnell wie ein normales Auto). Wer nur Gas hält, ist weiter unterwegs, aber gemütlich und verbraucht mehr Puste.

### Vorschlag A (Empfehlung): „Takt-Kette“

**Idee:** Der Kind-Pogo hat einen Rhythmus: Landen → Einfedern → Abspringen. Wer **im Flug das Gas loslässt und genau beim Landen wieder drückt** (antippen im Takt), spannt die Feder richtig und springt kräftiger ab.

Ablauf pro Hüpfer:
1. **In der Luft** Gas loslassen = Kind holt Schwung („Luft holen“, Puste erholt sich, das gibt es schon).
2. **Beim Aufsetzen** Gas drücken (Fenster: vom Aufsetzen bis zum Abspringen, ca. 0,28 s, großzügig gemacht) = **Takt getroffen**.
3. Takt getroffen: `kette` +1 (0…5). Takt verpasst oder Gas einfach durchgehalten: `kette` −1 (nicht auf 0, damit Kinder nicht bestraft werden). Bremse: `kette` = 0.

Wirkung der Kette:

| Kette | Schub pro Hüpfer | Tempo-Obergrenze | Hüpfhöhe |
|---|---|---|---|
| 0 (Gas durchgehalten) | 1,9 m/s (wie jetzt) | 6 m/s (wie jetzt) | wie jetzt |
| 1 | 2,6 | 8 | +5 % |
| 2 | 3,3 | 10 | +10 % |
| 3 | 4,0 | 12 | +15 % |
| 4 | 4,7 | 14 | +20 % |
| 5 | 5,4 | 16 (≈ Flitzer) | +25 % |

(Formel: Schub = 1,9 · (1 + 0,37 · kette), vmax = 6 · (1 + 0,28 · kette). Die Werte kommen als `pogo.kette` in die Config und sind dort einstellbar.)

Warum das gut passt:
- **Kein Dauer-Vollgas mehr:** Wer Gas durchhält, bleibt bei Kette 0 (langsam, wie heute) und zahlt volle Puste. Wer antippt, ist schneller **und** spart Puste.
- **Anderes Gefühl:** Das ist ein Rhythmus-Fahrzeug, kein Gaspedal-Fahrzeug. Auf dem Handy: Daumen tippt im Takt.
- Passt zum bestehenden System: `pogoStand`, `pogoWarBoden` und `pogoGeschubst` liefern das Landefenster schon, der Eingriff bleibt klein (ca. 40 Zeilen in `pogoSchritt`).

Rückmeldung, damit Kinder den Takt verstehen:
- Beim Aufsetzen kurz ein **Ring um die Feder**, der sich schließt (Fenster sichtbar). Treffer: grüner Funke, „Boing“ pitcht mit der Kette höher (`klang.js` `pogoHop` hat schon `staerke`).
- HUD-Chip „🤸 Takt ×3“ (nur beim Pogo), bei Verpassen kurzes Wackeln.
- Erstes Mal: Tipp „Lass in der Luft das Gas los und tipp es beim Landen!“ (`ersteMale`).
- Einstellung „Takt-Hilfe“ (Standard an bei den Kinder-Profilen): doppelt so großes Fenster.

Risiko / Gegengewicht, damit es keine reine Belohnung ist:
- Mit hoher Kette wird der Stab hoch und schnell. Steile Hänge und Kanten werfen ihn weit. Bergauf braucht er Kette, sonst bleibt er hängen. Das ist das „Problem“, das du wolltest: schnell ist er nur mit Können.
- Verpasste Takte kosten Tempo (Kette −1 senkt die Obergrenze, bei Übertempo drückt der bestehende Code `vmax·1,15` ihn wieder herunter).

Aufwand: mittel (ca. 2–3 Stunden inkl. Test mit `werkzeuge/testfahrt.js`, Balancing der Tabelle, Anzeige, Ton).

### Vorschlag B (Alternative): „Federspannen“ (Laden und Loslassen)
Gas **halten** beim Einfedern lädt die Feder (0…1 in 0,6 s), Loslassen springt mit Ladung ab: hohe weite Sprünge statt vieler kleiner. Fühlt sich sehr anders an (wie Bogen spannen), ist aber mit Daumen auf dem Handy fummeliger und lässt Level mit dichten Hindernissen mühsam werden. Nicht empfohlen für die Kinder.

### Vorschlag C (Ergänzung zu A): Höhen-Bonus
Wer über Hindernisse oder Kanten hüpft (Hüpfhöhe > 1,5 m über dem Boden), bekommt 🌟 und +0,5 Kette. Belohnt mutiges Hüpfen. Kann nach A nachgerüstet werden.

### Sofort-Variante ohne neue Mechanik (falls du nur schneller willst)
`vmax` 6 → 9 und `schub` 1,9 → 2,6. Dann ist er besser nutzbar, aber weiter reines Dauer-Gas. Ich würde das nur zusätzlich zu A machen, wenn Kette 0 dir zu zäh ist (z. B. vmax 7).

### Auswirkungen auf andere Dinge
- Profi-Roboter („auto“-Upgrades) und die README-Rechnung „115 von 148 Leveln“ ändern sich. Ich würde die Roboter-Fahrt nach der Änderung neu messen.
- Upgrade „Sprungfeder“ (Motor): bleibt, hebt zusätzlich die Tempo-Obergrenze der Kette.
- Upgrades, Preis und Beschreibung im Shop passen an („Hüpf im Takt!“).

---

## 2. Online-Rennen: „Zufällig“ für Strecke und Auto

### Befund (bestätigt)

- **Strecke:** Wird nur **einmal** beim Aufmachen des Raums gewürfelt (`spiel.js` ca. Zeile 2978, Knopf „Rennen aufmachen“). Das Ergebnis wird als feste Einstellung `einst` im Raum gespeichert (`mehrspieler-api.php` `erstellen`), und jedes „Nochmal“ nutzt dieselbe `einst`. Deine Beobachtung stimmt also: Die Strecke bleibt immer gleich.
- **Auto:** „Gleiches Auto“ würfelt tatsächlich bei **jedem** Start neu (`pruefeStart`), mit Würfel-Animation (`autoWuerfeln`). Das stimmt also schon.
- Es gibt keine Möglichkeit, **Strecke** und **Auto** getrennt zufällig zu wählen. „🎲 Überraschung“ bei der Strecke ist nur ein Würfeln beim Anlegen, und in der Lobby sieht man danach eine ganz normale feste Strecke.
- Kleinigkeit: Bei Überraschung werden nur Level 1 bis 3 gewürfelt (`[0, 1, 2]`), kein Profi-Level, und nie „Wer kommt weiter?“. Das ist vermutlich gewollt.

### Vorschlag

**Auswahl beim Anlegen** (zwei getrennte Schalter):

| Strecke | Autos |
|---|---|
| feste Strecke (wie jetzt) **oder** 🎲 bei jedem Rennen neu | 🚗 Jeder sein Auto **oder** 🎲 Gleiches Zufallsauto für beide (bei jedem Rennen neu) |

**Ablauf bei jedem Start (auch bei „Nochmal“):**
1. Beide bereit, der Gastgeber würfelt.
2. **Zuerst die Strecke** (nur wenn 🎲): Würfel-Animation „Welche Strecke?“, Ergebnis mit Welt-Emoji und Name.
3. **Dann das Auto** (nur wenn 🎲): bestehende Würfel-Animation.
4. Ampel, Rennen.

Technik:
- `einst` bekommt zwei Flags: `zufallStrecke` und `autos: "gleich"` bleibt für das Zufallsauto. Wichtig: `mehrspieler-api.php` filtert `einst` mit einer Positivliste (Zeilen 270 bis 275). Dort muss `zufallStrecke` ergänzt werden, sonst wird es gelöscht. Der Server selbst würfelt nichts.
- Die gewürfelte Strecke reist wie das Zufallsauto im Startpaket (`start.welt`, `start.stufe`, `start.endlos`). Das Startpaket geht ungefiltert durch `info()`, also keine Server-Änderung dafür. Beide Geräte lesen dieselben Werte, deshalb fahren beide dieselbe Strecke.
- Es wird nur aus Welten und Levels gewürfelt, die **beide** freigeschaltet haben (sonst Rennen auf Strecke, die der andere nicht hat). Dafür sendet jeder in `meineInfo()` seinen Freischalt-Stand mit (kleine Zahl pro Welt); der Gastgeber nimmt den Schnitt.
- Nie zweimal dieselbe Strecke direkt hintereinander (wenn es mehr als eine gibt).
- Raum-/Lobby-Anzeige: „🎲 Überraschungs-Strecke“ statt einer festen Welt, und im Rennraum steht nach dem ersten Rennen die zuletzt gefahrene Strecke als Info.
- Rückwärtskompatibilität: Alte Räume ohne `zufallStrecke` verhalten sich wie bisher. Ein altes Gerät im neuen Raum sieht die Flags nicht und würde die Strecke aus `einst.welt` nehmen. Deshalb wird `start.welt` mit Vorrang gelesen und `einst.welt` bleibt Rückfall. Der Service-Worker-Cache wird hochgezählt (ist in diesem Stand schon auf v68).

Aufwand: klein bis mittel (ca. 1,5 Stunden: UI-Schalter, `pruefeStart`/`onlineStart`, zweite Würfel-Animation, PHP-Positivliste, Test mit `test-zweispieler.html`).

Offene Frage: Soll die Strecken-Auswahl bei „Zufall“ auch „♾️ Wer kommt weiter?“ und Profi-Level umfassen? Mein Vorschlag: ja für Profi nur, wenn beide Spieler es freigeschaltet haben, Endlos nein.

---

## 3. Raketen-Knopf: Fehler gefunden und korrigiert

### Ursache
Der Raketen-Timer (`boostZeit`) läuft nur im normalen Fahrschritt herunter. In zwei Fällen bleibt er **stehen**, während die Anzeige weiter „Turbo läuft“ zeigt:

1. **Fahrt ist zu Ende** (`zustand "ende"`, Tank leer oder Ziel): `aktualisiere` kehrt sofort zurück, der Timer friert ein. Der Knopf bleibt halb gefüllt, orange und wackelt (`.an`, `extraWackeln`). Jedes Tippen sagt nur „Der Turbo läuft schon!“, passiert aber nichts.
2. **Im Katapult** (Datenwelt): `katapultSchritt` zählt den Timer nicht herunter, die Rakete „pausiert“ im Knopf.

### Korrektur (`fahrt.js`, `spiel.js`, `style.css`, `sw.js`)
- Timer (Rakete und Obst-Turbo) laufen im Katapult weiter und werden am Ende der Fahrt auf 0 gesetzt.
- `extraStand` meldet „Turbo an“ nicht mehr, wenn die Fahrt zu Ende ist.
- **Sichtbar deaktiviert:** Ohne gesammelten Kanister und ohne laufenden Turbo bekommt der Knopf `.leer`: grau, gestrichelter Rand, kein Leuchten, kein Wackeln, `aria-disabled`. Sobald ein lila Kanister eingesammelt ist, wird er wieder bunt und pulsiert (`.bereit`). Während der Turbo brennt, wackelt er wie bisher.
- Hinweis: Das Antippen eines leeren Knopfes zeigt weiter den Tipp „Sammle einen lila Raketen-Kanister“.

### Prüfung
Syntax von `fahrt.js` und `spiel.js` ist mit `node --check` geprüft. **Nicht im Browser ausprobiert**, bitte kurz am Handy testen: (a) Kanister einsammeln, Knopf wird bunt; (b) Turbo zünden, Knopf wackelt kurz und wird danach grau; (c) im Turbo ins Ziel fahren oder den Tank leeren, Knopf bleibt nicht orange.

---

## 4. Fortschrittsbalken und Ballon im Online-Rennen (umgesetzt, bitte ausprobieren)

### Fortschrittsbalken
- **Befund:** Der Kopf (34 px) saß auf einem 16-px-Balken und verdeckte genau die Stelle, auf die man schaut. Prozent und Position waren kaum ablesbar.
- **Neu:** Kein Kopf mehr. Der Balken ist höher (26 px) und **füllt sich von links** in Orange, ab 90 % wechselt er auf Grün („gleich geschafft“). Mittendrin steht groß die **Prozentzahl** („37 %“, weiß mit dunklem Rand), an 25/50/75 % sind dezente Teilstriche. Das 🏁 bleibt am Ende.
- **Gegner (Geist oder Online-Freund):** Unter dem Balken läuft ein schmaler **blauer Balken** mit dessen Fortschritt. So sieht man den Abstand auf einen Blick, ohne dass sich etwas überdeckt.
- Dateien: `index.html`, `style.css`, `spiel.js` (`hudAktualisieren`).

### Ballon-Hilfe schneller im Online-Rennen
- **Befund:** Nach einem Überschlag wartet das Spiel 2 s (mit Pedal 4 s), dann fliegt der Ballon 2,4 s. Beim Festhängen kommt er nach 6–8 s. Im Rennen gegeneinander sind das ca. 5–10 s Rückstand pro Unfall, kaum aufzuholen.
- **Neu (nur Online-Rennen, `ballonTempo` 0,5):** Wartezeit vor dem Ballon halbiert (1 s / 2 s, Festhängen 3–4 s), Flugzeit des Ballons 1,2 s statt 2,4 s. Allein und im Duell am selben Gerät bleibt alles wie bisher.
- Der Tank-Abzug nach dem Hoppla bleibt unverändert.
- Dateien: `fahrt.js` (Option `ballonTempo`), `spiel.js` (`starteFahrt`).
- Wenn dir das noch zu langsam oder zu schnell ist, ist der Faktor ein einziger Wert in `starteFahrt`.

Geprüft nur per `node --check`; **nicht im Browser getestet**.

---

## Was ich zur Freigabe von dir brauche

1. Pogo: **Vorschlag A (Takt-Kette)** umsetzen? Falls ja: Tempo-Obergrenze bei Kette 5 wie in der Tabelle (16 m/s) oder lieber niedriger (z. B. 13)? „Takt-Hilfe“ (großes Fenster) standardmäßig an?
2. Online: Zwei getrennte Zufalls-Schalter mit Würfeln „erst Strecke, dann Auto“ bei jedem Start. Passt das so, und gilt Profi-Level beim Zufall?
