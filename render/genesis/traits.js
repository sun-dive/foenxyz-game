// © 2026 sun-dive. MIT License (the text is in the drawing page's head).
// foenxyz: the 40 looks on sliders, drawn live by the same code the genesis carries (looks.js, scene.js, lowpoly.js):
// each from 63 steps down to 63 steps up, the genesis bird in the middle, in any mix; and the egg, before it hatches.
// A tool for settling the looks; not part of the page the genesis carries.
//   traits.html#t=<the 42 trait bytes, hex>&s=<stage>&p=1   a bird to start from (p: painted at 63 everywhere; s: 0 to
//   21 the bird, -1 an egg of its family, in its colours)
(function () {
'use strict'
const { TRAITS, looksOf, paintedLooksOf } = FOEN.genesis
const { create, placeBird, placeEgg, remove, look, orbit } = FOEN.scene
const $ = (id) => document.getElementById(id)

// the 40 looks, in the order the drawing takes them, with the design table's words for each end
const COLOUR = () => [['Colour depth', 'dark, the shadow phoenix', 'rich'], ['Hue', 'gold', 'orange-gold'],
  ['Pattern', 'two-tone bands', 'rainbow']]
const GROUPS = [
  ['Shape', [['Neck', 'short', 'long'], ['Chest', 'small', 'big'], ['Body', 'slender', 'plump'], ['Head', 'small', 'big'],
    ['Crest height', 'none', 'twice as tall'], ['Tail length', 'almost none', 'long'], ['Wings', "a kiwi's", "an eagle's"],
    ['Legs', 'almost on the ground', 'a stalk'], ['Beak length', 'short', 'twice as long'],
    ['Eye size', 'small', 'twice as large'], ['Feet', 'chicken feet', 'eagle talons, twice as large'],
    ['Beak shape', 'broad and flat', 'hooked'], ['Beak size', 'fine', 'heavy']]],
  ['Feathers', [['Crest feathers', '3', '11'], ['Tail feathers', '1', '63']]],
  ['Crown', COLOUR()], ['Head', COLOUR()], ['Neck', COLOUR()], ['Body', COLOUR()], ['Wing feathers', COLOUR()],
  ['Tail feathers', COLOUR()],
  ['Shine and eyes', [['Shine', 'pearly iridescent', 'metallic'], ['Eye brightness', 'coal black', 'diamond white'],
    ['Eye hue', 'gold', 'orange-gold']]],
  ['Beak and talons, legs and feet', [['Beak and talons: depth', 'dark', 'rich'], ['Beak and talons: hue', 'gold', 'orange-gold'],
    ['Legs and feet: depth', 'dark', 'rich'], ['Legs and feet: hue', 'gold', 'orange-gold']]],
]

// ---- the bird's state, from the address ----
const bytes = new Uint8Array(42).fill(63)
let stage = 21, painted = false
{
  const q = new URLSearchParams((() => { try { return decodeURIComponent(location.hash.slice(1)) } catch { return location.hash.slice(1) } })())
  const t = (q.get('t') ?? '').match(/../g) ?? []
  if (t.length === 42) t.forEach((h, i) => { const v = parseInt(h, 16); if (v >= 0 && v <= 126) bytes[i] = v })
  if (q.has('s')) stage = Math.max(-1, Math.min(21, Number(q.get('s')) | 0))
  painted = q.get('p') === '1'
}
const hexOf = () => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

// ---- the sliders ----
const inputs = [], readouts = []
{
  let i = 0
  for (const [group, traits] of GROUPS) {
    const fs = document.createElement('fieldset')
    fs.innerHTML = `<legend>${group}</legend>`
    for (const [name, down, up] of traits) {
      const k = i++, row = document.createElement('div')
      row.className = 'trait'
      row.innerHTML = `<div class="top" title="Click to put it back to 63"><span>${name}</span><span class="steps"></span></div>` +
        `<input type="range" min="0" max="126" step="1"><div class="ends"><span>${down}</span><span>${up}</span></div>`
      const input = row.querySelector('input'), readout = row.querySelector('.steps')
      input.value = bytes[k]
      input.addEventListener('input', () => { bytes[k] = Number(input.value); changed() })
      row.querySelector('.top').addEventListener('click', () => { bytes[k] = 63; input.value = 63; changed() })
      inputs[k] = input; readouts[k] = readout
      fs.appendChild(row)
    }
    $('sliders').appendChild(fs)
  }
}
function showValues () {
  const shape = paintedLooksOf(bytes).shape // the feather counts, as the drawing takes them
  bytes.forEach((b, k) => {
    if (k >= 40) return
    const s = b - 63, r = readouts[k]
    r.textContent = (s === 0 ? '0, the genesis' : (s > 0 ? '+' : '−') + Math.abs(s) + ' steps') +
      (k === 13 || k === 14 ? ((n) => ` · ${n} feather${n === 1 ? '' : 's'}`)(k === 13 ? shape.crestN : shape.tailN) : '')
    r.classList.toggle('zero', s === 0)
    inputs[k].value = b
  })
  $('stage').value = stage
  $('stageText').textContent = stage === -1 ? 'an egg of its family' : stage === 21 ? '21, grown' :
    stage === 0 ? '0, just hatched' : `${stage} of 21`
  $('painted').checked = painted
  $('hex').value = hexOf()
}

// ---- the 3D view ----
const holder = $('view')
const { renderer, scene, env, camera } = create(holder)
let placed = null, view = null, pending = false, dirty = false
function rebuild () {
  if (placed) remove(scene, placed.bird ?? placed.egg)
  const was = placed, all63 = bytes.subarray(0, 40).every((b) => b === 63)
  const traits = { ...TRAITS, ...(painted && all63 ? paintedLooksOf(bytes) : looksOf(bytes)) }
  placed = stage < 0 ? placeEgg(scene, traits) : placeBird(scene, env, traits, stage)
  if (view == null) view = { ...placed.home }
  else if (Boolean(was.egg) !== Boolean(placed.egg)) Object.assign(view, placed.home) // an egg and a bird are framed apart
  else view.dist *= placed.home.dist / was.home.dist // a younger bird is framed closer, as the eye was
}
// one frame, the token rebuilt first if anything changed
function draw () {
  pending = false
  if (dirty) { dirty = false; rebuild() }
  look(camera, view, placed.home, placed.target, holder.clientWidth, holder.clientHeight)
  renderer.render(scene, camera)
  window.__done = true
}
const redraw = () => { if (!pending) { pending = true; requestAnimationFrame(draw) } }
function changed () {
  showValues()
  try { history.replaceState(null, '', `#t=${hexOf()}&s=${stage}${painted ? '&p=1' : ''}`) } catch { }
  dirty = true
  redraw()
}
function fit () { renderer.setSize(holder.clientWidth, holder.clientHeight); redraw() }
rebuild()
orbit(renderer.domElement, view, () => placed.home, redraw)
new ResizeObserver(fit).observe(holder)

// ---- the buttons ----
$('genesis').addEventListener('click', () => { bytes.fill(63); changed() })
// one roll a generation: each trait steps by half a dice byte, 0 to 4 down, 5 to 10 none, 11 to 15 up, as the covenant does
$('roll').addEventListener('click', () => {
  const gens = Math.max(1, Math.min(999, Number($('gens').value) | 0))
  bytes.fill(63)
  const halves = new Uint8Array(42)
  for (let g = 0; g < gens; g++) {
    crypto.getRandomValues(halves)
    bytes.forEach((b, k) => { const h = halves[k] & 15; bytes[k] = Math.max(0, Math.min(126, b + (h < 5 ? -1 : h < 11 ? 0 : 1))) })
  }
  changed()
})
$('stage').addEventListener('input', () => { stage = Number($('stage').value); changed() })
$('painted').addEventListener('change', () => { painted = $('painted').checked; changed() })

showValues()
fit()
})()
