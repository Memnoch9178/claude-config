---
paths:
  - "**/Dockerfile"
  - "**/Dockerfile.*"
  - "**/docker-compose*.yml"
  - "**/docker-compose*.yaml"
  - "**/compose*.yml"
  - "**/compose*.yaml"
  - "**/.dockerignore"
  - "**/docker/**"
---
# Docker — règles conditionnelles

- Build multi-étapes ; image finale minimale ; version de base épinglée (tag précis ou digest), pas de `latest`.
- Exécuter en non-root ; `read-only` quand c'est possible ; pas de capabilities inutiles ; `no-new-privileges`.
- Aucun secret dans une couche d'image : utiliser les secrets de build ou l'injection à l'exécution.
- Ne jamais afficher `docker compose config` en clair : la sortie interpole les secrets du `.env`. Valider la syntaxe avec `docker compose config -q`.
- Un pré-check (valeur de config, contrat) doit pouvoir bloquer l'action qui le suit : jamais de recreate déployant la valeur qu'il vient de signaler ; le gate lit sa sortie et refuse.
- `.dockerignore` complet (`.git`, `node_modules`, secrets, artefacts) pour réduire le contexte et éviter les fuites.
- Healthcheck réel ; limites CPU/mémoire ; politique de redémarrage ; journalisation bornée.
- Compose : `depends_on` avec condition de santé, profils pour les services optionnels, volumes nommés, réseaux dédiés.
- Ne pas exposer un port sur `0.0.0.0` sans nécessité ; documenter les ports et les dépendances.
- Mises à jour : reconstruire et tester ; scanner les vulnérabilités de l'image.
- Pré-vol : `docker build`, `docker compose config`, scan, test non-root, healthcheck, aucun secret dans l'historique.
