import { existsSync, lstatSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, relative } from 'node:path'

/** Vrai si `candidate` est `root` ou un descendant réel de `root`. */
export function isWithin(root, candidate) {
  const rel = relative(root, candidate)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/**
 * Vérifie qu'un chemin réel (parents résolus, liens symboliques compris) reste
 * dans la cible. `allowSymlinkLeaf` autorise le dernier composant à être un
 * lien : utile pour supprimer le lien lui-même, jamais pour écrire à travers.
 */
export function assertWithinReal(targetReal, absolute, { allowSymlinkLeaf = false } = {}) {
  let status = null
  try {
    status = lstatSync(absolute)
  } catch {
    status = null
  }
  if (status) {
    if (status.isSymbolicLink()) {
      if (!allowSymlinkLeaf) throw new Error(`lien symbolique refuse: ${absolute}`)
      const parentReal = realpathSync(dirname(absolute))
      if (!isWithin(targetReal, parentReal)) {
        throw new Error(`lien hors cible: ${absolute}`)
      }
      return
    }
    const real = realpathSync(absolute)
    if (!isWithin(targetReal, real)) throw new Error(`chemin hors cible: ${absolute}`)
    return
  }
  let ancestor = dirname(absolute)
  for (;;) {
    if (existsSync(ancestor)) break
    const parent = dirname(ancestor)
    if (parent === ancestor) break
    ancestor = parent
  }
  const ancestorReal = realpathSync(ancestor)
  if (!isWithin(targetReal, ancestorReal)) {
    throw new Error(`parent hors cible: ${absolute}`)
  }
}
