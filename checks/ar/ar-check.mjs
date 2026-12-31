// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The AR page (site/game/ar), driven in headless Chromium by a phone's touch, with a pretend camera and microphone and a
// pretend AR session. First, offline, that it fetches just the scripts it runs; then five parts, all at once:
//   doors   the ways in: the button on the 3D view of one's own bird, and none on the farm; no bird in the link, no camera,
//           no microphone, another app's view
//   clips   filming: a clip whole, saved by itself, saved again and shared; Back asking first
//   left    a clip left behind by a page that went, offered on the next visit; an iPhone's way
//   moves   the bird whole in the view as it comes, its moves, its shadow kept to it
//   ar      into AR and out again, by three.js's own code: the layer it draws in, the table, a clip made there
// The farm is farm.php run by php -S on the answers farm-check/ recorded. Needs chromium, php and ffmpeg.
// usage: node ar-check.mjs [part ...]      all five, or those named; pictures and clips are kept with KEEP=<folder>
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createServer as listenAt } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, extname, join, normalize, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = resolve(HERE, '../../site/game'), AR = join(GAME, 'ar')
const FARM = resolve(HERE, '../farm-check')
const tmp = mkdtempSync(join(tmpdir(), 'ar-check-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failed = 0, passed = 0
const lines = (title) => {
  const out = []
  return { ok: (c, what, note = '') => { c ? passed++ : failed++; out.push(`  ${c ? '✓' : '✗'} ${what}${note !== '' ? `: ${note}` : ''}`) }, print: () => console.log([title, ...out].join('\n')) }
}

// ---- the page's own files ----
{
  const { ok, print } = lines('the page')
  const page = readFileSync(join(AR, 'index.html'), 'utf8')
  const DRAW = ['three.js', 'shapes.js', 'lowpoly.js', 'looks.js'].map((f) => `../draw-copy/${f}`)
  const classic = [...page.matchAll(/<script defer src="([^"]+)"><\/script>/g)].map((m) => m[1])
  ok(classic.join() === DRAW.join(), "it draws with the farm's copies of the genesis's drawing code, in order")
  const entry = /<script type="module" src="([^"]+)"><\/script>/.exec(page)?.[1] ?? '', reached = new Map(), stack = [[join(AR, 'ar.js'), entry]]
  while (stack.length) {
    const [f, url] = stack.pop()
    if (reached.has(f)) { if (reached.get(f) !== url) ok(false, `${relative(AR, f)} is fetched as ${reached.get(f)} and as ${url}`); continue }
    reached.set(f, url)
    for (const m of readFileSync(f, 'utf8').matchAll(/(?:^|\n)\s*import\s[^'"]*?from\s*['"](\.[^'"]+)['"]/g))
      stack.push([resolve(dirname(f), m[1].replace(/\?.*$/, '')), m[1].replace(/^\.\//, '')])
  }
  const preloaded = [...page.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]).sort()
  ok(preloaded.join() === [...reached.values()].sort().join() && page.indexOf(entry + '"></script>') > page.lastIndexOf('defer src='),
    'it fetches every script it runs as it loads, and no other', preloaded.join(', '))
  ok([...reached.keys()].every((f) => dirname(f) === AR), 'its scripts are its own')
  const ours = readFileSync(join(AR, 'ar.js'), 'utf8'), farm = readFileSync(join(GAME, 'home.js'), 'utf8')
  const inApp = (s) => /const inApp = [\s\S]*?Safari\\\/\/\.test\(ua\)\)/.exec(s)?.[0].replace(/\s+/g, ' ')
  ok(inApp(ours) != null && inApp(ours) === inApp(farm), "it knows another app's view by the farm's own test")
  for (const line of ['const fromHex = (h) => Uint8Array.from((h.match(/../g) ?? []).map((b) => parseInt(b, 16)))', 'Math.max(0, Math.min(21, numberOf(token.stage)))', '{ ...TRAITS, ...looksOf(token.traits) }'])
    ok(ours.includes(line) && farm.includes(line), `it reads a bird as the farm does: ${line.slice(0, 60)}`)
  print()
}

// ---- the site: the game's files, and farm.php on its recorded answers. The two pages' own scripts are served with a
// line more, which hands the check what they hold ----
const port = () => new Promise((r) => { const s = listenAt().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)) }) })
const phpAt = await port()
const php = spawn('php', ['-n', '-S', `127.0.0.1:${phpAt}`, join(FARM, 'router.php')], { cwd: GAME, stdio: 'ignore', env: { ...process.env, FARM_DATA: tmp, FARM_ANSWERS: join(FARM, 'farm-answers.json') } })
const SEEN = {
  '/ar/ar.js': `;window.__t = { bird, it, camera, view, size, table, sun, scene, renderer, clips, sound, cam, canvas, tableAt, STUDIO,
    get ar () { return ar }, get session () { return session }, get picture () { return picture } }`,
  '/home.js': `;window.__farm = { items, choose, walkTo, me }`,
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp' }
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html'
  try {
    if (p === '/farm.php') {
      const chunks = []; for await (const c of req) chunks.push(c)
      const r = await fetch(`http://127.0.0.1:${phpAt}/farm.php`, { method: req.method, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined, headers: { 'content-type': req.headers['content-type'] ?? 'text/plain' } })
      res.writeHead(r.status, { 'content-type': r.headers.get('content-type') ?? 'application/json' }); res.end(Buffer.from(await r.arrayBuffer())); return
    }
    const body = readFileSync(join(GAME, p))
    res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }); res.end(SEEN[p] ? body + SEEN[p] : body)
  } catch { res.writeHead(404); res.end() }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const SITE = `http://127.0.0.1:${server.address().port}/`

// the recorded farm's own bird and egg, by the first part of their scripts; the bird at any stage
const FIELDS = 350, PHASE = 2 * (34 + 33 + 9 + 6 + 1), STAGE = PHASE + 2 + 18 + 2
const scripts = [...new Set(readFileSync(join(FARM, 'farm-answers.json'), 'utf8').match(/2102[0-9a-f]{64}20[0-9a-f]{64}08[0-9a-f]{16}05[0-9a-f]{10}010[12]08[0-9a-f]{16}01[0-9a-f]{2}02[0-9a-f]{4}2103[0-9a-f]{64}2a[0-9a-f]{84}/g) ?? [])]
const bird = scripts.find((s) => s.slice(PHASE, PHASE + 2) === '02'), egg = scripts.find((s) => s.slice(PHASE, PHASE + 2) === '01')
if (!bird || !egg || bird.length !== FIELDS) { console.log('✗ no recorded bird and egg found in farm-answers.json'); process.exit(1) }
const at = (stage) => bird.slice(0, STAGE) + stage.toString(16).padStart(2, '0') + bird.slice(STAGE + 2)

// ---- a browser of its own for each part ----
const PHONE = [443, 833] // an Android phone's view in Chrome
async function browser (name, { before = '', agent = '' } = {}) {
  const profile = join(tmp, name), downloads = join(tmp, `${name}-downloads`); mkdirSync(downloads)
  const chrome = spawn('/usr/bin/chromium', ['--headless', '--no-sandbox', '--hide-scrollbars', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--mute-audio', '--window-size=1300,900', 'about:blank'], { stdio: 'ignore' })
  let devtools = null
  for (let i = 0; i < 150 && devtools == null; i++) { await sleep(100); const f = join(profile, 'DevToolsActivePort'); if (existsSync(f)) devtools = readFileSync(f, 'utf8').split('\n')[0] }
  const tab = await (await fetch(`http://127.0.0.1:${devtools}/json/new?about:blank`, { method: 'PUT' })).json()
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r })
  let id = 0; const pending = new Map(), errors = [], dialogs = [], downs = [], names = new Map()
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data)
    if (d.id) { pending.get(d.id)?.(d.result ?? { error: d.error }); pending.delete(d.id) }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text)
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' '))
    // each file saved, once it is whole, as [its name, its size]: a second of one name takes the place of the first here
    if (d.method === 'Browser.downloadWillBegin') names.set(d.params.guid, d.params.suggestedFilename)
    if (d.method === 'Browser.downloadProgress' && d.params.state === 'completed') downs.push([names.get(d.params.guid), d.params.receivedBytes])
    if (d.method === 'Page.javascriptDialogOpening') { dialogs.push(d.params.type); send('Page.handleJavaScriptDialog', { accept: true }) }
  }
  const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) errors.push(`${expression.slice(0, 80)}: ${r.exceptionDetails.exception?.description}`); return r.result?.value }
  const until = async (expression, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (await ev(`!!(${expression})`)) return true; return false }
  const screen = ([width, height]) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true })
  for (const m of ['Runtime.enable', 'Page.enable']) await send(m)
  await screen(PHONE); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, eventsEnabled: true })
  if (agent) await send('Emulation.setUserAgentOverride', { userAgent: agent, platform: /iPhone/.test(agent) ? 'iPhone' : 'Linux armv8l' })
  // a page before any page, so Back has somewhere to go
  await send('Page.navigate', { url: `${SITE}favicon.svg` })
  let script = null
  const inject = async (source) => { if (script) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script }); script = source ? (await send('Page.addScriptToEvaluateOnNewDocument', { source })).identifier : null }
  if (before) await inject(before)
  const touch = (type, touchPoints) => send('Input.dispatchTouchEvent', { type, touchPoints })
  const tap = async (x, y) => { await touch('touchStart', [{ x, y }]); await touch('touchEnd', []) }
  const b = {
    ev, until, send, errors, dialogs, downs, downloads, screen, inject, tap,
    go: async (url) => { await send('Page.navigate', { url }) },
    // the AR page, new each time, with a bird: open, its camera on
    open: async (script, camera = true) => {
      await send('Page.navigate', { url: `${SITE}favicon.svg` }); await until("location.pathname === '/favicon.svg'")
      await send('Page.navigate', { url: `${SITE}ar/#script=${script}` })
      await until('window.__t', 15000); if (camera) { await until('__t.picture && __t.sound.mic'); await sleep(150) }
    },
    press: async (what) => {
      const where = await ev(`(() => { const e = document.querySelector(${JSON.stringify(what.startsWith('.') ? what : `#${what}`)}); if (!e || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`)
      if (where) await tap(...where); else errors.push(`no ${what} to press`)
      return where != null
    },
    pinch: async (x, y, from, to) => {
      const two = (d) => [{ x: x - d / 2, y, id: 1 }, { x: x + d / 2, y, id: 2 }]
      await touch('touchStart', two(from))
      for (let k = 1; k <= 10; k++) { await touch('touchMove', two(from + (to - from) * k / 10)); await sleep(16) }
      await touch('touchEnd', [])
    },
    line: () => ev("document.getElementById('line').textContent"),
    says: (re, ms) => until(`${re}.test(document.getElementById('line').textContent)`, ms),
    word: (what) => ev(`(() => { const e = document.getElementById('${what}'); return e.offsetParent ? e.lastChild.textContent : '' })()`),
    // the words on Save and Share, those that are there
    pair: async () => (await Promise.all(['save', 'share'].map(b.word))).filter(Boolean).join(' · '),
    where: () => ev('location.pathname'),
    // the phone's own Back: the browser skips entries a page added without a touch, where a jump in the history does not
    back: async () => { for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, modifiers: 1, key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37, nativeVirtualKeyCode: 37 }); await sleep(350) },
    // a press on a button, and what it saves
    saves: async (what) => { const n = downs.length; await b.press(what); for (const end = Date.now() + 6000; Date.now() < end && downs.length === n; await sleep(40)); await sleep(120); return downs.slice(n) },
    // a clip of so many seconds, stopped
    film: async (secs) => { await b.press('rec'); await until(`__t.clips.seconds > ${secs}`); await b.press('rec'); await until('!__t.clips.recording'); await sleep(300) },
    // the clips saved to its Downloads, whole
    saved: () => readdirSync(downloads).filter((f) => /^foenxyz-.*\.(mp4|webm)$/.test(f)).sort(),
    savedUntil: async (n) => { for (const end = Date.now() + 6000; Date.now() < end && b.saved().length < n; await sleep(50)); return b.saved() },
    shot: async (file) => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(tmp, file), Buffer.from(s.data, 'base64')) },
    close: () => { ws.close(); chrome.kill() },
  }
  return b
}
const near = (a, b, e = 1e-6) => a != null && b != null && [a].flat().every((x, i) => Math.abs(x - [b].flat()[i]) < e)
const NAME = /^foenxyz-\d{8}-\d{6}\.(mp4|webm)$/
const probe = (file) => {
  const s = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,duration,start_time', '-of', 'json', file]).stdout.toString() || '{}').streams ?? []
  return { picture: s.find((x) => x.codec_type === 'video'), sound: s.find((x) => x.codec_type === 'audio') }
}
// the times of a clip's keyframes, and its end
const keyframes = (file) => {
  const rows = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time,flags', '-of', 'csv=p=0', file]).stdout.toString().trim().split('\n').map((l) => l.split(','))
  return [...rows.filter(([, f]) => f?.startsWith('K')).map(([t]) => Number(t)), Number(rows.at(-1)[0])]
}
// the loudest moment of a clip's sound between two times, in decibels
const loudest = (file, from, to) => Number(/max_volume: (-?[\d.]+|-inf)/.exec(spawnSync('ffmpeg', ['-i', file, '-af', `atrim=${from}:${to},volumedetect`, '-vn', '-f', 'null', '-']).stderr.toString())?.[1].replace('-inf', '-99') ?? NaN)
// a phone that shares files: what is shared is kept
const SHARES = `window.__shared = []; navigator.canShare = () => true; navigator.share = async (d) => { if (window.__cancel) throw new DOMException('', 'AbortError'); __shared.push([d.files[0].name, d.files[0].size]) }`

const parts = {
  async doors ({ ok }) {
    const b = await browser('doors')
    // the farm: an egg tapped, and a bird
    await b.go(SITE); await b.until('window.__farm?.items.length', 20000)
    const menu = async (kind) => {
      await b.ev(`(() => { const it = __farm.items.find((i) => i.kind === '${kind}'), s = it.standFrom(__farm.me); Object.assign(__farm.me, s); __farm.walkTo(s.x, s.z, it.look); __farm.choose(it) })()`)
      await b.until(`document.querySelector('.tag:not([hidden]) .menu')`, 12000)
      return b.ev(`[...document.querySelectorAll('.tag:not([hidden]) .menu > *')].map((e) => e.textContent)`)
    }
    const eggs = await menu('egg'), birds = await menu('bird')
    ok(eggs?.join() === '▶ Burst,🧬 DNA scan' && birds?.slice(0, 3).join() === '▶ Burst and hatch,▶ Hatch to now,🧬 DNA scan' && !(await b.ev(`[...document.querySelectorAll('.menu a')].some((a) => a.pathname.startsWith('/ar'))`)),
      "the farm: no menu leads here, an egg's or a bird's", [eggs, birds].map((m) => m?.join(' · ')).join(' / '))
    const its = await b.ev(`(() => { const it = __farm.items.find((i) => i.kind === 'bird'); return { script: it.r.lockHex, stage: it.stage, traits: JSON.stringify(it.traits) } })()`)
    // that bird as its owner has it: its 3D view, moved to from an egg of theirs the wallet opened it on; its button pressed
    const shows = (what) => b.until(`location.pathname === '/pet/' && document.readyState === 'complete' && document.getElementById('what')?.textContent.startsWith('${what}')`, 15000)
    await b.go(`${SITE}pet/#script=${egg}&script=${its.script.slice(0, FIELDS)}&at=0`); await shows('Egg'); await b.press('after'); await shows('Phoenix')
    await b.press('ar'); await b.until('window.__t', 15000)
    ok((await b.where()) === '/ar/' && (await b.ev('location.hash')) === `#script=${its.script.slice(0, FIELDS)}`, "📷 AR on the 3D view of one's own bird opens the AR page with that bird in the link")
    ok((await b.ev('__t.bird.stage')) === its.stage, 'it stands there at its own stage', `stage ${its.stage}`)
    ok((await b.ev(`JSON.stringify({ ...FOEN.genesis.TRAITS, ...FOEN.genesis.looksOf(FOEN.genesis.fieldsOf(Uint8Array.from('${its.script}'.match(/../g), (x) => parseInt(x, 16))).traits) })`)) === its.traits, 'with its own traits')
    ok(await b.until('__t.picture && __t.scene.background === __t.picture && __t.cam.videoWidth > 0'), 'the camera opens by itself, its picture behind the bird')
    ok(await b.says('/^Tap the table to make it walk/'), 'and says what to do', await b.line())
    await b.back(); const back = await shows('Phoenix'); await b.ev('window.__was = true, location.reload()'); await b.until('!window.__was')
    ok(back && (await shows('Phoenix')) && (await b.ev('location.hash')).endsWith('&at=1'), 'Back returns to its 3D view, and to that bird even where the page is loaded anew')
    // no bird
    for (const [what, link] of [['no bird', ''], ['an egg', `#script=${egg}`], ['half a bird', `#script=${bird.slice(0, 300)}`], ['nonsense', '#script=zz']]) {
      await b.go(`${SITE}favicon.svg`); await b.until("location.pathname === '/favicon.svg'"); await b.go(`${SITE}ar/${link}`)
      ok(await b.until("location.pathname === '/'", 8000), `${what} in the link: on to the farm`)
    }
    // the camera refused, then allowed; none at all; no microphone; another app's view
    const refuse = (name) => `const was = navigator.mediaDevices?.getUserMedia.bind(navigator.mediaDevices); window.__no = true
      if (was) navigator.mediaDevices.getUserMedia = (w) => window.__no ? Promise.reject(new DOMException('for the check', '${name}')) : was(w)`
    await b.inject(refuse('NotAllowedError')); await b.open(bird, false)
    ok((await b.says('/The camera is off\\. Allow it for foen\\.xyz, then tap 📷 Open camera/')) && (await b.word('open')) === 'Open camera', 'the camera refused: it says how to open it, with a button', await b.line())
    ok(await b.ev('__t.scene.background === __t.STUDIO && __t.it.visible'), 'the bird stands there without it')
    await b.ev('window.__no = false'); await b.press('open')
    ok((await b.until('__t.scene.background === __t.picture && __t.sound.mic')) && (await b.word('open')) === '', '📷 Open camera opens it, and the microphone')
    await b.inject(refuse('NotFoundError')); await b.open(bird, false)
    ok((await b.says('/No camera here\\. On a phone it stands on your own table/')) && (await b.word('open')) === '' && (await b.ev("!document.getElementById('rec').disabled")), 'no camera: it says so, and still films', await b.line())
    await b.film(1)
    ok((await b.pair()) === 'Save' && b.downs.length === 1, 'in a browser that shares no files, a clip has ⬇ Save alone', await b.pair())
    await b.inject(`const was = navigator.mediaDevices?.getUserMedia.bind(navigator.mediaDevices); if (was) navigator.mediaDevices.getUserMedia = (w) => w.audio ? Promise.reject(new DOMException('', 'NotAllowedError')) : was(w)`)
    await b.open(bird, false)
    ok((await b.until('__t.scene.background === __t.picture')) && (await b.word('mute')) === '' && (await b.ev('__t.sound.tracks().length')) === 1, 'no microphone: the camera alone, and the bird still heard in the clip')
    await b.inject(refuse('NotAllowedError'))
    await b.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 16; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/159.0.0.0 Mobile Safari/537.36 Instagram 361.0' })
    await b.open(bird, false); ok(await b.says('/open this page in your phone’s browser/'), "inside another app with no camera: it says to open the phone's browser", await b.line())
    return b
  },

  async clips ({ ok }) {
    const b = await browser('clips', { before: SHARES })
    await b.open(bird)
    const low = await b.ev("Math.max(...[...document.querySelectorAll('button, input')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect().bottom)) / innerHeight")
    ok(low < 0.5, 'every button and slider is in the top half, away from Back', `the lowest ends ${Math.round(low * 100)}% down`)
    ok((await b.word('rec')) === 'Record' && (await b.word('mute')) === 'Mute camera' && (await b.pair()) === '', 'Record and Mute camera, and no Save or Share before there is a clip')
    await b.pinch(215, 600, 100, 200); const zoomed = await b.ev('__t.camera.zoom')
    ok(Math.abs(zoomed - 2) < 0.15 && /^Zoom 2/.test(await b.line()), 'a pinch zooms the view', `${zoomed.toFixed(2)}×`)
    await b.pinch(215, 600, 200, 100); ok(Math.abs(await b.ev('__t.camera.zoom') - 1) < 0.05, 'and back')
    // a clip: the bird chirps, the camera is muted for a while, and it saves itself
    const ratio = await b.ev('__t.renderer.getPixelRatio()')
    await b.press('rec'); const t0 = Date.now(), t = () => (Date.now() - t0) / 1000
    await b.until("__t.clips.recording"); await sleep(100)
    ok(await b.ev('Math.abs(__t.canvas.width - 1080) <= 1'), 'recording draws the view so that the clip is 1080 wide', `${await b.ev('__t.canvas.width')}×${await b.ev('__t.canvas.height')}`)
    ok(await b.ev('history.state?.guard === true'), 'and puts an entry of its own under Back')
    await sleep(1700); await b.press('mute'); const muted = t()
    ok((await b.word('mute')) === 'Unmute', 'Mute camera turns to Unmute')
    await sleep(1900); const word = await b.word('rec'); await b.press('mute'); const heard = t()
    ok(/^Stop 0:0[3-5]$/.test(word), 'the button counts the seconds', word)
    await sleep(1700); await b.press('chirp'); await sleep(500); await b.press('rec'); const end = t()
    const [first] = await b.savedUntil(1)
    ok(NAME.test(first ?? ''), 'the clip saves itself to Downloads once it stops', first)
    ok((await b.says('/^Saved to Downloads:\\nfoenxyz-/')) && (await b.line()).endsWith(first), 'and says its name')
    ok((await b.ev('__t.renderer.getPixelRatio()')) === ratio, 'the view is drawn as before again')
    const clip = join(b.downloads, first ?? 'none'), { picture, sound } = probe(clip)
    ok(picture?.width === 1080 && picture?.height === 1920, 'it is 1080 by 1920', `${picture?.width}×${picture?.height}`)
    ok(sound != null && Math.abs(picture.duration - sound.duration) < 0.4 && Math.abs(picture.duration - end) < 0.8, 'its picture and its sound are as long as it was filmed', `${Number(picture?.duration).toFixed(1)} s and ${Number(sound?.duration).toFixed(1)} s of ${end.toFixed(1)} s`)
    const keys = keyframes(clip)
    ok(keys.length > 2 && keys.slice(1).every((t, i) => t - keys[i] < 2.5), 'a keyframe every two seconds, for the clip to be kept by as it records', `${keys.slice(0, -1).map((t) => t.toFixed(1)).join(', ')} of ${keys.at(-1).toFixed(1)} s`)
    const loud = [loudest(clip, 0.2, muted), loudest(clip, muted + 0.4, heard - 0.1), loudest(clip, heard + 0.2, end)]
    ok(loud[0] > -40 && loud[1] < -60 && loud[2] > -40, "the camera's sound is in it, and not while muted", `${loud.map((d) => `${d} dB`).join(', ')}`)
    // sharing it, and saving it again; Back, now that it is saved
    ok((await b.pair()) === 'Save · Share', '⬇ Save and 📤 Share are there now', await b.pair())
    await b.press('share'); await sleep(150)
    ok((await b.ev('__shared.join()')) === b.downs.join() && (await b.pair()) === 'Save · Share', '📤 shares that clip', await b.ev('__shared.join()'))
    await b.pinch(215, 600, 100, 150); const other = await b.line(), again = await b.saves('save')
    ok(again.length === 1 && again.join() === b.downs[0].join() && (await b.pair()) === 'Save · Share', '⬇ saves it once more, whole', again.join())
    ok(/^Zoom/.test(other) && (await b.line()) === `Saved to Downloads:\n${first}`, 'and says so')
    await b.back(); ok((await b.where()) === '/favicon.svg' && b.dialogs.length === 0, 'saved, one Back leaves with no question')
    await b.open(bird); await sleep(300); ok((await b.pair()) === '', 'opened again, a saved clip is not offered')
    // Back while it records
    await b.press('rec'); await sleep(1300); await b.back()
    ok((await b.where()) === '/ar/' && (await b.ev("document.getElementById('leave').offsetParent != null && /still recording/.test(document.getElementById('why').textContent)")), 'Back while it records asks first')
    await b.press('stay'); await sleep(100)
    ok(await b.ev("history.state?.guard === true && document.getElementById('leave').hidden && __t.clips.recording"), 'Stay stays, still recording')
    await b.back(); await b.back()
    ok((await b.where()) === '/favicon.svg' && b.dialogs.length === 0, 'Back twice leaves')
    // a page out of sight ends its clip; a reload while recording asks
    await b.open(bird); const n = b.downs.length; await b.press('rec'); await sleep(1300)
    await b.ev("Object.defineProperty(document, 'hidden', { value: true, configurable: true }), document.dispatchEvent(new Event('visibilitychange'))")
    ok((await b.until('!__t.clips.recording')) && (await sleep(400), b.downs.length === n + 1), 'a page out of sight ends its clip, and saves it')
    await b.ev('delete document.hidden'); await b.press('rec'); await sleep(1300); b.dialogs.length = 0
    b.ev('location.reload()'); await sleep(900); ok(b.dialogs.includes('beforeunload'), 'a reload while it records asks first')
    return b
  },

  async left ({ ok }) {
    const b = await browser('left', { before: SHARES }), offered = () => b.until("document.getElementById('save').offsetParent")
    // a page gone while it records, by Back twice; the next visit
    const goes = async (ms) => { await b.press('rec'); await sleep(ms); const secs = await b.ev('__t.clips.seconds'); await b.back(); await b.back(); await b.open(bird); return secs }
    await b.open(bird); const filmed = await goes(3000); await offered()
    ok((await b.pair()) === 'Save last clip' && b.downs.length === 0, 'the clip it left is offered on the next visit', await b.pair())
    ok(!(await b.ev('__t.clips.unsaved')), 'and does not hold anyone back')
    // another filmed with that one still there: the buttons are the new one's, and stay so
    await b.film(1); const fresh = b.downs[0] ?? [], pairs = [await b.pair()], copy = await b.saves('save'); pairs.push(await b.pair())
    await b.press('share'); await sleep(150); const sent = await b.ev('__shared.join()'); pairs.push(await b.pair())
    ok(NAME.test(fresh[0]) && copy.join() === fresh.join() && sent === fresh.join() && pairs.every((p) => p === 'Save · Share'), 'one filmed before that is saved has the buttons to itself', [...pairs, sent].join(', '))
    await b.open(bird); await offered(); ok((await b.pair()) === 'Save last clip', 'and the one left behind is offered again next time')
    const last = await b.saves('save'), left = probe(join(b.downloads, last[0]?.[0] ?? 'none'))
    ok(last.length === 1 && last[0][0] < fresh[0] && left.picture?.width === 1080 && Number(left.picture?.duration) > filmed - 2.7, 'a tap saves it, whole but for its last two seconds or so', `${Number(left.picture?.duration).toFixed(1)} s of ${filmed.toFixed(1)} s`)
    ok((await b.pair()) === 'Save · Share', 'then it can be shared too', await b.pair())
    await b.open(bird); await sleep(300); ok((await b.pair()) === '', 'and it is not offered again')
    await goes(900); await sleep(300)
    ok((await b.pair()) === '', 'nor is one left in its first second, with no picture in it yet')
    // an iPhone or iPad: only the share sheet leads to the photos, so nothing saves itself there: a clip waits for a button
    await b.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1', platform: 'iPhone' })
    await b.open(bird); await goes(3000); await offered(); const n = b.downs.length
    ok((await b.pair()) === 'Save last clip · Share', 'an iPhone: a clip left behind has both buttons', await b.pair())
    // the browser's own copy goes a minute after a clip is saved, with the page still open: gone already, the clip is whole
    await b.ev("new Promise((ok) => { indexedDB.open('foenxyz-ar').onsuccess = (e) => { const d = e.target.result, t = d.transaction('clips', 'readwrite'); t.objectStore('clips').clear(); t.oncomplete = () => { d.close(); ok() } } })")
    const kept = probe(join(b.downloads, (await b.saves('save'))[0]?.[0] ?? 'none'))
    ok(kept.picture?.width === 1080 && Number(kept.picture?.duration) > 0.9 && (await b.pair()) === 'Save · Share', "it is saved whole, though the browser's own copy is gone", `${Number(kept.picture?.duration).toFixed(1)} s`)
    await b.film(1); const KEEP = 'Clip ready. Save or share it to keep it.'
    ok(b.downs.length === n + 1 && (await b.pair()) === 'Save · Share' && (await b.ev('__t.clips.unsaved')), 'a clip made there is not saved by itself: it waits, with both')
    ok((await b.line()) === KEEP, 'and the page says so', await b.line())
    await b.ev('window.__cancel = true'); await b.press('share'); await sleep(150); await b.back()
    ok((await b.where()) === '/ar/' && /isn’t saved yet/.test(await b.ev("document.getElementById('leave').offsetParent ? document.getElementById('why').textContent : ''")), 'till it is saved or shared, Back asks first')
    await b.press('stay'); await b.ev('window.__cancel = false'); await b.press('rec'); await b.until('__t.clips.seconds > 1'); const filming = await b.line()
    await b.press('rec'); await b.until('!__t.clips.recording'); await sleep(300); await b.press('share'); await sleep(200)
    ok((await b.ev('__shared.length')) === 1 && (await b.ev('__t.clips.unsaved')) && b.downs.length === n + 1, 'a second is shared, and the first still waits')
    ok(/^Tap the table/.test(filming) && (await b.line()) === KEEP, 'the line is gone while it records, and says so of the first again', `${filming} / ${await b.line()}`)
    const [waited] = (await b.saves('save'))[0] ?? [], second = await b.ev('__shared[0][0]')
    ok(NAME.test(waited ?? '') && waited < second && !(await b.ev('__t.clips.unsaved')), 'and is next: ⬇ saves it, and both are safe', `${waited}, then ${second}`)
    ok((await b.line()) === `Saved to Downloads:\n${waited}`, 'which it says')
    await b.film(1); const third = await b.line(); await b.press('share'); await sleep(200)
    ok(third === KEEP && /^Tap the table/.test(await b.line()) && !(await b.ev('__t.clips.unsaved')), 'a third is shared, and with none waiting the line is gone', await b.line())
    b.dialogs.length = 0; await b.back(); ok((await b.where()) === '/favicon.svg' && b.dialogs.length === 0, 'then one Back leaves with no question')
    return b
  },

  async moves ({ ok }) {
    const b = await browser('moves')
    // whole in the view below the buttons as it comes, at any stage, on any screen
    const box = `(() => { const v = new THREE.Vector3(); let x0 = 9, y0 = 9, x1 = -9, y1 = -9; __t.it.updateMatrixWorld(true)
      __t.it.traverse((m) => { const p = m.isMesh && m.geometry.attributes.position; for (let i = 0; p && i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).project(__t.camera)
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y) } })
      return [x0, y0, x1, y1, 1 - 2 * document.getElementById('top').getBoundingClientRect().bottom / innerHeight] })()`
    const seen = []
    for (const [name, screen] of [['upright', PHONE], ['small', [360, 640]], ['sideways', [833, 443]], ['desktop', [1280, 800]]]) {
      await b.screen(screen)
      for (const stage of [0, 21]) {
        await b.open(at(stage)); const [x0, y0, x1, y1, top] = await b.ev(box), whole = x0 > -0.97 && x1 < 0.97 && y0 > -0.99 && y1 < top + 0.02
        seen.push([whole, `${name}, stage ${stage}: ${((x1 - x0) / 2 * 100).toFixed(0)}% across`])
      }
    }
    ok(seen.every(([w]) => w), 'the bird stands whole below the buttons as it comes: a chick and a grown one, on four screens', seen.filter(([w]) => !w).map(([, s]) => s).join('; ') || seen.map(([, s]) => s).join('; '))
    await b.screen([360, 640]); await b.open(bird)
    const rows = await b.ev("[...document.querySelectorAll('.bar')].map((r) => { const t = [...r.children].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()); return [new Set(t.map((x) => Math.round(x.top))).size, Math.max(...t.map((x) => x.right))] })")
    ok(rows.every(([n, right]) => n === 1 && right <= 360), 'on a small phone each row of buttons is one line')
    // its moves, a young bird's and a grown one's
    const watch = (expr, ms) => b.ev(`new Promise((ok) => { const v = [], t0 = performance.now(), f = () => { v.push(${expr}); if (performance.now() - t0 < ${ms}) requestAnimationFrame(f); else ok([Math.min(...v), Math.max(...v)]) }; f() })`)
    const head = `(() => { let h = null; __t.it.traverse((m) => { if (m.isMesh && m.geometry.type === 'IcosahedronGeometry' && m.geometry.parameters?.radius === 0.24) h = m })
      const p = h.getWorldPosition(new THREE.Vector3()), f = __t.it.position; return Math.atan2(p.x - f.x, p.z - f.z) * 180 / Math.PI })()`
    const wings = 'Math.max(...__t.it.children[0].children[0].children.filter((c) => c.isGroup).map((c) => Math.abs(c.rotation.y)))', turned = '__t.it.rotation.y * 180 / Math.PI'
    const deg = (a) => ((a + 540) % 360) - 180, place = () => b.ev('__t.it.position.toArray()')
    await b.screen(PHONE)
    for (const [who, stage] of [['a chick', 0], ['a grown bird', 21]]) {
      // each frame of a walk: which way it goes, and how far off that its head points once it has turned that way
      await b.open(at(stage)); const from = await place(); await b.tap(330, 720)
      const walk = await b.ev(`new Promise((ok) => { const v = [], t0 = performance.now(), f = () => { v.push([...__t.it.position.toArray(), ${head}]); if (performance.now() - t0 < 1600) requestAnimationFrame(f); else ok(v) }; f() })`)
      const off = walk.slice(1).map((p, i) => [p[0] - walk[i][0], p[2] - walk[i][2], p[3]]).filter(([x, z]) => Math.hypot(x, z) > 1e-4).map(([x, z, h]) => deg(h - Math.atan2(x, z) * 180 / Math.PI))
      const turned1 = off.slice(-Math.ceil(off.length / 4))
      ok(!near(from, walk.at(-1), 0.01) && off.length > 12 && turned1.every((d) => Math.abs(d) < 8), `${who} walks head first`, `its head ${off[0]?.toFixed(0)}° off its way as it starts, ${turned1.at(-1)?.toFixed(1)}° at the end of ${off.length} frames`)
      const goal = await b.ev('__t.tableAt(330 / innerWidth * 2 - 1, 1 - 720 / innerHeight * 2).toArray()')
      const size = await b.ev('__t.it.scale.x'); await sleep(1500); const there = await place()
      ok(near([there[0], there[2]], [goal[0], goal[2]], 0.03 * size), 'to the spot that was tapped')
      const r0 = await b.ev(turned); await b.press('left'); const hop = await watch('__t.it.children[0].position.y', 420), left = (await b.ev(turned)) - r0
      ok(Math.abs(left - 60) < 1 && hop[1] > 0.03, '↺ hops and turns 60°', `${left.toFixed(1)}°`)
      await b.press('right'); await b.press('right'); await sleep(600); const right = (await b.ev(turned)) - r0
      ok(Math.abs(right + 60) < 1, '↻ twice, tapped quickly, turns 120° back', `${right.toFixed(1)}°`)
      await b.press('peck'); const lean = await watch('__t.it.children[0].rotation.z', 1000)
      ok(lean[0] < -0.5 && (await b.ev('__t.it.children[0].rotation.z')) === 0, '🌾 pecks, then stands upright', `${(-lean[0] * 57.3).toFixed(0)}° down`)
      await b.press('flap'); const open = await watch(wings, 1550)
      ok(open[1] > 0.3 && (await b.ev(wings)) === 0, '🪽 beats its wings, then folds them', `opened ${(open[1] * 57.3).toFixed(0)}°`)
      await b.press('chirp'); const tall = await watch('__t.it.children[0].children[0].scale.y / __t.it.children[0].children[0].scale.x', 350)
      ok(tall[1] - tall[0] > 0.05, '🎵 chirps, and shakes with it')
      await sleep(200) // its chirp over
      const still = await watch('__t.it.children[0].children[0].scale.y / __t.it.children[0].children[0].scale.x', 2300)
      ok(still[1] - still[0] > 0.004 && still[1] - still[0] < 0.02, 'left alone, it breathes')
    }
    // its size: the slider's, about its feet; the tilt; its shadow map holds it and its shadow, wings open, wherever it is
    const slide = (what, v) => b.ev(`(() => { const e = document.getElementById('${what}'); e.value = '${v}'; e.dispatchEvent(new Event('input')) })()`)
    const s0 = await b.ev('__t.it.scale.x'), p = await place(); await slide('size', 0.5)
    ok(near(await b.ev('__t.it.scale.x'), 2 * s0, 1e-6) && near(await place(), p), 'the size slider doubles it halfway along, where it stands')
    await slide('size', 0); const y0 = await b.ev('__t.camera.position.y'); await slide('tilt', 80)
    ok((await b.ev('__t.camera.position.y')) > y0 + 1, 'the tilt slider raises the view over the table'); await slide('tilt', 38)
    const inLight = `(() => { const lens = __t.sun.shadow.camera, v = new THREE.Vector3(), d = __t.sun.position.clone().sub(__t.sun.target.position), g = new THREE.Vector3(); let most = 0
      __t.it.updateMatrixWorld(true); lens.updateMatrixWorld(true); lens.matrixWorldInverse.copy(lens.matrixWorld).invert()
      __t.it.traverse((m) => { const p = m.isMesh && m.castShadow && m.geometry.attributes.position; for (let i = 0; p && i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)
        g.copy(v).addScaledVector(d, -v.y / d.y); for (const q of [v, g]) { q.project(lens); most = Math.max(most, Math.abs(q.x), Math.abs(q.y), Math.abs(q.z)) } } })
      return most })()`
    const most = []
    for (const [z, k] of [[0, 0], [-6, 1], [3, -1]]) {
      await b.ev(`__t.it.position.set(${z}, 0, ${z}), 1`); await slide('size', k); await b.ev('__t.it.children[0].children[0].userData.openWings(0.85, 1.25)'); await b.ev('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))')
      most.push(await b.ev(inLight))
    }
    ok(most.every((m) => m < 1 && m > 0.4), 'its shadow is drawn whole wherever it stands, big or small, its wings open', most.map((m) => m.toFixed(2)).join(', '))
    return b
  },

  async ar ({ ok }) {
    // AR stood in for, its frames run through three.js's own code: a phone's screen and lens, held over a table; the
    // table's point it points at (__hit), a tap's line of sight (__finger), and a camera picture with a colour in each
    // corner and a white bar down from the middle of its top. What the page has done by the time it asks, and the layer
    // three.js then makes, are kept
    const stand = `${SHARES}
      window.__asked = []; window.__made = []; window.__hit = null; window.__finger = null
      const SCREEN = [1080, 2031]
      window.XRWebGLLayer = class { constructor () { __made.push('XRWebGLLayer'); Object.assign(this, { framebufferWidth: SCREEN[0], framebufferHeight: SCREEN[1], framebuffer: null, getViewport: () => ({ x: 0, y: 0, width: SCREEN[0], height: SCREEN[1] }) }) } }
      window.XRWebGLBinding = class {
        constructor (session, gl) { this.gl = gl }
        createProjectionLayer () { __made.push('projection layer'); return { textureWidth: SCREEN[0], textureHeight: SCREEN[1] } }
        getCameraImage () {
          if (window.__image) return __image
          const gl = this.gl, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 108; c.height = 203
          for (const [x, y, colour] of [[0, 0, '#d02020'], [54, 0, '#20a020'], [0, 101, '#2040d0'], [54, 101, '#c0b020']]) { g.fillStyle = colour; g.fillRect(x, y, 54, 102) }
          g.fillStyle = '#fff'; g.fillRect(46, 0, 16, 20)
          window.__image = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, __image); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
          gl.bindTexture(gl.TEXTURE_2D, null)
          return __image
        }
      }
      if (!navigator.xr) Object.defineProperty(navigator, 'xr', { value: {} })
      WebGL2RenderingContext.prototype.makeXRCompatible = async () => {}
      navigator.xr.isSessionSupported = async () => true
      navigator.xr.requestSession = async (mode, wants) => {
        __asked.push({ mode, wants: [...wants.requiredFeatures, ...wants.optionalFeatures].join(), camera: __t.cam.srcObject?.getVideoTracks()[0]?.readyState ?? 'closed', active: navigator.userActivation.isActive })
        await new Promise((r) => setTimeout(r, 200))
        if (window.__refuse) throw new DOMException('refused, for the check', 'NotAllowedError')
        const s = new EventTarget(), lens = new THREE.PerspectiveCamera(66, SCREEN[0] / SCREEN[1], 0.01, 10)
        lens.lookAt(0.1, -0.5, -0.75); lens.updateMatrixWorld()
        const view = { eye: 'none', transform: { matrix: lens.matrixWorld.elements }, projectionMatrix: lens.projectionMatrix.elements, camera: window.__blind ? undefined : {} }
        const frame = { session: s, getViewerPose: () => ({ views: [view] }), getHitTestResults: () => (__hit ? [{ getPose: () => ({ transform: { position: { x: __hit[0], y: __hit[1], z: __hit[2] } } }) }] : []),
          getPose () { if (!__finger) return null; const m = new THREE.Object3D(); m.up.set(0, 1, 0); const eye = new THREE.Matrix4().lookAt(new THREE.Vector3(), new THREE.Vector3(...__finger), m.up); return { transform: { matrix: eye.elements } } } }
        let over = false
        Object.assign(s, { enabledFeatures: ['hit-test', 'dom-overlay', ...(window.__blind ? [] : ['camera-access'])], renderState: {}, inputSources: [], environmentBlendMode: 'alpha-blend',
          requestReferenceSpace: async () => { if (window.__broken) throw new Error('no space, for the check'); return {} }, requestHitTestSource: () => new Promise((ok) => { if (window.__stuck) window.__late = () => ok({}); else ok({}) }), updateRenderState () {},
          requestAnimationFrame: (cb) => requestAnimationFrame((t) => { if (!over) cb(t, frame) }), cancelAnimationFrame: (i) => cancelAnimationFrame(i),
          end: async () => { over = true; s.dispatchEvent(new Event('end')) } })
        window.__tap = () => s.dispatchEvent(Object.assign(new Event('select'), { frame, inputSource: { targetRaySpace: {} } }))
        return s
      }`
    const b = await browser('ar', { before: stand })
    await b.open(bird)
    const lens = '(__t.cam.srcObject?.getVideoTracks()[0]?.readyState ?? "closed")', place = () => b.ev('__t.it.position.toArray()'), scale = () => b.ev('__t.it.scale.x')
    const point = async (at) => { await b.ev(`__hit = ${JSON.stringify(at)}, 1`); await sleep(90) }, tap = async (at) => { await b.ev(`__finger = ${JSON.stringify(at ?? null)}, __tap(), 1`); await sleep(60) }
    const intoAR = async () => { await b.press('ar'); return b.until('__t.ar', 5000) }, outOfAR = () => b.until(`!__t.session && ${lens} === 'live' && __t.scene.background === __t.picture`, 6000)
    ok((await b.word('ar')) === 'True AR', '🌐 True AR is offered where the browser has it')
    // the view as it was, to compare after: zoomed a little, the bird walked off
    await b.pinch(215, 600, 100, 150); await b.tap(300, 700); await b.until('__t.it.position.x > 0.2'); await sleep(1300)
    const look = async () => ({ at: await place(), turned: await b.ev('__t.it.rotation.y'), lens: await b.ev('__t.camera.projectionMatrix.elements.join()'), eye: await b.ev('__t.camera.matrixWorld.elements.join()'), canvas: await b.ev('__t.canvas.width + "x" + __t.canvas.height + " " + __t.canvas.style.width') })
    const before = await look(), size0 = await scale()
    await b.press('ar'); await b.press('ar'); await b.until('__t.ar', 5000); await sleep(150)
    const asked = await b.ev('__asked')
    ok(asked.length === 1 && asked[0].camera === 'closed' && asked[0].active, "into AR: asked for once, on the tap, the page's own camera closed first", JSON.stringify(asked[0]))
    ok((await b.ev('__made.join()')) === 'XRWebGLLayer', 'three.js draws it in the older layer, the one every browser with AR has', await b.ev('__made.join()'))
    ok((await b.word('ar')) === 'Exit AR' && (await b.word('rec')) === 'Record' && (await b.ev("['tilting', 'open'].every((e) => !document.getElementById(e).offsetParent) && !document.querySelector('.mark').offsetParent")), 'there the button is ✕ Exit AR, and what AR has no use for is gone')
    ok((await b.ev('__t.scene.background')) === null && (await b.ev(lens)) === 'closed', "nothing of the page's own is drawn over the phone's camera")
    ok((await b.ev('!__t.it.visible')) && /Looking for the table/.test(await b.line()), 'the bird is out of sight till the table is found', await b.line())
    await b.ev('__t.ar.since -= 9000'); ok(await b.says('/No table found yet\\. .*tap Exit AR/'), 'no table for 8 seconds: it says what to do', await b.line())
    await point([0.2, -0.5, -0.8])
    ok((await b.ev('__t.it.visible')) && near(await place(), [0.2, -0.5, -0.8]) && near(await scale(), 0.1) && (await b.ev('__t.table.position.y')) === -0.5 && /Tap to set it down here/.test(await b.line()), 'found, it stands where the phone points, a real size', await b.line())
    await point([0.1, -0.5, -0.75]); ok(near(await place(), [0.1, -0.5, -0.75]), 'and follows it')
    await tap(); await point([0.4, -0.5, -0.6])
    ok(near(await place(), [0.1, -0.5, -0.75]) && /make it walk there/.test(await b.line()), 'a tap sets it down, and there it stays', await b.line())
    await b.ev("(() => { const e = document.getElementById('size'); e.value = '0.5'; e.dispatchEvent(new Event('input')) })()"); ok(near(await scale(), 0.2), 'the size slider doubles it there too')
    await tap([0.16, -0.5, -0.8]); await sleep(700)
    ok(near(await place(), [0.16, -0.5, -0.8], 0.006), 'a tap sends it walking to the spot under the finger', (await place()).map((v) => v.toFixed(2)).join(', '))
    // a clip made there
    await b.press('rec'); await b.until('__t.clips.recording && __t.clips.seconds > 1.2')
    const drawn = await b.ev(`(async () => {
      const c = __t.clips.canvas, g = c.getContext('2d'), frames = (n) => new Promise((ok) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f() })
      const at = (x, y) => [...g.getImageData(x, y, 1, 1).data.slice(0, 3)]
      const corners = [at(40, 40), at(c.width - 40, 40), at(40, c.height - 40), at(c.width - 40, c.height - 40)], url = c.toDataURL('image/jpeg', 0.9)
      const all = () => g.getImageData(0, 0, c.width, c.height).data, white = (y) => Math.min(...g.getImageData(c.width * 0.47, y, 1, 1).data) > 200
      let bar = 0; while (white(bar)) bar++
      // the bird alone, its glow and its shadow out of sight, by what changes when it goes too: the box it fills in the clip
      const glow = []; __t.it.traverse((m) => { if (m.visible && (m.isSprite || m.material?.blending === THREE.AdditiveBlending)) glow.push(m) })
      for (const m of [__t.table, ...glow]) m.visible = false
      await frames(4); const full = all(); __t.it.visible = false; await frames(4); const bare = all()
      for (const m of [__t.table, __t.it, ...glow]) m.visible = true
      const box = [9, 9, -9, -9], put = (b, x, y) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y) }
      for (let i = 0; i < bare.length; i += 4) if (Math.abs(bare[i] - full[i]) + Math.abs(bare[i + 1] - full[i + 1]) + Math.abs(bare[i + 2] - full[i + 2]) > 30) put(box, i / 4 % c.width / c.width, Math.floor(i / 4 / c.width) / c.height)
      // and the box the phone's own view has it in, the view cut to its middle in the clip's shape
      const eye = __t.renderer.xr.getCamera().cameras[0], should = [9, 9, -9, -9], v = new THREE.Vector3()
      __t.it.updateMatrixWorld(true)
      __t.it.traverse((m) => { const p = m.isMesh && !glow.includes(m) && m.geometry.attributes.position; for (let i = 0; p && i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(eye.matrixWorldInverse).applyMatrix4(eye.projectionMatrix); put(should, (v.x + 1) / 2, ((1 - v.y) / 2 * 2031 - (2031 - 1920) / 2) / 1920) } })
      return { size: c.width + '×' + c.height, corners, bar, box, should, url }
    })()`)
    ok(await b.ev('__t.scene.children.filter((c) => c.isMesh && c.visible).every((c) => c === __t.table)'), "and nothing of the clip's own drawing left over the view")
    writeFileSync(join(tmp, 'ar-clip.jpg'), Buffer.from(drawn.url.split(',')[1], 'base64'))
    const given = [[208, 32, 32], [32, 160, 32], [32, 64, 208], [192, 176, 32]]
    ok(drawn.size === '1080×1920' && near(drawn.corners.flat(), given.flat(), 2.5), "a clip in AR: 1080 by 1920, the phone's camera picture in it, the right way up, in its own colours", `${drawn.size}, corners ${drawn.corners.map((c) => c.join(' ')).join(', ')}`)
    // the bar ends 20 of the picture's 203 rows down; the clip leaves off the view's top 55.5 pixels
    ok(Math.abs(drawn.bar - (20 / 203 * 2031 - 55.5)) < 8, 'cut to its shape, not squeezed into it', `the white bar ends at ${drawn.bar}, for ${(20 / 203 * 2031 - 55.5).toFixed(0)}`)
    ok(near(drawn.box, drawn.should, 0.005), 'and the bird where the phone sees it', `${drawn.box.map((v) => v.toFixed(3)).join(' ')}, for ${drawn.should.map((v) => v.toFixed(3)).join(' ')}`)
    await b.press('rec')
    ok((await b.says('/Clip ready\\. It saves to Downloads when you exit AR/')) && b.saved().length === 0 && (await b.pair()) === '' && (await b.ev('__t.clips.unsaved')), 'it waits there, with no Save or Share: a phone asks nothing over AR', await b.line())
    // and out again
    await b.press('ar'); ok(await b.until('!__t.session', 3000), 'Exit AR leaves it'); const [name] = await b.savedUntil(1), film = probe(join(b.downloads, name ?? 'none'))
    ok(NAME.test(name ?? '') && film.picture?.width === 1080 && film.picture?.height === 1920 && film.sound != null, 'out of AR, the clip saves itself', name)
    ok((await b.says('/^Saved to Downloads/')) && (await b.pair()) === 'Save · Share', 'and has both its buttons', (await b.line()).replace('\n', ' '))
    ok((await outOfAR()) && (await b.ev('__t.cam.videoWidth > 0')), "the page's camera is open again, behind the bird")
    await sleep(150); const after = await look()
    ok((await b.word('ar')) === 'True AR' && near(after.at, before.at) && near(after.turned, before.turned) && near(await scale(), 2 * size0) && (await b.ev('__t.table.position.y')) === 0, 'the bird stands where it stood, the size as the slider has it')
    ok(after.lens === before.lens && after.eye === before.eye && after.canvas === before.canvas, "the view has its own lens, zoom and size again, not the phone's", after.canvas)
    // with a clip and AR the first row has all five buttons: how many lines they take, and the least room left at the
    // screen's sides, between two on a line, and beside a word in its button
    const fit = async (screen) => {
      await b.screen(screen); await b.until(`innerWidth === ${screen[0]}`); await sleep(100)
      return b.ev(`(() => { const all = [...document.querySelectorAll('.bar button')].filter((e) => e.offsetParent), box = (e) => e.getBoundingClientRect(), row = all.filter((e) => e.parentElement === document.querySelector('.bar'))
        const beside = all.flatMap((e, i) => { const next = all[i + 1]; return next && box(next).top === box(e).top ? [box(next).left - box(e).right] : [] })
        return { n: row.length, lines: new Set(row.map((e) => box(e).top)).size, side: Math.min(...all.flatMap((e) => [box(e).left, innerWidth - box(e).right])), beside: Math.min(...beside), word: Math.min(...all.flatMap((e) => [box(e.lastChild).left - box(e).left, box(e).right - box(e.lastChild).right])) } })()`)
    }
    const fits = []
    for (const [w, h, lines] of [[443, 833, 1], [360, 640, 1], [320, 568, 2], [833, 443, 1]]) { const f = await fit([w, h]); fits.push([f.n === 5 && f.lines === lines && f.side >= 5 && f.beside > 5.9 && f.word >= 3.9, `${w} wide: ${f.lines} line${f.lines > 1 ? 's' : ''}, ${f.side.toFixed(0)} at the sides, ${f.beside.toFixed(0)} between, ${f.word.toFixed(1)} beside a word`]) }
    ok(fits.every(([good]) => good), 'all five buttons fit, on one line from 360 wide, every word inside its own', fits.map(([, s]) => s).join('; '))
    await b.screen(PHONE); await sleep(100)
    // left by the phone's own Back while a clip records; no camera frames; AR refused, and broken
    await intoAR(); await b.press('rec'); await b.until('__t.clips.recording && __t.clips.seconds > 1.2'); await b.ev('__t.session.end(), 1')
    ok((await b.savedUntil(2)).length === 2 && (await outOfAR()), 'AR left while it films ends the clip and saves it')
    await b.ev('__blind = true'); await intoAR(); await point([0, -0.5, -0.8]); await tap()
    ok((await b.ev("document.getElementById('rec').disabled")) && /To film it, tap Exit AR/.test(await b.line()), 'a phone that gives AR no camera frames: Record is off, and it says where to film', await b.line())
    await b.press('ar'); await outOfAR(); ok(await b.ev("!document.getElementById('rec').disabled"), 'and there it is on again')
    // AR hides the phone's own Back, so its button must lead out from the start, even when nothing more comes of it
    await b.ev('__blind = false, __stuck = true'); await b.press('ar'); await b.until('__t.session', 3000); await sleep(100)
    ok((await b.word('ar')) === 'Exit AR' && (await b.ev("!__t.ar && !document.getElementById('ar').disabled")), 'AR stuck as it starts: ✕ Exit AR is there, and not greyed out')
    await b.press('ar'); ok((await outOfAR()) && (await b.word('ar')) === 'True AR' && (await b.ev("!document.getElementById('ar').disabled && __t.it.visible")), 'and leads back to the camera view, where AR can be tried again')
    await b.ev('__late(), 1'); await sleep(100); ok(await b.ev('!__t.ar && __t.it.visible'), 'what comes of it after that is let be')
    await b.ev('__stuck = false'); ok((await intoAR()) && (await b.press('ar')) && (await outOfAR()), 'and it then starts')
    for (const [what, flag] of [['refused', '__refuse'], ['broken', '__broken']]) {
      await b.ev(`__blind = false, ${flag} = true`); await b.press('ar')
      ok((await b.says('/True AR didn’t start here/')) && (await outOfAR()) && (await b.ev("!document.getElementById('ar').disabled && __t.it.visible && !__t.clips.unsaved")), `AR ${what}: it says so, and the camera view is back`, await b.line())
      await b.ev(`${flag} = false`)
    }
    return b
  },
}

const named = process.argv.slice(2).filter((p) => parts[p]), run = named.length ? named : Object.keys(parts)
const done = await Promise.allSettled(run.map(async (name) => {
  const out = lines(name), t0 = Date.now()
  let b = null
  try { b = await parts[name](out); out.ok(b.errors.length === 0, 'no errors on the way', b.errors.slice(0, 3).join(' | ')) } finally { b?.close(); out.print(); console.log(`  ${((Date.now() - t0) / 1000).toFixed(0)} s`) }
}))
for (const d of done) if (d.status === 'rejected') { failed++; console.log('✗', d.reason) }
console.log(`${failed ? '❌' : '✅'}  ${passed} passed, ${failed} failed  [foen.xyz/ar]`)
php.kill(); server.close(); await sleep(300)
if (process.env.KEEP) { mkdirSync(process.env.KEEP, { recursive: true }); for (const f of readdirSync(tmp)) if (/\.(jpg|png)$|-downloads$/.test(f)) cpSync(join(tmp, f), join(process.env.KEEP, f), { recursive: true }) }
rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
process.exit(failed ? 1 : 0)
