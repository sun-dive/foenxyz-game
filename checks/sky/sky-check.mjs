// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm's sky (site/farm-server/farm/sky.php, site/game/sky.js), offline:
// - sky.php is Schlyter's method as his tutorial works it: the Sun, the sidereal time, the Moon and the planets on its
//   test date;
// - the Moon where JPL Horizons puts it, at the farm's midnight once a week through 2026 and 2027, and as much of it lit
//   (horizons-moon.txt, as Horizons answered); the planets where it puts them once a month, and about as bright
//   (horizons-planets.txt);
// - the sidereal time the IAU's: every farm midnight from 2026 to 2030, each the nearest to its moment;
// - sky.js turns the sky as it stands: a turn, every star due south at its highest, the pole at the latitude, the west
//   point at six hours;
// - the stars are grafverse's, star for star, and the Milky Way its picture, byte for byte, lying where the stars are:
//   the Magellanic Clouds and the galaxy's centre bright where sky.js puts them; the constellations are grafverse's;
// - the site's answer carries the sky.
//   node sky-check.mjs
import { readFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SITE = resolve(HERE, '../../site')
const GRAFVERSE = resolve(HERE, '../../../GitHub/grafverse')
const { skyTurn, farmward, starsOf, onMilkyWay, milkyWayTurn } = await import(pathToFileURL(join(SITE, 'game/sky.js')).href)
let pass = 0, fail = 0
const ok = (c, what) => { c ? pass++ : (fail++, console.log(`  ✗ ${what}`)) }
const r = Math.PI / 180

/** Runs PHP with farm.php loaded, given `input`; returns what the code echoes, as JSON. */
function php (code, input) {
  const p = spawnSync('php', ['-n', '-r', `define('FARM_TEST', true); require ${JSON.stringify(join(SITE, 'game/farm.php'))}; $in = json_decode(stream_get_contents(STDIN), true); ${code}`],
    { input: JSON.stringify(input ?? null), encoding: 'utf8', maxBuffer: 64 << 20 })
  if (p.status !== 0) throw new Error(p.stderr || p.stdout)
  return JSON.parse(p.stdout)
}

// Schlyter's test date, 19 April 1990 at 0h UT, as his tutorial works it
const t = php(`$d = sky_day('1990-04-19 00:00:00'); $s = sky_sun($d); $m = sky_moon($d, $s); $o = 23.4393 - 3.563E-7 * $d;
  echo json_encode(['d' => $d, 's' => $s, 'm' => $m, 'sun' => sky_equatorial($s['lon'], 0, $o), 'moon' => sky_equatorial($m['lon'], $m['lat'], $o)]);`)
const near = (a, b, e) => Math.abs(a - b) <= e
ok(t.d === -3543 && near(t.s.L, 26.8388, 1e-4) && near(t.s.M, 104.0653, 1e-4) && near(t.sun[0] / 15, 1.77720, 1e-4) && near(t.sun[1], 11.0084, 2e-4),
  `the Sun on the test date: d ${t.d}, L ${t.s.L}, M ${t.s.M}, RA ${t.sun[0] / 15} h, Decl ${t.sun[1]}`)
ok(near(((t.s.L + 180) % 360) / 15, 13.78925, 2e-5), `the sidereal time at Greenwich at 0h on the test date: ${((t.s.L + 180) % 360) / 15} h`)
ok(near(t.m.lon, 306.9484, 1e-4) && near(t.m.lat, -0.5856, 1e-4) && near(t.m.r, 60.6779, 1e-4) && near(t.moon[0], 309.5011, 1e-4) && near(t.moon[1], -19.1032, 1e-4),
  `the Moon on the test date: long ${t.m.lon}, lat ${t.m.lat}, dist ${t.m.r}, RA ${t.moon[0]}, Decl ${t.moon[1]}`)

// ...and the planets on the test date: Mercury seen from the Earth, and Jupiter, Saturn and Uranus pulled on
const pl = php(`$d = sky_day('1990-04-19 00:00:00'); $p = sky_planets($d, sky_sun($d)); $o = 23.4393 - 3.563E-7 * $d;
  echo json_encode(['p' => $p, 'mercury' => sky_equatorial($p['Mercury']['lon'], $p['Mercury']['lat'], $o)]);`)
ok(near(pl.mercury[0], 43.2598, 1e-4) && near(pl.mercury[1], 19.6460, 1e-4) && near(pl.p.Mercury.R, 0.748296, 1e-6),
  `Mercury on the test date: RA ${pl.mercury[0]}, Decl ${pl.mercury[1]}, R ${pl.p.Mercury.R}`)
ok(near(pl.p.Jupiter.hlon, 105.2423, 1e-4) && near(pl.p.Saturn.hlon, 289.3824, 1e-4) && near(pl.p.Saturn.hlat, 0.1845, 1e-4) && near(pl.p.Uranus.hlon, 276.7672, 1e-4),
  `the perturbed planets on the test date: Jupiter ${pl.p.Jupiter.hlon}, Saturn ${pl.p.Saturn.hlon} ${pl.p.Saturn.hlat}, Uranus ${pl.p.Uranus.hlon}`)

// The Moon where Horizons puts it, at the farm's midnight once a week
const txt = readFileSync(join(HERE, 'horizons-moon.txt'), 'utf8')
const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 }
const want = txt.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n').map((l) => {
  const f = l.split(',').map((x) => x.trim()), [, y, mo, d, h, mi] = /(\d+)-(\w+)-(\d+) (\d+):(\d+)/.exec(f[0])
  return { t: Date.UTC(+y, MON[mo], +d, +h, +mi) / 1000, ra: +f[3], dec: +f[4], lit: +f[5] / 100 }
})
const got = php('echo json_encode(array_map(fn($t) => farm_sky($t), $in));', want.map((w) => w.t))
let dRa = 0, dDec = 0, dLit = 0, at = 0
got.forEach((g, i) => {
  const w = want[i]
  dRa = Math.max(dRa, Math.abs((((g.moon.ra - w.ra + 540) % 360) - 180) * Math.cos(w.dec * r)))
  dDec = Math.max(dDec, Math.abs(g.moon.dec - w.dec)); dLit = Math.max(dLit, Math.abs(g.moon.phase - w.lit)); at = Math.max(at, Math.abs(g.at - w.t))
})
ok(want.length > 100 && at === 0 && dRa * 60 < 9 && dDec * 60 < 6 && dLit < 0.005,
  `the Moon on ${want.length} farm midnights: as far as ${(dRa * 60).toFixed(1)}' and ${(dDec * 60).toFixed(1)}' from Horizons, its lit part ${(dLit * 100).toFixed(2)} points`)

// The planets where Horizons puts them, once a month, and about as bright: Schlyter's brightness for Mercury and Venus
// is older than JPL's, and they never stand over the farm at midnight
const ptxt = readFileSync(join(HERE, 'horizons-planets.txt'), 'utf8'), pwant = {}
for (const block of ptxt.split('Target body name: ').slice(1)) {
  pwant[block.split(' ')[0]] = block.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n').map((l) => {
    const f = l.split(',').map((x) => x.trim()), [, y, mo, d, h, mi] = /(\d+)-(\w+)-(\d+) (\d+):(\d+)/.exec(f[0])
    return { t: Date.UTC(+y, MON[mo], +d, +h, +mi) / 1000, ra: +f[3], dec: +f[4], mag: +f[5] }
  })
}
const pgot = php('echo json_encode(array_map(fn($t) => farm_sky($t)["planets"], $in));', pwant.Mercury.map((w) => w.t))
const BRIGHT = { Mercury: 0.8, Venus: 0.6, Mars: 0.3, Jupiter: 0.3, Saturn: 0.3, Uranus: 0.3, Neptune: 0.3 }
const pfar = Object.keys(BRIGHT).map((name) => {
  let pos = 0, mag = 0
  ;(pwant[name] ?? []).forEach((w, i) => {
    const g = pgot[i].find((x) => x.name === name)
    pos = Math.max(pos, Math.hypot((((g.ra - w.ra + 540) % 360) - 180) * Math.cos(w.dec * r), g.dec - w.dec) * 60)
    mag = Math.max(mag, Math.abs(g.mag - w.mag))
  })
  return [name, (pwant[name] ?? []).length, pos, mag]
})
ok(pfar.every(([name, n, pos, mag]) => n > 20 && pos < 2 && mag < BRIGHT[name]),
  `the planets against Horizons: ${pfar.map(([name, n, pos, mag]) => `${name} ${pos.toFixed(1)}' ${mag.toFixed(2)} mag (${n})`).join(', ')}`)

// The sidereal time: the IAU's, at every farm midnight from 2026 to 2030, each the nearest to its moment
const times = []
for (let s = Date.UTC(2026, 0, 1) / 1000; s < Date.UTC(2031, 0, 1) / 1000; s += 86400 + 2237) times.push(s)
const skies = php('echo json_encode(array_map(fn($t) => farm_sky($t), $in));', times)
let dLst = 0, off = 0, far = 0
skies.forEach((k, i) => {
  const jd = k.at / 86400 + 2440587.5, T = (jd - 2451545) / 36525
  const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T - T * T * T / 38710000
  const lst = (((gmst + 121) % 360) + 360) % 360
  dLst = Math.max(dLst, Math.abs((((k.lst - lst + 540) % 360) - 180)))
  off = Math.max(off, (k.at + 8 * 3600) % 86400); far = Math.max(far, Math.abs(k.at - times[i]))
})
ok(dLst < 0.01 && off === 0 && far <= 43200, `the sidereal time on ${skies.length} days: ${dLst.toFixed(4)}° from the IAU's; each a midnight on the farm's clock ${off === 0}, the nearest ${far <= 43200}`)

// sky.js's turn: a turn, the sky as it stands
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
let turnFaults = 0, checked = 0
for (let lat = -60; lat <= 60; lat += 7.5) for (let lst = 0; lst < 360; lst += 23) {
  const m = skyTurn(lat, lst), det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  if (Math.abs(det - 1) > 1e-9 || m.some((a, i) => m.some((b, j) => Math.abs(dot(a, b) - (i === j ? 1 : 0)) > 1e-9))) turnFaults++
  for (let dec = -80; dec <= 80; dec += 20) {
    checked++
    // on the meridian: at its highest, due south or due north, or overhead
    const s = farmward(m, lst, dec), alt = Math.asin(s[1]) / r
    if (Math.abs(alt - (90 - Math.abs(lat - dec))) > 1e-6 || Math.abs(s[0]) > 1e-9 || (dec < lat ? s[2] < 0 : dec > lat ? s[2] > 0 : Math.abs(s[2]) > 1e-9)) turnFaults++
  }
  const pole = farmward(m, 0, 90), west = farmward(m, lst - 90, 0)
  if (Math.abs(Math.asin(pole[1]) / r - lat) > 1e-6 || pole[2] > 1e-9 || Math.abs(west[0] + 1) > 1e-9) turnFaults++
}
ok(turnFaults === 0, `sky.js's turn: ${turnFaults} faults in ${checked} stars on the meridian, the poles and the west points`)

// The stars and the Milky Way: grafverse's
const gv = readFileSync(join(GRAFVERSE, 'stars.js'), 'utf8')
const gvStars = Buffer.from(/pack:"([^"]+)"/.exec(gv)[1], 'base64'), bin = readFileSync(join(SITE, 'game/sky/stars.bin'))
ok(bin.equals(gvStars) && starsOf(new Uint8Array(bin)).length === +/n:(\d+)/.exec(gv)[1], `sky/stars.bin is not grafverse's ${/n:(\d+)/.exec(gv)[1]} stars`)
const picture = join(SITE, 'game/sky/milkyway.webp')
ok(readFileSync(picture).equals(readFileSync(join(GRAFVERSE, 'milkyway.webp'))), "sky/milkyway.webp is not grafverse's")
const gvCon = readFileSync(join(GRAFVERSE, 'constellations.js'), 'utf8')
const theirs = new Function(`return ${gvCon.slice(gvCon.indexOf('window.GV_CONSTEL=') + 18).trim().replace(/;\s*$/, '')}`)()
const ours = JSON.parse(readFileSync(join(SITE, 'game/sky/constellations.json'), 'utf8'))
ok(JSON.stringify(ours) === JSON.stringify(theirs) && ours.con.length === 89 && ours.stars.every((x) => ours.con[x[2]]),
  `sky/constellations.json is not grafverse's figures and stars: ${ours.con?.length} figures, ${ours.stars?.length} stars`)
// ...lying where the stars are: the sphere's point for each place on the picture is where the turn puts that place
let mwFaults = 0
for (let lat = -50; lat <= 50; lat += 25) for (let lst = 0; lst < 360; lst += 45) {
  const m = skyTurn(lat, lst), w = milkyWayTurn(m)
  for (let ra = 5; ra < 360; ra += 31) for (let dec = -75; dec <= 75; dec += 15) {
    const [u, v] = onMilkyWay(ra, dec), p = [-Math.cos(2 * Math.PI * u) * Math.sin(Math.PI * v), Math.cos(Math.PI * v), Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * v)]
    const a = w.map((row) => dot(row, p)), b = farmward(m, ra, dec)
    if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 1e-9) mwFaults++
  }
}
ok(mwFaults === 0, `the Milky Way's sphere: ${mwFaults} places away from where the turn puts them`)
// ...and the picture's bright places are the sky's: the Magellanic Clouds and the galaxy's centre, against the picture's
// middling brightness and against the same places mirrored
const raw = spawnSync('magick', [picture, '-depth', '8', 'gray:-'], { maxBuffer: 16 << 20 })
if (raw.status === 0 && existsSync(picture)) {
  const W = 2560, H = 1280, px = raw.stdout, sorted = Uint8Array.from(px).sort(), median = sorted[sorted.length >> 1]
  const around = (u, v) => { let s = 0, n = 0; const x0 = Math.round(u * W), y0 = Math.round(v * H)
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) { s += px[Math.min(H - 1, Math.max(0, y0 + dy)) * W + ((x0 + dx + W) % W)]; n++ } return s / n }
  const PLACES = [['the Large Magellanic Cloud', 80.9, -69.8], ['the Small Magellanic Cloud', 13.2, -72.8], ["the galaxy's centre", 266.4, -29.0]]
  const seen = PLACES.map(([name, ra, dec]) => { const [u, v] = onMilkyWay(ra, dec); return [name, around(u, v), around(1 - u, v)] })
  ok(seen.every(([, b, m]) => b > 3 * median && b > 2 * m), `the picture where sky.js puts them (median ${median}): ${seen.map(([n, b, m]) => `${n} ${b.toFixed(0)}, mirrored ${m.toFixed(0)}`).join('; ')}`)
} else console.log('  (the Milky Way picture not read: magick is missing)')

// The site's answer carries the sky
const answer = php(`$_SERVER['REQUEST_METHOD'] = 'GET'; $d = sys_get_temp_dir() . '/sky-check-' . getmypid(); @mkdir($d);
  ob_start(); farm_main(['data' => $d, 'now' => 1798473600, 'http' => null]); $o = ob_get_clean(); @array_map('unlink', glob("$d/*")); @rmdir($d); echo $o;`)
ok(answer.sky?.at === 1798473600 && answer.sky.lat === 23.7 && Number.isFinite(answer.sky.lst) && Number.isFinite(answer.sky.moon?.phase) && Number.isFinite(answer.sky.sun?.ra) &&
  answer.sky.planets?.length === 7 && answer.sky.planets.every((x) => Number.isFinite(x.ra) && Number.isFinite(x.dec) && Number.isFinite(x.mag)),
  `the site's answer: ${JSON.stringify(answer.sky)}`)

console.log(`${fail ? '❌' : '✅'}  ${pass} passed, ${fail} failed  [the farm's sky]`)
process.exit(fail ? 1 : 0)
