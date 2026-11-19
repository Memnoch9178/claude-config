#!/usr/bin/env node
/**
 * CLI de l'orchestrateur L2.
 *
 *   node tools/orchestrator/cli.mjs enqueue --queue <f> --tasks <json>
 *   node tools/orchestrator/cli.mjs status  --queue <f> [--json]
 *   node tools/orchestrator/cli.mjs run     --queue <f> --owner <n> [--once] [--live]
 *
 * `enqueue` et `run` prennent le verrou `<queue>.lock`. `run` le tient
 * pendant toute l'execution du worker : deux workers ne peuvent pas traiter
 * la meme file. `status` est en lecture seule et ne prend aucun verrou.
 */
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Queue } from './queue.mjs'
import { acquire } from './lock.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))

function usage() {
  return [
    'usage:',
    '  node tools/orchestrator/cli.mjs enqueue --queue <fichier> --tasks <fichier.json>',
    '  node tools/orchestrator/cli.mjs status  --queue <fichier> [--json]',
    '  node tools/orchestrator/cli.mjs run     --queue <fichier> --owner <nom> [--once] [--live]',
    '',
    '  --lock-ttl <ms>  duree avant qu un verrou soit considere perime (defaut : 60000)',
  ].join('\n')
}

function die(message, code = 2) {
  process.stderr.write(`orchestrator: ${message}\n`)
  process.exit(code)
}

function parseArgs(argv) {
  const [command, ...rest] = argv
  const parsed = {
    command,
    queue: null,
    tasks: null,
    owner: null,
    once: false,
    live: false,
    json: false,
    lockTtlMs: 60000,
    extra: [],
    help: false,
  }
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index]
    if (arg === '--help') parsed.help = true
    else if (arg === '--queue') parsed.queue = resolve(rest[(index += 1)] ?? '')
    else if (arg === '--tasks') parsed.tasks = resolve(rest[(index += 1)] ?? '')
    else if (arg === '--owner') parsed.owner = rest[(index += 1)]
    else if (arg === '--once') parsed.once = true
    else if (arg === '--live') parsed.live = true
    else if (arg === '--json') parsed.json = true
    else if (arg === '--lock-ttl') parsed.lockTtlMs = Number.parseInt(rest[(index += 1)] ?? '', 10)
    else parsed.extra.push(arg)
  }
  return parsed
}

async function enqueue(args) {
  if (!args.queue) die('--queue est obligatoire')
  if (!args.tasks) die('--tasks est obligatoire')
  const lock = await acquire(`${args.queue}.lock`, { ttlMs: args.lockTtlMs })
  try {
    let data
    try {
      data = JSON.parse(await readFile(args.tasks, 'utf8'))
    } catch (error) {
      die(`fichier de taches illisible: ${error.message}`)
    }
    const tasks = Array.isArray(data) ? data : data.tasks
    if (!Array.isArray(tasks)) die('le fichier doit contenir un tableau ou { "tasks": [...] }')
    const queue = await Queue.open(args.queue)
    const added = queue.enqueue(tasks)
    await queue.save()
    process.stdout.write(`enqueue: ${added.length} tache(s)\n`)
  } finally {
    await lock.release()
  }
}

async function status(args) {
  if (!args.queue) die('--queue est obligatoire')
  const queue = await Queue.open(args.queue)
  if (args.json) {
    const tasks = [...queue.tasks.values()].map((task) => ({
      id: task.id,
      state: task.state,
      attempts: task.attempts,
      priority: task.priority,
      owner: task.owner,
      fencing: task.fencing,
      dependsOn: task.dependsOn,
    }))
    process.stdout.write(`${JSON.stringify({ stats: queue.stats(), tasks }, null, 2)}\n`)
    return
  }
  const { total, byState } = queue.stats()
  const parts = Object.entries(byState)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([state, count]) => `${state}=${count}`)
  process.stdout.write(`total=${total} ${parts.join(' ')}\n`)
}

function run(args) {
  if (!args.queue) die('--queue est obligatoire')
  if (!args.owner) die('--owner est obligatoire')
  const worker = join(HERE, 'worker.mjs')
  return new Promise((resolvePromise) => {
    const argv = [worker, '--queue', args.queue, '--owner', args.owner]
    if (args.once) argv.push('--once')
    if (args.live) argv.push('--live')
    for (const extra of args.extra) argv.push(extra)
    const child = spawn(process.execPath, argv, { stdio: 'inherit', windowsHide: true })
    child.on('error', (error) => die(`lancement du worker echoue: ${error.message}`))
    child.on('close', (code) => resolvePromise(code ?? 0))
  })
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help || !args.command) {
    process.stdout.write(`${usage()}\n`)
    return args.help ? 0 : 2
  }

  if (args.command === 'status') {
    await status(args)
    return 0
  }

  if (args.command === 'enqueue') {
    await enqueue(args)
    return 0
  }

  if (args.command === 'run') {
    if (!args.queue) die('--queue est obligatoire')
    const lock = await acquire(`${args.queue}.lock`, { ttlMs: args.lockTtlMs })
    try {
      return await run(args)
    } finally {
      await lock.release()
    }
  }

  die(`commande inconnue: ${args.command}`)
}

try {
  process.exit(await main())
} catch (error) {
  if (typeof error?.code === 'string' && error?.name === 'QueueError') {
    process.stderr.write(`orchestrator: ${error.message}\n`)
    process.exit(2)
  }
  throw error
}
