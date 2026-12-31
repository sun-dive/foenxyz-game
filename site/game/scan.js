// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The DNA scan, from a tapped egg's or bird's own menu: its 42 traits read out where it stands. A ring of light climbs it,
// two strands wind round it, a bead for each trait, and each bead sounds as it lights, so each egg and bird has its own
// tune; then its label says how its traits went. An egg's are its own, fixed by the block it was born in and worked out by
// the site (farm-server/farm/dna.php), against its parent's, which its script lists; a bird's are against the first
// bird's. The strands stay until another is tapped. The strands and the tune are the 3D view's (pet/pet.js, pet/sound.js),
// copied here and held to them by checks/home/scan-check.mjs.
const MIDDLE = 63 // the first bird's traits, each of them
const FARTHEST = 7.5 // metres back: a label closes from 8 (home.js: NEAR)
const ease = (t) => t * t * (3 - 2 * t)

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

// ---- the tune, to play into a sound's node: a warm hum swells as the ring of light climbs, a breath of air rising with
// it, and each bead rings as it lights: up a scale from the foot to the top, two notes higher for a step up, two lower for
// a step down, a soft tick for none, one strand to each side. So each egg and bird plays its own tune, the same at every
// scan. At the top, the chime a foenxyz grows with. The hum, the glassy notes and the chime are the farm film's ----
const HUM = 0.032, AIR = 0.08, NOTE = 0.105, TICK = 0.035, CHIME = 0.045
const GLASS = [[1, 1, 9], [2.1, 0.3, 20], [2.76, 0.18, 26]] // a note's partials: [times its pitch, loudness, how fast it dies]
const ROUND = [[1, 1, 7], [2, 0.25, 14]]
const STILL = [[1, 1, 34]]
const BELL = [[1, 1, 1.9], [1.0021, 0.6, 1.9], [2.76, 0.35, 3.6], [5.4, 0.15, 6]]
// five notes to the octave, up from A
const SCALE = [0, 3, 5, 7, 10], pitch = (n) => 440 * 2 ** (Math.floor(n / 5) + SCALE[((n % 5) + 5) % 5] / 12)
function tune (ctx, all, beads, seconds) {
  // a struck note, each of its partials dying away on its own
  const ring = (to, t, f, parts, level) => {
    for (const [m, a, dies] of parts) {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.frequency.value = f * m
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * a, t + 0.003); g.gain.setTargetAtTime(0, t + 0.003, 1 / dies)
      o.connect(g); g.connect(to)
      o.start(t); o.stop(t + 7 / dies)
    }
  }
  const side = (to, p) => {
    if (!ctx.createStereoPanner) return to
    const s = ctx.createStereoPanner(); s.pan.value = p; s.connect(to)
    return s
  }
  const t0 = ctx.currentTime + 0.03, end = t0 + seconds, hum = ctx.createGain()
  hum.connect(all)
  hum.gain.setValueAtTime(0, t0); hum.gain.linearRampToValueAtTime(HUM * 0.6, t0 + 0.35)
  hum.gain.linearRampToValueAtTime(HUM * 1.5, end); hum.gain.setTargetAtTime(0, end, 0.22)
  for (const [f, a, to] of [[220, 1, 220], [330.5, 0.6, 330.5], [440, 0.35, 660]]) {
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.setValueAtTime(f, t0); o.frequency.linearRampToValueAtTime(to, end)
    g.gain.value = a
    o.connect(g); g.connect(hum)
    o.start(t0); o.stop(end + 1.6)
  }

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const air = ctx.createBufferSource(), band = ctx.createBiquadFilter(), breath = ctx.createGain()
  air.buffer = noise; air.loop = true
  band.type = 'bandpass'; band.Q.value = 1.6
  band.frequency.setValueAtTime(500, t0); band.frequency.exponentialRampToValueAtTime(3600, end)
  breath.gain.setValueAtTime(0, t0); breath.gain.linearRampToValueAtTime(AIR, t0 + 0.7 * seconds); breath.gain.linearRampToValueAtTime(0, end + 0.1)
  air.connect(band); band.connect(breath); breath.connect(all)
  air.start(t0); air.stop(end + 0.15)

  const strands = [side(all, -0.55), side(all, 0.55)]
  for (const { at, move, strand, rung } of beads) {
    const n = (rung + strand) >> 1
    ring(strands[strand], t0 + at * seconds, pitch(n + 2 * move), move > 0 ? GLASS : move < 0 ? ROUND : STILL, move === 0 ? TICK : NOTE)
  }
  for (const f of [1046.5, 1318.5, 1568, 2093]) ring(all, end, f, BELL, CHIME)
}
// ---- the tune ends here ----

export function makeScan ({ THREE, scene, camera, glow, lowpoly }) {
  /** A scan of an egg or bird whose own traits are known (it.r.own). `says` is what its label tells once it is over. */
  function start (it) {
    const { own, state } = it.r, egg = it.kind === 'egg', moves = Array.from(own, (b, k) => Math.sign(b - (egg ? state.traits[k] : MIDDLE)))
    const strands = strandsOf(THREE, glow, own, moves), ring = ringOf(THREE), count = (m) => moves.filter((x) => x === m).length
    // round an egg as it lies, or a bird from its feet to its top
    let high = 0.92
    if (egg) { strands.position.copy(it.egg.position); scene.add(strands) } else {
      const [x, z] = lowpoly.FEET, y = it.ground(x, z)
      it.unit.updateWorldMatrix(true, true)
      high = new THREE.Box3().setFromObject(it.bird, true).max.y - it.unit.position.y - y
      strands.position.set(x, y, z); strands.scale.setScalar(high / 0.92); it.unit.add(strands)
    }
    strands.add(ring)
    // the player looks closer, or steps back from a large bird, until the strands take under half the view's height and two
    // thirds of its width, a little below its middle, their label over them
    const look = strands.getWorldPosition(new THREE.Vector3()), anchor = look.clone(), eye = camera.position
    look.y += 0.8 * high; anchor.y += 1.2 * high
    const far = look.distanceTo(eye), v = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(0.85, 1.3 * camera.aspect) / high, back = Math.min(FARTHEST, Math.max(far, 1 / v))
    return { it, strands, ring, moves, look, anchor, zoom: Math.min(3.5, v * back), from: null,
      stand: back === far ? null : { x: look.x + (eye.x - look.x) * back / far, z: look.z + (eye.z - look.z) * back / far },
      says: [`▲ ${count(1)} traits up from ${egg ? "its parent's" : "the first bird's"}`, `▼ ${count(-1)} down`, `${count(0)} the same`] }
  }

  /** The scan at clock t (seconds): its label's line and place, and where the player looks and stands; null once it is over. */
  function update (s, t) {
    s.from ??= t
    const at = (t - s.from) * 1000 / SCAN_MS
    if (at >= 1) return null
    s.ring.position.y = ringAt(at)
    for (const b of s.strands.userData.beads) b.visible = b.position.y < s.ring.position.y
    return { lines: ['Reading its DNA…'], look: s.look, stand: s.stand, anchor: s.anchor }
  }

  /** Over, or left: the ring goes, and the strands stay, whole. */
  function stop (s) {
    s.ring.removeFromParent(); s.ring.geometry.dispose(); s.ring.material.dispose()
    for (const b of s.strands.userData.beads) b.visible = true
  }
  const turn = (s, t) => { s.strands.rotation.y = t * 0.35 }
  function unwind (s) {
    s.strands.removeFromParent()
    s.strands.traverse((o) => { o.geometry?.dispose(); o.material?.dispose() })
  }
  return { start, update, stop, turn, unwind, tune: (s, ctx, to) => tune(ctx, to, notesOf(s.strands, s.moves), SCAN_MS / 1000) }
}
