(() => {
  'use strict'

  const DATA = window.__CC_DATA__
  const BRIDGE = window.__CC_BRIDGE__ ?? null
  const APP = document.getElementById('app')
  const TOAST = document.getElementById('toast')
  const MODAL = document.getElementById('modal-root')
  if (!DATA || !APP) {
    if (APP) APP.textContent = 'Données claude-config indisponibles.'
    return
  }

  const SUPPORTS_FS = typeof window.showDirectoryPicker === 'function'
  const SECRET_NAMES = new Set([
    'ANTHROPIC_AUTH_TOKEN',
    'ANTHROPIC_API_KEY',
    'DEEPSEEK_API_KEY',
    'GITHUB_TOKEN',
    'GH_TOKEN',
    'NPM_TOKEN',
  ])

  const NAV = [
    ['dashboard', 'Tableau de bord', 'grid'],
    ['config', 'Configuration', 'sliders'],
    ['artifacts', 'Artefacts', 'layers'],
    ['catalog', 'Catalogue', 'book'],
    ['plugins', 'Plugins', 'plug'],
    ['deploy', 'Déploiement', 'upload'],
    ['operations', 'Opérations CLI', 'terminal'],
    ['supervision', 'Supervision', 'activity'],
    ['maintenance', 'Maintenance', 'wrench'],
    ['about', 'À propos', 'info'],
  ]

  const NAV_GROUPS = [
    {
      id: 'overview',
      icon: 'grid',
      fr: 'Pilotage',
      en: 'Overview',
      sections: [{ fr: 'Vue d’ensemble', en: 'Overview', items: ['dashboard'] }],
    },
    {
      id: 'configuration',
      icon: 'sliders',
      fr: 'Configuration',
      en: 'Configuration',
      sections: [
        { fr: 'Réglages', en: 'Settings', items: ['config'] },
        { fr: 'Sorties', en: 'Outputs', items: ['artifacts'] },
      ],
    },
    {
      id: 'resources',
      icon: 'book',
      fr: 'Ressources',
      en: 'Resources',
      sections: [
        { fr: 'Référentiel', en: 'Reference', items: ['catalog'] },
        { fr: 'Écosystème', en: 'Ecosystem', items: ['plugins'] },
      ],
    },
    {
      id: 'operations',
      icon: 'terminal',
      fr: 'Exploitation',
      en: 'Operations',
      sections: [
        { fr: 'Livraison', en: 'Delivery', items: ['deploy'] },
        { fr: 'Contrôle', en: 'Control', items: ['operations', 'supervision'] },
      ],
    },
    {
      id: 'system',
      icon: 'wrench',
      fr: 'Système',
      en: 'System',
      sections: [
        { fr: 'Entretien', en: 'Upkeep', items: ['maintenance'] },
        { fr: 'Informations', en: 'Information', items: ['about'] },
      ],
    },
  ]

  const groupItems = (group) => (group.sections ?? []).flatMap((section) => section.items)

  const NAV_EN = {
    dashboard: 'Dashboard',
    config: 'Configuration',
    artifacts: 'Artifacts',
    catalog: 'Catalog',
    plugins: 'Plugins',
    deploy: 'Deployment',
    operations: 'CLI operations',
    supervision: 'Supervision',
    maintenance: 'Maintenance',
    about: 'About',
  }

  const ROUTE_TEXT = {
    fr: {
      dashboard: ['Tableau de bord', 'Vue d’ensemble de la configuration et de la cible.'],
      config: ['Configuration', 'Couches, contexte, fusion et sorties.'],
      artifacts: ['Artefacts', 'Fichiers générés et export.'],
      catalog: ['Catalogue', 'Règles, agents, skills, hooks, MCP et modèles.'],
      plugins: ['Plugins et marketplaces', 'Instantané de l’inventaire local.'],
      deploy: ['Déploiement', 'Cible, diff, sauvegarde et écriture.'],
      operations: ['Opérations CLI', 'Pont local vers la CLI du dépôt.'],
      supervision: ['Supervision', 'Santé, file, modèles, MCP et sauvegardes en lecture seule.'],
      maintenance: ['Maintenance', 'Manifeste, sauvegardes et désinstallation.'],
      about: ['À propos', 'Installation, sécurité et capacités.'],
    },
    en: {
      dashboard: ['Dashboard', 'Configuration and target overview.'],
      config: ['Configuration', 'Layers, context, merge and outputs.'],
      artifacts: ['Artifacts', 'Generated files and export.'],
      catalog: ['Catalog', 'Rules, agents, skills, hooks, MCP and models.'],
      plugins: ['Plugins and marketplaces', 'Local inventory snapshot.'],
      deploy: ['Deployment', 'Target, diff, backup and write.'],
      operations: ['CLI operations', 'Local bridge to the repository CLI.'],
      supervision: ['Supervision', 'Health, queue, models, MCP and backups, read-only.'],
      maintenance: ['Maintenance', 'Manifest, backups and uninstall.'],
      about: ['About', 'Installation, security and capabilities.'],
    },
  }

  function detectOs() {
    const platform = (
      navigator.userAgentData?.platform ||
      navigator.platform ||
      ''
    ).toLowerCase()
    return platform.includes('win') ? 'windows' : 'linux'
  }

  function defaultContext(os) {
    const home = os === 'windows' ? 'C:/Users/user' : '/home/user'
    return {
      home,
      claudeDir: `${home}/.claude`,
      repoRoot: os === 'windows' ? 'C:/claude-config' : '/opt/claude-config',
      projectsRoot: home,
      tempDir: os === 'windows' ? `${home}/AppData/Local/Temp` : '/tmp',
      nodeExe: os === 'windows' ? 'node.exe' : 'node',
      python: os === 'windows' ? 'py' : 'python3',
      bashExe: os === 'windows' ? 'C:/Program Files/Git/bin/bash.exe' : '/bin/bash',
      arch: 'x64',
      workspace: `${home}/.claude/task-observer`,
    }
  }

  function currentRoute() {
    const raw = location.hash.replace(/^#\/?/, '')
    return NAV.some(([id]) => id === raw) ? raw : 'dashboard'
  }

  const initialOs = detectOs()
  const state = {
    route: currentRoute(),
    navQuery: '',
    theme: localStorage.getItem('claude-config-ui-theme') || 'dark',
    lang: (() => {
      const requested = new URLSearchParams(location.search).get('lang')
      if (requested === 'en' || requested === 'fr') return requested
      return localStorage.getItem('claude-config-ui-lang') || 'fr'
    })(),
    os: initialOs,
    profile: 'developer',
    machine: '',
    context: defaultContext(initialOs),
    contextTouched: false,
    layerTab: 'base',
    drafts: {
      base: clone(DATA.settings.base),
      profiles: clone(DATA.settings.profiles),
      os: clone(DATA.settings.os),
      machines: clone(DATA.settings.machines),
    },
    toggles: { claudeMd: true, hooks: true, agents: true, rules: true, skills: true },
    density: localStorage.getItem('claude-config-ui-density') || 'comfortable',
    recent: readRecentRoutes(),
    lastRecordedRoute: null,
    catalogDraft: clone(DATA.catalog),
    catalogTab: 'rules',
    catalogSearch: '',
    pluginFilter: 'all',
    pluginSearch: '',
    project: BRIDGE?.project ?? null,
    target: null,
    targetName: null,
    targetFiles: new Map(),
    targetManifest: null,
    targetSettings: null,
    backups: [],
    busy: false,
    restoreOnUninstall: false,
    bridgeHealth: null,
    bridgeError: null,
    lastHealthAt: null,
    refreshing: false,
    gPending: false,
    bridgeBusy: false,
    bridgeResult: null,
    supervisor: null,
    supervisorBusy: false,
    supervisorRequested: false,
    modalReturnFocus: null,
  }

  function label(id) {
    return state.lang === 'en' ? NAV_EN[id] ?? id : NAV.find(([key]) => key === id)?.[1] ?? id
  }

  function tr(french, english) {
    return state.lang === 'en' ? english : french
  }

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  }

  function safeUrl(value) {
    try {
      const url = new URL(value)
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '#'
    } catch {
      return '#'
    }
  }

  function containsSecret(value) {
    const text = String(value ?? '')
    for (const name of SECRET_NAMES) {
      if (text.includes(name)) return true
    }
    return /\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16})\b/.test(text)
  }

  function bytes(value) {
    const length =
      typeof value === 'number' ? value : new TextEncoder().encode(String(value ?? '')).length
    if (length < 1024) return `${length} o`
    if (length < 1024 * 1024) return `${(length / 1024).toFixed(1)} Ko`
    return `${(length / 1024 / 1024).toFixed(2)} Mo`
  }

  function when(value) {
    if (!value) return '—'
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('fr-FR')
  }

  function manifestFiles(manifest) {
    return Array.isArray(manifest?.files) ? manifest.files : []
  }

  function icon(name) {
    const paths = {
      grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
      sliders: '<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h7M15 18h5"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="13" cy="18" r="2"/>',
      layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',
      book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>',
      plug: '<path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0V8ZM12 16v5"/>',
      upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 20h16"/>',
      wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2-2 2.5-2.5Z"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
      moon: '<path d="M21 12.8A8.5 8.5 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z"/>',
      folder: '<path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z"/>',
      download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 21h16"/>',
      check: '<path d="m4 12 5 5L20 6"/>',
      alert: '<path d="M12 3 2 21h20L12 3Z"/><path d="M12 9v5M12 17h.01"/>',
      trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
      refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
      play: '<path d="m8 5 11 7-11 7V5Z"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
      x: '<path d="M6 6l12 12M18 6 6 18"/>',
      copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
      external: '<path d="M14 3h7v7M10 14 21 3"/><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>',
      terminal: '<path d="m4 6 6 6-6 6M13 18h7"/>',
      activity: '<path d="M3 12h4l2-7 4 14 2-7h6"/>',
      menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
      chevron: '<path d="m9 6 6 6-6 6"/>',
      command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6Z"/>',
      spark: '<path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z"/><path d="M19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z"/>',
      rows: '<path d="M4 6h16M4 12h16M4 18h16"/>',
      arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
      bolt: '<path d="m13 2-9 12h7l-1 8 9-12h-7l1-8Z"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      shield: '<path d="M12 3 5 6v5c0 4 3 7 7 9 4-2 7-5 7-9V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
    }
    return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? paths.info}</svg>`
  }

  function toast(message, type = '') {
    TOAST.textContent = message
    TOAST.className = `toast show ${type}`
    clearTimeout(toast._timer)
    toast._timer = setTimeout(() => {
      TOAST.className = 'toast'
    }, 4200)
  }

  function download(name, content, mime = 'application/octet-stream') {
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = name
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text)
      toast('Copié dans le presse-papiers.', 'ok')
      return true
    } catch {
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.left = '-9999px'
      document.body.appendChild(area)
      area.select()
      try {
        const copied = document.execCommand('copy')
        toast(copied ? 'Copié dans le presse-papiers.' : 'Copie impossible.', copied ? 'ok' : 'err')
        return copied
      } catch {
        toast('Copie impossible dans ce contexte.', 'err')
        return false
      } finally {
        area.remove()
      }
    }
  }

  function diagnosticsPayload() {
    const settings = settingsResult()
    const bridgeTarget = state.bridgeHealth?.target ?? null
    return {
      version: DATA.meta.version,
      generatedAt: new Date().toISOString(),
      profile: state.profile,
      os: state.os,
      machine: state.machine || null,
      project: state.project ?? null,
      target: state.targetName ?? bridgeTarget,
      targetMode: state.target ? 'filesystem' : bridgeTarget ? 'bridge' : null,
      bridge: state.bridgeHealth
        ? {
            version: state.bridgeHealth.version,
            target: state.bridgeHealth.target,
            project: state.bridgeHealth.project,
          }
        : null,
      diagnostics: settings.diagnostics ?? [],
      errors: settings.errors ?? [],
      warnings: settings.warnings ?? [],
    }
  }

  function toggleDensity() {
    state.density = state.density === 'compact' ? 'comfortable' : 'compact'
    localStorage.setItem('claude-config-ui-density', state.density)
    render()
    toast(state.density === 'compact' ? 'Densité compacte.' : 'Densité confortable.', 'ok')
  }

  function shortcutsDialog() {
    const rows = [
      ['Ctrl K', tr('Palette de commandes', 'Command palette')],
      ['?', tr('Raccourcis clavier', 'Keyboard shortcuts')],
      ['g puis d', tr('Tableau de bord', 'Dashboard')],
      ['g puis c', tr('Configuration', 'Configuration')],
      ['g puis a', tr('Artefacts', 'Artifacts')],
      ['g puis p', tr('Plugins', 'Plugins')],
      ['g puis o', tr('Opérations CLI', 'CLI operations')],
      ['r', tr('Actualiser', 'Refresh')],
      ['t', tr('Thème clair / sombre', 'Light / dark theme')],
      ['l', tr('Langue FR / EN', 'FR / EN language')],
      ['Esc', tr('Fermer une couche', 'Close an overlay')],
    ]
    rememberFocus()
    const thenLabel = tr('puis', 'then')
    MODAL.innerHTML = `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal shortcut-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="card-head"><h3 id="modal-title">${esc(tr('Raccourcis clavier', 'Keyboard shortcuts'))}</h3><button class="btn small ghost" data-action="modal-cancel" aria-label="${esc(tr('Fermer', 'Close'))}">${icon('x')}</button></div><div class="shortcut-grid">${rows.map(([keys, label]) => `<div><span class="shortcut-keys">${keys.split(' puis ').map((key) => `<kbd>${esc(key)}</kbd>`).join(`<span class="shortcut-plus">${esc(thenLabel)}</span>`)}</span><span>${esc(label)}</span></div>`).join('')}</div><p class="small muted">${esc(tr('Les raccourcis sont ignorés dans un champ de saisie ou une fenêtre modale.', 'Shortcuts are ignored in inputs and modal dialogs.'))}</p></div></div>`
    MODAL.querySelector('[data-action="modal-cancel"]')?.focus()
  }

  function startLiveClock() {
    if (window.__ccLiveClock) return
    const update = () => {
      const clock = document.querySelector('[data-live-clock]')
      if (clock) clock.textContent = new Date().toLocaleTimeString(state.lang === 'fr' ? 'fr-FR' : 'en-GB')
      const age = document.querySelector('[data-health-age]')
      if (age) {
        if (!state.lastHealthAt) age.textContent = tr('en attente', 'waiting')
        else {
          const seconds = Math.max(0, Math.round((Date.now() - state.lastHealthAt) / 1000))
          age.textContent = seconds < 60 ? `${seconds}s` : `${Math.round(seconds / 60)} min`
        }
      }
    }
    update()
    window.__ccLiveClock = setInterval(update, 1000)
  }

  function animateCounters() {
    const nodes = [...document.querySelectorAll('[data-count]')]
    if (nodes.length === 0) return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    for (const node of nodes) {
      const target = Number(node.dataset.count)
      if (!Number.isFinite(target)) continue
      if (reduced) {
        node.textContent = target.toLocaleString(state.lang === 'fr' ? 'fr-FR' : 'en-GB')
        continue
      }
      const start = performance.now()
      const duration = 650
      const tick = (now) => {
        const progress = Math.min(1, (now - start) / duration)
        const eased = 1 - (1 - progress) ** 3
        node.textContent = Math.round(target * eased).toLocaleString(state.lang === 'fr' ? 'fr-FR' : 'en-GB')
        if (progress < 1 && node.isConnected) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }
  }

  function startSpotlight() {
    if (window.__ccSpotlight) return
    document.addEventListener(
      'pointermove',
      (event) => {
        const card = event.target.closest?.('.card, .quick-action, .stat')
        if (!card) return
        const rect = card.getBoundingClientRect()
        card.style.setProperty('--mx', `${((event.clientX - rect.left) / rect.width) * 100}%`)
        card.style.setProperty('--my', `${((event.clientY - rect.top) / rect.height) * 100}%`)
      },
      { passive: true },
    )
    window.__ccSpotlight = true
  }

  function layerValue(key) {
    if (key === 'base') return state.drafts.base
    if (key === 'profile') return state.drafts.profiles[state.profile] ?? {}
    if (key === 'os') return state.drafts.os[state.os]?.settings ?? {}
    if (key === 'machine') return state.machine ? state.drafts.machines[state.machine] ?? {} : null
    return null
  }

  function setLayerValue(key, value) {
    if (key === 'base') state.drafts.base = value
    else if (key === 'profile') state.drafts.profiles[state.profile] = value
    else if (key === 'os') state.drafts.os[state.os].settings = value
    else if (key === 'machine' && state.machine) state.drafts.machines[state.machine] = value
  }

  function layers() {
    const list = [
      { name: 'base', value: state.drafts.base },
      { name: 'profil', value: state.drafts.profiles[state.profile] ?? {} },
      { name: 'os', value: state.drafts.os[state.os]?.settings ?? {} },
    ]
    if (state.machine) {
      list.push({ name: 'machine', value: state.drafts.machines[state.machine] ?? {} })
    }
    return list
  }

  function values() {
    const machine = state.machine ? state.drafts.machines[state.machine] : null
    const platform = machine?.$platform && typeof machine.$platform === 'object' ? machine.$platform : {}
    return buildPlatformValues({
      ...state.context,
      ...(platform.home ? { home: platform.home } : {}),
      ...(platform.claudeDir ? { claudeDir: platform.claudeDir } : {}),
      ...(platform.projectsRoot ? { projectsRoot: platform.projectsRoot } : {}),
      ...(platform.tempDir ? { tempDir: platform.tempDir } : {}),
      ...(platform.node ? { nodeExe: platform.node } : {}),
      ...(platform.python ? { python: platform.python } : {}),
      ...(platform.bash ? { bashExe: platform.bash } : {}),
      ...(platform.arch ? { arch: platform.arch } : {}),
      ...(platform.workspace ? { workspace: platform.workspace } : {}),
      os: state.os,
      osFragment: DATA.settings.os[state.os]?.claudeFragment ?? '',
    })
  }

  function settingsResult() {
    try {
      const rendered = renderSettings({ layers: layers(), values: values() })
      const diagnostics = validateSettings(rendered.value)
      return {
        ok: true,
        value: rendered.value,
        content: rendered.content,
        diagnostics,
        errors: diagnostics.filter((entry) => entry.level === 'error'),
        warnings: diagnostics.filter((entry) => entry.level === 'warn'),
      }
    } catch (error) {
      return {
        ok: false,
        error,
        diagnostics: [],
        errors: [{ level: 'error', code: error.code ?? 'render', message: error.message }],
        warnings: [],
        details: Array.isArray(error.details) ? error.details : [],
      }
    }
  }

  function claudeResult() {
    try {
      return {
        ok: true,
        content: renderClaudeMd({
          template: DATA.settings.claudeTemplate,
          fragment: DATA.settings.os[state.os]?.claudeFragment ?? '',
          values: values(),
        }),
      }
    } catch (error) {
      return { ok: false, error }
    }
  }

  function artifactList() {
    const settings = settingsResult()
    if (!settings.ok) throw settings.error
    const claude = claudeResult()
    if (state.toggles.claudeMd && !claude.ok) throw claude.error
    const list = [
      { path: 'settings.json', kind: 'settings', content: settings.content },
    ]
    if (state.toggles.claudeMd) list.push({ path: 'CLAUDE.md', kind: 'claudeMd', content: claude.content })
    if (state.toggles.hooks) {
      for (const hook of state.catalogDraft.hooks) {
        list.push({ path: `hooks/${hook.name}`, kind: 'hook', content: hook.content })
      }
    }
    if (state.toggles.agents) {
      for (const agent of state.catalogDraft.agents) {
        list.push({ path: `agents/${agent.name}.md`, kind: 'agent', content: agent.content })
      }
    }
    if (state.toggles.rules) {
      for (const rule of state.catalogDraft.rules) {
        list.push({ path: `rules/${rule.file}`, kind: 'rule', content: rule.content })
      }
    }
    if (state.toggles.skills) {
      for (const skill of state.catalogDraft.skills) {
        for (const file of skill.files) {
          list.push({ path: file.path, kind: 'skill', content: file.content })
        }
      }
    }
    return list
  }

  function totalArtifactBytes(files) {
    return files.reduce((total, file) => total + new TextEncoder().encode(file.content).length, 0)
  }

  function diagnosticsHtml(diagnostics) {
    if (!diagnostics || diagnostics.length === 0) {
      return '<div class="notice ok">Aucun diagnostic : le rendu respecte les contrôles embarqués.</div>'
    }
    return `<div class="list">${diagnostics
      .map(
        (entry) => `<div class="list-item">
          <div>
            <h4>${entry.level === 'error' ? 'Erreur' : 'Avertissement'} · <span class="mono">${esc(entry.code)}</span></h4>
            <p>${esc(entry.message)}</p>
          </div>
          <span class="badge ${entry.level === 'error' ? 'err' : 'warn'}">${entry.level}</span>
        </div>`,
      )
      .join('')}</div>`
  }

  function navGroupsState() {
    try {
      return JSON.parse(localStorage.getItem('claude-config-ui-nav-groups') || '{}') || {}
    } catch {
      return {}
    }
  }

  function navGroupOpen(id) {
    const group = NAV_GROUPS.find((entry) => entry.id === id)
    if (group && groupItems(group).includes(state.route)) return true
    const saved = navGroupsState()
    return saved[id] === true
  }

  function saveNavGroup(id, open) {
    const saved = navGroupsState()
    saved[id] = Boolean(open)
    try {
      localStorage.setItem('claude-config-ui-nav-groups', JSON.stringify(saved))
    } catch {
      /* stockage local indisponible */
    }
  }

  function readRecentRoutes() {
    try {
      const parsed = JSON.parse(localStorage.getItem('claude-config-ui-recent') || '[]')
      if (!Array.isArray(parsed)) return []
      return parsed.filter((id) => NAV.some(([key]) => key === id)).slice(0, 4)
    } catch {
      return []
    }
  }

  function rememberRoute(route) {
    if (!NAV.some(([key]) => key === route)) return
    const next = [route, ...readRecentRoutes().filter((id) => id !== route)].slice(0, 4)
    state.recent = next
    try {
      localStorage.setItem('claude-config-ui-recent', JSON.stringify(next))
    } catch {
      /* stockage local indisponible */
    }
  }

  function recentMarkup() {
    const items = state.recent
      .filter((id) => id !== state.route && NAV.some(([key]) => key === id))
      .slice(0, 3)
    if (items.length === 0) return ''
    return `<div class="nav-recent" data-nav-recent>
      <div class="nav-recent-title">${esc(tr('Récents', 'Recent'))}</div>
      <div class="nav-recent-links">
        ${items
          .map((id) => {
            const entry = NAV.find(([key]) => key === id)
            if (!entry) return ''
            return `<a href="#/${esc(id)}" data-nav-text="${esc(label(id))}" title="${esc(label(id))}">${icon(entry[2])}<span>${esc(label(id))}</span></a>`
          })
          .join('')}
      </div>
    </div>`
  }

  function navItemBadge(id) {
    if (id === 'catalog') return `<span class="nav-item-count" title="${esc(tr('règles indexées', 'indexed rules'))}">${esc(DATA.meta.counts.rules)}</span>`
    if (id === 'plugins') return `<span class="nav-item-count" title="${esc(tr('plugins installés', 'installed plugins'))}">${esc(DATA.meta.counts.plugins)}</span>`
    if (id === 'supervision' && BRIDGE && state.bridgeHealth) return `<span class="nav-live" title="${esc(tr('pont actif', 'bridge active'))}"></span>`
    return ''
  }

  function navGroupBadge(group) {
    if (group.id === 'resources') {
      return `<span class="nav-group-count" title="${esc(tr('plugins installés', 'installed plugins'))}">${esc(DATA.meta.counts.plugins)}</span>`
    }
    if (group.id === 'operations' && BRIDGE) {
      return `<span class="nav-live" title="${esc(tr('pont local actif', 'local bridge active'))}" aria-label="${esc(tr('pont local actif', 'local bridge active'))}"></span>`
    }
    if (group.id === 'system') {
      return `<span class="nav-group-count">v${esc(DATA.meta.version)}</span>`
    }
    return ''
  }

  function navMarkup() {
    return NAV_GROUPS.map((group) => {
      const showSubheads = group.sections.length > 1
      const sections = group.sections
        .map((section) => {
          const items = section.items
            .map((id) => {
              const entry = NAV.find(([key]) => key === id) ?? [id, id, 'info']
              const description = ROUTE_TEXT[state.lang]?.[id]?.[1] ?? ''
              return `<a href="#/${id}" class="${state.route === id ? 'active' : ''}" ${state.route === id ? 'aria-current="page"' : ''} data-nav-text="${esc(`${label(id)} ${description}`)}" title="${esc(description)}">${icon(entry[2])}<span>${esc(label(id))}</span>${navItemBadge(id)}</a>`
            })
            .join('')
          return `<div class="nav-subsection">${showSubheads ? `<div class="nav-subhead">${esc(tr(section.fr, section.en))}</div>` : ''}${items}</div>`
        })
        .join('')
      const chevron = icon('chevron').replace('class="nav-icon"', 'class="nav-chevron"')
      return `<details class="nav-group" data-nav-group="${group.id}" ${navGroupOpen(group.id) ? 'open' : ''}>
        <summary class="nav-group-head">${icon(group.icon)}<span class="nav-group-title">${esc(tr(group.fr, group.en))}</span>${navGroupBadge(group)}${chevron}</summary>
        <div class="nav-group-items">${sections}</div>
      </details>`
    }).join('')
  }

  function filterNavigation(query) {
    const needle = String(query ?? '').trim().toLowerCase()
    document.querySelectorAll('[data-nav-group]').forEach((group) => {
      let visible = 0
      group.querySelectorAll('[data-nav-text]').forEach((link) => {
        const match = !needle || (link.dataset.navText ?? '').toLowerCase().includes(needle)
        link.hidden = !match
        if (match) visible += 1
      })
      group.querySelectorAll('.nav-subsection').forEach((section) => {
        section.hidden = ![...section.querySelectorAll('[data-nav-text]')].some((link) => !link.hidden)
      })
      group.hidden = visible === 0
      if (needle && visible > 0) group.open = true
    })
    const recent = document.querySelector('[data-nav-recent]')
    if (recent) recent.hidden = Boolean(needle)
  }

  function commandEntries() {
    const routeItems = NAV.map(([id, , iconName]) => ({
      id: `route:${id}`,
      icon: iconName,
      label: label(id),
      hint: ROUTE_TEXT[state.lang]?.[id]?.[1] ?? '',
      group: tr('Navigation', 'Navigation'),
    }))
    const actions = [
      {
        id: 'action:theme',
        icon: state.theme === 'dark' ? 'sun' : 'moon',
        label: state.theme === 'dark' ? tr('Passer en thème clair', 'Switch to light theme') : tr('Passer en thème sombre', 'Switch to dark theme'),
        hint: tr('Apparence de la console', 'Console appearance'),
        group: tr('Actions', 'Actions'),
      },
      {
        id: 'action:lang',
        icon: 'book',
        label: state.lang === 'fr' ? 'Switch to English' : 'Passer en français',
        hint: tr('Langue de l’interface', 'Interface language'),
        group: tr('Actions', 'Actions'),
      },
      {
        id: 'action:target',
        icon: 'folder',
        label: tr('Choisir le dossier cible', 'Choose target folder'),
        hint: tr('Déploiement et maintenance', 'Deployment and maintenance'),
        group: tr('Actions', 'Actions'),
      },
      {
        id: 'action:density',
        icon: 'rows',
        label: state.density === 'compact' ? tr('Passer en densité confortable', 'Switch to comfortable density') : tr('Passer en densité compacte', 'Switch to compact density'),
        hint: tr('Espacement de la console', 'Console spacing'),
        group: tr('Apparence', 'Appearance'),
      },
      {
        id: 'action:shortcuts',
        icon: 'command',
        label: tr('Afficher les raccourcis clavier', 'Show keyboard shortcuts'),
        hint: tr('Aide et navigation rapide', 'Help and quick navigation'),
        group: tr('Aide', 'Help'),
      },
      {
        id: 'action:copy-diagnostics',
        icon: 'copy',
        label: tr('Copier le diagnostic', 'Copy diagnostics'),
        hint: tr('JSON sans secret', 'JSON without secrets'),
        group: tr('Diagnostic', 'Diagnostics'),
      },
      {
        id: 'action:download-diagnostics',
        icon: 'download',
        label: tr('Exporter le diagnostic', 'Export diagnostics'),
        hint: tr('Fichier JSON local', 'Local JSON file'),
        group: tr('Diagnostic', 'Diagnostics'),
      },
    ]
    if (BRIDGE) {
      actions.push({
        id: 'action:refresh',
        icon: 'refresh',
        label: tr('Actualiser le pont local', 'Refresh local bridge'),
        hint: tr('Santé et inventaire du pont', 'Bridge health and inventory'),
        group: tr('Actions', 'Actions'),
      })
    }
    return [...routeItems, ...actions]
  }

  let commandView = []
  let commandSelection = 0

  function commandListHtml(query = '') {
    const needle = query.trim().toLowerCase()
    commandView = commandEntries().filter((item) => !needle || `${item.label} ${item.hint} ${item.group}`.toLowerCase().includes(needle))
    commandSelection = Math.min(commandSelection, Math.max(0, commandView.length - 1))
    if (commandView.length === 0) return `<div class="empty">${tr('Aucune commande ne correspond.', 'No command matches.')}</div>`
    return commandView
      .map(
        (item, index) => `<button type="button" class="command-item ${index === commandSelection ? 'selected' : ''}" data-command="${esc(item.id)}" role="option" aria-selected="${index === commandSelection}">${icon(item.icon)}<span class="command-item-main"><span class="command-item-label">${esc(item.label)}</span><span class="command-item-hint">${esc(item.hint)}</span></span><span class="command-item-group">${esc(item.group)}</span></button>`,
      )
      .join('')
  }

  function renderCommandList(query = '') {
    const list = document.getElementById('command-list')
    if (!list) return
    list.innerHTML = commandListHtml(query)
    const selected = list.querySelector('.command-item.selected')
    selected?.scrollIntoView({ block: 'nearest' })
  }

  function openCommand() {
    const palette = document.getElementById('command-palette')
    if (!palette) return
    const input = document.getElementById('command-input')
    palette.hidden = false
    document.querySelector('[data-action="command-open"]')?.setAttribute('aria-expanded', 'true')
    document.body.classList.add('command-open')
    commandSelection = 0
    if (input) {
      input.value = ''
      renderCommandList('')
      setTimeout(() => input.focus(), 20)
    }
  }

  function closeCommand() {
    const palette = document.getElementById('command-palette')
    if (palette) palette.hidden = true
    document.body.classList.remove('command-open')
    const trigger = document.querySelector('[data-action="command-open"]')
    trigger?.setAttribute('aria-expanded', 'false')
    trigger?.focus()
  }

  function moveCommand(delta) {
    if (commandView.length === 0) return
    commandSelection = (commandSelection + delta + commandView.length) % commandView.length
    const list = document.getElementById('command-list')
    if (!list) return
    list.querySelectorAll('.command-item').forEach((item, index) => {
      item.classList.toggle('selected', index === commandSelection)
      item.setAttribute('aria-selected', String(index === commandSelection))
    })
    list.querySelector('.command-item.selected')?.scrollIntoView({ block: 'nearest' })
  }

  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem('claude-config-ui-theme', state.theme)
    document.documentElement.classList.add('theme-transition')
    render()
    setTimeout(() => document.documentElement.classList.remove('theme-transition'), 450)
  }

  function toggleLang() {
    state.lang = state.lang === 'fr' ? 'en' : 'fr'
    localStorage.setItem('claude-config-ui-lang', state.lang)
    render()
  }

  function toggleSidebar(force) {
    const sidebar = document.getElementById('sidebar')
    const backdrop = document.querySelector('.sidebar-backdrop')
    const toggle = document.querySelector('[data-action="sidebar-toggle"]')
    if (!sidebar) return
    const open = force ?? !sidebar.classList.contains('open')
    sidebar.classList.toggle('open', open)
    backdrop?.classList.toggle('open', open)
    document.body.classList.toggle('nav-open', open)
    toggle?.setAttribute('aria-expanded', String(open))
  }

  function runCommand(id) {
    closeCommand()
    if (id.startsWith('route:')) {
      location.hash = `#/${id.slice(6)}`
      toggleSidebar(false)
      return
    }
    if (id === 'action:theme') return toggleTheme()
    if (id === 'action:lang') return toggleLang()
    if (id === 'action:density') return toggleDensity()
    if (id === 'action:shortcuts') return shortcutsDialog()
    if (id === 'action:copy-diagnostics') return copyText(`${JSON.stringify(diagnosticsPayload(), null, 2)}\n`)
    if (id === 'action:download-diagnostics') return exportDiagnostics()
    if (id === 'action:target') {
      setTimeout(() => document.querySelector('[data-action="pick-target"]')?.click(), 20)
      return
    }
    if (id === 'action:refresh') return refreshAll()
  }

  function updateScrollProgress() {
    const bar = document.querySelector('.scroll-progress span')
    if (!bar) return
    const max = document.documentElement.scrollHeight - window.innerHeight
    bar.style.width = `${max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0}%`
  }

  function updateBridgeStatus() {
    const status = document.querySelector('[data-bridge-status]')
    if (!status || !BRIDGE) return
    const healthy = Boolean(state.bridgeHealth)
    status.textContent = healthy
      ? tr('CLI locale', 'Local CLI')
      : state.bridgeError
        ? tr('Pont à reconnecter', 'Bridge reconnecting')
        : tr('Connexion…', 'Connecting…')
    status.classList.toggle('live', healthy)
    status.classList.toggle('warn', Boolean(state.bridgeError) && !healthy)
  }

  function startBridgePoll() {
    if (!BRIDGE || window.__ccBridgePoll) return
    window.__ccBridgePoll = setInterval(async () => {
      try {
        state.bridgeHealth = await bridgeRequest('/api/health')
        state.lastHealthAt = Date.now()
        state.bridgeError = null
      } catch (error) {
        state.bridgeError = error.message
        state.bridgeHealth = null
      }
      updateBridgeStatus()
    }, 30000)
  }

  function decorateContent() {
    const content = APP.querySelector('.content')
    if (!content) return
    content.classList.add('view-enter')
    const nodes = [...content.querySelectorAll('.card, .stat, .catalog-card, .list-item, .hero, .pulse-panel, .quick-action, .check-item, .section-title')].slice(0, 40)
    nodes.forEach((node, index) => node.style.setProperty('--stagger', `${Math.min(index, 18) * 24}ms`))
    animateCounters()
    startLiveClock()
    startSpotlight()
    requestAnimationFrame(updateScrollProgress)
  }

  function layout(content, title, subtitle) {
    const mobileNav = NAV.map(
      ([id]) => `<a href="#/${id}" class="${state.route === id ? 'active' : ''}" ${state.route === id ? 'aria-current="page"' : ''}>${esc(label(id))}</a>`,
    ).join('')
    const status = BRIDGE
      ? `<span class="pill live" data-bridge-status>${esc(tr('CLI locale', 'Local CLI'))}</span>`
      : `<span class="pill">${SUPPORTS_FS ? esc(tr('fichiers directs', 'direct files')) : esc(tr('mode export', 'export mode'))}</span>`
    return `<div class="app-shell" data-route="${state.route}">
      <div class="sidebar-backdrop" data-action="sidebar-close" aria-hidden="true"></div>
      <aside class="sidebar" id="sidebar" aria-label="${esc(tr('Navigation principale', 'Main navigation'))}">
        <div class="sidebar-head">
          <div class="brand">
            <div class="brand-mark">CC</div>
            <div><div class="brand-name">claude-config</div><div class="brand-sub">${esc(tr('console locale', 'local console'))}</div></div>
          </div>
          <button class="sidebar-close" data-action="sidebar-close" aria-label="${esc(tr('Fermer la navigation', 'Close navigation'))}">${icon('x')}</button>
        </div>
        <div class="nav-search">${icon('search')}<input id="nav-search" type="search" autocomplete="off" spellcheck="false" value="${esc(state.navQuery)}" placeholder="${esc(tr('Filtrer la navigation…', 'Filter navigation…'))}" aria-label="${esc(tr('Filtrer la navigation', 'Filter navigation'))}"></div>
        ${recentMarkup()}
        <nav class="nav" aria-label="${esc(tr('Sections de la console', 'Console sections'))}">${navMarkup()}</nav>
        <div class="sidebar-foot">
          <div><strong>v${esc(DATA.meta.version)}</strong> · ${esc(DATA.meta.counts.agents)} agents · ${esc(DATA.meta.counts.plugins)} plugins</div>
          <div class="foot-row">${BRIDGE ? `<span class="badge ok"><span class="nav-live"></span> ${esc(tr('pont actif', 'bridge active'))}</span>` : `<span class="badge">${esc(tr('sans serveur', 'serverless'))}</span>`}<span class="kbd" title="${esc(tr('Palette de commandes', 'Command palette'))}">Ctrl K</span></div>
        </div>
      </aside>
      <div class="main">
        <div class="scroll-progress" aria-hidden="true"><span></span></div>
        <header class="topbar">
          <button class="sidebar-toggle" data-action="sidebar-toggle" aria-controls="sidebar" aria-expanded="false" aria-label="${esc(tr('Ouvrir la navigation', 'Open navigation'))}">${icon('menu')}</button>
          <div class="topbar-title"><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>
          <div class="topbar-actions">
            <button class="command-trigger" data-action="command-open" aria-haspopup="dialog" aria-expanded="false" aria-label="${esc(tr('Ouvrir la palette de commandes', 'Open command palette'))}" title="${esc(tr('Palette de commandes', 'Command palette'))} (Ctrl K)">${icon('search')}<span>${esc(tr('Rechercher', 'Search'))}</span><kbd>Ctrl K</kbd></button>
            ${status}
            <button class="btn small ghost icon-btn ${state.refreshing ? 'spinning' : ''}" data-action="refresh" title="${esc(tr('Actualiser', 'Refresh'))}" aria-label="${esc(tr('Actualiser', 'Refresh'))}">${icon('refresh')}</button>
            <button class="btn small ghost icon-btn" data-action="density" title="${esc(tr('Densité d’affichage', 'Display density'))}" aria-label="${esc(tr('Densité d’affichage', 'Display density'))}">${icon('rows')}</button>
            <button class="btn small ghost shortcut-btn" data-action="shortcuts" title="${esc(tr('Raccourcis clavier', 'Keyboard shortcuts'))}" aria-label="${esc(tr('Raccourcis clavier', 'Keyboard shortcuts'))}">?</button>
            <button class="btn small ghost" data-action="lang" aria-label="${esc(tr('Passer en anglais', 'Switch to French'))}" title="${esc(tr('Langue', 'Language'))}">${state.lang === 'fr' ? 'EN' : 'FR'}</button>
            <button class="btn small ghost" data-action="theme" title="${esc(tr('Changer de thème', 'Change theme'))}" aria-pressed="${state.theme === 'light'}">${icon(state.theme === 'dark' ? 'sun' : 'moon')} ${state.theme === 'dark' ? esc(tr('Clair', 'Light')) : esc(tr('Sombre', 'Dark'))}</button>
            <button class="btn small" data-action="pick-target" title="${esc(tr('Choisir le dossier cible', 'Choose target folder'))}">${icon('folder')} ${esc(tr('Cible', 'Target'))}</button>
          </div>
        </header>
        <nav class="mobile-nav" aria-label="${esc(tr('Navigation mobile', 'Mobile navigation'))}">${mobileNav}</nav>
        <main class="content" id="main" aria-busy="${state.busy || state.bridgeBusy}">${content}</main>
      </div>
      <div class="command-palette" id="command-palette" hidden>
        <div class="command-card" role="dialog" aria-modal="true" aria-labelledby="command-title">
          <div class="command-head"><strong id="command-title">${esc(tr('Commandes', 'Commands'))}</strong><span><kbd>Esc</kbd></span></div>
          <div class="command-search">${icon('search')}<input id="command-input" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(tr('Aller à une vue ou exécuter une action…', 'Go to a view or run an action…'))}" aria-label="${esc(tr('Rechercher une commande', 'Search commands'))}"></div>
          <div class="command-list" id="command-list" role="listbox" aria-label="${esc(tr('Commandes disponibles', 'Available commands'))}">${commandListHtml('')}</div>
          <div class="command-foot"><span><kbd>↑</kbd><kbd>↓</kbd> ${esc(tr('naviguer', 'navigate'))}</span><span><kbd>↵</kbd> ${esc(tr('ouvrir', 'open'))}</span><span><kbd>Esc</kbd> ${esc(tr('fermer', 'close'))}</span></div>
        </div>
      </div>
      <div id="route-announcer" class="sr-only" aria-live="polite">${esc(title)} — ${esc(subtitle)}</div>
    </div>`
  }

  function pageHeader(title, text, actions = '') {
    return `<div class="section-title"><div><h2>${esc(title)}</h2><p>${esc(text)}</p></div><div class="btn-row">${actions}</div></div>`
  }

  function dashboardView() {
    const settings = settingsResult()
    let files = []
    let artifactError = null
    try {
      files = artifactList()
    } catch (error) {
      artifactError = error
    }
    const errors = settings.errors?.length ?? 0
    const warnings = settings.warnings?.length ?? 0
    const bridgeTarget = state.bridgeHealth?.target ?? null
    const effectiveTarget = state.targetName ?? bridgeTarget
    const targetLabel = effectiveTarget || tr('non sélectionnée', 'not selected')
    const targetShort = effectiveTarget ? effectiveTarget.split(/[\\/]/).filter(Boolean).pop() : targetLabel
    const targetMode = state.target
      ? tr('gestion directe', 'direct filesystem')
      : bridgeTarget
        ? tr('pont CLI', 'CLI bridge')
        : tr('absente', 'missing')
    const bridgeState = BRIDGE
      ? state.bridgeHealth
        ? tr('connecté', 'connected')
        : state.bridgeError
          ? tr('erreur', 'error')
          : tr('connexion…', 'connecting…')
      : tr('statique', 'static')
    const shortPath = (value, max = 52) =>
      value && String(value).length > max ? `…${String(value).slice(-max)}` : value
    const healthTone = errors ? 'err' : warnings ? 'warn' : 'ok'
    const healthLabel = errors
      ? `${errors} ${tr('erreur(s)', 'error(s)')}`
      : warnings
        ? `${warnings} ${tr('avertissement(s)', 'warning(s)')}`
        : tr('conforme', 'healthy')
    const readiness = [
      {
        ok: Boolean(effectiveTarget),
        title: tr('Cible de déploiement', 'Deployment target'),
        detail: effectiveTarget
          ? `${targetShort} · ${targetMode}`
          : tr('Choisir un dossier cible ou connecter le pont.', 'Choose a target folder or connect the bridge.'),
        action: effectiveTarget ? '#/deploy' : 'pick-target',
        actionLabel: effectiveTarget ? tr('Vérifier', 'Review') : tr('Choisir', 'Choose'),
      },
      {
        ok: !BRIDGE || Boolean(state.bridgeHealth),
        title: tr('Pont local', 'Local bridge'),
        detail: BRIDGE
          ? state.bridgeHealth
            ? tr('Commandes et inventaire disponibles.', 'Commands and inventory available.')
            : tr('Connexion au pont en cours ou interrompue.', 'Bridge connecting or interrupted.')
          : tr('Mode statique : export et fichiers directs.', 'Static mode: export and direct files.'),
        action: BRIDGE ? 'refresh' : '#/about',
        actionLabel: BRIDGE ? tr('Actualiser', 'Refresh') : tr('En savoir plus', 'Learn more'),
      },
      {
        ok: errors === 0 && warnings === 0,
        title: tr('Diagnostic', 'Diagnostics'),
        detail:
          errors || warnings
            ? `${errors} ${tr('erreur(s)', 'error(s)')}, ${warnings} ${tr('avertissement(s)', 'warning(s)')}`
            : tr('Aucun écart détecté.', 'No issue detected.'),
        action: '#/config',
        actionLabel: tr('Ouvrir', 'Open'),
      },
      {
        ok: Boolean(state.project),
        title: tr('Projet de référence', 'Reference project'),
        detail: shortPath(state.project) || tr('Aucun répertoire courant fourni.', 'No current directory provided.'),
        action: 'copy-project',
        actionLabel: tr('Copier', 'Copy'),
      },
    ]
    const readyCount = readiness.filter((item) => item.ok).length
    const readyPercent = Math.round((readyCount / readiness.length) * 100)
    const artifactCount = files.length
    const quickActions = [
      { href: '#/config', icon: 'sliders', title: tr('Configurer', 'Configure'), text: tr('Couches, profil, OS et fusion', 'Layers, profile, OS and merge'), meta: `${state.profile} · ${state.os}` },
      { href: '#/deploy', icon: 'upload', title: tr('Déployer', 'Deploy'), text: tr('Diff, sauvegarde et écriture', 'Diff, backup and write'), meta: effectiveTarget ? tr('cible prête', 'target ready') : tr('à configurer', 'setup needed') },
      { href: '#/catalog', icon: 'book', title: tr('Catalogue', 'Catalog'), text: tr('Règles, agents, skills et MCP', 'Rules, agents, skills and MCP'), meta: `${DATA.meta.counts.rules} ${tr('règles', 'rules')}` },
      { href: '#/plugins', icon: 'plug', title: tr('Plugins', 'Plugins'), text: tr('Inventaire et marketplaces', 'Inventory and marketplaces'), meta: `${DATA.meta.counts.plugins} ${tr('plugins', 'plugins')}` },
      { href: '#/operations', icon: 'terminal', title: tr('Opérations', 'Operations'), text: tr('Commandes CLI allowlistées', 'Allowlisted CLI commands'), meta: BRIDGE ? tr('pont actif', 'bridge active') : tr('statique', 'static') },
      { href: '#/supervision', icon: 'activity', title: tr('Supervision', 'Supervision'), text: tr('Santé, file, modèles et sauvegardes', 'Health, queue, models and backups'), meta: BRIDGE ? tr('lecture seule', 'read-only') : tr('pont requis', 'bridge required') },
    ]
    const checkItem = (item) => `<div class="check-item ${item.ok ? 'ok' : 'warn'}">
      <span class="check-mark">${icon(item.ok ? 'check' : 'alert')}</span>
      <div class="check-copy"><strong>${esc(item.title)}</strong><p>${esc(item.detail)}</p></div>
      ${item.action.startsWith('#')
        ? `<a class="btn small ghost" href="${esc(item.action)}">${esc(item.actionLabel)} ${icon('arrow')}</a>`
        : `<button class="btn small ghost" data-action="${esc(item.action)}">${esc(item.actionLabel)}</button>`}
    </div>`
    return `
      <section class="dashboard-hero">
        <div class="hero hero-main">
          <div class="hero-copy">
            <span class="badge info">${SUPPORTS_FS ? tr('gestion directe du système de fichiers', 'direct filesystem access') : tr('mode export sans accès disque', 'export mode without disk access')}</span>
            <h2>${tr('Une console unique pour toute la configuration Claude Code.', 'One console for the entire Claude Code configuration.')}</h2>
            <p>${tr('Configurez les couches, inspectez les catalogues, générez les artefacts, déployez avec sauvegarde et reprenez la main. La page est autonome : aucun serveur, aucun appel réseau, aucune télémétrie.', 'Configure layers, inspect catalogs, generate artifacts, deploy with backups and stay in control. The page is self-contained: no server, no network calls, no telemetry.')}</p>
            <div class="btn-row">
              <a class="btn primary" href="#/config">${icon('sliders')} ${tr('Configurer', 'Configure')}</a>
              <a class="btn" href="#/deploy">${icon('upload')} ${tr('Déployer', 'Deploy')}</a>
              <a class="btn" href="#/catalog">${icon('book')} ${tr('Explorer le catalogue', 'Explore catalog')}</a>
              <button class="btn ghost" data-action="command-open">${icon('command')} ${tr('Commandes', 'Commands')} <kbd>Ctrl K</kbd></button>
            </div>
            <div class="hero-kpis">
              <span class="hero-kpi"><b>v${esc(DATA.meta.version)}</b><span>${tr('référentiel', 'reference')}</span></span>
              <span class="hero-kpi"><b>${DATA.meta.counts.rules}</b><span>${tr('règles', 'rules')}</span></span>
              <span class="hero-kpi"><b>${warnings + errors}</b><span>${tr('à revoir', 'to review')}</span></span>
            </div>
          </div>
          <div class="hero-visual" aria-hidden="true">
            <span class="orbit orbit-a"></span><span class="orbit orbit-b"></span><span class="orbit orbit-c"></span>
            <span class="hero-core">CC</span>
            <span class="hero-chip">${icon('shield')} ${tr('local & vérifié', 'local & verified')}</span>
          </div>
        </div>
        <aside class="pulse-panel" aria-label="${esc(tr('État en direct', 'Live status'))}">
          <div class="pulse-head"><span class="pulse-live"><span class="nav-live"></span> ${tr('État en direct', 'Live status')}</span><span class="mono tiny" data-live-clock></span></div>
          <div class="pulse-meter">
            <div class="pulse-ring" style="--value:${readyPercent}"><span>${readyPercent}%</span></div>
            <div><strong>${readyCount}/${readiness.length} ${tr('prêts', 'ready')}</strong><p>${tr('Mise en route de la console', 'Console readiness')}</p></div>
          </div>
          <dl class="pulse-kv">
            <div><dt>${tr('Référentiel', 'Reference')}</dt><dd>v${esc(DATA.meta.version)}</dd></div>
            <div><dt>${tr('Profil', 'Profile')}</dt><dd>${esc(state.profile)} · ${esc(state.os)}</dd></div>
            <div><dt>${tr('Cible', 'Target')}</dt><dd title="${esc(targetLabel)}">${esc(targetShort)}</dd></div>
            <div><dt>${tr('Projet', 'Project')}</dt><dd title="${esc(state.project ?? '')}">${esc(state.project ?? '—')}</dd></div>
            <div><dt>${tr('Pont', 'Bridge')}</dt><dd><span class="status-dot ${state.bridgeHealth || !BRIDGE ? 'ok' : 'warn'}"></span>${esc(bridgeState)}</dd></div>
            <div><dt>${tr('Santé', 'Health')}</dt><dd><span class="status-dot ${healthTone}"></span>${esc(healthLabel)}</dd></div>
          </dl>
          <div class="pulse-foot"><span class="tiny muted">${tr('Actualisé il y a', 'Updated')} <b data-health-age>${tr('en attente', 'waiting')}</b></span><button class="btn small" data-action="refresh">${icon('refresh')} ${tr('Actualiser', 'Refresh')}</button></div>
        </aside>
      </section>
      <div class="grid cols-4 dashboard-stats">
        <div class="stat"><div class="stat-label">${tr('Référentiel', 'Reference')}</div><div class="stat-value">v${esc(DATA.meta.version)}</div><div class="stat-sub">${esc(DATA.meta.sourceCommit ?? tr('build local', 'local build'))}</div></div>
        <div class="stat"><div class="stat-label">${tr('Profil / OS', 'Profile / OS')}</div><div class="stat-value">${esc(state.profile)}</div><div class="stat-sub">${esc(state.os)} · ${state.machine ? esc(state.machine) : tr('sans machine', 'no machine')}</div></div>
        <div class="stat"><div class="stat-label">${tr('Artefacts', 'Artifacts')}</div><div class="stat-value" data-count="${artifactCount}">${artifactCount}</div><div class="stat-sub">${files.length ? bytes(totalArtifactBytes(files)) : tr('rendu indisponible', 'render unavailable')}</div></div>
        <div class="stat"><div class="stat-label">${tr('Cible', 'Target')}</div><div class="stat-value stat-path" title="${esc(targetLabel)}">${esc(targetShort)}</div><div class="stat-sub">${esc(targetMode)}</div></div>
      </div>
      <section class="dashboard-section">
        <div class="section-title"><div><h2>${tr('Actions rapides', 'Quick actions')}</h2><p>${tr('Les raccourcis essentiels, sans détour.', 'The essential shortcuts, without detours.')}</p></div><button class="btn small ghost" data-action="shortcuts">${icon('command')} ${tr('Raccourcis', 'Shortcuts')} <kbd>?</kbd></button></div>
        <div class="quick-grid">
          ${quickActions
            .map(
              (action, index) => `<a class="quick-action" href="${action.href}" style="--stagger:${index * 35}ms">${icon(action.icon)}<span class="quick-copy"><strong>${esc(action.title)}</strong><span>${esc(action.text)}</span></span><span class="quick-meta">${esc(action.meta)}</span>${icon('arrow')}</a>`,
            )
            .join('')}
        </div>
      </section>
      <div class="grid dashboard-main-grid">
        <div class="health-column">
          <div class="card">
            <div class="card-head"><div><h2>${tr('Santé de la configuration', 'Configuration health')}</h2><p>${tr('Contrôles embarqués sur le rendu courant.', 'Checks embedded in the current render.')}</p></div><div class="btn-row"><button class="btn small ghost" data-action="copy-diagnostics">${icon('copy')} ${tr('Copier', 'Copy')}</button><button class="btn small ghost" data-action="download-diagnostics">${icon('download')} JSON</button><span class="badge ${healthTone}">${esc(healthLabel)}</span></div></div>
            ${artifactError ? `<div class="notice err">${esc(artifactError.message)}</div>` : diagnosticsHtml(settings.diagnostics)}
          </div>
          <div class="card health-shortcuts">
            <div class="card-head"><div><h2>${tr('Suite rapide', 'Next steps')}</h2><p>${tr('Les gestes utiles après un diagnostic.', 'Useful actions after a diagnostic.')}</p></div><span class="badge ok">${icon('bolt')} ${tr('prêt', 'ready')}</span></div>
            <div class="health-actions">
              <a class="btn" href="#/config">${icon('sliders')} ${tr('Ouvrir la configuration', 'Open configuration')}</a>
              <a class="btn" href="#/deploy">${icon('upload')} ${tr('Préparer un déploiement', 'Prepare a deployment')}</a>
              <button class="btn ghost" data-action="copy-diagnostics">${icon('copy')} ${tr('Copier le diagnostic', 'Copy diagnostics')}</button>
              <span class="tiny muted">${tr('Aucun secret n’est inclus dans le diagnostic.', 'No secret is included in diagnostics.')}</span>
            </div>
          </div>
        </div>
        <div class="card checklist-card">
          <div class="card-head"><div><h2>${tr('Mise en route', 'Readiness')}</h2><p>${tr('Quatre vérifications avant de livrer.', 'Four checks before shipping.')}</p></div><span class="badge ${readyPercent === 100 ? 'ok' : 'warn'}">${readyPercent}%</span></div>
          <div class="checklist">${readiness.map(checkItem).join('')}</div>
        </div>
      </div>
      <div class="grid cols-3 dashboard-bottom">
        <div class="card">
          <div class="card-head"><div><h2>${tr('Capacités', 'Capabilities')}</h2><p>${tr('Le niveau de gestion disponible.', 'Available management level.')}</p></div></div>
          <div class="list">
            <div class="list-item"><div><h4>${BRIDGE ? tr('Pont CLI connecté', 'CLI bridge connected') : SUPPORTS_FS ? tr('Gestion directe activée', 'Direct filesystem enabled') : tr('Gestion directe indisponible', 'Direct filesystem unavailable')}</h4><p>${BRIDGE ? tr('Commandes, diagnostic, rendu et déploiement via le pont local.', 'Commands, diagnostics, render and deploy through the local bridge.') : SUPPORTS_FS ? tr('Choisir une cible, comparer, écrire et sauvegarder.', 'Choose a target, compare, write and back up.') : tr('Utiliser l’export ZIP ou la CLI.', 'Use ZIP export or the CLI.')}</p></div><span class="badge ${BRIDGE || SUPPORTS_FS ? 'ok' : 'warn'}">${BRIDGE ? 'CLI' : SUPPORTS_FS ? 'FS API' : 'export'}</span></div>
            <div class="list-item"><div><h4>${tr('Projet de référence', 'Reference project')}</h4><p class="mono small">${esc(state.project ?? tr('non fourni', 'not provided'))}</p></div><span class="badge info">${state.project ? 'cwd' : '—'}</span></div>
            <div class="list-item"><div><h4>${tr('Zéro réseau', 'Zero network')}</h4><p>${tr('La CSP bloque toute connexion ; les catalogues sont embarqués.', 'CSP blocks all connections; catalogs are embedded.')}</p></div><span class="badge ok">CSP</span></div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2>${tr('Catalogue embarqué', 'Embedded catalog')}</h2><p>${tr('Compteurs figés au build de cette page.', 'Counters frozen at this page build.')}</p></div><a class="btn small" href="#/catalog">${tr('Ouvrir', 'Open')}</a></div>
          <div class="grid cols-3 catalog-stat-grid">
            ${[
              [tr('Règles', 'Rules'), DATA.meta.counts.rules],
              [tr('Agents', 'Agents'), DATA.meta.counts.agents],
              [tr('Skills', 'Skills'), DATA.meta.counts.skills],
              [tr('Hooks', 'Hooks'), DATA.meta.counts.hooks],
              ['MCP', DATA.meta.counts.mcp],
              [tr('Modèles', 'Models'), DATA.meta.counts.models],
            ].map(([label, value]) => `<div class="stat"><div class="stat-label">${label}</div><div class="stat-value" data-count="${value}">${value}</div></div>`).join('')}
          </div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2>${tr('Plugins et marketplaces', 'Plugins and marketplaces')}</h2><p>${tr('Instantané de l’inventaire local.', 'Local inventory snapshot.')}</p></div><a class="btn small" href="#/plugins">${tr('Ouvrir', 'Open')}</a></div>
          <div class="grid cols-2">
            <div class="stat"><div class="stat-label">Plugins</div><div class="stat-value" data-count="${DATA.meta.counts.plugins}">${DATA.meta.counts.plugins}</div><div class="stat-sub">${tr('actifs + désactivés', 'active + disabled')}</div></div>
            <div class="stat"><div class="stat-label">Marketplaces</div><div class="stat-value" data-count="${DATA.meta.counts.marketplaces}">${DATA.meta.counts.marketplaces}</div><div class="stat-sub">${tr('dépôts connus', 'known repositories')}</div></div>
          </div>
          <p class="small muted" style="margin-top:12px">${tr('Les plugins sont gérés par Claude Code ; cette page les documente. En mode application, la vue Opérations CLI permet de les lister, installer ou désinstaller via le pont.', 'Plugins are managed by Claude Code; this page documents them. In app mode, CLI operations can list, install or uninstall them through the bridge.')}</p>
        </div>
      </div>
    `
  }

  function contextFields() {
    const fields = [
      ['home', 'HOME', 'Chemin personnel réel'],
      ['claudeDir', 'CLAUDE_DIR', 'Cible de déploiement'],
      ['repoRoot', 'REPO_ROOT', 'Racine du référentiel'],
      ['projectsRoot', 'PROJECTS_ROOT', 'Racine des projets'],
      ['tempDir', 'TEMP', 'Répertoire temporaire'],
      ['nodeExe', 'NODE_EXE', 'Exécutable Node'],
      ['python', 'PYTHON', 'Interpréteur Python'],
      ['bashExe', 'BASH_EXE', 'Exécutable Bash'],
      ['arch', 'ARCH', 'Architecture'],
      ['workspace', 'WORKSPACE', 'Espace Task-observer'],
    ]
    return `<details class="card" ${SUPPORTS_FS ? '' : 'open'}>
      <summary class="strong" style="cursor:pointer">Contexte de rendu <span class="small muted">— chemins réels utilisés pour résoudre les jetons</span></summary>
      <p class="small muted" style="margin:8px 0 14px">Les valeurs par défaut sont génériques. Renseignez les chemins réels de votre poste avant de générer un déploiement. La couche machine peut surcharger ces valeurs via <span class="mono">$platform</span>. Aucun secret ne doit être saisi ici.</p>
      <div class="form-grid">
        ${fields.map(([key, label, hint]) => `<div class="field"><label for="ctx-${key}">${label}</label><input id="ctx-${key}" type="text" data-context="${key}" value="${esc(state.context[key])}" placeholder="${esc(hint)}"><span class="tiny faint">${esc(hint)}</span></div>`).join('')}
      </div>
    </details>`
  }

  function configView() {
    const settings = settingsResult()
    const claude = claudeResult()
    const layerJson = JSON.stringify(layerValue(state.layerTab) ?? {}, null, 2)
    const tabs = [
      ['base', 'Base'],
      ['profile', `Profil · ${state.profile}`],
      ['os', `OS · ${state.os}`],
      ['machine', state.machine ? `Machine · ${state.machine}` : 'Machine · aucune'],
    ]
    return `${pageHeader('Configuration', 'Éditez les quatre couches, vérifiez la fusion et générez les artefacts.', '<a class="btn small" href="#/deploy">Déployer</a>')}
      <div class="card">
        <div class="form-grid">
          <div class="field"><label for="os-select">OS cible</label><select id="os-select" data-bind="os">${['linux', 'windows'].map((os) => `<option value="${os}" ${state.os === os ? 'selected' : ''}>${os}</option>`).join('')}</select></div>
          <div class="field"><label for="profile-select">Profil</label><select id="profile-select" data-bind="profile">${Object.keys(DATA.settings.profiles).sort().map((profile) => `<option value="${esc(profile)}" ${state.profile === profile ? 'selected' : ''}>${esc(profile)}</option>`).join('')}</select></div>
          <div class="field"><label for="machine-select">Machine</label><select id="machine-select" data-bind="machine"><option value="">Aucune</option>${Object.keys(DATA.settings.machines).sort().map((machine) => `<option value="${esc(machine)}" ${state.machine === machine ? 'selected' : ''}>${esc(machine)}</option>`).join('')}</select></div>
          <div class="field"><label>Artefacts</label><div class="btn-row">${Object.entries(state.toggles).map(([key, value]) => `<label class="capability"><input type="checkbox" data-toggle="${key}" ${value ? 'checked' : ''}> ${key}</label>`).join('')}</div></div>
        </div>
      </div>
      ${contextFields()}
      <div class="grid cols-2">
        <div class="card">
          <div class="card-head"><div><h2>Couche sélectionnée</h2><p>Les modifications restent en mémoire jusqu’au téléchargement ou au déploiement.</p></div><span class="badge" id="layer-json-status">JSON</span></div>
          <div class="tabs">${tabs.map(([key, label]) => `<button class="tab ${state.layerTab === key ? 'active' : ''}" data-action="layer-tab" data-key="${key}" ${key === 'machine' && !state.machine ? 'disabled' : ''}>${esc(label)}</button>`).join('')}</div>
          <textarea id="layer-editor" class="editor" data-layer-editor="${state.layerTab}" spellcheck="false" aria-label="Éditeur JSON de la couche">${esc(layerJson)}</textarea>
          <div class="btn-row" style="margin-top:10px">
            <button class="btn small" data-action="reset-layer">Réinitialiser</button>
            <label class="btn small ghost">Importer un JSON<input type="file" accept="application/json,.json" data-import-layer hidden></label>
            <button class="btn small primary" data-action="refresh-preview">Actualiser l’aperçu</button>
          </div>
          <div id="layer-status" class="small muted" style="margin-top:8px">Le JSON est validé à la saisie ; un JSON invalide n’écrase pas le brouillon.</div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2>Aperçu fusionné</h2><p>Base → profil → OS → machine, avec résolution des jetons.</p></div><span class="badge ${settings.ok ? 'ok' : 'err'}">${settings.ok ? 'rendu' : 'conflit'}</span></div>
          ${settings.ok ? `<pre class="code">${esc(settings.content)}</pre>` : `<div class="notice err"><strong>${esc(settings.error.message)}</strong>${settings.details?.length ? `<ul>${settings.details.map((line) => `<li class="mono small">${esc(line)}</li>`).join('')}</ul>` : ''}</div>`}
          <div style="margin-top:12px">${diagnosticsHtml(settings.diagnostics)}</div>
        </div>
      </div>
      <div class="grid cols-2 config-output-grid">
        <div class="card">
          <div class="card-head"><div><h2>Sorties générées</h2><p>Les artefacts sont calculés depuis le brouillon courant.</p></div></div>
          <div class="list">
            <div class="list-item"><div><h4>settings.json</h4><p>${settings.ok ? bytes(settings.content) : 'indisponible tant que la fusion est en conflit'}</p></div><button class="btn small" data-action="download-settings" ${settings.ok ? '' : 'disabled'}>Télécharger</button></div>
            <div class="list-item"><div><h4>CLAUDE.md</h4><p>${claude.ok ? bytes(claude.content) : esc(claude.error.message)}</p></div><button class="btn small" data-action="download-claude" ${claude.ok ? '' : 'disabled'}>Télécharger</button></div>
            <div class="list-item"><div><h4>Bundle complet</h4><p>settings, CLAUDE.md, hooks, agents, règles et skills.</p></div><button class="btn small" data-action="download-zip">ZIP</button></div>
          </div>
        </div>
        <details class="card token-card">
          <summary class="card-head"><div><h2>Correspondance des jetons</h2><p>Valeurs utilisées pour résoudre les 18 placeholders.</p></div><span class="badge info">${icon('chevron')}</span></summary>
          <div class="kv">${Object.entries(values()).map(([key, value]) => `<dt class="mono">{{${key}}}</dt><dd class="mono small break">${esc(value || '—')}</dd>`).join('')}</div>
        </details>
      </div>`
  }

  function artifactsView() {
    let files = []
    let error = null
    try {
      files = artifactList()
    } catch (caught) {
      error = caught
    }
    const groups = files.reduce((accumulator, file) => {
      const list = accumulator[file.kind] ?? []
      list.push(file)
      accumulator[file.kind] = list
      return accumulator
    }, {})
    return `${pageHeader('Artefacts', 'Sélectionnez, inspectez et exportez les fichiers générés pour la cible.', '<button class="btn small" data-action="download-zip">Télécharger le ZIP</button>')}
      <div class="card">
        <div class="btn-row">
          ${Object.entries(state.toggles).map(([key, value]) => `<label class="capability"><input type="checkbox" data-toggle="${key}" ${value ? 'checked' : ''}> ${key}</label>`).join('')}
          <span class="badge info">${files.length} fichier(s)</span>
          <span class="badge">${error ? 'rendu incomplet' : bytes(totalArtifactBytes(files))}</span>
        </div>
      </div>
      ${error ? `<div class="notice err">${esc(error.message)}</div>` : ''}
      <div class="card">
        <div class="card-head"><div><h2>Fichiers générés</h2><p>Chaque fichier peut être consulté ou téléchargé individuellement.</p></div></div>
        <div class="table-wrap"><table><thead><tr><th>Chemin</th><th>Type</th><th>Taille</th><th></th></tr></thead><tbody>
          ${files.length ? files.map((file) => `<tr><td class="mono small">${esc(file.path)}</td><td><span class="badge">${esc(file.kind)}</span></td><td class="mono small">${bytes(file.content)}</td><td><div class="btn-row"><button class="btn small ghost" data-action="preview-artifact" data-path="${esc(file.path)}">Voir</button><button class="btn small" data-action="download-artifact" data-path="${esc(file.path)}">Télécharger</button></div></td></tr>`).join('') : `<tr><td colspan="4"><div class="empty">Aucun artefact sélectionné.</div></td></tr>`}
        </tbody></table></div>
      </div>
      <div class="grid cols-3">
        ${Object.entries(groups).map(([kind, entries]) => `<div class="card"><div class="card-head"><div><h3>${esc(kind)}</h3><p>${entries.length} fichier(s)</p></div></div><div class="small muted">${entries.slice(0, 6).map((entry) => `<div class="mono break">${esc(entry.path)}</div>`).join('')}${entries.length > 6 ? `<div>+ ${entries.length - 6} autre(s)</div>` : ''}</div></div>`).join('')}
      </div>`
  }

  const CATALOG_EDITABLE = ['rules', 'agents', 'skills', 'hooks', 'mcp', 'models']

  function catalogEntries(tab) {
    return catalogCollection(state.catalogDraft, tab)
  }

  function catalogValue(tab) {
    if (tab === 'mcp') return state.catalogDraft.mcp
    if (tab === 'models') return state.catalogDraft.models
    return state.catalogDraft[tab]
  }

  function catalogTemplate(tab) {
    const templates = {
      rules: { file: 'nouvelle-regle.md', title: 'Nouvelle règle', summary: '', content: '# Nouvelle règle\n' },
      agents: { name: 'nouvel-agent', description: '', tools: ['Read'], content: '---\nname: nouvel-agent\ndescription: …\n---\n' },
      hooks: { name: 'nouveau-hook.mjs', summary: '', content: '#!/usr/bin/env node\n' },
      skills: {
        name: 'nouveau-skill',
        description: '',
        files: [{ path: 'skills/nouveau-skill/SKILL.md', content: '---\nname: nouveau-skill\ndescription: …\n---\n' }],
      },
      mcp: { id: 'nouveau-serveur', source: 'local', transport: 'stdio', command: 'node', enabled: false, trust: 'unverified', criticality: 'optional' },
      models: {
        id: 'nouveau-modele',
        contextWindow: 0,
        maxOutputTokens: 0,
        inputModalities: ['text'],
        outputModalities: ['text'],
        effort: { supportedLevels: ['low', 'high'], defaultLevel: 'high' },
        deprecated: false,
      },
    }
    return clone(templates[tab])
  }

  function catalogModified(tab) {
    return JSON.stringify(catalogEntries(tab)) !== JSON.stringify(catalogCollection(DATA.catalog, tab))
  }

  function validateEntries(tab, entries) {
    if (tab === 'mcp') {
      return validateCatalogTab(tab, { ...state.catalogDraft.mcp, servers: entries })
    }
    if (tab === 'models') {
      return validateCatalogTab(tab, { ...state.catalogDraft.models, models: entries })
    }
    return validateCatalogTab(tab, entries)
  }

  function applyEntries(tab, entries) {
    const checked = validateEntries(tab, entries)
    if (!checked.ok) {
      toast(checked.error, 'err')
      return false
    }
    state.catalogDraft = replaceCatalogCollection(state.catalogDraft, tab, checked.values)
    render()
    return true
  }

  function parseEditor(text, label) {
    try {
      return { ok: true, value: JSON.parse(text) }
    } catch (error) {
      toast(`${label}: JSON invalide — ${error.message}`, 'err')
      return { ok: false }
    }
  }

  function catalogIndex(tab, name) {
    return catalogEntries(tab).findIndex((entry) => catalogEntryKey(tab, entry) === name)
  }

  function filteredCatalog() {
    const query = state.catalogSearch.trim().toLowerCase()
    const tab = state.catalogTab
    if (tab === 'mcp') {
      return state.catalogDraft.mcp.servers.filter((server) => !query || `${server.id} ${server.transport} ${server.trust}`.toLowerCase().includes(query))
    }
    if (tab === 'models') {
      return state.catalogDraft.models.models.filter((model) => !query || `${model.id} ${model.inputModalities}`.toLowerCase().includes(query))
    }
    if (tab === 'placeholders') {
      return DATA.placeholders.filter((name) => !query || name.toLowerCase().includes(query))
    }
    const items = state.catalogDraft[tab] ?? []
    return items.filter((item) => {
      const haystack = `${item.name ?? item.file ?? ''} ${item.title ?? ''} ${item.description ?? ''} ${item.summary ?? ''}`.toLowerCase()
      return !query || haystack.includes(query)
    })
  }

  function catalogListHtml() {
    const tab = state.catalogTab
    const items = filteredCatalog()
    if (items.length === 0) return '<div class="empty">Aucun élément pour ce filtre.</div>'
    if (tab === 'mcp') {
      return `<div class="table-wrap"><table><thead><tr><th>Serveur</th><th>Transport</th><th>État</th><th>Confiance</th><th>Criticité</th><th>Actions</th></tr></thead><tbody>${items.map((server) => `<tr><td class="mono small">${esc(server.id)}</td><td>${esc(server.transport)}</td><td><span class="badge ${server.enabled ? 'ok' : 'warn'}">${server.enabled ? 'actif' : 'désactivé'}</span></td><td>${esc(server.trust)}</td><td>${esc(server.criticality)}</td><td><div class="btn-row"><button class="btn small ghost" data-action="catalog-edit" data-kind="mcp" data-name="${esc(server.id)}">Modifier</button><button class="btn small danger" data-action="catalog-delete" data-kind="mcp" data-name="${esc(server.id)}">Supprimer</button></div></td></tr>`).join('')}</tbody></table></div>`
    }
    if (tab === 'models') {
      return `<div class="table-wrap"><table><thead><tr><th>Modèle</th><th>Entrées</th><th>Contexte</th><th>Sortie max</th><th>Effort</th><th>Actions</th></tr></thead><tbody>${items.map((model) => `<tr><td class="mono small">${esc(model.id)}</td><td>${esc((model.inputModalities ?? []).join(', '))}</td><td class="mono small">${Number(model.contextWindow).toLocaleString('fr-FR')}</td><td class="mono small">${Number(model.maxOutputTokens).toLocaleString('fr-FR')}</td><td>${esc((model.effort?.supportedLevels ?? []).join(', '))}</td><td><div class="btn-row"><button class="btn small ghost" data-action="catalog-edit" data-kind="models" data-name="${esc(model.id)}">Modifier</button><button class="btn small danger" data-action="catalog-delete" data-kind="models" data-name="${esc(model.id)}">Supprimer</button></div></td></tr>`).join('')}</tbody></table></div>`
    }
    if (tab === 'placeholders') {
      return `<div class="table-wrap"><table><thead><tr><th>Jeton</th><th>Rôle</th></tr></thead><tbody>${items.map((name) => `<tr><td class="mono small">{{${esc(name)}}}</td><td class="small muted">Résolu au rendu avec le contexte du poste.</td></tr>`).join('')}</tbody></table></div>`
    }
    return `<div class="catalog-grid">${items.map((item) => {
      const name = item.name ?? item.file ?? item.title
      const summary = item.description ?? item.summary ?? ''
      const meta = []
      if (item.model) meta.push(`<span class="badge">${esc(item.model)}</span>`)
      if (item.version) meta.push(`<span class="badge info">v${esc(item.version)}</span>`)
      if (item.paths?.length) meta.push(`<span class="badge">${item.paths.length} chemin(s)</span>`)
      if (item.files) meta.push(`<span class="badge">${item.files.length} fichier(s)</span>`)
      return `<article class="catalog-card"><h3 class="mono">${esc(name)}</h3><p>${esc(summary).slice(0, 280)}${summary.length > 280 ? '…' : ''}</p><div class="meta">${meta.join('')}</div><div class="btn-row" style="margin-top:6px"><button class="btn small ghost" data-action="catalog-detail" data-kind="${esc(tab)}" data-name="${esc(name)}">Détails</button><button class="btn small ghost" data-action="catalog-edit" data-kind="${esc(tab)}" data-name="${esc(name)}">Modifier</button><button class="btn small danger" data-action="catalog-delete" data-kind="${esc(tab)}" data-name="${esc(name)}">Supprimer</button></div></article>`
    }).join('')}</div>`
  }

  function catalogView() {
    const tabs = [
      ['rules', 'Règles'],
      ['agents', 'Agents'],
      ['skills', 'Skills'],
      ['hooks', 'Hooks'],
      ['mcp', 'MCP'],
      ['models', 'Modèles'],
      ['placeholders', 'Placeholders'],
    ]
    return `${pageHeader('Catalogue', 'Explorez les règles, agents, skills, hooks, serveurs MCP, modèles et placeholders embarqués.')}
      <div class="card">
        <div class="tabs">${tabs.map(([key, label]) => `<button class="tab ${state.catalogTab === key ? 'active' : ''}" data-action="catalog-tab" data-key="${key}">${label}</button>`).join('')}</div>
        <div class="field" style="max-width:520px"><label for="catalog-search">Rechercher</label><input id="catalog-search" type="search" data-search="catalog" value="${esc(state.catalogSearch)}" placeholder="Nom, description, mot-clé…"></div>
      </div>
      <div class="card">
        <div class="card-head"><div><h2>${esc(tabs.find(([key]) => key === state.catalogTab)?.[1] ?? '')}</h2><p id="catalog-count">${filteredCatalog().length} élément(s)</p></div><span class="badge ${CATALOG_EDITABLE.includes(state.catalogTab) && catalogModified(state.catalogTab) ? 'warn' : 'info'}">${CATALOG_EDITABLE.includes(state.catalogTab) && catalogModified(state.catalogTab) ? 'modifié en mémoire' : 'données du build'}</span></div>
        <div class="btn-row" style="margin-bottom:12px">
          <button class="btn small" data-action="catalog-add" ${CATALOG_EDITABLE.includes(state.catalogTab) ? '' : 'disabled'}>Ajouter</button>
          <button class="btn small" data-action="catalog-bulk-edit" ${CATALOG_EDITABLE.includes(state.catalogTab) ? '' : 'disabled'}>Éditer le lot (JSON)</button>
          <button class="btn small ghost" data-action="catalog-export" ${CATALOG_EDITABLE.includes(state.catalogTab) ? '' : 'disabled'}>Exporter</button>
          <button class="btn small ghost" data-action="catalog-reset" ${CATALOG_EDITABLE.includes(state.catalogTab) && catalogModified(state.catalogTab) ? '' : 'disabled'}>Réinitialiser</button>
        </div>
        <div id="catalog-list">${catalogListHtml()}</div>
      </div>`
  }

  function pluginItems() {
    const plugins = DATA.catalog.plugins.plugins ?? []
    const query = state.pluginSearch.trim().toLowerCase()
    return plugins.filter((plugin) => {
      const status = plugin.enabled ? 'active' : 'inactive'
      if (state.pluginFilter !== 'all' && state.pluginFilter !== status) return false
      return !query || `${plugin.name} ${plugin.category} ${plugin.description} ${plugin.marketplace}`.toLowerCase().includes(query)
    })
  }

  function pluginsView() {
    const plugins = DATA.catalog.plugins.plugins ?? []
    const active = plugins.filter((plugin) => plugin.enabled).length
    const marketplaces = DATA.catalog.plugins.marketplaces ?? []
    return `${pageHeader('Plugins et marketplaces', 'Instantané de l’inventaire local ; la vue Opérations CLI gère les plugins via le pont.')}
      <div class="grid cols-3">
        <div class="stat"><div class="stat-label">Plugins</div><div class="stat-value">${plugins.length}</div><div class="stat-sub">${active} actifs · ${plugins.length - active} désactivés</div></div>
        <div class="stat"><div class="stat-label">Marketplaces</div><div class="stat-value">${marketplaces.length}</div><div class="stat-sub">dépôts configurés ou connus</div></div>
        <div class="stat"><div class="stat-label">Snapshot</div><div class="stat-value" style="font-size:17px">${esc(DATA.catalog.plugins.generatedAt ?? 'local')}</div><div class="stat-sub">à revérifier lors des mises à jour</div></div>
      </div>
      <div class="card">
        <div class="btn-row">
          ${[['all', 'Tous'], ['active', 'Actifs'], ['inactive', 'Désactivés']].map(([key, label]) => `<button class="btn small ${state.pluginFilter === key ? 'primary' : ''}" data-action="plugin-filter" data-key="${key}">${label}</button>`).join('')}
          <input type="search" data-search="plugins" value="${esc(state.pluginSearch)}" placeholder="Rechercher un plugin…" style="max-width:320px;margin-left:auto">
        </div>
      </div>
      <div class="card">
        <div class="table-wrap"><table><thead><tr><th>Plugin</th><th>Catégorie</th><th>Marketplace</th><th>Version</th><th>État</th><th></th></tr></thead><tbody id="plugin-table">
          ${pluginItems().map((plugin) => `<tr><td><strong class="mono">${esc(plugin.name)}</strong><div class="small muted">${esc(plugin.description).slice(0, 120)}${plugin.description.length > 120 ? '…' : ''}</div></td><td>${esc(plugin.category)}</td><td class="small">${esc(plugin.marketplace)}</td><td class="mono small">${esc(plugin.version)}</td><td><span class="badge ${plugin.enabled ? 'ok' : 'warn'}">${plugin.enabled ? 'actif' : 'désactivé'}</span></td><td><button class="btn small ghost" data-action="plugin-detail" data-name="${esc(plugin.name)}">Détails</button></td></tr>`).join('') || `<tr><td colspan="6"><div class="empty">Aucun plugin ne correspond.</div></td></tr>`}
        </tbody></table></div>
      </div>
      <div class="card">
        <div class="card-head"><div><h2>Marketplaces</h2><p>Un marketplace est un dépôt Git qui distribue des plugins.</p></div></div>
        <div class="catalog-grid">
          ${marketplaces.map((marketplace) => `<article class="catalog-card"><h3 class="mono">${esc(marketplace.name)}</h3><p>${esc(marketplace.description ?? '')}</p><div class="meta"><span class="badge">${esc(marketplace.plugins ?? 0)} plugin(s)</span><span class="badge info">${esc(marketplace.active ?? 0)} actif(s)</span>${marketplace.license ? `<span class="badge">${esc(marketplace.license)}</span>` : ''}</div><a class="btn small ghost" href="${safeUrl(marketplace.repo)}" target="_blank" rel="noreferrer">Dépôt ${icon('external')}</a></article>`).join('')}
        </div>
      </div>`
  }

  function diffArtifacts() {
    const files = artifactList()
    return files.map((file) => {
      const current = state.targetFiles.get(file.path)
      const action = current === undefined || current === null ? 'create' : current === file.content ? 'unchanged' : 'update'
      return { ...file, current, action }
    })
  }

  function deployView() {
    let files = []
    let error = null
    try {
      files = artifactList()
    } catch (caught) {
      error = caught
    }
    if (!state.target) {
      return `${pageHeader('Déploiement', 'Choisissez une cible, comparez, sauvegardez puis écrivez les fichiers gérés.')}
        ${error ? `<div class="notice err">${esc(error.message)}</div>` : ''}
        <div class="grid cols-2">
          <div class="card">
            <div class="card-head"><div><h2>Déploiement direct</h2><p>Recommandé sur Chromium, Edge ou Brave.</p></div><span class="badge ${SUPPORTS_FS ? 'ok' : 'warn'}">${SUPPORTS_FS ? 'disponible' : 'indisponible'}</span></div>
            <p class="small muted">L’interface demandera un dossier cible, lira les fichiers existants, calculera un diff, sauvegardera les fichiers remplacés puis écrira les artefacts sélectionnés.</p>
            <div class="btn-row" style="margin-top:14px"><button class="btn primary" data-action="pick-target" ${SUPPORTS_FS ? '' : 'disabled'}>${icon('folder')} Choisir le dossier cible</button><button class="btn" data-action="download-zip">${icon('download')} Exporter le ZIP</button></div>
            ${SUPPORTS_FS ? '' : '<div class="notice warn" style="margin-top:14px">Ce navigateur ne fournit pas File System Access. Utilisez le ZIP et la CLI, ou ouvrez la page dans Chromium/Edge.</div>'}
          </div>
          <div class="card">
            <div class="card-head"><div><h2>Ce qui sera écrit</h2><p>${files.length} fichier(s), ${files.length ? bytes(totalArtifactBytes(files)) : 'rendu indisponible'}.</p></div></div>
            <div class="list">${files.slice(0, 8).map((file) => `<div class="list-item"><div><h4 class="mono small">${esc(file.path)}</h4><p>${esc(file.kind)}</p></div><span class="badge">${bytes(file.content)}</span></div>`).join('')}${files.length > 8 ? `<div class="small muted">+ ${files.length - 8} autre(s)</div>` : ''}</div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2>Procédure</h2><p>La cible n’est jamais supprimée en bloc : seuls les fichiers du manifeste sont retirés.</p></div></div>
          <div class="grid cols-4">
            <div class="stat"><div class="stat-label">1</div><div class="stat-sub">Choisir la cible</div></div>
            <div class="stat"><div class="stat-label">2</div><div class="stat-sub">Comparer le diff</div></div>
            <div class="stat"><div class="stat-label">3</div><div class="stat-sub">Sauvegarder puis écrire</div></div>
            <div class="stat"><div class="stat-label">4</div><div class="stat-sub">Vérifier ou désinstaller</div></div>
          </div>
        </div>`
    }
    let diff = []
    try {
      diff = diffArtifacts()
    } catch (caught) {
      error = caught
    }
    const changed = diff.filter((entry) => entry.action !== 'unchanged').length
    const platform = values()
    const expectedTarget = String(platform.CLAUDE_DIR ?? '').split(/[\\/]/).filter(Boolean).pop()
    const hostOs = detectOs()
    const osMismatch = state.os !== hostOs
    const targetMismatch = Boolean(state.targetName && expectedTarget && state.targetName !== expectedTarget)
    return `${pageHeader('Déploiement', `Cible : ${state.targetName ?? ''}`, '<button class="btn small" data-action="refresh-target">Actualiser</button>')}
      ${error ? `<div class="notice err">${esc(error.message)}</div>` : ''}
      ${osMismatch ? `<div class="notice warn">OS cible <span class="mono">${esc(state.os)}</span> différent du poste <span class="mono">${esc(hostOs)}</span>. La CLI refuse ce déploiement ; utilisez l’export ou changez d’OS.</div>` : ''}
      ${targetMismatch ? `<div class="notice warn">Le dossier choisi s’appelle <span class="mono">${esc(state.targetName)}</span> mais <span class="mono">CLAUDE_DIR</span> se termine par <span class="mono">${esc(expectedTarget)}</span>. Ajustez le contexte ou choisissez le bon dossier.</div>` : ''}
      <div class="grid cols-4">
        <div class="stat"><div class="stat-label">Cible</div><div class="stat-value" style="font-size:17px">${esc(state.targetName ?? '')}</div><div class="stat-sub">${SUPPORTS_FS ? 'accès direct' : 'lecture seule'}</div></div>
        <div class="stat"><div class="stat-label">Fichiers</div><div class="stat-value">${diff.length}</div><div class="stat-sub">${changed} à écrire</div></div>
        <div class="stat"><div class="stat-label">Manifeste</div><div class="stat-value" style="font-size:17px">${state.targetManifest ? `v${esc(state.targetManifest.version)}` : 'absent'}</div><div class="stat-sub">${state.targetManifest ? esc(when(state.targetManifest.generatedAt)) : 'aucun déploiement UI'}</div></div>
        <div class="stat"><div class="stat-label">Sauvegardes</div><div class="stat-value">${state.backups.length}</div><div class="stat-sub">dossiers disponibles</div></div>
      </div>
      <div class="card">
        <div class="card-head"><div><h2>Diff de déploiement</h2><p>Comparaison octet à octet avec la cible.</p></div><div class="btn-row"><button class="btn primary" data-action="apply-target" ${changed && !osMismatch && !targetMismatch ? '' : 'disabled'}>${icon('play')} Appliquer ${changed} changement(s)</button><button class="btn" data-action="download-zip">ZIP</button></div></div>
        <div class="table-wrap"><table><thead><tr><th>Chemin</th><th>Type</th><th>Action</th><th>Taille</th><th></th></tr></thead><tbody>
          ${diff.map((entry) => `<tr><td class="mono small">${esc(entry.path)}</td><td><span class="badge">${esc(entry.kind)}</span></td><td><span class="badge ${entry.action === 'unchanged' ? 'ok' : entry.action === 'create' ? 'info' : 'warn'}">${entry.action === 'unchanged' ? 'inchangé' : entry.action === 'create' ? 'créer' : 'mettre à jour'}</span></td><td class="mono small">${bytes(entry.content)}</td><td><div class="btn-row"><button class="btn small ghost" data-action="preview-artifact" data-path="${esc(entry.path)}">Voir</button>${entry.current !== null && entry.current !== undefined ? `<button class="btn small danger" data-action="remove-target-file" data-path="${esc(entry.path)}">Retirer</button>` : ''}</div></td></tr>`).join('')}
        </tbody></table></div>
      </div>
      <div class="grid cols-2">
        <div class="card">
          <div class="card-head"><div><h2>Manifeste et sauvegardes</h2><p>Le manifeste permet une désinstallation ciblée.</p></div></div>
          ${state.targetManifest ? `<pre class="code" style="max-height:260px">${esc(JSON.stringify(state.targetManifest, null, 2))}</pre>` : '<div class="notice">Aucun manifeste UI dans cette cible. Le déploiement CLI peut en avoir créé un autre.</div>'}
          <label class="capability" style="margin-top:10px"><input type="checkbox" data-restore-on-uninstall ${state.restoreOnUninstall ? 'checked' : ''}> À la désinstallation, restaurer la sauvegarde au lieu de supprimer</label>
          <div class="btn-row" style="margin-top:10px"><button class="btn small" data-action="verify-target">Vérifier</button><button class="btn small danger" data-action="uninstall-target">Désinstaller</button><button class="btn small ghost" data-action="restore-backup" ${state.backups.length ? '' : 'disabled'}>Restaurer la dernière sauvegarde</button><button class="btn small ghost" data-action="clean-backups" ${state.backups.length ? '' : 'disabled'}>Nettoyer les sauvegardes</button></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2>Sauvegardes disponibles</h2><p>Créées avant chaque écriture.</p></div></div>
          ${state.backups.length ? `<div class="list">${state.backups.map((name) => `<div class="list-item"><div><h4 class="mono small">${esc(name)}</h4><p>claude-config-backups/${esc(name)}</p></div><button class="btn small ghost" data-action="restore-backup" data-backup="${esc(name)}">Restaurer</button></div>`).join('')}</div>` : '<div class="empty">Aucune sauvegarde.</div>'}
        </div>
      </div>`
  }

  function bridgeHeaders() {
    return { authorization: `Bearer ${BRIDGE?.token ?? ''}` }
  }

  async function bridgeRequest(path, options = {}) {
    if (!BRIDGE) throw new Error('Pont CLI indisponible : lancez ui/launch.mjs.')
    const response = await fetch(path, {
      ...options,
      headers: {
        ...bridgeHeaders(),
        ...(options.body ? { 'content-type': 'application/json' } : {}),
        ...(options.headers ?? {}),
      },
    })
    let data = null
    try {
      data = await response.json()
    } catch {
      data = null
    }
    if (!response.ok) throw new Error(data?.error ?? `HTTP ${response.status}`)
    return data
  }

  async function refreshBridge() {
    if (!BRIDGE) return
    try {
      state.bridgeHealth = await bridgeRequest('/api/health')
      state.project = state.bridgeHealth.project ?? state.project
      state.lastHealthAt = Date.now()
      state.bridgeError = null
    } catch (error) {
      state.bridgeError = error.message
      state.bridgeHealth = null
    }
    render()
  }

  async function refreshAll() {
    if (state.refreshing) return
    state.refreshing = true
    render()
    try {
      if (BRIDGE) await refreshBridge()
      else render()
      if (state.bridgeError) toast(`Pont indisponible : ${state.bridgeError}`, 'err')
      else toast(tr('Vue actualisée.', 'View refreshed.'), 'ok')
    } catch (error) {
      toast(`Actualisation impossible : ${error.message}`, 'err')
    } finally {
      state.refreshing = false
      render()
    }
  }

  function cliOptions() {
    const target = document.querySelector('#cli-target')?.value?.trim() || state.bridgeHealth?.target || ''
    const os = document.querySelector('#cli-os')?.value || state.os
    const profile = document.querySelector('#cli-profile')?.value || state.profile
    const machine = document.querySelector('#cli-machine')?.value || ''
    const artifact = (name) => Boolean(document.querySelector(`[data-cli-artifact="${name}"]`)?.checked)
    return {
      target,
      os,
      profile,
      machine: machine || null,
      hooks: artifact('hooks'),
      agents: artifact('agents'),
      claudeMd: artifact('claudeMd'),
      rules: artifact('rules'),
      skills: artifact('skills'),
    }
  }

  async function runBridge(action, options = {}) {
    if (!BRIDGE) {
      toast('Pont CLI indisponible.', 'err')
      return
    }
    state.bridgeBusy = true
    state.bridgeError = null
    state.bridgeResult = null
    render()
    try {
      const result = await bridgeRequest('/api/run', {
        method: 'POST',
        body: JSON.stringify({ action, options }),
      })
      state.bridgeResult = result
      if (result.ok) toast(`${action} : terminé.`, 'ok')
      else toast(`${action} : code ${result.code ?? 'inconnu'}.`, 'err')
    } catch (error) {
      state.bridgeError = error.message
      toast(error.message, 'err')
    } finally {
      state.bridgeBusy = false
      render()
    }
  }

  function bridgeResultText(result) {
    if (!result) return ''
    const lines = [
      `$ ${result.command ?? ''}`,
      `exit=${result.code ?? 'signal'}${result.signal ? ` signal=${result.signal}` : ''} · ${result.durationMs ?? '?'} ms${result.truncated ? ' · sortie tronquée' : ''}`,
      '',
      result.stdout ?? '',
    ]
    if (result.stderr) lines.push('', '--- stderr ---', result.stderr)
    return lines.join('\n')
  }

  function operationsView() {
    if (!BRIDGE) {
      return `${pageHeader('Opérations CLI', 'Le mode application n’est pas connecté au pont local.')}
        <div class="notice warn"><strong>Mode statique.</strong> La page peut configurer, prévisualiser, exporter et, selon le navigateur, écrire via File System Access. Pour exécuter la CLI du dépôt, lancez le mode application :</div>
        <div class="code-block">node ui/launch.mjs --repo /chemin/vers/claude-config</div>
        <p class="small muted">La fenêtre Chromium/Edge s’ouvre en mode <span class="mono">--app</span>, sans barre d’adresse. Le pont écoute uniquement sur 127.0.0.1 et exige un jeton injecté dans la page.</p>
        <div class="btn-row"><a class="btn" href="#/deploy">Déploiement File System Access</a><a class="btn ghost" href="#/about">À propos</a></div>`
    }
    const health = state.bridgeHealth
    const repoReady = Boolean(health?.repo)
    const disabled = !repoReady || state.bridgeBusy ? 'disabled' : ''
    const actions = [
      ['doctor', 'Diagnostic', 'doctor'],
      ['inventory', 'Inventaire', 'inventory'],
      ['status', 'État', 'status'],
      ['validate', 'Validation complète', 'validate'],
      ['secret-scan', 'Scan de secrets', 'secret-scan'],
      ['smoke', 'Smoke simulation', 'play'],
      ['ui-check', 'Build UI', 'ui-check'],
    ]
    return `${pageHeader('Opérations CLI', 'Pilotez la CLI du dépôt par le pont local, sans shell arbitraire.', '<button class="btn small" data-action="bridge-refresh">Rafraîchir</button>')}
      ${state.bridgeError ? `<div class="notice err">${esc(state.bridgeError)}</div>` : ''}
      ${!health ? '<div class="card"><div class="skeleton stack"><span></span><span></span><span></span></div><p class="small muted" style="margin-top:10px">Connexion au pont local…</p></div>' : `
      <div class="grid cols-4">
        <div class="stat"><div class="stat-label">Pont</div><div class="stat-value" style="font-size:17px">connecté</div><div class="stat-sub">127.0.0.1 · jeton local</div></div>
        <div class="stat"><div class="stat-label">Dépôt</div><div class="stat-value break" style="font-size:15px">${esc(health.repoPath ?? 'non configuré')}</div><div class="stat-sub">${repoReady ? 'CLI disponible' : 'mode statique'}</div></div>
        <div class="stat"><div class="stat-label">Version</div><div class="stat-value">${esc(health.version)}</div><div class="stat-sub">référentiel</div></div>
        <div class="stat"><div class="stat-label">Cible par défaut</div><div class="stat-value break" style="font-size:15px">${esc(health.target ?? '—')}</div><div class="stat-sub">déploiement / diagnostic</div></div>
      </div>`}
      ${health && !repoReady ? `<div class="notice warn">Aucun dépôt CLI configuré. Relancez <span class="mono">node ui/launch.mjs --repo /chemin/vers/claude-config</span>.</div>` : ''}
      <div class="notice info">Projet de référence : <span class="mono">${esc(state.project ?? health?.project ?? 'non fourni')}</span></div>
      <div class="card">
        <div class="card-head"><div><h2>Actions rapides</h2><p>Chaque action appelle un outil allowlisté du dépôt, avec sortie, code et durée.</p></div></div>
        <div class="btn-row">${actions.map(([action, label, iconName]) => `<button class="btn" data-action="bridge-run" data-cli="${action}" ${disabled}>${icon(iconName)} ${label}</button>`).join('')}<button class="btn" data-action="bridge-render" ${disabled}>${icon('layers')} Rendu JSON</button><button class="btn" data-action="bridge-ui-update" ${disabled}>${icon('download')} Mettre à jour l’UI</button></div>
      </div>
      <div class="grid cols-2">
        <div class="card">
          <div class="card-head"><div><h2>Déploiement CLI</h2><p>Le pont exige une confirmation pour <span class="mono">--apply</span> et confine la cible.</p></div><span class="badge ${repoReady ? 'ok' : 'warn'}">${repoReady ? 'prêt' : 'dépôt absent'}</span></div>
          <div class="form-grid">
            <div class="field full"><label for="cli-target">Cible</label><input id="cli-target" type="text" value="${esc(health?.target ?? '')}" placeholder="/home/utilisateur/.claude"></div>
            <div class="field"><label for="cli-os">OS</label><select id="cli-os">${['linux', 'windows'].map((os) => `<option value="${os}" ${state.os === os ? 'selected' : ''}>${os}</option>`).join('')}</select></div>
            <div class="field"><label for="cli-profile">Profil</label><select id="cli-profile">${Object.keys(DATA.settings.profiles).sort().map((profile) => `<option value="${esc(profile)}" ${state.profile === profile ? 'selected' : ''}>${esc(profile)}</option>`).join('')}</select></div>
            <div class="field"><label for="cli-machine">Machine</label><select id="cli-machine"><option value="">Aucune</option>${Object.keys(DATA.settings.machines).sort().map((machine) => `<option value="${esc(machine)}" ${state.machine === machine ? 'selected' : ''}>${esc(machine)}</option>`).join('')}</select></div>
            <div class="field"><label>Artefacts</label><div class="btn-row">${[['hooks', 'hooks'], ['agents', 'agents'], ['claudeMd', 'CLAUDE.md'], ['rules', 'règles'], ['skills', 'skills']].map(([key, label]) => `<label class="capability"><input type="checkbox" data-cli-artifact="${key}" checked> ${label}</label>`).join('')}</div></div>
          </div>
          <div class="btn-row" style="margin-top:12px"><button class="btn" data-action="bridge-deploy-check" ${disabled}>Simuler</button><button class="btn primary" data-action="bridge-deploy-apply" ${disabled}>${icon('play')} Appliquer</button><button class="btn danger" data-action="bridge-undeploy" ${disabled}>Désinstaller</button></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2>Sortie</h2><p>stdout, stderr, code et durée de la dernière action.</p></div><span class="badge ${state.bridgeBusy ? 'warn' : state.bridgeResult?.ok ? 'ok' : 'info'}">${state.bridgeBusy ? 'exécution' : state.bridgeResult?.ok ? 'ok' : 'en attente'}</span></div>
          ${state.bridgeBusy ? '<div class="notice">Exécution de la commande… <button class="btn small danger" data-action="bridge-cancel">Annuler</button></div>' : state.bridgeResult ? `<pre class="code">${esc(bridgeResultText(state.bridgeResult))}</pre><div class="btn-row" style="margin-top:10px"><button class="btn small ghost" data-action="copy" data-copy="${esc(state.bridgeResult.command ?? '')}">Copier la commande</button></div>` : '<div class="empty">Lancez une action pour afficher sa sortie.</div>'}
        </div>
      </div>
      <div class="card">
        <div class="card-head"><div><h2>Plugins</h2><p>Liste, installe, met à jour ou désinstalle via <span class="mono">claude plugin</span>. Les opérations d’écriture demandent confirmation.</p></div></div>
        <div class="form-grid">
          <div class="field full"><label for="cli-plugin">Plugin</label><input id="cli-plugin" type="text" placeholder="plugin ou plugin@marketplace" autocomplete="off"></div>
        </div>
        <div class="btn-row" style="margin-top:10px"><button class="btn" data-action="bridge-plugin" data-plugin-action="list" ${disabled}>Lister</button><button class="btn" data-action="bridge-plugin" data-plugin-action="install" ${disabled}>Installer</button><button class="btn" data-action="bridge-plugin" data-plugin-action="update" ${disabled}>Mettre à jour</button><button class="btn danger" data-action="bridge-plugin" data-plugin-action="uninstall" ${disabled}>Désinstaller</button></div>
      </div>
      <div class="notice small">Le pont n’exécute pas de shell arbitraire : seules les actions nommées ci-dessus sont disponibles. Les secrets restent hors périmètre ; les revues LLM et les opérations privilégiées ne sont pas exposées.</div>`
  }

  function supervisionView() {
    const data = state.supervisor
    const health = data?.health
    const queue = data?.queue
    const models = data?.models?.models ?? []
    const mcp = data?.mcp?.servers ?? []
    const backups = data?.backups?.backups ?? []
    const disabled = BRIDGE ? '' : 'disabled'
    return `${pageHeader('Supervision', 'Santé, file, modèles, MCP et sauvegardes du superviseur local, en lecture seule.', `<button class="btn small" data-action="supervisor-refresh" ${disabled}>${icon('refresh')} Actualiser</button>`)}
      ${!BRIDGE ? `<div class="notice warn">La supervision nécessite le pont local. Lancez <span class="mono">node tools/supervisor/server.mjs</span> puis <span class="mono">node ui/launch.mjs --repo …</span> avec <span class="mono">SUPERVISOR_URL</span> et <span class="mono">SUPERVISOR_TOKEN</span> si nécessaire.</div><div class="card"><div class="card-head"><div><h2>Serveur de supervision</h2><p>API lecture seule, jeton et TLS hors boucle locale.</p></div></div><pre class="code">SUPERVISOR_TOKEN=… node tools/supervisor/server.mjs --port 7317
# puis ouvrir http://127.0.0.1:7317/</pre></div>` : ''}
      ${BRIDGE && !data ? '<div class="notice">Aucune donnée chargée. Vérifiez que le serveur écoute et que SUPERVISOR_URL / SUPERVISOR_TOKEN sont définis pour le pont, puis actualisez.</div>' : ''}
      ${state.bridgeResult && !state.bridgeResult.ok ? `<div class="notice err"><pre class="code">${esc(bridgeResultText(state.bridgeResult))}</pre></div>` : ''}
      ${data ? `<div class="grid cols-4">
        <div class="stat"><div class="stat-label">Santé</div><div class="stat-value" style="font-size:17px">${esc(health?.status ?? '—')}</div><div class="stat-sub">${esc(health?.version ?? '')} · ${esc(health?.time ?? '')}</div></div>
        <div class="stat"><div class="stat-label">File</div><div class="stat-value">${queue?.configured ? esc(queue.stats?.total ?? 0) : 'non configurée'}</div><div class="stat-sub">${queue?.configured ? Object.entries(queue.stats?.byState ?? {}).map(([key, value]) => `${esc(key)}:${esc(value)}`).join(' · ') : 'orchestrateur absent'}</div></div>
        <div class="stat"><div class="stat-label">Modèles</div><div class="stat-value">${models.length}</div><div class="stat-sub">${models.map((model) => esc(model.id)).join(', ')}</div></div>
        <div class="stat"><div class="stat-label">MCP</div><div class="stat-value">${mcp.length}</div><div class="stat-sub">${mcp.filter((server) => server.enabled !== false).length} actif(s)</div></div>
      </div>` : ''}
      ${data ? `<div class="grid cols-2">
        <div class="card"><div class="card-head"><div><h2>Sauvegardes claude-mem</h2><p>Nom, date et vérification du manifeste.</p></div></div>${backups.length ? `<div class="list">${backups.map((backup) => `<div class="list-item"><div><h4 class="mono">${esc(backup.name)}</h4><p>${esc(backup.createdAt ?? 'date inconnue')} · ${esc(backup.files?.length ?? 0)} fichier(s)</p></div><span class="badge ${backup.verified ? 'ok' : 'warn'}">${backup.verified ? 'vérifiée' : 'sans manifeste'}</span></div>`).join('')}</div>` : '<div class="empty">Aucune sauvegarde.</div>'}</div>
        <div class="card"><div class="card-head"><div><h2>Serveurs MCP</h2><p>État et transport, sans secret.</p></div></div><div class="list">${mcp.map((server) => `<div class="list-item"><div><h4 class="mono">${esc(server.id)}</h4><p>${esc(server.transport)} · ${esc(server.trust)}</p></div><span class="badge ${server.enabled === false ? 'warn' : 'ok'}">${server.enabled === false ? 'désactivé' : 'actif'}</span></div>`).join('')}</div></div>
      </div>` : ''}
      <div class="notice small">Lecture seule. L’URL et le jeton viennent de l’environnement du pont, jamais de cette page ; HTTP est limité à la boucle locale et HTTPS est vérifié par Node.</div>`
  }

  function maintenanceView() {
    return `${pageHeader('Maintenance', 'Inspectez le manifeste, vérifiez la cible, restaurez une sauvegarde ou nettoyez les fichiers gérés.')}
      ${!state.target ? `<div class="notice warn">Aucune cible sélectionnée. Choisissez un dossier pour activer la maintenance directe.</div><div class="btn-row"><button class="btn primary" data-action="pick-target">Choisir la cible</button></div>` : `
        <div class="grid cols-2">
          <div class="card"><div class="card-head"><div><h2>Diagnostic de la cible</h2><p>${esc(state.targetName ?? '')}</p></div><button class="btn small" data-action="verify-target">Vérifier</button></div><div class="kv"><dt>Manifeste</dt><dd>${state.targetManifest ? `v${esc(state.targetManifest.version)} · ${esc(when(state.targetManifest.generatedAt))}` : 'absent'}</dd><dt>Fichiers gérés</dt><dd>${esc(Array.isArray(state.targetManifest?.files) ? state.targetManifest.files.length : 0)}</dd><dt>Sauvegardes</dt><dd>${esc(state.backups.length)}</dd><dt>settings.json</dt><dd>${state.targetSettings ? esc(bytes(state.targetSettings)) : 'absent'}</dd></div></div>
          <div class="card"><div class="card-head"><div><h2>Actions</h2><p>Les suppressions sont limitées au manifeste.</p></div></div><div class="list"><div class="list-item"><div><h4>Vérifier l’intégrité</h4><p>Compare les empreintes SHA-256 du manifeste.</p></div><button class="btn small" data-action="verify-target">Vérifier</button></div><div class="list-item"><div><h4>Désinstaller les fichiers gérés</h4><p>Retire les fichiers listés, puis le manifeste.</p></div><button class="btn small danger" data-action="uninstall-target">Désinstaller</button></div><div class="list-item"><div><h4>Nettoyer les sauvegardes</h4><p>Retire les copies conservées sous claude-config-backups.</p></div><button class="btn small ghost" data-action="clean-backups">Nettoyer</button></div><div class="list-item"><div><h4>Exporter le diagnostic</h4><p>JSON sans secret, pour un ticket ou une revue.</p></div><button class="btn small" data-action="export-diagnostics">Exporter</button></div></div></div>
        </div>
        <div class="card"><div class="card-head"><div><h2>Manifeste courant</h2><p>Source de vérité de la désinstallation.</p></div></div>${state.targetManifest ? `<pre class="code">${esc(JSON.stringify(state.targetManifest, null, 2))}</pre>` : '<div class="empty">Aucun manifeste.</div>'}</div>
      `}`
  }

  function aboutView() {
    return `${pageHeader('À propos', 'Une console locale, autonome et vérifiable pour le référentiel claude-config.')}
      <div class="grid cols-2">
        <div class="card">
          <div class="card-head"><div><h2>Installation en une commande</h2><p>Le script télécharge l’artefact, vérifie version et SHA-256, installe, met à jour ou nettoie.</p></div></div>
          <div class="code-block">curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.sh | bash</div>
          <div class="btn-row" style="margin-top:10px"><button class="btn small" data-action="copy" data-copy="curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.sh | bash">Copier</button><a class="btn small ghost" href="https://github.com/Memnoch9178/claude-config" target="_blank" rel="noreferrer">Dépôt ${icon('external')}</a></div>
          <p class="small muted" style="margin-top:12px">Windows : <span class="mono">powershell -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.ps1 | iex"</span></p>
        </div>
        <div class="card">
          <div class="card-head"><div><h2>Modèle de sécurité</h2><p>Aucun serveur distant, aucun secret, aucune télémétrie.</p></div><span class="badge ok">local</span></div>
          <div class="list">
            <div class="list-item"><div><h4>CSP stricte</h4><p><span class="mono">connect-src 'none'</span> : la page ne peut pas appeler le réseau.</p></div><span class="badge ok">bloqué</span></div>
            <div class="list-item"><div><h4>Écriture confinée</h4><p>Les chemins sont normalisés, les traversées <span class="mono">..</span> refusées et la désinstallation limitée au manifeste.</p></div><span class="badge ok">contrôlé</span></div>
            <div class="list-item"><div><h4>Secrets</h4><p>L’interface ne lit ni ne stocke les jetons ; le formulaire de contexte refuse les noms de secrets.</p></div><span class="badge ok">hors scope</span></div>
          </div>
          <p class="small muted" style="margin-top:12px">En mode application, un pont loopback optionnel remplace <span class="mono">connect-src 'none'</span> par <span class="mono">'self'</span> et exige un jeton par page.</p>
        </div>
      </div>
      <div class="grid cols-2">
        <div class="card"><div class="card-head"><div><h2>Options de l’installateur</h2><p>Bash et PowerShell partagent le même contrat.</p></div></div><div class="table-wrap"><table><thead><tr><th>Option</th><th>Effet</th></tr></thead><tbody>${[['--check', 'Compare la version installée et la version distante.'], ['--dry-run', 'Affiche les actions sans écrire.'], ['--force', 'Réinstalle même si la version est identique.'], ['--uninstall', 'Retire l’installation et le lanceur.'], ['--clean', 'Retire les anciennes versions et sauvegardes.'], ['--no-open', 'N’ouvre pas le navigateur.'], ['--from <dir>', 'Utilise un artefact local (tests).'], ['--repo <dir>', 'Dépôt claude-config pour le pont et le mode application.'], ['--with-cli', 'Télécharge le dépôt CLI si --repo est absent.']].map(([flag, effect]) => `<tr><td class="mono small">${esc(flag)}</td><td class="small">${esc(effect)}</td></tr>`).join('')}</tbody></table></div></div>
        <div class="card"><div class="card-head"><div><h2>Capacités du navigateur</h2><p>Le mode direct dépend de File System Access.</p></div></div><div class="kv"><dt>Gestion directe</dt><dd>${SUPPORTS_FS ? 'disponible' : 'indisponible — utiliser l’export ou la CLI'}</dd><dt>Ouverture</dt><dd><span class="mono">file://</span> ou tout hébergement statique</dd><dt>Réseau</dt><dd>aucun (CSP <span class="mono">connect-src 'none'</span>)</dd><dt>Données</dt><dd>catalogues embarqués au build</dd><dt>Version</dt><dd>v${esc(DATA.meta.version)} · ${esc(DATA.meta.sourceCommit ?? 'local')}</dd></div><p class="small muted" style="margin-top:12px">La CLI reste la référence pour les contrôles de schémas, les tests et le déploiement avec manifeste complet.</p></div>
      </div>`
  }

  function render() {
    state.route = currentRoute()
    document.body.classList.remove('nav-open', 'command-open')
    document.documentElement.dataset.theme = state.theme
    document.documentElement.dataset.density = state.density
    document.documentElement.lang = state.lang
    if (state.lastRecordedRoute !== state.route) {
      rememberRoute(state.route)
      state.lastRecordedRoute = state.route
    }
    const skip = document.querySelector('.skip-link')
    if (skip) skip.textContent = tr('Aller au contenu', 'Skip to content')
    document.title = `claude-config — ${label(state.route)}`
    let content
    let title = 'Console'
    let subtitle = 'Configuration Claude Code, sans serveur.'
    try {
      if (state.route === 'dashboard') {
        content = dashboardView()
        title = 'Tableau de bord'
        subtitle = 'Vue d’ensemble de la configuration et de la cible.'
      } else if (state.route === 'config') {
        content = configView()
        title = 'Configuration'
        subtitle = 'Couches, contexte, fusion et sorties.'
      } else if (state.route === 'artifacts') {
        content = artifactsView()
        title = 'Artefacts'
        subtitle = 'Fichiers générés et export.'
      } else if (state.route === 'catalog') {
        content = catalogView()
        title = 'Catalogue'
        subtitle = 'Règles, agents, skills, hooks, MCP et modèles.'
      } else if (state.route === 'plugins') {
        content = pluginsView()
        title = 'Plugins et marketplaces'
        subtitle = 'Instantané de l’inventaire local.'
      } else if (state.route === 'deploy') {
        content = deployView()
        title = 'Déploiement'
        subtitle = state.target ? `Cible : ${state.targetName}` : 'Choisissez une cible.'
      } else if (state.route === 'operations') {
        content = operationsView()
        title = 'Opérations CLI'
        subtitle = BRIDGE ? 'Pont local vers la CLI du dépôt.' : 'Mode statique : pont local non connecté.'
      } else if (state.route === 'supervision') {
        content = supervisionView()
        title = 'Supervision'
        subtitle = 'Santé, file, modèles, MCP et sauvegardes en lecture seule.'
      } else if (state.route === 'maintenance') {
        content = maintenanceView()
        title = 'Maintenance'
        subtitle = 'Manifeste, sauvegardes et désinstallation.'
      } else {
        content = aboutView()
        title = 'À propos'
        subtitle = 'Installation, sécurité et capacités.'
      }
    } catch (error) {
      content = `<div class="notice err"><strong>Erreur d’affichage :</strong> ${esc(error.message)}</div>`
    }
    const translated = ROUTE_TEXT[state.lang]?.[state.route]
    if (translated) {
      title = translated[0]
      subtitle = translated[1]
      if (state.route === 'deploy' && state.targetName) {
        subtitle = `${subtitle} · ${state.targetName}`
      }
    }
    APP.innerHTML = layout(content, title, subtitle)
    decorateContent()
    if (state.navQuery) filterNavigation(state.navQuery)
    updateBridgeStatus()
    updateScrollProgress()
    if (state.route === 'supervision' && BRIDGE && !state.supervisor && !state.supervisorRequested) {
      state.supervisorRequested = true
      queueMicrotask(() => loadSupervisor())
    }
  }

  async function loadSupervisor() {
    if (!BRIDGE || state.supervisorBusy) return
    state.supervisorBusy = true
    try {
      const result = await bridgeRequest('/api/run', {
        method: 'POST',
        body: JSON.stringify({ action: 'supervisor', options: {} }),
      })
      state.bridgeResult = result
      if (result.ok) {
        state.supervisor = JSON.parse(result.stdout)
        state.bridgeError = null
      }
    } catch (error) {
      state.bridgeError = error.message
    } finally {
      state.supervisorBusy = false
      render()
    }
  }

  async function pickTarget() {
    if (!SUPPORTS_FS) {
      toast('File System Access indisponible : utilisez le ZIP ou ouvrez la page dans Chromium/Edge.', 'err')
      return
    }
    try {
      const handle = await window.showDirectoryPicker({ id: 'claude-config-target', mode: 'readwrite' })
      const permission = await handle.requestPermission({ mode: 'readwrite' })
      if (permission !== 'granted') {
        toast('Permission d’écriture refusée.', 'err')
        return
      }
      state.target = handle
      state.targetName = handle.name
      await refreshTarget()
      state.route = 'deploy'
      location.hash = '#/deploy'
      toast('Cible connectée. Diff calculé.', 'ok')
      render()
    } catch (error) {
      if (error.name !== 'AbortError') toast(`Sélection impossible : ${error.message}`, 'err')
    }
  }

  async function getDirectory(root, parts, create = false) {
    let directory = root
    for (const part of parts) {
      directory = await directory.getDirectoryHandle(part, { create })
    }
    return directory
  }

  async function readTargetFile(root, path) {
    const parts = normalizeRelativePath(path).split('/')
    const name = parts.pop()
    try {
      const directory = await getDirectory(root, parts, false)
      const handle = await directory.getFileHandle(name)
      return await (await handle.getFile()).text()
    } catch (error) {
      if (error.name === 'NotFoundError') return null
      throw error
    }
  }

  async function writeTargetFile(root, path, content) {
    const parts = normalizeRelativePath(path).split('/')
    const name = parts.pop()
    const directory = await getDirectory(root, parts, true)
    const handle = await directory.getFileHandle(name, { create: true })
    const writable = await handle.createWritable()
    await writable.write(content)
    await writable.close()
  }

  async function removeTargetFile(root, path) {
    const parts = normalizeRelativePath(path).split('/')
    const name = parts.pop()
    try {
      const directory = await getDirectory(root, parts, false)
      await directory.removeEntry(name)
      return true
    } catch (error) {
      if (error.name === 'NotFoundError') return false
      throw error
    }
  }

  async function listBackups(root) {
    const names = []
    try {
      const directory = await root.getDirectoryHandle('claude-config-backups')
      for await (const [name, handle] of directory.entries()) {
        if (handle.kind === 'directory') names.push(name)
      }
    } catch (error) {
      if (error.name !== 'NotFoundError') throw error
    }
    return names.sort().reverse()
  }

  async function refreshTarget() {
    if (!state.target) return
    state.targetFiles = new Map()
    let files = []
    try {
      files = artifactList()
    } catch {
      files = []
    }
    for (const file of files) {
      state.targetFiles.set(file.path, await readTargetFile(state.target, file.path))
    }
    state.targetSettings = await readTargetFile(state.target, 'settings.json')
    try {
      const text = await readTargetFile(state.target, 'settings.deploy-manifest.json')
      state.targetManifest = text ? JSON.parse(text) : null
    } catch {
      state.targetManifest = null
    }
    state.backups = await listBackups(state.target)
  }

  function backupStamp() {
    return new Date().toISOString().replace(/[:.]/g, '-')
  }

  async function applyDeployment() {
    if (!state.target) return
    if (state.os !== detectOs()) {
      toast('OS cible différent du poste : déploiement direct refusé. Utilisez l’export.', 'err')
      return
    }
    const platform = values()
    const expectedTarget = String(platform.CLAUDE_DIR ?? '').split(/[\\/]/).filter(Boolean).pop()
    if (state.targetName && expectedTarget && state.targetName !== expectedTarget) {
      toast(`La cible ${state.targetName} ne correspond pas à CLAUDE_DIR (${expectedTarget}).`, 'err')
      return
    }
    let files
    try {
      files = artifactList()
    } catch (error) {
      toast(error.message, 'err')
      return
    }
    const changes = files.filter((file) => state.targetFiles.get(file.path) !== file.content)
    if (changes.length === 0) {
      toast('La cible est déjà conforme.', 'ok')
      return
    }
    const confirmed = await confirmDialog({
      title: 'Appliquer le déploiement ?',
      message: `${changes.length} fichier(s) seront écrits dans « ${state.targetName} ». Les fichiers existants seront sauvegardés avant remplacement.`,
      confirm: 'Déployer',
    })
    if (!confirmed) return
    state.busy = true
    try {
      const stamp = backupStamp()
      for (const file of changes) {
        const current = state.targetFiles.get(file.path)
        if (typeof current === 'string') {
          await writeTargetFile(state.target, `claude-config-backups/${stamp}/${file.path}`, current)
        }
        await writeTargetFile(state.target, file.path, file.content)
      }
      const manifest = await buildManifest({
        version: DATA.meta.version,
        os: state.os,
        profile: state.profile,
        machine: state.machine || null,
        files,
        generatedAt: new Date().toISOString(),
      })
      manifest.backupDir = changes.some((file) => typeof state.targetFiles.get(file.path) === 'string')
        ? `claude-config-backups/${stamp}`
        : null
      manifest.provenance = {
        source: 'claude-config-ui',
        builtVersion: DATA.meta.version,
        sourceCommit: DATA.meta.sourceCommit,
      }
      await writeTargetFile(state.target, 'settings.deploy-manifest.json', `${JSON.stringify(manifest, null, 2)}\n`)
      await refreshTarget()
      toast(`${changes.length} fichier(s) déployé(s), sauvegarde ${stamp}.`, 'ok')
      render()
    } catch (error) {
      toast(`Déploiement échoué : ${error.message}`, 'err')
    } finally {
      state.busy = false
    }
  }

  async function removeManagedFile(path) {
    if (!state.target) return
    const clean = normalizeRelativePath(path)
    const current = await readTargetFile(state.target, clean)
    if (current === null) {
      toast(`${clean} est déjà absent.`, 'ok')
      return
    }
    const confirmed = await confirmDialog({
      title: 'Retirer ce fichier de la cible ?',
      message: `${clean} sera sauvegardé sous claude-config-backups puis retiré. Le fichier source du référentiel n’est pas modifié.`,
      confirm: 'Retirer',
      danger: true,
    })
    if (!confirmed) return
    try {
      const stamp = backupStamp()
      await writeTargetFile(state.target, `claude-config-backups/${stamp}/${clean}`, current)
      await removeTargetFile(state.target, clean)
      const remaining = manifestFiles(state.targetManifest).filter((file) => file.path !== clean)
      if (remaining.length > 0) {
        const manifest = { ...state.targetManifest, files: remaining }
        await writeTargetFile(state.target, 'settings.deploy-manifest.json', `${JSON.stringify(manifest, null, 2)}\n`)
      } else if (state.targetManifest) {
        await removeTargetFile(state.target, 'settings.deploy-manifest.json')
      }
      await refreshTarget()
      toast(`${clean} retiré et sauvegardé.`, 'ok')
      render()
    } catch (error) {
      toast(`Suppression impossible : ${error.message}`, 'err')
    }
  }

  async function verifyTarget() {
    if (!state.target || !state.targetManifest) {
      toast('Aucun manifeste UI à vérifier.', 'err')
      return
    }
    const files = manifestFiles(state.targetManifest)
    if (files.length === 0) {
      toast('Le manifeste ne contient aucun fichier vérifiable.', 'err')
      return
    }
    const problems = []
    for (const file of files) {
      if (!file || typeof file.path !== 'string') {
        problems.push('entrée de manifeste invalide')
        continue
      }
      const current = await readTargetFile(state.target, file.path)
      if (current === null) problems.push(`${file.path}: absent`)
      else {
        const hash = await sha256Hex(current)
        if (hash !== file.sha256) problems.push(`${file.path}: empreinte différente`)
      }
    }
    if (problems.length) {
      toast(`Vérification : ${problems.length} problème(s). ${problems.slice(0, 3).join(' ; ')}`, 'err')
    } else {
      toast(`Vérification : ${files.length} fichier(s) conformes.`, 'ok')
    }
  }

  async function uninstallTarget() {
    if (!state.target) return
    let manifest = state.targetManifest
    if (!manifest) {
      try {
        const text = await readTargetFile(state.target, 'settings.deploy-manifest.json')
        manifest = text ? JSON.parse(text) : null
      } catch {
        manifest = null
      }
    }
    const files = manifestFiles(manifest)
    if (files.length === 0) {
      toast('Aucun manifeste exploitable : désinstallation refusée.', 'err')
      return
    }
    const confirmed = await confirmDialog({
      title: 'Désinstaller les fichiers gérés ?',
      message: `${files.length} fichier(s) listés dans le manifeste seront retirés de « ${state.targetName} ». Aucun autre fichier ne sera touché.`,
      confirm: 'Désinstaller',
      danger: true,
    })
    if (!confirmed) return
    state.busy = true
    try {
      if (state.restoreOnUninstall && manifest.backupDir) {
        for (const file of files) {
          const backup = await readTargetFile(state.target, `${manifest.backupDir}/${file.path}`)
          if (backup !== null) await writeTargetFile(state.target, file.path, backup)
          else await removeTargetFile(state.target, file.path)
        }
      } else {
        for (const file of files) {
          await removeTargetFile(state.target, file.path)
        }
      }
      await removeTargetFile(state.target, 'settings.deploy-manifest.json')
      await refreshTarget()
      toast('Désinstallation terminée.', 'ok')
      render()
    } catch (error) {
      toast(`Désinstallation échouée : ${error.message}`, 'err')
    } finally {
      state.busy = false
    }
  }

  async function cleanBackups() {
    if (!state.target) return
    if (!state.backups.length) {
      toast('Aucune sauvegarde à nettoyer.', 'ok')
      return
    }
    const confirmed = await confirmDialog({
      title: 'Nettoyer les sauvegardes ?',
      message: `${state.backups.length} dossier(s) sous claude-config-backups seront supprimés. Les fichiers actuels de la cible ne seront pas modifiés.`,
      confirm: 'Nettoyer',
      danger: true,
    })
    if (!confirmed) return
    try {
      const root = await state.target.getDirectoryHandle('claude-config-backups')
      for (const name of state.backups) {
        await root.removeEntry(name, { recursive: true })
      }
      await refreshTarget()
      toast('Sauvegardes nettoyées.', 'ok')
      render()
    } catch (error) {
      toast(`Nettoyage impossible : ${error.message}`, 'err')
    }
  }

  async function restoreBackup(name) {
    if (!state.target) return
    const backupName = name || state.backups[0]
    if (!backupName) {
      toast('Aucune sauvegarde disponible.', 'err')
      return
    }
    const confirmed = await confirmDialog({
      title: 'Restaurer la sauvegarde ?',
      message: `Les fichiers de « claude-config-backups/${backupName} » seront recopiés dans la cible. Les fichiers actuels seront remplacés.`,
      confirm: 'Restaurer',
    })
    if (!confirmed) return
    try {
      const root = await getDirectory(state.target, ['claude-config-backups', backupName], false)
      const files = []
      async function walk(directory, prefix) {
        for await (const [entryName, handle] of directory.entries()) {
          const path = prefix ? `${prefix}/${entryName}` : entryName
          if (handle.kind === 'directory') await walk(handle, path)
          else files.push(path)
        }
      }
      await walk(root, '')
      for (const path of files) {
        const content = await readTargetFile(state.target, `claude-config-backups/${backupName}/${path}`)
        if (content !== null) await writeTargetFile(state.target, path, content)
      }
      await refreshTarget()
      toast(`${files.length} fichier(s) restauré(s) depuis ${backupName}.`, 'ok')
      render()
    } catch (error) {
      toast(`Restauration échouée : ${error.message}`, 'err')
    }
  }

  function deployScript(files) {
    const lines = files
      .map((file) => {
        const clean = normalizeRelativePath(file.path)
        const quoted = shellQuote(clean)
        return `path=${quoted}
case "$path" in
  */*) mkdir -p "$TARGET/\${path%/*}" ;;
  *) mkdir -p "$TARGET" ;;
esac
if [ -f "$TARGET/$path" ]; then cp "$TARGET/$path" "$TARGET/$path.bak-$STAMP"; fi
cp "./$path" "$TARGET/$path"`
      })
      .join('\n')
    return `#!/usr/bin/env bash
set -euo pipefail
TARGET="\${1:-$HOME/.claude}"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$TARGET"
echo "claude-config-ui : déploiement vers $TARGET"
${lines}
cp settings.deploy-manifest.json "$TARGET/settings.deploy-manifest.json"
echo "Terminé. Sauvegardes : *.bak-$STAMP"
`
  }

  async function exportBundle() {
    try {
      const files = artifactList()
      const manifest = await buildManifest({
        version: DATA.meta.version,
        os: state.os,
        profile: state.profile,
        machine: state.machine || null,
        files,
        generatedAt: new Date().toISOString(),
      })
      manifest.provenance = { source: 'claude-config-ui', builtVersion: DATA.meta.version }
      const entries = files.map((file) => ({ name: file.path, data: file.content }))
      entries.push({ name: 'settings.deploy-manifest.json', data: `${JSON.stringify(manifest, null, 2)}\n` })
      entries.push({ name: 'deploy.sh', data: deployScript(files) })
      entries.push({
        name: 'README-DEPLOY.md',
        data: `# Déploiement claude-config\n\nCe bundle a été généré par claude-config-ui v${DATA.meta.version}.\n\n## Linux / WSL\n\n\`\`\`bash\nbash deploy.sh ~/.claude\n\`\`\`\n\n## Windows\n\nCopiez le contenu dans le dossier cible, ou utilisez la CLI :\n\n\`\`\`powershell\nnode tools/deploy.mjs --os windows --profile ${state.profile} --target "$env:USERPROFILE\\.claude" --apply --with-hooks --with-agents --with-claude-md --with-rules --with-skills\n\`\`\`\n\nLe manifeste permet une désinstallation ciblée. Vérifiez toujours le contenu avant d'écrire.\n`,
      })
      const archive = createZip(entries)
      const blob = new Blob([archive], { type: 'application/zip' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `claude-config-ui-${DATA.meta.version}.zip`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast(`Bundle ZIP généré (${files.length + 3} entrées).`, 'ok')
    } catch (error) {
      toast(`Export impossible : ${error.message}`, 'err')
    }
  }

  function rememberFocus() {
    state.modalReturnFocus = document.activeElement
  }

  function confirmDialog({ title, message, confirm = 'Confirmer', danger = false }) {
    return new Promise((resolve) => {
      state.modalResolve = resolve
      rememberFocus()
      MODAL.innerHTML = `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><h3 id="modal-title">${esc(title)}</h3><p>${esc(message)}</p><div class="modal-actions"><button class="btn" data-action="modal-cancel">Annuler</button><button class="btn ${danger ? 'danger' : 'primary'}" data-action="modal-confirm">${esc(confirm)}</button></div></div></div>`
      MODAL.querySelector('[data-action="modal-confirm"]')?.focus()
    })
  }

  function editorDialog({ title, value, hint = 'JSON valide attendu.' }) {
    return new Promise((resolve) => {
      state.modalResolve = resolve
      rememberFocus()
      MODAL.innerHTML = `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><h3 id="modal-title">${esc(title)}</h3><textarea id="modal-editor" class="editor" spellcheck="false" aria-label="${esc(title)}">${esc(value)}</textarea><p class="small muted">${esc(hint)}</p><div class="modal-actions"><button class="btn" data-action="modal-cancel">Annuler</button><button class="btn primary" data-action="modal-save">Enregistrer</button></div></div></div>`
      MODAL.querySelector('#modal-editor')?.focus()
    })
  }

  function closeModal(result) {
    MODAL.innerHTML = ''
    const returnFocus = state.modalReturnFocus
    state.modalReturnFocus = null
    if (state.modalResolve) {
      const resolve = state.modalResolve
      state.modalResolve = null
      resolve(result)
    }
    if (returnFocus && returnFocus.isConnected) returnFocus.focus()
  }

  function showDetail(html) {
    rememberFocus()
    MODAL.innerHTML = `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="card-head"><h3 id="modal-title">Détails</h3><button class="btn small ghost" data-action="modal-cancel" aria-label="Fermer">${icon('x')}</button></div>${html}</div></div>`
    MODAL.querySelector('[data-action="modal-cancel"]')?.focus()
  }

  document.addEventListener('keydown', (event) => {
    if (!MODAL.firstElementChild) return
    if (event.key === 'Escape') {
      event.preventDefault()
      closeModal(false)
      return
    }
    if (event.key !== 'Tab') return
    const focusable = [...MODAL.querySelectorAll('button, textarea, input, a[href], [tabindex]:not([tabindex="-1"])')].filter((node) => !node.disabled)
    if (focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  })

  function catalogDetail(kind, name) {
    if (kind === 'mcp') {
      const server = state.catalogDraft.mcp.servers.find((entry) => entry.id === name)
      if (!server) return
      showDetail(`<pre class="code">${esc(JSON.stringify(server, null, 2))}</pre>`)
      return
    }
    if (kind === 'models') {
      const model = state.catalogDraft.models.models.find((entry) => entry.id === name)
      if (!model) return
      showDetail(`<pre class="code">${esc(JSON.stringify(model, null, 2))}</pre>`)
      return
    }
    if (kind === 'placeholders') {
      showDetail(`<p class="small muted">Jeton résolu au rendu avec le contexte du poste.</p><div class="code-block">{{${esc(name)}}}</div>`)
      return
    }
    const item = (state.catalogDraft[kind] ?? []).find((entry) => (entry.name ?? entry.file) === name)
    if (!item) return
    if (kind === 'skills') {
      showDetail(`<p class="small muted">${esc(item.description)}</p><div class="list">${item.files.map((file) => `<details class="list-item"><summary class="mono small">${esc(file.path)}</summary><pre class="code" style="margin-top:8px">${esc(file.content)}</pre></details>`).join('')}</div>`)
    } else if (kind === 'agents') {
      showDetail(`<div class="meta">${[item.model, item.effort, item.isolation].filter(Boolean).map((value) => `<span class="badge">${esc(value)}</span>`).join('')}</div><p class="small muted" style="margin:8px 0">${esc(item.description)}</p><pre class="code">${esc(item.content)}</pre>`)
    } else if (kind === 'hooks') {
      showDetail(`<p class="small muted">${esc(item.summary)}</p><pre class="code">${esc(item.content)}</pre>`)
    } else {
      showDetail(`<p class="small muted">${esc(item.summary ?? item.description ?? '')}</p><pre class="code">${esc(item.content ?? '')}</pre>`)
    }
  }

  function pluginDetail(name) {
    const plugin = (DATA.catalog.plugins.plugins ?? []).find((entry) => entry.name === name)
    if (!plugin) return
    showDetail(`<div class="meta">${[plugin.category, plugin.marketplace, plugin.version].map((value) => `<span class="badge">${esc(value)}</span>`).join('')}<span class="badge ${plugin.enabled ? 'ok' : 'warn'}">${plugin.enabled ? 'actif' : 'désactivé'}</span></div><p style="margin:12px 0">${esc(plugin.description)}</p><div class="kv"><dt>Dépôt</dt><dd><a href="${safeUrl(plugin.repo)}" target="_blank" rel="noreferrer">${esc(plugin.repo)}</a></dd><dt>Commandes</dt><dd class="mono small">${esc((plugin.commands ?? []).join(', ') || 'aucune')}</dd><dt>Configuration</dt><dd>${esc(plugin.config ?? 'aucune')}</dd>${plugin.reason ? `<dt>Désactivation</dt><dd>${esc(plugin.reason)}</dd>` : ''}</div>`)
  }

  function copyText(text) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => toast('Copié.', 'ok')).catch(() => toast('Copie impossible.', 'err'))
    } else {
      toast('Presse-papiers indisponible.', 'err')
    }
  }

  function refreshCatalogList() {
    const list = document.getElementById('catalog-list')
    const count = document.getElementById('catalog-count')
    if (!list) return
    list.innerHTML = catalogListHtml()
    if (count) count.textContent = `${filteredCatalog().length} élément(s)`
  }

  function refreshPluginTable() {
    render()
  }

  function updateLayerStatus(message, type = '') {
    const status = document.getElementById('layer-status')
    if (!status) return
    status.textContent = message
    status.style.color = type === 'err' ? 'var(--danger)' : type === 'ok' ? 'var(--ok)' : ''
  }

  async function importLayer(file) {
    const text = await file.text()
    try {
      const value = JSON.parse(text)
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('objet JSON attendu')
      setLayerValue(state.layerTab, value)
      toast('Couche importée.', 'ok')
      render()
    } catch (error) {
      toast(`JSON invalide : ${error.message}`, 'err')
    }
  }

  async function exportDiagnostics() {
    download(
      `claude-config-diagnostic-${Date.now()}.json`,
      `${JSON.stringify(diagnosticsPayload(), null, 2)}\n`,
      'application/json',
    )
  }

  APP.addEventListener(
    'toggle',
    (event) => {
      const group = event.target.closest?.('[data-nav-group]')
      if (group) saveNavGroup(group.dataset.navGroup, group.open)
    },
    true,
  )

  APP.addEventListener('click', async (event) => {
    if (event.target.id === 'command-palette') {
      closeCommand()
      return
    }
    const commandEl = event.target.closest('[data-command]')
    if (commandEl && commandEl.closest('#command-palette')) {
      runCommand(commandEl.dataset.command)
      return
    }
    const actionEl = event.target.closest('[data-action]')
    if (!actionEl) return
    const action = actionEl.dataset.action
    if (action === 'sidebar-toggle') {
      toggleSidebar()
      return
    }
    if (action === 'sidebar-close') {
      toggleSidebar(false)
      return
    }
    if (action === 'command-open') {
      openCommand()
      return
    }
    if (action === 'command-close') {
      closeCommand()
      return
    }
    if (action === 'theme') {
      toggleTheme()
    } else if (action === 'lang') {
      toggleLang()
    } else if (action === 'density') {
      toggleDensity()
    } else if (action === 'shortcuts') {
      shortcutsDialog()
    } else if (action === 'refresh') {
      await refreshAll()
    } else if (action === 'copy-project') {
      if (state.project) await copyText(state.project)
      else toast(tr('Aucun projet de référence.', 'No reference project.'), 'warn')
    } else if (action === 'copy-diagnostics') {
      await copyText(`${JSON.stringify(diagnosticsPayload(), null, 2)}\n`)
    } else if (action === 'download-diagnostics') {
      await exportDiagnostics()
    } else if (action === 'layer-tab') {
      state.layerTab = actionEl.dataset.key
      render()
    } else if (action === 'reset-layer') {
      const key = state.layerTab
      if (key === 'base') state.drafts.base = clone(DATA.settings.base)
      else if (key === 'profile') state.drafts.profiles[state.profile] = clone(DATA.settings.profiles[state.profile])
      else if (key === 'os') state.drafts.os[state.os].settings = clone(DATA.settings.os[state.os].settings)
      else if (key === 'machine' && state.machine) state.drafts.machines[state.machine] = clone(DATA.settings.machines[state.machine])
      toast('Couche réinitialisée.', 'ok')
      render()
    } else if (action === 'refresh-preview') {
      render()
    } else if (action === 'download-settings') {
      const settings = settingsResult()
      if (settings.ok) download('settings.json', settings.content, 'application/json')
      else toast(settings.error.message, 'err')
    } else if (action === 'download-claude') {
      const claude = claudeResult()
      if (claude.ok) download('CLAUDE.md', claude.content, 'text/markdown')
      else toast(claude.error.message, 'err')
    } else if (action === 'download-artifact') {
      const path = actionEl.dataset.path
      const file = artifactList().find((entry) => entry.path === path)
      if (file) download(path.split('/').pop(), file.content)
    } else if (action === 'preview-artifact') {
      const path = actionEl.dataset.path
      const file = artifactList().find((entry) => entry.path === path)
      if (file) showDetail(`<p class="mono small">${esc(file.path)}</p><pre class="code">${esc(file.content)}</pre>`)
    } else if (action === 'download-zip') {
      await exportBundle()
    } else if (action === 'catalog-tab') {
      state.catalogTab = actionEl.dataset.key
      render()
    } else if (action === 'catalog-detail') {
      catalogDetail(actionEl.dataset.kind, actionEl.dataset.name)
    } else if (action === 'catalog-add') {
      const tab = state.catalogTab
      if (!CATALOG_EDITABLE.includes(tab)) return
      const text = await editorDialog({
        title: `Ajouter — ${tab}`,
        value: JSON.stringify(catalogTemplate(tab), null, 2),
      })
      if (typeof text !== 'string') return
      const parsed = parseEditor(text, 'Ajouter')
      if (!parsed.ok) return
      const checked = validateCatalogEntry(tab, parsed.value)
      if (!checked.ok) {
        toast(checked.error, 'err')
        return
      }
      applyEntries(tab, [...catalogEntries(tab), parsed.value])
    } else if (action === 'catalog-edit') {
      const tab = actionEl.dataset.kind
      const name = actionEl.dataset.name
      const index = catalogIndex(tab, name)
      if (index < 0) return
      const text = await editorDialog({
        title: `Modifier ${name}`,
        value: JSON.stringify(catalogEntries(tab)[index], null, 2),
      })
      if (typeof text !== 'string') return
      const parsed = parseEditor(text, 'Modifier')
      if (!parsed.ok) return
      const next = [...catalogEntries(tab)]
      next[index] = parsed.value
      applyEntries(tab, next)
    } else if (action === 'catalog-delete') {
      const tab = actionEl.dataset.kind
      const name = actionEl.dataset.name
      const confirmed = await confirmDialog({
        title: `Supprimer ${name} ?`,
        message: 'L’entrée sera retirée du catalogue en mémoire ; le build n’est pas modifié.',
        confirm: 'Supprimer',
        danger: true,
      })
      if (!confirmed) return
      const index = catalogIndex(tab, name)
      if (index < 0) return
      applyEntries(tab, catalogEntries(tab).filter((_, itemIndex) => itemIndex !== index))
    } else if (action === 'catalog-bulk-edit') {
      const tab = state.catalogTab
      if (!CATALOG_EDITABLE.includes(tab)) return
      const text = await editorDialog({
        title: `Éditer ${tab} (JSON)`,
        value: JSON.stringify(catalogValue(tab), null, 2),
        hint: 'Validez le tableau complet avant remplacement.',
      })
      if (typeof text !== 'string') return
      const parsed = parseEditor(text, 'Éditer le lot')
      if (!parsed.ok) return
      const checked = validateCatalogTab(tab, parsed.value)
      if (!checked.ok) {
        toast(checked.error, 'err')
        return
      }
      if (tab === 'mcp') state.catalogDraft = { ...state.catalogDraft, mcp: parsed.value }
      else if (tab === 'models') state.catalogDraft = { ...state.catalogDraft, models: parsed.value }
      else state.catalogDraft = replaceCatalogCollection(state.catalogDraft, tab, parsed.value)
      render()
    } else if (action === 'catalog-reset') {
      const tab = state.catalogTab
      if (!CATALOG_EDITABLE.includes(tab)) return
      state.catalogDraft = replaceCatalogCollection(
        state.catalogDraft,
        tab,
        clone(catalogCollection(DATA.catalog, tab)),
      )
      render()
      toast('Onglet réinitialisé.', 'ok')
    } else if (action === 'catalog-export') {
      const tab = state.catalogTab
      if (!CATALOG_EDITABLE.includes(tab)) return
      download(`catalog-${tab}.json`, `${JSON.stringify(catalogValue(tab), null, 2)}\n`, 'application/json')
    } else if (action === 'plugin-filter') {
      state.pluginFilter = actionEl.dataset.key
      render()
    } else if (action === 'plugin-detail') {
      pluginDetail(actionEl.dataset.name)
    } else if (action === 'bridge-refresh') {
      await refreshBridge()
    } else if (action === 'supervisor-refresh') {
      await runBridge('supervisor', {})
      if (state.bridgeResult?.ok) {
        try {
          state.supervisor = JSON.parse(state.bridgeResult.stdout)
        } catch (error) {
          toast(`Réponse de supervision invalide : ${error.message}`, 'err')
        }
      }
      render()
    } else if (action === 'bridge-run') {
      const cli = actionEl.dataset.cli
      const options = cli === 'doctor' || cli === 'status' ? { target: cliOptions().target } : {}
      await runBridge(cli, options)
    } else if (action === 'bridge-render') {
      const options = cliOptions()
      await runBridge('render', { os: options.os, profile: options.profile, machine: options.machine })
    } else if (action === 'bridge-deploy-check') {
      await runBridge('deploy', { ...cliOptions(), check: true })
    } else if (action === 'bridge-ui-update') {
      const confirmed = await confirmDialog({
        title: 'Mettre à jour l’UI installée ?',
        message: 'Le pont exécute install-ui.sh --force depuis le dépôt courant. L’installation est remplacée ; rechargez ou relancez la fenêtre après l’opération.',
        confirm: 'Mettre à jour',
      })
      if (confirmed) await runBridge('ui-update', { confirm: true })
    } else if (action === 'bridge-cancel') {
      try {
        const result = await bridgeRequest('/api/cancel', { method: 'POST' })
        toast(result.cancelled ? 'Annulation demandée.' : 'Aucune action en cours.', result.cancelled ? 'ok' : 'info')
      } catch (error) {
        toast(error.message, 'err')
      }
    } else if (action === 'bridge-undeploy') {
      const options = cliOptions()
      const confirmed = await confirmDialog({
        title: 'Désinstaller via le manifeste CLI ?',
        message: `Les fichiers listés dans ${options.target}/settings.deploy-manifest.json seront retirés. Aucun fichier hors manifeste ne sera touché.`,
        confirm: 'Désinstaller',
        danger: true,
      })
      if (confirmed) await runBridge('undeploy', { target: options.target, confirm: true })
    } else if (action === 'bridge-plugin') {
      const pluginAction = actionEl.dataset.pluginAction
      if (pluginAction === 'list') {
        await runBridge('plugin-list', {})
      } else {
        const plugin = document.querySelector('#cli-plugin')?.value?.trim() ?? ''
        if (!plugin) {
          toast('Renseignez un identifiant de plugin.', 'err')
          return
        }
        const confirmed = await confirmDialog({
          title: `${pluginAction === 'uninstall' ? 'Désinstaller' : pluginAction === 'update' ? 'Mettre à jour' : 'Installer'} le plugin ?`,
          message: `${plugin} sera modifié par la CLI Claude Code. Vérifiez la provenance et la version du plugin avant de continuer.`,
          confirm: pluginAction === 'uninstall' ? 'Désinstaller' : 'Confirmer',
          danger: pluginAction === 'uninstall',
        })
        if (confirmed) await runBridge(`plugin-${pluginAction}`, { plugin, confirm: true })
      }
    } else if (action === 'bridge-deploy-apply') {
      const options = cliOptions()
      const confirmed = await confirmDialog({
        title: 'Appliquer le déploiement CLI ?',
        message: `${options.target} sera la cible. Le déploiement crée ses propres sauvegardes et son manifeste avant écriture.`,
        confirm: 'Déployer',
      })
      if (confirmed) await runBridge('deploy', { ...options, apply: true, confirm: true })
    } else if (action === 'pick-target') {
      await pickTarget()
    } else if (action === 'refresh-target') {
      if (!state.target) {
        toast('Aucune cible sélectionnée.', 'err')
        return
      }
      await refreshTarget()
      toast('Cible actualisée.', 'ok')
      render()
    } else if (action === 'apply-target') {
      await applyDeployment()
    } else if (action === 'verify-target') {
      await verifyTarget()
    } else if (action === 'remove-target-file') {
      await removeManagedFile(actionEl.dataset.path)
    } else if (action === 'uninstall-target') {
      await uninstallTarget()
    } else if (action === 'restore-backup') {
      await restoreBackup(actionEl.dataset.backup)
    } else if (action === 'clean-backups') {
      await cleanBackups()
    } else if (action === 'export-diagnostics') {
      await exportDiagnostics()
    } else if (action === 'copy') {
      copyText(actionEl.dataset.copy ?? '')
    } else if (action === 'modal-confirm') {
      closeModal(true)
    } else if (action === 'modal-save') {
      closeModal(document.querySelector('#modal-editor')?.value ?? '')
    } else if (action === 'modal-cancel' || action === 'modal-backdrop') {
      if (action === 'modal-backdrop' && event.target !== actionEl) return
      closeModal(false)
    }
  })

  APP.addEventListener('change', async (event) => {
    const target = event.target
    if (target.dataset.bind) {
      const key = target.dataset.bind
      if (key === 'os') {
        state.os = target.value
        if (!state.contextTouched) state.context = defaultContext(state.os)
        state.layerTab = state.layerTab === 'os' ? 'os' : state.layerTab
      } else if (key === 'profile') {
        state.profile = target.value
      } else if (key === 'machine') {
        state.machine = target.value
        if (!state.machine && state.layerTab === 'machine') state.layerTab = 'base'
      }
      render()
      return
    }
    if (target.dataset.toggle) {
      state.toggles[target.dataset.toggle] = target.checked
      render()
      return
    }
    if (target.matches('[data-restore-on-uninstall]')) {
      state.restoreOnUninstall = target.checked
      return
    }
    if (target.matches('[data-import-layer]')) {
      const file = target.files?.[0]
      if (file) await importLayer(file)
    }
  })

  APP.addEventListener('input', (event) => {
    const target = event.target
    if (target.id === 'nav-search') {
      state.navQuery = target.value
      filterNavigation(target.value)
      return
    }
    if (target.id === 'command-input') {
      commandSelection = 0
      renderCommandList(target.value)
      return
    }
    if (target.dataset.context) {
      if (containsSecret(target.value)) {
        target.value = ''
        toast('Valeur refusée : un secret ne doit jamais être saisi dans cette interface.', 'err')
        return
      }
      state.context[target.dataset.context] = target.value
      state.contextTouched = true
      return
    }
    if (target.dataset.search === 'catalog') {
      state.catalogSearch = target.value
      refreshCatalogList()
      return
    }
    if (target.dataset.search === 'plugins') {
      state.pluginSearch = target.value
      const list = document.getElementById('plugin-table')
      if (list) list.innerHTML = pluginItems().map((plugin) => `<tr><td><strong class="mono">${esc(plugin.name)}</strong><div class="small muted">${esc(plugin.description).slice(0, 120)}${plugin.description.length > 120 ? '…' : ''}</div></td><td>${esc(plugin.category)}</td><td class="small">${esc(plugin.marketplace)}</td><td class="mono small">${esc(plugin.version)}</td><td><span class="badge ${plugin.enabled ? 'ok' : 'warn'}">${plugin.enabled ? 'actif' : 'désactivé'}</span></td><td><button class="btn small ghost" data-action="plugin-detail" data-name="${esc(plugin.name)}">Détails</button></td></tr>`).join('')
      return
    }
    if (target.dataset.layerEditor) {
      try {
        const value = JSON.parse(target.value)
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('objet JSON attendu')
        setLayerValue(target.dataset.layerEditor, value)
        updateLayerStatus('JSON valide — brouillon mis à jour.', 'ok')
      } catch (error) {
        updateLayerStatus(`JSON invalide : ${error.message}`, 'err')
      }
    }
  })

  let gSequenceTimer = null
  document.addEventListener('keydown', (event) => {
    const palette = document.getElementById('command-palette')
    const paletteOpen = palette && !palette.hidden
    const target = event.target
    const typing =
      target instanceof HTMLElement &&
      (target.matches('input, textarea, select') || target.isContentEditable)
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !MODAL.firstElementChild) {
      event.preventDefault()
      if (paletteOpen) closeCommand()
      else openCommand()
      return
    }
    if (paletteOpen) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeCommand()
        return
      }
      if (event.key === 'Tab') {
        const focusable = [...palette.querySelectorAll('input, button')].filter((node) => !node.disabled)
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
        return
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        moveCommand(1)
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        moveCommand(-1)
        return
      }
      if (event.key === 'Enter') {
        const item = commandView[commandSelection]
        if (item) {
          event.preventDefault()
          runCommand(item.id)
        }
        return
      }
    }
    if (paletteOpen || MODAL.firstElementChild || typing) {
      if (event.key === 'Escape') toggleSidebar(false)
      return
    }
    if (state.gPending) {
      state.gPending = false
      clearTimeout(gSequenceTimer)
      const gRoutes = {
        d: 'dashboard',
        c: 'config',
        a: 'artifacts',
        p: 'plugins',
        o: 'operations',
        s: 'supervision',
        m: 'maintenance',
      }
      const route = gRoutes[event.key.toLowerCase()]
      if (route) {
        event.preventDefault()
        location.hash = `#/${route}`
        return
      }
    }
    if (event.key === 'g' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      state.gPending = true
      clearTimeout(gSequenceTimer)
      gSequenceTimer = setTimeout(() => {
        state.gPending = false
      }, 900)
      return
    }
    if (event.key === '?') {
      event.preventDefault()
      shortcutsDialog()
      return
    }
    if (event.key === 'r' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      refreshAll()
      return
    }
    if (event.key === 't' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      toggleTheme()
      return
    }
    if (event.key === 'l' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      toggleLang()
      return
    }
    if (event.key === 'Escape') toggleSidebar(false)
  })

  window.addEventListener('hashchange', () => {
    state.route = currentRoute()
    toggleSidebar(false)
    if (state.route === 'supervision') state.supervisorRequested = false
    render()
  })

  window.addEventListener('scroll', updateScrollProgress, { passive: true })
  window.addEventListener('resize', updateScrollProgress)

  if ('serviceWorker' in navigator && location.protocol === 'http:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {})
    })
  }

  render()
  if (BRIDGE) {
    refreshBridge()
    startBridgePoll()
  }
})();
