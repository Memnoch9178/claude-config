/**
 * Evaluations pures du diagnostic `doctor`.
 *
 * `evaluateChecks(facts)` ne lit ni le disque ni l'environnement : toutes les
 * observations sont injectees. `summarize(checks)` produit les compteurs et
 * le verdict utilises par le CLI.
 */

const DEEPSEEK_URL = 'https://api.deepseek.com/anthropic'
const BROAD_RULE = /^(?:Bash\((?:git|gh|grep|node|npm|python|py|pnpm|bash|sh|powershell|pwsh) \*\)|Bash\(\*\)|PowerShell\(\*\)|PowerShell\((?:git|gh|grep|node|npm) \*\))$/i

function versionParts(value) {
  return String(value ?? '')
    .replace(/^v/i, '')
    .split('.')
    .map((part) => {
      const number = Number.parseInt(part, 10)
      return Number.isFinite(number) ? number : 0
    })
}

export function compareVersions(left, right) {
  const a = versionParts(left)
  const b = versionParts(right)
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const delta = (a[index] ?? 0) - (b[index] ?? 0)
    if (delta !== 0) return delta < 0 ? -1 : 1
  }
  return 0
}

function normalizeUrl(value) {
  return String(value ?? '').replace(/\/+$/, '')
}

function isForeignUserPath(value) {
  return /^[A-Za-z]:[\\/]Users[\\/]/i.test(value) || /^\/home\/[^/]+/i.test(value)
}

export function evaluateChecks(facts) {
  const checks = []
  const add = (id, severity, message, evidence) => {
    checks.push(evidence === undefined ? { id, severity, message } : { id, severity, message, evidence })
  }

  add('platform', 'info', `${facts.os} ${facts.distro?.versionId ?? ''} ${facts.arch ?? ''}`.trim())

  if (!facts.node?.available) {
    add('node.version', 'error', 'Node.js introuvable')
    add('node.provider', 'error', 'aucun Node.js installe')
  } else {
    add('node.version', 'ok', String(facts.node.version))
    const nodePackage = facts.nodeProvider?.nodePackage ?? ''
    const npmPackage = facts.nodeProvider?.npmPackage ?? ''
    if (nodePackage && npmPackage && /nodesource/i.test(nodePackage)) {
      add('node.provider', 'error', 'nodejs NodeSource et npm Debian coexistent : installer npm via NodeSource ou retirer npm Debian')
    } else if (nodePackage && !npmPackage && /nodesource/i.test(nodePackage)) {
      add('node.provider', 'ok', 'npm fourni par NodeSource')
    } else if (nodePackage && !npmPackage) {
      add('node.provider', 'warning', 'npm absent du gestionnaire de paquets ; verifier que node fournit npm')
    } else if (!nodePackage && !npmPackage) {
      add('node.provider', 'info', 'fournisseur Node non determine (dpkg absent ou paquet non suivi)')
    } else {
      add('node.provider', 'ok', 'fournisseurs coherents')
    }
  }

  if (!facts.python?.available) {
    add('python.deps', 'warning', 'python3 introuvable ; l etape schemas sera indisponible')
  } else if (!facts.python.hasYaml || !facts.python.hasJsonschema) {
    add('python.deps', 'warning', `dependances Python absentes (${facts.python.interpreter}) ; creer .venv ou definir CLAUDE_CONFIG_PYTHON`)
  } else {
    add('python.deps', 'ok', `${facts.python.version} (${facts.python.interpreter})`)
  }

  add('git', facts.git?.available ? 'ok' : 'warning', facts.git?.version ?? 'git introuvable')
  add('gh', 'info', facts.gh?.available ? facts.gh.version : 'gh introuvable (facultatif)')

  if (!facts.claude?.available) {
    add('claude.version', 'warning', 'Claude Code introuvable')
  } else {
    const version = facts.claude.version
    if (facts.claude.minVersion && compareVersions(version, facts.claude.minVersion) < 0) {
      add('claude.version', 'error', `${version} < minimum ${facts.claude.minVersion}`)
    } else if (facts.claude.verifiedVersion && version !== facts.claude.verifiedVersion) {
      add('claude.version', 'warning', `observe ${version}, manifeste verifie avec ${facts.claude.verifiedVersion}`)
    } else {
      add('claude.version', 'ok', version)
    }
  }

  const env = facts.config?.env ?? {}
  if (normalizeUrl(env.baseUrl) !== DEEPSEEK_URL) {
    add('provider.deepseek', 'error', `ANTHROPIC_BASE_URL=${env.baseUrl ?? '(absent)'} ; attendu ${DEEPSEEK_URL}`)
  } else if (!env.model) {
    add('provider.deepseek', 'error', 'ANTHROPIC_MODEL absent')
  } else if (Array.isArray(facts.config?.models) && !facts.config.models.includes(env.model.replace(/\[[^\]]+\]$/, ''))) {
    add('provider.deepseek', 'warning', `modele ${env.model} absent du catalogue`)
  } else {
    add('provider.deepseek', 'ok', `${env.model} via DeepSeek`)
  }
  if (env.apiKeyPresent) {
    add('provider.anthropic-key', 'warning', 'ANTHROPIC_API_KEY present : risque de basculement hors DeepSeek')
  }
  if (env.authPresent) {
    add('provider.auth', 'info', 'jeton d authentification present (valeur non lue)')
  }

  const mode = facts.config?.defaultMode
  if (mode === 'bypassPermissions') {
    add('permissions.mode', 'error', 'bypassPermissions interdit')
  } else if (mode !== 'acceptEdits') {
    add('permissions.mode', 'warning', `defaultMode=${mode ?? '(absent)'} ; cible acceptEdits`)
  } else {
    add('permissions.mode', 'ok', 'acceptEdits')
  }

  const broad = (facts.config?.allow ?? []).filter((rule) => BROAD_RULE.test(rule))
  if (broad.length) {
    add('permissions.broadAllow', 'warning', `regles larges: ${broad.join(', ')}`)
  } else {
    add('permissions.broadAllow', 'ok', 'aucune regle d execution generique')
  }

  const directories = facts.config?.additionalDirectories ?? []
  const foreignDirectories = directories.filter(isForeignUserPath)
  if (foreignDirectories.length) {
    add('permissions.additionalDirectories', 'warning', `chemins utilisateur en dur: ${foreignDirectories.join(', ')}`)
  } else {
    add('permissions.additionalDirectories', 'ok', 'aucun chemin utilisateur en dur')
  }

  if (facts.repo?.hardcodedPaths?.length) {
    add('paths.hardcoded', 'warning', `${facts.repo.hardcodedPaths.length} occurrence(s) de chemin utilisateur`, facts.repo.hardcodedPaths.slice(0, 10))
  } else {
    add('paths.hardcoded', 'ok', 'aucun chemin utilisateur dans les sources')
  }

  const servers = facts.repo?.mcpServers ?? []
  const unverified = servers.filter((server) => server.enabled && server.trust === 'unverified')
  if (unverified.length) {
    add('mcp.trust', 'warning', `serveurs non verifies actives: ${unverified.map((server) => server.id).join(', ')}`)
  } else {
    add('mcp.trust', 'ok', 'aucun serveur non verifie active')
  }
  const unpinned = servers.filter((server) => server.enabled && (server.args ?? []).some((arg) => /@latest$/.test(arg)))
  if (unpinned.length) {
    add('mcp.pinning', 'warning', `serveurs non epingles: ${unpinned.map((server) => server.id).join(', ')}`)
  } else {
    add('mcp.pinning', 'ok', 'serveurs epingles ou desactives')
  }

  const hooks = facts.config?.hooks ?? []
  const brokenHooks = hooks.filter((hook) => !hook.exists || /^[A-Za-z]:[\\/]Users[\\/]/.test(hook.command))
  if (brokenHooks.length) {
    add('hooks.registration', 'error', `${brokenHooks.length} hook(s) absent(s) ou chemin etranger`, brokenHooks)
  } else if (!hooks.length) {
    add('hooks.registration', 'warning', 'aucun hook enregistre')
  } else {
    add('hooks.registration', 'ok', `${hooks.length} hook(s) enregistre(s)`)
  }

  const observer = facts.repo?.taskObserver ?? {}
  if (!observer.rootExists) {
    add('taskObserver.root', 'warning', 'espace Task-observer absent')
  } else {
    add('taskObserver.root', 'ok', `v${observer.version ?? '?'} — ${observer.openObservations ?? 0} observation(s) ouverte(s)`)
  }

  const manifest = facts.deployManifest ?? {}
  if (!manifest.exists) {
    add('deploy.drift', 'warning', 'aucun manifeste de deploiement')
  } else if (manifest.version !== facts.repo?.version) {
    add('deploy.drift', 'warning', `deploye ${manifest.version}, depot ${facts.repo?.version}`)
  } else {
    add('deploy.drift', 'ok', `deploiement ${manifest.version} aligne`)
  }

  return checks
}

export function summarize(checks) {
  const errors = checks.filter((check) => check.severity === 'error').length
  const warnings = checks.filter((check) => check.severity === 'warning').length
  return { errors, warnings, ok: errors === 0 && warnings === 0, checks }
}
