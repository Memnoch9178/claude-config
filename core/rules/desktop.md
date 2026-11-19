---
paths:
  - "**/*.cs"
  - "**/*.xaml"
  - "**/*.cpp"
  - "**/*.h"
  - "**/*.hpp"
  - "**/*.qml"
  - "**/*.pro"
  - "**/CMakeLists.txt"
  - "**/*.csproj"
  - "**/*.sln"
  - "**/*.vcxproj"
---
# Desktop — règles conditionnelles

- Suivre les conventions natives de l'OS : menus, raccourcis clavier, état de fenêtre, dialogues, thème système.
- Séparer l'interface du domaine : MVVM pour .NET (WPF/WinUI/MAUI), signaux/slots pour Qt, pas de logique métier dans la vue.
- Frontières IPC et processus explicites : valider les messages, limiter les privilèges, ne pas exposer d'API arbitraire au renderer.
- Accès aux fichiers via les dialogues système ou un répertoire choisi ; ne pas écrire hors du périmètre autorisé.
- Packaging : identité, signature de code, version, icône, métadonnées. Mise à jour automatique uniquement avec signature vérifiée.
- Rapports de crash : consentement explicite, pas de donnée personnelle.
- Qt : suivre les patterns QObject/propriétés/modèles ; ne pas bloquer le thread UI.
- .NET : cibler la version réellement installée ; ne pas supposer que le SDK est présent.
- Pré-vol : packaging, signature, chemin de mise à jour, test sur l'OS cible, absence de secret embarqué.
