// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm's replays, from a tapped egg's or bird's own menu (design doc §1): what the chain recorded for it, played
// where it stands, from its life as the site followed it back (farm.php's life). "Burst and hatch": where its egg came
// from, the burst of the bird that laid it or, on the first egg's line, the egg falling from the sky, then its hatch.
// "Hatch to now": its hatch, then each stage it grew to. An egg's one replay is where it came from. Each event is shown
// with the time its own state records. The hatch and the burst are the life film's (render/world.html, copied here):
// the egg shakes, light breaks through its cracks, its facets burst outward and drift up, and the chick stands in the
// light; a burst is the bird's glow and its light flying out. The view turns to where each part plays, the player
// stepping back where a grown bird would not fit it. Everything a replay makes is taken away when it ends. Each lists the
// moments a sound goes with (moments): what, when, to when, in seconds from its start (sound.js).
export function makeReplays ({ THREE, scene, camera, lowpoly, glow, rng, env, traitsOf }) {
  const R = rng(4242)
  const lin = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)))
  const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)
  const seg = (t, a, b) => ease(lin(t, a, b))
  const pop = (x) => x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2 // overshoots, settles
  const day = (s) => new Date(s * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const white = new THREE.Color('#ffffff'), hot = new THREE.Color('#ffb36b')
  const v = new THREE.Vector3(), q = new THREE.Quaternion()
  const pick = (list) => list[Math.floor(R() * list.length)]

  // what a session makes, hidden until used, all taken away at its end
  const sprite = (s, c) => { const g = glow(THREE, c, 1, 0); g.visible = false; scene.add(g); s.made.push(g); return g }
  // drawn as colour over what is behind, not added light, so where they crowd they stay their colours, as the film's
  const ball = (s, n, colours, v0, v1, l0, l1, s0, s1) => Array.from({ length: n }, () => {
    const y = -0.35 + R() * 1.3, a = R() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - y * y)), g = sprite(s, pick(colours))
    g.material.blending = THREE.NormalBlending; g.material.toneMapped = false
    return { s: g, dir: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), v: v0 + R() * (v1 - v0),
      life: l0 + R() * (l1 - l0), size: s0 + R() * (s1 - s0) }
  })
  // a bird's own colours, bright, with gold, orange, white and a rainbow, as the life film's burst
  const paletteOf = (traits) => {
    const p = traits.paint, bright = (c) => new THREE.Color().setHSL(c.h, Math.max(0.75, c.s), Math.max(0.58, c.l))
    const out = p ? [bright(p.crest), bright(p.wing), bright(p.body), bright(p.tail)] : []
    out.push(new THREE.Color('#ffd700'), new THREE.Color('#ff9a3c'), new THREE.Color('#ffffff'))
    for (const h of [0, 0.07, 0.13, 0.33, 0.48, 0.58, 0.68, 0.78, 0.88]) out.push(new THREE.Color().setHSL(h, 1, 0.62))
    return out
  }
  // sparks h seconds after they fly out from a point
  const fly = (sparks, at, h, rise = 0.35) => {
    for (const s of sparks) {
      const a = h / s.life
      s.s.visible = a > 0 && a < 1
      if (!s.s.visible) continue
      s.s.position.copy(at).addScaledVector(s.dir, s.v * (1 - Math.exp(-2.4 * h)) / 2.4)
      s.s.position.y += rise * h
      s.s.scale.setScalar(s.size * (1 - 0.5 * a))
      s.s.material.opacity = 0.9 * (1 - a) * Math.min(1, h * 6)
    }
  }
  const flashAt = (k, at, h) => {
    k.flash.visible = k.bloom.visible = h > 0 && h < 2
    if (!k.flash.visible) return
    k.flash.position.copy(at); k.bloom.position.copy(at)
    k.flash.scale.setScalar(2.6 * pop(Math.min(1, h / 0.2))); k.flash.material.opacity = 0.6 * (1 - lin(h, 0.15, 0.8))
    k.bloom.scale.setScalar(3.6 * Math.min(1, h / 0.5)); k.bloom.material.opacity = 0.24 * (1 - lin(h, 0, 1.6))
  }
  const spike = (h) => h < 0 ? 0 : h < 0.1 ? h / 0.1 : Math.exp(-(h - 0.1) * 2.6)

  // a bird at a stage, in the farm bird's own frame (its rock), scaled about its feet as the farm draws it
  const birdAt = (s, it, traits, stage) => {
    const { shape, size } = lowpoly.grown(traits.shape, stage / 21)
    const b = lowpoly.drawPhoenix(THREE, { ...traits, shape }, it.ground, env)
    b.visible = false; it.unit.add(b); s.made.push(b)
    return { b, size }
  }
  const standAt = (it, y, k) => {
    const [fx, fz] = lowpoly.FEET, fy = it.ground(fx, fz), S = Math.max(1e-3, y.size * k)
    y.b.scale.setScalar(S); y.b.position.set(fx * (1 - S), fy * (1 - S), fz * (1 - S))
  }

  // the egg and its hatch, the life film's: drawn where the bird's feet are (a bird) or where the egg lies (an egg)
  const eggKit = (s, parent, traits, at, palette) => {
    const egg = lowpoly.drawEgg(THREE, traits, at, { family: true })
    egg.visible = false; parent.add(egg); s.made.push(egg)
    const shell = egg.children[0], core = egg.children[1]
    const light = egg.children.find((o) => o.isPointLight), halo = egg.children.find((o) => o.isSprite)
    const flyGeo = shell.geometry.clone(), fp = flyGeo.attributes.position, rest = Float32Array.from(fp.array)
    const flyMat = new THREE.MeshStandardMaterial({ color: shell.material.color.clone(), roughness: 0.5, flatShading: true,
      emissive: (shell.material.emissive ?? white).clone(), emissiveIntensity: 2.4, transparent: true, side: THREE.DoubleSide })
    const shellFly = new THREE.Mesh(flyGeo, flyMat)
    shellFly.position.copy(shell.position); shellFly.quaternion.copy(shell.quaternion); shellFly.scale.copy(shell.scale)
    shellFly.visible = false; egg.add(shellFly)
    const facets = []
    for (let f = 0; f < fp.count; f += 3) {
      const c = new THREE.Vector3()
      for (let j = 0; j < 3; j++) c.add(new THREE.Vector3().fromArray(rest, 3 * (f + j)))
      c.multiplyScalar(1 / 3)
      const out = new THREE.Vector3(c.x, c.y - 0.3, c.z).normalize(); out.y = Math.max(out.y, -0.2)
      facets.push({ f, c, out, v: 0.5 + R() * 1.1, up: 0.5 + R() * 1.2, spin: (R() - 0.5) * 10,
        axis: new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), life: 1.1 + R() * 1.0 })
    }
    scene.updateMatrixWorld(true)
    const mid = new THREE.Vector3(); core.getWorldPosition(mid)
    return { egg, shell, core, light, halo, shellFly, fp, rest, flyMat, facets, mid, coreWas: core.material.color.clone(),
      shellGlow: shell.material.emissiveIntensity, flash: sprite(s, '#fff3d6'), bloom: sprite(s, palette[0]),
      sparks: ball(s, 140, palette, 1.2, 3.4, 0.7, 1.6, 0.05, 0.14) }
  }
  // the egg at u seconds into a session, hatching at HATCH, shaking from SHAKE
  const hatchAt = (s, k, u, SHAKE, HATCH) => {
    const hatched = u >= HATCH, shaking = seg(u, SHAKE, HATCH), crack = seg(u, HATCH - 1.4, HATCH)
    k.shell.visible = k.core.visible = !hatched
    k.egg.rotation.set(0.12 * shaking * Math.sin(u * 31) * (0.6 + 0.4 * Math.sin(u * 7)), 0, 0.12 * shaking * Math.sin(u * 27 + 1))
    k.shell.material.emissiveIntensity = k.shellGlow + 2.6 * crack
    k.core.material.color.copy(k.coreWas).lerp(white, crack)
    const pulse = 0.5 + 0.5 * Math.sin(u * 2.6)
    if (k.light) k.light.intensity = hatched ? 0 : 3.5 * (0.8 + 0.5 * pulse) + 6 * crack
    if (k.halo) { k.halo.visible = !hatched; k.halo.material.opacity = Math.min(1, 0.7 * (0.75 + 0.35 * pulse) + 0.4 * crack) }
    const h = u - HATCH
    flashAt(k, k.mid, h)
    fly(k.sparks, k.mid, h)
    k.shellFly.visible = h > 0 && h < 2.3
    if (k.shellFly.visible) {
      for (const fc of k.facets) {
        const a = Math.min(1, h / fc.life), go = 1 - (1 - a) * (1 - a)
        q.setFromAxisAngle(fc.axis, fc.spin * a)
        for (let j = 0; j < 3; j++) {
          v.fromArray(k.rest, 3 * (fc.f + j)).sub(fc.c).multiplyScalar(1 - 0.75 * a).applyQuaternion(q).add(fc.c)
          v.addScaledVector(fc.out, fc.v * go * 0.9)
          v.y += fc.up * a
          k.fp.setXYZ(fc.f + j, v.x, v.y, v.z)
        }
      }
      k.fp.needsUpdate = true
      k.shellFly.geometry.computeVertexNormals()
      k.flyMat.opacity = 1 - lin(h, 0.5, 2.2)
    }
    s.light.position.copy(k.mid)
    s.light.intensity = 22 * spike(h) + (hatched ? 2.5 * (1 - lin(h, 0.3, 2.2)) : 0)
  }

  // where the egg came from, over its first ORIGIN seconds, landing at `at` (world): a light falling from the sky that
  // lands at LAND, or the bird that laid it glowing and bursting into light at BURST, its ember falling to where the egg
  // lies. Each says where the player looks while it plays (look); the bird, where its label goes, over its head (top),
  // and where the player stands to see all of it (stand; null where they stand far enough back already)
  const ORIGIN = 2.2, LAND = 1.8, BURST = 1.3
  const originKit = (s, it, life, at, palette) => {
    const eye = camera.position, fov = THREE.MathUtils.degToRad(camera.fov)
    if (life.from === 'burst' && life.burst && it.unit) {
      const traits = traitsOf(life.burst), parent = birdAt(s, it, traits, 21), mats = []
      parent.b.traverse((o) => { if (o.material?.emissive && !mats.includes(o.material)) mats.push(o.material) })
      // all of the grown bird in view, its height in seven tenths of the view's, its length in four fifths of its width,
      // the label over its head: the player steps back as far as that takes, and in again after the burst
      standAt(it, parent, 1)
      parent.b.updateWorldMatrix(true, true)
      const box = new THREE.Box3().setFromObject(parent.b), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3())
      const across = 2 * Math.atan(Math.tan(fov / 2) * camera.aspect)
      const need = Math.max(size.y / 2 / Math.tan(0.35 * fov), Math.max(size.x, size.z) / 2 / Math.tan(0.4 * across))
      const dx = eye.x - mid.x, dz = eye.z - mid.z, d = Math.hypot(dx, dz)
      return { burst: true, parent, mats, was: mats.map((m) => [m.emissive.clone(), m.emissiveIntensity]), at,
        shards: ball(s, 320, paletteOf(traits), 3, 9, 1.0, 2.2, 0.18, 0.5), flash: sprite(s, '#fff3d6'), bloom: sprite(s, palette[0]),
        ember: sprite(s, '#ffc24a'), look: mid, top: new THREE.Vector3(mid.x, box.max.y + 0.15, mid.z), home: { x: eye.x, z: eye.z },
        stand: d >= need || d < 1e-6 ? null : { x: mid.x + dx / d * need, z: mid.z + dz / d * need } }
    }
    // from far out in the sky beyond where it lands, a little to one side, as high as the view shows once it has turned
    // up to see from there to the landing, on a phone's tall view and a desktop's wide one alike; drawn over all else, so
    // no hill or tree hides it
    const flat = new THREE.Vector3(at.x - eye.x, 0, at.z - eye.z), dist = Math.max(0.5, flat.length())
    flat.normalize()
    const low = Math.atan2(at.y - eye.y, dist), high = Math.min(1.1, low + 0.7 * fov), far = dist + 26
    const from = eye.clone().addScaledVector(flat, far).addScaledVector(new THREE.Vector3(-flat.z, 0, flat.x), 5)
    from.y = eye.y + Math.tan(high) * far
    const look = eye.clone().addScaledVector(flat, dist)
    look.y = eye.y + Math.tan(low + 0.35 * fov) * dist
    const over = (g) => { g.material.depthTest = false; g.renderOrder = 2; return g }
    return { burst: false, at, from, look, head: over(sprite(s, '#fff6dc')), halo: over(sprite(s, '#ffcf7a')),
      trail: Array.from({ length: 28 }, () => over(sprite(s, '#ffb35c'))), flash: sprite(s, '#fff3d6'), bloom: sprite(s, palette[0]),
      sparks: ball(s, 90, palette, 1.5, 4, 0.6, 1.4, 0.05, 0.12) }
  }
  const originAt = (s, o, u, it) => {
    if (o.burst) {
      const heat = seg(u, 0.2, BURST)
      o.parent.b.visible = u < BURST
      if (u < BURST) { standAt(it, o.parent, 1); o.mats.forEach((m, i) => { m.emissive.copy(o.was[i][0]).lerp(hot, heat); m.emissiveIntensity = o.was[i][1] + (2.4 - o.was[i][1]) * heat }) }
      const chest = v.copy(o.at).add(new THREE.Vector3(0, 1.4, 0)), h = u - BURST
      flashAt(o, chest, h)
      fly(o.shards, chest, h, 0.2)
      o.ember.visible = h > 0 && u < ORIGIN
      if (o.ember.visible) { const k = lin(u, BURST, ORIGIN); o.ember.position.copy(chest).lerp(o.at, k * k); o.ember.scale.setScalar(0.5) }
      s.light.position.copy(chest); s.light.intensity = 26 * spike(h)
      return
    }
    const k = lin(u, 0, LAND), path = (x) => v.copy(o.from).lerp(o.at, x * x)
    o.head.visible = o.halo.visible = u < LAND
    if (u < LAND) {
      o.head.position.copy(path(k)); o.head.scale.setScalar(1.4)
      o.halo.position.copy(o.head.position); o.halo.scale.setScalar(3.6); o.halo.material.opacity = 0.55
      o.trail.forEach((t, i) => {
        const back = k - (i + 1) * 0.012
        t.visible = back > 0
        if (t.visible) { t.position.copy(path(back)); t.scale.setScalar(1.1 * (1 - i / o.trail.length)); t.material.opacity = 0.75 * (1 - i / o.trail.length) }
      })
    } else o.trail.forEach((t) => { t.visible = false })
    const h = u - LAND
    flashAt(o, o.at, h)
    fly(o.sparks, o.at, h, 0.6)
    s.light.position.copy(o.at); s.light.intensity = 18 * spike(h)
  }
  const originMoments = (life) => life.from === 'burst' ? [{ name: 'burst', t: 0, to: BURST }, { name: 'lie', t: ORIGIN }] : [{ name: 'fall', t: 0, to: LAND }]
  const originLine = (life) => life.from === 'burst'
    ? `A phoenix burst, and left this egg · ${day(life.laid)}` : `The first egg fell from the sky · ${day(life.laid)}`

  /**
   * A replay of an egg or bird: kind 'burstHatch' or 'hatchNow' (a bird), 'burst' (an egg). `it` is the farm's: its
   * traits, its life, and for a bird its rock's frame (unit) and the ground on it, for an egg its egg group (egg).
   */
  function start (it, kind) {
    const life = it.life, s = { it, kind, made: [], from: null, life }
    s.light = new THREE.PointLight('#ffd9a0', 0, 9, 2); scene.add(s.light); s.made.push(s.light)
    const palette = paletteOf(it.traits)
    if (it.kind === 'egg') {
      scene.updateMatrixWorld(true)
      const at = new THREE.Vector3(); it.egg.getWorldPosition(at)
      s.origin = originKit(s, it, life, at, palette)
      it.egg.visible = false
      s.length = ORIGIN + 1.6
      s.moments = originMoments(life)
      return s
    }
    it.bird.visible = false
    const [fx, fz] = lowpoly.FEET, eggTraits = traitsOf(life.egg)
    s.egg = eggKit(s, it.unit, eggTraits, [fx, it.ground(fx, fz) + 0.1, fz], palette)
    s.chick = birdAt(s, it, it.traits, 0)
    s.stages = (life.stages ?? []).map(([stage, at]) => ({ stage, at, y: birdAt(s, it, it.traits, stage) }))
    if (kind === 'burstHatch') {
      s.origin = originKit(s, it, life, s.egg.mid.clone(), palette)
      s.HATCH = ORIGIN + 3.2; s.length = s.HATCH + 2.4
    } else {
      s.HATCH = 2.4; s.STEP = 0.9
      s.length = s.HATCH + 1.4 + s.stages.length * s.STEP + 1.4
    }
    // each stage a bell, higher as it grows; the one it is at now, the last
    s.moments = [...(kind === 'burstHatch' ? originMoments(life) : []), { name: 'crack', t: s.HATCH - 2.2, to: s.HATCH }, { name: 'hatch', t: s.HATCH },
      { name: 'chirp', t: s.HATCH + 0.8, note: 'double' }, ...(kind === 'burstHatch' ? [{ name: 'chirp', t: s.HATCH + 1.6, note: 'cheep' }]
        : s.stages.map(({ stage }, k) => ({ name: 'grow', t: s.HATCH + 1.4 + k * s.STEP, note: k === s.stages.length - 1 ? -1 : stage >> 1 })))]
    return s
  }

  /**
   * The session at clock t (seconds), or null once it has ended: its lines for the label; where the player looks
   * (look) and stands (stand), and where the label goes (anchor), each null to leave as it is.
   */
  function update (s, t) {
    s.from ??= t
    const u = t - s.from, { it, life } = s, o = s.origin
    if (u > s.length) return null
    // the view on where the egg came from while that plays, then on the egg or bird; the label over the bird that
    // burst, then down to its own place
    const view = !o ? { look: null, anchor: null, stand: null }
      : o.burst ? { look: u < BURST + 0.4 ? o.look : it.look, anchor: o.top.clone().lerp(it.anchor, seg(u, BURST, BURST + 0.6)),
        stand: u < BURST + 0.6 ? o.stand : o.stand && o.home }
        : { look: u < LAND + 0.15 ? o.look : it.look, anchor: null, stand: null }
    if (it.kind === 'egg') {
      originAt(s, o, u, it)
      it.egg.visible = u >= ORIGIN - (life.from === 'burst' ? 0 : 0.4)
      return { lines: [originLine(life)], ...view }
    }
    const hatchFrom = s.kind === 'burstHatch' ? ORIGIN : 0
    if (s.origin) originAt(s, s.origin, u, it)
    s.egg.egg.visible = u >= hatchFrom - (s.origin && !s.origin.burst ? 0.4 : 0) && u < s.HATCH + 2.4
    hatchAt(s, s.egg, u, s.HATCH - 2.2, s.HATCH)
    // the chick from the hatch, then a stage at a time, each a little larger
    const shown = s.kind === 'hatchNow' ? Math.min(s.stages.length, Math.floor((u - s.HATCH - 1.4) / s.STEP) + 1) : 0
    const now = u < s.HATCH ? null : shown <= 0 ? s.chick : s.stages[shown - 1].y
    s.chick.b.visible = now === s.chick
    s.stages.forEach((x) => { x.y.b.visible = now === x.y })
    if (now === s.chick) standAt(it, s.chick, pop(lin(u, s.HATCH, s.HATCH + 0.5)))
    else if (now) {
      const was = shown > 1 ? s.stages[shown - 2].y.size : s.chick.size, t0 = s.HATCH + 1.4 + (shown - 1) * s.STEP
      standAt(it, now, (was + (now.size - was) * pop(lin(u, t0, t0 + 0.18))) / now.size)
    }
    if (u < s.HATCH) return { lines: [s.kind === 'burstHatch' ? originLine(life) : `Its egg · laid ${day(life.laid)}`], ...view }
    if (shown <= 0) return { lines: [`It hatched · ${day(life.hatched)}`], ...view }
    const st = s.stages[shown - 1]
    return { lines: [`Stage ${st.stage} of 21 · ${day(st.at)}`], ...view }
  }

  /** Takes away all a session made, and shows the egg or bird as it stands now. */
  function stop (s) {
    for (const o of s.made) {
      o.parent?.remove(o)
      o.traverse?.((x) => { x.geometry?.dispose(); for (const m of [x.material].flat()) m?.dispose?.() })
    }
    if (s.it.kind === 'egg') s.it.egg.visible = true
    else s.it.bird.visible = true
  }

  return { start, update, stop }
}
