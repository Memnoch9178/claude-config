import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import vm from 'node:vm'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const DIST = join(ROOT, 'ui', 'dist', 'claude-config-ui.html')

class FakeElement {
  constructor() {
    this.innerHTML = ''
    this.textContent = ''
    this.className = ''
    this.hidden = false
    this.dataset = {}
    this.style = { setProperty() {} }
    this.firstElementChild = null
    this.classList = { add() {}, remove() {}, toggle() {}, contains() { return false } }
  }
  addEventListener() {}
  querySelector() { return null }
  querySelectorAll() { return [] }
  setAttribute() {}
  focus() {}
  closest() { return null }
}

function loadUi(options = {}) {
  const html = readFileSync(DIST, 'utf8')
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1])
  assert.equal(scripts.length, 2, 'deux scripts inline attendus')
  const dataScript = scripts[0]
  const match = /^window\.__CC_DATA__ = ([\s\S]*);$/.exec(dataScript.trim())
  assert.ok(match, 'données embarquées introuvables')
  const data = JSON.parse(match[1])

  const app = new FakeElement()
  const toast = new FakeElement()
  const modal = new FakeElement()
  const skip = new FakeElement()
  const documentElement = new FakeElement()
  documentElement.lang = 'fr'
  const body = new FakeElement()
  const document = {
    title: '',
    documentElement,
    body,
    getElementById(id) {
      if (id === 'app') return app
      if (id === 'toast') return toast
      if (id === 'modal-root') return modal
      return null
    },
    querySelector(selector) {
      return selector === '.skip-link' ? skip : null
    },
    querySelectorAll() { return [] },
    addEventListener() {},
  }
  const storage = new Map(Object.entries(options.storage ?? {}))
  const localStorage = {
    getItem(key) { return storage.has(key) ? storage.get(key) : null },
    setItem(key, value) { storage.set(key, String(value)) },
  }
  const hashHandlers = []
  const window = {
    __CC_DATA__: data,
    __CC_BRIDGE__: null,
    addEventListener(type, handler) {
      if (type === 'hashchange') hashHandlers.push(handler)
    },
  }
  const context = {
    window,
    document,
    navigator: { userAgentData: { platform: 'Linux' }, platform: 'Linux' },
    location: { hash: '#/dashboard', search: '' },
    localStorage,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    Blob,
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval,
    queueMicrotask,
    requestAnimationFrame: (callback) => callback(),
  }
  vm.runInNewContext(scripts[1], context)
  return { html: app.innerHTML, app, location: context.location, hashHandlers }
}

test('le bundle rend toutes les vues sans erreur', () => {
  const { app, location, hashHandlers } = loadUi()
  const routes = {
    dashboard: 'Tableau de bord',
    config: 'Configuration',
    artifacts: 'Artefacts',
    catalog: 'Catalogue',
    plugins: 'Plugins et marketplaces',
    deploy: 'Déploiement',
    operations: 'Opérations CLI',
    supervision: 'Supervision',
    maintenance: 'Maintenance',
    about: 'À propos',
  }
  assert.ok(hashHandlers.length > 0, 'écouteur hashchange attendu')
  for (const [route, title] of Object.entries(routes)) {
    location.hash = `#/${route}`
    for (const handler of hashHandlers) handler()
    assert.match(app.innerHTML, new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), route)
    assert.match(app.innerHTML, /nav-group/, route)
  }
})

test('le bundle rend la navigation sectionnee et la palette sans erreur', () => {
  const { html } = loadUi()
  for (const marker of [
    'nav-group',
    'nav-subhead',
    'nav-search',
    'sidebar-toggle',
    'command-palette',
    'command-input',
    'data-action="command-open"',
    'scroll-progress',
    'route-announcer',
    'dashboard-hero',
    'pulse-panel',
    'quick-action',
    'checklist',
    'data-live-clock',
    'data-action="shortcuts"',
    'data-count=',
  ]) {
    assert.match(html, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), marker)
  }
  assert.match(html, /Tableau de bord/)
  assert.match(html, /Pilotage|Overview/)
  assert.match(html, /Actions rapides|Quick actions/)
  assert.match(html, /Mise en route|Readiness/)
  assert.match(html, /État en direct|Live status/)
})

test('les routes recentes stockees sont filtrees et echappees', () => {
  const injected = 'dashboard"><img src=x onerror=alert(1)>'
  const { html } = loadUi({
    storage: {
      'claude-config-ui-recent': JSON.stringify([injected, 'config', 'dashboard']),
    },
  })
  assert.doesNotMatch(html, /onerror|src=x|<img/i)
  assert.match(html, /nav-recent/)
  assert.match(html, /href="#\/config"/)
})
