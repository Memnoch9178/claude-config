import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const BUILD = join(ROOT, 'ui', 'build.mjs')
const VERSION = readFileSync(join(ROOT, 'VERSION'), 'utf8').trim()

function build(out) {
  return spawnSync(process.execPath, [BUILD, '--out', out], { encoding: 'utf8' })
}

test('le build produit un seul fichier HTML autonome et un manifeste verifie', () => {
  const directory = mkdtempSync(join(tmpdir(), 'claude-config-ui-build-'))
  const result = build(directory)
  assert.equal(result.status, 0, result.stderr)
  const htmlPath = join(directory, 'claude-config-ui.html')
  const manifestPath = join(directory, 'manifest.json')
  assert.ok(existsSync(htmlPath))
  assert.ok(existsSync(manifestPath))

  const html = readFileSync(htmlPath, 'utf8')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  assert.match(html, /^<!doctype html>/i)
  assert.match(html, /window\.__CC_DATA__/)
  assert.match(html, /Content-Security-Policy/)
  assert.match(html, /connect-src 'none'/)
  assert.doesNotMatch(html, /<script[^>]+src=/i)
  assert.doesNotMatch(html, /<link[^>]+rel=["']stylesheet["'][^>]+href=/i)
  assert.match(html, /window\.__CC_BRIDGE__/)
  assert.doesNotMatch(html, /"token":"[a-f0-9]{48}"/, 'aucun jeton ne doit être figé dans le fichier statique')
  assert.equal((html.match(/<\/html>/gi) ?? []).length, 1, 'un seul </html> attendu')
  assert.equal((html.match(/__JS__/g) ?? []).length, 0, 'placeholder __JS__ non resolu')
  assert.equal((html.match(/__DATA__/g) ?? []).length, 0, 'placeholder __DATA__ non resolu')
  const app = readFileSync(join(ROOT, 'ui', 'src', 'app.js'), 'utf8')
  const engine = readFileSync(join(ROOT, 'ui', 'src', 'engine.mjs'), 'utf8')
  const zip = readFileSync(join(ROOT, 'ui', 'src', 'zip.mjs'), 'utf8')
  assert.doesNotMatch(app, /\$\{when\(/, 'when() doit être échappé aux sinks')
  assert.match(app, /shellQuote\(clean\)/, 'deploy.sh doit citer les chemins')
  assert.match(app, /manifestFiles\(/, 'le manifeste cible doit être validé')
  assert.match(engine, /WINDOWS_RESERVED/)
  assert.match(engine, /validateCatalogTab/)
  assert.match(zip, /ZIP_WINDOWS_RESERVED/)
  for (const marker of [
    'catalog-add',
    'catalog-edit',
    'catalog-bulk-edit',
    'data-action="lang"',
    'NAV_EN',
    'aria-current="page"',
    'aria-live="polite"',
    'prefers-reduced-motion',
    ':focus-visible',
    'nav-group',
    'nav-subhead',
    'sidebar-toggle',
    'command-palette',
    'data-action="command-open"',
    'scroll-progress',
    'dashboard-hero',
    'pulse-panel',
    'quick-action',
    'checklist',
    'data-live-clock',
    '@keyframes',
  ]) {
    assert.match(html, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  }
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  assert.equal(scripts.length, 2, 'deux scripts inline attendus')
  assert.doesNotThrow(() => new vm.Script(scripts[1][1]), 'le bundle JS doit compiler')
  assert.equal(manifest.version, VERSION)
  assert.equal(manifest.entry, 'claude-config-ui.html')
  assert.equal(manifest.bytes, Buffer.byteLength(html))
  assert.equal(manifest.sha256, createHash('sha256').update(html).digest('hex'))
  assert.match(manifest.serverSha256, /^[a-f0-9]{64}$/)
  assert.match(manifest.launcherSha256, /^[a-f0-9]{64}$/)
  assert.equal(manifest.support.server.path, 'ui/bridge.mjs')
  assert.equal(manifest.support.launcher.path, 'ui/launch.mjs')
  assert.ok(existsSync(join(directory, 'manifest.webmanifest')))
  assert.ok(existsSync(join(directory, 'sw.js')))
  assert.ok(existsSync(join(directory, 'icon.svg')))
  assert.match(html, /rel="manifest" href="manifest\.webmanifest"/)
  for (const [name, field] of [
    ['manifest.webmanifest', 'pwaManifestSha256'],
    ['sw.js', 'pwaServiceWorkerSha256'],
    ['icon.svg', 'pwaIconSha256'],
  ]) {
    assert.equal(
      manifest[field],
      createHash('sha256').update(readFileSync(join(directory, name))).digest('hex'),
      field,
    )
  }
  assert.equal(
    manifest.serverSha256,
    createHash('sha256')
      .update(readFileSync(join(ROOT, 'ui', 'bridge.mjs')))
      .digest('hex'),
  )
  assert.equal(
    manifest.launcherSha256,
    createHash('sha256')
      .update(readFileSync(join(ROOT, 'ui', 'launch.mjs')))
      .digest('hex'),
  )
})

test('l artefact distribue ui/dist est a jour avec les sources', () => {
  const check = spawnSync(process.execPath, [BUILD, '--check'], { encoding: 'utf8' })
  assert.equal(check.status, 0, check.stderr)
})

test('le build est deterministe et --check accepte l artefact courant', () => {
  const one = mkdtempSync(join(tmpdir(), 'claude-config-ui-build-a-'))
  const two = mkdtempSync(join(tmpdir(), 'claude-config-ui-build-b-'))
  assert.equal(build(one).status, 0)
  assert.equal(build(two).status, 0)
  const htmlOne = readFileSync(join(one, 'claude-config-ui.html'), 'utf8')
  const htmlTwo = readFileSync(join(two, 'claude-config-ui.html'), 'utf8')
  assert.equal(htmlOne, htmlTwo)

  const check = spawnSync(process.execPath, [BUILD, '--check', '--out', one], {
    encoding: 'utf8',
  })
  assert.equal(check.status, 0, check.stderr)
})
