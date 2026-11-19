# Outils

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
node tools/deploy.mjs --target <dir> --restore <sauvegarde>                      # retour arriere
```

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
