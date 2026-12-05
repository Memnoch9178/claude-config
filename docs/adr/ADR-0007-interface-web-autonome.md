# ADR-0007 — Interface web autonome et mode application local

- **Statut :** accepté
- **Date :** 2026-12-05
- **Contexte :** le référentiel est utilisable en CLI, mais la gestion des
  couches, des catalogues et du déploiement demande une interface graphique.
  L'utilisateur exige une page unique, moderne, responsive, installable en une
  commande, puis un mode application capable de piloter la CLI sans barre
  d'adresse ni menus de navigateur.

## Options examinées

1. **Serveur local + API HTTP** — confortable pour le système de fichiers, mais
   contredit l'exigence « indépendante de tout serveur » et ajoute une surface
   d'attaque, un port et un cycle de vie de processus.
2. **Application desktop (Electron/Tauri)** — accès fichiers complet, mais
   dépendance lourde, packaging multiplateforme et distribution séparée.
3. **SPA statique mono-fichier avec File System Access** — aucun backend, un
   fichier HTML autonome, gestion directe dans les navigateurs compatibles,
   repli export ZIP pour les autres.
4. **SPA + sidecar local optionnel** — conserve l'autonomie statique, ajoute un
   pont loopback allowlisté pour appeler la CLI et une fenêtre Chromium/Edge
   `--app`.
5. **Générateur de fichiers uniquement** — sûr et universel, mais ne permet pas
   la comparaison, la sauvegarde, la désinstallation ni le pilotage CLI.

## Décision

Retenir l'option 3 comme socle, complétée par l'option 4 pour le mode
application :

- construire `ui/dist/claude-config-ui.html`, un seul fichier contenant HTML,
  CSS, JavaScript, catalogues et schémas ;
- embarquer le moteur de fusion/rendu validé par les tests du dépôt ;
- utiliser l'API **File System Access** quand elle existe, avec confinement des
  chemins, sauvegarde et manifeste ;
- proposer un **export ZIP** avec `deploy.sh`, manifeste et documentation pour
  Firefox et les navigateurs sans API ;
- fournir `ui/bridge.mjs` : sidecar loopback, jeton injecté, origine contrôlée,
  actions CLI allowlistées, aucun shell arbitraire, cibles confinées et `--apply`
  confirmé ;
- fournir `ui/launch.mjs` : fenêtre Chromium/Chrome/Edge `--app`, sans menus ni
  barre d'adresse, avec repli navigateur par défaut ;
- installer l'artefact et le support par un script Bash ou PowerShell qui
  vérifie version, taille et SHA-256, met à jour, nettoie ou désinstalle, sans
  élévation ;
- conserver la CLI comme référence pour les schémas, les tests, les secrets et
  les opérations système.

## Conséquences

- Le fichier distribué est versionné et vérifié par `node ui/build.mjs --check`.
- Le mode statique conserve `connect-src 'none'` ; le pont local utilise
  `connect-src 'self'` sur `127.0.0.1` uniquement.
- Le pont n'exécute pas de shell arbitraire ; il expose des actions nommées.
- La gestion directe dépend du navigateur ; le mode export reste le dénominateur
  commun.
- Les secrets sont explicitement hors périmètre : aucun champ ne les demande et
  les valeurs ressemblant à des secrets sont refusées.
- L'installation en une commande est non privilégiée et limitée au profil
  utilisateur.
- Une fenêtre graphique `--app` réelle n'est pas validée dans une session sans
  affichage ; le lanceur et le pont sont testés séparément.

## Références

- `ui/README.md`
- `ui/build.mjs`
- `ui/bridge.mjs`
- `ui/launch.mjs`
- `ui/src/engine.mjs`
- `install/install-ui.sh`
- `install/install-ui.ps1`
- `tests/ui/`
