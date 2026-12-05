import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, parse, relative, resolve } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'

export const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const PLUGIN_MANIFEST = join(PLUGIN_ROOT, '.claude-plugin', 'plugin.json')
export const PROJECT_MANIFEST = '.claude/gplms/manifest.json'
export const PROJECT_CONFIG = '.claude/gplms/config.json'

export function pluginVersion() {
  try {
    return JSON.parse(readFileSync(PLUGIN_MANIFEST, 'utf8')).version ?? '0.0.0'
  } catch {
    return '0.0.0'
  }
}

export function now() {
  return new Date().toISOString()
}

export function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

export function ensureDir(path) {
  mkdirSync(path, { recursive: true })
}

export function readJson(path, fallback = null) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return fallback
  }
}

export function writeJson(path, value, mode = 0o600) {
  ensureDir(dirname(path))
  const temporary = `${path}.tmp-${process.pid}-${randomUUID().slice(0, 8)}`
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode })
  renameSync(temporary, path)
}

export function stateHome(env = process.env) {
  if (env.GPLMS_STATE_HOME) return resolve(env.GPLMS_STATE_HOME)
  if (process.platform === 'win32') {
    return join(env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'gplms', 'state')
  }
  return join(env.XDG_STATE_HOME || join(homedir(), '.local', 'state'), 'gplms')
}

export function configHome(env = process.env) {
  if (env.GPLMS_CONFIG_HOME) return resolve(env.GPLMS_CONFIG_HOME)
  if (process.platform === 'win32') {
    return join(env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'gplms', 'config')
  }
  return join(env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'gplms')
}

export function cacheHome(env = process.env) {
  if (env.GPLMS_CACHE_HOME) return resolve(env.GPLMS_CACHE_HOME)
  if (process.platform === 'win32') {
    return join(env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'gplms', 'cache')
  }
  return join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'gplms')
}

export function statePath(...parts) {
  return join(stateHome(), ...parts)
}

export function configPath(...parts) {
  return join(configHome(), ...parts)
}

export function logEvent(entry) {
  try {
    const dir = statePath('logs')
    ensureDir(dir)
    const line = JSON.stringify({ at: now(), pid: process.pid, ...entry })
    appendFileSync(join(dir, 'gplms.jsonl'), `${line}\n`, { mode: 0o600 })
  } catch {
    // La journalisation ne doit jamais faire échouer une commande.
  }
}

export function realpathOr(path) {
  try {
    return realpathSync(path)
  } catch {
    return resolve(path)
  }
}

export function isInside(root, candidate) {
  const rel = relative(root, candidate)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

export function assertInside(root, candidate, label = 'chemin') {
  if (!isInside(root, resolve(candidate))) {
    throw new Error(`${label} hors de la racine autorisée: ${candidate}`)
  }
  return resolve(candidate)
}

export function isUnsafeRoot(input) {
  const root = realpathOr(input)
  const home = realpathOr(homedir())
  const filesystemRoot = parse(root).root
  if (root === filesystemRoot || root === home) return true
  if (isInside(root, home)) return true
  const system = [
    join(filesystemRoot, 'etc'),
    join(filesystemRoot, 'usr'),
    join(filesystemRoot, 'bin'),
    join(filesystemRoot, 'sbin'),
    join(filesystemRoot, 'lib'),
    join(filesystemRoot, 'boot'),
    join(filesystemRoot, 'dev'),
    join(filesystemRoot, 'proc'),
    join(filesystemRoot, 'sys'),
    join(filesystemRoot, 'var'),
  ]
  if (system.some((path) => isInside(path, root) || root === path)) return true
  if (process.platform === 'win32') {
    const lower = root.toLowerCase()
    for (const prefix of ['c:\\windows', 'c:\\program files', 'c:\\programdata']) {
      if (lower === prefix || lower.startsWith(`${prefix}\\`)) return true
    }
  }
  return false
}

export function splitKey(key) {
  if (typeof key !== 'string' || key.trim() === '') throw new Error('clé absente')
  return key.split('.').filter(Boolean)
}

export function getByPath(object, key) {
  let current = object
  for (const part of splitKey(key)) {
    if (!current || typeof current !== 'object' || !(part in current)) return undefined
    current = current[part]
  }
  return current
}

export function setByPath(object, key, value) {
  const parts = splitKey(key)
  let current = object
  for (const part of parts.slice(0, -1)) {
    if (!current[part] || typeof current[part] !== 'object' || Array.isArray(current[part])) {
      current[part] = {}
    }
    current = current[part]
  }
  current[parts[parts.length - 1]] = value
  return object
}

export function unsetByPath(object, key) {
  const parts = splitKey(key)
  let current = object
  for (const part of parts.slice(0, -1)) {
    if (!current || typeof current !== 'object') return object
    current = current[part]
  }
  if (current && typeof current === 'object') delete current[parts[parts.length - 1]]
  return object
}

export function deepMerge(base, overlay) {
  if (Array.isArray(overlay)) return [...overlay]
  if (!overlay || typeof overlay !== 'object') return overlay
  const result = { ...(base && typeof base === 'object' && !Array.isArray(base) ? base : {}) }
  for (const [key, value] of Object.entries(overlay)) {
    result[key] =
      value && typeof value === 'object' && !Array.isArray(value)
        ? deepMerge(result[key], value)
        : value
  }
  return result
}

export function readStdin() {
  try {
    return readFileSync(0, 'utf8')
  } catch {
    return ''
  }
}

export function fileSize(path) {
  try {
    return statSync(path).size
  } catch {
    return 0
  }
}

export function projectName(root) {
  return basename(realpathOr(root)) || 'project'
}
