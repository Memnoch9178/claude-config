import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { PLUGIN_ROOT, ensureDir, now, readJson, writeJson } from './util.mjs'

const START = '<!-- GPLMS:INDEX:START -->'
const END = '<!-- GPLMS:INDEX:END -->'

function template(name, values) {
  try {
    let text = readFileSync(join(PLUGIN_ROOT, 'templates', 'docs', name), 'utf8')
    for (const [key, value] of Object.entries(values)) text = text.replaceAll(`{{${key}}}`, value)
    return text
  } catch {
    return ''
  }
}

export function docsInitPlan(project) {
  const docs = join(project.root, 'docs')
  const values = { PROJECT_NAME: project.name, DATE: now().slice(0, 10) }
  const files = ['README.md', 'INDEX.md', 'STATUS.md'].map((name) => {
    const path = join(docs, name)
    return {
      path,
      exists: existsSync(path),
      content: template(name, values),
    }
  })
  return {
    root: docs,
    files,
    actions: files.filter((file) => !file.exists).map((file) => relative(project.root, file.path)),
    skipped: files.filter((file) => file.exists).map((file) => relative(project.root, file.path)),
  }
}

export function applyDocsInit(project) {
  const plan = docsInitPlan(project)
  ensureDir(plan.root)
  for (const file of plan.files) {
    if (file.exists) continue
    if (!file.content) throw new Error(`template absent: ${file.path}`)
    ensureDir(dirname(file.path))
    writeFileSyncMode(file.path, file.content)
  }
  const metaPath = join(plan.root, '_meta', 'manifest.json')
  const meta = {
    schemaVersion: 1,
    generatedAt: now(),
    project: project.name,
    documents: plan.files.map((file) => ({
      path: relative(project.root, file.path).replace(/\\/g, '/'),
      created: !file.exists,
    })),
  }
  ensureDir(dirname(metaPath))
  writeJson(metaPath, meta, 0o644)
  return { ...plan, metaPath }
}

function writeFileSyncMode(path, content) {
  writeFileSync(path, content, { mode: 0o644 })
}

function walkDocs(directory, base, output, depth = 0) {
  if (depth > 8) return
  let entries
  try {
    entries = readdirSync(directory, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const path = join(directory, entry.name)
    if (entry.isDirectory()) walkDocs(path, base, output, depth + 1)
    else if (entry.isFile() && entry.name.endsWith('.md')) {
      output.push(relative(base, path).replace(/\\/g, '/'))
    }
  }
}

function titleOf(path) {
  try {
    const text = readFileSync(path, 'utf8')
    const match = /^#\s+(.+)$/m.exec(text)
    return match ? match[1].trim() : null
  } catch {
    return null
  }
}

export function docsIndexPlan(project) {
  const docs = join(project.root, 'docs')
  const files = []
  walkDocs(docs, docs, files)
  const entries = files
    .filter((file) => file !== 'INDEX.md' && !file.startsWith('_meta/'))
    .map((file) => ({
      file,
      title: titleOf(join(docs, file)) ?? file.replace(/\.md$/, ''),
    }))
    .sort((a, b) => a.file.localeCompare(b.file))
  const generated = `${START}\n${entries
    .map((entry) => `- [${entry.title}](${encodeURI(entry.file)})`)
    .join('\n')}\n${END}`
  const indexPath = join(docs, 'INDEX.md')
  const current = existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : ''
  let next
  if (current.includes(START) && current.includes(END)) {
    const start = current.indexOf(START)
    const end = current.indexOf(END) + END.length
    next = `${current.slice(0, start)}${generated}${current.slice(end)}`
  } else {
    next = `${current.trimEnd()}\n\n${generated}\n`
  }
  return { path: indexPath, entries, content: next, changed: next !== current }
}

export function applyDocsIndex(project) {
  const plan = docsIndexPlan(project)
  ensureDir(dirname(plan.path))
  writeFileSyncMode(plan.path, plan.content)
  return plan
}

export function docsAudit(project) {
  const docs = join(project.root, 'docs')
  const findings = []
  if (!existsSync(docs)) {
    return {
      root: docs,
      findings: [{ code: 'docs.missing', severity: 'error', message: 'répertoire docs absent' }],
      documents: 0,
    }
  }
  const files = []
  walkDocs(docs, docs, files)
  for (const file of files) {
    const path = join(docs, file)
    const text = readFileSync(path, 'utf8')
    for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const target = match[1].split('#')[0]
      if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) continue
      const resolved = resolve(dirname(path), target)
      if (!existsSync(resolved)) {
        findings.push({
          code: 'docs.link.broken',
          severity: 'warning',
          file,
          message: `lien cassé: ${target}`,
        })
      }
    }
  }
  if (!existsSync(join(docs, 'README.md'))) {
    findings.push({ code: 'docs.readme.missing', severity: 'warning', message: 'docs/README.md absent' })
  }
  if (!existsSync(join(docs, 'INDEX.md'))) {
    findings.push({ code: 'docs.index.missing', severity: 'warning', message: 'docs/INDEX.md absent' })
  }
  return { root: docs, findings, documents: files.length }
}

export function readDocsMeta(project) {
  return readJson(join(project.root, 'docs', '_meta', 'manifest.json'), null)
}

export { relative as relativePath }
