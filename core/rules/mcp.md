---
paths:
  - "**/.mcp.json"
  - "**/mcp.json"
  - "**/*mcp*.json"
  - "**/*mcp*.ts"
  - "**/*mcp*.js"
  - "**/*mcp*.py"
  - "**/mcp/**"
  - "**/mcp-server/**"
  - "**/mcp_client/**"
---
# MCP — règles conditionnelles

- Moindre privilège : un serveur par domaine, outils limités au besoin, pas de serveur « tout-en-un » sans justification.
- Secrets par variable d'environnement ou gestionnaire de secrets ; jamais dans un `.mcp.json` versionné.
- Timeouts et limites de taille sur les appels ; gérer l'indisponibilité du serveur sans bloquer la tâche.
- Valider les entrées et les sorties des outils ; ne pas exécuter une sortie de modèle ou de serveur sans contrôle.
- Désactiver par défaut les outils destructifs ; demander confirmation pour les opérations irréversibles.
- Portée : utilisateur pour les serveurs transversaux, projet pour les serveurs spécifiques ; éviter les doublons de nom.
- Documenter les outils exposés, l'authentification requise et la procédure de test.
- Un serveur MCP en échec d'authentification ne doit pas être présenté comme disponible.
- Conformance des transports MCP : un serveur Streamable HTTP à gros catalogue doit répondre en JSON (`json_response=True`) pour ne pas dépasser le plafond SSE du client par défaut ; tester avec le client SDK par défaut.
- Pré-vol : `claude mcp list`, état d'authentification, inventaire des outils, aucun secret dans la configuration.
