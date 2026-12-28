<?php
// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The chain as record.mjs kept it, for the checks (router.php, site-check.mjs): an answer by the request that asked
// it, and a bulk unspent request answered as the chain answered each script in it, whatever else was asked with it.
// The copy for the wallet's side is replaying() in answers.mjs.
declare(strict_types=1);

/** @return array{status:int,text:string}|null the answer kept for this request, or null when none was */
function farm_recorded(array $answers, string $key): ?array
{
  if (isset($answers[$key])) return $answers[$key];
  if (!preg_match('#^POST (\S+/scripts/(?:unconfirmed/)?unspent) (\{.*\})$#s', $key, $m)) return null;
  $scripts = json_decode($m[2], true)['scripts'] ?? null;
  if (!is_array($scripts)) return null;
  $entries = [];
  foreach ($scripts as $s) {
    $found = null;
    foreach ($answers as $k => $a) {
      if (!preg_match('#^POST (\S+) (\{.*\})$#s', (string)$k, $n) || $n[1] !== $m[1] || (int)$a['status'] !== 200) continue;
      $body = json_decode($n[2], true)['scripts'] ?? null;
      $list = json_decode((string)$a['text'], true);
      $i = is_array($body) ? array_search($s, $body, true) : false;
      if ($i !== false && is_array($list) && isset($list[$i])) { $found = $list[$i]; break; }
    }
    if ($found === null) return null;
    $entries[] = $found;
  }
  return ['status' => 200, 'text' => (string)json_encode($entries, JSON_UNESCAPED_SLASHES)];
}
