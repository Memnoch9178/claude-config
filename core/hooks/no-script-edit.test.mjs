// node --test ~/.claude/hooks/no-script-edit.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { verdict } from './no-script-edit.mjs'

const repo = 'C:/memnoch/workspace/mem-app'

test('refusé : les formes observées dans 0022', () => {
  for (const c of [
    "sed -i \"s|a|b|\" packages/x.ts",
    "cd /c/memnoch/workspace/mem-app && f=x.ts && sed -i '2d' $f",
    'sed -E -i.bak "s/a/b/" a.md',
    "perl -pi -e 's/a/b/' x.ts",
    "node -e \"require('fs').writeFileSync('x.ts', 'a')\"",
    "node - <<'EOF'\nconst fs = require('fs'); fs.writeFileSync('x', 'y')\nEOF",
    "python -c \"open('a.py','w').write('x')\"",
    "cat > packages/x.ts <<'EOF'\nexport {}\nEOF",
    "cat >> apps/web/client/explorer.css <<'EOF'\n.a{}\nEOF",
    'printf "x" > /c/memnoch/workspace/mem-app/README.md',
    'echo a | tee C:/memnoch/workspace/mem-app/a.json',
    'Set-Content -Path C:\\memnoch\\workspace\\mem-app\\a.ts -Value x',
    'cd /c/memnoch/workspace/mem-app && echo x > a.ts',
    'bash -c "sed -i \'s/a/b/\' x.ts"',
  ])
    assert.ok(verdict(c, repo), c)
})

test('permis : lecture, copie, écriture hors des dépôts, sorties ordinaires', () => {
  for (const c of [
    "sed -n 1,40p packages/x.ts",
    "grep -n 'sed -i' docs/a.md",
    'cat packages/x.ts | head',
    'cp /tmp/a.json packages/a.json',
    "node -e \"console.log(require('./package.json').version)\"",
    'pnpm exec vitest run 2>&1 | grep Tests',
    'echo ok > C:/Users/x/AppData/Local/Temp/claude/scratchpad/log.txt',
    "cat > /tmp/script.mjs <<'EOF'\nx\nEOF",
    'docker logs x 2>&1 >/dev/null',
    'pnpm --filter @mem-app/web run e2e > "C:/Users/GENINA~1/AppData/Local/Temp/claude/x/e2e.log" 2>&1',
    'git commit -q -F - <<\'EOF\'\nmessage > avec chevron\nEOF',
    'echo "use sed -i here"',
    'echo "run perl -pi -e on it"',
    'cd /tmp && echo x > cookie.txt',
    'cd $TEMP && echo x > cookie.txt',
    'bash -c "echo \'use sed -i here\'"',
  ])
    assert.equal(verdict(c, repo), undefined, c)
})

test('comme hook : refus en JSON, rien pour une commande permise', () => {
  const hook = join(dirname(fileURLToPath(import.meta.url)), 'no-script-edit.mjs')
  const deny = spawnSync(process.execPath, [hook], { input: JSON.stringify({ tool_name: 'Bash', cwd: repo, tool_input: { command: "sed -i 's/a/b/' x.ts" } }), encoding: 'utf8' })
  assert.equal(deny.status, 0)
  assert.equal(JSON.parse(deny.stdout).hookSpecificOutput.permissionDecision, 'deny')
  const allow = spawnSync(process.execPath, [hook], { input: JSON.stringify({ tool_name: 'Bash', cwd: repo, tool_input: { command: 'ls' } }), encoding: 'utf8' })
  assert.equal(allow.stdout, '')
})

test('comme hook : journalise un refus dans NO_SCRIPT_EDIT_LOG', () => {
  const hook = join(dirname(fileURLToPath(import.meta.url)), 'no-script-edit.mjs')
  const log = join(mkdtempSync(join(tmpdir(), 'nse-')), 'hook.log')
  const deny = spawnSync(process.execPath, [hook], {
    input: JSON.stringify({ tool_name: 'Bash', cwd: repo, tool_input: { command: "sed -i 's/a/b/' x.ts" } }),
    encoding: 'utf8',
    env: { ...process.env, NO_SCRIPT_EDIT_LOG: log },
  })
  assert.equal(deny.status, 0)
  assert.match(readFileSync(log, 'utf8'), /DENY sed -i/)
})
