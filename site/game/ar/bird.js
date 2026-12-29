// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The AR page's bird, drawn by the genesis egg's drawing code from its own traits at its own stage, as the farm draws it,
// and its moves: it walks where it is sent, hops round by a turn, pecks, flaps, chirps, and breathes. Its group stands at
// its feet: the group's place is where it stands, the group's scale how big it is.
const FACING = Math.PI / 2 // its head points along its +x
const FLAP = 1.4, PECK = 0.9, TURN = 0.35, CHIRP = 0.4 // how long each takes, in seconds
// a chick's walk, at CHICK its size; a bigger bird takes longer, slower steps, by its size's square root, as animals do
const CHICK = 0.32, SPEED = 1.1, STEPS = 6

const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))
// the short way round from one angle to another
const round = (to, from) => { let d = (to - from) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d }

export function makeBird ({ THREE, lowpoly, traits, stage, env, sound }) {
  const { shape, size } = lowpoly.grown(traits.shape, stage / 21), [fx, fz] = lowpoly.FEET, grown = stage / 21
  const drawn = lowpoly.drawPhoenix(THREE, { ...traits, shape }, () => 0, env)
  drawn.scale.setScalar(size); drawn.position.set(-fx * size, 0, -fz * size)
  drawn.traverse((m) => { if (m.isMesh) m.castShadow = true })
  const body = new THREE.Group(), group = new THREE.Group()
  body.add(drawn); group.add(body)
  const wings = (open) => drawn.userData.openWings(open, 0.9 + 0.35 * grown)
  const pace = Math.sqrt(size / CHICK), SPREAD = 0.45 + 0.4 * grown

  // its size, at a scale of 1: some of its points, spread over all of it, and the ball that holds it with its wings open
  const points = [], box = new THREE.Box3()
  group.updateMatrixWorld(true)
  drawn.traverse((m) => {
    const p = m.geometry?.attributes.position
    for (let i = 0; p && i < p.count; i += 9) points.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld))
  })
  box.setFromObject(group, true)
  wings(SPREAD); box.union(new THREE.Box3().setFromObject(group, true)); wings(0)
  const ball = box.getBoundingSphere(new THREE.Sphere())

  let goal = null, steps = 0, turn = null, pecking = -1, flapping = -1, chirping = -1, breath = 0
  const way = new THREE.Vector3()

  return {
    group, stage, points, ball,
    walkTo (p) { goal = new THREE.Vector3(p.x, 0, p.z) },
    stay () { goal = null },
    // a hop round, quicker taps adding up
    turnBy (by) {
      goal = null
      turn = { from: group.rotation.y, to: (turn ? turn.to : group.rotation.y) + by, t: 0 }
    },
    peck () {
      if (pecking >= 0) return
      goal = null; pecking = 0
      for (const at of [PECK / 8, 5 * PECK / 8]) sound.whoosh(0.03, 2800, 2200, 0.3, at)
    },
    flap () {
      if (flapping >= 0) return
      flapping = 0
      const rate = 6 - 3 * grown
      for (let i = 0; i < Math.floor(FLAP * rate); i++) sound.whoosh(0.14, 1100, 450, 0.035, (i + 0.5) / rate)
    },
    chirp () { sound.chirp(); chirping = 0 },

    // a frame, dt seconds on
    update (dt) {
      const scale = group.scale.x
      let hop = 0
      // it walks head first
      if (goal) {
        way.set(goal.x - group.position.x, 0, goal.z - group.position.z)
        const far = way.length()
        if (far < 0.02 * scale) goal = null
        else {
          group.rotation.y += round(Math.atan2(way.x, way.z) - FACING, group.rotation.y) * Math.min(1, dt * 7)
          group.position.addScaledVector(way.normalize(), Math.min(far, SPEED * pace * scale * dt))
          steps += dt * STEPS / pace
          hop = 0.07 * size * Math.abs(Math.sin(steps * Math.PI))
        }
      }
      if (turn) {
        turn.t += dt
        const k = Math.min(1, turn.t / TURN)
        group.rotation.y = turn.from + (turn.to - turn.from) * ease(k)
        hop += 0.16 * size * Math.sin(Math.PI * k)
        if (k >= 1) turn = null
      }
      breath += dt
      let tall = 1 + 0.008 * Math.sin(breath * 1.5)
      if (chirping >= 0) {
        chirping += dt
        tall += 0.07 * Math.sin(chirping * 40) * Math.max(0, 1 - chirping / CHIRP)
        if (chirping > CHIRP) chirping = -1
      }
      body.position.y = hop
      drawn.scale.y = size * tall
      // two pecks, leaning forward from its feet (its head has no neck of its own to bend)
      if (pecking >= 0) {
        pecking += dt
        const k = Math.min(1, pecking / PECK)
        body.rotation.z = -0.6 * Math.max(0, Math.sin(4 * Math.PI * k)) ** 2
        if (k >= 1) { body.rotation.z = 0; pecking = -1 }
      }
      // the wings beat open and shut, quick and small for a chick, slower and wider for a grown bird
      if (flapping >= 0) {
        flapping += dt
        const k = Math.min(1, flapping / FLAP)
        wings(SPREAD * Math.sin(Math.PI * k) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (6 - 3 * grown) * flapping)))
        if (k >= 1) { wings(0); flapping = -1 }
      }
    },
  }
}
