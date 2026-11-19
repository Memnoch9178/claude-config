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
node --test tests/render/
```
