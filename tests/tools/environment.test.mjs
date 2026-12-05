import assert from 'node:assert/strict'
import { test } from 'node:test'
import { win32 } from 'node:path'
import {
  detectOs,
  parseOsRelease,
  resolveExecutable,
  resolvePaths,
  samePath,
} from '../../tools/lib/environment.mjs'

test('detecte linux, wsl, windows et darwin', () => {
  assert.equal(detectOs({ platform: 'linux', release: '6.12.101+deb13-amd64' }), 'linux')
  assert.equal(detectOs({ platform: 'linux', release: '5.15.153.1-microsoft-standard-WSL2' }), 'wsl')
  assert.equal(detectOs({ platform: 'linux', release: '', env: { WSL_DISTRO_NAME: 'Ubuntu-24.04' } }), 'wsl')
  assert.equal(detectOs({ platform: 'win32', release: '10.0.26300' }), 'windows')
  assert.equal(detectOs({ platform: 'darwin', release: '24.0.0' }), 'darwin')
})

test('parse /etc/os-release sans dependance', () => {
  assert.deepEqual(
    parseOsRelease('NAME="Debian GNU/Linux"\nID=debian\nVERSION_ID="13"\nID_LIKE=debian\n'),
    { id: 'debian', versionId: '13', name: 'Debian GNU/Linux', like: 'debian' },
  )
  assert.deepEqual(parseOsRelease(''), { id: null, versionId: null, name: null, like: null })
})

test('resout les chemins Linux et XDG sans chemin utilisateur code en dur', () => {
  const paths = resolvePaths({
    platform: 'linux',
    home: '/home/alice',
    cwd: '/workspace/repo',
    env: { XDG_DATA_HOME: '/xdg/data', XDG_CACHE_HOME: '/xdg/cache', XDG_STATE_HOME: '/xdg/state' },
  })
  assert.equal(paths.configRoot, '/home/alice/.claude')
  assert.equal(paths.dataRoot, '/xdg/data/claude')
  assert.equal(paths.cacheRoot, '/xdg/cache/claude')
  assert.equal(paths.stateRoot, '/xdg/state/claude')
  assert.equal(paths.tempRoot, '/tmp')
  assert.equal(paths.projectsRoot, '/home/alice')
  assert.equal(paths.taskObserverRoot, '/home/alice/.claude/task-observer')
  assert.equal(paths.pluginsRoot, '/home/alice/.claude/plugins')
  assert.equal(paths.binRoot, '/home/alice/.local/bin')
  assert.equal(paths.repoRoot, '/workspace/repo')
  assert.ok(!JSON.stringify(paths).includes('memnoch'))
})

test('respecte CLAUDE_CONFIG_DIR, CLAUDE_PROJECTS_ROOT et TASK_OBSERVER_ROOT', () => {
  const paths = resolvePaths({
    platform: 'linux',
    home: '/home/bob',
    cwd: '/w',
    env: { CLAUDE_CONFIG_DIR: '/custom/claude', CLAUDE_PROJECTS_ROOT: '/projects', TASK_OBSERVER_ROOT: '/obs' },
  })
  assert.equal(paths.configRoot, '/custom/claude')
  assert.equal(paths.projectsRoot, '/projects')
  assert.equal(paths.taskObserverRoot, '/obs')
  assert.equal(paths.skillsRoot, '/custom/claude/skills')
})

test('resout les chemins Windows avec espaces', () => {
  const home = 'C:\\Users\\Alice Smith'
  const local = 'C:\\Users\\Alice Smith\\AppData\\Local'
  const roaming = 'C:\\Users\\Alice Smith\\AppData\\Roaming'
  const paths = resolvePaths({
    platform: 'win32',
    home,
    cwd: 'C:\\work',
    env: { LOCALAPPDATA: local, APPDATA: roaming },
  })
  assert.equal(paths.configRoot, win32.join(home, '.claude'))
  assert.equal(paths.dataRoot, win32.join(local, 'claude', 'data'))
  assert.equal(paths.cacheRoot, win32.join(local, 'claude', 'cache'))
  assert.equal(paths.stateRoot, win32.join(local, 'claude', 'state'))
  assert.equal(paths.tempRoot, win32.join(local, 'Temp'))
  assert.equal(paths.binRoot, win32.join(roaming, 'npm'))
  assert.equal(paths.taskObserverRoot, win32.join(home, '.claude', 'task-observer'))
})

test('resout un executable dans PATH', () => {
  const exists = (p) => p === '/usr/bin/node'
  assert.equal(resolveExecutable('node', { platform: 'linux', env: { PATH: '/bin:/usr/bin' }, exists }), '/usr/bin/node')
  assert.equal(resolveExecutable('absent', { platform: 'linux', env: { PATH: '/usr/bin' }, exists: () => false }), null)
})

test('resout un executable Windows avec PATHEXT', () => {
  const dir = 'C:\\Program Files\\nodejs'
  const expected = win32.join(dir, 'node.EXE')
  const found = resolveExecutable('node', {
    platform: 'win32',
    env: { PATH: dir, PATHEXT: '.EXE;.CMD' },
    exists: (p) => p.toLowerCase() === expected.toLowerCase(),
  })
  assert.equal(found, expected)
})

test('compare les chemins selon la plateforme', () => {
  assert.equal(samePath('/a/./b', '/a/b', { platform: 'linux' }), true)
  assert.equal(samePath('/a', '/A', { platform: 'linux' }), false)
  assert.equal(samePath('C:\\Users\\Alice', 'c:/users/alice', { platform: 'win32' }), true)
})
