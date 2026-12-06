import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { audit } from '../../tools/privilege-audit.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')

test('le depot ne contient aucun privilege indirect de severite error', () => {
  const report = audit(ROOT)
  assert.equal(report.ok, true)
  assert.equal(report.counts.errors, 0)
  assert.ok(
    report.findings.some((finding) => finding.id === 'settings.attested-broad-allow'),
    'exception Bash(bash *) attestee attendue',
  )
})

test('une regle large sans attestation valide reste une erreur', () => {
  const root = mkdtempSync(join(tmpdir(), 'privilege-override-'))
  mkdirSync(join(root, 'core', 'settings', 'profiles'), { recursive: true })
  writeFileSync(
    join(root, 'core', 'settings', 'base.json'),
    JSON.stringify({ permissions: { allow: ['Bash(bash *)'], ask: [], deny: [] } }),
  )
  const report = audit(root)
  assert.equal(report.ok, false)
  assert.equal(
    report.findings.some((finding) => finding.id === 'settings.broad-allow'),
    true,
  )
  writeFileSync(
    join(root, 'core', 'settings', 'permissions-overrides.json'),
    JSON.stringify({
      version: 1,
      overrides: [
        { rule: 'Bash(bash *)', decision: 'allow', reason: 'test', adr: 'docs/adr/x.md', expires: '2000-01-01' },
      ],
    }),
  )
  const expired = audit(root)
  assert.equal(expired.ok, false, 'une attestation expiree ne doit pas lever l erreur')
})

test('detecte les regles generiques, le bypass, le shell et le MCP non verifie', () => {
  const root = mkdtempSync(join(tmpdir(), 'privilege-audit-'))
  mkdirSync(join(root, 'core', 'settings', 'profiles'), { recursive: true })
  mkdirSync(join(root, 'core', 'agents'), { recursive: true })
  mkdirSync(join(root, 'core', 'hooks'), { recursive: true })
  mkdirSync(join(root, 'core', 'mcp'), { recursive: true })
  writeFileSync(
    join(root, 'core', 'settings', 'base.json'),
    JSON.stringify({ permissions: { allow: ['Bash(git *)', 'Bash(node tools/verify.mjs)'], ask: [], deny: [] } }),
  )
  writeFileSync(
    join(root, 'core', 'settings', 'profiles', 'autonomous.json'),
    JSON.stringify({ permissions: { allow: ['Bash(gh *)'] } }),
  )
  writeFileSync(
    join(root, 'core', 'agents', 'bad.md'),
    ['---', 'name: bad', 'description: bad', 'tools: Read, Write, Bash', 'permission-mode: bypassPermissions', '---', ''].join('\n'),
  )
  writeFileSync(join(root, 'core', 'hooks', 'bad.mjs'), ['exec', 'Sync("echo x", { shell: true })'].join('') + '\n')
  writeFileSync(
    join(root, 'core', 'mcp', 'registry.json'),
    JSON.stringify({ servers: [{ id: 'bad', enabled: true, trust: 'unverified', args: [] }] }),
  )
  const report = audit(root)
  assert.equal(report.ok, false)
  const ids = new Set(report.findings.filter((finding) => finding.severity === 'error').map((finding) => finding.id))
  for (const id of ['settings.broad-allow', 'agent.bypass', 'hook.dynamic-exec', 'mcp.unverified-enabled']) {
    assert.equal(ids.has(id), true, id)
  }
  assert.ok(
    report.findings.some(
      (finding) => finding.id === 'settings.broad-allow' && finding.file.endsWith('autonomous.json'),
    ),
    'une regle large dans une couche profil doit etre vue',
  )
})
