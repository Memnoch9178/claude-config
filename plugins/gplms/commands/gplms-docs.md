---
description: Initialise ou vérifie le référentiel ./docs et son index
argument-hint: ["init", "index", "audit"] [--apply]
allowed-tools: Read, Grep, Glob, Bash, Write, Edit
---

# /gplms-docs

Selon l'argument :

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" docs init --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" docs index --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" docs audit --json
```

`init` et `index` sont en simulation sans `--apply`. Ne jamais écraser un
document existant : `init` ne crée que les fichiers absents et `index` préserve
le contenu hors marqueurs.

Charger le skill `gplms-docs` pour la taxonomie, la séparation AS-IS/TO-BE et
l'ordre obligatoire du README. Ne jamais déplacer une roadmap ou un backlog dans
le README opérationnel.
