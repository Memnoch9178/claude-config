import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  commandExists,
  resolvePlatform,
  runtimeOs,
  toBashPath,
} from '../../tools/lib/platform.mjs'
import {
  TemplateError,
  assertNoPlaceholders,
  renderText,
  renderValue,
} from '../../tools/lib/template.mjs'

const NO_DETECT = { detect: false }

test('Linux : chemins, separateurs et forme bash', () => {
  const platform = resolvePlatform({
    os: 'linux',
    root: '/repo',
    env: { HOME: '/home/test', CLAUDE_PROJECTS_ROOT: '/home/test/projets', PATH: '' },
    runtime: 'linux',
    ...NO_DETECT,
  })
  assert.equal(platform.home, '/home/test')
  assert.equal(platform.claudeDir, '/home/test/.claude')
  assert.equal(platform.projectsRoot, '/home/test/projets')
  assert.equal(platform.workspace, '/home/test/.claude/task-observer')
  assert.equal(platform.pathSeparator, '/')
  assert.equal(platform.pathListSeparator, ':')
  assert.equal(platform.values.WORKSPACE_BASH, '/home/test/.claude/task-observer')
  assert.equal(platform.values.BASH_ENV_PREFIX, '')
  assert.equal(platform.values.PROJECTS_ROOT_BASH, '/home/test/projets')
})

test('Windows : forme bash /c/... et prefixe MSYS', () => {
  const platform = resolvePlatform({
    os: 'windows',
    root: 'C:/repo',
    env: {
      USERPROFILE: 'C:/Users/test',
      CLAUDE_PROJECTS_ROOT: 'C:/memnoch',
    },
    runtime: 'linux',
    overrides: {
      home: 'C:/Users/test',
      claudeDir: 'C:/Users/test/.claude',
      bash: 'C:/Program Files/Git/bin/bash.exe',
      node: 'C:/Program Files/nodejs/node.exe',
    },
    ...NO_DETECT,
  })
  assert.equal(platform.pathSeparator, '\\')
  assert.equal(platform.pathListSeparator, ';')
  assert.equal(platform.values.WORKSPACE_BASH, '/c/Users/test/.claude/task-observer')
  assert.equal(platform.values.PROJECTS_ROOT_BASH, '/c/memnoch')
  assert.equal(platform.values.BASH_ENV_PREFIX, 'MSYS_NO_PATHCONV=1 ')
  assert.equal(platform.values.BASH_EXE, 'C:/Program Files/Git/bin/bash.exe')
})

test('toBashPath convertit les lecteurs et laisse POSIX intact', () => {
  assert.equal(toBashPath('C:/Users/test', 'windows'), '/c/Users/test')
  assert.equal(toBashPath('/c/Users/test', 'windows'), '/c/Users/test')
  assert.equal(toBashPath('/home/test', 'linux'), '/home/test')
})

test('runtimeOs refuse une plateforme non supportee', () => {
  assert.equal(runtimeOs('win32'), 'windows')
  assert.equal(runtimeOs('linux'), 'linux')
  assert.throws(() => runtimeOs('darwin'), /non supportee/)
})

test('commandExists ne lance rien et lit PATH', () => {
  assert.equal(commandExists('node'), true)
  assert.equal(commandExists('commande-inexistante-xyz'), false)
})

test('renderText est strict sur un jeton inconnu', () => {
  assert.equal(renderText('a {{HOME}} b', { HOME: '/home/test' }), 'a /home/test b')
  assert.throws(() => renderText('{{MISSING}}', {}), TemplateError)
})

test('renderValue substitue dans les structures JSON', () => {
  const value = { env: { A: '{{HOME}}' }, list: ['{{PROJECTS_ROOT}}'] }
  assert.deepEqual(renderValue(value, { HOME: '/h', PROJECTS_ROOT: '/p' }), {
    env: { A: '/h' },
    list: ['/p'],
  })
})

test('assertNoPlaceholders refuse un jeton restant', () => {
  assert.throws(() => assertNoPlaceholders({ a: '{{X}}' }), /non resolu/)
  assert.doesNotThrow(() => assertNoPlaceholders({ a: '/x' }))
})
