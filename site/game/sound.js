// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm's sound, all of it made here, nothing fetched. The night: a soft breeze in gentle gusts, and owls far off, one
// answering the other. Each egg's warm hum, breathing with its glow, and its tiny glassy ticks; the birds' chirps, lower
// the more a bird has grown; the player's own steps; and a bleep for each character of a label as it is typed. Each comes
// from where it stands, louder the nearer, and turns with the player. And a replay's moments: the light falling and
// landing, a bird burning up and bursting, the shell straining, then breaking like glass, a bell for each stage grown; and
// a DNA scan's own tune (scan.js).
// They are the sounds of the farm's films, the night's at the films' levels, a replay's quieter.
// Each is drawn once, when it is first wanted, from seeded chance, so it is the same every time: a short one by the page, a
// longer one beside it, in a worker, so the picture never waits. A browser keeps a page silent until it is tapped, so
// nothing is made before then; out of sight, the page is silent.
const RATE = 48000, TAU = 2 * Math.PI
const BREEZE = 0.07, OWL = 0.0316, STEP = 0.08, HUM = 0.05, TICK = 0.05, CHIRP = 0.16, BLEEP = 0.08
const ROAR = 0.13, WHISTLE = 0.065, SPARK = 0.32, BOOM = 0.28, THUD = 0.2, STRAIN = 0.24, SHATTER = 0.22, SPARKLE = 0.04, BELL = 0.1
const KNEE = 0.75, MOST = 4 // everything below the knee goes out as it is, what is above it rounded off, up to full scale
const STRIDE = 1.5 // metres to a step
const FAR = [12, 26] // from here on a thing's sound fades, and from here on it is not heard

// ---- drawing a sound, sample by sample ----
const chance = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const filter = (type, f, q) => { // low-pass or band-pass (RBJ's), 0 dB at its peak
  const w = TAU * f / RATE, cs = Math.cos(w), al = Math.sin(w) / (2 * q)
  const [b0, b1, b2] = type === 'lp' ? [(1 - cs) / 2, 1 - cs, (1 - cs) / 2] : [al, 0, -al]
  const a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  return (x) => { const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; return y }
}
const fading = (seconds) => { const k = Math.exp(-1 / (seconds * RATE)); let v = 1 / k; return () => (v *= k) } // 1, then dying away, a sample a call
const lin = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)))
const panned = (p) => { const a = (Math.max(-1, Math.min(1, p)) + 1) * Math.PI / 4; return [Math.cos(a), Math.sin(a)] }
const blank = (seconds, sides = 1) => Array.from({ length: sides }, () => new Float32Array(Math.round(seconds * RATE)))
const draw = (seconds, at) => { const [d] = blank(seconds); for (let k = 0; k < d.length; k++) d[k] = at(k / RATE, k); return [d] }
// a note dying away: each sample from the two before it, so a hundred at once cost a phone little
function ring (sides, t, f, level, dies, p = 0) {
  const from = Math.round(t * RATE), w = TAU * f / RATE, r = Math.exp(-dies / RATE), c1 = 2 * r * Math.cos(w), c2 = r * r
  const n = Math.min(sides[0].length - from, Math.ceil(7 / dies * RATE)), gains = sides.length > 1 ? panned(p) : [1]
  let a = -level * Math.sin(w) / r, b = -level * Math.sin(2 * w) / c2
  for (let k = 0; k < n; k++) { const y = c1 * a - c2 * b; b = a; a = y; for (let s = 0; s < gains.length; s++) sides[s][from + k] += gains[s] * y }
}
// a crackle or a tick: a moment of noise through a band
function click (sides, t, len, f, q, level, rnd, p = 0) {
  const from = Math.round(t * RATE), band = filter('bp', f, q), n = Math.min(sides[0].length - from, Math.round(4 * len * RATE)), gains = sides.length > 1 ? panned(p) : [1], fade = fading(len)
  for (let k = 0; k < n; k++) { const v = 4 * level * fade() * band(rnd() * 2 - 1); for (let s = 0; s < gains.length; s++) sides[s][from + k] += gains[s] * v }
}
// a fire's crackles from t to end, as many and as loud as loud(t) says, 0 to 1
function crackle (sides, t, end, most, level, loud, rnd) {
  while ((t += -Math.log(1 - rnd()) / (4 + most * loud(t))) < end - 0.01) {
    const deep = rnd() < 0.15
    click(sides, t, deep ? 0.02 + 0.03 * rnd() : 0.002 + 0.01 * rnd(), deep ? 700 + 800 * rnd() : 2000 + 3500 * rnd(), deep ? 1.5 : 1.2,
      level * loud(t) * (0.25 + 0.75 * rnd() ** 3), rnd, (rnd() - 0.5) * 0.6)
  }
}
// low noise flickering as fire does, a stream each side, as loud as loud(t) says
function roar (sides, end, level, loud, rnd) {
  const n = Math.min(sides[0].length, Math.round(end * RATE)), quick = 1 - Math.exp(-1 / (0.05 * RATE))
  for (const d of sides) {
    const low = filter('lp', 450, 0.7), deep = filter('lp', 110, 0.7)
    let flick = 0.5, to = 0.5, g = 0
    for (let k = 0; k < n; k++) {
      if (k % 2400 === 0) to = rnd()
      flick += (to - flick) * quick
      if (k % 48 === 0) g = 0.7 * level * loud(k / RATE)
      const x = rnd() * 2 - 1
      d[k] += g * (0.7 + 0.5 * flick) * (3 * low(x) + 5 * deep(x))
    }
  }
}
// a tone falling from one pitch to another, its first two overtones over it (so a phone's small speaker carries it), a low
// push of noise and a short knock: a boom, or a thud
function fallingTone (sides, t, { from, to, slide, dies, over, push, knock, level }, rnd) {
  const low = filter('lp', push[0], 0.7), tap = filter('bp', ...knock), i0 = Math.round(t * RATE), n = Math.min(sides[0].length - i0, Math.round(5 * dies * RATE))
  const sliding = fading(slide), opening = fading(0.003), dying = fading(dies), pushing = fading(push[1]), knocking = fading(0.03)
  let ph = 0
  for (let k = 0; k < n; k++) {
    ph += TAU * (to + (from - to) * sliding()) / RATE
    const a = Math.sin(ph), v = level * ((1 - opening()) * dying() * (a + over[0] * 2 * a * Math.cos(ph) + over[1] * (3 * a - 4 * a ** 3)) +
      1.5 * low(rnd() * 2 - 1) * pushing() + 0.6 * tap(rnd() * 2 - 1) * knocking())
    for (const d of sides) d[i0 + k] += 0.75 * v
  }
}
const BLAST = { from: 90, to: 36, slide: 0.15, dies: 0.6, over: [0.5, 0.25], push: [180, 0.12], knock: [900, 0.8] }
const THUMP = { from: 75, to: 45, slide: 0.05, dies: 0.18, over: [0.6, 0], push: [220, 0.05], knock: [320, 1.2] }

// "hooo... hu-hu-hooooo": each hoot opening with a soft breath and rising a little before it falls, the last trembling
function owl ({ f: tone, hoots }, seed) {
  const rnd = chance(seed), [d] = blank(hoots.reduce((a, [len, gap]) => a + len + gap, 0.2)), add = (i, v) => { if (i >= 0 && i < d.length) d[i] += v }
  let t = 0.05
  hoots.forEach(([len, gap], h) => {
    const last = h === hoots.length - 1, i0 = Math.round(t * RATE), m = Math.round(len * RATE), on = Math.round(0.035 * RATE)
    const soft = filter('lp', 900, 0.7), breath = filter('bp', tone * 2, 1.5), puff = filter('bp', 1200, 0.9)
    for (let k = 0; k < 2 * on; k++) add(i0 - on + k, OWL * 0.5 * Math.sin(Math.PI * k / (2 * on)) * puff(rnd() * 2 - 1))
    let ph = 0
    for (let k = 0; k < m; k++) {
      const x = k / m, q = last ? 0.6 * Math.max(0, (x - 0.25) / 0.75) : 0, wob = Math.sin(TAU * 11 * k / RATE)
      ph += TAU * tone * (0.97 + 0.07 * Math.min(1, x / 0.15) - 0.08 * x ** 1.5) * (1 + 0.02 * q * wob) / RATE
      const env = Math.min(1, k / (0.05 * RATE)) * Math.min(1, (m - k) / (0.1 * RATE)) * (1 - q * (0.5 + 0.5 * wob))
      add(i0 + k, OWL * env * soft(Math.sin(ph) + 0.12 * Math.sin(2 * ph) + 0.3 * breath(rnd() * 2 - 1)))
    }
    t += len + gap
  })
  return [d]
}
const OWLS = [{ f: 380, hoots: [[0.4, 0.35], [0.1, 0.08], [0.1, 0.08], [0.7, 0]], toward: -0.93 }, { f: 330, hoots: [[0.3, 0.25], [0.6, 0]], toward: 0.85 }] // toward: from north, clockwise
// what far-off sounds ring in: a small hall of echoes, a different one each side, as one struck sound leaves it
function farAir () {
  return [[0.0297, 0.0371, 0.0411, 0.0437], [0.0307, 0.0353, 0.0423, 0.0451]].map((delays, s) => {
    const line = (d) => ({ was: new Float32Array(Math.round(d * RATE)), i: 0 }), combs = delays.map(line), damp = filter('lp', 3000, 0.7)
    const passes = [line(0.005 + s * 0.0007), line(0.0017 + s * 0.0003)], [out] = blank(1.3)
    for (let k = 0; k < out.length; k++) {
      const x = k === 0 ? 1 : 0
      let wet = 0
      for (const c of combs) { const y = c.was[c.i]; c.was[c.i] = x + 0.78 * y; c.i = (c.i + 1) % c.was.length; wet += y / combs.length }
      for (const a of passes) { const y = a.was[a.i], v = -0.6 * wet + y; a.was[a.i] = wet + 0.6 * v; a.i = (a.i + 1) % a.was.length; wet = v }
      out[k] = 0.7 * x + 0.9 * damp(wet)
    }
    return out
  })
}
// what the breeze is made of: noise, a stream each side
const noise = () => blank(5, 2).map((d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return d })
// a step on the earth: a low pad and a little crunch of grit
function step (seed) {
  const rnd = chance(seed), low = filter('lp', 320, 0.7), grit = filter('bp', 2800, 1.2)
  return draw(0.09, (x) => STEP * (3 * low(rnd() * 2 - 1) * Math.exp(-x / 0.018) +
    0.7 * (0.5 + 0.5 * Math.sin(TAU * (180 + 60 * rnd()) * x) ** 2) * grit(rnd() * 2 - 1) * Math.exp(-x / 0.03)))
}
function tick (seed) {
  const rnd = chance(seed), sides = blank(0.03)
  click(sides, 0, 0.002 + 0.004 * rnd(), 2600 + 3000 * rnd(), 3, TICK * (0.4 + 0.6 * rnd() ** 2), rnd)
  return sides
}
// a bird's chirps: short high peeps, each [start, length in seconds, from Hz, to Hz, then to Hz], with a faint buzz
const CHIRPS = {
  rise: [[0, 0.11, 2900, 4300]],
  double: [[0, 0.07, 3000, 4200], [0.13, 0.08, 3100, 4500]],
  trill: [[0, 0.05, 3300, 4300], [0.075, 0.05, 3400, 4500], [0.15, 0.05, 3500, 4700], [0.225, 0.06, 3500, 4900]],
  cheep: [[0, 0.14, 3000, 4400, 3500]],
  peep: [[0, 0.07, 2950, 3600], [0.13, 0.07, 3050, 3700], [0.26, 0.13, 3000, 3660, 3400]],
}
function chirp (peeps) {
  const sides = blank(Math.max(...peeps.map(([a, len]) => a + len)) + 0.01)
  for (const [a, len, f1, f2, f3] of peeps) {
    const i0 = Math.round(a * RATE), m = Math.round(len * RATE)
    let ph = 0
    for (let k = 0; k < m; k++) {
      const x = k / m
      ph += TAU * (f3 === undefined ? f1 + (f2 - f1) * x ** 0.7 : x < 0.6 ? f1 + (f2 - f1) * x / 0.6 : f2 + (f3 - f2) * (x - 0.6) / 0.4) / RATE
      const env = Math.min(1, k / (0.006 * RATE)) * Math.min(1, (m - k) / (0.025 * RATE))
      sides[0][i0 + k] += CHIRP * env * (1 + 0.15 * Math.sin(TAU * 75 * k / RATE)) * (Math.sin(ph) + 0.25 * Math.sin(2 * ph))
    }
  }
  return sides
}
// a typed character: a home computer's square wave, softened, a sixtieth of a second long. Each character keeps its own
// pitch, one of five notes, a figure's higher than a letter's, so a line reads out the same every time
const PITCHES = [0, 2, 4, 7, 9]
function bleep (n) {
  const f = 1318.5 * 2 ** ((PITCHES[n % 5] + (n >= 5 ? 5 : 0)) / 12)
  return draw(0.017, (x) => BLEEP * Math.min(1, x / 0.0012) * Math.min(1, (0.017 - x) / 0.004) * Math.exp(-x / 0.012) * [1, 3, 5].reduce((s, m) => s + Math.sin(TAU * f * m * x) / m ** 1.3, 0))
}

// ---- a replay's moments, each `span` seconds long up to what it leads to, and what rings on after it ----
const REPLAYS = {
  // a blazing light falling: fire louder as it comes, a whistle sliding down, sparks; then where it lands
  fall (span) {
    const sides = blank(span + 3), rnd = chance(2200), near = (t) => t > span ? 0 : Math.min(1, t / 0.4) * (0.2 + 0.8 * (t / span) ** 2), hiss = filter('bp', 1800, 1)
    roar(sides, span, ROAR, near, rnd)
    let ph = 0
    for (let k = 0; k < span * RATE; k++) {
      ph += TAU * (2400 - 1500 * (k / RATE / span) ** 1.4) / RATE
      const v = 0.7 * WHISTLE * near(k / RATE) * (0.6 * Math.sin(ph) + 0.8 * hiss(rnd() * 2 - 1))
      for (const d of sides) d[k] += v
    }
    crackle(sides, 0, span, 28, SPARK * 0.25, near, rnd)
    fallingTone(sides, span, { ...BLAST, level: BOOM * 0.7 }, rnd)
    fallingTone(sides, span, { ...THUMP, level: THUD }, rnd)
    crackle(sides, span, span + 2.8, 60, SPARK * 0.5, (t) => Math.exp(-(t - span) / 0.7), rnd)
    return sides
  },
  // a grown bird burning up: the fire builds, then the burst's boom, and its embers dying away
  burst (span) {
    const sides = blank(span + 3.2), rnd = chance(931), burn = (t) => t < span ? 0.1 + 0.9 * lin(t, 0, span) ** 1.6 : Math.exp(-(t - span) / 0.45)
    roar(sides, span + 2.5, ROAR * 1.3, burn, rnd)
    crackle(sides, 0, span + 3, 44, SPARK, burn, rnd)
    fallingTone(sides, span, { ...BLAST, level: BOOM }, rnd)
    for (const [j, f] of [2093, 2637, 3136, 4186].entries()) ring(sides, span + 0.03, f, SPARKLE * (1 - 0.15 * j), 1.7, j % 2 ? 0.5 : -0.5)
    return sides
  },
  // its ember coming to rest
  lie () {
    const sides = blank(0.9, 1)
    fallingTone(sides, 0, { ...THUMP, level: THUD * 0.6 }, chance(78))
    return sides
  },
  // the shell straining: the egg's hum growing, a voice in it rising, as glassy ticks and deeper creaks quicken
  crack (span) {
    const sides = blank(span), rnd = chance(502), p = [0, 0, 0]
    for (let k = 0; k < sides[0].length; k++) {
      const x = k / sides[0].length, g = HUM * 0.7 * (1 + 1.5 * x ** 1.5) * Math.min(1, k / (0.4 * RATE)) * Math.min(1, (sides[0].length - k) / (0.01 * RATE));
      [220, 330.5, 440 + 220 * x ** 1.3].forEach((f, j) => { p[j] += TAU * f / RATE })
      const v = 0.7 * g * (Math.sin(p[0]) + 0.6 * Math.sin(p[1]) + 0.35 * Math.sin(p[2]))
      for (const d of sides) d[k] += v
    }
    for (let t = 0; (t += -Math.log(1 - rnd()) / (3 + 30 * (t / span) ** 1.5)) < span - 0.01;) {
      const deep = rnd() < 0.2
      click(sides, t, deep ? 0.012 + 0.015 * rnd() : 0.002 + 0.004 * rnd(), deep ? 700 + 600 * rnd() : 2600 + 3000 * rnd(), deep ? 2 : 3,
        STRAIN * (0.3 + 0.7 * rnd() ** 2) * (0.23 + (t / span) ** 1.5), rnd, (rnd() - 0.5) * 0.4)
    }
    return sides
  },
  // the shell breaking like glass: a sharp crack over a soft thump, bright shards ringing out, most at once, then fewer as
  // the pieces fall and bounce, and a high sparkle as the light spills out
  hatch () {
    const sides = blank(3.2), rnd = chance(503), high = filter('bp', 4200, 0.8), mid = filter('bp', 1600, 1.1), low = filter('lp', 150, 0.7)
    let ph = 0
    for (let k = 0; k < 0.6 * RATE; k++) {
      const x = k / RATE
      ph += TAU * (70 + 60 * Math.exp(-x / 0.04)) / RATE
      const v = 0.7 * SHATTER * (1 - Math.exp(-x / 0.0015)) * (1.3 * high(rnd() * 2 - 1) * Math.exp(-x / 0.012) + mid(rnd() * 2 - 1) * Math.exp(-x / 0.03) +
        0.55 * Math.sin(ph) * Math.exp(-x / 0.12) + 1.2 * low(rnd() * 2 - 1) * Math.exp(-x / 0.09))
      for (const d of sides) d[k] += v
    }
    for (let s = 0; s < 110; s++) {
      const early = s < 40, at = early ? 0.06 * rnd() ** 1.5 : 0.05 - Math.log(1 - rnd()) * 0.35, f = 2300 * 2 ** (2 * rnd()), dies = 1 / (0.03 + 0.22 * rnd() ** 2)
      const level = SHATTER * (0.12 + 0.5 * rnd() ** 2) * (early ? 1 : 0.7 * Math.exp(-at / 0.7)), p = (rnd() - 0.5) * 1.2
      if (at < 2) for (const [j, [m, a]] of [[1, 1], [2.76, 0.45], [5.4, 0.2]].entries()) if (f * m < 20000) ring(sides, at, f * m, level * a, dies + 8 * j, p)
    }
    for (const [j, f] of [2093, 2637, 3136, 4186].entries()) ring(sides, 0.03, f, SPARKLE * (1 - 0.15 * j), 1.7, j % 2 ? 0.5 : -0.5)
    return sides
  },
  // a stage grown: a struck bell, each stage's a note higher; the last stage rings the whole chord
  grow (span, note) {
    const sides = blank(2.6), SCALE = [0, 2, 4, 7, 9], f = (n) => 523.25 * 2 ** (Math.floor(n / 5) + SCALE[n % 5] / 12)
    for (const [j, hz] of (note < 0 ? [1046.5, 1318.5, 1568, 2093] : [f(note)]).entries()) {
      for (const [m, a, dies] of [[1, 1, 2.2], [1.0021, 0.6, 2.2], [2.76, 0.35, 4], [5.4, 0.15, 6]]) ring(sides, 0, hz * m, BELL * a * (note < 0 ? 0.5 : 0.7), dies, note < 0 ? (j - 1.5) * 0.3 : 0)
    }
    return sides
  },
}

// ---- the longer ones, drawn beside the page: a worker runs this same file and hands each back, in the order asked. In a
// browser without such a worker the page draws them itself, one at a time ----
const LONG = { noise, farAir, owl: (n) => owl(OWLS[n], 5200 + OWLS[n].f), ...REPLAYS }
if (typeof WorkerGlobalScope === 'function' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data: [k, name, args] }) => { const sides = LONG[name](...args); self.postMessage([k, sides], sides.map((d) => d.buffer)) }
}
function beside () {
  const waiting = new Map()
  let asked = 0, worker = null
  const here = ([name, args, done]) => { setTimeout(() => done(LONG[name](...args))) }
  try {
    worker = new Worker(import.meta.url, { type: 'module' })
    worker.onmessage = ({ data: [k, sides] }) => { waiting.get(k)[2](sides); waiting.delete(k) }
    worker.onerror = () => { worker.terminate(); worker = null; waiting.forEach((w) => here(w)); waiting.clear() }
  } catch { }
  return (name, ...args) => new Promise((done) => {
    if (worker == null) return here([name, args, done])
    waiting.set(++asked, [name, args, done]); worker.postMessage([asked, name, args])
  })
}
export const recipes = { owl, farAir, step, tick, chirp, bleep, CHIRPS, REPLAYS, LONG, beside, RATE } // for the checks, which hear each one

// ---- heard ----
const ease = (x) => x * x * (3 - 2 * x)
const loudAt = (d) => Math.min(2, (2 / Math.max(d, 0.1)) ** 0.8) * (1 - ease(lin(d, ...FAR)))
// where a thing stands from the player: how far, and how far to the right, -1 to 1
const from = (me, p) => { const dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz); return { d, side: (dx * Math.cos(me.yaw) - dz * Math.sin(me.yaw)) / Math.max(d, 1) } }
const any = (list) => list[Math.floor(Math.random() * list.length)]
const between = (a, b) => a + (b - a) * Math.random()

/** The farm's sound. `began` is called once it can first be heard. */
export function makeSound ({ began = () => {} } = {}) {
  let ctx = null, out = null, air = null, far = null, hum = null, draws = null, on = true, me = { x: 0, z: 0, yaw: 0 }, playing = null, asked = 0, gone = 0, foot = 1
  const kept = new Map(), eggs = new Map(), due = {}
  const later = (name, a, b) => { due[name] = ctx.currentTime + between(a, b) }
  const node = (type, set = {}, to = null) => { const n = ctx[`create${type}`](); for (const [k, v] of Object.entries(set)) n[k] instanceof AudioParam ? n[k].value = v : n[k] = v; if (to) n.connect(to); return n }
  // a sound drawn once and kept: a short one at once, a longer one promised
  const buffered = (sides) => { const b = ctx.createBuffer(sides.length, sides[0].length, RATE); sides.forEach((d, s) => b.copyToChannel(d, s)); return b }
  const made = (name, make) => { if (!kept.has(name)) kept.set(name, buffered(make())); return kept.get(name) }
  const long = (...asked) => { const name = asked.join(' '); if (!kept.has(name)) kept.set(name, draws(...asked).then(buffered)); return kept.get(name) }
  // one that comes late is begun where it should be by then, eased in so that it does not click
  const play = (buffer, to, { level = 1, side = 0, rate = 1, at = ctx.currentTime } = {}) => {
    const now = ctx.currentTime, late = Math.max(0, now - at)
    if (late >= buffer.duration) return
    const src = node('BufferSource', { buffer, playbackRate: rate }), gain = node('Gain', { gain: level }, node('StereoPanner', { pan: side }, to))
    if (late > 0.01) { gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(level, now + 0.03) }
    src.connect(gain); src.start(Math.max(at, now), late)
  }

  function make () {
    draws = beside()
    const curve = new Float32Array(8193)
    for (let i = 0; i < curve.length; i++) { const x = MOST * (2 * i / (curve.length - 1) - 1), m = Math.abs(x); curve[i] = m <= KNEE ? x : Math.sign(x) * (KNEE + (1 - KNEE) * Math.tanh((m - KNEE) / (1 - KNEE))) }
    out = node('Gain', { gain: 1 }, node('Gain', { gain: 1 / MOST }, node('WaveShaper', { curve }, ctx.destination)))
    const night = node('Gain', { gain: 0 }, out)
    night.gain.linearRampToValueAtTime(1, ctx.currentTime + 2.5)
    // the breeze: two streams of noise, low and with a little air in it, whose strength and pitch follow the gusts
    const wind = node('BufferSource', { loop: true }), gust = node('Gain', { gain: BREEZE * 0.9 }, night), low = () => ({ type: 'lowpass', frequency: 320, Q: 20 * Math.log10(0.7) })
    wind.connect(node('BiquadFilter', low(), node('BiquadFilter', low(), node('Gain', { gain: 5 }, gust))))
    const band = node('BiquadFilter', { type: 'bandpass', frequency: 1000, Q: 4 }, node('Gain', { gain: 1.8 }, gust))
    wind.connect(band)
    long('noise').then((b) => { wind.buffer = b; wind.start() })
    air = (strength) => { gust.gain.setTargetAtTime(BREEZE * (0.6 + 0.6 * strength), ctx.currentTime, 0.5); band.frequency.setTargetAtTime(650 + 700 * strength, ctx.currentTime, 0.5) }
    // the far-off, ringing in the air; its owls drawn before the first is due
    far = ctx.createConvolver(); far.normalize = false; far.connect(night)
    long('farAir').then((b) => { far.buffer = b })
    OWLS.forEach((_, n) => long('owl', n))
    // the eggs' one hum, heard from each
    hum = node('Gain', { gain: HUM })
    for (const [f, a] of [[220, 1], [330.5, 0.6], [440, 0.35]]) { const o = node('Oscillator', { frequency: f }); o.connect(node('Gain', { gain: a }, hum)); o.start() }
    Object.assign(due, { gust: 0, eggs: 0, step: 0 }); later('owl', 5, 9); later('chirp', 2.5, 5); later('tick', 1, 2)
  }

  // an egg's hum: from where it stands, as loud as it glows
  function humFrom (it, i, t) {
    let e = eggs.get(it)
    if (!e) { const side = node('StereoPanner', {}, out); e = { side, gain: node('Gain', { gain: 0 }, side) }; hum.connect(e.gain); eggs.set(it, e) }
    const { d, side } = from(me, it), glow = 0.5 + 0.5 * Math.sin(t * 1.3 + i)
    e.gain.gain.setTargetAtTime(it.egg?.visible === false ? 0 : loudAt(d) * (0.5 + 0.5 * glow), ctx.currentTime, 0.08)
    e.side.pan.setTargetAtTime(0.8 * side, ctx.currentTime, 0.08)
  }
  const voice = (it) => 1 - 0.55 * (it.stage / 21) ** 0.7 // the pitch of a bird's chirps: a chick's 1, a grown bird's under half
  function chirpFrom (it, kind, at, near = 1) {
    const { d, side } = from(me, it)
    play(made(`chirp ${kind}`, () => chirp(CHIRPS[kind])), out, { level: loudAt(d / near) * between(0.8, 1.2), side: 0.8 * side, rate: voice(it) * between(0.94, 1.06), at })
  }

  // what is heard of one egg or bird, from where it stands: as loud from `near` times as far as another sound
  function hear (it, near, seconds = Infinity) {
    over()
    if (ctx == null || !on) return null
    const side = node('StereoPanner', {}, out), level = node('Gain', { gain: loudAt(from(me, it).d / near) }, side)
    return (playing = { it, near, side, level, end: ctx.currentTime + seconds })
  }
  // a replay or a scan over, or left: what still rings fades out
  function over () {
    if (playing == null) return
    const { level } = playing
    playing = null
    level.gain.cancelScheduledValues(ctx.currentTime); level.gain.setTargetAtTime(0, ctx.currentTime, 0.25)
    setTimeout(() => level.disconnect(), 2500)
  }

  return {
    get on () { return on },
    // at a tap or a key: a browser gives a page its sound only then
    wake () {
      if (!on || (ctx && ctx.state === 'running') || navigator.userActivation?.isActive === false) return
      if (ctx == null) {
        const Made = window.AudioContext || window.webkitAudioContext
        if (Made == null) return
        ctx = new Made(); make(); began()
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
    },
    toggle () {
      on = !on
      if (ctx == null) return
      const mine = ++asked
      if (on) ctx.resume().catch(() => {})
      out.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.04)
      if (!on) setTimeout(() => { if (mine === asked) ctx.suspend().catch(() => {}) }, 400)
    },
    // out of sight, silent, a replay under way over with it; back in sight, heard again (a phone may want a tap first)
    seen (visible) { if (!visible) over(); if (ctx && on) (visible ? ctx.resume() : ctx.suspend()).catch(() => {}) },

    /** Each frame: where the player is, how far they have walked since the last, the eggs and birds round them, the clock. */
    frame (now, walked, items, t) {
      me = now
      if (ctx == null || !on || ctx.state !== 'running') return
      const c = ctx.currentTime
      if (c >= due.gust) { due.gust = c + 0.6; air(Math.random()) }
      if (c >= due.eggs) {
        due.eggs = c + 0.06
        items.forEach((it, i) => { if (it.kind === 'egg' && from(me, it).d < FAR[1]) humFrom(it, i, t) })
        for (const [it, e] of eggs) if (from(me, it).d >= FAR[1] || !items.includes(it)) { hum.disconnect(e.gain); e.gain.disconnect(); e.side.disconnect(); eggs.delete(it) }
        if (playing) { const { d, side } = from(me, playing.it); playing.level.gain.setTargetAtTime(loudAt(d / playing.near), c, 0.06); playing.side.pan.setTargetAtTime(0.6 * side, c, 0.06) }
        if (c > playing?.end) over()
      }
      if (c >= due.owl) {
        const [first, answer] = Math.random() < 0.6 ? [0, 1] : [1, 0]
        const hoot = (n, at) => long('owl', n).then((b) => play(b, far, { side: 0.9 * Math.sin(OWLS[n].toward + me.yaw), at }))
        hoot(first, c)
        if (Math.random() < 0.7) hoot(answer, c + between(3.2, 4.2))
        later('owl', 22, 50)
      }
      if (c >= due.tick) {
        const near = items.filter((it) => it.kind === 'egg' && it.egg?.visible !== false && from(me, it).d < 9)
        if (near.length) { const it = any(near), n = Math.floor(Math.random() * 8), { d, side } = from(me, it); play(made(`tick ${n}`, () => tick(5400 + n)), out, { level: loudAt(d), side: 0.8 * side }) }
        later('tick', 0.1, 1.1)
      }
      if (c >= due.chirp) {
        const near = playing ? [] : items.filter((it) => it.kind === 'bird' && from(me, it).d < 22)
        if (near.length) chirpFrom(any(near), any(['rise', 'double', 'trill', 'cheep']), c)
        later('chirp', 3.5, 11)
      }
      gone += walked
      if (gone > STRIDE && c >= due.step) {
        const n = Math.floor(Math.random() * 6)
        play(made(`step ${n}`, () => step(5300 + n)), out, { level: between(0.9, 1.3), side: 0.12 * (foot = -foot) })
        gone = 0; due.step = c + 0.3
      }
    },
    /** A character of an egg's or bird's label, typed `ago` seconds before now: each at its own time, however late its frame. */
    typed (char, ago, it) {
      if (ctx == null || !on || ago > 0.1 || /\s/.test(char)) return
      const n = char.codePointAt(0) % 5 + (/\d/.test(char) ? 5 : 0)
      play(made(`bleep ${n}`, () => bleep(n)), out, { side: 0.5 * from(me, it).side, at: ctx.currentTime + 0.05 - ago })
    },
    // a bird someone has walked up to
    greet (it) { if (ctx && on && it.kind === 'bird') chirpFrom(it, 'peep', ctx.currentTime + 0.15, 2) },

    /** A replay's moments, [{ name, t, to, note }] in seconds from now, heard from its egg or bird until it is over. */
    replay (it, moments) {
      const mine = hear(it, 2.5)
      if (mine == null) return
      const { level } = mine, t0 = ctx.currentTime
      for (const { name, t, to = t, note } of moments) {
        if (name === 'chirp') play(made(`chirp ${note}`, () => chirp(CHIRPS[note])), level, { at: t0 + t, level: 1.4 })
        else long(name, to - t, note).then((b) => { if (playing === mine) play(b, level, { at: t0 + t }) })
      }
    },
    /** A sound that makes itself, tune(ctx, to), and is done in so many seconds: heard from its egg or bird. */
    live (it, near, seconds, tune) { const mine = hear(it, near, seconds); if (mine) tune(ctx, mine.level) },
    over,
  }
}
