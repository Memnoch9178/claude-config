import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const WORKFLOW = readFileSync(join(ROOT, '.github', 'workflows', 'validate.yml'), 'utf8')

test('la CI couvre Linux et Windows', () => {
  assert.match(WORKFLOW, /ubuntu-latest/)
  assert.match(WORKFLOW, /windows-latest/)
  assert.match(WORKFLOW, /actions\/setup-node@v4/)
  assert.match(WORKFLOW, /actions\/setup-python@v5/)
  assert.match(WORKFLOW, /workflow_dispatch:/)
  assert.match(WORKFLOW, /permissions:\s*\n\s*contents: read/)
})

test('la CI execute la porte unique et l inventaire', () => {
  assert.match(WORKFLOW, /node tools\/verify\.mjs/)
  assert.match(WORKFLOW, /node tools\/lifecycle\.mjs inventory/)
})

test('la CI ne declenche pas de contexte privilegie ni de secret', () => {
  assert.doesNotMatch(WORKFLOW, /pull_request_target/)
  assert.doesNotMatch(WORKFLOW, /secrets\./)
})
