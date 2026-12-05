#!/usr/bin/env node
/**
 * Porte de verification locale — equivalent executable de la CI.
 *
 *   node tools/verify.mjs           # execute schemas, tests, scan de secrets
 *   node tools/verify.mjs --list    # affiche les etapes sans rien executer
 *
 * Interpreteur Python : CLAUDE_CONFIG_PYTHON, puis .venv du depot, puis
 * python3 (POSIX) / python (Windows). Si yaml et jsonschema manquent, l'etape
 * schemas echoue en code 2 avec un message de remediation.
 *
 * Raison d'etre : les GitHub Actions sont desactivees au niveau du compte
 * (`actions/permissions/access` = `none`), donc le workflow ne demarre pas.
 * Cette porte produit la meme preuve, localement, sans dependre du reseau.
 *
 * Code de sortie : 0 si toutes les etapes passent ; 1 si une etape echoue ;
 * 2 si une etape n'a pas pu tourner (commande absente ou dependances Python
 * manquantes).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')

export function resolvePython({ platform = process.platform, env = process.env, exists = existsSync, root = ROOT } = {}) {
  if (env.CLAUDE_CONFIG_PYTHON) return env.CLAUDE_CONFIG_PYTHON
  const venv =
    platform === 'win32'
      ? join(root, '.venv', 'Scripts', 'python.exe')
      : join(root, '.venv', 'bin', 'python')
  if (exists(venv)) return venv
  return platform === 'win32' ? 'python' : 'python3'
}

export function pythonHasDeps(command, { spawn = spawnSync } = {}) {
  const result = spawn(command, ['-c', 'import yaml, jsonschema'], { stdio: 'ignore' })
  return !result.error && result.status === 0
}

export function exitCode(results) {
  if (results.some((result) => result.status === 2)) return 2
  return results.every((result) => result.status === 0) ? 0 : 1
}

function findTests(directory) {
  const found = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) found.push(...findTests(path))
    else if (entry.name.endsWith('.test.mjs')) found.push(path)
  }
  return found.sort()
}

export function buildSteps(python = resolvePython()) {
  const tests = [
    ...findTests(join(ROOT, 'tests')),
    ...findTests(join(ROOT, 'plugins', 'gplms', 'tests')),
  ]
  return [
    {
      name: 'schemas',
      command: python,
      args: [join(ROOT, 'tests', 'schemas', 'validate.py')],
      check: () => pythonHasDeps(python),
    },
    {
      name: 'tests',
      command: process.execPath,
      args: ['--test', ...tests],
    },
    {
      name: 'secrets',
      command: process.execPath,
      args: [join(ROOT, 'tools', 'secret-scan.mjs')],
    },
  ]
}

export function main(argv = process.argv.slice(2)) {
  const steps = buildSteps()
  if (argv.includes('--list')) {
    for (const step of steps) {
      const shown = step.args
        .map((arg) => (arg.startsWith(ROOT) ? relative(ROOT, arg) : arg))
        .join(' ')
      process.stdout.write(`${step.name}: ${step.command} ${shown}\n`)
    }
    return 0
  }

  const results = []
  for (const step of steps) {
    process.stdout.write(`\n=== ${step.name} ===\n`)
    if (step.check && !step.check()) {
      process.stderr.write(
        `verify: dependances Python absentes pour ${step.command}\n` +
          '  attendu : yaml et jsonschema (requirements-dev.txt)\n' +
          '  remede : python3 -m venv .venv puis .venv/bin/python -m pip install -r requirements-dev.txt\n' +
          '           (Windows : .venv\\Scripts\\python -m pip install -r requirements-dev.txt)\n' +
          '  ou     : CLAUDE_CONFIG_PYTHON=<python> node tools/verify.mjs\n',
      )
      results.push({ name: step.name, status: 2 })
      continue
    }
    const result = spawnSync(step.command, step.args, { cwd: ROOT, stdio: 'inherit' })
    if (result.error && result.error.code === 'ENOENT') {
      process.stderr.write(`verify: commande absente pour ${step.name}: ${step.command}\n`)
      results.push({ name: step.name, status: 2 })
      continue
    }
    results.push({ name: step.name, status: result.status ?? 1 })
  }

  process.stdout.write('\n=== resume ===\n')
  for (const result of results) {
    process.stdout.write(`${result.status === 0 ? 'ok  ' : 'FAIL'} ${result.name} (${result.status})\n`)
  }
  return exitCode(results)
}

function isEntryPoint() {
  if (!process.argv[1]) return false
  try {
    const invoked = realpathSync(resolve(process.argv[1]))
    const self = realpathSync(fileURLToPath(import.meta.url))
    return process.platform === 'win32'
      ? invoked.toLowerCase() === self.toLowerCase()
      : invoked === self
  } catch {
    return false
  }
}

const invokedDirectly = import.meta.main ?? isEntryPoint()

if (invokedDirectly) process.exit(main())
