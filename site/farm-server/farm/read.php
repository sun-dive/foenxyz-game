<?php
// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// One read of the farm, on the site: what the farm's key holds now, found as the wallet's scan finds it
// (src/foenxyzBuilder.js: scanIncomingFoenxyz, its cache too: a transaction in a block below the last one read is not
// read again), and each egg and bird walked back to the first egg by the wallet's walk (walk.php), each step proved
// once and kept for good, with the outpoint it came from and its script, so each token's life can be followed back
// (life.php) for the page's replays; and each egg's own traits are worked out from its block (dna.php) for its DNA scan.
// What it proved is the farm the page draws. One read at a time; past its time a read stops, keeps what it has done, and
// the next goes on from there. After a read that finished, only the answers it used are kept. Pinned to the wallet by
// checks/farm-check/site-check.mjs.
declare(strict_types=1);
require_once __DIR__ . '/chain.php';
require_once __DIR__ . '/walk.php';
require_once __DIR__ . '/life.php';
require_once __DIR__ . '/dna.php';

const FARM_READ_SECONDS = 240;   // how long one read may ask the chain; the next read goes on from where it stopped

/** A file of the farm's own, as JSON, or null. */
function farm_load(array $conf, string $name): ?array
{
  $j = @file_get_contents(farm_path($conf, $name));
  $a = $j === false ? null : json_decode($j, true);
  return is_array($a) ? $a : null;
}

function farm_save(array $conf, string $name, array $value): void
{
  farm_write(farm_path($conf, $name), json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
}

/**
 * What a key holds, as the wallet's scanIncomingFoenxyz finds it, less its seller notes: every transaction in the
 * address's history and among its unspent outputs is read, but one in a block below the block last read to; each
 * output the key holds gives its script; and of those scripts and the ones held before, every output still unspent
 * and not spent by a transaction read is the key's. $scan is what the last read left: ['readTo', 'scripts'].
 * @return array{tokens:list<array>,scan:array}
 */
function farm_held(FarmChain $chain, string $address, string $keyHex, ?array $scan): array
{
  $mine = strtolower($keyHex);
  $cand = [];
  fx_quiet(function () use ($chain, $address, &$cand) {
    foreach ($chain->fullAddressHistory($address) as $id => $h) $cand[(string)$id] = $h ?: 0;
  });
  fx_quiet(function () use ($chain, $address, &$cand) {
    foreach ($chain->utxos($address) as $u) if (is_string($u['txId']) && !isset($cand[$u['txId']])) $cand[$u['txId']] = 0;
  });
  $scripts = array_fill_keys($scan['scripts'] ?? [], true);
  $since = isset($scan['readTo']) ? (int)$scan['readTo'] - 1 : -1;
  $top = (int)($scan['readTo'] ?? 0);
  $lowestFailed = PHP_INT_MAX;
  $spentByRead = [];
  foreach ($cand as $txId => $h) {
    $txId = (string)$txId;
    if ($h > $top) $top = $h;
    if ($since >= 0 && $h > 0 && $h <= $since) continue;
    $tx = fx_quiet(fn() => $chain->sourceTransaction($txId));
    if ($tx === null) { if ($h > 0) $lowestFailed = min($lowestFailed, $h); continue; }
    foreach ($tx->inputs as $i) $spentByRead[bin2hex(strrev($i['txid'])) . ':' . $i['vout']] = true;
    foreach ($tx->outputs as $o) {
      $s = fx_parse_script($o['script']);
      if ($s !== null && bin2hex($s['holder']) === $mine) $scripts[bin2hex($o['script'])] = true;
    }
  }

  $found = [];
  $seen = [];
  $hashOf = [];
  foreach (array_keys($scripts) as $lockHex) $hashOf[(string)$lockHex] = bin2hex(strrev(hash('sha256', (string)hex2bin((string)$lockHex), true)));
  $bulk = fx_quiet(fn() => $chain->unspentByScriptHashes(array_values($hashOf)));
  foreach ($hashOf as $lockHex => $hash) {
    if ($bulk !== null) {
      if (!isset($bulk[$hash])) continue;
      $unspent = $bulk[$hash];
    } else {
      $unspent = fx_quiet(fn() => $chain->unspentByScriptHash($hash));
      if ($unspent === null) continue;
    }
    foreach ($unspent as $u) {
      $key = "{$u['txId']}:{$u['outputIndex']}";
      if (isset($seen[$key]) || isset($spentByRead[$key])) continue;
      $seen[$key] = true;
      $found[] = ['txId' => $u['txId'], 'outputIndex' => $u['outputIndex'], 'lockHex' => (string)$lockHex, 'satoshis' => $u['satoshis'] ?? 1]
        + (fx_falsy($u['height'] ?? null) ? [] : ['height' => $u['height']]);
    }
  }
  $readTo = $lowestFailed === PHP_INT_MAX ? $top : min($top, $lowestFailed);
  return ['tokens' => $found, 'scan' => ['readTo' => $readTo, 'scripts' => array_values(array_unique(array_column($found, 'lockHex')))]];
}

/** What the walk asks the chain, as the wallet's walk deps do: each transaction, the first egg's proof, and a hatch's
 * egg's block, each proof and block asked once a read. */
function farm_walk_deps(FarmChain $chain): array
{
  $once = function (callable $find): callable {
    $found = [];
    return function ($key) use ($find, &$found) {
      $k = (string)$key;
      if (array_key_exists($k, $found)) return $found[$k];
      $v = $find($key);
      if ($v !== null) $found[$k] = $v;
      return $v;
    };
  };
  return [
    'tx' => fn(string $id) => $chain->sourceTransaction($id),
    'proof' => $once(fn($id) => $chain->merkleProof((string)$id)),
    'blockOf' => $once(fn($id) => $chain->txConfirmation((string)$id)),
    'headerBytes' => fn(string $hash) => $chain->blockHeaderBytes($hash),
  ];
}

/** Whether a read is under way. */
function farm_reading(array $conf): bool
{
  $lock = @fopen(farm_path($conf, 'read.lock'), 'c');
  if ($lock === false) return false;
  $free = flock($lock, LOCK_EX | LOCK_NB);
  if ($free) flock($lock, LOCK_UN);
  fclose($lock);
  return !$free;
}

/** Whether a visit should start a read: never read, a read left unfinished, or the last read FARM_RECHECK ago. */
function farm_due(array $conf, ?array $farm): bool
{
  return $farm === null || !empty($farm['unfinished']) || $conf['now'] - (int)($farm['readAt'] ?? 0) >= FARM_RECHECK;
}

/** After a read that finished: every answer it did not use goes, and with them what the site kept before. */
function farm_prune(array $conf, array $used): void
{
  $keep = [];
  foreach (array_keys($used) as $k) $keep[hash('sha256', (string)$k) . '.json'] = true;
  $dir = farm_path($conf, 'answers');
  foreach (is_dir($dir) ? (scandir($dir) ?: []) : [] as $name)
    if ($name !== '.' && $name !== '..' && !isset($keep[$name])) @unlink("$dir/$name");
  foreach (['allowed.json', 'allowed.lock'] as $old) @unlink(farm_path($conf, $old));
}

/**
 * One read of the farm, unless one is under way: the farm's tokens, each walked from the steps already proved,
 * every new step kept for good, and the farm written for the page. Returns whether it read.
 */
function farm_read(array $conf): bool
{
  @mkdir(rtrim($conf['data'], '/'), 0750, true);
  $lock = @fopen(farm_path($conf, 'read.lock'), 'c');
  if ($lock === false || !flock($lock, LOCK_EX | LOCK_NB)) { if ($lock !== false) fclose($lock); return false; }
  try {
    $chain = new FarmChain($conf, microtime(true) + ($conf['readSeconds'] ?? FARM_READ_SECONDS));
    // each outpoint proved: [its steps back to the first egg, the outpoint its token came from, its script]; one kept as
    // its steps alone, from before the line was kept, is walked again once, so its line can be followed
    $proved = array_filter(farm_load($conf, 'proved.json') ?? [], 'is_array');
    $keep = function (FxWalk $walk, array $steps) use (&$proved): void {
      $from = $walk->parents();
      foreach ($steps as [$o, $n, $s]) $proved[$o] = [$n, $from[$o] ?? null, $s];
    };
    $last = farm_load($conf, 'farm.json');
    $lastOf = [];
    foreach ($last['farm'] ?? [] as $t) $lastOf[$t['outpoint']] = array_intersect_key($t, ['walk' => 0, 'life' => 0, 'dna' => 0]);
    $farm = null;
    $unfinished = false;
    try {
      $held = farm_held($chain, FARM_ADDRESS, FARM_KEY, farm_load($conf, 'scan.json'));
      farm_save($conf, 'scan.json', $held['scan']);
      $deps = farm_walk_deps($chain);
      $farm = [];
      foreach ($held['tokens'] as $t) {
        $outpoint = "{$t['txId']}:{$t['outputIndex']}";
        $entry = ['outpoint' => $outpoint, 'script' => $t['lockHex'], 'satoshis' => $t['satoshis']] + (isset($t['height']) ? ['height' => $t['height']] : []);
        $before = ($lastOf[$outpoint] ?? []) + ['walk' => null, 'life' => null];
        if ($unfinished) { $farm[] = $entry + $before; continue; }
        $walk = new FxWalk($deps, FX_GENESIS, array_map(fn(array $p) => $p[0], $proved));
        try {
          $r = $walk->walk($outpoint, $t['lockHex']);
        } catch (FarmOutOfTime) {
          $unfinished = true;
          $keep($walk, $walk->proven());
          $farm[] = $entry + $before;
          continue;
        } catch (Throwable $e) {
          $r = ['result' => 'unread', 'reason' => $e->getMessage(), 'proved' => $walk->proven()];
        }
        $keep($walk, $r['proved']);
        unset($r['proved']);
        // the block it was born in cannot change, nor its header: with no answer now, its traits are those read before
        $dna = $before['dna'] ?? null;
        try {
          $dna = farm_dna($deps, $t['txId'], (string)hex2bin($t['lockHex'])) ?? $dna;
        } catch (FarmOutOfTime) {
          $unfinished = true;
        } catch (Throwable) {
        }
        $farm[] = $entry + ['walk' => $r, 'life' => $r['result'] === 'proved' ? farm_life($proved, $outpoint) : null] + ($dna === null ? [] : ['dna' => $dna]);
      }
    } catch (FarmOutOfTime) {
      $unfinished = true;
    }
    farm_save($conf, 'proved.json', $proved);
    farm_save($conf, 'farm.json', ['readAt' => $conf['now'], 'unfinished' => $unfinished, 'farm' => $farm ?? ($last['farm'] ?? [])]);
    if (!$unfinished) farm_prune($conf, $chain->used);
    return true;
  } finally {
    flock($lock, LOCK_UN);
    fclose($lock);
  }
}
