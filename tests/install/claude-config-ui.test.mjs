import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const SCRIPT = join(ROOT, 'install', 'claude-config-ui.sh')

test('le bootstrap est executable et documente les options', () => {
  assert.ok(statSync(SCRIPT).mode & 0o111)
  const result = spawnSync('bash', [SCRIPT, '--help'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  for (const flag of [
    '--ref',
    '--repo-dir',
    '--target',
    '--no-plugin',
    '--no-open',
    '--ui-from',
    '--dry-run',
  ]) {
    assert.match(result.stdout, new RegExp(flag.replace('-', '\\-')))
  }
})

test('le bootstrap enchaine clone, installation, plugin et console', () => {
  const text = readFileSync(SCRIPT, 'utf8')
  assert.match(text, /git clone/)
  assert.match(text, /install\/install\.sh/)
  assert.match(text, /install-ui\.sh/)
  assert.match(text, /lifecycle\.mjs/)
  assert.match(text, /ui\/dist/)
  assert.match(text, /target\.txt/)
  assert.match(text, /PROJECT_DIR="\$PWD"/)
})

test('--dry-run ne cree ni depot ni cible', () => {
  const home = mkdtempSync(join(tmpdir(), 'claude-config-ui-bootstrap-'))
  const repo = join(home, 'repo')
  const target = join(home, 'claude')
  const result = spawnSync(
    'bash',
    [SCRIPT, '--dry-run', '--repo-dir', repo, '--target', target, '--no-open'],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        HOME: home,
        XDG_DATA_HOME: join(home, 'data'),
        XDG_BIN_HOME: join(home, 'bin'),
        CLAUDE_CONFIG_DIR: target,
      },
    },
  )
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /clone/)
  assert.match(result.stdout, /configuration/)
  assert.match(result.stdout, /console/)
  assert.equal(existsSync(repo), false)
  assert.equal(existsSync(target), false)
})
