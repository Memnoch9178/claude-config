#!/usr/bin/env node
/**
 * Construit l'interface serveurless en un seul fichier HTML autonome.
 *
 *   node ui/build.mjs                    # construit ui/dist
 *   node ui/build.mjs --check            # verifie l'artefact courant
 *   node ui/build.mjs --out <dir>        # construit ailleurs
 *   node ui/build.mjs --open             # construit puis ouvre le fichier
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const SRC = join(HERE, 'src')
const DIST = join(HERE, 'dist')

function usage() {
  return [
    'usage: node ui/build.mjs [options]',
    '',
    '  --out <dir>   repertoire de sortie (defaut : ui/dist)',
    '  --check       verifie l artefact courant sans ecrire',
    '  --open        ouvre le fichier HTML apres construction',
    '  --quiet       n affiche que les erreurs',
    '  --help        cette aide',
  ].join('\n')
}

function fail(message, code = 1) {
  process.stderr.write(`ui: ${message}\n`)
  process.exit(code)
}

function read(path) {
  return readFileSync(path, 'utf8')
}

function readJson(path) {
  return JSON.parse(read(path))
}

function walk(directory, base = directory) {
  const files = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...walk(path, base))
    else if (entry.isFile()) files.push(relative(base, path).replace(/\\/g, '/'))
  }
  return files.sort()
}

function unquote(value) {
  const text = String(value).trim()
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    return text.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\')
  }
  if (text.length >= 2 && text.startsWith("'") && text.endsWith("'")) {
    return text.slice(1, -1).replace(/\\'/g, "'")
  }
  return text
}

function frontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
  if (!match) return { data: {}, body: text }
  const data = {}
  let current = null
  for (const line of match[1].split(/\r?\n/)) {
    if (/^\s*$/.test(line)) continue
    const item = /^\s*-\s+(.*)$/.exec(line)
    if (item && current) {
      if (!Array.isArray(data[current])) data[current] = []
      data[current].push(unquote(item[1]))
      continue
    }
    const key = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line)
    if (!key) continue
    current = key[1]
    const value = key[2].trim()
    if (value === '') {
      data[current] = []
    } else if (value.startsWith('[') && value.endsWith(']')) {
      data[current] = value
        .slice(1, -1)
        .split(',')
        .map(unquote)
        .filter(Boolean)
    } else {
      data[current] = unquote(value)
    }
  }
  return { data, body: text.slice(match[0].length) }
}

function headingAndSummary(body) {
  const title = /^#\s+(.+)$/m.exec(body)?.[1]?.trim() ?? ''
  const bullets = body
    .split(/\r?\n/)
    .map((line) => /^\s*[-*]\s+(.+)$/.exec(line)?.[1]?.trim())
    .filter(Boolean)
    .slice(0, 3)
  return { title, summary: bullets.join(' ') }
}

function hookSummary(text) {
  const block = /\/\*\*([\s\S]*?)\*\//.exec(text)?.[1]
  const source = block ?? text
    .split(/\r?\n/)
    .filter((line) => line.startsWith('//'))
    .map((line) => line.replace(/^\/\/\s?/, ''))
    .join('\n')
  return source
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\*\s?/, '').trim())
    .filter((line) => line && !line.startsWith('@'))
    .slice(0, 3)
    .join(' ')
}

function readRules() {
  const directory = join(ROOT, 'core', 'rules')
  return readdirSync(directory)
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .sort()
    .map((name) => {
      const text = read(join(directory, name))
      const parsed = frontmatter(text)
      const heading = headingAndSummary(parsed.body)
      return {
        file: name,
        title: heading.title,
        summary: heading.summary,
        paths: Array.isArray(parsed.data.paths) ? parsed.data.paths : [],
        content: text,
      }
    })
}

function readAgents() {
  const directory = join(ROOT, 'core', 'agents')
  return readdirSync(directory)
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .sort()
    .map((name) => {
      const text = read(join(directory, name))
      const parsed = frontmatter(text)
      return {
        name: parsed.data.name ?? name.replace(/\.md$/, ''),
        description: parsed.data.description ?? '',
        tools: Array.isArray(parsed.data.tools) ? parsed.data.tools : [],
        model: parsed.data.model ?? 'inherit',
        effort: parsed.data.effort ?? null,
        maxTurns: parsed.data.maxTurns ?? null,
        isolation: parsed.data.isolation ?? null,
        content: text,
      }
    })
}

function readSkills() {
  const root = join(ROOT, 'core', 'skills')
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((entry) => {
      const directory = join(root, entry.name)
      const skillFile = join(directory, 'SKILL.md')
      const text = existsSync(skillFile) ? read(skillFile) : ''
      const parsed = text ? frontmatter(text) : { data: {}, body: '' }
      const files = walk(directory).map((path) => ({
        path: `skills/${entry.name}/${path}`,
        content: read(join(directory, path)),
      }))
      return {
        name: parsed.data.name ?? entry.name,
        version: parsed.data.version ?? null,
        description: parsed.data.description ?? '',
        license: parsed.data.license ?? null,
        files,
      }
    })
}

function readHooks() {
  const directory = join(ROOT, 'core', 'hooks')
  return readdirSync(directory)
    .filter((name) => name.endsWith('.mjs'))
    .sort()
    .map((name) => {
      const text = read(join(directory, name))
      return { name, summary: hookSummary(text), content: text }
    })
}

function readSettings() {
  const base = readJson(join(ROOT, 'core', 'settings', 'base.json'))
  const profilesDirectory = join(ROOT, 'core', 'settings', 'profiles')
  const profiles = {}
  for (const name of readdirSync(profilesDirectory).filter((entry) => entry.endsWith('.json')).sort()) {
    profiles[name.replace(/\.json$/, '')] = readJson(join(profilesDirectory, name))
  }
  const os = {}
  for (const name of ['linux', 'windows']) {
    os[name] = {
      settings: readJson(join(ROOT, 'os', name, 'settings.fragment.json')),
      claudeFragment: read(join(ROOT, 'os', name, 'claude-fragment.md')),
    }
  }
  const machinesDirectory = join(ROOT, 'machines')
  const machines = {}
  for (const name of readdirSync(machinesDirectory).filter((entry) => entry.endsWith('.json')).sort()) {
    machines[name.replace(/\.json$/, '')] = readJson(join(machinesDirectory, name))
  }
  return { base, profiles, os, machines, claudeTemplate: read(join(ROOT, 'core', 'CLAUDE.md')) }
}

function readSchemas() {
  return {
    settings: readJson(join(ROOT, 'core', 'settings', 'schema', 'settings-fragment.schema.json')),
    agent: readJson(join(ROOT, 'core', 'agents', 'schema', 'agent.schema.json')),
    mcp: readJson(join(ROOT, 'core', 'mcp', 'schema', 'registry.schema.json')),
    models: readJson(join(ROOT, 'core', 'models', 'catalog.schema.json')),
  }
}

function sourceCommit() {
  const result = spawnSync('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD'], {
    encoding: 'utf8',
  })
  return result.status === 0 ? result.stdout.trim() : null
}

function buildData() {
  const version = read(join(ROOT, 'VERSION')).trim()
  const pluginsPath = join(SRC, 'data', 'plugins.json')
  const plugins = existsSync(pluginsPath)
    ? readJson(pluginsPath)
    : { generatedAt: null, marketplaces: [], plugins: [] }
  const rules = readRules()
  const agents = readAgents()
  const skills = readSkills()
  const hooks = readHooks()
  const mcp = readJson(join(ROOT, 'core', 'mcp', 'registry.json'))
  const models = readJson(join(ROOT, 'core', 'models', 'catalog.json'))
  const settings = readSettings()
  return {
    meta: {
      name: 'claude-config-ui',
      version,
      // Le commit n'entre pas dans le HTML : l'artefact doit rester identique
      // après un squash merge ou un rebase. Il reste dans le manifeste.
      counts: {
        rules: rules.length,
        agents: agents.length,
        skills: skills.length,
        hooks: hooks.length,
        mcp: mcp.servers.length,
        models: models.models.length,
        plugins: Array.isArray(plugins.plugins) ? plugins.plugins.length : 0,
        marketplaces: Array.isArray(plugins.marketplaces) ? plugins.marketplaces.length : 0,
      },
    },
    settings,
    catalog: { rules, agents, skills, hooks, mcp, models, plugins },
    schemas: readSchemas(),
    placeholders: [
      'OS', 'ARCH', 'HOME', 'CLAUDE_DIR', 'REPO_ROOT', 'PROJECTS_ROOT', 'TEMP',
      'NODE_EXE', 'PYTHON', 'BASH_EXE', 'BASH_ENV_PREFIX', 'WORKSPACE',
      'WORKSPACE_BASH', 'CLAUDE_DIR_BASH', 'PROJECTS_ROOT_BASH', 'PATH_SEP',
      'PATH_LIST_SEP', 'OS_FRAGMENT',
    ],
    commands: [
      { command: 'node tools/lifecycle.mjs doctor', description: 'Diagnostic lecture seule.' },
      { command: 'node tools/lifecycle.mjs status --json', description: 'Etat du depot et de la cible.' },
      { command: 'node tools/lifecycle.mjs validate', description: 'Porte schemas + tests + secrets.' },
      { command: 'node tools/render.mjs --os linux --profile developer', description: 'Rendu des settings.' },
      { command: 'node tools/deploy.mjs --os linux --profile developer --target ~/.claude --apply', description: 'Deploiement avec sauvegarde.' },
      { command: 'bash install/install-ui.sh --help', description: 'Installateur de cette interface.' },
    ],
  }
}

function bundle() {
  const engine = read(join(SRC, 'engine.mjs')).replace(/^export\s+/gm, '')
  const zip = read(join(SRC, 'zip.mjs')).replace(/^export\s+/gm, '')
  const app = read(join(SRC, 'app.js'))
  return `${engine}\n${zip}\n${app}`
}

function pwaAssets() {
  return {
    manifest: read(join(SRC, 'pwa', 'manifest.webmanifest')),
    serviceWorker: read(join(SRC, 'pwa', 'sw.js')),
    icon: read(join(SRC, 'pwa', 'icon.svg')),
  }
}

function buildHtml() {
  const data = buildData()
  const json = JSON.stringify(data).replace(/</g, '\\u003c')
  const css = read(join(SRC, 'styles.css'))
  const js = bundle().replace(/<\/script/gi, '<\\/script')
  // Les remplacements par fonction sont obligatoires : les contenus peuvent
  // inclure `$'`, `$&` ou `$`` que String.replace interpréterait comme des
  // références au template et injecterait le bas de page dans les données.
  return read(join(SRC, 'index.html'))
    .replace('/*__CSS__*/', () => css)
    .replace('__DATA__', () => json)
    .replace('__JS__', () => js)
}

function sha256(text) {
  return createHash('sha256').update(text).digest('hex')
}

function parseArgs(argv) {
  const args = { out: DIST, check: false, open: false, quiet: false, help: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help') args.help = true
    else if (arg === '--check') args.check = true
    else if (arg === '--open') args.open = true
    else if (arg === '--quiet') args.quiet = true
    else if (arg === '--out') args.out = resolve(argv[(index += 1)] ?? '')
    else fail(`argument inconnu: ${arg}`, 2)
  }
  return args
}

function openFile(path) {
  const command =
    process.platform === 'darwin'
      ? ['open', [path]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', path]]
        : ['xdg-open', [path]]
  const result = spawnSync(command[0], command[1], { stdio: 'ignore', detached: true })
  if (result.error) process.stderr.write(`ui: ouvrir manuellement ${path}\n`)
}

const args = parseArgs(process.argv.slice(2))
if (args.help) {
  process.stdout.write(`${usage()}\n`)
  process.exit(0)
}

let html
try {
  html = buildHtml()
} catch (error) {
  fail(error.message, 2)
}
const hash = sha256(html)
const bytes = Buffer.byteLength(html)
const version = read(join(ROOT, 'VERSION')).trim()
const manifest = {
  name: 'claude-config-ui',
  version,
  entry: 'claude-config-ui.html',
  bytes,
  sha256: hash,
  builtAt: new Date().toISOString(),
  source: { commit: sourceCommit() },
}

const htmlPath = join(args.out, 'claude-config-ui.html')
const manifestPath = join(args.out, 'manifest.json')
const pwa = pwaAssets()
const pwaManifestPath = join(args.out, 'manifest.webmanifest')
const pwaServiceWorkerPath = join(args.out, 'sw.js')
const pwaIconPath = join(args.out, 'icon.svg')
const serverSource = read(join(ROOT, 'ui', 'bridge.mjs'))
const launcherSource = read(join(ROOT, 'ui', 'launch.mjs'))
manifest.support = {
  server: {
    path: 'ui/bridge.mjs',
    bytes: Buffer.byteLength(serverSource),
    sha256: sha256(serverSource),
  },
  launcher: {
    path: 'ui/launch.mjs',
    bytes: Buffer.byteLength(launcherSource),
    sha256: sha256(launcherSource),
  },
}
manifest.support.pwa = {
  manifest: {
    path: 'ui/dist/manifest.webmanifest',
    bytes: Buffer.byteLength(pwa.manifest),
    sha256: sha256(pwa.manifest),
  },
  serviceWorker: {
    path: 'ui/dist/sw.js',
    bytes: Buffer.byteLength(pwa.serviceWorker),
    sha256: sha256(pwa.serviceWorker),
  },
  icon: {
    path: 'ui/dist/icon.svg',
    bytes: Buffer.byteLength(pwa.icon),
    sha256: sha256(pwa.icon),
  },
}
manifest.serverSha256 = manifest.support.server.sha256
manifest.launcherSha256 = manifest.support.launcher.sha256
manifest.pwaManifestSha256 = manifest.support.pwa.manifest.sha256
manifest.pwaServiceWorkerSha256 = manifest.support.pwa.serviceWorker.sha256
manifest.pwaIconSha256 = manifest.support.pwa.icon.sha256

if (args.check) {
  if (!existsSync(htmlPath) || !existsSync(manifestPath)) {
    fail(`artefact absent dans ${args.out}`, 1)
  }
  const current = read(htmlPath)
  const currentManifest = readJson(manifestPath)
  if (current !== html) fail('claude-config-ui.html differe du build', 1)
  if (!existsSync(pwaManifestPath) || !existsSync(pwaServiceWorkerPath) || !existsSync(pwaIconPath)) {
    fail('artefacts PWA absents', 1)
  }
  if (
    read(pwaManifestPath) !== pwa.manifest ||
    read(pwaServiceWorkerPath) !== pwa.serviceWorker ||
    read(pwaIconPath) !== pwa.icon
  ) {
    fail('artefacts PWA differents du build', 1)
  }
  if (
    currentManifest.version !== manifest.version ||
    currentManifest.sha256 !== manifest.sha256 ||
    currentManifest.bytes !== manifest.bytes ||
    currentManifest.entry !== manifest.entry ||
    currentManifest.serverSha256 !== manifest.serverSha256 ||
    currentManifest.launcherSha256 !== manifest.launcherSha256 ||
    currentManifest.pwaManifestSha256 !== manifest.pwaManifestSha256 ||
    currentManifest.pwaServiceWorkerSha256 !== manifest.pwaServiceWorkerSha256 ||
    currentManifest.pwaIconSha256 !== manifest.pwaIconSha256
  ) {
    fail('manifest.json ne correspond pas au build', 1)
  }
  if (!args.quiet) process.stdout.write(`ui: conforme ${htmlPath}\n`)
  process.exit(0)
}

mkdirSync(args.out, { recursive: true })
writeFileSync(htmlPath, html)
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
writeFileSync(pwaManifestPath, pwa.manifest)
writeFileSync(pwaServiceWorkerPath, pwa.serviceWorker)
writeFileSync(pwaIconPath, pwa.icon)
if (!args.quiet) {
  process.stdout.write(`ui: construit ${htmlPath} (${bytes} octets, sha256 ${hash.slice(0, 16)}…)\n`)
}
if (args.open) openFile(htmlPath)
