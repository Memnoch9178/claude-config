import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const VERIFY = join(ROOT, 'tools', 'verify.mjs')

test('--list decrit trois etapes et au moins treize fichiers de test', () => {
  const result = spawnSync(process.execPath, [VERIFY, '--list'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)

  const lines = result.stdout.trim().split(/\r?\n/)
  assert.equal(lines.length, 3)
  assert.match(lines[0], /^schemas:/)
  assert.match(lines[1], /^tests:/)
  assert.match(lines[2], /^secrets:/)

  const testFiles = (lines[1].match(/tests[\\/][^\s]+\.test\.mjs/g) ?? []).length
  assert.ok(testFiles >= 13, `fichiers de test trouves: ${testFiles}`)
})
