#!/usr/bin/env node
/**
 * Cycle de vie natif des plugins du referentiel claude-config.
 *
 *   node lifecycle.mjs install --source <path|url> [--plugin <nom>] [--scope user] [--dry-run] [--json]
 *   node lifecycle.mjs uninstall [--plugin <nom>] [--scope user] [--json]
 *   node lifecycle.mjs status [--plugin <nom>] [--json]
 *
 * Le helper ne remplace pas Claude Code : il appelle les commandes natives
 * `claude plugin marketplace` et `claude plugin`. Aucun fichier interne de
 * Claude Code n'est modifié directement.
 */
import { spawnSync } from 'node:child_process'

const MARKETPLACE = 'claude-config'
const DEFAULT_PLUGIN = 'gplms'

function usage() {
  return [
    'usage: node lifecycle.mjs <install|uninstall|status> [options]',
    '',
    '  install --source <path|url>  ajoute la marketplace puis installe le plugin',
    '                               (si elle existe deja, sa source est conservee)',
    '  uninstall                    desinstalle le plugin (projets et donnees preserves)',
    '  status                       liste le plugin installe',
    '',
    '  --plugin <nom>               plugin a gerer (defaut : gplms)',
    '  --scope <user|project|local> portee (defaut : user)',
    '  --marketplace <nom>          nom de marketplace (defaut : claude-config)',
    '  --dry-run                    affiche les commandes sans executer',
    '  --json                       sortie JSON',
  ].join('\n')
}

function parse(argv) {
  const args = {
    command: argv[0] ?? null,
    source: null,
    plugin: DEFAULT_PLUGIN,
    scope: 'user',
    marketplace: MARKETPLACE,
    dryRun: false,
    json: false,
    help: false,
  }
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--source') args.source = argv[(index += 1)] ?? ''
    else if (arg === '--plugin') args.plugin = argv[(index += 1)] ?? ''
    else if (arg === '--scope') args.scope = argv[(index += 1)] ?? ''
    else if (arg === '--marketplace') args.marketplace = argv[(index += 1)] ?? ''
    else if (arg === '--dry-run') args.dryRun = true
    else if (arg === '--json') args.json = true
    else if (arg === '--help' || arg === '-h') args.help = true
    else {
      process.stderr.write(`plugin-lifecycle: argument inconnu: ${arg}\n`)
      process.exit(2)
    }
  }
  if (!['user', 'project', 'local'].includes(args.scope)) {
    process.stderr.write('plugin-lifecycle: portée invalide\n')
    process.exit(2)
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(args.plugin)) {
    process.stderr.write('plugin-lifecycle: nom de plugin invalide\n')
    process.exit(2)
  }
  return args
}

function commandLine(command, args) {
  return [command, ...args].map((item) => (/\s/.test(item) ? JSON.stringify(item) : item)).join(' ')
}

function quoteCmd(value) {
  return `"${String(value).replace(/"/g, '\\"')}"`
}

function runClaude(args, options) {
  const configured = process.env.CLAUDE_BIN
  const command = configured || (process.platform === 'win32' ? 'claude.cmd' : 'claude')
  const line = commandLine(command, args)
  if (options.dryRun) return { status: 0, stdout: `${line}\n`, stderr: '', command: line }
  let result
  if (process.platform === 'win32' && !configured && command.endsWith('.cmd')) {
    const shell = process.env.ComSpec || 'cmd.exe'
    const payload = [quoteCmd(command), ...args.map(quoteCmd)].join(' ')
    result = spawnSync(shell, ['/d', '/s', '/c', payload], {
      encoding: 'utf8',
      timeout: 120000,
      windowsHide: true,
    })
  } else {
    result = spawnSync(command, args, {
      encoding: 'utf8',
      timeout: 120000,
      windowsHide: true,
    })
  }
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? result.error?.message ?? '',
    command: line,
  }
}

function fail(message, code = 2) {
  process.stderr.write(`plugin-lifecycle: ${message}\n`)
  process.exit(code)
}

function installed(plugin, marketplace) {
  const result = runClaude(['plugin', 'list', '--json'], { dryRun: false })
  if (result.status !== 0) return { known: false, installed: false, version: null, result }
  try {
    const parsed = JSON.parse(result.stdout)
    const list = Array.isArray(parsed) ? parsed : (parsed.plugins ?? [])
    const item = list.find((entry) => entry.id === `${plugin}@${marketplace}`)
    return { known: true, installed: Boolean(item), version: item?.version ?? null, result }
  } catch {
    return { known: false, installed: false, version: null, result }
  }
}

function marketplaces() {
  const result = runClaude(['plugin', 'marketplace', 'list', '--json'], { dryRun: false })
  if (result.status !== 0) return { known: false, list: [], result }
  try {
    const parsed = JSON.parse(result.stdout)
    const list = Array.isArray(parsed)
      ? parsed
      : parsed.marketplaces ?? parsed.plugins ?? []
    return { known: true, list: Array.isArray(list) ? list : [], result }
  } catch {
    return { known: false, list: [], result }
  }
}

const args = parse(process.argv.slice(2))
if (args.help || !args.command) {
  process.stdout.write(`${usage()}\n`)
  process.exit(args.help ? 0 : 2)
}

let report
if (args.command === 'install') {
  if (!args.source) fail('install exige --source')
  const existing = marketplaces().list.find((entry) => entry.name === args.marketplace) ?? null
  const add = existing
    ? runClaude(['plugin', 'marketplace', 'update', args.marketplace, '--json'], {
        dryRun: args.dryRun,
      })
    : runClaude(
        ['plugin', 'marketplace', 'add', args.source, '--scope', args.scope, '--json'],
        { dryRun: args.dryRun },
      )
  if (add.status !== 0) {
    fail(`marketplace ${existing ? 'update' : 'add'} echoue: ${add.stderr || add.stdout}`)
  }
  const current = installed(args.plugin, args.marketplace)
  const installArgs = current.installed
    ? ['plugin', 'update', `${args.plugin}@${args.marketplace}`, '--json']
    : ['plugin', 'install', `${args.plugin}@${args.marketplace}`, '--scope', args.scope, '--json']
  const install = runClaude(installArgs, { dryRun: args.dryRun })
  if (install.status !== 0) fail(`installation echouee: ${install.stderr || install.stdout}`)
  report = {
    ok: true,
    action: current.installed ? 'updated' : 'installed',
    plugin: `${args.plugin}@${args.marketplace}`,
    market: args.marketplace,
    marketplaceAction: existing ? 'updated' : 'added',
    source: existing?.url || existing?.path || existing?.source || args.source,
    scope: args.scope,
    commands: [add.command, install.command],
    previousVersion: current.version,
  }
} else if (args.command === 'uninstall') {
  const current = installed(args.plugin, args.marketplace)
  if (!current.installed && current.known) {
    report = { ok: true, action: 'absent', plugin: `${args.plugin}@${args.marketplace}` }
  } else {
    const remove = runClaude(
      ['plugin', 'uninstall', `${args.plugin}@${args.marketplace}`, '--scope', args.scope, '--json'],
      { dryRun: args.dryRun },
    )
    if (remove.status !== 0) fail(`desinstallation echouee: ${remove.stderr || remove.stdout}`)
    report = {
      ok: true,
      action: 'uninstalled',
      plugin: `${args.plugin}@${args.marketplace}`,
      command: remove.command,
    }
  }
} else if (args.command === 'status') {
  const current = installed(args.plugin, args.marketplace)
  report = {
    ok: current.known,
    plugin: `${args.plugin}@${args.marketplace}`,
    installed: current.installed,
    version: current.version,
  }
} else {
  fail(`commande inconnue: ${args.command}`)
}

if (args.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
else process.stdout.write(`${report.ok ? 'ok' : 'erreur'}: ${report.action ?? report.plugin}\n`)
