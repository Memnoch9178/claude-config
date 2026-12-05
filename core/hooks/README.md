# Hooks du référentiel

> **Navigation :** [README principal](../../README.md) · [Documentation](../../docs/README.md) · [Console web](../../ui/README.md)

```mermaid
flowchart LR
  T["Appel d'outil"] --> B{"Bash / PowerShell"}
  B --> N["no-script-edit"] --> P["publish-gate"]
  T --> E{"Edit / Write"}
  E --> C["checkpoint-gate"] --> S["secret-scan"]
  N --> D["Exécution ou refus"]
  P --> D
  C --> D
  S --> D
```

| Hook | Événement | Matcher | Comportement |
|---|---|---|---|
| `checkpoint-gate.mjs` | `SessionStart`, `PreToolUse` | `Edit\|Write\|MultiEdit\|NotebookEdit` | Refuse la première édition source d'une session sans ligne de décision dans `$CLAUDE_CONFIG_DIR/checkpoints.log` |
| `no-script-edit.mjs` | `PreToolUse` | `Bash\|PowerShell` | Refuse l'édition de sources par script (`sed -i`, redirection, interpréteur) ; racines dérivées de `CLAUDE_PROJECTS_ROOT` et du dépôt `.git` effectif ; fail-closed sans racine connue |
| `publish-gate.mjs` | `PreToolUse` | `Bash\|PowerShell` | **Demande validation** avant publication/déploiement (push, publish, kubectl, terraform, scp, services) |
| `secret-scan.mjs` | `PreToolUse` | `Write\|Edit` | **Refuse** l'écriture d'une valeur qui ressemble à un secret |
| `secret-patterns.mjs` | — | — | Motifs partagés par le hook et `tools/secret-scan.mjs` |

## Enregistrement

Les hooks sont enregistrés dans `core/settings/base.json` avec les jetons `{{NODE_EXE}}` et `{{CLAUDE_DIR}}`, résolus au rendu par plateforme. La couche machine (`machines/pc-guillaume.json`) ajoute uniquement `cc-safety-net`. Ils sont déployés dans `$CLAUDE_CONFIG_DIR/hooks` par `deploy.mjs --with-hooks`, avec sauvegarde et empreintes au manifeste.

État au 2026-12-05 : correctif prêt et testé ; l'enregistrement effectif dans `~/.claude/settings.json` dépend du déploiement (les hooks de l'ancien déployé Linux n'étaient pas enregistrés).

## Contrat d'entrée

Les hooks lisent le JSON de l'événement sur l'entrée standard. Champs utilisés : `hook_event_name`, `tool_name`, `tool_input.command`, `tool_input.content`, `tool_input.new_string`, `tool_input.edits`.

## Contrat de sortie

```json
{
  "hookSpecificOutput": {
    "hookEventName": "PreToolUse",
    "permissionDecision": "deny | ask",
    "permissionDecisionReason": "…"
  }
}
```

Absence de sortie = aucune opinion ; les permissions normales s'appliquent.

## Tests

```
node --test tests/hooks/publish-gate.test.mjs tests/hooks/secret-scan.test.mjs \
  tests/hooks/checkpoint-gate.test.mjs tests/hooks/no-script-edit.test.mjs
```
