# Outils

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

## `lib/environment.mjs` et `lib/checks.mjs`

Fonctions pures, injectables, testées sans toucher au système :

- `environment.mjs` : `detectOs`, `parseOsRelease`, `resolvePaths`,
  `resolveExecutable`, `samePath`. Prend en charge Linux, WSL, Windows,
  macOS ; XDG ; `CLAUDE_CONFIG_DIR`, `CLAUDE_PROJECTS_ROOT`,
  `TASK_OBSERVER_ROOT`, `REPOSITORY_ROOT` ; chemins avec espaces.
- `checks.mjs` : `evaluateChecks(facts)` et `summarize(checks)`.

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
| `null` déclaré dans `$overrides` | Suppression de la clé |
| Clés commençant par `$` | Métadonnées, retirées de la sortie |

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

Déploie le `settings.json` rendu vers un répertoire cible.

```
node tools/deploy.mjs --os windows --profile developer --target <dir>            # simulation
node tools/deploy.mjs --os windows --profile developer --target <dir> --apply    # ecrit
node tools/deploy.mjs --os windows --profile developer --target <dir> --check    # derive
node tools/deploy.mjs --os windows --profile developer --target <dir> --apply --with-hooks --with-agents
node tools/deploy.mjs --target <dir> --restore <sauvegarde>                      # retour arriere
```

`--with-hooks` copie les cinq hooks (`checkpoint-gate`, `no-script-edit`, `publish-gate`, `secret-scan`, `secret-patterns`). `--with-agents` copie les définitions d'agents sauf `README.md`. Chaque fichier existant est sauvegardé en `.bak-<horodatage>` et son empreinte entre au manifeste.

- Écriture **atomique** (fichier temporaire puis renommage).
- Toute cible existante est sauvegardée en `settings.json.bak-<horodatage>` avant remplacement.
- Un manifeste `settings.deploy-manifest.json` porte la version du référentiel, les paramètres de rendu et le SHA-256 du fichier écrit.
- `--check` compare octet à octet et sort en code 1 en cas de dérive.
- Aucune écriture sans `--apply`.

**Portée :** ce script ne déploie que `settings.json`. `CLAUDE.md`, les règles et les hooks relèvent d'une étape distincte, gatée.

### Tests

```
node --test tests/deploy/deploy.test.mjs
```

## `secret-scan.mjs`

```
node tools/secret-scan.mjs            # tout le depot
node tools/secret-scan.mjs --staged   # fichiers indexes seulement
```

Motifs : préfixes AWS, GitHub, `sk-`, en-tête de clé privée, et affectation d'une variable dont le nom est sensible (`ANTHROPIC_AUTH_TOKEN`, `DEEPSEEK_API_KEY`, etc.) suivie d'une valeur de 20 caractères ou plus.

- N'imprime **jamais** la valeur détectée : seulement `fichier:ligne: motif`.
- Une ligne contenant `secret-scan:allow` est ignorée — réservé aux définitions de motifs et aux fixtures.
- Sort en code 1 à la première catégorie de détection trouvée.

### Tests

```
node --test tests/tools/secret-scan.test.mjs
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
