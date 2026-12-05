import { existsSync, readFileSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import {
  PROJECT_MANIFEST,
  ensureDir,
  now,
  pluginVersion,
  readJson,
  sha256,
  writeJson,
} from './util.mjs'

export function createProjectManifest(project) {
  const timestamp = now()
  const identity = sha256(`${project.root}\n${timestamp}\n${randomUUID()}`).slice(0, 32)
  return {
    schemaVersion: 1,
    id: `gplms-${identity}`,
    name: project.name || basename(project.root),
    root: project.root,
    createdAt: timestamp,
    updatedAt: timestamp,
    gplmsVersion: pluginVersion(),
    type: project.type,
    state: 'initialized',
    technologies: project.technologies,
    docs: {
      initialized: project.docs?.initialized ?? false,
      index: project.docs?.index ?? null,
      generatedAt: null,
    },
    capabilities: ['project-detection', 'project-audit', 'docs-index', 'configuration'],
    provenance: {
      source: 'gplms-cli',
      plugin: 'gplms',
      pluginVersion: pluginVersion(),
    },
  }
}

export function validateProjectManifest(value) {
  const errors = []
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, errors: ['objet manifeste attendu'] }
  }
  if (value.schemaVersion !== 1) errors.push('schemaVersion doit valoir 1')
  for (const key of ['id', 'name', 'root', 'createdAt', 'updatedAt', 'gplmsVersion']) {
    if (typeof value[key] !== 'string' || value[key].trim() === '') {
      errors.push(`${key} doit être une chaîne non vide`)
    }
  }
  if (typeof value.id === 'string' && !value.id.startsWith('gplms-')) {
    errors.push('id doit commencer par gplms-')
  }
  for (const key of ['createdAt', 'updatedAt']) {
    if (typeof value[key] === 'string' && Number.isNaN(Date.parse(value[key]))) {
      errors.push(`${key} doit être une date ISO`)
    }
  }
  if (!['empty', 'application', 'library', 'monorepo', 'infrastructure', 'documentation', 'unknown'].includes(value.type)) {
    errors.push('type invalide')
  }
  if (!['initialized', 'working', 'dirty', 'degraded', 'archived'].includes(value.state)) {
    errors.push('state invalide')
  }
  if (!Array.isArray(value.technologies) || !value.technologies.every((item) => typeof item === 'string')) {
    errors.push('technologies doit être un tableau de chaînes')
  }
  if (!value.docs || typeof value.docs !== 'object' || typeof value.docs.initialized !== 'boolean') {
    errors.push('docs.initialized doit être un booléen')
  }
  if (!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(String(value.gplmsVersion ?? ''))) {
    errors.push('gplmsVersion doit être semver')
  }
  return { ok: errors.length === 0, errors }
}

export function readProjectManifest(root) {
  const path = join(root, PROJECT_MANIFEST)
  if (!existsSync(path)) return { path, exists: false, manifest: null, valid: false, errors: [] }
  let manifest
  try {
    manifest = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    return { path, exists: true, manifest: null, valid: false, errors: [`JSON invalide: ${error.message}`] }
  }
  const checked = validateProjectManifest(manifest)
  return { path, exists: true, manifest, valid: checked.ok, errors: checked.errors }
}

export function writeProjectManifest(root, manifest) {
  const checked = validateProjectManifest(manifest)
  if (!checked.ok) throw new Error(`manifeste invalide: ${checked.errors.join('; ')}`)
  const path = join(root, PROJECT_MANIFEST)
  writeJson(path, manifest, 0o644)
  return path
}

export function updateProjectManifest(root, patch) {
  const current = readProjectManifest(root)
  if (!current.valid) throw new Error('manifeste GPLMS absent ou invalide')
  const next = {
    ...current.manifest,
    ...patch,
    updatedAt: now(),
  }
  writeProjectManifest(root, next)
  return next
}

export function detachProject(root) {
  const path = join(root, PROJECT_MANIFEST)
  if (!existsSync(path)) return false
  unlinkSync(path)
  const directory = dirname(path)
  try {
    if (readdirSync(directory).length === 0) rmdirSync(directory)
  } catch {
    /* répertoire non vide ou absent */
  }
  return true
}

export function manifestSummary(root) {
  const current = readProjectManifest(root)
  return {
    path: current.path,
    exists: current.exists,
    valid: current.valid,
    errors: current.errors,
    manifest: current.manifest,
  }
}

export { PROJECT_MANIFEST }
