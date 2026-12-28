// © 2026 sun-dive. MIT License (the text is in the drawing page's head).
// foenxyz: a token's look from its own locking script, without drawing it: its fields, each trait's steps from the
// genesis bird in the order the drawing has always taken them, and the facets' seed. The drawing page reads these from
// FOEN.genesis.
(function () {
'use strict'
// ---- the token: its fields, each pushed with its width (the beta 8 covenant's layout) ----
const SLOTS = [['holder', 33], ['born', 32], ['feeOrPrice', 8], ['laidOrHatched', 5], ['phase', 1], ['rewardOrAdvanced', 8],
  ['stage', 1], ['generation', 2], ['owner', 33], ['traits', 42]]
const EGG = 1
function fieldsOf (script) {
  const f = {}
  let i = 0
  for (const [name, width] of SLOTS) {
    if (script[i] !== width) return null
    f[name] = script.subarray(i + 1, i + 1 + width)
    i += 1 + width
  }
  return f
}
const numberOf = (b) => {
  let n = 0
  for (let i = b.length - 1; i >= 0; i--) n = n * 256 + (i === b.length - 1 ? b[i] & 0x7f : b[i])
  return b.length > 0 && (b[b.length - 1] & 0x80) ? -n : n
}

// ---- the look: each trait's steps from the genesis bird, in the order the drawing has always taken them ----
const TRAITS = { seed: 1, body: '#dedeec', wing: '#e2e2ef', tail: '#e5e5f2', glow: '#ff7a1f', crest: '#4552ff',
  eye: '#0e0f2a', beak: '#48484c', legs: '#4c4c55', shell: '#f0dcc0', core: '#ffd27a', nest: '#4a3426' }
const RANGES = { neck: [0.75, 1.3], chest: [0.85, 1.25], plump: [0.75, 1.35], head: [0.85, 1.3], crest: [0, 2], tail: [0.1, 1.3],
  wing: [0.15, 2], legs: [0.5, 2.2], beak: [0.7, 3], eyes: [0.7, 3.6], talon: [0.6, 3.2], hook: [0, 2], beakSize: [0.7, 1.9] }
const PARTS = ['crest', 'head', 'neck', 'body', 'wing', 'tail'], HORN = ['beak', 'legs']
const LOOKS = 40
const hueOf = (hex) => new THREE.Color(hex).getHSL({}).h
const HUE = { start: hueOf('#3f4dff'), down: hueOf('#ffd700'), up: hueOf('#ffa000') }
HUE.downSpan = (HUE.start - HUE.down + 1) % 1
HUE.upSpan = (HUE.up - HUE.start + 1) % 1
const hueAt = (v) => ((v < 0 ? HUE.start + v * HUE.downSpan : HUE.start + v * HUE.upSpan) + 1) % 1
const plainOf = (p) => new THREE.Color(TRAITS[p] ?? TRAITS.body).getHSL({})
function eyeOf (b, h) {
  const pe = new THREE.Color(TRAITS.eye).getHSL({}), lerp = (x, y, t) => x + (y - x) * t
  if (b < 0) return { h, s: lerp(pe.s, 0.2, -b), l: lerp(pe.l, 0.02, -b), glow: 0, b }
  if (b < 0.5) return { h, s: lerp(pe.s, 0.9, b * 2), l: lerp(pe.l, 0.5, b * 2), glow: 0, b }
  return { h, s: lerp(0.9, 0.1, (b - 0.5) * 2), l: lerp(0.5, 0.95, (b - 0.5) * 2), glow: (b - 0.5) * 2, b }
}
// The genesis bird, every look at 63, is the plain one; any other bird is painted from its steps.
function looksOf (bytes) {
  return bytes.subarray(0, LOOKS).every((b) => b === 63) ? {} : paintedLooksOf(bytes)
}
// A bird painted from its steps, the genesis bird's included.
function paintedLooksOf (bytes) {
  let i = 0
  const step = () => (bytes[i++] - 63) / 63
  const st = { shape: {}, depth: {}, hue: {}, spread: {} }
  for (const k in RANGES) st.shape[k] = step()
  st.crestN = step()
  st.tailN = step()
  for (const p of PARTS) { st.depth[p] = step(); st.hue[p] = step(); st.spread[p] = step() }
  st.shine = step()
  st.eye = step()
  st.eyeHue = step()
  for (const p of HORN) { st.depth[p] = step(); st.hue[p] = step() }
  // tail plumes: 7 at the genesis; one fewer about every 10 steps down, to 1; about one more a step up, to 63
  const shape = { crestN: 7 + Math.round(st.crestN * 4), tailN: 7 + Math.round(st.tailN * (st.tailN < 0 ? 6 : 56)) }
  for (const [k, [lo, hi]] of Object.entries(RANGES)) { const v = st.shape[k]; shape[k] = 1 + v * (v < 0 ? 1 - lo : hi - 1) }
  const paint = { metal: Math.max(0, st.shine), irid: Math.max(0, -st.shine), gloss: 0.2 + 0.75 * Math.abs(st.shine),
    neutralMatte: true, eye: eyeOf(st.eye, hueAt(st.eyeHue)) }
  const lerp = (a, b, t) => a + (b - a) * t
  const plain = {}
  for (const p of [...PARTS, ...HORN]) {
    plain[p] = plainOf(p)
    const d = st.depth[p], sp = st.spread[p] ?? 0
    paint[p] = { h: hueAt(st.hue[p]), depth: d, spread: Math.max(0, sp) * 0.4, bands: Math.max(0, -sp),
      s: d >= 0 ? lerp(plain[p].s, 0.95, d) : lerp(plain[p].s, 0.6, -d),
      l: d >= 0 ? lerp(plain[p].l, 0.37, d) : lerp(plain[p].l, 0.04, -d) }
  }
  return { shape, paint }
}
// Every bird is drawn with the genesis bird's seed (TRAITS.seed, 1): the facets' small random shapes stay as they are,
// so the look is the covenant's values alone, and a step shows only its own trait.

window.FOEN = window.FOEN ?? {}
window.FOEN.genesis = { SLOTS, EGG, LOOKS, TRAITS, HUE, fieldsOf, numberOf, looksOf, paintedLooksOf }
})()
