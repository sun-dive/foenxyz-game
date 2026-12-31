// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// foen.xyz/pet: a player's own eggs and birds, one at a time, in 3D with their 42 traits, opened from their wallet, or one
// scanned on the farm. The link carries what the page draws, all of it public; what follows the # is never sent to the site.
//   #script=<a token's locking script, or its fields alone, hex>   once for each egg and bird
//   &dna=<42 traits, hex>   after an egg's script: the egg's own traits, once its block is mined
//   &scanned=1              after a script: its DNA has been scanned already, on the farm
//   &at=<n>                 which of them to open on, from 0; the wallet adds it for those it holds, and only then
// An egg's script lists its parent's traits until it hatches; its own are fixed by the block it was mined in. The DNA scan
// shows those: each trait, the step it took from the parent's, and the chick and the grown bird it hatches into. A bird's
// traits are in its script, so they are listed at once, and its scan winds them round it. A bird the wallet holds leads on
// to the AR page (ar/), where it stands on its owner's own table to be filmed.
// The token and the night round it are drawn by the genesis's own code (draw-copy/), run before this.
(function () {
'use strict'
const { EGG, TRAITS, LOOKS, fieldsOf, numberOf, looksOf, paintedLooksOf } = FOEN.genesis
const { create, placeBird, placeEgg, remove, look, orbit } = FOEN.scene
const $ = (id) => document.getElementById(id)
const fromHex = (h) => Uint8Array.from((h.match(/../g) ?? []).map((b) => parseInt(b, 16)))
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), ease = (t) => t * t * (3 - 2 * t)
const GROWN = 21, MIDDLE = 63

// ---- the 42 traits, in the covenant's order: each one's name, its two ends (foenxyz-traits.txt), the part of the bird it
// shows on, and what its bar is made of ----
const colours = (name, part, paint) => [[`${name}: colour depth`, 'dark', 'rich', part, 'depth', paint],
  [`${name}: hue`, 'gold', 'orange-gold', part, 'hue', paint], [`${name}: pattern`, 'two-tone', 'rainbow', part, 'pattern', paint]]
const LIST = [
  ['Neck', 'short', 'long', 'neck', 'size'], ['Chest', 'small', 'big', 'chest', 'size'], ['Body', 'slender', 'plump', 'body', 'size'],
  ['Head', 'small', 'big', 'head', 'size'], ['Crest height', 'none', 'twice as tall', 'crest', 'size'],
  ['Tail length', 'almost none', 'long', 'tail', 'size'], ['Wings', "a kiwi's", "an eagle's", 'wings', 'size'],
  ['Legs', 'very short', 'tall', 'legs', 'size'], ['Beak length', 'short', 'twice as long', 'beak', 'size'],
  ['Eye size', 'small', 'twice as large', 'eyes', 'size'], ['Feet', 'chicken feet', 'eagle talons', 'feet', 'size'],
  ['Beak shape', 'broad and flat', 'hooked', 'beak', 'plain'], ['Beak size', 'fine', 'heavy', 'beak', 'size'],
  ['Crest feathers', '3', '11', 'crest', 'size'], ['Tail feathers', '1', '63', 'tail', 'size'],
  ...colours('Crest', 'crest', 'crest'), ...colours('Head', 'head', 'head'), ...colours('Neck', 'neck', 'neck'),
  ...colours('Body', 'body', 'body'), ...colours('Wing feathers', 'wings', 'wing'), ...colours('Tail feathers', 'tail', 'tail'),
  ['Shine', 'pearly', 'metallic', 'body', 'shine'], ['Eye brightness', 'coal black', 'diamond white', 'eyes', 'depth', 'eye'],
  ['Eye hue', 'gold', 'orange-gold', 'eyes', 'hue', 'eye'],
  ['Beak and talons: depth', 'dark', 'rich', 'beak', 'depth', 'beak'], ['Beak and talons: hue', 'gold', 'orange-gold', 'beak', 'hue', 'beak'],
  ['Legs and feet: depth', 'dark', 'rich', 'legs', 'depth', 'legs'], ['Legs and feet: hue', 'gold', 'orange-gold', 'legs', 'hue', 'legs'],
  ['Strength', '', '', null, 'plain'], ['Personality', '', '', null, 'plain'],
]
const CREST_FEATHERS = 13, TAIL_FEATHERS = 14

// ---- the player's eggs and birds, from the link ----
function petsOf (hash) {
  const pets = []
  for (const [k, v] of new URLSearchParams(hash)) {
    if (k === 'script') {
      const token = /^([0-9a-f]{2})+$/i.test(v) ? fieldsOf(fromHex(v)) : null
      if (token == null || token.traits.some((b) => b > 2 * MIDDLE)) continue
      const egg = numberOf(token.phase) === EGG
      pets.push({ egg, generation: numberOf(token.generation), stage: egg ? 0 : clamp(numberOf(token.stage), 0, GROWN),
        hex: v, script: token.traits, own: egg ? null : token.traits, scanned: false })
    }
    if (k === 'scanned' && pets.length > 0) pets.at(-1).scanned = true
    // an egg's own traits: each at most one step from its parent's
    const last = pets.at(-1), dna = k === 'dna' && last?.egg && /^[0-9a-f]{84}$/i.test(v) ? fromHex(v) : null
    if (dna?.every((b, i) => b <= 2 * MIDDLE && Math.abs(b - last.script[i]) <= 1)) last.own = dna
  }
  for (const p of pets) p.scanned &&= p.own != null
  return pets
}
const link = () => { try { return decodeURIComponent(location.hash.slice(1)) } catch { return location.hash.slice(1) } }

// ---- the picture ----
const { renderer, scene, env, camera } = create($('view'))
const canvas = renderer.domElement
let pets = [], at = 0
let held = false // the wallet holds them
let way = 'now' // an egg: egg, chick or grown; a bird: now or grown
let shown = null // what stands in the picture: { bird or egg, size, stage, traits }
let part = null // the part of the bird looked at closely, null for the whole
let picked = null // the trait tapped, whose part that is
const free = { x: 0, y: 0, w: 1, h: 1 } // the part of the screen the words leave free
const aside = { x: 0, y: 0 } // how far its middle stands from the screen's
const view = { turn: 0, tilt: 1.5, dist: 5 }, target = new THREE.Vector3()
let home = { ...view }, glide = null, growing = null, scan = null

// every corner of some of the token's pieces, where they stand; of the body's swept tube, those from one ring to another
function pointsOf (pieces, rings = null) {
  const out = []
  for (const piece of pieces) piece.traverse((o) => {
    if (!o.isMesh) return
    o.updateWorldMatrix(true, false)
    const p = o.geometry.attributes.position
    for (let i = 0; i < p.count; i++) if (rings == null || (i < 105 && i >= 7 * rings[0] && i < 7 * (rings[1] + 1))) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld))
  })
  return out
}
// a bird's pieces by part: the drawing adds them in one order (lowpoly.js, drawPhoenix): body, head, beak, eyes, crest and
// its glow, two wings, tail, then two legs of 9 pieces: the leg, and four toes each with its claw
function piecesOf (bird, name) {
  const c = bird.children, wing = c.findIndex((o) => o.isGroup), legs = c.length - 18, meshes = c.slice(3, wing).filter((o) => o.isMesh)
  switch (name) {
    case 'body': return pointsOf([c[0]], [0, 9])
    case 'chest': return pointsOf([c[0]], [5, 9])
    case 'neck': return pointsOf([c[0]], [9, 13])
    case 'head': return pointsOf([c[1], c[2]])
    case 'beak': return pointsOf([c[2]])
    case 'eyes': return pointsOf([meshes[0]])
    case 'crest': return pointsOf([c[1], ...meshes.slice(2)])
    case 'wings': return pointsOf([c[wing]])
    case 'tail': return pointsOf(c.slice(wing + 2, legs))
    case 'legs': return pointsOf(c.slice(legs))
    case 'feet': return pointsOf([...c.slice(legs + 1, legs + 9), ...c.slice(legs + 10)])
    default: return pointsOf([bird])
  }
}
// from where each part is looked at, and how much of the free part of the screen it fills
const SEEN = { whole: [0.171, 1.504, 0.9], body: [0.35, 1.42, 0.75], chest: [0.95, 1.5, 0.6], neck: [0.55, 1.5, 0.6], head: [0.55, 1.46, 0.6],
  beak: [0.5, 1.5, 0.42], eyes: [0.35, 1.5, 0.2], crest: [0.3, 1.42, 0.7], wings: [0.05, 1.45, 0.85], tail: [-0.45, 1.2, 0.85],
  legs: [0.55, 1.46, 0.7], feet: [0.6, 1.2, 0.6], egg: [0.171, 1.32, 0.8] }

// where the eye looks and how far off it stands, for these points to fill that much of the free part of the screen
function framed (points, [turn, tilt, fill]) {
  const v = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * fill, high = v * free.h / innerHeight, wide = v * free.w / innerHeight
  const back = new THREE.Vector3().setFromSphericalCoords(1, tilt, turn), right = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn))
  const up = back.clone().cross(right), middle = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3()), q = new THREE.Vector3()
  let dist = 1
  for (let k = 0; k < 4; k++) {
    dist = 0
    const seen = points.map((p) => { q.copy(p).sub(middle); return [q.dot(right), q.dot(up), q.dot(back)] })
    for (const [x, y, b] of seen) dist = Math.max(dist, b + Math.abs(x) / wide, b + Math.abs(y) / high)
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity]
    for (const [x, y, b] of seen) [x, y].forEach((s, i) => { lo[i] = Math.min(lo[i], s / (dist - b)); hi[i] = Math.max(hi[i], s / (dist - b)) })
    middle.addScaledVector(right, (lo[0] + hi[0]) / 2 * dist).addScaledVector(up, (lo[1] + hi[1]) / 2 * dist)
  }
  return { target: middle, home: { turn, tilt, dist } }
}
// (its strands turn, so their beads are framed at every turn)
const allRound = (points, { x, z }) => points.flatMap((p) => Array.from({ length: 12 }, (_, i) => {
  const a = i / 6 * Math.PI, dx = p.x - x, dz = p.z - z
  return new THREE.Vector3(x + dx * Math.cos(a) + dz * Math.sin(a), p.y, z - dx * Math.sin(a) + dz * Math.cos(a))
}))
const frameNow = () => {
  const beads = shown.strands && part == null ? allRound(shown.strands.userData.beads.map((b) => b.getWorldPosition(new THREE.Vector3())), shown.strands.position) : []
  return framed([...(shown.egg ? pointsOf([shown.egg]) : piecesOf(shown.bird, part)), ...beads], SEEN[shown.egg ? 'egg' : part ?? 'whole'])
}

// the eye goes to where it now belongs: at once, or gliding there
function goHome (glideFor = 0) {
  if (shown.bird) shown.bird.scale.y = shown.size
  const to = frameNow(), beside = { x: free.x + free.w / 2 - innerWidth / 2, y: free.y + free.h / 2 - innerHeight / 2 }
  home = to.home
  if (glideFor > 0) {
    const turn = home.turn + 2 * Math.PI * Math.round((view.turn - home.turn) / (2 * Math.PI)) // the shorter way round
    glide = { view: [{ ...view }, { ...home, turn }], aside: [{ ...aside }, beside], target: [target.clone(), to.target], since: performance.now(), ms: glideFor }
    return
  }
  glide = null
  Object.assign(view, home); Object.assign(aside, beside); target.copy(to.target)
}

// ---- what stands in the picture ----
const looks = (bytes) => ({ ...TRAITS, ...looksOf(bytes) })
function clear () {
  if (shown == null) return
  if (shown.strands) remove(scene, shown.strands)
  remove(scene, shown.bird ?? shown.egg)
  shown = null
}
function standBird (stage) {
  const { own } = pets[at], traits = shown?.traits && !shown.egg ? shown.traits : looks(own)
  clear()
  const { bird, size } = placeBird(scene, env, traits, stage)
  shown = { bird, size, stage, traits }
  wind()
}
function layEgg () {
  const pet = pets[at]
  clear()
  // its shell in its family's colours: those of the bird whose traits its script lists
  const { egg } = placeEgg(scene, looks(pet.script))
  shown = { egg, light: egg.children.find((o) => o.isPointLight), halo: egg.children.find((o) => o.isSprite) }
  wind()
}

// ---- its DNA: two strands wound round it, 21 beads on each, one for each trait from the first at the foot to the last at
// the top: gold for a step up, blue for a step down, dim for none, larger the further the trait stands from the first
// bird's. Made to go round an egg; a bird's are made larger. In the scan a ring of light climbs them, and each bead shows,
// and sounds, as it passes ----
const UP = '#ffc46b', DOWN = '#7f98ff', SAME = '#66708c', SCAN_MS = 2400
const ringAt = (t) => 0.06 + ease(t) * 0.92, reached = (y) => 0.5 - Math.sin(Math.asin(1 - 2 * (y - 0.06) / 0.92) / 3) // its height at a time, and the time of a height
function strandsOf (THREE, glow, own, moves) {
  const g = new THREE.Group(), along = (i, strand) => {
    const a = i / 20 * Math.PI * 2 * 1.25 + strand * Math.PI, y = 0.1 + i / 20 * 0.82, r = 0.44 - 0.1 * (i / 20) ** 2
    return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
  }
  const thread = new THREE.MeshBasicMaterial({ color: '#4a5a8c', transparent: true, opacity: 0.8 })
  for (const strand of [0, 1]) {
    const line = new THREE.CatmullRomCurve3(Array.from({ length: 21 }, (_, i) => along(i, strand)))
    g.add(new THREE.Mesh(new THREE.TubeGeometry(line, 80, 0.004, 4), thread))
  }
  g.userData.beads = Array.from(own, (b, k) => {
    const move = moves[k], colour = move > 0 ? UP : move < 0 ? DOWN : SAME, far = Math.sqrt(Math.abs(b - MIDDLE) / MIDDLE)
    const bead = new THREE.Mesh(new THREE.OctahedronGeometry(0.016 + 0.022 * far, 0), new THREE.MeshBasicMaterial({ color: colour }))
    bead.position.copy(along(k >> 1, k & 1))
    if (move !== 0) bead.add(glow(THREE, colour, 0.13 + 0.1 * far, 0.55))
    g.add(bead)
    return bead
  })
  return g
}
const ringOf = (THREE) => new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.07, 40, 1, true),
  new THREE.MeshBasicMaterial({ color: '#8fd0ff', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }))
// each bead as its tune wants it: when the ring reaches it, its step, its strand and how far up it
const notesOf = (strands, moves) => strands.userData.beads.map((b, k) => ({ at: reached(b.position.y), move: moves[k], strand: k & 1, rung: k >> 1 }))
// ---- its DNA ends here ----

// an egg's steps are from its parent, a bird's from the first bird
const movesOf = (pet) => Array.from(pet.own, (b, k) => Math.sign(b - (pet.egg ? pet.script[k] : MIDDLE)))
// one that has been scanned has its strands round it: an egg, or a bird at the stage it is at, from its feet to its top
function wind () {
  const pet = pets[at]
  if (!pet.scanned || (shown.bird && (pet.egg || shown.stage !== pet.stage))) return
  const g = strandsOf(THREE, FOEN.shapes.glow, pet.own, movesOf(pet))
  if (shown.egg) g.position.copy(shown.egg.position)
  else {
    const [x, z] = FOEN.lowpoly.FEET, y = FOEN.scene.ground(x, z)
    g.position.set(x, y, z)
    g.scale.setScalar((pointsOf([shown.bird]).reduce((top, p) => Math.max(top, p.y), y) - y) / 0.92)
  }
  scene.add(g)
  shown.strands = g
}
function startScan () {
  const pet = pets[at]
  pet.scanned = true
  if (pet.egg) wind()
  else { way = 'now'; part = growing = null; standBird(pet.stage) }
  const ring = ringOf(THREE)
  shown.strands.add(ring)
  scan = { since: performance.now(), ring }
  FOEN.scanSound.play(notesOf(shown.strands, movesOf(pet)), SCAN_MS / 1000)
  tell()
  goHome(900)
}
function scanning (now) {
  const t = Math.min(1, (now - scan.since) / SCAN_MS), y = ringAt(t)
  scan.ring.position.y = y
  for (const b of shown.strands.userData.beads) b.visible = b.position.y < y
  if (t < 1) return
  scan.ring.removeFromParent(); scan.ring.geometry.dispose(); scan.ring.material.dispose()
  scan = null
  tell()
  goHome(600)
}

// ---- the ways to see it, and the part looked at ----
function show (next, closer = null) {
  if (scan) return
  const was = shown
  way = next; part = closer
  tell()
  if (way === 'egg') { if (!was.egg) layEgg(); goHome(600); return }
  const to = way === 'grown' ? GROWN : pets[at].stage
  if (was.egg) standBird(to)
  else if (was.stage !== to) {
    // through every stage between, the eye drawing back as it grows: where it ends is measured on the bird at that stage
    standBird(to); goHome(GROW_MS); standBird(was.stage)
    growing = { from: was.stage, to, since: glide.since }
    return
  }
  goHome(600)
}
const GROW_MS = 1100
function grow (now) {
  const t = clamp((now - growing.since) / GROW_MS, 0, 1), stage = Math.round(growing.from + (growing.to - growing.from) * ease(t))
  if (stage !== shown.stage) standBird(stage)
  if (t === 1) growing = null
}
function open (n) {
  if (scan) return
  at = (n + pets.length) % pets.length
  growing = null
  const pet = pets[at], keep = way === 'grown' && pet.own != null && (!pet.egg || pet.scanned)
  clear()
  way = keep ? 'grown' : pet.egg ? 'egg' : 'now'
  if (!keep) part = null
  pet.egg && !keep ? layEgg() : standBird(keep ? GROWN : pet.stage)
  tell()
  goHome()
}

// ---- the words ----
const button = (text, go, set = {}) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = go; Object.assign(b, set); return b }
const line = (text, name = '') => { const p = document.createElement('p'); p.textContent = text; p.className = name; return p }
// on to the AR page, the bird as it is; Back from there opens on it again, even where the browser has let go of this page
function arLink (pet) {
  const a = document.createElement('a')
  a.id = 'ar'; a.href = `../ar/#script=${pet.hex}`; a.textContent = '📷 AR'
  a.onclick = () => history.replaceState(null, '', location.hash.replace(/([#&]at=)\d*/, `$1${at}`))
  return a
}
function tell () {
  const pet = pets[at]
  const b = document.createElement('b'); b.textContent = pet.egg ? 'Egg' : 'Phoenix'
  $('what').replaceChildren(b, [`generation ${pet.generation}`, ...(pet.egg ? [] : [pet.stage === 0 ? 'just hatched' : `stage ${pet.stage} of ${GROWN}`])].join(' · '))
  $('others').hidden = pets.length < 2
  $('which').textContent = `${at + 1} of ${pets.length}`
  const known = pet.own != null && (!pet.egg || (pet.scanned && scan == null))
  const ways = !known ? [] : pet.egg ? [['egg', 'Egg'], ['chick', 'Chick'], ['grown', 'Grown']] : pet.stage < GROWN ? [['now', 'Now'], ['grown', 'Grown']] : []
  $('ways').replaceChildren(...ways.map(([k, text]) => { const w = button(text, () => show(k)); w.setAttribute('aria-pressed', String(way === k)); return w }),
    ...(pet.scanned && !scan ? [] : [button(scan ? '🧬 Scanning…' : '🧬 DNA scan', startScan, { id: 'scan', disabled: pet.own == null || scan != null })]),
    ...(held && !pet.egg ? [arLink(pet)] : []))
  $('told').replaceChildren(...(known ? [line('Steps from the first bird, 63 at most each way.' + (pet.egg ? ' ▲▼ the step this egg took from its parent.' : ''))]
    : [line(scan ? 'Reading its DNA…' : pet.own ? 'Its traits are already fixed, by the block it was mined in. Scan it to see them, and the foenxyz it hatches into.'
      : 'Its traits are fixed once its block is mined. Come back then to scan it.', 'say')]))
  const rows = `${at} ${known}`
  if (listed !== rows) { listed = rows; list(known ? pet : null) }
  for (const row of document.querySelectorAll('.trait')) {
    const looked = part != null && Number(row.dataset.k) === picked
    if (row.type === 'button') row.setAttribute('aria-pressed', String(looked))
    if (looked) row.scrollIntoView({ block: 'nearest' })
  }
  measure()
}
let listed = null

// ---- the traits: the furthest from the first bird's first, those still the same folded away ----
function list (pet) {
  const rows = pet == null ? [] : Array.from(pet.own, (b, k) => ({ k, steps: b - MIDDLE, move: pet.egg ? b - pet.script[k] : 0 }))
  const far = rows.filter((r) => r.steps !== 0).sort((a, b) => Math.abs(b.steps) - Math.abs(a.steps) || a.k - b.k), same = rows.filter((r) => r.steps === 0)
  $('traits').className = far.length === 0 ? 'brief' : ''
  $('traits').scrollTop = 0
  $('moved').replaceChildren(...far.map((r) => rowOf(pet, r)))
  $('rest').hidden = same.length === 0
  $('rest').querySelector('summary').textContent = far.length ? `${same.length} the same as the first bird's` : "All 42 are the first bird's"
  $('same').replaceChildren(...same.map((r) => rowOf(pet, r)))
  // the trait looked at stays in sight from one copy to the next, even where this one has not moved
  $('rest').open = part != null && same.some((r) => r.k === picked)
}
// where a trait's steps stand on its bar, 0 to 1: the first steps are spread wide, as most birds are few steps along
const place = (steps) => 0.5 + Math.sign(steps) * Math.sqrt(Math.abs(steps) / MIDDLE) / 2
const placed = (x) => Math.round(MIDDLE + Math.sign(x - 0.5) * (2 * x - 1) ** 2 * MIDDLE) // the byte at a place on it
function rowOf (pet, { k, steps, move }) {
  const [name, low, high, where, kind, paint] = LIST[k], li = document.createElement('li')
  // tapped, the eye goes to the part it shows on; tapped again, back to the whole bird. The two that are not drawn are not
  // buttons
  const row = where == null ? document.createElement('div') : button('', () => {
    if (part != null && picked === k) show(way)
    else { picked = k; show(way === 'egg' ? 'grown' : way, where) }
  })
  row.className = 'trait'
  row.dataset.k = k
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e }
  const count = k === CREST_FEATHERS || k === TAIL_FEATHERS ? paintedLooksOf(pet.own).shape[k === CREST_FEATHERS ? 'crestN' : 'tailN'] : null
  const said = el('span', 'steps')
  said.append(el('span', steps > 0 ? 'up' : steps < 0 ? 'down' : '', steps > 0 ? `+${steps}` : steps < 0 ? `−${-steps}` : '0'))
  if (move !== 0) said.append(el('span', move > 0 ? 'up' : 'down', move > 0 ? ' ▲' : ' ▼'))
  const road = el('span', 'road'), bar = el('span', 'bar'), line = el('i', `way ${kind}`), is = el('i', 'is'), was = el('i', 'was')
  is.style.left = `${100 * place(steps)}%`
  was.style.left = `${100 * place(steps - move)}%`
  const drawn = barOf(pet.own, k, kind, paint)
  if (drawn) { line.style.backgroundImage = drawn.image; is.style.background = drawn.at(place(steps)) }
  bar.append(line, el('i', 'mid'), ...(move !== 0 ? [was] : []), is)
  road.append(el('span', '', low), bar, el('span', '', high))
  row.append(el('span', '', count == null ? name : `${name}: ${count}`), said, road)
  li.append(row)
  return li
}

// a colour trait's bar, painted by the genesis's own reading of it (looks.js): what the part would be at each place along
// it, the bird's other traits as they are. Hue and pattern are painted at full colour, so they can be told apart on a bird
// whose colours are still pale
function barOf (own, k, kind, paint) {
  if (kind === 'shine') return { image: 'linear-gradient(90deg, #ffd9ee, #d6fff0, #d9dcff 26%, #aeb4c2 50%, #6d7689 70%, #f4f7fc 86%, #8d97aa)', at: () => '#aeb4c2' }
  if (!['depth', 'hue', 'pattern'].includes(kind)) return null
  const bytes = Uint8Array.from(own), hsl = (h, s, l) => `hsl(${(((h % 1) + 1) % 1 * 360).toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%)`
  const at = (x) => {
    bytes[k] = placed(x)
    const q = paintedLooksOf(bytes).paint[paint]
    if (kind === 'depth') return hsl(q.h, q.s, q.l)
    if (kind === 'hue') return hsl(q.h, 0.9, 0.55)
    const u = (x * 8) % 1, second = q.bands > 0 && u >= 0.5
    return hsl(q.h + (q.spread > 0 ? q.spread * 2 * (u - 0.5) : 0) + (second ? 0.33 * q.bands : 0), 0.8, 0.6 * (second ? 1 - 0.35 * q.bands : 1))
  }
  const n = kind === 'pattern' ? 96 : 32, pc = (i) => `${(100 * i / n).toFixed(1)}%`
  // a pattern's tones meet at an edge, as feathers do; a colour runs on into the next
  const stops = Array.from({ length: n }, (_, i) => kind === 'pattern' ? `${at((i + 0.5) / n)} ${pc(i)} ${pc(i + 1)}` : `${at((i + 0.5) / n)} ${pc(i + 0.5)}`)
  return { image: `linear-gradient(90deg, ${stops.join(', ')})`, at }
}

// ---- the eye: drag to turn, wheel or pinch to zoom; a tap on the picture goes back to the whole bird ----
orbit(canvas, view, () => home, () => { if (glide) { Object.assign(aside, glide.aside[1]); glide = null } })
let press = null
canvas.addEventListener('pointerdown', (e) => { press = e.isPrimary ? { x: e.clientX, y: e.clientY, at: performance.now() } : null })
canvas.addEventListener('pointerup', (e) => {
  if (press && part != null && performance.now() - press.at < 400 && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8) show(way)
  press = null
})
$('rest').addEventListener('toggle', () => { const h = free.h; measure(); if (free.h !== h && shown && !scan && !growing) goHome(300) })
$('before').onclick = () => open(at - 1)
$('after').onclick = () => open(at + 1)

// ---- the screen: the picture fills it, and what it shows stands in the middle of the part the words leave free ----
function measure () {
  const t = $('traits').getBoundingClientRect(), y = $('ways').getBoundingClientRect().bottom, beside = t.left > 0
  Object.assign(free, { y, w: beside ? t.left : innerWidth, h: Math.max(60, (beside ? innerHeight : t.top) - y) })
}
function fit () { renderer.setSize(innerWidth, innerHeight); measure(); if (shown) goHome() }
addEventListener('resize', fit)

// ---- each frame ----
function frame (now) {
  requestAnimationFrame(frame)
  if (shown == null) return
  if (scan) scanning(now)
  if (growing) grow(now)
  if (glide) {
    const t = clamp((now - glide.since) / glide.ms, 0, 1), e = ease(t)
    for (const [now, [from, to]] of [[view, glide.view], [aside, glide.aside]]) for (const k in to) now[k] = from[k] + (to[k] - from[k]) * e
    target.lerpVectors(...glide.target, e)
    if (t === 1) glide = null
  }
  // the farm's life: a bird breathes, an egg glows, by the clock
  const s = now / 1000
  if (shown.bird) shown.bird.scale.y = shown.size * (1 + (part == null ? 0.008 : 0.0015) * Math.sin(s * 1.5))
  if (shown.light) {
    const p = 0.5 + 0.5 * Math.sin(s * 1.3)
    shown.light.intensity = 3.5 * (0.7 + 0.45 * p)
    shown.halo.material.opacity = 0.7 * (0.75 + 0.35 * p)
  }
  // the strands turn; out of the way while one part is looked at closely
  if (shown.strands) { shown.strands.rotation.y = s * 0.35; shown.strands.visible = part == null }
  camera.setViewOffset(innerWidth, innerHeight, -aside.x, -aside.y, innerWidth, innerHeight)
  look(camera, view, glide ? { dist: view.dist } : home, target, innerWidth, innerHeight)
  renderer.render(scene, camera)
}

function start () {
  const opens = new URLSearchParams(link()).get('at')
  pets = petsOf(link()); held = opens != null
  FOEN.scanSound.hush()
  clear()
  listed = null; growing = scan = null
  if (pets.length === 0) {
    $('what').replaceChildren(); $('ways').replaceChildren(); $('others').hidden = true
    list(null)
    const p = line('This page shows an egg or a foenxyz from your own wallet. Open it from there: ', 'say'), a = document.createElement('a')
    a.href = 'https://wallet.foen.xyz/'; a.textContent = 'wallet.foen.xyz'; a.style.color = '#f3c76a'
    p.append(a); $('told').replaceChildren(p)
    return
  }
  part = null; way = 'now'
  renderer.setSize(innerWidth, innerHeight)
  open(clamp(Number(opens) || 0, 0, pets.length - 1))
}
addEventListener('hashchange', start)
start()
requestAnimationFrame(frame)
})()
