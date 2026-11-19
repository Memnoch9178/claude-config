import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const MODELS = join(ROOT, 'tools', 'models.mjs')
const FIXTURE = join(HERE, 'fixtures', 'models-response.json')

function run(args, options = {}) {
  return spawnSync(process.execPath, [MODELS, ...args], {
    encoding: 'utf8',
    ...options,
  })
}

function tempFile(name) {
  return join(mkdtempSync(join(tmpdir(), 'models-')), name)
}

test('mappe la reponse documentee vers le format CT-04', () => {
  const out = tempFile('catalog.json')
  const result = run(['--fixture', FIXTURE, '--out', out])
  assert.equal(result.status, 0, result.stderr)

  const catalog = JSON.parse(readFileSync(out, 'utf8'))
  assert.equal(catalog.models.length, 2)
  assert.equal(catalog.ttlSeconds, 86400)
  assert.match(catalog.source, /\/models$/)

  const flash = catalog.models.find((model) => model.id === 'deepseek-flash')
  assert.equal(flash.contextWindow, 1048576)
  assert.equal(flash.maxOutputTokens, 393216)
  assert.deepEqual(flash.inputModalities, ['text', 'image'])
  assert.deepEqual(flash.effort.supportedLevels, ['low', 'high', 'max'])
  assert.equal(flash.effort.defaultLevel, 'high')
  assert.equal(flash.deprecated, false)

  const pro = catalog.models.find((model) => model.id === 'deepseek-v4-pro')
  assert.deepEqual(pro.inputModalities, ['text'])
})

test('trie les modeles par identifiant', () => {
  const out = tempFile('catalog.json')
  assert.equal(run(['--fixture', FIXTURE, '--out', out]).status, 0)
  const catalog = JSON.parse(readFileSync(out, 'utf8'))
  const ids = catalog.models.map((model) => model.id)
  assert.deepEqual(ids, [...ids].sort())
})

test('refuse une reponse a champ manquant au lieu d inventer', () => {
  const broken = tempFile('broken.json')
  writeFileSync(
    broken,
    JSON.stringify({
      data: [
        {
          id: 'x',
          max_output_tokens: 1,
          input_modalities: ['text'],
          effort: { supported_levels: ['high'], default_level: 'high' },
        },
      ],
    }),
  )
  const result = run(['--fixture', broken, '--out', tempFile('out.json')])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /context_window/)
})

test('exige un jeton hors mode fixture', () => {
  const env = { ...process.env }
  delete env.ANTHROPIC_AUTH_TOKEN
  delete env.ANTHROPIC_API_KEY
  const result = run(['--out', tempFile('out.json')], { env })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /jeton absent/)
})

test('refuse une base URL non http', () => {
  const result = run(['--fixture', FIXTURE, '--out', tempFile('c.json'), '--base-url', 'file:///x'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /protocole refuse/)
})
