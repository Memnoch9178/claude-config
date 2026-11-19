#!/usr/bin/env node
/**
 * Scan de secrets du referentiel.
 *
 * Ne compare que des motifs de valeur : un nom de variable n'est pas un
 * secret. N'imprime jamais la valeur detectee — seulement le fichier, la
 * ligne et le nom du motif.
 *
 * Options :
 *   --root <dir>   racine a scanner (defaut : racine du depot)
 *   --staged       ne scanne que les fichiers indexes (git diff --cached)
 *   --help         cette aide
 *
 * Exemption explicite : une ligne contenant « secret-scan:allow » est ignoree.
 * A reserver aux definitions de motifs et aux fixtures de test.
 *
 * Code de sortie : 0 aucun secret, 1 detection, 2 erreur d'usage.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const DEFAULT_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))

const SECRET_NAMES = [
  'ANTHROPIC_AUTH_TOKEN',
  'ANTHROPIC_API_KEY',
  'DEEPSEEK_API_KEY',
  'GH_TOKEN',
  'GITHUB_TOKEN',
  'NPM_TOKEN',
  'AWS_SECRET_ACCESS_KEY',
  'AZURE_CLIENT_SECRET',
]

const PATTERNS = [
  ['aws-access-key', /\bAKIA[0-9A-Z]{16}\b/g],
  ['github-token', /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g],
  ['sk-token', /\bsk-[A-Za-z0-9_-]{16,}\b/g],
  ['private-key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  [
    'named-secret',
    new RegExp(
      `\\b(?:${SECRET_NAMES.join('|')})\\b[^A-Za-z0-9]{0,4}[A-Za-z0-9_/+.-]{20,}`,
      'g',
    ),
  ],
]

const SKIP_DIRS = new Set(['.git', 'node_modules', '.venv', 'dist', 'build', 'coverage'])
const SKIP_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.ico',
  '.zip',
  '.gz',
  '.tar',
  '.pdf',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.woff',
  '.woff2',
  '.ttf',
  '.mp4',
  '.mov',
  '.webp',
  '.db',
  '.sqlite',
])
const ALLOW_MARKER = 'secret-scan:allow'

function usage() {
  return [
    'usage: node tools/secret-scan.mjs [--root <dir>] [--staged]',
    '',
    '  --root <dir>   racine a scanner (defaut : racine du depot)',
    '  --staged       ne scanne que les fichiers indexes',
    '  --help         cette aide',
  ].join('\n')
}

function parseArgs(argv) {
  const parsed = { root: DEFAULT_ROOT, staged: false, help: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help') parsed.help = true
    else if (arg === '--staged') parsed.staged = true
    else if (arg === '--root') parsed.root = resolve(argv[(index += 1)] ?? '')
    else {
      process.stderr.write(`secret-scan: argument inconnu: ${arg}\n`)
      process.exit(2)
    }
  }
  return parsed
}

function* walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue
      yield* walk(path)
      continue
    }
    if (entry.isFile() && !SKIP_EXTENSIONS.has(extname(entry.name).toLowerCase())) yield path
  }
}

function stagedFiles(root) {
  const output = execFileSync(
    'git',
    ['diff', '--cached', '--name-only', '--diff-filter=ACM'],
    { cwd: root, encoding: 'utf8' },
  )
  return output
    .split(/\r?\n/)
    .filter(Boolean)
    .map((name) => join(root, name))
}

function scanFile(path, root, findings) {
  let text
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    return
  }
  if (text.includes('\u0000')) return
  const label = relative(root, path).replace(/\\/g, '/')
  const lines = text.split(/\r?\n/)
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.includes(ALLOW_MARKER)) continue
    for (const [name, pattern] of PATTERNS) {
      pattern.lastIndex = 0
      if (pattern.test(line)) {
        findings.push(`${label}:${index + 1}: ${name}`)
        break
      }
    }
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    process.stdout.write(`${usage()}\n`)
    return 0
  }
  const files = args.staged ? stagedFiles(args.root) : [...walk(args.root)]
  const findings = []
  for (const file of files) scanFile(file, args.root, findings)

  if (findings.length > 0) {
    for (const finding of findings) process.stdout.write(`${finding}\n`)
    process.stdout.write(`secret-scan: ${findings.length} detection(s)\n`)
    return 1
  }
  process.stdout.write(`secret-scan: aucun secret dans ${files.length} fichier(s)\n`)
  return 0
}

process.exit(main())
