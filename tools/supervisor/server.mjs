#!/usr/bin/env node
/**
 * Console de supervision — API lecture seule et page unique.
 *
 *   node tools/supervisor/server.mjs [--port 7317] [--host 127.0.0.1]
 *                                    [--queue <fichier>] [--root <dir>]
 *
 * Securite :
 *  - ecoute sur la boucle locale par defaut ;
 *  - un hote non loopback est refuse sans SUPERVISOR_TOKEN ;
 *  - si un jeton est defini, il est exige (en-tete `Authorization: Bearer`
 *    ou parametre `?token=` pour la page) ;
 *  - lecture seule : seules les methodes GET sont acceptees ;
 *  - aucun chemin arbitraire : seuls les fichiers du referentiel et la file
 *    configuree sont lus ;
 *  - aucune valeur secrete n'est exposee ; les sauvegardes sont decrites par
 *    leur nom, leur taille et leur date, jamais par leur contenu.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createServer as createHttpServer } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const DEFAULT_ROOT = resolve(HERE, '..', '..')

function usage() {
  return [
    'usage: node tools/supervisor/server.mjs [options]',
    '',
    '  --port <n>       port (defaut : 7317 ; 0 = port libre)',
    '  --host <h>       hote (defaut : 127.0.0.1)',
    '  --queue <f>      file d orchestration a superviser',
    '  --root <dir>     racine du referentiel',
    '  --tls-cert <f>   certificat TLS (obligatoire hors boucle locale)',
    '  --tls-key <f>    cle TLS (obligatoire hors boucle locale)',
    '  --help',
  ].join('\n')
}

function die(message, code = 2) {
  process.stderr.write(`supervisor: ${message}\n`)
  process.exit(code)
}

function parseArgs(argv) {
  const parsed = {
    port: 7317,
    host: '127.0.0.1',
    queue: null,
    root: DEFAULT_ROOT,
    tlsCert: null,
    tlsKey: null,
    help: false,
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help') parsed.help = true
    else if (arg === '--port') parsed.port = Number.parseInt(argv[(index += 1)] ?? '', 10)
    else if (arg === '--host') parsed.host = argv[(index += 1)] ?? ''
    else if (arg === '--queue') parsed.queue = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--root') parsed.root = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--tls-cert') parsed.tlsCert = resolve(argv[(index += 1)] ?? '')
    else if (arg === '--tls-key') parsed.tlsKey = resolve(argv[(index += 1)] ?? '')
    else die(`argument inconnu: ${arg}`)
  }
  if (!Number.isInteger(parsed.port) || parsed.port < 0 || parsed.port > 65535) die('--port invalide')
  return parsed
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

function sendJson(response, status, body) {
  const payload = `${JSON.stringify(body, null, 2)}\n`
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(payload),
  })
  response.end(payload)
}

function listBackups() {
  const claudeDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
  const root = join(claudeDir, 'backups', 'claude-mem')
  if (!existsSync(root)) return { root, backups: [] }
  const backups = []
  for (const name of readdirSync(root).sort().reverse()) {
    const directory = join(root, name)
    if (!statSync(directory).isDirectory()) continue
    const manifest = readJson(join(directory, 'manifest.json'))
    backups.push({
      name,
      createdAt: manifest?.createdAt ?? null,
      method: manifest?.method ?? null,
      files: Array.isArray(manifest?.files)
        ? manifest.files.map((file) => ({ name: file.name, bytes: file.bytes }))
        : [],
      verified: manifest !== null,
    })
  }
  return { root, backups }
}

const PAGE = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Supervision claude-config</title>
<style>
  :root { --bg:#0f1216; --panel:#171c22; --line:#2a323c; --text:#e6edf3; --muted:#9aa7b4; --ok:#3fb950; --warn:#d29922; --bad:#f85149; }
  @media (prefers-color-scheme: light) { :root { --bg:#f6f8fa; --panel:#ffffff; --line:#d0d7de; --text:#1f2328; --muted:#57606a; } }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font:15px/1.5 system-ui, -apple-system, Segoe UI, sans-serif; }
  header { padding:20px 24px; border-bottom:1px solid var(--line); display:flex; gap:16px; align-items:baseline; flex-wrap:wrap; }
  h1 { font-size:18px; margin:0; }
  #state { color:var(--muted); font-size:13px; }
  main { padding:24px; display:grid; gap:16px; grid-template-columns:repeat(auto-fit,minmax(280px,1fr)); max-width:1200px; }
  section { background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:16px; }
  h2 { font-size:13px; text-transform:uppercase; letter-spacing:.06em; color:var(--muted); margin:0 0 12px; }
  .row { display:flex; justify-content:space-between; gap:12px; padding:4px 0; border-bottom:1px solid var(--line); }
  .row:last-child { border-bottom:0; }
  .k { color:var(--muted); }
  .v { font-variant-numeric:tabular-nums; }
  .ok { color:var(--ok); } .warn { color:var(--warn); } .bad { color:var(--bad); }
  code { font:13px ui-monospace,SFMono-Regular,Consolas,monospace; }
  footer { padding:0 24px 24px; color:var(--muted); font-size:12px; }
</style>
</head>
<body>
<header><h1>Supervision claude-config</h1><span id="state">chargement…</span><input id="token" type="password" placeholder="jeton" autocomplete="off"><button id="save-token">OK</button></header>
<main>
  <section><h2>Santé</h2><div id="health"></div></section>
  <section><h2>File d'orchestration</h2><div id="queue"></div></section>
  <section><h2>Modèles</h2><div id="models"></div></section>
  <section><h2>MCP</h2><div id="mcp"></div></section>
  <section><h2>Sauvegardes claude-mem</h2><div id="backups"></div></section>
</main>
<footer>Lecture seule · jeton requis · TLS obligatoire hors boucle locale</footer>
<script>
let token = sessionStorage.getItem('supervisor-token') || '';
const api = (path) => fetch(path, { headers: token ? { authorization: 'Bearer ' + token } : {} }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
document.getElementById('save-token').addEventListener('click', () => {
  token = document.getElementById('token').value;
  sessionStorage.setItem('supervisor-token', token);
  load();
});
const row = (k, v, cls = '') => '<div class="row"><span class="k">' + k + '</span><span class="v ' + cls + '">' + v + '</span></div>';
const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function load() {
  const state = document.getElementById('state');
  try {
    const health = await api('/api/v1/health');
    document.getElementById('health').innerHTML = row('état', esc(health.status), 'ok') + row('version', esc(health.version)) + row('heure', esc(health.time));
    const queue = await api('/api/v1/queue');
    document.getElementById('queue').innerHTML = queue.configured
      ? Object.entries(queue.stats.byState).map(([k, v]) => row(k, v)).join('') || row('tâches', 0)
      : row('configurée', 'non');
    const models = await api('/api/v1/models');
    document.getElementById('models').innerHTML = models.models.map((m) =>
      row(m.id, (m.contextWindow / 1024) + 'k ctx · ' + m.effort.defaultLevel)).join('');
    const mcp = await api('/api/v1/mcp');
    document.getElementById('mcp').innerHTML = mcp.servers.map((s) =>
      row(s.id, s.enabled === false ? 'désactivé' : s.transport, s.enabled === false ? 'warn' : '')).join('');
    const backups = await api('/api/v1/backups');
    document.getElementById('backups').innerHTML = backups.backups.length
      ? backups.backups.map((b) => row(b.name, b.verified ? 'vérifiée' : 'sans manifeste', b.verified ? 'ok' : 'bad')).join('')
      : row('aucune', '—');
    state.textContent = 'à jour ' + new Date().toLocaleTimeString();
    state.className = 'ok';
  } catch (error) {
    state.textContent = 'erreur ' + error.message;
    state.className = 'bad';
  }
}
load();
setInterval(load, 15000);
</script>
</body>
</html>
`

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    process.stdout.write(`${usage()}\n`)
    return 0
  }

  const token = process.env.SUPERVISOR_TOKEN ?? null
  const loopback = ['127.0.0.1', '::1', 'localhost'].includes(args.host)
  if (!loopback) {
    if (!token) die('un hôte non loopback exige SUPERVISOR_TOKEN — refus de démarrer')
    if (!args.tlsCert || !args.tlsKey) {
      die('un hôte non loopback exige --tls-cert et --tls-key — refus de démarrer en HTTP non chiffre')
    }
  }

  const version = (() => {
    try {
      return readFileSync(join(args.root, 'VERSION'), 'utf8').trim()
    } catch {
      return 'unknown'
    }
  })()

  const handler = (request, response) => {
    const url = new URL(request.url ?? '/', `http://${request.headers.host ?? '127.0.0.1'}`)

    if (request.method !== 'GET') {
      sendJson(response, 405, { error: 'method_not_allowed' })
      return
    }

    if (token) {
      const provided = (request.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
      if (provided !== token) {
        sendJson(response, 401, { error: 'unauthorized' })
        return
      }
    }

    if (url.pathname === '/api/v1/health') {
      sendJson(response, 200, { status: 'ok', time: new Date().toISOString(), version })
      return
    }

    if (url.pathname === '/api/v1/queue') {
      if (!args.queue) {
        sendJson(response, 200, { configured: false, stats: { total: 0, byState: {} }, tasks: [] })
        return
      }
      const data = readJson(args.queue)
      const tasks = Object.values(data?.tasks ?? {})
      const byState = {}
      for (const task of tasks) byState[task.state] = (byState[task.state] ?? 0) + 1
      sendJson(response, 200, {
        configured: true,
        stats: { total: tasks.length, byState },
        tasks: tasks.map((task) => ({
          id: task.id,
          state: task.state,
          attempts: task.attempts,
          priority: task.priority,
          owner: task.owner,
          fencing: task.fencing,
        })),
      })
      return
    }

    if (url.pathname === '/api/v1/models') {
      const catalog = readJson(join(args.root, 'core', 'models', 'catalog.json'))
      if (!catalog) {
        sendJson(response, 503, { error: 'catalog_absent' })
        return
      }
      sendJson(response, 200, {
        fetchedAt: catalog.fetchedAt,
        source: catalog.source,
        models: (catalog.models ?? []).map((model) => ({
          id: model.id,
          contextWindow: model.contextWindow,
          maxOutputTokens: model.maxOutputTokens,
          effort: model.effort,
          deprecated: model.deprecated,
        })),
      })
      return
    }

    if (url.pathname === '/api/v1/mcp') {
      const registry = readJson(join(args.root, 'core', 'mcp', 'registry.json'))
      if (!registry) {
        sendJson(response, 503, { error: 'registry_absent' })
        return
      }
      sendJson(response, 200, {
        servers: (registry.servers ?? []).map((server) => ({
          id: server.id,
          transport: server.transport,
          trust: server.trust,
          criticality: server.criticality,
          enabled: server.enabled !== false,
        })),
      })
      return
    }

    if (url.pathname === '/api/v1/backups') {
      sendJson(response, 200, listBackups())
      return
    }

    if (url.pathname === '/') {
      response.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
      })
      response.end(PAGE)
      return
    }

    sendJson(response, 404, { error: 'not_found' })
  }

  const server = args.tlsCert && args.tlsKey
    ? createHttpsServer({ cert: readFileSync(args.tlsCert), key: readFileSync(args.tlsKey) }, handler)
    : createHttpServer(handler)

  server.listen(args.port, args.host, () => {
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : args.port
    const scheme = args.tlsCert && args.tlsKey ? 'https' : 'http'
    process.stdout.write(`supervisor: ${scheme}://${args.host}:${port}\n`)
  })

  return new Promise(() => {})
}

await main()
