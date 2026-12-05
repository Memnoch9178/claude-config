# ADR-0007 — Interface web autonome sans backend

- **Statut :** accepté
- **Date :** 2026-12-05
- **Contexte :** le référentiel est utilisable en CLI, mais la gestion des
  couches, des catalogues et du déploiement demande une interface graphique.
  L'utilisateur exige une page unique, moderne, responsive, indépendante de tout
  serveur, avec une installation en une commande.

## Options examinées

1. **Serveur local + API HTTP** — confortable pour le système de fichiers, mais
   contredit l'exigence « indépendante de tout serveur » et ajoute une surface
   d'attaque, un port et un cycle de vie de processus.
2. **Application desktop (Electron/Tauri)** — accès fichiers complet, mais
   dépendance lourde, packaging multiplateforme et distribution séparée.
3. **SPA statique mono-fichier avec File System Access** — aucun backend, un
   fichier HTML autonome, gestion directe dans les navigateurs compatibles,
   repli export ZIP pour les autres.
4. **Générateur de fichiers uniquement** — sûr et universel, mais ne permet pas
   la comparaison, la sauvegarde et la désinstallation dans la cible.

## Décision

Retenir l'option 3 :

- construire `ui/dist/claude-config-ui.html`, un seul fichier contenant HTML,
  CSS, JavaScript, catalogues et schémas ;
- embarquer le moteur de fusion/rendu validé par les tests du dépôt ;
- utiliser l'API **File System Access** quand elle existe, avec confinement des
  chemins, sauvegarde et manifeste ;
- proposer un **export ZIP** avec `deploy.sh`, manifeste et documentation pour
  Firefox et les navigateurs sans API ;
- installer l'artefact par un script Bash ou PowerShell qui vérifie version,
  taille et SHA-256, met à jour, nettoie ou désinstalle, sans élévation ;
- conserver la CLI comme référence pour les schémas, les tests, les secrets et
  les opérations qui exigent un shell.

## Conséquences

- Le fichier distribué est versionné et vérifié par `node ui/build.mjs --check`.
- La page ne peut pas exécuter de commande shell ; les opérations système
  restent explicites et hors de l'UI.
- La gestion directe dépend du navigateur ; le mode export est le dénominateur
  commun.
- La CSP bloque le réseau ; toute nouvelle source de données doit être embarquée
  au build.
- Les secrets sont explicitement hors périmètre : aucun champ ne les demande et
  les valeurs ressemblant à des secrets sont refusées.
- L'installation en une commande est non privilégiée et limitée au profil
  utilisateur.

## Références

- `ui/README.md`
- `ui/build.mjs`
- `ui/src/engine.mjs`
- `install/install-ui.sh`
- `install/install-ui.ps1`
- `tests/ui/`
