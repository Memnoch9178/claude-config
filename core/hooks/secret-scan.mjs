#!/usr/bin/env node
/**
 * secret-scan — PreToolUse sur Write|Edit.
 *
 * Refuse l'ecriture d'un contenu qui ressemble a un secret. N'imprime jamais
 * la valeur detectee : uniquement la ligne et le nom du motif.
 *
 * Une ligne contenant « secret-scan:allow » est ignoree uniquement pour les
 * fixtures de test et les fichiers de motifs ; ailleurs, elle ne neutralise
 * pas la detection (M-07). Echec ferme si l'entree est illisible.
 */
import { readFileSync } from 'node:fs'
import { scanText } from './secret-patterns.mjs'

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
    `secret-scan: entree illisible — echec ferme, le contenu n'a pas pu etre examine (${error.message}).`,
  )
}

if (input?.hook_event_name !== 'PreToolUse') process.exit(0)

const tool = input?.tool_name
let content = null
if (tool === 'Write') content = input?.tool_input?.content
else if (tool === 'Edit') content = input?.tool_input?.new_string
else if (tool === 'MultiEdit') {
  const edits = input?.tool_input?.edits
  if (Array.isArray(edits)) content = edits.map((edit) => edit?.new_string ?? '').join('\n')
} else if (tool === 'NotebookEdit') {
  content = input?.tool_input?.new_source
}

if (typeof content !== 'string') process.exit(0)

const filePath =
  input?.tool_input?.file_path ?? input?.tool_input?.notebook_path ?? ''
const findings = scanText(content, { path: filePath })
if (findings.length === 0) process.exit(0)

const where = findings.map((finding) => `ligne ${finding.line} (${finding.name})`).join(', ')
respond(
  'deny',
  `secret-scan: ${findings.length} motif(s) de secret detecte(s) — ${where}. Retirer la valeur ; une fixture sous tests/ peut ajouter « secret-scan:allow » sur la ligne.`,
)
