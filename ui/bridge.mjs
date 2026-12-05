#!/usr/bin/env node
/**
 * Pont local entre la SPA et la CLI claude-config.
 *
 * Sécurité :
 *  - écoute uniquement sur 127.0.0.1 ;
 *  - jeton aléatoire injecté dans la page, requis en `Authorization: Bearer` ;
 *  - origine contrôlée ;
 *  - actions allowlistées, aucun shell arbitraire ;
 *  - cibles confinées à HOME, au dépôt ou au répertoire temporaire ;
 *  - `--apply` exige une confirmation explicite.
 *
 * La page autonome reste utilisable sans ce pont (mode export).
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import {
  appendFileSync,
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const MAX_BODY = 64 * 1024
const MAX_OUTPUT = 1024 * 1024
const TIMEOUT_MS = 180_000
const RATE_WINDOW_MS = 60_000
const RATE_MAX = 30
const STATE_HOME = process.env.XDG_STATE_HOME || join(homedir(), '.local', 'state')
const DEFAULT_AUDIT = join(STATE_HOME, 'claude-config-ui', 'bridge-audit.jsonl')

function usage() {
  return [
    'usage: node ui/bridge.mjs [options]',
    '',
    '  --repo <dir>    dépôt claude-config pour exécuter la CLI',
    '  --target <dir>  cible par défaut (~/.claude)',
    '  --project <dir> projet de référence affiché dans la console',
    '  --html <file>   artefact HTML (défaut : ui/dist/claude-config-ui.html)',
    '  --port <n>      port (défaut : 0, port libre)',
    '  --state <file>  fichier d’état du pont (PID, port, URL)',
    '  --audit <file>  journal JSONL des actions (défaut : état utilisateur)',
    '  --help          cette aide',
    '',
    'Écoute uniquement 127.0.0.1. Le jeton n’est jamais imprimé.',
  ].join('\n')
}

function die(message) {
  process.stderr.write(`bridge: ${message}\n`)
  process.exit(2)
}

function parseArgs(argv) {
  const args = {
    repo: null,
    target: join(homedir(), '.claude'),
    project: null,
    html: join(HERE, 'dist', 'claude-config-ui.html'),
    port: 0,
    state: null,
    audit: DEFAULT_AUDIT,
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
    else if (arg === '--state') args.state = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--audit') args.audit = resolve(argv[(index += 1)] ?? '')
    else die(`argument inconnu: ${arg}`)
  }
  return args
}

function expandHome(value) {
  const text = String(value ?? '')
  if (text === '~') return homedir()
  if (text.startsWith('~/')) return join(homedir(), text.slice(2))
  return text
}

function readVersion(repo) {
  const candidate = repo ? join(repo, 'VERSION') : join(ROOT, 'VERSION')
  try {
    return readFileSync(candidate, 'utf8').trim()
  } catch {
    return '0.0.0'
  }
}

function isWithin(root, candidate) {
  const rel = relative(root, candidate)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

function projectPath(input, { strict = false } = {}) {
  if (typeof input !== 'string' || input.trim() === '') return null
  try {
    const resolved = realpathSync(resolve(expandHome(input)))
    if (!statSync(resolved).isDirectory()) throw new Error('répertoire attendu')
    return resolved
  } catch {
    if (strict) die('projet de référence introuvable ou invalide')
    return null
  }
}

function writeState(port) {
  if (!args.state) return
  const state = {
    pid: process.pid,
    port,
    url: origin,
    repo,
    target: args.target,
    project: args.project,
    version,
    startedAt: new Date().toISOString(),
  }
  try {
    mkdirSync(dirname(args.state), { recursive: true, mode: 0o700 })
    const temporary = `${args.state}.tmp-${process.pid}`
    writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 })
    renameSync(temporary, args.state)
    chmodSync(args.state, 0o600)
  } catch (error) {
    process.stderr.write(`bridge: état indisponible: ${error.message}\n`)
  }
}

function removeState() {
  if (!args.state) return
  try {
    const state = JSON.parse(readFileSync(args.state, 'utf8'))
    if (Number(state.pid) === process.pid) unlinkSync(args.state)
  } catch {
    /* état absent ou déjà remplacé */
  }
}

function allowedTarget(input, repo, fallback) {
  const raw = input ?? fallback
  if (typeof raw !== 'string' || raw.trim() === '') throw new Error('cible absente')
  const resolved = resolve(expandHome(raw))
  const roots = [homedir(), tmpdir(), repo].filter(Boolean)
  if (!roots.some((root) => isWithin(root, resolved))) {
    throw new Error(`cible hors des racines autorisées: ${resolved}`)
  }
  return resolved
}

function profileNames(repo) {
  try {
    return new Set(
      readFileSync(join(repo, 'core', 'settings', 'profiles', 'developer.json'), 'utf8') &&
        ['minimal', 'developer', 'autonomous'],
    )
  } catch {
    return new Set(['minimal', 'developer', 'autonomous'])
  }
}

function validateName(value, label, pattern = /^[a-z][a-z0-9-]{0,31}$/) {
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new Error(`${label} invalide`)
  }
  return value
}

function actionCommand(repo, action, options) {
  if (!repo) throw new Error('aucun dépôt configuré : mode CLI indisponible')
  const settings = options && typeof options === 'object' ? options : {}
  const os = settings.os === 'windows' ? 'windows' : settings.os === 'linux' ? 'linux' : null
  const profile = settings.profile ? validateName(settings.profile, 'profil') : null
  const machine = settings.machine ? validateName(settings.machine, 'machine') : null
  const target = settings.target ? allowedTarget(settings.target, repo, null) : null

  if (action === 'inventory') {
    return [process.execPath, [join(repo, 'tools', 'lifecycle.mjs'), 'inventory', '--repo', repo, '--json']]
  }
  if (action === 'status') {
    const args = [join(repo, 'tools', 'lifecycle.mjs'), 'status', '--repo', repo, '--json']
    if (target) args.push('--target', target)
    return [process.execPath, args]
  }
  if (action === 'doctor') {
    const args = [join(repo, 'tools', 'doctor.mjs'), '--repo', repo, '--json']
    if (target) args.push('--target', target)
    return [process.execPath, args]
  }
  if (action === 'validate') {
    return [process.execPath, [join(repo, 'tools', 'verify.mjs')]]
  }
  if (action === 'secret-scan') {
    return [process.execPath, [join(repo, 'tools', 'secret-scan.mjs')]]
  }
  if (action === 'ui-check') {
    return [process.execPath, [join(repo, 'ui', 'build.mjs'), '--check']]
  }
  if (action === 'smoke') {
    return [process.execPath, [join(repo, 'tools', 'smoke.mjs')]]
  }
  if (action === 'supervisor') {
    return [process.execPath, [join(repo, 'tools', 'supervisor', 'client.mjs')]]
  }
  if (action === 'undeploy') {
    if (settings.confirm !== true) throw new Error('undeploy exige une confirmation explicite')
    if (!target) throw new Error('undeploy exige une cible')
    return [process.execPath, [join(repo, 'tools', 'lifecycle.mjs'), 'undeploy', '--target', target, '--apply']]
  }
  if (action.startsWith('plugin-')) {
    const claude = process.env.CLAUDE_BIN || 'claude'
    if (action === 'plugin-list') return [claude, ['plugin', 'list', '--json']]
    const plugin = String(settings.plugin ?? '')
    if (!/^[a-z0-9][a-z0-9._-]*(?:@[a-z0-9][a-z0-9._-]*)?$/i.test(plugin)) {
      throw new Error('identifiant de plugin invalide')
    }
    if (settings.confirm !== true) {
      throw new Error(`${action} exige une confirmation explicite`)
    }
    const subcommand = {
      'plugin-install': 'install',
      'plugin-update': 'update',
      'plugin-uninstall': 'uninstall',
      'plugin-enable': 'enable',
      'plugin-disable': 'disable',
    }[action]
    if (!subcommand) throw new Error(`action plugin inconnue: ${action}`)
    return [claude, ['plugin', subcommand, plugin, '--json']]
  }
  if (action === 'ui-update') {
    if (settings.confirm !== true) throw new Error('ui-update exige une confirmation explicite')
    if (process.platform === 'win32') {
      return [
        'powershell',
        [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          join(repo, 'install', 'install-ui.ps1'),
          '-From',
          join(repo, 'ui', 'dist'),
          '-Force',
          '-NoOpen',
          '-Yes',
        ],
      ]
    }
    return [
      'bash',
      [
        join(repo, 'install', 'install-ui.sh'),
        '--from',
        join(repo, 'ui', 'dist'),
        '--force',
        '--no-open',
        '--yes',
      ],
    ]
  }
  if (action === 'render') {
    if (!os || !profile) throw new Error('render exige os et profile')
    const args = [join(repo, 'tools', 'render.mjs'), '--root', repo, '--os', os, '--profile', profile]
    if (machine) args.push('--machine', machine)
    return [process.execPath, args]
  }
  if (action === 'deploy') {
    if (!os || !profile) throw new Error('deploy exige os et profile')
    if (!target) throw new Error('deploy exige une cible')
    if (settings.apply && settings.confirm !== true) {
      throw new Error('deploy --apply exige une confirmation explicite')
    }
    const args = [
      join(repo, 'tools', 'deploy.mjs'),
      '--root',
      repo,
      '--target',
      target,
      '--os',
      os,
      '--profile',
      profile,
    ]
    if (machine) args.push('--machine', machine)
    if (settings.check) args.push('--check')
    if (settings.apply) args.push('--apply')
    for (const [key, flag] of [
      ['hooks', '--with-hooks'],
      ['agents', '--with-agents'],
      ['claudeMd', '--with-claude-md'],
      ['rules', '--with-rules'],
      ['skills', '--with-skills'],
    ]) {
      if (settings[key]) args.push(flag)
    }
    return [process.execPath, args]
  }
  throw new Error(`action inconnue: ${action}`)
}

function commandLabel(command, args) {
  const quote = (value) => (/^[A-Za-z0-9_./:@%+=,-]+$/.test(value) ? value : `'${String(value).replace(/'/g, "'\\''")}'`)
  return [command, ...args].map(quote).join(' ')
}

function runProcess(command, args, cwd) {
  return new Promise((resolveRun) => {
    const started = Date.now()
    const child = spawn(command, args, {
      cwd,
      shell: false,
      env: { ...process.env, NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    activeChild = child
    let stdout = ''
    let stderr = ''
    let truncated = false
    const append = (current, chunk) => {
      const next = current + chunk.toString('utf8')
      if (next.length > MAX_OUTPUT) {
        truncated = true
        return next.slice(0, MAX_OUTPUT)
      }
      return next
    }
    child.stdout.on('data', (chunk) => {
      stdout = append(stdout, chunk)
    })
    child.stderr.on('data', (chunk) => {
      stderr = append(stderr, chunk)
    })
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      truncated = true
    }, TIMEOUT_MS)
    child.on('error', (error) => {
      clearTimeout(timer)
      if (activeChild === child) activeChild = null
      resolveRun({
        ok: false,
        code: null,
        signal: null,
        stdout,
        stderr: `${stderr}${error.message}`,
        durationMs: Date.now() - started,
        truncated,
      })
    })
    child.on('close', (code, signal) => {
      clearTimeout(timer)
      if (activeChild === child) activeChild = null
      resolveRun({
        ok: code === 0 && !truncated,
        code,
        signal,
        stdout,
        stderr,
        durationMs: Date.now() - started,
        truncated,
      })
    })
  })
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  response.end(body)
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left))
  const b = Buffer.from(String(right))
  return a.length === b.length && timingSafeEqual(a, b)
}

const args = parseArgs(process.argv.slice(2))
if (args.help) {
  process.stdout.write(`${usage()}\n`)
  process.exit(0)
}
if (args.project) args.project = projectPath(args.project, { strict: true })

const htmlPath = args.html
if (!existsSync(htmlPath)) die(`artefact HTML introuvable: ${htmlPath}`)
let repo = null
if (args.repo) {
  try {
    repo = realpathSync(args.repo)
  } catch {
    die(`dépôt introuvable: ${args.repo}`)
  }
  if (!existsSync(join(repo, 'tools', 'lifecycle.mjs'))) {
    die(`dépôt invalide (tools/lifecycle.mjs absent): ${repo}`)
  }
}
const target = allowedTarget(args.target, repo, join(homedir(), '.claude'))
const version = readVersion(repo)
const token = randomBytes(24).toString('hex')
let origin = ''
const profiles = profileNames(repo)
const auditPath = args.audit
const rate = new Map()
let activeAction = null
let activeChild = null

function redact(value, key = '') {
  if (Array.isArray(value)) return value.map((item) => redact(item, key))
  if (value && typeof value === 'object') {
    const result = {}
    for (const [entryKey, entry] of Object.entries(value)) {
      result[entryKey] = redact(entry, entryKey)
    }
    return result
  }
  if (/secret|token|password|credential|api[_-]?key|auth/i.test(key)) return '[redacted]'
  return value
}

function audit(entry) {
  try {
    mkdirSync(dirname(auditPath), { recursive: true })
    appendFileSync(
      auditPath,
      `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`,
      { mode: 0o600 },
    )
    chmodSync(auditPath, 0o600)
  } catch (error) {
    process.stderr.write(`bridge: audit indisponible: ${error.message}\n`)
  }
}

function allowRate(address) {
  const now = Date.now()
  const bucket = rate.get(address)
  if (!bucket || now - bucket.startedAt >= RATE_WINDOW_MS) {
    rate.set(address, { startedAt: now, count: 1 })
    return true
  }
  if (bucket.count >= RATE_MAX) return false
  bucket.count += 1
  return true
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? '/', origin || 'http://127.0.0.1')
    const path = url.pathname

    if (request.method === 'GET' && (path === '/' || path === '/index.html')) {
      let page = readFileSync(htmlPath, 'utf8')
      const nonce = randomBytes(16).toString('base64')
      page = page.replace("connect-src 'none'", "connect-src 'self'")
      page = page.replace("script-src 'unsafe-inline'", `script-src 'nonce-${nonce}'`)
      page = page.replace(/<script(?![^>]*\bnonce=)/g, `<script nonce="${nonce}"`)
      const pageProject = projectPath(url.searchParams.get('project')) ?? args.project
      const bridge = JSON.stringify({ token, repo, target, version, project: pageProject }).replace(
        /</g,
        '\\u003c',
      )
      const injection = `<script nonce="${nonce}">window.__CC_BRIDGE__ = ${bridge};</script>`
      if (page.includes('<script nonce="')) {
        page = page.replace(/<script nonce="[^"]+">window\.__CC_DATA__/, (match) => `${injection}\n  ${match}`)
      } else {
        page = page.replace('</head>', `${injection}</head>`)
      }
      response.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      })
      response.end(page)
      return
    }

    if (request.method === 'GET' && path === '/favicon.ico') {
      response.writeHead(204)
      response.end()
      return
    }

    const pwaRoutes = {
      '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json; charset=utf-8'],
      '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
      '/icon.svg': ['icon.svg', 'image/svg+xml'],
    }
    if (request.method === 'GET' && pwaRoutes[path]) {
      const [name, type] = pwaRoutes[path]
      const asset = join(dirname(htmlPath), name)
      if (!existsSync(asset)) {
        sendJson(response, 404, { ok: false, error: 'not found' })
        return
      }
      response.writeHead(200, {
        'content-type': type,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      })
      response.end(readFileSync(asset))
      return
    }

    if (request.method === 'GET' && path === '/healthz') {
      sendJson(response, 200, { ok: true, version, pid: process.pid, url: origin })
      return
    }

    if (!path.startsWith('/api/')) {
      sendJson(response, 404, { ok: false, error: 'not found' })
      return
    }

    const requestOrigin = request.headers.origin
    if (requestOrigin && requestOrigin !== origin) {
      sendJson(response, 403, { ok: false, error: 'origine refusée' })
      return
    }
    const authorization = String(request.headers.authorization ?? '')
    const provided = authorization.replace(/^Bearer\s+/i, '')
    if (!authorization.startsWith('Bearer ') || !safeEqual(provided, token)) {
      sendJson(response, 401, { ok: false, error: 'unauthorized' })
      return
    }

    if (request.method === 'GET' && path === '/api/health') {
      sendJson(response, 200, {
        ok: true,
        version,
        repo: Boolean(repo),
        repoPath: repo,
        target,
        project: args.project,
        profiles: [...profiles],
        actions: ['inventory', 'status', 'doctor', 'validate', 'secret-scan', 'render', 'deploy', 'undeploy', 'smoke', 'supervisor', 'ui-check', 'ui-update', 'plugin-list', 'plugin-install', 'plugin-update', 'plugin-uninstall', 'plugin-enable', 'plugin-disable'],
      })
      return
    }

    if (request.method === 'POST' && path === '/api/cancel') {
      const cancelled = Boolean(activeChild)
      if (activeChild) {
        activeChild.kill('SIGTERM')
        const child = activeChild
        setTimeout(() => {
          try {
            child.kill('SIGKILL')
          } catch {
            /* déjà terminé */
          }
        }, 2000).unref()
      }
      audit({ action: 'cancel', cancelled, remote: request.socket.remoteAddress ?? null })
      sendJson(response, 200, { ok: true, cancelled })
      return
    }

    if (request.method === 'POST' && path === '/api/run') {
      if (!allowRate(request.socket.remoteAddress ?? 'local')) {
        sendJson(response, 429, { ok: false, error: 'trop de requêtes, réessayez dans une minute' })
        return
      }
      if (activeAction) {
        sendJson(response, 429, { ok: false, error: `action déjà en cours: ${activeAction}` })
        return
      }
      let raw = ''
      for await (const chunk of request) {
        raw += chunk
        if (raw.length > MAX_BODY) {
          sendJson(response, 413, { ok: false, error: 'corps trop volumineux' })
          return
        }
      }
      let payload
      try {
        payload = JSON.parse(raw)
      } catch {
        sendJson(response, 400, { ok: false, error: 'JSON invalide' })
        return
      }
      const action = payload?.action
      if (typeof action !== 'string' || !/^[a-z][a-z0-9-]*$/.test(action)) {
        sendJson(response, 400, { ok: false, error: 'action invalide' })
        return
      }
      let command
      let commandArgs
      try {
        ;[command, commandArgs] = actionCommand(repo, action, payload?.options ?? {})
      } catch (error) {
        sendJson(response, 400, { ok: false, error: error.message })
        return
      }
      activeAction = action
      let result
      try {
        result = await runProcess(command, commandArgs, repo)
      } finally {
        activeAction = null
        activeChild = null
      }
      audit({
        action,
        options: redact(payload?.options ?? {}),
        ok: result.ok,
        code: result.code,
        durationMs: result.durationMs,
        truncated: result.truncated,
        remote: request.socket.remoteAddress ?? null,
      })
      sendJson(response, 200, {
        ...result,
        action,
        command: commandLabel(command, commandArgs),
      })
      return
    }

    sendJson(response, 404, { ok: false, error: 'not found' })
  } catch (error) {
    sendJson(response, 500, { ok: false, error: error.message })
  }
})

server.listen(args.port, '127.0.0.1', () => {
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : args.port
  origin = `http://127.0.0.1:${port}`
  writeState(port)
  process.stdout.write(`BRIDGE_URL=${origin}\n`)
})

function shutdown() {
  removeState()
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 1000).unref()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
process.on('exit', removeState)
