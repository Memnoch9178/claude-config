---
description: Affiche l'état GPLMS du projet courant et oriente vers la commande adaptée
argument-hint: Optional status, detect, validate
allowed-tools: Read, Grep, Glob, Bash
---

# /gplms

Lire l'état du projet sans écrire :

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" status --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" detect --json
```

Présenter la racine, la classification, le type, les technologies, le manifeste
GPLMS, l'état de `./docs` et les constats. Si le projet n'est pas initialisé,
proposer `/gplms-init` en simulation. Si le manifeste est invalide, ne pas le
réécrire : diagnostiquer avec `validate --json`.

Charger le skill `gplms` pour la méthode complète et les skills spécialisés
seulement si la suite le justifie.
