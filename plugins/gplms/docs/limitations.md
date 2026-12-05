# Limites et travaux non implémentés

## Implémenté et testé

- Détection de racine, classification, technologies.
- Audit lecture seule, constats Docker de base, noms `.env`.
- Initialisation du manifeste et de `docs/` (README, INDEX, STATUS, `_meta`).
- Index documentaire avec marqueurs et audit des liens relatifs.
- Configuration utilisateur/projet (list/get/set/unset/export/import/explain).
- Diagnostic, hook SessionStart, helper de cycle de vie.
- Installation, activation, désactivation, désinstallation dans un
  `CLAUDE_CONFIG_DIR` isolé.

## Non implémenté

- Graphe de connaissances persistant et requêtes de dépendances.
- Analyse d'impact automatique multi-fichiers.
- Migration automatique de configurations étrangères.
- Moteur de planification, backlog et suivi de tâches.
- Génération de captures et de diagrammes.
- Orchestration multi-agents et agents dynamiques.
- Registre de propriété global des ressources.
- Modes avancés de désinstallation (purge, détachement de masse).
- Maintenance hors session (service planifié).
- Validation Docker complète (formes longues, fichiers de surcharge, Compose
  réel).
- Validation des ancres, images, métadonnées documentaires et fraîcheur des
  captures.
- Windows natif, PowerShell 5.1 et WSL non exécutés.
- CI distante non exécutée.

Ces éléments restent des travaux à planifier dans `./docs` ; ils ne doivent pas
être présentés comme disponibles.
