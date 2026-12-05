/**
 * Substitution des jetons `{{NOM}}` par les valeurs resolues du poste.
 *
 * Le remplacement se fait par fonction (jamais par chaine de remplacement)
 * pour qu'un `$` dans une valeur resolue ne soit pas interprete.
 *
 * Politique stricte : un jeton inconnu ou non resolu fait echouer le rendu.
 * Un fichier de configuration qui part en production avec un `{{...}}` brut
 * serait accepte par Claude Code comme une valeur litterale — silencieusement.
 */
export class TemplateError extends Error {
  constructor(message, code = 2) {
    super(message)
    this.name = 'TemplateError'
    this.code = code
  }
}

const PLACEHOLDER = /\{\{([A-Z][A-Z0-9_]*)\}\}/g

/** Remplace les jetons d'une chaine ; erreur si l'un n'a pas de valeur. */
export function renderText(text, values, { source = 'modele' } = {}) {
  return String(text).replace(PLACEHOLDER, (match, name) => {
    if (!(name in values)) {
      throw new TemplateError(`jeton non resolu ${match} dans ${source}`, 2)
    }
    return String(values[name])
  })
}

/** Remplace les jetons dans toutes les chaines d'une structure JSON. */
export function renderValue(value, values, { source = 'modele' } = {}) {
  if (typeof value === 'string') return renderText(value, values, { source })
  if (Array.isArray(value)) return value.map((item) => renderValue(item, values, { source }))
  if (value && typeof value === 'object') {
    const result = {}
    for (const [key, item] of Object.entries(value)) {
      result[key] = renderValue(item, values, { source })
    }
    return result
  }
  return value
}

/** Refuse tout jeton restant apres substitution. */
export function assertNoPlaceholders(value, { source = 'modele' } = {}) {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  const found = [...text.matchAll(PLACEHOLDER)].map((match) => match[1])
  if (found.length > 0) {
    throw new TemplateError(`jeton(s) non resolu(s) dans ${source}: ${[...new Set(found)].join(', ')}`, 2)
  }
}
