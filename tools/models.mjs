#!/usr/bin/env node
/**
 * Catalogue des modeles DeepSeek, au format CT-04.
 *
 * Le jeton est lu dans l'environnement (ANTHROPIC_AUTH_TOKEN ou
 * ANTHROPIC_API_KEY) et n'est jamais accepte en argument : il ne doit pas
 * apparaitre dans une ligne de commande ni dans un journal.
 *
 * L'origine est derivee de ANTHROPIC_BASE_URL : l'endpoint Anthropic de
 * DeepSeek est https://api.deepseek.com/anthropic, et le catalogue est servi
 * par https://api.deepseek.com/models.
 *
 * Options :
 *   --fixture <file>   lit une reponse deja enregistree (aucun appel reseau)
 *   --out <file>       sortie (defaut : core/models/catalog.json)
 *   --base-url <url>   surcharge ANTHROPIC_BASE_URL
 *   --ttl <secondes>   duree de validite annoncee (defaut : 86400)
 *   --help
 *
 * Codes de sortie : 0 succes, 2 environnement ou reponse invalide.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const DEFAULT_BASE = 'https://api.deepseek.com/anthropic'
const TIMEOUT_MS = 10000

function usage() {
  return [
    'usage: node tools/models.mjs [options]',
    '',
    '  --fixture <file>   lit une reponse enregistree, aucun appel reseau',
    '  --out <file>       sortie (defaut : core/models/catalog.json)',
    '  --base-url <url>   surcharge ANTHROPIC_BASE_URL',
    '  --ttl <secondes>   duree de validite annoncee (defaut : 86400)',
    '  --help             cette aide',
  ].join('\n')
}

function die(message, code = 2) {
  process.stderr.write(`models: ${message}\n`)
  process.exit(code)
}

function parseArgs(argv) {
  const parsed = { fixture: null, out: null, baseUrl: null, ttl: 86400, help: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help') parsed.help = true
    else if (arg === '--fixture') parsed.fixture = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--out') parsed.out = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--base-url') parsed.baseUrl = argv[(index += 1)]
    else if (arg === '--ttl') parsed.ttl = Number.parseInt(argv[(index += 1)] ?? '', 10)
    else die(`argument inconnu: ${arg}`)
  }
  if (!Number.isInteger(parsed.ttl) || parsed.ttl < 60) die('--ttl doit etre un entier >= 60')
  return parsed
}

function originOf(baseUrl) {
  let url
  try {
    url = new URL(baseUrl)
  } catch {
    die(`base URL invalide: ${baseUrl}`)
  }
  if (!['http:', 'https:'].includes(url.protocol)) die(`protocole refuse: ${url.protocol}`)
  return url.origin
}

function mapModel(raw, verifiedAt) {
  const missing = []
  for (const key of ['id', 'context_window', 'max_output_tokens', 'input_modalities', 'effort']) {
    if (raw == null || raw[key] === undefined) missing.push(key)
  }
  if (missing.length > 0) {
    die(`reponse incomplete pour ${raw?.id ?? 'un modele'}: champ(s) ${missing.join(', ')}`)
  }
  if (!Array.isArray(raw.effort.supported_levels) || !raw.effort.default_level) {
    die(`effort incomplet pour ${raw.id}`)
  }
  return {
    id: raw.id,
    contextWindow: raw.context_window,
    maxOutputTokens: raw.max_output_tokens,
    inputModalities: raw.input_modalities,
    outputModalities: raw.output_modalities ?? ['text'],
    effort: {
      supportedLevels: raw.effort.supported_levels,
      defaultLevel: raw.effort.default_level,
    },
    capabilities: raw.api_capabilities ?? {},
    verifiedAt,
    deprecated: false,
  }
}

async function loadResponse(args) {
  if (args.fixture) {
    if (!existsSync(args.fixture)) die(`fixture introuvable: ${args.fixture}`)
    try {
      return JSON.parse(await readFile(args.fixture, 'utf8'))
    } catch (error) {
      die(`fixture illisible: ${error.message}`)
    }
  }

  const baseUrl = args.baseUrl ?? process.env.ANTHROPIC_BASE_URL ?? DEFAULT_BASE
  const origin = originOf(baseUrl)
  const token = process.env.ANTHROPIC_AUTH_TOKEN ?? process.env.ANTHROPIC_API_KEY
  if (!token) {
    die(
      'jeton absent : definir ANTHROPIC_AUTH_TOKEN ou ANTHROPIC_API_KEY dans l environnement, ou utiliser --fixture',
    )
  }

  const url = `${origin}/models`
  let response
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (error) {
    die(`appel ${url} echoue: ${error.name}: ${error.message}`)
  }
  if (!response.ok) die(`HTTP ${response.status} sur ${url}`)
  try {
    return await response.json()
  } catch (error) {
    die(`reponse non JSON: ${error.message}`)
  }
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
      /* la cible n'existait pas */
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

  const response = await loadResponse(args)
  if (!response || !Array.isArray(response.data)) die('reponse sans tableau data')

  const fetchedAt = new Date().toISOString()
  const models = response.data
    .map((raw) => mapModel(raw, fetchedAt))
    .sort((left, right) => left.id.localeCompare(right.id))

  if (models.length === 0) die('catalogue vide : aucun modele retourne')

  const baseUrl = args.baseUrl ?? process.env.ANTHROPIC_BASE_URL ?? DEFAULT_BASE
  const catalog = {
    source: `${originOf(baseUrl)}/models`,
    fetchedAt,
    ttlSeconds: args.ttl,
    models,
  }

  const target = args.out ?? join(ROOT, 'core', 'models', 'catalog.json')
  await writeAtomic(target, `${JSON.stringify(catalog, null, 2)}\n`)
  process.stdout.write(`catalogue: ${models.length} modele(s) ecrit(s) dans ${target}\n`)
}

await main()
