import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { detectProject } from './detect.mjs'
import { manifestSummary } from './manifest.mjs'
import { PLUGIN_ROOT, configHome, stateHome } from './util.mjs'

function check(id, level, message, detail = null) {
  return { id, level, message, detail }
}

function readJsonSafe(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

function claudeVersion() {
  const command = process.env.CLAUDE_BIN || 'claude'
  try {
    const result = spawnSync(command, ['--version'], { encoding: 'utf8', timeout: 8000 })
    return result.status === 0 ? result.stdout.trim() : null
  } catch {
    return null
  }
}

export function doctor(projectStart = process.cwd()) {
  const checks = []
  const major = Number.parseInt(process.versions.node.split('.')[0], 10)
  checks.push(
    major >= 20
      ? check('node.version', 'ok', `Node ${process.versions.node}`)
      : check('node.version', 'error', `Node ${process.versions.node} ; 20+ requis`),
  )

  const claude = claudeVersion()
  checks.push(
    claude
      ? check('claude.cli', 'ok', `Claude Code ${claude}`)
      : check('claude.cli', 'warning', 'Claude Code absent du PATH (CLAUDE_BIN non défini)'),
  )

  const plugin = readJsonSafe(join(PLUGIN_ROOT, '.claude-plugin', 'plugin.json'))
  checks.push(
    plugin && plugin.name === 'gplms' && plugin.version
      ? check('plugin.manifest', 'ok', `plugin gplms v${plugin.version}`)
      : check('plugin.manifest', 'error', 'plugin.json absent ou invalide'),
  )

  const marketplace = readJsonSafe(
    join(PLUGIN_ROOT, '..', '..', '.claude-plugin', 'marketplace.json'),
  )
  const entry = marketplace?.plugins?.find((item) => item.name === 'gplms')
  checks.push(
    marketplace && entry
      ? check('marketplace.manifest', 'ok', `marketplace ${marketplace.name} → gplms`)
      : check('marketplace.manifest', 'warning', 'marketplace claude-config sans entrée gplms'),
  )

  const hookPath = join(PLUGIN_ROOT, 'hooks', 'hooks.json')
  const hooks = readJsonSafe(hookPath)
  checks.push(
    hooks && hooks.hooks
      ? check('hooks.manifest', 'ok', 'hooks.json valide')
      : check('hooks.manifest', 'warning', 'hooks.json absent ou invalide'),
  )

  const counts = {
    skills: existsSync(join(PLUGIN_ROOT, 'skills')) ? readdirSync(join(PLUGIN_ROOT, 'skills')).length : 0,
    agents: existsSync(join(PLUGIN_ROOT, 'agents'))
      ? readdirSync(join(PLUGIN_ROOT, 'agents')).filter((name) => name.endsWith('.md')).length
      : 0,
    commands: existsSync(join(PLUGIN_ROOT, 'commands'))
      ? readdirSync(join(PLUGIN_ROOT, 'commands')).filter((name) => name.endsWith('.md')).length
      : 0,
  }
  checks.push(
    counts.skills > 0 && counts.agents > 0 && counts.commands > 0
      ? check('plugin.components', 'ok', `${counts.skills} skills, ${counts.agents} agents, ${counts.commands} commandes`)
      : check('plugin.components', 'error', 'composants du plugin incomplets'),
  )

  for (const [id, path] of [
    ['state.path', stateHome()],
    ['config.path', configHome()],
  ]) {
    const parent = dirname(path)
    checks.push(
      existsSync(path) || existsSync(parent)
        ? check(id, 'ok', path)
        : check(id, 'info', `${path} sera créé à la première écriture`),
    )
  }

  const project = detectProject(projectStart)
  const manifest = manifestSummary(project.root)
  checks.push(
    project.unsafeRoot
      ? check('project.root', 'error', `racine refusée: ${project.root}`)
      : check('project.root', 'ok', project.root),
  )
  checks.push(
    manifest.valid
      ? check('project.manifest', 'ok', `projet géré: ${project.name}`)
      : manifest.exists
        ? check('project.manifest', 'warning', `manifeste invalide: ${manifest.errors.join('; ')}`)
        : check('project.manifest', 'info', 'projet non initialisé (gplms init)'),
  )

  const errors = checks.filter((item) => item.level === 'error').length
  const warnings = checks.filter((item) => item.level === 'warning').length
  return {
    ok: errors === 0,
    project: {
      root: project.root,
      name: project.name,
      classification: project.classification,
      type: project.type,
      technologies: project.technologies,
    },
    counts,
    checks,
    summary: { errors, warnings, ok: checks.length - errors - warnings },
  }
}

export function doctorExitCode(report) {
  if (report.summary.errors > 0) return 2
  if (report.summary.warnings > 0) return 1
  return 0
}
