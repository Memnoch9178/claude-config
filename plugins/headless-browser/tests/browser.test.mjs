import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  BrowserNotFoundError,
  assertHostAllowed,
  assertUrlAllowed,
  browserCandidates,
  buildLaunchArgs,
  classifyIp,
  isExecutable,
  parseCli,
  resolveBrowser,
  truncate,
  validateUrl,
} from '../scripts/browser.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const CLI = resolve(HERE, '..', 'scripts', 'browser.mjs')
const browser = browserCandidates().find(isExecutable) ?? null

function runCli(args, env, timeout = 60000) {
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, [CLI, ...args], { env })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      stdout += chunk
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk
    })
    const timer = setTimeout(() => child.kill('SIGTERM'), timeout)
    child.on('close', (status, signal) => {
      clearTimeout(timer)
      resolvePromise({ status, signal, stdout, stderr })
    })
  })
}

test('valide les URLs et refuse les schemes dangereux', () => {
  assert.equal(validateUrl('https://example.test/page').protocol, 'https:')
  assert.equal(validateUrl('http://127.0.0.1:8080/').protocol, 'http:')
  assert.throws(() => validateUrl(''), /URL vide/)
  assert.throws(() => validateUrl('javascript:alert(1)'), /protocole non supporte/)
  assert.throws(() => validateUrl('file:///etc/passwd'), /file:\/\/ refuse/)
  assert.equal(
    validateUrl('file:///tmp/page.html', { allowFile: true }).protocol,
    'file:',
  )
  assert.throws(() => validateUrl('https://user:secret@example.test/'), /identifiants/)
})

test('classe les adresses et bloque les reseaux prives', async () => {
  assert.equal(classifyIp('127.0.0.1'), 'loopback')
  assert.equal(classifyIp('::1'), 'loopback')
  assert.equal(classifyIp('10.1.2.3'), 'private')
  assert.equal(classifyIp('169.254.169.254'), 'private')
  assert.equal(classifyIp('192.168.1.1'), 'private')
  assert.equal(classifyIp('fd00::1'), 'private')
  assert.equal(classifyIp('::ffff:10.0.0.1'), 'private')
  assert.equal(classifyIp('8.8.8.8'), 'public')

  await assert.rejects(assertHostAllowed('127.0.0.1'), /loopback/)
  await assert.rejects(assertHostAllowed('localhost'), /loopback/)
  assert.equal(await assertHostAllowed('127.0.0.1', { allowLoopback: true }), 'loopback')
  assert.equal(await assertHostAllowed('localhost', { allowLoopback: true }), 'loopback')
  assert.equal(await assertHostAllowed('8.8.8.8'), 'public')
  await assert.rejects(assertHostAllowed('10.0.0.1'), /privee/)
  await assert.rejects(assertHostAllowed('169.254.169.254'), /privee/)
  await assert.rejects(assertHostAllowed('fd00::1'), /privee/)
  assert.equal(await assertHostAllowed('10.0.0.1', { allowPrivate: true }), 'private')
  await assert.rejects(assertUrlAllowed(new URL('http://192.168.1.1/')), /privee/)
  assert.equal(
    await assertUrlAllowed(new URL('http://127.0.0.1/'), { allowLoopback: true }),
    'loopback',
  )
})

test('la CLI refuse une adresse privee avant de lancer le navigateur', async () => {
  const result = await runCli(['open', 'http://10.0.0.1/'], process.env)
  assert.equal(result.status, 2, result.stderr)
  assert.match(result.stderr, /privee/)
})

test('la CLI refuse loopback sans --allow-loopback', async () => {
  const result = await runCli(['open', 'http://127.0.0.1/'], process.env)
  assert.equal(result.status, 2, result.stderr)
  assert.match(result.stderr, /loopback/)
})

test('parse les options booleennes et valeurs', () => {
  const parsed = parseCli([
    'open',
    'http://127.0.0.1/',
    '--full-page',
    '--timeout',
    '5000',
    '--width=900',
  ])
  assert.equal(parsed.command, 'open')
  assert.deepEqual(parsed.positionals, ['http://127.0.0.1/'])
  assert.equal(parsed.options['full-page'], true)
  assert.equal(parsed.options.timeout, '5000')
  assert.equal(parsed.options.width, '900')
  assert.throws(() => parseCli(['open', '--inconnue']), /option inconnue/)
  assert.throws(() => parseCli(['open', '--timeout']), /exige une valeur/)
})

test('construit les arguments de lancement selon le binaire', () => {
  const chrome = buildLaunchArgs('/tmp/profil', {
    binary: '/opt/google/chrome',
    width: 900,
    height: 700,
    noSandbox: true,
    allowFile: true,
  })
  assert.ok(chrome.includes('--headless=new'))
  assert.ok(chrome.includes('--no-sandbox'))
  assert.ok(chrome.includes('--allow-file-access-from-files'))
  assert.ok(chrome.includes('--window-size=900,700'))
  assert.ok(chrome.includes('--remote-debugging-port=0'))

  const shell = buildLaunchArgs('/tmp/profil', { binary: '/cache/chrome-headless-shell' })
  assert.equal(shell.includes('--headless=new'), false)

  const proxied = buildLaunchArgs('/tmp/profil', {
    binary: '/cache/chrome-headless-shell',
    proxyUrl: 'http://127.0.0.1:43210',
  })
  assert.ok(proxied.includes('--proxy-server=http://127.0.0.1:43210'))
  assert.ok(proxied.includes('--proxy-bypass-list=<-loopback>'))
  assert.ok(proxied.includes('--disable-quic'))
  assert.ok(proxied.includes('--force-webrtc-ip-handling-policy=disable_non_proxied_udp'))
})

test('detecte les candidats et priorise le binaire explicite', () => {
  const candidates = browserCandidates({
    env: { CLAUDE_BROWSER_BIN: '/custom/chrome' },
    platform: 'linux',
    home: '/home/test',
  })
  assert.equal(candidates[0], '/custom/chrome')
  assert.ok(candidates.includes('/usr/bin/google-chrome'))
  assert.ok(candidates.includes('/usr/bin/chromium'))
  assert.ok(isExecutable(process.execPath))
  assert.equal(isExecutable('/chemin/absent'), false)
  assert.throws(() => resolveBrowser('/chemin/absent'), BrowserNotFoundError)
})

test('tronque sans perdre le total', () => {
  assert.deepEqual(truncate('abcdef', 3), { text: 'abc', truncated: true, totalChars: 6 })
  assert.deepEqual(truncate('abc', 3), { text: 'abc', truncated: false, totalChars: 3 })
})

test(
  'ouvre une page locale, capture et execute un parcours multi-etapes',
  { skip: browser ? false : 'aucun Chrome/Chromium installe' },
  async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'headless-browser-test-'))
    const server = createServer((request, response) => {
      if (request.url === '/redirect') {
        response.writeHead(302, { location: 'http://169.254.169.254/' })
        response.end()
        return
      }
      response.setHeader('content-type', 'text/html; charset=utf-8')
      response.end(`<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>Browser Probe</title></head>
<body>
  <h1>Bonjour navigateur</h1>
  <input id="name" aria-label="Nom">
  <button id="go" onclick="document.getElementById('out').textContent = 'Clique ' + document.getElementById('name').value">Aller</button>
  <p id="out">rien</p>
</body>
</html>`)
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(async () => {
      await new Promise((resolveClose) => server.close(resolveClose))
      rmSync(root, { recursive: true, force: true })
    })
    const base = `http://127.0.0.1:${server.address().port}/`
    const env = { ...process.env, CLAUDE_BROWSER_BIN: browser }

    const doctor = await runCli(['doctor', '--json'], env)
    assert.equal(doctor.status, 0, doctor.stderr)
    const doctorReport = JSON.parse(doctor.stdout)
    assert.equal(doctorReport.ok, true)
    assert.match(doctorReport.browserVersion, /Chrome/)

    const shot = join(root, 'page.png')
    const open = await runCli(
      ['open', base, '--allow-loopback', '--include-text', '--screenshot', shot, '--pretty'],
      env,
    )
    assert.equal(open.status, 0, open.stderr)
    const report = JSON.parse(open.stdout)
    assert.equal(report.ok, true)
    assert.equal(report.title, 'Browser Probe')
    assert.equal(report.status, 200)
    assert.match(report.text, /Bonjour navigateur/)
    assert.ok(report.screenshot.bytes > 0)
    const png = readFileSync(shot)
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
    if (process.platform !== 'win32') {
      assert.equal(statSync(shot).mode & 0o777, 0o600)
    }

    const actions = join(root, 'actions.json')
    writeFileSync(
      actions,
      JSON.stringify([
        { action: 'fill', selector: '#name', value: 'Ada' },
        { action: 'click', selector: '#go' },
        { action: 'waitText', text: 'Clique Ada' },
        { action: 'text', selector: '#out' },
        { action: 'eval', expression: "document.querySelector('#out').textContent" },
      ]),
    )
    const flow = await runCli(['run', base, '--allow-loopback', '--actions', actions], env)
    assert.equal(flow.status, 0, flow.stderr)
    const flowReport = JSON.parse(flow.stdout)
    assert.equal(flowReport.ok, true)
    assert.equal(flowReport.steps.length, 5)
    assert.equal(flowReport.steps[3].text, 'Clique Ada')
    assert.equal(flowReport.steps[4].value, 'Clique Ada')

    const redirect = await runCli(['open', `${base}redirect`, '--allow-loopback'], env)
    assert.equal(redirect.status, 2, redirect.stderr)
    assert.match(redirect.stderr, /bloquee/i)
  },
)
