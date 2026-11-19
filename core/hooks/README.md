# Hooks du référentiel

| Hook | Événement | Matcher | Comportement |
|---|---|---|---|
| `checkpoint-gate.mjs` | `SessionStart`, `PreToolUse` | `Edit\|Write\|MultiEdit\|NotebookEdit` | Refuse la première édition source d'une session sans ligne de décision dans `~/.claude/checkpoints.log` |
| `no-script-edit.mjs` | `PreToolUse` | `Bash\|PowerShell` | Refuse l'édition de sources par script (`sed -i`, redirection, interpréteur) |
| `publish-gate.mjs` | `PreToolUse` | `Bash\|PowerShell` | **Demande validation** avant publication/déploiement (push, publish, kubectl, terraform, scp, services) |
| `secret-scan.mjs` | `PreToolUse` | `Write\|Edit` | **Refuse** l'écriture d'une valeur qui ressemble à un secret |
| `secret-patterns.mjs` | — | — | Motifs partagés par le hook et `tools/secret-scan.mjs` |

## Enregistrement

Les hooks ne sont **pas** encore inscrits dans `core/settings/base.json` : leur commande doit pointer vers un chemin absolu propre à la machine, et le déploiement des hooks est une étape gatée (P7-03). Tant qu'ils ne sont pas enregistrés, ils n'ont aucun effet.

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
node --test tests/hooks/publish-gate.test.mjs tests/hooks/secret-scan.test.mjs
```
