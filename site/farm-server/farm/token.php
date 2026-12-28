<?php
// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// A foenxyz token's fields as the wallet reads them (src/foenxyz.js: parseFoenxyzScript, foenxyzUnlockPush), and a
// script split into pieces as the wallet splits one (impl/js/script.mjs: Script.fromBinary). Copies, pinned to the
// wallet by checks/farm-check/walk-pin.mjs.
declare(strict_types=1);

// The covenant's code, after the fields
const FX_CODE_HEX = '5a7a263044022079be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798022078aa011f7f8b7e7e01417e21038ff83d8cf12121491609c4939dc11c4aa35503508fe432dc5a5c1905608b9218ad01687f820134947f587f547f01207f54b401007e557a01440120b300011779827751a169011479827758a169011379827758a169011279827758a1695f79607a00012080876352797768050101010101767c7e767c7e767c7e0201017e765f950115b4011779aaa80115b47654995279847c7b847c01147f7b01147f537a7b7e7b7b7e7e5a7978537955959354b7012a805379845c7954798d9357b7012a8054798454798684937c52795b959354b7012a805279845279865b7a5379017f959357b7012a80537a848494012a8001177a537a78519c635e79519d58795a790126b455797e5b7902c203b57e7e7e011779827701219d58795a7954b40119797e01207e000120807e5b7902c203b57e7e7e60795880041976a9147e5b79a97e0288ac7e7e5d795880041976a9147e011279a97e0288ac7e7e6778569c635e79529d607900a069011779827701219d58795a7954b40119797e5b7901250122b37e0058807e5b7902b903b57e7e7e60795880041976a9147e011279a97e0288ac7e7e67011879011279ad78529c63011779827701219d58795a7954b40119797e01207e55797e587e01127952011279949558807e5b7902b903b57e7e7e6778549c635e79519d6778559c635e79529d01157900a26958795a790147b401177958807e5b7902b903b57e7e7e67577904ffffffff87916978539c635e79519d011679827701509d011679014454b301007e6079577902f90793a56958795a790126b455797e587e0058807e557e577955807e517e5251807e587e577958807e5b7901600128b37e54797e5b79025603b57e7e7e6778579c635e79529d5c7901159f6955795e790350270193a26958795a790158b4577958807e517e5e798b51807e5b7902a603b57e7e7e6778589d5e79529d5c7901159d01147951a26901137951a26955795e79a2695b798b58805a790126b4000120807e587e01167958807e557e577955807e517e5151807e587e01157958807e517e0051807e527e5d798b52807e01217e0113797e5b79028103b57e7e7e6868686868686801127a7eaa567a87';
// Each field: its name, its width in bytes, and whether it is a number or bytes; each is pushed as one byte of width,
// then the field
const FX_SLOTS = [
  ['holder', 33, 'bytes'], ['born', 32, 'bytes'], ['feeOrPrice', 8, 'number'], ['laidOrHatched', 5, 'number'],
  ['phase', 1, 'number'], ['rewardOrAdvanced', 8, 'number'], ['stage', 1, 'number'], ['generation', 2, 'number'],
  ['owner', 33, 'bytes'], ['traits', 42, 'bytes'],
];
// A field that means one thing in an egg and another in a phoenix
const FX_SHARED = ['laidOrHatched' => ['laid', 'hatched'], 'feeOrPrice' => ['fee', 'price'], 'rewardOrAdvanced' => ['reward', 'advanced']];
const FX_EGG = 1;
const FX_PHOENIX = 2;
// The covenant's inputs, in the order its input line takes them; an unlock carries them, then three pushes more
const FX_INPUTS = ['spend', 'newHolder', 'header', 'newPrice', 'newFee', 'newReward'];
const FX_UNLOCK_PUSHES = 9;
// JavaScript's largest safe integer: the wallet reads no number past it, so neither does this
const FX_SAFE = 9007199254740991;

/** Bitcoin's hash: SHA-256 twice. */
function fx_dsha256(string $b): string { return hash('sha256', hash('sha256', $b, true), true); }

/**
 * A script's pieces, each ['op' => opcode, 'data' => its bytes or null]. A push longer than the script takes what is
 * there; a push whose length runs past the end is a piece with no data, and the last.
 * @return list<array{op:int,data:?string}>
 */
function fx_chunks(string $s): array
{
  $out = [];
  $i = 0;
  $len = strlen($s);
  while ($i < $len) {
    $op = ord($s[$i++]);
    if ($op > 0 && $op <= 0x4b) {
      $out[] = ['op' => $op, 'data' => (string)substr($s, $i, $op)];
      $i += $op;
    } elseif ($op === 0x4c || $op === 0x4d || $op === 0x4e) {
      $w = $op === 0x4c ? 1 : ($op === 0x4d ? 2 : 4);
      if ($i + $w > $len) { $out[] = ['op' => $op, 'data' => null]; break; }
      $n = $w === 1 ? ord($s[$i]) : ($w === 2 ? unpack('v', substr($s, $i, 2))[1] : unpack('V', substr($s, $i, 4))[1]);
      $i += $w;
      $out[] = ['op' => $op, 'data' => (string)substr($s, $i, $n)];
      $i += $n;
    } else {
      $out[] = ['op' => $op, 'data' => null];
    }
  }
  return $out;
}

/** A pushed number as the walk reads one: a small-number opcode, or a push read as sign and magnitude; else null. */
function fx_pushed_number(?array $c): int|float|null
{
  if ($c === null) return null;
  if ($c['data'] === null) {
    if ($c['op'] === 0x00) return 0;
    if ($c['op'] === 0x4f) return -1;
    if ($c['op'] >= 0x51 && $c['op'] <= 0x60) return $c['op'] - 0x50;
    return null;
  }
  $d = $c['data'];
  $last = strlen($d) - 1;
  $n = 0;
  for ($i = $last; $i >= 0; $i--) $n = $n * 256 + ($i === $last ? ord($d[$i]) & 0x7f : ord($d[$i]));
  return $last >= 0 && (ord($d[$last]) & 0x80) ? -$n : $n;
}

/** The unlock's push for one of the covenant's inputs, where its input line puts it; null when the unlock is short. */
function fx_unlock_push(array $chunks, string $name): ?array
{
  $at = count($chunks) - FX_UNLOCK_PUSHES + 1 + (int)array_search($name, FX_INPUTS, true);
  return $chunks[$at] ?? null;
}

/** A number field: little-endian magnitude, its last byte's top bit the sign; null past JavaScript's safe range. */
function fx_read_number(string $b): ?int
{
  $last = strlen($b) - 1;
  $m = 0;
  for ($i = $last; $i >= 0; $i--) $m = ($m << 8) | ($i === $last ? ord($b[$i]) & 0x7f : ord($b[$i]));
  if ($m > FX_SAFE) return null;
  return (ord($b[$last]) & 0x80) ? -$m : $m;
}

/**
 * A token's fields by name (an egg's laid, fee and reward; a phoenix's hatched, price and advanced), or null when the
 * script is not a foenxyz token: not its size, a field of another width, a number past the safe range, other code,
 * or a phase that is neither egg nor phoenix.
 */
function fx_parse_script(string $script): ?array
{
  static $code = null;
  $code ??= (string)hex2bin(FX_CODE_HEX);
  $fields = 0;
  foreach (FX_SLOTS as [, $width]) $fields += 1 + $width;
  if (strlen($script) !== $fields + strlen($code)) return null;
  $slot = [];
  $i = 0;
  foreach (FX_SLOTS as [$name, $width, $kind]) {
    if (ord($script[$i]) !== $width) return null;
    $b = substr($script, $i + 1, $width);
    $slot[$name] = $kind === 'number' ? fx_read_number($b) : $b;
    if ($slot[$name] === null) return null;
    $i += 1 + $width;
  }
  if (substr($script, $i) !== $code) return null;
  if ($slot['phase'] !== FX_EGG && $slot['phase'] !== FX_PHOENIX) return null;
  $state = [];
  foreach (FX_SLOTS as [$name]) $state[isset(FX_SHARED[$name]) ? FX_SHARED[$name][$slot['phase'] === FX_EGG ? 0 : 1] : $name] = $slot[$name];
  return $state;
}
