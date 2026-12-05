import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  EngineError,
  assertNoPlaceholders,
  buildManifest,
  buildPlatformValues,
  catalogCollection,
  catalogEntryKey,
  mergeLayers,
  replaceCatalogCollection,
  normalizeRelativePath,
  renderClaudeMd,
  renderSettings,
  resolveValue,
  shellQuote,
  validateCatalogEntry,
  validateCatalogTab,
  validateSettings,
} from '../../ui/src/engine.mjs'

const BASE = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  env: { ANTHROPIC_BASE_URL: 'https://api.deepseek.com/anthropic' },
  permissions: {
    allow: ['Bash(git *)', 'Read(./**)'],
    ask: ['Bash(rm *)'],
    defaultMode: 'acceptEdits',
  },
  hooks: {
    SessionStart: [{ hooks: [{ command: 'base-start' }] }],
    PreToolUse: [{ matcher: 'Bash', hooks: [{ command: 'base-pretool' }] }],
  },
  model: 'deepseek-flash[1m]',
}

test('mergeLayers fusionne les objets, unions de chaines et hooks', () => {
  const profile = {
    permissions: { allow: ['Bash(node *)'] },
    hooks: { SessionStart: [{ hooks: [{ command: 'profile-start' }] }] },
  }
  const { value, conflicts } = mergeLayers([
    { name: 'base', value: BASE },
    { name: 'profil', value: profile },
  ])
  assert.deepEqual(conflicts, [])
  assert.deepEqual(value.permissions.allow, ['Bash(git *)', 'Read(./**)', 'Bash(node *)'])
  assert.equal(value.permissions.defaultMode, 'acceptEdits')
  assert.equal(value.hooks.SessionStart.length, 2)
  assert.equal(value.hooks.PreToolUse.length, 1)
  assert.equal(value.$schema, BASE.$schema)
  assert.equal('$overrides' in value, false)
})

test('mergeLayers refuse un scalaire non declare et accepte $overrides', () => {
  const conflict = mergeLayers([
    { name: 'base', value: BASE },
    { name: 'machine', value: { model: 'deepseek-v4-pro' } },
  ])
  assert.equal(conflict.value.model, 'deepseek-flash[1m]')
  assert.equal(conflict.conflicts.length, 1)
  assert.match(conflict.conflicts[0], /model/)

  const accepted = mergeLayers([
    { name: 'base', value: BASE },
    {
      name: 'machine',
      value: { $overrides: ['model'], model: 'deepseek-v4-pro' },
    },
  ])
  assert.deepEqual(accepted.conflicts, [])
  assert.equal(accepted.value.model, 'deepseek-v4-pro')
})

test('mergeLayers applique la suppression declaree et le remplacement de hook', () => {
  const { value, conflicts } = mergeLayers([
    { name: 'base', value: BASE },
    {
      name: 'machine',
      value: {
        $overrides: ['permissions.ask', 'hooks.PreToolUse'],
        permissions: { ask: null },
        hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ command: 'machine-only' }] }] },
      },
    },
  ])
  assert.deepEqual(conflicts, [])
  assert.equal('ask' in value.permissions, false)
  assert.equal(value.hooks.PreToolUse.length, 1)
  assert.equal(value.hooks.PreToolUse[0].hooks[0].command, 'machine-only')
})

test('resolveValue est strict sur les jetons', () => {
  assert.deepEqual(resolveValue({ path: '{{HOME}}/.claude' }, { HOME: '/home/a' }), {
    path: '/home/a/.claude',
  })
  assert.throws(
    () => resolveValue({ path: '{{MISSING}}' }, {}),
    (error) => error instanceof EngineError && error.code === 2,
  )
})

test('renderSettings resout, trie et refuse les jetons restants', () => {
  const { value, content } = renderSettings({
    layers: [
      {
        name: 'base',
        value: { z: '{{HOME}}/.claude', a: { y: 1, b: 2 }, hooks: {} },
      },
    ],
    values: { HOME: '/home/alice' },
  })
  assert.deepEqual(value, { a: { b: 2, y: 1 }, hooks: {}, z: '/home/alice/.claude' })
  assert.match(content, /"z": "\/home\/alice\/\.claude"/)
  assert.throws(
    () => renderSettings({ layers: [{ name: 'base', value: { x: '{{NOPE}}' } }], values: {} }),
    (error) => error instanceof EngineError && error.code === 2,
  )
  assert.throws(() => assertNoPlaceholders({ x: '{{NOPE}}' }), EngineError)
})

test('buildPlatformValues construit les formes Linux et Windows', () => {
  const linux = buildPlatformValues({
    os: 'linux',
    arch: 'x64',
    home: '/home/alice',
    claudeDir: '/home/alice/.claude',
    repoRoot: '/srv/claude-config',
    projectsRoot: '/home/alice',
    tempDir: '/tmp',
    nodeExe: '/usr/bin/node',
    python: 'python3',
    bashExe: '/bin/bash',
    workspace: '/home/alice/.claude/task-observer',
  })
  assert.equal(linux.OS, 'linux')
  assert.equal(linux.PATH_SEP, '/')
  assert.equal(linux.PATH_LIST_SEP, ':')
  assert.equal(linux.BASH_ENV_PREFIX, '')
  assert.equal(linux.CLAUDE_DIR_BASH, '/home/alice/.claude')

  const windows = buildPlatformValues({
    os: 'windows',
    arch: 'x64',
    home: 'C:/Users/Alice',
    claudeDir: 'C:/Users/Alice/.claude',
    repoRoot: 'C:/work/claude-config',
    projectsRoot: 'C:/Users/Alice',
    tempDir: 'C:/Users/Alice/AppData/Local/Temp',
    nodeExe: 'C:/Program Files/nodejs/node.exe',
    python: 'py',
    bashExe: 'C:/Program Files/Git/bin/bash.exe',
    workspace: 'C:/Users/Alice/.claude/task-observer',
  })
  assert.equal(windows.PATH_SEP, '\\')
  assert.equal(windows.PATH_LIST_SEP, ';')
  assert.equal(windows.BASH_ENV_PREFIX, 'MSYS_NO_PATHCONV=1 ')
  assert.equal(windows.CLAUDE_DIR_BASH, '/c/Users/Alice/.claude')
})

test('renderClaudeMd injecte le fragment OS puis resout les jetons', () => {
  const content = renderClaudeMd({
    template: '# racine\n{{OS_FRAGMENT}}\n{{CLAUDE_DIR}}',
    fragment: '## Linux',
    values: { CLAUDE_DIR: '/home/a/.claude' },
  })
  assert.equal(content, '# racine\n## Linux\n/home/a/.claude')
})

test('validateSettings signale les erreurs de contrat et les règles larges', () => {
  const diagnostics = validateSettings({
    permissions: {
      defaultMode: 'bypassPermissions',
      allow: ['Bash(node *)', 'Bash(node *)'],
      ask: [],
    },
    env: { ANTHROPIC_AUTH_TOKEN: 'should-not-be-here' },
    autoUpdatesChannel: 'nightly',
  })
  const codes = diagnostics.map((entry) => entry.code)
  assert.ok(codes.includes('permissions.defaultMode'))
  assert.ok(codes.includes('permissions.allow.duplicate'))
  assert.ok(codes.includes('env.forbidden'))
  assert.ok(codes.includes('autoUpdatesChannel'))
  assert.ok(codes.includes('permissions.broadAllow'))
  assert.ok(diagnostics.every((entry) => entry.level === 'error' || entry.level === 'warn'))
})

test('normalizeRelativePath confine les chemins de deploiement', () => {
  assert.equal(normalizeRelativePath('hooks/a.mjs'), 'hooks/a.mjs')
  assert.equal(normalizeRelativePath('a\\b\\c.txt'), 'a/b/c.txt')
  for (const bad of [
    '',
    '/etc/passwd',
    '../x',
    'a/../x',
    'C:/Windows/x',
    'C:\\Windows\\x',
    '//server/share',
    'CON',
    'nul.txt',
    'a:b',
    'a?b',
    'a./b',
    'a /b',
    'a\u0000b',
  ]) {
    assert.throws(() => normalizeRelativePath(bad), EngineError, `devrait refuser ${bad}`)
  }
})

test('shellQuote neutralise les apostrophes et les metacharacteres', () => {
  assert.equal(shellQuote('hooks/a.mjs'), "'hooks/a.mjs'")
  assert.equal(shellQuote("a'b"), "'a'\\''b'")
  assert.equal(shellQuote('a; rm -rf /'), "'a; rm -rf /'")
  assert.equal(shellQuote('a$(touch /tmp/x)'), "'a$(touch /tmp/x)'")
})

test('le catalogue editable expose collections, cles et validations', () => {
  const catalog = {
    rules: [{ file: 'a.md', content: '# a' }],
    agents: [],
    hooks: [],
    skills: [],
    mcp: { servers: [{ id: 's' }] },
    models: { models: [{ id: 'm' }] },
  }
  assert.deepEqual(catalogCollection(catalog, 'rules'), catalog.rules)
  assert.equal(catalogEntryKey('rules', { file: 'a.md' }), 'a.md')
  assert.equal(catalogEntryKey('mcp', { id: 's' }), 's')
  const replaced = replaceCatalogCollection(catalog, 'mcp', [{ id: 'x' }])
  assert.equal(replaced.mcp.servers[0].id, 'x')
  assert.equal(catalog.mcp.servers[0].id, 's')

  assert.equal(validateCatalogEntry('rules', { file: 'b.md', content: '# b' }).ok, true)
  assert.equal(validateCatalogEntry('rules', { file: 'b.txt' }).ok, false)
  assert.equal(validateCatalogEntry('hooks', { name: 'x.mjs', content: 'x' }).ok, true)
  assert.equal(validateCatalogEntry('hooks', { name: 'x.txt' }).ok, false)
  assert.equal(
    validateCatalogEntry('skills', {
      name: 's',
      files: [{ path: 'skills/s/SKILL.md', content: 'x' }],
    }).ok,
    true,
  )
  assert.equal(
    validateCatalogEntry('skills', {
      name: 's',
      files: [{ path: '../x', content: 'x' }],
    }).ok,
    false,
  )
  assert.equal(validateCatalogTab('mcp', { servers: [{ id: 'a' }, { id: 'a' }] }).ok, false)
  assert.equal(validateCatalogTab('models', { models: [{ id: 'a' }] }).ok, true)
  assert.equal(validateCatalogTab('placeholders', []).ok, false)
})

test('buildManifest expose version, fichiers et empreinte', async () => {
  const manifest = await buildManifest({
    version: '0.27.0',
    os: 'linux',
    profile: 'developer',
    machine: null,
    files: [
      { path: 'settings.json', content: '{"a":1}\n', kind: 'settings' },
      { path: 'CLAUDE.md', content: '# ok\n', kind: 'claudeMd' },
    ],
    generatedAt: '2026-12-05T00:00:00.000Z',
  })
  assert.equal(manifest.version, '0.27.0')
  assert.equal(manifest.files.length, 2)
  assert.match(manifest.files[0].sha256, /^[a-f0-9]{64}$/)
  assert.equal(manifest.generatedAt, '2026-12-05T00:00:00.000Z')
})
