// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm's sky: the real stars at their true places and the Milky Way as NASA's telescopes mapped it, turned as they
// stand over the farm at the nearest midnight, with the Moon where it is, lit from where the Sun is (farm.php's sky).
// sky/stars.bin holds 9,096 stars, 6 bytes each: right ascension (u16, a turn in 65,535ths), then declination and
// magnitude (i16, in hundredths of a degree and of a magnitude); sky/milkyway.webp is the Milky Way, right ascension 0
// at its middle and rising to the left, north at the top. Positions are at 2000.0.

/**
 * The turn from the sky's frame (x to right ascension 0, y to 6h, z to the north pole) to the farm's (x east, y up,
 * z south) at a latitude and a sidereal time, in degrees: a 3 × 3 matrix, by rows.
 */
export function skyTurn (lat, lst) {
  const f = lat * Math.PI / 180, l = lst * Math.PI / 180
  const sf = Math.sin(f), cf = Math.cos(f), sl = Math.sin(l), cl = Math.cos(l)
  return [[-sl, cl, 0], [cf * cl, cf * sl, sf], [sf * cl, sf * sl, -cf]]
}

/** A right ascension and declination (degrees) as a direction in the farm's frame, by a turn. */
export function farmward (m, ra, dec) {
  const a = ra * Math.PI / 180, d = dec * Math.PI / 180
  const x = Math.cos(d) * Math.cos(a), y = Math.cos(d) * Math.sin(a), z = Math.sin(d)
  return m.map((r) => r[0] * x + r[1] * y + r[2] * z)
}

/** Where a right ascension and declination (degrees) is on the Milky Way's picture: across from its left, down from its top, 0 to 1. */
export function onMilkyWay (ra, dec) {
  return [(((0.5 - ra / 360) % 1) + 1) % 1, (90 - dec) / 180]
}

/**
 * The turn of the Milky Way's sphere, by rows, so that the picture's point for a right ascension and declination lies
 * where the turn m puts them. A sphere's point at u across and v down its picture is (-cos 2πu sin πv, cos πv,
 * sin 2πu sin πv), which for the picture's (ra, dec) is the sky frame's (x, z, y): the turn takes y and z the other way.
 */
export function milkyWayTurn (m) {
  return m.map((r) => [r[0], r[2], r[1]])
}

/** The stars of sky/stars.bin: each its right ascension and declination (degrees) and its magnitude. */
export function starsOf (bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = []
  for (let p = 0; p + 6 <= bytes.byteLength; p += 6)
    out.push({ ra: v.getUint16(p, true) / 65535 * 360, dec: v.getInt16(p + 2, true) / 100, mag: v.getInt16(p + 4, true) / 100 })
  return out
}

// the Moon's face: lit on the side the Sun is, faintly on the other by the Earth's light
const MOON_VERTEX = `varying vec3 vN;
void main () { vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const MOON_FRAGMENT = `uniform vec3 sun; varying vec3 vN;
void main () { float lit = smoothstep(-0.03, 0.05, dot(normalize(vN), sun));
  gl_FragColor = vec4(mix(vec3(0.045, 0.05, 0.07), vec3(0.957, 0.945, 0.902), lit), 1.0); }`

/**
 * The sky's stars, Milky Way and Moon, for the sky that travels with the player; set(sky) turns them to farm.php's sky.
 * The stars arrive with the page, the Milky Way once the sky is first set.
 */
export function makeSky ({ THREE, glow, radius = 250 }) {
  const group = new THREE.Group()
  let stars = null, sky = null, drawn = null
  const dot = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32
    const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16)
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,0.85)'); r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r; g.fillRect(0, 0, 32, 32)
    return new THREE.CanvasTexture(c)
  })()
  const starsGroup = new THREE.Group()
  group.add(starsGroup)

  // the Milky Way: a sphere behind the stars, its picture added to the dark
  const mwMat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, opacity: 0.62, depthWrite: false,
    fog: false, toneMapped: false, side: THREE.DoubleSide })
  const mw = new THREE.Mesh(new THREE.SphereGeometry(radius + 30, 64, 32), mwMat)
  mw.visible = false; mw.matrixAutoUpdate = false; mw.renderOrder = -1
  group.add(mw)

  // the Moon, as large as the farm has drawn it, and its glow
  const moonMat = new THREE.ShaderMaterial({ uniforms: { sun: { value: new THREE.Vector3(0, -1, 0) } },
    vertexShader: MOON_VERTEX, fragmentShader: MOON_FRAGMENT, fog: false })
  const moon = new THREE.Mesh(new THREE.SphereGeometry(9.5, 32, 16), moonMat)
  const moonGlow = glow(THREE, '#8ea6ff', 44, 0.25)
  moonGlow.material.fog = false
  moon.visible = moonGlow.visible = false
  group.add(moon, moonGlow)

  fetch(new URL('sky/stars.bin', import.meta.url)).then((r) => r.ok ? r.arrayBuffer() : null)
    .then((b) => { if (b) { stars = starsOf(new Uint8Array(b)); draw() } }).catch(() => {})

  function draw () {
    if (!sky || !Number.isFinite(sky.lat) || !Number.isFinite(sky.lst)) return
    const m = skyTurn(sky.lat, sky.lst), key = `${sky.lat} ${sky.lst} ${stars ? stars.length : 0}`
    if (drawn === key) return
    drawn = key
    // the stars above the horizon, in three sizes by brightness, the brightest with a glow
    for (const o of starsGroup.children.splice(0)) { o.geometry?.dispose(); o.material.dispose() }
    if (stars) {
      for (const [hi, size, colour, opacity] of [[1.5, 3.4, '#ffffff', 1], [3.5, 2.1, '#eef2ff', 0.92], [99, 1.3, '#b9c6e6', 0.8]]) {
        const lo = hi === 1.5 ? -9 : hi === 3.5 ? 1.5 : 3.5, pos = []
        for (const s of stars) {
          if (s.mag <= lo || s.mag > hi) continue
          const [x, y, z] = farmward(m, s.ra, s.dec)
          if (y > 0) pos.push(x * radius, y * radius, z * radius)
        }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
        starsGroup.add(new THREE.Points(g, new THREE.PointsMaterial({ color: colour, size, sizeAttenuation: false, map: dot,
          transparent: true, opacity, depthWrite: false, fog: false, toneMapped: false })))
      }
      for (const s of stars) {
        if (s.mag > 1) continue
        const [x, y, z] = farmward(m, s.ra, s.dec)
        if (y <= 0) continue
        const g = glow(THREE, '#ffffff', 3.1 * (1.5 - 0.35 * s.mag), 0.9)
        g.material.fog = false
        g.position.set(x * radius, y * radius, z * radius)
        starsGroup.add(g)
      }
    }
    // the Milky Way's picture where the stars are
    const w = milkyWayTurn(m)
    mw.matrix.set(...w[0], 0, ...w[1], 0, ...w[2], 0, 0, 0, 0, 1)
    mw.matrixWorldNeedsUpdate = true
    // the Moon where it is, lit from the Sun's side; out of sight below the horizon
    if (sky.moon && sky.sun) {
      const [x, y, z] = farmward(m, sky.moon.ra, sky.moon.dec)
      moon.position.set(x, y, z).multiplyScalar(radius - 10)
      moonGlow.position.copy(moon.position)
      moonGlow.material.opacity = 0.08 + 0.2 * (sky.moon.phase ?? 0.5)
      moonMat.uniforms.sun.value.set(...farmward(m, sky.sun.ra, sky.sun.dec)).normalize()
      moon.visible = moonGlow.visible = y > -0.02
    }
  }

  return {
    group,
    set (s) {
      if (!s) return
      sky = s
      draw()
      if (!mwMat.map) {
        mwMat.map = new THREE.TextureLoader().load(new URL('sky/milkyway.webp', import.meta.url).href, () => { mwMat.needsUpdate = true; mw.visible = true })
        mwMat.map.colorSpace = THREE.SRGBColorSpace
      }
    }
  }
}
