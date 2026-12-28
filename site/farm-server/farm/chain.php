<?php
// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The chain as the farm's site reads it. The site's memory: each answer kept under the request that asked it, asked
// of the chain only when it is not kept or is due again, through jetmora's queue (wallet/bsv/http.php). And the reads
// the farm needs, as the wallet's provider makes them (src/walletProvider.js): BananaBlocks first and WhatsOnChain when
// it does not answer, every page of a list, a script's unspent outputs asked alone wherever a bulk answer cannot be
// trusted, a transaction's bytes taken only when they hash to its id. A copy of the provider's rules, pinned to it by
// checks/farm-check/site-check.mjs, but for one: a script's unspent outputs are asked of WhatsOnChain alone, as
// BananaBlocks indexes only standard scripts by script hash and answers a covenant's with an empty list.
declare(strict_types=1);
require_once __DIR__ . '/token.php';
require_once dirname(__DIR__) . '/wallet/bsv/http.php';
require_once dirname(__DIR__) . '/wallet/bsv/transaction.php';
require_once dirname(__DIR__) . '/wallet/bsv/spv.php';

const FARM_RECHECK = 900;        // seconds before an answer that can change is due to be asked of the chain again
const FX_BANANA = 'https://bananablocks.com/api/v1';
const FX_BANANA_WOC = 'https://bananablocks.com/api/v1/bsv/main';
const FX_WOC = 'https://api.whatsonchain.com/v1/bsv/main';
const FX_SWITCH_ROUNDS = 4;      // the provider's SWITCH_ROUNDS
const FX_BULK_SCRIPTS = 20;      // the provider's BULK_SCRIPTS: scripts to a bulk request
const FX_BULK_UNSPENT_CAP = 20;  // the provider's BULK_UNSPENT_CAP: a bulk answer stops at this many outputs a script
const FX_NOT_FOUND = "\0not found";

/** A service gave no answer: no reply, 429 or 5xx, or something that is not JSON. The other service is asked. */
final class FxNoAnswer extends RuntimeException {}
/** A read's time is up; what it has done is kept, and the next read goes on from there. */
final class FarmOutOfTime extends RuntimeException {}

/**
 * One request to a chain service by PHP's own streams, so no extension a host may lack (curl) can stop the farm. The
 * queue (BsvHttp) paces and retries it as it does its own curl request, which this matches: no redirect followed, 30
 * seconds to answer, the status and body as the service gave them, the headers by lowercase name.
 * @return array{status:int,body:string,headers:array}
 */
function farm_stream(string $method, string $url, ?string $body, array $headers): array
{
  $lines = ['Connection: close'];
  foreach ($headers as $k => $v) $lines[] = "$k: $v";
  $ctx = stream_context_create(['http' => ['method' => $method, 'header' => implode("\r\n", $lines), 'content' => $body ?? '',
    'timeout' => 30, 'ignore_errors' => true, 'follow_location' => 0, 'protocol_version' => 1.1]]);
  $text = @file_get_contents($url, false, $ctx);
  $got = http_get_last_response_headers() ?? [];
  if ($text === false || $got === []) throw new HttpError('request failed: ' . (error_get_last()['message'] ?? 'no answer'));
  $status = preg_match('#^HTTP/\S+\s+(\d{3})#', (string)$got[0], $m) ? (int)$m[1] : 0;
  $out = [];
  foreach (array_slice($got, 1) as $line)
    if (str_contains($line, ':')) {
      [$k, $v] = explode(':', $line, 2);
      $out[strtolower(trim($k))] = trim($v);
    }
  return ['status' => $status, 'body' => $text, 'headers' => $out];
}

/** The key an answer is kept under: the request, as the wallet's provider makes it. */
function farm_key(string $method, string $url, ?string $body): string
{
  return "$method $url" . ($body !== null && $body !== '' ? " $body" : '');
}

/** The store: one file per answer kept, and the farm's own files beside them. */
function farm_path(array $conf, string $name): string { return rtrim($conf['data'], '/') . "/$name"; }

function farm_kept(array $conf, string $key): ?array
{
  $j = @file_get_contents(farm_path($conf, 'answers/' . hash('sha256', $key) . '.json'));
  $a = $j === false ? null : json_decode($j, true);
  return is_array($a) && ($a['key'] ?? null) === $key ? $a : null;
}

function farm_write(string $file, string $text): void
{
  @mkdir(dirname($file), 0750, true);
  $tmp = $file . '.' . bin2hex(random_bytes(6));
  if (@file_put_contents($tmp, $text) !== false) @rename($tmp, $file);
}

function farm_keep(array $conf, string $key, int $status, string $text): void
{
  farm_write(farm_path($conf, 'answers/' . hash('sha256', $key) . '.json'),
    json_encode(['key' => $key, 'status' => $status, 'text' => $text, 'at' => $conf['now']]));
}

/** The JSON an answer kept as 200 holds, or null. */
function farm_json(?array $a): ?array
{
  if ($a === null || (int)($a['status'] ?? 0) !== 200) return null;
  $j = json_decode((string)($a['text'] ?? ''), true);
  return is_array($j) ? $j : null;
}

/**
 * Whether an answer to a Merkle proof request is its transaction's proof: its path, from the transaction, reaches the
 * merkle root of its block's header as the site keeps that header. The wallet keeps a proof only so (provenFor, in
 * Phar Lap 2's markerBackup.js). Before its block the chain answers with no proof, which is asked again once due.
 * WhatsOnChain's proof names its block; BananaBlocks' names the root, which must be its block's, and the
 * transaction's facts name the block.
 */
function farm_proven(string $key, array $a, callable $keptOf): bool
{
  if (!preg_match('#^GET (https://\S+)/tx/([0-9a-f]{64})/proof/tsc$#', $key, $m)) return false;
  [, $base, $txid] = $m;
  $j = farm_json($a);
  $p = $j !== null && array_is_list($j) ? ($j[0] ?? null) : $j;
  if (!is_array($p) || !is_array($p['nodes'] ?? null) || !is_int($p['index'] ?? null) || $p['index'] < 0
    || !is_string($p['target'] ?? null)) return false;
  $banana = str_starts_with($base, 'https://bananablocks.com/');
  $block = $banana ? (farm_json($keptOf("GET https://bananablocks.com/api/v1/tx/$txid"))['block_hash'] ?? null) : $p['target'];
  if (!is_string($block) || !preg_match('/^[0-9a-f]{64}$/', $block)) return false;
  $root = farm_json($keptOf("GET $base/block/$block/header"))['merkleroot'] ?? null;
  if (!is_string($root) || ($banana && strtolower($p['target']) !== strtolower($root))) return false;
  return MerkleProof::verify(['txId' => $txid, 'merkleRoot' => strtolower($root), 'path' => MerkleProof::fromTsc($p['nodes'], $p['index'])]);
}

/**
 * An answer that cannot change once given; the wallet-side copy is lasting() in checks/farm-check/answers.mjs.
 * $keptOf gives another answer the site keeps, by its key, or null: a proof is checked against its block's header.
 */
function farm_lasting(string $key, array $a, callable $keptOf): bool
{
  if (($a['status'] ?? 0) !== 200 || !str_starts_with($key, 'GET ')) return false;
  if (preg_match('#/tx/[0-9a-f]{64}/hex$#', $key) || preg_match('#/block/(height/\d+|[0-9a-f]{64}/header)$#', $key)) return true;
  if (preg_match('#/tx/[0-9a-f]{64}/proof/tsc$#', $key)) return farm_proven($key, $a, $keptOf);
  if (preg_match('#/tx/[0-9a-f]{64}$#', $key)) {
    $j = json_decode((string)$a['text'], true);
    return is_array($j) && is_string($j['block_hash'] ?? null);
  }
  return false;
}

/** A list's rows, as the provider takes them: the answer's `result`, or the answer itself when it is a list. */
function farm_rows(mixed $data): array
{
  if (is_array($data) && is_array($data['result'] ?? null) && array_is_list($data['result'])) return $data['result'];
  return is_array($data) && array_is_list($data) ? $data : [];
}

/** False as JavaScript takes it: no value, an empty string, zero or false. */
function fx_falsy(mixed $v): bool { return $v === null || $v === '' || $v === 0 || $v === 0.0 || $v === false; }

/** A text set into a URL as JavaScript's encodeURIComponent sets it. */
function fx_uri_component(string $s): string
{
  return strtr(rawurlencode($s), ['%21' => '!', '%2A' => '*', '%27' => "'", '%28' => '(', '%29' => ')']);
}

/** Runs $f; any failure but a read's time running out gives $fallback, as the provider's empty catches do. */
function fx_quiet(callable $f, mixed $fallback = null): mixed
{
  try { return $f(); }
  catch (FarmOutOfTime $e) { throw $e; }
  catch (Throwable) { return $fallback; }
}

/**
 * The chain for one read of the farm: what the site keeps, asked of the chain when not kept or due again, and every
 * key asked noted in `used`. Past $deadline, or once $conf['readAsks'] requests have gone to the chain, nothing more is
 * asked of it: FarmOutOfTime.
 */
final class FarmChain
{
  /** @var array<string,true> */ public array $used = [];
  /** How many requests this read has put to the chain */ public int $asked = 0;
  /** @var array<string,string> */ private array $raw = [];
  /** @var array<string,BsvTx> */ private array $parsed = [];

  public function __construct(private array $conf, private float $deadline = INF) {}

  /**
   * One request to one service, as the provider's ask(): ['status', 'text']. The service gave no answer (no reply, 429
   * or 5xx): the answer kept before, however old, or FxNoAnswer when none is kept.
   */
  public function ask(string $url, string $method = 'GET', ?string $body = null): array
  {
    $key = farm_key($method, $url, $body);
    $this->used[$key] = true;
    $kept = farm_kept($this->conf, $key);
    $keptOf = fn(string $k): ?array => farm_kept($this->conf, $k);
    if ($kept !== null && (farm_lasting($key, $kept, $keptOf) || $this->conf['now'] - (int)$kept['at'] < FARM_RECHECK))
      return ['status' => (int)$kept['status'], 'text' => (string)$kept['text']];
    if (microtime(true) > $this->deadline || $this->asked >= ($this->conf['readAsks'] ?? PHP_INT_MAX)) throw new FarmOutOfTime('the read ran out of time');
    $this->asked++;
    try {
      $r = $this->conf['http']->request($method, $url, $body, $method === 'POST' ? ['Content-Type' => 'application/json'] : ['Accept' => 'application/json']);
    } catch (Throwable $e) {
      if ($kept !== null) return ['status' => (int)$kept['status'], 'text' => (string)$kept['text']];
      throw new FxNoAnswer("$url gave no answer ({$e->getMessage()})");
    }
    if ($r['status'] === 429 || $r['status'] >= 500) {
      if ($kept !== null) return ['status' => (int)$kept['status'], 'text' => (string)$kept['text']];
      throw new FxNoAnswer("$url answered {$r['status']}");
    }
    farm_keep($this->conf, $key, (int)$r['status'], (string)$r['body']);
    return ['status' => (int)$r['status'], 'text' => (string)$r['body']];
  }

  private static function ok(array $resp): bool { return $resp['status'] >= 200 && $resp['status'] <= 299; }

  /** The provider's jsonOf: the answer's JSON, or FxNoAnswer when it is not JSON. */
  private static function json(array $resp, string $url): mixed
  {
    try { return json_decode($resp['text'], true, 512, JSON_THROW_ON_ERROR); }
    catch (JsonException) { throw new FxNoAnswer("$url answered with something that is not JSON"); }
  }

  /** The provider's eitherService: each try in turn, the next when one gives no answer, in up to four rounds. */
  private function either(array $tries): mixed
  {
    $quiet = null;
    for ($round = 0; $round < FX_SWITCH_ROUNDS; $round++) {
      if ($round > 0) usleep(500000 * $round);
      $notFound = false;
      foreach ($tries as $t) {
        try {
          $v = $t();
          if ($v !== FX_NOT_FOUND) return $v;
          $notFound = true;
        } catch (FxNoAnswer $e) {
          $quiet = $e;
        }
      }
      if ($notFound) return FX_NOT_FOUND;
    }
    throw $quiet;
  }

  /** The provider's read(): BananaBlocks, then WhatsOnChain; a 404 from both is given back. */
  private function read(string $path): array
  {
    $missing = null;
    $r = $this->either(array_map(fn(string $base) => function () use ($base, $path, &$missing) {
      $resp = $this->ask("$base$path");
      if ($resp['status'] === 404) { $missing = $resp; return FX_NOT_FOUND; }
      return $resp;
    }, [FX_BANANA_WOC, FX_WOC]));
    return $r === FX_NOT_FOUND ? $missing : $r;
  }

  /** The provider's pagesFrom: every page of a list from one service, or FX_NOT_FOUND when its first page is a 404. */
  private function pagesFrom(string $base, string $path, string $what): mixed
  {
    $rows = [];
    $tokens = [];
    $token = '';
    for (;;) {
      $url = $base . $path . ($token === '' ? '' : '?token=' . fx_uri_component($token));
      $resp = $this->ask($url);
      if ($resp['status'] === 404 && $token === '') return FX_NOT_FOUND;
      if (!self::ok($resp)) throw new RuntimeException("$what fetch failed: {$resp['status']}");
      $data = self::json($resp, $url);
      $page = farm_rows($data);
      array_push($rows, ...$page);
      $next = is_array($data) && is_string($data['nextPageToken'] ?? null) ? $data['nextPageToken'] : '';
      if ($page === [] || $next === '' || isset($tokens[$next])) return $rows;
      $tokens[$next] = true;
      $token = $next;
    }
  }

  /** The provider's allPages: every page, from BananaBlocks or else WhatsOnChain; null when neither knows the list. */
  private function allPages(string $path, string $what): ?array
  {
    $r = $this->either(array_map(fn(string $base) => fn() => $this->pagesFrom($base, $path, $what), [FX_BANANA_WOC, FX_WOC]));
    return $r === FX_NOT_FOUND ? null : $r;
  }

  /** Every transaction touching an address, in a block or not: txid => its block's height, 0 when not in one. */
  public function fullAddressHistory(string $address): array
  {
    $heights = [];
    foreach ($this->allPages("/address/$address/confirmed/history", 'confirmed history') ?? [] as $r)
      if (is_array($r) && is_string($r['tx_hash'] ?? null)) $heights[$r['tx_hash']] = (int)($r['height'] ?? 0);
    $pending = $this->read("/address/$address/unconfirmed/history");
    if (self::ok($pending)) {
      foreach (farm_rows(self::json($pending, "/address/$address/unconfirmed/history")) as $r)
        if (is_array($r) && is_string($r['tx_hash'] ?? null) && !isset($heights[$r['tx_hash']])) $heights[$r['tx_hash']] = 0;
    } elseif ($pending['status'] !== 404) {
      throw new RuntimeException("unconfirmed history fetch failed: {$pending['status']}");
    }
    return $heights;
  }

  /** An address's unspent outputs, in a block or not, less those already spent by a transaction not in one. */
  public function utxos(string $address): array
  {
    $mapRows = fn(array $rows) => array_values(array_map(fn($u) => ['txId' => $u['tx_hash'] ?? null, 'outputIndex' => $u['tx_pos'] ?? null, 'satoshis' => $u['value'] ?? null],
      array_filter($rows, fn($u) => is_array($u) && ($u['isSpentInMempoolTx'] ?? null) !== true)));
    $all = $this->allPages("/address/$address/unspent/all", 'UTXO');
    if ($all === null) throw new RuntimeException('WoC UTXO fetch failed: 404');
    $confirmed = $mapRows($all);
    $unconfirmed = fx_quiet(fn() => $mapRows($this->allPages("/address/$address/unconfirmed/unspent", 'unconfirmed UTXO') ?? []), []);
    $seen = [];
    $out = [];
    foreach ([...$confirmed, ...$unconfirmed] as $u) {
      $k = "{$u['txId']}:{$u['outputIndex']}";
      if (isset($seen[$k])) continue;
      $seen[$k] = true;
      $out[] = $u;
    }
    return $out;
  }

  /** A transaction's bytes as hex, from either service, taken only when they hash to its id. */
  public function rawTransaction(string $txId): string
  {
    if (isset($this->raw[$txId])) return $this->raw[$txId];
    $hex = $this->either(array_map(fn(string $base) => function () use ($base, $txId) {
      $resp = $this->ask("$base/tx/$txId/hex");
      if ($resp['status'] === 404) return FX_NOT_FOUND;
      if (!self::ok($resp)) throw new RuntimeException("raw TX fetch failed: {$resp['status']}");
      $text = trim($resp['text']);
      $isTx = ctype_xdigit($text) && strlen($text) % 2 === 0 && bin2hex(strrev(fx_dsha256((string)hex2bin($text)))) === $txId;
      if (!$isTx) throw new FxNoAnswer("$base sent bytes that are not " . substr($txId, 0, 12) . '…');
      return $text;
    }, [FX_BANANA_WOC, FX_WOC]));
    if ($hex === FX_NOT_FOUND) throw new RuntimeException('raw TX fetch failed: 404');
    return $this->raw[$txId] = $hex;
  }

  public function sourceTransaction(string $txId): BsvTx
  {
    return $this->parsed[$txId] ??= BsvTx::parse($this->rawTransaction($txId));
  }

  /**
   * One script's unspent outputs, every page, less those already spent by a transaction not in a block. Asked of
   * WhatsOnChain alone: BananaBlocks indexes only standard scripts by script hash, and for a covenant's it answers 200
   * with an empty list, which would read as nothing unspent.
   */
  public function unspentByScriptHash(string $scriptHash): array
  {
    $pages = fn(string $path) => ($r = $this->pagesFrom(FX_WOC, $path, 'script-unspent')) === FX_NOT_FOUND ? null : $r;
    $rows = fx_quiet(fn() => $pages("/script/$scriptHash/unspent/all"));
    if ($rows === null) $rows = $pages("/script/$scriptHash/unspent") ?? [];
    $out = [];
    foreach ($rows as $u)
      if (is_array($u) && ($u['isSpentInMempoolTx'] ?? null) !== true)
        $out[] = ['txId' => $u['tx_hash'] ?? null, 'outputIndex' => $u['tx_pos'] ?? null, 'satoshis' => $u['value'] ?? null, 'height' => $u['height'] ?? null];
    return $out;
  }

  /**
   * Many scripts' unspent outputs, 20 scripts to a request: WhatsOnChain's bulk answers, each script asked again alone
   * when its bulk answer cannot be trusted (full, an error, an output not yet in a block, or a request that failed). A
   * script that could not be asked at all is left out.
   */
  public function unspentByScriptHashes(array $scriptHashes): array
  {
    $out = [];
    $exact = [];
    $rowsOf = fn($r) => is_array($r) && is_array($r['unspent'] ?? null) ? $r['unspent'] : (is_array($r) && is_array($r['result'] ?? null) ? $r['result'] : []);
    $post = fn(string $path, string $body) => fx_quiet(function () use ($path, $body) {
      $r = $this->ask(FX_WOC . $path, 'POST', $body);
      $d = self::ok($r) ? json_decode($r['text'], true) : null;
      return is_array($d) && array_is_list($d) ? $d : null;
    });
    foreach (array_chunk($scriptHashes, FX_BULK_SCRIPTS) as $chunk) {
      $body = json_encode(['scripts' => $chunk]);
      $confirmed = $post('/scripts/unspent', $body);
      $pending = $confirmed === null ? null : $post('/scripts/unconfirmed/unspent', $body);
      if ($confirmed === null || $pending === null || count($confirmed) !== count($chunk) || count($pending) !== count($chunk)) {
        array_push($exact, ...$chunk);
        continue;
      }
      foreach ($chunk as $k => $h) {
        $c = $confirmed[$k];
        $p = $pending[$k];
        $rows = $rowsOf($c);
        if ((is_array($c) ? ($c['error'] ?? '') : '') !== '' || (is_array($p) ? ($p['error'] ?? '') : '') !== '' || count($rows) >= FX_BULK_UNSPENT_CAP || count($rowsOf($p)) > 0) {
          $exact[] = $h;
          continue;
        }
        $out[$h] = array_map(fn($u) => ['txId' => $u['tx_hash'] ?? null, 'outputIndex' => $u['tx_pos'] ?? null, 'satoshis' => $u['value'] ?? null, 'height' => $u['height'] ?? null], $rows);
      }
    }
    foreach ($exact as $h) {
      $u = fx_quiet(fn() => $this->unspentByScriptHash($h), FX_NOT_FOUND);
      if ($u !== FX_NOT_FOUND) $out[$h] = $u;
    }
    return $out;
  }

  /** The provider's tscPath: a TSC proof's nodes as a path, each node's side from the index's bit at its level. */
  private static function tscPath(mixed $nodes, mixed $index): array
  {
    if (is_string($nodes)) $nodes = str_split($nodes);
    if (!is_array($nodes) || !array_is_list($nodes)) throw new RuntimeException('a proof whose nodes are not a list');
    $path = [];
    $idx = (int)$index;
    foreach ($nodes as $node) {
      $path[] = ['hash' => $node === '*' ? '*' : $node, 'position' => $idx % 2 === 0 ? 'R' : 'L'];
      $idx >>= 1;
    }
    return $path;
  }

  /** A transaction's Merkle proof with its block's height and root: ['txId','blockHeight','merkleRoot','path'], or null. */
  public function merkleProof(string $txId): ?array
  {
    $banana = function () use ($txId) {
      $proofUrl = FX_BANANA_WOC . "/tx/$txId/proof/tsc";
      $pResp = $this->ask($proofUrl);
      if (!self::ok($pResp)) return FX_NOT_FOUND;
      $raw = self::json($pResp, $proofUrl);
      $data = is_array($raw) && array_is_list($raw) ? ($raw[0] ?? null) : $raw;
      if (!is_array($data) || fx_falsy($data['target'] ?? null)) return FX_NOT_FOUND;
      $path = self::tscPath($data['nodes'] ?? [], $data['index'] ?? 0);
      $txUrl = FX_BANANA . "/tx/$txId";
      $txResp = $this->ask($txUrl);
      if (!self::ok($txResp)) return FX_NOT_FOUND;
      $facts = self::json($txResp, $txUrl);
      $blockHash = is_array($facts) ? ($facts['block_hash'] ?? null) : null;
      if (fx_falsy($blockHash)) return FX_NOT_FOUND;
      $headerUrl = FX_BANANA_WOC . "/block/$blockHash/header";
      $hResp = $this->ask($headerUrl);
      if (!self::ok($hResp)) return FX_NOT_FOUND;
      $header = self::json($hResp, $headerUrl);
      if ((is_array($header) ? ($header['merkleroot'] ?? null) : null) !== $data['target']) return FX_NOT_FOUND;
      return ['txId' => $txId, 'blockHeight' => $header['height'] ?? null, 'merkleRoot' => $header['merkleroot'], 'path' => $path];
    };
    $woc = function () use ($txId) {
      $proofUrl = FX_WOC . "/tx/$txId/proof/tsc";
      $resp = $this->ask($proofUrl);
      if (!self::ok($resp)) return FX_NOT_FOUND;
      $raw = self::json($resp, $proofUrl);
      $data = is_array($raw) && array_is_list($raw) ? ($raw[0] ?? null) : $raw;
      if (!is_array($data) || fx_falsy($data['target'] ?? null)) return FX_NOT_FOUND;
      $path = self::tscPath($data['nodes'] ?? [], $data['index'] ?? 0);
      $headerUrl = FX_WOC . "/block/{$data['target']}/header";
      $headerResp = $this->ask($headerUrl);
      if (!self::ok($headerResp)) return FX_NOT_FOUND;
      $header = self::json($headerResp, $headerUrl);
      return ['txId' => $txId, 'blockHeight' => is_array($header) ? ($header['height'] ?? null) : null, 'merkleRoot' => is_array($header) ? ($header['merkleroot'] ?? null) : null, 'path' => $path];
    };
    $r = $this->either([$banana, $woc]);
    return $r === FX_NOT_FOUND ? null : $r;
  }

  /** The block a transaction is in: ['blockHeight','time','blockHash'], or null while it is in none. */
  public function txConfirmation(string $txId): ?array
  {
    $r = $this->either([
      function () use ($txId) {
        $url = FX_BANANA . "/tx/$txId";
        $resp = $this->ask($url);
        if (!self::ok($resp)) return FX_NOT_FOUND;
        $d = self::json($resp, $url);
        $h = is_array($d) ? ($d['block_height'] ?? 0) : 0;
        return $h > 0 ? ['blockHeight' => $h, 'time' => $d['block_time'] ?? 0, 'blockHash' => $d['block_hash'] ?? null] : null;
      },
      function () use ($txId) {
        $url = FX_WOC . "/tx/hash/$txId";
        $resp = $this->ask($url);
        if (!self::ok($resp)) return FX_NOT_FOUND;
        $d = self::json($resp, $url);
        $h = is_array($d) ? ($d['blockheight'] ?? 0) : 0;
        return $h > 0 ? ['blockHeight' => $h, 'time' => $d['blocktime'] ?? ($d['time'] ?? 0), 'blockHash' => $d['blockhash'] ?? null] : null;
      },
    ]);
    return $r === FX_NOT_FOUND ? null : $r;
  }

  /** A block's 80 bytes, built from its header's fields and taken only when they hash to the block. */
  public function blockHeaderBytes(string $blockHash): string
  {
    $r = $this->either(array_map(fn(string $base) => function () use ($base, $blockHash) {
      $url = "$base/block/$blockHash/header";
      $resp = $this->ask($url);
      if (!self::ok($resp)) return FX_NOT_FOUND;
      $h = self::json($resp, $url);
      $bytes = null;
      if (is_array($h) && is_string($h['previousblockhash'] ?? null) && is_string($h['merkleroot'] ?? null) && is_string($h['bits'] ?? null)
        && ctype_xdigit($h['previousblockhash']) && ctype_xdigit($h['merkleroot']) && ctype_xdigit($h['bits']))
        $bytes = pack('V', (int)($h['version'] ?? 0)) . strrev((string)hex2bin($h['previousblockhash'])) . strrev((string)hex2bin($h['merkleroot']))
          . pack('V', (int)($h['time'] ?? 0)) . pack('V', (int)hexdec($h['bits'])) . pack('V', (int)($h['nonce'] ?? 0));
      if ($bytes === null || bin2hex(strrev(fx_dsha256($bytes))) !== $blockHash) throw new FxNoAnswer("$url sent a header that is not that block's");
      return $bytes;
    }, [FX_BANANA_WOC, FX_WOC]));
    if ($r === FX_NOT_FOUND) throw new RuntimeException('the header of block ' . substr($blockHash, 0, 16) . '… could not be read');
    return $r;
  }
}
