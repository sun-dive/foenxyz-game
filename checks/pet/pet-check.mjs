// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The 3D view of a player's own egg or bird (site/game/pet), driven in headless Chromium. First, offline, what it fetches
// and the names it gives the traits; then four parts, all at once:
//   traits  a hatch as the chain recorded it: the egg's DNA scan shows the 42 traits of the bird it became, each arrow the
//           step from its parent; that bird, opened by its own script, shows the same, and its scan winds them round it
//   links   what opens it: the wallet's 3D view button; an egg not yet mined; one scanned on the farm; links that are no
//           foenxyz, or no such DNA. And the way on to the AR page: from a bird the wallet holds, and from no other
//   framing birds at the ends of every trait, at three ages, whole in what the words leave free of a phone held upright, a
//           phone sideways and a desktop, their strands too once scanned; and each trait's row goes to the part it shows on.
//           Its buttons on one line, on phones of every size
//   sound   the DNA scan's sound: none before it, the same at every scan, another copy's another, never past full scale
// usage: node pet-check.mjs [part ...]      all four, or those named. Needs chromium.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = resolve(HERE, '../../site/game'), PET = join(GAME, 'pet'), RENDER = resolve(HERE, '../../render')
const WALLET = resolve(HERE, '../../../GitHub/foenxyz-wallet')
const { hatchTraits } = await import(join(WALLET, 'src/foenxyzBuilder.js')), { parseFoenxyzScript, FOENXYZ_PHASE, FOENXYZ_FIELDS_BYTES } = await import(join(WALLET, 'src/foenxyz.js'))
const tmp = mkdtempSync(join(tmpdir(), 'pet-check-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const hex = (b) => Buffer.from(b).toString('hex'), bytes = (h) => Uint8Array.from(Buffer.from(h, 'hex'))
let failed = 0, passed = 0
const lines = (title) => {
  const out = []
  return { ok: (c, what, note = '') => { c ? passed++ : failed++; out.push(`  ${c ? '✓' : '✗'} ${what}${note !== '' ? `: ${note}` : ''}`) }, print: () => console.log([title, ...out].join('\n')) }
}

// ---- the page's own files ----
const script = readFileSync(join(PET, 'pet.js'), 'utf8')
{
  const { ok, print } = lines('the page')
  const page = readFileSync(join(PET, 'index.html'), 'utf8'), DRAW = ['three.js', 'shapes.js', 'lowpoly.js', 'looks.js', 'scene.js']
  const runs = [...page.matchAll(/<script\b[^>]*>/g)].map((m) => /^<script defer src="([^"]+)">$/.exec(m[0])?.[1] ?? m[0])
  ok(runs.map((s) => s.replace(/\?v=\d+$/, '')).join() === [...DRAW.map((f) => `../draw-copy/${f}`), 'sound.js', 'pet.js'].join(), "it runs the genesis's drawing code, in order, then its own two scripts", runs.slice(-2).join(', '))
  const ours = readFileSync(join(GAME, 'draw-copy/scene.js')), theirs = readFileSync(join(RENDER, 'genesis/scene.js'))
  ok(ours.equals(theirs) && readFileSync(join(RENDER, 'genesis/foenxyz-draw.html'), 'utf8').includes(theirs.toString().trimEnd()), 'its night and its placing of a token are those the minted drawing page carries')
  for (const f of ['pet.js', 'sound.js']) ok(!/localStorage|sessionStorage|indexedDB|caches\.|document\.cookie|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|\bimport\b/.test(readFileSync(join(PET, f), 'utf8')), `${f} keeps nothing in the browser and asks for nothing`)
  print()
}

// ---- the site, its script with a line more, which hands the check what it holds; and one whose moves take no time ----
const HANDS = `;window.__t = { framed, pointsOf, piecesOf, free, camera, LIST, get shown () { return shown }, get busy () { return !!(glide || growing || scan) } }\n})()`
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml' }, asked = new Set()
const server = createServer((req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html'
  const quick = p.startsWith('/quick/')
  if (quick) p = p.slice(6)
  asked.add(p)
  try {
    let body = readFileSync(join(GAME, p))
    if (p === '/pet/pet.js') {
      body = body.toString().replace(/\}\)\(\)\s*$/, HANDS)
      if (quick) body = body.replace(/goHome\(\d+\)/g, 'goHome(1)').replace('GROW_MS = 1100', 'GROW_MS = 1').replace('SCAN_MS = 2400', 'SCAN_MS = 1')
    }
    res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }); res.end(body)
  } catch { res.writeHead(404); res.end() }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const SITE = `http://127.0.0.1:${server.address().port}`

// ---- the eggs and birds: a hatch the farm's checks recorded, from its transactions; others made from its scripts ----
const FIELDS = 2 * FOENXYZ_FIELDS_BYTES, AT = FIELDS - 84, STAGE = 2 * (34 + 33 + 9 + 6 + 1) + 2 + 18 + 2
const double = (b) => createHash('sha256').update(createHash('sha256').update(b).digest()).digest()
function readTx (text) {
  const b = Buffer.from(text, 'hex'), ins = [], outs = []
  let i = 4
  const count = () => { const c = b[i++]; if (c < 253) return c; if (c === 253) { i += 2; return b.readUInt16LE(i - 2) } i += 4; return b.readUInt32LE(i - 4) }, take = (n) => b.subarray(i, i += n)
  for (let n = count(); n > 0; n--) { const from = Buffer.from(take(32)).reverse().toString('hex'), at = b.readUInt32LE(i); i += 4; ins.push({ from, at, script: take(count()) }); i += 4 }
  for (let n = count(); n > 0; n--) { i += 8; outs.push(take(count())) }
  return { id: Buffer.from(double(b)).reverse().toString('hex'), ins, outs }
}
const txs = new Map()
for (const [asked, a] of Object.entries(JSON.parse(readFileSync(resolve(HERE, '../farm-check/farm-answers.json'), 'utf8')).answers)) if (asked.endsWith('/hex')) { const t = readTx(a.text.trim()); txs.set(t.id, t) }
const tokenAt = (s) => { try { return parseFoenxyzScript(Uint8Array.from(s)) } catch { return null } }
function aHatch () {
  for (const t of txs.values()) {
    const [coin] = t.ins, egg = txs.get(coin.from)?.outs[coin.at], bird = t.outs.find((o) => tokenAt(o)?.phase === FOENXYZ_PHASE.PHOENIX)
    if (!egg || !bird || tokenAt(egg)?.phase !== FOENXYZ_PHASE.EGG) continue
    // its egg's block, by the 80-byte header the hatch carries
    for (let k = 0; k < coin.script.length - 81; k++) if (coin.script[k] === 0x4c && coin.script[k + 1] === 80) { const header = coin.script.subarray(k + 2, k + 82); if (double(header).readUInt32LE(28) === 0) return { egg, bird, header } }
  }
  return null
}
const hatch = aHatch()
if (hatch == null) { console.log('✗ no hatch found in farm-answers.json'); process.exit(1) }
const egg = hex(hatch.egg).slice(0, FIELDS), bird = hex(hatch.bird).slice(0, FIELDS), dna = hex(hatchTraits(bytes(egg.slice(AT)), Uint8Array.from(hatch.header)))
const two = (n) => n.toString(16).padStart(2, '0'), every = (v) => two(v).repeat(42), bred = (traits, stage) => bird.slice(0, STAGE) + two(stage) + bird.slice(STAGE + 2, AT) + traits

// ---- a browser of its own for each part ----
async function browser (name, [width, height, phone = true] = [412, 839], before = '') {
  const profile = join(tmp, name)
  const chrome = spawn('/usr/bin/chromium', ['--headless', '--no-sandbox', '--hide-scrollbars', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--mute-audio',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' })
  let devtools = null
  for (let i = 0; i < 150 && devtools == null; i++) { await sleep(80); const f = join(profile, 'DevToolsActivePort'); if (existsSync(f)) devtools = readFileSync(f, 'utf8').split('\n')[0] }
  const tab = await (await fetch(`http://127.0.0.1:${devtools}/json/new?about:blank`, { method: 'PUT' })).json(), ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((r) => { ws.onopen = r })
  let id = 0; const pending = new Map(), errors = []
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data)
    if (d.id) { pending.get(d.id)?.(d.result ?? {}); pending.delete(d.id) }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text)
    if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) errors.push(d.params.args.map((a) => a.value ?? a.description).join(' '))
  }
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
  const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) errors.push(`${expression.slice(0, 80)}: ${r.exceptionDetails.exception?.description ?? ''}`); return r.result?.value }
  const until = async (expression, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(30)) if (await ev(`!!(${expression})`)) return true; return false }
  for (const m of ['Runtime.enable', 'Page.enable']) await send(m)
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: phone })
  if (before) await send('Page.addScriptToEvaluateOnNewDocument', { source: before })
  return {
    ev, until, errors, size: (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true }),
    open: async (link, way = '') => {
      await send('Page.navigate', { url: 'about:blank' }); await until("location.href === 'about:blank'")
      await send('Page.navigate', { url: `${SITE}${way}/pet/#${link}` }); await until("window.__t && document.readyState === 'complete'")
    },
    // a button by the words on it
    press: (words) => ev(`[...document.querySelectorAll('button')].find((b) => b.offsetParent && b.textContent.includes(${JSON.stringify(words)})).click()`),
    still: () => until('!__t.busy'),
    // each trait's row: its byte, its steps from the first bird's, its arrow, its name
    rows: () => ev(`[...document.querySelectorAll('.trait')].map((r) => [+r.dataset.k, Number(r.querySelector('.steps').textContent.replace('−', '-').replace(/[^-\\d]/g, '')), /▲/.test(r.textContent) ? 1 : /▼/.test(r.textContent) ? -1 : 0, r.firstChild.textContent])`),
    says: () => ev(`({ what: document.getElementById('what').textContent, ways: [...document.querySelectorAll('#ways > *')].map((b) => b.textContent + (b.disabled ? ' (off)' : '')).join(' · '),
      ar: document.getElementById('ar')?.getAttribute('href') ?? null,
      told: document.getElementById('told').textContent, rows: document.querySelectorAll('.trait').length, which: document.getElementById('others').hidden ? '' : document.getElementById('which').textContent })`),
    close: async () => { ws.close(); const gone = new Promise((r) => chrome.once('exit', r)); chrome.kill(); await gone },
  }
}

const PARTS = {
  async traits () {
    const { ok, print } = lines('traits'), b = await browser('traits')
    await b.open(`script=${egg}&dna=${dna}&script=${bird}`, '/quick')
    const real = Array.from(hatch.bird.subarray(FOENXYZ_FIELDS_BYTES - 42, FOENXYZ_FIELDS_BYTES), (v) => v - 63), parent = Array.from(hatch.egg.subarray(FOENXYZ_FIELDS_BYTES - 42, FOENXYZ_FIELDS_BYTES), (v) => v - 63)
    const inOrder = (rows) => rows.reduce((o, [k, steps]) => { o[k] = steps; return o }, []).join()
    const first = await b.says()
    ok(first.rows === 0 && first.ways === '🧬 DNA scan' && /already fixed, by the block/.test(first.told), 'an egg, before its scan: no trait shown, and the scan offered', first.ways)
    await b.press('DNA scan'); await b.until("document.querySelectorAll('.trait').length === 42")
    const scanned = await b.rows()
    ok(inOrder(scanned) === real.join(), "its scan shows the traits of the bird it became, all 42, as the chain recorded them", `${scanned.filter((r) => r[1]).length} away from the first bird's`)
    ok(scanned.every(([k, , arrow]) => arrow === real[k] - parent[k]) && scanned.some((r) => r[2] !== 0), 'each arrow is the step it took from its parent', `${scanned.filter((r) => r[2] > 0).length} up, ${scanned.filter((r) => r[2] < 0).length} down`)
    ok(scanned.every((r, i) => i === 0 || Math.abs(scanned[i - 1][1]) >= Math.abs(r[1])), 'the furthest from the first bird come first')
    ok((await b.says()).ways === 'Egg · Chick · Grown', 'then the egg, the chick and the grown bird it hatches into')
    await b.press('Grown'); await b.still()
    ok(await b.ev('__t.shown.stage') === 21, 'grown: at its last stage')
    await b.press('›'); await b.still()
    const hatched = await b.rows()
    ok(inOrder(hatched) === real.join() && hatched.every((r) => r[2] === 0), 'the bird itself, by its own script: the same 42, and no arrows', (await b.says()).which)
    // a bird's scan: its strands wound round it as it is, from its feet to its top, away while it is grown or one part of it
    // is looked at
    const strands = () => b.ev(`(() => { const { shown, pointsOf } = __t, g = shown.strands; if (!g?.visible) return null
      const at = g.userData.beads.map((m) => m.getWorldPosition(new THREE.Vector3()).y), top = Math.max(...pointsOf([shown.bird]).map((p) => p.y)), foot = g.position.y
      return { colours: g.userData.beads.map((m) => m.material.color.getHexString()), from: (Math.min(...at) - foot) / (top - foot), to: (Math.max(...at) - foot) / (top - foot) } })()`)
    ok((await b.says()).ways === 'Now · Grown · 🧬 DNA scan' && await strands() == null, "a bird's traits listed at once, and its scan offered beside its ages")
    await b.press('DNA scan'); await b.still()
    const wound = await strands(), after = await b.says()
    ok(wound?.colours.join() === real.map((v) => v > 0 ? 'ffc46b' : v < 0 ? '7f98ff' : '66708c').join(), "scanned: a bead for each trait round it, gold for one up from the first bird's, blue for one down")
    ok(wound?.from > 0.05 && wound.from < 0.2 && Math.abs(wound.to - 1) < 0.02, 'from its feet to its top', `${wound?.from.toFixed(2)} to ${wound?.to.toFixed(2)} of its height`)
    ok(after.ways === 'Now · Grown' && after.rows === 42, 'its 42 traits still listed, its scan done', after.ways)
    await b.press('Grown'); await b.still(); const grown = await strands()
    await b.press('Now'); await b.still(); const back = await strands()
    await b.ev("document.querySelector('button.trait').click()"); await b.still(); await b.ev('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))'); const close = await strands()
    ok(grown == null && back != null && close == null, 'the strands are the bird\'s as it is: away while it is grown, or one part of it is looked at')
    // each name beside its own byte in the genesis's list (render/genesis/foenxyz-traits.txt)
    const names = []
    for (const l of readFileSync(join(RENDER, 'genesis/foenxyz-traits.txt'), 'utf8').split('\n')) {
      const one = /^\s*(\d+)\s+(\S.*?)(?:\s{2,}|$)/.exec(l), three = /^(\d+)-\d+\s+(\w[\w ]*): depth, hue, pattern/.exec(l.trim())
      if (three) ['depth', 'hue', 'pattern'].forEach((what, j) => { names[+three[1] + j] = `${three[2]}: ${what}` }); else if (one) names[+one[1]] = one[2]
    }
    const plain = (t) => t.toLowerCase().replace('colour depth', 'depth').replace(/: \d+$/, ''), off = hatched.filter(([k, , , name]) => plain(name) !== names[k])
    ok(names.length === 42 && off.length === 0, "each by its name in the genesis's list", off.map(([k, , , n]) => `${k} ${n} / ${names[k]}`).join(', '))
    ok(b.errors.length === 0, 'no error', b.errors.join(' | '))
    await b.close(); print()
  },

  async links () {
    const { ok, print } = lines('links'), b = await browser('links')
    // the wallet's 3D view button: its own code, given three tokens, one of them an egg whose block it has read, one an egg not yet mined
    const app = readFileSync(join(WALLET, 'src/app.js'), 'utf8'), from = app.indexOf('const FX_PET = '), code = app.slice(from, app.indexOf('\n}\n', app.indexOf('function fxPetUrl(', from)) + 2)
    const held = [[hex(hatch.bird), 'a'], [hex(hatch.egg), 'b'], [hex(hatch.egg), 'c']].map(([lockHex, id]) => ({ txId: id.repeat(64), outputIndex: 0, lockHex }))
    const linkFrom = (holds) => new Function('FOENXYZ_PHASE', 'FOENXYZ_FIELDS_BYTES', 'fxState', 'fxDna', 'fxBirthTxId', 'fxOutpoint', 'fxGroups', 'fxBirds', `${code}\nreturn fxPetUrl`)(FOENXYZ_PHASE, FOENXYZ_FIELDS_BYTES,
      (t) => tokenAt(bytes(t.lockHex)), new Map([[held[1].txId, dna]]), (t) => t.txId, (t) => `${t.txId}:${t.outputIndex}`, (birds) => new Map(birds.map((t) => [t.txId, [t]])), holds)
    const link = linkFrom(held)
    const opens = async (t) => { const u = new URL(link(t)); await b.open(u.hash.slice(1), '/quick'); return { at: u.origin + u.pathname, ...await b.says() } }
    const e = await opens(held[1])
    ok(e.at === 'https://foen.xyz/pet/' && e.what === 'Egg · generation 1'.replace(' · ', '') && e.which === '2 of 2' && e.ways === '🧬 DNA scan', "the wallet's 3D view of an egg: that egg, its scan ready, and the player's others beside it", `${e.what}, ${e.which}`)
    const p = await opens(held[0]); ok(/^Phoenix/.test(p.what) && p.which === '1 of 2' && p.rows === 42 && p.ways === 'Now · Grown · 🧬 DNA scan · 📷 AR', 'of a bird: that bird, its 42 traits at once, its scan ready, and the way to the AR page', `${p.what}, ${p.which}, ${p.ways}`)
    // the way to the AR page takes the bird as it is, whatever the page shows of it, and goes where the bird does
    const ways = async (press) => { await b.press(press); await b.still(); const { ways, ar } = await b.says(); return { ways, ar } }, HERE_AR = `../ar/#script=${bird}`
    const [aged, wound, on, home] = [await ways('Grown'), await ways('DNA scan'), await ways('›'), await ways('‹')]
    ok([p, aged, wound, home].every((s) => s.ar === HERE_AR) && home.ways === 'Now · Grown · 📷 AR', 'it takes that bird at its own stage: shown grown, scanned, or come back to', home.ways)
    ok(on.ar === null && e.ar === null && !/AR/.test(on.ways), "none from the player's egg beside it", on.ways)
    // one seen in the wallet by its buy link: the wallet's button again, for a bird it does not hold
    const [other, seller] = [linkFrom([])(held[0]), linkFrom([held[1]])(held[0])]
    await b.open(new URL(other).hash.slice(1), '/quick'); const seen = await b.says()
    ok(other === seller && seen.rows === 42 && seen.ar === null && seen.ways === 'Now · Grown · 🧬 DNA scan', 'none from a bird the wallet does not hold, opened from its buy link', seen.ways)
    await b.open(`script=${bred(bird.slice(AT), 21)}&at=0`, '/quick'); const old = await b.says()
    ok(old.ways === '🧬 DNA scan · 📷 AR' && old.ar === `../ar/#script=${bred(bird.slice(AT), 21)}`, 'a fully grown one, with no other age to show, has it too', old.ways)
    await b.ev(`location.hash = 'script=${bird}'`); await b.until("document.querySelectorAll('#ways > *').length === 3"); const next = await b.says()
    ok(next.ways === 'Now · Grown · 🧬 DNA scan' && next.ar === null, 'and one opened over it that the wallet does not hold has none', next.ways)
    const soon = await opens(held[2]); ok(/^Egg/.test(soon.what) && soon.which === '3 of 3' && soon.ways === '🧬 DNA scan (off)' && /fixed once its block is mined/.test(soon.told), 'of an egg not yet mined: the scan off, and why', soon.told)
    // the farm's link, to one scanned there
    const there = async (hash) => { await b.open(hash, '/quick'); return { ...await b.says(), strands: await b.ev('!!__t.shown.strands') } }
    const [eggThere, birdThere, early] = [await there(`script=${egg}&dna=${dna}&scanned=1`), await there(`script=${bird}&scanned=1`), await there(`script=${egg}&scanned=1`)]
    ok(eggThere.rows === 42 && eggThere.strands && eggThere.ways === 'Egg · Chick · Grown' && birdThere.rows === 42 && birdThere.strands && birdThere.ways === 'Now · Grown', "one scanned on the farm: its 42 traits and its strands at once, no scan asked for again, and no way to the AR page")
    ok(early.rows === 0 && !early.strands && early.ways === '🧬 DNA scan (off)', 'said to be scanned, its traits not known: not taken')
    const none = async (what, hash) => { await b.open(hash, '/quick'); const s = await b.says(); ok(s.what === '' && s.rows === 0 && /from your own wallet/.test(s.told), `${what}: no egg or bird, and the way to the wallet`) }
    await none('no link', ''); await none('a link that is no foenxyz', 'script=zz&dna=12'); await none('a trait past its end', `script=${bred(two(127) + every(63).slice(2), 3)}`)
    await b.open(`script=${egg}&dna=${two(bytes(egg.slice(AT))[0] + 2)}${egg.slice(AT + 2)}`, '/quick')
    ok((await b.says()).ways === '🧬 DNA scan (off)', "DNA more than a step from its parent's is no egg's: not taken")
    await b.open(`script=${hex(hatch.egg)}&dna=${dna}`, '/quick'); ok((await b.says()).ways === '🧬 DNA scan', 'a whole script does as well as its fields')
    ok(b.errors.length === 0, 'no error', b.errors.join(' | '))
    await b.close(); print()
  },

  async framing () {
    const { ok, print } = lines('framing'), mixed = Array.from({ length: 42 }, (_, i) => two(i % 2 ? 126 : 0)).join('')
    // how much of the token falls outside what the words leave free, in px (0: all of it inside)
    const OUT = `(() => { const { shown, pointsOf, camera, free } = __t; camera.updateMatrixWorld(); let out = 0
      for (const p of pointsOf([shown.bird ?? shown.egg])) { p.project(camera); const x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight; out = Math.max(out, free.x - x, x - free.x - free.w, free.y - y, y - free.y - free.h) } return Math.round(out) })()`
    // the same of its beads, all the way round
    const BEADS = `(() => { const { shown, camera, free } = __t, g = shown.strands, v = new THREE.Vector3(); if (!g) return null; camera.updateMatrixWorld(); let out = 0
      for (let k = 0; k < 24; k++) { g.rotation.y = k / 24 * 2 * Math.PI; g.updateWorldMatrix(true, true)
        for (const m of g.userData.beads) { v.setFromMatrixPosition(m.matrixWorld).project(camera); const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; out = Math.max(out, free.x - x, x - free.x - free.w, free.y - y, y - free.y - free.h) } } return Math.round(out) })()`
    // every row tapped: how far the part it goes to stands from the middle
    const TAP = `(async () => { const frame = () => new Promise((r) => requestAnimationFrame(r)), off = []
      for (const row of document.querySelectorAll('button.trait')) { row.click(); while (__t.busy) await frame(); await frame(); const { camera, free, piecesOf, shown, LIST } = __t, part = LIST[+row.dataset.k][3]; camera.updateMatrixWorld()
        const at = piecesOf(shown.bird, part).map((p) => p.project(camera)), mid = (l) => (Math.min(...l) + Math.max(...l)) / 2
        const d = Math.hypot(mid(at.map((p) => (p.x + 1) / 2 * innerWidth)) - free.x - free.w / 2, mid(at.map((p) => (1 - p.y) / 2 * innerHeight)) - free.y - free.h / 2); if (d > 10) off.push(part + ' ' + Math.round(d) + 'px') }
      return [document.querySelectorAll('button.trait').length, off] })()`
    await Promise.all([['a phone held upright', 412, 839], ['a phone sideways', 839, 412], ['a desktop', 1366, 768, false]].map(async ([name, ...screen]) => {
      const b = await browser(name.replaceAll(' ', '-'), screen), out = []
      for (const [what, traits] of [['every trait at 0', every(0)], ['at 126', every(126)], ['at 0 and 126 by turns', mixed]]) for (const stage of [0, 10, 21]) {
        await b.open(`script=${bred(traits, stage)}`, '/quick'); await b.still()
        const px = await b.ev(OUT); if (!(px <= 0)) out.push(`${what}, stage ${stage}: ${px} px out`)
      }
      ok(out.length === 0, `${name}: nine birds whole in the free part`, out.join('; '))
      const cut = []
      for (const [what, hash] of [['an egg', `script=${egg}&dna=${dna}`], ...[0, 126].flatMap((v) => [0, 10, 21].map((stage) => [`every trait at ${v}, stage ${stage}`, `script=${bred(every(v), stage)}`]))]) {
        await b.open(`${hash}&scanned=1`, '/quick'); await b.still()
        const px = await b.ev(BEADS); if (!(px <= 0) || !(await b.ev(OUT) <= 0)) cut.push(`${what}: ${px} px out`)
      }
      ok(cut.length === 0, `${name}: an egg and six birds, scanned: whole, and their beads too, whichever way they have turned`, cut.join('; '))
      await b.open(`script=${bred(every(126), 21)}`, '/quick'); await b.still()
      const [n, off] = await b.ev(TAP) ?? [0, ['no answer']]
      ok(n === 40 && off.length === 0, `${name}: each of the 40 rows drawn goes to its part, in the middle`, off.join('; '))
      ok(b.errors.length === 0, `${name}: no error`, b.errors.join(' | '))
      await b.close()
    }))
    // the buttons of a bird the wallet holds, before its scan, during it and after it: how many lines they take, the least
    // room between two and beside a word in its button, how far the last, 📷 AR in gold, ends from the row's own end, and
    // how far off level their words are
    const ROW = `(() => { const row = document.getElementById('ways'), box = (e) => e.getBoundingClientRect(), all = [...row.children], word = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect() }
      return { n: all.length, lines: new Set(all.map((e) => Math.round(box(e).top))).size, tall: Math.min(...all.map((e) => box(e).height)), between: Math.min(...all.slice(1).map((e, i) => box(e).left - box(all[i]).right)),
        beside: Math.min(...all.flatMap((e) => [word(e).left - box(e).left, box(e).right - word(e).right])), end: Math.abs(box(row).right - box(all.at(-1)).right), last: all.at(-1).id + ' ' + getComputedStyle(all.at(-1)).backgroundColor, level: Math.max(...all.map((e) => word(e).bottom)) - Math.min(...all.map((e) => word(e).bottom)) } })()`
    const b = await browser('row'), SCREENS = [[344, 740], [360, 640], [390, 844], [412, 839], [440, 956], [667, 375], [839, 412], [1180, 746]], seen = SCREENS.map(() => [])
    const measure = async () => { for (const [i, screen] of SCREENS.entries()) { await b.size(...screen); await b.until(`innerWidth === ${screen[0]}`); seen[i].push(await b.ev(ROW)) } }
    await b.open(`script=${bird}&at=0`); await b.still(); await measure()
    await b.press('DNA scan'); await measure(); const running = (await b.says()).ways
    await b.until("!document.getElementById('scan')"); await measure()
    const bad = seen.map((at, i) => [SCREENS[i].join('×'), at]).filter(([, at]) => at.map((r) => r.n).join() !== '4,4,3' || at.some((r) => r.lines !== 1 || r.tall !== 42 || r.between < 7.9 || r.beside < 8.9 || r.end > 0.6 || r.level > 0.1 || r.last !== 'ar rgb(243, 199, 106)'))
    ok(/Scanning/.test(running) && bad.length === 0, "a bird's four buttons on one line, on phones from 344 wide, upright and sideways, and an iPad: before its scan, during it and after", bad.map(([s, at]) => `${s} ${JSON.stringify(at)}`).join('; ') || running)
    ok(b.errors.length === 0, 'the row: no error', b.errors.join(' | ')); await b.close()
    print()
  },

  async sound () {
    const { ok, print } = lines('sound')
    // the page's sound drawn into a buffer, its clock held: each run is the same scan at the same moments. Its breath of air
    // is chance's own, so it is stilled where two tunes are compared
    const HELD = `(() => { const RATE = 48000, ctx = new OfflineAudioContext(2, 5 * RATE, RATE), on = OfflineAudioContext.prototype.resume, stop = OfflineAudioContext.prototype.suspend
      let made = 0
      ctx.resume = () => Promise.resolve(); window.AudioContext = function () { made++; return ctx }
      window.__scan = async (still) => { const { play } = FOEN.scanSound, chance = Math.random
        if (still) FOEN.scanSound.play = (...a) => { Math.random = () => 0.5; play(...a); Math.random = chance }
        const before = made, there = stop.call(ctx, 0.5), whole = ctx.startRendering(); await there; document.getElementById('scan').click(); on.call(ctx)
        const b = await whole, l = b.getChannelData(0), r = b.getChannelData(1); let peak = 0, early = 0, end = 0, sum = 0, notes = ''
        for (let i = 0; i < l.length; i++) { const v = Math.max(Math.abs(l[i]), Math.abs(r[i])); peak = Math.max(peak, v); if (i < 0.5 * RATE) early = Math.max(early, v); if (i > 4.9 * RATE) end = Math.max(end, v) }
        for (let i = 0; i + 2400 <= l.length; i += 2400) { sum = 0; for (let k = i; k < i + 2400; k++) sum += l[k] * l[k] + r[k] * r[k]; notes += Math.round(1e4 * Math.sqrt(sum / 4800)) + ' ' }
        return { before, made, peak, early, end, notes } } })()`
    const other = Uint8Array.from(hatch.header); other[70] ^= 0x5a // the same egg's copy, in another block
    const copy = hex(hatchTraits(bytes(egg.slice(AT)), other)), b = await browser('sound', undefined, HELD), heard = []
    for (const [link, still] of [[`${egg}&dna=${dna}`, false], [`${egg}&dna=${dna}`, true], [`${egg}&dna=${dna}`, true], [`${egg}&dna=${copy}`, true], [bird, true]]) { await b.open(`script=${link}`); heard.push(await b.ev(`__scan(${still})`)) }
    const [one, tune, again, another, birds] = heard
    ok(one.before === 0 && one.early === 0 && one.made === 1, 'silent until the scan is pressed, its sound made only then')
    ok(one.peak > 0.05 && heard.every((h) => h.peak < 0.9), 'heard, and never past full scale', heard.map((h) => h.peak.toFixed(2)).join(', '))
    ok(tune.notes === again.notes && tune.notes !== another.notes, "an egg's tune is the same at every scan, and another copy's is its own")
    ok(birds.early === 0 && birds.notes === tune.notes, 'the bird it hatched into plays the same: its parent is the first bird, so both took the same steps')
    ok(one.end < 0.02, 'over within five seconds', one.end.toFixed(3))
    // each bead sounds as the ring reaches it: the page's own two sums, one the other's inverse
    const sums = /const ringAt = .*/.exec(script)?.[0].replace(/\/\/.*/, '') ?? '', { ringAt, reached } = new Function(`const ease = (t) => t * t * (3 - 2 * t); ${sums}; return { ringAt, reached }`)()
    ok(Array.from({ length: 101 }, (_, i) => i / 100).every((t) => Math.abs(reached(ringAt(t)) - t) < 1e-6), 'each note at the moment the ring reaches its bead')
    ok(b.errors.length === 0, 'no error', b.errors.join(' | '))
    await b.close(); print()
  },
}
const wanted = process.argv.slice(2).filter((a) => PARTS[a])
await Promise.all((wanted.length ? wanted : Object.keys(PARTS)).map((k) => PARTS[k]()))
const own = [...asked].filter((p) => !/^\/(pet\/(index\.html|pet\.js|sound\.js)|draw-copy\/(three|shapes|lowpoly|looks|scene)\.js|favicon\.svg)$/.test(p))
if (own.length) { failed++; console.log(`  ✗ it asked the site for more: ${own.join(', ')}`) } else { passed++; console.log('  ✓ every part: nothing asked for but its own files and the drawing code') }
server.close(); server.closeAllConnections(); rmSync(tmp, { recursive: true, force: true })
console.log(`${failed ? '❌' : '✅'}  ${passed} passed, ${failed} failed  [foen.xyz/pet, a player's own egg or bird in 3D]`)
process.exit(failed ? 1 : 0)
