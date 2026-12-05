# Référentiel de maturité

Ce référentiel décrit l'état réel du projet, sans confondre déclaration,
implémentation, intégration et qualification. Il est la base du backlog et de la
matrice de traçabilité.

- **Version :** 0.30.1
- **Incrément courant :** 0.30.1 — compatibilité DeepSeek, marketplace GitHub et durcissement GPLMS
- **Commit de base :** `03f0227` (évaluation initiale)
- **Date :** 2026-12-05
- **Registre machine-readable :** `docs/maturity/registry.json`
- **Backlog :** `docs/maturity/backlog.md`
- **Traçabilité :** `docs/maturity/traceability.md`

## Échelle

| Niveau | Sens |
|---|---|
| M0 | Absent : le besoin existe, aucun mécanisme |
| M1 | Déclaré : décrit ou configuré, sans implémentation complète |
| M2 | Implémenté : code présent, intégration ou validation incomplète |
| M3 | Intégré : raccordé aux consommateurs, scénarios nominaux |
| M4 | Robuste : erreurs, cas limites, contrats et non-régression maîtrisés |
| M5 | Industrialisé : procédures, observabilité, sécurité, maintenance, documentation |
| M6 | Qualifié : preuves reproductibles, tests indépendants, résilience, portabilité |

La cible est M6 pour chaque domaine applicable. Un domaine ne peut pas masquer
un composant critique immature par une moyenne favorable.

## Synthèse au 2026-12-05

| Niveau | Domaines | Nombre |
|---|---|---|
| M4 | `PATHS` | 1 |
| M3 | `ARCH`, `CONFIG`, `DEPLOY`, `BACKUP`, `HOOKS`, `AGENTS`, `SKILLS`, `TASK-OBSERVER`, `MODELS`, `CONCURRENCY`, `WORKERS`, `SUPERVISOR`, `TESTS`, `DOCS`, `PORTABILITY`, `CLI` | 16 |
| M2 | `INSTALL`, `SECURITY`, `PERMISSIONS`, `SECRETS`, `GRAPHIFY`, `MCP`, `ORCHESTRATOR`, `PERSISTENCE`, `DEPENDENCIES`, `GOVERNANCE`, `API`, `UI`, `GPLMS` | 13 |
| M1 | `ISOLATION`, `CAPABILITIES`, `PLUGINS`, `MULTI-AGENT`, `OBSERVABILITY`, `CI`, `RESILIENCE`, `DATA-CLASSIFICATION`, `WORKSPACES` | 9 |
| M0 | `ROUTING`, `DOCKER`, `PERFORMANCE` | 3 |

Aucun domaine n'atteint M5/M6. Les preuves disponibles sont :

- porte locale : **233/233 tests**, 31 contrôles de schémas, 281 fichiers
  scannés, 0 secret ;
- `doctor` sur la cible réelle : **0 erreur, 3 avertissements** (version Claude
  Code, règles d'exécution larges, dérive de déploiement) ;
- tests de concurrence : fencing, renouvellement de bail, jeton de verrou ;
- tests superviseur : jeton en en-tête, refus du jeton en URL, refus HTTP hors
  boucle locale, HTTPS avec certificat vérifié.

## Règles de mise à jour

1. Toute correction ou fonctionnalité met à jour l'entrée concernée dans
   `registry.json` et le backlog.
2. Un niveau supérieur exige les preuves du niveau précédent.
3. « Testé » n'est pas « qualifié » : une plateforme non exécutée reste
   explicitement non qualifiée.
4. Une anomalie F-xx non corrigée reste ouverte dans le backlog, même si un
   autre domaine progresse.
5. Une preuve doit être une commande, un fichier ou un rapport reproductible.
