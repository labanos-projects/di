<?php
// Runs ON one.com (piped over SSH into `php`, in the live di/ dir). Uses the same DB credentials as the live API (read from
// the hand-managed db_connect.php). Read-only: writes DI's tables as JSON lines (schema + rows) to stdout.
// Used by .github/workflows/sync.yml; import.php reads the output.
const TABLES = ['players', 'tournaments', 'rounds', 'matches', 'match_results', 'roster_assignments',
    'di_accounts', 'di_sessions', 'shop_config', 'shop_products', 'shop_orders', 'shop_order_items'];
$src = file_get_contents('db_connect.php');
$c = [];
foreach (['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASS'] as $k) {
    if (!preg_match("/define\\('$k',\\s*'((?:[^'\\\\]|\\\\.)*)'\\)/", $src, $m)) { fwrite(STDERR, "no $k in db_connect.php\n"); exit(1); }
    $c[$k] = stripcslashes($m[1]);
}
$pdo = new PDO("mysql:host={$c['DB_HOST']};dbname={$c['DB_NAME']};charset=utf8mb4", $c['DB_USER'], $c['DB_PASS'],
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);

function out_line($v) { echo json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION), "\n"; }
function cell($v) { return ($v === null || mb_check_encoding((string) $v, 'UTF-8')) ? $v : ['b64' => base64_encode($v)]; }

$have = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
foreach (TABLES as $t) {
    if (!in_array($t, $have, true)) { out_line(['missing' => $t]); continue; }
    $create = $pdo->query("SHOW CREATE TABLE `$t`")->fetch(PDO::FETCH_NUM)[1];
    $cols = $pdo->query("SHOW COLUMNS FROM `$t`")->fetchAll(PDO::FETCH_COLUMN);
    out_line(['table' => $t, 'columns' => $cols, 'create' => $create]);
    $st = $pdo->query("SELECT * FROM `$t`");
    while ($r = $st->fetch(PDO::FETCH_ASSOC)) out_line(['row' => array_map('cell', array_values($r))]);
}
out_line(['end' => true, 'server' => $pdo->getAttribute(PDO::ATTR_SERVER_VERSION)]);
