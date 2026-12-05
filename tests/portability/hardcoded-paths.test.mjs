import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const SOURCE_ROOTS = ['core', 'os', 'machines', 'tools', 'install']
const TEXT_EXTENSIONS = /\.(?:md|json|jsonc|mjs|js|cjs|sh|bash|ps1|ya?ml|py|toml|ini|cfg)$/i
const PATTERN = /(?:[A-Za-z]:[\\/]Users[\\/][^\s"'<>|]+|\/home\/[A-Za-z0-9._-]+\/|\/c\/Users\/[^\s"'<>|]+)/g

// Dette connue, à supprimer avec le rendu portable de CLAUDE.md et des hooks.
const ALLOWED = new Set([
  'core/CLAUDE.md',
  'machines/pc-guillaume.json',
  'core/hooks/no-script-edit.mjs',
])

function walk(directory, found = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.venv') continue
      walk(absolute, found)
    } else if (entry.isFile()) {
      found.push(absolute)
    }
  }
  return found
}

export function scanFile(absolute, relativePath) {
  const findings = []
  const lines = readFileSync(absolute, 'utf8').split(/\r?\n/)
  for (let index = 0; index < lines.length; index += 1) {
    PATTERN.lastIndex = 0
    let match
    while ((match = PATTERN.exec(lines[index])) !== null) {
      findings.push({ file: relativePath, line: index + 1, value: match[0] })
    }
  }
  return findings
}

export function scanRoot(root) {
  const findings = []
  for (const sourceRoot of SOURCE_ROOTS) {
    const directory = join(root, sourceRoot)
    let files
    try {
      files = walk(directory)
    } catch {
      continue
    }
    for (const absolute of files) {
      const relativePath = relative(root, absolute).replace(/\\/g, '/')
      if (!TEXT_EXTENSIONS.test(relativePath)) continue
      if (/\.test\.|(?:^|\/)fixtures?\//.test(relativePath)) continue
      if (statSync(absolute).size > 262144) continue
      findings.push(...scanFile(absolute, relativePath))
    }
  }
  return findings
}

test('aucun chemin utilisateur hors de la dette connue', () => {
  const findings = scanRoot(ROOT)
  const files = [...new Set(findings.map((finding) => finding.file))]
  const unexpected = files.filter((file) => !ALLOWED.has(file))
  assert.deepEqual(unexpected, [], `chemins utilisateur dans des fichiers non prevus: ${unexpected.join(', ')}`)
})

test('le scan detecte une violation dans un fichier temporaire', () => {
  const directory = mkdtempSync(join(tmpdir(), 'paths-'))
  const file = join(directory, 'sample.mjs')
  try {
    writeFileSync(file, "const p = 'C:/Users/alice/project'\n", 'utf8')
    const findings = scanFile(file, 'sample.mjs')
    assert.equal(findings.length, 1)
    assert.equal(findings[0].line, 1)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
