#!/usr/bin/env node
/**
 * Lanceur de la console en mode application.
 *
 * Démarre le pont local puis ouvre Chromium/Chrome/Edge avec `--app=...` :
 * fenêtre dédiée, sans menus, sans barre d'adresse. Si aucun navigateur
 * compatible n'est trouvé, ouvre l'URL dans le navigateur par défaut.
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const DEFAULT_HTML = join(HERE, 'dist', 'claude-config-ui.html')
const DEFAULT_PROFILE = join(
  process.env.XDG_CACHE_HOME || join(homedir(), '.cache'),
  'claude-config-ui',
  'browser-profile',
)
const DEFAULT_STATE = join(
  process.env.XDG_STATE_HOME || join(homedir(), '.local', 'state'),
  'claude-config-ui',
  'bridge.json',
)

export function appArgs(url, profileDir) {
  return [
    `--app=${url}`,
    '--window-size=1440,980',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
  ]
}

export function browserCandidates(platform = process.platform, env = process.env) {
  if (platform === 'win32') {
    const roots = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean)
    return roots.flatMap((root) => [
      join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(root, 'Chromium', 'Application', 'chrome.exe'),
    ])
  }
  if (platform === 'darwin') {
    return [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    ]
  }
  return [
    'google-chrome',
    'google-chrome-stable',
    'chromium',
    'chromium-browser',
    'microsoft-edge',
    'microsoft-edge-stable',
    'brave-browser',
  ]
}

function executable(name) {
  if (name.includes('/') || name.includes('\\')) return existsSync(name) ? name : null
  const command = process.platform === 'win32' ? 'where' : 'which'
  const result = spawnSync(command, [name], { encoding: 'utf8' })
  return result.status === 0 ? result.stdout.split(/\r?\n/).find(Boolean) ?? null : null
}

export function findBrowser(platform = process.platform, env = process.env) {
  for (const candidate of browserCandidates(platform, env)) {
    const found = executable(candidate)
    if (found) return found
  }
  return null
}

function openUrl(url) {
  const command =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', url]]
        : ['xdg-open', [url]]
  const child = spawn(command[0], command[1], { stdio: 'ignore', detached: true })
  child.unref()
}

function usage() {
  return [
    'usage: node ui/launch.mjs [options]',
    '',
    '  --repo <dir>       dépôt claude-config pour le pont CLI',
    '  --target <dir>     cible de configuration (défaut : ~/.claude)',
    '  --project <dir>    projet de référence (défaut : répertoire courant)',
    '  --html <file>      artefact HTML (défaut : ui/dist/claude-config-ui.html)',
    '  --port <n>         port du pont (défaut : 0)',
    '  --daemon           démarre ou réutilise un pont persistant',
    '  --state <file>     état du pont persistant',
    '  --no-open          démarre le pont sans ouvrir de fenêtre',
    '  --static           force le mode statique (aucun dépôt)',
    '  --profile-dir <d>  profil navigateur dédié',
    '  --help             cette aide',
    '',
    'Le mode application utilise Chromium/Chrome/Edge --app : fenêtre dédiée',
    'sans menus ni barre d’adresse. Repli : navigateur par défaut.',
  ].join('\n')
}

function parseArgs(argv) {
  const args = {
    repo: process.env.CLAUDE_CONFIG_REPO || null,
    target: process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'),
    project: resolve(process.cwd()),
    html: DEFAULT_HTML,
    port: 0,
    daemon: false,
    state: DEFAULT_STATE,
    open: true,
    static: false,
    profileDir: DEFAULT_PROFILE,
    help: false,
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help') args.help = true
    else if (arg === '--repo') args.repo = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--target') args.target = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--project') args.project = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--html') args.html = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--port') args.port = Number(argv[(index += 1)] ?? '0')
    else if (arg === '--daemon') args.daemon = true
    else if (arg === '--state') args.state = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--profile-dir') args.profileDir = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--no-open') args.open = false
    else if (arg === '--static') args.static = true
    else {
      process.stderr.write(`launch: argument inconnu: ${arg}\n`)
      process.exit(2)
    }
  }
  if (!args.repo && existsSync(join(process.cwd(), 'tools', 'lifecycle.mjs'))) {
    args.repo = process.cwd()
  }
  if (args.static) args.repo = null
  return args
}

function bridgeUrl(url, project) {
  try {
    const parsed = new URL(url)
    if (project) parsed.searchParams.set('project', project)
    return parsed.toString()
  } catch {
    return url
  }
}

function readBridgeState(path) {
  try {
    const state = JSON.parse(readFileSync(path, 'utf8'))
    if (!state || typeof state.url !== 'string' || !Number.isInteger(state.pid)) return null
    return state
  } catch {
    return null
  }
}

async function healthy(state) {
  try {
    const response = await fetch(`${state.url}/healthz`, {
      signal: AbortSignal.timeout(1200),
    })
    return response.ok
  } catch {
    return false
  }
}

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms))
}

async function waitForBridge(path, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const state = readBridgeState(path)
    if (state && (await healthy(state))) return state
    await sleep(50)
  }
  return null
}

async function ensureDaemon(args) {
  mkdirSync(dirname(args.state), { recursive: true })
  const current = readBridgeState(args.state)
  if (current) {
    if (await healthy(current)) {
      if (
        (current.repo ?? null) === (args.repo ?? null) &&
        (current.target ?? null) === (args.target ?? null)
      ) {
        return current
      }
      try {
        process.kill(current.pid, 'SIGTERM')
      } catch {
        /* déjà arrêté */
      }
      const deadline = Date.now() + 3000
      while (Date.now() < deadline && (await healthy(current))) await sleep(50)
    }
    try {
      unlinkSync(args.state)
    } catch {
      /* état déjà retiré */
    }
  }

  const bridge = join(HERE, 'bridge.mjs')
  const bridgeArgs = [
    bridge,
    '--html',
    args.html,
    '--port',
    '0',
    '--state',
    args.state,
    '--target',
    args.target,
    '--project',
    args.project,
  ]
  if (args.repo) bridgeArgs.push('--repo', args.repo)
  const child = spawn(process.execPath, bridgeArgs, {
    detached: true,
    stdio: 'ignore',
    env: { ...process.env },
  })
  child.unref()
  const state = await waitForBridge(args.state)
  if (!state) throw new Error('pont persistant non démarré')
  return state
}

function openWindow(url, args, { detached = false } = {}) {
  const browser = findBrowser()
  if (!browser) {
    openUrl(url)
    return false
  }
  const window = spawn(browser, appArgs(url, args.profileDir), {
    stdio: 'ignore',
    detached,
  })
  window.on('error', () => openUrl(url))
  if (detached) window.unref()
  return true
}

function startBridge(args) {
  const bridge = join(HERE, 'bridge.mjs')
  const child = spawn(
    process.execPath,
    [
      bridge,
      '--html',
      args.html,
      '--port',
      String(args.port),
      ...(args.repo ? ['--repo', args.repo] : []),
      ...(args.target ? ['--target', args.target] : []),
      ...(args.project ? ['--project', args.project] : []),
    ],
    { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env } },
  )
  return new Promise((resolveStart, reject) => {
    let buffer = ''
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`pont trop lent: ${buffer}`))
    }, 8000)
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      const match = buffer.match(/BRIDGE_URL=(http:\/\/[^\s]+)/)
      if (match) {
        clearTimeout(timer)
        resolveStart({ child, url: match[1] })
      }
    })
    child.stderr.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      if (buffer.includes('bridge:')) process.stderr.write(chunk)
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`pont arrêté (${code}): ${buffer}`))
    })
  })
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    process.stdout.write(`${usage()}\n`)
    return
  }
  mkdirSync(args.profileDir, { recursive: true })

  if (args.daemon) {
    const state = await ensureDaemon(args)
    const url = bridgeUrl(state.url, args.project)
    if (!args.open) {
      process.stdout.write(`launch: ${url}\n`)
      return
    }
    const app = openWindow(url, args, { detached: true })
    process.stdout.write(`launch: ${url}${app ? '' : ' (navigateur par défaut)'}\n`)
    return
  }

  const bridge = await startBridge(args)
  const url = bridgeUrl(bridge.url, args.project)
  let browser = null
  const close = () => {
    bridge.child.kill()
    browser?.kill()
  }
  process.on('SIGINT', () => {
    close()
    process.exit(0)
  })
  process.on('SIGTERM', () => {
    close()
    process.exit(0)
  })

  if (!args.open) {
    process.stdout.write(`launch: ${url} (Ctrl+C pour arrêter)\n`)
    return
  }

  browser = findBrowser()
  if (browser) {
    const window = spawn(browser, appArgs(url, args.profileDir), {
      stdio: 'ignore',
      detached: false,
    })
    window.on('exit', close)
    window.on('error', () => {
      openUrl(url)
      process.stdout.write(`launch: ${url} (navigateur par défaut)\n`)
    })
    return
  }

  openUrl(url)
  process.stdout.write(`launch: ${url} (navigateur par défaut, sans mode app)\n`)
}

const isMain =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
if (isMain) {
  main().catch((error) => {
    process.stderr.write(`launch: ${error.message}\n`)
    process.exit(2)
  })
}
