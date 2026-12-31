// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm's site (site/game/farm.php and site/farm-server/farm/), run by php -S with the chain replaced by the answers
// record.mjs kept (router.php), held to the wallet's own reading (wallet-read.mjs), and its farm drawn by the page's
// code (farm.js):
// - the copies of jetmora's queue, transaction reader and SPV checks are jetmora's, byte for byte;
// - farm.php and answers.mjs agree on which answers cannot change; a proof is kept for good only once its path
//   reaches its block header's root (before a block, BananaBlocks answers 404 and WhatsOnChain 200 null);
// - what the PHP finds the farm's key holds is what the wallet's scan finds, its cache too;
// - the farm the site proves is the wallet's reading of it, egg by egg and bird by bird, and the page draws it;
// - each egg's and bird's life, which the page replays, is what its line records, a line through a burst too;
// - each egg's own traits, which the page's DNA scan shows, are the wallet's reading of them, from the block it was born
//   in; none before that block, and those read before stand while the chain does not answer;
// - a visit is one request, answered at once; the first starts a read; once due, a read asks the chain only what can
//   change, and walks no step proved before;
// - with the chain down, the farm proved before stands;
// - one read at a time; a read cut short keeps what it did, and the next goes on and finishes, nothing asked twice;
// - after a read, only the answers it used are kept;
// - an egg or bird arriving, its output not yet in a block, is drawn by the read after it arrives, its script asked of
//   WhatsOnChain alone (BananaBlocks answers a covenant's with an empty list);
// - a bird whose transaction is not yet in a block is drawn waiting, and is proved once its block has come, by
//   WhatsOnChain where BananaBlocks does not answer;
// - the site answers nothing but GET.
//   node site-check.mjs
import { readFileSync, writeFileSync, existsSync, mkdtempSync, mkdirSync, rmSync, readdirSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { lasting, replaying } from './answers.mjs'
import { WALLET, readThrough, walkDeps, WalletProvider, useTransport, FARM_ADDRESS, FARM_KEY } from './wallet-read.mjs'
import { parseFoenxyzScript, foenxyzScript, FOENXYZ_PHASE } from '../../../GitHub/foenxyz-wallet/src/foenxyz.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const SITE = resolve(HERE, '../../site')
const GAME = join(SITE, 'game')
const JETMORA = resolve(HERE, '../../../GitHub/jetmora/server')
let pass = 0, fail = 0
const ok = (c, what) => { c ? pass++ : (fail++, console.log(`  ✗ ${what}`)) }

// jetmora's queue, transaction reader and SPV checks, as jetmora has them
for (const f of ['wallet/bsv/http.php', 'wallet/bsv/transaction.php', 'wallet/bsv/spv.php'])
  ok(readFileSync(join(SITE, 'farm-server', f)).equals(readFileSync(join(JETMORA, f))), `farm-server/${f} is not jetmora's ${f}: copy it again`)

const answersFile = join(HERE, 'farm-answers.json')
if (!existsSync(answersFile)) { console.log('⚪  SKIPPED  [the farm\'s site · no answers kept: node record.mjs]'); process.exit(fail ? 1 : 0) }
const V = JSON.parse(readFileSync(answersFile, 'utf8'))

/** Runs PHP with farm.php loaded and its functions given `input`; returns what the code echoes, as JSON. */
function php(code, input) {
  const r = spawnSync('php', ['-n', '-r', `define('FARM_TEST', true); require ${JSON.stringify(join(GAME, 'farm.php'))}; $in = json_decode(stream_get_contents(STDIN), true); ${code}`],
    { input: JSON.stringify(input ?? null), encoding: 'utf8', maxBuffer: 64 << 20 })
  if (r.status !== 0) throw new Error(r.stderr || r.stdout)
  return JSON.parse(r.stdout)
}

// The farm, its key and its clock: farm.php's are the wallet reading's and farm.js's
const farm = await import(pathToFileURL(join(GAME, 'farm.js')).href)
const k = php('echo json_encode([FARM_ADDRESS, FARM_KEY, FARM_RECHECK]);')
ok(k[0] === FARM_ADDRESS && k[1] === FARM_KEY && farm.FARM_ADDRESS === FARM_ADDRESS && farm.FARM_KEY === FARM_KEY, `farm.php's farm is ${k[0]}, ${k[1]}`)
ok(k[2] === 900, `farm.php asks the chain again after ${k[2]} s, not 15 minutes`)
const R = k[2]

// Which answers cannot change: farm.php and answers.mjs agree on every one kept
const keys = Object.keys(V.answers)
const keptIn = (answers) => (key) => answers[key] ?? null
const phpLasting = (answers, which) => php('$all = $in[0]; echo json_encode(array_map(fn($k) => farm_lasting($k, $all[$k], fn(string $o): ?array => $all[$o] ?? null), $in[1]));', [answers, which])
const theirs = phpLasting(V.answers, keys)
keys.forEach((key, i) => ok(theirs[i] === lasting(key, V.answers[key], keptIn(V.answers)), `farm.php and answers.mjs disagree on whether this can change: ${key.slice(0, 90)}`))

// A proof is kept for good only once it is its transaction's: its path reaches its block header's root, as the
// wallet keeps one. Before its block the chain gives none: BananaBlocks 404 "Transaction not confirmed", WhatsOnChain
// 200 null. WhatsOnChain's proof as it gives one: a list of one, its target the block's hash, no targetType
const factsOf = (id) => `GET https://bananablocks.com/api/v1/tx/${id}`
const headerAt = (base, block) => `GET ${base}/block/${block}/header`
const BANANA = 'https://bananablocks.com/api/v1/bsv/main', WOC = 'https://api.whatsonchain.com/v1/bsv/main'
const asWoc = (t, id, block) => ({ status: 200, text: JSON.stringify([{ index: t.index, txOrId: id, target: block, nodes: t.nodes }]) })
const proofKey = keys.find((x) => x.startsWith(`GET ${BANANA}/tx/`) && x.endsWith('/proof/tsc') && V.answers[x].status === 200)
const proofTx = proofKey.split('/tx/')[1].slice(0, 64)
const tsc = JSON.parse(V.answers[proofKey].text)
const proofBlock = JSON.parse(V.answers[factsOf(proofTx)].text).block_hash
const wocProof = `GET ${WOC}/tx/${proofTx}/proof/tsc`
const bent = tsc.nodes.findIndex((n) => n !== '*')
const tampered = { status: 200, text: JSON.stringify({ ...tsc, nodes: tsc.nodes.map((n, i) => (i === bent ? (n[0] === '0' ? '1' : '0') + n.slice(1) : n)) }) }
const without = (key) => Object.fromEntries(Object.entries(V.answers).filter(([x]) => x !== key))
for (const [what, key, answers, want] of [
  ['a proof whose path reaches its block\'s root', proofKey, V.answers, true],
  ['BananaBlocks\' answer for a transaction not yet in a block (404)', proofKey, { ...V.answers, [proofKey]: { status: 404, text: '{"error":"Transaction not confirmed"}' } }, false],
  ['WhatsOnChain\'s answer for a transaction not yet in a block (200 null)', wocProof, { ...V.answers, [wocProof]: { status: 200, text: 'null' } }, false],
  ['a proof whose path does not reach its block\'s root', proofKey, { ...V.answers, [proofKey]: tampered }, false],
  ['a proof whose block\'s header the site does not keep', proofKey, without(headerAt(BANANA, proofBlock)), false],
  ['a proof whose block the site does not know', proofKey, without(factsOf(proofTx)), false],
  ['WhatsOnChain\'s proof, with the header of the block it names', wocProof,
    { ...V.answers, [wocProof]: asWoc(tsc, proofTx, proofBlock), [headerAt(WOC, proofBlock)]: V.answers[headerAt(BANANA, proofBlock)] }, true],
  ['WhatsOnChain\'s proof, without that header', wocProof, { ...V.answers, [wocProof]: asWoc(tsc, proofTx, proofBlock) }, false],
]) {
  const js = lasting(key, answers[key], keptIn(answers)), them = phpLasting(answers, [key])[0]
  ok(js === want && them === want, `${what}: answers.mjs ${js ? 'keeps it' : 'asks again'}, farm.php ${them ? 'keeps it' : 'asks again'}`)
}

// What the farm's key holds, as the PHP finds it and as the wallet's own scan does, on the same answers. An answer
// never recorded is no answer, for both.
const builder = await import(pathToFileURL(join(WALLET, 'src/foenxyzBuilder.js')).href)
const tokenOf = (t) => ({ txId: t.txId, outputIndex: t.outputIndex, lockHex: t.lockHex, satoshis: t.satoshis ?? null, height: t.height ?? null })
async function walletHeld(answers, cache) {
  useTransport(replaying(answers))
  return (await builder.scanIncomingFoenxyz(new WalletProvider(FARM_ADDRESS), FARM_KEY, cache)).map(tokenOf)
}
function phpHeld(answers, scan) {
  const data = mkdtempSync(join(tmpdir(), 'farm-held-'))
  try {
    const r = php(`require ${JSON.stringify(join(HERE, 'recorded.php'))};
      $answers = $in['answers'];
      $chain = function (string $m, string $u, ?string $b, array $h) use ($answers): array {
        $a = farm_recorded($answers, farm_key($m, $u, $b));
        if ($a === null) throw new HttpError('never recorded');
        return ['status' => (int)$a['status'], 'body' => (string)$a['text'], 'headers' => []];
      };
      echo json_encode(farm_held(new FarmChain(['data' => $in['data'], 'now' => 0, 'http' => new BsvHttp($chain, 3, 0, $in['data'])]), FARM_ADDRESS, FARM_KEY, $in['scan']));`,
      { answers, scan, data })
    return { tokens: r.tokens.map(tokenOf), scan: r.scan }
  } finally { rmSync(data, { recursive: true, force: true }) }
}
const showHeld = (ts) => ts.map((t) => `${t.txId.slice(0, 8)}…:${t.outputIndex}`).join(' · ') || 'nothing'
const heights = JSON.parse(V.answers[keys.find((x) => x.includes(`/address/${FARM_ADDRESS}/confirmed/history`))].text).result.map((r) => r.height).sort((a, b) => a - b)
const fullScan = phpHeld(V.answers, null)
const walletFull = await walletHeld(V.answers)
ok(JSON.stringify(fullScan.tokens) === JSON.stringify(walletFull) && walletFull.length === V.shown.length,
  `the farm holds, by the PHP ${showHeld(fullScan.tokens)}; by the wallet's scan ${showHeld(walletFull)}`)
ok(fullScan.scan.readTo === heights.at(-1) && JSON.stringify(fullScan.scan.scripts) === JSON.stringify([...new Set(fullScan.tokens.map((t) => t.lockHex))]),
  `a read keeps the block it read to (${fullScan.scan.readTo}, the farm's newest ${heights.at(-1)}) and the scripts the farm holds`)
const since = heights[Math.floor(heights.length / 2)]
const cached = phpHeld(V.answers, { readTo: since + 1, scripts: fullScan.scan.scripts })
const walletCached = await walletHeld(V.answers, { scripts: fullScan.scan.scripts, sinceHeight: since })
ok(JSON.stringify(cached.tokens) === JSON.stringify(walletCached) && walletCached.length === V.shown.length,
  `read again from block ${since}, the PHP finds ${showHeld(cached.tokens)}; the wallet's scan ${showHeld(walletCached)}`)

// The wallet's reading of a chain: the farm the site must prove
const walkOf = (w) => (w == null ? null : { result: w.result, steps: w.steps ?? null, reason: w.reason ?? null, waiting: w.waiting ?? null })
async function walletFarm(answers) {
  const t = replaying(answers)
  const rows = await readThrough(t, { provider: new WalletProvider(FARM_ADDRESS), known: new Map() })
  return rows.map((r) => ({ outpoint: `${r.txId}:${r.outputIndex}`, script: r.lockHex, satoshis: r.satoshis, height: r.height ?? null, walk: walkOf(r.walk) }))
}
// An egg's own traits as the wallet's DNA scan reads them (its app's fxReadDna): its parent's, which its script lists, each
// a step on by the header of the block it was born in, its own transaction's or the one its script names. None for a bird
const birthOf = (t, s) => (s.born.every((b) => b === 0) ? t.outpoint.split(':')[0] : Buffer.from(s.born).reverse().toString('hex'))
async function walletDna(answers, t) {
  const s = parseFoenxyzScript(Buffer.from(t.script, 'hex'))
  if (s.phase !== FOENXYZ_PHASE.EGG) return undefined
  useTransport(replaying(answers))
  const deps = walkDeps(new WalletProvider(FARM_ADDRESS)), block = await deps.getBlockOf(birthOf(t, s))
  return block?.blockHash == null ? undefined : Buffer.from(builder.hatchTraits(s.traits, await deps.getHeaderBytes(block.blockHash))).toString('hex')
}
const sitesFarm = (f) => (f ?? []).map((t) => ({ outpoint: t.outpoint, script: t.script, satoshis: t.satoshis, height: t.height ?? null, walk: walkOf(t.walk) }))
const said = (f) => f.map((t) => `${t.outpoint.slice(0, 8)}… ${farm.walkLine(t.walk)}`).join(' · ') || 'nothing'
const linesOf = (ls) => (ls ?? ['nothing drawn']).slice().sort().join(' · ')
const shownLines = linesOf(V.shown.map((s) => s.line))

// The site, served as php -S serves it, its store in a folder of the check's own, its chain the answers in `chain`
async function siteOn(chain) {
  const data = mkdtempSync(join(tmpdir(), 'farm-site-'))
  const port = await new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)) }) })
  const server = spawn('php', ['-n', '-S', `127.0.0.1:${port}`, join(HERE, 'router.php')], { cwd: GAME, stdio: 'ignore',
    env: { ...process.env, FARM_DATA: data, FARM_ANSWERS: chain } })
  const endpoint = `http://127.0.0.1:${port}/farm.php`
  const lines = (name) => (existsSync(join(data, name)) ? readFileSync(join(data, name), 'utf8').split('\n').filter(Boolean) : [])
  for (let i = 0; i < 100; i++) { try { await fetch(endpoint, { method: 'PUT' }); break } catch { await new Promise((r) => setTimeout(r, 50)) } }
  // A visit as the page makes it: every answer the site gave drawn as it came
  const visit = async () => {
    const start = lines('served.log').length
    const draws = []
    const rows = await farm.readFarm({ endpoint, changed: (rs) => draws.push(rs.map((r) => farm.walkLine(r.walk))), wait: async () => {} })
    return { rows, draws, lines: linesOf(rows.map((r) => farm.walkLine(r.walk))), sent: lines('served.log').slice(start) }
  }
  const store = () => (existsSync(join(data, 'answers')) ? readdirSync(join(data, 'answers')) : [])
    .filter((n) => n.endsWith('.json')).map((n) => JSON.parse(readFileSync(join(data, 'answers', n), 'utf8')).key)
  const answer = async () => (await fetch(endpoint)).json()
  return { data, endpoint, visit, store, answer, asked: () => lines('asked.log'), served: () => lines('served.log'),
    set: (name, v) => writeFileSync(join(data, name), String(v)), unset: (name) => rmSync(join(data, name), { force: true }),
    stop: () => { server.kill(); rmSync(data, { recursive: true, force: true }) } }
}
const sha = (s) => createHash('sha256').update(s).digest('hex')
const t0 = Math.floor(Date.now() / 1000)
const wanted = await walletFarm(V.answers)
ok(wanted.length === V.shown.length && wanted.every((t) => t.walk.result === 'proved'), `the wallet's reading of the recorded farm: ${said(wanted)}`)

const site = await siteOn(answersFile)
try {
  ok((await fetch(site.endpoint, { method: 'PUT' })).status === 405 && (await fetch(site.endpoint, { method: 'POST', body: '{}' })).status === 405,
    'farm.php answers a PUT or a POST')
  ok(site.asked().length === 0, `asked something but a GET, the site asked the chain ${site.asked().length} times`)

  // The first visit: nothing proved yet, so the site answers at once with nothing and reads; the page asks again
  site.set('now', t0)
  const planted = `GET ${BANANA}/tx/${'ab'.repeat(32)}/hex`
  mkdirSync(join(site.data, 'answers'), { recursive: true })
  writeFileSync(join(site.data, 'answers', `${sha(planted)}.json`), JSON.stringify({ key: planted, status: 200, text: '00', at: 0 }))
  writeFileSync(join(site.data, 'allowed.json'), '{}')
  const v1 = await site.visit()
  const first = site.asked()
  ok(v1.draws[0]?.length === 0 && v1.sent.length === 2, `the first visit was drawn first as ${JSON.stringify(v1.draws[0])}, from ${v1.sent.length} requests`)
  ok(v1.lines === shownLines, `the first visit shows ${v1.lines}`)
  ok(first.length > 0 && first.every((x) => !x.startsWith('MISSING')), `the first read asked ${first.filter((x) => x.startsWith('MISSING')).length} things never recorded: ${first.find((x) => x.startsWith('MISSING'))}`)

  // What the site gives: the wallet's reading of the farm, each egg and bird its script, its line and its life, an egg its
  // own traits too, and nothing more
  const given = await site.answer(), isEgg = (t) => parseFoenxyzScript(Buffer.from(t.script, 'hex')).phase === FOENXYZ_PHASE.EGG
  ok(JSON.stringify(sitesFarm(given.farm)) === JSON.stringify(wanted) && given.reading === false, `the site's farm: ${said(sitesFarm(given.farm))}`)
  ok(given.farm.every((t) => JSON.stringify(Object.keys(t).sort()) === JSON.stringify(['life', 'outpoint', 'satoshis', 'script', 'walk', ...(t.height ? ['height'] : []), ...(isEgg(t) ? ['dna'] : [])].sort())),
    "the site gives something more than each egg and bird, its script, its line, its life and an egg's own traits")
  const dnas = []
  for (const t of given.farm) dnas.push(await walletDna(V.answers, t))
  ok(dnas.some((d) => d?.length === 84) && given.farm.every((t, i) => t.dna === dnas[i]), `an egg's own traits, by the site ${given.farm.map((t) => t.dna)}, by the wallet ${dnas}`)
  const bytes = JSON.stringify(given).length
  ok(bytes < given.farm.length * 3000, `the site's answer is ${bytes} bytes for ${given.farm.length} eggs and birds`)
  // each life, for the page's replays, is what the token's own line records: the farm's eggs come from the first egg,
  // which fell from the sky; a bird's hatch, then each stage it reached, at the times its states keep
  const fields = (t) => parseFoenxyzScript(Buffer.from(t.script, 'hex'))
  const farmEgg = given.farm.map(fields).find((f) => f.phase === FOENXYZ_PHASE.EGG)
  const lifeFaults = given.farm.flatMap((t) => {
    const f = fields(t), l = t.life, at = t.outpoint.slice(0, 10)
    if (l == null) return [`${at} has no life`]
    const faults = l.from === 'sky' ? [] : [`${at} is from ${l.from}`]
    if (farmEgg && l.laid !== farmEgg.laid) faults.push(`${at}'s egg laid ${l.laid}, the first egg's ${farmEgg.laid}`)
    if (f.phase === FOENXYZ_PHASE.EGG) return faults.concat('hatched' in l || 'stages' in l || 'egg' in l ? [`${at}, an egg, has a hatch`] : [])
    if (l.hatched !== f.hatched) faults.push(`${at} hatched ${l.hatched}, its state ${f.hatched}`)
    if (farmEgg && l.egg !== Buffer.from(farmEgg.traits).toString('hex')) faults.push(`${at} hatched from another egg`)
    const st = l.stages ?? []
    if (st.some(([s], i) => s <= (i === 0 ? 0 : st[i - 1][0]))) faults.push(`${at}'s stages do not go up`)
    const lastStage = st.length ? st.at(-1)[0] : 0, lastAt = st.length ? st.at(-1)[1] : f.hatched
    if (lastStage !== f.stage || lastAt !== f.advanced) faults.push(`${at} ends at stage ${lastStage} (${lastAt}), its state ${f.stage} (${f.advanced})`)
    return faults
  })
  ok(lifeFaults.length === 0, `each egg's and bird's life is what its line records: ${lifeFaults.join('; ') || `${given.farm.length} of ${given.farm.length}`}`)
  const tag = (await fetch(site.endpoint)).headers.get('etag')
  ok(tag != null && (await fetch(site.endpoint, { headers: { 'If-None-Match': tag } })).status === 304, 'a browser holding the same answer is sent it again')
  ok(!site.store().includes(planted) && !existsSync(join(site.data, 'allowed.json')), 'after a read, an answer it did not use is still kept')

  // A later visit: one request, drawn at once from the site's answer, and the chain not asked
  const v2 = await site.visit()
  ok(v2.sent.length === 1 && v2.draws.length === 1 && v2.lines === shownLines, `the second visit sent ${v2.sent.length} requests and drew ${v2.lines}`)
  ok(site.asked().length === first.length, `the second visit asked the chain ${site.asked().length - first.length} times`)

  // Once due: drawn at once, then a read that asks only what can change, and walks no step proved before
  site.set('now', t0 + R + 60)
  const v3 = await site.visit()
  const later = site.asked().slice(first.length)
  const canChange = (x) => !x.startsWith('MISSING') && !lasting(x, V.answers[x] ?? { status: 0 }, keptIn(V.answers))
  ok(v3.draws[0] != null && linesOf(v3.draws[0]) === shownLines && v3.lines === shownLines, `once due, the farm was drawn at once as ${linesOf(v3.draws[0])}`)
  ok(later.length > 0 && later.every(canChange), `once due, the site asked ${later.length}, ${later.filter((x) => !canChange(x)).length} of them what cannot change: ${later.find((x) => !canChange(x)) ?? ''}`)
  const proved = JSON.parse(readFileSync(join(site.data, 'proved.json'), 'utf8'))
  const tips = new Set(wanted.map((t) => t.outpoint.split(':')[0]))
  const history = new Set(keys.filter((x) => x.includes(`/address/${FARM_ADDRESS}/`)).flatMap((x) => (JSON.parse(V.answers[x].text).result ?? []).map((r) => r.tx_hash)))
  const below = [...new Set(Object.keys(proved).map((o) => o.split(':')[0]))].filter((id) => !tips.has(id) && !history.has(id))
  const kept = site.store()
  ok(below.length > 0 && below.every((id) => !kept.some((x) => x.includes(`/tx/${id}/`))),
    `a read after the first walked ${below.filter((id) => kept.some((x) => x.includes(`/tx/${id}/`))).length} of the ${below.length} transactions below the farm's own already proved`)
  ok(Object.keys(proved).length >= wanted.reduce((n, t) => Math.max(n, t.walk.steps + 1), 0), `the site keeps ${Object.keys(proved).length} steps proved`)
  const rowsIn = JSON.parse(V.answers[keys.find((x) => x.includes(`/address/${FARM_ADDRESS}/confirmed/history`))].text).result
  const older = rowsIn.filter((r) => r.height < heights.at(-1) && !tips.has(r.tx_hash)).map((r) => r.tx_hash)
  ok(older.length > 0 && older.every((id) => !kept.some((x) => x.endsWith(`/tx/${id}/hex`))),
    `a read after the first read ${older.filter((id) => kept.some((x) => x.endsWith(`/tx/${id}/hex`))).length} of the farm's ${older.length} transactions in blocks below its newest again`)

  // Due again, and the chain does not answer: the farm proved before stands
  site.set('down', '')
  site.set('now', t0 + 3 * R)
  const v4 = await site.visit()
  site.unset('down')
  ok(v4.lines === shownLines, `with the chain down the farm shows ${v4.lines}`)

  // One read at a time: while one is under way, a visit is answered and starts none
  site.set('now', t0 + 5 * R)
  const holder = spawn('php', ['-n', '-r', '$f = fopen(getenv("L"), "c"); flock($f, LOCK_EX); echo "held\\n"; sleep(3);'], { env: { ...process.env, L: join(site.data, 'read.lock') } })
  await new Promise((r) => holder.stdout.once('data', r))
  const n0 = site.asked().length
  const during = await site.answer()
  ok(during.reading === true && site.asked().length === n0, `a visit while a read is under way: reading ${during.reading}, the chain asked ${site.asked().length - n0} times`)
  await new Promise((r) => holder.once('close', r))
} finally {
  site.stop()
}

// A read cut short keeps what it did; the next goes on from there and finishes, and nothing is asked twice
const short = await siteOn(answersFile)
try {
  short.set('now', t0)
  short.set('asks', 10)
  const s1 = await short.visit()
  const asked = short.asked()
  ok(s1.lines === shownLines, `read ten requests at a time, the farm shows ${s1.lines}`)
  ok(s1.sent.length > 3 && asked.length === new Set(asked).size && asked.length > 20, `in ${s1.sent.length - 1} reads the site asked the chain ${asked.length} times, ${asked.length - new Set(asked).size} of them twice`)
  ok(JSON.stringify(sitesFarm((await short.answer()).farm)) === JSON.stringify(wanted), 'read in pieces, the site proved another farm')
} finally {
  short.stop()
}

// A site that kept each step as its count alone, from before it kept each step's line: the next read walks those
// again once, keeps each with the outpoint it came from and its script, and gives every egg and bird its life
const old = await siteOn(answersFile)
try {
  old.set('now', t0)
  await old.visit()
  const before = JSON.parse(readFileSync(join(old.data, 'proved.json'), 'utf8'))
  writeFileSync(join(old.data, 'proved.json'), JSON.stringify(Object.fromEntries(Object.entries(before).map(([o, p]) => [o, p[0]]))))
  old.set('now', t0 + R + 60)
  await old.visit()
  const after = JSON.parse(readFileSync(join(old.data, 'proved.json'), 'utf8'))
  const lives = (await old.answer()).farm.map((t) => t.life)
  ok(Object.keys(after).length === Object.keys(before).length && Object.values(after).every((p) => Array.isArray(p) && p.length === 3) && lives.every((l) => l != null),
    `kept as counts alone, the steps walked again: ${Object.values(after).filter(Array.isArray).length} of ${Object.keys(after).length} kept with their line, ${lives.filter((l) => l != null).length} of ${lives.length} lives`)
} finally {
  old.stop()
}

// A line through a burst, made here as the chain has none yet: a bird at stage 21 bursts into an egg, the egg is
// copied, the copy hatched, sold and grown twice. The bird's life starts from the burst, with the bursting bird's
// traits; an egg on that line has the burst alone; a step on the way not kept gives no life
{
  const fill = (n, b) => new Uint8Array(n).fill(b), hex = (b) => Buffer.from(b).toString('hex'), op = (c) => `${c.repeat(64)}:0`
  const TP = fill(42, 0x17), TE = fill(42, 0x29), holder = fill(33, 2)
  const laid = t0 - 9 * 86400, hatched = t0 - 5 * 86400, a1 = hatched + 22 * 3600, a2 = a1 + 23 * 3600
  const common = { born: fill(32, 3), generation: 1, owner: holder }
  const egg = (h = holder) => ({ ...common, holder: h, phase: FOENXYZ_PHASE.EGG, fee: 0, laid, reward: 0, stage: 0, traits: TE })
  const bird = (stage, advanced, { traits = TE, h = holder, at = hatched } = {}) =>
    ({ ...common, holder: h, phase: FOENXYZ_PHASE.PHOENIX, price: 0, hatched: at, advanced, stage, traits })
  const line = [
    [op('a'), null, bird(21, laid - 3600, { traits: TP, at: laid - 500 * 3600 })],
    [op('b'), op('a'), egg()],
    [op('c'), op('b'), egg(fill(33, 4))],
    [op('d'), op('c'), bird(0, hatched)],
    [op('e'), op('d'), bird(0, hatched, { h: fill(33, 5) })],
    [op('f'), op('e'), bird(1, a1)],
    [op('9'), op('f'), bird(2, a2)],
  ]
  const proved = Object.fromEntries(line.map(([o, from, s], n) => [o, [n, from, hex(foenxyzScript(s))]]))
  const lifeOf = (o, p = proved) => php('echo json_encode(farm_life($in[0], $in[1]));', [p, o])
  const same = (a, b) => a != null && b != null && JSON.stringify(a, Object.keys(a).sort()) === JSON.stringify(b, Object.keys(b).sort())
  const fromBurst = { from: 'burst', laid, burst: hex(TP) }
  const bird2 = lifeOf(op('9'))
  ok(same(bird2, { ...fromBurst, egg: hex(TE), hatched, stages: [[1, a1], [2, a2]] }), `a bird on a line through a burst: ${JSON.stringify(bird2)}`)
  ok(same(lifeOf(op('c')), fromBurst) && same(lifeOf(op('b')), fromBurst), `an egg a burst laid, and its copy: ${JSON.stringify(lifeOf(op('c')))}`)
  const { [op('c')]: _, ...gap } = proved
  ok(lifeOf(op('9'), gap) === null, 'with a step on its line not kept, a bird still has a life')
}

// The traits an egg hatches with are the wallet's hatchTraits of its parent's and its block's header, whatever they are. A
// copy's block is that of its own transaction, any other's that of the one its script names; a bird has none to work out,
// nor has an egg whose block is not mined yet
{
  const hex = (b) => Buffer.from(b).toString('hex'), some = (what, n) => createHash('shake256', { outputLength: n }).update(what).digest()
  const cases = Array.from({ length: 400 }, (_, i) => [some(`traits ${i}`, 42).map((b) => (i % 4 ? b % 127 : 126 * (b & 1))), some(`header ${i}`, 80)])
  const sites = php('echo json_encode(array_map(fn($c) => bin2hex(fx_hatch_traits(hex2bin($c[0]), hex2bin($c[1]))), $in));', cases.map((c) => c.map(hex)))
  const wrong = cases.flatMap(([t, h], i) => (sites[i] === hex(builder.hatchTraits(t, h)) ? [] : [i]))
  ok(sites.length === 400 && wrong.length === 0, `the traits an egg hatches with, by the site otherwise than by the wallet in ${wrong.length} of 400: case ${wrong[0]}`)

  const own = 'ab'.repeat(32), named = 'cd'.repeat(32), [parent, header] = cases[1], holder = Buffer.alloc(33, 2)
  const egg = { born: Buffer.alloc(32), generation: 1, owner: holder, holder, phase: FOENXYZ_PHASE.EGG, fee: 0, laid: t0, reward: 0, stage: 0, traits: parent }
  const bird = { ...egg, phase: FOENXYZ_PHASE.PHOENIX, price: 0, hatched: t0, advanced: t0 }
  // what farm_dna gives, and what it asked: a transaction's block, then that block's header
  const dna = (s, mined = true) => php(`$asked = [];
    $deps = ['blockOf' => function (string $id) use (&$asked, $in) { $asked[] = $id; return $in['mined'] ? ['blockHeight' => 1, 'time' => 1, 'blockHash' => "block of $id"] : null; },
      'headerBytes' => function (string $hash) use (&$asked, $in) { $asked[] = $hash; return hex2bin($in['header']); }];
    $dna = farm_dna($deps, $in['txid'], hex2bin($in['script'])); echo json_encode([$dna, $asked]);`, { mined, header: hex(header), txid: own, script: hex(foenxyzScript(s)) })
  const is = (got, want) => JSON.stringify(got) === JSON.stringify(want), right = hex(builder.hatchTraits(parent, header))
  const copy = dna(egg), laid = dna({ ...egg, born: Buffer.from(named, 'hex').reverse() }), hatched = dna(bird), early = dna(egg, false)
  ok(is(copy, [right, [own, `block of ${own}`]]), `a copied egg's own traits: ${JSON.stringify(copy)}`)
  ok(is(laid, [right, [named, `block of ${named}`]]), `the own traits of an egg that names its birth: ${JSON.stringify(laid)}`)
  ok(is(hatched, [null, []]) && is(early, [null, [own]]), `a bird's: ${JSON.stringify(hatched)}; those of an egg not yet in a block: ${JSON.stringify(early)}`)
}

// Two reads started at once: one reads, the other leaves it to that one
const both = mkdtempSync(join(tmpdir(), 'farm-both-'))
try {
  const reader = () => new Promise((done) => {
    const p = spawn('php', ['-n', '-r', `define('FARM_TEST', true); require ${JSON.stringify(join(GAME, 'farm.php'))}; require ${JSON.stringify(join(HERE, 'recorded.php'))};
      $data = getenv('FARM_DATA');
      $answers = json_decode((string)file_get_contents(getenv('FARM_ANSWERS')), true)['answers'];
      $chain = function (string $m, string $u, ?string $b, array $h) use ($data, $answers): array {
        file_put_contents("$data/asked.log", farm_key($m, $u, $b) . "\\n", FILE_APPEND | LOCK_EX);
        usleep(50000);
        $a = farm_recorded($answers, farm_key($m, $u, $b));
        return $a === null ? ['status' => 404, 'body' => '', 'headers' => []] : ['status' => (int)$a['status'], 'body' => (string)$a['text'], 'headers' => []];
      };
      echo farm_read(['data' => $data, 'now' => 0, 'http' => new BsvHttp($chain, 3, 0, $data)]) ? 'read' : 'left';`],
      { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, FARM_DATA: both, FARM_ANSWERS: answersFile } })
    let out = ''
    p.stdout.on('data', (d) => { out += d })
    p.on('close', () => done(out.trim()))
  })
  const outcomes = (await Promise.all([reader(), reader()])).sort()
  const askedBoth = readFileSync(join(both, 'asked.log'), 'utf8').split('\n').filter(Boolean)
  ok(JSON.stringify(outcomes) === '["left","read"]' && askedBoth.length === new Set(askedBoth).size,
    `two reads started at once: ${outcomes.join(' and ')}, the chain asked ${askedBoth.length - new Set(askedBoth).size} things twice`)
} finally { rmSync(both, { recursive: true, force: true }) }

// A service that sends the bytes of another transaction gives no answer: the other service's are taken, as the
// wallet takes them
const eggTx = V.shown.find((s) => s.what.startsWith('egg')).outpoint.split(':')[0]
const hexKey = keys.find((x) => x.endsWith(`/tx/${eggTx}/hex`))
const otherHex = V.answers[keys.find((x) => x.endsWith('/hex') && x !== hexKey)].text
const swappedBytes = { ...V.answers, [hexKey]: { status: 200, text: otherHex }, [`GET ${WOC}/tx/${eggTx}/hex`]: V.answers[hexKey] }
const swapDir = mkdtempSync(join(tmpdir(), 'farm-chain-'))
try {
  writeFileSync(join(swapDir, 'answers.json'), JSON.stringify({ ...V, answers: swappedBytes }))
  const swapping = await siteOn(join(swapDir, 'answers.json'))
  try {
    swapping.set('now', t0)
    const sw = await swapping.visit()
    ok(sw.lines === shownLines && swapping.asked().includes(`GET ${WOC}/tx/${eggTx}/hex`), `BananaBlocks sending another transaction's bytes, the farm shows ${sw.lines}`)
    ok(JSON.stringify(sitesFarm((await swapping.answer()).farm)) === JSON.stringify(await walletFarm(swappedBytes)), "a service sending another transaction's bytes, the site proved another farm than the wallet reads")
  } finally { swapping.stop() }
} finally { rmSync(swapDir, { recursive: true, force: true }) }

// An egg or bird arriving: its output is listed among those not yet in a block, so the read asks for that script's
// unspent outputs alone, of WhatsOnChain: BananaBlocks indexes only standard scripts by script hash and answers a
// covenant's with an empty list, as it does here. Here the bird arrives so, the rest of the chain as recorded
const bird = V.shown.find((s) => s.what.startsWith('bird'))
const birdTx = bird.outpoint.split(':')[0], birdAt = Number(bird.outpoint.split(':')[1])
const isBird = (u) => u.tx_hash === birdTx && u.tx_pos === birdAt
const inBlockKey = keys.find((x) => x.startsWith('POST ') && x.includes('/scripts/unspent '))
const notYetKey = keys.find((x) => x.startsWith('POST ') && x.includes('/scripts/unconfirmed/unspent '))
const inBlock = JSON.parse(V.answers[inBlockKey].text), notYet = JSON.parse(V.answers[notYetKey].text)
const at = inBlock.findIndex((c) => c.unspent.some(isBird))
if (at < 0) throw new Error("the recorded bird is in no script's unspent outputs")
const birdScript = JSON.parse(inBlockKey.slice(inBlockKey.indexOf(' {') + 1)).scripts[at]
inBlock[at].unspent = inBlock[at].unspent.filter((u) => !isBird(u))
notYet[at].result.push({ height: 0, tx_pos: birdAt, tx_hash: birdTx, value: 1 })
const oneScript = `GET ${WOC}/script/${birdScript}/unspent/all`, bananaScript = `GET ${BANANA}/script/${birdScript}/unspent/all`
const arrivingAnswers = { ...V.answers,
  [inBlockKey]: { status: 200, text: JSON.stringify(inBlock) },
  [notYetKey]: { status: 200, text: JSON.stringify(notYet) },
  [oneScript]: { status: 200, text: JSON.stringify({ script: birdScript, error: '',
    result: [{ height: 0, tx_pos: birdAt, tx_hash: birdTx, value: 1, isSpentInMempoolTx: false, status: 'unconfirmed' }] }) },
  [bananaScript]: { status: 200, text: JSON.stringify({ script: birdScript, result: [], error: '' }) } }
const chainDir = mkdtempSync(join(tmpdir(), 'farm-chain-'))
const chainFile = join(chainDir, 'answers.json')
const chainOf = (answers) => writeFileSync(chainFile, JSON.stringify({ ...V, answers }))
try {
  chainOf(arrivingAnswers)
  const arriving = await siteOn(chainFile)
  try {
    arriving.set('now', t0)
    const a1 = await arriving.visit()
    const asked = (u) => arriving.asked().filter((x) => x === u).length
    ok(a1.lines === shownLines && asked(oneScript) > 0 && asked(bananaScript) === 0 && arriving.asked().every((x) => !x.startsWith('MISSING')),
      `the bird arriving, the farm shows ${a1.lines}, its script asked alone of WhatsOnChain ${asked(oneScript)} times, of BananaBlocks ${asked(bananaScript)}`)
    ok(JSON.stringify(sitesFarm((await arriving.answer()).farm)) === JSON.stringify(await walletFarm(arrivingAnswers)), 'the bird arriving, the site proved another farm than the wallet reads')
  } finally { arriving.stop() }

  // A bird whose own transaction is not yet in a block: BananaBlocks answers its proof 404 "Transaction not
  // confirmed", WhatsOnChain 200 null. No step between asks for a proof, so it is drawn proved as it stands, as the
  // wallet draws it, and no read asks for its proof, then or once due
  const birdProof = `GET ${BANANA}/tx/${birdTx}/proof/tsc`, birdWoc = `GET ${WOC}/tx/${birdTx}/proof/tsc`
  const notMined = { ...arrivingAnswers, [birdProof]: { status: 404, text: '{"error":"Transaction not confirmed"}' }, [birdWoc]: { status: 200, text: 'null' } }
  chainOf(notMined)
  const waiting = await siteOn(chainFile)
  try {
    const birdIn = (f) => f.find((t) => t.outpoint === bird.outpoint)
    waiting.set('now', t0)
    await waiting.visit()
    const w1 = (await waiting.answer()).farm
    ok(birdIn(w1)?.walk?.result === 'proved' && linesOf(w1.map((t) => farm.walkLine(t.walk))) === shownLines, `the bird not yet in a block, the farm shows ${said(w1)}`)
    ok(JSON.stringify(sitesFarm(w1)) === JSON.stringify(await walletFarm(notMined)), 'the bird not yet in a block, the site proved another farm than the wallet reads')
    waiting.set('now', t0 + R + 60)
    await waiting.visit()
    const birdAsked = waiting.asked().filter((x) => x === birdProof || x === birdWoc).length
    ok(birdAsked === 0, `no read asked for the bird's proof, then or once due (${birdAsked} asked)`)
  } finally { waiting.stop() }

  // An egg whose birth is not yet in a block is drawn, its own traits not known; the read after that block comes gives
  // them; and once read they stand, though the chain has no answer for that block when the farm is read again
  const eggShown = V.shown.find((s) => s.what.startsWith('egg')).outpoint, eggIn = (f) => f.find((t) => t.outpoint === eggShown)
  const eggRow = wanted.find((t) => t.outpoint === eggShown), birthTx = birthOf(eggRow, parseFoenxyzScript(Buffer.from(eggRow.script, 'hex')))
  const birthBlock = JSON.parse(V.answers[factsOf(birthTx)].text).block_hash, headerKeys = [headerAt(BANANA, birthBlock), headerAt(WOC, birthBlock)]
  const wocFacts = `GET ${WOC}/tx/hash/${birthTx}`, notInBlock = JSON.stringify({ ...JSON.parse(V.answers[factsOf(birthTx)].text), block_hash: null, block_height: null, block_time: null })
  chainOf({ ...V.answers, [factsOf(birthTx)]: { status: 200, text: notInBlock } })
  const born = await siteOn(chainFile)
  try {
    const readAt = async (at) => { born.set('now', at); const v = await born.visit(); return { lines: v.lines, dna: eggIn((await born.answer()).farm)?.dna } }
    const before = await readAt(t0)
    chainOf(V.answers)
    const mined = await readAt(t0 + R + 60)
    const gone = [factsOf(birthTx), wocFacts, ...headerKeys]
    for (const key of gone) rmSync(join(born.data, 'answers', `${sha(key)}.json`), { force: true })
    chainOf({ ...V.answers, ...Object.fromEntries(gone.map((key) => [key, { status: 503, text: '{"error":"down"}' }])) })
    const asked0 = born.asked().length, later = await readAt(t0 + 3 * R)
    ok(before.lines === shownLines && before.dna === undefined, `an egg not yet in a block: its own traits ${before.dna}, the farm ${before.lines}`)
    ok(mined.lines === shownLines && mined.dna === await walletDna(V.answers, eggRow), `the read after its block came: its own traits ${mined.dna}`)
    ok(born.asked().slice(asked0).includes(factsOf(birthTx)) && later.lines === shownLines && later.dna === mined.dna, `the chain without an answer for its block: its own traits ${later.dna}, the farm ${later.lines}`)
  } finally { born.stop() }

  // The first egg's proof while BananaBlocks does not answer: WhatsOnChain's, with the header of the block it names,
  // proves the farm back to it
  const G = 'c5a2785dd4eefc19fdf71a4b42b76214e89977ef4df0eef9f5826b76e1d29735'
  const gProof = `GET ${BANANA}/tx/${G}/proof/tsc`, gWoc = `GET ${WOC}/tx/${G}/proof/tsc`
  const gBlock = JSON.parse(V.answers[factsOf(G)]?.text ?? '{}').block_hash
  if (V.answers[gProof]?.status !== 200 || V.answers[headerAt(BANANA, gBlock)] == null) throw new Error("the first egg's proof or its block's header was not recorded")
  chainOf({ ...V.answers, [gProof]: { status: 503, text: '{"error":"down"}' }, [gWoc]: asWoc(JSON.parse(V.answers[gProof].text), G, gBlock),
    [headerAt(WOC, gBlock)]: V.answers[headerAt(BANANA, gBlock)] })
  const viaWoc = await siteOn(chainFile)
  try {
    viaWoc.set('now', t0)
    const v1 = await viaWoc.visit()
    const never = viaWoc.asked().filter((x) => x.startsWith('MISSING'))
    ok(v1.lines === shownLines && viaWoc.asked().includes(gWoc) && viaWoc.asked().includes(headerAt(WOC, gBlock)) && never.length === 0,
      `the first egg's proof, BananaBlocks not answering: WhatsOnChain's, with its block's header, proves the farm (${v1.lines}); never recorded: ${never[0] ?? 'nothing'}`)
  } finally { viaWoc.stop() }
} finally {
  rmSync(chainDir, { recursive: true, force: true })
}

console.log(`${fail ? '❌' : '✅'}  ${pass} passed, ${fail} failed  [the farm's site, held to the wallet's reading]`)
process.exit(fail ? 1 : 0)
