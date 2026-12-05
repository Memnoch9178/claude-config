#!/usr/bin/env node
/**
 * Lanceur de la console en mode application.
 *
 * Démarre le pont local puis ouvre Chromium/Chrome/Edge avec `--app=...` :
 * fenêtre dédiée, sans menus, sans barre d'adresse. Si aucun navigateur
 * compatible n'est trouvé, ouvre l'URL dans le navigateur par défaut.
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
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
    '  --html <file>      artefact HTML (défaut : ui/dist/claude-config-ui.html)',
    '  --port <n>         port du pont (défaut : 0)',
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
    html: DEFAULT_HTML,
    port: 0,
    open: true,
    static: false,
    profileDir: DEFAULT_PROFILE,
    help: false,
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help') args.help = true
    else if (arg === '--repo') args.repo = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--html') args.html = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--port') args.port = Number(argv[(index += 1)] ?? '0')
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

function startBridge(args) {
  const bridge = join(HERE, 'bridge.mjs')
  const child = spawn(
    process.execPath,
    [bridge, '--html', args.html, '--port', String(args.port), ...(args.repo ? ['--repo', args.repo] : [])],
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
  const bridge = await startBridge(args)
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
    process.stdout.write(`launch: ${bridge.url} (Ctrl+C pour arrêter)\n`)
    return
  }

  browser = findBrowser()
  if (browser) {
    const window = spawn(browser, appArgs(bridge.url, args.profileDir), {
      stdio: 'ignore',
      detached: false,
    })
    window.on('exit', close)
    window.on('error', () => {
      openUrl(bridge.url)
      process.stdout.write(`launch: ${bridge.url} (navigateur par défaut)\n`)
    })
    return
  }

  openUrl(bridge.url)
  process.stdout.write(`launch: ${bridge.url} (navigateur par défaut, sans mode app)\n`)
}

const isMain =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
if (isMain) {
  main().catch((error) => {
    process.stderr.write(`launch: ${error.message}\n`)
    process.exit(2)
  })
}
