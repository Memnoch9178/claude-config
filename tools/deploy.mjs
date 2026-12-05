#!/usr/bin/env node
/**
 * Deploiement des artefacts du referentiel vers un repertoire cible.
 *
 * Par defaut : simulation. Rien n'est ecrit sans `--apply`.
 *  - `--apply`   : sauvegarde horodatee, staging, journal, activation,
 *                  rollback en cas d'echec, manifeste SHA-256 ;
 *  - `--check`   : compare les artefacts demandes a la cible, code 1 si derive ;
 *  - `--restore` : remet une sauvegarde de settings.json en place ;
 *  - `--restore-all` : restaure tous les fichiers listes au manifeste ;
 *  - `--recover` : restaure l'etat d'avant un deploiement interrompu.
 *
 * Le rendu utilise le contexte de plateforme du poste courant : un
 * deploiement vers un autre OS est refuse. Les jetons `{{NOM}}` sont resolus
 * avant ecriture ; un jeton non resolu fait echouer le deploiement.
 *
 * Portee par defaut : settings.json. Les options ajoutent les autres
 * artefacts, chacun sauvegarde fichier par fichier :
 *   --with-hooks --with-agents --with-claude-md --with-rules --with-skills
 */
import { spawnSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { copyFile, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { DEFAULT_ROOT, RenderError, renderSettings, sortValue } from './render.mjs'
import { normalizePath, runtimeOs } from './lib/platform.mjs'
import { assertWithinReal } from './lib/safe-path.mjs'
import { assertNoPlaceholders, renderText } from './lib/template.mjs'

const HOOKS = [
  'checkpoint-gate.mjs',
  'no-script-edit.mjs',
  'publish-gate.mjs',
  'secret-scan.mjs',
  'secret-patterns.mjs',
]

function usage() {
  return [
    'usage: node tools/deploy.mjs --target <dir> --os <windows|linux> --profile <nom> [options]',
    '',
    '  --target <dir>    repertoire cible (obligatoire)',
    '  --os <nom>        windows | linux (doit correspondre au poste)',
    '  --profile <nom>   profil (obligatoire)',
    '  --machine <nom>   surcharge machine (facultatif)',
    '  --apply           ecrit reellement (sinon simulation)',
    '  --check           verifie la derive des artefacts demandes, code 1 si different',
    '  --with-hooks      copie les cinq hooks du referentiel',
    '  --with-agents     copie les definitions d agents (sauf README.md)',
    '  --with-claude-md  rend et ecrit CLAUDE.md pour l OS cible',
    '  --with-rules      copie les modules de regles (sauf README.md)',
    '  --with-skills     copie les skills du referentiel (arborescence complete)',
    '  --restore <file>  restaure une sauvegarde de settings.json',
    '  --restore-all     restaure tous les fichiers listes au manifeste',
    '  --recover         restaure l etat d avant un deploiement interrompu',
    '  --root <dir>      racine du referentiel',
    '  --help            cette aide',
  ].join('\n')
}

function sha256(content) {
  return createHash('sha256').update(content).digest('hex')
}

function stamp() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return `${[
    now.getUTCFullYear(),
    pad(now.getUTCMonth() + 1),
    pad(now.getUTCDate()),
    'T',
    pad(now.getUTCHours()),
    pad(now.getUTCMinutes()),
    pad(now.getUTCSeconds()),
    'Z',
  ].join('')}-${randomUUID().slice(0, 8)}`
}

async function writeAtomic(path, content) {
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.tmp-${process.pid}`
  await writeFile(temporary, content)
  try {
    await rename(temporary, path)
  } catch {
    try {
      await unlink(path)
    } catch {
      /* la cible n'existait pas */
    }
    await rename(temporary, path)
  }
}

const JOURNAL_NAME = 'settings.deploy-journal.json'

/** Resout un chemin relatif de manifeste en refusant toute sortie de cible. */
function resolveInside(target, value) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new RenderError('chemin de manifeste absent', 2)
  }
  const normalized = value.replace(/\\/g, '/')
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
    throw new RenderError(`chemin absolu refuse: ${value}`, 2)
  }
  const parts = normalized.split('/')
  if (parts.some((part) => part === '' || part === '.' || part === '..' || /[. ]$/.test(part))) {
    throw new RenderError(`chemin non confine: ${value}`, 2)
  }
  if (parts.some((part) => /[<>:"|?*\u0000-\u001f]/.test(part))) {
    throw new RenderError(`caractere interdit: ${value}`, 2)
  }
  const absolute = resolve(target, normalized)
  const rel = relative(target, absolute)
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new RenderError(`chemin hors cible: ${value}`, 2)
  }
  return absolute
}

async function stageFile(path, content) {
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.stage-${process.pid}-${randomUUID().slice(0, 8)}`
  await writeFile(temporary, content)
  return temporary
}

async function commitFile(temporary, path) {
  try {
    await rename(temporary, path)
  } catch {
    try {
      await unlink(path)
    } catch {
      /* la cible n'existait pas */
    }
    await rename(temporary, path)
  }
}

async function removeLeftoverStages(path) {
  try {
    const directory = dirname(path)
    const base = path.split(/[\\/]/).pop()
    for (const name of readdirSync(directory)) {
      if (!name.startsWith(`${base}.stage-`)) continue
      await unlink(join(directory, name)).catch(() => {})
    }
  } catch {
    /* dossier absent */
  }
}

/** Restaure les sauvegardes et retire les fichiers crees par la transaction. */
async function rollback(entries, targetReal) {
  const errors = []
  for (const entry of [...entries].reverse()) {
    try {
      assertWithinReal(targetReal, entry.absolute, {
        allowSymlinkLeaf: !entry.backupAbsolute,
      })
      if (entry.backupAbsolute) assertWithinReal(targetReal, entry.backupAbsolute)
      if (entry.backupAbsolute && existsSync(entry.backupAbsolute)) {
        await mkdir(dirname(entry.absolute), { recursive: true })
        await copyFile(entry.backupAbsolute, entry.absolute)
        await unlink(entry.backupAbsolute).catch(() => {})
      } else if (entry.existed === false) {
        await unlink(entry.absolute).catch(() => {})
      } else if (entry.existed === true && !entry.backupAbsolute) {
        errors.push(`${entry.rel}: sauvegarde absente`)
      }
    } catch (error) {
      errors.push(`${entry.rel}: ${error.message}`)
    }
    if (entry.staged) await unlink(entry.staged).catch(() => {})
    await removeLeftoverStages(entry.absolute)
  }
  return errors
}

async function recoverFromJournal(target, journalFile) {
  const targetReal = realpathSync(target)
  let journal
  try {
    journal = JSON.parse(await readFile(journalFile, 'utf8'))
  } catch (error) {
    throw new RenderError(`journal illisible (${journalFile}): ${error.message}`, 2)
  }
  if (!Array.isArray(journal.entries)) {
    throw new RenderError('journal sans liste entries', 2)
  }
  const entries = journal.entries.map((entry) => {
    if (!entry || typeof entry.path !== 'string') {
      throw new RenderError('entree de journal invalide', 2)
    }
    const absolute = resolveInside(target, entry.path)
    const backupAbsolute = entry.backup ? resolveInside(target, entry.backup) : null
    return { ...entry, absolute, backupAbsolute, staged: null }
  })
  const missing = entries.filter(
    (entry) => entry.backupAbsolute && !existsSync(entry.backupAbsolute),
  )
  if (missing.length > 0) {
    throw new RenderError(
      `sauvegarde manquante: ${missing.map((entry) => entry.path).join(', ')}`,
      2,
    )
  }
  const errors = await rollback(entries, targetReal)
  await unlink(journalFile).catch(() => {})
  if (errors.length > 0) {
    throw new RenderError(`recuperation incomplete: ${errors.join('; ')}`, 2)
  }
  process.stdout.write(`recupere: ${entries.length} fichier(s) depuis ${journalFile}\n`)
}

async function restoreAllFromManifest(target, manifestFile) {
  const targetReal = realpathSync(target)
  if (!existsSync(manifestFile)) {
    throw new RenderError(`manifeste absent: ${manifestFile}`, 2)
  }
  let manifest
  try {
    manifest = JSON.parse(await readFile(manifestFile, 'utf8'))
  } catch (error) {
    throw new RenderError(`manifeste illisible: ${error.message}`, 2)
  }
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new RenderError('manifeste sans liste files', 2)
  }
  const entries = manifest.files.map((file) => {
    if (!file || typeof file.path !== 'string') {
      throw new RenderError('entree de manifeste invalide', 2)
    }
    const backupRel = file.path === 'settings.json' ? (file.backup ?? manifest.backup) : file.backup
    return {
      path: file.path,
      absolute: resolveInside(target, file.path),
      backupAbsolute: backupRel ? resolveInside(target, backupRel) : null,
    }
  })
  const missing = entries.filter(
    (entry) => entry.backupAbsolute && !existsSync(entry.backupAbsolute),
  )
  if (missing.length > 0) {
    throw new RenderError(
      `sauvegarde manquante: ${missing.map((entry) => entry.path).join(', ')}`,
      2,
    )
  }
  for (const entry of entries) {
    try {
      assertWithinReal(targetReal, entry.absolute, {
        allowSymlinkLeaf: !entry.backupAbsolute,
      })
      if (entry.backupAbsolute) assertWithinReal(targetReal, entry.backupAbsolute)
    } catch (error) {
      throw new RenderError(`chemin refuse ${entry.path}: ${error.message}`, 2)
    }
  }
  for (const entry of entries) {
    if (entry.backupAbsolute) {
      await mkdir(dirname(entry.absolute), { recursive: true })
      await copyFile(entry.backupAbsolute, entry.absolute)
      await unlink(entry.backupAbsolute).catch(() => {})
    } else {
      await unlink(entry.absolute).catch(() => {})
    }
  }
  await unlink(manifestFile).catch(() => {})
  process.stdout.write(`restaure: ${entries.length} fichier(s) depuis ${manifestFile}\n`)
}

function parseArgs(argv) {
  const parsed = {
    root: DEFAULT_ROOT,
    os: null,
    profile: null,
    machine: null,
    target: null,
    apply: false,
    check: false,
    withHooks: false,
    withAgents: false,
    withClaudeMd: false,
    withRules: false,
    withSkills: false,
    restore: null,
    restoreAll: false,
    recover: false,
    help: false,
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    switch (arg) {
      case '--help':
        parsed.help = true
        break
      case '--apply':
        parsed.apply = true
        break
      case '--check':
        parsed.check = true
        break
      case '--with-hooks':
        parsed.withHooks = true
        break
      case '--with-agents':
        parsed.withAgents = true
        break
      case '--with-claude-md':
        parsed.withClaudeMd = true
        break
      case '--with-rules':
        parsed.withRules = true
        break
      case '--with-skills':
        parsed.withSkills = true
        break
      case '--root':
        parsed.root = resolve(argv[(index += 1)] ?? '')
        break
      case '--os':
        parsed.os = argv[(index += 1)]
        break
      case '--profile':
        parsed.profile = argv[(index += 1)]
        break
      case '--machine':
        parsed.machine = argv[(index += 1)]
        break
      case '--target':
        parsed.target = resolve(argv[(index += 1)] ?? '')
        break
      case '--restore':
        parsed.restore = resolve(argv[(index += 1)] ?? '')
        break
      case '--restore-all':
        parsed.restoreAll = true
        break
      case '--recover':
        parsed.recover = true
        break
      default:
        throw new RenderError(`argument inconnu: ${arg}`, 2)
    }
  }
  return parsed
}

async function readVersion(root) {
  try {
    return (await readFile(join(root, 'VERSION'), 'utf8')).trim()
  } catch {
    return 'unknown'
  }
}

/** Liste recursive des fichiers d'un repertoire, chemins relatifs en `/`. */
function walkFiles(directory, base = directory) {
  const files = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === '.hg' || entry.name === '.svn') continue
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...walkFiles(path, base))
    else if (entry.isFile()) files.push(relative(base, path).replace(/\\/g, '/'))
  }
  return files.sort()
}

/** Rendu de CLAUDE.md : fragment OS injecte, puis jetons resolus. */
async function renderClaudeMd(root, os, platform) {
  const source = await readFile(join(root, 'core', 'CLAUDE.md'), 'utf8')
  const fragmentPath = join(root, 'os', os, 'claude-fragment.md')
  if (!existsSync(fragmentPath)) {
    throw new RenderError(`fragment OS introuvable: ${fragmentPath}`, 2)
  }
  const fragment = await readFile(fragmentPath, 'utf8')
  const content = renderText(source.replace('{{OS_FRAGMENT}}', fragment), platform.values, {
    source: `CLAUDE.md ${os}`,
  })
  assertNoPlaceholders(content, { source: `CLAUDE.md ${os}` })
  return content
}

/** Inventaire des artefacts demandes : {source, destination, record, buffer}. */
async function collectArtifacts(args, platform) {
  const artifacts = []

  if (args.withClaudeMd) {
    const content = await renderClaudeMd(args.root, args.os, platform)
    artifacts.push({
      kind: 'claudeMd',
      name: 'CLAUDE.md',
      path: 'CLAUDE.md',
      source: join(args.root, 'core', 'CLAUDE.md'),
      destination: join(args.target, 'CLAUDE.md'),
      content,
    })
  }

  if (args.withHooks) {
    for (const name of HOOKS) {
      const source = join(args.root, 'core', 'hooks', name)
      if (!existsSync(source)) continue
      artifacts.push({
        kind: 'hook',
        name,
        path: `hooks/${name}`,
        source,
        destination: join(args.target, 'hooks', name),
        content: await readFile(source),
      })
    }
  }

  if (args.withAgents) {
    const sourceDirectory = join(args.root, 'core', 'agents')
    const names = readdirSync(sourceDirectory)
      .filter((name) => name.endsWith('.md') && name !== 'README.md')
      .sort()
    for (const name of names) {
      const source = join(sourceDirectory, name)
      artifacts.push({
        kind: 'agent',
        name,
        path: `agents/${name}`,
        source,
        destination: join(args.target, 'agents', name),
        content: await readFile(source),
      })
    }
  }

  if (args.withRules) {
    const sourceDirectory = join(args.root, 'core', 'rules')
    const names = readdirSync(sourceDirectory)
      .filter((name) => name.endsWith('.md') && name !== 'README.md')
      .sort()
    for (const name of names) {
      const source = join(sourceDirectory, name)
      artifacts.push({
        kind: 'rule',
        name,
        path: `rules/${name}`,
        source,
        destination: join(args.target, 'rules', name),
        content: await readFile(source),
      })
    }
  }

  if (args.withSkills) {
    const sourceDirectory = join(args.root, 'core', 'skills')
    for (const name of walkFiles(sourceDirectory)) {
      const source = join(sourceDirectory, name)
      artifacts.push({
        kind: 'skill',
        name: `skills/${name}`,
        path: `skills/${name}`,
        source,
        destination: join(args.target, 'skills', name),
        content: await readFile(source),
      })
    }
  }

  return artifacts
}

function classifyArtifacts(artifacts) {
  const drifted = []
  for (const artifact of artifacts) {
    if (!existsSync(artifact.destination)) {
      drifted.push(`${artifact.name}: absent`)
      continue
    }
    const current = readFileSync(artifact.destination)
    const expected = Buffer.isBuffer(artifact.content) ? artifact.content : Buffer.from(artifact.content)
    if (!current.equals(expected)) drifted.push(`${artifact.name}: differe`)
  }
  return drifted
}

/**
 * Cles de settings ecrites par le gestionnaire de plugins natif.
 *
 * Le referentiel reste autoritaire pour les entrees qu'il declare ; les
 * entrees ajoutees apres le deploiement (plugin installe ensuite) sont
 * preservees et compares semantiquement.
 */
const PLUGIN_MANAGED_SETTINGS = ['enabledPlugins', 'extraKnownMarketplaces', 'pluginConfigs']

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value))
}

function readSettingsObject(path) {
  if (!existsSync(path)) return null
  try {
    const value = JSON.parse(readFileSync(path, 'utf8'))
    return isPlainObject(value) ? value : null
  } catch {
    return null
  }
}

function canonicalJson(value) {
  return JSON.stringify(sortValue(value))
}

function mergePreservedPluginSettings(rendered, current) {
  const merged = cloneJson(rendered)
  if (!isPlainObject(current)) return merged
  for (const key of PLUGIN_MANAGED_SETTINGS) {
    if (!isPlainObject(current[key])) continue
    if (!isPlainObject(merged[key])) {
      merged[key] = cloneJson(current[key])
      continue
    }
    for (const [name, value] of Object.entries(current[key])) {
      if (!(name in merged[key])) merged[key][name] = cloneJson(value)
    }
  }
  return merged
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    process.stdout.write(`${usage()}\n`)
    return
  }
  if (!args.target) throw new RenderError('--target est obligatoire', 2)

  const targetFile = join(args.target, 'settings.json')
  const manifestFile = join(args.target, 'settings.deploy-manifest.json')
  const journalFile = join(args.target, JOURNAL_NAME)

  if (args.recover) {
    if (!existsSync(journalFile)) {
      throw new RenderError(`aucun journal de deploiement: ${journalFile}`, 2)
    }
    await recoverFromJournal(args.target, journalFile)
    return
  }
  if (args.restoreAll) {
    await restoreAllFromManifest(args.target, manifestFile)
    return
  }
  if (existsSync(journalFile)) {
    throw new RenderError(
      `deploiement interrompu: journal present (${journalFile}); lancer --recover`,
      2,
    )
  }

  // La restauration ne rend rien : elle s affranchit du contexte de plateforme.
  if (args.restore) {
    assertWithinReal(realpathSync(args.target), targetFile)
    const content = await readFile(args.restore, 'utf8')
    try {
      JSON.parse(content)
    } catch (error) {
      throw new RenderError(`sauvegarde illisible (${args.restore}): ${error.message}`, 2)
    }
    await writeAtomic(targetFile, content)
    try {
      await unlink(manifestFile)
    } catch {
      /* pas de manifeste a retirer */
    }
    process.stdout.write(`restaure: ${targetFile} depuis ${args.restore}\n`)
    return
  }

  if (args.os !== runtimeOs()) {
    throw new RenderError(
      `deploiement refuse : --os ${args.os} ne correspond pas au poste (${runtimeOs()})`,
      2,
    )
  }
  if (args.check && args.apply) throw new RenderError('--check et --apply sont exclusifs', 2)
  const rendered = await renderSettings(args)
  const { platform } = rendered
  const currentSettings = readSettingsObject(targetFile)
  const settingsValue = sortValue(mergePreservedPluginSettings(rendered.value, currentSettings))
  const content = `${JSON.stringify(settingsValue, null, 2)}\n`
  if (normalizePath(platform.claudeDir) !== normalizePath(args.target)) {
    throw new RenderError(
      `cible incoherente : CLAUDE_DIR resolu en ${platform.claudeDir}, --target vaut ${normalizePath(args.target)}. ` +
        'Les hooks et CLAUDE.md doivent pointer vers la cible ; deployer vers ~/.claude ou definir CLAUDE_CONFIG_DIR.',
      2,
    )
  }
  const artifacts = await collectArtifacts(args, platform)

  if (args.check) {
    const drifted = []
    if (!existsSync(targetFile)) drifted.push('settings.json: absent')
    else if (!currentSettings || canonicalJson(currentSettings) !== canonicalJson(settingsValue)) {
      drifted.push('settings.json: differe')
    }
    drifted.push(...classifyArtifacts(artifacts))
    if (drifted.length > 0) {
      throw new RenderError(`derive: ${drifted.join('; ')}`, 1)
    }
    process.stdout.write(`conforme: ${args.target}\n`)
    return
  }

  const settingsDiffers =
    !existsSync(targetFile) ||
    !currentSettings ||
    canonicalJson(currentSettings) !== canonicalJson(settingsValue)
  if (!args.apply) {
    const drifted = classifyArtifacts(artifacts)
    process.stdout.write(
      `simulation: settings.json ${settingsDiffers ? 'serait mis a jour' : 'deja conforme'}\n`,
    )
    for (const line of drifted) process.stdout.write(`simulation: ${line}\n`)
    return
  }

  await mkdir(args.target, { recursive: true })
  const stampValue = stamp()
  const plan = []
  const settingsExisted = existsSync(targetFile)
  const settingsBackupRel = settingsExisted ? `settings.json.bak-${stampValue}` : null
  plan.push({
    rel: 'settings.json',
    absolute: targetFile,
    kind: 'settings',
    name: 'settings.json',
    content,
    existed: settingsExisted,
    backupRel: settingsBackupRel,
  })
  for (const artifact of artifacts) {
    const rel = artifact.path ?? artifact.name
    const existed = existsSync(artifact.destination)
    plan.push({
      rel,
      absolute: artifact.destination,
      kind: artifact.kind,
      name: artifact.name,
      content: artifact.content,
      existed,
      backupRel: existed ? `${rel}.bak-${stampValue}` : null,
    })
  }

  const targetReal = realpathSync(args.target)
  try {
    for (const entry of plan) {
      assertWithinReal(targetReal, entry.absolute)
      if (!entry.backupRel) continue
      entry.backupAbsolute = resolveInside(args.target, entry.backupRel)
      assertWithinReal(targetReal, entry.backupAbsolute)
      await copyFile(entry.absolute, entry.backupAbsolute)
    }

    const installed = plan
      .filter((entry) => entry.kind !== 'settings')
      .map((entry) => ({
        kind: entry.kind,
        name: entry.name,
        path: entry.rel,
        bytes: Buffer.byteLength(entry.content),
        sha256: sha256(entry.content),
        backup: entry.backupRel,
      }))
    const hooks = installed.filter((entry) => entry.kind === 'hook')
    const agents = installed.filter((entry) => entry.kind === 'agent')
    const claudeMd = installed.find((entry) => entry.kind === 'claudeMd') ?? null
    const rules = installed.filter((entry) => entry.kind === 'rule')
    const skills = installed.filter((entry) => entry.kind === 'skill')

    const sourceCommit = (() => {
      try {
        const result = spawnSync('git', ['-C', args.root, 'rev-parse', 'HEAD'], { encoding: 'utf8' })
        return result.status === 0 ? result.stdout.trim() : null
      } catch {
        return null
      }
    })()

    const manifest = {
      version: await readVersion(args.root),
      renderedAt: new Date().toISOString(),
      sourceCommit,
      arch: process.arch,
      nodeVersion: process.version,
      os: args.os,
      profile: args.profile,
      machine: args.machine,
      file: 'settings.json',
      sha256: sha256(content),
      backup: settingsBackupRel,
      provenance: {
        root: args.root,
        sourceCommit,
        arch: process.arch,
        nodeVersion: process.version,
      },
      claudeMd,
      hooks,
      agents,
      rules,
      skills,
      files: [
        {
          path: 'settings.json',
          kind: 'settings',
          bytes: Buffer.byteLength(content),
          sha256: sha256(content),
          backup: settingsBackupRel,
        },
        ...installed.map((entry) => ({
          path: entry.path,
          kind: entry.kind,
          bytes: entry.bytes,
          sha256: entry.sha256,
          backup: entry.backup,
        })),
      ],
    }
    const manifestExisted = existsSync(manifestFile)
    const manifestBackupRel = manifestExisted
      ? `settings.deploy-manifest.json.bak-${stampValue}`
      : null
    plan.push({
      rel: 'settings.deploy-manifest.json',
      absolute: manifestFile,
      kind: 'manifest',
      name: 'settings.deploy-manifest.json',
      content: `${JSON.stringify(manifest, null, 2)}\n`,
      existed: manifestExisted,
      backupRel: manifestBackupRel,
    })
    assertWithinReal(targetReal, manifestFile)
    if (manifestBackupRel) {
      const entry = plan[plan.length - 1]
      entry.backupAbsolute = resolveInside(args.target, manifestBackupRel)
      assertWithinReal(targetReal, entry.backupAbsolute)
      await copyFile(manifestFile, entry.backupAbsolute)
    }

    const journal = {
      version: 1,
      createdAt: new Date().toISOString(),
      target: args.target,
      entries: plan.map((entry) => ({
        path: entry.rel,
        backup: entry.backupRel,
        existed: entry.existed,
      })),
    }
    await writeAtomic(journalFile, `${JSON.stringify(journal, null, 2)}\n`)

    for (const entry of plan) {
      entry.staged = await stageFile(entry.absolute, entry.content)
    }

    // Injection de panne reservee aux tests de rollback (M-10).
    const failAfter = Number.parseInt(
      process.env.CLAUDE_CONFIG_DEPLOY_TEST_FAIL_AFTER ?? '0',
      10,
    )
    let committed = 0
    for (const entry of plan) {
      await commitFile(entry.staged, entry.absolute)
      entry.staged = null
      committed += 1
      if (Number.isFinite(failAfter) && failAfter > 0 && committed >= failAfter) {
        throw new Error('injection de panne apres activation')
      }
    }
    await unlink(journalFile).catch(() => {})
  } catch (error) {
    const errors = await rollback(plan, targetReal)
    await unlink(journalFile).catch(() => {})
    if (errors.length > 0) {
      throw new RenderError(
        `deploiement interrompu; rollback incomplet: ${errors.join('; ')}`,
        2,
      )
    }
    throw new RenderError(`deploiement interrompu, cible restauree: ${error.message}`, 2)
  }

  const artifactCount = plan.filter((entry) => entry.kind !== 'settings' && entry.kind !== 'manifest').length
  process.stdout.write(
    `deploye: ${targetFile}${settingsBackupRel ? ` (sauvegarde ${settingsBackupRel})` : ''}` +
      `${artifactCount > 0 ? ` + ${artifactCount} artefact(s)` : ''}\n`,
  )
}

try {
  await main()
} catch (error) {
  if (error instanceof RenderError) {
    for (const detail of error.details) process.stderr.write(`deploy: conflit ${detail}\n`)
    process.stderr.write(`deploy: ${error.message}\n`)
    process.exit(error.code)
  }
  process.stderr.write(`deploy: ${error.message}\n`)
  process.exit(2)
}
