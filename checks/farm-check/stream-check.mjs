// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// farm.php's request by PHP's own streams (farm_stream), under php -n, against a stand-in service on this machine:
// - it gives the status, body and headers as the service gave them, a 404's and a 500's included;
// - it sends a POST's body and headers;
// - it follows no redirect, as jetmora's curl request follows none;
// - it reads an answer sent in chunks;
// - through jetmora's queue (BsvHttp), a busy answer (429) is asked again, as the queue does with curl;
// - a service that cannot be reached is an error the queue knows (HttpError), not an answer.
//   node stream-check.mjs
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const FARM = resolve(HERE, '../../site/game/farm.php')
let pass = 0, fail = 0
const ok = (c, what) => { c ? pass++ : (fail++, console.log(`  ✗ ${what}`)) }

let busy = 0
const service = createServer((req, res) => {
  let body = ''
  req.on('data', (c) => { body += c })
  req.on('end', () => {
    const json = (status, o, h = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', ...h }); res.end(JSON.stringify(o)) }
    if (req.url === '/ok') return json(200, { a: 1 }, { 'X-Test': 'yes' })
    if (req.url === '/missing') return json(404, { error: 'not found' })
    if (req.url === '/broken') return json(500, { error: 'broken' })
    if (req.url === '/echo') return json(200, { method: req.method, type: req.headers['content-type'] ?? null, accept: req.headers.accept ?? null, body })
    if (req.url === '/moved') { res.writeHead(302, { Location: '/ok' }); return res.end() }
    if (req.url === '/chunked') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.write('ab'.repeat(5000)); return setTimeout(() => res.end('end'), 20) }
    if (req.url === '/busy') return busy++ === 0 ? json(429, { error: 'slow down' }, { 'Retry-After': '0' }) : json(200, { after: busy })
    json(400, { error: 'no such path' })
  })
})
await new Promise((r) => service.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${service.address().port}`
const closed = await new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)) }) })
const locks = mkdtempSync(join(tmpdir(), 'farm-stream-'))

// php -n, farm.php loaded, each request's outcome as JSON
const php = (code) => new Promise((done) => {
  const p = spawn('php', ['-n', '-r', `define('FARM_TEST', true); require ${JSON.stringify(FARM)};
    $try = function (callable $f) { try { return ['ok' => $f()]; } catch (Throwable $e) { return ['error' => get_class($e), 'message' => $e->getMessage()]; } };
    ${code}`], { stdio: ['ignore', 'pipe', 'pipe'] })
  let out = '', err = ''
  p.stdout.on('data', (d) => { out += d })
  p.stderr.on('data', (d) => { err += d })
  p.on('close', () => { try { done(JSON.parse(out)) } catch { done({ failed: out + err }) } })
})
try {
  const r = await php(`echo json_encode([
    'ok' => $try(fn() => farm_stream('GET', '${base}/ok', null, ['Accept' => 'application/json'])),
    'missing' => $try(fn() => farm_stream('GET', '${base}/missing', null, [])),
    'broken' => $try(fn() => farm_stream('GET', '${base}/broken', null, [])),
    'echo' => $try(fn() => farm_stream('POST', '${base}/echo', '{"scripts":["ab"]}', ['Content-Type' => 'application/json'])),
    'moved' => $try(fn() => farm_stream('GET', '${base}/moved', null, [])),
    'chunked' => $try(fn() => farm_stream('GET', '${base}/chunked', null, [])),
    'busy' => $try(fn() => (new BsvHttp('farm_stream', 3, 0, ${JSON.stringify(locks)}))->request('GET', '${base}/busy', null, [])),
    'unreached' => $try(fn() => farm_stream('GET', 'http://127.0.0.1:${closed}/ok', null, [])),
  ]);`)
  ok(r.failed == null, `php did not answer: ${r.failed?.slice(0, 300)}`)
  ok(r.ok?.ok?.status === 200 && r.ok.ok.body === '{"a":1}' && r.ok.ok.headers['x-test'] === 'yes' && r.ok.ok.headers['content-type'] === 'application/json',
    `a 200: ${JSON.stringify(r.ok).slice(0, 200)}`)
  ok(r.missing?.ok?.status === 404 && r.missing.ok.body === '{"error":"not found"}', `a 404: ${JSON.stringify(r.missing).slice(0, 200)}`)
  ok(r.broken?.ok?.status === 500 && r.broken.ok.body === '{"error":"broken"}', `a 500: ${JSON.stringify(r.broken).slice(0, 200)}`)
  const echoed = r.echo?.ok && JSON.parse(r.echo.ok.body)
  ok(echoed?.method === 'POST' && echoed.type === 'application/json' && echoed.body === '{"scripts":["ab"]}', `a POST arrives as ${r.echo?.ok?.body ?? JSON.stringify(r.echo)}`)
  ok(r.moved?.ok?.status === 302 && r.moved.ok.headers.location === '/ok' && r.moved.ok.body === '', `a redirect was followed: ${JSON.stringify(r.moved).slice(0, 200)}`)
  ok(r.chunked?.ok?.status === 200 && r.chunked.ok.body === 'ab'.repeat(5000) + 'end', `an answer in chunks reads ${r.chunked?.ok?.body?.length ?? JSON.stringify(r.chunked)} characters`)
  ok(r.busy?.ok?.status === 200 && JSON.parse(r.busy.ok.body).after === 2, `a busy answer, through the queue: ${JSON.stringify(r.busy).slice(0, 200)}`)
  ok(r.unreached?.error === 'HttpError', `a service not reached gives ${JSON.stringify(r.unreached).slice(0, 200)}`)
} finally {
  service.close()
  rmSync(locks, { recursive: true, force: true })
}
console.log(`${fail ? '❌' : '✅'}  ${pass} passed, ${fail} failed  [the farm's requests by PHP's own streams]`)
process.exit(fail ? 1 : 0)
