<?php
// Fills the %%NAME%% placeholders in db_connect.php from environment variables (Cloud Run env / Secret Manager).
$map = [];
foreach (['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASS'] as $k) {
    $v = getenv($k);
    if ($v !== false && $v !== '') $map["%%$k%%"] = str_replace(['\\', "'"], ['\\\\', "\\'"], $v);
}
$f = '/var/www/html/di/db_connect.php';
file_put_contents($f, strtr(file_get_contents($f), $map));
