import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { exitCode, pythonHasDeps, resolvePython } from '../../tools/verify.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const VERIFY = join(ROOT, 'tools', 'verify.mjs')

test('--list decrit trois etapes et au moins treize fichiers de test', () => {
  const result = spawnSync(process.execPath, [VERIFY, '--list'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)

  const lines = result.stdout.trim().split(/\r?\n/)
  assert.equal(lines.length, 3)
  assert.match(lines[0], /^schemas:/)
  assert.match(lines[1], /^tests:/)
  assert.match(lines[2], /^secrets:/)

  const testFiles = (lines[1].match(/tests[\\/][^\s]+\.test\.mjs/g) ?? []).length
  assert.ok(testFiles >= 13, `fichiers de test trouves: ${testFiles}`)
})

test('CLAUDE_CONFIG_PYTHON est prioritaire sur le venv et python3', () => {
  assert.equal(
    resolvePython({ platform: 'linux', env: { CLAUDE_CONFIG_PYTHON: '/opt/custom/python' }, exists: () => true }),
    '/opt/custom/python',
  )
})

test('une variable CLAUDE_CONFIG_PYTHON vide est ignoree', () => {
  assert.equal(resolvePython({ platform: 'linux', env: { CLAUDE_CONFIG_PYTHON: '' }, exists: () => false }), 'python3')
})

test('le venv POSIX .venv/bin/python est retenu quand il existe', () => {
  const expected = join(ROOT, '.venv', 'bin', 'python')
  assert.equal(resolvePython({ platform: 'linux', env: {}, exists: (p) => p === expected }), expected)
})

test('le venv Windows pointe vers .venv/Scripts/python.exe', () => {
  const expected = join(ROOT, '.venv', 'Scripts', 'python.exe')
  assert.equal(resolvePython({ platform: 'win32', env: {}, exists: (p) => p === expected }), expected)
})

test('sans venv ni variable, python3 sur POSIX et python sous Windows', () => {
  assert.equal(resolvePython({ platform: 'linux', env: {}, exists: () => false }), 'python3')
  assert.equal(resolvePython({ platform: 'win32', env: {}, exists: () => false }), 'python')
})

test('la sonde refuse un interpreteur absent ou en echec et accepte un succes', () => {
  assert.equal(pythonHasDeps('x', { spawn: () => ({ status: 1 }) }), false)
  assert.equal(pythonHasDeps('x', { spawn: () => ({ error: new Error('ENOENT') }) }), false)
  assert.equal(pythonHasDeps('x', { spawn: () => ({ status: 0 }) }), true)
})

test('--list affiche l interpreteur impose sans l executer', () => {
  const result = spawnSync(process.execPath, [VERIFY, '--list'], {
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_CONFIG_PYTHON: '/nonexistent/python' },
  })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout.split(/\r?\n/)[0], /^schemas: \/nonexistent\/python /)
})

test('le code de sortie distingue echec de validation et etape non executee', () => {
  assert.equal(exitCode([{ status: 0 }, { status: 0 }]), 0)
  assert.equal(exitCode([{ status: 1 }, { status: 0 }]), 1)
  assert.equal(exitCode([{ status: 2 }, { status: 1 }]), 2)
})

test('le script invoque par un lien symbolique s execute', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'verify-link-'))
  const link = join(dir, 'verify-link.mjs')
  try {
    symlinkSync(VERIFY, link)
    const result = spawnSync(process.execPath, [link, '--list'], { encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /^schemas:/m)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
