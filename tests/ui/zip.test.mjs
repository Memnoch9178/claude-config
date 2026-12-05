import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'

import { createZip, crc32 } from '../../ui/src/zip.mjs'

test('crc32 correspond aux valeurs connues', () => {
  assert.equal(crc32(new TextEncoder().encode('')), 0)
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926)
})

test('createZip refuse les noms reserves ou non confines', () => {
  for (const name of ['../x', '/etc/passwd', 'CON', 'nul.txt', 'a:b', 'a?b', 'a./b', 'a /b']) {
    assert.throws(() => createZip([{ name, data: 'x' }]), /ZIP|confine|interdit|reserve|invalide/i)
  }
})

test('createZip produit une archive valide et restitue le contenu', () => {
  const directory = mkdtempSync(join(tmpdir(), 'claude-config-ui-zip-'))
  const file = join(directory, 'bundle.zip')
  const archive = createZip([
    { name: 'settings.json', data: '{"model":"deepseek-flash"}\n' },
    { name: 'nested/CLAUDE.md', data: '# test\n' },
  ])
  writeFileSync(file, archive)

  const listing = spawnSync('unzip', ['-t', file], { encoding: 'utf8' })
  assert.equal(listing.status, 0, listing.stderr)
  assert.match(listing.stdout, /No errors detected/)

  const content = spawnSync('unzip', ['-p', file, 'settings.json'], { encoding: 'utf8' })
  assert.equal(content.status, 0, content.stderr)
  assert.equal(content.stdout, '{"model":"deepseek-flash"}\n')
})
