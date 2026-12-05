import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const SCAN = join(ROOT, 'tools', 'secret-scan.mjs')

const NAME = 'ANTHROPIC_AUTH_TOKEN'
const VALUE = 'abcdefghijklmnopqrstuvwx'

function scan(args) {
  return spawnSync(process.execPath, [SCAN, ...args], { encoding: 'utf8' })
}

function tempDir() {
  return mkdtempSync(join(tmpdir(), 'secret-scan-'))
}

test('le depot ne contient aucun secret', () => {
  const result = scan([])
  assert.equal(result.status, 0, result.stdout + result.stderr)
})

test('detecte une cle AWS sans imprimer la valeur', () => {
  const directory = tempDir()
  const fake = `${'AKIA'}${'ABCDEFGHIJKLMNOP'}`
  writeFileSync(join(directory, 'leak.txt'), `const key = "${fake}"\n`)
  const result = scan(['--root', directory])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /leak\.txt:1:/)
  assert.equal(result.stdout.includes(fake), false)
})

test('detecte une affectation de secret nommee', () => {
  const directory = tempDir()
  writeFileSync(join(directory, 'env.txt'), `${NAME}=${VALUE}\n`)
  const result = scan(['--root', directory])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /named-secret/)
})

test('une reference a une variable d environnement n est pas un secret', () => {
  const directory = tempDir()
  writeFileSync(
    join(directory, 'code.mjs'),
    `const token = process.env.${NAME} ?? process.env.${'ANTHROPIC_API_KEY'}\n`,
  )
  const result = scan(['--root', directory])
  assert.equal(result.status, 0, result.stdout)
})

test('la marque secret-scan:allow exempte une fixture sous tests/', () => {
  const directory = tempDir()
  mkdirSync(join(directory, 'tests'), { recursive: true })
  writeFileSync(
    join(directory, 'tests', 'ok.txt'),
    `${NAME}=${VALUE} // secret-scan:allow fixture de test\n`,
  )
  const result = scan(['--root', directory])
  assert.equal(result.status, 0, result.stdout)
})

test('la marque hors fixture ne neutralise pas la detection', () => {
  const directory = tempDir()
  writeFileSync(
    join(directory, 'leak.txt'),
    `${NAME}=${VALUE} // secret-scan:allow hors fixture\n`,
  )
  const result = scan(['--root', directory])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /leak\.txt:1: named-secret/)
  assert.equal(result.stdout.includes(VALUE), false)
})
