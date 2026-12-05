# Backlog de maturité

Priorisation : sécurité critique → intégrité des données → concurrence →
récupération → fondations → contrats → fonctionnalités → intégrations →
portabilité → observabilité → performance → ergonomie → documentation →
qualification.

Les identifiants F-xx reprennent l'audit 0.25.1. Les statuts sont `fait`,
`partiel`, `ouvert`, `bloqué`.

| ID | Priorité | Tâche | Référence | Critère d'acceptation | Statut |
|---|---|---|---|---|---|
| M-01 | P0 | Renforcer le verrou : jeton de propriétaire, libération conditionnelle | F-18 | Un ancien propriétaire ne supprime jamais le verrou d'un nouveau ; tests | fait |
| M-02 | P0 | Renouveler le bail des workers et détecter l'expiration | F-17 | `renew` vérifie propriétaire, fencing et expiration ; heartbeat worker ; tests | fait |
| M-03 | P0 | Sortir le prompt des arguments de processus | F-21 | Commande par défaut : prompt sur stdin sur toutes les plateformes ; tests | fait (commande par défaut) |
| M-04 | P0 | Supprimer le jeton en URL du superviseur | F-22 | `?token=` refusé ; en-tête `Authorization` seul ; test | fait |
| M-05 | P0 | Refuser HTTP non chiffré hors boucle locale | F-23 | Sans `--tls-cert/--tls-key`, non-loopback refusé ; HTTPS testé avec CA | fait |
| M-06 | P0 | Réduire les règles d'exécution génériques | F-10, AUD-003 | `Bash(node *)`, `python *`, etc. retirés ou déplacés en `ask` ; doctor vert | fait |
| M-07 | P0 | Réviser les exemptions du scanner de secrets | F-11 | `secret-scan:allow` limité aux fixtures/motifs ; test d'abus | fait |
| M-08 | P0 | Harmoniser les politiques d'échec des hooks | F-12 | Politique documentée et testée par hook ; fail-closed si incertain | fait |
| M-09 | P1 | Fencing des ressources externes | F-19 | Écriture externe refusée avec un jeton périmé ; test | ouvert |
| M-10 | P1 | Déploiement multi-fichiers transactionnel | F-05 | Journal, staging, activation, rollback ; tests d'interruption | fait |
| M-11 | P1 | Restauration de tous les artefacts déployés | F-06 | `--restore` couvre settings, CLAUDE.md, hooks, règles, skills ; test | fait |
| M-12 | P1 | Identifiants de sauvegarde uniques | F-07 | Horodatage + UUID ; test de collisions | fait |
| M-13 | P1 | Désinstallation et restitution de l'état initial | F-08 | `install-ui --uninstall`, `tools/undeploy.mjs --apply` et `--restore` testés | fait |
| M-14 | P1 | Manifeste de déploiement complet | F-09 | Commit source, architecture, machine, date, validation, empreintes | partiel |
| M-15 | P1 | Stratégies de fusion par propriété | F-01, F-04 | `allow`/`deny`/`ask` avec politique explicite ; tests de conflit | ouvert |
| M-16 | P1 | Provenance des valeurs effectives | F-02 | `--explain` indique couche et fichier source par propriété | ouvert |
| M-17 | P1 | Contrats d'agents complets | F-13 | CT-02 étendu (budget, retry, annulation, pré/postconditions) ; validation | ouvert |
| M-18 | P1 | Registre unifié des capacités | F-15 | `core/capabilities/registry.json` + résolution/conflits + tests | ouvert |
| M-19 | P1 | Évaluation continue des agents/modèles | F-16 | Jeux de tâches, seuils, historique, non-régression | ouvert |
| M-20 | P1 | Cycle de dépendances et propagation d'échec | F-20 | DAG validé, cycles refusés, échec propagé explicitement ; tests | ouvert |
| M-21 | P1 | Observabilité structurée | F-24 | Logs JSON, métriques, health checks, corrélation mission/tâche | ouvert |
| M-22 | P1 | Restaurabilité réelle des sauvegardes | F-25 | Restauration vers cible jetable et vérification des données ; test | fait |
| M-23 | P1 | Backend de persistance transactionnel local | — | SQLite avec migration depuis JSON ; tests de concurrence/reprise | ouvert |
| M-24 | P2 | Registre plugins/marketplaces | — | Versions, provenance, états, risques, politique d'admission | ouvert |
| M-25 | P2 | Registre LSP | — | Serveurs, versions, capacités, santé | ouvert |
| M-26 | P2 | Routage intelligent des modèles | — | Sélection explicable, budget, circuit breaker ; tests | ouvert |
| M-27 | P2 | Isolation conteneurisée des workers | — | Image non-root, limites, réseau, nettoyage ; test | ouvert |
| M-28 | P2 | Benchmarks et limites de ressources | — | Mesures rendu/déploiement/worker, backpressure | ouvert |
| M-29 | P2 | Mode distribué optionnel | — | Contrôleur/nœuds authentifiés, TLS, partition ; désactivé par défaut | ouvert |
| M-30 | P2 | Revue du starter set Task-observer | — | 29 principes classés, intégrations/exclusions motivées, observation 0001 clôturée selon protocole | ouvert |
| M-31 | P2 | Revue sémantique des 16 règles et 16 agents | — | Chaque module relu, contradictions et références mortes corrigées | ouvert |
| M-32 | P2 | CI matrice réellement exécutée | — | Actions débloquées, runs Ubuntu/Windows cités | bloqué |
| M-33 | P3 | Documentation exhaustive (plugins, MCP, LSP, migration, désinstallation) | — | Guides complets, commandes exécutées ou marquées | partiel |
| M-34 | P3 | Registre d'exceptions et revue périodique | — | Justification, portée, échéance, mesure compensatoire | ouvert |
| M-35 | P2 | Moteurs GPLMS avancés | — | Graphe de connaissances, analyse d'impact, migration, orchestration, captures, maintenance hors session | ouvert |
| M-36 | P2 | Validation GPLMS sur Windows et CI | — | Installation, activation, désinstallation et tests sous Windows/WSL et CI distante | ouvert |

## Séquence recommandée

1. Terminer les P0 restants : M-06 à M-08.
2. P1 : M-09 à M-22, en commençant par le déploiement transactionnel et la
   restauration complète.
3. P2 : capacités, plugins/LSP, isolation, persistance, évaluation.
4. P3 : documentation, gouvernance, qualification M5/M6.
