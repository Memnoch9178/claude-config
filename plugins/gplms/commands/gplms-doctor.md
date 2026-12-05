---
description: Diagnostique le plugin GPLMS, Claude Code et le projet courant
argument-hint: Optional --root path
allowed-tools: Read, Grep, Glob, Bash
---

# /gplms-doctor

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" doctor --json
```

Présenter les contrôles : Node, Claude Code, manifeste du plugin, marketplace,
hooks, composants, chemins d'état et de configuration, racine du projet,
manifeste GPLMS. Classer les résultats en `ok`, `info`, `warning`, `error`.

Ne pas corriger automatiquement. Pour une réparation, proposer une commande
native `claude plugin update` ou une réinstallation, après vérification de la
cause. Ne jamais modifier les fichiers internes de Claude Code.
