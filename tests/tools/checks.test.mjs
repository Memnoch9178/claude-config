import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { evaluateChecks, summarize } from '../../tools/lib/checks.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')

function baseFacts(overrides = {}) {
  const facts = {
    platform: 'linux',
    os: 'linux',
    distro: { id: 'debian', versionId: '13', name: 'Debian', like: 'debian' },
    arch: 'x64',
    node: { available: true, version: 'v24.23.0' },
    nodeProvider: { nodePackage: '24.23.0-1nodesource1', npmPackage: null, nodeSources: true },
    python: { available: true, version: '3.13.5', interpreter: '/repo/.venv/bin/python', hasYaml: true, hasJsonschema: true },
    git: { available: true, version: '2.47.3' },
    gh: { available: true, version: '2.106.1' },
    claude: { available: true, version: '2.1.318', minVersion: '2.1.318', verifiedVersion: '2.1.318' },
    config: {
      target: '/home/alice/.claude',
      exists: true,
      defaultMode: 'acceptEdits',
      additionalDirectories: [],
      allow: ['Bash(git status)'],
      deny: ['Read(.env)'],
      env: { baseUrl: 'https://api.deepseek.com/anthropic', model: 'deepseek-flash[1m]', authPresent: true, apiKeyPresent: false },
      models: ['deepseek-flash', 'deepseek-v4-pro'],
      hooks: [{ event: 'PreToolUse', command: '"/usr/bin/node" "/home/alice/.claude/hooks/secret-scan.mjs"', exists: true }],
      enabledPlugins: ['superpowers@anthropic-plugin-directory'],
    },
    repo: {
      root: '/repo',
      version: '0.24.0',
      manifestVersion: '0.24.0',
      branch: 'mission/x',
      commit: 'abc1234',
      dirty: false,
      hardcodedPaths: [],
      mcpServers: [{ id: 'plugin:official:x', source: 'plugin', trust: 'official', enabled: true }],
      taskObserver: { version: '3.6.0', rootExists: true, openObservations: 0 },
      rulesCount: 16,
      agentCount: 16,
      skillCount: 2,
      testCount: 87,
    },
    deployManifest: { exists: true, version: '0.24.0', os: 'linux', profile: 'developer' },
  }
  return { ...facts, ...overrides }
}

function byId(checks, id) {
  return checks.find((check) => check.id === id)
}

test('un environnement sain ne produit ni erreur ni avertissement', () => {
  const summary = summarize(evaluateChecks(baseFacts()))
  assert.equal(summary.errors, 0)
  assert.equal(summary.warnings, 0)
  assert.equal(summary.ok, true)
})

test('detecte le conflit NodeSource et npm Debian', () => {
  const checks = evaluateChecks(baseFacts({
    nodeProvider: { nodePackage: '24.23.0-1nodesource1', npmPackage: '9.2.0', nodeSources: true },
  }))
  assert.equal(byId(checks, 'node.provider').severity, 'error')
})

test('accepte npm fourni par NodeSource', () => {
  const checks = evaluateChecks(baseFacts())
  assert.equal(byId(checks, 'node.provider').severity, 'ok')
})

test('avertit pour defaultMode auto et refuse bypassPermissions', () => {
  const base = baseFacts()
  const auto = evaluateChecks({ ...base, config: { ...base.config, defaultMode: 'auto' } })
  assert.equal(byId(auto, 'permissions.mode').severity, 'warning')
  const bypass = evaluateChecks({ ...base, config: { ...base.config, defaultMode: 'bypassPermissions' } })
  assert.equal(byId(bypass, 'permissions.mode').severity, 'error')
})

test('avertit pour les regles d execution generiques', () => {
  const base = baseFacts()
  const checks = evaluateChecks({
    ...base,
    config: { ...base.config, allow: ['Bash(git status)', 'Bash(node *)', 'Bash(python *)'] },
  })
  assert.equal(byId(checks, 'permissions.broadAllow').severity, 'warning')
})

test('la configuration de base garde les lectures explicites et une exception bash documentee', () => {
  const settings = JSON.parse(readFileSync(join(ROOT, 'core', 'settings', 'base.json'), 'utf8'))
  const allow = settings.permissions.allow
  const ask = settings.permissions.ask
  const deny = settings.permissions.deny
  for (const rule of ['Bash(git *)', 'Bash(gh *)', 'Bash(grep *)', 'Bash(node *)']) {
    assert.equal(allow.includes(rule), false, `${rule} ne doit pas etre autorise`)
    assert.equal(ask.includes(rule), false, `${rule} ne doit pas etre une demande generique`)
  }
  for (const rule of ['Bash(git status *)', 'Bash(git diff *)', 'Bash(git log *)', 'Bash(gh pr view *)', 'Bash(node tools/verify.mjs)', 'Bash(bash *)']) {
    assert.equal(allow.includes(rule), true, `${rule} doit etre autorise`)
  }
  assert.equal(ask.includes('Bash(bash *)'), false, 'Bash(bash *) doit etre une exception allow documentee')
  for (const rule of ['Bash(git push *)', 'Bash(gh pr merge *)', 'Bash(gh api *)', 'Bash(npm run *)', 'Bash(npm test *)', 'Bash(pnpm *)', 'Bash(python *)', 'Bash(py *)']) {
    assert.equal(allow.includes(rule), false, `${rule} doit rester hors allow`)
    assert.equal(ask.includes(rule), true, `${rule} doit etre demande`)
  }
  for (const rule of [
    'Bash(node -e *)',
    'Bash(node --eval=*)',
    'Bash(git reset --hard *)',
    'Bash(gh repo delete *)',
    'Bash(gh auth status --show-token *)',
    'Bash(git push --force *)',
    'Bash(git -C * push --force*)',
    'Bash(gh -R * repo delete*)',
  ]) {
    assert.equal(deny.includes(rule), true, `${rule} doit etre refuse`)
  }
  const checks = evaluateChecks({
    ...baseFacts(),
    config: { ...baseFacts().config, allow },
  })
  assert.equal(byId(checks, 'permissions.broadAllow').severity, 'warning')
  assert.match(byId(checks, 'permissions.broadAllow').message, /Bash\(bash \*\)/)
})

test('avertit pour un serveur MCP non verifie active', () => {
  const base = baseFacts()
  const checks = evaluateChecks({
    ...base,
    repo: { ...base.repo, mcpServers: [{ id: 'plugin:claude-mem:mcp-search', trust: 'unverified', enabled: true }] },
  })
  assert.equal(byId(checks, 'mcp.trust').severity, 'warning')
})

test('avertit pour des chemins utilisateur codes en dur', () => {
  const base = baseFacts()
  const checks = evaluateChecks({
    ...base,
    repo: { ...base.repo, hardcodedPaths: [{ file: 'core/CLAUDE.md', line: 25, value: 'C:/Users/alice' }] },
  })
  assert.equal(byId(checks, 'paths.hardcoded').severity, 'warning')
})

test('refuse un fournisseur different de DeepSeek', () => {
  const base = baseFacts()
  const checks = evaluateChecks({
    ...base,
    config: { ...base.config, env: { ...base.config.env, baseUrl: 'https://api.anthropic.com' } },
  })
  assert.equal(byId(checks, 'provider.deepseek').severity, 'error')
})

test('refuse un hook enregistre dont le fichier est absent', () => {
  const base = baseFacts()
  const checks = evaluateChecks({
    ...base,
    config: {
      ...base.config,
      hooks: [{ event: 'PreToolUse', command: 'node "C:/Users/x/.claude/hooks/secret-scan.mjs"', exists: false }],
    },
  })
  assert.equal(byId(checks, 'hooks.registration').severity, 'error')
})

test('avertit quand le deploiement et le depot divergent', () => {
  const checks = evaluateChecks(baseFacts({
    deployManifest: { exists: true, version: '0.23.1', os: 'linux', profile: 'developer' },
  }))
  assert.equal(byId(checks, 'deploy.drift').severity, 'warning')
})
