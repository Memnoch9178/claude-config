#!/usr/bin/env node
/**
 * Client lecture seule du superviseur claude-config.
 *
 *   SUPERVISOR_URL=http://127.0.0.1:7317 SUPERVISOR_TOKEN=... \
 *     node tools/supervisor/client.mjs [--json]
 *
 * L'URL vient de l'environnement, jamais d'un argument : le client ne peut pas
 * être détourné vers un hôte arbitraire par la page appelante. HTTP n'est
 * accepté que sur la boucle locale ; HTTPS est vérifié par Node.
 */
const DEFAULT_URL = 'http://127.0.0.1:7317'
const ENDPOINTS = ['health', 'queue', 'models', 'mcp', 'backups']

function usage() {
  return [
    'usage: SUPERVISOR_URL=<url> [SUPERVISOR_TOKEN=<jeton>] node tools/supervisor/client.mjs',
    '',
    '  --help   cette aide',
    '',
    'Lit /api/v1/{health,queue,models,mcp,backups} et imprime un JSON agrege.',
  ].join('\n')
}

function fail(message, code = 2) {
  process.stderr.write(`supervisor-client: ${message}\n`)
  process.exit(code)
}

const args = process.argv.slice(2)
if (args.includes('--help') || args.includes('-h')) {
  process.stdout.write(`${usage()}\n`)
  process.exit(0)
}
if (args.length > 0) fail(`argument inconnu: ${args[0]}`)

let base
try {
  base = new URL(process.env.SUPERVISOR_URL || DEFAULT_URL)
} catch {
  fail('SUPERVISOR_URL invalide')
}
if (!['http:', 'https:'].includes(base.protocol)) fail('protocole refuse : http ou https uniquement')
const loopback = ['127.0.0.1', '::1', 'localhost'].includes(base.hostname)
if (base.protocol === 'http:' && !loopback) {
  fail('HTTP non loopback refuse : utiliser HTTPS ou la boucle locale')
}
const token = process.env.SUPERVISOR_TOKEN || ''

async function read(path) {
  const url = new URL(`/api/v1/${path}`, base.origin)
  const response = await fetch(url, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`)
  return response.json()
}

try {
  const result = { ok: true, url: base.origin }
  for (const endpoint of ENDPOINTS) result[endpoint] = await read(endpoint)
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
} catch (error) {
  fail(error.message)
}
