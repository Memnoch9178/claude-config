/**
 * Motifs de detection de secrets partages par tools/secret-scan.mjs et
 * core/hooks/secret-scan.mjs.
 *
 * Regle : on compare des valeurs, jamais des noms. Une ligne contenant
 * « secret-scan:allow » est ignoree uniquement dans les fixtures de test et
 * les fichiers de definition de motifs ; ailleurs, la marque ne neutralise
 * pas la detection (M-07).
 */

export const ALLOW_MARKER = 'secret-scan:allow'

/** Chemins ou la marque d'exemption est honoree. */
const ALLOW_MARKER_PATHS = [
  /(^|\/)tests\//,
  /(^|\/)core\/hooks\/secret-patterns\.mjs$/,
  /(^|\/)tools\/doctor\.mjs$/,
]

/** True si la marque est autorisee dans ce chemin (jamais sans chemin). */
export function isAllowMarkerPath(file) {
  if (typeof file !== 'string' || file.trim() === '') return false
  const normalized = file.replace(/\\/g, '/')
  return ALLOW_MARKER_PATHS.some((pattern) => pattern.test(normalized))
}

const SECRET_NAMES = [
  'ANTHROPIC_AUTH_TOKEN',
  'ANTHROPIC_API_KEY',
  'DEEPSEEK_API_KEY',
  'GH_TOKEN',
  'GITHUB_TOKEN',
  'NPM_TOKEN',
  'AWS_SECRET_ACCESS_KEY',
  'AZURE_CLIENT_SECRET',
]

export const PATTERNS = [
  ['aws-access-key', /\bAKIA[0-9A-Z]{16}\b/g],
  ['github-token', /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g],
  ['sk-token', /\bsk-[A-Za-z0-9_-]{16,}\b/g],
  ['private-key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  [
    'named-secret',
    new RegExp(
      // Une reference a une variable d'environnement n'est pas un secret :
      // `process.env.ANTHROPIC_AUTH_TOKEN ?? process.env.ANTHROPIC_API_KEY`
      // ressemble a un nom suivi d'une longue valeur sans cette exclusion.
      `\\b(?:${SECRET_NAMES.join('|')})\\b[^A-Za-z0-9]{0,4}` +
        `(?!(?:process\\.env|os\\.environ|import\\.meta|Deno\\.env))` +
        `[A-Za-z0-9_/+.-]{20,}`,
      'g',
    ),
  ],
]

/** Retourne [{line, name}] sans jamais exposer la valeur detectee. */
export function scanText(text, options = {}) {
  const findings = []
  const allowMarker = isAllowMarkerPath(options.path)
  const lines = text.split(/\r?\n/)
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (allowMarker && line.includes(ALLOW_MARKER)) continue
    for (const [name, pattern] of PATTERNS) {
      pattern.lastIndex = 0
      if (pattern.test(line)) {
        findings.push({ line: index + 1, name })
        break
      }
    }
  }
  return findings
}
