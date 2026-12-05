# Assainissement de la porte de validation — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rendre `node tools/verify.mjs` vert sur un poste Linux sans variable d'environnement, aligner la CI sur cette porte, et remettre la documentation au niveau de la version 0.23.1, puis pousser sur `main`.

**Architecture:** `tools/verify.mjs` gagne une résolution explicite de l'interpréteur Python (`CLAUDE_CONFIG_PYTHON` → `.venv` du dépôt → `python3`/`python`), une sonde `import yaml, jsonschema` avant l'étape schémas, et des exports testables sans exécuter `main()`. La documentation et le workflow CI consomment ce même point d'entrée ; aucun comportement des hooks ou du déploiement ne change.

**Tech Stack:** Node.js 24 (`node:test`, ESM), Python 3 (`jsonschema` 4.25.1, `PyYAML` 6.0.3), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-05-assainissement-design.md`

## Global Constraints

- Aucune nouvelle dépendance ; `requirements-dev.txt` reste `jsonschema==4.25.1` et `PyYAML==6.0.3`.
- Aucun changement de comportement des hooks, permissions ou déploiement.
- Aucun chemin absolu propre à ce poste dans un fichier versionné ; `.venv/` est ignoré.
- **Un seul commit**, à la fin, message au style du dépôt (`fix: …`), puis `git push origin main`.
- Toute commande citée dans la documentation est exécutée ici ou marquée « non vérifiée » dans le rapport.
- Version `0.23.1` alignée entre `VERSION`, `manifest.json` et `CHANGELOG.md`.

## Review Focus

- `CLAUDE_CONFIG_PYTHON` pointe vers un interpréteur absent ou sans dépendances → message de remédiation et code 2, pas une trace Python (test : sonde avec `spawn` en échec).
- `CLAUDE_CONFIG_PYTHON` défini mais vide → ignoré, la résolution continue (test).
- `.venv` présent mais incomplet → la sonde refuse avant `validate.py` (test de sonde en échec ; chemin complet vérifié à la main).
- Windows : le venv vit sous `.venv/Scripts/python.exe`, pas `bin/python` (test).
- `--list` reste sans effet de bord même si les dépendances manquent (test existant + test avec interpréteur factice).

---

### Task 1: Résolution de l'interpréteur et sonde dans `verify.mjs`

**Files:**
- Modify: `tools/verify.mjs`
- Modify: `tests/tools/verify.test.mjs`
- Modify: `.gitignore`
- Modify: `~/.claude/checkpoints.log` (hors dépôt, obligatoire avant la première édition source)

**Interfaces:**
- Consumes: `spawnSync`, `existsSync`, `join`, `resolve`, `pathToFileURL`.
- Produces:
  - `resolvePython({ platform?: string, env?: object, exists?: (p: string) => boolean, root?: string }) -> string`
  - `pythonHasDeps(command: string, { spawn?: Function }) -> boolean`
  - `buildSteps(python?: string) -> Array<{ name: string, command: string, args: string[], check?: () => boolean }>`
  - `main(argv?: string[]) -> 0 | 1`

- [ ] **Step 1: Écrire la ligne de décision dans le log de checkpoint**

Créer `~/.claude/checkpoints.log` avec exactement :

```text
2026-12-05 | claude-config assainissement porte de validation | décision: verify.mjs résout CLAUDE_CONFIG_PYTHON puis .venv puis python3/python, sonde yaml/jsonschema avec code 2 et remédiation ; docs/CI/version alignés ; push direct sur main | skills: superpowers:brainstorming, superpowers:writing-plans, task-observer
```

- [ ] **Step 2: Ajouter `.venv/` au `.gitignore`**

Dans la section « Artefacts », ajouter :

```text
# Environnements Python locaux
.venv/
```

- [ ] **Step 3: Écrire les tests qui échouent**

Ajouter à `tests/tools/verify.test.mjs` (garder le test `--list` existant) :

```js
import { pythonHasDeps, resolvePython } from '../../tools/verify.mjs'

test('CLAUDE_CONFIG_PYTHON est prioritaire sur le venv et python3', () => {
  assert.equal(
    resolvePython({ platform: 'linux', env: { CLAUDE_CONFIG_PYTHON: '/opt/custom/python' }, exists: () => true }),
    '/opt/custom/python',
  )
})

test('une variable CLAUDE_CONFIG_PYTHON vide est ignoree', () => {
  assert.equal(resolvePython({ platform: 'linux', env: { CLAUDE_CONFIG_PYTHON: '' }, exists: () => false }), 'python3')
})

test('le venv POSIX .venv/bin/python est retenu quand il existe', () => {
  const expected = join(ROOT, '.venv', 'bin', 'python')
  assert.equal(resolvePython({ platform: 'linux', env: {}, exists: (p) => p === expected }), expected)
})

test('le venv Windows pointe vers .venv/Scripts/python.exe', () => {
  const expected = join(ROOT, '.venv', 'Scripts', 'python.exe')
  assert.equal(resolvePython({ platform: 'win32', env: {}, exists: (p) => p === expected }), expected)
})

test('sans venv ni variable, python3 sur POSIX et python sous Windows', () => {
  assert.equal(resolvePython({ platform: 'linux', env: {}, exists: () => false }), 'python3')
  assert.equal(resolvePython({ platform: 'win32', env: {}, exists: () => false }), 'python')
})

test('la sonde refuse un interpreteur absent ou en echec et accepte un succes', () => {
  assert.equal(pythonHasDeps('x', { spawn: () => ({ status: 1 }) }), false)
  assert.equal(pythonHasDeps('x', { spawn: () => ({ error: new Error('ENOENT') }) }), false)
  assert.equal(pythonHasDeps('x', { spawn: () => ({ status: 0 }) }), true)
})

test('--list affiche l interpreteur impose sans l executer', () => {
  const result = spawnSync(process.execPath, [VERIFY, '--list'], {
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_CONFIG_PYTHON: '/nonexistent/python' },
  })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout.split(/\r?\n/)[0], /^schemas: \/nonexistent\/python /)
})
```

- [ ] **Step 4: Lancer les tests pour vérifier l'échec**

Run: `node --test tests/tools/verify.test.mjs`
Expected: FAIL — `SyntaxError: The requested module '../../tools/verify.mjs' does not provide an export named 'resolvePython'`.

- [ ] **Step 5: Implémenter la résolution, la sonde et le point d'entrée dans `tools/verify.mjs`**

Ajouter `existsSync` et `realpathSync` à l'import de `node:fs`. Remplacer la constante `PYTHON` par :

```js
export function resolvePython({ platform = process.platform, env = process.env, exists = existsSync, root = ROOT } = {}) {
  if (env.CLAUDE_CONFIG_PYTHON) return env.CLAUDE_CONFIG_PYTHON
  const venv = platform === 'win32'
    ? join(root, '.venv', 'Scripts', 'python.exe')
    : join(root, '.venv', 'bin', 'python')
  if (exists(venv)) return venv
  return platform === 'win32' ? 'python' : 'python3'
}

export function pythonHasDeps(command, { spawn = spawnSync } = {}) {
  const result = spawn(command, ['-c', 'import yaml, jsonschema'], { stdio: 'ignore' })
  return !result.error && result.status === 0
}
```

Modifier `buildSteps` en `export function buildSteps(python = resolvePython())`, utiliser `python` pour l'étape `schemas`, et ajouter `check: () => pythonHasDeps(python)` à cette étape.

Dans la boucle de `main`, avant l'exécution d'une étape :

```js
if (step.check && !step.check()) {
  process.stderr.write(
    `verify: dependances Python absentes pour ${step.command}\n` +
      '  attendu : yaml et jsonschema (requirements-dev.txt)\n' +
      '  remede : python3 -m venv .venv puis .venv/bin/python -m pip install -r requirements-dev.txt\n' +
      '           (Windows : .venv\\Scripts\\python -m pip install -r requirements-dev.txt)\n' +
      '  ou     : CLAUDE_CONFIG_PYTHON=<python> node tools/verify.mjs\n',
  )
  results.push({ name: step.name, status: 2 })
  continue
}
```

Exporter `main(argv = process.argv.slice(2))` (utiliser `argv` au lieu de `process.argv`), et ne lancer le script que lorsqu'il est exécuté directement. Le garde doit suivre les liens symboliques :

```js
function isEntryPoint() {
  if (!process.argv[1]) return false
  try {
    const invoked = realpathSync(resolve(process.argv[1]))
    const self = realpathSync(fileURLToPath(import.meta.url))
    return process.platform === 'win32'
      ? invoked.toLowerCase() === self.toLowerCase()
      : invoked === self
  } catch {
    return false
  }
}

const invokedDirectly = import.meta.main ?? isEntryPoint()
if (invokedDirectly) process.exit(main())
```

Mettre à jour l'en-tête : l'ordre de résolution et « code 2 = commande absente ou dépendances Python manquantes ».

- [ ] **Step 6: Relancer les tests unitaires**

Run: `node --test tests/tools/verify.test.mjs`
Expected: PASS — 10 tests (le test `--list` existant + 9 nouveaux, dont `exitCode` et l'invocation par lien symbolique ajoutés en revue finale).

- [ ] **Step 7: Créer le `.venv` local (non versionné)**

Run: `test -x .venv/bin/python || ln -sfn "$HOME/.local/share/claude-config-venv" .venv`
Expected: `.venv/bin/python` existe. Si le venv partagé est absent, créer un vrai venv avec `python3 -m venv .venv && .venv/bin/python -m pip install -r requirements-dev.txt` et consigner la commande réellement exécutée.

- [ ] **Step 8: Vérifier la résolution et la porte complète**

Run: `node tools/verify.mjs --list`
Expected: la ligne `schemas:` commence par `/home/memnoch/.config/claude-config/.venv/bin/python`.

Run: `node tools/verify.mjs`
Expected: `ok schemas (0)`, `ok tests (0)`, `ok secrets (0)`, code de sortie 0. Noter le nombre exact de tests pour le rapport.

- [ ] **Step 9: Vérifier le chemin d'échec actionnable**

Run: `CLAUDE_CONFIG_PYTHON=/bin/false node tools/verify.mjs`
Expected: `FAIL schemas (2)`, le message `verify: dependances Python absentes pour /bin/false`, puis `tests` et `secrets` s'exécutent normalement ; code de sortie 2 (une étape n'a pas pu tourner).

---

### Task 2: Documentation, CI et version

**Files:**
- Modify: `README.md`
- Modify: `tests/schemas/README.md`
- Modify: `.github/workflows/validate.yml`
- Modify: `docs/README.md`
- Modify: `VERSION`
- Modify: `manifest.json`
- Modify: `CHANGELOG.md`

**Interfaces:**
- Consumes: `node tools/verify.mjs` et la résolution d'interpréteur produites par Task 1.
- Produces: documentation et CI alignées sur le comportement réel.

- [ ] **Step 1: Mettre à jour le README**

- Ligne de statut : remplacer « Statut : bootstrap (v0.1.0) » par « **Statut :** v0.23.1 (voir `CHANGELOG.md`). ».
- Ligne P3-04 du tableau : « faits — enregistrés dans `machines/pc-guillaume.json` ; portabilité P7-03 ».
- Ligne P12-03 : « **partiel** — porte locale verte (schémas, tests, secrets) ; voir `docs/reports/validation-2026-12-05.md` ».
- Section `## Validation` : remplacer le contenu par ce qui suit, en conservant la note d'inactivité de la CI :

```markdown
## Validation

Les dépendances Python sont épinglées dans `requirements-dev.txt`. `verify.mjs`
résout l'interpréteur dans cet ordre : `CLAUDE_CONFIG_PYTHON`, puis le `.venv` du
dépôt, puis `python3` (Windows : `python`).

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt   # Windows : .venv\Scripts\python -m pip install -r requirements-dev.txt
node tools/verify.mjs
```

`verify.mjs` exécute les schémas, **tous** les tests découverts sous `tests/`, puis le
scan de secrets, et sort en code 1 au premier échec. `--list` affiche les trois étapes
sans rien lancer. Si `yaml` ou `jsonschema` manquent, l'étape schémas s'arrête en code 2
avec un message de remédiation, sans exécuter `validate.py`.

L'étape schémas méta-valide les quatre contrats, valide chaque instance réelle (dont
tous les profils et fragments OS) et vérifie que chaque fixture négative est refusée.
Les tests couvrent la fusion, les conflits, la suppression déclarée, le déterminisme,
la dérive, le déploiement, les hooks, les modèles, la file d'orchestration et la
console. Détail et limites dans `tests/schemas/README.md` et `tools/README.md`.

La CI (`.github/workflows/validate.yml`) installe `requirements-dev.txt` puis exécute
`node tools/verify.mjs` à chaque push et pull request — **mais elle est actuellement
inactive** : le compte a `actions/permissions/access = none`, donc chaque exécution
s'arrête en `startup_failure` avec 0 job. En attendant le déblocage côté compte, la
porte équivalente reste locale :

```bash
node tools/verify.mjs
```
```

- [ ] **Step 2: Mettre à jour `tests/schemas/README.md`**

Remplacer la commande par :

```markdown
L'interpréteur est celui résolu par `node tools/verify.mjs` (voir README) :
`CLAUDE_CONFIG_PYTHON`, puis `.venv` du dépôt, puis `python3`/`python`.

```
.venv/bin/python tests/schemas/validate.py
```
```

Remplacer « déjà présents sur le poste » par « épinglés dans `requirements-dev.txt` ; les installer dans `.venv` (voir README) ».

- [ ] **Step 3: Aligner le workflow CI**

Remplacer les étapes `Schemas` et `Tests Node` / `Scan de secrets` par une seule étape après `Node` :

```yaml
      - name: Porte de validation
        run: node tools/verify.mjs
```

Conserver `Python`, `Dependances de validation` et `Node`.

- [ ] **Step 4: Mettre à jour l'index de documentation**

Dans `docs/README.md`, ajouter au tableau des documents :

```markdown
| `reports/validation-2026-12-05.md` | Validation Linux du 2026-12-05 : porte locale verte |
```

- [ ] **Step 5: Passer la version à 0.23.1**

- `VERSION` : `0.23.1`.
- `manifest.json` : `"version": "0.23.1"`.
- `CHANGELOG.md`, juste après `# Changelog` :

```markdown
## 0.23.1 — 2026-12-05

### Corrigé

- `tools/verify.mjs` résout l'interpréteur Python : `CLAUDE_CONFIG_PYTHON`, puis `.venv` du dépôt, puis `python3`/`python`. Une sonde `import yaml, jsonschema` remplace la trace `ModuleNotFoundError` par un message de remédiation et un code 2.
- La CI exécute `node tools/verify.mjs` après installation de `requirements-dev.txt` ; la liste des tests n'est plus dupliquée dans le workflow.
- README, `tests/schemas/README.md` et index de documentation alignés ; rapport de validation Linux du 2026-12-05.
```

- [ ] **Step 6: Vérifier la cohérence documentaire et la porte**

Run: `grep -n "bootstrap (v0.1.0)" README.md; grep -n "non enregistrés" README.md; grep -n "python tests/schemas/validate.py" tests/schemas/README.md`
Expected: aucune sortie.

Run: `node tools/verify.mjs`
Expected: trois étapes `ok`, code 0.

Run: `git diff --check`
Expected: aucune sortie.

---

### Task 3: Rapport de validation, commit unique et push

**Files:**
- Create: `docs/reports/validation-2026-12-05.md`
- Git: commit unique et push `origin/main`

**Interfaces:**
- Consumes: sorties réelles de Task 1 et Task 2.
- Produces: rapport daté, commit `fix: …`, `origin/main` à jour.

- [ ] **Step 1: Capturer les sorties réelles**

Run: `node tools/verify.mjs`
Run: `node tools/verify.mjs --list`
Run: `node --test tests/tools/verify.test.mjs`
Run: `CLAUDE_CONFIG_PYTHON=/bin/false node tools/verify.mjs; echo "EXIT=$?"`

Conserver le nombre exact de tests, le nombre de fichiers scannés et les codes de sortie.

- [ ] **Step 2: Écrire `docs/reports/validation-2026-12-05.md`**

Contenu obligatoire :

- Référentiel `v0.23.1` ; environnement Linux (Debian 13, noyau 6.12), Node 24.23.0, Python 3.13.5 via `.venv`, `jsonschema` 4.25.1, PyYAML 6.0.3.
- Défaut d'origine : `node tools/verify.mjs` sortait en code 1 avec `ModuleNotFoundError: No module named 'yaml'` ; tests 78/78 et secrets propres malgré l'échec.
- Tableau des commandes et résultats observés (schémas = 31 contrôles, tests = nombre réel, secrets = nombre réel de fichiers, `--list`, chemin `/bin/false`).
- Ce qui est prouvé / ce qui n'est pas prouvé : CI distante **non vérifiée** (Actions inactives au niveau du compte) ; Windows **non revalidé** ; déploiement vers `~/.claude` **non exécuté** ; commande de création de venv **non exécutée ici** (lien vers un venv existant conforme), marquée comme telle.
- Aucune valeur de secret, aucune donnée personnelle.

- [ ] **Step 3: Vérification finale avant commit**

Run: `node tools/verify.mjs`
Expected: trois étapes `ok`, code 0.

Run: `git status --porcelain=v1 -b`
Expected: uniquement les fichiers prévus par les Tasks 1 à 3, sur `## main...origin/main`.

- [ ] **Step 4: Commit unique**

```bash
git add tools/verify.mjs tests/tools/verify.test.mjs .gitignore README.md \
  tests/schemas/README.md .github/workflows/validate.yml docs/README.md \
  VERSION manifest.json CHANGELOG.md docs/reports/validation-2026-12-05.md \
  docs/superpowers/specs/2026-12-05-assainissement-design.md \
  docs/superpowers/plans/2026-12-05-assainissement.md
git commit -m "fix: resolution python et documentation de validation" \
  -m "- verify.mjs resout CLAUDE_CONFIG_PYTHON, puis .venv, puis python3/python" \
  -m "- sonde yaml/jsonschema avec message de remediation et code 2" \
  -m "- README, tests/schemas/README et index de documentation alignes" \
  -m "- CI alignee sur node tools/verify.mjs" \
  -m "- rapport de validation Linux du 2026-12-05" \
  -m "- version 0.23.1" \
  -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

Expected: un seul commit créé, aucun fichier oublié (`git show --stat`).

- [ ] **Step 5: Pousser sur `main`**

Run: `git push origin main`
Expected: `main -> main`.

Si l'authentification échoue ou une invite apparaît : **s'arrêter** et demander à l'utilisateur comment s'authentifier. Ne pas chercher de credential (helper, fichier, variable d'environnement).

- [ ] **Step 6: Prouver la synchronisation**

Run: `git status -sb && git log -1 --format='%h %s'`
Expected: `## main...origin/main` sans `ahead`/`behind` ; dernier commit = le commit `fix: …`.
