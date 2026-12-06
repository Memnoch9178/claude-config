#!/usr/bin/env node
/**
 * Audit des privileges indirects.
 *
 * Cherche les chemins par lesquels un agent peut obtenir plus que le perimetre
 * annonce : regles shell generiques, agents en bypass, hooks a execution
 * dynamique, commandes plugin avec Bash et serveurs MCP non verifies actifs.
 *
 *   node tools/privilege-audit.mjs [--json]
 *
 * Sortie 0 si aucun constat de severite error, 1 sinon.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const DEFAULT_ROOT = resolve(HERE, '..')

const BROAD_RULE =
  /^(?:Bash\((?:git|gh|grep|node|npm|python|py|pnpm|bash|sh|zsh|powershell|pwsh) \*\)|Bash\(\*\)|PowerShell\((?:git|gh|grep|node|npm|python|py|bash|pwsh) \*\)|PowerShell\(\*\))$/i

function loadOverrides(root) {
  const file = join(root, 'core', 'settings', 'permissions-overrides.json')
  const data = json(file)
  const map = new Map()
  if (!data || !Array.isArray(data.overrides)) return map
  for (const entry of data.overrides) {
    if (!entry || entry.decision !== 'allow' || typeof entry.rule !== 'string') continue
    const rule = entry.rule.replace(/\s+/g, ' ')
    const expires = entry.expires ? Date.parse(entry.expires) : Number.NaN
    const adr = typeof entry.adr === 'string' ? resolve(root, entry.adr.replace(/^\/+/, '')) : null
    const valid =
      Number.isFinite(expires) &&
      expires >= Date.now() &&
      adr &&
      existsSync(adr) &&
      typeof entry.reason === 'string' &&
      entry.reason.trim() !== ''
    if (valid) map.set(rule, entry)
    else map.set(`!invalid:${rule}`, entry)
  }
  return map
}

function settingsLayers(root) {
  const files = [join(root, 'core', 'settings', 'base.json')]
  for (const directory of [
    join(root, 'core', 'settings', 'profiles'),
    join(root, 'machines'),
  ]) {
    for (const file of list(directory, '.json')) files.push(file)
  }
  try {
    for (const entry of readdirSync(join(root, 'os'), { withFileTypes: true })) {
      if (entry.isDirectory()) files.push(join(root, 'os', entry.name, 'settings.fragment.json'))
    }
  } catch {
    /* pas de couche OS */
  }
  return [...new Set(files)].filter((file) => existsSync(file))
}

function read(path) {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return null
  }
}

function json(path) {
  const text = read(path)
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function list(directory, extension) {
  try {
    return readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
      .map((entry) => join(directory, entry.name))
      .sort()
  } catch {
    return []
  }
}

function frontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text ?? '')
  return match ? match[1] : ''
}

function toolsOf(front) {
  const match = /^tools:\s*(.+)$/m.exec(front)
  if (!match) return []
  return match[1]
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((item) => item.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean)
}

export function audit(root = DEFAULT_ROOT) {
  const findings = []
  const add = (severity, id, message, file = null) => findings.push({ severity, id, message, file })
  const overrides = loadOverrides(root)

  for (const file of settingsLayers(root)) {
    const settings = json(file)
    if (!settings) {
      add('warn', 'settings.invalid-json', 'couche de settings illisible', file)
      continue
    }
    if (settings.permissions?.defaultMode === 'bypassPermissions') {
      add('error', 'settings.bypass-mode', 'defaultMode bypassPermissions interdit', file)
    }
    const allow = settings.permissions?.allow ?? []
    for (const rule of allow) {
      const normalized = String(rule).replace(/\s+/g, ' ')
      if (BROAD_RULE.test(normalized)) {
        const override = overrides.get(normalized)
        if (override) {
          add(
            'warn',
            'settings.attested-broad-allow',
            `exception large attestee jusqu au ${override.expires}: ${normalized}`,
            file,
          )
        } else {
          add('error', 'settings.broad-allow', `regle generique autorisee: ${normalized}`, file)
        }
      }
    }
    const ask = settings.permissions?.ask ?? []
    for (const rule of ask) {
      const normalized = String(rule).replace(/\s+/g, ' ')
      if (BROAD_RULE.test(normalized)) {
        add('warn', 'settings.broad-ask', `regle generique en ask: ${normalized}`, file)
      }
    }
  }

  const agentFiles = [
    ...list(join(root, 'core', 'agents'), '.md'),
    ...(existsSync(join(root, 'plugins'))
      ? readdirSync(join(root, 'plugins'), { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .flatMap((entry) => list(join(root, 'plugins', entry.name, 'agents'), '.md'))
      : []),
  ]
  for (const file of agentFiles.filter((file) => !file.endsWith('README.md'))) {
    const front = frontmatter(read(file))
    if (!front) {
      add('warn', 'agent.frontmatter', 'frontmatter absent', file)
      continue
    }
    if (/permission[-_]?mode\s*:\s*bypassPermissions|permissions\s*:\s*bypassPermissions/i.test(front)) {
      add('error', 'agent.bypass', 'agent en bypassPermissions', file)
    }
    const tools = toolsOf(front)
    if (tools.includes('Bash') && (tools.includes('Write') || tools.includes('Edit'))) {
      add('warn', 'agent.exec-write', 'agent avec Bash et ecriture de fichiers', file)
    }
    if (tools.includes('PowerShell') && (tools.includes('Write') || tools.includes('Edit'))) {
      add('warn', 'agent.exec-write', 'agent avec PowerShell et ecriture de fichiers', file)
    }
  }

  for (const file of list(join(root, 'core', 'hooks'), '.mjs')) {
    const text = read(file) ?? ''
    if (/\bshell\s*:\s*true\b/.test(text) || /\bexecSync\s*\(/.test(text) || /\bnew\s+Function\s*\(/.test(text)) {
      add('error', 'hook.dynamic-exec', 'hook avec execution dynamique ou shell', file)
    }
  }

  const registry = json(join(root, 'core', 'mcp', 'registry.json'))
  for (const server of registry?.servers ?? []) {
    if (server.enabled === true && server.trust === 'unverified') {
      add('error', 'mcp.unverified-enabled', `serveur MCP non verifie actif: ${server.id}`, 'core/mcp/registry.json')
    }
    if (server.enabled === true && (server.args ?? []).some((arg) => /@latest$/.test(arg))) {
      add('warn', 'mcp.unpinned', `serveur MCP non epingle: ${server.id}`, 'core/mcp/registry.json')
    }
  }

  if (existsSync(join(root, 'plugins'))) {
    for (const plugin of readdirSync(join(root, 'plugins'), { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
      for (const file of list(join(root, 'plugins', plugin.name, 'commands'), '.md')) {
        const front = frontmatter(read(file))
        if (/\bBash\b/.test(front)) add('info', 'command.bash', 'commande plugin avec Bash', file)
      }
    }
  }

  const errors = findings.filter((finding) => finding.severity === 'error')
  const warnings = findings.filter((finding) => finding.severity === 'warning' || finding.severity === 'warn')
  return { ok: errors.length === 0, root, findings, counts: { errors: errors.length, warnings: warnings.length } }
}

function main() {
  const jsonMode = process.argv.includes('--json')
  const report = audit()
  if (jsonMode) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  } else {
    process.stdout.write(`privileges: ${report.ok ? 'ok' : 'erreur'} (${report.counts.errors} erreur(s), ${report.counts.warnings} avertissement(s))\n`)
    for (const finding of report.findings) {
      process.stdout.write(`  ${finding.severity} ${finding.id} ${finding.message}${finding.file ? ` — ${finding.file}` : ''}\n`)
    }
  }
  process.exit(report.ok ? 0 : 1)
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) main()
