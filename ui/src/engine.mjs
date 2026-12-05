/**
 * Moteur pur de claude-config, partagé par l'interface et les tests.
 *
 * Aucun accès au DOM, au réseau ou au système de fichiers : les mêmes
 * fonctions servent au navigateur (via le bundle) et à Node (tests).
 */

export class EngineError extends Error {
  constructor(message, code = 2, details = []) {
    super(message)
    this.name = 'EngineError'
    this.code = code
    this.details = details
  }
}

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function clone(value) {
  if (value === undefined) return undefined
  return JSON.parse(JSON.stringify(value))
}

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right)
}

function normPath(value) {
  const normalized = String(value ?? '').replace(/\\/g, '/').replace(/\/+$/, '')
  return normalized === '' ? '/' : normalized
}

export function toBashPath(value, os = 'linux') {
  const path = normPath(value)
  if (os !== 'windows') return path
  const match = /^([A-Za-z]):\/(.*)$/.exec(path)
  return match ? `/${match[1].toLowerCase()}/${match[2]}` : path
}

function mergeValue(base, overlay, layer, overrides, conflicts, path = '') {
  const result = { ...base }
  for (const [key, value] of Object.entries(overlay)) {
    if (key.startsWith('$') && key !== '$schema') continue
    const where = path ? `${path}.${key}` : key

    if (!(key in result)) {
      result[key] = clone(value)
      continue
    }

    const current = result[key]

    if (isPlainObject(current) && isPlainObject(value)) {
      result[key] = mergeValue(current, value, layer, overrides, conflicts, where)
      continue
    }

    if (Array.isArray(current) && Array.isArray(value) && where.startsWith('hooks.')) {
      if (overrides.has(where)) {
        result[key] = clone(value)
        continue
      }
      const merged = [...current]
      for (const item of value) {
        if (!merged.some((existing) => sameValue(existing, item))) merged.push(clone(item))
      }
      result[key] = merged
      continue
    }

    if (
      Array.isArray(current) &&
      Array.isArray(value) &&
      current.every((item) => typeof item === 'string') &&
      value.every((item) => typeof item === 'string')
    ) {
      result[key] = [...new Set([...current, ...value])]
      continue
    }

    if (value === null) {
      if (overrides.has(where)) delete result[key]
      else conflicts.push(`${where}: suppression demandee par ${layer} sans $overrides`)
      continue
    }

    if (!sameValue(current, value)) {
      if (overrides.has(where)) result[key] = clone(value)
      else {
        conflicts.push(
          `${where}: ${JSON.stringify(current)} -> ${JSON.stringify(value)} (${layer}) sans $overrides`,
        )
      }
    }
  }
  return result
}

/**
 * Fusionne des couches déjà chargées.
 * @param {{name?: string, value: object}[]} layers
 * @returns {{value: object, conflicts: string[]}}
 */
export function mergeLayers(layers) {
  let value = {}
  const conflicts = []
  for (const layer of layers) {
    if (!isPlainObject(layer?.value)) {
      throw new EngineError('chaque couche doit etre un objet JSON', 2)
    }
    const overrides = new Set(
      Array.isArray(layer.value.$overrides) ? layer.value.$overrides : [],
    )
    value = mergeValue(value, layer.value, layer.name ?? 'couche', overrides, conflicts)
  }
  return { value, conflicts }
}

const PLACEHOLDER = /\{\{([A-Z][A-Z0-9_]*)\}\}/g

export function resolveValue(value, values, { source = 'modele' } = {}) {
  if (typeof value === 'string') {
    return value.replace(PLACEHOLDER, (match, name) => {
      if (!(name in values)) {
        throw new EngineError(`jeton non resolu ${match} dans ${source}`, 2)
      }
      return String(values[name])
    })
  }
  if (Array.isArray(value)) return value.map((item) => resolveValue(item, values, { source }))
  if (isPlainObject(value)) {
    const result = {}
    for (const [key, item] of Object.entries(value)) {
      result[key] = resolveValue(item, values, { source })
    }
    return result
  }
  return value
}

export function assertNoPlaceholders(value, { source = 'modele' } = {}) {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  const found = [...text.matchAll(PLACEHOLDER)].map((match) => match[1])
  if (found.length > 0) {
    throw new EngineError(
      `jeton(s) non resolu(s) dans ${source}: ${[...new Set(found)].join(', ')}`,
      2,
    )
  }
}

function sortValue(value) {
  if (Array.isArray(value)) return value.map(sortValue)
  if (isPlainObject(value)) {
    const sorted = {}
    for (const key of Object.keys(value).sort()) sorted[key] = sortValue(value[key])
    return sorted
  }
  return value
}

export function renderSettings({ layers, values, source = 'settings' }) {
  const merged = mergeLayers(layers)
  if (merged.conflicts.length > 0) {
    throw new EngineError(
      `${merged.conflicts.length} conflit(s) non declare(s) — ajouter le chemin dans $overrides`,
      1,
      merged.conflicts,
    )
  }
  const sorted = sortValue(merged.value)
  const resolved = resolveValue(sorted, values, { source })
  assertNoPlaceholders(resolved, { source })
  return {
    value: resolved,
    content: `${JSON.stringify(resolved, null, 2)}\n`,
    conflicts: [],
  }
}

export function buildPlatformValues(context = {}) {
  const os = context.os === 'windows' ? 'windows' : 'linux'
  const home = normPath(
    context.home ?? (os === 'windows' ? 'C:/Users/user' : '/home/user'),
  )
  const claudeDir = normPath(
    context.claudeDir ?? (os === 'windows' ? `${home}/.claude` : `${home}/.claude`),
  )
  const projectsRoot = normPath(context.projectsRoot ?? home)
  const tempDir = normPath(
    context.tempDir ?? (os === 'windows' ? `${home}/AppData/Local/Temp` : '/tmp'),
  )
  const repoRoot = normPath(
    context.repoRoot ?? (os === 'windows' ? 'C:/claude-config' : '/opt/claude-config'),
  )
  const workspace = normPath(context.workspace ?? `${claudeDir}/task-observer`)
  const nodeExe = context.nodeExe ?? 'node'
  const python = context.python ?? (os === 'windows' ? 'py' : 'python3')
  const bashExe = context.bashExe ?? (os === 'windows' ? 'bash.exe' : '/bin/bash')
  const values = {
    OS: os,
    ARCH: context.arch ?? 'x64',
    HOME: home,
    CLAUDE_DIR: claudeDir,
    REPO_ROOT: repoRoot,
    PROJECTS_ROOT: projectsRoot,
    TEMP: tempDir,
    NODE_EXE: nodeExe,
    PYTHON: python,
    BASH_EXE: bashExe,
    BASH_ENV_PREFIX: os === 'windows' ? 'MSYS_NO_PATHCONV=1 ' : '',
    WORKSPACE: workspace,
    WORKSPACE_BASH: toBashPath(workspace, os),
    CLAUDE_DIR_BASH: toBashPath(claudeDir, os),
    PROJECTS_ROOT_BASH: toBashPath(projectsRoot, os),
    PATH_SEP: os === 'windows' ? '\\' : '/',
    PATH_LIST_SEP: os === 'windows' ? ';' : ':',
    OS_FRAGMENT: context.osFragment ?? '',
  }
  return values
}

export function renderClaudeMd({ template, fragment = '', values, source = 'CLAUDE.md' }) {
  const injected = String(template).replace('{{OS_FRAGMENT}}', String(fragment))
  const resolved = resolveValue(injected, values, { source })
  assertNoPlaceholders(resolved, { source })
  return resolved
}

const PERMISSION_MODES = new Set([
  'default',
  'manual',
  'acceptEdits',
  'plan',
  'auto',
  'dontAsk',
])
const FORBIDDEN_ENV_NAMES = new Set([
  'ANTHROPIC_AUTH_TOKEN',
  'ANTHROPIC_API_KEY',
  'DEEPSEEK_API_KEY',
  'GITHUB_TOKEN',
  'GH_TOKEN',
  'NPM_TOKEN',
])
const BROAD_RULES = [
  /^Bash\(node \*\)$/,
  /^Bash\(python \*\)$/,
  /^Bash\(py \*\)$/,
  /^Bash\(pnpm \*\)$/,
  /^Bash\(npm \*\)$/,
  /^Bash\(bash \*\)$/,
]

export function validateSettings(value) {
  const diagnostics = []
  const error = (code, message, path = '') => diagnostics.push({ level: 'error', code, message, path })
  const warn = (code, message, path = '') => diagnostics.push({ level: 'warn', code, message, path })

  if (!isPlainObject(value)) {
    error('settings.type', 'le rendu doit être un objet JSON', '')
    return diagnostics
  }

  if ('permissions' in value) {
    if (!isPlainObject(value.permissions)) {
      error('permissions.type', 'permissions doit être un objet', 'permissions')
    } else {
      const permissions = value.permissions
      for (const key of ['allow', 'ask', 'deny']) {
        if (!(key in permissions)) continue
        if (!Array.isArray(permissions[key])) {
          error(`permissions.${key}.type`, `${key} doit être un tableau`, `permissions.${key}`)
          continue
        }
        const seen = new Set()
        for (const [index, rule] of permissions[key].entries()) {
          if (typeof rule !== 'string' || rule.trim() === '') {
            error(`permissions.${key}.item`, `règle ${index} invalide`, `permissions.${key}[${index}]`)
            continue
          }
          if (seen.has(rule)) {
            error(
              `permissions.${key}.duplicate`,
              `règle dupliquée: ${rule}`,
              `permissions.${key}[${index}]`,
            )
          }
          seen.add(rule)
        }
      }
      if ('defaultMode' in permissions && !PERMISSION_MODES.has(permissions.defaultMode)) {
        error(
          'permissions.defaultMode',
          `mode de permissions inconnu: ${String(permissions.defaultMode)}`,
          'permissions.defaultMode',
        )
      }
      if (
        'disableBypassPermissionsMode' in permissions &&
        permissions.disableBypassPermissionsMode !== 'disable'
      ) {
        error(
          'permissions.disableBypassPermissionsMode',
          'disableBypassPermissionsMode doit valoir "disable"',
          'permissions.disableBypassPermissionsMode',
        )
      }
      if ('additionalDirectories' in permissions) {
        if (!Array.isArray(permissions.additionalDirectories)) {
          error(
            'permissions.additionalDirectories.type',
            'additionalDirectories doit être un tableau',
            'permissions.additionalDirectories',
          )
        } else if (
          new Set(permissions.additionalDirectories).size !== permissions.additionalDirectories.length
        ) {
          error(
            'permissions.additionalDirectories.duplicate',
            'additionalDirectories contient un doublon',
            'permissions.additionalDirectories',
          )
        }
      }
      if (Array.isArray(permissions.allow)) {
        for (const rule of permissions.allow) {
          if (BROAD_RULES.some((pattern) => pattern.test(rule))) {
            warn(
              'permissions.broadAllow',
              `règle d'exécution large: ${rule}`,
              'permissions.allow',
            )
          }
        }
      }
    }
  }

  if ('env' in value) {
    if (!isPlainObject(value.env)) {
      error('env.type', 'env doit être un objet', 'env')
    } else {
      for (const [key, entry] of Object.entries(value.env)) {
        if (FORBIDDEN_ENV_NAMES.has(key)) {
          error(
            'env.forbidden',
            `un secret ne doit pas être stocké dans env: ${key}`,
            `env.${key}`,
          )
        }
        if (typeof entry !== 'string') {
          error('env.value', `la valeur de ${key} doit être une chaîne`, `env.${key}`)
        }
      }
    }
  }

  if ('autoUpdatesChannel' in value && !['stable', 'latest'].includes(value.autoUpdatesChannel)) {
    error(
      'autoUpdatesChannel',
      'autoUpdatesChannel doit valoir stable ou latest',
      'autoUpdatesChannel',
    )
  }
  if ('model' in value && (typeof value.model !== 'string' || value.model.trim() === '')) {
    error('model', 'model doit être une chaîne non vide', 'model')
  }
  if ('hooks' in value && !isPlainObject(value.hooks)) {
    error('hooks.type', 'hooks doit être un objet', 'hooks')
  }
  if (
    'disableSkillShellExecution' in value &&
    typeof value.disableSkillShellExecution !== 'boolean'
  ) {
    error(
      'disableSkillShellExecution',
      'disableSkillShellExecution doit être un booléen',
      'disableSkillShellExecution',
    )
  }

  const serialized = JSON.stringify(value)
  if (/\{\{[A-Z][A-Z0-9_]*\}\}/.test(serialized)) {
    error('placeholders.unresolved', 'le rendu contient encore un jeton {{NOM}}', '')
  }

  return diagnostics
}

const WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i

function assertPathComponent(part, original) {
  if (part === '' || part === '.' || part === '..') {
    throw new EngineError(`chemin non confine: ${original}`, 2)
  }
  if (/[<>:"|?*\u0000-\u001f\u007f]/.test(part)) {
    throw new EngineError(`caractere interdit dans le chemin: ${original}`, 2)
  }
  if (/[. ]$/.test(part) || /^[. ]+$/.test(part)) {
    throw new EngineError(`composant Windows invalide (point ou espace final): ${original}`, 2)
  }
  if (WINDOWS_RESERVED.test(part)) {
    throw new EngineError(`nom reserve Windows refuse: ${original}`, 2)
  }
}

export function normalizeRelativePath(value) {
  if (typeof value !== 'string') throw new EngineError('chemin invalide', 2)
  const normalized = value.replace(/\\/g, '/')
  if (normalized === '') throw new EngineError('chemin vide', 2)
  if (normalized.startsWith('/')) throw new EngineError(`chemin absolu refuse: ${value}`, 2)
  if (/^[A-Za-z]:/.test(normalized)) throw new EngineError(`lecteur refuse: ${value}`, 2)
  const parts = normalized.split('/')
  for (const part of parts) assertPathComponent(part, value)
  return parts.join('/')
}

export function safeJoinPath(root, relative) {
  const clean = normalizeRelativePath(relative)
  return `${String(root).replace(/\/+$/, '')}/${clean}`
}

const CATALOG_KEYS = {
  rules: 'file',
  agents: 'name',
  hooks: 'name',
  skills: 'name',
  mcp: 'id',
  models: 'id',
}

/** Extrait la collection editable d'un onglet de catalogue. */
export function catalogCollection(catalog, tab) {
  if (tab === 'mcp') return catalog?.mcp?.servers ?? []
  if (tab === 'models') return catalog?.models?.models ?? []
  return Array.isArray(catalog?.[tab]) ? catalog[tab] : []
}

/** Retourne une copie du catalogue avec la collection remplacee. */
export function replaceCatalogCollection(catalog, tab, entries) {
  const next = clone(catalog)
  if (tab === 'mcp') next.mcp = { ...next.mcp, servers: entries }
  else if (tab === 'models') next.models = { ...next.models, models: entries }
  else next[tab] = entries
  return next
}

/** Cle stable d'une entree de catalogue. */
export function catalogEntryKey(tab, entry) {
  return entry?.[CATALOG_KEYS[tab] ?? 'name']
}

/** Valide une collection complete avant de la reinjecter dans le catalogue. */
export function validateCatalogTab(tab, value) {
  if (!(tab in CATALOG_KEYS)) return { ok: false, error: `onglet non editable: ${tab}` }
  if ((tab === 'mcp' || tab === 'models') && !isPlainObject(value)) {
    return { ok: false, error: 'objet attendu' }
  }
  const entries =
    tab === 'mcp' ? value?.servers : tab === 'models' ? value?.models : value
  if (!Array.isArray(entries)) return { ok: false, error: 'tableau attendu' }
  const key = CATALOG_KEYS[tab]
  const seen = new Set()
  for (const [index, entry] of entries.entries()) {
    if (!isPlainObject(entry)) return { ok: false, error: `entree ${index + 1} invalide` }
    const id = entry[key]
    if (typeof id !== 'string' || id.trim() === '') {
      return { ok: false, error: `${key} absent (entree ${index + 1})` }
    }
    if (seen.has(id)) return { ok: false, error: `${key} duplique: ${id}` }
    seen.add(id)
    if (
      (tab === 'rules' || tab === 'agents' || tab === 'hooks' || tab === 'skills') &&
      'content' in entry &&
      typeof entry.content !== 'string'
    ) {
      return { ok: false, error: `content non textuel: ${id}` }
    }
    if (tab === 'rules' && !id.endsWith('.md')) {
      return { ok: false, error: `fichier de regle invalide: ${id}` }
    }
    if (tab === 'hooks' && !id.endsWith('.mjs')) {
      return { ok: false, error: `hook invalide: ${id}` }
    }
    if (tab === 'skills') {
      if (!Array.isArray(entry.files) || entry.files.length === 0) {
        return { ok: false, error: `fichiers absents: ${id}` }
      }
      for (const file of entry.files) {
        if (!isPlainObject(file) || typeof file.content !== 'string') {
          return { ok: false, error: `fichier invalide: ${id}` }
        }
        try {
          normalizeRelativePath(file.path)
        } catch (error) {
          return { ok: false, error: `${id}: ${error.message}` }
        }
      }
    }
  }
  return { ok: true, values: entries }
}

export function validateCatalogEntry(tab, entry) {
  const wrapped =
    tab === 'mcp' ? { servers: [entry] } : tab === 'models' ? { models: [entry] } : [entry]
  return validateCatalogTab(tab, wrapped)
}

/** Quote une valeur pour un script shell POSIX (single-quote sûr). */
export function shellQuote(value) {
  return `'${String(value).replace(/'/g, "'\\''")}'`
}

export async function sha256Hex(value) {
  const bytes =
    typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value)
  if (!globalThis.crypto?.subtle) throw new EngineError('Web Crypto indisponible', 2)
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function buildManifest({
  version,
  os,
  profile,
  machine = null,
  files = [],
  generatedAt = new Date().toISOString(),
  source = 'claude-config-ui',
}) {
  const records = []
  for (const file of files) {
    const path = normalizeRelativePath(file.path)
    const content = typeof file.content === 'string' ? file.content : String(file.content ?? '')
    records.push({
      path,
      kind: file.kind ?? 'file',
      bytes: new TextEncoder().encode(content).length,
      sha256: await sha256Hex(content),
    })
  }
  return {
    formatVersion: 1,
    generator: source,
    version,
    generatedAt,
    os,
    profile,
    machine,
    files: records,
  }
}

export function diffLines(before, after) {
  const left = String(before ?? '').split(/\r?\n/)
  const right = String(after ?? '').split(/\r?\n/)
  const rows = []
  const max = Math.max(left.length, right.length)
  for (let index = 0; index < max; index += 1) {
    if (left[index] === right[index]) {
      if (left[index] !== undefined) rows.push({ type: 'same', text: left[index] })
    } else {
      if (left[index] !== undefined) rows.push({ type: 'del', text: left[index] })
      if (right[index] !== undefined) rows.push({ type: 'add', text: right[index] })
    }
  }
  return rows
}
