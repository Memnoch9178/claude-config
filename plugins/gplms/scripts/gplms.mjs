#!/usr/bin/env node
/**
 * GPLMS — Global Project Lifecycle Management System.
 *
 * CLI portable et sans dépendance. Par défaut, les commandes sont en lecture
 * seule ; `--apply` est obligatoire pour écrire. Les chemins d'état suivent
 * XDG/APPDATA et peuvent être surchargés par GPLMS_STATE_HOME,
 * GPLMS_CONFIG_HOME et GPLMS_CACHE_HOME.
 */
import { existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { auditExitCode, auditProject } from './lib/audit.mjs'
import {
  configExport,
  configGet,
  configSet,
  configUnset,
  loadConfig,
  parseValue,
  readConfigImport,
  saveUserConfig,
  validateConfig,
} from './lib/config.mjs'
import { detectProject } from './lib/detect.mjs'
import { applyDocsIndex, applyDocsInit, docsAudit, docsIndexPlan, docsInitPlan } from './lib/docs.mjs'
import { doctor, doctorExitCode } from './lib/doctor.mjs'
import {
  createProjectManifest,
  detachProject,
  manifestSummary,
  readProjectManifest,
  updateProjectManifest,
  writeProjectManifest,
} from './lib/manifest.mjs'
import {
  PLUGIN_ROOT,
  PROJECT_MANIFEST,
  configPath,
  isUnsafeRoot,
  logEvent,
  now,
  pluginVersion,
  readJson,
  statePath,
} from './lib/util.mjs'

function usage() {
  return [
    'usage: node gplms.mjs <commande> [options]',
    '',
    '  detect [--root <dir>] [--json]       détecte racine, type et technologies',
    '  audit [--root <dir>] [--json]        inventaire et constats (lecture seule)',
    '  init [--root <dir>] [--apply]        initialise manifeste et docs',
    '  status [--root <dir>] [--json]       état du projet et du manifeste',
    '  validate [--root <dir>] [--json]     valide manifeste, docs et standards',
    '  docs init|index|audit [--apply]      gère le référentiel ./docs',
    '  config list|get|set|unset|export|import|explain [--apply]',
    '  project detach [--apply --yes]       détache GPLMS du projet (docs préservés)',
    '  lifecycle install|uninstall|status  délègue au helper de cycle de vie',
    '  doctor [--root <dir>] [--json]       diagnostic du plugin et du projet',
    '  version                              version du plugin',
    '',
    'Options communes : --root <dir>, --apply, --json, --yes, --help.',
    'Sans --apply, aucune écriture. Aucun secret n’est lu ni journalisé.',
  ].join('\n')
}

function parse(argv) {
  const options = {
    command: argv[0] ?? null,
    subcommand: null,
    root: null,
    apply: false,
    json: false,
    yes: false,
    key: null,
    value: null,
    file: null,
    source: null,
    scope: 'user',
    rest: [],
    help: false,
  }
  const positional = []
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--root') options.root = argv[(index += 1)] ?? ''
    else if (arg === '--apply') options.apply = true
    else if (arg === '--json') options.json = true
    else if (arg === '--yes') options.yes = true
    else if (arg === '--key') options.key = argv[(index += 1)] ?? ''
    else if (arg === '--value') options.value = argv[(index += 1)] ?? ''
    else if (arg === '--file') options.file = argv[(index += 1)] ?? ''
    else if (arg === '--source') options.source = argv[(index += 1)] ?? ''
    else if (arg === '--scope') options.scope = argv[(index += 1)] ?? ''
    else if (arg === '--help' || arg === '-h') options.help = true
    else if (arg.startsWith('-')) throw new Error(`option inconnue: ${arg}`)
    else positional.push(arg)
  }
  if (positional.length > 0) options.subcommand = positional[0]
  options.rest = positional.slice(1)
  options.root = resolve(options.root || process.cwd())
  return options
}

function output(value, options, human) {
  if (options.json) process.stdout.write(`${JSON.stringify(value, null, 2)}\n`)
  else process.stdout.write(`${human(value)}\n`)
}

function fail(message, code = 2) {
  const error = new Error(message)
  error.exitCode = code
  throw error
}

function guardRoot(root) {
  if (isUnsafeRoot(root)) {
    fail(
      `racine refusée: ${root}. GPLMS n'initialise jamais le répertoire personnel, la racine système ou un parent de HOME.`,
      2,
    )
  }
}

function summarizeDetection(project) {
  return [
    `projet: ${project.name}`,
    `racine: ${project.root}`,
    `classification: ${project.classification}`,
    `type: ${project.type}`,
    `technologies: ${project.technologies.join(', ') || 'aucune détectée'}`,
    `git: ${project.git.repository ? project.git.root : 'absent'}`,
    `docs: ${project.docs.initialized ? `${project.docs.files} fichier(s)` : 'absent'}`,
    `manifeste: ${project.manifest ? project.manifest.id : 'absent'}`,
  ].join('\n')
}

function commandDetect(options) {
  const project = detectProject(options.root)
  output(project, options, summarizeDetection)
  return 0
}

function commandAudit(options) {
  const report = auditProject(options.root)
  output(
    report,
    options,
    (value) =>
      [
        summarizeDetection(value.project),
        `fichiers: ${value.summary.files}`,
        `constats: ${value.findings.length}`,
        ...value.findings.map((item) => `- ${item.severity}: ${item.code} ${item.message}`),
      ].join('\n'),
  )
  return auditExitCode(report)
}

function commandInit(options) {
  const project = detectProject(options.root)
  guardRoot(project.root)
  const existing = readProjectManifest(project.root)
  if (existing.exists) {
    if (!existing.valid) fail(`manifeste existant invalide: ${existing.errors.join('; ')}`)
    return commandStatus(options)
  }
  const docsPlan = docsInitPlan(project)
  const plan = {
    action: options.apply ? 'init' : 'simulate',
    root: project.root,
    manifest: join(project.root, PROJECT_MANIFEST),
    docs: docsPlan.actions,
    skippedDocs: docsPlan.skipped,
  }
  if (!options.apply) {
    output(plan, options, (value) =>
      [
        `simulation: ${value.root}`,
        `manifeste: ${value.manifest}`,
        `docs à créer: ${value.docs.join(', ') || 'aucun'}`,
        value.skippedDocs.length ? `docs préservés: ${value.skippedDocs.join(', ')}` : null,
        'relancer avec --apply pour écrire',
      ]
        .filter(Boolean)
        .join('\n'),
    )
    return 0
  }
  const docs = applyDocsInit(project)
  const manifest = createProjectManifest(project)
  manifest.docs = {
    initialized: true,
    index: 'docs/INDEX.md',
    generatedAt: now(),
  }
  writeProjectManifest(project.root, manifest)
  logEvent({ command: 'init', root: project.root, id: manifest.id })
  output(
    { ...plan, action: 'initialized', id: manifest.id, manifest, docs: docs.actions },
    options,
    (value) =>
      [
        `initialisé: ${value.root}`,
        `manifeste: ${value.manifest}`,
        `docs créés: ${value.docs.join(', ') || 'aucun'}`,
      ].join('\n'),
  )
  return 0
}

function commandStatus(options) {
  const project = detectProject(options.root)
  const manifest = manifestSummary(project.root)
  const config = loadConfig(project.root)
  const status = {
    project: {
      root: project.root,
      name: project.name,
      classification: project.classification,
      type: project.type,
      technologies: project.technologies,
    },
    manifest,
    docs: project.docs,
    config: {
      file: config.sources.userFile,
      projectFile: config.sources.projectFile,
      enabled: config.config.enabled,
    },
  }
  output(
    status,
    options,
    (value) =>
      [
        summarizeDetection({ ...project, manifest: value.manifest.manifest }),
        `config: ${value.config.file}`,
      ].join('\n'),
  )
  return manifest.valid || !manifest.exists ? 0 : 1
}

function commandValidate(options) {
  const project = detectProject(options.root)
  const manifest = readProjectManifest(project.root)
  const docs = docsAudit(project)
  const audit = auditProject(project.root)
  const findings = [
    ...manifest.errors.map((message) => ({ code: 'manifest.invalid', severity: 'error', message })),
    ...docs.findings,
    ...audit.findings,
  ]
  const errors = findings.filter((item) => item.severity === 'error').length
  const warnings = findings.filter((item) => item.severity === 'warning').length
  const report = {
    ok: errors === 0,
    project: { root: project.root, name: project.name },
    manifest: { exists: manifest.exists, valid: manifest.valid, errors: manifest.errors },
    docs: { documents: docs.documents, findings: docs.findings },
    findings,
    summary: { errors, warnings, ok: findings.length - errors - warnings },
  }
  output(
    report,
    options,
    (value) =>
      [
        `${value.ok ? 'ok' : 'échec'}: ${value.project.root}`,
        `manifeste: ${value.manifest.valid ? 'valide' : 'absent/invalide'}`,
        `constats: ${value.summary.errors} erreur(s), ${value.summary.warnings} avertissement(s)`,
        ...value.findings.map((item) => `- ${item.severity}: ${item.code} ${item.message}`),
      ].join('\n'),
  )
  return errors > 0 ? 1 : 0
}

function commandDocs(options) {
  const project = detectProject(options.root)
  const action = options.subcommand ?? 'audit'
  if (action === 'init') {
    const plan = docsInitPlan(project)
    if (!options.apply) {
      output(
        { action: 'simulate', root: plan.root, create: plan.actions, skipped: plan.skipped },
        options,
        (value) => `simulation: docs à créer: ${value.create.join(', ') || 'aucun'}`,
      )
      return 0
    }
    guardRoot(project.root)
    const applied = applyDocsInit(project)
    if (project.manifest) {
      updateProjectManifest(project.root, {
        docs: { initialized: true, index: 'docs/INDEX.md', generatedAt: now() },
      })
    }
    logEvent({ command: 'docs.init', root: project.root })
    output(
      { action: 'initialized', root: applied.root, created: applied.actions },
      options,
      (value) => `docs initialisés: ${value.created.join(', ') || 'aucun'}`,
    )
    return 0
  }
  if (action === 'index') {
    const plan = docsIndexPlan(project)
    if (!options.apply) {
      output(
        { action: 'simulate', path: plan.path, entries: plan.entries, changed: plan.changed },
        options,
        (value) => `simulation: ${value.path} (${value.entries.length} entrées)`,
      )
      return 0
    }
    guardRoot(project.root)
    applyDocsIndex(project)
    if (project.manifest) {
      updateProjectManifest(project.root, {
        docs: { initialized: true, index: 'docs/INDEX.md', generatedAt: now() },
      })
    }
    logEvent({ command: 'docs.index', root: project.root })
    output(
      { action: 'indexed', path: plan.path, entries: plan.entries.length },
      options,
      (value) => `index généré: ${value.path} (${value.entries} entrées)`,
    )
    return 0
  }
  if (action === 'audit') {
    const report = docsAudit(project)
    output(
      report,
      options,
      (value) =>
        [
          `documents: ${value.documents}`,
          `constats: ${value.findings.length}`,
          ...value.findings.map((item) => `- ${item.severity}: ${item.code} ${item.message}`),
        ].join('\n'),
    )
    return report.findings.some((item) => item.severity === 'error') ? 1 : 0
  }
  fail(`docs: action inconnue: ${action}`)
}

function commandConfig(options) {
  const action = options.subcommand ?? 'list'
  if (action === 'list') {
    const data = configExport(options.root)
    output(
      { config: data.config, files: data.sources },
      options,
      (value) =>
        [
          `config utilisateur: ${value.files.userFile}`,
          `config projet: ${value.files.projectFile ?? 'aucune'}`,
          JSON.stringify(value.config, null, 2),
        ].join('\n'),
    )
    return 0
  }
  if (action === 'get') {
    const key = options.key || options.rest[0]
    if (!key) fail('config get exige une clé')
    const result = configGet(options.root, key)
    output(result, options, (value) => `${value.key}=${JSON.stringify(value.value)} (${value.source})`)
    return 0
  }
  if (action === 'set') {
    const key = options.key || options.rest[0]
    const raw = options.value ?? options.rest[1]
    if (!key || raw === undefined) fail('config set exige une clé et une valeur')
    const result = configSet(options.root, key, parseValue(raw))
    logEvent({ command: 'config.set', key })
    output(result, options, (value) => `${value.key} enregistré dans ${value.file}`)
    return 0
  }
  if (action === 'unset') {
    const key = options.key || options.rest[0]
    if (!key) fail('config unset exige une clé')
    const result = configUnset(options.root, key)
    logEvent({ command: 'config.unset', key })
    output(result, options, (value) => `${value.key} retiré de ${value.file}`)
    return 0
  }
  if (action === 'export') {
    const data = configExport(options.root)
    output(data, options, (value) => JSON.stringify(value.config, null, 2))
    return 0
  }
  if (action === 'import') {
    const imported = readConfigImport(options.file)
    if (!options.apply) {
      output(
        { action: 'simulate', imported, valid: validateConfig(imported) },
        options,
        () => 'simulation: configuration valide ; relancer avec --apply pour écrire',
      )
      return 0
    }
    saveUserConfig(imported)
    logEvent({ command: 'config.import' })
    output({ action: 'imported', file: configPath('config.json') }, options, (value) => `importé: ${value.file}`)
    return 0
  }
  if (action === 'explain') {
    const key = options.key || options.rest[0]
    const data = configExport(options.root)
    const result = configGet(options.root, key)
    output(
      { ...result, sources: { default: data.sources.defaults, user: data.sources.user, project: data.sources.project } },
      options,
      (value) => `${value.key ?? 'toute la configuration'}: ${value.source}\n${JSON.stringify(value.value, null, 2)}`,
    )
    return 0
  }
  fail(`config: action inconnue: ${action}`)
}

function commandProject(options) {
  const action = options.subcommand ?? 'status'
  if (action !== 'detach') fail(`project: action inconnue: ${action}`)
  const project = detectProject(options.root)
  guardRoot(project.root)
  const manifest = readProjectManifest(project.root)
  if (!manifest.exists) {
    output({ ok: true, action: 'absent', root: project.root }, options, () => 'aucun manifeste GPLMS')
    return 0
  }
  if (!options.apply) {
    output(
      { action: 'simulate', manifest: manifest.path, removes: [manifest.path] },
      options,
      () => `simulation: retirer ${manifest.path} (docs et code préservés)`,
    )
    return 0
  }
  if (!options.yes) fail('project detach --apply exige --yes')
  detachProject(project.root)
  logEvent({ command: 'project.detach', root: project.root })
  output({ ok: true, action: 'detached', root: project.root }, options, () => 'projet détaché; docs et code préservés')
  return 0
}

function commandLifecycle(options) {
  const args = [join(PLUGIN_ROOT, 'scripts', 'lifecycle.mjs'), options.subcommand ?? 'status', ...options.rest]
  if (options.source) args.push('--source', options.source)
  if (options.scope) args.push('--scope', options.scope)
  if (options.json) args.push('--json')
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' })
  return result.status ?? 1
}

function commandDoctor(options) {
  const report = doctor(options.root)
  output(
    report,
    options,
    (value) =>
      [
        `${value.ok ? 'ok' : 'échec'}: ${value.summary.errors} erreur(s), ${value.summary.warnings} avertissement(s)`,
        ...value.checks.map((item) => `- ${item.level}: ${item.id} ${item.message}`),
      ].join('\n'),
  )
  return doctorExitCode(report)
}

function main() {
  let options
  try {
    options = parse(process.argv.slice(2))
    if (options.help || !options.command) {
      process.stdout.write(`${usage()}\n`)
      return options.help ? 0 : 2
    }
    switch (options.command) {
      case 'detect':
        return commandDetect(options)
      case 'audit':
        return commandAudit(options)
      case 'init':
        return commandInit(options)
      case 'status':
        return commandStatus(options)
      case 'validate':
        return commandValidate(options)
      case 'docs':
        return commandDocs(options)
      case 'config':
        return commandConfig(options)
      case 'project':
        return commandProject(options)
      case 'lifecycle':
        return commandLifecycle(options)
      case 'doctor':
        return commandDoctor(options)
      case 'version':
        process.stdout.write(`${pluginVersion()}\n`)
        return 0
      case 'help':
        process.stdout.write(`${usage()}\n`)
        return 0
      default:
        fail(`commande inconnue: ${options.command}`)
    }
  } catch (error) {
    process.stderr.write(`gplms: ${error.message}\n`)
    return error.exitCode ?? 2
  }
}

process.exit(main())
