// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// Reads the farm from the chain with the wallet's own code (wallet-read.mjs: the wallet's provider, its one queue,
// BananaBlocks first), keeps every answer in farm-answers.json beside this file, and prints what the page would show.
// An answer already kept that cannot have changed is not asked again.
//   node record.mjs
import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readThrough, WalletProvider, FARM_ADDRESS, FARM_KEY, WALLET } from './wallet-read.mjs'
import { walkLine } from '../../site/game/farm.js'
import { keeping } from './answers.mjs'
const { ChainHttp } = await import(pathToFileURL(join(WALLET, 'impl/js/chain.mjs')).href)

const file = join(dirname(fileURLToPath(import.meta.url)), 'farm-answers.json')
const before = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).answers : {}
const used = {}
const transport = keeping(new ChainHttp(), before, used)
const rows = await readThrough(transport, { provider: new WalletProvider(FARM_ADDRESS) })
const shown = rows.map((r) => ({
  outpoint: `${r.txId}:${r.outputIndex}`,
  what: r.state.phase === 1 ? `egg, generation ${r.state.generation}` : `bird, generation ${r.state.generation}, stage ${r.state.stage}`,
  walk: { result: r.walk.result, steps: r.walk.steps, ...(r.walk.reason ? { reason: r.walk.reason } : {}) },
  line: walkLine(r.walk),
}))
writeFileSync(file, JSON.stringify({ about: "the farm read from the chain: every answer the farm page was given",
  at: new Date().toISOString(), farm: { address: FARM_ADDRESS, key: FARM_KEY }, shown, answers: used }, null, 1) + '\n')
for (const s of shown) console.log(`${s.outpoint.slice(0, 12)}…  ${s.what.padEnd(30)} ${s.line}`)
console.log(`${Object.keys(used).length} answers, ${transport.fetched} of them asked of the chain, the rest kept → ${file}`)
