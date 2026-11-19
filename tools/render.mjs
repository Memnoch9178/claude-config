#!/usr/bin/env node
/**
 * Renderer du referentiel claude-config.
 *
 * Fusionne quatre couches de settings :
 *   base  <  profil  <  OS  <  machine
 *
 * Regles :
 *  - objets : fusion profonde ;
 *  - listes de chaines : union (dedoublonnee, ordre base -> machine) ;
 *  - autres listes : remplacement ;
 *  - scalaire modifie par une couche superieure : autorise seulement si la
 *    couche liste le chemin dans `$overrides`, sinon echec explicite ;
 *  - `null` declare dans `$overrides` : suppression de la cle ;
 *  - cles commencant par `$` : metadonnees, retirees de la sortie.
 *
 * Codes de sortie : 0 succes, 1 conflit ou derive, 2 usage ou configuration.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const DEFAULT_ROOT = resolve(HERE, '..')
const OS_NAMES = new Set(['windows', 'linux'])
const NAME_PATTERN = /^[a-z][a-z0-9-]{0,31}$/

function usage() {
  return [
    'usage: node tools/render.mjs --os <windows|linux> --profile <nom> [options]',
    '',
    '  --os <nom>        windows | linux (obligatoire)',
    '  --profile <nom>   profil dans core/settings/profiles (obligatoire)',
    '  --machine <nom>   surcharge machines/<nom>.json (facultatif)',
    '  --out <fichier>   ecrit le rendu ; sans cette option, sortie standard',
    '  --check           compare le rendu a --out sans ecrire ; 1 si derive',
    '  --root <dir>      racine du referentiel (tests)',
    '  --help            cette aide',
  ].join('\n')
}

function die(message, code = 2) {
  process.stderr.write(`render: ${message}\n`)
  process.exit(code)
}

function parseArgs(argv) {
  const parsed = {
    root: DEFAULT_ROOT,
    os: null,
    profile: null,
    machine: null,
    outFile: null,
    check: false,
    help: false,
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    switch (arg) {
      case '--help':
        parsed.help = true
        break
      case '--check':
        parsed.check = true
        break
      case '--root':
        parsed.root = resolve(argv[(index += 1)] ?? '')
        break
      case '--os':
        parsed.os = argv[(index += 1)]
        break
      case '--profile':
        parsed.profile = argv[(index += 1)]
        break
      case '--machine':
        parsed.machine = argv[(index += 1)]
        break
      case '--out':
        parsed.outFile = resolve(argv[(index += 1)] ?? '')
        break
      default:
        die(`argument inconnu: ${arg}`)
    }
  }
  return parsed
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right)
}

/**
 * Fusionne `overlay` dans `base`. `overrides` est l'ensemble des chemins que la
 * couche declare vouloir modifier. Les conflits sont accumules, pas leves.
 */
function merge(base, overlay, layer, overrides, conflicts, path = '') {
  const result = { ...base }
  for (const [key, value] of Object.entries(overlay)) {
    if (key.startsWith('$')) continue
    const where = path ? `${path}.${key}` : key
    if (!(key in result)) {
      result[key] = clone(value)
      continue
    }
    const current = result[key]
    if (isPlainObject(current) && isPlainObject(value)) {
      result[key] = merge(current, value, layer, overrides, conflicts, where)
      continue
    }
    if (
      Array.isArray(current) &&
      Array.isArray(value) &&
      current.every((item) => typeof item === 'string') &&
      value.every((item) => typeof item === 'string')
    ) {
      result[key] = [...new Set([...current, ...value])]
      continue
    }
    if (value === null) {
      if (overrides.has(where)) {
        delete result[key]
      } else {
        conflicts.push(`${where}: suppression demandee par ${layer} sans $overrides`)
      }
      continue
    }
    if (!sameValue(current, value)) {
      if (overrides.has(where)) {
        result[key] = clone(value)
      } else {
        conflicts.push(
          `${where}: ${JSON.stringify(current)} -> ${JSON.stringify(value)} (${layer}) sans $overrides`,
        )
      }
    }
  }
  return result
}

function sortValue(value) {
  if (Array.isArray(value)) return value.map(sortValue)
  if (isPlainObject(value)) {
    const sorted = {}
    for (const key of Object.keys(value).sort()) sorted[key] = sortValue(value[key])
    return sorted
  }
  return value
}

async function readLayer(path, label, required) {
  if (!existsSync(path)) {
    if (required) die(`couche ${label} introuvable: ${path}`)
    return null
  }
  const text = await readFile(path, 'utf8')
  let data
  try {
    data = JSON.parse(text)
  } catch (error) {
    die(`JSON invalide dans ${label} (${path}): ${error.message}`)
  }
  if (!isPlainObject(data)) die(`la couche ${label} doit etre un objet JSON: ${path}`)
  return data
}

async function writeAtomic(path, content) {
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.tmp-${process.pid}`
  await writeFile(temporary, content, 'utf8')
  try {
    await rename(temporary, path)
  } catch {
    try {
      await unlink(path)
    } catch {
      /* le fichier n'existait pas */
    }
    await rename(temporary, path)
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    process.stdout.write(`${usage()}\n`)
    return
  }
  if (!args.os || !OS_NAMES.has(args.os)) die('--os doit valoir windows ou linux')
  if (!args.profile || !NAME_PATTERN.test(args.profile)) die('--profile invalide')
  if (args.machine && !NAME_PATTERN.test(args.machine)) die('--machine invalide')
  if (args.check && !args.outFile) die('--check exige --out')

  const layers = [
    ['base', join(args.root, 'core', 'settings', 'base.json'), true],
    ['profil', join(args.root, 'core', 'settings', 'profiles', `${args.profile}.json`), true],
    ['os', join(args.root, 'os', args.os, 'settings.fragment.json'), true],
  ]
  if (args.machine) {
    layers.push(['machine', join(args.root, 'machines', `${args.machine}.json`), true])
  }

  let rendered = {}
  const conflicts = []
  for (const [label, path, required] of layers) {
    const layer = await readLayer(path, label, required)
    if (!layer) continue
    const overrides = new Set(Array.isArray(layer.$overrides) ? layer.$overrides : [])
    rendered = merge(rendered, layer, label, overrides, conflicts)
  }

  if (conflicts.length > 0) {
    for (const conflict of conflicts) process.stderr.write(`render: conflit ${conflict}\n`)
    die(`${conflicts.length} conflit(s) non declare(s) — ajouter le chemin dans $overrides de la couche concernee`, 1)
  }

  const content = `${JSON.stringify(sortValue(rendered), null, 2)}\n`

  if (args.check) {
    if (!existsSync(args.outFile)) die(`derive: ${args.outFile} absent`, 1)
    const current = await readFile(args.outFile, 'utf8')
    if (current !== content) die(`derive: ${args.outFile} differe du rendu`, 1)
    process.stdout.write(`conforme: ${args.outFile}\n`)
    return
  }

  if (args.outFile) {
    await writeAtomic(args.outFile, content)
    process.stdout.write(`ecrit: ${args.outFile}\n`)
    return
  }

  process.stdout.write(content)
}

await main()
