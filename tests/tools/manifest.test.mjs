import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const VERSION = readFileSync(join(ROOT, 'VERSION'), 'utf8').trim()
const MANIFEST = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8'))
const README = readFileSync(join(ROOT, 'README.md'), 'utf8')
const CHANGELOG = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8')

test('VERSION, manifeste et README portent la meme version', () => {
  assert.equal(MANIFEST.version, VERSION)
  assert.match(README, new RegExp(`v${VERSION.replace(/\./g, '\\.')}`))
})

test('la derniere entree du changelog correspond a VERSION', () => {
  const heading = CHANGELOG.split(/\r?\n/).find((line) => line.startsWith('## '))
  assert.ok(heading, 'aucune entree de changelog')
  const match = /^## (\d+\.\d+\.\d+)/.exec(heading)
  assert.ok(match, `entree de changelog illisible: ${heading}`)
  assert.equal(match[1], VERSION)
})

test('les chemins du manifeste existent et le fournisseur est DeepSeek', () => {
  for (const [name, path] of Object.entries(MANIFEST.paths ?? {})) {
    assert.ok(existsSync(join(ROOT, path)), `chemin du manifeste absent: ${name} -> ${path}`)
  }
  assert.equal(MANIFEST.provider.anthropicBaseUrl, 'https://api.deepseek.com/anthropic')
  assert.ok(MANIFEST.platforms.includes('windows'))
  assert.ok(MANIFEST.platforms.includes('linux'))
})
