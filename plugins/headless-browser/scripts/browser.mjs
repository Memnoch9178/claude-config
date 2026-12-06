#!/usr/bin/env node
/**
 * Navigateur headless natif pour Claude Code.
 *
 * Pilote un Chrome/Chromium local via le Chrome DevTools Protocol, sans
 * dependance npm. Profil ephemere, telechargements refuses, processus ferme
 * apres chaque commande.
 *
 *   node browser.mjs doctor [--json]
 *   node browser.mjs open <url> [--wait <selecteur>] [--screenshot <fichier>]
 *   node browser.mjs text <url> [--selector <css>] [--max-chars <n>]
 *   node browser.mjs html <url> [--selector <css>]
 *   node browser.mjs eval <url> <expression>
 *   node browser.mjs screenshot <url> <fichier.png> [--full-page]
 *   node browser.mjs pdf <url> <fichier.pdf>
 *   node browser.mjs click <url> <selecteur>
 *   node browser.mjs fill <url> <selecteur> [valeur] [--value-file <fichier>]
 *   node browser.mjs wait <url> <selecteur> [--text <texte>]
 *   node browser.mjs console <url> [--duration <ms>]
 *   node browser.mjs snapshot <url>
 */
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { promises as dns } from 'node:dns'
import { connect as connectNet, createServer as createNetServer, isIP } from 'node:net'
import {
  accessSync,
  chmodSync,
  constants as fsConstants,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const VERSION = '0.1.2'
const DEFAULT_WIDTH = 1280
const DEFAULT_HEIGHT = 800
const DEFAULT_TIMEOUT = 30000
const DEFAULT_WAIT_TIMEOUT = 10000
const DEFAULT_MAX_CHARS = 20000
const MAX_SCREENSHOT_HEIGHT = 20000
const MAX_SCREENSHOT_WIDTH = 10000
const MAX_CONSOLE_EVENTS = 500
const MAX_AX_NODES = 300
const MAX_INPUT_BYTES = 1024 * 1024

const BOOLEAN_OPTIONS = new Set([
  'json',
  'pretty',
  'full-page',
  'allow-file',
  'allow-loopback',
  'allow-private',
  'no-sandbox',
  'include-text',
  'value-stdin',
  'help',
])
const VALUE_OPTIONS = new Set([
  'browser',
  'timeout',
  'wait',
  'wait-text',
  'wait-timeout',
  'width',
  'height',
  'selector',
  'duration',
  'max-chars',
  'screenshot',
  'value-file',
  'actions',
])

export class CliError extends Error {
  constructor(message, exitCode = 1) {
    super(message)
    this.name = 'CliError'
    this.exitCode = exitCode
  }
}

export class UsageError extends CliError {
  constructor(message) {
    super(message, 2)
  }
}

export class BrowserNotFoundError extends CliError {
  constructor(message) {
    super(message, 3)
  }
}

export function usage() {
  return [
    'usage: node browser.mjs <commande> [options]',
    '',
    '  doctor                         detecte le navigateur et ses capacites',
    '  open <url>                     ouvre une page, retourne titre/url/statut',
    '  text <url>                     extrait le texte visible',
    '  html <url>                     extrait le HTML',
    '  eval <url> <expression>        evalue du JavaScript dans la page',
    '  screenshot <url> <fichier>     capture PNG (--full-page pour la page entiere)',
    '  pdf <url> <fichier>            imprime en PDF',
    '  click <url> <selecteur>        clique au centre d un element',
    '  fill <url> <selecteur> [val]   remplit un champ (--value-file ou --value-stdin)',
    '  press <url> <touche>           presse une touche (--selector pour focaliser)',
    '  run <url> --actions <fichier>  execute une suite d actions dans une session',
    '                                 (fichier JSON, ou - pour stdin)',
    '  wait <url> <selecteur>         attend un selecteur (ou --text <texte>)',
    '  console <url>                  collecte console, erreurs et journaux',
    '  snapshot <url>                 arbre d accessibilite simplifie',
    '',
    'options communes:',
    '  --browser <chemin>             binaire Chrome/Chromium explicite',
    '  --width <px> --height <px>     viewport (defaut 1280x800)',
    '  --timeout <ms>                 delai global (defaut 30000)',
    '  --wait <selector>              attend un selecteur apres navigation',
    '  --wait-timeout <ms>            delai d attente (defaut 10000)',
    '  --allow-file                   autorise file:// (desactive par defaut)',
    '  --allow-loopback               autorise loopback pour un test local explicite',
    '  --allow-private                autorise les adresses privees/link-local',
    '  --no-sandbox                   necessaire dans certains conteneurs',
    '  --pretty                       JSON indente',
    '',
    'Toutes les commandes retournent du JSON sur stdout. Le profil navigateur',
    'est ephemere, les telechargements sont refuses et le processus est ferme.',
  ].join('\n')
}

export function parseCli(argv) {
  const args = { command: argv[0] ?? null, positionals: [], options: {} }
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--') {
      args.positionals.push(...argv.slice(index + 1))
      break
    }
    if (!arg.startsWith('--')) {
      args.positionals.push(arg)
      continue
    }
    const equals = arg.indexOf('=')
    const key = equals === -1 ? arg.slice(2) : arg.slice(2, equals)
    const inline = equals === -1 ? null : arg.slice(equals + 1)
    if (BOOLEAN_OPTIONS.has(key)) {
      if (inline !== null) throw new UsageError(`option booleenne avec valeur: --${key}`)
      args.options[key] = true
    } else if (VALUE_OPTIONS.has(key)) {
      const value = inline ?? argv[(index += 1)]
      if (value === undefined || value === '') throw new UsageError(`--${key} exige une valeur`)
      args.options[key] = value
    } else {
      throw new UsageError(`option inconnue: --${key}`)
    }
  }
  return args
}

export function validateUrl(input, { allowFile = false } = {}) {
  if (typeof input !== 'string' || !input.trim()) throw new UsageError('URL vide')
  let url
  try {
    url = new URL(input)
  } catch {
    throw new UsageError(`URL invalide: ${input}`)
  }
  if (url.username || url.password) {
    throw new UsageError('URL avec identifiants refusee: utiliser un stockage de secrets dedie')
  }
  if (url.protocol === 'http:' || url.protocol === 'https:') return url
  if (url.protocol === 'file:') {
    if (!allowFile) throw new UsageError('file:// refuse sans --allow-file')
    return url
  }
  throw new UsageError(`protocole non supporte: ${url.protocol}`)
}

const PRIVATE_IPV4 = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
]

function ipv4ToInt(address) {
  const parts = address.split('.').map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return null
  }
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]
}

function inIpv4Range(address, base, bits) {
  const value = ipv4ToInt(address)
  const network = ipv4ToInt(base)
  if (value === null || network === null) return false
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0
  return (value & mask) === (network & mask)
}

export function classifyIp(input) {
  const address = String(input ?? '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapped) return classifyIp(mapped[1])
  const mappedHex = address.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/)
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16)
    const lo = parseInt(mappedHex[2], 16)
    return classifyIp(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`)
  }
  if (isIP(address) === 4) {
    if (inIpv4Range(address, '127.0.0.0', 8)) return 'loopback'
    for (const [base, bits] of PRIVATE_IPV4) {
      if (inIpv4Range(address, base, bits)) return 'private'
    }
    return 'public'
  }
  if (isIP(address) === 6) {
    if (address === '::1') return 'loopback'
    if (address === '::') return 'private'
    if (/^f[cd]/.test(address)) return 'private'
    if (/^fe[89ab]/.test(address)) return 'private'
    if (/^ff/.test(address)) return 'private'
    if (address.startsWith('2001:db8')) return 'private'
    return 'public'
  }
  return 'unknown'
}

export function bareHostname(hostname) {
  return String(hostname ?? '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '')
}

function policyForKind(kind, host, options) {
  if (kind === 'loopback' && !options.allowLoopback) {
    throw new UsageError(
      `adresse loopback bloquee: ${host} (utiliser --allow-loopback pour un test local explicitement autorise)`,
    )
  }
  if (kind === 'private' && !options.allowPrivate) {
    throw new UsageError(
      `adresse privee ou link-local bloquee: ${host} (utiliser --allow-private si le perimetre l autorise)`,
    )
  }
  return kind
}

export async function resolveAllowedAddress(
  hostname,
  { allowPrivate = false, allowLoopback = false, cache = new Map() } = {},
) {
  const host = bareHostname(hostname)
  if (!host) throw new UsageError('hote vide')
  const options = { allowPrivate, allowLoopback }
  if (host === 'localhost' || host.endsWith('.localhost')) {
    policyForKind('loopback', host, options)
    return { kind: 'loopback', address: '127.0.0.1' }
  }
  const literal = classifyIp(host)
  if (literal === 'loopback') {
    policyForKind('loopback', host, options)
    return { kind: 'loopback', address: host }
  }
  if (literal === 'private') {
    policyForKind('private', host, options)
    return { kind: 'private', address: host }
  }
  if (literal === 'public') return { kind: 'public', address: host }
  if (isIP(host) !== 0) throw new UsageError(`adresse IP invalide: ${host}`)

  if (cache.has(host)) return cache.get(host)
  let records
  try {
    records = await dns.lookup(host, { all: true, verbatim: true })
  } catch (error) {
    throw new CliError(`resolution DNS impossible pour ${host}: ${error.code ?? error.message}`, 4)
  }
  if (!records.length) throw new CliError(`resolution DNS vide pour ${host}`, 4)
  const kinds = records.map((record) => classifyIp(record.address))
  const addresses = records.map((record) => record.address).join(', ')
  const hasPrivate = kinds.includes('private')
  const hasLoopback = kinds.includes('loopback')
  if (hasLoopback) policyForKind('loopback', `${host} (${addresses})`, options)
  if (hasPrivate) policyForKind('private', `${host} (${addresses})`, options)
  const kind = hasPrivate ? 'private' : hasLoopback ? 'loopback' : 'public'
  const preferred =
    [...records].sort(
      (left, right) => (isIP(left.address) === 4 ? 0 : 1) - (isIP(right.address) === 4 ? 0 : 1),
    )[0]?.address ?? records[0].address
  const result = { kind, address: preferred }
  cache.set(host, result)
  return result
}

export async function assertHostAllowed(hostname, options = {}) {
  return (await resolveAllowedAddress(hostname, options)).kind
}

export async function assertUrlAllowed(url, options = {}) {
  if (url.protocol === 'file:') return 'file'
  if (url.protocol === 'http:' || url.protocol === 'https:') {
    return assertHostAllowed(url.hostname, options)
  }
  throw new UsageError(`protocole non supporte: ${url.protocol}`)
}

function splitHostPort(value, fallbackPort) {
  const text = String(value ?? '')
  const ipv6 = text.match(/^\[([^\]]+)\](?::(\d+))?$/)
  if (ipv6) return { host: ipv6[1], port: Number(ipv6[2] ?? fallbackPort) }
  const index = text.lastIndexOf(':')
  if (index === -1 || text.indexOf(':') !== index) return { host: text, port: fallbackPort }
  return { host: text.slice(0, index), port: Number(text.slice(index + 1)) }
}

/**
 * Proxy HTTP local qui resout lui-meme le nom, applique la politique reseau et
 * connecte l'adresse validee. Chrome ne peut donc pas resoudre un autre IP
 * apres le controle (rebinding DNS), et les WebSocket passent par le meme
 * chemin (CONNECT ou Upgrade HTTP).
 */
export async function startValidatingProxy(options = {}) {
  const cache = new Map()
  const blocked = []
  const server = createNetServer((client) => {
    client.once('error', () => client.destroy())
    let buffer = Buffer.alloc(0)
    const onData = async (chunk) => {
      buffer = Buffer.concat([buffer, chunk])
      if (buffer.length > 65536) {
        client.destroy()
        return
      }
      const headerEnd = buffer.indexOf('\r\n\r\n')
      if (headerEnd === -1) return
      client.removeListener('data', onData)
      const head = buffer.subarray(0, headerEnd).toString('latin1')
      const rest = buffer.subarray(headerEnd + 4)
      const [requestLine, ...headerLines] = head.split('\r\n')
      const [method, target] = String(requestLine ?? '').split(' ')
      try {
        if (!method || !target) throw new UsageError('requete proxy invalide')
        if (method === 'CONNECT') {
          const { host, port } = splitHostPort(target, 443)
          const { address } = await resolveAllowedAddress(host, { ...options, cache })
          const upstream = connectNet({ host: address, port })
          upstream.once('error', () => client.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'))
          upstream.once('connect', () => {
            client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
            if (rest.length) upstream.write(rest)
            client.pipe(upstream)
            upstream.pipe(client)
          })
          return
        }
        const url = new URL(target)
        if (url.protocol !== 'http:') throw new UsageError('proxy: protocole non supporte')
        const { address } = await resolveAllowedAddress(url.hostname, { ...options, cache })
        const port = Number(url.port || 80)
        const lines = headerLines.filter(
          (line) => !/^proxy-connection:/i.test(line) && !/^connection:/i.test(line),
        )
        lines.push('Connection: close')
        const upstream = connectNet({ host: address, port })
        upstream.once('error', () => client.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'))
        upstream.once('connect', () => {
          upstream.write(
            `${method} ${url.pathname}${url.search} HTTP/1.1\r\n${lines.join('\r\n')}\r\n\r\n`,
          )
          if (rest.length) upstream.write(rest)
          client.pipe(upstream)
          upstream.pipe(client)
          upstream.once('end', () => client.end())
        })
      } catch (error) {
        blocked.push({ url: target, reason: error.message })
        client.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n')
      }
    }
    client.on('data', onData)
  })
  await new Promise((resolvePromise, rejectPromise) => {
    const onError = (error) => rejectPromise(error)
    server.once('error', onError)
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', onError)
      resolvePromise()
    })
  })
  const port = server.address().port
  return {
    url: `http://127.0.0.1:${port}`,
    blocked,
    close: () =>
      new Promise((resolvePromise) => {
        server.close(() => resolvePromise())
      }),
  }
}

export function truncate(value, maxChars = DEFAULT_MAX_CHARS) {
  const text = String(value ?? '')
  if (text.length <= maxChars) return { text, truncated: false, totalChars: text.length }
  return { text: text.slice(0, maxChars), truncated: true, totalChars: text.length }
}

export function isExecutable(path) {
  try {
    const stats = statSync(path)
    if (!stats.isFile()) return false
    if (process.platform !== 'win32') accessSync(path, fsConstants.X_OK)
    return true
  } catch {
    return false
  }
}

function safeReaddir(directory) {
  try {
    return readdirSync(directory, { withFileTypes: true })
  } catch {
    return []
  }
}

function scanForExecutables(root, maxDepth = 6) {
  const names = new Set([
    'chrome',
    'chromium',
    'chromium-browser',
    'chrome-headless-shell',
    'headless_shell',
    'chrome.exe',
    'chromium.exe',
    'chrome-headless-shell.exe',
    'headless_shell.exe',
  ])
  const found = []
  const walk = (directory, depth) => {
    if (depth > maxDepth) return
    for (const entry of safeReaddir(directory)) {
      if (entry.isSymbolicLink()) continue
      const path = join(directory, entry.name)
      if (entry.isDirectory()) walk(path, depth + 1)
      else if (entry.isFile() && names.has(entry.name)) found.push(path)
    }
  }
  walk(root, 0)
  return found
}

export function browserCandidates({
  env = process.env,
  platform = process.platform,
  home = homedir(),
} = {}) {
  const candidates = []
  const add = (path) => {
    if (path && !candidates.includes(path)) candidates.push(path)
  }
  for (const key of [
    'CLAUDE_BROWSER_BIN',
    'CHROME_PATH',
    'PUPPETEER_EXECUTABLE_PATH',
    'PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH',
  ]) {
    add(env[key])
  }
  if (platform === 'darwin') {
    for (const path of [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    ]) add(path)
  } else if (platform === 'win32') {
    for (const root of [env.LOCALAPPDATA, env.PROGRAMFILES, env['PROGRAMFILES(X86)']]) {
      if (!root) continue
      add(join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'))
      add(join(root, 'Chromium', 'Application', 'chrome.exe'))
      add(join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
    }
  } else {
    for (const path of [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
      '/usr/bin/microsoft-edge',
      '/usr/bin/microsoft-edge-stable',
    ]) add(path)
  }
  for (const root of [
    join(home, '.cache', 'puppeteer'),
    join(home, '.cache', 'ms-playwright'),
    env.PLAYWRIGHT_BROWSERS_PATH,
  ].filter(Boolean)) {
    for (const path of scanForExecutables(root)) add(path)
  }
  return candidates
}

function browserScore(path) {
  const name = basename(path).toLowerCase()
  if (name.includes('headless')) return 0
  if (path.includes(`${join('.cache', 'puppeteer')}`)) return 1
  if (path.includes(`${join('.cache', 'ms-playwright')}`)) return 2
  if (name.includes('chrome') || name.includes('chromium')) return 3
  return 4
}

export function resolveBrowser(explicit, options = {}) {
  if (explicit) {
    const path = resolve(explicit)
    if (!isExecutable(path)) throw new BrowserNotFoundError(`navigateur introuvable ou non executable: ${path}`)
    return realpathSync(path)
  }
  const env = options.env ?? process.env
  const fromEnvironment = env.CLAUDE_BROWSER_BIN
  if (fromEnvironment && isExecutable(fromEnvironment)) return realpathSync(fromEnvironment)
  const ranked = browserCandidates(options).sort((a, b) => browserScore(a) - browserScore(b))
  for (const candidate of ranked) {
    if (isExecutable(candidate)) return realpathSync(candidate)
  }
  throw new BrowserNotFoundError(
    'aucun Chrome/Chromium trouve. Definir CLAUDE_BROWSER_BIN, ou installer Chrome/Chromium. ' +
      'Un cache Puppeteer existant est detecte automatiquement.',
  )
}

function browserVersion(path) {
  const result = spawnSync(path, ['--version'], { encoding: 'utf8', timeout: 5000, windowsHide: true })
  if (result.status !== 0) return null
  return (result.stdout || result.stderr || '').trim() || null
}

export function buildLaunchArgs(profile, options = {}) {
  const binary = String(options.binary ?? '')
  const width = options.width ?? DEFAULT_WIDTH
  const height = options.height ?? DEFAULT_HEIGHT
  const args = [
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-default-apps',
    '--disable-extensions',
    '--disable-sync',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--hide-scrollbars',
    '--mute-audio',
    '--disable-notifications',
    '--deny-permission-prompts',
    '--password-store=basic',
    '--use-mock-keychain',
    `--window-size=${width},${height}`,
  ]
  if (!/headless[-_]?shell/i.test(basename(binary))) args.unshift('--headless=new')
  if (options.noSandbox) args.push('--no-sandbox')
  if (options.allowFile) args.push('--allow-file-access-from-files')
  if (options.proxyUrl) {
    args.push(`--proxy-server=${options.proxyUrl}`)
    args.push('--proxy-bypass-list=<-loopback>')
    args.push('--disable-quic')
    args.push('--force-webrtc-ip-handling-policy=disable_non_proxied_udp')
  }
  args.push('about:blank')
  return args
}

function waitForChildExit(child, timeout) {
  if (child.exitCode !== null) return Promise.resolve()
  return new Promise((resolvePromise) => {
    const timer = setTimeout(() => resolvePromise(), timeout)
    child.once('exit', () => {
      clearTimeout(timer)
      resolvePromise()
    })
  })
}

async function waitForDevTools(profile, child, stderr, timeout) {
  const portFile = join(profile, 'DevToolsActivePort')
  const started = Date.now()
  while (Date.now() - started < timeout) {
    if (child.exitCode !== null) {
      throw new CliError(
        `le navigateur s est arrete au demarrage (code ${child.exitCode}). ${stderr().slice(-1200)}`,
        4,
      )
    }
    try {
      const content = readFileSync(portFile, 'utf8').trim()
      if (content) {
        const [port, path] = content.split('\n')
        if (/^\d+$/.test(port ?? '') && path) return { port: Number(port), path }
      }
    } catch {
      /* le fichier n existe pas encore */
    }
    await delay(50)
  }
  throw new CliError(`demarrage du navigateur expire apres ${timeout} ms`, 4)
}

function openWebSocket(url, timeout) {
  return new Promise((resolvePromise, rejectPromise) => {
    let socket
    try {
      socket = new WebSocket(url)
    } catch (error) {
      rejectPromise(new CliError(`connexion CDP impossible: ${error.message}`, 4))
      return
    }
    const timer = setTimeout(() => {
      try {
        socket.close()
      } catch {
        /* ignore */
      }
      rejectPromise(new CliError('connexion CDP expiree', 4))
    }, timeout)
    socket.addEventListener(
      'open',
      () => {
        clearTimeout(timer)
        resolvePromise(socket)
      },
      { once: true },
    )
    socket.addEventListener(
      'error',
      () => {
        clearTimeout(timer)
        rejectPromise(new CliError('connexion CDP refusee', 4))
      },
      { once: true },
    )
  })
}

export class ChromeSession {
  constructor({ child, profile, socket, stderr, proxy }) {
    this.child = child
    this.profile = profile
    this.socket = socket
    this.stderr = stderr
    this.proxy = proxy
    this.nextId = 1
    this.pending = new Map()
    this.waiters = []
    this.listeners = new Map()
    this.closed = false
    this.closing = null
    socket.addEventListener('message', (event) => this.onMessage(event))
    socket.addEventListener('close', () => this.failAll(new CliError('connexion CDP fermee', 4)))
  }

  static async launch(options = {}) {
    if (typeof WebSocket !== 'function') {
      throw new CliError('Node 22 ou superieur est requis (WebSocket global absent)', 3)
    }
    const binary = resolveBrowser(options.browser)
    const profile = mkdtempSync(join(tmpdir(), 'claude-headless-browser-'))
    const proxy = await startValidatingProxy(options)
    const args = buildLaunchArgs(profile, { ...options, binary, proxyUrl: proxy.url })
    const child = spawn(binary, args, {
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    })
    let stderrText = ''
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk) => {
      stderrText = `${stderrText}${chunk}`.slice(-8000)
    })
    const stderr = () => stderrText
    try {
      const { port, path } = await waitForDevTools(profile, child, stderr, options.timeout ?? DEFAULT_TIMEOUT)
      const socket = await openWebSocket(`ws://127.0.0.1:${port}${path}`, options.timeout ?? DEFAULT_TIMEOUT)
      return new ChromeSession({ child, profile, socket, stderr, proxy })
    } catch (error) {
      try {
        child.kill('SIGKILL')
      } catch {
        /* ignore */
      }
      await Promise.race([proxy.close(), delay(1000)])
      rmSync(profile, { recursive: true, force: true })
      throw error
    }
  }

  onMessage(event) {
    let message
    try {
      message = JSON.parse(typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString('utf8'))
    } catch {
      return
    }
    if (message.id) {
      const pending = this.pending.get(message.id)
      if (!pending) return
      this.pending.delete(message.id)
      if (message.error) {
        pending.reject(
          new CliError(`${pending.method} a echoue: ${message.error.message ?? JSON.stringify(message.error)}`, 4),
        )
      } else {
        pending.resolve(message.result)
      }
      return
    }
    if (!message.method) return
    for (const listener of this.listeners.get(message.method) ?? []) listener(message.params)
    for (const waiter of [...this.waiters]) {
      if (waiter.method !== message.method) continue
      if (waiter.predicate && !waiter.predicate(message.params)) continue
      this.waiters.splice(this.waiters.indexOf(waiter), 1)
      if (waiter.timer) clearTimeout(waiter.timer)
      waiter.resolve(message.params)
    }
  }

  failAll(error) {
    for (const pending of this.pending.values()) pending.reject(error)
    this.pending.clear()
    for (const waiter of this.waiters) {
      if (waiter.timer) clearTimeout(waiter.timer)
      waiter.reject(error)
    }
    this.waiters = []
  }

  send(method, params = {}, sessionId) {
    if (this.closed) return Promise.reject(new CliError('session CDP fermee', 4))
    const id = this.nextId++
    const payload = { id, method, params }
    if (sessionId) payload.sessionId = sessionId
    return new Promise((resolvePromise, rejectPromise) => {
      this.pending.set(id, { resolve: resolvePromise, reject: rejectPromise, method })
      try {
        this.socket.send(JSON.stringify(payload))
      } catch (error) {
        this.pending.delete(id)
        rejectPromise(new CliError(`envoi CDP impossible: ${error.message}`, 4))
      }
    })
  }

  on(method, listener) {
    const list = this.listeners.get(method) ?? []
    list.push(listener)
    this.listeners.set(method, list)
    return () => {
      const current = this.listeners.get(method) ?? []
      this.listeners.set(
        method,
        current.filter((item) => item !== listener),
      )
    }
  }

  once(method, predicate, timeout) {
    return new Promise((resolvePromise, rejectPromise) => {
      const waiter = { method, predicate, resolve: resolvePromise, reject: rejectPromise, timer: null }
      if (timeout > 0) {
        waiter.timer = setTimeout(() => {
          this.waiters = this.waiters.filter((item) => item !== waiter)
          rejectPromise(new CliError(`delai depasse en attendant ${method}`, 4))
        }, timeout)
      }
      this.waiters.push(waiter)
    })
  }

  killNow() {
    try {
      this.child.kill('SIGKILL')
    } catch {
      /* ignore */
    }
    try {
      void this.proxy?.close()
    } catch {
      /* ignore */
    }
    try {
      rmSync(this.profile, { recursive: true, force: true })
    } catch {
      /* ignore */
    }
  }

  async close() {
    if (this.closing) return this.closing
    this.closing = this.doClose()
    return this.closing
  }

  async doClose() {
    try {
      await Promise.race([this.send('Browser.close'), delay(2000)])
    } catch {
      /* la connexion peut se fermer avant la reponse */
    }
    this.closed = true
    try {
      this.socket.close()
    } catch {
      /* ignore */
    }
    try {
      this.child.kill('SIGTERM')
    } catch {
      /* ignore */
    }
    await waitForChildExit(this.child, 2000)
    if (this.child.exitCode === null) {
      try {
        this.child.kill('SIGKILL')
      } catch {
        /* ignore */
      }
      await waitForChildExit(this.child, 1000)
    }
    try {
      await Promise.race([this.proxy?.close(), delay(1000)])
    } catch {
      /* ignore */
    }
    try {
      rmSync(this.profile, { recursive: true, force: true })
    } catch {
      /* ignore */
    }
  }
}

async function installNetworkGuard(session, page, options) {
  const cache = new Map()
  try {
    await session.send(
      'Fetch.enable',
      { patterns: [{ urlPattern: '*', requestStage: 'Request' }] },
      page.sessionId,
    )
  } catch (error) {
    throw new CliError(`impossible d activer le garde reseau: ${error.message}`, 4)
  }
  session.on('Fetch.requestPaused', async (params) => {
    const requestId = params.requestId
    const raw = params.request?.url ?? ''
    try {
      let protocol = ''
      try {
        protocol = new URL(raw).protocol
      } catch {
        /* requete sans URL exploitable */
      }
      if (protocol === 'http:' || protocol === 'https:') {
        await assertHostAllowed(new URL(raw).hostname, {
          allowPrivate: Boolean(options.allowPrivate),
          allowLoopback: Boolean(options.allowLoopback),
          cache,
        })
      } else if (protocol === 'file:' && !options.allowFile) {
        throw new UsageError('file:// refuse par la politique reseau')
      }
      await session.send('Fetch.continueRequest', { requestId }, page.sessionId)
    } catch (error) {
      page.blockedRequests.push({ url: raw, reason: error.message })
      try {
        await session.send(
          'Fetch.failRequest',
          { requestId, errorReason: 'BlockedByClient' },
          page.sessionId,
        )
      } catch {
        /* la requete peut deja etre terminee */
      }
    }
  })
}

function blockedRequestError(page) {
  const first = page.blockedRequests[0]
  return new CliError(
    `requete bloquee par la politique reseau: ${first?.url ?? 'inconnue'} (${first?.reason ?? 'refusee'})`,
    2,
  )
}

async function createPage(session, options) {
  const { targetId } = await session.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await session.send('Target.attachToTarget', { targetId, flatten: true })
  await session.send('Page.enable', {}, sessionId)
  await session.send('Runtime.enable', {}, sessionId)
  await session.send('Network.enable', {}, sessionId)
  await session.send('Log.enable', {}, sessionId)
  await session.send(
    'Emulation.setDeviceMetricsOverride',
    {
      width: options.width ?? DEFAULT_WIDTH,
      height: options.height ?? DEFAULT_HEIGHT,
      deviceScaleFactor: 1,
      mobile: false,
    },
    sessionId,
  )
  let downloadsDenied = false
  try {
    await session.send('Browser.setDownloadBehavior', { behavior: 'deny' })
    downloadsDenied = true
  } catch {
    /* certains builds exposent seulement Page.setDownloadBehavior */
  }
  if (!downloadsDenied) {
    try {
      await session.send('Page.setDownloadBehavior', { behavior: 'deny' }, sessionId)
      downloadsDenied = true
    } catch {
      /* echec ci-dessous */
    }
  }
  if (!downloadsDenied) throw new CliError('impossible de desactiver les telechargements', 4)
  const page = { targetId, sessionId, blockedRequests: [] }
  await installNetworkGuard(session, page, options)
  return page
}

async function evaluate(session, page, expression) {
  const result = await session.send(
    'Runtime.evaluate',
    {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    },
    page.sessionId,
  )
  if (result.exceptionDetails) {
    const description =
      result.exceptionDetails.exception?.description ??
      result.exceptionDetails.exception?.value ??
      result.exceptionDetails.text ??
      'erreur inconnue'
    throw new CliError(`evaluation echouee: ${description}`, 4)
  }
  return result.result?.value ?? null
}

async function waitForReady(session, page, timeout) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    try {
      const state = await evaluate(session, page, 'document.readyState')
      if (state === 'complete') return
    } catch {
      /* le contexte peut etre detruit pendant une navigation */
    }
    await delay(100)
  }
  throw new CliError(`page non prete apres ${timeout} ms`, 4)
}

async function waitForSelector(session, page, selector, timeout) {
  const started = Date.now()
  const expression = `(() => {
    try {
      return Boolean(document.querySelector(${JSON.stringify(selector)}))
    } catch (error) {
      return 'invalid:' + error.message
    }
  })()`
  while (Date.now() - started < timeout) {
    const value = await evaluate(session, page, expression)
    if (value === true) return
    if (typeof value === 'string' && value.startsWith('invalid:')) {
      throw new CliError(`selecteur invalide: ${value.slice(8)}`, 2)
    }
    await delay(100)
  }
  throw new CliError(`selecteur introuvable: ${selector}`, 4)
}

async function waitForText(session, page, text, timeout) {
  const started = Date.now()
  const expression = `(() => {
    const body = document.body
    return Boolean(body && (body.innerText || '').includes(${JSON.stringify(text)}))
  })()`
  while (Date.now() - started < timeout) {
    if (await evaluate(session, page, expression)) return
    await delay(100)
  }
  throw new CliError(`texte introuvable: ${text}`, 4)
}

async function navigate(session, page, url, options) {
  let mainResponse = null
  const off = session.on('Network.responseReceived', (params) => {
    if (params.type === 'Document') mainResponse = params.response
  })
  try {
    let result
    try {
      result = await session.send('Page.navigate', { url: url.href }, page.sessionId)
    } catch (error) {
      if (page.blockedRequests.length) throw blockedRequestError(page)
      throw error
    }
    if (result.errorText) {
      if (page.blockedRequests.length) throw blockedRequestError(page)
      throw new CliError(`navigation refusee: ${result.errorText}`, 4)
    }
    if (result.isDownload) throw new CliError('navigation vers un telechargement refusee', 4)
    try {
      await waitForReady(session, page, options.timeout ?? DEFAULT_TIMEOUT)
      if (options.wait) {
        await waitForSelector(session, page, options.wait, options.waitTimeout ?? DEFAULT_WAIT_TIMEOUT)
      }
      if (options.waitText) {
        await waitForText(session, page, options.waitText, options.waitTimeout ?? DEFAULT_WAIT_TIMEOUT)
      }
    } catch (error) {
      if (page.blockedRequests.length) throw blockedRequestError(page)
      throw error
    }
    if (page.blockedRequests.length) throw blockedRequestError(page)
    return { status: mainResponse?.status ?? null, finalUrl: mainResponse?.url ?? url.href }
  } finally {
    off()
  }
}

async function pageInfo(session, page) {
  return evaluate(
    session,
    page,
    `(() => ({ title: document.title, url: location.href, readyState: document.readyState }))()`,
  )
}

async function extractText(session, page, selector, maxChars) {
  const expression = selector
    ? `(() => {
        const el = document.querySelector(${JSON.stringify(selector)})
        return el ? (el.innerText ?? el.textContent ?? '') : null
      })()`
    : `(() => (document.body ? (document.body.innerText ?? '') : ''))()`
  const value = await evaluate(session, page, expression)
  if (value === null) throw new CliError(`selecteur introuvable: ${selector}`, 4)
  return truncate(value, maxChars)
}

async function extractHtml(session, page, selector, maxChars) {
  const expression = selector
    ? `(() => {
        const el = document.querySelector(${JSON.stringify(selector)})
        return el ? el.outerHTML : null
      })()`
    : `(() => (document.documentElement ? document.documentElement.outerHTML : ''))()`
  const value = await evaluate(session, page, expression)
  if (value === null) throw new CliError(`selecteur introuvable: ${selector}`, 4)
  return truncate(value, maxChars)
}

async function elementRect(session, page, selector) {
  const expression = `(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return null
    el.scrollIntoView({ block: 'center', inline: 'center' })
    const rect = el.getBoundingClientRect()
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      width: rect.width,
      height: rect.height,
      tag: el.tagName.toLowerCase(),
      text: (el.innerText ?? el.value ?? '').trim().slice(0, 200)
    }
  })()`
  const rect = await evaluate(session, page, expression)
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    throw new CliError(`element invisible ou introuvable: ${selector}`, 4)
  }
  return rect
}

async function click(session, page, selector) {
  const rect = await elementRect(session, page, selector)
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await session.send(
      'Input.dispatchMouseEvent',
      {
        type,
        x: rect.x,
        y: rect.y,
        button: 'left',
        clickCount: type === 'mouseMoved' ? 0 : 1,
      },
      page.sessionId,
    )
  }
  return { selector, tag: rect.tag, text: rect.text }
}

async function fill(session, page, selector, value) {
  const expression = `(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return { ok: false, reason: 'selector not found' }
    el.focus()
    if (el instanceof HTMLSelectElement) {
      el.value = ${JSON.stringify(value)}
    } else if (el.isContentEditable) {
      el.textContent = ${JSON.stringify(value)}
    } else if ('value' in el) {
      const proto = el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
      if (setter) setter.call(el, ${JSON.stringify(value)})
      else el.value = ${JSON.stringify(value)}
    } else {
      return { ok: false, reason: 'element not fillable' }
    }
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    return { ok: true, tag: el.tagName.toLowerCase() }
  })()`
  const result = await evaluate(session, page, expression)
  if (!result?.ok) throw new CliError(`remplissage refuse: ${result?.reason ?? 'inconnu'}`, 4)
  return { selector, tag: result.tag, chars: String(value).length }
}

async function press(session, page, key, selector) {
  if (!key) throw new UsageError('press exige une touche')
  if (selector) {
    await evaluate(
      session,
      page,
      `(() => {
        const el = document.querySelector(${JSON.stringify(selector)})
        if (!el) return false
        el.focus()
        return true
      })()`,
    )
  }
  const special = {
    Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 },
    Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 },
    Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 },
    Backspace: { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8, nativeVirtualKeyCode: 8 },
    Delete: { key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46, nativeVirtualKeyCode: 46 },
    ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40, nativeVirtualKeyCode: 40 },
    ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38, nativeVirtualKeyCode: 38 },
    ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37, nativeVirtualKeyCode: 37 },
    ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39, nativeVirtualKeyCode: 39 },
  }
  if (special[key]) {
    await session.send('Input.dispatchKeyEvent', { type: 'keyDown', ...special[key] }, page.sessionId)
    await session.send('Input.dispatchKeyEvent', { type: 'keyUp', ...special[key] }, page.sessionId)
  } else {
    await session.send('Input.insertText', { text: String(key) }, page.sessionId)
  }
  return { key }
}

async function runActions(session, page, actions) {
  if (!Array.isArray(actions) || actions.length === 0) {
    throw new UsageError('--actions doit contenir un tableau non vide')
  }
  if (actions.length > 100) throw new UsageError('--actions limite a 100 etapes')
  const steps = []
  for (let index = 0; index < actions.length; index += 1) {
    const action = actions[index]
    if (!action || typeof action !== 'object') {
      throw new UsageError(`action #${index + 1} invalide`)
    }
    const type = action.action ?? action.type
    try {
      let result
      if (type === 'fill') {
        if (!action.selector) throw new UsageError('fill sans selector')
        let value = action.value
        if (action.valueFile) value = readBoundedFile(action.valueFile)
        if (value === undefined) throw new UsageError('fill sans value ou valueFile')
        result = await fill(session, page, action.selector, String(value))
      } else if (type === 'click') {
        if (!action.selector) throw new UsageError('click sans selector')
        result = await click(session, page, action.selector)
      } else if (type === 'press') {
        result = await press(session, page, action.key, action.selector)
      } else if (type === 'wait') {
        if (!action.selector) throw new UsageError('wait sans selector')
        await waitForSelector(session, page, action.selector, action.timeout ?? 10000)
        result = { selector: action.selector }
      } else if (type === 'waitText') {
        if (!action.text) throw new UsageError('waitText sans text')
        await waitForText(session, page, action.text, action.timeout ?? 10000)
        result = { text: action.text }
      } else if (type === 'eval') {
        if (!action.expression) throw new UsageError('eval sans expression')
        result = { value: await evaluate(session, page, action.expression) }
      } else if (type === 'text') {
        const extracted = await extractText(session, page, action.selector, action.maxChars ?? DEFAULT_MAX_CHARS)
        result = extracted
      } else if (type === 'html') {
        const extracted = await extractHtml(session, page, action.selector, action.maxChars ?? DEFAULT_MAX_CHARS)
        result = extracted
      } else if (type === 'screenshot') {
        if (!action.path) throw new UsageError('screenshot sans path')
        result = await screenshot(session, page, action.path, { ...action, fullPage: action.fullPage })
      } else if (type === 'pdf') {
        if (!action.path) throw new UsageError('pdf sans path')
        result = await printPdf(session, page, action.path)
      } else if (type === 'sleep') {
        const ms = Number(action.ms ?? 0)
        if (!Number.isInteger(ms) || ms < 0 || ms > 30000) throw new UsageError('sleep ms hors bornes')
        await delay(ms)
        result = { ms }
      } else {
        throw new UsageError(`action inconnue: ${String(type)}`)
      }
      steps.push({ step: index + 1, action: type, ...result })
    } catch (error) {
      error.message = `action #${index + 1} (${String(type)}): ${error.message}`
      error.exitCode = error.exitCode ?? 4
      throw error
    }
  }
  return steps
}

async function screenshot(session, page, output, options) {
  const target = resolve(output)
  mkdirSync(dirname(target), { recursive: true })
  const params = { format: 'png', fromSurface: true }
  if (options.fullPage) {
    const metrics = await session.send('Page.getLayoutMetrics', {}, page.sessionId)
    const size = metrics.cssContentSize ?? metrics.contentSize
    const width = Math.ceil(size?.width ?? options.width ?? DEFAULT_WIDTH)
    const height = Math.ceil(size?.height ?? options.height ?? DEFAULT_HEIGHT)
    if (width > MAX_SCREENSHOT_WIDTH || height > MAX_SCREENSHOT_HEIGHT) {
      throw new CliError(
        `page trop grande pour une capture complete: ${width}x${height} (max ${MAX_SCREENSHOT_WIDTH}x${MAX_SCREENSHOT_HEIGHT})`,
        4,
      )
    }
    params.captureBeyondViewport = true
    params.clip = { x: 0, y: 0, width, height, scale: 1 }
  }
  const result = await session.send('Page.captureScreenshot', params, page.sessionId)
  const buffer = Buffer.from(result.data, 'base64')
  writeFileSync(target, buffer, { mode: 0o600 })
  try {
    chmodSync(target, 0o600)
  } catch {
    /* Windows peut ignorer chmod */
  }
  return {
    path: target,
    bytes: buffer.length,
    sha256: createHash('sha256').update(buffer).digest('hex'),
    fullPage: Boolean(options.fullPage),
  }
}

async function printPdf(session, page, output) {
  const target = resolve(output)
  mkdirSync(dirname(target), { recursive: true })
  const result = await session.send(
    'Page.printToPDF',
    { printBackground: true, preferCSSPageSize: true },
    page.sessionId,
  )
  const buffer = Buffer.from(result.data, 'base64')
  writeFileSync(target, buffer, { mode: 0o600 })
  try {
    chmodSync(target, 0o600)
  } catch {
    /* Windows peut ignorer chmod */
  }
  return {
    path: target,
    bytes: buffer.length,
    sha256: createHash('sha256').update(buffer).digest('hex'),
  }
}

async function collectConsole(session, page, url, options) {
  const events = []
  const push = (event) => {
    if (events.length < MAX_CONSOLE_EVENTS) events.push(event)
  }
  const offs = [
    session.on('Runtime.consoleAPICalled', (params) => {
      push({
        kind: 'console',
        level: params.type,
        text: (params.args ?? [])
          .map((arg) => arg.value ?? arg.description ?? arg.type ?? '')
          .join(' ')
          .slice(0, 2000),
      })
    }),
    session.on('Runtime.exceptionThrown', (params) => {
      push({
        kind: 'exception',
        text: (
          params.exceptionDetails?.exception?.description ??
          params.exceptionDetails?.text ??
          'exception inconnue'
        ).slice(0, 2000),
      })
    }),
    session.on('Log.entryAdded', (params) => {
      push({
        kind: 'log',
        level: params.entry?.level,
        text: String(params.entry?.text ?? '').slice(0, 2000),
        url: params.entry?.url ?? null,
      })
    }),
  ]
  try {
    const navigation = await navigate(session, page, url, options)
    await delay(options.duration ?? 1000)
    return { ...navigation, events, truncated: events.length >= MAX_CONSOLE_EVENTS }
  } finally {
    for (const off of offs) off()
  }
}

async function accessibilitySnapshot(session, page) {
  await session.send('Accessibility.enable', {}, page.sessionId)
  const tree = await session.send('Accessibility.getFullAXTree', {}, page.sessionId)
  const nodes = []
  for (const node of tree.nodes ?? []) {
    if (node.ignored) continue
    const role = node.role?.value ?? ''
    const name = node.name?.value ?? ''
    const value = node.value?.value ?? ''
    if (!role && !name) continue
    nodes.push({ role, name, value: typeof value === 'string' ? value.slice(0, 300) : value })
    if (nodes.length >= MAX_AX_NODES) break
  }
  return { nodes, truncated: nodes.length >= MAX_AX_NODES }
}

function intOption(options, key, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const raw = options[key]
  if (raw === undefined) return fallback
  if (!/^\d+$/.test(String(raw))) throw new UsageError(`--${key} doit etre un entier`)
  const value = Number(raw)
  if (value < min || value > max) throw new UsageError(`--${key} hors bornes (${min}..${max})`)
  return value
}

function normalizeOptions(parsed) {
  const options = { ...parsed.options }
  const aliases = {
    'full-page': 'fullPage',
    'allow-file': 'allowFile',
    'allow-loopback': 'allowLoopback',
    'allow-private': 'allowPrivate',
    'no-sandbox': 'noSandbox',
    'include-text': 'includeText',
    'value-stdin': 'valueStdin',
    'value-file': 'valueFile',
    'wait-text': 'waitText',
  }
  for (const [key, alias] of Object.entries(aliases)) {
    if (options[key] !== undefined) options[alias] = options[key]
  }
  options.width = intOption(options, 'width', DEFAULT_WIDTH, { min: 320, max: 5000 })
  options.height = intOption(options, 'height', DEFAULT_HEIGHT, { min: 200, max: 5000 })
  options.timeout = intOption(options, 'timeout', DEFAULT_TIMEOUT, { min: 1000, max: 120000 })
  options.waitTimeout = intOption(options, 'wait-timeout', DEFAULT_WAIT_TIMEOUT, {
    min: 100,
    max: 120000,
  })
  options.maxChars = intOption(options, 'max-chars', DEFAULT_MAX_CHARS, { min: 100, max: 1000000 })
  options.duration = intOption(options, 'duration', 1000, { min: 0, max: 30000 })
  return options
}

async function readStdin(limit = MAX_INPUT_BYTES) {
  const chunks = []
  let total = 0
  for await (const chunk of process.stdin) {
    total += chunk.length
    if (total > limit) throw new UsageError(`entree standard trop volumineuse (max ${limit} octets)`)
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '')
}

function readBoundedFile(path, limit = MAX_INPUT_BYTES) {
  const target = resolve(path)
  const stats = statSync(target)
  if (!stats.isFile()) throw new UsageError(`fichier attendu: ${target}`)
  if (stats.size > limit) throw new UsageError(`fichier trop volumineux: ${target} (max ${limit} octets)`)
  return readFileSync(target, 'utf8').replace(/\r?\n$/, '')
}

async function fillValue(options, positionals) {
  let value = positionals[2]
  if (options.valueFile) {
    value = readBoundedFile(options.valueFile)
  }
  if (options.valueStdin) {
    value = await readStdin()
  }
  if (value === undefined) throw new UsageError('fill exige une valeur, --value-file ou --value-stdin')
  return value
}

const KNOWN_COMMANDS = new Set([
  'doctor',
  'version',
  'open',
  'text',
  'html',
  'eval',
  'screenshot',
  'pdf',
  'click',
  'fill',
  'press',
  'run',
  'wait',
  'console',
  'snapshot',
])

async function runCommand(command, positionals, options) {
  if (!KNOWN_COMMANDS.has(command)) throw new UsageError(`commande inconnue: ${command}`)
  if (command === 'doctor') {
    const candidates = browserCandidates()
    const executable = candidates.filter(isExecutable)
    const ranked = executable.sort((a, b) => browserScore(a) - browserScore(b))
    const fromEnvironment =
      process.env.CLAUDE_BROWSER_BIN && isExecutable(process.env.CLAUDE_BROWSER_BIN)
        ? realpathSync(process.env.CLAUDE_BROWSER_BIN)
        : null
    const browser = fromEnvironment ?? ranked[0] ?? null
    const report = {
      ok: Boolean(browser),
      version: VERSION,
      platform: process.platform,
      arch: process.arch,
      node: process.version,
      webSocket: typeof WebSocket === 'function',
      browser,
      browserVersion: browser ? browserVersion(browser) : null,
      candidates: ranked,
      hint: browser
        ? null
        : 'Installer Chrome/Chromium ou definir CLAUDE_BROWSER_BIN. ' +
          'Le cache Puppeteer (~/.cache/puppeteer) est detecte automatiquement.',
    }
    return { data: report, human: !options.json }
  }

  if (command === 'version') {
    return {
      data: { ok: true, version: VERSION, node: process.version, browser: browserCandidates().find(isExecutable) ?? null },
    }
  }

  const url = positionals[0]
  if (!url) throw new UsageError(`${command} exige une URL`)
  const validated = validateUrl(url, { allowFile: Boolean(options.allowFile) })
  await assertUrlAllowed(validated, {
    allowPrivate: Boolean(options.allowPrivate),
    allowLoopback: Boolean(options.allowLoopback),
  })
  const session = await ChromeSession.launch(options)
  try {
    const page = await createPage(session, options)
    if (command === 'open') {
      const navigation = await navigate(session, page, validated, options)
      const info = await pageInfo(session, page)
      const report = { ok: true, ...info, ...navigation }
      if (options.includeText) {
        const extracted = await extractText(session, page, options.selector, options.maxChars)
        report.text = extracted.text
        report.textTruncated = extracted.truncated
        report.textTotalChars = extracted.totalChars
      }
      if (options.screenshot) report.screenshot = await screenshot(session, page, options.screenshot, options)
      return { data: report }
    }
    if (command === 'text') {
      await navigate(session, page, validated, options)
      const extracted = await extractText(session, page, options.selector, options.maxChars)
      return { data: { ok: true, url: validated.href, ...extracted } }
    }
    if (command === 'html') {
      await navigate(session, page, validated, options)
      const extracted = await extractHtml(session, page, options.selector, options.maxChars)
      return { data: { ok: true, url: validated.href, ...extracted } }
    }
    if (command === 'eval') {
      const expression = positionals[1]
      if (!expression) throw new UsageError('eval exige une expression JavaScript')
      await navigate(session, page, validated, options)
      const value = await evaluate(session, page, expression)
      return { data: { ok: true, url: validated.href, value } }
    }
    if (command === 'screenshot') {
      const output = positionals[1]
      if (!output) throw new UsageError('screenshot exige un fichier de sortie')
      await navigate(session, page, validated, options)
      const capture = await screenshot(session, page, output, options)
      return { data: { ok: true, url: validated.href, ...capture } }
    }
    if (command === 'pdf') {
      const output = positionals[1]
      if (!output) throw new UsageError('pdf exige un fichier de sortie')
      await navigate(session, page, validated, options)
      const capture = await printPdf(session, page, output)
      return { data: { ok: true, url: validated.href, ...capture } }
    }
    if (command === 'click') {
      const selector = positionals[1]
      if (!selector) throw new UsageError('click exige un selecteur')
      await navigate(session, page, validated, options)
      const clicked = await click(session, page, selector)
      if (options.wait) await waitForSelector(session, page, options.wait, options.waitTimeout)
      return { data: { ok: true, url: validated.href, ...clicked } }
    }
    if (command === 'fill') {
      const selector = positionals[1]
      if (!selector) throw new UsageError('fill exige un selecteur')
      const value = await fillValue(options, positionals)
      await navigate(session, page, validated, options)
      const filled = await fill(session, page, selector, value)
      if (options.wait) await waitForSelector(session, page, options.wait, options.waitTimeout)
      return { data: { ok: true, url: validated.href, ...filled } }
    }
    if (command === 'press') {
      const key = positionals[1]
      if (!key) throw new UsageError('press exige une touche')
      await navigate(session, page, validated, options)
      const pressed = await press(session, page, key, options.selector)
      return { data: { ok: true, url: validated.href, ...pressed } }
    }
    if (command === 'run') {
      if (!options.actions) throw new UsageError('run exige --actions <fichier|->')
      let actions
      try {
        actions = JSON.parse(
          options.actions === '-' ? await readStdin() : readBoundedFile(options.actions),
        )
      } catch (error) {
        if (error instanceof UsageError) throw error
        throw new UsageError(`actions JSON invalide: ${error.message}`)
      }
      await navigate(session, page, validated, options)
      const steps = await runActions(session, page, actions)
      const info = await pageInfo(session, page)
      return { data: { ok: true, ...info, steps } }
    }
    if (command === 'wait') {
      const selector = positionals[1]
      if (!selector && !options.waitText) throw new UsageError('wait exige un selecteur ou --text')
      await navigate(session, page, validated, options)
      if (selector) await waitForSelector(session, page, selector, options.waitTimeout)
      if (options.waitText) await waitForText(session, page, options.waitText, options.waitTimeout)
      const info = await pageInfo(session, page)
      return { data: { ok: true, ...info, selector: selector ?? null, text: options.waitText ?? null } }
    }
    if (command === 'console') {
      const collected = await collectConsole(session, page, validated, options)
      const info = await pageInfo(session, page)
      return { data: { ok: true, ...info, ...collected } }
    }
    if (command === 'snapshot') {
      await navigate(session, page, validated, options)
      const info = await pageInfo(session, page)
      const snapshot = await accessibilitySnapshot(session, page)
      return { data: { ok: true, ...info, ...snapshot } }
    }
    throw new UsageError(`commande inconnue: ${command}`)
  } finally {
    await session.close()
  }
}

export async function runCli(argv = process.argv.slice(2)) {
  const parsed = parseCli(argv)
  if (
    parsed.options.help ||
    !parsed.command ||
    parsed.command === '--help' ||
    parsed.command === '-h'
  ) {
    return { data: null, humanText: usage(), help: true, pretty: false }
  }
  const options = normalizeOptions(parsed)
  const result = await runCommand(parsed.command, parsed.positionals, options)
  return { ...result, pretty: Boolean(options.pretty) }
}

async function main() {
  let active = null
  const originalLaunch = ChromeSession.launch
  ChromeSession.launch = async (...args) => {
    const session = await originalLaunch.apply(ChromeSession, args)
    active = session
    return session
  }
  const cleanup = () => {
    active?.killNow()
  }
  process.once('SIGINT', () => {
    cleanup()
    process.exit(130)
  })
  process.once('SIGTERM', () => {
    cleanup()
    process.exit(143)
  })
  try {
    const result = await runCli()
    if (result.help) {
      process.stdout.write(`${result.humanText}\n`)
      return
    }
    if (result.human) {
      const data = result.data
      const lines = [
        `navigateur headless: ${data.ok ? 'ok' : 'indisponible'}`,
        `binaire: ${data.browser ?? 'aucun'}`,
        `version: ${data.browserVersion ?? 'inconnue'}`,
        `node: ${data.node} (WebSocket: ${data.webSocket ? 'oui' : 'non'})`,
        `plateforme: ${data.platform}/${data.arch}`,
      ]
      if (data.hint) lines.push(`conseil: ${data.hint}`)
      process.stdout.write(`${lines.join('\n')}\n`)
    } else {
      process.stdout.write(`${JSON.stringify(result.data, null, result.pretty ? 2 : 0)}\n`)
    }
  } catch (error) {
    const code = error?.exitCode ?? 1
    process.stderr.write(`headless-browser: ${error?.message ?? String(error)}\n`)
    process.exitCode = code
  }
}

const isMain =
  process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url
if (isMain) main()
