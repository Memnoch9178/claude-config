/**
 * File d'orchestration L2 — fichier JSON, mono-ecrivain.
 *
 * Invariants :
 *  - une tache ne passe a `succeeded` que si le jeton de fencing presente
 *    correspond au dernier jeton emis ;
 *  - le compteur de fencing ne redemarre jamais : un bail expire, il n'est
 *    jamais supprime ;
 *  - une expiration de bail compte comme une tentative ;
 *  - une dependance n'est satisfaite que par un etat `succeeded`.
 *
 * Mono-ecrivain : deux processus qui ecrivent le meme fichier peuvent perdre
 * une mise a jour. Le verrou inter-processus est l'objet de P8-03.
 */
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export class QueueError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'QueueError'
    this.code = code
  }
}

const ACTIVE = new Set(['leased', 'running'])

export class Queue {
  constructor(path, options = {}) {
    this.path = path
    this.now = options.now ?? (() => Date.now())
    this.leaseMs = options.leaseMs ?? 60000
    this.seq = 0
    this.tasks = new Map()
  }

  static async open(path, options = {}) {
    const queue = new Queue(path, options)
    await queue.load()
    return queue
  }

  async load() {
    if (!existsSync(this.path)) return
    let data
    try {
      data = JSON.parse(await readFile(this.path, 'utf8'))
    } catch (error) {
      throw new QueueError('CORRUPT', `file illisible: ${error.message}`)
    }
    if (data.version !== 1) throw new QueueError('VERSION', `version inconnue: ${data.version}`)
    this.seq = data.nextSeq ?? 0
    this.tasks = new Map(Object.entries(data.tasks ?? {}))
  }

  async save() {
    await mkdir(dirname(this.path), { recursive: true })
    const data = { version: 1, nextSeq: this.seq, tasks: Object.fromEntries(this.tasks) }
    const temporary = `${this.path}.tmp-${process.pid}`
    await writeFile(temporary, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
    try {
      await rename(temporary, this.path)
    } catch {
      try {
        await unlink(this.path)
      } catch {
        /* la cible n'existait pas */
      }
      await rename(temporary, this.path)
    }
  }

  enqueue(inputs) {
    if (!Array.isArray(inputs)) throw new QueueError('INVALID', 'enqueue attend un tableau')
    const added = []
    const now = this.now()
    for (const input of inputs) {
      if (!input || typeof input.id !== 'string' || input.id === '') {
        throw new QueueError('INVALID', 'chaque tache exige un id non vide')
      }
      if (this.tasks.has(input.id)) throw new QueueError('DUPLICATE', `tache deja presente: ${input.id}`)
      const task = {
        id: input.id,
        executionId: randomUUID(),
        payload: input.payload ?? null,
        priority: Number.isInteger(input.priority) ? input.priority : 0,
        dependsOn: Array.isArray(input.dependsOn) ? [...input.dependsOn] : [],
        state: 'queued',
        attempts: 0,
        maxAttempts: Number.isInteger(input.maxAttempts) ? input.maxAttempts : 3,
        owner: null,
        fencing: 0,
        leaseUntil: null,
        result: null,
        error: null,
        createdAt: now,
        updatedAt: now,
      }
      this.tasks.set(task.id, task)
      this.seq += 1
      added.push({ ...task })
    }
    return added
  }

  get(id) {
    const task = this.tasks.get(id)
    return task ? { ...task } : null
  }

  claim(owner) {
    if (!owner) throw new QueueError('INVALID', 'claim exige un proprietaire')
    const now = this.now()
    const eligible = [...this.tasks.values()]
      .filter((task) => task.state === 'queued')
      .filter((task) => task.dependsOn.every((id) => this.tasks.get(id)?.state === 'succeeded'))
      .sort((left, right) => right.priority - left.priority || left.createdAt - right.createdAt)
    const task = eligible[0]
    if (!task) return null

    task.state = 'leased'
    task.owner = owner
    task.fencing += 1
    task.leaseUntil = now + this.leaseMs
    task.updatedAt = now
    return { ...task }
  }

  renew(id, fencing, owner) {
    const task = this.tasks.get(id)
    if (!task) throw new QueueError('UNKNOWN', `tache inconnue: ${id}`)
    if (!ACTIVE.has(task.state)) throw new QueueError('STATE', `etat incompatible: ${task.state}`)
    if (task.owner !== owner) throw new QueueError('OWNER', `proprietaire different: ${task.owner}`)
    if (task.fencing !== fencing) {
      throw new QueueError('FENCING', `jeton perime: attendu ${task.fencing}, recu ${fencing}`)
    }
    if (task.leaseUntil !== null && this.now() > task.leaseUntil) {
      throw new QueueError('LEASE', `bail expire pour ${id}`)
    }
    task.leaseUntil = this.now() + this.leaseMs
    task.updatedAt = this.now()
    return { ...task }
  }

  complete(id, fencing, result = null) {
    const task = this.#requireActive(id, fencing)
    task.state = 'succeeded'
    task.result = result
    task.error = null
    task.leaseUntil = null
    task.updatedAt = this.now()
    return { ...task }
  }

  fail(id, fencing, error = 'echec') {
    const task = this.#requireActive(id, fencing)
    task.attempts += 1
    task.error = String(error)
    task.owner = null
    task.leaseUntil = null
    task.state = task.attempts >= task.maxAttempts ? 'failed' : 'queued'
    task.updatedAt = this.now()
    return { ...task }
  }

  reap() {
    const now = this.now()
    const reaped = []
    for (const task of this.tasks.values()) {
      if (task.state !== 'leased' || task.leaseUntil === null || task.leaseUntil >= now) continue
      task.attempts += 1
      task.owner = null
      task.leaseUntil = null
      task.state = task.attempts >= task.maxAttempts ? 'failed' : 'queued'
      task.updatedAt = now
      reaped.push(task.id)
    }
    return reaped
  }

  stats() {
    const counts = {}
    for (const task of this.tasks.values()) {
      counts[task.state] = (counts[task.state] ?? 0) + 1
    }
    return { total: this.tasks.size, byState: counts }
  }

  #requireActive(id, fencing) {
    const task = this.tasks.get(id)
    if (!task) throw new QueueError('UNKNOWN', `tache inconnue: ${id}`)
    if (!ACTIVE.has(task.state)) throw new QueueError('STATE', `etat incompatible: ${task.state}`)
    if (task.fencing !== fencing) {
      throw new QueueError('FENCING', `jeton perime: attendu ${task.fencing}, recu ${fencing}`)
    }
    if (task.leaseUntil !== null && this.now() > task.leaseUntil) {
      throw new QueueError('LEASE', `bail expire pour ${id}`)
    }
    return task
  }
}
