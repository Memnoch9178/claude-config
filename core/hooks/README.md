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
| `publish-gate.mjs` | `PreToolUse` | `Bash\|PowerShell` | **Demande validation** avant publication/déploiement (git push, mutations gh, publish, kubectl, terraform, scp, services) |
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

## Politique d'échec (M-08)

Chaque hook applique une politique explicite et testée :

| Situation | `checkpoint-gate` | `no-script-edit` | `publish-gate` | `secret-scan` |
|---|---|---|---|---|
| Entrée JSON illisible | `deny` (échec fermé) | `deny` (échec fermé) | `deny` (échec fermé) | `deny` (échec fermé) |
| Champ utilisé absent | aucune opinion | aucune opinion | aucune opinion | aucune opinion |
| Cible indécidable | `deny` si fichier source sans décision | `deny` sans racine connue ; aucune opinion si `cd` indécidable (fail-open documenté) | `ask` si la règle correspond | `deny` si un motif est détecté |
| Erreur interne | `deny` (échec fermé) | `deny` (échec fermé) | `deny` (échec fermé) | `deny` (échec fermé) |
| Journal indisponible | ignore l'écriture du journal | ignore l'écriture du journal | sans objet | sans objet |

La marque `secret-scan:allow` n'est honorée que dans `tests/**`, `core/hooks/secret-patterns.mjs` et `tools/doctor.mjs` ; ailleurs, la ligne reste scannée.

## Tests

```
node --test tests/hooks/publish-gate.test.mjs tests/hooks/secret-scan.test.mjs \
  tests/hooks/checkpoint-gate.test.mjs tests/hooks/no-script-edit.test.mjs
```
