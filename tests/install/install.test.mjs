import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const SH = join(ROOT, 'install', 'install.sh')
const PS1 = join(ROOT, 'install', 'install.ps1')

function bashAvailable() {
  const result = spawnSync('bash', ['--version'], { encoding: 'utf8' })
  return !result.error && result.status === 0
}

test('install.sh est syntaxiquement valide', { skip: process.platform === 'win32' || !bashAvailable() }, () => {
  const result = spawnSync('bash', ['-n', SH], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
})

test('install.sh --help decrit le mode simulation et --apply', { skip: process.platform === 'win32' || !bashAvailable() }, () => {
  const result = spawnSync('bash', [SH, '--help'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /--apply/)
  assert.match(result.stdout, /simulation/i)
  assert.match(result.stdout, /--no-plugin/)
})

test('les installateurs delegent au cycle de vie et ne publient rien', () => {
  for (const file of [SH, PS1]) {
    const text = readFileSync(file, 'utf8')
    assert.match(text, /tools[\\/]lifecycle\.mjs/, `${file} doit deleguer au cycle de vie`)
    assert.match(text, /plugins[\\/]gplms[\\/]scripts[\\/]lifecycle\.mjs/, `${file} doit installer GPLMS`)
    assert.match(text, /plugin GPLMS/, `${file} doit signaler l installation du plugin`)
    assert.match(text, /CLAUDE_CONFIG_REPO_URL/, `${file} doit accepter l URL de depot par environnement`)
    assert.doesNotMatch(text, /git\s+push/, `${file} ne doit pas pousser`)
    assert.doesNotMatch(text, /sudo\s+npm/, `${file} ne doit pas utiliser sudo npm`)
    assert.doesNotMatch(text, /Invoke-Expression|\biex\b/, `${file} ne doit pas evaluer du code dynamique`)
  }
})
