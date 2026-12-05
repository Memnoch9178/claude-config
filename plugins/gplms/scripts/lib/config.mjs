import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  PROJECT_CONFIG,
  configPath,
  deepMerge,
  getByPath,
  readJson,
  setByPath,
  unsetByPath,
  writeJson,
} from './util.mjs'

export const DEFAULT_CONFIG = {
  version: 1,
  enabled: true,
  autoDetect: true,
  autoInit: false,
  docs: {
    generateReadme: true,
    indexMarkers: true,
  },
  docker: {
    persistenceRoot: './data',
    requireBindMounts: true,
  },
  logging: {
    enabled: true,
    retentionDays: 30,
  },
}

const ALLOWED = new Set(['version', 'enabled', 'autoDetect', 'autoInit', 'docs', 'docker', 'logging'])
const BOOLEANS = ['enabled', 'autoDetect', 'autoInit']

export function validateConfig(value) {
  const errors = []
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, errors: ['objet JSON attendu'] }
  }
  for (const key of Object.keys(value)) {
    if (!ALLOWED.has(key)) errors.push(`clé inconnue: ${key}`)
  }
  if ('version' in value && value.version !== 1) errors.push('version doit valoir 1')
  for (const key of BOOLEANS) {
    if (key in value && typeof value[key] !== 'boolean') errors.push(`${key} doit être un booléen`)
  }
  if ('docs' in value) {
    if (!value.docs || typeof value.docs !== 'object' || Array.isArray(value.docs)) {
      errors.push('docs doit être un objet')
    } else {
      for (const [key, item] of Object.entries(value.docs)) {
        if (!['generateReadme', 'indexMarkers'].includes(key)) errors.push(`docs.${key} inconnu`)
        if (typeof item !== 'boolean') errors.push(`docs.${key} doit être un booléen`)
      }
    }
  }
  if ('docker' in value) {
    if (!value.docker || typeof value.docker !== 'object' || Array.isArray(value.docker)) {
      errors.push('docker doit être un objet')
    } else {
      for (const [key, item] of Object.entries(value.docker)) {
        if (!['persistenceRoot', 'requireBindMounts'].includes(key)) {
          errors.push(`docker.${key} inconnu`)
        }
        if (key === 'persistenceRoot' && typeof item !== 'string') {
          errors.push('docker.persistenceRoot doit être une chaîne')
        }
        if (key === 'requireBindMounts' && typeof item !== 'boolean') {
          errors.push('docker.requireBindMounts doit être un booléen')
        }
      }
    }
  }
  if ('logging' in value) {
    if (!value.logging || typeof value.logging !== 'object' || Array.isArray(value.logging)) {
      errors.push('logging doit être un objet')
    } else {
      for (const [key, item] of Object.entries(value.logging)) {
        if (!['enabled', 'retentionDays'].includes(key)) errors.push(`logging.${key} inconnu`)
        if (key === 'enabled' && typeof item !== 'boolean') {
          errors.push('logging.enabled doit être un booléen')
        }
        if (
          key === 'retentionDays' &&
          (!Number.isInteger(item) || item < 1 || item > 3650)
        ) {
          errors.push('logging.retentionDays doit être un entier entre 1 et 3650')
        }
      }
    }
  }
  return { ok: errors.length === 0, errors }
}

export function userConfigFile() {
  return configPath('config.json')
}

export function loadConfig(root = null) {
  const user = readJson(userConfigFile(), {})
  const projectFile = root ? join(root, PROJECT_CONFIG) : null
  const project = projectFile && existsSync(projectFile) ? readJson(projectFile, {}) : {}
  return {
    config: deepMerge(deepMerge(DEFAULT_CONFIG, user), project),
    sources: {
      defaults: DEFAULT_CONFIG,
      user,
      project,
      userFile: userConfigFile(),
      projectFile: projectFile && existsSync(projectFile) ? projectFile : null,
    },
  }
}

export function saveUserConfig(config) {
  const checked = validateConfig(config)
  if (!checked.ok) throw new Error(`configuration invalide: ${checked.errors.join('; ')}`)
  writeJson(userConfigFile(), config, 0o600)
  return userConfigFile()
}

export function saveProjectConfig(root, config) {
  const checked = validateConfig(config)
  if (!checked.ok) throw new Error(`configuration invalide: ${checked.errors.join('; ')}`)
  const path = join(root, PROJECT_CONFIG)
  writeJson(path, config, 0o600)
  return path
}

export function parseValue(raw) {
  const text = String(raw ?? '')
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export function configGet(root, key) {
  const { config, sources } = loadConfig(root)
  const value = key ? getByPath(config, key) : config
  const source = key
    ? getByPath(sources.project, key) !== undefined
      ? 'project'
      : getByPath(sources.user, key) !== undefined
        ? 'user'
        : 'default'
    : 'merged'
  return { key: key ?? null, value, source }
}

export function configSet(root, key, value) {
  const { sources } = loadConfig(root)
  const user = sources.user && typeof sources.user === 'object' ? sources.user : {}
  setByPath(user, key, value)
  saveUserConfig(user)
  return { key, value, file: userConfigFile() }
}

export function configUnset(root, key) {
  const { sources } = loadConfig(root)
  const user = sources.user && typeof sources.user === 'object' ? sources.user : {}
  unsetByPath(user, key)
  saveUserConfig(user)
  return { key, file: userConfigFile() }
}

export function configExport(root) {
  return loadConfig(root)
}

export function readConfigImport(file) {
  const text = file ? readFileSync(file, 'utf8') : readFileSync(0, 'utf8')
  const parsed = JSON.parse(text)
  const checked = validateConfig(parsed)
  if (!checked.ok) throw new Error(`import invalide: ${checked.errors.join('; ')}`)
  return parsed
}
