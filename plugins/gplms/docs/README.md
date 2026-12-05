# Documentation d'ingénierie GPLMS

Ce répertoire contient la documentation interne du plugin, séparée du README
opérationnel.

| Document | Contenu |
|---|---|
| [architecture.md](architecture.md) | composants, flux, décisions et frontieres |
| [lifecycle.md](lifecycle.md) | installation, activation, mise à jour, désinstallation |
| [limitations.md](limitations.md) | fonctions non implémentées et risques résiduels |

## Sources de vérité

- Manifeste : `../.claude-plugin/plugin.json`
- Marketplace : `../../../.claude-plugin/marketplace.json`
- CLI : `../scripts/gplms.mjs`
- Schémas : `../schemas/`
- Tests : `../tests/`
- Standards Docker et documentation : skills `gplms-docker` et `gplms-docs`

## Etat de validation

- `claude plugin validate plugins/gplms --strict` : passé.
- `claude plugin validate . --strict` : passé.
- Installation, activation, désactivation, désinstallation et réinstallation
  testées dans un `CLAUDE_CONFIG_DIR` temporaire.
- 17 tests dédiés GPLMS ; porte globale du dépôt : 239 tests, 283 fichiers,
  0 secret (à la date de rédaction).
