/**
 * Garde de non-regression de portabilite : les fichiers de premiere-partie
 * ne doivent contenir ni chemin de compte utilisateur, ni jeton inconnu.
 *
 * Exclus : core/skills (bundles tiers), docs (exemples historiques),
 * tests (fixtures volontairement Windows), .git et artefacts.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { PLACEHOLDER_NAMES } from '../../tools/lib/platform.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SCAN = [
  'core/CLAUDE.md',
  'core/settings',
  'core/hooks',
  'core/agents',
  'core/rules',
  'os',
  'machines',
  'tools',
]
const TEXT = /\.(?:md|json|mjs|js|sh|py|ya?ml|txt|ps1|cmd|bat)$/i
const SKIP = new Set(['.git', 'node_modules', '__pycache__'])

function walk(path) {
  const files = []
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue
    const full = join(path, entry.name)
    if (entry.isDirectory()) files.push(...walk(full))
    else if (entry.isFile() && TEXT.test(entry.name)) files.push(full)
  }
  return files
}

function firstPartyFiles() {
  const files = []
  for (const item of SCAN) {
    const full = join(ROOT, item)
    try {
      if (item.endsWith('.md')) files.push(full)
      else files.push(...walk(full))
    } catch {
      /* chemin absent : ignore */
    }
  }
  return files
}

test('aucun chemin de compte utilisateur dans les fichiers de premiere-partie', () => {
  const patterns = [
    /\bgeninasca\b/i,
    /\/home\/[A-Za-z0-9._-]+/,
    /\b[A-Za-z]:[\\/]Users[\\/][A-Za-z0-9._-]+/i,
  ]
  const hits = []
  for (const file of firstPartyFiles()) {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/)
    lines.forEach((line, index) => {
      for (const pattern of patterns) {
        if (pattern.test(line)) {
          hits.push(`${relative(ROOT, file)}:${index + 1}: ${line.trim().slice(0, 160)}`)
          break
        }
      }
    })
  }
  assert.deepEqual(hits, [], `chemins utilisateur detectes:\n${hits.join('\n')}`)
})

test('tous les jetons des modeles sont declares dans PLACEHOLDER_NAMES', () => {
  const known = new Set(PLACEHOLDER_NAMES)
  const unknown = []
  const templates = firstPartyFiles().filter((file) => {
    const path = relative(ROOT, file).replace(/\\/g, '/')
    return path === 'core/CLAUDE.md' || path.startsWith('core/settings/') || path.startsWith('os/') || path.startsWith('machines/')
  })
  for (const file of templates) {
    const text = readFileSync(file, 'utf8')
    for (const match of text.matchAll(/\{\{([A-Z][A-Z0-9_]*)\}\}/g)) {
      if (!known.has(match[1])) unknown.push(`${relative(ROOT, file)}: {{${match[1]}}}`)
    }
  }
  assert.deepEqual(unknown, [], `jetons inconnus:\n${unknown.join('\n')}`)
})

test('la couche machine reste exempte de nom de compte', () => {
  const machine = readFileSync(join(ROOT, 'machines', 'pc-guillaume.json'), 'utf8')
  assert.equal(/\bgeninasca\b/i.test(machine), false)
  assert.equal(/\/home\//.test(machine), false)
})
