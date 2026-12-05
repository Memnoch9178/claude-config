import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, parse, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import {
  PROJECT_MANIFEST,
  isInside,
  isUnsafeRoot,
  projectName,
  readJson,
  realpathOr,
} from './util.mjs'

const SKIP_DIRS = new Set([
  '.git',
  '.hg',
  '.svn',
  'node_modules',
  '.venv',
  'venv',
  'dist',
  'build',
  'coverage',
  '.cache',
  '.next',
  '.nuxt',
  'target',
  '__pycache__',
])

const MARKERS = [
  '.git',
  'package.json',
  'pnpm-workspace.yaml',
  'compose.yaml',
  'compose.yml',
  'docker-compose.yml',
  'docker-compose.yaml',
  'pyproject.toml',
  'setup.py',
  'Cargo.toml',
  'go.mod',
  'composer.json',
  'Gemfile',
  'pom.xml',
  'build.gradle',
  'build.gradle.kts',
  'CMakeLists.txt',
  '.claude',
]

function gitRoot(start) {
  try {
    const result = spawnSync('git', ['-C', start, 'rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
      timeout: 5000,
    })
    if (result.status === 0) {
      const root = result.stdout.trim()
      if (root) return realpathOr(root)
    }
  } catch {
    /* Git absent ou dépôt invalide */
  }
  return null
}

export function findProjectRoot(start = process.cwd()) {
  const initial = realpathOr(resolve(start))
  const fromGit = gitRoot(initial)
  if (fromGit) return fromGit
  const home = realpathOr(homedir())
  const filesystemRoot = parse(initial).root
  let current = initial
  for (;;) {
    if (MARKERS.some((marker) => existsSync(join(current, marker)))) return current
    if (current === home || current === filesystemRoot) break
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  return initial
}

function packageJson(root) {
  try {
    return JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  } catch {
    return null
  }
}

function text(root, name) {
  try {
    return readFileSync(join(root, name), 'utf8')
  } catch {
    return ''
  }
}

function detectTechnologies(root) {
  const found = new Set()
  const pkg = packageJson(root)
  if (pkg) {
    found.add('node')
    if (existsSync(join(root, 'tsconfig.json'))) found.add('typescript')
    if (existsSync(join(root, 'pnpm-lock.yaml'))) found.add('pnpm')
    if (existsSync(join(root, 'yarn.lock'))) found.add('yarn')
    if (existsSync(join(root, 'package-lock.json'))) found.add('npm')
    const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) }
    const frameworks = {
      react: 'react',
      next: 'nextjs',
      vue: 'vue',
      nuxt: 'nuxt',
      svelte: 'svelte',
      '@angular/core': 'angular',
      express: 'express',
      fastify: 'fastify',
      '@nestjs/core': 'nestjs',
      electron: 'electron',
      'react-native': 'react-native',
      expo: 'expo',
    }
    for (const [dependency, label] of Object.entries(frameworks)) {
      if (dependency in deps) found.add(label)
    }
  }
  if (existsSync(join(root, 'pnpm-workspace.yaml'))) found.add('monorepo')
  if (existsSync(join(root, 'pyproject.toml')) || existsSync(join(root, 'requirements.txt'))) {
    found.add('python')
    const pythonText = `${text(root, 'pyproject.toml')}\n${text(root, 'requirements.txt')}`
    for (const [dependency, label] of [
      ['django', 'django'],
      ['fastapi', 'fastapi'],
      ['flask', 'flask'],
      ['pytest', 'pytest'],
    ]) {
      if (new RegExp(`\\b${dependency}\\b`, 'i').test(pythonText)) found.add(label)
    }
  }
  if (existsSync(join(root, 'Cargo.toml'))) found.add('rust')
  if (existsSync(join(root, 'go.mod'))) found.add('go')
  if (existsSync(join(root, 'composer.json'))) found.add('php')
  if (existsSync(join(root, 'Gemfile'))) found.add('ruby')
  if (existsSync(join(root, 'pom.xml')) || existsSync(join(root, 'build.gradle'))) found.add('java')
  if (readdirSyncSafe(root).some((name) => name.endsWith('.csproj') || name.endsWith('.sln'))) {
    found.add('dotnet')
  }
  if (existsSync(join(root, 'CMakeLists.txt'))) found.add('cpp')
  if (existsSync(join(root, 'Dockerfile'))) found.add('docker')
  if (composeFiles(root).length > 0) found.add('docker-compose')
  if (existsSync(join(root, '.env')) || existsSync(join(root, '.env.example'))) found.add('dotenv')
  if (existsSync(join(root, 'docs'))) found.add('docs')
  if (existsSync(join(root, '.claude'))) found.add('claude-code')
  return [...found].sort()
}

function readdirSyncSafe(directory) {
  try {
    return readdirSync(directory)
  } catch {
    return []
  }
}

export function composeFiles(root) {
  return ['compose.yaml', 'compose.yml', 'docker-compose.yml', 'docker-compose.yaml'].filter(
    (name) => existsSync(join(root, name)),
  )
}

function docsState(root) {
  const directory = join(root, 'docs')
  if (!existsSync(directory)) return { initialized: false, files: 0, index: null }
  let files = 0
  const walk = (current) => {
    for (const entry of readdirSyncSafe(current)) {
      if (entry.startsWith('.')) continue
      const path = join(current, entry)
      try {
        if (statSync(path).isDirectory()) walk(path)
        else if (entry.endsWith('.md')) files += 1
      } catch {
        /* entrée illisible */
      }
    }
  }
  walk(directory)
  return {
    initialized: true,
    files,
    index: existsSync(join(directory, 'INDEX.md')) ? 'docs/INDEX.md' : null,
  }
}

function claudeState(root) {
  const directory = join(root, '.claude')
  return {
    present: existsSync(directory),
    settings: existsSync(join(directory, 'settings.json')),
    rules: existsSync(join(directory, 'rules')),
    agents: existsSync(join(directory, 'agents')),
    skills: existsSync(join(directory, 'skills')),
    gplms: existsSync(join(root, PROJECT_MANIFEST)),
  }
}

function typeOf(root, technologies, topLevel) {
  const pkg = packageJson(root)
  if (
    (pkg && (Array.isArray(pkg.workspaces) || (pkg.workspaces && pkg.workspaces.packages))) ||
    existsSync(join(root, 'pnpm-workspace.yaml'))
  ) {
    return 'monorepo'
  }
  if (technologies.includes('docker-compose') && !technologies.includes('node') && !technologies.includes('python')) {
    return 'infrastructure'
  }
  if (topLevel.length === 0) return 'empty'
  if (technologies.every((item) => ['docs', 'claude-code', 'dotenv'].includes(item))) {
    return 'documentation'
  }
  if (pkg && (pkg.bin || (pkg.main && !pkg.scripts?.start && !pkg.scripts?.dev))) return 'library'
  return 'application'
}

export function detectProject(start = process.cwd()) {
  const root = findProjectRoot(start)
  const manifestPath = join(root, PROJECT_MANIFEST)
  const manifest = existsSync(manifestPath) ? readJson(manifestPath, null) : null
  const manifestValid =
    manifest &&
    manifest.schemaVersion === 1 &&
    typeof manifest.id === 'string' &&
    typeof manifest.root === 'string'
  const topLevel = readdirSyncSafe(root).filter((name) => !name.startsWith('.'))
  const technologies = detectTechnologies(root)
  let classification = 'unconfigured'
  if (!manifestValid && manifest) classification = 'drifted'
  else if (manifestValid) classification = 'managed'
  else if (existsSync(join(root, '.claude'))) classification = 'configured'
  else if (topLevel.length === 0) classification = 'empty'
  const risks = []
  if (!existsSync(join(root, 'README.md'))) risks.push({ code: 'readme.missing', severity: 'warning' })
  if (!existsSync(join(root, '.gitignore'))) risks.push({ code: 'gitignore.missing', severity: 'info' })
  if (composeFiles(root).length > 0 && !existsSync(join(root, 'data'))) {
    risks.push({ code: 'docker.data.missing', severity: 'warning' })
  }
  if (existsSync(join(root, '.env')) && !existsSync(join(root, '.env.example'))) {
    risks.push({ code: 'dotenv.example.missing', severity: 'warning' })
  }
  const packageName = packageJson(root)?.name
  return {
    root,
    name: typeof packageName === 'string' && packageName.trim() ? packageName : projectName(root),
    git: {
      repository: existsSync(join(root, '.git')),
      root: gitRoot(root),
    },
    unsafeRoot: isUnsafeRoot(root),
    classification,
    type: typeOf(root, technologies, topLevel),
    technologies,
    topLevel,
    manifest: manifestValid ? manifest : null,
    manifestPath,
    docs: docsState(root),
    claude: claudeState(root),
    composeFiles: composeFiles(root),
    dockerfile: existsSync(join(root, 'Dockerfile')),
    dotenv: {
      env: existsSync(join(root, '.env')),
      example: existsSync(join(root, '.env.example')),
    },
    readme: existsSync(join(root, 'README.md')),
    risks,
    home: realpathOr(homedir()),
    insideHome: isInside(homedir(), root),
  }
}
