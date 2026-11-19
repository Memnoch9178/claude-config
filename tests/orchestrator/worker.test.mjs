import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Queue } from '../../tools/orchestrator/queue.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const WORKER = join(ROOT, 'tools', 'orchestrator', 'worker.mjs')
const FAKE = join(HERE, 'fixtures', 'fake-worker.mjs')

function queuePath() {
  return join(mkdtempSync(join(tmpdir(), 'worker-')), 'queue.json')
}

function runWorker(args) {
  return spawnSync(process.execPath, [WORKER, ...args], { encoding: 'utf8', timeout: 20000 })
}

async function seededQueue(tasks) {
  const path = queuePath()
  const queue = new Queue(path, { leaseMs: 60000 })
  queue.enqueue(tasks)
  await queue.save()
  return path
}

test('la simulation ne lance rien et marque la tache succeed', async () => {
  const path = await seededQueue([{ id: 't1', payload: { prompt: 'bonjour' } }])
  const result = runWorker(['--queue', path, '--owner', 'w1', '--once'])
  assert.equal(result.status, 0, result.stderr)

  const queue = await Queue.open(path)
  const task = queue.get('t1')
  assert.equal(task.state, 'succeeded')
  assert.equal(task.result.dryRun, true)
})

test('le worker factice reussit et le resultat est borne', async () => {
  const path = await seededQueue([{ id: 't1', payload: { prompt: 'bonjour' } }])
  const result = runWorker([
    '--queue', path, '--owner', 'w1', '--once', '--live',
    '--command', process.execPath, '--arg', FAKE,
  ])
  assert.equal(result.status, 0, result.stderr)

  const queue = await Queue.open(path)
  const task = queue.get('t1')
  assert.equal(task.state, 'succeeded')
  assert.equal(task.result.exitCode, 0)
  assert.match(task.result.stdout, /ok:bonjour/)
})

test('un echec du worker remet la tache en file ou l echoue', async () => {
  const path = await seededQueue([
    { id: 't1', payload: { prompt: 'fail' }, maxAttempts: 1 },
  ])
  const result = runWorker([
    '--queue', path, '--owner', 'w1', '--once', '--live',
    '--command', process.execPath, '--arg', FAKE,
  ])
  assert.equal(result.status, 0, result.stderr)

  const queue = await Queue.open(path)
  const task = queue.get('t1')
  assert.equal(task.state, 'failed')
  assert.match(task.error, /sortie 1/)
})

test('une tache sans prompt echoue proprement', async () => {
  const path = await seededQueue([{ id: 't1', payload: {}, maxAttempts: 1 }])
  const result = runWorker([
    '--queue', path, '--owner', 'w1', '--once', '--live',
    '--command', process.execPath, '--arg', FAKE,
  ])
  assert.equal(result.status, 0, result.stderr)

  const queue = await Queue.open(path)
  const task = queue.get('t1')
  assert.equal(task.state, 'failed')
  assert.match(task.error, /payload\.prompt absent/)
})

test('le timeout tue le worker et echoue la tache', async () => {
  const path = await seededQueue([
    { id: 't1', payload: { prompt: 'sleep' }, maxAttempts: 1 },
  ])
  const result = runWorker([
    '--queue', path, '--owner', 'w1', '--once', '--live', '--timeout', '300',
    '--command', process.execPath, '--arg', FAKE,
  ])
  assert.equal(result.status, 0, result.stderr)

  const queue = await Queue.open(path)
  const task = queue.get('t1')
  assert.equal(task.state, 'failed')
  assert.match(task.error, /timeout/)
})
