import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SCRIPT = resolve(HERE, '..', '..', 'install', 'install-ui.ps1')

test('install-ui.ps1 expose le contrat de l installateur Bash', () => {
  const text = readFileSync(SCRIPT, 'utf8')
  for (const flag of ['Check', 'DryRun', 'Force', 'Uninstall', 'Clean', 'NoOpen', 'Yes', 'WithCli', 'Help']) {
    assert.match(text, new RegExp(`\\[switch\\]\\$${flag}`))
  }
  assert.match(text, /\[string\]\$From/)
  assert.match(text, /\[string\]\$Repo/)
  assert.match(text, /Fetch-Support/)
  assert.match(text, /Fetch-DistSupport/)
  assert.match(text, /Install-CliRepo/)
  assert.match(text, /pwaManifestSha256/)
  assert.match(text, /serverSha256/)
  assert.match(text, /launcherSha256/)

  assert.match(text, /Get-FileHash/)
  assert.match(text, /Invoke-WebRequest/)
  assert.match(text, /LOCALAPPDATA/)
  assert.match(text, /Remove-Item/)
  assert.doesNotMatch(text, /\bsudo\b/i)
  assert.doesNotMatch(text, /\brm\s+-rf\b/)
  assert.doesNotMatch(text, /\?\?/)
})
