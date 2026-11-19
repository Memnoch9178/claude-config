---
paths:
  - "**/*.sh"
  - "**/*.bash"
  - "**/systemd/**"
  - "**/*.service"
  - "**/*.timer"
  - "**/etc/**"
  - "**/usr/**"
---
# Linux — règles conditionnelles

- Shebang explicite ; `set -euo pipefail` pour les scripts bash ; citer les variables ; éviter `eval`.
- POSIX `sh` et bash ne sont pas interchangeables : vérifier l'interpréteur cible.
- systemd : unités idempotentes, `Restart=` borné, utilisateur dédié, journalisation via journald, pas de secret en clair dans l'unité.
- Permissions minimales : utilisateur et groupe dédiés, `umask`, fichiers temporaires via `mktemp`, pas d'écriture dans `/tmp` partagé sans protection.
- Paquets : détecter la distribution et le gestionnaire ; ne pas supposer `apt`.
- Réseau et ports : documenter, éviter le bind sur `0.0.0.0` sans nécessité, pare-feu explicite.
- Journaux : rotation, niveau, pas de donnée personnelle.
- Conteneurs : ne pas supposer que le processus tourne en root ; gérer les signaux (PID 1).
- Pré-vol : shellcheck si disponible, test sur la distribution cible, exécution non-root, permissions et signaux.
