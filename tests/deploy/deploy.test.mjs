import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const DEPLOY = join(ROOT, 'tools', 'deploy.mjs')
const UNDEPLOY = join(ROOT, 'tools', 'undeploy.mjs')

function deploy(args, extraEnv = {}) {
  const index = args.indexOf('--target')
  const target = index >= 0 ? args[index + 1] : null
  return spawnSync(process.execPath, [DEPLOY, ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      ...(target ? { CLAUDE_CONFIG_DIR: target } : {}),
      ...extraEnv,
    },
  })
}

function newTarget() {
  return mkdtempSync(join(tmpdir(), 'deploy-target-'))
}

const NATIVE_OS = process.platform === 'win32' ? 'windows' : 'linux'
const FOREIGN_OS = NATIVE_OS === 'linux' ? 'windows' : 'linux'
const RENDER_ARGS = ['--os', NATIVE_OS, '--profile', 'developer']

test('--apply ecrit la cible et un manifeste coherent', () => {
  const target = newTarget()
  const result = deploy([...RENDER_ARGS, '--target', target, '--apply'])
  assert.equal(result.status, 0, result.stderr)

  const settings = readFileSync(join(target, 'settings.json'))
  const settingsValue = JSON.parse(settings)
  const manifest = JSON.parse(readFileSync(join(target, 'settings.deploy-manifest.json'), 'utf8'))
  const digest = createHash('sha256').update(settings).digest('hex')
  assert.equal(settingsValue.env.ENABLE_TOOL_SEARCH, 'false')
  assert.equal(settingsValue.env.CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS, '1')
  assert.equal(manifest.sha256, digest)
  assert.equal(manifest.file, 'settings.json')
  assert.equal(manifest.os, NATIVE_OS)
  assert.equal(manifest.profile, 'developer')
  assert.equal(manifest.arch, process.arch)
  assert.equal(manifest.provenance.arch, process.arch)
  assert.ok(manifest.sourceCommit === null || /^[0-9a-f]{40}$/.test(manifest.sourceCommit))
  assert.equal(manifest.provenance.root, ROOT)
})

test('--check est conforme apres deploiement et detecte la modification', () => {
  const target = newTarget()
  assert.equal(deploy([...RENDER_ARGS, '--target', target, '--apply']).status, 0)
  assert.equal(deploy([...RENDER_ARGS, '--target', target, '--check']).status, 0)

  const path = join(target, 'settings.json')
  const data = JSON.parse(readFileSync(path, 'utf8'))
  data.model = 'tampered'
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`)
  assert.equal(deploy([...RENDER_ARGS, '--target', target, '--check']).status, 1)
})

test('--check tolere les plugins ajoutes par le gestionnaire et --apply les preserve', () => {
  const target = newTarget()
  assert.equal(deploy([...RENDER_ARGS, '--target', target, '--apply']).status, 0)

  const path = join(target, 'settings.json')
  const settings = JSON.parse(readFileSync(path, 'utf8'))
  settings.enabledPlugins['gplms@claude-config'] = true
  settings.extraKnownMarketplaces['claude-config'] = {
    source: { source: 'directory', path: ROOT },
  }
  // Le gestionnaire de plugins reecrit le fichier avec son propre ordre.
  const reordered = Object.fromEntries(Object.entries(settings).reverse())
  writeFileSync(path, `${JSON.stringify(reordered, null, 2)}\n`)

  assert.equal(deploy([...RENDER_ARGS, '--target', target, '--check']).status, 0)
  assert.equal(deploy([...RENDER_ARGS, '--target', target, '--apply']).status, 0)

  const applied = JSON.parse(readFileSync(path, 'utf8'))
  assert.equal(applied.enabledPlugins['gplms@claude-config'], true)
  assert.deepEqual(applied.extraKnownMarketplaces['claude-config'], {
    source: { source: 'directory', path: ROOT },
  })

  // Le referentiel reste autoritaire pour les cles qu'il declare.
  applied.enabledPlugins['superpowers@anthropic-plugin-directory'] = false
  writeFileSync(path, `${JSON.stringify(applied, null, 2)}\n`)
  assert.equal(deploy([...RENDER_ARGS, '--target', target, '--check']).status, 1)
})

test('--check signale une cible absente', () => {
  const target = newTarget()
  const result = deploy([...RENDER_ARGS, '--target', target, '--check'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /absent/)
})

test('--apply cree une sauvegarde horodatee et --restore la remet en place', () => {
  const target = newTarget()
  assert.equal(deploy([...RENDER_ARGS, '--target', target, '--apply']).status, 0)
  const original = readFileSync(join(target, 'settings.json'), 'utf8')

  assert.equal(deploy([...RENDER_ARGS, '--target', target, '--apply']).status, 0)
  const backups = readdirSync(target).filter((name) => name.startsWith('settings.json.bak-'))
  assert.equal(backups.length, 1)
  const backupPath = join(target, backups[0])
  assert.equal(readFileSync(backupPath, 'utf8'), original)

  const tampered = JSON.parse(original)
  tampered.extra = true
  writeFileSync(join(target, 'settings.json'), `${JSON.stringify(tampered, null, 2)}\n`)

  const restored = deploy(['--target', target, '--restore', backupPath])
  assert.equal(restored.status, 0, restored.stderr)
  assert.equal(readFileSync(join(target, 'settings.json'), 'utf8'), original)
  assert.equal(readdirSync(target).includes('settings.deploy-manifest.json'), false)
})

test('deux sauvegardes successives ne collisionnent pas', () => {
  const target = newTarget()
  writeFileSync(join(target, 'settings.json'), '{"initial":true}\n')
  assert.equal(deploy([...RENDER_ARGS, '--target', target, '--apply']).status, 0)
  assert.equal(deploy([...RENDER_ARGS, '--target', target, '--apply']).status, 0)
  const backups = readdirSync(target).filter((name) => name.startsWith('settings.json.bak-'))
  assert.equal(backups.length, 2)
  assert.equal(new Set(backups).size, 2)
})

test('--with-hooks copie les trois hooks et les inscrit au manifeste', () => {
  const target = newTarget()
  const result = deploy([...RENDER_ARGS, '--target', target, '--apply', '--with-hooks'])
  assert.equal(result.status, 0, result.stderr)

  for (const name of [
    'checkpoint-gate.mjs',
    'no-script-edit.mjs',
    'publish-gate.mjs',
    'secret-scan.mjs',
    'secret-patterns.mjs',
  ]) {
    assert.ok(existsSync(join(target, 'hooks', name)), name)
  }
  const manifest = JSON.parse(readFileSync(join(target, 'settings.deploy-manifest.json'), 'utf8'))
  assert.equal(manifest.hooks.length, 5)
  assert.ok(manifest.hooks.every((hook) => /^[a-f0-9]{64}$/.test(hook.sha256)))
})

test('le manifeste unifie permet une desinstallation ciblee', () => {
  const target = newTarget()
  const deployed = deploy([...RENDER_ARGS, '--target', target, '--apply', '--with-hooks'])
  assert.equal(deployed.status, 0, deployed.stderr)

  const manifest = JSON.parse(readFileSync(join(target, 'settings.deploy-manifest.json'), 'utf8'))
  assert.ok(manifest.files.some((file) => file.path === 'settings.json' && file.kind === 'settings'))
  assert.ok(
    manifest.files.some((file) => file.path === 'hooks/checkpoint-gate.mjs' && file.kind === 'hook'),
  )
  assert.ok(
    manifest.files.every(
      (file) => Number.isInteger(file.bytes) && /^[a-f0-9]{64}$/.test(file.sha256),
    ),
  )

  const removed = spawnSync(process.execPath, [UNDEPLOY, '--target', target, '--apply', '--json'], {
    encoding: 'utf8',
  })
  assert.equal(removed.status, 0, removed.stderr)
  assert.equal(existsSync(join(target, 'settings.json')), false)
  assert.equal(existsSync(join(target, 'hooks', 'checkpoint-gate.mjs')), false)
  assert.equal(existsSync(join(target, 'settings.deploy-manifest.json')), false)
})

test('--with-agents copie les definitions sauf le README', () => {
  const target = newTarget()
  const result = deploy([...RENDER_ARGS, '--target', target, '--apply', '--with-agents'])
  assert.equal(result.status, 0, result.stderr)

  const copied = readdirSync(join(target, 'agents')).filter((name) => name.endsWith('.md'))
  assert.equal(copied.length, 16)
  assert.equal(copied.includes('README.md'), false)
  assert.ok(copied.includes('sysadmin.md'))

  const manifest = JSON.parse(readFileSync(join(target, 'settings.deploy-manifest.json'), 'utf8'))
  assert.equal(manifest.agents.length, 16)
})

test('une panne pendant l activation restaure toute la cible', () => {
  const target = newTarget()
  assert.equal(deploy([...RENDER_ARGS, '--target', target, '--apply', '--with-hooks']).status, 0)
  const settingsBefore = readFileSync(join(target, 'settings.json'), 'utf8')
  const hookBefore = readFileSync(join(target, 'hooks', 'checkpoint-gate.mjs'), 'utf8')

  const failed = deploy([...RENDER_ARGS, '--target', target, '--apply', '--with-hooks'], {
    CLAUDE_CONFIG_DEPLOY_TEST_FAIL_AFTER: '1',
  })
  assert.equal(failed.status, 2)
  assert.match(failed.stderr, /interrompu|restauree/)
  assert.equal(readFileSync(join(target, 'settings.json'), 'utf8'), settingsBefore)
  assert.equal(
    readFileSync(join(target, 'hooks', 'checkpoint-gate.mjs'), 'utf8'),
    hookBefore,
  )
  assert.equal(existsSync(join(target, 'settings.deploy-journal.json')), false)
  const leftovers = readdirSync(target, { recursive: true }).filter((name) =>
    String(name).includes('.stage-'),
  )
  assert.deepEqual(leftovers, [])
})

test('--restore-all restaure tous les artefacts et retire les nouveaux', () => {
  const target = newTarget()
  writeFileSync(join(target, 'settings.json'), '{"original":true}\n')
  mkdirSync(join(target, 'hooks'), { recursive: true })
  writeFileSync(join(target, 'hooks', 'checkpoint-gate.mjs'), 'original hook\n')
  assert.equal(deploy([...RENDER_ARGS, '--target', target, '--apply', '--with-hooks']).status, 0)

  writeFileSync(join(target, 'settings.json'), '{"drift":true}\n')
  writeFileSync(join(target, 'hooks', 'checkpoint-gate.mjs'), 'drift hook\n')
  const restored = deploy(['--target', target, '--restore-all'])
  assert.equal(restored.status, 0, restored.stderr)
  assert.equal(readFileSync(join(target, 'settings.json'), 'utf8'), '{"original":true}\n')
  assert.equal(readFileSync(join(target, 'hooks', 'checkpoint-gate.mjs'), 'utf8'), 'original hook\n')
  assert.equal(existsSync(join(target, 'hooks', 'no-script-edit.mjs')), false)
  assert.equal(existsSync(join(target, 'settings.deploy-manifest.json')), false)
})

test('--recover restaure une transaction interrompue depuis le journal', () => {
  const target = newTarget()
  writeFileSync(join(target, 'settings.json'), '{"partial":true}\n')
  writeFileSync(join(target, 'settings.json.bak-x'), '{"original":true}\n')
  writeFileSync(join(target, 'new-file.mjs'), 'new\n')
  writeFileSync(
    join(target, 'settings.deploy-journal.json'),
    `${JSON.stringify({
      version: 1,
      entries: [
        { path: 'settings.json', backup: 'settings.json.bak-x', existed: true },
        { path: 'new-file.mjs', backup: null, existed: false },
      ],
    }, null, 2)}\n`,
  )
  const recovered = deploy(['--target', target, '--recover'])
  assert.equal(recovered.status, 0, recovered.stderr)
  assert.equal(readFileSync(join(target, 'settings.json'), 'utf8'), '{"original":true}\n')
  assert.equal(existsSync(join(target, 'new-file.mjs')), false)
  assert.equal(existsSync(join(target, 'settings.deploy-journal.json')), false)
  assert.equal(existsSync(join(target, 'settings.json.bak-x')), false)
})

test('un lien symbolique de sous-repertoire ne permet pas d ecrire hors cible', { skip: process.platform === 'win32' }, () => {
  const target = newTarget()
  const outside = mkdtempSync(join(tmpdir(), 'deploy-outside-'))
  writeFileSync(join(outside, 'checkpoint-gate.mjs'), 'outside\n')
  symlinkSync(outside, join(target, 'hooks'), 'dir')
  const result = deploy([...RENDER_ARGS, '--target', target, '--apply', '--with-hooks'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /lien|hors cible|refuse/)
  assert.equal(readFileSync(join(outside, 'checkpoint-gate.mjs'), 'utf8'), 'outside\n')
})

test('--restore-all refuse un manifeste qui sort de la cible', () => {
  const target = newTarget()
  writeFileSync(
    join(target, 'settings.deploy-manifest.json'),
    `${JSON.stringify({ files: [{ path: '../outside.txt' }] })}\n`,
  )
  const result = deploy(['--target', target, '--restore-all'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /non confine|hors cible/)
})

test('sans --apply rien n\'est ecrit', () => {
  const target = newTarget()
  const result = deploy([...RENDER_ARGS, '--target', target])
  assert.equal(result.status, 0)
  assert.match(result.stdout, /simulation/)
  assert.equal(readdirSync(target).length, 0)
})

test('--check et --apply refuses ensemble', () => {
  const target = newTarget()
  const result = deploy([...RENDER_ARGS, '--target', target, '--check', '--apply'])
  assert.equal(result.status, 2)
})

test('un OS different du poste est refuse', () => {
  const target = newTarget()
  const result = deploy(['--os', FOREIGN_OS, '--profile', 'developer', '--target', target])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /ne correspond pas au poste/)
})

test('--with-claude-md rend un fichier sans jeton ni chemin utilisateur', () => {
  const target = newTarget()
  const result = deploy([...RENDER_ARGS, '--target', target, '--apply', '--with-claude-md'])
  assert.equal(result.status, 0, result.stderr)

  const content = readFileSync(join(target, 'CLAUDE.md'), 'utf8')
  assert.equal(content.includes('{{'), false)
  assert.equal(content.includes('geninasca'), false)
  assert.match(content, new RegExp(NATIVE_OS === 'linux' ? 'Environnement Linux' : 'Environnement Windows'))

  const manifest = JSON.parse(readFileSync(join(target, 'settings.deploy-manifest.json'), 'utf8'))
  assert.equal(manifest.claudeMd.name, 'CLAUDE.md')
  assert.match(manifest.claudeMd.sha256, /^[a-f0-9]{64}$/)
})

test('--with-rules copie les dix-sept modules hors README', () => {
  const target = newTarget()
  const result = deploy([...RENDER_ARGS, '--target', target, '--apply', '--with-rules'])
  assert.equal(result.status, 0, result.stderr)

  const copied = readdirSync(join(target, 'rules')).filter((name) => name.endsWith('.md'))
  assert.equal(copied.length, 17)
  assert.equal(copied.includes('README.md'), false)
  const manifest = JSON.parse(readFileSync(join(target, 'settings.deploy-manifest.json'), 'utf8'))
  assert.equal(manifest.rules.length, 17)
})

test('--with-skills copie les skills et --check couvre tous les artefacts', () => {
  const target = newTarget()
  const args = [
    ...RENDER_ARGS,
    '--target',
    target,
    '--apply',
    '--with-hooks',
    '--with-agents',
    '--with-claude-md',
    '--with-rules',
    '--with-skills',
  ]
  const result = deploy(args)
  assert.equal(result.status, 0, result.stderr)
  assert.ok(existsSync(join(target, 'skills', 'task-observer', 'SKILL.md')))
  assert.ok(existsSync(join(target, 'skills', 'graphify', 'SKILL.md')))

  const manifest = JSON.parse(readFileSync(join(target, 'settings.deploy-manifest.json'), 'utf8'))
  assert.ok(manifest.skills.length > 0)
  assert.equal(manifest.hooks.length, 5)
  assert.equal(manifest.agents.length, 16)
  assert.equal(manifest.rules.length, 17)

  const checkArgs = [
    ...RENDER_ARGS,
    '--target',
    target,
    '--check',
    '--with-hooks',
    '--with-agents',
    '--with-claude-md',
    '--with-rules',
    '--with-skills',
  ]
  const check = deploy(checkArgs)
  assert.equal(check.status, 0, check.stderr)

  const rule = join(target, 'rules', 'architecture.md')
  writeFileSync(rule, `${readFileSync(rule, 'utf8')}\n<!-- derive -->\n`)
  const drift = deploy(checkArgs)
  assert.equal(drift.status, 1)
  assert.match(drift.stderr, /architecture\.md/)
})
