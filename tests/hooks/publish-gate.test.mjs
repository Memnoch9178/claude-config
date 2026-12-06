import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const HOOK = join(ROOT, 'core', 'hooks', 'publish-gate.mjs')

function run(input) {
  return spawnSync(process.execPath, [HOOK], {
    input: typeof input === 'string' ? input : JSON.stringify(input),
    encoding: 'utf8',
  })
}

function bash(command) {
  return { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }
}

function decision(result) {
  const text = result.stdout.trim()
  if (!text) return null
  return JSON.parse(text).hookSpecificOutput.permissionDecision
}

test('laisse passer une commande locale', () => {
  const result = run(bash('git status'))
  assert.equal(result.status, 0)
  assert.equal(decision(result), null)
})

test('une chaine citee ne declenche pas le gate', () => {
  const result = run(bash('echo "git push origin main"'))
  assert.equal(decision(result), null)
})

test('laisse passer les lectures git et gh', () => {
  for (const command of [
    'git status',
    'git -C repo status',
    'git diff --stat',
    'git log --oneline -5',
    'gh pr view 12',
    'gh pr list',
    'gh run list',
    'gh repo view',
  ]) {
    assert.equal(decision(run(bash(command))), null, command)
  }
})

test('demande une validation pour les mutations distantes git et gh', () => {
  for (const command of [
    'git push origin main',
    'git -C repo push',
    'command git push',
    'env GIT_TRACE=1 git push',
    'bash -c "git push origin main"',
    'gh pr merge 12',
    'gh pr create --fill',
    'gh release create v1',
    'gh repo create demo',
    'gh workflow run validate.yml',
    'gh api -X DELETE repos/x/y',
    'gh api repos/x/y -f name=z',
  ]) {
    assert.equal(decision(run(bash(command))), 'ask', command)
  }
})

test('demande validation pour les formes shell non analysees', () => {
  for (const command of [
    'echo $(git push origin main)',
    'echo `git push origin main`',
    'true & git push origin main',
    'eval "git push origin main"',
    'xargs git push',
  ]) {
    assert.equal(decision(run(bash(command))), 'ask', command)
  }
})

test('un message de commit cite ne declenche pas le gate', () => {
  for (const command of [
    'git commit -m "git push origin main"',
    'git commit -m "gh pr merge 12"',
    'gh issue comment 3 -b "gh pr merge 12"',
  ]) {
    assert.equal(decision(run(bash(command))), null, command)
  }
})

test('couvre les autres publications et deploiements', () => {
  for (const command of [
    'docker push registry/x',
    'npm publish',
    'pnpm publish --tag next',
    'kubectl apply -f x.yaml',
    'helm upgrade app chart',
    'terraform apply -auto-approve',
    'scp file host:/tmp',
    'sudo systemctl restart api',
  ]) {
    const result = run(bash(command))
    assert.equal(decision(result), 'ask', command)
  }
})

test('tolere un BOM en tete de flux', () => {
  const result = run(`﻿${JSON.stringify(bash('npm publish'))}`)
  assert.equal(decision(result), 'ask')
})

test('detecte les formes contournantes des regles conservees', () => {
  for (const command of [
    'docker container rm api',
    'bash -c "docker push registry/x"',
    'sudo -E systemctl restart api',
  ]) {
    assert.equal(decision(run(bash(command))), 'ask', command)
  }
})

test('echec ferme sur entree illisible', () => {
  const result = run('{')
  assert.equal(decision(result), 'deny')
  assert.match(result.stdout, /echec ferme/)
})

test('ignore les outils non shell', () => {
  const result = run({
    hook_event_name: 'PreToolUse',
    tool_name: 'Read',
    tool_input: { file_path: 'x' },
  })
  assert.equal(decision(result), null)
})
