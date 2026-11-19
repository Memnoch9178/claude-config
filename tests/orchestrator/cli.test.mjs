import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Queue } from '../../tools/orchestrator/queue.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const CLI = join(ROOT, 'tools', 'orchestrator', 'cli.mjs')

function tempDir() {
  return mkdtempSync(join(tmpdir(), 'cli-'))
}

function runCli(args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', timeout: 20000 })
}

function tasksFile(directory, tasks) {
  const path = join(directory, 'tasks.json')
  writeFileSync(path, JSON.stringify(tasks))
  return path
}

test('enqueue ajoute les taches et status les compte', async () => {
  const directory = tempDir()
  const queuePath = join(directory, 'queue.json')
  const file = tasksFile(directory, [{ id: 'a', priority: 2 }, { id: 'b' }])

  const added = runCli(['enqueue', '--queue', queuePath, '--tasks', file])
  assert.equal(added.status, 0, added.stderr)

  const status = runCli(['status', '--queue', queuePath, '--json'])
  assert.equal(status.status, 0, status.stderr)
  const data = JSON.parse(status.stdout)
  assert.equal(data.stats.total, 2)
  assert.equal(data.stats.byState.queued, 2)
})

test('status sans file affiche zero', () => {
  const directory = tempDir()
  const result = runCli(['status', '--queue', join(directory, 'absent.json')])
  assert.equal(result.status, 0)
  assert.match(result.stdout, /total=0/)
})

test('run en simulation traite une tache', async () => {
  const directory = tempDir()
  const queuePath = join(directory, 'queue.json')
  const file = tasksFile(directory, [{ id: 'a', payload: { prompt: 'bonjour' } }])
  assert.equal(runCli(['enqueue', '--queue', queuePath, '--tasks', file]).status, 0)

  const run = runCli(['run', '--queue', queuePath, '--owner', 'cli-test', '--once'])
  assert.equal(run.status, 0, run.stderr)

  const queue = await Queue.open(queuePath)
  assert.equal(queue.get('a').state, 'succeeded')
  assert.equal(queue.get('a').result.dryRun, true)
})

test('un verrou tenu empeche un second enqueue', () => {
  const directory = tempDir()
  const queuePath = join(directory, 'queue.json')
  const file = tasksFile(directory, [{ id: 'a' }])

  const lock = join(`${queuePath}.lock`)
  writeFileSync(lock, JSON.stringify({ pid: 999, t: Date.now() }))

  const result = runCli(['enqueue', '--queue', queuePath, '--tasks', file])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /verrou tenu/)
})

test('refuse un fichier de taches invalide', () => {
  const directory = tempDir()
  const bad = join(directory, 'bad.json')
  writeFileSync(bad, '{"pas":"un tableau"}')
  const result = runCli(['enqueue', '--queue', join(directory, 'queue.json'), '--tasks', bad])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /tableau/)
})
