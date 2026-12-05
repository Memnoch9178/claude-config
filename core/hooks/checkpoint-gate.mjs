#!/usr/bin/env node
// Hook checkpoint (observation 0125, règle du socle) : refuse la première
// édition d'un fichier source d'une session si aucune ligne `décision:` n'a
// été ajoutée à ~/.claude/checkpoints.log depuis le démarrage de la session.
//
// SessionStart : enregistre le nombre de lignes du log (baseline) par session.
//   Une reprise/compaction garde la baseline existante — elle ne doit pas
//   exiger une nouvelle ligne de décision.
// PreToolUse (Edit|Write|MultiEdit|NotebookEdit) : refuse si le fichier cible
//   est un fichier source hors zones exclues (~/.claude, %TEMP%, ...) et
//   qu'aucune ligne de décision n'a été ajoutée depuis la baseline.
// Chemin du log canonique : ~/.claude/checkpoints.log ; CHECKPOINT_LOG et
// CHECKPOINT_STATE_DIR sont surchargeables pour les tests.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

// Windows compare sans tenir compte de la casse ; Linux est sensible a la casse.
const FOLD = process.platform === 'win32' ? (value) => value.toLowerCase() : (value) => value
const HOME = FOLD(homedir().replace(/\\/g, '/'))
const CONFIG_DIR = FOLD(
  (process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')).replace(/\\/g, '/'),
)
const LOG = process.env.CHECKPOINT_LOG || join(CONFIG_DIR, 'checkpoints.log')
const STATE_DIR = process.env.CHECKPOINT_STATE_DIR || join(CONFIG_DIR, 'hooks', 'checkpoint-state')

/** Extensions des fichiers sources (la documentation .md/.txt n'est pas gardée). */
const SOURCE = /\.(?:[cm]?[jt]sx?|json|jsonc|ya?ml|toml|ini|cfg|properties|css|scss|sass|less|html?|vue|svelte|astro|rs|py|go|java|cs|c|cc|cpp|h|hpp|rb|php|swift|kt|kts|lua|ex|exs|erl|hs|clj|sql|sh|bash|zsh|ps1|bat|cmd|xml|svg|tf|gradle|ipynb|env(?:\.[\w.-]+)?)$/i
const BUILD = /(?:^|\/)(?:Dockerfile|Containerfile|Makefile|GNUmakefile|Justfile)(?:\.[\w.-]+)?$/i

// Zones non soumises au checkpoint : configuration de l'agent et temporaires.
const EXCLUDED = [
  `${HOME}/.claude/`,
  `${CONFIG_DIR}/`,
  `${HOME}/appdata/`,
  '/tmp/',
  '/var/tmp/',
  'c:/windows/',
  'c:/program files/',
]

function norm(p) {
  return FOLD((p || '').replace(/\\/g, '/'))
}

function readLines(file) {
  try {
    return readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l.trim() !== '')
  } catch {
    return []
  }
}

function statePath(sessionId) {
  const safe = String(sessionId || 'unknown').replace(/[^\w.-]/g, '_')
  return join(STATE_DIR, `${safe}.json`)
}

function ensureStateDir() {
  try { mkdirSync(STATE_DIR, { recursive: true }) } catch {}
}

function log(line) {
  try {
    ensureStateDir()
    appendFileSync(join(STATE_DIR, 'gate.log'), `${new Date().toISOString()} ${line}\n`)
  } catch {}
}

function deny(reason) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  }))
}

function baselineFor(sessionId) {
  const p = statePath(sessionId)
  try {
    const s = JSON.parse(readFileSync(p, 'utf8'))
    if (Number.isInteger(s.baseline)) return s
  } catch {}
  // Pas de baseline (session démarrée avant l'installation du hook) : la fixer
  // maintenant ; l'édition en cours sera refusée tant qu'aucune ligne de
  // décision n'est ajoutée après ce point.
  const state = { baseline: readLines(LOG).length, at: new Date().toISOString(), lazy: true }
  ensureStateDir()
  try { writeFileSync(p, JSON.stringify(state)) } catch {}
  log(`BASELINE ${sessionId} ${state.baseline} (créée à la volée)`)
  return state
}

let input = {}
try {
  input = JSON.parse(readFileSync(0, 'utf8').replace(/^﻿/, ''))
} catch (e) {
  log(`ERROR entrée illisible | ${e && e.message ? e.message : e}`)
  deny("entrée du hook illisible — échec fermé : l'édition n'a pas pu être examinée. Vérifier le harnais, puis réessayer.")
  process.exit(0)
}

const event = input?.hook_event_name
const sessionId = input?.session_id || 'unknown'

if (event === 'SessionStart' || (!event && !input?.tool_name)) {
  if (!existsSync(statePath(sessionId))) {
    ensureStateDir()
    const state = { baseline: readLines(LOG).length, at: new Date().toISOString(), cwd: input?.cwd || '' }
    try { writeFileSync(statePath(sessionId), JSON.stringify(state)) } catch {}
    log(`BASELINE ${sessionId} ${state.baseline}`)
  }
  process.exit(0)
}

try {
  const filePath = typeof input?.tool_input?.file_path === 'string' ? input.tool_input.file_path : ''
  if (!filePath) process.exit(0)
  const target = norm(filePath)
  if (EXCLUDED.some((x) => target.startsWith(x))) process.exit(0)
  if (!(SOURCE.test(target) || BUILD.test(target))) process.exit(0)

  const state = baselineFor(sessionId)
  const lines = readLines(LOG)
  let baseline = state.baseline
  if (baseline > lines.length) baseline = lines.length // log tronqué ou rotationné
  const added = lines.slice(baseline)
  const ok = added.some((l) => /(?:d[ée]cision|decision)\s*:/i.test(l))
  if (!ok) {
    log(`DENY ${filePath} | session=${sessionId} | baseline=${baseline}`)
    deny(
      `Refusé : première édition d'un fichier source sans ligne de décision pour cette session. ` +
      `Ajouter d'abord dans ${LOG.replace(/\\/g, '/')} une ligne « YYYY-MM-DD | <tâche> | décision: <ce qui est décidé> | skills: <skills ou « aucun, parce que… »> », puis réessayer (règle du socle, observation 0125).`,
    )
  } else {
    log(`ALLOW ${filePath} | session=${sessionId}`)
  }
} catch (e) {
  log(`ERROR ${e && e.stack ? e.stack : e}`)
  deny("erreur interne du hook checkpoint — échec fermé : l'édition n'a pas pu être examinée. Vérifier ~/.claude/hooks/checkpoint-gate.mjs, puis réessayer.")
}
process.exit(0)
