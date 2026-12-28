// Builds the drawing page the genesis egg's transaction carries: page.html with each of its scripts inlined, one file
// that needs nothing else. Prints its size raw and gzipped, and the sha256 of the file.
//   node build.mjs      writes foenxyz-draw.html beside this file
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { gzipSync as gzip } from 'node:zlib'

const here = dirname(fileURLToPath(import.meta.url))
const page = readFileSync(join(here, 'page.html'), 'utf8')
const out = page.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => {
  const code = readFileSync(join(here, src), 'utf8')
  if (/<\/script/i.test(code)) throw new Error(`${src} holds "</script", which would end its inlined script early`)
  return `<script>\n${code.trimEnd()}\n</script>`
})
if (/<script src=/.test(out)) throw new Error('a script was left un-inlined')
writeFileSync(join(here, 'foenxyz-draw.html'), out)
const bytes = Buffer.from(out)
console.log(`foenxyz-draw.html: ${bytes.length} bytes, ${gzip(bytes, { level: 9 }).length} gzipped, sha256 ${createHash('sha256').update(bytes).digest('hex')}`)
