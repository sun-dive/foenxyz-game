<?php
// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// foenxyz's walk, as the wallet walks a token back to the very first egg (src/foenxyzWalk.js): every step a spend that
// puts the token where the covenant puts it, each hatch's header its egg's own block or one lost beside it with real
// work at its difficulty and the egg's birth proved in that block by its Merkle proof, the first egg's Merkle proof
// reaching its block's root, and each transaction read hashing to its id. No other step asks for a proof. A step
// already proved is not walked again. A copy, pinned to the wallet by checks/farm-check/walk-pin.mjs.
declare(strict_types=1);
require_once __DIR__ . '/token.php';
require_once dirname(__DIR__) . '/wallet/bsv/transaction.php';
require_once dirname(__DIR__) . '/wallet/bsv/spv.php';

const FX_GENESIS = 'c5a2785dd4eefc19fdf71a4b42b76214e89977ef4df0eef9f5826b76e1d29735:0';
// Where each spend puts a token
const FX_TOKEN_OUTPUTS = [1 => [0, 1], 2 => [0], 3 => [0], 5 => [0], 6 => [0], 7 => [0], 8 => [0]];
const FX_SPEND_NAME = [1 => 'replication', 2 => 'transfer', 3 => 'hatch', 4 => 'burn', 5 => 'price change', 6 => 'buy', 7 => 'advance', 8 => 'burst'];
const FX_MAX_STEPS = 100000;
const FX_RANK = ['proved' => 2, 'waiting' => 1, 'not proved' => 0];

/** The first ten characters of an id, as the wallet names one in a reason. */
function fx_short(string $id): string { return substr($id, 0, 10) . '…'; }

/** A non-negative number written in hex, without leading zeros ('0' for none). */
function fx_big(string $hex): string { $t = ltrim(strtolower($hex), '0'); return $t === '' ? '0' : $t; }

/** Compares two numbers written by fx_big: -1, 0 or 1. */
function fx_big_cmp(string $a, string $b): int
{
  return strlen($a) === strlen($b) ? (strcmp($a, $b) <=> 0) : (strlen($a) <=> strlen($b));
}

/** Twice a number written by fx_big. */
function fx_big_double(string $a): string
{
  $out = '';
  $carry = 0;
  for ($i = strlen($a) - 1; $i >= 0; $i--) {
    $d = hexdec($a[$i]) * 2 + $carry;
    $out = dechex($d & 15) . $out;
    $carry = $d >> 4;
  }
  return fx_big(($carry ? '1' : '') . $out);
}

/** A header's target, from its bits, as the wallet's targetOf works it out. */
function fx_target(string $header): string
{
  $bits = unpack('V', substr($header, 72, 4))[1];
  $size = $bits >> 24;
  $mantissa = $bits & 0x007fffff;
  return $size <= 3 ? fx_big(dechex($mantissa >> (8 * (3 - $size)))) : fx_big(dechex($mantissa) . str_repeat('00', $size - 3));
}

/** Whether a header's hash is at or below its own target: real work, as the wallet's hasWork. */
function fx_has_work(string $header): bool
{
  return fx_big_cmp(fx_big(bin2hex(strrev(fx_dsha256($header)))), fx_target($header)) <= 0;
}

/** Whether a Merkle proof reaches the root it names, as the wallet's verifyMerkleProof (which compares the root as given). */
function fx_merkle_ok(array $proof): bool
{
  $root = $proof['merkleRoot'] ?? null;
  return is_string($root) && $root === strtolower($root)
    && MerkleProof::verify(['txId' => (string)($proof['txId'] ?? ''), 'merkleRoot' => $root, 'path' => $proof['path'] ?? []]);
}

/** A header's Merkle root, as a txid is written: its bytes 36 to 68, reversed (the wallet's rootOf). */
function fx_root_of(string $header): string { return bin2hex(strrev(substr($header, 36, 32))); }

/**
 * One walk. $deps gives what the walk asks the chain, as the wallet's walk deps do:
 *   tx(txid): BsvTx · proof(txid), the first egg's and each hatch's egg's birth: ['txId','blockHeight','merkleRoot',
 *   'path'], the root its block's header gives, or null while not in a block · blockOf(txid): ['blockHeight','time',
 *   'blockHash'] or null ·
 *   headerBytes(blockHash): the block's 80 bytes.
 * Each may throw when the chain gives no answer; the walk then throws too, as the wallet's does.
 */
final class FxWalk
{
  /** @var array<string,?BsvTx> */ private array $read = [];
  /** @var array<string,array> */ private array $walked = [];
  /** @var array<string,array{0:int,1:string}> */ private array $proven = [];
  /** @var array<string,?string> */ private array $parent = [];

  /** @param array<string,int>|null $known the outpoints already proved, each with its steps back to the first egg */
  public function __construct(private array $deps, private string $genesis = FX_GENESIS, private ?array $known = null) {}

  private function txOf(string $id): ?BsvTx
  {
    if (!array_key_exists($id, $this->read)) {
      $tx = ($this->deps['tx'])($id);
      $this->read[$id] = $tx->txid() === $id ? $tx : null;
    }
    return $this->read[$id];
  }

  private static function fail(string $reason, int $depth): array { return ['result' => 'not proved', 'reason' => $reason, 'steps' => $depth]; }
  private static function forged(string $id): string { return fx_short($id) . "'s transaction does not hash to its id"; }

  private function inBlock(string $id): ?string
  {
    $proof = ($this->deps['proof'])($id);
    if ($proof === null) return 'waiting';
    if (($proof['txId'] ?? null) !== $id) return fx_short($id) . "'s Merkle proof is another transaction's";
    if (!fx_merkle_ok($proof)) return fx_short($id) . "'s Merkle proof does not reach its block's root";
    return null;
  }

  private function hatchHeaderFault(string $header, string $eggTxid, array $eggState): ?string
  {
    if (strlen($header) !== 80) return 'its hatch brought no 80-byte header';
    $born = $eggState['born'] === str_repeat("\0", 32) ? $eggTxid : bin2hex(strrev($eggState['born']));
    $proof = ($this->deps['proof'])($born);
    if ($proof === null) return 'waiting';
    if (($proof['txId'] ?? null) !== $born) return "its egg's birth, " . fx_short($born) . ", has another transaction's Merkle proof";
    $inBlockOf = fn(string $h): bool => fx_merkle_ok(['txId' => $born, 'merkleRoot' => fx_root_of($h), 'path' => $proof['path'] ?? []]);
    $block = ($this->deps['blockOf'])($born);
    if (($block['blockHash'] ?? null) === null) return "its egg's birth, " . fx_short($born) . ', is in no block';
    if (bin2hex(strrev(fx_dsha256($header))) === $block['blockHash'])
      return $inBlockOf($header) ? null : "its egg's birth's Merkle proof does not reach its block's root";
    $own = ($this->deps['headerBytes'])($block['blockHash']);
    if (!$inBlockOf($own)) return "its egg's birth's Merkle proof does not reach its block's root";
    if (substr($header, 4, 32) !== substr($own, 4, 32)) return "its hatch's header is not its egg's block, {$block['blockHeight']}, nor a block lost beside it";
    if (!fx_has_work($header)) return "its hatch's header has too little work";
    $mine = fx_target($header);
    $theirs = fx_target($own);
    if (fx_big_cmp($mine, fx_big_double($theirs)) > 0 || fx_big_cmp($theirs, fx_big_double($mine)) > 0) return "its hatch's header is not at its egg's block's difficulty";
    return null;
  }

  private function parentOf(BsvTx $tx, string $txid, int $vout, int $depth): array
  {
    $fault = null;
    $best = null;
    foreach ($tx->inputs as $input) {
      $chunks = fx_chunks($input['script']);
      if (count($chunks) < FX_UNLOCK_PUSHES) continue;
      $id = bin2hex(strrev($input['txid']));
      $spentTx = $this->txOf($id);
      if ($spentTx === null) { $fault ??= self::forged($id); continue; }
      $state = fx_parse_script($spentTx->outputs[$input['vout']]['script'] ?? '');
      if ($state === null) continue;
      $spend = fx_pushed_number(fx_unlock_push($chunks, 'spend'));
      $outputs = is_int($spend) ? (FX_TOKEN_OUTPUTS[$spend] ?? []) : [];
      if (!in_array($vout, $outputs, true)) {
        $name = is_int($spend) ? (FX_SPEND_NAME[$spend] ?? null) : null;
        $fault ??= "output $vout of " . fx_short($txid) . ' is not where ' . ($name !== null ? "a $name" : 'its spend') . ' puts a token';
        continue;
      }
      $birthWaits = false;
      if ($spend === 3) {
        $wrong = $this->hatchHeaderFault((string)(fx_unlock_push($chunks, 'header')['data'] ?? ''), $id, $state);
        if ($wrong !== null && $wrong !== 'waiting') { $fault ??= $wrong; continue; }
        $birthWaits = $wrong === 'waiting';
      }
      $back = $this->from($id, $input['vout'], $depth + 1);
      $r = $back['result'] === 'proved' && $birthWaits ? ['result' => 'waiting', 'steps' => $back['steps'], 'waiting' => 1] : $back;
      if ($r['result'] === 'proved') return $r + ['from' => "$id:{$input['vout']}"];
      if ($best === null || FX_RANK[$r['result']] > FX_RANK[$best['result']]) $best = $r;
    }
    return $best ?? self::fail($fault ?? fx_short($txid) . ' spends no foenxyz token, so it does not go back to the first egg', $depth);
  }

  private function step(string $txid, int $vout, int $depth): array
  {
    $at = "$txid:$vout";
    if ($this->known !== null && array_key_exists($at, $this->known)) return ['result' => 'proved', 'steps' => $this->known[$at]];
    if ($depth > FX_MAX_STEPS) return self::fail('it goes back further than the walk follows', $depth);
    $tx = $this->txOf($txid);
    if ($tx === null) return self::fail(self::forged($txid), $depth);
    if (fx_parse_script($tx->outputs[$vout]['script'] ?? '') === null) return self::fail("output $vout of " . fx_short($txid) . ' is not a foenxyz token', $depth);
    if ($at === $this->genesis) {
      $own = $this->inBlock($txid);
      if ($own === 'waiting') return ['result' => 'waiting', 'steps' => 0, 'waiting' => 1];
      if ($own !== null) return self::fail($own, $depth);
      $back = ['result' => 'proved', 'steps' => -1];
    } else {
      $back = $this->parentOf($tx, $txid, $vout, $depth);
      if ($back['result'] === 'not proved') return $back;
      if ($back['result'] === 'waiting') return ['result' => 'waiting', 'steps' => $back['steps'] + 1, 'waiting' => 1];
    }
    $this->proven[$at] = [$back['steps'] + 1, bin2hex($tx->outputs[$vout]['script'])];
    $this->parent[$at] = $at === $this->genesis ? null : $back['from'];
    return ['result' => 'proved', 'steps' => $back['steps'] + 1];
  }

  private function from(string $txid, int $vout, int $depth): array
  {
    return $this->walked["$txid:$vout"] ??= $this->step($txid, $vout, $depth);
  }

  /** Every outpoint proved so far, each [outpoint, steps, script hex]: what a walk cut short has still proved. */
  public function proven(): array
  {
    $out = [];
    foreach ($this->proven as $o => [$n, $s]) $out[] = [$o, $n, $s];
    return $out;
  }

  /** Each outpoint proved so far and the outpoint its token came from (null for the first egg): the line, step by step. */
  public function parents(): array { return $this->parent; }

  /**
   * The walk from one outpoint: ['result' => proved|waiting|not proved, 'steps', 'reason' when not proved, 'waiting'
   * when waiting, 'proved' => every outpoint proved on its way, each [outpoint, steps, script hex]]. With $script, the
   * token's script on chain must be that one.
   */
  public function walk(string $outpoint, ?string $script = null): array
  {
    [$txid, $at] = explode(':', $outpoint);
    if ($script !== null) {
      $tx = $this->txOf($txid);
      if ($tx === null) return self::fail(self::forged($txid), 0) + ['proved' => []];
      $out = $tx->outputs[(int)$at] ?? null;
      if ($out === null || bin2hex($out['script']) !== strtolower($script)) return self::fail("output $at of " . fx_short($txid) . ' is not this token: its script differs', 0) + ['proved' => []];
    }
    return $this->from($txid, (int)$at, 0) + ['proved' => $this->proven()];
  }
}
