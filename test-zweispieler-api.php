<?php
declare(strict_types=1);

/*
 * Test-Relais für test-zweispieler.html (nur zum Ausprobieren).
 * Speichert Nachrichten pro Raum in test-daten/<raum>.json und
 * liefert neue Nachrichten ab einer Nummer aus. Keine Anmeldung,
 * Nachrichten älter als 60 s werden entfernt.
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$raum = preg_replace('/[^a-z0-9-]/', '', strtolower((string)($_GET['raum'] ?? '')));
if ($raum === '') {
    $raum = 'test';
}
$aktion = (string)($_GET['aktion'] ?? 'holen');

$ordner = __DIR__ . '/test-daten';
if (!is_dir($ordner)) {
    mkdir($ordner, 0755, true);
}

$datei = $ordner . '/' . $raum . '.json';
$fp = fopen($datei, 'c+');
if ($fp === false) {
    http_response_code(500);
    echo json_encode(['fehler' => 'Datei nicht schreibbar']);
    exit;
}

flock($fp, LOCK_EX);
$inhalt = stream_get_contents($fp);
$daten = ($inhalt !== false && $inhalt !== '') ? json_decode($inhalt, true) : null;
if (!is_array($daten)) {
    $daten = ['letzte' => 0, 'nachrichten' => []];
}

$jetzt = time();
$daten['nachrichten'] = array_values(array_filter(
    $daten['nachrichten'],
    static fn($m) => $m['zeit'] > $jetzt - 60
));

if ($aktion === 'senden') {
    $roh = (string)file_get_contents('php://input');
    $nachricht = json_decode($roh, true);
    if (is_array($nachricht) && strlen($roh) <= 2048) {
        $daten['letzte']++;
        $daten['nachrichten'][] = ['id' => $daten['letzte'], 'zeit' => $jetzt, 'daten' => $nachricht];
        $daten['nachrichten'] = array_slice($daten['nachrichten'], -300);
    }
    $antwort = ['ok' => true];
} else {
    $seit = isset($_GET['seit']) ? (int)$_GET['seit'] : -1;
    if ($seit < 0) {
        $seit = $daten['letzte'];     // erste Abfrage: nur ab jetzt
    }
    $neu = array_values(array_filter(
        $daten['nachrichten'],
        static fn($m) => $m['id'] > $seit
    ));
    $antwort = ['letzte' => $daten['letzte'], 'nachrichten' => $neu];
}

ftruncate($fp, 0);
rewind($fp);
fwrite($fp, json_encode($daten));
fflush($fp);
flock($fp, LOCK_UN);
fclose($fp);

echo json_encode($antwort);
