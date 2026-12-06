import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const WORKFLOW = readFileSync(join(ROOT, '.github', 'workflows', 'validate.yml'), 'utf8')

test('la CI couvre Linux et Windows avec des actions epinglees', () => {
  assert.match(WORKFLOW, /ubuntu-latest/)
  assert.match(WORKFLOW, /windows-latest/)
  const uses = [...WORKFLOW.matchAll(/uses:\s+([^\s#]+)/g)].map((match) => match[1])
  assert.ok(uses.length >= 3, 'trois actions attendues')
  for (const action of uses) {
    assert.match(action, /^[^@]+@[0-9a-f]{40}$/, `${action} doit etre epinglee par SHA`)
  }
  assert.match(WORKFLOW, /actions\/checkout@[0-9a-f]{40}/)
  assert.match(WORKFLOW, /actions\/setup-node@[0-9a-f]{40}/)
  assert.match(WORKFLOW, /actions\/setup-python@[0-9a-f]{40}/)
  assert.match(WORKFLOW, /workflow_dispatch:/)
  assert.match(WORKFLOW, /permissions:\s*\n\s*contents: read/)
  assert.match(WORKFLOW, /concurrency:/)
  assert.match(WORKFLOW, /timeout-minutes:\s*20/)
  assert.match(WORKFLOW, /persist-credentials:\s*false/)
})

test('la CI execute l audit, la porte unique et l inventaire', () => {
  assert.match(WORKFLOW, /node tools\/privilege-audit\.mjs/)
  assert.match(WORKFLOW, /node tools\/verify\.mjs/)
  assert.match(WORKFLOW, /node tools\/lifecycle\.mjs inventory/)
})

test('la CI ne declenche pas de contexte privilegie ni de secret', () => {
  assert.doesNotMatch(WORKFLOW, /pull_request_target/)
  assert.doesNotMatch(WORKFLOW, /secrets\./)
})
