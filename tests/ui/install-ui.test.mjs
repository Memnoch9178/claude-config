import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'

const SCRIPT = new URL('../../install/install-ui.sh', import.meta.url).pathname

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'claude-config-ui-install-'))
  const source = join(root, 'dist')
  mkdirSync(source, { recursive: true })
  const html = '<!doctype html><html><body>ui</body></html>\n'
  writeFileSync(join(source, 'claude-config-ui.html'), html)
  const manifest = {
    name: 'claude-config-ui',
    version: '0.27.0',
    entry: 'claude-config-ui.html',
    bytes: Buffer.byteLength(html),
    sha256: createHash('sha256').update(html).digest('hex'),
  }
  writeFileSync(join(source, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  const home = join(root, 'home')
  mkdirSync(home, { recursive: true })
  return {
    root,
    source,
    home,
    data: join(home, '.local', 'share'),
    bin: join(home, '.local', 'bin'),
    env: {
      ...process.env,
      HOME: home,
      XDG_DATA_HOME: join(home, '.local', 'share'),
      XDG_BIN_HOME: join(home, '.local', 'bin'),
      DISPLAY: '',
      WAYLAND_DISPLAY: '',
    },
  }
}

function run(args, env) {
  return spawnSync('bash', [SCRIPT, ...args], { encoding: 'utf8', env })
}

test('--help decrit installation, verification, mise a jour et desinstallation', () => {
  const result = spawnSync('bash', [SCRIPT, '--help'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  for (const flag of ['--check', '--dry-run', '--force', '--uninstall', '--clean', '--no-open', '--from', '--repo']) {
    assert.match(result.stdout, new RegExp(flag.replace('-', '\\-')))
  }
})

test('installation locale, idempotence, check, force et desinstallation', () => {
  const f = fixture()
  const installed = run(['--from', f.source, '--no-open', '--yes'], f.env)
  assert.equal(installed.status, 0, installed.stderr)
  const installDir = join(f.data, 'claude-config-ui')
  assert.ok(existsSync(join(installDir, 'claude-config-ui.html')))
  assert.ok(existsSync(join(installDir, 'manifest.json')))
  assert.ok(existsSync(join(f.bin, 'claude-config-ui')))
  const launcher = readFileSync(join(f.bin, 'claude-config-ui'), 'utf8')
  assert.match(launcher, /xdg-open|open|wslview/)

  const again = run(['--from', f.source, '--no-open', '--yes'], f.env)
  assert.equal(again.status, 0, again.stderr)
  assert.match(again.stdout, /déjà|deja|identique|up.to.date/i)

  const check = run(['--check', '--from', f.source], f.env)
  assert.equal(check.status, 0, check.stderr)

  const forced = run(['--from', f.source, '--no-open', '--force', '--yes'], f.env)
  assert.equal(forced.status, 0, forced.stderr)
  assert.match(forced.stdout, /install|installation|mis à jour|mis a jour/i)

  const removed = run(['--uninstall', '--yes'], f.env)
  assert.equal(removed.status, 0, removed.stderr)
  assert.equal(existsSync(installDir), false)
  assert.equal(existsSync(join(f.bin, 'claude-config-ui')), false)
})

test('--dry-run ne modifie pas le disque et --clean retire les anciennes versions', () => {
  const f = fixture()
  const dry = run(['--from', f.source, '--no-open', '--dry-run', '--yes'], f.env)
  assert.equal(dry.status, 0, dry.stderr)
  assert.equal(existsSync(join(f.data, 'claude-config-ui')), false)

  assert.equal(run(['--from', f.source, '--no-open', '--yes'], f.env).status, 0)
  const versions = join(f.data, 'claude-config-ui', 'versions', '0.0.1')
  mkdirSync(versions, { recursive: true })
  writeFileSync(join(versions, 'old.html'), 'old\n')
  const cleaned = run(['--clean', '--yes'], f.env)
  assert.equal(cleaned.status, 0, cleaned.stderr)
  assert.equal(existsSync(versions), false)
  assert.ok(existsSync(join(f.data, 'claude-config-ui', 'claude-config-ui.html')))
})
