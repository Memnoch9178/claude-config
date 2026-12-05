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
 * Codes de sortie du CLI : 0 succes, 1 conflit ou derive, 2 usage/configuration.
 * En bibliotheque, les echecs levent RenderError avec `code` et `details`.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolvePlatform, runtimeOs } from './lib/platform.mjs'
import { assertNoPlaceholders, renderValue } from './lib/template.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
export const DEFAULT_ROOT = resolve(HERE, '..')
const OS_NAMES = new Set(['windows', 'linux'])
const NAME_PATTERN = /^[a-z][a-z0-9-]{0,31}$/

export class RenderError extends Error {
  constructor(message, code = 2, details = []) {
    super(message)
    this.name = 'RenderError'
    this.code = code
    this.details = details
  }
}

export function usage() {
  return [
    'usage: node tools/render.mjs --os <windows|linux> --profile <nom> [options]',
    '',
    '  --os <nom>        windows | linux (obligatoire)',
    '  --profile <nom>   profil dans core/settings/profiles (obligatoire)',
    '  --machine <nom>   surcharge machines/<nom>.json (facultatif)',
    '  --out <fichier>   ecrit le rendu ; sans cette option, sortie standard',
    '  --check           compare le rendu a --out sans ecrire ; 1 si derive',
    '  --root <dir>      racine du referentiel (tests)',
    '  --home <dir>      surcharge du repertoire personnel (rendu croise)',
    '  --claude-dir <d>  surcharge de ~/.claude (rendu croise)',
    '  --projects-root <d> surcharge de la racine des projets',
    '  --temp <dir>      surcharge du repertoire temporaire',
    '  --node <fichier>  surcharge de l executable node',
    '  --bash <fichier>  surcharge de l executable bash',
    '  --python <nom>    surcharge de l interpreteur python',
    '  --arch <nom>      surcharge de l architecture',
    '  --help            cette aide',
  ].join('\n')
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

function merge(base, overlay, layer, overrides, conflicts, path = '') {
  const result = { ...base }
  for (const [key, value] of Object.entries(overlay)) {
    // `$schema` est une cle legitime du fichier final ; les autres cles `$`
    // sont des metadonnees du renderer.
    if (key.startsWith('$') && key !== '$schema') continue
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
    // Les hooks d'un meme evenement se composent entre couches : une couche
    // machine ajoute son groupe sans effacer les garde-fous de base.
    if (Array.isArray(current) && Array.isArray(value) && where.startsWith('hooks.')) {
      // `$overrides` permet a une couche de REMPLACER un evenement de hook ;
      // sans declaration, les groupes s'ajoutent (la machine complete la base).
      if (overrides.has(where)) {
        result[key] = clone(value)
        continue
      }
      const merged = [...current]
      for (const item of value) {
        if (!merged.some((existing) => sameValue(existing, item))) merged.push(clone(item))
      }
      result[key] = merged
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

export function sortValue(value) {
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
    if (required) throw new RenderError(`couche ${label} introuvable: ${path}`, 2)
    return null
  }
  const text = (await readFile(path, 'utf8')).replace(/^﻿/, '')
  let data
  try {
    data = JSON.parse(text)
  } catch (error) {
    throw new RenderError(`JSON invalide dans ${label} (${path}): ${error.message}`, 2)
  }
  if (!isPlainObject(data)) {
    throw new RenderError(`la couche ${label} doit etre un objet JSON: ${path}`, 2)
  }
  return data
}

/**
 * Produit le contenu de settings.json pour une combinaison donnee.
 *
 * Les jetons `{{NOM}}` des couches sont resolus avec le contexte du poste.
 * La couche machine peut porter un bloc `$platform` (metadonnees retirees de
 * la sortie) : `home`, `claudeDir`, `projectsRoot`, `tempDir`, `node`, `bash`,
 * `python`, `arch`. Il sert aux chemins propres au poste sans les coder en dur.
 *
 * @returns {Promise<{content: string, value: object, platform: object}>}
 */
export async function renderSettings({
  root = DEFAULT_ROOT,
  os,
  profile,
  machine = null,
  overrides = {},
  env = process.env,
  runtime = runtimeOs(),
  detect,
}) {
  if (!os || !OS_NAMES.has(os)) throw new RenderError('--os doit valoir windows ou linux', 2)
  if (!profile || !NAME_PATTERN.test(profile)) throw new RenderError('--profile invalide', 2)
  if (machine && !NAME_PATTERN.test(machine)) throw new RenderError('--machine invalide', 2)

  const layers = [
    ['base', join(root, 'core', 'settings', 'base.json'), true],
    ['profil', join(root, 'core', 'settings', 'profiles', `${profile}.json`), true],
    ['os', join(root, 'os', os, 'settings.fragment.json'), true],
  ]
  if (machine) layers.push(['machine', join(root, 'machines', `${machine}.json`), true])

  let rendered = {}
  let machineLayer = null
  const conflicts = []
  for (const [label, path, required] of layers) {
    const layer = await readLayer(path, label, required)
    if (!layer) continue
    if (label === 'machine') machineLayer = layer
    const overrides = new Set(Array.isArray(layer.$overrides) ? layer.$overrides : [])
    rendered = merge(rendered, layer, label, overrides, conflicts)
  }

  if (conflicts.length > 0) {
    throw new RenderError(
      `${conflicts.length} conflit(s) non declare(s) — ajouter le chemin dans $overrides de la couche concernee`,
      1,
      conflicts,
    )
  }

  const machinePlatform =
    machineLayer?.$platform && typeof machineLayer.$platform === 'object' ? machineLayer.$platform : {}
  const platform = resolvePlatform({
    os,
    root,
    env,
    runtime,
    overrides: { ...machinePlatform, ...overrides },
    detect: detect ?? os === runtime,
  })

  const sorted = sortValue(rendered)
  const resolved = renderValue(sorted, platform.values, { source: `settings ${os}/${profile}` })
  assertNoPlaceholders(resolved, { source: `settings ${os}/${profile}` })
  return { content: `${JSON.stringify(resolved, null, 2)}\n`, value: resolved, platform }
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

function parseArgs(argv) {
  const parsed = {
    root: DEFAULT_ROOT,
    os: null,
    profile: null,
    machine: null,
    outFile: null,
    check: false,
    overrides: {},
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
      case '--home':
        parsed.overrides.home = argv[(index += 1)]
        break
      case '--claude-dir':
        parsed.overrides.claudeDir = argv[(index += 1)]
        break
      case '--projects-root':
        parsed.overrides.projectsRoot = argv[(index += 1)]
        break
      case '--temp':
        parsed.overrides.tempDir = argv[(index += 1)]
        break
      case '--node':
        parsed.overrides.node = argv[(index += 1)]
        break
      case '--bash':
        parsed.overrides.bash = argv[(index += 1)]
        break
      case '--python':
        parsed.overrides.python = argv[(index += 1)]
        break
      case '--arch':
        parsed.overrides.arch = argv[(index += 1)]
        break
      case '--out':
        parsed.outFile = resolve(argv[(index += 1)] ?? '')
        break
      default:
        throw new RenderError(`argument inconnu: ${arg}`, 2)
    }
  }
  return parsed
}

async function main() {
  let args
  try {
    args = parseArgs(process.argv.slice(2))
    if (args.help) {
      process.stdout.write(`${usage()}\n`)
      return
    }
    if (args.check && !args.outFile) throw new RenderError('--check exige --out', 2)

    // Un rendu croise ne peut pas emprunter les chemins du poste qui rend :
    // chaque valeur dependante de la plateforme doit etre fournie.
    if (args.os && args.os !== runtimeOs()) {
      const required = [
        ['home', '--home'],
        ['claudeDir', '--claude-dir'],
        ['projectsRoot', '--projects-root'],
        ['tempDir', '--temp'],
        ['node', '--node'],
        ['bash', '--bash'],
        ['python', '--python'],
      ]
      const missing = required.filter(([key]) => !args.overrides[key]).map(([, flag]) => flag)
      if (missing.length > 0) {
        throw new RenderError(
          `rendu ${args.os} depuis ${runtimeOs()} : fournir ${missing.join(', ')}`,
          2,
        )
      }
    }

    const { content } = await renderSettings(args)

    if (args.check) {
      if (!existsSync(args.outFile)) throw new RenderError(`derive: ${args.outFile} absent`, 1)
      const current = await readFile(args.outFile, 'utf8')
      if (current !== content) throw new RenderError(`derive: ${args.outFile} differe du rendu`, 1)
      process.stdout.write(`conforme: ${args.outFile}\n`)
      return
    }

    if (args.outFile) {
      await writeAtomic(args.outFile, content)
      process.stdout.write(`ecrit: ${args.outFile}\n`)
      return
    }

    process.stdout.write(content)
  } catch (error) {
    if (error instanceof RenderError) {
      for (const detail of error.details) process.stderr.write(`render: conflit ${detail}\n`)
      process.stderr.write(`render: ${error.message}\n`)
      process.exit(error.code)
    }
    process.stderr.write(`render: ${error.message}\n`)
    process.exit(2)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  await main()
}
