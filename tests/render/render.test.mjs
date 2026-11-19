import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const FIXTURES = join(HERE, 'fixtures')
const RENDER = join(ROOT, 'tools', 'render.mjs')
const WINDOWS = ['--root', FIXTURES, '--os', 'windows']

function render(args) {
  return spawnSync(process.execPath, [RENDER, ...args], { encoding: 'utf8' })
}

test('fusion des quatre couches et union des listes', () => {
  const result = render([...WINDOWS, '--profile', 'developer', '--machine', 'testbox'])
  assert.equal(result.status, 0, result.stderr)
  const output = JSON.parse(result.stdout)
  assert.equal(output.model, 'profile-model')
  assert.deepEqual(output.permissions.allow, ['Read', 'Edit', 'Bash(git status)'])
  assert.deepEqual(output.permissions.deny, ['Read(.env)'])
  assert.deepEqual(output.statusLine, { command: 'x', padding: 0, type: 'command' })
  assert.deepEqual(output.env, { MACHINE: 'testbox', OS_TAG: 'windows' })
})

test('conflit de scalaire sans $overrides refuse', () => {
  const result = render([...WINDOWS, '--profile', 'minimal'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /model/)
  assert.match(result.stderr, /\$overrides/)
})

test('suppression declaree par $overrides', () => {
  const result = render([...WINDOWS, '--profile', 'remover'])
  assert.equal(result.status, 0, result.stderr)
  const output = JSON.parse(result.stdout)
  assert.equal('deny' in output.permissions, false)
})

test('sortie deterministe', () => {
  const first = render([...WINDOWS, '--profile', 'developer', '--machine', 'testbox'])
  const second = render([...WINDOWS, '--profile', 'developer', '--machine', 'testbox'])
  assert.equal(first.status, 0)
  assert.equal(first.stdout, second.stdout)
})

test('--check signale la conformite puis la derive', () => {
  const directory = mkdtempSync(join(tmpdir(), 'render-check-'))
  const target = join(directory, 'settings.json')
  const args = [...WINDOWS, '--profile', 'developer']

  assert.equal(render([...args, '--out', target]).status, 0)
  assert.equal(render([...args, '--out', target, '--check']).status, 0)

  const data = JSON.parse(readFileSync(target, 'utf8'))
  data.model = 'tampered'
  writeFileSync(target, `${JSON.stringify(data, null, 2)}\n`)
  assert.equal(render([...args, '--out', target, '--check']).status, 1)
})

test('couche OS absente refusee', () => {
  const result = render(['--root', FIXTURES, '--os', 'linux', '--profile', 'developer'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /introuvable/)
})

test('nom de profil invalide refuse', () => {
  const result = render([...WINDOWS, '--profile', '../../evil'])
  assert.equal(result.status, 2)
})
