import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const HOOK = join(ROOT, 'core', 'hooks', 'secret-scan.mjs')

const NAME = 'ANTHROPIC_AUTH_TOKEN'
const VALUE = 'abcdefghijklmnopqrstuvwx'

function run(input) {
  return spawnSync(process.execPath, [HOOK], {
    input: typeof input === 'string' ? input : JSON.stringify(input),
    encoding: 'utf8',
  })
}

function writeHook(content, filePath = 'x.txt') {
  return {
    hook_event_name: 'PreToolUse',
    tool_name: 'Write',
    tool_input: { file_path: filePath, content },
  }
}

function decision(result) {
  const text = result.stdout.trim()
  if (!text) return null
  return JSON.parse(text).hookSpecificOutput.permissionDecision
}

test('laisse passer un contenu ordinaire', () => {
  const result = run(writeHook('const total = 1 + 1\n'))
  assert.equal(result.status, 0)
  assert.equal(decision(result), null)
})

test('refuse une affectation de secret sans imprimer la valeur', () => {
  const result = run(writeHook(`${NAME}=${VALUE}\n`))
  assert.equal(decision(result), 'deny')
  assert.equal(result.stdout.includes(VALUE), false)
  assert.match(result.stdout, /named-secret/)
})

test('refuse une cle privee', () => {
  const header = `-----BEGIN ${'RSA'} PRIVATE KEY-----`
  const result = run(writeHook(`${header}\nMIIE...\n`))
  assert.equal(decision(result), 'deny')
  assert.equal(result.stdout.includes(header), false)
})

test('la marque secret-scan:allow exempte une fixture sous tests/', () => {
  const result = run(
    writeHook(`${NAME}=${VALUE} // secret-scan:allow fixture\n`, 'tests/fixture.md'),
  )
  assert.equal(decision(result), null)
})

test('la marque hors fixture ne neutralise pas la detection', () => {
  const result = run(
    writeHook(`${NAME}=${VALUE} // secret-scan:allow hors fixture\n`, 'src/config.mjs'),
  )
  assert.equal(decision(result), 'deny')
  assert.equal(result.stdout.includes(VALUE), false)
})

test('inspecte le new_string d une edition', () => {
  const result = run({
    hook_event_name: 'PreToolUse',
    tool_name: 'Edit',
    tool_input: { file_path: 'x.txt', old_string: 'a', new_string: `${NAME}=${VALUE}` },
  })
  assert.equal(decision(result), 'deny')
})

test('tolere un BOM en tete de flux', () => {
  const result = run(`﻿${JSON.stringify(writeHook(`${NAME}=${VALUE}`))}`)
  assert.equal(decision(result), 'deny')
})

test('echec ferme sur entree illisible', () => {
  const result = run('{')
  assert.equal(decision(result), 'deny')
  assert.match(result.stdout, /echec ferme/)
})
