#!/usr/bin/env node
/**
 * publish-gate — PreToolUse sur Bash|PowerShell.
 *
 * Demande une validation humaine avant toute action externe ou irreversible :
 * publication, deploiement, push, operation sur un cluster ou un service.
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
  ['git push', /^(?:sudo\s+)?git\s+push\b/],
  ['docker push', /^(?:sudo\s+)?docker\s+(?:image\s+)?push\b/],
  ['docker compose push', /^(?:sudo\s+)?docker\s+compose\s+.*\bpush\b/],
  ['npm publish', /^(?:sudo\s+)?(?:npm|pnpm|yarn)\s+publish\b/],
  ['gh release', /^(?:sudo\s+)?gh\s+release\s+create\b/],
  ['gh pr merge', /^(?:sudo\s+)?gh\s+pr\s+merge\b/],
  ['gh repo create', /^(?:sudo\s+)?gh\s+repo\s+create\b/],
  ['kubectl', /^(?:sudo\s+)?kubectl\s+(?:apply|delete|rollout)\b/],
  ['helm', /^(?:sudo\s+)?helm\s+(?:upgrade|install)\b/],
  ['terraform', /^(?:sudo\s+)?terraform\s+(?:apply|destroy)\b/],
  ['scp', /^(?:sudo\s+)?scp\b/],
  ['systemctl', /^(?:sudo\s+)?systemctl\s+(?:restart|stop|disable)\b/],
]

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

const segments = command.split(/\s*(?:&&|\|\||;|\n|\|)\s*/)
const matched = []
for (const segment of segments) {
  const trimmed = segment.trim()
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
