import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const SMOKE = join(ROOT, 'tools', 'smoke.mjs')

test('--help affiche l usage sans erreur', () => {
  const result = spawnSync(process.execPath, [SMOKE, '--help'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /--live/)
  assert.match(result.stdout, /--model/)
})

test('la simulation imprime un corps valide sans appel reseau', () => {
  const result = spawnSync(process.execPath, [SMOKE], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)

  const data = JSON.parse(result.stdout)
  assert.equal(data.live, false)
  assert.match(data.url, /\/v1\/messages$/)
  assert.equal(data.body.tool_choice.type, 'auto', 'required renvoie 400 en mode reflexion')
  assert.equal(data.body.tools.length, 1)
  assert.ok(data.body.max_tokens > 0)
})
