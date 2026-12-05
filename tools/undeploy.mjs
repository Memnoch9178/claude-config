#!/usr/bin/env node
/**
 * Désinstallation ciblée des fichiers listés dans settings.deploy-manifest.json.
 *
 *   node tools/undeploy.mjs --target <dir> [--check|--apply|--restore] [--json]
 *
 * Le manifeste est produit par deploy.mjs (ou par l'UI). Seuls les fichiers
 * explicitement listés sont retirés ; le manifeste est supprimé en dernier.
 * `--restore` remet les sauvegardes d'avant déploiement en place et retire les
 * fichiers qui n'existaient pas. Aucun répertoire n'est supprimé et aucun
 * chemin hors cible n'est accepté.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, unlinkSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'

function usage() {
  return [
    'usage: node tools/undeploy.mjs --target <dir> [options]',
    '',
    '  --target <dir>    cible contenant settings.deploy-manifest.json',
    '  --manifest <f>    manifeste explicite (defaut : cible/settings.deploy-manifest.json)',
    '  --check           liste les fichiers sans ecrire',
    '  --apply           retire les fichiers listes puis le manifeste',
    '  --restore         restaure les sauvegardes et retire les nouveaux fichiers',
    '  --json            sortie JSON',
    '  --help            cette aide',
  ].join('\n')
}

function fail(message, code = 2) {
  process.stderr.write(`undeploy: ${message}\n`)
  process.exit(code)
}

function parseArgs(argv) {
  const parsed = {
    target: null,
    manifest: null,
    check: false,
    apply: false,
    restore: false,
    json: false,
    help: false,
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help') parsed.help = true
    else if (arg === '--target') parsed.target = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--manifest') parsed.manifest = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--check') parsed.check = true
    else if (arg === '--apply') parsed.apply = true
    else if (arg === '--restore') parsed.restore = true
    else if (arg === '--json') parsed.json = true
    else fail(`argument inconnu: ${arg}`)
  }
  return parsed
}

function safePath(target, value) {
  if (typeof value !== 'string' || value === '') throw new Error('chemin de manifeste absent')
  const normalized = value.replace(/\\/g, '/')
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
    throw new Error(`chemin absolu refuse: ${value}`)
  }
  const parts = normalized.split('/')
  if (parts.some((part) => part === '' || part === '.' || part === '..' || /[. ]$/.test(part))) {
    throw new Error(`chemin non confine: ${value}`)
  }
  if (parts.some((part) => /[<>:"|?*\u0000-\u001f]/.test(part))) {
    throw new Error(`caractere interdit: ${value}`)
  }
  const absolute = resolve(target, normalized)
  const rel = relative(target, absolute)
  if (rel.startsWith('..') || isAbsolute(rel)) throw new Error(`chemin hors cible: ${value}`)
  return absolute
}

const args = parseArgs(process.argv.slice(2))
if (args.help) {
  process.stdout.write(`${usage()}\n`)
  process.exit(0)
}
if (!args.target) fail('--target est obligatoire')
if (args.check && (args.apply || args.restore)) fail('--check est exclusif avec --apply et --restore')
if (args.apply && args.restore) fail('--apply et --restore sont exclusifs')

const manifestPath = args.manifest ?? join(args.target, 'settings.deploy-manifest.json')
if (!existsSync(manifestPath)) fail(`manifeste absent: ${manifestPath}`)

let manifest
try {
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
} catch (error) {
  fail(`manifeste illisible: ${error.message}`)
}
if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
  fail('manifeste sans liste files : refus de desinstallation')
}

let files
try {
  files = manifest.files.map((entry) => {
    if (!entry || typeof entry !== 'object') throw new Error('entree de manifeste invalide')
    const backupValue =
      entry.path === 'settings.json' ? (entry.backup ?? manifest.backup) : entry.backup
    return {
      path: entry.path,
      absolute: safePath(args.target, entry.path),
      backup: backupValue ? safePath(args.target, backupValue) : null,
      kind: entry.kind ?? 'file',
    }
  })
} catch (error) {
  fail(error.message)
}

const report = files.map((entry) => ({
  path: entry.path,
  kind: entry.kind,
  exists: existsSync(entry.absolute),
  backup: entry.backup ? relative(args.target, entry.backup).replace(/\\/g, '/') : null,
  restorable: entry.backup ? existsSync(entry.backup) : true,
}))
const existing = files.filter((entry) => existsSync(entry.absolute))

if (args.check || (!args.apply && !args.restore)) {
  if (args.json) {
    process.stdout.write(`${JSON.stringify({ target: args.target, manifest: manifestPath, files: report, apply: false }, null, 2)}\n`)
  } else {
    for (const entry of report) {
      process.stdout.write(`${entry.exists ? 'present' : 'absent '} ${entry.path}\n`)
    }
    process.stdout.write(
      `simulation: ${existing.length}/${report.length} fichier(s) seraient retires; ajouter --apply\n`,
    )
  }
  process.exit(0)
}

let removed = 0
let restored = 0
let targetReal
try {
  targetReal = realpathSync(args.target)
} catch (error) {
  fail(`cible illisible: ${error.message}`)
}

if (args.restore) {
  const missing = files.filter((entry) => entry.backup && !existsSync(entry.backup))
  if (missing.length > 0) {
    fail(`sauvegarde manquante: ${missing.map((entry) => entry.path).join(', ')}`)
  }
  for (const entry of files) {
    if (!entry.backup && !existsSync(entry.absolute)) continue
    const parent = dirname(entry.absolute)
    if (existsSync(parent)) {
      const parentReal = realpathSync(parent)
      const parentRelative = relative(targetReal, parentReal)
      if (parentRelative.startsWith('..') || isAbsolute(parentRelative)) {
        fail(`chemin hors cible (lien): ${entry.path}`)
      }
    }
    if (entry.backup) {
      const backupParent = dirname(entry.backup)
      const backupParentReal = realpathSync(backupParent)
      const backupRelative = relative(targetReal, backupParentReal)
      if (backupRelative.startsWith('..') || isAbsolute(backupRelative)) {
        fail(`sauvegarde hors cible (lien): ${entry.path}`)
      }
    }
  }
  for (const entry of files) {
    try {
      if (entry.backup) {
        mkdirSync(dirname(entry.absolute), { recursive: true })
        copyFileSync(entry.backup, entry.absolute)
        unlinkSync(entry.backup)
        restored += 1
      } else if (existsSync(entry.absolute)) {
        unlinkSync(entry.absolute)
        removed += 1
      }
    } catch (error) {
      fail(`restauration impossible ${entry.path}: ${error.message}`)
    }
  }
  try {
    unlinkSync(manifestPath)
  } catch (error) {
    fail(`manifeste non supprime: ${error.message}`)
  }
  if (args.json) {
    process.stdout.write(
      `${JSON.stringify({ target: args.target, restored, removed, files: report }, null, 2)}\n`,
    )
  } else {
    process.stdout.write(
      `restaure: ${restored} fichier(s), ${removed} nouveau(x) retire(s), manifeste retire\n`,
    )
  }
  process.exit(0)
}

for (const entry of existing) {
  try {
    const parentReal = realpathSync(dirname(entry.absolute))
    const parentRelative = relative(targetReal, parentReal)
    if (parentRelative.startsWith('..') || isAbsolute(parentRelative)) {
      fail(`chemin hors cible (lien): ${entry.path}`)
    }
    unlinkSync(entry.absolute)
    removed += 1
  } catch (error) {
    fail(`suppression impossible ${entry.path}: ${error.message}`)
  }
}
try {
  unlinkSync(manifestPath)
} catch (error) {
  fail(`manifeste non supprime: ${error.message}`)
}
if (args.json) {
  process.stdout.write(`${JSON.stringify({ target: args.target, removed, files: report }, null, 2)}\n`)
} else {
  process.stdout.write(`desinstalle: ${removed} fichier(s), manifeste retire\n`)
}
