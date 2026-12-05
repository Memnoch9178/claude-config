# Cycle de vie

`tools/lifecycle.mjs` est l'interface unique. Il délègue aux outils existants :
aucune logique de rendu, de déploiement, de validation ou de sauvegarde n'est
dupliquée.

## Commandes

| Commande | Effet | Outil délégué |
|---|---|---|
| `doctor` | diagnostic lecture seule | `tools/doctor.mjs` |
| `inventory` | inventaire JSON du référentiel | interne |
| `status` | état du dépôt, de la cible, dérive | interne |
| `validate` | schémas, tests, secrets | `tools/verify.mjs` |
| `render` | rendu des settings | `tools/render.mjs` |
| `deploy` | simulation par défaut, `--apply` pour écrire | `tools/deploy.mjs` |
| `undeploy` | retire les fichiers listés dans le manifeste | `tools/undeploy.mjs` |
| `backup` / `restore` | sauvegarde et restauration mémoire | `tools/mem-backup.mjs` |
| `secret-scan` | scan de secrets | `tools/secret-scan.mjs` |

```bash
node tools/lifecycle.mjs doctor --json
node tools/lifecycle.mjs inventory
node tools/lifecycle.mjs status --json
node tools/lifecycle.mjs validate
node tools/lifecycle.mjs deploy --os linux --profile developer --target ~/.claude
node tools/lifecycle.mjs undeploy --target ~/.claude --check
```

## Codes de sortie

- `doctor` : 0 conforme, 1 avertissement, 2 erreur.
- `validate` et les autres outils délégués : leurs propres codes (0/1/2).
- Commande ou option inconnue : 2.

## Délégation

Les options sont transmises telles quelles à l'outil délégué. Exemple :
`node tools/lifecycle.mjs validate --list` affiche les trois étapes de
`verify.mjs` sans les exécuter.

## Limites

- `deploy` est une simulation sans `--apply` ; aucun déploiement n'est implicite.
- Aucun push, aucune publication, aucune élévation de privilèges.
- L'installation de Claude Code lui-même reste manuelle et documentée.
- `doctor` ne lit ni les coffres de credentials ni l'API DeepSeek.
