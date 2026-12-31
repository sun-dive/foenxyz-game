// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm's reading, offline, from the chain's answers kept by record.mjs:
// - every file in site/game/wallet-copy/ is the wallet's, byte for byte, and they are exactly the files farm.js
//   reaches;
// - the farm's key hashes to the farm's address;
// - what wallet-read.mjs, the reading the site is held to, copies from the wallet's app and spend builder is the
//   wallet's line for line, and does what the wallet's does on the same answers;
// - the farm shows what the chain showed when the answers were kept, an egg and a bird each proved back to the first
//   egg, and the page draws each as the wallet reads it, with its own traits for its DNA scan;
// - farm.js keeps nothing in the browser: the site remembers the farm.
//   node farm-check.mjs
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { replaying } from './answers.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const GAME = resolve(HERE, '../../site/game')
const COPY = join(GAME, 'wallet-copy')
const WALLET = resolve(HERE, '../../../GitHub/foenxyz-wallet')
let pass = 0, fail = 0
const ok = (c, what) => { c ? pass++ : (fail++, console.log(`  ✗ ${what}`)) }

// Every file in wallet-copy/ is the wallet's own
const files = []
const list = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? list(p) : files.push(relative(COPY, p)) } }
list(COPY)
for (const f of files) {
  const theirs = join(WALLET, f)
  ok(existsSync(theirs) && readFileSync(theirs).equals(readFileSync(join(COPY, f))), `wallet-copy/${f} is not the wallet's ${f}: copy it again`)
}

// ...and exactly the files farm.js reaches
const reached = new Set()
const stack = [join(GAME, 'farm.js')]
while (stack.length) {
  const f = stack.pop()
  if (reached.has(f)) continue
  reached.add(f)
  for (const m of readFileSync(f, 'utf8').matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]/g)) stack.push(resolve(dirname(f), m[1]))
}
const needed = [...reached].filter((f) => f.startsWith(COPY + '/')).map((f) => relative(COPY, f)).sort()
ok(JSON.stringify(needed) === JSON.stringify([...files].sort()), `wallet-copy/ holds ${files.length} files, farm.js reaches ${needed.length}`)

// The chain's answers, kept
const keptFile = join(HERE, 'farm-answers.json')
if (!existsSync(keptFile)) { console.log('⚪  SKIPPED  [the farm\'s reading · no answers kept: node record.mjs]'); process.exit(fail ? 1 : 0) }
const V = JSON.parse(readFileSync(keptFile, 'utf8'))

const { useTransport, WalletProvider } = await import(pathToFileURL(join(WALLET, 'src/walletProvider.js')).href)
const { addressFromPubHex } = await import(pathToFileURL(join(WALLET, 'src/bytes.js')).href)
const { parseFoenxyzScript } = await import(pathToFileURL(join(WALLET, 'src/foenxyz.js')).href)
const farm = await import(pathToFileURL(join(GAME, 'farm.js')).href)
const ref = await import(pathToFileURL(join(HERE, 'wallet-read.mjs')).href)
const builder = await import(pathToFileURL(join(WALLET, 'src/foenxyzBuilder.js')).href)
const collection = await import(pathToFileURL(join(WALLET, 'src/collectionBuilder.js')).href)

let keyAddress = null
try { keyAddress = addressFromPubHex(farm.FARM_KEY) } catch { }
ok(keyAddress === farm.FARM_ADDRESS, "the farm's key does not hash to the farm's address")
ok(ref.FARM_ADDRESS === farm.FARM_ADDRESS && ref.FARM_KEY === farm.FARM_KEY, 'wallet-read.mjs reads another farm than farm.js names')
ok(V.farm.address === farm.FARM_ADDRESS && V.farm.key === farm.FARM_KEY, 'the answers kept are for another farm')

// wallet-read.mjs's heldBy does what the wallet's scanIncomingFoenxyz does, its seller notes aside
const t1 = replaying(V.answers)
useTransport(t1)
const mine = await ref.heldBy(new WalletProvider(farm.FARM_ADDRESS), farm.FARM_KEY)
const theirs = (await builder.scanIncomingFoenxyz(new WalletProvider(farm.FARM_ADDRESS), farm.FARM_KEY)).map(({ sellerNote, ...t }) => t)
ok(mine.length === 2 && JSON.stringify(mine) === JSON.stringify(theirs), `heldBy found ${JSON.stringify(mine)}; the wallet's scan ${JSON.stringify(theirs)}`)
ok(collection.PHARLAP_OUTPUT_SATS === 1, "the wallet's PHARLAP_OUTPUT_SATS is no longer farm.js's OUTPUT_SATS (1)")

// walkLine says what the wallet's fxWalkLine says. A bird the site has not yet walked reads as the wallet's walk under
// way: the site walks each bird in full, so the wallet's own one-step check has no line here
const app = readFileSync(join(WALLET, 'src/app.js'), 'utf8')
const fnText = (src, head) => {
  const at = src.indexOf(head)
  if (at < 0) return null
  let depth = 0
  for (let i = src.indexOf('{', at); i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}' && --depth === 0) return src.slice(at, i + 1)
  }
  return null
}
const walks = new Map()
const fxWalkLine = new Function('fxWalks', 'fxOutpoint', 'escapeHtml', `${fnText(app, 'function fxWalkLine(t) {')}\nreturn fxWalkLine`)(walks, () => 'at', (s) => s)
for (const w of [undefined, { result: 'proved', steps: 0 }, { result: 'proved', steps: 1 }, { result: 'proved', steps: 13 },
  { result: 'waiting', steps: 1 }, { result: 'waiting', steps: 4 }, { result: 'not proved', reason: 'a & <b>' },
  { result: 'unread', reason: 'no answer' }, { result: 'unread' }]) {
  walks.set('at', w ?? { result: 'tracing' })
  ok(farm.walkLine(w) === fxWalkLine({}), `walkLine(${JSON.stringify(w)}) is "${farm.walkLine(w)}", the wallet's "${fxWalkLine({})}"`)
}

// once is the wallet's fxOnce, line for line
const farmText = readFileSync(join(GAME, 'farm.js'), 'utf8')
const refText = readFileSync(join(HERE, 'wallet-read.mjs'), 'utf8')
const flat = (t) => (t ?? '').replace(/\s+/g, ' ')
const body = (t) => flat(t?.slice(t.indexOf('{')))
ok(body(fnText(refText, 'function once(find) {')) === body(fnText(app, 'function fxOnce(find) {')), "once is no longer the wallet's fxOnce")

// heldBy is the wallet's scanIncomingFoenxyz, line for line, less its seller notes, its cache and its gift links:
// each change below must still find its line in the wallet's, so a change to the wallet's scan shows here
const scan = fnText(readFileSync(join(WALLET, 'src/foenxyzBuilder.js'), 'utf8'), 'export async function scanIncomingFoenxyz(')
let copied = flat(scan)
for (const [from, to] of [
  ['export async function scanIncomingFoenxyz(provider, pubKeyHex, cache, extraTxIds = []) {', 'export async function heldBy(provider, keyHex) {'],
  ['const mine = pubKeyHex.toLowerCase()', 'const mine = keyHex.toLowerCase()'],
  ['const cand = new Map(extraTxIds.map((id) => [id, 0]))', 'const cand = new Map()'],
  ['const scripts = new Set(cache?.scripts ?? []) const since = cache?.sinceHeight ?? -1 const alwaysRead = new Set(extraTxIds)', 'const scripts = new Set()'],
  ['for (const [txId, h] of cand) { if (!alwaysRead.has(txId) && since >= 0 && h > 0 && h <= since) continue let tx', 'for (const [txId] of cand) { let tx'],
  ['const seen = new Set() const notes = new Map()', 'const seen = new Set()'],
  ['seen.add(key) let note = null const s = parseFoenxyzScript(fromHex(lockHex)) try { note = await tokenNote(provider, FOENXYZ_COLLECTION, { txId: u.txId, outputIndex: u.outputIndex, lockBytes: fromHex(lockHex) }, { holderOf: foenxyzHolderOf, author: s == null ? null : toHex(s.owner), cache: notes }) } catch { } found.push(', 'seen.add(key) found.push('],
  ['satoshis: u.satoshis ?? PHARLAP_OUTPUT_SATS, ...(note ? { sellerNote: note } : {}), ', 'satoshis: u.satoshis ?? OUTPUT_SATS, '],
]) {
  ok(copied.includes(from), `the wallet's scan no longer has: ${from.slice(0, 70)}…`)
  copied = copied.replace(from, to)
}
ok(copied === flat(fnText(refText, 'export async function heldBy(')), "heldBy is no longer the wallet's scan, less its notes, cache and gift links")

// walkDeps is the wallet's fxWalkDeps, made for a provider
const deps = fnText(app, 'const fxWalkDeps = {')
ok(deps != null && flat(deps).replace('const fxWalkDeps = {', '').replaceAll('fxOnce(', 'once(') ===
  flat(fnText(refText, 'export const walkDeps = (provider) => ({')).replace('export const walkDeps = (provider) => ({', ''),
  "walkDeps is no longer the wallet's fxWalkDeps")

// The farm, as the wallet reads it: an egg and a bird, each proved back to the first egg
const t2 = replaying(V.answers)
const rows = await ref.readThrough(t2, { provider: new WalletProvider(farm.FARM_ADDRESS) })
const egg = rows.find((r) => r.state.phase === 1), bird = rows.find((r) => r.state.phase === 2)
ok(rows.length === 2 && egg && bird, `the farm shows ${rows.length}, not an egg and a bird`)
for (const r of rows) ok(r.walk.result === 'proved', `${r.txId.slice(0, 12)}…: ${r.walk.result}${r.walk.reason ? `: ${r.walk.reason}` : ''}`)
ok(rows.length === V.shown.length, `the farm shows ${rows.length}; the chain showed ${V.shown.length}`)
for (const s of V.shown) {
  const r = rows.find((x) => `${x.txId}:${x.outputIndex}` === s.outpoint)
  ok(r != null && farm.walkLine(r.walk) === s.line, `${s.outpoint.slice(0, 12)}… shows "${r && farm.walkLine(r.walk)}", recorded "${s.line}"`)
}
ok(t2.missing.length === 0, `the farm asked ${t2.missing.length} things it was never answered: ${t2.missing.slice(0, 3).join(' · ')}`)

// The page draws the site's farm as the wallet reads each egg and bird: its state from its own script, its line
const answer = rows.map((r) => ({ outpoint: `${r.txId}:${r.outputIndex}`, script: r.lockHex, satoshis: r.satoshis, ...(r.height ? { height: r.height } : {}), walk: r.walk }))
const drawn = farm.rowsOf([...answer, { outpoint: 'not a token:0', script: answer[0].script }, { outpoint: answer[0].outpoint, script: '00' }, null])
const same = (a, b) => JSON.stringify(a, (k, v) => (v instanceof Uint8Array ? [...v] : v)) === JSON.stringify(b, (k, v) => (v instanceof Uint8Array ? [...v] : v))
ok(drawn.length === rows.length && drawn.every((d, i) => d.txId === rows[i].txId && d.outputIndex === rows[i].outputIndex && d.lockHex === rows[i].lockHex &&
  same(d.state, parseFoenxyzScript(Uint8Array.from(rows[i].lockHex.match(/../g).map((b) => parseInt(b, 16))))) && farm.walkLine(d.walk) === farm.walkLine(rows[i].walk)),
  `the page draws ${drawn.length} of the site's ${answer.length} eggs and birds and 3 that are none, or reads them otherwise than the wallet`)

// Each one's own traits, for its DNA scan: a bird's are its script's, an egg's the ones the site gives; none while the site
// gives none, or gives what is no egg's traits
const own = (dna, of = egg) => farm.rowsOf([{ outpoint: `${of.txId}:${of.outputIndex}`, script: of.lockHex, ...(dna === undefined ? {} : { dna }) }])[0].own
const eggs = '3f40'.repeat(21)
ok(same(own(eggs), Uint8Array.from({ length: 42 }, (_, i) => 63 + i % 2)) && same(own(undefined, bird), bird.state.traits) && same(own(eggs, bird), bird.state.traits),
  `an egg's own traits: ${own(eggs)}; a bird's: ${own(undefined, bird)}`)
const none = [undefined, null, '', eggs.slice(2), `${eggs}3f`, eggs.replace('3f', '7f'), eggs.replace('3f', 'zz'), 63].map((d) => own(d))
ok(none.every((o) => o == null), `an egg with no traits given, or none that an egg can have, has: ${JSON.stringify(none)}`)

// The browser keeps nothing: the site remembers the farm
ok(!/localStorage|sessionStorage|indexedDB|caches\./.test(farmText), 'farm.js keeps something in the browser')

console.log(`${fail ? '❌' : '✅'}  ${pass} passed, ${fail} failed  [the farm's reading]`)
process.exit(fail ? 1 : 0)
