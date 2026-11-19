#!/usr/bin/env node
// Hook PreToolUse (Bash, PowerShell) : refuse les modifications de fichiers
// faites par une couche de script — sed -i, perl -i, écriture par node -e /
// python -c, redirection ou heredoc vers un fichier source des dépôts — et
// renvoie vers les outils Edit et Write.
//
// Pourquoi (observation task-observer 0022, 13 occurrences) : chaque couche
// (shell, heredoc, littéral JS) réinterprète les barres obliques inverses et
// les apostrophes ; le texte écrit diffère de l'intention, ou rien n'est
// modifié sans erreur (sed qui ne trouve pas son motif). La règle écrite n'a
// pas suffi ; Edit échoue bruyamment sur une chaîne absente, sed jamais.
//
// Lecture (sed -n, grep, cat), copie d'un fichier entier (cp) et écriture
// hors des dépôts (dossier temporaire, scratchpad) restent permises.
//
// Corrections 2026-11-13 (observations 0026, 0029, 0034) :
// - le texte cité n'est plus lu comme une commande (`echo "sed -i"` passe),
//   mais un wrapper (`bash -c "sed -i …"`) reste inspecté ;
// - un `cd`/`Set-Location` de la commande est interprété avant de résoudre
//   une cible relative ; une cible de `cd` indécidable ($VAR, ~) laisse
//   passer plutôt que de refuser à tort ;
// - chaque refus et chaque erreur du hook est journalisé, pour qu'un
//   contournement puisse être diagnostiqué (fail-open mais tracé).
import { appendFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** Dossiers des dépôts protégés (barres obliques normalisées, minuscules). */
const REPOS = ['c:/memnoch/', '/c/memnoch/']
/** Extensions de fichiers sources et de documentation. */
const SOURCE = /\.(?:[cm]?[jt]sx?|json|jsonc|md|mdx|ya?ml|toml|css|scss|html?|rs|py|go|sql|sh|ps1|xml|svg|txt)$/i
/** Fichiers de construction sans extension source (observation 0095). */
const BUILD_FILE = /(?:^|\/)(?:Dockerfile|Containerfile|Makefile|GNUmakefile|Justfile)(?:\.[\w.-]+)?$/i
/** Journal des refus et erreurs ; surchargeable pour les tests. */
const LOG = process.env.NO_SCRIPT_EDIT_LOG || 'C:/Users/geninasca/.claude/hooks/no-script-edit.log'

function log(line) {
  try {
    appendFileSync(LOG, `${new Date().toISOString()} ${line}\n`)
  } catch {
    // le journal ne doit jamais faire échouer le hook
  }
}

/** Raison du refus, ou `undefined` si la commande est permise. */
export function verdict(command, cwd = '') {
  const full = command.replace(/\\\r?\n/g, ' ')
  // Lignes de commande seules (sed, perl, redirections) ; le texte entier pour
  // ce qu'un script en heredoc écrit (`node - <<'EOF' … writeFileSync …`).
  const c = stripHeredocBodies(full)
  // Le texte cité est une donnée, pas une commande — sauf dans un wrapper
  // (`bash -c "…"`), dont la charge est une commande et est réinspectée.
  const quoted = stripQuoted(c)
  const probe = `${quoted} ${stripQuoted(shellPayload(full) ?? '')}`
  if (/(?:^|[\s;&|(])sed\s+(?:-[a-zA-Z]*i|--in-place)|(?:^|[\s;&|(])sed\s+(?:-\S+\s+|'[^']*'\s+|"[^"]*"\s+)*-[a-zA-Z]*i\b/.test(probe)) return 'sed -i (modification en place)'
  if (/(?:^|[\s;&|(])perl\s+(?:-\S*\s+)*-[a-zA-Z]*i/.test(probe)) return 'perl -i (modification en place)'
  if (/(?:^|[\s;&|(])node(?:\.exe)?\s+(?:(?:-e|--eval|-p)\b|-(?=\s|$))/.test(probe) && /\b(?:writeFileSync|appendFileSync|writeFile|appendFile|createWriteStream|copyFileSync|renameSync|rmSync|unlinkSync)\b/.test(full)) return 'écriture de fichier par node -e / node -'
  if (/(?:^|[\s;&|(])python3?(?:\.exe)?\s+(?:-c\b|-(?=\s|$))/.test(probe) && /\bopen\([^)]*['"][wa]/.test(full)) return 'écriture de fichier par python -c'
  // Variables affectées dans la même commande (`f=x.ts; … > $f`) ; une cible
  // encore variable est indécidable ici : laissée passer plutôt que refusée à tort.
  const vars = new Map()
  for (const m of c.matchAll(/(?:^|[\s;&|(])([A-Za-z_]\w*)=("[^"]*"|'[^']*'|[^\s;&|]+)/g)) vars.set(m[1], m[2].replace(/^['"]|['"]$/g, ''))
  const effective = effectiveCwd(c, cwd)
  // Un `cd` vers une cible indécidable ($VAR, ~) rend la cible relative
  // indécidable : ne pas deviner, laisser passer (fail-open documenté).
  if (effective === null) return undefined
  for (const raw of writeTargets(c)) {
    const target = raw.replace(/\$\{?([A-Za-z_]\w*)\}?/g, (all, name) => vars.get(name) ?? all)
    if (target.includes('$')) continue
    const abs = absolute(target, effective)
    if (REPOS.some((r) => abs.startsWith(r)) && (SOURCE.test(abs) || BUILD_FILE.test(abs))) return `écriture de ${target} par redirection ou heredoc`
  }
  return undefined
}

/**
 * Corps des heredocs retirés (texte d'un message de commit, d'un script) : ce
 * qu'ils contiennent n'est pas une commande. La ligne qui ouvre le heredoc
 * (`cat > f <<'EOF'`) reste, avec sa redirection.
 */
function stripHeredocBodies(command) {
  const lines = command.split(/\r?\n/)
  const out = []
  let end
  for (const line of lines) {
    if (end !== undefined) {
      if (line.trim() === end) end = undefined
      continue
    }
    out.push(line)
    const m = /<<-?\s*(['"]?)([A-Za-z_]\w*)\1/.exec(line)
    if (m) end = m[2]
  }
  return out.join('\n')
}

/**
 * Texte cité remplacé par une espace (données, pas commande). Les guillemets
 * échappés à l'intérieur d'une chaîne double sont respectés.
 */
function stripQuoted(command) {
  return command.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, ' ')
}

/**
 * Charge d'un wrapper de shell (`bash -c "…"`, `pwsh -Command "…"`), ou null.
 * La charge est une commande : elle est réinspectée après déquotage.
 */
function shellPayload(command) {
  const m = /(?:bash|sh|zsh|pwsh|powershell)(?:\.exe)?\s+(?:-c|-Command)\s+("(?:[^"\\]|\\.)*"|'[^']*')/i.exec(command)
  return m ? m[1].replace(/^['"]|['"]$/g, '') : null
}

/**
 * Dernier `cd`/`Set-Location` de la commande, résolu ; `null` si indécidable.
 * `/c/...` (Git Bash) est converti en `c:/...` ; `/tmp` reste un chemin POSIX
 * hors dépôt.
 */
function effectiveCwd(command, cwd) {
  const re = /(?:^|[;&|]\s*|\n)\s*(?:cd|Set-Location)\s+(?:\/d\s+)?("[^"]+"|'[^']+'|[^\s;&|]+)/gi
  let m
  let last = null
  while ((m = re.exec(command)) !== null) last = m[1]
  if (last === null) return cwd
  let t = last.replace(/^['"]|['"]$/g, '').replace(/\\/g, '/')
  if (t.includes('$') || t.startsWith('~')) return null
  if (/^[a-z]:\//i.test(t)) return t.toLowerCase()
  if (/^\/[a-z]\//i.test(t)) return `${t[1].toLowerCase()}:${t.slice(2)}`.toLowerCase()
  if (t.startsWith('/')) return t.toLowerCase()
  return resolve(cwd, t).replace(/\\/g, '/').toLowerCase()
}

/** Cibles d'écriture d'une commande : `> f`, `>> f`, `tee f`, `Set-Content f`, `Out-File f`. */
function writeTargets(c) {
  const out = []
  const word = String.raw`("[^"]+"|'[^']+'|[^\s;&|<>()]+)`
  for (const m of c.matchAll(new RegExp(String.raw`(?<![<>2&0-9])>>?\s*${word}`, 'g'))) out.push(m[1])
  for (const m of c.matchAll(new RegExp(String.raw`\btee\s+(?:-a\s+)?${word}`, 'g'))) out.push(m[1])
  for (const m of c.matchAll(new RegExp(String.raw`\b(?:Set-Content|Add-Content|Out-File)\b[^;|]*?(?:-(?:Path|FilePath|LiteralPath)\s+)?${word}`, 'gi'))) out.push(m[1])
  return out.map((t) => t.replace(/^['"]|['"]$/g, '')).filter((t) => t !== '/dev/null' && t !== '$null' && !/^&?\d$/.test(t))
}

function absolute(target, cwd) {
  const t = target.replace(/\\/g, '/').toLowerCase()
  if (/^[a-z]:\//.test(t) || t.startsWith('/')) return t
  if (t.startsWith('~')) return t
  return `${cwd.replace(/\\/g, '/').toLowerCase().replace(/\/?$/, '/')}${t}`
}

// Exécution comme hook : JSON de Claude Code sur l'entrée standard.
if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/no-script-edit.mjs')) {
  let input = {}
  try {
    input = JSON.parse(readFileSync(0, 'utf8').replace(/^﻿/, ''))
  } catch (e) {
    // Échec fermé : une entrée illisible ne doit pas laisser passer une
    // modification de source sans examen (observation 0095).
    log(`ERROR entrée illisible | ${e && e.message ? e.message : e}`)
    deny("entrée du hook illisible — échec fermé : la commande n'a pas pu être examinée. Vérifier le harnais, puis réessayer.")
    process.exit(0)
  }
  try {
    const command = typeof input?.tool_input?.command === 'string' ? input.tool_input.command : ''
    const cwd = typeof input?.cwd === 'string' ? input.cwd : ''
    const reason = verdict(command, cwd)
    if (reason !== undefined) {
      log(`DENY ${reason} | cwd=${cwd} | ${command.replace(/\s+/g, ' ').slice(0, 240)}`)
      deny(
        `Refusé (${reason}) : modifier un fichier source par une couche de script corrompt les échappements ou ne s'applique pas sans erreur (observation 0022). Utiliser l'outil Edit (remplacement exact, échec visible) ou Write (fichier entier). La lecture (sed -n, grep) et la copie d'un fichier entier (cp) restent permises.`,
      )
    } else {
      // ALLOW journalisé seulement quand la commande écrit dans un dépôt (ou
      // quand la cible est indécidable et qu'un marqueur d'écriture est
      // présent) : assez rare pour rester lisible, et suffisant pour
      // distinguer « hook non lancé » de « lancé et autorisé » (0095).
      try {
        const c = stripHeredocBodies(command)
        const effective = effectiveCwd(c, cwd)
        const repoWrite =
          effective === null
            ? /(?:^|[\s;&|(])(?:sed\s|perl\s|tee\s)|\b(?:Set-Content|Add-Content|Out-File)\b|>>?/.test(command)
            : writeTargets(c).some(
                (t) => !t.includes('$') && REPOS.some((r) => absolute(t, effective).startsWith(r)),
              )
        if (repoWrite) log(`ALLOW repo-write | cwd=${cwd} | ${command.replace(/\s+/g, ' ').slice(0, 240)}`)
      } catch {
        // l'audit ne doit pas faire échouer le hook
      }
    }
  } catch (e) {
    log(`ERROR ${e && e.stack ? e.stack : e}`)
    deny("erreur interne du hook — échec fermé : la commande n'a pas pu être examinée. Vérifier le hook, puis réessayer.")
  }
  process.exit(0)
}

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: reason,
      },
    }),
  )
}
