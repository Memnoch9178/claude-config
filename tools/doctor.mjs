#!/usr/bin/env node
/**
 * Diagnostic de l'environnement et de la cible Claude Code.
 *
 * Lecture seule : ne modifie aucun fichier, ne contacte aucun fournisseur.
 * Les observations sont evaluees par tools/lib/checks.mjs.
 *
 * Codes de sortie : 0 conforme, 1 avertissement(s), 2 erreur(s).
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { detectOs, parseOsRelease, resolveExecutable, resolvePaths } from './lib/environment.mjs'
import { evaluateChecks, summarize } from './lib/checks.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')

// Noms de variables d'environnement lus ; aucune valeur n'est lue ni imprimee.
const AUTH_TOKEN = 'ANTHROPIC_AUTH_TOKEN' // secret-scan:allow
const API_KEY = 'ANTHROPIC_API_KEY' // secret-scan:allow

const USAGE = `usage: node tools/doctor.mjs [options]
  --json            sortie JSON
  --target <dir>    repertoire de configuration observe (defaut : resolution)
  --repo <dir>      racine du referentiel
  --help            cette aide`

function run(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' })
  return {
    ok: !result.error && result.status === 0,
    status: result.status ?? 1,
    stdout: (result.stdout ?? '').trim(),
    stderr: (result.stderr ?? '').trim(),
  }
}

function readText(file) {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

function readJson(file) {
  try {
    return JSON.parse(readText(file))
  } catch {
    return null
  }
}

function firstToken(value) {
  return String(value ?? '').trim().split(/\s+/)[0] ?? ''
}

function countFiles(directory, predicate) {
  try {
    return readdirSync(directory, { withFileTypes: true }).filter((entry) => entry.isFile() && predicate(entry.name)).length
  } catch {
    return 0
  }
}

function countDirectories(directory) {
  try {
    return readdirSync(directory, { withFileTypes: true }).filter((entry) => entry.isDirectory()).length
  } catch {
    return 0
  }
}

function countRecursive(directory, predicate) {
  let count = 0
  try {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) count += countRecursive(path, predicate)
      else if (entry.isFile() && predicate(entry.name)) count += 1
    }
  } catch {
    return count
  }
  return count
}

function collectNodeProvider(platform) {
  if (platform !== 'linux') return { nodePackage: null, npmPackage: null, nodeSources: false }
  const result = run('dpkg-query', ['-W', '-f=${Package}\t${Version}\t${Status}\n', 'nodejs', 'npm'])
  const packages = new Map()
  for (const line of result.stdout.split(/\r?\n/)) {
    const [name, version, ...status] = line.split('\t')
    if (name) packages.set(name, { version, status: status.join(' ') })
  }
  const installed = (name) => {
    const entry = packages.get(name)
    return entry && /installed/i.test(entry.status) ? entry.version : null
  }
  const nodeSources = [
    '/etc/apt/sources.list.d/nodesource.sources',
    '/etc/apt/sources.list.d/nodesource.list',
  ].some((file) => existsSync(file))
  return { nodePackage: installed('nodejs'), npmPackage: installed('npm'), nodeSources }
}

function collectPython(env, platform) {
  const candidates = []
  if (env.CLAUDE_CONFIG_PYTHON) candidates.push(env.CLAUDE_CONFIG_PYTHON)
  const venv = platform === 'win32'
    ? join(ROOT, '.venv', 'Scripts', 'python.exe')
    : join(ROOT, '.venv', 'bin', 'python')
  if (existsSync(venv)) candidates.push(venv)
  candidates.push(platform === 'win32' ? 'python' : 'python3')
  for (const interpreter of candidates) {
    const version = run(interpreter, ['--version'])
    if (!version.ok) continue
    return {
      available: true,
      version: firstToken(version.stdout) || firstToken(version.stderr),
      interpreter,
      hasYaml: run(interpreter, ['-c', 'import yaml']).ok,
      hasJsonschema: run(interpreter, ['-c', 'import jsonschema']).ok,
    }
  }
  return { available: false, version: null, interpreter: candidates[0] ?? null, hasYaml: false, hasJsonschema: false }
}

function collectHardcodedPaths(repoRoot) {
  const files = run('git', ['-C', repoRoot, 'ls-files', '--', 'core', 'os', 'machines', 'tools', 'install'])
    .stdout.split(/\r?\n/)
    .filter(Boolean)
  const pattern = /(?:[A-Za-z]:[\\/]Users[\\/][^\s"'<>|]+|\/home\/[A-Za-z0-9._-]+\/|\/c\/Users\/[^\s"'<>|]+)/g
  const findings = []
  for (const relative of files) {
    if (/\.test\.|(?:^|\/)fixtures?\//.test(relative)) continue
    const absolute = join(repoRoot, relative)
    try {
      if (statSync(absolute).size > 262144) continue
    } catch {
      continue
    }
    const lines = readText(absolute).split(/\r?\n/)
    for (let index = 0; index < lines.length; index += 1) {
      pattern.lastIndex = 0
      let match
      while ((match = pattern.exec(lines[index])) !== null) {
        const value = match[0]
          .replace(/([A-Za-z]:[\\/]Users[\\/])[^\\/]+/i, '$1<user>')
          .replace(/^\/home\/[^/]+/i, '/home/<user>')
          .replace(/^\/c\/Users\/[^/]+/i, '/c/Users/<user>')
        findings.push({ file: relative, line: index + 1, value })
      }
    }
  }
  return findings
}

function collectHooks(settings) {
  const hooks = []
  for (const [event, entries] of Object.entries(settings?.hooks ?? {})) {
    for (const entry of entries ?? []) {
      for (const hook of entry.hooks ?? []) {
        const command = String(hook.command ?? '')
        const quoted = /["']([^"']+\.(?:mjs|js|cjs))["']/.exec(command)
        const bare = /(?:^|\s)([^\s"']+\.(?:mjs|js|cjs))(?:\s|$)/.exec(command)
        const script = quoted?.[1] ?? bare?.[1] ?? ''
        hooks.push({ event, command, exists: script ? existsSync(script) : true })
      }
    }
  }
  return hooks
}

function collectTaskObserver(paths, repoRoot) {
  const skill = readText(join(repoRoot, 'core', 'skills', 'task-observer', 'SKILL.md'))
  const version = /^version:\s*"?([^"\n]+)"?/m.exec(skill)?.[1] ?? null
  const logDir = join(paths.taskObserverRoot, 'skill-observations', 'observation-log')
  let openObservations = 0
  try {
    openObservations = readdirSync(logDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
      .length
  } catch {
    openObservations = 0
  }
  return { version, rootExists: existsSync(paths.taskObserverRoot), openObservations }
}

export function collectFacts({ repoRoot = ROOT, target, env = process.env, platform = process.platform } = {}) {
  const paths = resolvePaths({ env, platform, cwd: repoRoot })
  const targetDir = target ? resolve(target) : paths.configRoot
  const os = detectOs({ platform, release: run('uname', ['-r']).stdout, env })
  const distro = parseOsRelease(os === 'linux' || os === 'wsl' ? readText('/etc/os-release') : '')
  const python = collectPython(env, platform)
  const git = run('git', ['--version'])
  const gh = run('gh', ['--version'])
  const claudePath = resolveExecutable('claude', { env, platform, exists: existsSync })
  const claude = claudePath ? run(claudePath, ['--version']) : run('claude', ['--version'])
  const settings = readJson(join(targetDir, 'settings.json')) ?? {}
  const repoManifest = readJson(join(repoRoot, 'manifest.json')) ?? {}
  const modelCatalog = readJson(join(repoRoot, 'core', 'models', 'catalog.json')) ?? { models: [] }
  const mcpRegistry = readJson(join(repoRoot, 'core', 'mcp', 'registry.json')) ?? { servers: [] }
  const deployManifest = readJson(join(targetDir, 'settings.deploy-manifest.json'))
  const settingsEnv = settings.env ?? {}
  const authPresent = Boolean(
    settingsEnv[AUTH_TOKEN] || env[AUTH_TOKEN] || settingsEnv[API_KEY] || env[API_KEY],
  )
  const apiKeyPresent = Boolean(settingsEnv[API_KEY] || env[API_KEY])
  const gitBranch = run('git', ['-C', repoRoot, 'rev-parse', '--abbrev-ref', 'HEAD'])
  const gitCommit = run('git', ['-C', repoRoot, 'rev-parse', '--short=12', 'HEAD'])
  const gitStatus = run('git', ['-C', repoRoot, 'status', '--porcelain'])
  const version = readText(join(repoRoot, 'VERSION')).trim()

  return {
    platform,
    os,
    distro,
    arch: process.arch,
    node: { available: true, version: process.version },
    nodeProvider: collectNodeProvider(platform),
    python,
    git: { available: git.ok, version: git.stdout || null },
    gh: { available: gh.ok, version: /(\d+\.\d+\.\d+)/.exec(gh.stdout)?.[1] ?? (firstToken(gh.stdout) || null) },
    claude: {
      available: claude.ok,
      version: firstToken(claude.stdout) || firstToken(claude.stderr) || null,
      minVersion: repoManifest.claudeCode?.min ?? null,
      verifiedVersion: repoManifest.claudeCode?.verifiedWith ?? null,
    },
    config: {
      target: targetDir,
      exists: existsSync(join(targetDir, 'settings.json')),
      defaultMode: settings.permissions?.defaultMode ?? null,
      additionalDirectories: settings.permissions?.additionalDirectories ?? [],
      allow: settings.permissions?.allow ?? [],
      deny: settings.permissions?.deny ?? [],
      env: {
        baseUrl: settingsEnv.ANTHROPIC_BASE_URL ?? env.ANTHROPIC_BASE_URL ?? null,
        model: settingsEnv.ANTHROPIC_MODEL ?? env.ANTHROPIC_MODEL ?? null,
        authPresent,
        apiKeyPresent,
      },
      models: (modelCatalog.models ?? []).map((model) => model.id),
      hooks: collectHooks(settings),
      enabledPlugins: Object.entries(settings.enabledPlugins ?? {})
        .filter(([, enabled]) => enabled === true)
        .map(([name]) => name),
    },
    repo: {
      root: repoRoot,
      version,
      manifestVersion: repoManifest.version ?? null,
      branch: gitBranch.ok ? gitBranch.stdout : null,
      commit: gitCommit.ok ? gitCommit.stdout : null,
      dirty: gitStatus.ok && gitStatus.stdout.length > 0,
      hardcodedPaths: collectHardcodedPaths(repoRoot),
      mcpServers: mcpRegistry.servers ?? [],
      taskObserver: collectTaskObserver(paths, repoRoot),
      rulesCount: countFiles(join(repoRoot, 'core', 'rules'), (name) => name.endsWith('.md') && name !== 'README.md'),
      agentCount: countFiles(join(repoRoot, 'core', 'agents'), (name) => name.endsWith('.md') && name !== 'README.md'),
      skillCount: countDirectories(join(repoRoot, 'core', 'skills')),
      testCount: countRecursive(join(repoRoot, 'tests'), (name) => name.endsWith('.test.mjs')),
    },
    deployManifest: deployManifest
      ? {
          exists: true,
          version: deployManifest.version ?? null,
          os: deployManifest.os ?? null,
          profile: deployManifest.profile ?? null,
        }
      : { exists: false, version: null, os: null, profile: null },
  }
}

export function runDoctor(argv = process.argv.slice(2)) {
  const args = { json: false, target: null, repo: ROOT, help: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--json') args.json = true
    else if (arg === '--help' || arg === '-h') args.help = true
    else if (arg === '--target') args.target = argv[(index += 1)]
    else if (arg === '--repo') args.repo = resolve(argv[(index += 1)] ?? '')
    else {
      process.stderr.write(`doctor: option inconnue: ${arg}\n${USAGE}\n`)
      return 2
    }
  }
  if (args.help) {
    process.stdout.write(`${USAGE}\n`)
    return 0
  }

  const facts = collectFacts({ repoRoot: args.repo, target: args.target })
  const summary = summarize(evaluateChecks(facts))
  if (args.json) {
    process.stdout.write(`${JSON.stringify({
      version: facts.repo.version,
      target: facts.config.target,
      errors: summary.errors,
      warnings: summary.warnings,
      ok: summary.ok,
      checks: summary.checks,
    }, null, 2)}\n`)
  } else {
    process.stdout.write(`claude-config doctor — v${facts.repo.version} (${facts.repo.branch ?? '?'} @ ${facts.repo.commit ?? '?'})\n`)
    process.stdout.write(`cible: ${facts.config.target}\n\n`)
    for (const check of summary.checks) {
      const tag = check.severity === 'error' ? 'ERR ' : check.severity === 'warning' ? 'WARN' : check.severity === 'ok' ? 'ok  ' : 'info'
      process.stdout.write(`[${tag}] ${check.id}: ${check.message}\n`)
      if (check.evidence) {
        const items = Array.isArray(check.evidence) ? check.evidence : [check.evidence]
        for (const item of items) {
          process.stdout.write(`       ${typeof item === 'string' ? item : `${item.file}:${item.line} ${item.value ?? ''}`.trim()}\n`)
        }
      }
    }
    const okCount = summary.checks.filter((check) => check.severity === 'ok').length
    process.stdout.write(`\nRésumé: ${okCount} ok, ${summary.warnings} avertissement(s), ${summary.errors} erreur(s)\n`)
  }
  return summary.errors > 0 ? 2 : summary.warnings > 0 ? 1 : 0
}

if (import.meta.main) process.exit(runDoctor(process.argv.slice(2)))
