// Shape helpers shared by the phoenix styles, her and her pram: a seeded random, a jitter that moves equal points
// equally (so faces stay joined), a swept tube with a radius profile (and the same with its faces turned outward), a
// feather blade, a limb between two points, and a soft glow sprite.
(function () {
'use strict'

function rng (seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ t >>> 15, t | 1)
    t ^= t + Math.imul(t ^ t >>> 7, t | 61)
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

// a value in [-1, 1] from a position: a vertex shared by several faces moves the same way in each
function hash3 (x, y, z, s) {
  const q = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.3) * 43758.5453
  return (q - Math.floor(q)) * 2 - 1
}

function jitter (geo, amount, seed = 0) {
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const kx = Math.round(x * 1e4), ky = Math.round(y * 1e4), kz = Math.round(z * 1e4)
    p.setXYZ(i, x + amount * hash3(kx, ky, kz, seed), y + amount * hash3(ky, kz, kx, seed + 1),
      z + amount * hash3(kz, kx, ky, seed + 2))
  }
  p.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

// A tube along a smooth curve through pts. radius(t) gives the size at t in [0, 1]; sx and sz stretch the section
// along the curve's side and its up. Frames are carried along the curve, so the section never flips.
// sx and sz may also be functions of t; below(t), if given, stretches only the half of the section on the side away
// from the curve's bend (for a body swept tail to head with up +z, its belly).
function sweep (THREE, pts, radius, { radial = 6, segs = 16, sx = 1, sz = 1, below, up = [0, 0, 1], caps = true } = {}) {
  const SX = typeof sx === 'function' ? sx : () => sx, SZ = typeof sz === 'function' ? sz : () => sz
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)))
  const pos = [], idx = []
  let b = new THREE.Vector3(...up)
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, c = curve.getPointAt(t), tan = curve.getTangentAt(t)
    b.sub(tan.clone().multiplyScalar(b.dot(tan)))
    if (b.lengthSq() < 1e-6) b.set(1, 0, 0).sub(tan.clone().multiplyScalar(tan.x))
    b.normalize()
    const n = new THREE.Vector3().crossVectors(b, tan).normalize()
    const r = radius(t), kx = SX(t), kz = SZ(t), kb = below ? below(t) : 1
    for (let j = 0; j < radial; j++) {
      const a = j / radial * Math.PI * 2, ca = Math.cos(a)
      const u = ca * r * kx * (ca < 0 ? kb : 1), v = Math.sin(a) * r * kz
      pos.push(c.x + n.x * u + b.x * v, c.y + n.y * u + b.y * v, c.z + n.z * u + b.z * v)
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j, b2 = i * radial + (j + 1) % radial
      idx.push(a, a + radial, b2, b2, a + radial, b2 + radial)
    }
  }
  if (caps) {
    for (const [ring, t] of [[0, 0], [segs, 1]]) {
      const c = curve.getPointAt(t), k = pos.length / 3
      pos.push(c.x, c.y, c.z)
      for (let j = 0; j < radial; j++) idx.push(k, ring * radial + j, ring * radial + (j + 1) % radial)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  geo.userData.curve = curve
  return geo
}

// sweep's tube with its faces turned outward: sweep winds its walls and its first end facing in (the birds' tubes are
// drawn from both sides), so these are turned; its last end already faces out
function tube (THREE, pts, radius, o = {}) {
  const geo = sweep(THREE, pts, radius, o), idx = geo.index.array, radial = o.radial ?? 6
  const turn = (o.segs ?? 16) * radial * 6 + (o.caps === false ? 0 : radial * 3)
  for (let f = 0; f < turn; f += 3) { const t = idx[f + 1]; idx[f + 1] = idx[f + 2]; idx[f + 2] = t }
  geo.computeVertexNormals()
  return geo
}

// a flat, pointed feather of length L and width W, its base at the origin, pointing along +y
function blade (THREE, L, W, depth = 0.015) {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.lineTo(W * 0.5, L * 0.28)
  s.lineTo(W * 0.38, L * 0.78)
  s.lineTo(0, L)
  s.lineTo(-W * 0.38, L * 0.78)
  s.lineTo(-W * 0.5, L * 0.28)
  s.lineTo(0, 0)
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false })
}

// a tapered cylinder from a to b
function limb (THREE, a, b, r0, r1, material, radial = 5) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A)
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), radial), material)
  m.position.copy(A).add(B).multiplyScalar(0.5)
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
  return m
}

let glowTex
function glow (THREE, color, size, opacity = 1) {
  if (!glowTex) {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    gr.addColorStop(0, 'rgba(255,255,255,1)')
    gr.addColorStop(0.22, 'rgba(255,255,255,0.5)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 128, 128)
    glowTex = new THREE.CanvasTexture(c)
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
  s.scale.set(size, size, 1)
  return s
}

window.FOEN = window.FOEN || {}
window.FOEN.shapes = { rng, jitter, sweep, tube, blade, limb, glow }
})()
