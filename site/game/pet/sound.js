// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The DNA scan's sound, made here, nothing fetched.
//   FOEN.scanSound.play(beads, seconds)   beads: { at, move, strand, rung }, at from 0 to 1 of the scan, move -1, 0 or 1
//   FOEN.scanSound.hush()
(function () {
'use strict'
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

const KNEE = 0.75, MOST = 4
let ctx = null, out = null, playing = null

// everything below the knee goes out as it is, what is above it rounded off, never past full scale
function limiter () {
  const n = 8193, curve = new Float32Array(n), shape = ctx.createWaveShaper(), small = ctx.createGain()
  for (let i = 0; i < n; i++) {
    const x = MOST * (2 * i / (n - 1) - 1), m = Math.abs(x)
    curve[i] = m <= KNEE ? x : Math.sign(x) * (KNEE + (1 - KNEE) * Math.tanh((m - KNEE) / (1 - KNEE)))
  }
  shape.curve = curve; small.gain.value = 1 / MOST
  small.connect(shape); shape.connect(ctx.destination)
  return small
}
function play (beads, seconds) {
  hush()
  // made at the scan's own tap: a browser keeps a page silent until then
  try { ctx ??= new (window.AudioContext || window.webkitAudioContext)() } catch { return }
  if (ctx.state !== 'running') ctx.resume().catch(() => {})
  out ??= limiter()
  playing = ctx.createGain()
  playing.connect(out)
  tune(ctx, playing, beads, seconds)
}
function hush () {
  if (playing == null) return
  playing.gain.setTargetAtTime(0, ctx.currentTime, 0.04)
  playing = null
}
FOEN.scanSound = { play, hush }
})()
