#!/usr/bin/env node
/**
 * Lanceur de workers de l'orchestrateur L2.
 *
 * Par defaut, le worker ne lance RIEN : il marque la tache comme simulee.
 * L'execution reelle exige `--live`, et un appel API n'a lieu que si la
 * commande est `claude` (ou celle fournie par `--command`).
 *
 *   node tools/orchestrator/worker.mjs --queue <fichier> --owner <nom> --once
 *   node tools/orchestrator/worker.mjs --queue <fichier> --owner <nom> --live --once
 *   node tools/orchestrator/worker.mjs --queue <f --owner <n> --live \
 *        --command node --arg tests/orchestrator/fixtures/fake-worker.mjs --once
 *
 * Le prompt vient de `payload.prompt`. La sortie est bornee a 64 Ko et le
 * resultat stocke ne contient jamais le prompt lui-meme.
 *
 * Sous Windows, le prompt n'est jamais place dans la ligne de commande
 * `cmd.exe` : il est ecrit sur stdin. Les commandes personnalisees `.cmd`/
 * `.bat` sont refusees ; utiliser un `.exe` ou le mode par defaut.
 */
import { spawn } from 'node:child_process'
import { Queue } from './queue.mjs'

const OUTPUT_CAP = 64 * 1024

function usage() {
  return [
    'usage: node tools/orchestrator/worker.mjs --queue <fichier> --owner <nom> [options]',
    '',
    '  --once           traite une seule tache puis sort',
    '  --live           execute reellement (sinon simulation)',
    '  --command <exe>  executable a lancer (defaut : claude)',
    '  --arg <valeur>   argument repete ajoute avant le prompt',
    '  --timeout <ms>   delai maximal par tache (defaut : 600000)',
  ].join('\n')
}

function die(message, code = 2) {
  process.stderr.write(`worker: ${message}\n`)
  process.exit(code)
}

function parseArgs(argv) {
  const parsed = {
    queue: null,
    owner: null,
    once: false,
    live: false,
    command: null,
    extraArgs: [],
    timeoutMs: 600000,
    help: false,
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help') parsed.help = true
    else if (arg === '--once') parsed.once = true
    else if (arg === '--live') parsed.live = true
    else if (arg === '--queue') parsed.queue = argv[(index += 1)]
    else if (arg === '--owner') parsed.owner = argv[(index += 1)]
    else if (arg === '--command') parsed.command = argv[(index += 1)]
    else if (arg === '--arg') parsed.extraArgs.push(argv[(index += 1)] ?? '')
    else if (arg === '--timeout') parsed.timeoutMs = Number.parseInt(argv[(index += 1)] ?? '', 10)
    else die(`argument inconnu: ${arg}`)
  }
  if (!Number.isInteger(parsed.timeoutMs) || parsed.timeoutMs < 100) die('--timeout invalide')
  return parsed
}

const SHELL_META = /[&|<>^%"'\r\n]/

export function planCommand({ exe, prompt, extraArgs = [], platform = process.platform, defaultCommand = true }) {
  if (defaultCommand) {
    if (platform === 'win32' && !/\.exe$/i.test(exe)) {
      for (const arg of extraArgs) {
        if (SHELL_META.test(arg)) throw new Error(`argument refuse pour cmd.exe: ${arg}`)
      }
      return {
        command: 'cmd.exe',
        args: ['/d', '/s', '/c', exe, ...extraArgs, '-p', '--output-format', 'json'],
        stdin: prompt,
        shell: false,
      }
    }
    return {
      command: exe,
      args: [...extraArgs, '-p', '--output-format', 'json'],
      stdin: prompt,
      shell: false,
    }
  }
  if (platform === 'win32' && !/\.exe$/i.test(exe)) {
    throw new Error('commande personnalisee .cmd/.bat non supportee sous Windows; utiliser un .exe ou le mode par defaut')
  }
  return { command: exe, args: [...extraArgs, prompt], stdin: null, shell: false }
}

function runCommand(plan, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(plan.command, plan.args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      shell: false,
    })
    if (plan.stdin !== null) {
      child.stdin.on('error', () => {})
      child.stdin.end(plan.stdin)
    } else {
      child.stdin.end()
    }
    let stdout = ''
    let stderr = ''
    let timedOut = false

    child.stdout.on('data', (chunk) => {
      if (stdout.length < OUTPUT_CAP) stdout += chunk.toString('utf8')
    })
    child.stderr.on('data', (chunk) => {
      if (stderr.length < OUTPUT_CAP) stderr += chunk.toString('utf8')
    })
    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
    }, timeoutMs)
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code, stdout, stderr, timedOut })
    })
  })
}

async function runTask(task, args) {
  const prompt = task.payload?.prompt
  if (typeof prompt !== 'string' || prompt.trim() === '') {
    throw new Error('payload.prompt absent')
  }
  if (!args.live) {
    return { dryRun: true, promptLength: prompt.length }
  }

  const exe = args.command ?? 'claude'
  const plan = planCommand({
    exe,
    prompt,
    extraArgs: args.extraArgs,
    defaultCommand: !args.command,
  })
  const started = Date.now()
  const result = await runCommand(plan, args.timeoutMs)
  const durationMs = Date.now() - started

  if (result.timedOut) throw new Error(`timeout apres ${args.timeoutMs} ms`)
  if (result.code !== 0) throw new Error(`sortie ${result.code}: ${result.stderr.slice(0, 500)}`)

  return {
    exitCode: result.code,
    durationMs,
    stdoutBytes: Buffer.byteLength(result.stdout, 'utf8'),
    stdout: result.stdout.slice(0, OUTPUT_CAP),
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    process.stdout.write(`${usage()}\n`)
    return 0
  }
  if (!args.queue) die('--queue est obligatoire')
  if (!args.owner) die('--owner est obligatoire')

  const queue = await Queue.open(args.queue, { leaseMs: args.timeoutMs + 5000 })
  let processed = 0

  for (;;) {
    queue.reap()
    const task = queue.claim(args.owner)
    if (!task) {
      await queue.save()
      break
    }
    await queue.save()

    const heartbeat = setInterval(() => {
      try {
        queue.renew(task.id, task.fencing, args.owner)
        queue.save().catch(() => {})
      } catch {
        /* bail expire : la tache sera reaped */
      }
    }, Math.max(1000, Math.floor(args.timeoutMs / 3)))

    try {
      const result = await runTask(task, args)
      clearInterval(heartbeat)
      queue.complete(task.id, task.fencing, result)
      process.stdout.write(`ok   ${task.id}${result.dryRun ? ' (simulation)' : ''}\n`)
    } catch (error) {
      clearInterval(heartbeat)
      queue.fail(task.id, task.fencing, error.message)
      process.stdout.write(`fail ${task.id}: ${error.message}\n`)
    }
    await queue.save()
    processed += 1
    if (args.once) break
  }

  process.stdout.write(`worker: ${processed} tache(s) traitee(s)\n`)
  return 0
}

if (import.meta.main) {
  try {
    process.exit(await main())
  } catch (error) {
    die(error.message)
  }
}
