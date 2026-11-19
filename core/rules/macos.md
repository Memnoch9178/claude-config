---
paths:
  - "**/*.swift"
  - "**/*.plist"
  - "**/*.xcodeproj/**"
  - "**/*.xcworkspace/**"
  - "**/macos/**"
  - "**/MacOS/**"
  - "**/*.entitlements"
  - "**/*.xcconfig"
---
# macOS — règles conditionnelles

- Suivre les conventions Apple : HIG, menus, raccourcis, état de fenêtre, zones sûres, mode sombre.
- Swift : concurrence structurée, `async/await`, gestion explicite des erreurs, pas de force-unwrap non justifié.
- Signature et notarisation obligatoires pour la distribution ; hardened runtime ; entitlements minimaux.
- Sandbox et permissions TCC : demander au moment de l'usage, expliquer, gérer le refus.
- Chemins Homebrew : `/opt/homebrew` (Apple Silicon) et `/usr/local` (Intel) ; ne pas coder en dur sans détection.
- `launchd` pour les services utilisateur ; pas de démon root sans nécessité.
- Ne pas supposer que macOS est disponible : un build iOS/macOS nécessite un hôte macOS.
- Pré-vol : `codesign --verify`, notarisation, entitlements, test sur la version macOS cible.
