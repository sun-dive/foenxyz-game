// The low-poly style: the phoenix and its egg drawn from a list of traits, in flat facets.
// The bird faces +x, its left side toward +z; `ground(x, z)` gives the height of the rock it stands on.
// traits.shape holds the proportions, each about 1: neck, chest, plump, head, crest, tail, wing, legs, beak, eyes;
// and two counts: crestN feathers in the crest, tailN plumes in the tail (7 each when not given).
(function () {
'use strict'
const { rng, jitter, sweep, blade, limb, glow } = window.FOEN.shapes

const lerp = (a, b, t) => a + (b - a) * t
const profile = (pts) => (t) => {
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], (t - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]))
  }
  return pts[pts.length - 1][1]
}

// Colour: traits.paint, when given, colours each feather; without it the bird is the plain one.
// paint = { body, wing, tail, crest: { h, s, l, spread, bands }, metal, gloss, irid }; h, s, l from 0 to 1 (hue,
// saturation, lightness); spread turns the hue across a part's feathers; bands (0 to 1) makes every other band or
// feather a second tone; metal, gloss and irid (iridescence) from 0 to 1. `env` is the light the feathers reflect.
function painter (THREE, traits, env) {
  const p = traits.paint
  if (!p) return null
  const colour = (part, u = 0.5, k = 0, vary = 0, band = 0) => {
    const q = p[part] ?? p.body, c = new THREE.Color(), b = band % 2 ? (q.bands ?? 0) : 0
    const light = Math.min(0.95, Math.max(0.03, q.l * (1 - 0.07 * k) * (1 - 0.35 * b) + vary))
    return c.setHSL((q.h + (q.spread ?? 0) * (u - 0.5) + 0.33 * b + 1) % 1, q.s, light)
  }
  const feather = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 1 - p.gloss, metalness: p.metal,
    iridescence: p.irid, iridescenceIOR: 1.6, envMap: env, envMapIntensity: 0.25 + 0.95 * Math.max(p.metal, p.irid),
    flatShading: true, side: THREE.DoubleSide, // shiny reflects most; a dark feather keeps its dark
    emissive: traits.glow, emissiveIntensity: 0.05 * Math.min(1, c.getHSL({}).l / 0.6) })
  const paint = (part, u, k, vary, band) => {
    const c = colour(part, u, k, vary, band)
    if (part === 'crest') return new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.4, flatShading: true })
    return feather(c)
  }
  paint.colour = colour
  paint.feather = feather
  // beak and talons, legs and feet: horn and skin, each with its own colour
  paint.horn = (part) => p[part] && new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setHSL(p[part].h, p[part].s,
    p[part].l), roughness: 0.4, clearcoat: 0.5, envMap: env, envMapIntensity: 0.6, flatShading: true })
  // the eyes: faceted crystals from coal black to diamond white, reflecting; the brightest glow
  paint.eye = () => p.eye && new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setHSL(p.eye.h, p.eye.s, p.eye.l),
    roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0, ior: 2.4, envMap: env, envMapIntensity: 2.2,
    flatShading: true, emissive: new THREE.Color().setHSL(p.eye.h, p.eye.s, Math.max(0.5, p.eye.l)),
    emissiveIntensity: 2 * p.eye.glow })
  return paint
}

// opts.flight also gives the tail a flying shape (g.userData.flyTail)
function drawPhoenix (THREE, traits, ground, env, opts = {}) {
  const R = rng(traits.seed)
  const paint = painter(THREE, traits, env), PR = rng(traits.seed + 101)
  const sh = { neck: 1, chest: 1, plump: 1, head: 1, crest: 1, tail: 1, wing: 1, legs: 1, beak: 1, eyes: 1, talon: 1,
    hook: 1, beakSize: 1, crestN: 7, tailN: 7, ...traits.shape }
  const g = new THREE.Group()
  const plume = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true,
    side: THREE.DoubleSide, emissive: traits.glow, emissiveIntensity: 0.05 })
  const bodyMat = paint ? paint('body', 0.5) : plume(traits.body), tailMat = plume(traits.tail)
  const veinMat = new THREE.MeshBasicMaterial({ color: traits.glow })
  const darkMat = (paint && paint.horn('beak')) ||
    new THREE.MeshStandardMaterial({ color: traits.beak, roughness: 0.6, flatShading: true })

  // longer legs lift everything above them, shorter ones lower it, never below the belly resting on the rock; the neck
  // grows from the chest
  const lift = Math.max(-0.3, (sh.legs - 1) * 0.6)
  const V = (x, y, z = 0) => [x, y + lift, z]
  const C = [0.28, 1.45]
  const fromChest = (p) => [C[0] + (p[0] - C[0]) * sh.neck, C[1] + (p[1] - C[1]) * sh.neck]
  const N = fromChest([0.42, 1.85]), Hb = fromChest([0.5, 2.2]), H = fromChest([0.6, 2.36])
  const hs = sh.head
  // slender to plump: wider sideways and fuller in the belly, the back's line kept; the body most, the neck less
  const bodyPart = profile([[0, 1], [0.45, 1], [0.65, 0.6], [0.85, 0.3], [1, 0]])
  const fat = (t, w) => 1 + (sh.plump - 1) * bodyPart(t) * w

  // body and neck: one swept tube from the tail's root to the head
  const body = sweep(THREE, [V(-0.55, 1.0), V(-0.15, 1.12), V(...C), V(...N), V(...Hb)],
    profile([[0, 0.22], [0.2, 0.44 * sh.chest], [0.45, 0.46 * sh.chest], [0.65, 0.28 * (0.5 + 0.5 * sh.chest)],
      [0.85, 0.2], [1, 0.19 * (0.6 + 0.4 * hs)]]),
    { radial: 7, segs: 14, sz: (t) => 0.85 * fat(t, 1), below: (t) => fat(t, 0.8) })
  jitter(body, 0.02, 1)
  if (paint) {
    // body, neck and head each have their own colour, blended along the body's length (rings of 7, 14 segments). Each
    // part's pattern runs along it as along a row of feathers: its hue turns from end to end, or every other ring takes
    // the second tone
    const c = new THREE.Color()
    const pos = body.attributes.position, col = []
    const smooth = (a, b, t) => Math.min(1, Math.max(0, (t - a) / (b - a)))
    for (let v = 0; v < pos.count; v++) {
      const ring = Math.floor(v / 7), r = ring <= 14 ? ring : (v === 15 * 7 ? 0 : 14), t = r / 14
      const cb = paint.colour('body', smooth(0, 0.72, t), 0, 0, r), cn = paint.colour('neck', smooth(0.5, 1, t), 0, 0, r)
      c.copy(cb).lerp(cn, smooth(0.5, 0.72, t)).lerp(paint.colour('head', 0.5, 0, 0, r), smooth(0.9, 1, t))
      col.push(c.r, c.g, c.b)
    }
    body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    bodyMat.color.set(1, 1, 1)
    bodyMat.vertexColors = true
  }
  g.add(new THREE.Mesh(body, bodyMat))

  // head, beak, eyes: placed from the head's centre, sized with it
  const hc = new THREE.Vector3(...V(...H))
  const at = (dx, dy, dz = 0) => hc.clone().add(new THREE.Vector3(dx * hs, dy * hs, dz * hs))
  const headGeo = jitter(new THREE.IcosahedronGeometry(0.24, 1), 0.015, 2)
  let headMat = bodyMat
  if (paint) {
    // the head's facets take its pattern: the hue turns from back to front, or every other ring of facets, crown to
    // chin, takes the second tone
    const p = headGeo.attributes.position, col = [], c = new THREE.Color()
    for (let f = 0; f < p.count; f += 3) {
      const x = (p.getX(f) + p.getX(f + 1) + p.getX(f + 2)) / 3, y = (p.getY(f) + p.getY(f + 1) + p.getY(f + 2)) / 3
      c.copy(paint.colour('head', 0.5 + x / 0.48, 0, 0, Math.floor((0.24 - y) / 0.096)))
      for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b)
    }
    headGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    headMat = paint('head', 0.5)
    headMat.color.set(1, 1, 1)
    headMat.vertexColors = true
  }
  const head = new THREE.Mesh(headGeo, headMat)
  head.scale.set(1.25 * hs, hs, 0.85 * hs)
  head.position.copy(hc)
  g.add(head)
  // the beak: straight when neutral; hooked like an eagle's one way (hook above 1), broad and flat with a blunt tip the
  // other (below 1)
  // its length (beak) and its size (beakSize: how deep and thick) are separate traits
  const hk = sh.hook - 1, bl = 0.3 * hs * sh.beak, r0 = 0.08 * hs * sh.beakSize * (1 + 0.3 * Math.max(0, hk))
  const dir = new THREE.Vector3(0.878, -0.479, 0), down = new THREE.Vector3(-0.479, -0.878, 0), base = at(0.15, 0.01)
  const along = (a, d) => base.clone().addScaledVector(dir, bl * a).addScaledVector(down, bl * d).toArray()
  const hook = Math.max(0, hk), flat = Math.max(0, -hk)
  const beakGeo = sweep(THREE, [along(0, 0), along(0.5, 0.05 * hook), along(1 - 0.15 * hook, 0.2 * hook),
    along(1 - 0.35 * hook, 0.55 * hook)], (t) => r0 * Math.max(0.04 + 0.5 * flat, 1 - t * (1 - 0.5 * flat)),
  { radial: 4, segs: 10, sx: 1 - 0.3 * flat, sz: 1 + 1.4 * flat })
  g.add(new THREE.Mesh(beakGeo, darkMat))
  for (const z of [0.18, -0.18]) {
    const crystal = paint && paint.eye()
    const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.04 * hs * sh.eyes, 0),
      crystal || new THREE.MeshBasicMaterial({ color: traits.eye }))
    eye.position.copy(at(0.12, 0.05, z))
    if (crystal && traits.paint.eye.glow > 0.05) {
      const shine = glow(THREE, crystal.emissive, 0.25 * hs * sh.eyes, 0.8 * traits.paint.eye.glow)
      shine.position.copy(eye.position)
      g.add(shine)
    }
    g.add(eye)
  }

  // crest: flame-like spikes fanned back from the top of the head
  const crestMat = new THREE.MeshStandardMaterial({ color: traits.crest, emissive: traits.crest, emissiveIntensity: 1.4,
    flatShading: true })
  const cn = sh.crestN
  for (let i = 0; i < cn; i++) {
    const u = cn > 1 ? i / (cn - 1) : 0.5
    const L = (0.34 + 0.26 * Math.sin(Math.PI * (i + 0.5) / cn) + 0.06 * R()) * sh.crest
    const a = -0.05 + u * 1.2, base = at(0.06 - u * 0.3, 0.16, (R() - 0.5) * 0.12)
    if (!(L > 0)) continue // no crest: nothing drawn
    // below 0.6 of the plain bird's height a crest grows thinner too, so it shrinks to nothing
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05 * Math.min(1, sh.crest / 0.6), L, 4), paint ? paint('crest', u, 0, 0, i) : crestMat)
    spike.rotation.z = a
    spike.position.copy(base).add(new THREE.Vector3(-Math.sin(a), Math.cos(a), 0).multiplyScalar(L / 2))
    g.add(spike)
  }
  const crestGlow = glow(THREE, paint ? paint('crest', 0.5).color : traits.crest, 1.1 * sh.crest, 0.55)
  crestGlow.position.copy(at(-0.15, 0.39 * sh.crest))
  g.add(crestGlow)

  // the folded wings: bands of feathers below the back's line, each band lower and longer, the long ones under
  const S = [0.34, 1.72 + lift], E = [-0.42, 1.14 + lift], D = [-0.81, -0.58], P = [0.58, -0.81]
  const out = (sh.chest * sh.plump - 1) * 0.39 // a bigger chest or a plumper body pushes the wings out
  const rows = [
    { n: 7, L: 1.15, W: 0.24, z: 0.40, off: 0.32, shift: 0.3, vein: true },
    { n: 7, L: 0.85, W: 0.25, z: 0.44, off: 0.22, shift: 0.14, vein: true },
    { n: 7, L: 0.55, W: 0.22, z: 0.48, off: 0.12, shift: 0.05 },
    { n: 6, L: 0.34, W: 0.2, z: 0.52, off: 0.02, shift: 0 }
  ]
  // each wing hangs from its shoulder, so it can open (g.userData.openWings below); folded, it is drawn as before
  const wings = []
  for (const side of [1, -1]) {
    // the wing itself: a faceted limb along the wing's line, which the bands of feathers grow from
    const wz = side * (0.44 + out)
    const wing = new THREE.Group(), inner = new THREE.Group(), fan = []
    wing.position.set(S[0], S[1], wz)
    inner.position.set(-S[0], -S[1], -wz)
    wing.add(inner)
    g.add(wing)
    wings.push({ side, wing, fan })
    const arm = sweep(THREE, [
      [S[0] + P[0] * 0.1, S[1] + P[1] * 0.1, wz], [lerp(S[0], E[0], 0.5) + P[0] * 0.13, lerp(S[1], E[1], 0.5) + P[1] * 0.13, wz],
      [E[0] + P[0] * 0.15 + D[0] * 0.1, E[1] + P[1] * 0.15 + D[1] * 0.1, wz],
      [E[0] + P[0] * 0.25 + D[0] * 0.45 * sh.wing, E[1] + P[1] * 0.25 + D[1] * 0.45 * sh.wing, wz]],
    profile([[0, 0.16], [0.4, 0.18], [0.75, 0.12], [1, 0.04]]), { radial: 6, segs: 10, sz: 0.45 })
    inner.add(new THREE.Mesh(jitter(arm, 0.012, side > 0 ? 30 : 31), paint ? paint('wing', 0.5) : plume(traits.wing)))
    rows.forEach((row, k) => {
      const mat = plume(new THREE.Color(traits.wing).multiplyScalar(1 - 0.07 * (3 - k)))
      for (let i = 0; i < row.n; i++) {
        const u = i / (row.n - 1)
        const dx = D[0], dy = D[1] + (u - 0.5) * 0.3
        const L = row.L * (0.85 + 0.3 * u) * sh.wing
        const f = new THREE.Mesh(blade(THREE, L, row.W), paint ? paint('wing', u, 3 - k, (PR() - 0.5) * 0.08, k) : mat)
        f.position.set(lerp(S[0], E[0], u) + D[0] * row.shift + P[0] * row.off,
          lerp(S[1], E[1], u) + D[1] * row.shift + P[1] * row.off, side * (row.z + out + i * 0.006))
        f.rotation.z = Math.atan2(-dx, dy)
        f.rotateY(side * (0.08 + 0.3 * R())) // each feather turned a little on its own line, so each catches the light
        f.rotateX(-0.1 * R())
        inner.add(f)
        fan.push({ f, q: f.quaternion.clone(), u })
        if (row.vein) {
          const v = new THREE.Mesh(new THREE.BoxGeometry(0.014, L * 0.75, 0.004), veinMat)
          v.position.set(0, L * 0.45, side > 0 ? 0.02 : -0.006) // on the outer face of either wing
          f.add(v)
        }
      }
    })
  }
  // open the wings, t from 0 (folded) to 1 (spread wide): each swings out from the shoulder and rises by `raise`
  // (radians; more holds them higher), and its feathers fan, the inner ones most, so they hang below the wing while the
  // outer ones carry on to its tip
  const zAxis = new THREE.Vector3(0, 0, 1), turn = new THREE.Quaternion()
  g.userData.openWings = (t, raise = 1.25) => {
    const e = t * t * (3 - 2 * t)
    for (const { side, wing, fan } of wings) {
      wing.rotation.set(-side * raise * e, side * Math.PI / 2 * e, 0)
      for (const { f, q, u } of fan) f.quaternion.copy(q).premultiply(turn.setFromAxisAngle(zAxis, e * (0.35 + 1.05 * (1 - u))))
    }
  }

  // tail: long plumes from the tail's root, down over the rock and toward the viewer, a glowing vein along each
  // below 0.8 of the plain bird's length the whole tail shrinks toward its root, to a stub
  const N2 = sh.tailN, root = -0.5, flying = [], glows = []
  const tailAlong = Math.max(0.8, sh.tail), tailShrink = Math.min(1, sh.tail / 0.8)
  for (let i = 0; i < N2; i++) {
    const s = N2 > 1 ? i / (N2 - 1) - 0.5 : 0
    const far = (x, z) => [root + (x - root) * tailAlong, 0, z * tailAlong]
    const p2 = far(-1.35 + 0.3 * s, 0.5 + s * 0.6), p3 = far(-1.1 + 0.8 * s, 1.3 + 0.3 * s),
      p4 = far(-0.5 + 1.6 * s, 1.9 - 0.3 * Math.abs(s))
    for (const p of [p2, p3, p4]) p[1] = ground(p[0], p[2]) + 0.12
    p2[1] += 0.2
    const pts = [V(root, 1.02, s * 0.2), V(-1.05 - 0.05 * s, 0.68, 0.1 + s * 0.3), p2, p3, p4]
    if (tailShrink < 1) for (let j = 1; j < pts.length; j++) pts[j] = pts[j].map((v, d) => pts[0][d] + (v - pts[0][d]) * tailShrink)
    const w = 0.13 + 0.04 * R()
    const width = (t) => w * (0.55 + 0.45 * Math.sin(Math.PI * t)) * (t > 0.9 ? (1 - t) / 0.1 : 1)
    const thin = (t) => 0.012 * (t > 0.9 ? (1 - t) / 0.1 : 1)
    const geo = sweep(THREE, pts, width, { radial: 4, segs: 26, sx: 1, sz: 0.18, caps: false })
    const plume = new THREE.Mesh(jitter(geo, 0.01, 10 + i),
      paint ? paint('tail', N2 > 1 ? i / (N2 - 1) : 0.5, 0, (PR() - 0.5) * 0.08, i) : tailMat)
    g.add(plume)
    const vein = sweep(THREE, pts, thin, { radial: 3, segs: 26, caps: false }), veinMesh = new THREE.Mesh(vein, veinMat)
    g.add(veinMesh)
    const curve = geo.userData.curve, spots = []
    for (const t of [0.55, 0.82]) {
      const spot = glow(THREE, traits.glow, 0.16, 0.6)
      spot.position.copy(curve.getPointAt(t))
      spot.position.y += 0.03
      g.add(spot)
      spots.push(spot)
    }
    if (opts.flight) {
      // flying: straight out behind from the same root and as long, the plumes fanned across about 115 degrees,
      // each kept as a second shape of the same plume, to blend into
      const L = curve.getLength(), a = s * 2, [rx, ry, rz] = V(root, 1.02, s * 0.2)
      const out = [0, 0.25, 0.5, 0.75, 1].map((u) => [rx - Math.cos(a) * u * L, ry - 0.3 * u * L + 0.12 * u * u * L,
        rz + Math.sin(a) * u * L])
      const fly = jitter(sweep(THREE, out, width, { radial: 4, segs: 26, sx: 1, sz: 0.18, caps: false }), 0.01, 10 + i)
      plume.geometry.morphAttributes.position = [fly.attributes.position]
      plume.updateMorphTargets()
      vein.morphAttributes.position = [sweep(THREE, out, thin, { radial: 3, segs: 26, caps: false }).attributes.position]
      veinMesh.updateMorphTargets()
      flying.push(plume, veinMesh)
      spots.forEach((spot, k) => glows.push({ spot, rest: spot.position.clone(),
        fly: fly.userData.curve.getPointAt([0.55, 0.82][k]).add(new THREE.Vector3(0, 0.03, 0)) }))
    }
  }
  if (opts.flight) {
    // the tail in flight, t from 0 (resting) to 1 (straight out behind and fanned)
    g.userData.flyTail = (t) => {
      const e = t * t * (3 - 2 * t)
      for (const m of flying) m.morphTargetInfluences[0] = e
      for (const { spot, rest, fly } of glows) spot.position.lerpVectors(rest, fly, e)
    }
  }

  // legs, toes and talons: from chicken feet (short toes, blunt nails) to eagle talons (long toes, long hooked claws);
  // the talons are the beak's colour
  const legMat = (paint && paint.horn('legs')) ||
    new THREE.MeshStandardMaterial({ color: traits.legs, roughness: 0.7, flatShading: true })
  const tl = sh.talon
  for (const z of [0.14, -0.14]) {
    const foot = [0.08, ground(0.08, z), z]
    g.add(limb(THREE, V(-0.02, 1.0, z), foot, 0.045, 0.03, legMat))
    for (const a of [-0.5, 0, 0.5, Math.PI]) {
      const len = (a === Math.PI ? 0.12 : 0.2) * (0.75 + 0.25 * tl)
      const dx = Math.cos(a), dz = Math.sin(a), y = ground(foot[0], z) + 0.01
      const tip = [foot[0] + dx * len, y, z + dz * len]
      g.add(limb(THREE, foot, tip, 0.025, 0.012, legMat, 4))
      const claw = 0.05 * tl ** 1.5 // its length; it curls down into the rock
      g.add(limb(THREE, tip, [tip[0] + dx * claw * 0.75, y - claw * 0.65, tip[2] + dz * claw * 0.75],
        0.012 + 0.004 * tl, 0.002, darkMat, 4))
    }
  }
  return g
}

// the egg: a shell of facets with light showing through the cracks between them, in a nest of sticks with embers.
// opts.family: it wears its family's colours, those of the bird whose traits it carries (traits.paint, or the plain
// bird's): the shell the feathers', in bands from the tail at its foot to the crest at its crown, each part's pattern
// running round the egg; the light the crest's. Without it, the egg is traits.shell, core and glow.
const BANDS = ['tail', 'tail', 'tail', 'wing', 'body', 'neck', 'head', 'crest'] // the shell's 8 rows, foot to crown
function drawEgg (THREE, traits, at, opts = {}) {
  const R = rng(traits.seed + 7)
  const g = new THREE.Group()
  const pts = []
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, y = -Math.cos(Math.PI * t)
    pts.push(new THREE.Vector2(Math.sin(Math.PI * t) * (0.8 + 0.2 * (1 - (y + 1) / 2)) * 0.25, (y + 1) * 0.32))
  }
  const paint = opts.family && painter(THREE, traits)
  const family = opts.family &&
    ((part, u, band) => paint ? paint.colour(part, u, 0, 0, band) : new THREE.Color(traits[part] ?? traits.body))
  let coreColour = traits.core, glowColour = traits.glow
  if (family) {
    const h = paint ? traits.paint.crest.h : new THREE.Color(traits.crest).getHSL({}).h
    coreColour = new THREE.Color().setHSL(h, 0.8, 0.72)
    glowColour = new THREE.Color(traits.glow).lerp(new THREE.Color().setHSL(h, 1, 0.55), 0.55)
  }
  const shell = new THREE.LatheGeometry(pts, 9).toNonIndexed()
  const p = shell.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3(), col = []
  for (let f = 0; f < p.count; f += 3) {
    c.set(0, 0, 0)
    for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(p, f + k))
    c.multiplyScalar(1 / 3)
    for (let k = 0; k < 3; k++) {
      v.fromBufferAttribute(p, f + k).lerp(c, 0.12)
      p.setXYZ(f + k, v.x, v.y, v.z)
    }
    if (family) {
      // the facet's row, foot to crown, and how far round the egg it is, there and back; every other facet the
      // pattern's second tone
      const row = Math.min(7, Math.floor(Math.acos(Math.max(-1, Math.min(1, 1 - c.y / 0.32))) / Math.PI * 8))
      const round = (Math.atan2(c.z, c.x) / (2 * Math.PI) + 1) % 1
      const q = family(BANDS[row], 1 - Math.abs(2 * round - 1), f / 3)
      for (let k = 0; k < 3; k++) col.push(q.r, q.g, q.b)
    }
  }
  shell.computeVertexNormals()
  const shellMat = new THREE.MeshStandardMaterial({ color: traits.shell, roughness: 0.5, flatShading: true,
    emissive: glowColour, emissiveIntensity: 0.2 })
  if (family) {
    shell.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    shellMat.color.set(1, 1, 1)
    shellMat.vertexColors = true
  }
  g.add(new THREE.Mesh(shell, shellMat))
  const core = new THREE.Mesh(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q.x * 0.93, q.y * 0.97 + 0.01)), 9),
    new THREE.MeshBasicMaterial({ color: coreColour }))
  g.add(core)
  const halo = glow(THREE, glowColour, 1.6, 0.7)
  halo.position.y = 0.32
  g.add(halo)
  const light = new THREE.PointLight(glowColour, 3.5, 4, 2)
  light.position.y = 0.35
  g.add(light)

  // nest
  const stickMat = new THREE.MeshStandardMaterial({ color: traits.nest, roughness: 1, flatShading: true })
  for (let i = 0; i < 46; i++) {
    const a = R() * Math.PI * 2, r = 0.24 + R() * 0.16, h = 0.02 + R() * 0.12
    const b = a + 0.9 + R() * 0.8
    g.add(limb(THREE, [Math.cos(a) * r, h, Math.sin(a) * r], [Math.cos(b) * r, h + (R() - 0.5) * 0.08, Math.sin(b) * r],
      0.012, 0.01, stickMat, 3))
  }
  const emberMat = new THREE.MeshBasicMaterial({ color: glowColour })
  for (let i = 0; i < 14; i++) {
    const a = R() * Math.PI * 2, r = 0.2 + R() * 0.2
    const e = new THREE.Mesh(new THREE.TetrahedronGeometry(0.025 + R() * 0.02), emberMat)
    e.position.set(Math.cos(a) * r, 0.02 + R() * 0.05, Math.sin(a) * r)
    g.add(e)
  }
  g.position.set(...at)
  return g
}

// A young bird: its shape moved from a chick's toward its own as it grows, growth 0 (just hatched) to 1 (grown, drawn as
// it always was), and its size. A chick: a big head and eyes, a short neck and legs, stubby wings, a small tail and crest
// with 3 feathers each, round, a short fine beak, straight, about a third of its grown size. The caller scales the bird
// about its feet (FEET), so a young bird stands where a grown one does.
const CHICK = { neck: 0.5, chest: 0.95, plump: 1.35, head: 1.45, crest: 0.3, tail: 0.3, wing: 0.55, legs: 0.65, beak: 0.6,
  eyes: 1.7, talon: 0.7, beakSize: 0.7 }
const CHICK_SIZE = 0.32, FEET = [0.08, 0]
function grown (shape = {}, growth = 1) {
  const g = Math.max(0, Math.min(1, growth)), out = { ...shape }
  for (const [k, m] of Object.entries(CHICK)) out[k] = (shape[k] ?? 1) * lerp(m, 1, g)
  out.hook = lerp(1, shape.hook ?? 1, g)
  out.crestN = Math.round(lerp(3, shape.crestN ?? 7, g))
  out.tailN = Math.round(lerp(Math.min(3, shape.tailN ?? 7), shape.tailN ?? 7, g)) // a chick has no more than it will grow
  return { shape: out, size: lerp(CHICK_SIZE, 1, g) }
}

window.FOEN.lowpoly = { drawPhoenix, drawEgg, grown, FEET }
})()
