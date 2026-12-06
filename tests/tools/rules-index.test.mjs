import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const TOOL = join(ROOT, 'tools', 'rules-index.mjs')

function run(args) {
  return spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8' })
}

test('indexe les 17 modules de regles', () => {
  const result = run([])
  assert.equal(result.status, 0, result.stderr)
  const index = JSON.parse(result.stdout)
  assert.equal(index.ruleCount, 17)
  assert.equal(index.rules.length, 17)
  for (const rule of index.rules) {
    assert.ok(rule.title.length > 0, rule.file)
    assert.ok(rule.bytes > 0, rule.file)
  }
})

test('signale le libelle de pre-vol partage par les regles communes', () => {
  const index = JSON.parse(run([]).stdout)
  const preflight = index.sharedLabels.find((entry) =>
    entry.heading.toLowerCase().includes('pré-vol'),
  )
  assert.ok(preflight, 'libelle de pre-vol attendu')
  assert.ok(preflight.files.length >= 2)
})

test('la sortie est deterministe', () => {
  assert.equal(run([]).stdout, run([]).stdout)
})
