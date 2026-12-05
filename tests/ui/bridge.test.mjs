import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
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

function start(args, extraEnv = {}) {
  const child = spawn(process.execPath, [BRIDGE, '--port', '0', ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...extraEnv },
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
  writeFileSync(
    join(tools, 'smoke.mjs'),
    "setTimeout(() => { console.log('smoke-done') }, 1200)\n",
  )
  mkdirSync(join(tools, 'supervisor'), { recursive: true })
  writeFileSync(
    join(tools, 'supervisor', 'client.mjs'),
    "console.log(JSON.stringify({ marker: 'supervisor-client-fixture' }))\n",
  )
  const fakeClaude = join(work, 'fake-claude.mjs')
  writeFileSync(
    fakeClaude,
    "#!/usr/bin/env node\nconsole.log(JSON.stringify({ argv: process.argv.slice(2) }))\n",
  )
  chmodSync(fakeClaude, 0o755)
  const html = join(work, 'page.html')
  writeFileSync(
    html,
    '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; connect-src \'none\'; script-src \'unsafe-inline\'"></head><body><script>window.__CC_DATA__ = {};</script></body></html>\n',
  )
  writeFileSync(join(work, 'manifest.webmanifest'), '{"name":"fixture"}\n')
  writeFileSync(join(work, 'sw.js'), 'self.addEventListener("fetch", () => {})\n')
  writeFileSync(join(work, 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>\n')
  const target = join(work, 'target')
  mkdirSync(target, { recursive: true })
  const project = join(work, 'project')
  mkdirSync(project, { recursive: true })
  bridge = await start([
    '--repo',
    repo,
    '--html',
    html,
    '--target',
    target,
    '--project',
    project,
    '--state',
    join(work, 'bridge-state.json'),
    '--audit',
    join(work, 'audit.jsonl'),
  ], { CLAUDE_BIN: fakeClaude })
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

test('la page servie injecte le pont, un nonce CSP et autorise uniquement le self', async () => {
  const response = await fetch(base)
  assert.equal(response.status, 200)
  const body = await response.text()
  assert.match(body, /window\.__CC_BRIDGE__/)
  assert.match(body, /connect-src 'self'/)
  assert.doesNotMatch(body, /connect-src 'none'/)
  assert.match(body, /script-src 'nonce-[A-Za-z0-9+/=]+'/)
  assert.doesNotMatch(body, /script-src 'unsafe-inline'/)
  assert.doesNotMatch(body, /<script(?![^>]*\bnonce=)/)
})

test('le projet de reference est injecte, expose par healthz et surchargeable par requete', async () => {
  const state = JSON.parse(readFileSync(join(work, 'bridge-state.json'), 'utf8'))
  assert.equal(state.pid, bridge.child.pid)
  assert.equal(state.project, join(work, 'project'))
  assert.equal(statSync(join(work, 'bridge-state.json')).mode & 0o777, 0o600)

  const healthz = await fetch(`${base}/healthz`)
  assert.equal(healthz.status, 200)
  assert.equal((await healthz.json()).ok, true)

  const page = await fetch(base)
  assert.match(await page.text(), new RegExp(`"project":"${join(work, 'project').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`))

  const health = await request('/api/health')
  assert.equal((await health.json()).project, join(work, 'project'))

  const other = join(work, 'other-project')
  mkdirSync(other, { recursive: true })
  const overridden = await fetch(`${base}/?project=${encodeURIComponent(other)}`)
  const body = await overridden.text()
  assert.match(body, new RegExp(`"project":"${other.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`))
})

test('les artefacts PWA sont servis a la racine sans jeton', async () => {
  const manifest = await fetch(`${base}/manifest.webmanifest`)
  assert.equal(manifest.status, 200)
  assert.match(manifest.headers.get('content-type') ?? '', /application\/manifest\+json/)
  assert.match(await manifest.text(), /fixture/)
  const worker = await fetch(`${base}/sw.js`)
  assert.equal(worker.status, 200)
  assert.match(worker.headers.get('content-type') ?? '', /javascript/)
  const icon = await fetch(`${base}/icon.svg`)
  assert.equal(icon.status, 200)
  assert.match(icon.headers.get('content-type') ?? '', /image\/svg\+xml/)
})

test('l API exige le jeton en en-tete et refuse une origine etrangere', async () => {
  const denied = await fetch(`${base}/api/health`)
  assert.equal(denied.status, 401)

  const query = await fetch(`${base}/api/health?token=${encodeURIComponent(token)}`)
  assert.equal(query.status, 401)

  const evil = await request('/api/health', { headers: { origin: 'https://evil.example' } })
  assert.equal(evil.status, 403)

  const cancelDenied = await fetch(`${base}/api/cancel`, { method: 'POST' })
  assert.equal(cancelDenied.status, 401)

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

  const audit = readFileSync(join(work, 'audit.jsonl'), 'utf8')
  assert.match(audit, /"action":"inventory"/)
  assert.doesNotMatch(audit, new RegExp(token))
  if (process.platform !== 'win32') {
    assert.equal(statSync(join(work, 'audit.jsonl')).mode & 0o777, 0o600)
  }

  const redacted = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ action: 'inventory', options: { token: 'secret-in-options' } }),
  })
  assert.equal(redacted.status, 200)
  const after = readFileSync(join(work, 'audit.jsonl'), 'utf8')
  assert.doesNotMatch(after, /secret-in-options/)
  assert.match(after, /\[redacted\]/)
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

  const outsideRoots = process.platform === 'win32' ? 'C:\\Windows' : '/etc'
  const traversal = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({
      action: 'deploy',
      options: { os: 'linux', profile: 'developer', target: outsideRoots, confirm: true },
    }),
  })
  assert.equal(traversal.status, 400)

  const undeployUnconfirmed = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ action: 'undeploy', options: { target: join(work, 'target') } }),
  })
  assert.equal(undeployUnconfirmed.status, 400)

  const undeploy = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({
      action: 'undeploy',
      options: { target: join(work, 'target'), confirm: true },
    }),
  })
  assert.equal(undeploy.status, 200)
  assert.match((await undeploy.json()).stdout, /"undeploy","--target".*"--apply"/)

  const update = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ action: 'ui-update', options: {} }),
  })
  assert.equal(update.status, 400)
})

test('l action supervisor est allowlistee et lit le client', async () => {
  const response = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ action: 'supervisor', options: {} }),
  })
  assert.equal(response.status, 200)
  assert.match((await response.json()).stdout, /supervisor-client-fixture/)
})

test('les actions plugins sont allowlistees, confirmees et validees', { skip: process.platform === 'win32' }, async () => {
  const list = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ action: 'plugin-list', options: {} }),
  })
  assert.equal(list.status, 200)
  assert.match((await list.json()).stdout, /"plugin","list","--json"/)

  const invalid = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ action: 'plugin-install', options: { plugin: '../evil', confirm: true } }),
  })
  assert.equal(invalid.status, 400)

  const unconfirmed = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ action: 'plugin-install', options: { plugin: 'demo@market' } }),
  })
  assert.equal(unconfirmed.status, 400)

  const installed = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ action: 'plugin-install', options: { plugin: 'demo@market', confirm: true } }),
  })
  assert.equal(installed.status, 200)
  assert.match((await installed.json()).stdout, /"plugin","install","demo@market","--json"/)
})

test('une seule action a la fois et l annulation termine le processus', async () => {
  const first = request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ action: 'smoke', options: {} }),
  })
  await new Promise((resolveWait) => setTimeout(resolveWait, 150))
  const concurrent = await request('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ action: 'inventory', options: {} }),
  })
  assert.equal(concurrent.status, 429)
  assert.match((await concurrent.json()).error, /déjà en cours/)

  const cancelled = await request('/api/cancel', {
    method: 'POST',
    headers: { origin: base },
  })
  assert.equal(cancelled.status, 200)
  assert.equal((await cancelled.json()).cancelled, true)

  const response = await first
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.ok, false)
  assert.equal(result.signal, 'SIGTERM')
})

test('le limiteur refuse les rafales sur /api/run', async () => {
  let limitedAt = null
  for (let index = 0; index < 40; index += 1) {
    const response = await request('/api/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ action: 'inventory', options: {} }),
    })
    if (response.status === 429) {
      limitedAt = index
      break
    }
    assert.equal(response.status, 200)
  }
  assert.notEqual(limitedAt, null, 'le limiteur doit refuser une rafale')
  assert.ok(limitedAt <= 30, `limiteur trop tardif: ${limitedAt}`)
})
