---
name: gplms-project
description: This skill should be used when the user asks to "detect a project root", "classify a project", "initialize a project", "audit an existing project", "migrate a project configuration", "reconcile Claude Code settings", or "analyze the impact of a change" in a project. It applies the GPLMS project detection, initialization and reconciliation workflow.
version: 0.1.0
---

# GPLMS — projet

## Détection de la racine

Chercher dans cet ordre :

1. La racine Git (`git rev-parse --show-toplevel`), y compris worktrees.
2. Un marqueur de workspace (`pnpm-workspace.yaml`, `workspaces` de
   `package.json`).
3. Un manifeste de projet (`package.json`, `pyproject.toml`, `Cargo.toml`,
   `go.mod`, `composer.json`, `Gemfile`, `pom.xml`, `build.gradle`, `.sln`).
4. Un fichier Compose, un `Dockerfile` ou un `.claude/`.
5. La demande explicite de l'utilisateur.

Ne jamais assimiler le répertoire courant à la racine. Ne jamais initialiser
`HOME`, `/`, un répertoire système ou un parent de `HOME`. La CLI refuse ces
racines ; ne pas contourner le refus.

## Classification

| Classe | Signe | Action |
|---|---|---|
| `empty` | aucun fichier non caché | proposer une structure minimale |
| `unconfigured` | sources présentes, pas de `.claude` | audit puis initialisation |
| `configured` | `.claude` sans manifeste GPLMS | préserver, réconcilier |
| `managed` | manifeste GPLMS valide | vérifier la dérive |
| `drifted` | manifeste invalide | diagnostiquer avant toute écriture |

Un projet `drifted` n'est pas réinitialisé : lire le manifeste, expliquer
l'écart et proposer une réparation ciblée.

## Initialisation

Protocole :

1. `detect --json` et `audit --json`.
2. Vérifier les permissions et la racine.
3. Afficher le plan `init` sans `--apply`.
4. Créer uniquement les fichiers absents : `.claude/gplms/manifest.json`,
   `docs/README.md`, `docs/INDEX.md`, `docs/STATUS.md`.
5. Ne pas écraser un `README.md`, un `CLAUDE.md` ou une configuration
   existants ; proposer une réconciliation.
6. Vérifier avec `status`, `validate`, `docs index`.

Le manifeste porte un identifiant stable `gplms-…`, la racine, la date de
création, la version GPLMS, le type, les technologies et l'état documentaire.

## Réconciliation d'une configuration étrangère

1. Inventorier les composants existants : règles, agents, skills, hooks,
   commandes, MCP, scripts, docs.
2. Identifier le propriétaire et la provenance sans supposer qu'ils sont
   GPLMS.
3. Conserver les composants autonomes et les personnalisations.
4. Signaler les doublons, contradictions, références mortes et secrets
   potentiels.
5. Proposer un plan d'adaptation ; appliquer uniquement les changements
   autorisés, avec sauvegarde.

## Analyse d'impact

Pour une modification, lister : domaines, composants, dépendances directes et
indirectes, exigences, contrats, interfaces, tests, documents, captures,
diagrammes, risques, règles, agents et skills. Consigner le résultat dans
`./docs`, pas dans le README opérationnel.

## Commandes

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" detect --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" audit --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" init --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" init --apply --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" validate --json
```

## Limites

La classification reste heuristique : un monorepo atypique ou un projet sans
marqueur peut nécessiter une confirmation humaine. Ne pas présenter une
détection comme certaine lorsqu'aucun marqueur fort n'existe.
