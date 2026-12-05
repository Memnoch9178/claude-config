import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const LIFECYCLE = join(ROOT, 'tools', 'lifecycle.mjs')

test('--help liste les commandes du cycle de vie', () => {
  const result = spawnSync(process.execPath, [LIFECYCLE, '--help'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  for (const command of ['doctor', 'inventory', 'status', 'validate', 'render', 'deploy', 'undeploy', 'backup', 'restore']) {
    assert.match(result.stdout, new RegExp(command))
  }
})

test('undeploy delegue a tools/undeploy.mjs', () => {
  const result = spawnSync(process.execPath, [LIFECYCLE, 'undeploy', '--help'], { encoding: 'utf8' })
  assert.equal(result.status, 0)
  assert.match(result.stdout, /undeploy\.mjs/)
})

test('une commande inconnue sort en code 2', () => {
  const result = spawnSync(process.execPath, [LIFECYCLE, 'inconnue'], { encoding: 'utf8' })
  assert.equal(result.status, 2)
})

test('inventory --json decrit le referentiel', () => {
  const expectedVersion = readFileSync(join(ROOT, 'VERSION'), 'utf8').trim()
  const result = spawnSync(process.execPath, [LIFECYCLE, 'inventory', '--json', '--repo', ROOT], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  const data = JSON.parse(result.stdout)
  assert.equal(data.version, expectedVersion)
  assert.ok(data.counts.rules >= 16)
  assert.ok(data.counts.agents >= 16)
  assert.ok(data.counts.mcpServers >= 1)
})

test('status --json remonte branche, commit et deploiement', () => {
  const result = spawnSync(process.execPath, [LIFECYCLE, 'status', '--json', '--repo', ROOT], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  const data = JSON.parse(result.stdout)
  assert.equal(typeof data.repo.branch, 'string')
  assert.match(data.repo.commit, /^[0-9a-f]{7,}$/)
  assert.equal(typeof data.repo.dirty, 'boolean')
})

test('validate --list delegue a verify sans executer la porte', () => {
  const result = spawnSync(process.execPath, [LIFECYCLE, 'validate', '--list'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /^schemas:/m)
  assert.match(result.stdout, /^secrets:/m)
})
