#!/usr/bin/env node
/**
 * Hook SessionStart (lecture seule, fail-open).
 *
 * Ajoute un contexte court si le projet est géré par GPLMS, ou si un projet
 * non initialisé est détecté. Ne modifie rien, ne lit aucun secret et ne doit
 * jamais faire échouer la session.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { detectProject } from './lib/detect.mjs'
import { loadConfig } from './lib/config.mjs'
import { readProjectManifest } from './lib/manifest.mjs'

function emit(context) {
  if (!context) return
  process.stdout.write(
    `${JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: context,
      },
    })}\n`,
  )
}

try {
  let input = {}
  try {
    input = JSON.parse(readFileSync(0, 'utf8').replace(/^﻿/, ''))
  } catch {
    input = {}
  }
  const cwd = typeof input.cwd === 'string' && input.cwd ? input.cwd : process.cwd()
  if (!existsSync(cwd)) process.exit(0)
  const project = detectProject(cwd)
  if (project.unsafeRoot) process.exit(0)
  const config = loadConfig(project.root).config
  if (config.enabled === false) process.exit(0)

  const manifest = readProjectManifest(project.root)
  if (manifest.valid) {
    emit(
      `GPLMS: projet « ${project.name} » géré (${manifest.manifest.type}, ${manifest.manifest.state}). ` +
        `Docs: ${project.docs.initialized ? `${project.docs.files} fichier(s)` : 'non initialisés'}. ` +
        'Charger le skill gplms pour toute intervention de cycle de vie ; lecture seule avant --apply.',
    )
    process.exit(0)
  }

  const looksLikeProject =
    project.git.repository ||
    project.technologies.some((item) => item !== 'claude-code' && item !== 'dotenv')
  if (config.autoDetect !== false && looksLikeProject) {
    emit(
      `GPLMS: projet « ${project.name} » non initialisé (${project.classification}). ` +
        'Utiliser /gplms-init en simulation, puis --apply après vérification. ' +
        'Ne pas initialiser un répertoire personnel ou système.',
    )
  }
} catch {
  // Fail-open : un hook de contexte ne doit jamais bloquer la session.
}
process.exit(0)
