import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { detectProject } from './detect.mjs'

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

function walk(directory, base, depth, files) {
  if (depth > 4) return
  let entries
  try {
    entries = readdirSync(directory, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue
    const path = join(directory, entry.name)
    if (entry.isDirectory()) walk(path, base, depth + 1, files)
    else if (entry.isFile()) files.push(relative(base, path).replace(/\\/g, '/'))
  }
}

function readText(path) {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

function envKeys(path) {
  const keys = new Set()
  for (const line of readText(path).split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)
    if (match) keys.add(match[1])
  }
  return keys
}

function composeFindings(root, file) {
  const findings = []
  const text = readText(join(root, file))
  const lines = text.split(/\r?\n/)
  let section = ''
  let inPorts = false
  for (const raw of lines) {
    const line = raw.replace(/\s+#.*$/, '')
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    if (/^[A-Za-z][\w-]*:\s*$/.test(trimmed) && !line.startsWith(' ')) {
      section = trimmed.slice(0, -1)
      inPorts = false
      continue
    }
    if (section === 'volumes' && /^[A-Za-z][\w.-]*:\s*$/.test(trimmed)) {
      findings.push({
        code: 'docker.named-volume',
        severity: 'error',
        file,
        message: `volume nommé persistant interdit: ${trimmed.slice(0, -1)}`,
      })
    }
    if (trimmed === 'privileged: true') {
      findings.push({ code: 'docker.privileged', severity: 'error', file, message: 'conteneur privilégié' })
    }
    if (trimmed === 'network_mode: host' || trimmed === 'network_mode: "host"') {
      findings.push({ code: 'docker.network-host', severity: 'warning', file, message: 'réseau host' })
    }
    if (trimmed === 'ports:') inPorts = true
    else if (inPorts && /^\s*-\s*/.test(raw)) {
      findings.push({
        code: 'docker.published-port',
        severity: 'warning',
        file,
        message: `port publié: ${trimmed.replace(/^-\s*/, '')}`,
      })
    } else if (inPorts && !/^\s*-/.test(raw)) {
      inPorts = false
    }
    const mount = /^\s*-\s*([^:]+):([^:]+)(?::[^:]+)?\s*$/.exec(trimmed)
    if (mount && section === 'services') {
      const source = mount[1].trim()
      const target = mount[2].trim()
      if (source.startsWith('/') && !source.startsWith('//')) {
        findings.push({
          code: 'docker.anonymous-volume',
          severity: 'error',
          file,
          message: `montage anonyme ou absolu: ${source} -> ${target}`,
        })
      } else if (source.startsWith('.')) {
        const normalized = source.replace(/\\/g, '/').replace(/^\.\//, '')
        if (!normalized.startsWith('data/') && normalized !== 'data') {
          findings.push({
            code: 'docker.bind-outside-data',
            severity: 'warning',
            file,
            message: `bind hors ./data: ${source} -> ${target}`,
          })
        }
      } else if (!source.includes('/') && source !== 'data') {
        findings.push({
          code: 'docker.named-mount',
          severity: 'error',
          file,
          message: `volume nommé monté: ${source} -> ${target}`,
        })
      }
    }
  }
  return findings
}

export function auditProject(start = process.cwd()) {
  const project = detectProject(start)
  const root = project.root
  const files = []
  walk(root, root, 0, files)
  const extensions = {}
  for (const file of files) {
    const extension = extname(file).toLowerCase() || '(none)'
    extensions[extension] = (extensions[extension] ?? 0) + 1
  }
  const findings = [...project.risks]
  for (const file of project.composeFiles) findings.push(...composeFindings(root, file))

  const env = envKeys(join(root, '.env'))
  const example = envKeys(join(root, '.env.example'))
  if (env.size > 0 || example.size > 0) {
    for (const key of example) {
      if (!env.has(key)) {
        findings.push({
          code: 'dotenv.missing',
          severity: 'warning',
          message: `variable du modèle absente de .env: ${key}`,
        })
      }
    }
    for (const key of env) {
      if (!example.has(key)) {
        findings.push({
          code: 'dotenv.undocumented',
          severity: 'warning',
          message: `variable absente de .env.example: ${key}`,
        })
      }
    }
  }

  const configFiles = [
    'package.json',
    'pyproject.toml',
    'Cargo.toml',
    'go.mod',
    'composer.json',
    'Gemfile',
    'pom.xml',
    'build.gradle',
    'tsconfig.json',
    'CLAUDE.md',
    '.claude/settings.json',
    ...project.composeFiles,
  ].filter((file) => existsSync(join(root, file)))

  return {
    project,
    summary: {
      files: files.length,
      byExtension: Object.fromEntries(Object.entries(extensions).sort((a, b) => b[1] - a[1])),
      configFiles,
      docs: project.docs,
      commands: project.claude,
      docker: {
        compose: project.composeFiles,
        dockerfile: project.dockerfile,
      },
      dotenv: { keys: env.size, exampleKeys: example.size },
    },
    findings,
  }
}

export function auditExitCode(report) {
  return report.findings.some((finding) => finding.severity === 'error') ? 1 : 0
}
