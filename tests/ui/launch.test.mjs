import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { appArgs, browserCandidates } from '../../ui/launch.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const LAUNCH = join(ROOT, 'ui', 'launch.mjs')

let child

after(() => {
  child?.kill()
})

test('le mode application demande une fenetre dediee sans barre d adresse', () => {
  const args = appArgs('http://127.0.0.1:1234', '/tmp/profile')
  assert.ok(args.includes('--app=http://127.0.0.1:1234'))
  assert.ok(args.includes('--window-size=1440,980'))
  assert.ok(args.includes('--user-data-dir=/tmp/profile'))
  assert.ok(browserCandidates('linux').includes('google-chrome'))
  assert.ok(browserCandidates('linux').includes('microsoft-edge'))
})

test('--no-open demarre le pont et sert la page', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'claude-config-ui-launch-'))
  const html = join(directory, 'page.html')
  writeFileSync(
    html,
    '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="connect-src \'none\'"></head><body><script>window.__CC_DATA__ = {};</script></body></html>\n',
  )
  child = spawn(process.execPath, [LAUNCH, '--no-open', '--static', '--html', html, '--port', '0'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const url = await new Promise((resolveUrl, reject) => {
    let buffer = ''
    const timer = setTimeout(() => reject(new Error(buffer)), 8000)
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      const match = buffer.match(/launch: (http:\/\/[^\s]+)/)
      if (match) {
        clearTimeout(timer)
        resolveUrl(match[1])
      }
    })
    child.stderr.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
    })
  })
  const response = await fetch(url)
  assert.equal(response.status, 200)
  assert.match(await response.text(), /window\.__CC_BRIDGE__/)
})
