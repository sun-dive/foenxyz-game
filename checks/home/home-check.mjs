// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// foen.xyz's home page, the farm in 3D (site/game/index.html and home.js), offline:
// - the page fetches the site's one answer, the genesis's drawing code and every script it runs as it loads: exactly
//   the scripts home.js reaches, and the drawing code before it;
// - the drawing code is the genesis egg's own: draw-copy/ holds render/'s files byte for byte, and they are what the
//   minted drawing page (render/genesis/foenxyz-draw.html) carries;
// - home.js draws each egg and bird as the genesis's pages do (draw.js, scene.js), and labels it with the wallet's facts;
// - a tapped egg or bird offers its replays, by their names, and a bird the AR page (checks/ar holds that page);
// - no script the page runs keeps anything in the browser: the site remembers the farm.
//   node home-check.mjs
import { readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const GAME = resolve(HERE, '../../site/game')
const RENDER = resolve(HERE, '../../render')
const WALLET = resolve(HERE, '../../../GitHub/foenxyz-wallet')
let pass = 0, fail = 0
const ok = (c, what) => { c ? pass++ : (fail++, console.log(`  ✗ ${what}`)) }

// Fetched as the page loads: the site's answer, the drawing code in order, then exactly the scripts home.js reaches
const page = readFileSync(join(GAME, 'index.html'), 'utf8')
ok(/<link rel="preload" href="farm\.php" as="fetch" crossorigin>/.test(page), 'index.html does not fetch the site\'s answer as it loads')
const DRAW = ['three.js', 'shapes.js', 'lowpoly.js', 'looks.js']
const classic = [...page.matchAll(/<script defer src="([^"]+)"><\/script>/g)].map((m) => m[1])
ok(JSON.stringify(classic) === JSON.stringify(DRAW.map((f) => `draw-copy/${f}`)), `index.html runs ${classic.join(', ')}, not the drawing code in order`)
// Each script by the address the page fetches it at, a version (?v=) and all: one file under two addresses would run twice
const reached = new Map()
const entry = /<script type="module" src="([^"]+)"><\/script>/.exec(page)?.[1] ?? ''
ok(entry.replace(/\?.*$/, '') === 'home.js', `index.html runs ${entry || 'no module'}, not home.js`)
const stack = [[join(GAME, 'home.js'), entry]]
while (stack.length) {
  const [f, url] = stack.pop()
  if (reached.has(f)) { ok(reached.get(f) === url, `${relative(GAME, f)} is fetched as ${reached.get(f)} and as ${url}`); continue }
  reached.set(f, url)
  for (const m of readFileSync(f, 'utf8').matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]/g)) {
    const file = resolve(dirname(f), m[1].replace(/\?.*$/, ''))
    stack.push([file, relative(GAME, file) + (m[1].match(/\?.*$/)?.[0] ?? '')])
  }
}
const needed = [...reached.values()].sort()
const preloaded = [...page.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]).sort()
ok(JSON.stringify(preloaded) === JSON.stringify(needed),
  `index.html fetches ${preloaded.length} scripts as it loads, home.js reaches ${needed.length}: ${needed.filter((f) => !preloaded.includes(f)).concat(preloaded.filter((f) => !needed.includes(f))).join(', ')}`)
ok(page.indexOf(`<script type="module" src="${entry}"></script>`) > page.lastIndexOf('<script defer src='), 'index.html does not run home.js after the drawing code')

// The drawing code is the genesis egg's own
const SOURCE = { 'three.js': 'vendor/three.js', 'shapes.js': 'shapes.js', 'lowpoly.js': 'lowpoly.js', 'looks.js': 'genesis/looks.js' }
const minted = readFileSync(join(RENDER, 'genesis/foenxyz-draw.html'), 'utf8')
const carried = [...minted.matchAll(/<script>\n([\s\S]*?)\n<\/script>/g)].map((m) => m[1])
for (const f of DRAW) {
  const ours = readFileSync(join(GAME, 'draw-copy', f)), theirs = readFileSync(join(RENDER, SOURCE[f]))
  ok(ours.equals(theirs), `draw-copy/${f} is not render/${SOURCE[f]}: copy it again`)
  ok(carried.includes(theirs.toString('utf8').trimEnd()), `render/${SOURCE[f]} is not what the minted drawing page carries`)
}

// home.js draws each egg and bird as the genesis's pages do
const home = readFileSync(join(GAME, 'home.js'), 'utf8')
const draw = readFileSync(join(RENDER, 'genesis/draw.js'), 'utf8'), scene = readFileSync(join(RENDER, 'genesis/scene.js'), 'utf8')
for (const [what, theirs, ours] of [
  ['draw.js reads its hex', draw, 'const fromHex = (h) => Uint8Array.from((h.match(/../g) ?? []).map((b) => parseInt(b, 16)))'],
  ['draw.js knows an egg', draw, 'numberOf(token.phase) === EGG'],
  ['draw.js takes a bird\'s stage', draw, 'Math.max(0, Math.min(21, numberOf(token.stage)))'],
  ['draw.js takes its looks', draw, '{ ...TRAITS, ...looksOf('],
  ['scene.js grows a bird to its stage', scene, 'const { shape, size } = lowpoly.grown('],
  ['scene.js draws the bird', scene, 'lowpoly.drawPhoenix(THREE, { ...'],
  ['scene.js finds its feet', scene, 'const [fx, fz] = lowpoly.FEET, fy = ground(fx, fz)'],
  ['scene.js scales it about its feet', scene, 'bird.scale.setScalar(size); bird.position.set(fx * (1 - size), fy * (1 - size), fz * (1 - size))'],
  ['scene.js draws an egg in its family\'s colours', scene, '{ family: true })'],
]) ok(theirs.includes(ours) && home.includes(ours), `home.js and the genesis's ${what} differ at ${ours}`)
ok(home.includes('lowpoly.grown(it.traits.shape, it.stage / 21)') && scene.includes('lowpoly.grown(traits.shape, stage / 21)'), 'home.js grows a bird otherwise than scene.js')

// ...and labels it with the wallet's facts
const app = readFileSync(join(WALLET, 'src/app.js'), 'utf8')
const fnText = (src, head) => {
  const at = src.indexOf(head)
  if (at < 0) return null
  let depth = 0
  for (let i = src.indexOf('{', at); i < src.length; i++) {
    if (src[i] === '{') depth++
    if (src[i] === '}' && --depth === 0) return src.slice(at, i + 1)
  }
  return null
}
const line = (src, head) => src.split('\n').find((l) => l.startsWith(head))?.replace(/\s*\/\/.*$/, '')
for (const head of ['const sats = ', 'const FX_STAGES = '])
  ok(line(app, head) != null && line(app, head) === line(home, head), `home.js's ${head.slice(6, -3)} is not the wallet's: ${line(home, head)}`)
const theirs = fnText(app, 'function fxFacts(')
for (const piece of ['if (s.phase === FOENXYZ_PHASE.EGG) {', 'title: `Egg · generation ${s.generation}`,',
  '`replicate: ${sats(s.fee)} to the owner, ${sats(s.reward)} to the holder`', 'traits: "parent\'s traits",',
  "title: `Phoenix · generation ${s.generation} · ${s.stage === 0 ? 'just hatched' : `stage ${s.stage} of ${FX_STAGES}`}`,",
  "s.price > 0 ? `for sale at ${sats(s.price)}` : 'not for sale'", "traits: 'traits',"])
  ok(theirs?.includes(piece) && fnText(home, 'function facts(')?.includes(piece), `the wallet's fxFacts and home.js's facts differ at ${piece}`)
ok(/f\.lines, walkLine\(it\.r\.walk\)/.test(home), 'a label leaves off the wallet\'s line back to the first egg')

// Under a tapped one's details, once they are typed out: its replays, by their names, a bird's two and an egg's one; its DNA
// scan, where its own traits are known, and once it is scanned the 3D view's list of them; and a bird's way to the AR page
ok(home.includes(`it.kind === 'bird' ? [['burstHatch', 'Burst and hatch'], ['hatchNow', 'Hatch to now']] : [['burst', 'Burst']]`),
  "a bird's replays are not Burst and hatch and Hatch to now, or an egg's not Burst")
ok(home.includes('it.life = it.r.life ?? null') && /if \(n < it\.total\) return\n\s*const menu = menuOf\(it\)\n/.test(fnText(home, 'function typeOut (') ?? ''),
  'a label offers its menu other than once typed out, or replays another life than the site gives')
const menu = fnText(home, 'function menuOf (') ?? ''
ok(menu.includes('for (const [kind, label] of it.life ? kinds : [])'), 'a menu offers replays without the life they replay')
ok(menu.includes("if (it.scanned) link('🧬 All 42 traits', `pet/${script}") && menu.includes('else if (it.r.own) {'), 'a DNA scan is offered where the traits are not known, or again in place of their list')
ok(menu.includes('const script = `#script=${it.r.lockHex.slice(0, 2 * FOENXYZ_FIELDS_BYTES)}`') && menu.includes("if (it.kind === 'bird') link('📷 AR', `ar/${script}`)"), 'a bird does not lead to the AR page by the first part of its script, or an egg does')

// The browser keeps nothing: no script the page runs stores anything in it
for (const f of reached.keys()) ok(!/localStorage|sessionStorage|indexedDB|caches\./.test(readFileSync(f, 'utf8')), `${relative(GAME, f)} keeps something in the browser`)

console.log(`${fail ? '❌' : '✅'}  ${pass} passed, ${fail} failed  [foen.xyz's home page, the farm in 3D]`)
process.exit(fail ? 1 : 0)
