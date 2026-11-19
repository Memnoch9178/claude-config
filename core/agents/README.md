# Catalogue des agents

Tout agent doit valider le contrat CT-02 (`core/agents/schema/agent.schema.json`). `permissionMode: bypassPermissions` est refusé par le schéma.

| Agent | Accès | Modèle | Usage |
|---|---|---|---|
| `ai-evaluator` | Lecture | inherit | Audit d'un pipeline LLM, d'un prompt, d'un serveur MCP |
| `architect` | Lecture | `deepseek-v4-pro` | Conception, ADR, contrats |
| `implementer` | Écriture (worktree) | inherit | Implémentation délimitée, un propriétaire par fichier |
| `planner` | Lecture | inherit | Décomposition, dépendances, critères d'acceptation |
| `platform-reviewer` | Lecture | inherit | Accessibilité, conventions natives, parité entre plateformes |
| `reviewer` | Lecture | `deepseek-v4-pro` | Revue indépendante, constats vérifiés |
| `security-auditor` | Lecture | `deepseek-v4-pro` | Permissions, secrets, frontières, dépendances, MCP |
| `seo-auditor` | Lecture | inherit | Métadonnées, indexabilité, données structurées |
| `test-engineer` | Écriture | inherit | Tests, cas limites, non-régression |

## Règles communes

- Les agents en lecture seule n'ont ni `Write`, ni `Edit`, ni `Bash`.
- Un agent d'écriture déclare son périmètre de fichiers ; deux agents ne partagent jamais un fichier.
- La vérification finale d'un lot est unique et intervient après la dernière écriture de tous les agents (observation 0102).
- Le modèle `deepseek-v4-pro` est réservé aux tâches qui exigent du raisonnement : conception, revue, sécurité. Le coût d'entrée y est environ 4,4 fois celui de `deepseek-flash`.

## Validation

```
python tests/schemas/validate.py
```
