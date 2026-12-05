import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const SERVER = join(ROOT, 'tools', 'supervisor', 'server.mjs')
const CLIENT = join(ROOT, 'tools', 'supervisor', 'client.mjs')

function startServer() {
  const child = spawn(process.execPath, [SERVER, '--port', '0'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, SUPERVISOR_TOKEN: 'test-token' },
  })
  return new Promise((resolveStart, reject) => {
    let buffer = ''
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`serveur trop lent: ${buffer}`))
    }, 8000)
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      const match = buffer.match(/supervisor: (http:\/\/[^\s]+)/)
      if (match) {
        clearTimeout(timer)
        resolveStart({ child, url: match[1] })
      }
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`serveur arrete: ${code}`))
    })
  })
}

function runClient(env) {
  return spawnSync(process.execPath, [CLIENT], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })
}

test('le client agrege les endpoints avec le jeton', async () => {
  const server = await startServer()
  try {
    const result = runClient({
      SUPERVISOR_URL: server.url,
      SUPERVISOR_TOKEN: 'test-token',
    })
    assert.equal(result.status, 0, result.stderr)
    const data = JSON.parse(result.stdout)
    assert.equal(data.ok, true)
    assert.equal(data.health.status, 'ok')
    assert.ok(Array.isArray(data.models.models))
    assert.ok(Array.isArray(data.mcp.servers))
    assert.ok(Array.isArray(data.backups.backups))
    assert.equal(result.stdout.includes('test-token'), false)
  } finally {
    server.child.kill()
  }
})

test('un jeton absent est refuse et un HTTP non loopback est refuse', async () => {
  const server = await startServer()
  try {
    const denied = runClient({ SUPERVISOR_URL: server.url, SUPERVISOR_TOKEN: '' })
    assert.equal(denied.status, 2)
    assert.match(denied.stderr, /401/)
  } finally {
    server.child.kill()
  }
  const outside = runClient({
    SUPERVISOR_URL: 'http://example.com:7317',
    SUPERVISOR_TOKEN: 'x',
  })
  assert.equal(outside.status, 2)
  assert.match(outside.stderr, /non loopback|refuse/)
})
