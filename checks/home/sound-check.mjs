// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm's sound (site/game/sound.js) in headless Chromium. Four parts, all at once, the first three with the page's
// clock held and its sound drawn into a buffer, so each run is the same and none takes as long as it lasts:
//   alone   its own code: nothing made before the page is tapped; an egg louder the nearer and on the side it stands, and
//           nothing made for one out of hearing; each replay's loudest moment where it belongs, and one that comes late
//           eased in; turned off, silent, and out of sight stopped; never past full scale
//   farm    the farm's page, on an egg and a bird the chain recorded: silent until it is tapped, its button shown then; a
//           bleep for each character of a label at its time, none for a space; a replay's moments as the picture shows
//           them; its button
//   kept    the farm's page as a browser may have kept it from before the button, with the script as it is now: it runs
//   beside  in real time, the longer sounds, drawn beside the page by a worker: each as the page would draw it, none of it
//           by the page; and in a browser whose worker fails, drawn by the page
// usage: node sound-check.mjs [part ...]      all four, or those named. Needs chromium.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = resolve(HERE, '../../site/game')
const { parseFoenxyzScript, FOENXYZ_PHASE } = await import(join(GAME, 'wallet-copy/src/foenxyz.js'))
const tmp = mkdtempSync(join(tmpdir(), 'sound-check-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failed = 0, passed = 0
const lines = (title) => {
  const out = []
  return { ok: (c, what, note = '') => { c ? passed++ : failed++; out.push(`  ${c ? '✓' : '✗'} ${what}${note !== '' ? `: ${note}` : ''}`) }, print: () => console.log([title, ...out].join('\n')) }
}

// ---- in the page, ahead of its scripts: its sound drawn into a buffer of so many seconds, a frame at a time, its frames
// and timers called by the same held clock, a timer in the frame after it is set at the soonest, and what they promise done
// before the clock moves on; what it makes and starts, and when, kept. A worker would keep its own time, so there is none,
// and the page draws every sound itself
const HOLD = `window.Worker = undefined; window.__hold = (seconds, fps = 50) => {
  const RATE = 48000, ctx = new OfflineAudioContext(2, seconds * RATE, RATE), { resume, suspend } = OfflineAudioContext.prototype
  const H = { ctx, made: 0, running: false, now: 0, started: [], sides: 0 }, panner = ctx.createStereoPanner.bind(ctx)
  ctx.resume = async () => { H.running = true }; ctx.suspend = async () => { H.running = false }; ctx.createStereoPanner = () => { H.sides++; return panner() }
  Object.defineProperty(ctx, 'state', { get: () => H.running ? 'running' : 'suspended' })
  window.AudioContext = function () { H.made++; H.running = true; return ctx }
  window.__start ??= AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (at = 0, late = 0) { H.started.push({ at, late, buffer: this.buffer }); return window.__start.call(this, at, late) }
  let frames = [], timers = [], n = 0, there = null, whole = null
  performance.now = () => H.now
  window.requestAnimationFrame = (f) => frames.push(f)
  window.setTimeout = (f, ms = 0, ...a) => timers.push([H.now + Math.max(ms, 1), () => f(...a)])
  H.run = async (to, each = () => {}) => {
    if (whole == null) { there = suspend.call(ctx, 0); whole = ctx.startRendering(); await there }
    for (; n < Math.round(to * fps); H.now = 1000 * n / fps) {
      const due = timers.filter(([at]) => at <= H.now), go = frames; timers = timers.filter(([at]) => at > H.now); frames = []
      for (const [, f] of due) f()
      for (const f of go) f(H.now)
      each(H.now / 1000)
      for (let i = 0; i < 8; i++) await null
      const t = Math.ceil(++n / fps * RATE / 128) * 128 / RATE
      if (t < seconds) { there = suspend.call(ctx, t); resume.call(ctx); await there }
    }
  }
  H.heard = async () => { resume.call(ctx); const b = await whole; return [b.getChannelData(0), b.getChannelData(1)] }
  return H
}`

// ---- the farm it shows: an egg and a bird from the answers the farm's checks recorded ----
const recorded = readFileSync(resolve(HERE, '../farm-check/farm-answers.json'), 'utf8'), scripts = {}
for (const [, s] of recorded.matchAll(/fd0504([0-9a-f]{2058})/g)) { // a token's locking script, 1029 bytes, after its length
  let t = null
  try { t = parseFoenxyzScript(Uint8Array.from(Buffer.from(s, 'hex'))) } catch { }
  if (t) scripts[t.phase === FOENXYZ_PHASE.EGG ? 'egg' : 'bird'] ??= s
}
if (!scripts.egg || !scripts.bird) { console.log('✗ no egg and bird found in farm-answers.json'); process.exit(1) }
const row = (n, script, life) => ({ outpoint: `${String(n).repeat(64)}:0`, script, satoshis: 1, height: 981998, walk: { result: 'proved', steps: 3 }, life })
const ANSWER = JSON.stringify({ reading: false, farm: [row(1, scripts.egg, { from: 'sky', laid: 1797888587 }), row(2, scripts.bird, { from: 'sky', laid: 1797888587, egg: '3f'.repeat(42), hatched: 1797910268, stages: [[1, 1798058903], [2, 1798229264]] })] })
const HANDS = '\n;window.__farm = { items, me, aim, choose, sound, get playing () { return playing } }\n'
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml' }
const server = createServer((req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html'
  if (p === '/kept') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(readFileSync(join(GAME, 'index.html'), 'utf8').replace(/<button class="sound".*\n/, '')); return }
  if (p === '/farm.php' || p === '/alone.html') { res.writeHead(200, { 'content-type': p === '/farm.php' ? 'application/json' : 'text/html' }); res.end(p === '/farm.php' ? ANSWER : '<!doctype html><title>alone</title>'); return }
  try { const b = readFileSync(join(GAME, p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }); res.end(p === '/home.js' ? b + HANDS : b) } catch { res.writeHead(404); res.end() }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const SITE = `http://127.0.0.1:${server.address().port}`

async function browser (name, before) {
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
  const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) errors.push(`${expression.slice(0, 80)}: ${r.exceptionDetails.exception?.description ?? ''}`); return r.result?.value }
  const until = async (expression, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(30)) if (await ev(`!!(${expression})`)) return true; return false }
  const tap = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }) }
  for (const m of ['Runtime.enable', 'Page.enable']) await send(m)
  await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 700, deviceScaleFactor: 1, mobile: false })
  await send('Page.addScriptToEvaluateOnNewDocument', { source: before })
  return {
    ev, until, tap, errors, open: (path) => send('Page.navigate', { url: SITE + path }),
    press: async (which) => { const at = await ev(`(() => { const e = ${which}, r = e?.offsetParent !== null || e?.id ? e?.getBoundingClientRect() : null; return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null })()`); if (at) await tap(...at); return at != null },
    close: async () => { ws.close(); const gone = new Promise((r) => chrome.once('exit', r)); chrome.kill(); await gone },
  }
}

// ---- in the page, for the worker: what it is made from, what is asked of it and how many come back; how much the page draws
// itself, by the sines it works out; and how long each sound started is
const WATCH = `{ const Real = window.Worker, W = window.__w = { made: [], asked: [], back: 0, sines: 0, started: [] }, sin = Math.sin, start = AudioBufferSourceNode.prototype.start
  window.Worker = class extends Real {
    constructor (url, how) { super(url, how); W.made.push([new URL(url).pathname, how?.type]); this.addEventListener('message', () => W.back++) }
    postMessage ([k, name, args], ...rest) { W.asked.push([name, ...args].filter((a) => a !== undefined).join(' ')); super.postMessage([k, name, args], ...rest) }
  }
  Math.sin = (x) => { W.sines++; return sin(x) }
  AudioBufferSourceNode.prototype.start = function (...a) { W.started.push(this.buffer.duration); return start.apply(this, a) } }`
const FAILING = `window.__w = { started: [] }; window.Worker = class { constructor () { setTimeout(() => this.onerror?.(new Event('error')), 60) } postMessage () {} terminate () {} }
  { const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { __w.started.push(this.buffer.duration); return start.apply(this, a) } }`
const REPLAY = `__farm.sound.replay(__farm.items.find((i) => i.kind === 'bird'), [{ name: 'fall', t: 0, to: 1.8 }, { name: 'crack', t: 1, to: 3.2 }, { name: 'hatch', t: 3.2 }, { name: 'grow', t: 4, note: -1 }])`
const LENGTHS = [4.8, 2.2, 3.2, 2.6] // the replay's four, in seconds

// ---- in the page: the sound's own code, heard. Chance is held at its middle, which stills the breeze's noise ----
const ALONE = `(async () => {
  const { makeSound, recipes } = await import('/sound.js'), RATE = recipes.RATE, chance = Math.random, answer = {}
  let tapped = false
  Object.defineProperty(navigator, 'userActivation', { value: { get isActive () { return tapped } } })
  const egg = (x, z) => ({ kind: 'egg', x, z, egg: { visible: true } }), bird = (x, z, stage = 0) => ({ kind: 'bird', x, z, stage })
  const tone = (d, a, b) => { let c = 0, s = 0; const n = Math.round((b - a) * RATE), i0 = Math.round(a * RATE); for (let i = 0; i < n; i++) { const w = 2 * Math.PI * 220 * i / RATE; c += d[i0 + i] * Math.cos(w); s += d[i0 + i] * Math.sin(w) } return 2 * Math.hypot(c, s) / n }
  const most = (d, a = 0, b = d.length / RATE) => { let m = 0; for (let i = Math.round(a * RATE); i < Math.round(b * RATE); i++) m = Math.max(m, Math.abs(d[i])); return m }
  // before a tap
  {
    const H = __hold(1); let began = 0
    const s = makeSound({ began: () => began++ }), it = egg(0, -3)
    s.wake(); s.frame({ x: 0, z: 0, yaw: 0 }, 0, [it], 0); s.typed('a', 0, it); s.greet(bird(0, -3)); s.replay(it, [{ name: 'lie', t: 0 }]); s.over(); s.seen(false); s.seen(true)
    const before = [H.made, began, H.started.length]
    tapped = true; s.wake(); s.wake()
    answer.tap = { before, after: [H.made, began] }
  }
  // an egg's hum, by where it stands and which way the player looks
  Math.random = () => 0.5
  const hum = async (x, z, yaw) => { const H = __hold(2), s = makeSound(), items = [egg(x, z)]; s.wake(); await H.run(2, () => s.frame({ x: 0, z: 0, yaw }, 0, items, 0)); const [l, r] = await H.heard(); return { l: tone(l, 1, 2), r: tone(r, 1, 2), sides: H.sides } }
  answer.hum = { near: await hum(0, -3, 0), far: await hum(0, -10, 0), gone: await hum(0, -27, 0), east: await hum(4, 0, 0), turned: await hum(4, 0, Math.PI) }
  // turned off, on again, out of sight and back
  {
    const H = __hold(4), s = makeSound(), items = [egg(0, -2)], is = []; s.wake()
    const on = (to) => H.run(to, () => s.frame({ x: 0, z: 0, yaw: 0 }, 0, items, 0))
    await on(1); s.toggle(); await on(2); is.push(H.running); s.seen(false); s.seen(true); is.push(H.running); s.toggle(); await on(3); is.push(H.running); s.seen(false); is.push(H.running); s.seen(true); is.push(H.running); await on(4)
    const [l] = await H.heard(); answer.off = { is, on: tone(l, 0.5, 1), off: most(l, 1.7, 2), again: tone(l, 2.5, 3) }
  }
  // the shell's break, loudest at once, drawn a frame after it was due: begun partway, eased in
  {
    const H = __hold(1), s = makeSound(), it = bird(0, -2); s.wake()
    await H.run(0.4, () => s.frame({ x: 0, z: 0, yaw: 0 }, 0, [], 0)); const from = H.started.length; s.replay(it, [{ name: 'hatch', t: 0 }]); await H.run(1, () => s.frame({ x: 0, z: 0, yaw: 0 }, 0, [], 0))
    const { at, late } = H.started[from], [l] = await H.heard(); answer.late = { late, first: most(l, at, at + 0.001), then: most(l, at, at + 0.06) }
  }
  // everything at once, close by, a grown bird bursting over a label being typed
  Math.random = chance
  {
    const H = __hold(6), s = makeSound(), at = bird(0, -1, 21), items = [at, ...Array.from({ length: 12 }, (_, i) => egg(Math.sin(i), Math.cos(i)))], me = { x: 0, z: 0, yaw: 0 }; s.wake()
    await H.run(0.5, (t) => s.frame(me, 0.05, items, t))
    s.replay(at, [{ name: 'burst', t: 0.2, to: 1.5 }, { name: 'fall', t: 0.1, to: 1.5 }, { name: 'crack', t: 0.1, to: 1.5 }, { name: 'hatch', t: 1.5 }, ...[0, 3, -1].map((note) => ({ name: 'grow', t: 1.5, note }))])
    await H.run(6, (t) => { s.frame(me, 0.05, items, t); s.typed('W', 0, at); s.greet(at) })
    const [l, r] = await H.heard(); answer.all = { peak: Math.max(most(l), most(r)), whole: [l, r].every((d) => d.every(Number.isFinite)) }
  }
  // each replay's sound: whole numbers all through, its loudest tenth of a second where it belongs
  answer.replays = [['fall', 1.8, 1.8], ['burst', 1.3, 1.3], ['lie', 0, 0], ['crack', 2.2, 1.7], ['hatch', 0, 0], ['grow', 0, 0]].map(([name, span, at]) => {
    const [d] = recipes.REPLAYS[name](span, 0), w = RATE / 10; let best = 0, when = 0
    for (let i = 0; i + w <= d.length; i += w / 10) { let e = 0; for (let k = i; k < i + w; k++) e += d[k] * d[k]; if (e > best) { best = e; when = i / RATE } }
    return { name, at, when, whole: d.every(Number.isFinite) }
  })
  return answer
})()`

const PARTS = {
  async alone () {
    const { ok, print } = lines('alone'), b = await browser('alone', HOLD), n = (v) => v.toFixed(4)
    await b.open('/alone.html'); await b.until("document.title === 'alone' && window.__hold")
    const { tap, hum, off, late, all, replays } = await b.ev(ALONE) ?? {}
    if (tap) {
      ok(tap.before.join() === '0,0,0' && tap.after.join() === '1,1', 'nothing made before a tap, whatever is asked of it; then made once')
      const loud = ({ l, r }) => Math.hypot(l, r)
      ok(Math.abs(loud(hum.near) / loud(hum.far) - (10 / 3) ** 0.8) < 0.1, 'an egg 3 metres off is louder than one 10 off', `${(loud(hum.near) / loud(hum.far)).toFixed(2)} times`)
      ok(Math.abs(hum.near.l / hum.near.r - 1) < 0.01 && hum.east.r > 2 * hum.east.l && hum.turned.l > 2 * hum.turned.r, 'ahead it is in both ears, to the right in the right, and in the left once the player turns round', `right ${n(hum.east.r)} to ${n(hum.east.l)}, turned ${n(hum.turned.r)} to ${n(hum.turned.l)}`)
      ok(loud(hum.gone) < 1e-6 && hum.gone.sides === 0 && hum.near.sides > 0, 'out of hearing it is silent, and nothing is made for it')
      ok(off.on > 0.01 && off.off < 1e-5 && off.again > 0.01, 'turned off it is silent, turned on heard again', `${n(off.on)}, ${off.off.toExponential(0)}, ${n(off.again)}`)
      ok(off.is.join() === 'false,false,true,false,true', 'off, or out of sight, it is stopped, and coming back into sight does not turn it on')
      ok(late.late > 0.01 && late.first < 0.1 * late.then && late.then > 0.05, 'one drawn late is begun where it should be by then, eased in without a click', `${Math.round(1000 * late.late)} ms late, ${n(late.first)} at first, then ${n(late.then)}`)
      ok(all.whole && all.peak > 0.5 && all.peak <= 1, 'everything at once, close by, does not pass full scale', all.peak.toFixed(2))
      for (const r of replays) ok(r.whole && Math.abs(r.when - r.at) <= (r.name === 'crack' ? 0.5 : 0.12), `${r.name}: loudest where it belongs`, `${r.when.toFixed(2)} s`)
    }
    ok(tap != null && b.errors.length === 0, 'no error', b.errors.join(' | '))
    await b.close(); print()
  },

  async farm () {
    const { ok, print } = lines('farm'), b = await browser('farm', `${HOLD};window.__held = __hold(16, 30)`)
    await b.open('/'); await b.until('window.__farm?.items.length === 2')
    const state = () => b.ev("({ now: __held.now / 1000, made: __held.made, running: __held.running, started: __held.started.length, hidden: document.getElementById('sound').hidden, says: document.getElementById('sound').textContent, clock: __held.ctx.currentTime })")
    await b.ev('__held.run(0.5)')
    const before = await state()
    await b.tap(450, 20); await b.ev('__held.run(0.6)')
    const after = await state()
    ok(before.made === 0 && before.hidden, 'silent until it is tapped, no button over it')
    ok(after.made === 1 && after.running && !after.hidden && after.says === '🔊', 'heard from the first tap, its button shown', after.says)

    // beside the bird, its label typed out
    const typed = await b.ev(`(async () => {
      const { items, me, aim, choose } = __farm, it = items.find((i) => i.kind === 'bird'), stand = it.standFrom(me), from = __held.started.length, t0 = __held.now
      Object.assign(me, { x: stand.x, z: stand.z }); Object.assign(me, aim(it.look)); choose(it)
      await __held.run(t0 / 1000 + (it.total + 6) * 0.028 + 0.1)
      return { text: it.text.join(''), shown: it.el.textContent, bleeps: __held.started.slice(from).filter((s) => Math.abs(s.buffer.duration - 0.017) < 1e-4).map((s) => s.at - s.late), buffers: (() => { const all = __held.started.slice(from).filter((s) => Math.abs(s.buffer.duration - 0.017) < 1e-4).map((s) => s.buffer), kinds = [...new Set(all)]; return all.map((x) => kinds.indexOf(x)) })() }
    })()`) ?? { text: '', bleeps: [], buffers: [] }
    const chars = [...typed.text].map((c, k) => [c, k]).filter(([c]) => !/\s/.test(c)), late = typed.bleeps.map((t, i) => t - 0.028 * (chars[i]?.[1] ?? 0))
    ok(typed.bleeps.length === chars.length && chars.length > 60, "a bleep for each character of the bird's label, none for a space or a line's end", `${typed.bleeps.length} of ${typed.text.length} characters`)
    ok(late.length > 0 && Math.max(...late) - Math.min(...late) < 0.004, 'each at its own time, not its frame\'s', `within ${(1000 * (Math.max(...late) - Math.min(...late))).toFixed(1)} ms`)
    const pitch = new Map(); chars.forEach(([c], i) => pitch.set(c, (pitch.get(c) ?? new Set()).add(typed.buffers[i])))
    ok([...pitch.values()].every((s) => s.size === 1) && new Set(typed.buffers).size > 5, 'each character keeps its own pitch', `${new Set(typed.buffers).size} pitches`)

    // a replay, from its button
    const from = await state(), pressed = await b.press("[...document.querySelectorAll('.tag button')].find((e) => e.textContent.includes('Hatch to now'))")
    const t0 = (await state()).clock, moments = await b.ev('__farm.playing?.moments') ?? []
    // what its label says as it plays, and from when: the egg's line, its hatch's, then each stage's
    const said = await b.ev(`(async () => { const said = [], el = __farm.playing.it.el; await __held.run(${from.now + 4.9}, (t) => { const l = el.dataset.replay; if (l && l !== said.at(-1)?.[0]) said.push([l, t]) }); return said })()`) ?? []
    const at = await b.ev(`__held.started.slice(${from.started}).map((s) => s.at - s.late)`) ?? []
    ok(pressed && moments.map((m) => m.name).join() === 'crack,hatch,chirp,grow,grow' && moments.every((m) => at.some((t) => Math.abs(t - t0 - m.t) < 0.002)), 'Hatch to now: the shell straining, its breaking, a chirp, a bell a stage, each heard at its time', moments.map((m) => `${m.name} ${m.t.toFixed(1)}`).join(', '))
    const shown = said.slice(1), rung = moments.filter((m) => m.name === 'hatch' || m.name === 'grow')
    ok(shown.length === 3 && /^It hatched/.test(shown[0][0]) && /^Stage 1 /.test(shown[1][0]) && shown.every(([, t], i) => Math.abs(t - from.now - rung[i].t) < 0.08), 'the shell breaks and each bell rings as the picture shows it', shown.map(([l, t], i) => `${l.split(' · ')[0]} ${Math.round(1000 * (t - from.now - (rung[i]?.t ?? 0)))} ms after`).join(', '))

    // its button, and the page out of sight
    await b.press("document.getElementById('sound')"); await b.ev(`__held.run(${from.now + 5.6})`)
    const off = await state()
    await b.press("document.getElementById('sound')"); await b.ev(`__held.run(${from.now + 5.8})`)
    const on = await state()
    ok(!off.running && off.says === '🔇' && on.running && on.says === '🔊', 'its button turns it off, and on again', `${off.says} ${on.says}`)
    const sight = await b.ev("(() => { const is = []; for (const hidden of [true, false]) { Object.defineProperty(document, 'hidden', { value: hidden, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); is.push(__held.running) } return is })()") ?? []
    ok(sight.join() === 'false,true', 'out of sight it stops, back in sight it is heard')
    ok((await state()).made === 1 && b.errors.length === 0, 'one sound made in all, no error', b.errors.join(' | '))
    await b.close(); print()
  },

  async kept () {
    const { ok, print } = lines('kept'), b = await browser('kept', `${HOLD};window.__held = __hold(1, 30)`)
    await b.open('/kept'); const drawn = await b.until('window.__farm?.items.length === 2')
    await b.ev('__held.run(0.2)'); await b.tap(450, 20); await b.ev('__held.run(0.5)')
    ok(drawn && await b.ev("__held.made === 1 && __held.running && document.getElementById('sound') === null") && b.errors.length === 0, 'without the button, the farm is drawn and heard', b.errors.join(' | '))
    await b.close(); print()
  },

  async beside () {
    const { ok, print } = lines('beside'), has = (all, some) => some.every((s) => all.some((d) => Math.abs(d - s) < 0.001))
    await Promise.all([
      (async () => {
        const b = await browser('beside', WATCH)
        await b.open('/'); await b.until('window.__farm?.items.length === 2'); await b.tap(450, 20); await b.until('__w.back === 4')
        const begun = await b.ev('({ ...__w })') ?? {}
        ok(begun.made?.length === 1 && begun.made[0].join() === '/sound.js,module' && begun.asked.join() === 'noise,farAir,owl 0,owl 1', 'one worker, the page\'s own sound.js, asked at the first tap for the night', begun.asked?.join(', '))
        await b.ev('__w.sines = 0'); await b.ev(REPLAY); await b.until(`__w.started.filter((d) => d > 2).length >= ${LENGTHS.length + 1}`)
        const played = await b.ev('({ ...__w })') ?? {}
        ok(played.asked?.slice(4).join() === 'fall 1.8,crack 2.2,hatch 0,grow 0 -1' && has(played.started, LENGTHS), "a replay's sounds asked of it, and each heard", played.asked?.slice(4).join(', '))
        const same = await b.ev(`(async () => { const { LONG, beside } = (await import('/sound.js?again')).recipes, draws = beside(), out = []; __w.sines = 0
          for (const [name, ...args] of [['farAir'], ['owl', 0], ['owl', 1], ['fall', 1.8], ['burst', 1.3], ['lie'], ['crack', 2.2], ['hatch'], ['grow', 0, 3], ['grow', 0, -1]]) {
            const before = __w.sines, theirs = await draws(name, ...args), between = __w.sines - before, ours = LONG[name](...args), drawn = __w.sines - before - between
            out.push({ name, same: theirs.length === ours.length && theirs.every((d, s) => d.length === ours[s].length && d.every((v, i) => v === ours[s][i])), between, drawn })
          } return out })()`) ?? []
        ok(same.length === 10 && same.every((s) => s.same), 'each comes back as the page would draw it, sample for sample', same.filter((s) => !s.same).map((s) => s.name).join(', '))
        const page = same.reduce((a, s) => a + s.between, 0), whole = same.reduce((a, s) => a + s.drawn, 0)
        ok(played.sines < 0.1 * whole && page < 0.1 * whole, 'and the page draws none of it', `${played.sines + page} sines worked out by the page, its frames' own; ${whole} in the sounds`)
        ok(b.errors.length === 0, 'no error', b.errors.join(' | '))
        await b.close()
      })(),
      (async () => {
        const b = await browser('failing', FAILING)
        await b.open('/'); await b.until('window.__farm?.items.length === 2'); await b.tap(450, 20); await b.ev(REPLAY)
        ok(await b.until(`__w.started.filter((d) => d > 2).length >= ${LENGTHS.length + 1}`) && has(await b.ev('__w.started'), [5, ...LENGTHS]) && b.errors.length === 0, 'where a worker fails, the page draws them, and they are heard', b.errors.join(' | '))
        await b.close()
      })(),
    ])
    print()
  },
}
const wanted = process.argv.slice(2).filter((a) => PARTS[a])
await Promise.all((wanted.length ? wanted : Object.keys(PARTS)).map((k) => PARTS[k]()))
server.close(); server.closeAllConnections(); rmSync(tmp, { recursive: true, force: true })
console.log(`${failed ? '❌' : '✅'}  ${passed} passed, ${failed} failed  [the farm's sound]`)
process.exit(failed ? 1 : 0)
