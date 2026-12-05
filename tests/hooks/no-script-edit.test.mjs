// node --test tests/hooks/no-script-edit.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  projectRoots,
  repositoryRoot,
  verdict,
} from '../../core/hooks/no-script-edit.mjs'

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'core', 'hooks', 'no-script-edit.mjs')
const repo = 'C:/memnoch/workspace/mem-app'
const windowsRoots = ['c:/memnoch/', '/c/memnoch/']
const linuxRepo = '/home/test/projets/mem-app'
const linuxRoots = ['/home/test/projets/']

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
    assert.ok(verdict(c, repo, windowsRoots), c)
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
    assert.equal(verdict(c, repo, windowsRoots), undefined, c)
})

test('racine Linux : refuse dans le dépôt, laisse passer ailleurs', () => {
  assert.ok(verdict('printf x > src/a.ts', linuxRepo, linuxRoots))
  assert.ok(verdict('sed -i "s/a/b/" src/a.ts', linuxRepo, linuxRoots))
  assert.equal(verdict('echo ok > /tmp/a.txt', linuxRepo, linuxRoots), undefined)
  assert.equal(verdict('cp /tmp/a.ts src/a.ts', linuxRepo, linuxRoots), undefined)
})

test('racine dérivée du dépôt effectif, et fail-closed sans racine', () => {
  const repo = mkdtempSync(join(tmpdir(), 'nse-repo-'))
  mkdirSync(join(repo, '.git'), { recursive: true })
  const sub = join(repo, 'pkg')
  mkdirSync(sub)

  assert.equal(repositoryRoot(sub), repo)
  const normalize = (value) => value.replace(/\\/g, '/').toLowerCase()
  assert.ok(
    projectRoots({}, sub).some((root) => normalize(root) === normalize(`${repo}/`)),
  )
  assert.deepEqual(projectRoots({}, join(tmpdir(), 'hors-depot-xyz')), [])

  // Sans racine connue, une écriture de fichier source échoue fermé.
  assert.match(verdict('printf x > a.ts', repo, []), /aucune racine|fail closed/)
  assert.match(verdict('printf x > /tmp/a.ts', repo, []), /aucune racine|fail closed/)
})

test('comme hook : refus en JSON, rien pour une commande permise', () => {
  const env = { ...process.env, CLAUDE_PROJECTS_ROOT: 'C:/memnoch' }
  const deny = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ tool_name: 'Bash', cwd: repo, tool_input: { command: "sed -i 's/a/b/' x.ts" } }),
    encoding: 'utf8',
    env,
  })
  assert.equal(deny.status, 0)
  assert.equal(JSON.parse(deny.stdout).hookSpecificOutput.permissionDecision, 'deny')
  const allow = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ tool_name: 'Bash', cwd: repo, tool_input: { command: 'ls' } }),
    encoding: 'utf8',
    env,
  })
  assert.equal(allow.stdout, '')
})

test('comme hook : entree illisible echoue ferme', () => {
  const result = spawnSync(process.execPath, [HOOK], {
    input: '{',
    encoding: 'utf8',
    env: { ...process.env, NO_SCRIPT_EDIT_LOG: join(tmpdir(), 'nse-unreadable.log') },
  })
  assert.equal(result.status, 0)
  const output = JSON.parse(result.stdout)
  assert.equal(output.hookSpecificOutput.permissionDecision, 'deny')
  assert.match(result.stdout, /échec fermé/)
})

test('comme hook : journalise un refus dans NO_SCRIPT_EDIT_LOG', () => {
  const log = join(mkdtempSync(join(tmpdir(), 'nse-')), 'hook.log')
  const deny = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ tool_name: 'Bash', cwd: repo, tool_input: { command: "sed -i 's/a/b/' x.ts" } }),
    encoding: 'utf8',
    env: {
      ...process.env,
      CLAUDE_PROJECTS_ROOT: 'C:/memnoch',
      NO_SCRIPT_EDIT_LOG: log,
    },
  })
  assert.equal(deny.status, 0)
  assert.match(readFileSync(log, 'utf8'), /DENY sed -i/)
})
