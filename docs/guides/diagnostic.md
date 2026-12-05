# Diagnostic

## Commande

```bash
node tools/lifecycle.mjs doctor
node tools/lifecycle.mjs doctor --json --target ~/.claude
```

`doctor` est en lecture seule : il ne modifie aucun fichier, ne contacte aucun
fournisseur et n'imprime jamais une valeur de secret.

## Codes de sortie

| Code | Sens |
|---|---|
| 0 | conforme (aucune erreur, aucun avertissement) |
| 1 | avertissement(s) |
| 2 | erreur(s) |

## Contrôles

- plateforme, distribution et architecture ;
- Node.js et conflit NodeSource / npm Debian ;
- dépendances Python (`yaml`, `jsonschema`) et interpréteur résolu ;
- Git et GitHub CLI ;
- version de Claude Code comparée au manifeste (`min`, `verifiedWith`) ;
- fournisseur DeepSeek (`ANTHROPIC_BASE_URL`, modèle, catalogue) et présence
  d'un `ANTHROPIC_API_KEY` contradictoire ;
- mode de permissions (`acceptEdits` attendu, `bypassPermissions` refusé) ;
- règles d'exécution génériques (`Bash(node *)`, `Bash(python *)`, etc.) ;
- chemins utilisateur en dur dans les sources ;
- hooks enregistrés dont le fichier est absent ou le chemin étranger ;
- serveurs MCP non vérifiés ou non épinglés ;
- Task-observer (version, racine, observations ouvertes) ;
- dérive entre le manifeste de déploiement et le dépôt.

## Interprétation

Un avertissement n'arrête pas l'installation ; une erreur l'arrête. Les constats
`info` documentent un état sans le juger. Le rapport JSON contient les mêmes
constats sous `checks`, avec `id`, `severity`, `message` et éventuellement
`evidence`.

## Limites

- Ne lit pas les coffres de credentials ; la présence d'un jeton n'est vérifiée
  que dans `settings.json` et l'environnement du processus.
- Ne fait aucun appel d'inférence ; le test `node tools/smoke.mjs --live` est
  facturable et reste explicite.
- La version de Claude Code observée peut différer du manifeste : c'est un
  avertissement de mise à jour, pas une preuve de compatibilité.
