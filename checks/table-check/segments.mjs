// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
import { readFileSync } from 'node:fs'
const b = readFileSync(process.argv[2]), a = new Float32Array(b.buffer, b.byteOffset, b.length / 4), R = 48000, W = 480
const db = []; for (let i = 0; i + W <= a.length; i += W) { let s = 0; for (let j = i; j < i + W; j++) s += a[j] * a[j]; db.push(10 * Math.log10(s / W + 1e-20)) }
const loud = db.map((d) => d > -80); const segs = []
for (let i = 0; i < loud.length; i++) if (loud[i] && (i === 0 || !loud[i - 1])) { let j = i; while (j < loud.length && loud[j]) j++; segs.push([i * W / R, j * W / R]); i = j }
for (const [s, e] of segs) console.log(`${s.toFixed(2)}–${e.toFixed(2)} s  (${(e - s).toFixed(2)} s)`)
console.log('total audio', (a.length / R).toFixed(2), 's; silent gaps total', (a.length / R - segs.reduce((t, [s, e]) => t + e - s, 0)).toFixed(2), 's')
