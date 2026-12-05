/**
 * Resolution d'environnement portable — aucune dependance, aucun chemin
 * utilisateur code en dur.
 *
 * Les fonctions sont pures : la plateforme, l'environnement, le home, le cwd
 * et le predicat d'existence sont injectables, donc testables depuis Linux
 * pour Windows et reciproquement.
 */
import { homedir } from 'node:os'
import { posix, win32 } from 'node:path'

export function detectOs({ platform = process.platform, release = '', env = process.env } = {}) {
  if (platform === 'win32') return 'windows'
  if (platform === 'darwin') return 'darwin'
  return /microsoft|wsl/i.test(release) || Boolean(env.WSL_DISTRO_NAME) ? 'wsl' : 'linux'
}

export function parseOsRelease(text = '') {
  const fields = {}
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line)
    if (!match) continue
    fields[match[1]] = match[2].replace(/^"(.*)"$/, '$1')
  }
  return {
    id: fields.ID ?? null,
    versionId: fields.VERSION_ID ?? null,
    name: fields.NAME ?? null,
    like: fields.ID_LIKE ?? null,
  }
}

export function resolveHome({ env = process.env, platform = process.platform, fallback = homedir() } = {}) {
  if (platform === 'win32') return env.USERPROFILE || env.HOME || fallback
  return env.HOME || fallback
}

function joiner(platform) {
  return platform === 'win32' ? win32.join : posix.join
}

export function resolvePaths({
  env = process.env,
  platform = process.platform,
  home = resolveHome({ env, platform }),
  cwd = process.cwd(),
} = {}) {
  const join = joiner(platform)
  const windows = platform === 'win32'
  const localAppData = env.LOCALAPPDATA || join(home, 'AppData', 'Local')
  const appData = env.APPDATA || join(home, 'AppData', 'Roaming')
  const configRoot = env.CLAUDE_CONFIG_DIR || join(home, '.claude')
  const dataRoot = env.XDG_DATA_HOME
    ? join(env.XDG_DATA_HOME, 'claude')
    : windows
      ? join(localAppData, 'claude', 'data')
      : join(home, '.local', 'share', 'claude')
  const cacheRoot = env.XDG_CACHE_HOME
    ? join(env.XDG_CACHE_HOME, 'claude')
    : windows
      ? join(localAppData, 'claude', 'cache')
      : join(home, '.cache', 'claude')
  const stateRoot = env.XDG_STATE_HOME
    ? join(env.XDG_STATE_HOME, 'claude')
    : windows
      ? join(localAppData, 'claude', 'state')
      : join(home, '.local', 'state', 'claude')
  const tempRoot = env.TMPDIR || env.TEMP || env.TMP || (windows ? join(localAppData, 'Temp') : '/tmp')
  const projectsRoot = env.CLAUDE_PROJECTS_ROOT || home
  const taskObserverRoot = env.TASK_OBSERVER_ROOT || join(configRoot, 'task-observer')
  const repoRoot = env.REPOSITORY_ROOT || cwd

  return {
    home,
    cwd,
    platform,
    configRoot,
    dataRoot,
    cacheRoot,
    stateRoot,
    tempRoot,
    projectsRoot,
    taskObserverRoot,
    repoRoot,
    skillsRoot: join(configRoot, 'skills'),
    agentsRoot: join(configRoot, 'agents'),
    hooksRoot: join(configRoot, 'hooks'),
    pluginsRoot: join(configRoot, 'plugins'),
    mcpRoot: join(configRoot, 'mcp'),
    binRoot: windows ? join(appData, 'npm') : join(home, '.local', 'bin'),
  }
}

export function resolveExecutable(name, { env = process.env, platform = process.platform, exists = () => false } = {}) {
  const separator = platform === 'win32' ? ';' : ':'
  const dirs = String(env.PATH || '').split(separator).filter(Boolean)
  const extensions = platform === 'win32'
    ? String(env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';').filter(Boolean)
    : ['']
  const join = joiner(platform)
  for (const dir of dirs) {
    for (const extension of extensions) {
      const alreadyExtended = platform === 'win32' && name.toLowerCase().endsWith(extension.toLowerCase())
      const candidate = join(dir, platform === 'win32' && !alreadyExtended ? `${name}${extension}` : name)
      if (exists(candidate)) return candidate
    }
  }
  return null
}

export function samePath(left, right, { platform = process.platform } = {}) {
  const normalize = (value) => {
    const slashed = String(value).replace(/\\/g, '/')
    const normalized = platform === 'win32' ? win32.normalize(slashed) : posix.normalize(slashed)
    return platform === 'win32' ? normalized.toLowerCase() : normalized
  }
  return normalize(left) === normalize(right)
}
