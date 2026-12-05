# Catalogue des agents

> **Navigation :** [README principal](../../README.md) · [Documentation](../../docs/README.md) · [Console web](../../ui/README.md) · [ADR-0007](../../docs/adr/ADR-0007-interface-web-autonome.md)

Tout agent doit valider le contrat CT-02 (`core/agents/schema/agent.schema.json`). `permissionMode: bypassPermissions` est refusé par le schéma.

```mermaid
flowchart LR
  M["Mission"] --> P["planner"]
  P --> A["architect"]
  A --> I["implementer"]
  I --> T["test-engineer"]
  I --> R["reviewer"]
  R --> S["security-auditor"]
  R --> AI["ai-evaluator"]
  R --> PR["platform-reviewer"]
  R --> SEO["seo-auditor"]
  I --> D["doc-writer"]
  P --> DE["data-engineer"]
  P --> DO["devops"]
  IR["incident-responder"] --> SY["sysadmin"]
  AS["agent-smith"] --> I
  RE["researcher"] --> P
```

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
| `agent-smith` | Écriture | inherit | Création et validation d'agents conformes à CT-02 |
| `data-engineer` | Écriture | inherit | Schémas, migrations, sauvegardes, plan de retour arrière |
| `devops` | Écriture | inherit | Conteneurs, CI/CD, livraisons gatées |
| `doc-writer` | Écriture | inherit | Documentation, ADR, changelog |
| `incident-responder` | Lecture + `Bash` | `deepseek-v4-pro` | Chronologie, hypothèses testées, stabilisation |
| `researcher` | Lecture + Web | inherit | Recherche sourcée et datée |
| `sysadmin` | Lecture + `Bash`/`PowerShell` | inherit | Administration Windows/Linux, sauvegarde d'abord |

## Règles communes

- Les agents purement analytiques n'ont ni `Write`, ni `Edit`. `Bash` et `PowerShell` ne sont accordés qu'aux agents d'exploitation (`devops`, `sysadmin`, `data-engineer`, `incident-responder`) et restent soumis aux hooks : `no-script-edit` interdit l'édition de sources par script, `publish-gate` exige une validation avant toute publication.
- Un agent d'écriture déclare son périmètre de fichiers ; deux agents ne partagent jamais un fichier.
- La vérification finale d'un lot est unique et intervient après la dernière écriture de tous les agents (observation 0102).
- Le modèle `deepseek-v4-pro` est réservé aux tâches qui exigent du raisonnement : conception, revue, sécurité. Le coût d'entrée y est environ 4,4 fois celui de `deepseek-flash`.

## Validation

```
python3 tests/schemas/validate.py   # python sous Windows
```
