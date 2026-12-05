import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const BRIDGE = join(ROOT, 'ui', 'bridge.mjs')

let bridge
let base
let token
let work

function start(args) {
  const child = spawn(process.execPath, [BRIDGE, '--port', '0', ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
  })
  return new Promise((resolveStart, reject) => {
    let buffer = ''
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`bridge trop lent: ${buffer}`))
    }, 8000)
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      const match = buffer.match(/BRIDGE_URL=(http:\/\/[^\s]+)/)
      if (match) {
        clearTimeout(timer)
        resolveStart({ child, url: match[1] })
      }
    })
    child.stderr.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`bridge arrete: ${code}: ${buffer}`))
    })
  })
}

async function request(path, options = {}) {
  const headers = { ...(options.headers ?? {}) }
  if (options.token !== false) headers.authorization = `Bearer ${token}`
  return fetch(`${base}${path}`, { ...options, headers })
}

before(async () => {
  work = mkdtempSync(join(tmpdir(), 'claude-config-ui-bridge-'))
  const repo = join(work, 'repo')
  const tools = join(repo, 'tools')
  mkdirSync(tools, { recursive: true })
  writeFileSync(join(repo, 'VERSION'), '0.28.0\n')
  writeFileSync(
    join(tools, 'lifecycle.mjs'),
    "console.log(JSON.stringify({ argv: process.argv.slice(2), marker: 'fixture' }))\n",
  )
  const html = join(work, 'page.html')
  writeFileSync(
    html,
    '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="connect-src \'none\'"></head><body><script>window.__CC_DATA__ = {};</script></body></html>\n',
  )
  const target = join(work, 'target')
  mkdirSync(target, { recursive: true })
  bridge = await start(['--repo', repo, '--html', html, '--target', target])
  base = bridge.url
  const page = await fetch(base)
  const body = await page.text()
  const match = body.match(/"token":"([^"]+)"/)
  assert.ok(match, 'jeton injecte dans la page')
  token = match[1]
})

after(() => {
  bridge?.child.kill()
})

test('la page servie injecte le pont et autorise uniquement le self', async () => {
  const response = await fetch(base)
  assert.equal(response.status, 200)
  const body = await response.text()
  assert.match(body, /window\.__CC_BRIDGE__/)
  assert.match(body, /connect-src 'self'/)
  assert.doesNotMatch(body, /connect-src 'none'/)
})

test('l API exige le jeton en en-tete et refuse une origine etrangere', async () => {
  const denied = await fetch(`${base}/api/health`)
  assert.equal(denied.status, 401)

  const query = await fetch(`${base}/api/health?token=${encodeURIComponent(token)}`)
  assert.equal(query.status, 401)

  const evil = await request('/api/health', { headers: { origin: 'https://evil.example' } })
  assert.equal(evil.status, 403)

  const ok = await request('/api/health')
  assert.equal(ok.status, 200)
  const health = await ok.json()
  assert.equal(health.ok, true)
  assert.equal(health.repo, true)
  assert.equal(health.version, '0.28.0')
})

test('une action allowlistee appelle la CLI avec des arguments controles', async () => {
  const response = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ action: 'inventory', options: {} }),
  })
  assert.equal(response.status, 200)
  const data = await response.json()
  assert.equal(data.ok, true)
  assert.match(data.stdout, /"marker":"fixture"/)
  assert.match(data.stdout, /"inventory"/)
  assert.match(data.command, /lifecycle\.mjs/)
})

test('les actions inconnues, non confirmees et les chemins hors racine sont refuses', async () => {
  const unknown = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ action: 'shell', options: { command: 'id' } }),
  })
  assert.equal(unknown.status, 400)

  const unconfirmed = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({
      action: 'deploy',
      options: { os: 'linux', profile: 'developer', target: join(work, 'target'), apply: true },
    }),
  })
  assert.equal(unconfirmed.status, 400)

  const traversal = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({
      action: 'deploy',
      options: { os: 'linux', profile: 'developer', target: '../../etc', confirm: true },
    }),
  })
  assert.equal(traversal.status, 400)

  const update = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ action: 'ui-update', options: {} }),
  })
  assert.equal(update.status, 400)
})
