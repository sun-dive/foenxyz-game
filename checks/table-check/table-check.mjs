// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// Drives the table page in headless Chromium (fake camera and microphone, touch input, the browser's own Back) and
// checks: buttons at the top, pinch zoom, camera sound and its mute, Back asking first (by a jump in the history and by
// the browser's own Back key), the last clip kept, the moves (head first, hop and turn, peck, flap), the flash's glow,
// a whole life with no shader compiled, and AR started each way, with a browser's AR stood in for.
// Saves clip A (sync and sound, measured afterwards) and clip E (cut short by leaving) into <out>.
// usage: node table-check.mjs <out folder>; then bash measure.sh <out folder>/A.mp4
//        node table-check.mjs <out folder> clips    its first half alone, A to F (the clip and leaving), and
//        node table-check.mjs <out folder> moves    its second, G to L (the moves and AR), so both can run at once
//        node table-check.mjs <out folder> ar       L alone: AR started and left, in seconds
import { createServer } from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { join, extname, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../site/game', import.meta.url))
const OUT = process.argv[2], HALF = process.argv[3] ?? '' // which part to run: all of it, or 'clips', 'moves' or 'ar'
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' }
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
  if (p.endsWith('/')) p += 'index.html'
  try { const b = await readFile(join(ROOT, p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }); res.end(b) } catch { res.writeHead(404); res.end() }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const URL_ = `http://127.0.0.1:${server.address().port}/t/table/`
const profile = await mkdtemp(join(OUT, 'prof-'))
const chrome = spawn('/usr/bin/chromium', ['--headless', '--no-sandbox', '--hide-scrollbars', '--use-angle=vulkan', '--enable-features=Vulkan',
  '--ignore-gpu-blocklist', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--use-fake-device-for-media-stream',
  '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--window-size=430,860', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let port = null
for (let i = 0; i < 100 && port == null; i++) { await sleep(100); const f = join(profile, 'DevToolsActivePort'); if (existsSync(f)) port = readFileSync(f, 'utf8').split('\n')[0] }
const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r })
let id = 0; const pending = new Map(); const errors = []; const dialogs = []
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
ws.onmessage = (m) => {
  const d = JSON.parse(m.data)
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id) }
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text)
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' '))
  if (d.method === 'Page.javascriptDialogOpening') { dialogs.push(d.params.type); send('Page.handleJavaScriptDialog', { accept: true }) }
}
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value
const until = async (e, ms = 15000) => { for (let t = 0; t < ms; t += 50) { if (await ev(e)) return true; await sleep(50) } return false }
const shot = async (name) => { const s = await send('Page.captureScreenshot', { format: 'png' }); await writeFile(join(OUT, name), Buffer.from(s.result.data, 'base64')) }
let fails = 0
const result = (label, ok, note = '') => { console.log(`${ok ? '✓' : '✗'} ${label}${note ? ': ' + note : ''}`); if (!ok) fails++ }
const touch = (type, touchPoints) => send('Input.dispatchTouchEvent', { type, touchPoints })
const tapAt = async (x, y) => { await touch('touchStart', [{ x, y }]); await touch('touchEnd', []) }
const press = async (bid) => { const [x, y] = await ev(`(() => { const r = document.getElementById('${bid}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`); await tapAt(x, y) }
const pinch = async (cx, cy, d0, d1) => {
  const pts = (d) => [{ x: cx - d / 2, y: cy, id: 1 }, { x: cx + d / 2, y: cy, id: 2 }]
  await touch('touchStart', pts(d0))
  for (let k = 1; k <= 12; k++) { await touch('touchMove', pts(d0 + (d1 - d0) * k / 12)); await sleep(16) }
  await touch('touchEnd', [])
}
const here = async () => { const h = (await send('Page.getNavigationHistory')).result; return h.entries[h.currentIndex].url }
const back = async () => { const h = (await send('Page.getNavigationHistory')).result; await send('Page.navigateToHistoryEntry', { entryId: h.entries[h.currentIndex - 1].id }) }
const visible = (eid) => ev(`!document.getElementById('${eid}').hidden`)
const text = (eid) => ev(`document.getElementById('${eid}').textContent.replace(/\\s+/g, ' ').trim()`)
const status = (re) => `/${re}/.test(document.getElementById('status').textContent)`
const saveClip = async (name) => {
  const b64 = await ev('(async () => { const b = new Uint8Array(await clip.arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s) })()')
  await writeFile(join(OUT, name), Buffer.from(b64, 'base64'))
}
const open = async () => { await send('Page.navigate', { url: URL_ }); await sleep(1500) }
const start = async () => { await press('go'); await until('window.__ready === true'); await until("!document.getElementById('mute').hidden", 5000) }
const recordShort = async () => { await press('rec'); await sleep(1600); await press('rec'); await until('window.__clip != null', 8000) }

await send('Runtime.enable'); await send('Page.enable')
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
// his Android phone's view, 443 by 833 (a headless window is never narrower than 500)
await send('Emulation.setDeviceMetricsOverride', { width: 443, height: 833, deviceScaleFactor: 1, mobile: true })
await send('Page.setDownloadBehavior', { behavior: 'deny' })

if (HALF !== 'moves') {
// A: start, the buttons, the pinch, a recording with camera sound muted for a while, and the clip saved
await open(); await start()
console.log('checks:', JSON.stringify(await ev("[...document.querySelectorAll('#checks li')].map(l => l.textContent)")))
const lowest = await ev("Math.max(...[...document.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect().bottom)) / innerHeight")
result('every button in the top half', lowest < 0.5, `the lowest ends ${(lowest * 100).toFixed(0)}% down the screen`)
await sleep(500); await shot('1-top.png')
const at0 = JSON.stringify(await ev('walker.position.toArray()'))
await pinch(215, 600, 100, 200)
result('pinch out zooms the view', Math.abs(await ev('camera.zoom') - 2) < 0.15, `zoom ${(await ev('camera.zoom')).toFixed(2)}, status "${await text('status')}"`)
result('a pinch is not a tap', JSON.stringify(await ev('walker.position.toArray()')) === at0)
await sleep(300); await shot('2-zoomed.png')
await pinch(215, 600, 200, 100)
result('pinch in zooms back', Math.abs(await ev('camera.zoom') - 1) < 0.05, `zoom ${(await ev('camera.zoom')).toFixed(2)}`)
await tapAt(215, 640); await sleep(200)
result('a tap still sets the egg down', JSON.stringify(await ev('walker.position.toArray()')) !== at0)
const marks = []; let t0 = 0; const mark = (what) => marks.push(`${what} ${((Date.now() - t0) / 1000).toFixed(2)}`)
await press('rec'); t0 = Date.now(); mark('record')
result('Record puts a page entry of our own on top', await ev('history.state?.guard === true'))
result('recording draws the plain view sharper, so the clip’s middle is 1080 wide', Math.abs((await ev('renderer.domElement.width')) - 1080) <= 1,
  `${await ev('renderer.domElement.width')}×${await ev('renderer.domElement.height')} at ${(await ev('renderer.getPixelRatio()')).toFixed(3)}`)
await sleep(2000); await press('mute'); mark('mute')
result('Mute camera turns to Unmute', /Unmute camera/.test(await text('mute')))
await sleep(1000); await press('hatch'); mark('hatch')
await until(status('Hatched'), 12000); mark('hatched')
await sleep(1500); await press('burst'); mark('burst')
await until(status('Burst'), 8000); mark('burst-done')
await sleep(500); await press('mute'); mark('unmute')
await pinch(215, 600, 100, 180); mark('zoom 1.8')
await sleep(1500); await press('rec'); mark('stop')
await until('window.__clip != null', 8000)
console.log('A actions (s after Record):', marks.join(' · '))
await sleep(1200) // the line moves back to the list's end on its next count, after "clip recorded"
const paced = await ev("[...document.querySelectorAll('#checks li')].map((l) => l.textContent).find((t) => t.startsWith('⏱')) ?? ''")
result('the ⏱ line counts frames a second, the plain view and recording apart', /plain \d+, \d+ · AR older –, – · AR newer –, –/.test(paced) &&
  (await ev("document.getElementById('checks').lastChild.textContent.startsWith('⏱')")), paced)
const sizeA = await ev('clip.size'); await saveClip('A.mp4')
result('after recording the view is drawn as before', (await ev('renderer.getPixelRatio()')) === (await ev('VIEW_RATIO')))
const probed = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', join(OUT, 'A.mp4')]).stdout.toString().trim()
result('the clip is 1080×1920, 9:16', probed === '1080,1920', probed)

// B: Back with the clip not shared asks first; Stay; asks again; a second Back leaves, with no browser dialog
await back(); await sleep(400)
result('Back with an unshared clip stays on the page', (await here()) !== 'about:blank')
result('…and asks first', await visible('leave'), await text('leave'))
await shot('3-leave.png')
await press('stay'); await sleep(200)
result('Stay puts our entry back', await ev("history.state?.guard === true && document.getElementById('leave').hidden"))
await back(); await sleep(400)
result('Back asks again', await visible('leave'))
await back(); await sleep(1200)
result('a second Back leaves', (await here()) === 'about:blank', await here())
result('no browser dialog on the way', dialogs.length === 0, dialogs.join(', '))

// C: reopened, the last clip is offered and is the same clip
await open()
result('reopened: the last clip is offered', await until("!document.getElementById('last').hidden", 5000), await text('last'))
result('…byte for byte the same size', (await ev('clip.size')) === sizeA, `${await ev('clip.size')} vs ${sizeA}`)
await shot('4-last.png')

// D: leaving in the middle of a recording keeps what was recorded
await start(); await sleep(300)
await press('rec'); await sleep(3600)
await back(); await sleep(400)
result('Back while recording asks first', (await visible('leave')) && /still recording/.test(await text('why')), await text('why'))
await back(); await sleep(1200)
result('a second Back leaves', (await here()) === 'about:blank')
await open()
result('reopened: the clip cut short is offered', await until("!document.getElementById('last').hidden", 5000), await text('last'))
await saveClip('E.mp4')

// E: a reload with a clip not shared asks first
await start(); await sleep(300); await recordShort()
dialogs.length = 0
await ev('location.reload(), 1'); await sleep(2000)
result('a reload with an unshared clip asks first', dialogs.includes('beforeunload'), dialogs.join(', ') || 'no dialog')

// F: once shared (here: downloaded), Back leaves at once
await send('Page.navigate', { url: 'about:blank' }); await sleep(500); await open()
await start(); await sleep(300); await recordShort()
await press('share'); await sleep(300)
dialogs.length = 0
await back(); await sleep(1500)
result('after sharing, one Back leaves', (await here()) === 'about:blank', await here())
result('…with no question and no dialog', dialogs.length === 0, dialogs.join(', '))
}

if (HALF !== 'clips' && HALF !== 'ar') {
// G: the moves, sampled each frame in the page: walking head first, a hop and turn of 60 degrees each way, a peck,
// a flap; the burst's flash drawn over the table
const watch = (expr, ms) => ev(`new Promise((ok) => { const v = [], t0 = performance.now()
  const f = () => { v.push(${expr}); if (performance.now() - t0 < ${ms}) requestAnimationFrame(f); else ok([Math.min(...v), Math.max(...v)]) }; f() })`)
const headWay = `(() => { let h = null
  body.traverse((m) => { if (m.isMesh && m.geometry.type === 'IcosahedronGeometry' && m.geometry.parameters?.radius === 0.24) h = m })
  const p = h.getWorldPosition(new THREE.Vector3()), f = walker.getWorldPosition(new THREE.Vector3()); return Math.atan2(p.x - f.x, p.z - f.z) * 180 / Math.PI })()`
const wingsOpen = 'Math.max(0, ...body.userData.g.children.filter((c) => c.isGroup).map((c) => Math.abs(c.rotation.y)))'
const deg = (a) => ((a + 540) % 360) - 180
await send('Page.navigate', { url: 'about:blank' }); await sleep(500); await open()
await start(); await sleep(300)
await press('hatch')
result('the moves wait while it hatches', await ev("['left', 'right', 'peck', 'flap'].every((b) => document.getElementById(b).disabled)"))
await until(status('Hatched'), 12000)
for (let g = 0; g < 6; g++) { await press('grow'); await sleep(1600) }
await tapAt(330, 700); await sleep(600)
const w0 = await ev('walker.position.toArray()'); await sleep(250); const w1 = await ev('walker.position.toArray()')
const off = deg((await ev(headWay)) - Math.atan2(w1[0] - w0[0], w1[2] - w0[2]) * 180 / Math.PI)
result('it walks head first', Math.abs(off) < 8, `its head ${off.toFixed(1)}° off the way it walks`)
await until('walk.to == null', 6000)
const near = (a, b, e = 1e-6) => a != null && b != null && a.every((x, i) => Math.abs(x - b[i]) < e)
const onList = await ev("(() => { const r = document.getElementById('checks').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] })()")
const listGoal = await ev(`tableAt(${onList[0]}, ${onList[1]})?.toArray() ?? null`)
await tapAt(onList[0], onList[1]); await sleep(100)
result('a tap on the list reaches the table', near(await ev('walk.to?.toArray() ?? null'), listGoal), `tapped ${onList.map(Math.round).join(', ')}`)
await ev('walk.to = null, 1')
const r0 = await ev('walker.rotation.y')
await press('left'); const hopped = await watch('body.position.y', 450)
const left = (await ev('walker.rotation.y') - r0) * 180 / Math.PI
result('↺ Left hops and turns 60°', Math.abs(left - 60) < 1 && hopped[1] > 0.02, `turned ${left.toFixed(1)}°, hopped ${hopped[1].toFixed(3)}`)
await press('right'); await press('right'); await sleep(600)
const right = (await ev('walker.rotation.y') - r0) * 180 / Math.PI
result('↻ Right twice, tapped quickly, turns 120° back', Math.abs(right + 60) < 1, `${right.toFixed(1)}° from where it began`)
await sleep(300); await shot('5-bird.png')
await press('peck'); await sleep(100); await shot('6-peck.png'); await sleep(1000)
await press('peck'); const lean = await watch('body.rotation.z', 1000)
result('🌾 Peck leans it forward, then stands it upright', lean[0] < -0.5 && (await ev('body.rotation.z')) === 0, `down to ${(-lean[0] * 180 / Math.PI).toFixed(0)}°`)
await press('flap'); await sleep(300); await shot('7-flap.png'); const flapped = await watch(wingsOpen, 1300)
result('🪽 Flap beats the wings, then folds them', flapped[1] > 0.3 && (await ev(wingsOpen)) === 0, `opened to ${(flapped[1] * 180 / Math.PI).toFixed(0)}°`)
await press('burst'); await until('fx.flash != null', 4000); await sleep(120); await shot('8-burst.png')
result('the burst’s flash is drawn over the table', await ev('fx.flash.material.depthTest === false'))

// H: the browser's own Back key (it skips some page entries, where a jump in the history does not)
const altLeft = async () => { for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, modifiers: 1, key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37, nativeVirtualKeyCode: 37 }) }
await until(status('Burst'), 6000)
await press('rec'); await sleep(1200)
await altLeft(); await sleep(800)
result('the browser’s own Back key, while recording, asks first', (await here()) !== 'about:blank' && (await visible('leave')))
await altLeft(); await sleep(1200)
result('…and a second Back leaves', (await here()) === 'about:blank', await here())

// I: a life with nothing new to compile (a shader compiled mid-life froze a phone): each kind of thing drawn ahead, and
// the number of lights kept the same
await send('Page.navigate', { url: 'about:blank' }); await sleep(500); await open()
await start(); await sleep(2500)
await ev(`(() => { window.__c = {}; window.__phase = 'egg'; const was = renderer.render.bind(renderer)
  renderer.render = (s, c) => { const n = renderer.info.programs.length; was(s, c)
    window.__c[window.__phase] = (window.__c[window.__phase] ?? 0) + Math.max(0, renderer.info.programs.length - n) }
  return 1 })()`)
const phase = (p) => ev(`window.__phase = '${p}', 1`)
await phase('hatch'); await press('hatch'); await until(status('Hatched'), 12000)
await phase('grow'); for (let g = 0; g < 2; g++) { await press('grow'); await sleep(1700) }
await phase('burst'); await press('burst'); await until(status('Burst'), 8000); await sleep(1500)
await phase('hatch again'); await press('hatch'); await until(status('Hatched'), 12000)
const compiled = await ev('window.__c')
result('a whole life compiles no shader: hatch, grow, burst, hatch again', Object.values(compiled).every((n) => n === 0), JSON.stringify(compiled))

// J: AR's logic, with the table's points fed by hand (no AR here): the bird waits shrunk, stands where the phone
// points once the table is found, follows till a tap, stays; the size slider fitted to a table; no shader compiled
await send('Page.navigate', { url: 'about:blank' }); await sleep(500); await open()
await start(); await sleep(1500)
const v3 = (a) => `new THREE.Vector3(${a.join(', ')})`
await ev('window.__keys = new Set(renderer.info.programs.map((p) => p.cacheKey)), 1')
await ev('arBegin(null), 1'); await sleep(200)
result('AR: till the table is found, the bird waits shrunk to nothing', (await ev('world.scale.x')) < 1e-5 && /Looking for the table/.test(await text('status')), await text('status'))
await ev(`arAt(${v3([0.2, -0.5, -0.8])}), 1`); await sleep(200)
result('AR: once found, it stands where the phone points, table size', near(await ev('world.position.toArray()'), [0.2, -0.5, -0.8]) &&
  Math.abs((await ev('world.scale.x')) - 0.1) < 1e-9 && (await ev('floor.position.y')) === -0.5 && /Tap to set it down/.test(await text('status')), await text('status'))
await ev(`arAt(${v3([0.25, -0.5, -0.7])}), 1`)
result('AR: it follows where the phone points', near(await ev('world.position.toArray()'), [0.25, -0.5, -0.7]))
await ev('arTap(), 1'); await ev(`arAt(${v3([0.4, -0.5, -0.6])}), 1`); await sleep(200)
result('AR: a tap sets it down, and there it stays', near(await ev('world.position.toArray()'), [0.25, -0.5, -0.7]) && /Set down/.test(await text('status')))
await ev("(() => { const s = document.getElementById('size'); s.value = '1.4'; s.dispatchEvent(new Event('input')); return 1 })()")
result('AR: the size slider is fitted to a table', Math.abs((await ev('world.scale.x')) - 0.2) < 1e-9, `scale ${(await ev('world.scale.x')).toFixed(3)}`)
await press('hatch'); await until(status('Hatched'), 12000)
result('AR: the hatch’s sparks kept to the bird’s size', Math.abs((await ev('fx.sp.p.material.size')) - 0.06 / 0.7 * 0.2) < 1e-9,
  `spark ${(await ev('fx.sp.p.material.size')).toFixed(4)} for a bird at 0.2`)
await ev('arTap(), 1')
result('AR: a tap with no line of sight sends it where the phone points', near(await ev('walk.to?.toArray() ?? [9, 9, 9]'), await ev('world.worldToLocal(ar.last.clone()).toArray()'), 1e-6))
const fingered = await ev(`(() => {
  const eye = new THREE.Vector3(0, 0, 0), spot = new THREE.Vector3(0.3, -0.5, -0.6)
  const m = new THREE.Matrix4().lookAt(eye, spot, new THREE.Vector3(0, 1, 0)).setPosition(eye)
  arTap({ frame: { getPose: () => ({ transform: { matrix: m.elements } }) }, inputSource: { targetRaySpace: null } })
  return [walk.to.toArray(), world.worldToLocal(spot.clone()).toArray()]
})()`)
result('AR: a tap sends it to the spot under the finger', near(fingered[0], fingered[1], 1e-6), `to ${fingered[0].map((v) => v.toFixed(2)).join(', ')}`)
result('AR: no shader compiled on the way', await ev('renderer.info.programs.every((p) => window.__keys.has(p.cacheKey))'))
await ev('arEnd(), 1'); await sleep(200)
result('AR ended: all back as it was', (await ev('ar')) === null && near(await ev('world.position.toArray()'), [0, 0, 0]) && Math.abs((await ev('world.scale.x')) - 1.4) < 1e-9)

// K: the AR clip's drawing, AR stood in for: the camera frame is the fake camera's picture, the view's camera the
// page's own; drawn again and copied into the plain picture that is recorded (saved as K-clip.png to look at)
const drawn = await ev(`(() => {
  const was = { tex: renderer.xr.getCameraTexture, cam: renderer.xr.getCamera, space: renderer.xr.getReferenceSpace }, stand = videoTex.clone()
  renderer.xr.getCameraTexture = () => stand; renderer.xr.getCamera = () => ({ cameras: [camera] }); renderer.xr.getReferenceSpace = () => null
  clipShape(); const c = clipCanvas
  drawClipAR({ getViewerPose: () => ({ views: [{ camera: {} }] }) })
  Object.assign(renderer.xr, { getCameraTexture: was.tex, getCamera: was.cam, getReferenceSpace: was.space })
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
  let s = 0, s2 = 0; for (let i = 0; i < d.length; i += 4) { const y = (d[i] + d[i + 1] + d[i + 2]) / 3; s += y; s2 += y * y }
  const n = d.length / 4
  return { w: c.width, h: c.height, spread: Math.sqrt(s2 / n - (s / n) ** 2), url: c.toDataURL('image/png'), back: scene.background === videoTex, xr: renderer.xr.enabled,
    viewport: renderer.getViewport(new THREE.Vector4()).toArray().join() === [0, 0, innerWidth, innerHeight].join() }
})()`)
await writeFile(join(OUT, 'K-clip.png'), Buffer.from(drawn.url.split(',')[1], 'base64'))
result('AR clip: the view’s middle drawn again into the 1080×1920 clip, camera frame and bird', drawn.spread > 20 && drawn.w === 1080 && drawn.h === 1920,
  `${drawn.w}×${drawn.h}, brightness spread ${drawn.spread.toFixed(0)}`)
result('AR clip: the page left as it was, its background, AR switch and view', drawn.back && drawn.xr === false && drawn.viewport)
}

if (HALF !== 'clips') {
// L: AR started each way and left again, the browser's AR stood in for: what the page has done by the time it asks, and
// the layer three.js itself then makes. The older way closes the page's own camera and keeps the newer layer out of
// three.js's sight; the newer is as it was
const stand = (await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  window.__asked = []; window.__made = []
  window.XRWebGLLayer = class { constructor () { __made.push('XRWebGLLayer'); Object.assign(this, { framebufferWidth: 443, framebufferHeight: 833, framebuffer: null }) } }
  window.XRWebGLBinding = class { createProjectionLayer () { __made.push('projection layer'); return { textureWidth: 443, textureHeight: 833 } } }
  const B = XRWebGLBinding.prototype
  if (!navigator.xr) Object.defineProperty(navigator, 'xr', { value: {} })
  navigator.xr.isSessionSupported = async () => true
  navigator.xr.requestSession = async () => {
    __asked.push({ camera: cam.srcObject?.getVideoTracks()[0]?.readyState ?? 'closed', newer: 'createProjectionLayer' in B })
    await new Promise((r) => setTimeout(r, 300))
    if (window.__refuse) throw new DOMException('refused, for the check', 'NotAllowedError')
    const s = new EventTarget()
    Object.assign(s, { enabledFeatures: ['hit-test', 'dom-overlay', 'camera-access'], requestReferenceSpace: async () => ({}), requestHitTestSource: async () => ({}),
      renderState: {}, inputSources: [], updateRenderState () {}, requestAnimationFrame: () => 1, cancelAnimationFrame () {},
      end: async () => { s.dispatchEvent(new Event('end')) } })
    return s
  }
})()` })).result.identifier
await send('Page.navigate', { url: 'about:blank' }); await sleep(500); await open()
await start(); await ev('renderer.getContext().makeXRCompatible = async () => {}, 1')
const lens = 'cam.srcObject?.getVideoTracks()[0]?.readyState ?? "closed"', label = (b) => ev(`document.getElementById('${b}').hidden ? '' : document.getElementById('${b}').textContent`)
result('AR: both ways are offered', (await label('ar')) === '🌐 AR, older way' && (await label('arNewer')) === '🌐 AR, newer way', `${await label('ar')} · ${await label('arNewer')}`)
await shot('9-two-ways.png')
await press('ar'); await press('ar'); await until('ar != null', 4000); await sleep(200)
const older = await ev('__asked')
result('AR, older way: asked for once, the page’s camera closed and the newer layer out of sight', older.length === 1 && older[0].camera === 'closed' && older[0].newer === false, JSON.stringify(older))
result('…and three.js draws it in the older layer', (await ev('__made.join()')) === 'XRWebGLLayer', await ev('__made.join()'))
result('…in AR one button leads back, and the camera stays closed', (await label('ar')) === '📷 Camera view' && (await label('arNewer')) === '' && (await ev(lens)) === 'closed' && (await ev('scene.background')) === null)
await shot('10-in-ar.png')
await press('ar'); await until(`(${lens}) === 'live'`, 5000); await sleep(300)
result('📷 Camera view leaves AR, the page’s camera open again behind the egg', (await ev('ar')) === null && (await ev(lens)) === 'live' && (await ev('scene.background === videoTex')) &&
  (await ev('cam.videoWidth')) > 0 && (await label('ar')) === '🌐 AR, older way')
await ev('__asked.length = __made.length = 0'); await press('arNewer'); await until('ar != null', 4000); await sleep(200)
const newer = await ev('__asked')
result('AR, newer way: as it was, the camera left open and the newer layer in sight', newer.length === 1 && newer[0].camera === 'live' && newer[0].newer === true, JSON.stringify(newer))
result('…and three.js draws it in the newer', (await ev('__made.join()')) === 'projection layer', await ev('__made.join()'))
await press('ar'); await until('ar == null', 4000); await sleep(300)
await ev('__refuse = true, __asked.length = 0'); await press('ar'); await until(`__asked.length === 1 && (${lens}) === 'live'`, 6000); await sleep(200)
result('AR refused: the page says so, and its camera is open again', (await ev('ar')) === null && (await ev(lens)) === 'live' && (await ev('scene.background === videoTex')) &&
  (await ev("[...document.querySelectorAll('#checks li')].some((l) => /true AR: refused/.test(l.textContent))")) && (await ev("!document.getElementById('ar').disabled")))
await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: stand })
}

console.log('errors:', errors.length ? errors : 'none')
console.log(fails ? `${fails} FAILED` : 'all passed')
ws.close(); chrome.kill(); server.close(); await sleep(300); await rm(profile, { recursive: true, force: true })
process.exit(fails ? 1 : 0)
