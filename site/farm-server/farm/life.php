<?php
// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// A token's life as the farm page replays it, from the steps the site proved: back from the token, step by step by the
// outpoint each came from, to the egg a bird hatched from, and on to where that egg came from: a bird's burst, or the
// first egg, which fell from the sky (a copy of an egg is that egg, so a replication goes on back). Its times are the
// ones its own states record: an egg's laid, a bird's hatched, and each advance's.
declare(strict_types=1);
require_once __DIR__ . '/token.php';

/**
 * A token's life: ['from' => 'sky' | 'burst', 'laid' => when its egg was laid] and, for a bird, ['egg' => the traits of
 * the egg it hatched from (hex; an egg is drawn from its traits alone), 'hatched' => when, 'stages' => [[stage, when],
 * ...] each stage it reached after its hatch]; with 'burst' => the traits of the bird that burst into its egg, when that
 * is where its egg came from. Null when a step on the way is not kept with the outpoint it came from.
 * $proved: outpoint => [steps, the outpoint it came from, script].
 */
function farm_life(array $proved, string $outpoint): ?array
{
  $state = function (?string $at) use ($proved): ?array {
    $p = $at === null ? null : ($proved[$at] ?? null);
    if (!is_array($p) || count($p) < 3) return null;
    $s = fx_parse_script((string)hex2bin((string)$p[2]));
    return $s === null ? null : $s + ['script' => (string)$p[2], 'parent' => $p[1]];
  };
  $now = $state($outpoint);
  if ($now === null) return null;
  // a bird: back through its states to the egg it hatched from, each stage kept where it was first reached
  $bird = [];
  for ($s = $now; $s['phase'] === FX_PHOENIX; $s = $state($s['parent'])) {
    $bird[] = $s;
    if ($s['parent'] === null || $state($s['parent']) === null) return null;
  }
  $egg = $s;
  // the egg: back through its copies to a bird's burst, or to the first egg
  for ($e = $egg; $e['phase'] === FX_EGG && $e['parent'] !== null; $e = $next) {
    $next = $state($e['parent']);
    if ($next === null) return null;
    if ($next['phase'] === FX_PHOENIX) break;
  }
  $burst = $e['phase'] === FX_EGG && $e['parent'] !== null ? $state($e['parent']) : null;
  $life = ['from' => $burst === null ? 'sky' : 'burst', 'laid' => $egg['laid']] + ($burst === null ? [] : ['burst' => bin2hex($burst['traits'])]);
  if ($bird === []) return $life;
  $bird = array_reverse($bird);
  $stages = [];
  $reached = $bird[0]['stage'];
  foreach ($bird as $b) if ($b['stage'] > $reached) { $stages[] = [$b['stage'], $b['advanced']]; $reached = $b['stage']; }
  return $life + ['egg' => bin2hex($egg['traits']), 'hatched' => $bird[0]['hatched'], 'stages' => $stages];
}
