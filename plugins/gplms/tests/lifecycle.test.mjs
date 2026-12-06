import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const LIFECYCLE = resolve(HERE, '..', 'scripts', 'lifecycle.mjs')

function fakeClaude() {
  const directory = mkdtempSync(join(tmpdir(), 'gplms-claude-'))
  const log = join(directory, 'calls.log')
  const script = join(directory, 'claude')
  writeFileSync(
    script,
    [
      '#!/bin/sh',
      `printf '%s\\n' "$*" >> "${log}"`,
      'if [ "$1" = "plugin" ] && [ "$2" = "marketplace" ] && [ "$3" = "list" ]; then',
      '  if [ "${FAKE_MARKETPLACE:-0}" = "1" ]; then',
      '    printf \'[{"name":"claude-config","source":"git","url":"https://github.com/Memnoch9178/claude-config.git"}]\\n\'',
      '  else',
      '    printf \'[]\\n\'',
      '  fi',
      '  exit 0',
      'fi',
      'if [ "$1" = "plugin" ] && [ "$2" = "list" ]; then',
      '  if [ "${FAKE_INSTALLED:-0}" = "1" ]; then',
      '    printf \'[{"id":"gplms@claude-config","version":"0.1.0"},{"id":"headless-browser@claude-config","version":"0.1.0"}]\\n\'',
      '  else',
      '    printf \'[]\\n\'',
      '  fi',
      '  exit 0',
      'fi',
      'exit 0',
    ].join('\n'),
  )
  chmodSync(script, 0o755)
  return { script, log }
}

function run(args, env) {
  return spawnSync(process.execPath, [LIFECYCLE, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })
}

test('le helper utilise marketplace add puis install, update et uninstall', { skip: process.platform === 'win32' }, () => {
  const fake = fakeClaude()
  const base = { CLAUDE_BIN: fake.script, FAKE_INSTALLED: '0' }
  const install = run(['install', '--source', '/tmp/claude-config', '--json'], base)
  assert.equal(install.status, 0, install.stderr)
  assert.equal(JSON.parse(install.stdout).action, 'installed')
  let log = readFileSync(fake.log, 'utf8')
  assert.match(log, /plugin marketplace add \/tmp\/claude-config/)
  assert.match(log, /plugin install gplms@claude-config --scope user --json/)

  const update = run(['install', '--source', '/tmp/claude-config', '--json'], {
    ...base,
    FAKE_INSTALLED: '1',
  })
  assert.equal(update.status, 0, update.stderr)
  assert.equal(JSON.parse(update.stdout).action, 'updated')
  log = readFileSync(fake.log, 'utf8')
  assert.match(log, /plugin update gplms@claude-config --json/)

  const uninstall = run(['uninstall', '--json'], { ...base, FAKE_INSTALLED: '1' })
  assert.equal(uninstall.status, 0, uninstall.stderr)
  log = readFileSync(fake.log, 'utf8')
  assert.match(log, /plugin uninstall gplms@claude-config --scope user --json/)
})

test('--plugin installe un autre plugin de la marketplace', { skip: process.platform === 'win32' }, () => {
  const fake = fakeClaude()
  const result = run(
    ['install', '--source', '/tmp/claude-config', '--plugin', 'headless-browser', '--json'],
    { CLAUDE_BIN: fake.script, FAKE_INSTALLED: '0' },
  )
  assert.equal(result.status, 0, result.stderr)
  const report = JSON.parse(result.stdout)
  assert.equal(report.plugin, 'headless-browser@claude-config')
  assert.equal(report.action, 'installed')
  const log = readFileSync(fake.log, 'utf8')
  assert.match(log, /plugin install headless-browser@claude-config --scope user --json/)
})

test('un nom de plugin invalide est refuse', { skip: process.platform === 'win32' }, () => {
  const fake = fakeClaude()
  const result = run(['install', '--source', '/tmp/claude-config', '--plugin', '../evil', '--json'], {
    CLAUDE_BIN: fake.script,
  })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /nom de plugin invalide/)
})

test('reutilise la marketplace existante sans changer sa source', { skip: process.platform === 'win32' }, () => {
  const fake = fakeClaude()
  const result = run(['install', '--source', '/tmp/claude-config', '--json'], {
    CLAUDE_BIN: fake.script,
    FAKE_INSTALLED: '0',
    FAKE_MARKETPLACE: '1',
  })
  assert.equal(result.status, 0, result.stderr)
  const report = JSON.parse(result.stdout)
  assert.equal(report.action, 'installed')
  assert.equal(report.source, 'https://github.com/Memnoch9178/claude-config.git')
  const log = readFileSync(fake.log, 'utf8')
  assert.match(log, /plugin marketplace update claude-config --json/)
  assert.doesNotMatch(log, /plugin marketplace add/)
  assert.match(log, /plugin install gplms@claude-config --scope user --json/)
})

test('--dry-run affiche les commandes sans ajouter la marketplace', { skip: process.platform === 'win32' }, () => {
  const fake = fakeClaude()
  const result = run(['install', '--source', '/tmp/claude-config', '--dry-run', '--json'], {
    CLAUDE_BIN: fake.script,
    FAKE_INSTALLED: '0',
  })
  assert.equal(result.status, 0, result.stderr)
  const report = JSON.parse(result.stdout)
  assert.match(report.commands.join('\n'), /marketplace add/)
  assert.match(report.commands.join('\n'), /plugin install/)
  assert.doesNotMatch(readFileSync(fake.log, 'utf8'), /marketplace add/)
})
