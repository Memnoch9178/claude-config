# Rapport final — mission de maturité 2026-12-05

## A. Identification

- **Version initiale :** 0.25.1
- **Commit initial :** `03f0227`
- **Version finale :** 0.26.0
- **Branche :** `mission/maturite-2026-12-05`
- **Worktree :** isolé, sur la base `03f0227`
- **Plateforme :** Debian 13 (Linux 6.12.101), x86_64, 8 CPU, 7,7 Gio RAM
- **Environnement :** Node 24.23.0, Python 3.13.5, Git 2.47.3, Claude Code 2.1.337, Docker 29.9.2 ; PowerShell et WSL absents
- **Publication :** aucun push ; branche locale uniquement

## B. Travaux réalisés

Domaines traités :

- concurrence : verrou avec preuve de propriété, renouvellement de bail, heartbeat ;
- workers : prompt par stdin, hors ligne de commande ;
- superviseur : jeton hors URL, TLS obligatoire hors boucle locale ;
- déploiement : identifiants de sauvegarde uniques, manifeste de provenance ;
- gouvernance : référentiel de maturité 40 domaines, backlog priorisé, traçabilité,
  rapports d'audit et de validation, état de progression.

Fichiers principaux modifiés :

- `tools/orchestrator/lock.mjs`, `queue.mjs`, `worker.mjs`
- `tools/supervisor/server.mjs`
- `tools/deploy.mjs`
- tests associés sous `tests/orchestrator/`, `tests/supervisor/`, `tests/deploy/`
- `VERSION`, `manifest.json`, `CHANGELOG.md`, `README.md`, `docs/README.md`,
  `docs/tracking/registry.md`
- `docs/maturity/`, `docs/reports/audit-2026-12-05-maturity.md`,
  `docs/reports/validation-2026-12-05-maturity.md`

Aucun composant supprimé, aucune donnée utilisateur modifiée.

## C. Anomalies

| Réf. | Anomalie | État | Preuve |
|---|---|---|---|
| F-07 | collision d'identifiants de sauvegarde | corrigé | suffixe UUID, test de non-collision |
| F-17 | bail non renouvelé | corrigé | `Queue.renew`, heartbeat, 3 tests |
| F-18 | libération de verrou sans propriété | corrigé | jeton de propriétaire, 2 tests |
| F-21 | prompt dans les arguments de processus | corrigé pour la commande par défaut | stdin sur Linux/Windows, tests `planCommand` |
| F-22 | jeton en URL | corrigé | `?token=` refusé, test |
| F-23 | HTTP non chiffré hors boucle locale | corrigé | TLS obligatoire, test HTTPS avec CA |
| F-09 | provenance de livraison | partiel | `sourceCommit`, `arch`, `nodeVersion`, `provenance` ; validation absente |
| F-01, F-02, F-04 | fusion/provenance de configuration | ouvert | backlog M-15/M-16 |
| F-05, F-06 | déploiement transactionnel, restauration complète | ouvert | backlog M-10/M-11 |
| F-08 | désinstallation | ouvert | backlog M-13 |
| F-10, F-11, F-12 | frontière regex, exemptions, hooks | ouvert | backlog M-06/M-07/M-08 |
| F-13 à F-16 | agents, routage, capacités, évaluation | ouvert | backlog M-17/M-18/M-19 |
| F-19, F-20 | fencing externe, cycles | ouvert | backlog M-09/M-20 |
| F-24, F-25 | observabilité, restaurabilité | ouvert | backlog M-21/M-22 |

## D. Tests

| Commande | Résultat |
|---|---|
| `node tools/verify.mjs` (baseline 0.25.1) | 153/153, 31 contrôles, 198 fichiers, 0 secret |
| `node --test tests/orchestrator/{lock,queue,worker}.test.mjs` | 26/26 |
| `node --test tests/supervisor/server.test.mjs` | 9/9, HTTPS vérifié |
| `node --test tests/deploy/deploy.test.mjs` | 13/13, provenance et non-collision |
| `node tools/verify.mjs` (final) | **162/162**, 31 contrôles, 206 fichiers, 0 secret |
| `node tools/doctor.mjs --json` | 0 erreur, 3 avertissements |

Non exécuté : Windows natif, PowerShell, WSL, CI GitHub Actions, Docker,
benchmarks, `deploy --apply`, appels DeepSeek facturables.

## E. Sécurité

Traités : injection de commande du worker (0.25.1), jeton de verrou, bail,
prompt hors argv, jeton superviseur hors URL, TLS, provenance de déploiement.

Risques résiduels : règles d'exécution génériques, exemptions `secret-scan`,
frontière regex, absence d'isolation, `claude-mem` désactivé mais non corrigé,
superviseur sans RBAC/OIDC.

## F. Maturité

40 domaines documentés dans `docs/maturity/registry.json` :

- 1 domaine M4 (`PATHS`) ;
- 16 domaines M3 ;
- 11 domaines M2 ;
- 9 domaines M1 ;
- 3 domaines M0 (`ROUTING`, `DOCKER`, `PERFORMANCE`).

Aucun domaine M5/M6. Le détail des critères manquants est dans le registre.

## G. Exploitation

```bash
node tools/verify.mjs
node tools/lifecycle.mjs doctor --json
node tools/lifecycle.mjs validate
bash install/install.sh --profile developer
node tools/lifecycle.mjs deploy --os linux --profile developer --target ~/.claude
```

Le déploiement reste une simulation sans `--apply`. La cible réelle est encore
en 0.23.1 ; la dérive est signalée par `doctor`.

## H. État Git

- Worktree propre après commit.
- Commits locaux sur `mission/maturite-2026-12-05` ; **aucun push**.
- Aucune modification de l'arbre partagé ni de `~/.claude` par cette mission.

## I. Verdict

**Opérationnel dans un périmètre limité.** La configuration locale, la
validation, le déploiement simulé, l'orchestration locale et le superviseur
lecture seule fonctionnent et sont testés. Le projet n'est **pas industrialisé
ni qualifié** : plusieurs domaines restent M0–M2, la CI n'est pas exécutée, les
plateformes Windows/WSL ne sont pas testées, le déploiement réel et la
restauration ne sont pas exécutés, et les risques de sécurité résiduels
(règles larges, isolation, exemptions) ne sont pas levés.

Prochaine étape recommandée : traiter les P0 restants du backlog
(`docs/maturity/backlog.md`) avant toute prétention à M5/M6.
