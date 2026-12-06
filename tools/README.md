# Outils

> **Navigation :** [README principal](../README.md) · [Documentation](../docs/README.md) · [Console web](../ui/README.md)

```mermaid
flowchart TB
  L["lifecycle.mjs"] --> R["render.mjs"]
  L --> D["deploy.mjs"]
  D --> U["undeploy.mjs"]
  L --> V["verify.mjs"]
  L --> DOC["doctor.mjs"]
  L --> MB["mem-backup.mjs"]
  L --> SS["secret-scan.mjs"]
  D --> C["~/.claude / cible"]
  DOC --> C
  R --> D
```

## `lifecycle.mjs` — interface de cycle de vie

Interface unique qui délègue aux outils existants ; aucune logique de rendu,
de déploiement, de validation ou de sauvegarde n'est dupliquée.

```
node tools/lifecycle.mjs doctor [--json] [--target <dir>]
node tools/lifecycle.mjs inventory [--repo <dir>]
node tools/lifecycle.mjs status [--json] [--target <dir>]
node tools/lifecycle.mjs validate [options de verify.mjs]
node tools/lifecycle.mjs render [options de render.mjs]
node tools/lifecycle.mjs deploy [options de deploy.mjs]
node tools/lifecycle.mjs undeploy [options de undeploy.mjs]
node tools/lifecycle.mjs backup [options de mem-backup.mjs]
node tools/lifecycle.mjs restore [options de mem-backup.mjs]
node tools/lifecycle.mjs secret-scan [options de secret-scan.mjs]
```

Codes de sortie : ceux de l'outil délégué ; 2 pour une commande ou une option
inconnue. `inventory` est toujours du JSON ; `status` sort en texte ou JSON.

## `doctor.mjs` — diagnostic

Lecture seule : aucun fichier modifié, aucun appel réseau, aucun secret lu.
Évalue l'environnement et la cible avec `lib/checks.mjs`.

```
node tools/doctor.mjs
node tools/doctor.mjs --json --target ~/.claude
```

Codes de sortie : 0 conforme, 1 avertissement(s), 2 erreur(s). Contrôles :
plateforme, Node et conflit NodeSource/npm Debian, dépendances Python,
Git/gh, version de Claude Code vs manifeste, fournisseur DeepSeek, mode de
permissions, règles d'exécution génériques, chemins utilisateur en dur,
hooks enregistrés, MCP non vérifiés ou non épinglés, Task-observer, dérive
du manifeste de déploiement.

Limites : lit `settings.json` et l'environnement, jamais les coffres de
credentials ; ne vérifie pas le fonctionnement réel de l'API DeepSeek
(appel facturable séparé).

## Bibliothèques internes

### `environment.mjs` et `checks.mjs`

Fonctions pures, injectables, testées sans toucher au système :

- `environment.mjs` : `detectOs`, `parseOsRelease`, `resolvePaths`,
  `resolveExecutable`, `samePath`. Prend en charge Linux, WSL, Windows,
  macOS ; XDG ; `CLAUDE_CONFIG_DIR`, `CLAUDE_PROJECTS_ROOT`,
  `TASK_OBSERVER_ROOT`, `REPOSITORY_ROOT` ; chemins avec espaces.
- `checks.mjs` : `evaluateChecks(facts)` et `summarize(checks)`.

### `platform.mjs` et `template.mjs`

`platform.mjs` résout le contexte du poste : OS cible, architecture, `HOME`,
`CLAUDE_CONFIG_DIR`, racine du référentiel, racine des projets, répertoire
temporaire, exécutables (`node`, Python, bash), séparateurs et capacités.
Précédence : surcharge machine > variable d'environnement > défaut dérivé du
répertoire personnel. Aucun nom de compte n'est codé.

`template.mjs` substitue les jetons `{{NOM}}` dans les chaînes, listes et objets
JSON, et refuse tout jeton non résolu. La liste des jetons disponibles est
`PLACEHOLDER_NAMES` dans `platform.mjs`.

## `render.mjs`

Fusionne les quatre couches de settings et produit un `settings.json` déterministe.

```
node tools/render.mjs --os windows --profile developer
node tools/render.mjs --os windows --profile developer --out build/settings.json
node tools/render.mjs --os windows --profile developer --out build/settings.json --check
```

### Ordre de fusion

```
core/settings/base.json
  → core/settings/profiles/<profil>.json
    → os/<os>/settings.fragment.json
      → machines/<machine>.json        (facultatif)
```

### Règles

| Cas | Comportement |
|---|---|
| Objets | Fusion profonde |
| Listes de chaînes (`allow`, `deny`, `ask`…) | Union dédoublonnée, ordre base → machine |
| Autres listes | Remplacement (soumis à `$overrides`) |
| Scalaire modifié par une couche supérieure | Autorisé **seulement** si le chemin figure dans `$overrides` |
| Liste de hooks (`hooks.<evenement>`) | Concaténation des groupes entre couches ; remplacement déclaré par `$overrides` |
| `null` déclaré dans `$overrides` | Suppression de la clé |
| Clés commençant par `$` | Métadonnées, retirées de la sortie |

Après fusion, les jetons `{{NOM}}` sont résolus avec le contexte du poste ;
un jeton non résolu fait échouer le rendu (code 2). Un rendu croisé (OS cible
différent du poste) exige `--home`, `--claude-dir`, `--projects-root`,
`--temp`, `--node`, `--bash` et `--python`.

Un scalaire modifié sans déclaration produit un **échec explicite** : c'est la garantie qu'aucune couche ne peut faire diverger silencieusement le modèle, une permission ou un hook.

```json
{
  "$overrides": ["model"],
  "model": "deepseek-flash[1m]"
}
```

### Codes de sortie

| Code | Sens |
|---|---|
| 0 | Succès (ou conforme avec `--check`) |
| 1 | Conflit non déclaré, ou dérive détectée par `--check` |
| 2 | Argument invalide, couche absente, JSON illisible |

### Portée actuelle

Le renderer ne produit que le fichier de settings. Le rendu du `CLAUDE.md` et de l'index des règles relève de la tâche de déploiement (P2-04) et n'est pas implémenté ici.

### Tests

```
node --test tests/render/render.test.mjs
```

## `deploy.mjs`

Déploie les artefacts du référentiel vers le répertoire de configuration.

```
node tools/deploy.mjs --os linux --profile developer --target ~/.claude                         # simulation
node tools/deploy.mjs --os linux --profile developer --target ~/.claude --apply                 # ecrit
node tools/deploy.mjs --os linux --profile developer --target ~/.claude --check                 # derive
node tools/deploy.mjs --os linux --profile developer --target ~/.claude --apply \
  --with-hooks --with-agents --with-claude-md --with-rules --with-skills
node tools/deploy.mjs --target ~/.claude --restore <sauvegarde>                                 # settings seul
node tools/deploy.mjs --target ~/.claude --restore-all                                          # tous les fichiers
node tools/deploy.mjs --target ~/.claude --recover                                              # journal interrompu
```

`--with-hooks` copie les cinq hooks ; `--with-agents` les définitions d'agents
sauf `README.md` ; `--with-claude-md` rend `core/CLAUDE.md` avec
`os/<os>/claude-fragment.md` ; `--with-rules` copie les modules de règles sauf
`README.md` ; `--with-skills` copie l'arborescence complète des skills du
référentiel. Chaque fichier existant est sauvegardé en `.bak-<horodatage>` et
son empreinte entre au manifeste.

- Le déploiement refuse un `--os` différent du poste courant : les chemins et
  les commandes de hook seraient faux sur la cible.
- `--target` doit correspondre au `CLAUDE_DIR` résolu (`CLAUDE_CONFIG_DIR` ou
  `~/.claude`) ; sinon les hooks pointeraient vers un autre répertoire.
- Écriture **transactionnelle** : sauvegardes, staging de tous les fichiers,
  journal `settings.deploy-journal.json`, activation par renommages, rollback
  complet si une activation échoue. Un journal résiduel bloque le déploiement
  suivant et se rejoue avec `--recover`.
- Toute cible existante est sauvegardée avant remplacement.
- Un manifeste `settings.deploy-manifest.json` porte la version du référentiel,
  les paramètres de rendu et les SHA-256 de `settings.json`, `CLAUDE.md`, des
  hooks, agents, règles et skills. La liste `files[]` donne le chemin relatif à
  la cible, le type, la taille, l'empreinte et la sauvegarde de chaque fichier.
- `--check` compare octet à octet les artefacts demandés et sémantiquement les
  settings JSON ; il sort en code 1 en cas de dérive. Les entrées ajoutées par
  le gestionnaire de plugins natif (`enabledPlugins`,
  `extraKnownMarketplaces`, `pluginConfigs`) sont préservées, tandis que les
  entrées déclarées par le référentiel restent autoritaires.
- `--restore-all` remet chaque fichier du manifeste depuis sa sauvegarde et
  retire ceux qui n'existaient pas avant le déploiement.
- Aucune écriture sans `--apply`.

Les hooks enregistrés par `core/settings/base.json` pointent vers
`{{CLAUDE_DIR}}/hooks/...` et sont résolus au rendu ; les hooks machine
(`cc-safety-net`) s'ajoutent à ceux de base. Les jetons inconnus ou non résolus
font échouer le déploiement.

### Tests

```
node --test tests/deploy/deploy.test.mjs
```

## `undeploy.mjs`

Retire uniquement les fichiers listés dans `settings.deploy-manifest.json`,
puis le manifeste lui-même.

```
node tools/undeploy.mjs --target ~/.claude --check          # liste, n'ecrit pas
node tools/undeploy.mjs --target ~/.claude --apply          # retire
node tools/undeploy.mjs --target ~/.claude --apply --json   # rapport machine
node tools/undeploy.mjs --target ~/.claude --restore        # etat d'avant deploiement
```

- Lit `files[]` produit par `deploy.mjs` ou par l'UI.
- Refuse les chemins absolus, `..`, les caractères interdits et les liens
  symboliques dont le parent sort de la cible.
- Ne supprime aucun répertoire ni fichier hors manifeste.
- `--restore` remet les sauvegardes `.bak-*` en place, retire les fichiers qui
  n'existaient pas et supprime le manifeste ; les sauvegardes restaurées sont
  consommées. `--apply` conserve les sauvegardes.

### Tests

```
node --test tests/tools/undeploy.test.mjs
```

## `supervisor/client.mjs`

Client lecture seule du superviseur, utilisé par la vue **Supervision** via le
pont.

```
SUPERVISOR_URL=http://127.0.0.1:7317 SUPERVISOR_TOKEN=… \
  node tools/supervisor/client.mjs
```

- L’URL vient de l’environnement, jamais d’un argument de la page.
- HTTP n’est accepté que sur la boucle locale ; HTTPS est vérifié par Node.
- Agrège `/api/v1/health`, `queue`, `models`, `mcp` et `backups`.
- N’imprime jamais le jeton.

## `secret-scan.mjs`

```
node tools/secret-scan.mjs            # tout le depot
node tools/secret-scan.mjs --staged   # fichiers indexes seulement
```

Motifs : préfixes AWS, GitHub, `sk-`, en-tête de clé privée, et affectation d'une variable dont le nom est sensible (`ANTHROPIC_AUTH_TOKEN`, `DEEPSEEK_API_KEY`, etc.) suivie d'une valeur de 20 caractères ou plus.

- N'imprime **jamais** la valeur détectée : seulement `fichier:ligne: motif`.
- Une ligne contenant `secret-scan:allow` n'est ignorée que dans `tests/**`, `core/hooks/secret-patterns.mjs` et `tools/doctor.mjs` ; ailleurs, la détection s'applique (M-07).
- Sort en code 1 à la première catégorie de détection trouvée.

### Tests

```
node --test tests/tools/secret-scan.test.mjs
```

## `privilege-audit.mjs`

```
node tools/privilege-audit.mjs
node tools/privilege-audit.mjs --json
```

Audit des privilèges indirects : règles `allow` génériques, agents en
`bypassPermissions`, agents combinant exécution et écriture, hooks à exécution
dynamique ou shell, commandes de plugin avec Bash et serveurs MCP non vérifiés
actifs. Code 0 si aucun constat de sévérité `error`, 1 sinon.

### Tests

```
node --test tests/security/privilege-audit.test.mjs
```

## `models.mjs`

Produit `core/models/catalog.json` au format CT-04 à partir de `GET /models`.

```
node tools/models.mjs                       # appel reseau reel
node tools/models.mjs --fixture <fichier>   # hors ligne
node tools/models.mjs --out <fichier>
```

- Le jeton est lu dans `ANTHROPIC_AUTH_TOKEN` ou `ANTHROPIC_API_KEY` — **jamais** en argument, pour qu'il n'apparaisse ni dans une ligne de commande ni dans un journal.
- L'origine est dérivée de `ANTHROPIC_BASE_URL` (`https://api.deepseek.com/anthropic` → `https://api.deepseek.com/models`).
- Un champ requis absent dans la réponse fait échouer le mapping (code 2) : aucune valeur n'est inventée.
- Sortie triée par identifiant, écrite atomiquement.

### Tests

```
node --test tests/models/models.test.mjs
```

## `mem-backup.mjs`

```
node tools/mem-backup.mjs backup [--source <dir>] [--out <dir>]
node tools/mem-backup.mjs check <sauvegarde>
node tools/mem-backup.mjs restore <sauvegarde> --to <dir>
```

- Sauvegarde les trois fichiers SQLite (`claude-mem.db`, `-wal`, `-shm`) et écrit le manifeste SHA-256 **en dernier** : une sauvegarde sans manifeste est refusée.
- `check` re-hache chaque fichier et signale `MANQUANT` ou `ALTERE`.
- `restore` vérifie d'abord la sauvegarde, puis exige `--to` : il ne vise jamais le répertoire live par défaut.
- **Limite :** instantané best-effort tant que le worker écrit. Pour une cohérence garantie, arrêter le worker ou utiliser `sqlite3 .backup` (absent du poste au 2026-11-19).

### Tests

```
node --test tests/tools/mem-backup.test.mjs
```
