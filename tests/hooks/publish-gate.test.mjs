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

test('demande validation pour git push', () => {
  const result = run(bash('git push origin main'))
  assert.equal(decision(result), 'ask')
  assert.match(result.stdout, /git push/)
})

test('demande validation apres un enchainement', () => {
  const result = run(bash('cd repo && git push'))
  assert.equal(decision(result), 'ask')
})

test('couvre publication et deploiement', () => {
  for (const command of [
    'docker push registry/x',
    'npm publish',
    'pnpm publish --tag next',
    'gh release create v1',
    'gh pr merge 12',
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
  const result = run(`﻿${JSON.stringify(bash('git push origin main'))}`)
  assert.equal(decision(result), 'ask')
})

test('detecte les formes contournantes', () => {
  for (const command of [
    'git -C repo push',
    'command git push',
    'env GIT_TRACE=1 git push',
    'bash -c "git push origin main"',
    'bash -c "cd repo && git push"',
    'sudo -E git push',
    'docker container rm api',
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
