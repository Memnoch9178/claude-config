#!/usr/bin/env node
/**
 * Interface unique du cycle de vie du referentiel.
 *
 * Les commandes de validation, rendu, deploiement, sauvegarde et scan
 * delegent aux outils existants : aucune logique n'est dupliquee.
 *
 * Codes de sortie : ceux de l'outil delegue ; 2 pour une commande inconnue.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolvePaths } from './lib/environment.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')

const USAGE = `usage: node tools/lifecycle.mjs <commande> [options]

Commandes:
  doctor       diagnostic de l'environnement et de la cible
  inventory    inventaire machine-readable du referentiel
  status       etat du depot, de la cible et de la derive
  validate     execute tools/verify.mjs
  render       execute tools/render.mjs
  deploy       execute tools/deploy.mjs (simulation par defaut)
  undeploy     execute tools/undeploy.mjs (simulation par defaut)
  backup       execute tools/mem-backup.mjs backup
  restore      execute tools/mem-backup.mjs restore
  secret-scan  execute tools/secret-scan.mjs

Options communes a inventory/status : --repo <dir>, --target <dir>, --json
help         cette aide`

function runScript(script, args) {
  const result = spawnSync(process.execPath, [join(ROOT, script), ...args], { stdio: 'inherit' })
  if (result.error) {
    process.stderr.write(`lifecycle: ${result.error.message}\n`)
    return 2
  }
  return result.status ?? 1
}

function parseRepoArgs(rest) {
  const options = { repo: ROOT, target: null, json: false }
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index]
    if (arg === '--repo') options.repo = resolve(rest[(index += 1)] ?? '')
    else if (arg === '--target') options.target = resolve(rest[(index += 1)] ?? '')
    else if (arg === '--json') options.json = true
  }
  return options
}

function readText(file) {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

function readJson(file) {
  try {
    return JSON.parse(readText(file))
  } catch {
    return null
  }
}

function countFiles(directory, predicate) {
  try {
    return readdirSync(directory, { withFileTypes: true }).filter((entry) => entry.isFile() && predicate(entry.name)).length
  } catch {
    return 0
  }
}

function countDirectories(directory) {
  try {
    return readdirSync(directory, { withFileTypes: true }).filter((entry) => entry.isDirectory()).length
  } catch {
    return 0
  }
}

function countRecursive(directory, predicate) {
  let count = 0
  try {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) count += countRecursive(path, predicate)
      else if (entry.isFile() && predicate(entry.name)) count += 1
    }
  } catch {
    return count
  }
  return count
}

export function inventory(repoRoot = ROOT) {
  const manifest = readJson(join(repoRoot, 'manifest.json')) ?? {}
  const registry = readJson(join(repoRoot, 'core', 'mcp', 'registry.json')) ?? { servers: [] }
  const catalog = readJson(join(repoRoot, 'core', 'models', 'catalog.json')) ?? { models: [] }
  return {
    version: readText(join(repoRoot, 'VERSION')).trim(),
    manifestVersion: manifest.version ?? null,
    provider: manifest.provider ?? null,
    platforms: manifest.platforms ?? [],
    counts: {
      rules: countFiles(join(repoRoot, 'core', 'rules'), (name) => name.endsWith('.md') && name !== 'README.md'),
      agents: countFiles(join(repoRoot, 'core', 'agents'), (name) => name.endsWith('.md') && name !== 'README.md'),
      skills: countDirectories(join(repoRoot, 'core', 'skills')),
      hooks: countFiles(join(repoRoot, 'core', 'hooks'), (name) => name.endsWith('.mjs') && !name.endsWith('.test.mjs')),
      mcpServers: (registry.servers ?? []).length,
      models: (catalog.models ?? []).length,
      profiles: countFiles(join(repoRoot, 'core', 'settings', 'profiles'), (name) => name.endsWith('.json')),
      osFragments: countDirectories(join(repoRoot, 'os')),
      tests: countRecursive(join(repoRoot, 'tests'), (name) => name.endsWith('.test.mjs')),
      docs: countRecursive(join(repoRoot, 'docs'), (name) => name.endsWith('.md')),
    },
  }
}

export function status(repoRoot = ROOT, target = null) {
  const git = (args) => spawnSync('git', ['-C', repoRoot, ...args], { encoding: 'utf8' })
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD'])
  const commit = git(['rev-parse', '--short=12', 'HEAD'])
  const dirty = git(['status', '--porcelain'])
  const version = readText(join(repoRoot, 'VERSION')).trim()
  const targetDir = target ?? resolvePaths().configRoot
  const manifest = readJson(join(targetDir, 'settings.deploy-manifest.json'))
  return {
    repo: {
      root: repoRoot,
      version,
      manifestVersion: readJson(join(repoRoot, 'manifest.json'))?.version ?? null,
      branch: branch.status === 0 ? branch.stdout.trim() : null,
      commit: commit.status === 0 ? commit.stdout.trim() : null,
      dirty: dirty.status === 0 && dirty.stdout.trim().length > 0,
    },
    target: {
      dir: targetDir,
      deployedVersion: manifest?.version ?? null,
      os: manifest?.os ?? null,
      profile: manifest?.profile ?? null,
      exists: Boolean(manifest),
    },
    drift: !manifest || manifest.version !== version,
  }
}

function printStatus(data) {
  process.stdout.write('claude-config status\n')
  process.stdout.write(`depot:  v${data.repo.version} (${data.repo.branch ?? '?'} @ ${data.repo.commit ?? '?'}, ${data.repo.dirty ? 'sale' : 'propre'})\n`)
  process.stdout.write(`cible:  ${data.target.dir}\n`)
  process.stdout.write(`deploye: ${data.target.deployedVersion ? `v${data.target.deployedVersion} (${data.target.os ?? '?'}/${data.target.profile ?? '?'})` : 'aucun manifeste'}\n`)
  process.stdout.write(`derive: ${data.drift ? 'oui' : 'non'}\n`)
}

export function main(argv = process.argv.slice(2)) {
  const [command = '', ...rest] = argv
  switch (command) {
    case 'help':
    case '--help':
    case '-h':
      process.stdout.write(`${USAGE}\n`)
      return 0
    case 'doctor':
      return runScript('tools/doctor.mjs', rest)
    case 'validate':
      return runScript('tools/verify.mjs', rest)
    case 'render':
      return runScript('tools/render.mjs', rest)
    case 'deploy':
      return runScript('tools/deploy.mjs', rest)
    case 'undeploy':
      return runScript('tools/undeploy.mjs', rest)
    case 'secret-scan':
      return runScript('tools/secret-scan.mjs', rest)
    case 'backup':
    case 'restore':
      return runScript('tools/mem-backup.mjs', [command, ...rest])
    case 'inventory': {
      const options = parseRepoArgs(rest)
      process.stdout.write(`${JSON.stringify(inventory(options.repo), null, 2)}\n`)
      return 0
    }
    case 'status': {
      const options = parseRepoArgs(rest)
      const data = status(options.repo, options.target)
      if (options.json) process.stdout.write(`${JSON.stringify(data, null, 2)}\n`)
      else printStatus(data)
      return 0
    }
    default:
      process.stderr.write(`lifecycle: commande inconnue: ${command || '(vide)'}\n${USAGE}\n`)
      return 2
  }
}

if (import.meta.main) process.exit(main(process.argv.slice(2)))
