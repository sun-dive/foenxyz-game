<?php
// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// Serves site/game for site-check.mjs (php -S): farm.php with the chain replaced by the answers record.mjs kept
// (FARM_ANSWERS), its store in the check's folder (FARM_DATA), its clock FARM_DATA/now when the check sets one, a read
// stopped after FARM_DATA/asks requests to the chain when the check sets that, every request the site is sent written
// to FARM_DATA/served.log, and every question it puts to the chain to FARM_DATA/asked.log, MISSING before one never
// recorded. While FARM_DATA/down exists, the chain answers nothing but 503. The read a visit starts runs before the
// answer is sent, as php -S cannot send it first.
declare(strict_types=1);
define('FARM_TEST', true);
if (parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) !== '/farm.php') return false;
require __DIR__ . '/../../site/game/farm.php';
require __DIR__ . '/recorded.php';
$data = (string)getenv('FARM_DATA');
file_put_contents("$data/served.log", ($_SERVER['REQUEST_METHOD'] ?? '') . "\n", FILE_APPEND | LOCK_EX);
$answers = json_decode((string)file_get_contents((string)getenv('FARM_ANSWERS')), true)['answers'];
$chain = function (string $method, string $url, ?string $body, array $headers) use ($answers, $data): array {
  $key = farm_key($method, $url, $body);
  $a = farm_recorded($answers, $key);
  file_put_contents("$data/asked.log", ($a === null ? 'MISSING ' : '') . "$key\n", FILE_APPEND | LOCK_EX);
  if (is_file("$data/down")) return ['status' => 503, 'body' => '{"error":"down"}', 'headers' => []];
  return $a === null ? ['status' => 404, 'body' => '{"error":"never recorded"}', 'headers' => []]
    : ['status' => (int)$a['status'], 'body' => (string)$a['text'], 'headers' => []];
};
$now = is_file("$data/now") ? (int)file_get_contents("$data/now") : time();
$asks = is_file("$data/asks") ? ['readAsks' => (int)file_get_contents("$data/asks")] : [];
farm_main(['data' => $data, 'now' => $now, 'http' => new BsvHttp($chain, 3, 0, $data), 'readInline' => true] + $asks);
