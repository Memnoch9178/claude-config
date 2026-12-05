import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const CLI = join(ROOT, 'tools', 'undeploy.mjs')

function target() {
  const dir = mkdtempSync(join(tmpdir(), 'undeploy-target-'))
  mkdirSync(join(dir, 'hooks'), { recursive: true })
  writeFileSync(join(dir, 'settings.json'), '{}\n')
  writeFileSync(join(dir, 'hooks', 'a.mjs'), 'export {}\n')
  writeFileSync(join(dir, 'keep.txt'), 'keep\n')
  writeFileSync(
    join(dir, 'settings.deploy-manifest.json'),
    `${JSON.stringify({
      version: '0.28.0',
      files: [
        { path: 'settings.json', kind: 'settings' },
        { path: 'hooks/a.mjs', kind: 'hook' },
      ],
    }, null, 2)}\n`,
  )
  return dir
}

test('--check liste sans supprimer puis --apply retire uniquement le manifeste', () => {
  const dir = target()
  const check = spawnSync(process.execPath, [CLI, '--target', dir, '--check', '--json'], {
    encoding: 'utf8',
  })
  assert.equal(check.status, 0, check.stderr)
  const report = JSON.parse(check.stdout)
  assert.equal(report.files.length, 2)
  assert.ok(existsSync(join(dir, 'settings.json')))

  const apply = spawnSync(process.execPath, [CLI, '--target', dir, '--apply', '--json'], {
    encoding: 'utf8',
  })
  assert.equal(apply.status, 0, apply.stderr)
  assert.equal(existsSync(join(dir, 'settings.json')), false)
  assert.equal(existsSync(join(dir, 'hooks', 'a.mjs')), false)
  assert.equal(existsSync(join(dir, 'keep.txt')), true)
  assert.equal(existsSync(join(dir, 'settings.deploy-manifest.json')), false)
})

test('un lien symbolique ne permet pas de sortir de la cible', { skip: process.platform === 'win32' }, () => {
  const dir = target()
  const outside = mkdtempSync(join(tmpdir(), 'undeploy-outside-'))
  writeFileSync(join(outside, 'victim.txt'), 'safe\n')
  symlinkSync(outside, join(dir, 'escape'), 'dir')
  writeFileSync(
    join(dir, 'settings.deploy-manifest.json'),
    `${JSON.stringify({ files: [{ path: 'escape/victim.txt' }] })}\n`,
  )
  const result = spawnSync(process.execPath, [CLI, '--target', dir, '--apply'], {
    encoding: 'utf8',
  })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /hors cible|lien/)
  assert.equal(readFileSync(join(outside, 'victim.txt'), 'utf8'), 'safe\n')
})

test('un manifeste avec traversee est refuse avant toute suppression', () => {
  const dir = target()
  writeFileSync(
    join(dir, 'settings.deploy-manifest.json'),
    `${JSON.stringify({ files: [{ path: '../outside.txt' }] })}\n`,
  )
  const result = spawnSync(process.execPath, [CLI, '--target', dir, '--apply'], {
    encoding: 'utf8',
  })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /non confine|hors cible/)
  assert.equal(readFileSync(join(dir, 'settings.json'), 'utf8'), '{}\n')
})
