import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { get as httpsGet } from 'node:https'
import { tmpdir } from 'node:os'
import { after, before, test } from 'node:test'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const SERVER = join(ROOT, 'tools', 'supervisor', 'server.mjs')
const HAS_OPENSSL = !spawnSync('openssl', ['version'], { encoding: 'utf8' }).error

function start(args = [], env = {}) {
  const child = spawn(process.execPath, [SERVER, '--port', '0', ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...env },
  })
  return new Promise((resolveStart, reject) => {
    let buffer = ''
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`demarrage trop long: ${buffer}`))
    }, 8000)
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      const match = buffer.match(/http:\/\/[^\s:]+:(\d+)/)
      if (match) {
        clearTimeout(timer)
        resolveStart({ child, base: `http://127.0.0.1:${match[1]}` })
      }
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`serveur arrete: ${code}`))
    })
  })
}

let server
before(async () => {
  server = await start()
})
after(() => {
  server.child.kill()
})

test('health repond ok avec la version du referentiel', async () => {
  const response = await fetch(`${server.base}/api/v1/health`)
  assert.equal(response.status, 200)
  const data = await response.json()
  assert.equal(data.status, 'ok')
  assert.match(data.version, /^\d+\.\d+\.\d+$/)
})

test('modeles et registre MCP sont exposes sans secret', async () => {
  const models = await (await fetch(`${server.base}/api/v1/models`)).json()
  assert.equal(models.models.length, 2)
  assert.ok(models.models.every((model) => model.id.startsWith('deepseek-')))

  const mcp = await (await fetch(`${server.base}/api/v1/mcp`)).json()
  assert.equal(mcp.servers.length, 8)
  assert.ok(mcp.servers.some((entry) => entry.enabled === false))
})

test('file non configuree et sauvegardes listees', async () => {
  const queue = await (await fetch(`${server.base}/api/v1/queue`)).json()
  assert.equal(queue.configured, false)

  const backups = await (await fetch(`${server.base}/api/v1/backups`)).json()
  assert.ok(Array.isArray(backups.backups))
})

test('la page racine est servie et les ecritures refusees', async () => {
  const page = await fetch(`${server.base}/`)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /Supervision claude-config/)

  const post = await fetch(`${server.base}/api/v1/health`, { method: 'POST' })
  assert.equal(post.status, 405)
})

test('un jeton impose refuse sans en-tete et accepte avec', async () => {
  const secured = await start([], { SUPERVISOR_TOKEN: 'jeton-de-test' })
  try {
    const denied = await fetch(`${secured.base}/api/v1/health`)
    assert.equal(denied.status, 401)

    const allowed = await fetch(`${secured.base}/api/v1/health`, {
      headers: { authorization: 'Bearer jeton-de-test' },
    })
    assert.equal(allowed.status, 200)
  } finally {
    secured.child.kill()
  }
})

test('un hote non loopback sans jeton est refuse', () => {
  const env = { ...process.env }
  delete env.SUPERVISOR_TOKEN
  const result = spawnSync(process.execPath, [SERVER, '--host', '0.0.0.0', '--port', '0'], {
    encoding: 'utf8',
    env,
  })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /SUPERVISOR_TOKEN/)
})

test('un jeton en parametre d URL est refuse', async () => {
  const secured = await start([], { SUPERVISOR_TOKEN: 'jeton-de-test' })
  try {
    const denied = await fetch(`${secured.base}/api/v1/health?token=jeton-de-test`)
    assert.equal(denied.status, 401)
  } finally {
    secured.child.kill()
  }
})

test('un hote non loopback avec jeton mais sans TLS est refuse', () => {
  const result = spawnSync(process.execPath, [SERVER, '--host', '0.0.0.0', '--port', '0'], {
    encoding: 'utf8',
    env: { ...process.env, SUPERVISOR_TOKEN: 'jeton' },
  })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /TLS|tls-cert|tls-key/)
})

function startTls(args = []) {
  const child = spawn(process.execPath, [SERVER, '--port', '0', ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
  })
  return new Promise((resolveStart, reject) => {
    let buffer = ''
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`demarrage TLS trop long: ${buffer}`))
    }, 8000)
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      const match = buffer.match(/https:\/\/[^\s:]+:(\d+)/)
      if (match) {
        clearTimeout(timer)
        resolveStart({ child, base: `https://localhost:${match[1]}` })
      }
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`serveur TLS arrete: ${code}`))
    })
  })
}

function getTls(url, ca) {
  return new Promise((resolveGet, reject) => {
    httpsGet(url, { ca, servername: 'localhost' }, (response) => {
      let body = ''
      response.on('data', (chunk) => {
        body += chunk
      })
      response.on('end', () => resolveGet({ status: response.statusCode, body }))
    }).on('error', reject)
  })
}

test('TLS sert la console en HTTPS', { skip: !HAS_OPENSSL }, async () => {
  const directory = mkdtempSync(join(tmpdir(), 'supervisor-tls-'))
  const cert = join(directory, 'cert.pem')
  const key = join(directory, 'key.pem')
  const generated = spawnSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=localhost',
  ], { encoding: 'utf8' })
  assert.equal(generated.status, 0, generated.stderr)

  const secured = await startTls(['--tls-cert', cert, '--tls-key', key])
  try {
    const health = await getTls(`${secured.base}/api/v1/health`, readFileSync(cert))
    assert.equal(health.status, 200)
    assert.match(health.body, /"status": "ok"/)
  } finally {
    secured.child.kill()
  }
})
