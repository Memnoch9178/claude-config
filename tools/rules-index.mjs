#!/usr/bin/env node
/**
 * Index structurel des modules de regles.
 *
 * Extrait de chaque fichier son titre, ses sections (`##`), ses libelles en
 * gras et sa taille, puis signale les intitules qui apparaissent dans
 * plusieurs fichiers. C'est un
 * signal de recouvrement structurel, PAS une detection de contradiction
 * semantique : deux sections de meme nom peuvent dire des choses differentes,
 * et deux regles contradictoires peuvent porter des titres distincts. La revue
 * semantique reste manuelle.
 *
 * Options :
 *   --root <dir>   racine du referentiel (defaut : racine du depot)
 *   --out <file>   ecrit l'index JSON ; sans option, sortie standard
 *   --help
 *
 * Codes de sortie : 0 succes, 2 usage ou fichier illisible.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const DEFAULT_ROOT = resolve(HERE, '..')

function usage() {
  return [
    'usage: node tools/rules-index.mjs [--root <dir>] [--out <file>]',
    '',
    '  --root <dir>   racine du referentiel',
    '  --out <file>   ecrit l index JSON (sinon sortie standard)',
    '  --help         cette aide',
  ].join('\n')
}

function normalize(heading) {
  return heading
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function parseArgs(argv) {
  const parsed = { root: DEFAULT_ROOT, out: null, help: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help') parsed.help = true
    else if (arg === '--root') parsed.root = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--out') parsed.out = resolve(argv[(index += 1)] ?? '')
    else {
      process.stderr.write(`rules-index: argument inconnu: ${arg}\n`)
      process.exit(2)
    }
  }
  return parsed
}

function buildIndex(root) {
  const directory = join(root, 'core', 'rules')
  const files = readdirSync(directory)
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .sort()

  const rules = []
  const byHeading = new Map()
  const byLabel = new Map()

  for (const file of files) {
    const text = readFileSync(join(directory, file), 'utf8')
    const lines = text.split(/\r?\n/)
    const titleLine = lines.find((line) => /^#\s+/.test(line))
    const title = titleLine ? titleLine.replace(/^#\s+/, '').trim() : file
    const headings = lines
      .filter((line) => /^##\s+/.test(line))
      .map((line) => line.replace(/^##\s+/, '').trim())
    const labels = lines
      .map((line) => line.match(/^\*\*([^*]{3,80})\*\*/))
      .filter(Boolean)
      .map((match) => match[1].replace(/[:\s]+$/, '').trim())

    rules.push({
      file,
      title,
      bytes: Buffer.byteLength(text, 'utf8'),
      headings,
      labels,
    })

    for (const [map, values] of [
      [byHeading, headings],
      [byLabel, labels],
    ]) {
      for (const value of values) {
        const key = normalize(value)
        if (!key) continue
        if (!map.has(key)) map.set(key, { heading: value, files: [] })
        const entry = map.get(key)
        if (!entry.files.includes(file)) entry.files.push(file)
      }
    }
  }

  const shared = (map) =>
    [...map.values()]
      .filter((entry) => entry.files.length > 1)
      .sort((left, right) => left.heading.localeCompare(right.heading))

  const sharedHeadings = shared(byHeading)
  const sharedLabels = shared(byLabel)

  return { ruleCount: rules.length, rules, sharedHeadings, sharedLabels }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    process.stdout.write(`${usage()}\n`)
    return 0
  }
  const index = buildIndex(args.root)
  const content = `${JSON.stringify(index, null, 2)}\n`
  if (args.out) {
    writeFileSync(args.out, content, 'utf8')
    process.stdout.write(
      `rules-index: ${index.ruleCount} regle(s), ${index.sharedHeadings.length} section(s) et ${index.sharedLabels.length} libelle(s) partages -> ${args.out}\n`,
    )
    return 0
  }
  process.stdout.write(content)
  return 0
}

process.exit(main())
