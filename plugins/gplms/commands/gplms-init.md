---
description: Initialise le manifeste GPLMS et les documents minimaux du projet
argument-hint: Optional --apply after an approved plan
allowed-tools: Read, Grep, Glob, Bash, Write, Edit
---

# /gplms-init

1. Exécuter la détection et l'audit :
   ```bash
   node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" detect --json
   node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" audit --json
   ```
2. Refuser une racine personnelle, système ou parente de HOME. Refuser d'écraser
   un manifeste ou des documents existants.
3. Afficher le plan de simulation :
   ```bash
   node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" init --json
   ```
4. Appliquer uniquement si l'utilisateur demande l'initialisation :
   ```bash
   node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" init --apply --json
   node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" docs index --apply --json
   node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" validate --json
   ```
5. Ne pas créer de README, CLAUDE.md ou configuration à la place d'un fichier
   existant. Ne pas inventer de contenu métier.
