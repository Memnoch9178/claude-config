import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const FIXTURES = join(HERE, 'fixtures')
const RENDER = join(ROOT, 'tools', 'render.mjs')
const CROSS_WINDOWS = [
  '--home',
  'C:/Users/test',
  '--claude-dir',
  'C:/Users/test/.claude',
  '--projects-root',
  'C:/memnoch',
  '--temp',
  'C:/Users/test/AppData/Local/Temp',
  '--node',
  'C:/Program Files/nodejs/node.exe',
  '--bash',
  'C:/Program Files/Git/bin/bash.exe',
  '--python',
  'py',
]
const CROSS_LINUX = [
  '--home',
  '/home/test',
  '--claude-dir',
  '/home/test/.claude',
  '--projects-root',
  '/home/test/projets',
  '--temp',
  '/tmp',
  '--node',
  '/usr/bin/node',
  '--bash',
  '/bin/bash',
  '--python',
  'python3',
]
const WINDOWS = ['--root', FIXTURES, '--os', 'windows', ...CROSS_WINDOWS]

function render(args) {
  return spawnSync(process.execPath, [RENDER, ...args], { encoding: 'utf8' })
}

test('fusion des quatre couches et union des listes', () => {
  const result = render([...WINDOWS, '--profile', 'developer', '--machine', 'testbox'])
  assert.equal(result.status, 0, result.stderr)
  const output = JSON.parse(result.stdout)
  assert.equal(output.model, 'profile-model')
  assert.deepEqual(output.permissions.allow, ['Read', 'Edit', 'Bash(git status)'])
  assert.deepEqual(output.permissions.deny, ['Read(.env)'])
  assert.deepEqual(output.statusLine, { command: 'x', padding: 0, type: 'command' })
  assert.deepEqual(output.env, { MACHINE: 'testbox', OS_TAG: 'windows' })
})

test('conflit de scalaire sans $overrides refuse', () => {
  const result = render([...WINDOWS, '--profile', 'minimal'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /model/)
  assert.match(result.stderr, /\$overrides/)
})

test('suppression declaree par $overrides', () => {
  const result = render([...WINDOWS, '--profile', 'remover'])
  assert.equal(result.status, 0, result.stderr)
  const output = JSON.parse(result.stdout)
  assert.equal('deny' in output.permissions, false)
})

test('sortie deterministe', () => {
  const first = render([...WINDOWS, '--profile', 'developer', '--machine', 'testbox'])
  const second = render([...WINDOWS, '--profile', 'developer', '--machine', 'testbox'])
  assert.equal(first.status, 0)
  assert.equal(first.stdout, second.stdout)
})

test('--check signale la conformite puis la derive', () => {
  const directory = mkdtempSync(join(tmpdir(), 'render-check-'))
  const target = join(directory, 'settings.json')
  const args = [...WINDOWS, '--profile', 'developer']

  assert.equal(render([...args, '--out', target]).status, 0)
  assert.equal(render([...args, '--out', target, '--check']).status, 0)

  const data = JSON.parse(readFileSync(target, 'utf8'))
  data.model = 'tampered'
  writeFileSync(target, `${JSON.stringify(data, null, 2)}\n`)
  assert.equal(render([...args, '--out', target, '--check']).status, 1)
})

test('les lectures git et gh sont explicites, les mutations demandent validation', () => {
  const base = JSON.parse(readFileSync(join(ROOT, 'core', 'settings', 'base.json'), 'utf8'))
  const allow = base.permissions.allow
  const ask = base.permissions.ask
  const deny = base.permissions.deny
  for (const rule of [
    'Bash(git status *)',
    'Bash(git diff *)',
    'Bash(git log *)',
    'Bash(gh pr view *)',
    'Bash(gh pr list *)',
    'Bash(node tools/verify.mjs)',
  ]) {
    assert.ok(allow.includes(rule), rule)
  }
  for (const rule of ['Bash(git *)', 'Bash(gh *)', 'Bash(grep *)', 'Bash(node *)', 'PowerShell(git *)', 'PowerShell(node *)']) {
    assert.equal(allow.includes(rule), false, rule)
    assert.equal(ask.includes(rule), false, rule)
  }
  for (const rule of ['Bash(git push *)', 'Bash(gh pr merge *)', 'Bash(gh api *)']) {
    assert.ok(ask.includes(rule), rule)
  }
  for (const rule of ['Bash(node -e *)', 'Bash(git reset --hard *)']) {
    assert.ok(deny.includes(rule), rule)
  }
})

test('les options de compatibilite DeepSeek sont rendues par defaut', () => {
  const result = render(['--root', ROOT, '--os', 'linux', '--profile', 'developer', ...CROSS_LINUX])
  assert.equal(result.status, 0, result.stderr)
  const output = JSON.parse(result.stdout)
  assert.equal(output.env.ENABLE_TOOL_SEARCH, 'false')
  assert.equal(output.env.CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS, '1')
})

test('couche OS absente refusee', () => {
  const result = render([
    '--root',
    FIXTURES,
    '--os',
    'linux',
    '--profile',
    'developer',
    ...CROSS_LINUX,
  ])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /introuvable/)
})

test('un rendu croise sans contexte explicite est refuse', () => {
  const result = render(['--root', FIXTURES, '--os', 'windows', '--profile', 'developer'])
  // Sur un poste Windows, --os windows est natif : le garde ne s'applique pas.
  if (process.platform === 'win32') {
    assert.equal(result.status, 0, result.stderr)
  } else {
    assert.equal(result.status, 2)
    assert.match(result.stderr, /rendu windows depuis linux/)
  }
})

test('nom de profil invalide refuse', () => {
  const result = render([...WINDOWS, '--profile', '../../evil'])
  assert.equal(result.status, 2)
})

function writeTree(root, files) {
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, content)
  }
}

function platformFixture() {
  const root = mkdtempSync(join(tmpdir(), 'render-platform-'))
  writeTree(root, {
    'core/settings/base.json': JSON.stringify({
      env: { HOME_TAG: '{{HOME}}', ROOT_TAG: '{{PROJECTS_ROOT}}', NODE_TAG: '{{NODE_EXE}}' },
      permissions: { defaultMode: 'acceptEdits' },
      hooks: {
        PreToolUse: [
          {
            matcher: 'Bash',
            hooks: [{ type: 'command', command: '"{{NODE_EXE}}" "{{CLAUDE_DIR}}/hooks/x.mjs"' }],
          },
        ],
      },
    }),
    'core/settings/profiles/developer.json': '{}',
    'core/settings/profiles/broken.json': JSON.stringify({ env: { BROKEN: '{{MISSING}}' } }),
    'os/linux/settings.fragment.json': JSON.stringify({ env: { TMP_TAG: '{{TEMP}}' } }),
    'os/windows/settings.fragment.json': JSON.stringify({
      hooks: {
        PreToolUse: [
          { matcher: 'Edit', hooks: [{ type: 'command', command: 'windows-extra' }] },
        ],
      },
    }),
  })
  return root
}

test('jetons resolus et hooks composes par couche', () => {
  const root = platformFixture()
  const common = ['--root', root, '--profile', 'developer']

  const linux = render([
    ...common,
    '--os',
    'linux',
    '--home',
    '/home/test',
    '--claude-dir',
    '/home/test/.claude',
    '--projects-root',
    '/home/test/projets',
    '--temp',
    '/tmp/test',
    '--node',
    '/usr/bin/node',
    '--bash',
    '/bin/bash',
    '--python',
    'python3',
  ])
  assert.equal(linux.status, 0, linux.stderr)
  const linuxOutput = JSON.parse(linux.stdout)
  assert.equal(linuxOutput.env.HOME_TAG, '/home/test')
  assert.equal(linuxOutput.env.ROOT_TAG, '/home/test/projets')
  assert.equal(linuxOutput.env.TMP_TAG, '/tmp/test')
  assert.match(linuxOutput.env.NODE_TAG, /node/)
  assert.equal(linuxOutput.hooks.PreToolUse.length, 1)
  assert.match(linuxOutput.hooks.PreToolUse[0].hooks[0].command, /\/usr\/bin\/node/)
  assert.equal(linux.stdout.includes('{{'), false)

  const windows = render([
    ...common,
    '--os',
    'windows',
    '--home',
    'C:/Users/test',
    '--claude-dir',
    'C:/Users/test/.claude',
    '--projects-root',
    'C:/memnoch',
    '--temp',
    'C:/Users/test/AppData/Local/Temp',
    '--node',
    'C:/Program Files/nodejs/node.exe',
    '--bash',
    'C:/Program Files/Git/bin/bash.exe',
    '--python',
    'py',
  ])
  assert.equal(windows.status, 0, windows.stderr)
  const windowsOutput = JSON.parse(windows.stdout)
  assert.equal(windowsOutput.hooks.PreToolUse.length, 2)
  assert.match(windowsOutput.hooks.PreToolUse[0].hooks[0].command, /Program Files\/nodejs/)
  assert.equal(windows.stdout.includes('{{'), false)
})

test('un jeton non resolu fait echouer le rendu', () => {
  const root = platformFixture()
  const result = render(['--root', root, '--os', 'linux', '--profile', 'broken'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /non resolu|MISSING/)
})
