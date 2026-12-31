// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// foen.xyz's home page, the farm (design doc §1; build plan Phase 5, step 1b): the farm's own eggs and birds in the night
// clearing of render/world.html, walked round by tap, drag or keys. Each is drawn by the genesis egg's drawing code from
// its own locking script, as its page draws one (draw.js): a bird grown to its stage on its rock, an egg in its nest in
// its family's colours. A tap on one walks up to it, and its details are typed out over it: the wallet's facts and its
// line back to the first egg, then its own menu: its replays (replay.js), from its life as the site followed it back, its
// DNA scan (scan.js), and, for a bird with a price, the way to buy it. Its sound is sound.js's, from the visitor's first
// tap.
// Over it the real sky (sky.js): the stars and the Milky Way as they stand over the farm at the nearest midnight, the
// Moon where it is, at its phase, and the planets; a star, planet or the Moon gazed at is named, as in grafverse. The world draws at once; the eggs and birds, and the sky's turn, come from the site's
// one answer (farm.js). three.js, shapes.js, lowpoly.js and looks.js are the
// genesis's own (draw-copy/), run before this. The lines taken from the wallet's app and the genesis's pages are named
// where they are copied; checks/home/home-check.mjs pins them.
import { readFarm, walkLine } from './farm.js?v=5'
import { FOENXYZ_FIELDS_BYTES, FOENXYZ_PHASE } from './wallet-copy/src/foenxyz.js'
import { makeReplays } from './replay.js?v=2'
import { makeScan } from './scan.js?v=1'
import { makeSky } from './sky.js?v=2'
import { makeSound } from './sound.js?v=3'

const { rng, jitter, glow } = FOEN.shapes, lowpoly = FOEN.lowpoly
const { EGG, TRAITS, fieldsOf, numberOf, looksOf } = FOEN.genesis
const fromHex = (h) => Uint8Array.from((h.match(/../g) ?? []).map((b) => parseInt(b, 16))) // the genesis's draw.js
const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

// ---- the facts on each label: the wallet's fxFacts, less the lines it reads from the chain's clock ----
const FX_STAGES = 21 // the wallet's FX_STAGES
const sats = (n) => `${n.toLocaleString()} sat${n === 1 ? '' : 's'}` // the wallet's sats
function facts(s) {
  if (s.phase === FOENXYZ_PHASE.EGG) {
    return {
      title: `Egg · generation ${s.generation}`,
      lines: [`replicate: ${sats(s.fee)} to the owner, ${sats(s.reward)} to the holder`],
      traits: "parent's traits",
    }
  }
  return {
    title: `Phoenix · generation ${s.generation} · ${s.stage === 0 ? 'just hatched' : `stage ${s.stage} of ${FX_STAGES}`}`,
    lines: [s.price > 0 ? `for sale at ${sats(s.price)}` : 'not for sale'],
    traits: 'traits',
  }
}

// ---- a thing's details: hidden until it is tapped; once the player has walked up to it, typed out a character at a
// time behind a block cursor, which blinks once all is typed. The rest of each line is laid out unseen, so the label
// keeps its size and place as it types ----
const TYPE_MS = 28 // each character's time; a line's end takes one more
const NEAR = 7 // a thing's details show while the player stands this close to it
let chosen = null // the egg or bird tapped: { it, from }, from the time its typing began, null until the player is beside it
function choose (it) {
  if (chosen?.it === it) return
  if (playing) endPlaying()
  unwind()
  if (chosen) chosen.it.el.hidden = true
  chosen = it == null ? null : { it, from: null }
  if (it) it.typed = -1
}
// what its label says: what it is, then the wallet's facts and its line back to the first egg; once scanned, how its
// traits went
function label (it) {
  it.lines = it.scanned ? [...it.facts.slice(0, 2), ...it.scanned] : it.facts
  it.text = [...it.lines.join('\n')]
  it.total = it.text.length
  it.typed = -1
}
// its first n characters typed, the cursor after them; n -1: none, and no cursor
function typeOut (it, n) {
  let left = n, at = -1
  it.el.replaceChildren(...it.lines.map((l, k) => {
    const cs = [...l], typed = Math.max(0, Math.min(cs.length, left))
    if (n >= 0 && at < 0 && left <= cs.length) at = k
    left -= cs.length + 1
    const d = document.createElement('div'), rest = document.createElement('span')
    d.className = k === 0 ? 'name' : { '▲': 'up', '▼': 'down' }[l[0]] ?? ''
    d.append(cs.slice(0, typed).join(''))
    if (at === k) {
      const c = document.createElement('i')
      c.className = n >= it.total ? 'cur blink' : 'cur'
      d.append(c)
    }
    rest.className = 'rest'
    rest.textContent = cs.slice(typed).join('')
    d.append(rest)
    return d
  }))
  // once all is typed, its menu
  if (n < it.total) return
  const menu = menuOf(it)
  if (menu.children.length > 0) it.el.append(menu)
}

// ---- the land: a clearing in a wide valley; hAt gives the ground's height anywhere ----
function hAt (x, z) {
  const d = Math.hypot(x, z)
  const rim = d > 20 ? (d - 20) * (d - 20) * 0.004 : 0
  const roll = 0.22 * Math.sin(0.31 * x + 1.7) * Math.cos(0.27 * z - 0.4) + 0.12 * Math.sin(0.73 * x - 0.52 * z + 2.1)
  return rim + roll * (0.35 + 0.65 * Math.min(1, Math.max(0, (d - 4) / 8)))
}
// the ring the farm's eggs and birds stand on, wider when it holds more; north (-z) is ahead at the start
const RING = 9, WIDTH = { bird: 5.6, egg: 3 }

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.15
document.body.appendChild(renderer.domElement)

// what shiny feathers reflect
const env = (() => {
  const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene()
  const geo = new THREE.SphereGeometry(10, 32, 16), p = geo.attributes.position, c = new THREE.Color(), col = []
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 10
    c.set(y > 0 ? '#1b2850' : '#0a0c14').lerp(new THREE.Color('#3a4a80'), Math.max(0, 1 - Math.abs(y) * 3))
    col.push(c.r, c.g, c.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })))
  const lamp = (color, power, pos, r) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }))
    m.position.set(...pos); s.add(m)
  }
  lamp('#e8eeff', 6, [-4, 5, -6], 0.8)
  lamp('#c8d4ff', 3, [-3, 4, 6], 1.6)
  lamp('#ff9a40', 4, [3, -1, 2], 1.2)
  const t = pm.fromScene(s, 0.04).texture
  pm.dispose()
  return t
})()

const scene = new THREE.Scene()
scene.background = new THREE.Color('#03060d')
scene.fog = new THREE.Fog('#1a2440', 24, 150)
const solids = [] // circles the player cannot walk into: { x, z, r }

// the sky travels with the player: a dome dark overhead and lighter at the horizon, then the real stars, the Milky Way
// and the Moon, turned once the site's answer says when (sky.js)
const sky = new THREE.Group()
scene.add(sky)
{
  const geo = new THREE.SphereGeometry(300, 32, 16), p = geo.attributes.position, c = new THREE.Color(), col = []
  const top = new THREE.Color('#03060d'), mid = new THREE.Color('#0b1326'), hor = new THREE.Color('#1d2946'), low = new THREE.Color('#161c2e')
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 300
    if (y >= 0) c.copy(hor).lerp(mid, Math.min(1, y / 0.35)).lerp(top, Math.max(0, (y - 0.35) / 0.65))
    else c.copy(hor).lerp(low, Math.min(1, -y / 0.15))
    col.push(c.r, c.g, c.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false,
    depthWrite: false, toneMapped: false }))
  dome.renderOrder = -1
  sky.add(dome)
}
const heavens = makeSky({ THREE, glow })
sky.add(heavens.group)

// far mountains all the way round, above the valley's rim
{
  const M = rng(5), mat = new THREE.MeshStandardMaterial({ color: '#2b3656', roughness: 1, flatShading: true })
  for (let i = 0; i < 44; i++) {
    const h = 18 + M() * 18, a = (i + M() * 0.6) / 44 * Math.PI * 2, d = 92 + M() * 22
    const mt = new THREE.Mesh(jitter(new THREE.ConeGeometry(16 + M() * 12, h, 6, 2), 1.4, i), mat)
    mt.position.set(Math.sin(a) * d, h / 2 - 2, -Math.cos(a) * d)
    scene.add(mt)
  }
}

// the ground: a grid nudged sideways so its facets are uneven, each facet its own shade
const land = (() => {
  const SIZE = 170, SEG = 85, g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG)
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i)
    if (Math.abs(x) < SIZE / 2 - 0.1 && Math.abs(z) < SIZE / 2 - 0.1) { const R = rng(i + 11); x += (R() - 0.5) * 1.3; z += (R() - 0.5) * 1.3 }
    p.setXYZ(i, x, hAt(x, z), z)
  }
  const flat = g.toNonIndexed(), fp = flat.attributes.position, col = [], c = new THREE.Color(), R = rng(17)
  for (let f = 0; f < fp.count; f += 3) {
    c.set(R() < 0.18 ? '#26363a' : '#262d3e').offsetHSL(0, 0, (R() - 0.5) * 0.035)
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b)
  }
  flat.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  const mesh = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }))
  scene.add(mesh)
  return mesh
})()

// trees, stones and glowing crystals beyond the ring
const UP = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new THREE.Vector3(), p4 = new THREE.Vector3()
{
  const R = rng(31), N = 90
  const crown = jitter(new THREE.ConeGeometry(1.1, 3.4, 7, 2), 0.12, 3).translate(0, 2.55, 0)
  const trunk = new THREE.CylinderGeometry(0.14, 0.2, 1, 5).translate(0, 0.5, 0)
  const crowns = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true }), N)
  const trunks = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: '#2a2018', roughness: 1, flatShading: true }), N)
  for (let i = 0; i < N; i++) {
    const a = R() * Math.PI * 2, d = RING + 8 + R() * 34, x = Math.sin(a) * d, z = -Math.cos(a) * d, s = 0.8 + R() * 0.9
    m4.compose(p4.set(x, hAt(x, z) - 0.1, z), q4.setFromAxisAngle(UP, R() * 6.3), s4.set(s, s * (0.85 + R() * 0.4), s))
    crowns.setMatrixAt(i, m4); trunks.setMatrixAt(i, m4)
    crowns.setColorAt(i, new THREE.Color('#1d3a3c').offsetHSL((R() - 0.5) * 0.05, 0, (R() - 0.5) * 0.05))
    solids.push({ x, z, r: 0.45 * s })
  }
  scene.add(crowns, trunks)
  const stones = new THREE.InstancedMesh(jitter(new THREE.IcosahedronGeometry(1, 0), 0.12, 7),
    new THREE.MeshStandardMaterial({ color: '#3a3f4c', roughness: 1, flatShading: true }), 60)
  for (let i = 0; i < 60; i++) {
    const a = R() * Math.PI * 2, d = RING + 3 + R() * 40, x = Math.sin(a) * d, z = -Math.cos(a) * d, s = 0.2 + R() * 0.7
    m4.compose(p4.set(x, hAt(x, z), z), q4.setFromAxisAngle(UP, R() * 6.3), s4.set(s, s * 0.6, s * (0.7 + R() * 0.5)))
    stones.setMatrixAt(i, m4)
    if (s > 0.5) solids.push({ x, z, r: s })
  }
  scene.add(stones)
  const crystal = new THREE.MeshStandardMaterial({ color: '#7d95ff', emissive: '#3a52d8', emissiveIntensity: 0.9, roughness: 0.3, flatShading: true })
  for (let k = 0; k < 7; k++) {
    const a = (k + R() * 0.5) / 7 * Math.PI * 2 + 0.4, d = RING + 4 + R() * 7, x = Math.sin(a) * d, z = -Math.cos(a) * d, y = hAt(x, z)
    for (let j = 0; j < 4; j++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), crystal)
      shard.scale.set(1, 3 + R() * 2, 1)
      shard.position.set(x + (R() - 0.5) * 0.6, y + 0.35, z + (R() - 0.5) * 0.6)
      shard.rotation.set((R() - 0.5) * 0.7, R() * 6, (R() - 0.5) * 0.7)
      scene.add(shard)
    }
    const g = glow(THREE, '#5a78ff', 2.4, 0.35); g.position.set(x, y + 0.7, z); scene.add(g)
    solids.push({ x, z, r: 0.7 })
  }
}

// a soft dark patch under a thing, so it sits on the ground
const shadowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gr.addColorStop(0, 'rgba(0,0,0,0.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
})()
function shadow (x, z, r) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }))
  m.rotation.x = -Math.PI / 2
  m.position.set(x, hAt(x, z) + 0.06, z)
  scene.add(m)
  return m
}

// tapping a thing walks up to it: each has an unseen column to tap
const hits = [], hitMat = new THREE.MeshBasicMaterial({ visible: false })
function hitColumn (it, r, h, at) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), hitMat)
  m.position.set(at.x, at.y + h / 2, at.z)
  m.userData.item = it
  scene.add(m); hits.push(m)
  return m
}
const away = (c, p, d) => { const dx = p.x - c.x, dz = p.z - c.z, l = Math.hypot(dx, dz) || 1; return { x: c.x + dx / l * d, z: c.z + dz / l * d } }

// a phoenix on its rock, the bird's left side to the middle
const ROCK = { c: [0, -0.55, 0.3], s: [2.4, 0.9, 2.0] }
const rockGeo = jitter(new THREE.IcosahedronGeometry(1, 2), 0.06, 3)
const rockMat = new THREE.MeshStandardMaterial({ color: '#3a3f4c', roughness: 1, flatShading: true })
function placeBird (it) {
  const base = hAt(it.x, it.z), th = -it.a
  const cos = Math.cos(th), sin = Math.sin(th)
  const world = (lx, ly, lz) => new THREE.Vector3(it.x + lx * cos + lz * sin, base + ly, it.z - lx * sin + lz * cos)
  const rockTop = (lx, lz) => {
    const u = (lx - ROCK.c[0]) / ROCK.s[0], w = (lz - ROCK.c[2]) / ROCK.s[2]
    return ROCK.c[1] + ROCK.s[1] * Math.sqrt(Math.max(0, 1 - u * u - w * w)) + 0.04
  }
  // the tail rests on the rock, or on the ground beyond it
  const ground = (lx, lz) => { const w = world(lx, 0, lz); return Math.max(rockTop(lx, lz), hAt(w.x, w.z) - base + 0.04) }
  const unit = new THREE.Group()
  unit.position.set(it.x, base, it.z); unit.rotation.y = th
  const rock = new THREE.Mesh(rockGeo, rockMat)
  rock.scale.set(...ROCK.s); rock.position.set(...ROCK.c)
  unit.add(rock)
  // the genesis's placeBird: a bird at its stage (0 to 21), scaled about its feet so a young one stands where a grown one does
  const { shape, size } = lowpoly.grown(it.traits.shape, it.stage / 21)
  const bird = lowpoly.drawPhoenix(THREE, { ...it.traits, shape }, ground, env)
  const [fx, fz] = lowpoly.FEET, fy = ground(fx, fz)
  bird.scale.setScalar(size); bird.position.set(fx * (1 - size), fy * (1 - size), fz * (1 - size))
  unit.add(bird)
  scene.add(unit)
  // its head, and the label over it, where a grown bird's would be, scaled about its feet as the bird is
  const about = (x, y, z) => world(fx + (x - fx) * size, fy + (y - fy) * size, fz + (z - fz) * size)
  it.bird = bird; it.size = size
  it.unit = unit; it.ground = ground // where its replays are drawn
  it.center = world(0, 0, 0.3)
  it.look = about(0.15, 1.75, 0.2)
  it.anchor = about(0, 3.55, 0)
  solids.push({ x: it.center.x, z: it.center.z, r: 2.5 })
  it.parts = [unit, shadow(it.center.x, it.center.z, 3.2)]
  // stand off its left side and a little ahead of it; from behind, off its right
  const left = { x: sin, z: cos }, front = { x: cos, z: -sin }
  it.standFrom = (p) => {
    const side = (p.x - it.center.x) * left.x + (p.z - it.center.z) * left.z >= 0 ? 1 : -1
    return { x: it.center.x + left.x * side * 4.4 + front.x * 1.6, z: it.center.z + left.z * side * 4.4 + front.z * 1.6 }
  }
  it.parts.push(hitColumn(it, 1.7, 3.6, new THREE.Vector3(it.center.x, base, it.center.z)))
}

// an egg in its nest on a flat stone, in its family's colours: those of the bird whose traits it carries
const stoneGeo = jitter(new THREE.CylinderGeometry(0.72, 0.85, 0.3, 8), 0.04, 5)
function placeEgg (it) {
  const base = hAt(it.x, it.z)
  const stone = new THREE.Mesh(stoneGeo, rockMat)
  stone.position.set(it.x, base - 0.05, it.z); stone.scale.set(0.75, 1, 0.75)
  scene.add(stone)
  const g = lowpoly.drawEgg(THREE, it.traits, [it.x, base + 0.1, it.z], { family: true })
  scene.add(g)
  it.egg = g // hidden while its replay shows where it came from
  it.light = g.children.find(o => o.isPointLight)
  it.halo = g.children.find(o => o.isSprite)
  it.center = new THREE.Vector3(it.x, base, it.z)
  it.look = new THREE.Vector3(it.x, base + 0.45, it.z)
  it.anchor = new THREE.Vector3(it.x, base + 1.3, it.z)
  solids.push({ x: it.x, z: it.z, r: 0.95 })
  // where its replay draws the bird that burst into it, if one did: a bird's frame, its stone for the rock, the bird's
  // left side to the middle
  const th = -it.a, cos = Math.cos(th), sin = Math.sin(th), unit = new THREE.Group()
  unit.position.set(it.x, base, it.z); unit.rotation.y = th
  scene.add(unit)
  it.unit = unit
  it.ground = (lx, lz) => Math.max(Math.hypot(lx, lz) < 0.54 ? 0.1 : -Infinity, hAt(it.x + lx * cos + lz * sin, it.z - lx * sin + lz * cos) - base + 0.04)
  it.parts = [stone, g, shadow(it.x, it.z, 1.1), unit]
  it.standFrom = (p) => away(it.center, p, 2.3)
  it.parts.push(hitColumn(it, 0.65, 1.2, it.center))
}

// light: the sky, a cool key from behind the start's left, the moon's side as a rim
scene.add(new THREE.HemisphereLight('#5a6a9a', '#141420', 0.8))
const key = new THREE.DirectionalLight('#d6dcff', 1.6); key.position.set(-20, 40, 60); scene.add(key)
const rim = new THREE.DirectionalLight('#9fb4ff', 1.4); rim.position.set(-40, 60, -60); scene.add(rim)

// ---- the farm's eggs and birds: placed on the ring once the farm is read, placed again if what it holds changes ----
const items = []
const SHARED = new Set([rockGeo, stoneGeo, rockMat, hitMat]) // every egg's and bird's, kept when one is taken away
const freed = (o) => o.traverse((x) => {
  if (!SHARED.has(x.geometry)) x.geometry?.dispose()
  for (const mt of [x.material].flat()) if (mt != null && !SHARED.has(mt)) mt.dispose()
})
// ---- the menu under a tapped egg's or bird's details: its replays, two for a bird, one for an egg, once the site knows
// its life; its DNA scan, once its own traits are known, and after it the way to all 42 of them (pet/); and for a bird with
// a price, the wallet's page to buy it: AR (ar/) is for a bird of the player's own, from its 3D view (pet/). A replay or a
// scan plays where the egg or bird stands, its lines in its label, the view turned to it; one who drags, walks or zooms
// while it plays has the view to themselves. A replay ends with the egg or bird as it stands now, the player back where
// they stood. A scan ends with its strands still round it, until another is tapped ----
let replay = null, scan = null // each made when first wanted, once the camera is
let playing = null // the replay or scan under way, `by` which of the two
let wound = null // the scan whose strands stand
function menuOf (it) {
  const m = document.createElement('div')
  m.className = 'menu'
  const kinds = it.kind === 'bird' ? [['burstHatch', 'Burst and hatch'], ['hatchNow', 'Hatch to now']] : [['burst', 'Burst']]
  for (const [kind, label] of it.life ? kinds : []) {
    const b = document.createElement('button')
    b.type = 'button'; b.textContent = `▶ ${label}`
    b.addEventListener('click', (e) => { e.stopPropagation(); playReplay(it, kind) })
    m.append(b)
  }
  const link = (text, href) => { const a = document.createElement('a'); a.href = href; a.textContent = text; m.append(a) }
  // the 3D view draws it from its script's own fields, carried in the link
  if (it.scanned) link('🧬 All 42 traits', `pet/#script=${it.r.lockHex.slice(0, 2 * FOENXYZ_FIELDS_BYTES)}${it.kind === 'egg' ? `&dna=${toHex(it.r.own)}` : ''}&scanned=1`)
  else if (it.r.own) {
    const b = document.createElement('button')
    b.type = 'button'; b.textContent = '🧬 DNA scan'
    b.addEventListener('click', (e) => { e.stopPropagation(); playScan(it) })
    m.append(b)
  }
  // the wallet's own buy link (fxBuyLink)
  if (it.r.state.price > 0) link('🛒 Buy it and film it in AR', `https://wallet.foen.xyz/#fx=${it.r.txId}:${it.r.outputIndex}`)
  return m
}
function playScan (it) {
  if (playing) endPlaying()
  scan ??= makeScan({ THREE, scene, camera, glow, lowpoly })
  wound = playing = Object.assign(scan.start(it), { by: scan })
  sound.live(it, it.kind === 'egg' ? 1 : 2, 6, (ctx, to) => scan.tune(wound, ctx, to)) // a bird is stood back from twice as far
}
function unwind () {
  if (wound == null) return
  scan.unwind(wound); sound.over()
  delete wound.it.scanned; label(wound.it)
  wound = null
}
function playReplay (it, kind) {
  if (playing) endPlaying()
  unwind()
  replay ??= makeReplays({ THREE, scene, camera, lowpoly, glow, rng, env, traitsOf: (hex) => ({ ...TRAITS, ...looksOf(fromHex(hex)) }) })
  playing = Object.assign(replay.start(it, kind), { by: replay, home: { x: me.x, z: me.z } })
  sound.replay(it, playing.moments)
}
// ended: it ran its course. After a replay the view turns back to the egg or bird and the player walks back to where they
// stood, unless they took the view while it played; after a scan its label types what the scan found, under its name
function endPlaying (ended = false) {
  const { it, by, free, home, says } = playing
  by.stop(playing)
  if (!ended || !says) sound.over()
  playing = null
  delete it.el.dataset.replay
  if (chosen?.it !== it) return
  if (says && ended) {
    it.scanned = says; label(it)
    it.typed = [...it.lines.slice(0, 2).join('\n')].length
    chosen.from = performance.now() - it.typed * TYPE_MS
  } else it.typed = it.total
  typeOut(it, it.typed)
  if (ended && home && !free) walkTo(home.x, home.z, it.look)
}

function place (rows) {
  const at = (r) => `${r.txId}:${r.outputIndex}`
  if (rows.map(at).join() !== items.map((it) => at(it.r)).join()) {
    choose(null)
    for (const it of items.splice(0)) {
      for (const p of it.parts) { scene.remove(p); freed(p) }
      hits.splice(hits.indexOf(it.parts.at(-1)), 1)
      solids.splice(solids.indexOf(it.solid), 1)
      it.el.remove()
    }
    const now = rows.map((r) => {
      // the genesis's draw.js: what to draw, from the token's own locking script
      const token = fieldsOf(fromHex(r.lockHex))
      const isEgg = numberOf(token.phase) === EGG
      const stage = Math.max(0, Math.min(21, numberOf(token.stage)))
      const traits = { ...TRAITS, ...looksOf(token.traits) }
      return { r, kind: isEgg ? 'egg' : 'bird', stage, traits }
    })
    const total = now.reduce((a, it) => a + WIDTH[it.kind], 0)
    const ring = Math.max(RING, total / (2 * Math.PI))
    let along = -total / 2
    for (const it of now) {
      it.a = (along + WIDTH[it.kind] / 2) / ring
      along += WIDTH[it.kind]
      const r = ring + (it.kind === 'egg' ? -1.4 : 0.4)
      it.x = Math.sin(it.a) * r
      it.z = -Math.cos(it.a) * r
      it.kind === 'bird' ? placeBird(it) : placeEgg(it)
      it.solid = solids.at(-1)
      it.el = document.createElement('div')
      it.el.className = 'tag'
      it.el.hidden = true
      document.body.appendChild(it.el)
      items.push(it)
    }
    // a player who has not moved yet starts where all of them are in view
    if (walk == null && me.x === START.x && me.z === START.z) {
      START.z = startFor(items)
      Object.assign(me, { z: START.z, y: hAt(START.x, START.z) + EYE })
    }
  }
  // each label: what it is, bold, then the wallet's facts and its line back to the first egg; a label being typed is
  // typed again as it now reads, from where it was
  items.forEach((it, i) => {
    it.r = rows[i]
    it.life = it.r.life ?? null
    const f = facts(it.r.state), [name, ...rest] = f.title.split(' · ')
    it.facts = [name, rest.join(' · '), ...f.lines, walkLine(it.r.walk)]
    label(it)
    if (chosen?.it !== it) typeOut(it, -1)
  })
}

const touch = matchMedia('(pointer: coarse)').matches
const hint = document.createElement('div')
hint.className = 'hint'
hint.textContent = touch ? 'Drag to look · tap to walk · double-tap to go back'
  : 'Drag to look · click to walk · arrow keys or WASD · double-click to go back'
document.body.appendChild(hint)

// ---- the sound: a browser lets a page be heard from its first tap or key; from then on a button turns it off and on. A
// page the browser kept from before there was a button goes without one ----
const heard = document.getElementById('sound'), sound = makeSound({ began: () => { if (heard) heard.hidden = false } })
for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(type, () => sound.wake(), true)
heard?.addEventListener('click', () => { sound.toggle(); heard.textContent = sound.on ? '🔊' : '🔇'; heard.setAttribute('aria-pressed', String(sound.on)) })
document.addEventListener('visibilitychange', () => sound.seen(!document.hidden))

// ---- the player: eyes 1.75 above the ground; yaw 0 looks north ----
const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 700)
camera.rotation.order = 'YXZ'
const EYE = 1.75, SPEED = 3.2
const START = { x: 0, z: 6.2, yaw: 0, pitch: -0.1 }
// back far enough that every egg and bird is in view across, ahead; an upright phone sees less across
function startFor (items) {
  const half = 0.85 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect)
  let z = 6.2
  while (z < 40 && !items.every((it) => Math.abs(Math.atan2(it.x, z - it.z)) < half)) z += 0.5
  return z
}
const me = { ...START, y: hAt(START.x, START.z) + EYE }
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
function fit () {
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  // about 75 degrees across, whatever the window's shape
  const v = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(37.5)) / camera.aspect)
  camera.fov = clamp(THREE.MathUtils.radToDeg(v), 50, 85)
  camera.updateProjectionMatrix()
}
fit()
addEventListener('resize', fit)

function moveBy (dx, dz) {
  me.x += dx; me.z += dz
  for (const c of solids) {
    const ex = me.x - c.x, ez = me.z - c.z, d = Math.hypot(ex, ez)
    if (d < c.r) { const k = c.r / Math.max(d, 1e-6); me.x = c.x + ex * k; me.z = c.z + ez * k }
  }
  const d = Math.hypot(me.x, me.z)
  if (d > 50) { me.x *= 50 / d; me.z *= 50 / d }
}
const aim = (p) => { const dx = p.x - me.x, dz = p.z - me.z; return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(p.y - me.y, Math.hypot(dx, dz)) } }
function turn (want, k) {
  const dy = ((want.yaw - me.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, dp = want.pitch - me.pitch
  k = Math.min(1, k)
  me.yaw += dy * k; me.pitch += dp * k
  return Math.abs(dy) + Math.abs(dp)
}

// walking: to a spot on the ground, or up to a thing to look at it; dragging while walking stops the turning
let walk = null
const walkTo = (x, z, look, face) => { walk = { x, z, look, face, free: false, stuck: 0 } }
const keys = new Set()
addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); keys.add(k); if (k.startsWith('arrow')) e.preventDefault() })
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()))
addEventListener('blur', () => keys.clear())
function step (dt) {
  const has = (...ks) => ks.some(k => keys.has(k))
  const f = has('w', 'arrowup') - has('s', 'arrowdown'), s = has('d') - has('a'), t = has('arrowleft', 'q') - has('arrowright', 'e')
  if (f || s || t) {
    walk = null
    if (playing) playing.free = true
    me.yaw += t * 1.6 * dt
    const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw)
    moveBy((fx * f + rx * s) * SPEED * dt, (fz * f + rz * s) * SPEED * dt)
  } else if (walk) {
    const dx = walk.x - me.x, dz = walk.z - me.z, d = Math.hypot(dx, dz)
    if (d > 0.04) {
      const bx = me.x, bz = me.z, k = Math.min(d, SPEED * dt * Math.min(1, 0.35 + d * 0.5)) / d
      moveBy(dx * k, dz * k)
      walk.stuck = Math.hypot(me.x - bx, me.z - bz) < SPEED * dt * 0.05 ? walk.stuck + dt : 0
      if (walk.stuck > 0.3) { walk.x = me.x; walk.z = me.z }
      if (!walk.free) turn(walk.look && d < 3.5 ? aim(walk.look) : { yaw: Math.atan2(-dx, -dz), pitch: -0.08 }, dt * 3)
    } else {
      const want = walk.free ? null : walk.look ? aim(walk.look) : walk.face
      if (!want || turn(want, dt * 4) < 0.003) walk = null
    }
  }
  me.y += (hAt(me.x, me.z) + EYE - me.y) * Math.min(1, dt * 8)
}

const el = renderer.domElement, pointers = new Map(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
let press = null, pinch = 0, lastTap = 0
function tap (x, y) {
  const now = performance.now()
  if (now - lastTap < 350) { lastTap = 0; choose(null); walkTo(START.x, START.z, null, { yaw: START.yaw, pitch: START.pitch }); return }
  lastTap = now
  ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2)
  ray.setFromCamera(ndc, camera)
  const hit = ray.intersectObjects([...hits, land], false)[0]
  if (!hit) return
  const it = hit.object.userData.item
  if (it) { const s = it.standFrom(me); walkTo(s.x, s.z, it.look) }
  else walkTo(hit.point.x, hit.point.z, null)
  choose(it ?? null)
}
el.addEventListener('pointerdown', (e) => {
  el.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, [e.clientX, e.clientY])
  press = pointers.size === 1 ? { t: performance.now(), moved: 0 } : null
})
el.addEventListener('pointermove', (e) => {
  const was = pointers.get(e.pointerId)
  if (!was) return
  pointers.set(e.pointerId, [e.clientX, e.clientY])
  if (pointers.size === 1) {
    const dx = e.clientX - was[0], dy = e.clientY - was[1]
    if (press) press.moved += Math.abs(dx) + Math.abs(dy)
    if (!press || press.moved > 6) {
      me.yaw += dx * 0.005
      me.pitch = clamp(me.pitch + dy * 0.005, -1.3, 1.3)
      if (walk) walk.free = true
      if (playing) playing.free = true
    }
  } else if (pointers.size === 2) {
    press = null
    const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1])
    if (pinch) { walk = null; if (playing) playing.free = true; moveBy(-Math.sin(me.yaw) * (d - pinch) * 0.03, -Math.cos(me.yaw) * (d - pinch) * 0.03) }
    pinch = d
  }
})
const lift = (e) => {
  pointers.delete(e.pointerId); pinch = 0
  if (press && e.type === 'pointerup' && press.moved <= 6 && performance.now() - press.t < 500) tap(e.clientX, e.clientY)
  press = null
}
el.addEventListener('pointerup', lift)
el.addEventListener('pointercancel', lift)
el.addEventListener('wheel', (e) => {
  e.preventDefault(); walk = null
  if (playing) playing.free = true
  const k = e.deltaY < 0 ? 0.7 : -0.7
  moveBy(-Math.sin(me.yaw) * k, -Math.cos(me.yaw) * k)
}, { passive: false })

// ---- each frame: walk, breathe, glow, draw, place the labels ----
const v3 = new THREE.Vector3(), mark = document.querySelector('.mark')
let then = performance.now()
// the birds breathe and the eggs glow, by the clock
function life (t) {
  items.forEach((it, i) => {
    if (it.bird) it.bird.scale.y = it.size * (1 + 0.008 * Math.sin(t * 1.5 + i * 1.7))
    if (it.light) {
      const p = 0.5 + 0.5 * Math.sin(t * 1.3 + i)
      it.light.intensity = 3.5 * (0.7 + 0.45 * p)
      it.halo.material.opacity = 0.7 * (0.75 + 0.35 * p)
    }
  })
}
function frame (now) {
  const dt = Math.min(0.25, Math.max(0, (now - then) / 1000)), t = now / 1000
  then = now
  const { x, z } = me
  step(dt)
  const walked = Math.hypot(me.x - x, me.z - z)
  sound.frame(me, walked, items, t)
  life(t)
  // closer to what is scanned, until the player walks on
  if (wound && walked > 1e-3) wound.zoom = 1
  const zoom = wound?.zoom ?? 1
  if (Math.abs(camera.zoom - zoom) > 1e-3) { camera.zoom += (zoom - camera.zoom) * Math.min(1, dt * 4); camera.updateProjectionMatrix() }
  camera.position.set(me.x, me.y, me.z)
  camera.rotation.set(me.pitch, me.yaw, 0)
  sky.position.set(me.x, 0, me.z)
  if (wound) scan.turn(wound, t)
  renderer.render(scene, camera)
  heavens.update(camera, playing != null) // what the player gazes at in the sky, named; not while a replay or a scan turns the view
  // the tapped thing's details once the player stands beside it, over it while it is in view, the whole label on the
  // screen; walking away hides them
  if (chosen) {
    const it = chosen.it, d = Math.hypot(it.center.x - me.x, it.center.z - me.z)
    if (chosen.from == null && walk == null && d < NEAR) { chosen.from = now; sound.greet(it) }
    else if (chosen.from != null && d > NEAR + 1) choose(null)
  }
  // a replay or a scan under way: its lines in the label, its name over them, and the view on it, until it ends
  if (playing) {
    const r = playing.by.update(playing, t)
    if (r == null) endPlaying(true)
    else {
      playing.anchor = r.anchor
      if (!playing.free) {
        if (r.look) turn(aim(r.look), dt * 3.5)
        if (r.stand) { const k = Math.min(1, dt * 3.5); moveBy((r.stand.x - me.x) * k, (r.stand.z - me.z) * k) }
      }
      if (chosen?.it === playing.it) {
        const it = playing.it, key = r.lines.join('\n')
        if (it.el.dataset.replay !== key) {
          it.el.dataset.replay = key
          it.el.replaceChildren(...[it.lines[0], ...r.lines].map((l, k) => { const d = document.createElement('div'); if (k === 0) d.className = 'name'; d.textContent = l; return d }))
        }
      }
    }
  }
  if (chosen?.from != null) {
    const it = chosen.it, n = Math.min(it.total, Math.floor((now - chosen.from) / TYPE_MS))
    if (n !== it.typed && playing?.it !== it) {
      for (let k = Math.max(0, it.typed); k < n; k++) sound.typed(it.text[k], (now - chosen.from - (k + 1) * TYPE_MS) / 1000, it)
      it.typed = n; typeOut(it, n)
    }
    v3.copy(it.look).project(camera)
    it.el.hidden = !(v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1)
    if (!it.el.hidden) {
      v3.copy((playing?.it === it && playing.anchor) || wound?.anchor || it.anchor).project(camera)
      const w = it.el.offsetWidth / 2 + 6, h = it.el.offsetHeight + 4
      it.el.style.left = clamp((v3.x + 1) / 2 * innerWidth, w, innerWidth - w) + 'px'
      it.el.style.top = clamp((1 - v3.y) / 2 * innerHeight, h + 8, innerHeight - 8) + 'px'
    }
  }
  // the page's name gives way to a label that reaches it, on a small screen
  const at = mark.getBoundingClientRect(), tag = chosen?.it.el.getBoundingClientRect()
  mark.style.visibility = tag?.width > 0 && tag.left < at.right && tag.top < at.bottom ? 'hidden' : ''
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

// A link opened inside another app suggests opening it in the phone's browser (design doc §1): an app's own view
// may not give a page the camera or the phone's location. Android's views name themselves "wv"; iOS's lack Safari's
// name; the rest name their app.
const ua = navigator.userAgent
const inApp = /FBAN|FBAV|FB_IAB|Instagram|\bLine\/|MicroMessenger|BytedanceWebview|musical_ly|TikTok|Snapchat|LinkedInApp|Pinterest|Barcelona/.test(ua)
  || (/Android/.test(ua) && /; wv\)/.test(ua))
  || (/iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua))
document.getElementById('in-app').hidden = !inApp

readFarm({ changed: (rows, answer) => { place(rows); heavens.set(answer?.sky) } })
