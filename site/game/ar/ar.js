// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// foen.xyz/ar: a player's own bird on their own table, to play with and to film, opened from its 3D view (pet/). The link
// carries the part of its locking script that says what it is (#script=, in hex), so it is drawn at once, by the genesis
// egg's drawing code (draw-copy/, run before this), at its own stage. It opens in the camera view: the rear camera's
// picture, and the bird on a table that the tilt slider fits to the real one. Where the browser has WebXR, True AR stands
// it on the real one. The bird and its moves are bird.js, its sound sound.js, its clips clip.js. Every button is at the
// top of the page, away from the phone's own Back.
import { makeBird } from './bird.js?v=1'
import { makeClips } from './clip.js?v=2'
import { makeSound } from './sound.js?v=1'

const { SLOTS, EGG, TRAITS, fieldsOf, numberOf, looksOf } = FOEN.genesis
const $ = (id) => document.getElementById(id)
const say = (t) => { $('line').textContent = t }

// ---- the bird in the link; with none, on to the farm ----
const fromHex = (h) => Uint8Array.from((h.match(/../g) ?? []).map((b) => parseInt(b, 16))) // the genesis's draw.js
const token = fieldsOf(fromHex(new URLSearchParams(location.hash.slice(1)).get('script') ?? ''))
if (token == null || SLOTS.some(([slot, width]) => token[slot].length !== width) || numberOf(token.phase) === EGG) {
  location.replace('../')
  await new Promise(() => {}) // nothing more of this page runs
}
addEventListener('hashchange', () => location.reload()) // another bird's link, opened over this one

// ---- the drawing: the camera's picture behind, a table that takes the shadow, the bird on it ----
const renderer = new THREE.WebGLRenderer({ antialias: true })
const VIEW_RATIO = Math.min(devicePixelRatio, 2)
renderer.setPixelRatio(VIEW_RATIO)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.1
renderer.shadowMap.enabled = true
document.body.prepend(renderer.domElement)

// what shiny feathers reflect: a plain room, a lamp and a window
const env = (() => {
  const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene()
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ color: '#7d828c', side: THREE.BackSide })))
  const lamp = (color, power, at, r) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }))
    m.position.set(...at); s.add(m)
  }
  lamp('#fff6e8', 6, [-4, 6, 4], 1.2); lamp('#dfe8ff', 3, [5, 4, -3], 1.6)
  const t = pm.fromScene(s, 0.04).texture
  pm.dispose()
  return t
})()

const scene = new THREE.Scene(), STUDIO = new THREE.Color('#3a4150') // behind it while there is no camera picture
scene.background = STUDIO
scene.add(new THREE.HemisphereLight('#fffaf0', '#6b5a48', 1.4))
const sun = new THREE.DirectionalLight('#fff4e0', 2.2), SUN = new THREE.Vector3(-1.5, 4, 2).normalize()
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024)
scene.add(sun, sun.target)
const table = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.3 }))
table.rotation.x = -Math.PI / 2; table.receiveShadow = true; scene.add(table)

const sound = makeSound()
const stage = Math.max(0, Math.min(21, numberOf(token.stage)))
const bird = makeBird({ THREE, lowpoly: FOEN.lowpoly, traits: { ...TRAITS, ...looksOf(token.traits) }, stage, env, sound })
const it = bird.group
it.rotation.y = -0.6 // turned a little to the viewer
scene.add(it)

// the shadow's map kept to the bird, wherever it walks and however big it is
const middle = new THREE.Vector3()
function lightIt () {
  const r = 1.2 * bird.ball.radius * it.scale.x, lens = sun.shadow.camera
  sun.target.position.copy(it.localToWorld(middle.copy(bird.ball.center)))
  sun.position.copy(sun.target.position).addScaledVector(SUN, 3 * r)
  Object.assign(lens, { left: -r, right: r, top: r, bottom: -r, near: r, far: 8 * r })
  lens.updateProjectionMatrix()
}

// ---- the camera view: a camera over the table, tilted as the phone is held over the real one ----
const camera = new THREE.PerspectiveCamera(), view = { lens: 52, tilt: 38, dist: 4.2, zoom: 1 }
camera.near = 0.01; camera.far = 100
function aim () {
  const t = view.tilt * Math.PI / 180
  camera.position.set(0, Math.sin(t) * view.dist, Math.cos(t) * view.dist)
  camera.lookAt(0, 0.35, 0); camera.updateMatrixWorld()
  camera.fov = view.lens; camera.zoom = view.zoom; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix()
}
// the table's point under a point of the view (each -1 to 1), or null above its edge
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
function tableAt (x, y) {
  ray.setFromCamera(ndc.set(x, y), camera)
  return ray.ray.intersectPlane(flat, new THREE.Vector3())
}

// its size: the slider's, times what it comes with. In the camera view that shows it whole; in AR a grown bird is a
// third of a metre tall
const size = { slider: 1, view: 1, ar: 0.1 }
const sizeIt = () => it.scale.setScalar(size.slider * (ar ? size.ar : size.view))
// as it comes, it stands whole in the view below the buttons, a young one smaller; till the visitor moves anything
let asItCame = true
function standIt () {
  const top = 1 - 2 * $('top').getBoundingClientRect().bottom / innerHeight, y = (top - 1) / 2
  const part = 0.84 * (0.5 + 0.5 * stage / 21), UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), at = new THREE.Vector3()
  // at this size, the spot that puts it in the middle, and whether it is whole there
  const whole = (s) => {
    let w, h
    at.copy(tableAt(0, y))
    for (let k = 0; k < 5; k++) {
      let [x0, y0, x1, y1] = [9, 9, -9, -9]
      for (const p of bird.points) {
        v.copy(p).multiplyScalar(s).applyAxisAngle(UP, it.rotation.y).add(at).project(camera)
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y)
      }
      w = x1 - x0; h = y1 - y0
      v.copy(at).project(camera)
      at.copy(tableAt(v.x - (x0 + x1) / 2, v.y + y - (y0 + y1) / 2) ?? at)
    }
    return w <= 2 * part && h <= (top + 1) * part
  }
  let lo = 0.05, hi = 2.5
  for (let k = 0; k < 12; k++) { const s = (lo + hi) / 2; if (whole(s)) lo = s; else hi = s }
  whole(lo)
  size.view = lo; sizeIt(); it.position.copy(at)
}

function fitWindow () {
  if (renderer.xr.isPresenting) return
  renderer.setSize(innerWidth, innerHeight)
  aim(); cover()
  if (asItCame) standIt()
}
addEventListener('resize', fitWindow)

$('size').oninput = (e) => { asItCame = false; size.slider = 4 ** Number(e.target.value); sizeIt() }
$('tilt').oninput = (e) => { asItCame = false; view.tilt = Number(e.target.value); aim() }

// ---- the phone's camera behind it. AR needs the camera to itself, so the page's own is closed while AR runs ----
const cam = $('cam'), touch = matchMedia('(pointer: coarse)').matches
const TIP = touch ? 'Tap the table to make it walk. Pinch to zoom.' : 'Click the table to make it walk. Scroll to zoom.'
let picture = null, opening = false, noCamera = false
const live = () => cam.srcObject?.getVideoTracks()[0]?.readyState === 'live'
// the picture fills the screen, cut to fit, and enlarged about the middle by the zoom
function cover () {
  if (picture == null) return
  const A = innerWidth / innerHeight, V = (cam.videoWidth / cam.videoHeight) || A, z = view.zoom
  const [w, h] = A > V ? [1, V / A] : [A / V, 1]
  picture.repeat.set(w / z, h / z); picture.offset.set((1 - w / z) / 2, (1 - h / z) / 2)
}
cam.addEventListener('resize', cover) // the phone turned
// the microphone is asked for with it, in the one question, as over AR nothing can be asked; without it, the camera alone
async function openCamera (withSound) {
  if (opening || live()) return
  opening = true; buttons()
  const ask = (what) => navigator.mediaDevices.getUserMedia(what)
  const video = { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }
  try {
    const stream = await (withSound && !sound.mic ? ask({ video, audio: true }).catch(() => ask({ video })) : ask({ video }))
    const eyes = stream.getVideoTracks(), ears = stream.getAudioTracks()
    if (ears.length) sound.hear(new MediaStream(ears))
    if (session || entering) { for (const t of eyes) t.stop(); return }
    cam.srcObject = new MediaStream(eyes)
    eyes[0].addEventListener('ended', buttons)
    await cam.play()
    const was = picture
    picture = new THREE.VideoTexture(cam); picture.colorSpace = THREE.SRGBColorSpace
    if (!session) scene.background = picture
    cover(); was?.dispose()
    if (withSound) say(TIP)
  } catch (e) {
    noCamera = e.name === 'NotFoundError'
    say(inApp ? 'To film it, open this page in your phone’s browser: tap ⋯ or ⋮, then Open in browser.'
      : noCamera ? 'No camera here. On a phone it stands on your own table.'
      : e.name === 'NotReadableError' ? 'Another app has the camera. Close it, then tap 📷 Open camera.'
      : 'The camera is off. Allow it for foen.xyz, then tap 📷 Open camera.')
  } finally { opening = false; buttons(); if (asItCame && !session && !entering) standIt() }
}
function closeCamera () {
  for (const t of cam.srcObject?.getTracks() ?? []) t.stop()
  cam.srcObject = null
}
// an app's own view may not give a page the camera: the farm's test for one (home.js)
const ua = navigator.userAgent
const inApp = /FBAN|FBAV|FB_IAB|Instagram|\bLine\/|MicroMessenger|BytedanceWebview|musical_ly|TikTok|Snapchat|LinkedInApp|Pinterest|Barcelona/.test(ua)
  || (/Android/.test(ua) && /; wv\)/.test(ua))
  || (/iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua))

// ---- taps and pinches on the picture: a tap sends the bird walking there; a pinch zooms the view, the picture and the
// bird together about the middle, as a camera's zoom does, so the clip records it ----
function zoomTo (z) {
  asItCame = false
  view.zoom = Math.min(4, Math.max(1, z))
  aim(); cover()
  say(`Zoom ${view.zoom.toFixed(1)}×`)
}
const canvas = renderer.domElement, fingers = new Map()
let down = null, pinch = null
const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
const lift = (e) => { fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null }
canvas.addEventListener('pointerdown', (e) => {
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (fingers.size === 1) down = { x: e.clientX, y: e.clientY, t: performance.now() }
  else { down = null; if (fingers.size === 2) pinch = { from: spread(), zoom: view.zoom } }
})
canvas.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pinch && pinch.from > 0 && fingers.size === 2 && !session) zoomTo(pinch.zoom * spread() / pinch.from)
})
canvas.addEventListener('pointercancel', (e) => { lift(e); down = null })
canvas.addEventListener('pointerup', (e) => {
  lift(e)
  const tap = down != null && !session && performance.now() - down.t < 450 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12
  down = null
  const at = tap ? tableAt(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2) : null
  if (at) { asItCame = false; bird.walkTo(at) }
})
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (!session) zoomTo(view.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)) }, { passive: false })
addEventListener('pointerdown', () => sound.wake(), true)
addEventListener('click', () => sound.wake(), true)

// ---- the buttons, each as things stand ----
const KEEP = 'Clip ready. Save or share it to keep it.' // where clips wait for a button
const clips = makeClips({ sound, changed (saved) {
  buttons()
  if (saved.length) say(`Saved to Downloads:\n${saved.join('\n')}`)
  else if (clips.unsaved && !clips.recording) say(session ? 'Clip ready. It saves to Downloads when you exit AR.' : KEEP)
  else if ($('line').textContent === KEEP) say(TIP)
} })
// a button's sign and its word
const face = (b, sign, word) => { $(b).firstChild.textContent = sign; $(b).lastChild.textContent = word }
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
function buttons () {
  const { save, share, last } = clips.offer
  document.body.classList.toggle('in-ar', session != null)
  $('rec').disabled = !clips.able || (ar != null && !ar.films)
  $('rec').classList.toggle('on', clips.recording)
  face('rec', '', clips.recording ? `Stop ${clock(clips.seconds)}` : 'Record')
  $('mute').hidden = !sound.mic
  if (sound.on) face('mute', '🔇', 'Mute camera'); else face('mute', '🎤', 'Unmute')
  $('save').hidden = !save; $('share').hidden = !share
  face('save', '', last ? 'Save last clip' : 'Save')
  $('ar').hidden = !arHere; $('ar').disabled = entering && !session
  if (session) face('ar', '', 'Exit AR'); else face('ar', '🌐', 'True AR')
  $('open').hidden = session != null || entering || opening || noCamera || live()
}
$('left').onclick = () => { asItCame = false; bird.turnBy(Math.PI / 3) }
$('right').onclick = () => { asItCame = false; bird.turnBy(-Math.PI / 3) }
$('peck').onclick = () => bird.peck()
$('flap').onclick = () => bird.flap()
$('chirp').onclick = () => bird.chirp()
$('mute').onclick = () => { sound.mute(); buttons() }
$('open').onclick = () => openCamera(true)
$('save').onclick = () => clips.save()
$('share').onclick = () => clips.share()
$('rec').onclick = () => {
  if (clips.recording) { stopClip(); return }
  if (!clips.start()) { say('This browser can’t record here.'); return }
  // while it records, the camera view is drawn sharper, so the clip's part of it is drawn at the clip's full size
  if (!ar) {
    const [, , w, h] = clips.middle(innerWidth, innerHeight)
    renderer.setPixelRatio(Math.max(VIEW_RATIO, clips.canvas.width / w, clips.canvas.height / h))
  }
}
function stopClip () {
  if (!clips.recording) return
  clips.stop()
  if (!ar) renderer.setPixelRatio(VIEW_RATIO)
}
// a page out of sight draws nothing, so a clip ends there, as a phone's own camera ends it
document.addEventListener('visibilitychange', () => { if (document.hidden) stopClip() })

// ---- leaving: while recording, or before a clip is saved, Back asks first. A page entry of our own sits on top: Back
// takes it away and the page asks, so only a second Back leaves ----
let leaving = false
function guard () {
  leaving = false; $('leave').hidden = true
  if (clips.unsaved && history.state?.guard !== true) history.pushState({ guard: true }, '')
}
document.addEventListener('click', () => setTimeout(guard), true)
addEventListener('popstate', () => {
  if (history.state?.guard === true) return
  if (!clips.unsaved) { history.back(); return }
  leaving = true
  $('why').textContent = clips.recording ? 'The clip is still recording.' : 'Your clip isn’t saved yet.'
  $('leave').hidden = false
})
addEventListener('beforeunload', (e) => { if (clips.unsaved && !leaving) { e.preventDefault(); e.returnValue = '' } })

// ---- True AR, where the browser has it ----
// three.js draws AR in the newer of two kinds of layer wherever the browser has it, and several Chromes got that one
// wrong with the camera behind it. The older is in every browser with WebXR: the newer is put out of three.js's sight
delete window.XRWebGLBinding?.prototype.createProjectionLayer
let arHere = false, entering = false, session = null, ar = null
navigator.xr?.isSessionSupported?.('immersive-ar').then((ok) => { arHere = ok; buttons() }, () => {})
// only the buttons and sliders keep a tap from reaching the table
for (const el of document.querySelectorAll('#top button, #top label, #leave')) el.addEventListener('beforexrselect', (e) => e.preventDefault())

// AR fills the screen and hides the phone's own Back, so its button is the way out: ready as soon as there is a session
async function startAR () {
  entering = true
  stopClip(); clips.hold(true); closeCamera(); buttons()
  try {
    const mine = session = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay', 'camera-access'], domOverlay: { root: $('ui') } })
    buttons()
    mine.addEventListener('end', () => setTimeout(leftAR)) // once three.js has put its own things back
    mine.addEventListener('select', arTap)
    renderer.xr.enabled = true
    renderer.xr.setReferenceSpaceType('local')
    await renderer.xr.setSession(mine)
    scene.background = null
    const viewer = await mine.requestReferenceSpace('viewer'), source = await mine.requestHitTestSource({ space: viewer })
    if (session === mine) enterAR(source, (mine.enabledFeatures ?? ['camera-access']).includes('camera-access'))
  } catch {
    if (session) session.end().catch(() => {}); else leftAR()
  } finally { entering = false; buttons() }
}
// AR's space starts where the phone is, so the bird stays out of sight until the table is found; then it stands where the
// phone points, and follows till a tap sets it down; then a tap sends it walking to the spot under the finger
function enterAR (source, films) {
  ar = { source, films, since: performance.now(), found: false, placed: false, last: null, was: { at: it.position.clone(), turned: it.rotation.y } }
  bird.stay(); it.visible = false; sizeIt()
  say('Looking for the table: move the phone slowly over it.')
}
function arAt (p) {
  ar.last = p
  if (ar.placed) return
  if (!ar.found) { ar.found = true; it.visible = true; say('Tap to set it down here.') }
  it.position.copy(p); table.position.y = p.y
}
// where a tap's own line of sight meets the table
const sight = new THREE.Ray(), found = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pose = new THREE.Matrix4()
function underFinger (e) {
  const p = e?.frame?.getPose?.(e.inputSource.targetRaySpace, renderer.xr.getReferenceSpace())
  if (!p) return null
  pose.fromArray(p.transform.matrix)
  sight.origin.setFromMatrixPosition(pose); sight.direction.set(0, 0, -1).transformDirection(pose)
  found.constant = -table.position.y
  return sight.intersectPlane(found, new THREE.Vector3())
}
function arTap (e) {
  if (ar?.last == null) return
  if (ar.placed) { bird.walkTo(underFinger(e) ?? ar.last); return }
  ar.placed = true
  say(ar.films ? 'Tap the table to make it walk there.' : 'Tap the table to make it walk there. To film it, tap Exit AR.')
}
// AR over, by its button or by the phone: all as it was before it, and the page's camera open again
function leftAR () {
  session = null; entering = false
  clips.stop()
  renderer.xr.enabled = false
  say(ar ? TIP : 'True AR didn’t start here. You can film it in this view.')
  if (ar) { it.position.copy(ar.was.at); it.rotation.y = ar.was.turned }
  ar = null; bird.stay(); it.visible = true; table.position.y = 0
  scene.background = picture ?? STUDIO
  sizeIt(); fitWindow(); buttons()
  clips.hold(false)
  openCamera(false)
}
$('ar').onclick = () => { if (session) session.end(); else startAR() }

// a clip in AR: the browser draws the camera's picture itself, outside the page's, so while recording each frame is
// drawn a second time for the clip: the view's middle in the clip's shape, with the browser's camera frame behind the
// bird (camera access), the shadow already worked out kept; then copied into the clip
const eye2 = new THREE.PerspectiveCamera()
eye2.matrixAutoUpdate = false; eye2.matrixWorldAutoUpdate = false
// the camera frame, drawn with its colours as they come. As the scene's background three.js would brighten them, taking
// the browser's texture, which it can't tell is ready for the screen, for plain light
const behind = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { frame: { value: null }, part: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false,
  vertexShader: 'uniform vec2 part; varying vec2 at; void main () { at = 0.5 + 0.5 * part * position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: 'uniform sampler2D frame; varying vec2 at; void main () { gl_FragColor = vec4(texture2D(frame, at).rgb, 1.0); }'
}))
behind.renderOrder = -1; behind.frustumCulled = false; behind.visible = false
scene.add(behind)
function drawClip (frame) {
  const seen = frame.getViewerPose(renderer.xr.getReferenceSpace())?.views[0]
  const image = seen?.camera ? renderer.xr.getCameraTexture(seen.camera) : null
  if (image == null) return
  const W = canvas.width, H = canvas.height, w = clips.canvas.width, h = clips.canvas.height, pr = renderer.getPixelRatio()
  // the view's projection and the camera frame, both cut to the view's middle
  const [, , mw, mh] = clips.middle(W, H), kx = W / mw, ky = H / mh
  const eye = renderer.xr.getCamera().cameras[0]
  eye2.matrixWorld.copy(eye.matrixWorld); eye2.matrixWorldInverse.copy(eye.matrixWorldInverse)
  eye2.projectionMatrix.copy(eye.projectionMatrix)
  const e = eye2.projectionMatrix.elements
  for (const i of [0, 4, 8, 12]) e[i] *= kx
  for (const i of [1, 5, 9, 13]) e[i] *= ky
  eye2.projectionMatrixInverse.copy(eye2.projectionMatrix).invert()
  behind.material.uniforms.frame.value = image; behind.material.uniforms.part.value.set(1 / kx, 1 / ky)
  // drawn at the clip's size (smaller only if the picture is), in the picture's lower corner, and copied from there
  const s = Math.min(1, W / w, H / h), vw = Math.floor(w * s), vh = Math.floor(h * s)
  const target = renderer.getRenderTarget(), xrWas = renderer.xr.enabled
  renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false; behind.visible = true
  renderer.setRenderTarget(null); renderer.setViewport(0, 0, vw / pr, vh / pr)
  renderer.render(scene, eye2)
  clips.pen.drawImage(canvas, 0, H - vh, vw, vh, 0, 0, w, h)
  renderer.setViewport(0, 0, W / pr, H / pr)
  behind.visible = false; renderer.shadowMap.autoUpdate = true; renderer.xr.enabled = xrWas
  renderer.setRenderTarget(target)
}

// ---- each frame ----
let then = performance.now(), told = 0
renderer.setAnimationLoop((time, frame) => {
  const now = performance.now(), dt = Math.min(0.05, (now - then) / 1000)
  then = now
  if (ar && frame) {
    const hit = frame.getHitTestResults(ar.source)[0]?.getPose(renderer.xr.getReferenceSpace())
    if (hit) { const p = hit.transform.position; arAt(new THREE.Vector3(p.x, p.y, p.z)) }
    else if (!ar.found && ar.since != null && now - ar.since > 8000) {
      ar.since = null
      say('No table found yet. Keep moving the phone slowly over it, or tap Exit AR.')
    }
  }
  bird.update(dt)
  lightIt()
  renderer.render(scene, camera)
  if (!clips.recording) return
  if (ar && frame) drawClip(frame)
  else if (!renderer.xr.isPresenting) clips.copy(canvas)
  if (Math.floor(clips.seconds) !== told) { told = Math.floor(clips.seconds); buttons() }
})

fitWindow(); buttons()
say('Opening the camera…')
openCamera(true)
