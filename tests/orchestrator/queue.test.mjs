import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Queue, QueueError } from '../../tools/orchestrator/queue.mjs'

function tempPath() {
  return join(mkdtempSync(join(tmpdir(), 'queue-')), 'queue.json')
}

function clock(start = 1000) {
  let value = start
  return {
    now: () => value,
    advance: (ms) => {
      value += ms
    },
  }
}

test('claim respecte la priorite puis l ordre d arrivee', () => {
  const time = clock()
  const queue = new Queue(tempPath(), { now: time.now, leaseMs: 100 })
  queue.enqueue([
    { id: 'basse', priority: 0 },
    { id: 'haute', priority: 5 },
    { id: 'egale', priority: 5 },
  ])
  assert.equal(queue.claim('w1').id, 'haute')
  assert.equal(queue.claim('w1').id, 'egale')
  assert.equal(queue.claim('w1').id, 'basse')
  assert.equal(queue.claim('w1'), null)
})

test('une dependance n est satisfaite que par un succes', () => {
  const queue = new Queue(tempPath(), { leaseMs: 100 })
  queue.enqueue([{ id: 'prep' }, { id: 'suite', dependsOn: ['prep'] }])

  const first = queue.claim('w1')
  assert.equal(first.id, 'prep')
  assert.equal(queue.claim('w2'), null, 'la dependance bloque tant que prep n a pas reussi')

  queue.complete('prep', first.fencing)
  const second = queue.claim('w2')
  assert.equal(second.id, 'suite')
})

test('le fencing refuse un jeton perime apres expiration du bail', () => {
  const time = clock()
  const queue = new Queue(tempPath(), { now: time.now, leaseMs: 100 })
  queue.enqueue([{ id: 't' }])

  const first = queue.claim('w1')
  assert.equal(first.fencing, 1)

  time.advance(200)
  assert.deepEqual(queue.reap(), ['t'])

  const second = queue.claim('w2')
  assert.equal(second.fencing, 2, 'le compteur continue, il ne redemarre pas')
  assert.throws(() => queue.complete('t', first.fencing), (error) => error instanceof QueueError && error.code === 'FENCING')
  assert.equal(queue.complete('t', second.fencing).state, 'succeeded')
})

test('une expiration compte comme une tentative et borne les reprises', () => {
  const time = clock()
  const queue = new Queue(tempPath(), { now: time.now, leaseMs: 100 })
  queue.enqueue([{ id: 't', maxAttempts: 2 }])

  queue.claim('w1')
  time.advance(200)
  queue.reap()
  assert.equal(queue.get('t').attempts, 1)
  assert.equal(queue.get('t').state, 'queued')

  queue.claim('w2')
  time.advance(200)
  queue.reap()
  assert.equal(queue.get('t').attempts, 2)
  assert.equal(queue.get('t').state, 'failed')
  assert.equal(queue.claim('w3'), null)
})

test('fail requeue puis echoue au-dela du maximum', () => {
  const queue = new Queue(tempPath(), { leaseMs: 1000 })
  queue.enqueue([{ id: 't', maxAttempts: 2 }])

  let task = queue.claim('w1')
  task = queue.fail('t', task.fencing, 'erreur 1')
  assert.equal(task.state, 'queued')
  assert.equal(task.attempts, 1)

  task = queue.claim('w2')
  task = queue.fail('t', task.fencing, 'erreur 2')
  assert.equal(task.state, 'failed')
  assert.equal(task.attempts, 2)
})

test('refuse un identifiant en double', () => {
  const queue = new Queue(tempPath(), {})
  queue.enqueue([{ id: 't' }])
  assert.throws(() => queue.enqueue([{ id: 't' }]), (error) => error.code === 'DUPLICATE')
})

test('persiste et recharge l etat', async () => {
  const path = tempPath()
  const time = clock()
  const queue = new Queue(path, { now: time.now, leaseMs: 100 })
  queue.enqueue([{ id: 't', priority: 1 }])
  await queue.save()

  const reloaded = await Queue.open(path, { now: time.now, leaseMs: 100 })
  const claimed = reloaded.claim('w1')
  assert.equal(claimed.id, 't')
  assert.equal(claimed.fencing, 1)
})

test('refuse un fichier corrompu', async () => {
  const path = tempPath()
  writeFileSync(path, '{ pas du json')
  await assert.rejects(() => Queue.open(path), (error) => error.code === 'CORRUPT')
})

test('le renouvellement du bail empeche le reaping', () => {
  const time = clock()
  const queue = new Queue(tempPath(), { now: time.now, leaseMs: 100 })
  queue.enqueue([{ id: 't' }])
  const task = queue.claim('w1')
  time.advance(80)
  queue.renew('t', task.fencing, 'w1')
  time.advance(80)
  assert.deepEqual(queue.reap(), [])
  assert.equal(queue.get('t').state, 'leased')
})

test('un autre proprietaire ne peut pas renouveler le bail', () => {
  const queue = new Queue(tempPath(), { leaseMs: 100 })
  queue.enqueue([{ id: 't' }])
  const task = queue.claim('w1')
  assert.throws(
    () => queue.renew('t', task.fencing, 'w2'),
    (error) => error instanceof QueueError && error.code === 'OWNER',
  )
})

test('un bail expire ne peut pas etre renouvele', () => {
  const time = clock()
  const queue = new Queue(tempPath(), { now: time.now, leaseMs: 100 })
  queue.enqueue([{ id: 't' }])
  const task = queue.claim('w1')
  time.advance(101)
  assert.throws(
    () => queue.renew('t', task.fencing, 'w1'),
    (error) => error instanceof QueueError && error.code === 'LEASE',
  )
})
