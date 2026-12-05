#!/usr/bin/env node
/**
 * Deploiement des artefacts du referentiel vers un repertoire cible.
 *
 * Par defaut : simulation. Rien n'est ecrit sans `--apply`.
 *  - `--apply`   : sauvegarde horodatee de chaque cible, ecriture atomique,
 *                  manifeste SHA-256 ;
 *  - `--check`   : compare les artefacts demandes a la cible, code 1 si derive ;
 *  - `--restore` : remet une sauvegarde de settings.json en place.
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
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { copyFile, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { DEFAULT_ROOT, RenderError, renderSettings } from './render.mjs'
import { normalizePath, runtimeOs } from './lib/platform.mjs'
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

async function installArtifacts(artifacts, stampValue, target) {
  const installed = []
  for (const artifact of artifacts) {
    const backupPath = `${artifact.destination}.bak-${stampValue}`
    if (existsSync(artifact.destination)) {
      await copyFile(artifact.destination, backupPath)
    }
    await writeAtomic(artifact.destination, artifact.content)
    installed.push({
      kind: artifact.kind,
      name: artifact.name,
      path: artifact.path,
      bytes: Buffer.byteLength(artifact.content),
      sha256: sha256(artifact.content),
      backup: existsSync(backupPath)
        ? relative(target, backupPath).replace(/\\/g, '/')
        : null,
    })
  }
  return installed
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

  // La restauration ne rend rien : elle s affranchit du contexte de plateforme.
  if (args.restore) {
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
  const { content, platform } = await renderSettings(args)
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
    else if ((await readFile(targetFile, 'utf8')) !== content) drifted.push('settings.json: differe')
    drifted.push(...classifyArtifacts(artifacts))
    if (drifted.length > 0) {
      throw new RenderError(`derive: ${drifted.join('; ')}`, 1)
    }
    process.stdout.write(`conforme: ${args.target}\n`)
    return
  }

  const settingsDiffers = !existsSync(targetFile) || (await readFile(targetFile, 'utf8')) !== content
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
  let backup = null
  if (existsSync(targetFile)) {
    const backupPath = `${targetFile}.bak-${stampValue}`
    await copyFile(targetFile, backupPath)
    backup = backupPath.split(/[\\/]/).pop()
  }
  await writeAtomic(targetFile, content)

  const installed = await installArtifacts(artifacts, stampValue, args.target)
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
    backup,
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
      },
      ...installed.map((entry) => ({
        path: entry.path ?? entry.name,
        kind: entry.kind,
        bytes: entry.bytes,
        sha256: entry.sha256,
        backup: entry.backup,
      })),
    ],
  }
  await writeAtomic(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`)
  process.stdout.write(
    `deploye: ${targetFile}${backup ? ` (sauvegarde ${backup})` : ''}` +
      `${installed.length > 0 ? ` + ${installed.length} artefact(s)` : ''}\n`,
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
