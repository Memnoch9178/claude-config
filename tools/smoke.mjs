#!/usr/bin/env node
/**
 * Test fume du fournisseur DeepSeek.
 *
 *   node tools/smoke.mjs          # simulation : imprime le corps, aucun appel
 *   node tools/smoke.mjs --live   # appel reel (consomme quelques jetons)
 *
 * Verifie : statut HTTP, presence du tableau `content`, compteurs `usage`.
 * N'imprime jamais le jeton. Le mode reflexion impose `tool_choice: auto` :
 * `required` et l'outil nomme renvoient 400.
 *
 * Codes de sortie : 0 succes, 1 reponse inattendue, 2 configuration.
 */
import { existsSync } from 'node:fs'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const TIMEOUT_MS = 30000

function usage() {
  return [
    'usage: node tools/smoke.mjs [--live] [--model <id>]',
    '',
    '  --live          effectue l appel reel (sinon simulation)',
    '  --model <id>    modele (defaut : ANTHROPIC_MODEL ou deepseek-flash)',
  ].join('\n')
}

function die(message, code = 2) {
  process.stderr.write(`smoke: ${message}\n`)
  process.exit(code)
}

function parseArgs(argv) {
  const parsed = { live: false, model: null, help: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help') parsed.help = true
    else if (arg === '--live') parsed.live = true
    else if (arg === '--model') parsed.model = argv[(index += 1)]
    else die(`argument inconnu: ${arg}`)
  }
  return parsed
}

function catalogModel(root) {
  const path = join(root, 'core', 'models', 'catalog.json')
  if (!existsSync(path)) return null
  try {
    return JSON.parse(readFileSync(path, 'utf8')).models?.[0]?.id ?? null
  } catch {
    return null
  }
}

function buildRequest(model) {
  return {
    model,
    max_tokens: 64,
    messages: [{ role: 'user', content: 'Reponds uniquement par le mot OK.' }],
    tools: [
      {
        name: 'ping',
        description: 'Renvoie pong. Ne pas appeler pour cette question.',
        input_schema: { type: 'object', properties: {}, additionalProperties: false },
      },
    ],
    tool_choice: { type: 'auto' },
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    process.stdout.write(`${usage()}\n`)
    return 0
  }

  const baseUrl = process.env.ANTHROPIC_BASE_URL ?? 'https://api.deepseek.com/anthropic'
  const model = args.model ?? process.env.ANTHROPIC_MODEL ?? catalogModel(ROOT) ?? 'deepseek-flash'
  const request = buildRequest(model)
  const url = `${baseUrl.replace(/\/$/, '')}/v1/messages`

  if (!args.live) {
    process.stdout.write(
      `${JSON.stringify({ url, body: request, live: false }, null, 2)}\n`,
    )
    return 0
  }

  const token = process.env.ANTHROPIC_AUTH_TOKEN ?? process.env.ANTHROPIC_API_KEY
  if (!token) die('jeton absent : ANTHROPIC_AUTH_TOKEN ou ANTHROPIC_API_KEY')

  let response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': token,
        authorization: `Bearer ${token}`,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (error) {
    die(`appel echoue: ${error.name}: ${error.message}`, 1)
  }

  const text = await response.text()
  if (!response.ok) {
    process.stderr.write(`smoke: HTTP ${response.status}\n`)
    process.stderr.write(`${text.slice(0, 500)}\n`)
    return 1
  }

  let data
  try {
    data = JSON.parse(text)
  } catch (error) {
    die(`reponse non JSON: ${error.message}`, 1)
  }

  const content = Array.isArray(data.content) ? data.content : null
  if (!content) {
    process.stderr.write('smoke: reponse sans tableau content\n')
    return 1
  }

  const types = content.map((block) => block.type).join(',')
  const tokenUsage = data.usage ?? {}
  process.stdout.write(
    `smoke: ok statut=${response.status} modele=${data.model ?? model} types=${types} ` +
      `entree=${tokenUsage.input_tokens ?? '?'} sortie=${tokenUsage.output_tokens ?? '?'}\n`,
  )
  return 0
}

process.exit(await main())
