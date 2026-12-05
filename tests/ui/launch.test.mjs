import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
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

test('le lanceur invoque le navigateur avec --app et un profil dedie', { skip: process.platform !== 'linux' }, async () => {
  const directory = mkdtempSync(join(tmpdir(), 'claude-config-ui-app-'))
  const bin = join(directory, 'bin')
  const argsFile = join(directory, 'args.txt')
  const profile = join(directory, 'profile')
  mkdirSync(bin, { recursive: true })
  const browser = join(bin, 'google-chrome')
  writeFileSync(browser, `#!/bin/sh\nprintf '%s\\n' "$@" > '${argsFile}'\nexit 0\n`)
  chmodSync(browser, 0o755)

  child = spawn(
    process.execPath,
    [LAUNCH, '--repo', ROOT, '--html', join(ROOT, 'ui', 'dist', 'claude-config-ui.html'), '--profile-dir', profile],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}`, ARGS_FILE: argsFile },
    },
  )
  const deadline = Date.now() + 8000
  while (!existsSync(argsFile) && Date.now() < deadline) {
    await new Promise((resolveWait) => setTimeout(resolveWait, 50))
  }
  assert.ok(existsSync(argsFile), 'le faux navigateur doit etre lance')
  const args = readFileSync(argsFile, 'utf8').split(/\r?\n/).filter(Boolean)
  assert.ok(args.some((arg) => /^--app=http:\/\/127\.0\.0\.1:\d+/.test(arg)), args.join(' '))
  assert.ok(args.includes('--window-size=1440,980'))
  assert.ok(args.includes(`--user-data-dir=${profile}`))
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
