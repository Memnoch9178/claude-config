---
paths:
  - "**/*.swift"
  - "**/*.kt"
  - "**/*.kts"
  - "**/*.dart"
  - "**/app.json"
  - "**/app.config.js"
  - "**/app.config.ts"
  - "**/android/**"
  - "**/ios/**"
  - "**/*.xcodeproj/**"
  - "**/*.xcworkspace/**"
---
# Mobile — règles conditionnelles

- Suivre les conventions de la plateforme : HIG iOS, Material Android. Navigation, retours, gestes et transitions natifs.
- Respecter les zones sûres, les tailles de cible (44 pt iOS / 48 dp Android), les thèmes clair/sombre et la taille de police système.
- Permissions demandées au moment de l'usage, avec explication ; ne jamais bloquer l'application si elle est refusée.
- Cycle de vie : suspendre/reprendre, perte de réseau, mémoire faible. Prévoir un mode hors ligne ou un état dégradé explicite.
- Performance : virtualiser les listes, mettre en cache les images, mesurer le démarrage, éviter le travail sur le thread UI.
- Sécurité : aucun secret dans le bundle ; stockage sécurisé (Keychain/Keystore) ; certificate pinning si le threat model le justifie.
- Expo/React Native : modules Expo, EAS pour les builds, plugins de configuration ; tester sur appareil réel, pas seulement sur simulateur.
- Build iOS : nécessite macOS et Xcode. Ne pas promettre un build iOS depuis Windows ; documenter la dépendance.
- Pré-vol : parité iOS/Android, permissions, état hors ligne, build de release, métadonnées de store.
