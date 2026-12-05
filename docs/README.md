# Documentation

| Dossier | Contenu |
|---|---|
| `adr/` | Décisions architecturales : référentiel (0001), politique de modèles (0002), permissions proposées (0003) |
| `reference/` | Index des règles, catalogue des skills et des coûts, protocole de délégation |
| `runbooks/` | Procédures opérationnelles : isolation des exécutions |
| `reports/` | Preuves de validation datées |

## Documents

| Document | Sujet |
|---|---|
| `adr/ADR-0001-referentiel-claude-config.md` | Le dépôt versionné est la source de vérité |
| `adr/ADR-0002-politique-de-modeles.md` | Modèles DeepSeek, coûts, repli |
| `adr/ADR-0003-politique-de-permissions.md` | Permissions : `auto` + allowlist + gate (accepté) |
| `adr/ADR-0004-secrets.md` | Chemin des secrets : DPAPI existant conservé |
| `reference/rules-index.json` | Index structurel des 16 modules de règles |
| `reference/skills-catalog.md` | 23 plugins, 19 152 jetons always-on mesurés |
| `reference/agent-delegation.md` | Protocole de délégation et contrats de retour |
| `runbooks/isolation.md` | Niveaux d'isolation, de `--restricted` au conteneur |
| `reports/validation-2026-11-19.md` | Résultats de validation et limites déclarées |
| `reports/validation-2026-12-05.md` | Validation Linux du 2026-12-05 : porte locale verte |

## Règle de maintenance

La documentation se met à jour dans le même changement que le code. Une commande citée est soit exécutée et sa sortie citée, soit marquée « non vérifiée ».
