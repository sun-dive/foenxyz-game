// Builds foenxyz.bmc, the genesis transaction's file: a store-only ZIP of its members and a bmc.json index, as Phar
// Lap 2 reads a BMC. Its bytes depend only on the members' (a fixed date, a fixed order), so a rebuild is the same file.
// Then it checks the file four ways:
//  - Phar Lap 2's own reader (parseBmcSet) finds every member, each the same bytes as its source;
//  - the genesis egg's render was drawn after the page it shows was last built;
//  - from the BMC alone, its compiler compiles its covenant, given the genesis egg's fields (tokens.json), to the
//    genesis egg's whole script;
//  - its size as stored, and gzipped as Phar Lap 2's mint gzips a file.
//   node build-bmc.mjs
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { crc32 } from 'node:zlib'

const here = dirname(fileURLToPath(import.meta.url))
const GH = join(here, '../../../GitHub'), JET = join(GH, 'jetmora/basic')
// name, file in the BMC, type, source
const MEMBERS = [
  ['draw', 'foenxyz-draw.html', 'text/html', join(here, 'foenxyz-draw.html')],
  ['rules', 'foenxyz-rules.txt', 'text/plain', join(here, 'foenxyz-rules.txt')],
  ['traits', 'foenxyz-traits.txt', 'text/plain', join(here, 'foenxyz-traits.txt')],
  ['covenant', 'foenxyz-covenant.bas', 'text/plain', join(here, 'foenxyz-covenant.bas')],
  ['genesis-egg', 'genesis-egg.webp', 'image/webp', join(here, 'genesis-egg.webp')],
  ['compiler', 'basic-sv-1.5-beta.mjs', 'text/javascript', join(JET, 'basic-sv-1.5-beta.mjs')],
  ['compiler-licence', 'LICENSE-Apache-2.0.txt', 'text/plain', join(JET, 'LICENSE')],
]

// ---- the file ----
const index = Buffer.from(JSON.stringify({ name: 'foenxyz', members: MEMBERS.map(([name, file, mime]) => ({ name, file, mime })) }))
const files = [['bmc.json', index], ...MEMBERS.map(([, file, , src]) => [file, readFileSync(src)])]
const DATE = 0x0021 // 1 Jan 1980, the earliest a ZIP can say: a fixed date keeps the bytes the same
const local = [], central = []
let at = 0
for (const [name, data] of files) {
  const n = Buffer.from(name, 'ascii'), c = crc32(data)
  const h = Buffer.alloc(30)
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(10, 4); h.writeUInt16LE(DATE, 12); h.writeUInt32LE(c, 14)
  h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26)
  const d = Buffer.alloc(46)
  d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(10, 4); d.writeUInt16LE(10, 6); d.writeUInt16LE(DATE, 14)
  d.writeUInt32LE(c, 16); d.writeUInt32LE(data.length, 20); d.writeUInt32LE(data.length, 24); d.writeUInt16LE(n.length, 28)
  d.writeUInt32LE(at, 42)
  local.push(h, n, data); central.push(d, n)
  at += 30 + n.length + data.length
}
const dir = Buffer.concat(central), end = Buffer.alloc(22)
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10)
end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16)
const bmc = Buffer.concat([...local, dir, end])
writeFileSync(join(here, 'foenxyz.bmc'), bmc)

// ---- read back by Phar Lap 2 ----
let pass = 0, fail = 0
const ok = (c, w) => { c ? pass++ : fail++; console.log(`  ${c ? '✓' : '✗'} ${w}`) }
const { parseBmcSet } = await import(join(GH, 'PharLap2/src/bmc.js'))
const set = parseBmcSet(new Uint8Array(bmc))
ok(set != null && set.members.length === MEMBERS.length && MEMBERS.every(([name, file, mime, src]) => {
  const m = set.members.find((x) => x.name === name)
  return m && m.file === file && m.mimeType === mime && Buffer.from(m.bytes).equals(readFileSync(src))
}), `Phar Lap 2 reads all ${MEMBERS.length} members, each the same bytes as its source`)

// ---- the genesis egg's render, made by the page as it is now: drawn after the page was last built ----
ok(statSync(join(here, 'genesis-egg.webp')).mtimeMs > statSync(join(here, 'foenxyz-draw.html')).mtimeMs,
  'genesis-egg.webp was drawn after foenxyz-draw.html was last built (if not, draw it again from the page)')

// ---- the covenant, from the BMC alone ----
const member = (name) => Buffer.from(set.members.find((x) => x.name === name).bytes)
const { compileCovenant } = await import('data:text/javascript;base64,' + member('compiler').toString('base64'))
const egg = Buffer.from(JSON.parse(readFileSync(join(here, 'tokens.json'), 'utf8')).genesisEgg, 'hex')
const SLOTS = [['holder', 33, 'b'], ['born', 32, 'b'], ['feeOrPrice', 8, 'n'], ['laidOrHatched', 5, 'n'], ['phase', 1, 'n'],
  ['rewardOrAdvanced', 8, 'n'], ['stage', 1, 'n'], ['generation', 2, 'n'], ['owner', 33, 'b'], ['traits', 42, 'b']]
const num = (b) => { let n = 0; for (let i = b.length - 1; i >= 0; i--) n = n * 256 + (i === b.length - 1 ? b[i] & 0x7f : b[i]); return b[b.length - 1] & 0x80 ? -n : n }
const state = {}
let i = 0
for (const [name, w, kind] of SLOTS) { const v = egg.subarray(i + 1, i + 1 + w); state[name] = kind === 'n' ? num(v) : Array.from(v); i += 1 + w }
const script = Buffer.from(compileCovenant(member('covenant').toString('utf8'), { state }).script)
ok(script.equals(egg), `the BMC's compiler compiles its covenant, with the genesis egg's fields, to the genesis egg's whole script (${script.length} bytes)`)

// ---- its size ----
const gz = async (b) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()).length
const commit = (f) => execFileSync('git', ['-C', join(GH, 'jetmora'), 'log', '-1', '--format=%h', '--', f], { encoding: 'utf8' }).trim()
console.log(`\nfoenxyz.bmc: ${bmc.length} bytes stored, ${await gz(bmc)} gzipped as the mint gzips a file`)
for (const [, file, , src] of MEMBERS) console.log(`  ${file.padEnd(24)} ${String(readFileSync(src).length).padStart(7)} bytes`)
console.log(`  the compiler and its licence from jetmora ${commit('basic/basic-sv-1.5-beta.mjs')}, ${commit('basic/LICENSE')}`)
console.log(`\n${fail === 0 ? '✅' : '⚠'}  ${pass} passed · ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
