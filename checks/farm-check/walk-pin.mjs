// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm's PHP walk (site/farm-server/farm/walk.php, token.php) held to the wallet's (the foenxyz wallet's src/
// foenxyzWalk.js, foenxyz.js, the wallet's own files): each case the wallet's walk test builds (foenxyz-wallet's
// test/foenxyz-walk.mjs, from its recorded walk, every cheat made from real transactions), and the farm's recorded eggs
// and birds, with no step kept and with the steps a first walk proved. The wallet's walk runs first; every answer it was
// given is recorded, and the PHP walk is given exactly those, so a question it puts that the wallet's never did fails
// the case. Both must agree on the result, the steps, the reason, and every step proved.
//   node walk-pin.mjs
import { readFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SITE = resolve(HERE, '../../site')
const GAME = join(SITE, 'game')
const VECTORS = resolve(HERE, '../../../GitHub/foenxyz-wallet/test/foenxyz-walk-vectors.json')
let pass = 0, fail = 0
const ok = (c, what) => { c ? pass++ : (fail++, console.log(`  ✗ ${what}`)) }
const { WALLET, walkDeps, FARM_ADDRESS } = await import(pathToFileURL(join(HERE, 'wallet-read.mjs')).href)
const lib = (f) => import(pathToFileURL(join(WALLET, f)).href)
const W = await lib('src/foenxyzWalk.js')
const F = await lib('src/foenxyz.js')
const { Tx, dsha256 } = await lib('impl/js/transaction.mjs')
const { Script } = await lib('impl/js/script.mjs')
const { toHex, fromHex, reversed } = await lib('impl/js/bytes.mjs')

// Every case: [what, outpoint, deps, { genesis, script, known }]. The wallet's walk is run on each first, recording.
const cases = []
function recorder(deps) {
  const record = { tx: {}, proof: {}, header: {}, blockOf: {}, headerBytes: {} }
  const wrap = (kind, f, out = (v) => v) => async (key) => {
    try { const v = await f(key); record[kind][key] = { ok: out(v) }; return v }
    catch (e) { record[kind][key] = { throws: e.message }; throw e }
  }
  return {
    record,
    deps: {
      getTx: wrap('tx', deps.getTx, (tx) => tx.hex()),
      getProof: wrap('proof', deps.getProof, (p) => p ?? null),
      getHeader: wrap('header', deps.getHeader),
      getBlockOf: wrap('blockOf', deps.getBlockOf, (b) => b ?? null),
      getHeaderBytes: wrap('headerBytes', deps.getHeaderBytes, (b) => toHex(b)),
    },
  }
}
const sortedProved = (p) => (p ?? []).map(([o, n, s]) => [o, n, s]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
const shape = (r) => ({ result: r.result, steps: r.steps ?? null, reason: r.reason ?? null, waiting: r.waiting ?? null, proved: sortedProved(r.proved) })
async function add(what, outpoint, deps, { genesis = W.FOENXYZ_GENESIS, script = null, known = null } = {}) {
  const rec = recorder(deps)
  let js
  try { js = shape(await W.walkFoenxyz(outpoint, rec.deps, { genesis, script, known })) }
  catch (e) { js = { result: 'threw', reason: e.message } }
  cases.push({ what, outpoint, genesis, script, known: known ? Object.fromEntries(known) : null, record: rec.record, js })
}

// 1 · the wallet's walk test, case by case, from its vectors (local, as the wallet's test keeps them)
if (!existsSync(VECTORS)) { console.log(`⚪  SKIPPED  [the walk held to the wallet's · its vectors are not here: ${VECTORS}]`); process.exit(0) }
const V = JSON.parse(readFileSync(VECTORS, 'utf8'))
function chain(change = {}) {
  const tx = { ...V.seen.tx, ...(change.tx ?? {}) }
  const hidden = new Set(change.hide ?? [])
  const answer = (kind, map, key) => {
    if (!(key in map) || ((kind === 'tx' || kind === 'proof') && hidden.has(key))) throw new Error(`not recorded: ${kind} ${key}`)
    return map[key]
  }
  return {
    getTx: async (id) => Tx.parse(answer('tx', tx, id)),
    getProof: async (id) => (change.proof && id in change.proof ? change.proof[id] : answer('proof', V.seen.proof, id)),
    getHeader: async (h) => (change.header && h in change.header ? change.header[h] : answer('header', V.seen.header, h)),
    getBlockOf: async (id) => (change.blockOf && id in change.blockOf ? change.blockOf[id] : answer('blockOf', V.seen.blockOf, id)),
    getHeaderBytes: async (hash) => fromHex(change.headerBytes && hash in change.headerBytes ? change.headerBytes[hash] : answer('headerBytes', V.seen.headerBytes, hash)),
  }
}
const walkCase = (what, outpoint, change, script, known) => add(what, outpoint, chain(change), { genesis: V.genesis, script, known })
const idOf = (hex) => Tx.parse(hex).txid()
const [phoenix, theirEgg] = V.walks
const PS = phoenix.result.steps
const hatchId = phoenix.outpoint.split(':')[0]
const hatchTx = Tx.parse(V.seen.tx[hatchId])
const unlock = Script.fromBinary(hatchTx.inputs[0].script)
const at = (chunks, name) => chunks.length - F.FOENXYZ_UNLOCK_PUSHES + 1 + F.FOENXYZ_INPUTS.findIndex(([n]) => n === name)
const realHeader = Uint8Array.from(unlock.chunks[at(unlock.chunks, 'header')].data)
const eggId = toHex(reversed(hatchTx.inputs[0].txid))
const eggBorn = Object.keys(V.seen.blockOf)[0]
const eggBlock = V.seen.blockOf[eggBorn]
function hatchWith(header) {
  const tx = Tx.parse(V.seen.tx[hatchId])
  const chunks = Script.fromBinary(tx.inputs[0].script).chunks
  chunks[at(chunks, 'header')] = { op: header.length <= 75 ? header.length : 0x4c, data: Uint8Array.from(header) }
  tx.inputs[0].script = Script.toBinary(chunks)
  return tx.hex()
}

for (const w of V.walks) await walkCase(`the wallet's recorded walk of ${w.outpoint.slice(0, 10)}…`, w.outpoint)
await walkCase('the genesis egg itself', V.genesis)
const replicaId = Object.keys(V.seen.tx).find((id) => { const t = Tx.parse(V.seen.tx[id]); return t.outputs.length === 5 && t.outputs[1].script.length === F.FOENXYZ_SCRIPT_BYTES })
await walkCase("a replication's payment output", `${replicaId}:2`)
const planted = Tx.parse(V.seen.tx[replicaId]); planted.outputs[2] = { value: 1, script: planted.outputs[1].script }
const plantedHex = planted.hex(), plantedId = idOf(plantedHex)
await walkCase("a token's script planted in a spender's output", `${plantedId}:2`, { tx: { [plantedId]: plantedHex } })
const coinOwner = Object.keys(V.seen.tx).find((id) => Tx.parse(V.seen.tx[id]).outputs.some((o) => o.script.length === 25))
const coinAt = Tx.parse(V.seen.tx[coinOwner]).outputs.findIndex((o) => o.script.length === 25)
const fake = new Tx(2, [{ txid: reversed(fromHex(coinOwner)), vout: coinAt, script: new Uint8Array(0), sequence: 0xffffffff }],
  [{ value: 1, script: Tx.parse(V.seen.tx[V.genesis.split(':')[0]]).outputs[0].script }], 0)
await walkCase("a copy of the genesis egg minted from a coin", `${fake.txid()}:0`, { tx: { [fake.txid()]: fake.hex() } })
const before = fromHex(V.before[0].header)
const other = hatchWith(before), otherId = idOf(other)
const eggsOwn = { [eggBlock.blockHash]: toHex(realHeader) }
await walkCase("a hatch with another real block's header", `${otherId}:0`, { tx: { [otherId]: other }, headerBytes: eggsOwn })
const weakHeader = Uint8Array.from(realHeader); weakHeader[76] ^= 1
const weak = hatchWith(weakHeader), weakId = idOf(weak)
await walkCase('a hatch whose header has too little work', `${weakId}:0`, { tx: { [weakId]: weak }, headerBytes: eggsOwn })
// The chain kept another block at the egg's height, of other transactions: the egg's birth's proof reaches its root
const keptBlock = Uint8Array.from(realHeader); keptBlock.set(reversed(fromHex(eggBorn)), 36)
const keptId = toHex(reversed(dsha256(keptBlock)))
const birthInKept = { [eggBorn]: { txId: eggBorn, blockHeight: eggBlock.blockHeight, merkleRoot: eggBorn, path: [] } }
await walkCase('a block lost beside the egg\'s in a reorg, the birth proved in the kept block', phoenix.outpoint, { blockOf: { [eggBorn]: { ...eggBlock, blockHash: keptId } }, headerBytes: { [keptId]: toHex(keptBlock) }, proof: birthInKept })
await walkCase("the kept block's root another, the birth's proof not reaching it", phoenix.outpoint, { blockOf: { [eggBorn]: { ...eggBlock, blockHash: keptId } }, headerBytes: { [keptId]: toHex(keptBlock) } })
const easier = Uint8Array.from(keptBlock); easier[75] += 2
const easierId = toHex(reversed(dsha256(easier)))
await walkCase('a block lost beside it, far from its difficulty', phoenix.outpoint, { blockOf: { [eggBorn]: { ...eggBlock, blockHash: easierId } }, headerBytes: { [easierId]: toHex(easier) }, proof: birthInKept })
const short79 = hatchWith(realHeader.subarray(0, 79)), short79Id = idOf(short79)
await walkCase('a header of 79 bytes', `${short79Id}:0`, { tx: { [short79Id]: short79 } })
const genesisId = V.genesis.split(':')[0]
const p = V.seen.proof[genesisId]
const badPath = { ...p, path: p.path.map((n, i) => (i === 0 ? { ...n, hash: n.hash.replace(/^./, (c) => (c === '0' ? '1' : '0')) } : n)) }
await walkCase("the first egg's proof with one sibling changed, met at the phoenix's hatch", phoenix.outpoint, { proof: { [genesisId]: badPath } })
await walkCase("the first egg's proof with one sibling changed, met at the egg's first egg", theirEgg.outpoint, { proof: { [genesisId]: badPath } })
await walkCase("another transaction's proof given for the first egg, met at the hatch", phoenix.outpoint, { proof: { [genesisId]: V.seen.proof[eggId] } })
await walkCase("another transaction's proof given for the first egg, met at the first egg", theirEgg.outpoint, { proof: { [genesisId]: V.seen.proof[eggId] } })
await walkCase('the first egg not yet in a block', phoenix.outpoint, { proof: { [genesisId]: null } })
await walkCase("its egg kept, the hatch's egg's birth's proof not found", phoenix.outpoint, { proof: { [genesisId]: null } }, undefined, new Map([[`${eggId}:${hatchTx.inputs[0].vout}`, PS - 1]]))
await walkCase('the steps between not yet in a block', phoenix.outpoint, { proof: { [hatchId]: null, [eggId]: null } })
const swapped = Tx.parse(V.seen.tx[hatchId])
const rarer = Uint8Array.from(swapped.outputs[0].script); rarer[133] = rarer[133] === 126 ? 0 : 126
swapped.outputs[0] = { value: swapped.outputs[0].value, script: rarer }
await walkCase("a transaction's content swapped under its real id", phoenix.outpoint, { tx: { [hatchId]: swapped.hex() } })
await walkCase("a card whose script differs from the token's", phoenix.outpoint, {}, toHex(rarer))
await walkCase("a card with the token's own script", phoenix.outpoint, {}, toHex(hatchTx.outputs[0].script))
const repId = theirEgg.outpoint.split(':')[0], rep = Tx.parse(V.seen.tx[repId])
const realEgg = rep.inputs[0], realEggId = toHex(reversed(realEgg.txid))
const eggScript = Tx.parse(V.seen.tx[realEggId]).outputs[realEgg.vout].script
const twin = new Tx(2, [{ txid: reversed(fromHex(coinOwner)), vout: coinAt, script: new Uint8Array(0), sequence: 0xffffffff }], [{ value: 1, script: eggScript }], 0)
const decoyed = Tx.parse(V.seen.tx[repId])
decoyed.inputs = [{ txid: reversed(fromHex(twin.txid())), vout: 0, script: realEgg.script, sequence: realEgg.sequence }, ...decoyed.inputs]
await walkCase('a genuine egg replicated beside an exact copy of it', `${decoyed.txid()}:1`, { tx: { [twin.txid()]: twin.hex(), [decoyed.txid()]: decoyed.hex() } })
const onlyCopy = Tx.parse(V.seen.tx[repId])
onlyCopy.inputs[0] = { ...onlyCopy.inputs[0], txid: reversed(fromHex(twin.txid())), vout: 0 }
await walkCase('the copy replicated alone', `${onlyCopy.txid()}:1`, { tx: { [twin.txid()]: twin.hex(), [onlyCopy.txid()]: onlyCopy.hex() } })
const burnt = Tx.parse(V.seen.tx[repId]), bc = Script.fromBinary(burnt.inputs[0].script).chunks
bc[at(bc, 'spend')] = { op: 1, data: Uint8Array.of(4) }; burnt.inputs[0].script = Script.toBinary(bc)
await walkCase('a burn of the egg', `${burnt.txid()}:1`, { tx: { [burnt.txid()]: burnt.hex() } })
const eggOfHatch = `${eggId}:${hatchTx.inputs[0].vout}`
const below = Object.keys(V.seen.tx).filter((id) => id !== hatchId && id !== eggId)
await walkCase("the phoenix, its egg's outpoint already kept", phoenix.outpoint, { hide: below }, undefined, new Map([[eggOfHatch, PS - 1]]))
await walkCase('a card already kept as proved', phoenix.outpoint, { hide: Object.keys(V.seen.tx).filter((id) => id !== hatchId) }, toHex(hatchTx.outputs[0].script), new Map([[phoenix.outpoint, PS]]))

// 2 · the farm's recorded eggs and birds, through the wallet's provider replaying what the chain answered
const R = JSON.parse(readFileSync(join(HERE, 'farm-answers.json'), 'utf8'))
const { WalletProvider, useTransport } = await lib('src/walletProvider.js')
const { replaying } = await import(pathToFileURL(join(HERE, 'answers.mjs')).href)
useTransport(replaying(R.answers))
const provider = new WalletProvider(FARM_ADDRESS)
const firstProved = new Map()
for (const s of R.shown) {
  const script = toHex(Tx.parse(R.answers[Object.keys(R.answers).find((k) => k.endsWith(`/tx/${s.outpoint.split(':')[0]}/hex`))].text.trim()).outputs[Number(s.outpoint.split(':')[1])].script)
  await add(`the farm's ${s.what} ${s.outpoint.slice(0, 10)}…`, s.outpoint, walkDeps(provider), { script })
  for (const [o, n] of cases.at(-1).js.proved ?? []) firstProved.set(o, n)
}
for (const s of R.shown) {
  const known = new Map([...firstProved].filter(([o]) => o !== s.outpoint))
  await add(`the farm's ${s.what} ${s.outpoint.slice(0, 10)}…, the steps below it kept`, s.outpoint, walkDeps(provider), { known })
}

// The PHP walk, given each case's recorded answers
const run = spawnSync('php', ['-n', '-r', `
  require ${JSON.stringify(join(SITE, 'farm-server/farm/walk.php'))};
  $cases = json_decode(stream_get_contents(STDIN), true);
  $out = [];
  foreach ($cases as $c) {
    $rec = $c['record'];
    $get = function (string $kind, $key) use ($rec) {
      $a = $rec[$kind][(string)$key] ?? null;
      if ($a === null) throw new RuntimeException("never asked by the wallet's walk: $kind $key");
      if (array_key_exists('throws', $a)) throw new RuntimeException($a['throws']);
      return $a['ok'];
    };
    $deps = [
      'tx' => fn(string $id) => BsvTx::parse($get('tx', $id)),
      'proof' => fn(string $id) => $get('proof', $id),
      'header' => fn(int $h) => $get('header', $h),
      'blockOf' => fn(string $id) => $get('blockOf', $id),
      'headerBytes' => fn(string $hash) => (string)hex2bin($get('headerBytes', $hash)),
    ];
    try {
      $r = (new FxWalk($deps, $c['genesis'], $c['known']))->walk($c['outpoint'], $c['script']);
      $proved = $r['proved']; usort($proved, fn($a, $b) => strcmp($a[0], $b[0]));
      $out[] = ['result' => $r['result'], 'steps' => $r['steps'] ?? null, 'reason' => $r['reason'] ?? null, 'waiting' => $r['waiting'] ?? null, 'proved' => $proved];
    } catch (Throwable $e) { $out[] = ['result' => 'threw', 'reason' => $e->getMessage()]; }
  }
  echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);`],
  { input: JSON.stringify(cases), encoding: 'utf8', maxBuffer: 256 << 20 })
if (run.status !== 0) { console.log(run.stderr || run.stdout); process.exit(1) }
const theirs = JSON.parse(run.stdout)
const said = (r) => `${r.result}${r.steps != null ? `, ${r.steps} steps` : ''}${r.waiting != null ? `, ${r.waiting} waiting` : ''}${r.reason ? ` (${r.reason})` : ''}${r.proved ? `, ${r.proved.length} proved` : ''}`
cases.forEach((c, i) => ok(JSON.stringify(theirs[i]) === JSON.stringify(c.js), `${c.what}: the wallet's walk ${said(c.js)}; the PHP walk ${said(theirs[i])}`))
// 3 · a token's fields, a script's pieces, and where a spend puts a token, each as the wallet reads it
const realScript = Tx.parse(V.seen.tx[hatchId]).outputs[0].script
const eggScriptHex = toHex(eggScript)
const withByte = (hex, at, b) => hex.slice(0, at * 2) + b + hex.slice(at * 2 + 2)
const scripts = [
  ['a phoenix', toHex(realScript)], ['an egg', eggScriptHex], ['a byte short', toHex(realScript).slice(0, -2)],
  ['its price past the safe range', withByte(withByte(toHex(realScript), 74, '20'), 75, '00')],
  ['its price at the edge of the safe range', toHex(realScript).slice(0, 68 * 2) + 'ffffffffffff1f00' + toHex(realScript).slice(76 * 2)],
  ['a negative price', withByte(toHex(realScript), 75, '80')],
  ['a third phase', withByte(toHex(realScript), 83, '03')], ['a field of another width', withByte(toHex(realScript), 0, '20')],
  ['other code', withByte(toHex(realScript), 400, toHex(realScript).slice(800, 802) === 'ab' ? 'ac' : 'ab')],
]
const fieldsOf = (s) => (s == null ? null : Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v instanceof Uint8Array ? toHex(v) : v])))
const pieces = ['', '00', '4c', '4c05', '4d0100', '4e01000000', '4cff00', '05aabb', '0051', '4c0101ac', '4d0300aabbcc', '4e0200000000', '01', '4b']
const spendOf = (push) => { const t = Tx.parse(V.seen.tx[repId]); const c = Script.fromBinary(t.inputs[0].script).chunks; c[at(c, 'spend')] = push; t.inputs[0].script = Script.toBinary(c); return t }
const pushes = [[{ op: 0x51 }], [{ op: 0x53 }], [{ op: 0x58 }], [{ op: 0x60 }], [{ op: 0x00 }], [{ op: 0x4f }], [{ op: 1, data: Uint8Array.of(1) }],
  [{ op: 1, data: Uint8Array.of(0x83) }], [{ op: 2, data: Uint8Array.of(3, 0) }], [{ op: 2, data: Uint8Array.of(3, 0x80) }],
  [{ op: 1, data: Uint8Array.of(0x80) }], [{ op: 0x4c, data: Uint8Array.of(1) }], [{ op: 9, data: Uint8Array.of(1, 0, 0, 0, 0, 0, 0, 0, 0) }], [{ op: 0x6a }]]
const spendTxs = pushes.map(([push]) => spendOf(push).hex())
const js3 = {
  fields: scripts.map(([, h]) => fieldsOf(F.parseFoenxyzScript(fromHex(h)))),
  pieces: pieces.map((h) => Script.fromHex(h).chunks.map((c) => [c.op, c.data == null ? null : toHex(c.data)])),
  outputs: spendTxs.map((hex) => W.tokenOutputsOf(Tx.parse(hex), realEggId, realEgg.vout)),
}
const run3 = spawnSync('php', ['-n', '-r', `
  require ${JSON.stringify(join(SITE, 'farm-server/farm/walk.php'))};
  $in = json_decode(stream_get_contents(STDIN), true);
  $fields = array_map(function ($h) { $s = fx_parse_script((string)hex2bin($h)); if ($s === null) return null; foreach ($s as $k => $v) if (is_string($v)) $s[$k] = bin2hex($v); return $s; }, $in['scripts']);
  $pieces = array_map(fn($h) => array_map(fn($c) => [$c['op'], $c['data'] === null ? null : bin2hex($c['data'])], fx_chunks((string)hex2bin($h))), $in['pieces']);
  $outputs = array_map(function ($hex) use ($in) {
    $tx = BsvTx::parse($hex);
    foreach ($tx->inputs as $i) if ($i['vout'] === $in['vout'] && bin2hex(strrev($i['txid'])) === $in['txid']) {
      $c = fx_chunks($i['script']);
      if (count($c) < FX_UNLOCK_PUSHES) return [];
      $n = fx_pushed_number(fx_unlock_push($c, 'spend'));
      return is_int($n) ? (FX_TOKEN_OUTPUTS[$n] ?? []) : [];
    }
    return [];
  }, $in['txs']);
  echo json_encode(['fields' => $fields, 'pieces' => $pieces, 'outputs' => $outputs]);`],
  { input: JSON.stringify({ scripts: scripts.map(([, h]) => h), pieces, txs: spendTxs, txid: realEggId, vout: realEgg.vout }), encoding: 'utf8', maxBuffer: 64 << 20 })
if (run3.status !== 0) { console.log(run3.stderr || run3.stdout); process.exit(1) }
const php3 = JSON.parse(run3.stdout)
scripts.forEach(([what], i) => ok(JSON.stringify(php3.fields[i]) === JSON.stringify(js3.fields[i]), `${what}: the wallet reads ${JSON.stringify(js3.fields[i])?.slice(0, 80)}, the PHP ${JSON.stringify(php3.fields[i])?.slice(0, 80)}`))
pieces.forEach((h, i) => ok(JSON.stringify(php3.pieces[i]) === JSON.stringify(js3.pieces[i]), `the script ${h || '(empty)'}: the wallet splits it ${JSON.stringify(js3.pieces[i])}, the PHP ${JSON.stringify(php3.pieces[i])}`))
pushes.forEach(([push], i) => ok(JSON.stringify(php3.outputs[i]) === JSON.stringify(js3.outputs[i]), `a spend pushed as ${JSON.stringify({ op: push.op, data: push.data ? toHex(push.data) : undefined })}: the wallet puts its token at ${JSON.stringify(js3.outputs[i])}, the PHP ${JSON.stringify(php3.outputs[i])}`))
ok(js3.fields[0] != null && js3.fields[1] != null && js3.fields.slice(2).filter((f) => f == null).length >= 5, 'the field cases cover tokens read and tokens refused')
ok(new Set(js3.outputs.map((o) => JSON.stringify(o))).size >= 3, 'the spend cases cover a replication, the others and none')

const results = new Set(cases.map((c) => c.js.result))
ok(results.has('proved') && results.has('not proved') && results.has('waiting'), `the cases cover proved, not proved and waiting: ${[...results].join(', ')}`)
ok(cases.filter((c) => c.js.result === 'not proved').length >= 11, `${cases.filter((c) => c.js.result === 'not proved').length} cases not proved, each for its own reason`)

console.log(`${fail ? '❌' : '✅'}  ${pass} passed, ${fail} failed  [the farm's PHP walk held to the wallet's, ${cases.length} cases]`)
process.exit(fail ? 1 : 0)
