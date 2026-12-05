# Audit initial — mission de maturité

- **Version initiale :** 0.25.1
- **Commit initial :** `03f0227`
- **Branche :** `mission/maturite-2026-12-05`
- **Environnement :** Debian 13 (Linux 6.12.101), x86_64, 8 CPU, 7,7 Gio RAM, Docker 29.9.2, Node 24.23.0, Python 3.13.5, Git 2.47.3, Claude Code 2.1.337, gh 2.106.1 ; PowerShell et WSL absents.
- **Baseline :** `node tools/verify.mjs` → 153/153 tests, 31 contrôles, 198 fichiers, 0 secret, code 0.

## Périmètre inspecté

- 198 fichiers suivis : outils, tests, schémas, hooks, agents, skills, réglages, OS/machine, documentation, installateurs, CI.
- Outils : renderer/template/platform, deploy, verify, doctor, lifecycle, secret-scan, mem-backup, queue/worker/lock, superviseur.
- Cibles : `main` 03f0227, cible `~/.claude` déployée en 0.23.1 (dérive attendue).
- Configuration live : DeepSeek, `acceptEdits`, 5 hooks, `claude-mem` désactivé.

## Anomalies de l'audit 0.25.1 — vérification

| Réf. | Constat | Statut au 2026-12-05 |
|---|---|---|
| F-01 | fusion générique des listes de chaînes | ouvert — `tools/render.mjs` unionne encore `allow`/`deny` sans politique par propriété |
| F-02 | provenance insuffisante des valeurs | ouvert — pas de `--explain` par propriété |
| F-03 | substitution de variables peu contextualisée | partiel — `platform.mjs`/`template.mjs` résolvent les jetons ; les contextes JSON/argv ne sont pas tous distingués |
| F-04 | pas de stratégies de fusion spécialisées | ouvert |
| F-05 | déploiement multi-fichiers non transactionnel | ouvert — écritures atomiques par fichier, pas de rollback global |
| F-06 | restauration limitée | ouvert — `--restore` cible surtout `settings.json` |
| F-07 | collision d'identifiants de sauvegarde | **corrigé** — suffixe UUID et test de non-collision |
| F-08 | désinstallation incomplète | ouvert — aucune commande `uninstall` |
| F-09 | provenance de livraison insuffisante | partiel — commit/architecture/Node/provenance ajoutés ; validation et écarts autorisés absents |
| F-10 | regex insuffisantes comme frontière | ouvert — documenté, non corrigé |
| F-11 | exemptions `secret-scan` peu contrôlées | ouvert |
| F-12 | fail-open/fail-closed non harmonisés | ouvert |
| F-13 | contrats d'agents incomplets | ouvert |
| F-14 | routage déclaratif | ouvert |
| F-15 | registre unifié des capacités absent | ouvert |
| F-16 | évaluation continue absente | ouvert |
| F-17 | bail non renouvelé pendant une tâche longue | **corrigé** — `Queue.renew` + heartbeat worker + tests |
| F-18 | libération de verrou sans preuve de propriété | **corrigé** — jeton de propriétaire, release conditionnelle + tests |
| F-19 | fencing non étendu aux ressources externes | ouvert |
| F-20 | cycles et propagation d'échec | ouvert |
| F-21 | prompts dans les arguments de processus | **corrigé pour la commande par défaut** — stdin sur toutes les plateformes ; commandes personnalisées encore en argv (opérateur) |
| F-22 | jeton en URL | **corrigé** — en-tête `Authorization` seul + test |
| F-23 | HTTP non chiffré hors boucle locale | **corrigé** — TLS obligatoire + test HTTPS avec CA |
| F-24 | observabilité insuffisante | ouvert |
| F-25 | vérification de sauvegarde superficielle | ouvert — empreintes vérifiées, restaurabilité non prouvée |

## Anomalies supplémentaires identifiées

| ID | Constat | Gravité | Statut |
|---|---|---|---|
| N-01 | Le timeout worker tue le processus parent, pas l'arbre de processus | moyenne | ouvert |
| N-02 | La file JSON est mono-écrivain ; pas d'atomicité inter-processus | moyenne | ouvert |
| N-03 | Superviseur sans RBAC/OIDC ; jeton statique | moyenne | ouvert |
| N-04 | Déploiement multi-fichiers sans journal transactionnel | élevée | ouvert |
| N-05 | Aucun Dockerfile, benchmark, évaluation ou routage de modèles | moyenne | ouvert |
| N-06 | Aucun référentiel de maturité avant cette mission | faible | **corrigé** — `docs/maturity/` |

## Ce qui n'a pas été audité ou prouvé

- Windows natif, WSL et PowerShell (indisponibles) ; seuls des tests unitaires simulent les chemins.
- CI GitHub Actions (inactive au niveau du compte).
- API DeepSeek réelle (appel facturable non exécuté).
- Revue sémantique complète des 16 règles et 16 agents.
- Internes des plugins tiers, dont `claude-mem`.
- Tests de charge, de panne étendue et de restauration réelle.

## Décisions de l'incrément

- Traiter d'abord les anomalies de concurrence et d'authentification, réversibles et testables localement.
- Ne pas modifier les règles de permissions ni le déploiement transactionnel sans décision de politique : ils restent ouverts et documentés.
- Consigner les niveaux de maturité réels dans `docs/maturity/registry.json`, sans revendiquer M5/M6.
