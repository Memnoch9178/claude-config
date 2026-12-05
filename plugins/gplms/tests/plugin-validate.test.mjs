import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const REPO = resolve(ROOT, '..', '..')
const HAS_CLAUDE = !spawnSync('claude', ['--version'], { encoding: 'utf8' }).error

test('le manifeste, la marketplace et les composants sont complets', () => {
  const plugin = JSON.parse(readFileSync(join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8'))
  const marketplace = JSON.parse(
    readFileSync(join(REPO, '.claude-plugin', 'marketplace.json'), 'utf8'),
  )
  assert.equal(plugin.name, 'gplms')
  assert.match(plugin.version, /^\d+\.\d+\.\d+$/)
  assert.ok(marketplace.plugins.some((entry) => entry.name === 'gplms'))
  assert.ok(existsSync(join(ROOT, 'LICENSE')))
  assert.ok(existsSync(join(ROOT, '.claude-plugin', 'icon.png')))
  for (const path of [
    'skills/gplms/SKILL.md',
    'skills/gplms-project/SKILL.md',
    'skills/gplms-docs/SKILL.md',
    'skills/gplms-docker/SKILL.md',
    'skills/gplms-lifecycle/SKILL.md',
    'hooks/hooks.json',
    'scripts/gplms.mjs',
  ]) {
    assert.ok(existsSync(join(ROOT, path)), path)
  }
})

test('la marketplace est distribuee depuis le depot GitHub', () => {
  const plugin = JSON.parse(readFileSync(join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8'))
  const marketplace = JSON.parse(
    readFileSync(join(REPO, '.claude-plugin', 'marketplace.json'), 'utf8'),
  )
  const entry = marketplace.plugins.find((item) => item.name === 'gplms')
  assert.equal(marketplace.name, 'claude-config')
  assert.equal(marketplace.owner.name, 'Memnoch9178')
  assert.equal(entry.source, './plugins/gplms')
  assert.equal(plugin.repository, 'https://github.com/Memnoch9178/claude-config')
  assert.equal(
    plugin.homepage,
    'https://github.com/Memnoch9178/claude-config/tree/main/plugins/gplms',
  )
})

test('claude plugin validate accepte le plugin et la marketplace', { skip: !HAS_CLAUDE }, () => {
  for (const target of [ROOT, REPO]) {
    const result = spawnSync('claude', ['plugin', 'validate', target, '--strict'], {
      encoding: 'utf8',
      timeout: 60000,
    })
    assert.equal(result.status, 0, `${target}\n${result.stdout}\n${result.stderr}`)
  }
})
