#!/usr/bin/env node
/**
 * Porte de verification locale — equivalent executable de la CI.
 *
 *   node tools/verify.mjs           # execute schemas, tests, scan de secrets
 *   node tools/verify.mjs --list    # affiche les etapes sans rien executer
 *
 * Raison d'etre : les GitHub Actions sont desactivees au niveau du compte
 * (`actions/permissions/access` = `none`), donc le workflow ne demarre pas.
 * Cette porte produit la meme preuve, localement, sans dependre du reseau.
 *
 * Code de sortie : 0 si toutes les etapes passent, 1 sinon, 2 si une commande
 * est absente.
 */
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const PYTHON = process.platform === 'win32' ? 'python' : 'python3'

function findTests(directory) {
  const found = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) found.push(...findTests(path))
    else if (entry.name.endsWith('.test.mjs')) found.push(path)
  }
  return found.sort()
}

function buildSteps() {
  const tests = findTests(join(ROOT, 'tests'))
  return [
    {
      name: 'schemas',
      command: PYTHON,
      args: [join(ROOT, 'tests', 'schemas', 'validate.py')],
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

function main() {
  const steps = buildSteps()
  if (process.argv.includes('--list')) {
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
  return results.every((result) => result.status === 0) ? 0 : 1
}

process.exit(main())
