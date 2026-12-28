// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The chain's answers to the farm page, kept and given back. The page's provider (the wallet's) sends every request
// through one transport; `recording` passes each to the real one and keeps what came back, `replaying` answers from
// what was kept and lists every request it was never given an answer for.
import { verifyMerkleProof } from '../../../GitHub/foenxyz-wallet/src/tokenProtocol.js'
import { WalletProvider } from '../../../GitHub/foenxyz-wallet/src/walletProvider.js'

const keyOf = (url, init) => `${init?.method ?? 'GET'} ${url}${init?.body ? ` ${init.body}` : ''}`
const json = (a) => { if (a?.status !== 200) return null; try { return JSON.parse(a.text) } catch { return null } }

export function recording(real, kept) {
  return {
    sleep: (ms) => real.sleep(ms),
    async request(url, init, opts) {
      const r = await real.request(url, init, opts)
      const text = await r.text()
      kept[keyOf(url, init)] = { status: r.status, text }
      return new Response(text, { status: r.status })
    },
  }
}

// A Merkle proof answer is its transaction's proof once its path, from the transaction, reaches the merkle root of its
// block's header as kept (the wallet's provenFor): before its block the chain answers with none. WhatsOnChain's proof
// names its block; BananaBlocks' names the root, which must be its block's, and the transaction's facts the block.
function proven(key, a, keptOf) {
  const m = /^GET (https:\/\/\S+)\/tx\/([0-9a-f]{64})\/proof\/tsc$/.exec(key)
  const j = json(a)
  const p = Array.isArray(j) ? j[0] : j
  if (m == null || p == null || !Array.isArray(p.nodes) || !Number.isInteger(p.index) || p.index < 0 || typeof p.target !== 'string') return false
  const banana = m[1].startsWith('https://bananablocks.com/')
  const block = banana ? json(keptOf(`GET https://bananablocks.com/api/v1/tx/${m[2]}`))?.block_hash : p.target
  if (typeof block !== 'string' || !/^[0-9a-f]{64}$/.test(block)) return false
  const root = json(keptOf(`GET ${m[1]}/block/${block}/header`))?.merkleroot
  if (typeof root !== 'string' || (banana && p.target.toLowerCase() !== root.toLowerCase())) return false
  return verifyMerkleProof({ txId: m[2], merkleRoot: root.toLowerCase(), path: WalletProvider.prototype.tscPath(p.nodes, p.index) })
}

// An answer that cannot change once given: a transaction's bytes, a mined transaction's facts, its proof once that
// reaches its block's root, a block's header. A farm's history and coins can change, and so can what a transaction
// not yet in a block has. keptOf gives another answer kept, by its key: a proof is checked against its block's header.
export function lasting(key, a, keptOf) {
  if (a?.status !== 200 || !key.startsWith('GET ')) return false
  if (/\/tx\/[0-9a-f]{64}\/hex$/.test(key) || /\/block\/(height\/\d+|[0-9a-f]{64}\/header)$/.test(key)) return true
  if (/\/tx\/[0-9a-f]{64}\/proof\/tsc$/.test(key)) return proven(key, a, keptOf)
  if (/\/tx\/[0-9a-f]{64}$/.test(key)) { try { return typeof JSON.parse(a.text).block_hash === 'string' } catch { return false } }
  return false
}

// Answers from `before` what cannot have changed, asks `real` for the rest; `used` gets every answer given.
export function keeping(real, before, used) {
  let fetched = 0
  return {
    get fetched() { return fetched },
    sleep: (ms) => real.sleep(ms),
    async request(url, init, opts) {
      const key = keyOf(url, init)
      if (lasting(key, before[key], (k) => before[k])) { used[key] = before[key]; return new Response(before[key].text, { status: before[key].status }) }
      fetched++
      const r = await real.request(url, init, opts)
      const text = await r.text()
      used[key] = { status: r.status, text }
      return new Response(text, { status: r.status })
    },
  }
}

// A bulk unspent request answered as the chain answered each script in it, whatever else was asked with it; the copy
// for the site's side is farm_recorded() in recorded.php.
function composed(kept, key) {
  const m = /^POST (\S+\/scripts\/(?:unconfirmed\/)?unspent) (\{.*\})$/s.exec(key)
  let scripts = null
  try { scripts = m && JSON.parse(m[2]).scripts } catch { }
  if (!Array.isArray(scripts)) return null
  const entries = []
  for (const s of scripts) {
    let found = null
    for (const [k, a] of Object.entries(kept)) {
      const n = /^POST (\S+) (\{.*\})$/s.exec(k)
      if (n == null || n[1] !== m[1] || a.status !== 200) continue
      let body = null, list = null
      try { body = JSON.parse(n[2]).scripts; list = JSON.parse(a.text) } catch { continue }
      const i = Array.isArray(body) ? body.indexOf(s) : -1
      if (i >= 0 && Array.isArray(list) && list[i] != null) { found = list[i]; break }
    }
    if (found == null) return null
    entries.push(found)
  }
  return { status: 200, text: JSON.stringify(entries) }
}

export function replaying(kept, missing = []) {
  let asked = 0
  return {
    missing,
    get asked() { return asked },
    sleep: async () => { },
    async request(url, init) {
      asked++
      const a = kept[keyOf(url, init)] ?? composed(kept, keyOf(url, init))
      if (a == null) { missing.push(keyOf(url, init)); throw new Error(`never answered: ${keyOf(url, init)}`) }
      return new Response(a.text, { status: a.status })
    },
  }
}
