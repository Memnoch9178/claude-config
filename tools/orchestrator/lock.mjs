/**
 * Verrou inter-processus par fichier.
 *
 * Creation exclusive (`wx`) : deux processus ne peuvent pas creer le meme
 * verrou. Un verrou n'est vole que si son mtime depasse le TTL ; un verrou
 * frais mais illisible n'est jamais vole.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, statSync } from 'node:fs'
import { readFile, unlink, writeFile } from 'node:fs/promises'
import { QueueError } from './queue.mjs'

export async function acquire(lockPath, options = {}) {
  const ttlMs = options.ttlMs ?? 60000
  const now = options.now ?? (() => Date.now())
  const token = randomUUID()
  const payload = JSON.stringify({
    pid: process.pid,
    token,
    createdAt: new Date(now()).toISOString(),
    t: now(),
  })

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await writeFile(lockPath, payload, { flag: 'wx' })
      return {
        path: lockPath,
        async release() {
          try {
            const current = JSON.parse(await readFile(lockPath, 'utf8'))
            if (current.token !== token) return false
            await unlink(lockPath)
            return true
          } catch {
            return false
          }
        },
      }
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      if (!existsSync(lockPath)) continue

      let stale = false
      try {
        stale = now() - statSync(lockPath).mtimeMs > ttlMs
      } catch {
        stale = false
      }
      if (!stale) {
        let owner = 'inconnu'
        try {
          owner = JSON.parse(await readFile(lockPath, 'utf8')).pid ?? owner
        } catch {
          /* contenu illisible, on garde 'inconnu' */
        }
        throw new QueueError('LOCKED', `verrou tenu (pid ${owner}): ${lockPath}`)
      }
      try {
        await unlink(lockPath)
      } catch {
        /* un autre processus l'a libere */
      }
    }
  }
  throw new QueueError('LOCKED', `verrou impossible a obtenir: ${lockPath}`)
}
