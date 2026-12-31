// © 2026 sun-dive. MIT License (the text is in the drawing page's head).
// foenxyz: the night a bird or egg is drawn in, and the eye around it. The sky with its stars, galaxy and moon, the far
// mountains, a faceted rock, the light; a bird placed on the rock at its stage, or an egg in its nest; and a camera that
// circles the token: drag to turn, wheel or pinch to zoom, double-click to go back.
(function () {
'use strict'
const { rng, jitter, glow } = FOEN.shapes, lowpoly = FOEN.lowpoly

// the rock: a flattened, faceted lump; ground() is its top, so the bird and the tail rest on it
const ROCK = { c: [0, -0.55, 0.3], s: [2.4, 0.9, 2.0] }
const ground = (x, z) => {
  const u = (x - ROCK.c[0]) / ROCK.s[0], w = (z - ROCK.c[2]) / ROCK.s[2]
  return ROCK.c[1] + ROCK.s[1] * Math.sqrt(Math.max(0, 1 - u * u - w * w)) + 0.04
}

function create (holder) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  holder.appendChild(renderer.domElement)

  const sky = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256)
    gr.addColorStop(0, '#03060d'); gr.addColorStop(0.6, '#0b1326'); gr.addColorStop(1, '#1d2946')
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
    return t
  })()

  // what shiny feathers reflect: a small sky made like the scene's, with the moon, the key light and the egg's glow
  const env = (() => {
    const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene()
    const geo = new THREE.SphereGeometry(10, 32, 16), p = geo.attributes.position, c = new THREE.Color(), col = []
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 10
      c.set(y > 0 ? '#1b2850' : '#0a0c14').lerp(new THREE.Color('#3a4a80'), Math.max(0, 1 - Math.abs(y) * 3))
      col.push(c.r, c.g, c.b)
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })))
    const lamp = (color, power, pos, r) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }))
      m.position.set(...pos); s.add(m)
    }
    lamp('#e8eeff', 6, [-4, 5, -6], 0.8)
    lamp('#c8d4ff', 3, [-3, 4, 6], 1.6)
    lamp('#ff9a40', 4, [3, -1, 2], 1.2)
    const t = pm.fromScene(s, 0.04).texture
    pm.dispose()
    return t
  })()

  const scene = new THREE.Scene()
  scene.background = sky
  scene.fog = new THREE.Fog('#1a2440', 20, 110)

  // stars, a faint band of the galaxy, a crescent moon
  const R = rng(99), pos = []
  for (let i = 0; i < 2200; i++) {
    const a = R() * Math.PI * 2, y = 0.05 + R() * 0.95, r = Math.sqrt(1 - y * y)
    pos.push(Math.cos(a) * r * 80, y * 80, Math.sin(a) * r * 80)
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: '#dfe6ff', size: 0.35, fog: false, transparent: true, opacity: 0.85 })))
  for (let i = 0; i < 14; i++) {
    const s = glow(THREE, '#ffffff', 0.9 + R() * 0.8, 0.9); s.position.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); scene.add(s)
  }
  const band = glow(THREE, '#3a4c86', 1, 0.3); band.scale.set(90, 14, 1); band.material.rotation = 0.5
  band.position.set(2, 10, -70); scene.add(band)
  const m = document.createElement('canvas'); m.width = m.height = 128
  const mg = m.getContext('2d')
  mg.fillStyle = '#f4f1e6'; mg.beginPath(); mg.arc(64, 64, 40, 0, Math.PI * 2); mg.fill()
  mg.globalCompositeOperation = 'destination-out'; mg.beginPath(); mg.arc(82, 52, 38, 0, Math.PI * 2); mg.fill()
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(m), fog: false }))
  moon.scale.set(3, 3, 1); moon.position.set(-9, 8, -40); scene.add(moon)
  const mh = glow(THREE, '#8ea6ff', 7, 0.25); mh.position.copy(moon.position); scene.add(mh)

  // far mountains, all the way round
  const M = rng(5), mat = new THREE.MeshStandardMaterial({ color: '#2b3656', roughness: 1, flatShading: true })
  for (let i = 0; i < 40; i++) {
    const h = 6 + M() * 5, a = (i + M() * 0.6) / 40 * Math.PI * 2, d = 58 + M() * 18
    const mt = new THREE.Mesh(jitter(new THREE.ConeGeometry(7 + M() * 6, h, 6, 2), 0.6, i), mat)
    mt.position.set(Math.sin(a) * d, h / 2 - 4, -Math.cos(a) * d)
    scene.add(mt)
  }

  const rock = new THREE.Mesh(jitter(new THREE.IcosahedronGeometry(1, 2), 0.06, 3),
    new THREE.MeshStandardMaterial({ color: '#3a3f4c', roughness: 1, flatShading: true }))
  rock.scale.set(...ROCK.s); rock.position.set(...ROCK.c); scene.add(rock)

  // light: the sky, a cool key from the front left, the moon behind as a rim
  scene.add(new THREE.HemisphereLight('#5a6a9a', '#141420', 0.8))
  const key = new THREE.DirectionalLight('#d6dcff', 1.6); key.position.set(-2, 4, 6); scene.add(key)
  const rim = new THREE.DirectionalLight('#9fb4ff', 1.4); rim.position.set(-4, 6, -6); scene.add(rim)

  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 200)
  return { renderer, scene, env, camera }
}

// a bird at its stage (0 to 21), scaled about its feet so a young one stands where a grown one does
function placeBird (scene, env, traits, stage) {
  const { shape, size } = lowpoly.grown(traits.shape, stage / 21)
  const bird = lowpoly.drawPhoenix(THREE, { ...traits, shape }, ground, env)
  const [fx, fz] = lowpoly.FEET, fy = ground(fx, fz)
  bird.scale.setScalar(size); bird.position.set(fx * (1 - size), fy * (1 - size), fz * (1 - size))
  scene.add(bird)
  const aim = new THREE.Vector3(-0.1, 1.15, 0.3), feet = new THREE.Vector3(fx, fy, fz)
  return { bird, size, target: feet.clone().lerp(aim, size), home: { turn: 0.171, tilt: 1.504, dist: 8.24 * Math.max(0.4, size) } }
}

// an egg in its nest on the rock, in its family's colours: those of the bird whose traits it carries
function placeEgg (scene, traits) {
  const at = [0, ground(0, 0.3) - 0.03, 0.3]
  const egg = lowpoly.drawEgg(THREE, traits, at, { family: true })
  scene.add(egg)
  return { egg, target: new THREE.Vector3(at[0], at[1] + 0.3, at[2]), home: { turn: 0.171, tilt: 1.32, dist: 2.6 } }
}

// a bird or egg taken out of the scene, its geometry and materials freed
function remove (scene, token) {
  scene.remove(token)
  token.traverse((o) => {
    o.geometry?.dispose()
    for (const mt of Array.isArray(o.material) ? o.material : [o.material]) mt?.dispose?.()
  })
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
// the eye on its circle round the target, kept between looking down and level, and within reach of home
function look (camera, view, home, target, width, height) {
  view.tilt = clamp(view.tilt, 0.35, 1.62)
  view.dist = clamp(view.dist, home.dist * 0.35, home.dist * 1.8)
  camera.position.setFromSphericalCoords(view.dist, view.tilt, view.turn).add(target)
  camera.lookAt(target)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
}

// drag to turn, wheel or pinch to zoom, double-click back home; moved() after each change
function orbit (el, view, home, moved) {
  const pointers = new Map()
  let pinch = 0
  el.style.touchAction = 'none'
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]) })
  el.addEventListener('pointermove', (e) => {
    const was = pointers.get(e.pointerId)
    if (!was) return
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    if (pointers.size === 1) {
      view.turn -= (e.clientX - was[0]) * 0.006
      view.tilt -= (e.clientY - was[1]) * 0.006
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1])
      if (pinch) view.dist *= pinch / d
      pinch = d
    }
    moved()
  })
  const up = (e) => { pointers.delete(e.pointerId); pinch = 0 }
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
  el.addEventListener('wheel', (e) => { e.preventDefault(); view.dist *= e.deltaY > 0 ? 1.1 : 1 / 1.1; moved() }, { passive: false })
  el.addEventListener('dblclick', () => { Object.assign(view, home()); moved() })
}

window.FOEN.scene = { ROCK, ground, create, placeBird, placeEgg, remove, look, orbit }
})()
