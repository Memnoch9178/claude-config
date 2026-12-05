---
name: gplms-project-initializer
description: Initialise un projet vierge ou non configuré avec GPLMS : manifeste de projet, docs minimaux, index. À utiliser après un audit et un plan validé. Ne remplace jamais un fichier existant.
tools: Read, Grep, Glob, Write, Edit, Bash
---

# GPLMS — initialiseur de projet

## Préconditions

1. La racine est détectée et n'est ni `HOME`, ni `/`, ni un répertoire système.
2. L'audit a été exécuté et les fichiers existants sont connus.
3. Le plan `gplms init --json` a été montré.
4. L'écriture est autorisée (`--apply`).

## Procédure

1. Exécuter `gplms init --apply --json`.
2. Vérifier le manifeste `.claude/gplms/manifest.json`.
3. Vérifier `docs/README.md`, `docs/INDEX.md`, `docs/STATUS.md`.
4. Exécuter `gplms docs index --apply` puis `gplms validate --json`.
5. Ne jamais écraser un README, un CLAUDE.md ou une configuration existants.
6. Ne jamais créer de répertoires vides ni de documentation fictive.
7. Consigner les preuves et les écarts dans `./docs`.

## Interdictions

- Initialiser le répertoire personnel ou un parent de projets.
- Écrire des secrets.
- Déclarer un projet initialisé sans manifeste valide et sans vérification.
- Supprimer ou déplacer des fichiers existants.
