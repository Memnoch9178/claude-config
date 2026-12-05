#!/usr/bin/env node
/**
 * Sauvegarde et restauration de la base claude-mem.
 *
 *   node tools/mem-backup.mjs backup [--source <dir>] [--out <dir>]
 *   node tools/mem-backup.mjs check <dir-de-sauvegarde>
 *   node tools/mem-backup.mjs restore <dir-de-sauvegarde> --to <dir>
 *
 * Methode : copie des trois fichiers SQLite (db, -wal, -shm) prise d'un seul
 * tenant, puis manifeste SHA-256 ecrit en dernier. Une sauvegarde sans
 * manifeste est une sauvegarde incomplete : `check` la refuse.
 *
 * Limite declaree : la copie de fichiers est un instantane best-effort tant
 * que le worker claude-mem ecrit. Pour un instantane garanti coherent, arreter
 * le worker ou utiliser `sqlite3 .backup` (sqlite3 est absent de ce poste au
 * 2026-11-19).
 *
 * La restauration exige une cible explicite : elle ne vise jamais le
 * repertoire live par defaut.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const FILES = ['claude-mem.db', 'claude-mem.db-wal', 'claude-mem.db-shm']
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')

function usage() {
  return [
    'usage:',
    '  node tools/mem-backup.mjs backup [--source <dir>] [--out <dir>]',
    '  node tools/mem-backup.mjs check <dir-de-sauvegarde>',
    '  node tools/mem-backup.mjs restore <dir-de-sauvegarde> --to <dir>',
  ].join('\n')
}

function die(message, code = 2) {
  process.stderr.write(`mem-backup: ${message}\n`)
  process.exit(code)
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

function stamp() {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
}

function parseArgs(argv) {
  const [command, ...rest] = argv
  const parsed = { command, source: null, out: null, to: null, dir: null, help: false }
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index]
    if (arg === '--help' || arg === '-h') parsed.help = true
    else if (arg === '--source') parsed.source = resolve(rest[(index += 1)] ?? '')
    else if (arg === '--out') parsed.out = resolve(rest[(index += 1)] ?? '')
    else if (arg === '--to') parsed.to = resolve(rest[(index += 1)] ?? '')
    else if (arg.startsWith('-')) die(`argument inconnu: ${arg}`)
    else if (!parsed.dir) parsed.dir = resolve(arg)
    else die(`argument en trop: ${arg}`)
  }
  return parsed
}

async function backup(args) {
  const source = args.source ?? join(homedir(), '.claude-mem')
  const database = join(source, 'claude-mem.db')
  if (!existsSync(database)) die(`base absente: ${database}`)

  const outRoot = args.out ?? join(CLAUDE_DIR, 'backups', 'claude-mem')
  const destination = join(outRoot, stamp())
  if (existsSync(destination)) die(`destination deja existante: ${destination}`)
  await mkdir(destination, { recursive: true })

  const files = []
  for (const name of FILES) {
    const path = join(source, name)
    if (!existsSync(path)) continue
    const copy = join(destination, name)
    await copyFile(path, copy)
    files.push({ name, bytes: statSync(copy).size, sha256: sha256(copy) })
  }

  const manifest = {
    createdAt: new Date().toISOString(),
    source,
    method: 'file-copy',
    caveat:
      'Instantane best-effort tant que le worker claude-mem ecrit. Arreter le worker ou utiliser sqlite3 .backup pour une coherence garantie.',
    files,
  }
  await writeFile(join(destination, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  process.stdout.write(`sauvegarde: ${files.length} fichier(s) -> ${destination}\n`)
  return 0
}

async function readManifest(directory) {
  const path = join(directory, 'manifest.json')
  if (!existsSync(path)) die(`manifeste absent: ${path} (sauvegarde incomplete ?)`, 1)
  let manifest
  try {
    manifest = JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    die(`manifeste illisible: ${error.message}`, 1)
  }
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
    die('manifeste sans fichier', 1)
  }
  return manifest
}

async function verify(directory, manifest) {
  let invalid = 0
  for (const file of manifest.files) {
    const path = join(directory, file.name)
    if (!existsSync(path)) {
      process.stdout.write(`MANQUANT ${file.name}\n`)
      invalid += 1
      continue
    }
    if (sha256(path) !== file.sha256) {
      process.stdout.write(`ALTERE ${file.name}\n`)
      invalid += 1
    }
  }
  return invalid
}

async function check(args) {
  if (!args.dir) die('check exige un repertoire de sauvegarde')
  const manifest = await readManifest(args.dir)
  const invalid = await verify(args.dir, manifest)
  if (invalid > 0) {
    process.stdout.write(`check: ${invalid}/${manifest.files.length} fichier(s) invalide(s)\n`)
    return 1
  }
  process.stdout.write(`check: ${manifest.files.length}/${manifest.files.length} conforme(s)\n`)
  return 0
}

async function restore(args) {
  if (!args.dir) die('restore exige un repertoire de sauvegarde')
  if (!args.to) {
    die('restore exige --to : la restauration ne vise jamais le repertoire live par defaut', 2)
  }
  const manifest = await readManifest(args.dir)
  const invalid = await verify(args.dir, manifest)
  if (invalid > 0) die(`sauvegarde invalide (${invalid} fichier(s)) — restauration refusee`, 1)

  await mkdir(args.to, { recursive: true })
  for (const file of manifest.files) {
    await copyFile(join(args.dir, file.name), join(args.to, file.name))
  }
  process.stdout.write(`restaure: ${manifest.files.length} fichier(s) -> ${args.to}\n`)
  process.stdout.write(
    'rappel: restaurer une base live exige d arreter le worker claude-mem avant la copie.\n',
  )
  return 0
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help || !args.command) {
    process.stdout.write(`${usage()}\n`)
    return args.help ? 0 : 2
  }
  if (args.command === 'backup') return backup(args)
  if (args.command === 'check') return check(args)
  if (args.command === 'restore') return restore(args)
  die(`commande inconnue: ${args.command}`)
}

process.exit(await main())
