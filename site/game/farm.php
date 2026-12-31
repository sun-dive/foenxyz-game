<?php
// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm on foen.xyz (design doc §1: the site remembers the farm's history and proves each egg and bird once; build
// plan Phase 5, step 1). Neither the page nor any visitor asks a chain service; only the site does.
// - GET: the farm as the site last proved it, each egg and bird with its script and its line back to the first egg, an
//   egg with its own traits too (farm-server/farm/dna.php), so the page draws it at once; `reading` while the site is
//   reading the chain; and the sky over the farm at the nearest midnight, its stars' turn and its Moon
//   (farm-server/farm/sky.php).
// - A GET that finds the farm last read FARM_RECHECK ago or more, or a read left unfinished, starts a read once its
//   answer has gone (farm-server/farm/read.php): what the farm's key holds, and each egg and bird walked back, every
//   step proved once and kept for good. One read at a time; it stops after a set time and the next goes on.
// - An answer that cannot change (a transaction, a mined transaction's block, its proof once that reaches its block's
//   root, a block's header) is asked of the chain once; the farm's history and coins, and a transaction's block and
//   proof while it is in none, are asked again once due. After a read, only the answers it used are kept.
// - Every chain call goes through jetmora's server queue (wallet/bsv/http.php, unchanged), and a proof is checked by
//   jetmora's SPV code (wallet/bsv/spv.php, unchanged). When the chain does not answer, an answer kept before is used,
//   however old.
declare(strict_types=1);

$farmLib = __DIR__ . (is_dir(__DIR__ . '/../farm-server') ? '/../farm-server' : '/../foenxyz-farm-server');
require_once "$farmLib/farm/read.php";
require_once "$farmLib/farm/sky.php";

const FARM_ADDRESS = '13ppt9MvDx6CqL68wFWE16fDUEcwJL6qEb';
// Its eggs and birds name their holder by public key; the farm's address is this key's hash.
const FARM_KEY = '02b78c30a766545f64c645a319326f32558c63806e1d975d7cd86ff472c70e0615';
const FARM_DATA = '/srv/data/foenxyz-farm';
// The queue's lock folder, the server's one chain queue: every site on it that asks a chain service passes this folder to
// jetmora's queue, so each service's one lock file paces them all.
const FARM_QUEUE = '/srv/data/chain-queue';

/** Runs a read once the answer has gone: PHP-FPM sends it first. Under php -S (the checks) the read runs before. */
function farm_after_answer(array $conf, callable $read): void
{
  if (function_exists('fastcgi_finish_request')) {
    fastcgi_finish_request();
    ignore_user_abort(true);
    set_time_limit(0);
    $read();
  } elseif (!empty($conf['readInline'])) {
    $read();
  }
}

function farm_main(array $conf): void
{
  header('X-Content-Type-Options: nosniff');
  if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    http_response_code(405);
    echo '{"error":"ask by GET"}';
    return;
  }
  $farm = farm_load($conf, 'farm.json');
  $start = farm_due($conf, $farm) && !farm_reading($conf);
  $text = json_encode(['farm' => $farm['farm'] ?? [], 'reading' => $start || farm_reading($conf), 'sky' => farm_sky((int)$conf['now'])],
    JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)
    ?: '{"farm":[],"reading":false}';
  // A browser that has this answer already is told so, and keeps its copy
  $tag = substr(hash('sha256', $text), 0, 32);
  header('Content-Type: application/json');
  header('Cache-Control: no-cache');
  header("ETag: \"$tag\"");
  if (str_contains((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''), $tag)) http_response_code(304);
  else echo $text;
  if ($start) farm_after_answer($conf, fn() => farm_read($conf));
}

if (!defined('FARM_TEST')) farm_main(['data' => FARM_DATA, 'now' => time(), 'http' => new BsvHttp('farm_stream', 3, RateLimiter::DEFAULT_GAP_MS, FARM_QUEUE)]);
