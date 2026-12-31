// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm (design doc §1): every egg and bird the farm's wallet holds, as the site has proved it (farm.php), each
// walked back to the first egg on the site by the wallet's own walk, every step proved once and kept. The page draws
// the site's one answer at once and asks the chain nothing; while the site is reading the chain, the page asks the site
// again now and then, for at most as long as a read takes.
// wallet-copy/ holds the wallet's files byte for byte; the lines taken here from the wallet's app are named where they
// are copied. checks/farm-check pins both to the wallet.
import { FOENXYZ_PHASE, parseFoenxyzScript } from './wallet-copy/src/foenxyz.js'
import { fromHex } from './wallet-copy/impl/js/bytes.mjs'

export const FARM_ADDRESS = '13ppt9MvDx6CqL68wFWE16fDUEcwJL6qEb'
// Its eggs and birds name their holder by public key; the farm's address is this key's hash.
export const FARM_KEY = '02b78c30a766545f64c645a319326f32558c63806e1d975d7cd86ff472c70e0615'

// The wallet's line for a walk (fxWalkLine), as plain text: the page sets it as text, so nothing is escaped.
export function walkLine(w) {
  const steps = (n) => `${n} step${n === 1 ? '' : 's'}`
  if (w == null) return '⏳ tracing it back to the first egg…'
  if (w.result === 'proved') return w.steps === 0 ? '✓ proved: it is the first egg' : `✓ proved back to the first egg, ${steps(w.steps)}`
  if (w.result === 'waiting') return `⏳ waiting for a block, ${steps(w.steps)} back to the first egg`
  if (w.result === 'not proved') return `✗ not proved: ${w.reason}`
  return `⏳ not traced yet: ${w.reason ?? 'the network did not answer'}`
}

const farmPhp = () => new URL('farm.php', import.meta.url).href
const AGAIN_MS = 15000 // while the site reads the chain, how long before the page asks it again
const AGAIN_TIMES = 16 // and how many times at most: four minutes, as long as a read may take

/** The site's farm as the page draws it: each egg and bird, its state read from its own script, its walk, its life and its
 * own 42 traits: a bird's in its script, an egg's worked out by the site from its block, null until that is mined. */
export function rowsOf(farm) {
  return (Array.isArray(farm) ? farm : []).flatMap((t) => {
    const [txId, at] = String(t?.outpoint ?? '').split(':')
    const state = typeof t?.script === 'string' && /^[0-9a-f]+$/.test(t.script) ? parseFoenxyzScript(fromHex(t.script)) : null
    if (!/^[0-9a-f]{64}$/.test(txId) || !/^\d+$/.test(at ?? '') || state == null) return []
    const own = state.phase !== FOENXYZ_PHASE.EGG ? state.traits : /^[0-9a-f]{84}$/.test(t.dna ?? '') ? fromHex(t.dna) : null
    return [{ txId, outputIndex: Number(at), lockHex: t.script, satoshis: t.satoshis, ...(t.height ? { height: t.height } : {}), state, walk: t.walk ?? null, life: t.life ?? null,
      own: own?.every((b) => b <= 126) ? own : null }]
  })
}

// The farm as its page shows it: the site's one answer, drawn at once, and again while the site reads the chain;
// changed(rows, answer) is given the answer too, for its sky.
export async function readFarm({ endpoint = farmPhp(), changed = () => {}, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let rows = []
  for (let i = 0; ; i++) {
    let j = null
    try { j = await (await fetch(endpoint)).json() } catch { }
    if (j != null) { rows = rowsOf(j.farm); changed(rows, j) }
    if (!j?.reading || i >= AGAIN_TIMES) return rows
    await wait(AGAIN_MS)
  }
}
