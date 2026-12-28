// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm's sky: the real stars at their true places and the Milky Way as NASA's telescopes mapped it, turned as they
// stand over the farm at the nearest midnight, with the Moon where it is, lit from where the Sun is, and the planets
// (farm.php's sky). Gazing at the sky is grafverse's: hold the middle of the view on a star, a planet or the Moon for
// three seconds and its name streaks across, and a star's constellation lights up; once held still, the next come at
// once until the player walks. C shows every constellation.
// sky/stars.bin holds 9,096 stars, 6 bytes each: right ascension (u16, a turn in 65,535ths), then declination and
// magnitude (i16, in hundredths of a degree and of a magnitude); sky/milkyway.webp is the Milky Way, right ascension 0
// at its middle and rising to the left, north at the top; sky/constellations.json has each figure's name and lines,
// as right ascension and declination pairs, and the stars at their ends, each with its figure and name. Positions are
// at 2000.0.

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

// the planets as grafverse colours them, Saturn its own
const PLANET_COLOURS = { Mercury: '#b9b0a0', Venus: '#fff3cf', Mars: '#e0663a', Jupiter: '#d9b98a', Saturn: '#e8d6a0', Uranus: '#a8d8e0', Neptune: '#5a7fd6' }
const GAZE = Math.cos(1.8 * Math.PI / 180) // how near the middle of the view a star must be to be gazed at
const HOLD_MS = 3000 // how long a gaze is held for its name

/**
 * The sky's stars, Milky Way, Moon, planets and constellations, for the sky that travels with the player; set(sky)
 * turns them to farm.php's sky, and update(camera, quiet) each frame names what the player gazes at, unless quiet. The
 * stars arrive with the page, the Milky Way once the sky is first set.
 */
export function makeSky ({ THREE, glow, radius = 250 }) {
  const group = new THREE.Group()
  let stars = null, figures = null, sky = null, drawn = null
  const targets = [] // what can be gazed at: its direction in the farm's frame, its name and its constellation (or -1)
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

  // the planets: steady coloured glows, larger and brighter as they shine more
  const planetGlow = (() => {
    const S = 64, c = document.createElement('canvas'); c.width = c.height = S
    const g = c.getContext('2d'), r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.95)'); r.addColorStop(0.4, 'rgba(255,255,255,.35)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r; g.fillRect(0, 0, S, S)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
    return t
  })()
  const planets = new THREE.Group()
  group.add(planets)

  // the constellations: each figure's lines, hidden until gazed at, laid out in the sky's frame and turned with it
  const figureGroup = new THREE.Group()
  figureGroup.matrixAutoUpdate = false
  group.add(figureGroup)
  const lines = []
  let allFigures = false, shown = -2
  const reveal = (ci) => {
    if (allFigures) { if (shown !== -1) { for (const l of lines) l.visible = true; shown = -1 } return }
    if (ci === shown) return
    lines.forEach((l, i) => { l.visible = i === ci })
    shown = ci
  }
  addEventListener('keydown', (e) => {
    if ((e.key === 'c' || e.key === 'C') && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
      allFigures = !allFigures; shown = -2
      if (!allFigures) for (const l of lines) l.visible = false
    }
  })

  // the name of what is gazed at, streaking across, and the middle of the view while looking up at the sky
  const css = document.createElement('style')
  css.textContent = '@keyframes foenSkyStreak{0%{opacity:0;transform:translate(-50%,-50%) translateX(-26vw);letter-spacing:.7em}' +
    '22%{opacity:1}100%{opacity:.92;transform:translate(-50%,-50%) translateX(0);letter-spacing:.2em}}'
  document.head.appendChild(css)
  const name = document.createElement('div')
  name.style.cssText = 'position:fixed;left:50%;top:43%;transform:translate(-50%,-50%);pointer-events:none;z-index:4;' +
    'font:600 15px/1.3 ui-monospace,"SF Mono","Cascadia Mono",Menlo,Consolas,"DejaVu Sans Mono",monospace;letter-spacing:.2em;' +
    'color:#e6efff;text-shadow:0 0 9px rgba(120,180,255,.65),0 0 2px rgba(0,0,0,.9);opacity:0;transition:opacity .3s;' +
    'white-space:nowrap;max-width:calc(100vw - 32px)'
  const middle = document.createElement('div')
  middle.style.cssText = 'position:fixed;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;' +
    'background:rgba(230,239,255,.85);box-shadow:0 0 6px rgba(120,180,255,.8);pointer-events:none;z-index:4;opacity:0;transition:opacity .4s'
  document.body.append(name, middle)

  fetch(new URL('sky/stars.bin', import.meta.url)).then((r) => r.ok ? r.arrayBuffer() : null)
    .then((b) => { if (b) { stars = starsOf(new Uint8Array(b)); draw() } }).catch(() => {})
  fetch(new URL('sky/constellations.json', import.meta.url)).then((r) => r.ok ? r.json() : null).then((c) => {
    if (!c?.con || !c.stars) return
    figures = c
    for (const f of c.con) {
      const pos = []
      for (let i = 0; i + 1 < f.seg.length; i += 2) {
        const a = f.seg[i] * Math.PI / 180, d = f.seg[i + 1] * Math.PI / 180, R = radius - 3
        pos.push(R * Math.cos(d) * Math.cos(a), R * Math.cos(d) * Math.sin(a), R * Math.sin(d))
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#6f9bd6', transparent: true, opacity: 0.55, depthWrite: false,
        fog: false, toneMapped: false }))
      l.visible = false
      lines.push(l); figureGroup.add(l)
    }
    draw()
  }).catch(() => {})

  function draw () {
    if (!sky || !Number.isFinite(sky.lat) || !Number.isFinite(sky.lst)) return
    const m = skyTurn(sky.lat, sky.lst), key = `${sky.lat} ${sky.lst} ${stars ? stars.length : 0} ${figures ? 1 : 0}`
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
    // what can be gazed at above the horizon: the Moon, the planets, the constellations' stars
    targets.length = 0
    if (sky.moon && moon.visible) targets.push({ dir: farmward(m, sky.moon.ra, sky.moon.dec), label: `◐  MOON   ·   ${Math.round((sky.moon.phase ?? 0) * 100)}% lit`, figure: -1 })
    for (const o of planets.children.splice(0)) o.material.dispose()
    for (const p of Array.isArray(sky.planets) ? sky.planets : []) {
      const d = farmward(m, p.ra, p.dec)
      if (d[1] <= 0 || !Number.isFinite(p.mag)) continue
      // as large as the farm draws a star as bright, and never smaller than grafverse draws it
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: planetGlow, color: PLANET_COLOURS[p.name] ?? '#ffffff', transparent: true,
        depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, opacity: Math.max(0.35, Math.min(1, 1.15 - 0.11 * p.mag)) }))
      s.position.set(d[0] * (radius - 2), d[1] * (radius - 2), d[2] * (radius - 2))
      s.scale.setScalar(Math.max(Math.max(7, Math.min(34, 34 * 10 ** (-0.16 * p.mag))) * radius / 3500, 3.1 * (1.5 - 0.35 * p.mag)))
      s.renderOrder = 2
      planets.add(s)
      targets.push({ dir: d, label: `●  ${String(p.name).toUpperCase()}   ·   planet`, figure: -1 })
    }
    if (figures) {
      for (const [ra, dec, ci, star] of figures.stars) {
        const d = farmward(m, ra, dec), f = figures.con[ci]?.name
        if (d[1] > 0 && f) targets.push({ dir: d, label: `✦  ${star ? `${String(star).toUpperCase()}   ·   ${f}` : f}`, figure: ci })
      }
      figureGroup.matrix.set(...m[0], 0, ...m[1], 0, ...m[2], 0, 0, 0, 0, 1)
      figureGroup.matrixWorldNeedsUpdate = true
    }
  }

  // the gaze: the nearest of them to the middle of the view, held for three seconds; once held with the player still,
  // the next are named at once until the player walks
  const ahead = new THREE.Vector3(), was = new THREE.Vector3()
  let gazed = '', since = 0, atOnce = false, named = ''
  function update (camera, quiet) {
    camera.getWorldDirection(ahead)
    const walking = was.distanceToSquared(camera.position) > 1e-6
    was.copy(camera.position)
    if (walking) atOnce = false
    const up = !quiet && ahead.y > 0.1
    middle.style.opacity = up ? '0.6' : '0'
    let best = null, nearest = GAZE
    if (up) for (const t of targets) {
      const d = t.dir[0] * ahead.x + t.dir[1] * ahead.y + t.dir[2] * ahead.z
      if (d > nearest) { nearest = d; best = t }
    }
    let label = best ? best.label : null, figure = best ? best.figure : -1
    if (label) {
      const now = performance.now()
      if (label !== gazed) { gazed = label; since = now }
      const held = now - since >= HOLD_MS
      if (held && !walking) atOnce = true
      if (!atOnce && !held) { label = null; figure = -1 }
    } else gazed = ''
    reveal(figure)
    if (label) {
      if (label !== named) {
        named = label; name.textContent = label
        name.style.animation = 'none'; void name.offsetWidth; name.style.animation = 'foenSkyStreak 3s ease-out'
      }
      name.style.opacity = '1'
    } else if (named) { named = ''; name.style.opacity = '0' }
  }

  return {
    group,
    update,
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
