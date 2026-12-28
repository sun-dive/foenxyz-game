// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm read with the wallet's own code (the foenxyz wallet's files, as they are in its repo): what the farm's key
// holds, by the wallet's scanIncomingFoenxyz less its seller notes and its cache, and each egg and bird walked back to
// the first egg by the wallet's walk, with the wallet's walk deps. What the site's PHP read is held to
// (site-check.mjs, walk-pin.mjs), and what record.mjs reads the chain with. farm-check.mjs pins it to the wallet.
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const WALLET = fileURLToPath(new URL('../../../GitHub/foenxyz-wallet', import.meta.url))
const lib = (f) => import(pathToFileURL(join(WALLET, f)).href)
const { WalletProvider, useTransport } = await lib('src/walletProvider.js')
const { walkFoenxyz } = await lib('src/foenxyzWalk.js')
const { parseFoenxyzScript } = await lib('src/foenxyz.js')
const { wireToTxid } = await lib('impl/js/signer.mjs')
const { toHex, fromHex, reversed } = await lib('impl/js/bytes.mjs')
const { sha256 } = await lib('vendor/noble-hashes/sha2.js')
export { WalletProvider, useTransport }

export const FARM_ADDRESS = '13ppt9MvDx6CqL68wFWE16fDUEcwJL6qEb'
export const FARM_KEY = '02b78c30a766545f64c645a319326f32558c63806e1d975d7cd86ff472c70e0615'

const OUTPUT_SATS = 1 // the wallet's PHARLAP_OUTPUT_SATS: what a token output holds when the service leaves it out
const scriptHashOf = (lockBytes) => toHex(reversed(sha256(Uint8Array.from(lockBytes))))

// The wallet's scanIncomingFoenxyz, less its seller notes and its cache: every transaction in the address's history
// is read, each output whose holder is the key is kept, and of those scripts, the outputs still unspent are returned.
export async function heldBy(provider, keyHex) {
  const mine = keyHex.toLowerCase()
  const cand = new Map()
  try { for (const e of await provider.getFullAddressHistory()) cand.set(e.txId, e.blockHeight || 0) } catch { }
  try { for (const u of await provider.getUtxos()) if (!cand.has(u.txId)) cand.set(u.txId, u.height || 0) } catch { }
  const scripts = new Set()
  const spentByRead = new Set()
  for (const [txId] of cand) {
    let tx
    try { tx = await provider.getSourceTransaction(txId) } catch { continue }
    for (const i of tx.inputs) spentByRead.add(`${wireToTxid(i.txid)}:${i.vout}`)
    for (const o of tx.outputs) {
      const s = parseFoenxyzScript(o.script)
      if (s != null && toHex(s.holder) === mine) scripts.add(toHex(o.script))
    }
  }

  const found = []
  const seen = new Set()
  const hashOf = new Map([...scripts].map((lockHex) => [lockHex, scriptHashOf(fromHex(lockHex))]))
  let bulk = null
  if (typeof provider.getUnspentByScriptHashes === 'function') {
    try { bulk = await provider.getUnspentByScriptHashes([...hashOf.values()]) } catch { bulk = null }
  }
  for (const [lockHex, hash] of hashOf) {
    let unspent
    if (bulk != null) { const u = bulk.get(hash); if (u == null) continue; unspent = u }
    else { try { unspent = await provider.getUnspentByScriptHash(hash) } catch { continue } }
    for (const u of unspent) {
      const key = `${u.txId}:${u.outputIndex}`
      if (seen.has(key) || spentByRead.has(key)) continue
      seen.add(key)
      found.push({ txId: u.txId, outputIndex: u.outputIndex, lockHex, satoshis: u.satoshis ?? OUTPUT_SATS,
        ...(u.height ? { height: u.height } : {}) })
    }
  }
  return found
}

// The wallet's fxOnce: an answer, once found, is not asked for again.
function once(find) {
  const found = new Map()
  return async (key) => {
    if (found.has(key)) return found.get(key)
    const v = await find(key)
    if (v != null) found.set(key, v)
    return v
  }
}

// The wallet's fxWalkDeps: what the walk asks the chain.
export const walkDeps = (provider) => ({
  getTx: (id) => provider.getSourceTransaction(id),
  getProof: once((id) => provider.getMerkleProof(id)),
  getBlockOf: once((id) => provider.getTxConfirmation(id)),
  getHeaderBytes: (hash) => provider.getBlockHeaderBytes(hash),
})

// One read of the farm through `transport`: its eggs and birds, each with its state and its walk; `known` the steps
// already proved, each kept as it is proved. A walk that throws is "unread", its reason the error.
export async function readThrough(transport, { provider = new WalletProvider(FARM_ADDRESS), known = null } = {}) {
  useTransport(transport)
  const deps = walkDeps(provider)
  const rows = (await heldBy(provider, FARM_KEY)).map((t) => ({ ...t, state: parseFoenxyzScript(fromHex(t.lockHex)), walk: null }))
  for (const r of rows) {
    r.walk = await walkFoenxyz(`${r.txId}:${r.outputIndex}`, deps, { script: r.lockHex, known })
      .catch((e) => ({ result: 'unread', reason: e.message }))
    for (const [o, n] of r.walk.proved ?? []) known?.set(o, n)
  }
  return rows
}
