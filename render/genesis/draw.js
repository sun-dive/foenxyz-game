// © 2026 sun-dive. MIT License (the text is in this page's head).
// foenxyz: one egg or phoenix, drawn from its own locking script, as the genesis egg's transaction carries this page:
// its 3D model, still, to turn and look at from any side.
//   #script=<the token's locking script, hex>   the token
//   &parent         an egg's parent, the grown phoenix whose traits the egg carries
//   &turn= &tilt= &dist=   where the eye starts
// A token's 42 trait bytes run from 0 to 126; each byte's distance from 63 is that trait's steps from the genesis bird.
// The last two are not looks (strength and personality) and are not drawn. An egg wears its family's colours: those of
// the bird whose traits it carries.
(function () {
'use strict'
const { EGG, TRAITS, fieldsOf, numberOf, looksOf } = FOEN.genesis
const { create, placeBird, placeEgg, look, orbit } = FOEN.scene
const hash = new URLSearchParams((() => { try { return decodeURIComponent(location.hash.slice(1)) } catch { return location.hash.slice(1) } })())
const fromHex = (h) => Uint8Array.from((h.match(/../g) ?? []).map((b) => parseInt(b, 16)))

// ---- what to draw ----
const token = fieldsOf(fromHex(hash.get('script') ?? ''))
const isEgg = token != null && numberOf(token.phase) === EGG && !hash.has('parent')
const traitBytes = token?.traits ?? new Uint8Array(42).fill(63)
const stage = token == null || hash.has('parent') ? 21 : Math.max(0, Math.min(21, numberOf(token.stage)))
const traits = { ...TRAITS, ...looksOf(traitBytes) }

// ---- the night, and the token in it ----
const { renderer, scene, env, camera } = create(document.body)
renderer.setSize(innerWidth, innerHeight)
const placed = isEgg ? placeEgg(scene, traits) : placeBird(scene, env, traits, stage)
const { target, home } = placed

// ---- the view, drawn again whenever the eye moves ----
const view = { ...home }
for (const k of ['turn', 'tilt', 'dist']) if (hash.has(k) && isFinite(Number(hash.get(k)))) view[k] = Number(hash.get(k))
Object.assign(home, view)
let pending = false
function frame () {
  pending = false
  look(camera, view, home, target, innerWidth, innerHeight)
  renderer.render(scene, camera)
  window.__done = true
}
const redraw = () => { if (!pending) { pending = true; requestAnimationFrame(frame) } }
redraw()
orbit(renderer.domElement, view, () => home, redraw)
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); redraw() })

window.FOEN.drawn = { isEgg, stage, seed: traits.seed, plain: !traits.paint }
})()
