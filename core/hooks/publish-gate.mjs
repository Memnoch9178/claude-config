#!/usr/bin/env node
/**
 * publish-gate — PreToolUse sur Bash|PowerShell.
 *
 * Demande une validation humaine avant une publication de paquet/conteneur,
 * un deploiement, une operation sur un cluster ou un service, ou une mutation
 * distante git/gh (push, merge, release, creation de depot, API d'ecriture).
 *
 * Chaque segment de commande (separe par ; && || | ou nouvelle ligne) est
 * teste ancre au debut, ce qui evite de bloquer une chaine citee dans un
 * `git commit -m "…"`.
 *
 * Sortie : permissionDecision "ask" avec le motif. Echec ferme si l'entree
 * est illisible.
 */
import { readFileSync } from 'node:fs'

const RULES = [
  ['git push', /^git(?:\s+-\S+(?:\s+\S+)?)*\s+push\b/],
  ['gh pr merge/close', /^gh(?:\s+-\S+(?:\s+\S+)?)*\s+pr\s+(?:merge|close)\b/],
  ['gh pr create', /^gh(?:\s+-\S+(?:\s+\S+)?)*\s+pr\s+create\b/],
  ['gh release write', /^gh(?:\s+-\S+(?:\s+\S+)?)*\s+release\s+(?:create|upload|delete|edit)\b/],
  ['gh repo write', /^gh(?:\s+-\S+(?:\s+\S+)?)*\s+repo\s+(?:create|delete|edit|rename|archive|unarchive|transfer)\b/],
  ['gh workflow run', /^gh(?:\s+-\S+(?:\s+\S+)?)*\s+workflow\s+run\b/],
  ['gh api write', /^gh(?:\s+-\S+(?:\s+\S+)?)*\s+api\b.*?(?:(?:-X|--method)\s*(?:POST|PATCH|PUT|DELETE)\b|(?:-f|--field|--raw-field)\b)/i],
  ['eval', /^eval\b/],
  ['xargs', /^xargs\b/],
  ['docker push', /^docker\b.*?\bpush\b/],
  ['docker rm/prune', /^docker\s+(?:container\s+|image\s+|system\s+)?(?:rm|prune)\b/],
  ['npm publish', /^(?:npm|pnpm|yarn)\b.*?\bpublish\b/],
  ['registry publish', /^(?:twine|cargo)\b.*?\b(?:upload|publish)\b/],
  ['kubectl', /^kubectl\b.*?\b(?:apply|delete|rollout|create|patch|scale)\b/],
  ['helm', /^helm\b.*?\b(?:upgrade|install|uninstall)\b/],
  ['terraform', /^terraform\b.*?\b(?:apply|destroy|state\s+rm)\b/],
  ['scp', /^scp\b/],
  ['rsync delete', /^rsync\b.*?--delete\b/],
  ['systemctl', /^systemctl\b.*?\b(?:restart|stop|disable)\b/],
]

// Prefixes transparents qui ne changent pas la commande executee.
const WRAPPERS = new Set(['sudo', 'command', 'env', 'nohup', 'exec', 'time', 'nice'])

// Options de ces prefixes qui consomment la valeur suivante.
const VALUE_FLAGS = new Set([
  '-u', '--user', '-g', '--group', '-C', '--chdir', '-p', '--prompt',
  '-U', '--other-user', '-r', '--role', '-t', '--type', '-n', '--adjustment',
  '-o', '--output', '-f', '--format',
])

/** Remplace `bash -c "…"` / `cmd /c "…"` par leur contenu, jusqu'a 3 niveaux. */
function unwrapShells(command) {
  let text = command
  for (let depth = 0; depth < 3; depth += 1) {
    const next = text.replace(
      /(?:^|[;&|]\s*)(?:bash|sh|zsh|cmd|powershell|pwsh)(?:\.exe)?\s+(?:-c|\/c|-command)\s+(["'])([\s\S]*?)\1/gi,
      (_match, _quote, inner) => ` ${inner}`,
    )
    if (next === text) break
    text = next
  }
  return text
}

/** Retire les prefixes transparents et les affectations `VAR=valeur`. */
function stripWrappers(segment) {
  const tokens = segment.trim().split(/\s+/)
  let index = 0
  while (index < tokens.length) {
    const token = tokens[index]
    if (WRAPPERS.has(token)) {
      index += 1
      continue
    }
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(token)) {
      index += 1
      continue
    }
    if (token.startsWith('-')) {
      index += VALUE_FLAGS.has(token) ? 2 : 1
      continue
    }
    break
  }
  return tokens.slice(index).join(' ')
}

function respond(decision, reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: decision,
        permissionDecisionReason: reason,
      },
    }),
  )
  process.exit(0)
}

let input
try {
  input = JSON.parse(readFileSync(0, 'utf8').replace(/^﻿/, ''))
} catch (error) {
  respond(
    'deny',
    `publish-gate: entree illisible — echec ferme, la commande n'a pas pu etre examinee (${error.message}).`,
  )
}

if (input?.hook_event_name !== 'PreToolUse') process.exit(0)
if (!['Bash', 'PowerShell'].includes(input?.tool_name)) process.exit(0)

const command = input?.tool_input?.command
if (typeof command !== 'string' || command.trim() === '') process.exit(0)

// Une substitution, un here-string ou un operateur non analyse peut cacher
// une commande au decoupage ci-dessous. Dans ce cas, demander validation
// plutot que de laisser passer une forme non comprise.
if (/\$\(|`|<\(|>\(|(^|[^&])&([^&]|$)/.test(command)) {
  respond(
    'ask',
    'publish-gate: substitution ou operateur shell non analyse (commande non decomposee de facon fiable). Confirmer explicitement avant execution.',
  )
}

const segments = unwrapShells(command).split(/\s*(?:&&|\|\||;|\n|\|)\s*/)
const matched = []
for (const segment of segments) {
  const trimmed = stripWrappers(segment)
  if (!trimmed) continue
  for (const [label, pattern] of RULES) {
    if (pattern.test(trimmed)) {
      matched.push(label)
      break
    }
  }
}

if (matched.length === 0) process.exit(0)

respond(
  'ask',
  `publish-gate: action externe ou irreversible (${matched.join(', ')}). Confirmer explicitement avant execution.`,
)
