---
description: Audite le projet en lecture seule (racine, technologies, docs, Docker, risques)
argument-hint: Optional --root path
allowed-tools: Read, Grep, Glob, Bash
---

# /gplms-audit

Exécuter :

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" detect --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" audit --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" validate --json
```

Produire un rapport structuré : résumé, preuves, constats classés par gravité,
fichiers concernés, risques, questions ouvertes. Distinguer observé, déduit et
non vérifié. Ne jamais modifier un fichier pendant l'audit.

Si des constats Docker existent, charger `gplms-docker`. Si la documentation est
incohérente, charger `gplms-docs`.
