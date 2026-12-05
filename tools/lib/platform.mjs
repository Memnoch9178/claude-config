#!/usr/bin/env node
/**
 * Resolution dynamique de la plateforme et des capacites du poste.
 *
 * Une seule source pour : OS cible, architecture, repertoire personnel,
 * repertoire de configuration Claude, racine du referentiel, racine des
 * projets, repertoire temporaire, executables et interpreteurs, separateurs.
 *
 * Aucun chemin propre a un utilisateur ou a une machine n'est code ici : les
 * valeurs viennent de l'environnement, du poste courant ou de surcharges
 * explicites (couche machine). Les fichiers du referentiel utilisent des
 * jetons `{{NOM}}` resolus par tools/lib/template.mjs au rendu.
 *
 * Le module ne lit jamais un secret : seules les variables de chemin sont
 * consultees (HOME, USERPROFILE, CLAUDE_CONFIG_DIR, TMPDIR, TEMP, TMP).
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

const SUPPORTED = new Set(['windows', 'linux'])
const PLACEHOLDER_NAMES = [
  'OS',
  'ARCH',
  'HOME',
  'CLAUDE_DIR',
  'REPO_ROOT',
  'PROJECTS_ROOT',
  'TEMP',
  'NODE_EXE',
  'PYTHON',
  'BASH_EXE',
  'BASH_ENV_PREFIX',
  'WORKSPACE',
  'WORKSPACE_BASH',
  'CLAUDE_DIR_BASH',
  'PROJECTS_ROOT_BASH',
  'PATH_SEP',
  'PATH_LIST_SEP',
  'OS_FRAGMENT',
]

export class PlatformError extends Error {
  constructor(message, code = 2) {
    super(message)
    this.name = 'PlatformError'
    this.code = code
  }
}

/** Normalise tous les chemins en barres obliques : JSON, shell et Markdown s'y pretent. */
export function normalizePath(value) {
  return String(value).replace(/\\/g, '/').replace(/\/+$/, '') || '/'
}

export function runtimeOs(platform = process.platform) {
  if (platform === 'win32') return 'windows'
  if (platform === 'linux') return 'linux'
  throw new PlatformError(`plateforme non supportee: ${platform}`, 2)
}

function firstEnv(env, names) {
  for (const name of names) {
    const value = env[name]
    if (typeof value === 'string' && value.trim() !== '') return value
  }
  return null
}

/** Cherche un executable dans PATH, sans l'executer. */
export function commandExists(command, { env = process.env, os = runtimeOs() } = {}) {
  if (!command || command.includes('/') || command.includes('\\')) return existsSync(command)
  const path = env.PATH || env.Path || ''
  const extensions = os === 'windows' ? (env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';') : ['']
  for (const directory of path.split(os === 'windows' ? ';' : ':')) {
    if (!directory) continue
    for (const extension of extensions) {
      if (existsSync(join(directory, `${command}${extension}`))) return true
    }
  }
  return false
}

/** Candidats Git Bash sur Windows ; `bash` reste le repli si aucun n'existe. */
export function detectBash(env = process.env, os = runtimeOs()) {
  if (os !== 'windows') return env.BASH || '/bin/bash'
  const candidates = [
    env.CLAUDE_GIT_BASH,
    'C:/Program Files/Git/bin/bash.exe',
    'C:/Program Files (x86)/Git/bin/bash.exe',
    env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'Programs', 'Git', 'bin', 'bash.exe') : null,
  ].filter(Boolean)
  return candidates.find((candidate) => existsSync(candidate)) || 'bash'
}

/**
 * Convertit un chemin natif Windows en forme POSIX pour Git Bash
 * (lettre de lecteur -> `/c/...`). Sur Linux, retourne le chemin inchange.
 */
export function toBashPath(value, os = runtimeOs()) {
  const path = normalizePath(value)
  if (os !== 'windows') return path
  const match = /^([A-Za-z]):\/(.*)$/.exec(path)
  return match ? `/${match[1].toLowerCase()}/${match[2]}` : path
}

/**
 * Resout le contexte du poste.
 *
 * @param {object} options
 * @param {string} options.os        OS cible (windows|linux)
 * @param {string} options.root      racine du referentiel
 * @param {object} [options.env]     environnement (defaut process.env)
 * @param {string} [options.runtime] OS d'execution (defaut process.platform)
 * @param {object} [options.overrides] surcharges explicites (couche machine)
 * @param {boolean} [options.detect] detecter les capacites (poste courant seulement)
 */
export function resolvePlatform({
  os,
  root,
  env = process.env,
  runtime = runtimeOs(),
  overrides = {},
  detect = true,
}) {
  if (!SUPPORTED.has(os)) throw new PlatformError('--os doit valoir windows ou linux', 2)
  if (!root) throw new PlatformError('racine du referentiel absente', 2)

  // HOME est prioritaire sous Linux ; USERPROFILE sous Windows (Git Bash pose
  // un HOME POSIX qui ne convient pas a un rendu Windows natif).
  const home = normalizePath(
    overrides.home ||
      (os === 'windows'
        ? firstEnv(env, ['USERPROFILE', 'HOME'])
        : firstEnv(env, ['HOME', 'USERPROFILE'])) ||
      homedir(),
  )
  const claudeDir = normalizePath(
    overrides.claudeDir || firstEnv(env, ['CLAUDE_CONFIG_DIR']) || join(home, '.claude'),
  )
  // Aucune convention machine ici : la couche machine ou CLAUDE_PROJECTS_ROOT
  // fixe la racine des projets ; a defaut, le repertoire personnel.
  const projectsRoot = normalizePath(
    overrides.projectsRoot || firstEnv(env, ['CLAUDE_PROJECTS_ROOT']) || home,
  )
  const tempDir = normalizePath(
    overrides.tempDir ||
      (os === 'windows'
        ? firstEnv(env, ['TEMP', 'TMP', 'TMPDIR'])
        : firstEnv(env, ['TMPDIR', 'TEMP', 'TMP'])) ||
      (os === 'windows' ? join(home, 'AppData', 'Local', 'Temp') : '/tmp'),
  )
  const node = normalizePath(overrides.node || (os === runtime ? process.execPath : 'node'))
  const python = overrides.python || (os === 'windows' ? 'py' : 'python3')
  const bash = normalizePath(overrides.bash || detectBash(env, os))
  const workspace = normalizePath(
    overrides.workspace || firstEnv(env, ['TASK_OBSERVER_WORKSPACE']) || join(claudeDir, 'task-observer'),
  )

  const capabilities =
    detect && os === runtime
      ? {
          detected: true,
          node: commandExists('node', { env, os }),
          python: commandExists(python, { env, os }),
          bash: bash.includes('/') ? existsSync(bash) : commandExists(bash, { env, os }),
          git: commandExists('git', { env, os }),
          powershell: os === 'windows' ? commandExists('powershell', { env, os }) : false,
          sqlite3: commandExists('sqlite3', { env, os }),
        }
      : { detected: false }

  const values = {
    OS: os,
    ARCH: overrides.arch || process.arch,
    HOME: home,
    CLAUDE_DIR: claudeDir,
    REPO_ROOT: normalizePath(root),
    PROJECTS_ROOT: projectsRoot,
    TEMP: tempDir,
    NODE_EXE: node,
    PYTHON: python,
    BASH_EXE: bash,
    BASH_ENV_PREFIX: os === 'windows' ? 'MSYS_NO_PATHCONV=1 ' : '',
    WORKSPACE: workspace,
    WORKSPACE_BASH: toBashPath(workspace, os),
    CLAUDE_DIR_BASH: toBashPath(claudeDir, os),
    PROJECTS_ROOT_BASH: toBashPath(projectsRoot, os),
    PATH_SEP: os === 'windows' ? '\\' : '/',
    PATH_LIST_SEP: os === 'windows' ? ';' : ':',
  }

  return {
    os,
    runtime,
    arch: values.ARCH,
    home,
    claudeDir,
    repoRoot: values.REPO_ROOT,
    projectsRoot,
    tempDir,
    workspace,
    pathSeparator: values.PATH_SEP,
    pathListSeparator: values.PATH_LIST_SEP,
    executables: { node, python, bash, git: 'git', powershell: os === 'windows' ? 'powershell' : null },
    capabilities,
    values: Object.freeze({ ...values }),
  }
}

export { PLACEHOLDER_NAMES }
