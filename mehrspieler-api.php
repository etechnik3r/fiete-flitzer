<?php
declare(strict_types=1);

/*
 * Fiete Flitzer – Online-Rennen (Lobby + Relais)
 * ---------------------------------------------------------------------------
 * Ein kleiner Vermittler für Geisterrennen zu zweit über das Internet.
 * Der Server rechnet keine Physik: Jedes Gerät fährt sein eigenes Auto und
 * schickt nur seine Lage (für den Geist beim anderen) und am Ende sein Ergebnis.
 *
 * Alles läuft über POST mit JSON. Aktionen:
 *   liste      offene Rennen (Gastgeber noch da, noch kein Gast)
 *   erstellen  neues Rennen aufmachen        → { raum, token }
 *   beitreten  einem offenen Rennen beitreten → { raum, token } | { fehler }
 *   sync       Lebenszeichen + eigener Zustand (info, start) + Nachrichten
 *              senden/abholen                 → { jetzt, raum, letzte, nachrichten }
 *   verlassen  Rennen verlassen (Gastgeber: Rennen wird geschlossen)
 *
 * Prüfen im Browser:  mehrspieler-api.php?pruefen  zeigt PHP-Version und ob
 * die Raum-Dateien geschrieben werden können (ohne Pfade, ohne Daten).
 *
 * Speicherort: mehrspieler-daten/ – falls PHP dort nicht schreiben darf (der
 * Ordner wurde per FTP angelegt und gehört evtl. einem anderen Benutzer),
 * weicht der Vermittler auf den Temp-Ordner des Servers aus.
 *
 * Kindersicherheit / Datenschutz: kein Chat, keine Konten, keine IP-Adressen
 * gespeichert. Räume liegen nur als kleine Dateien in mehrspieler-daten/ und
 * werden gelöscht, sobald beide Spieler eine Weile nichts mehr senden.
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const WEG_NACH     = 10;      // s ohne Lebenszeichen: Spieler gilt als weg
const LOESCHEN     = 60;      // s ohne Lebenszeichen beider: Raum wird gelöscht
const MAX_RAEUME   = 60;
const MAX_ANFRAGE  = 24000;   // Bytes
const MAX_INFO     = 3000;    // Bytes je Spieler-Info
const MAX_NACHR    = 400;     // gepufferte Nachrichten je Raum
const ZEICHEN      = ['🦊','🐼','🐸','🦁','🐯','🐨','🐙','🦄','🐢','🐬','🦉','🐝','🦖','🐧','🐰','🦒'];

function antwort(array $a, int $code = 200): void
{
    http_response_code($code);
    echo json_encode($a, JSON_UNESCAPED_UNICODE);
    exit;
}

function jetztMs(): int
{
    return (int)round(microtime(true) * 1000);
}

/** Kann PHP in diesem Ordner wirklich Dateien anlegen? (echte Probe statt is_writable) */
function schreibbar(string $ordner): bool
{
    if (!is_dir($ordner)) {
        @mkdir($ordner, 0755, true);
    }
    if (!is_dir($ordner)) {
        return false;
    }
    $probe = $ordner . '/probe-' . bin2hex(random_bytes(4)) . '.tmp';
    $ok = @file_put_contents($probe, 'ok') === 2;
    @unlink($probe);
    return $ok;
}

function kandidaten(): array
{
    return [
        'spielordner' => __DIR__ . '/mehrspieler-daten',
        'temp'        => rtrim(sys_get_temp_dir(), '/\\') . '/fiete-flitzer-mehrspieler-' . substr(md5(__DIR__), 0, 10),
    ];
}

function waehleOrdner(): ?string
{
    // Zuletzt erfolgreichen Ordner merken wäre schön, kostet aber nur eine kleine Probe je Anfrage
    foreach (kandidaten() as $ordner) {
        if (schreibbar($ordner)) {
            return $ordner;
        }
    }
    return null;
}

$methode = $_SERVER['REQUEST_METHOD'] ?? '';
if ($methode === 'GET' && isset($_GET['pruefen'])) {
    $bericht = ['php' => PHP_VERSION, 'ordner' => []];
    foreach (kandidaten() as $name => $ordner) {
        $bericht['ordner'][$name] = schreibbar($ordner) ? 'ok' : 'nicht beschreibbar';
    }
    $w = waehleOrdner();
    $bericht['ergebnis'] = $w === null ? 'FEHLER: nirgends beschreibbar' : 'ok (' . array_search($w, kandidaten(), true) . ')';
    antwort($bericht);
}
if ($methode !== 'POST') {
    antwort(['fehler' => 'nur POST'], 405);
}
$roh = (string)file_get_contents('php://input', false, null, 0, MAX_ANFRAGE + 1);
if (strlen($roh) > MAX_ANFRAGE) {
    antwort(['fehler' => 'zu groß'], 413);
}
$in = json_decode($roh, true);
if (!is_array($in)) {
    antwort(['fehler' => 'kein JSON'], 400);
}

$ORDNER = waehleOrdner();
if ($ORDNER === null) {
    antwort(['fehler' => 'Speicher nicht beschreibbar'], 500);
}
define('ORDNER', $ORDNER);

/* ---------- Helfer ---------- */
function raumId($v): string
{
    return preg_replace('/[^a-z0-9]/', '', strtolower((string)$v));
}

function dateiVon(string $id): string
{
    return ORDNER . '/raum-' . $id . '.json';
}

function zufall(int $n): string
{
    $z = 'abcdefghjkmnpqrstuvwxyz23456789';
    $s = '';
    for ($i = 0; $i < $n; $i++) {
        $s .= $z[random_int(0, strlen($z) - 1)];
    }
    return $s;
}

/** Spieler-Info (Name, Aussehen, Auto, bereit …) – nur kleine JSON-Objekte. */
function info($v): array
{
    if (!is_array($v)) {
        return [];
    }
    $j = json_encode($v, JSON_UNESCAPED_UNICODE);
    if ($j === false || strlen($j) > MAX_INFO) {
        return [];
    }
    return $v;
}

/** Raum öffnen und sperren. Rückgabe [Dateizeiger, Daten] oder null. */
function oeffne(string $id, bool $neu = false): ?array
{
    if ($id === '') {
        return null;
    }
    $datei = dateiVon($id);
    if (!$neu && !is_file($datei)) {
        return null;
    }
    $fp = @fopen($datei, $neu ? 'x+' : 'r+');
    if ($fp === false) {
        return null;
    }
    flock($fp, LOCK_EX);
    $inhalt = stream_get_contents($fp);
    $d = ($inhalt !== false && $inhalt !== '') ? json_decode($inhalt, true) : null;
    if (!$neu && !is_array($d)) {
        flock($fp, LOCK_UN);
        fclose($fp);
        return null;
    }
    return [$fp, is_array($d) ? $d : []];
}

function schliesse($fp, ?array $d): void
{
    if ($d !== null) {
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($d, JSON_UNESCAPED_UNICODE));
        fflush($fp);
    }
    flock($fp, LOCK_UN);
    fclose($fp);
}

function loesche($fp, string $id): void
{
    flock($fp, LOCK_UN);
    fclose($fp);
    @unlink(dateiVon($id));
}

/** Welche Rolle hat dieses Token im Raum? 'h' (Gastgeber), 'g' (Gast) oder null */
function rolle(array $d, $token): ?string
{
    $token = (string)$token;
    if ($token === '') {
        return null;
    }
    foreach (['h', 'g'] as $r) {
        if (!empty($d['spieler'][$r]) && hash_equals($d['spieler'][$r]['token'], $token)) {
            return $r;
        }
    }
    return null;
}

/** Öffentliche Sicht auf den Raum (ohne Tokens) */
function sicht(array $d, ?string $ich): array
{
    $jetzt = time();
    $sp = [];
    foreach (['h', 'g'] as $r) {
        $s = $d['spieler'][$r] ?? null;
        $sp[$r] = $s ? ['info' => $s['info'], 'da' => ($jetzt - $s['gesehen']) <= WEG_NACH] : null;
    }
    return [
        'id' => $d['id'], 'zeichen' => $d['zeichen'], 'einst' => $d['einst'],
        'status' => $d['status'], 'start' => $d['start'], 'spieler' => $sp, 'ich' => $ich,
    ];
}

/** Alte Räume wegräumen (ab und zu) */
function aufraeumen(): void
{
    $jetzt = time();
    foreach (glob(ORDNER . '/raum-*.json') ?: [] as $f) {
        if ($jetzt - (int)@filemtime($f) > LOESCHEN) {
            @unlink($f);
        }
    }
}

/* ---------- Aktionen ---------- */
$aktion = (string)($in['aktion'] ?? '');

if ($aktion === 'liste') {
    if (random_int(0, 9) === 0) {
        aufraeumen();
    }
    $jetzt = time();
    $liste = [];
    foreach (glob(ORDNER . '/raum-*.json') ?: [] as $f) {
        if ($jetzt - (int)@filemtime($f) > WEG_NACH) {
            continue;
        }
        $d = json_decode((string)@file_get_contents($f), true);
        if (!is_array($d) || ($d['status'] ?? '') !== 'offen' || empty($d['spieler']['h'])) {
            continue;
        }
        if ($jetzt - $d['spieler']['h']['gesehen'] > WEG_NACH) {
            continue;
        }
        $liste[] = [
            'id' => $d['id'], 'zeichen' => $d['zeichen'], 'einst' => $d['einst'],
            'info' => $d['spieler']['h']['info'], 'seit' => $jetzt - $d['erstellt'],
        ];
    }
    usort($liste, static fn($a, $b) => $a['seit'] <=> $b['seit']);
    antwort(['jetzt' => jetztMs(), 'rennen' => array_slice($liste, 0, 30)]);
}

if ($aktion === 'erstellen') {
    aufraeumen();
    if (count(glob(ORDNER . '/raum-*.json') ?: []) >= MAX_RAEUME) {
        antwort(['fehler' => 'voll']);
    }
    $e = is_array($in['einst'] ?? null) ? $in['einst'] : [];
    $einst = [
        'autos'  => ($e['autos'] ?? '') === 'gleich' ? 'gleich' : 'frei',
        'welt'   => max(0, min(200, (int)($e['welt'] ?? 0))),
        'stufe'  => max(0, min(9, (int)($e['stufe'] ?? 0))),
        'endlos' => !empty($e['endlos']),
        // „Zufallsstrecke“ (Version 68): der Gastgeber würfelt vor jedem Start neu, die Strecke steht dann im Startpaket
        'zufallStrecke' => !empty($e['zufallStrecke']),
    ];
    for ($versuch = 0; $versuch < 5; $versuch++) {
        $id = zufall(6);
        $r = oeffne($id, true);
        if ($r === null) {
            continue;
        }
        [$fp] = $r;
        $token = bin2hex(random_bytes(12));
        $d = [
            'id' => $id, 'zeichen' => ZEICHEN[random_int(0, count(ZEICHEN) - 1)],
            // Messräume (online-messung.html) tauchen nie in der Lobby auf
            'erstellt' => time(), 'einst' => $einst, 'status' => empty($e['messung']) ? 'offen' : 'messung', 'start' => null,
            'spieler' => ['h' => ['token' => $token, 'gesehen' => time(), 'info' => info($in['info'] ?? null)], 'g' => null],
            'letzte' => 0, 'nachrichten' => [],
        ];
        schliesse($fp, $d);
        antwort(['raum' => $id, 'token' => $token, 'jetzt' => jetztMs()]);
    }
    antwort(['fehler' => 'kein Raum frei'], 500);
}

if ($aktion === 'beitreten') {
    $id = raumId($in['raum'] ?? '');
    $r = oeffne($id);
    if ($r === null) {
        antwort(['fehler' => 'weg']);
    }
    [$fp, $d] = $r;
    $h = $d['spieler']['h'] ?? null;
    if ($d['status'] !== 'offen' || !$h || time() - $h['gesehen'] > WEG_NACH) {
        schliesse($fp, null);
        antwort(['fehler' => 'weg']);
    }
    $token = bin2hex(random_bytes(12));
    $d['spieler']['g'] = ['token' => $token, 'gesehen' => time(), 'info' => info($in['info'] ?? null)];
    $d['status'] = 'voll';
    schliesse($fp, $d);
    antwort(['raum' => $id, 'token' => $token, 'jetzt' => jetztMs()]);
}

if ($aktion === 'sync' || $aktion === 'verlassen') {
    $id = raumId($in['raum'] ?? '');
    $r = oeffne($id);
    if ($r === null) {
        antwort(['fehler' => 'weg', 'jetzt' => jetztMs()]);
    }
    [$fp, $d] = $r;
    $ich = rolle($d, $in['token'] ?? '');
    if ($ich === null) {
        schliesse($fp, null);
        antwort(['fehler' => 'weg', 'jetzt' => jetztMs()]);
    }

    if ($aktion === 'verlassen') {
        if ($ich === 'h') {
            loesche($fp, $id);                       // Gastgeber geht: Rennen ist vorbei
        } else {
            $d['spieler']['g'] = null;               // Gast geht: Rennen ist wieder offen
            $d['status'] = 'offen';
            $d['start'] = null;
            $d['nachrichten'] = [];
            schliesse($fp, $d);
        }
        antwort(['ok' => true]);
    }

    $jetzt = time();
    $d['spieler'][$ich]['gesehen'] = $jetzt;
    if (isset($in['info'])) {
        $d['spieler'][$ich]['info'] = info($in['info']);
    }
    // Nur der Gastgeber gibt den Start frei (Rennen-Nummer, Startzeit, Zufallsauto)
    if ($ich === 'h' && array_key_exists('start', $in)) {
        $s = $in['start'];
        $d['start'] = is_array($s) ? info($s) : null;
    }
    // Gast schon lange weg? Dann ist das Rennen wieder offen.
    $g = $d['spieler']['g'] ?? null;
    if ($ich === 'h' && $g && $jetzt - $g['gesehen'] > 30) {
        $d['spieler']['g'] = null;
        $d['status'] = 'offen';
        $d['start'] = null;
    }

    // Nachrichten anhängen (Lage-Pakete, Ergebnis …)
    $neu = is_array($in['nachrichten'] ?? null) ? array_slice($in['nachrichten'], 0, 20) : [];
    foreach ($neu as $n) {
        if (!is_array($n)) {
            continue;
        }
        $d['letzte']++;
        $d['nachrichten'][] = ['id' => $d['letzte'], 'von' => $ich, 'zeit' => $jetzt, 'd' => $n];
    }
    $d['nachrichten'] = array_values(array_filter(
        array_slice($d['nachrichten'], -MAX_NACHR),
        static fn($m) => $m['zeit'] > $jetzt - 120
    ));

    $seit = isset($in['seit']) ? (int)$in['seit'] : 0;
    $fuerMich = [];
    foreach ($d['nachrichten'] as $m) {
        if ($m['id'] > $seit && $m['von'] !== $ich) {
            $fuerMich[] = ['id' => $m['id'], 'd' => $m['d']];
        }
    }
    $antwort = ['jetzt' => jetztMs(), 'raum' => sicht($d, $ich), 'letzte' => $d['letzte'], 'nachrichten' => $fuerMich];
    schliesse($fp, $d);
    antwort($antwort);
}

antwort(['fehler' => 'unbekannte Aktion'], 400);
