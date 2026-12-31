<?php
// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// An egg's own 42 traits, for the farm page's DNA scan. Its script lists its parent's; its own, the ones it hatches with,
// are each a step down from those, the same, or a step up, by the header of the block it was born in, so they are fixed
// once that block is mined. The wallet's reading of them (src/foenxyzBuilder.js: hatchTraits; src/app.js: fxBirthTxId),
// pinned to it by checks/farm-check/site-check.mjs.
declare(strict_types=1);
require_once __DIR__ . '/token.php';

/** The traits an egg hatches with: its parent's 42, each moved by its half-byte of the header's dice. */
function fx_hatch_traits(string $parent, string $header): string
{
  if (strlen($header) !== 80) throw new RuntimeException('a block header is 80 bytes');
  $dice = hash('sha256', fx_dsha256($header));
  // the high halves of its first 20 bytes, then their low halves, then the rest as they come
  $halves = '';
  foreach ([0, 1] as $low) for ($i = 0; $i < 20; $i++) $halves .= $dice[2 * $i + $low];
  $halves .= substr($dice, 40);
  $own = '';
  foreach (str_split($parent) as $i => $t) {
    $half = hexdec($halves[$i]);
    $own .= chr(max(0, min(126, ord($t) + ($half < 5 ? -1 : ($half < 11 ? 0 : 1)))));
  }
  return $own;
}

/**
 * An egg's own traits, in hex; null for a bird, whose script lists its own, and for an egg whose block is not mined yet.
 * $deps: blockOf and headerBytes, as the walk's (walk.php).
 */
function farm_dna(array $deps, string $txid, string $script): ?string
{
  $s = fx_parse_script($script);
  if ($s === null || $s['phase'] !== FX_EGG) return null;
  $born = $s['born'] === str_repeat("\0", 32) ? $txid : bin2hex(strrev($s['born']));
  $block = ($deps['blockOf'])($born)['blockHash'] ?? null;
  return $block === null ? null : bin2hex(fx_hatch_traits($s['traits'], ($deps['headerBytes'])($block)));
}
