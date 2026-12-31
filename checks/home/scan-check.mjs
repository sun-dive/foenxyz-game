// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm's DNA scan (site/game/scan.js, and home.js where it is offered) in headless Chromium. First, offline, its strands
// and its tune are the 3D view's (pet/), line for line. Then three parts, all at once, the page's clock held:
//   scan     an egg whose own traits the site gives, one whose block is not mined yet, and a bird the chain recorded: which are
//            offered a scan; a bead for each trait, in its step's colour, shown and sounded as the ring reaches it; what the
//            label says then, a bleep a character; the strands gone with the next tap or replay, and nothing left behind
//   link     "All 42 traits" opens the 3D view on the same egg or bird, already scanned, its traits the same
//   framing  every age, and every trait at its ends, each bird with a price, on four screens: each bead in the picture
//            whichever way the strands have turned, the label whole, and clear of them and of the page's name
// usage: node scan-check.mjs [part ...]      all three, or those named. Needs chromium.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = resolve(HERE, '../../site/game'), WALLET = resolve(HERE, '../../../GitHub/foenxyz-wallet')
const { parseFoenxyzScript, FOENXYZ_FIELDS_BYTES, FOENXYZ_PHASE } = await import(join(GAME, 'wallet-copy/src/foenxyz.js')), { hatchTraits } = await import(join(WALLET, 'src/foenxyzBuilder.js'))
const tmp = mkdtempSync(join(tmpdir(), 'scan-check-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const hex = (b) => Buffer.from(b).toString('hex'), bytes = (h) => Uint8Array.from(Buffer.from(h, 'hex'))
let failed = 0, passed = 0
const lines = (title) => {
  const out = []
  return { ok: (c, what, note = '') => { c ? passed++ : failed++; out.push(`  ${c ? '✓' : '✗'} ${what}${note !== '' ? `: ${note}` : ''}`) }, print: () => console.log([title, ...out].join('\n')) }
}

// ---- its strands and its tune are the 3D view's ----
{
  const { ok, print } = lines('the copies')
  const between = (file, from, to) => { const t = readFileSync(join(GAME, file), 'utf8'), i = t.indexOf(from), j = t.indexOf(to, i); return i < 0 || j < 0 ? null : t.slice(i, j + to.length) }
  for (const [what, theirs, from, to] of [['strands, their ring and its pace', 'pet/pet.js', '// ---- its DNA: ', '// ---- its DNA ends here ----'], ['tune', 'pet/sound.js', '// ---- the tune, ', '// ---- the tune ends here ----']]) {
    const ours = between('scan.js', from, to)
    ok(ours != null && ours.length > 1000 && ours === between(theirs, from, to), `scan.js's ${what} are ${theirs}'s: copy them again if not`)
  }
  const line = (file, head) => readFileSync(join(GAME, file), 'utf8').split('\n').find((l) => l.startsWith(head))
  ok(/\bease = \(t\) => t \* t \* \(3 - 2 \* t\)/.test(line('scan.js', 'const ease')) && /\bease = \(t\) => t \* t \* \(3 - 2 \* t\)/.test(line('pet/pet.js', 'const clamp')) && /MIDDLE = 63\b/.test(line('scan.js', 'const MIDDLE')) && /MIDDLE = 63\b/.test(line('pet/pet.js', 'const GROWN')), 'and what they stand on is the same')
  print()
}

// ---- the farm it shows: the egg and the bird the farm's checks recorded; then every age, and every trait at its ends ----
const recorded = readFileSync(resolve(HERE, '../farm-check/farm-answers.json'), 'utf8'), scripts = {}
for (const [, s] of recorded.matchAll(/fd0504([0-9a-f]{2058})/g)) { // a token's locking script, 1029 bytes, after its length
  let t = null
  try { t = parseFoenxyzScript(bytes(s)) } catch { }
  if (t) scripts[t.phase === FOENXYZ_PHASE.EGG ? 'egg' : 'bird'] ??= s
}
if (!scripts.egg || !scripts.bird) { console.log('✗ no egg and bird found in farm-answers.json'); process.exit(1) }
const AT = 2 * FOENXYZ_FIELDS_BYTES - 84, STAGE = 2 * (34 + 33 + 9 + 6 + 1) + 2 + 18 + 2, two = (n) => n.toString(16).padStart(2, '0')
const traitsIn = (script) => bytes(script.slice(AT, AT + 84)), dna = hatchTraits(traitsIn(scripts.egg), Uint8Array.from({ length: 80 }, (_, i) => i))
const LIFE = { from: 'sky', laid: 1797888587, egg: '3f'.repeat(42), hatched: 1797910268, stages: [[1, 1798058903]] }
const row = (n, script, more = {}) => ({ outpoint: `${two(n).repeat(32)}:0`, script, satoshis: 1, height: 981998, walk: { result: 'proved', steps: 3 }, life: more.dna !== undefined ? { from: 'sky', laid: LIFE.laid } : LIFE, ...more })
const FARM = [row(1, scripts.egg, { dna: hex(dna) }), row(2, scripts.egg, { dna: null }), row(3, scripts.bird)]
const PRICE = 2 * (34 + 33 + 1), PRICED = scripts.bird.slice(0, PRICE) + '0852000000000000' + scripts.bird.slice(PRICE + 16) // 21,000 sats
const aged = (stage, traits) => PRICED.slice(0, STAGE) + two(stage) + scripts.bird.slice(STAGE + 2, AT) + (traits == null ? scripts.bird.slice(AT, AT + 84) : two(traits).repeat(42)) + scripts.bird.slice(AT + 84)
const HARD = [['an egg'], ['a chick', 0], ['stage 10', 10], ['grown', 21], ['a chick, traits at 0', 0, 0], ['a chick, at 126', 0, 126], ['grown, at 0', 21, 0], ['grown, at 126', 21, 126]]
const HARDS = HARD.map(([, stage, traits], i) => stage == null ? FARM[0] : row(i + 1, aged(stage, traits)))

// ---- the site; its scripts also show the check what they hold, and at /quick/ a label types in no time ----
const HANDS = '\n;window.__farm = { items, me, aim, scene, camera, choose, sound, walkTo, get playing () { return playing }, get wound () { return wound }, get chosen () { return chosen } }\n'
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml' }
const server = createServer((req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html'
  const quick = p.startsWith('/quick/'); if (quick) p = p.slice(6)
  if (p === '/farm.php') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ reading: false, farm: quick ? HARDS : FARM })); return }
  try {
    let b = readFileSync(join(GAME, p))
    if (p === '/home.js') b = b.toString().replace('const TYPE_MS = 28', `const TYPE_MS = ${quick ? 1 : 28}`) + HANDS
    if (p === '/pet/pet.js') b = b.toString().replace(/\}\)\(\)\s*$/, ';window.__pet = { get shown () { return shown } }\n})()')
    res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }); res.end(b)
  } catch { res.writeHead(404); res.end() }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const SITE = `http://127.0.0.1:${server.address().port}`

// ---- in the page, ahead of its scripts: its frames, its timers and its sound by one held clock, a frame at a time; and every
// tone and noise it starts, when, and how long a noise is
const HOLD = `(() => {
  const RATE = 48000, ctx = new OfflineAudioContext(2, 60 * RATE, RATE), { resume, suspend } = OfflineAudioContext.prototype
  const H = window.__held = { ctx, now: 0, tones: [], noises: [], running: false }
  ctx.resume = async () => { H.running = true }; ctx.suspend = async () => { H.running = false }
  Object.defineProperty(ctx, 'state', { get: () => H.running ? 'running' : 'suspended' })
  window.Worker = undefined; window.AudioContext = function () { H.running = true; return ctx }
  for (const [kind, list] of [[OscillatorNode, H.tones], [AudioBufferSourceNode, H.noises]]) { const start = kind.prototype.start; kind.prototype.start = function (at = 0, ...a) { list.push([at, this.buffer?.duration ?? this.frequency.value]); return start.call(this, at, ...a) } }
  let frames = [], timers = [], n = 0, there = null
  performance.now = () => H.now
  window.requestAnimationFrame = (f) => frames.push(f)
  window.setTimeout = (f, ms = 0, ...a) => timers.push([H.now + Math.max(ms, 1), () => f(...a)])
  H.run = async (seconds, each = () => {}, fps = 30) => {
    if (there == null) { there = suspend.call(ctx, 0); ctx.startRendering(); await there }
    for (const end = H.now + 1000 * seconds; H.now < end - 1; H.now += 1000 / fps) {
      const due = timers.filter(([at]) => at <= H.now), go = frames; timers = timers.filter(([at]) => at > H.now); frames = []
      for (const [, f] of due) f()
      for (const f of go) f(H.now)
      each(ctx.currentTime)
      for (let i = 0; i < 8; i++) await null
      const t = Math.ceil((H.now / 1000 + 1 / fps) * RATE / 128) * 128 / RATE
      if (t > ctx.currentTime && t < 60) { there = suspend.call(ctx, t); resume.call(ctx); await there }
    }
  }
})()`

async function browser (name, [width, height, phone = false] = [900, 700], held = true) {
  const profile = join(tmp, name)
  const chrome = spawn('/usr/bin/chromium', ['--headless', '--no-sandbox', '--hide-scrollbars', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--mute-audio',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' })
  let port = null
  for (let i = 0; i < 150 && port == null; i++) { await sleep(80); const f = join(profile, 'DevToolsActivePort'); if (existsSync(f)) port = readFileSync(f, 'utf8').split('\n')[0] }
  const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(), ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((r) => { ws.onopen = r })
  let id = 0; const pending = new Map(), errors = []
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data)
    if (d.id) { pending.get(d.id)?.(d.result ?? {}); pending.delete(d.id) }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text)
    if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) errors.push(d.params.args.map((a) => a.value ?? a.description).join(' '))
  }
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
  const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) errors.push(`${expression.slice(0, 80)}: ${r.exceptionDetails.exception?.description ?? ''}`); return r.result?.value }
  const until = async (expression, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(30)) if (await ev(`!!(${expression})`)) return true; return false }
  for (const m of ['Runtime.enable', 'Page.enable']) await send(m)
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: phone })
  if (held) await send('Page.addScriptToEvaluateOnNewDocument', { source: HOLD })
  return {
    ev, until, errors, open: (path) => send('Page.navigate', { url: SITE + path }),
    close: async () => { ws.close(); const gone = new Promise((r) => chrome.once('exit', r)); chrome.kill(); await gone },
  }
}
// the player beside the egg or bird of that number, looking at it, and it tapped; a button of its menu, by its words; and how
// many things stand in the scene
const BESIDE = (n) => `(() => { const { items, me, aim, choose } = __farm, it = items[${n}], s = it.standFrom({ x: 0, z: 0 }); choose(null); Object.assign(me, { x: s.x, z: s.z }); Object.assign(me, aim(it.look)); choose(it) })()`
const PRESS = (words) => `(() => { const b = [...document.querySelectorAll('.tag:not([hidden]) .menu > *')].find((e) => e.textContent.includes(${JSON.stringify(words)})); b?.click(); return b != null })()`
const MENU = "[...(__farm.chosen?.it.el.querySelectorAll('.menu > *') ?? [])].map((b) => b.textContent).join(' · ')"
const LINES = "[...__farm.chosen.it.el.querySelectorAll(':scope > div:not(.menu)')].map((d) => d.textContent)"
const THINGS = '(() => { let n = 0; __farm.scene.traverse(() => n++); return n })()'

const GOLD = 'ffc46b', BLUE = '7f98ff', DIM = '66708c'
const PARTS = {
  async scan () {
    const { ok, print } = lines('scan'), b = await browser('scan'), TYPED = 5
    await b.open('/'); await b.until('window.__farm?.items.length === 3')
    await b.ev(`(async () => { await __held.run(0.2); dispatchEvent(new Event('pointerdown')); await __held.run(0.3) })()`)

    // who is offered it
    const menus = []
    for (const n of [0, 1, 2]) menus.push(await b.ev(`(async () => { ${BESIDE(n)}; await __held.run(${TYPED}); return ${MENU} })()`))
    ok(menus[0] === '▶ Burst · 🧬 DNA scan', "an egg whose block is mined is offered its scan", menus[0])
    ok(menus[1] === '▶ Burst', 'one whose block is not, its replay alone', menus[1])
    ok(/🧬 DNA scan/.test(menus[2]) && /Hatch to now/.test(menus[2]), 'a bird too, beside its replays', menus[2])

    // scanned: its beads as the ring passes, its notes with them, then what its label says. Its own steps, from its script and
    // the site's answer
    const own = [Array.from(dna), null, Array.from(traitsIn(scripts.bird))], parent = [Array.from(traitsIn(scripts.egg)), null, Array(42).fill(63)]
    const things = []
    for (const [n, what, whose] of [[0, 'the egg', "its parent's"], [2, 'the bird', "the first bird's"]]) {
      const moves = own[n].map((v, k) => Math.sign(v - parent[n][k])), count = (m) => moves.filter((x) => x === m).length
      const s = await b.ev(`(async () => {
        ${BESIDE(n)}; const it = __farm.items[${n}]; await __held.run(${TYPED}); const things = ${THINGS}, t0 = __held.ctx.currentTime, tones = __held.tones.length, facts = ${LINES};
        ${PRESS('DNA scan')}; const w = __farm.wound, beads = w.strands.userData.beads, seen = beads.map(() => null), during = new Set(); let under = true
        await __held.run(2.3, (t) => { during.add(${LINES}.slice(0, 2).join(' | ')); beads.forEach((m, k) => { if (m.visible) seen[k] ??= t - t0; under &&= m.visible === (m.position.y < w.ring.position.y) }) })
        const from = __held.noises.length; await __held.run(${TYPED})
        const top = new THREE.Box3().setFromObject(it.bird ?? it.egg.children[0], true), at = beads.map((m) => m.getWorldPosition(new THREE.Vector3()).y)
        return { things, facts, during: [...during], under, seen, notes: __held.tones.slice(tones).map(([t]) => t - t0), colours: beads.map((m) => m.material.color.getHexString()), sizes: beads.map((m) => m.geometry.parameters.radius), says: ${LINES}, menu: ${MENU}, ring: w.ring.parent != null,
          href: [...it.el.querySelectorAll('.menu a')].find((a) => a.textContent.includes('42'))?.getAttribute('href'), bleeps: __held.noises.slice(from).filter(([, d]) => Math.abs(d - 0.017) < 1e-4).length, colour: [...it.el.children].map((d) => d.className).join(),
          foot: Math.min(...at) - top.min.y, over: top.max.y - Math.max(...at), high: top.max.y - top.min.y, zoom: __farm.camera.zoom } })()`) ?? {}
      things.push(s)
      ok(s.colours?.join() === moves.map((m) => m > 0 ? GOLD : m < 0 ? BLUE : DIM).join(), `${what}: 42 beads, gold for each trait up from ${whose}, blue for each down`, `${count(1)} gold, ${count(-1)} blue, ${count(0)} dim`)
      ok(own[n].every((v, k) => Math.abs(s.sizes?.[k] - 0.016 - 0.022 * Math.sqrt(Math.abs(v - 63) / 63)) < 1e-9), "each the larger the further its trait stands from the first bird's")
      ok(s.under && s.seen.every((t, k) => t != null && (k < 2 || t >= s.seen[k - 2])), 'each shows as the ring passes it, from its foot up')
      // the page's clock moves in frames of 33 ms, its sound's in blocks of 3; the tune begins 30 ms after the tap
      ok(s.seen?.every((t) => s.notes.some((at) => Math.abs(at - 0.03 - t) < 0.045)), 'and is heard then', `${s.notes?.length} tones begun`)
      ok(s.during?.length === 1 && / \| Reading its DNA…$/.test(s.during[0]), 'its label says so meanwhile', s.during?.join(', '))
      const want = [`▲ ${count(1)} traits up from ${whose}`, `▼ ${count(-1)} down`, `${count(0)} the same`]
      ok(s.says?.slice(2).join('\n') === want.join('\n') && s.says.slice(0, 2).join() === s.facts.slice(0, 2).join() && /name,,up,down,,menu/.test(s.colour), 'then, under its name, how its traits went, in the beads\' colours', s.says?.slice(2).join(' · '))
      ok(s.bleeps === want.join('').replace(/\s/g, '').length, 'with a bleep for each character of that, and none again for its name', `${s.bleeps} bleeps`)
      ok(s.menu?.includes('🧬 All 42 traits') && !s.menu.includes('DNA scan') && s.ring === false, 'and in place of the scan, the way to all 42', s.menu)
      // from its lowest to its highest: a bird's tail hangs a little below its feet, and an egg's strands stand well over it
      ok(s.foot > 0 && s.foot < 0.25 * s.high && Math.abs(s.over) < (n === 0 ? 0.5 : 0.05) * s.high && s.zoom > 1.2, 'the strands stand from its foot to its top, and the player looks closer', `${s.foot?.toFixed(3)} m over its foot, ${s.over?.toFixed(3)} under its top of ${s.high?.toFixed(3)}, zoom ${s.zoom?.toFixed(2)}`)
    }

    // the strands go with the next one tapped, and with a replay; nothing is left of them, and the player sees as before
    const after = await b.ev(`(async () => { ${BESIDE(1)}; await __held.run(${TYPED}); return { things: ${THINGS}, wound: __farm.wound != null, zoom: __farm.camera.zoom } })()`) ?? {}
    ok(!after.wound && after.things === things[0].things && things[1].things === things[0].things && Math.abs(after.zoom - 1) < 0.01, 'another tapped: the strands are gone, nothing left behind, and the player looks as before', `${after.things} things in the scene`)
    const again = await b.ev(`(async () => { ${BESIDE(0)}; await __held.run(${TYPED}); const facts = ${LINES}; ${PRESS('DNA scan')}; await __held.run(6); ${PRESS('Burst')}; await __held.run(0.2); const during = __farm.wound != null; await __held.run(6); return { during, facts, says: ${LINES}, menu: ${MENU}, things: ${THINGS} } })()`) ?? {}
    ok(again.during === false && again.says?.join() === again.facts?.join() && /DNA scan/.test(again.menu) && again.things === things[0].things, 'a replay takes them away too, and after it the label has the facts again', again.menu)
    const quiet = await b.ev(`(async () => { ${BESIDE(0)}; await __held.run(${TYPED}); document.getElementById('sound').click(); await __held.run(0.6); const n = __held.tones.length; ${PRESS('DNA scan')}; await __held.run(3); return [__held.tones.length - n, __farm.wound?.strands.userData.beads.every((m) => m.visible)] })()`) ?? []
    ok(quiet[0] === 0 && quiet[1], 'with the sound off, seen and not heard')
    const walked = await b.ev(`(async () => { const { me, walkTo, camera } = __farm; walkTo(me.x + 0.5, me.z + 0.5, null); await __held.run(3); return [camera.zoom, __farm.wound != null] })()`) ?? []
    ok(Math.abs(walked[0] - 1) < 0.01 && walked[1], 'a player who walks on sees as before, the strands still there until another is tapped')
    ok(b.errors.length === 0, 'no error', b.errors.join(' | '))
    await b.close(); print()
  },

  async link () {
    const { ok, print } = lines('link'), b = await browser('link', [412, 839, true], false)
    const rows = "[...document.querySelectorAll('.trait')].reduce((o, r) => { o[+r.dataset.k] = Number(r.querySelector('.steps').textContent.replace('−', '-').replace(/[^-\\d]/g, '')); return o }, [])"
    for (const [n, what, own] of [[0, 'the egg', dna], [2, 'the bird', traitsIn(scripts.bird)]]) {
      await b.open('/quick/?none'); await b.until("document.readyState === 'complete'"); await b.open('/'); await b.until('window.__farm?.items.length === 3')
      const href = await b.ev(`(async () => { ${BESIDE(n)}; const it = __farm.items[${n}], wait = async (f) => { for (let i = 0; i < 300 && !f(); i++) await new Promise((r) => setTimeout(r, 40)) }; await wait(() => it.el.querySelector('.menu')); ${PRESS('DNA scan')}; await wait(() => it.scanned && it.el.querySelector('.menu')); return [...it.el.querySelectorAll('.menu a')].find((a) => a.textContent.includes('42'))?.getAttribute('href') })()`)
      ok(/^pet\/#script=[0-9a-f]+(&dna=[0-9a-f]{84})?&scanned=1$/.test(href ?? '') && href.includes('&dna=') === (n === 0), `${what}'s link: its script's fields${n === 0 ? ', its own traits' : ''}, and that it is scanned`, `${href?.length} characters`)
      await b.open(`/${href}`); await b.until("window.__pet?.shown && document.querySelectorAll('.trait').length === 42")
      const s = await b.ev(`({ steps: ${rows}, strands: !!__pet.shown.strands, ways: [...document.querySelectorAll('#ways button')].map((e) => e.textContent).join(' · ') })`) ?? {}
      ok(s.steps?.join() === Array.from(own, (v) => v - 63).join() && s.strands && !/DNA scan/.test(s.ways), 'opens the 3D view on it, scanned: the same 42 traits, its strands round it', s.ways)
    }
    ok(b.errors.length === 0, 'no error', b.errors.join(' | '))
    await b.close(); print()
  },

  async framing () {
    const { ok, print } = lines('framing')
    const NAME = `(() => { const n = document.querySelector('.mark'), a = n.getBoundingClientRect(), b = document.querySelector('.tag:not([hidden])')?.getBoundingClientRect(); return { reached: b != null && b.left < a.right && b.top < a.bottom, named: getComputedStyle(n).visibility === 'visible' } })()`
    // how far the beads reach whichever way the strands have turned, and where the label is, in px; its menu; and the page's
    // name, which gives way to a label that reaches it: whether it is reached, and whether it is seen
    const SEE = `(() => { const { wound, camera, chosen } = __farm, g = wound.strands, v = new THREE.Vector3(), xs = [], ys = []; camera.updateMatrixWorld()
      for (let k = 0; k < 24; k++) { g.rotation.y = k / 24 * 2 * Math.PI; g.updateWorldMatrix(true, true); for (const m of g.userData.beads) { v.setFromMatrixPosition(m.matrixWorld).project(camera); xs.push((v.x + 1) / 2 * innerWidth); ys.push((1 - v.y) / 2 * innerHeight) } }
      const r = chosen.it.el.getBoundingClientRect(); return { beads: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round), label: [r.left, r.top, r.right, r.bottom].map(Math.round), hidden: chosen.it.el.hidden, menu: ${MENU}, ...(${NAME}) } })()`, NAMES = []
    await Promise.all([['a phone held upright', 412, 839, true], ['a small phone', 360, 640, true], ['a phone sideways', 839, 412, true], ['a desktop', 1366, 768]].map(async ([name, w, h, phone]) => {
      const b = await browser(name.replaceAll(' ', '-'), [w, h, phone]), out = [], over = []
      await b.open('/quick/'); await b.until(`window.__farm?.items.length === ${HARD.length}`)
      const buys = [], names = []
      for (const [i, [what, stage, traits]] of HARD.entries()) {
        const s = await b.ev(`(async () => { ${BESIDE(i)}; await __held.run(0.5, undefined, 12); ${PRESS('DNA scan')}; await __held.run(3.4, undefined, 12); return ${SEE} })()`)
        if (!s) { out.push(`${what}: not scanned`); continue }
        const [l, t, r, d] = s.beads, [a, top, c, foot] = s.label
        if (stage != null) buys.push(/🧬 All 42 traits · 🛒 Buy it and film it in AR$/.test(s.menu))
        names.push(s)
        if (l < 0 || t < 0 || r > w || d > h || s.hidden || a < 0 || top < 0 || c > w) out.push(`${what}: beads ${s.beads}, label ${s.label}`)
        if (foot > t && !(stage === 21 && traits === 126)) over.push(`${what}: by ${foot - t} px`) // that one is five metres tall, and 63 generations away
      }
      ok(out.length === 0, `${name}: eight of every age and size, each bead and the whole label in the picture`, out.join('; '))
      ok(over.length === 0 && buys.length === 7 && buys.every(Boolean), `${name}: and the label clear of the strands, its button to buy the bird in it`, over.join('; '))
      // none tapped: the page's name is back
      names.push(await b.ev(`(async () => { __farm.choose(null); await __held.run(0.2, undefined, 12); return ${NAME} })()`))
      ok(names.every((s) => s.named === !s.reached), `${name}: the page's name never under the label`, names.map((s) => `${s.reached ? 'reached' : 'clear'}, ${s.named ? 'seen' : 'gone'}`).join('; ')); NAMES.push(...names)
      ok(b.errors.length === 0, `${name}: no error`, b.errors.join(' | '))
      await b.close()
    }))
    ok(NAMES.some((s) => s.reached) && NAMES.some((s) => !s.reached), 'which some labels reach, and some do not', `${NAMES.filter((s) => s.reached).length} of ${NAMES.length}`)
    print()
  },
}
const wanted = process.argv.slice(2).filter((a) => PARTS[a])
await Promise.all((wanted.length ? wanted : Object.keys(PARTS)).map((k) => PARTS[k]()))
server.close(); server.closeAllConnections(); rmSync(tmp, { recursive: true, force: true })
console.log(`${failed ? '❌' : '✅'}  ${passed} passed, ${failed} failed  [the farm's DNA scan]`)
process.exit(failed ? 1 : 0)
