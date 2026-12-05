import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { acquire } from '../../tools/orchestrator/lock.mjs'
import { QueueError } from '../../tools/orchestrator/queue.mjs'

function lockPath() {
  return join(mkdtempSync(join(tmpdir(), 'lock-')), 'queue.lock')
}

test('un second acquereur est refuse', async () => {
  const path = lockPath()
  const first = await acquire(path)
  await assert.rejects(() => acquire(path), (error) => error instanceof QueueError && error.code === 'LOCKED')
  await first.release()
})

test('la liberation permet une nouvelle acquisition', async () => {
  const path = lockPath()
  const first = await acquire(path)
  await first.release()
  const second = await acquire(path)
  await second.release()
})

test('un verrou perime est vole, un verrou frais ne l est pas', async () => {
  const path = lockPath()
  const old = new Date(Date.now() - 120000)
  writeFileSync(path, JSON.stringify({ pid: 999, t: old.getTime() }))
  utimesSync(path, old, old)

  const stolen = await acquire(path, { ttlMs: 1000 })
  await stolen.release()

  writeFileSync(path, JSON.stringify({ pid: 999, t: Date.now() }))
  await assert.rejects(() => acquire(path, { ttlMs: 1000 }), (error) => error.code === 'LOCKED')
})

test('la liberation retire le verrou du proprietaire', async () => {
  const path = lockPath()
  const lock = await acquire(path)
  assert.equal(await lock.release(), true)
  assert.equal(existsSync(path), false)
})

test('la liberation ne supprime pas le verrou d un autre proprietaire', async () => {
  const path = lockPath()
  const lock = await acquire(path)
  writeFileSync(path, JSON.stringify({ pid: 999, token: 'autre', t: Date.now() }))
  assert.equal(await lock.release(), false)
  assert.equal(existsSync(path), true)
})
