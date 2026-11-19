import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const TOOL = join(ROOT, 'tools', 'mem-backup.mjs')

function run(args) {
  return spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8' })
}

function makeSource() {
  const source = mkdtempSync(join(tmpdir(), 'mem-src-'))
  writeFileSync(join(source, 'claude-mem.db'), 'base-factice')
  writeFileSync(join(source, 'claude-mem.db-wal'), 'wal-factice')
  writeFileSync(join(source, 'claude-mem.db-shm'), 'shm-factice')
  return source
}

function backupInto(source, out) {
  const result = run(['backup', '--source', source, '--out', out])
  assert.equal(result.status, 0, result.stderr)
  return join(out, readdirSync(out)[0])
}

test('sauvegarde les trois fichiers avec un manifeste verifie', () => {
  const source = makeSource()
  const out = mkdtempSync(join(tmpdir(), 'mem-out-'))
  const backupDir = backupInto(source, out)

  const manifest = JSON.parse(readFileSync(join(backupDir, 'manifest.json'), 'utf8'))
  assert.equal(manifest.method, 'file-copy')
  assert.deepEqual(manifest.files.map((file) => file.name).sort(), [
    'claude-mem.db',
    'claude-mem.db-shm',
    'claude-mem.db-wal',
  ])
  for (const file of manifest.files) assert.match(file.sha256, /^[a-f0-9]{64}$/)
})

test('check est conforme puis detecte une alteration', () => {
  const source = makeSource()
  const out = mkdtempSync(join(tmpdir(), 'mem-out-'))
  const backupDir = backupInto(source, out)

  assert.equal(run(['check', backupDir]).status, 0)

  writeFileSync(join(backupDir, 'claude-mem.db'), 'altere')
  const corrupted = run(['check', backupDir])
  assert.equal(corrupted.status, 1)
  assert.match(corrupted.stdout, /ALTERE/)
})

test('restore exige une cible explicite', () => {
  const source = makeSource()
  const out = mkdtempSync(join(tmpdir(), 'mem-out-'))
  const backupDir = backupInto(source, out)

  const refused = run(['restore', backupDir])
  assert.equal(refused.status, 2)
  assert.match(refused.stderr, /--to/)
})

test('restore refuse une sauvegarde alteree et copie une sauvegarde saine', () => {
  const source = makeSource()
  const out = mkdtempSync(join(tmpdir(), 'mem-out-'))
  const backupDir = backupInto(source, out)
  const target = mkdtempSync(join(tmpdir(), 'mem-restore-'))

  assert.equal(run(['restore', backupDir, '--to', target]).status, 0)
  assert.equal(readFileSync(join(target, 'claude-mem.db'), 'utf8'), 'base-factice')

  writeFileSync(join(backupDir, 'claude-mem.db-wal'), 'altere')
  const corrupted = mkdtempSync(join(tmpdir(), 'mem-restore-'))
  assert.equal(run(['restore', backupDir, '--to', corrupted]).status, 1)
})

test('refuse une source sans base', () => {
  const empty = mkdtempSync(join(tmpdir(), 'mem-empty-'))
  const result = run(['backup', '--source', empty, '--out', mkdtempSync(join(tmpdir(), 'mem-out-'))])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /base absente/)
})
