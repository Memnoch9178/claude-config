import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const HOOK = join(ROOT, 'core', 'hooks', 'checkpoint-gate.mjs')

function sandbox() {
  const base = mkdtempSync(join(tmpdir(), 'checkpoint-gate-'))
  const configDir = join(base, 'config')
  const work = join(base, 'work')
  mkdirSync(configDir, { recursive: true })
  mkdirSync(work, { recursive: true })
  return {
    base,
    configDir,
    work,
    log: join(configDir, 'checkpoints.log'),
    state: join(configDir, 'hooks', 'checkpoint-state'),
    // Hors /tmp (exclu par le hook) sans creer de fichier : le hook ne teste que le chemin.
    source: join(homedir(), 'checkpoint-gate-work', 'src.mjs'),
  }
}

function run(box, input) {
  return spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify(input),
    encoding: 'utf8',
    env: {
      ...process.env,
      CLAUDE_CONFIG_DIR: box.configDir,
      CHECKPOINT_LOG: box.log,
      CHECKPOINT_STATE_DIR: box.state,
    },
  })
}

test('refuse une premiere edition sans decision, puis accepte apres la ligne', () => {
  const box = sandbox()
  const start = run(box, { hook_event_name: 'SessionStart', session_id: 's1', cwd: box.work })
  assert.equal(start.status, 0, start.stderr)

  const denied = run(box, {
    hook_event_name: 'PreToolUse',
    session_id: 's1',
    tool_name: 'Edit',
    tool_input: { file_path: box.source },
  })
  assert.equal(denied.status, 0)
  const output = JSON.parse(denied.stdout)
  assert.equal(output.hookSpecificOutput.permissionDecision, 'deny')

  appendFileSync(
    box.log,
    '2026-12-05 | test | décision: autoriser cette edition | skills: aucun, parce que test\n',
  )
  const allowed = run(box, {
    hook_event_name: 'PreToolUse',
    session_id: 's1',
    tool_name: 'Edit',
    tool_input: { file_path: box.source },
  })
  assert.equal(allowed.status, 0)
  assert.equal(allowed.stdout, '')
})

test('laisse passer un fichier de configuration de l agent', () => {
  const box = sandbox()
  run(box, { hook_event_name: 'SessionStart', session_id: 's2', cwd: box.work })
  const inside = join(box.configDir, 'hooks', 'x.mjs')
  mkdirSync(dirname(inside), { recursive: true })
  writeFileSync(inside, 'export {}\n')

  const result = run(box, {
    hook_event_name: 'PreToolUse',
    session_id: 's2',
    tool_name: 'Edit',
    tool_input: { file_path: inside },
  })
  assert.equal(result.status, 0)
  assert.equal(result.stdout, '')
})

test('une entree illisible echoue ferme', () => {
  const box = sandbox()
  const result = spawnSync(process.execPath, [HOOK], {
    input: 'not json',
    encoding: 'utf8',
    env: {
      ...process.env,
      CLAUDE_CONFIG_DIR: box.configDir,
      CHECKPOINT_LOG: box.log,
      CHECKPOINT_STATE_DIR: box.state,
    },
  })
  assert.equal(result.status, 0)
  const output = JSON.parse(result.stdout)
  assert.equal(output.hookSpecificOutput.permissionDecision, 'deny')
})
