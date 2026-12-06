# Changelog

## 0.36.2 — 2026-12-06

### Corrigé — attestation des exceptions de permission

- `tools/privilege-audit.mjs` ne code plus en dur l'exception `Bash(bash *)` :
  il lit `core/settings/permissions-overrides.json` et exige, pour toute règle
  large, une attestation valide (propriétaire, raison, ADR existant, date
  d'expiration future).
- Une attestation absente, expirée ou pointant vers un ADR inexistant laisse
  la règle en erreur ; la porte échoue.
- L'exception `Bash(bash *)` reste autorisée à la demande de l'utilisateur
  (ADR-0011) mais est signalée par `doctor` et par l'audit.
- Tests : 259/259, 299 fichiers, 0 secret.

## 0.36.1 — 2026-12-06

### Modifié — exception `Bash(bash *)`

- `Bash(bash *)` passe de `permissions.ask` à `permissions.allow` dans
  `core/settings/base.json`, à la demande explicite de l'utilisateur, pour
  tous les projets.
- ADR-0011 documente l'exception et le risque : exécution arbitraire de
  scripts shell, gate incapable d'inspecter le contenu d'un script.
- L'exception est déclarée dans `core/settings/permissions-overrides.json`
  (propriétaire, raison, ADR, expiration) ; `doctor` continue de signaler la
  règle large et `privilege-audit` émet `settings.attested-broad-allow` sans
  faire échouer la porte. Une règle large sans attestation valide ou expirée
  reste une erreur.
- Aucun autre assouplissement : mutations Git/gh, `npm run/test`, `pnpm`,
  `python`, `py`, `grep` et `node` non listé restent en `ask` ou `deny`.

### Validation

- **258 tests / 258**, 31 contrôles de schémas, 298 fichiers, 0 secret.
- `node tools/privilege-audit.mjs` : 0 erreur, exception Bash signalée.
- CI distante toujours bloquée par la facturation GitHub ; check non armé.

## 0.36.0 — 2026-12-06

### Phase 1 — Sécuriser le socle

- **`main` protégée** : pull request obligatoire, administrateurs inclus,
  force push et suppression interdits, résolution des conversations requise.
  Le check `validate (ubuntu-latest)` sera ajouté après la première exécution
  verte de la nouvelle CI.
- **Permissions génériques retirées** : plus de `Bash(git *)`, `Bash(gh *)`,
  `Bash(grep *)`, `Bash(node *)` ni équivalents PowerShell en `allow`.
  Lectures Git/gh et outils locaux revus explicitement autorisés ; mutations
  distantes, shells génériques et interpréteurs non listés en `ask`.
- **Formes d'exécution inline refusées** : `node -e/--eval/-p/-`, force push,
  reset hard, clean -fdx, filter-branch, suppression de dépôt/release.
- **`publish-gate` restauré** pour `git push`, `gh pr create/merge/close`,
  `gh release`, `gh repo`, `gh workflow run` et les écritures `gh api` ;
  demande validation sur substitution `$(...)`, backtick, here-string, `&`
  simple, `eval` et `xargs`.
- **Durcissements après revue** : `gh auth status` exact (jeton interdit),
  suppression des wildcards d'écriture `render`/`rules-index`, `npm run/test`
  en `ask`, variantes `--eval=`, `-C ... push --force`, `-R ... repo delete`
  refusées ; l'audit scanne base, profils, OS et machines.
- **Audit des privilèges indirects** : `tools/privilege-audit.mjs` vérifie les
  règles larges, agents en bypass, hooks à exécution dynamique, commandes
  plugin avec Bash et serveurs MCP non vérifiés actifs ; tests d'abus et de
  non-régression.
- **CI de confiance** : actions épinglées par SHA, `permissions: contents:
  read`, checkout sans persistance des credentials, concurrence annulable,
  timeout 20 min ; audit des privilèges avant la porte. GitHub Actions est
  bloqué par un problème de facturation du compte : le check requis n'est pas
  armé et la CI n'est pas déclarée verte.
- ADR-0009 (permissions minimales, remplace ADR-0008), ADR-0010 (protection de
  main et CI), runbook `docs/runbooks/ci.md`.

### Validation

- **258 tests / 258**, 31 contrôles de schémas, 297 fichiers, 0 secret.
- `node tools/privilege-audit.mjs` : aucune erreur.
- Protection de `main` vérifiée par `gh api` : admins inclus, force push et
  suppression désactivés, PR obligatoire.
- La CI distante n'a pas pu démarrer : GitHub Actions renvoie « account is
  locked due to a billing issue ». Le check requis n'est donc pas armé ; la
  porte locale est la validation disponible.

## 0.35.1 — 2026-12-06

### Corrigé — routes récentes et XSS DOM

- `rememberRoute` refuse toute route absente de l’allowlist `NAV`.
- `recentMarkup` filtre à nouveau les identifiants et échappe l’identifiant
  dans `href`, même si l’état provient de `localStorage`.
- Test de régression : une valeur stockée contenant une balise et un gestionnaire
  d’événement est éliminée ; aucun `onerror`, `src=x` ou `<img>` n’atteint le DOM.
- Le test runtime passe à 6 cas ; la porte globale à **253 tests**.

### Validation

- **253 tests / 253**, 31 contrôles de schémas, 292 fichiers, 0 secret.
- `claude plugin validate` inchangé (aucun changement de plugin).

## 0.35.0 — 2026-12-06

### Amélioré — console de pilotage 0.35

- **Tableau de bord réorganisé** : hero scindé, panneau « État en direct » avec
  anneau de préparation, horloge, cible, projet, pont et santé ; statistiques,
  actions rapides et mise en route en quatre vérifications.
- **Navigation plus lisible** : groupes repliables avec sous-sections
  (Réglages/Sorties, Référentiel/Écosystème, Livraison/Contrôle,
  Entretien/Informations), compteurs par item, routes récentes et défilement
  interne sans masquer le pied de barre.
- **Composants fonctionnels** : carte « Suite rapide », copie et export JSON du
  diagnostic, palette enrichie (densité, raccourcis, diagnostic), modale de
  raccourcis, bascule de densité persistante.
- **Automatisations** : horloge et âge du dernier rafraîchissement en direct,
  actualisation du pont, compteurs animés, séquence clavier `g` (`g d`, `g c`,
  `g a`, `g p`, `g o`, `g s`, `g m`), raccourcis `?`, `r`, `t`, `l`.
- **Fluidité et immersion** : spotlight au pointeur sur les cartes, animations
  d'entrée des actions et de la checklist, anneau de préparation, orbes du hero
  sur grand écran, respect de `prefers-reduced-motion`.
- **Responsive** : correction de la grille mobile, drawer testé, barre
  supérieure allégée sur petit écran, cartes et hero empilés proprement.
- **Lisibilité** : hiérarchie typographique du hero, états vides, chemins
  courts, labels de catalogue ajustés, carte des jetons repliable.
- Couverture runtime et build étendue aux marqueurs du nouveau tableau de bord.

### Validation

- **252 tests / 252**, 31 contrôles de schémas, 292 fichiers, 0 secret.
- Captures réelles avec le plugin `headless-browser` : bureau sombre/clair,
  mobile 390 px, drawer, palette, raccourcis, filtre de navigation, config et
  catalogue ; console navigateur sans erreur.

## 0.34.2 — 2026-12-06

### Corrigé — rebinding DNS et loopback par défaut

- Chrome passe désormais par un **proxy HTTP validant local** : le proxy résout
  le nom, applique la politique réseau et se connecte à l'adresse validée.
  Une résolution DNS changée après le contrôle ne peut plus détourner la
  connexion.
- Options `--proxy-server`, `--proxy-bypass-list=<-loopback>`, QUIC désactivé et
  WebRTC non-proxy désactivé (`disable_non_proxied_udp`).
- **Loopback bloqué par défaut**, avec `--allow-loopback` pour un test local
  explicitement autorisé ; `--allow-private` reste réservé aux réseaux internes
  autorisés.
- Le garde CDP `Fetch` reste en défense en profondeur et signale l'URL bloquée.
- Tests : proxy HTTPS public, loopback refusé sans option, parcours local avec
  option, redirection vers `169.254.169.254` bloquée.
- Limites résiduelles : protocoles hors proxy Chromium ; WebRTC non-proxy et
  QUIC sont désactivés.

### Validation

- **252 tests / 252**, 31 contrôles de schémas, 292 fichiers, 0 secret.
- `claude plugin validate plugins/headless-browser --strict` : conforme.
- `example.com` en HTTPS via le proxy validant ; test local en loopback
  uniquement avec `--allow-loopback`.

## 0.34.1 — 2026-12-06

### Corrigé — garde SSRF du navigateur headless

- Le plugin `headless-browser` bloque par défaut les adresses privées et
  link-local (`10/8`, `172.16/12`, `192.168/16`, `169.254/16`, `fc00::/7`,
  `fe80::/10`, multicast et réservées), y compris après résolution DNS.
- Chaque requête, redirection et sous-ressource est réévaluée via CDP `Fetch` ;
  une destination bloquée fait échouer la commande avec un code 2.
- Loopback (`127.0.0.0/8`, `::1`, `localhost`) reste autorisé pour les tests
  locaux ; `--allow-private` autorise explicitement un réseau interne.
- Tests ajoutés : classification IPv4/IPv6, refus d'une URL privée avant
  lancement, redirection locale vers `169.254.169.254` bloquée.
- Limites résiduelles documentées : rebinding DNS et WebSocket.

### Validation

- **251 tests / 251**, 31 contrôles de schémas, 292 fichiers, 0 secret.
- `claude plugin validate plugins/headless-browser --strict` : conforme.
- Page HTTPS publique (`example.com`) chargée après le garde réseau ; test
  local et redirection malveillante exécutés sur Chrome for Testing.

## 0.34.0 — 2026-12-06

### Ajouté — navigateur headless natif

- Plugin `headless-browser` : Chrome/Chromium local piloté par le Chrome
  DevTools Protocol, sans dépendance npm, sans service externe et sans binaire
  embarqué. Détection de `CLAUDE_BROWSER_BIN`, de Chrome système, du cache
  Puppeteer et du cache Playwright.
- CLI `browser.mjs` : `doctor`, `open`, `text`, `html`, `eval`, `screenshot`,
  `pdf`, `click`, `fill`, `press`, `wait`, `console`, `snapshot` et `run`
  multi-étapes avec sortie JSON.
- Profil éphémère, téléchargements refusés, `file://` sur opt-in, URL avec
  identifiants refusée, captures et PDF en `0600`.
- Skill `headless-browser`, commande `/browse`, règle conditionnelle
  `core/rules/browser.md` et section « Navigateur headless » dans `CLAUDE.md`.
- Marketplace `claude-config` : entrée `headless-browser` ; installation par
  défaut par `install/install.sh`, `install.ps1` et
  `install/claude-config-ui.sh`.
- Les installateurs déploient aussi `CLAUDE.md`, les règles et les skills avec
  `--with-claude-md --with-rules --with-skills`, auparavant réservés aux appels
  explicites de `deploy.mjs`.
- Helper de cycle de vie générique `--plugin` pour installer un plugin de la
  marketplace autre que GPLMS.
- Tests unitaires (URL, options, arguments de lancement) et test d'intégration
  réel : serveur HTTP local, navigation, capture PNG et parcours
  `fill` → `click` → `waitText` → `text` → `eval`.

### Validation

- **249 tests / 249**, 31 contrôles de schémas, 292 fichiers, 0 secret.
- `claude plugin validate plugins/headless-browser --strict` : conforme.
- Test navigateur exécuté sur Chrome for Testing 152.0.7977.42 ; il est ignoré
  avec un motif explicite si aucun binaire n'est disponible.

## 0.33.0 — 2026-12-06

### Amélioré — console graphique immersive

- Navigation latérale sectionnée et repliable : Pilotage, Configuration,
  Ressources, Exploitation, Système, avec recherche de navigation, état actif,
  compteurs et persistance des groupes.
- Palette de commandes `Ctrl K` : navigation, thème, langue, cible et
  actualisation du pont, avec recherche, navigation clavier et focus trap.
- Drawer mobile, backdrop, en-tête compact et barre de progression de lecture.
- Mouvements et transitions : ouverture des vues, cartes en cascade, fond
  ambiant animé, survols, focus, toast et modales ; `prefers-reduced-motion`
  respecté.
- Composants complétés : squelettes de chargement, tooltips, badges live,
  compteurs de sections, états vides et commandes rapides.
- Automatisations : actualisation silencieuse de la santé du pont, mémorisation
  du thème, de la langue et des groupes, ouverture du groupe actif, filtre de
  navigation persistant pendant la session.
- Documentation UI et README racine alignés.

### Validation

- **241 tests / 241**, 31 contrôles de schémas, 285 fichiers, 0 secret.
- Build UI déterministe et test de rendu du bundle (navigation sectionnée,
  palette, recherche, projecteur).

## 0.32.0 — 2026-12-06

### Modifié — autorisations Git, GitHub, grep et node

- `permissions.allow` autorise automatiquement `git`, `gh`, `grep` et `node`
  (Bash et PowerShell), y compris `git push`, `gh pr merge`, `gh release` et
  `gh repo create`.
- `permissions.ask` ne contient plus `git push` ni `node` ; `pnpm`, `python`,
  `py` et les publications de paquets/conteneurs restent en `ask`.
- `publish-gate.mjs` ne gate plus les commandes `git`/`gh` ; il conserve
  `docker push`, `npm/pnpm/yarn publish`, `kubectl`, `helm`, `terraform`,
  `scp`, `rsync --delete` et `systemctl`.
- ADR-0008 documente la décision, les risques et la réversibilité.

### Validation

- **239 tests / 239**, 31 contrôles de schémas, 284 fichiers, 0 secret.
- Tests de non-régression : allowlist large et retrait des déclencheurs
  git/gh du `publish-gate`.

## 0.31.1 — 2026-12-06

### Corrigé — installation depuis un dépôt privé

- Le bootstrap installe la console depuis le `ui/dist` du clone local
  (`--from`) au lieu de `raw.githubusercontent.com` : l'installation en une
  commande fonctionne avec un dépôt privé et sans second téléchargement.
- Le lanceur réutilise le même artefact local lors de sa réparation.
- Le README présente la commande Git authentifiée pour le dépôt privé et
  conserve la variante `curl | bash` pour un dépôt public.

### Validation

- **239 tests / 239**, 31 contrôles de schémas, 283 fichiers, 0 secret.
- Bootstrap testé avec clone réel dans un `HOME`/`CLAUDE_CONFIG_DIR`
  temporaire.

## 0.31.0 — 2026-12-05

### Ajouté — installation et lancement en une commande

- `install/claude-config-ui.sh` : bootstrap unique qui télécharge le dépôt,
  clone `claude-config`, déploie la configuration, installe GPLMS depuis la
  marketplace GitHub, installe la console et ouvre la fenêtre depuis le
  répertoire courant.
- Commande globale `claude-config-ui` dans `~/.local/bin` : vérifie
  l'installation, démarre ou réutilise un pont persistant, ouvre la fenêtre et
  transmet le répertoire d'appel comme projet de référence.
- Pont persistant : état `~/.local/state/claude-config-ui/bridge.json`,
  endpoint `/healthz`, réutilisation du PID/port, projet surchargeable par
  requête et affiché dans le tableau de bord et la vue Opérations.
- README réorganisé avec un **Démarrage rapide** : installation, ouverture,
  configuration, vérification et relance.
- Lanceur PowerShell aligné sur `--daemon` et le projet courant ; non exécuté
  sur Windows dans cette validation.

### Validation

- **239 tests / 239**, 31 contrôles de schémas, 283 fichiers, 0 secret.
- Installation en une commande testée dans un `HOME`/`CLAUDE_CONFIG_DIR`
  temporaire ; commande globale testée depuis deux répertoires distincts avec
  réutilisation du même pont.
- `claude plugin validate plugins/gplms --strict` et
  `claude plugin validate . --strict` : conformes.

## 0.30.2 — 2026-12-05

### Corrigé — cycle de vie de la marketplace

- `plugins/gplms/scripts/lifecycle.mjs` réutilise une marketplace
  `claude-config` déjà enregistrée et conserve sa source : elle est mise à jour
  au lieu d'échouer sur un ajout avec une source différente.
- Un `install.sh` local ne remplace donc plus une marketplace GitHub par un
  chemin local ; l'installation et la mise à jour restent idempotentes.
- Test de régression ajouté pour la réutilisation d'une marketplace existante.
- Le plugin `gplms` passe en **0.1.2** ; 17 tests GPLMS.

### Validation

- **234 tests / 234**, 31 contrôles de schémas, 281 fichiers, 0 secret.
- `claude plugin validate plugins/gplms --strict` et
  `claude plugin validate . --strict` : conformes.

## 0.30.1 — 2026-12-05

### Corrigé — compatibilité Claude Code / DeepSeek

- `core/settings/base.json` rend désormais par défaut :
  `ENABLE_TOOL_SEARCH=false` et `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS=1`.
- Ces valeurs empêchent l'envoi des blocs `tool_definition` et des champs bêta
  que l'endpoint `https://api.deepseek.com/anthropic` rejette avec
  `unknown variant tool_definition, expected tool_reference`
  ([DeepSeek-V3#1701](https://github.com/deepseek-ai/DeepSeek-V3/issues/1701)).
- Vérifié sur Claude Code 2.1.337 : sessions neuves, Bash, Read/Write, MCP,
  skill GPLMS, sous-agent et hooks sans erreur 422.

### Sécurité — GPLMS 0.1.1

- Le hook `SessionStart` ne transmet plus le nom du projet : seuls le type,
  l'état, la classification et le nombre de documents sont émis. Un nom de
  dépôt ne peut plus injecter d'instructions dans le contexte.
- Les écritures `docs init` / `docs index` refusent les liens symboliques sur
  chaque composant du chemin, vérifient le parent réel et écrivent
  atomiquement par fichier temporaire + renommage.
- Tests ajoutés : nom de projet hostile, répertoire `docs` symbolique, fichier
  `INDEX.md` symbolique.

### Marketplace GitHub

- La marketplace `claude-config` est distribuée depuis
  `https://github.com/Memnoch9178/claude-config.git` ; l'installation
  `claude plugin marketplace add <url>` puis
  `claude plugin install gplms@claude-config` a été vérifiée dans une
  configuration temporaire.
- Le plugin `gplms` passe en **0.1.1**.

### Validation

- **233 tests / 233**, 31 contrôles de schémas, 281 fichiers, 0 secret.
- `claude plugin validate plugins/gplms --strict` et
  `claude plugin validate . --strict` : conformes.
- Installation depuis GitHub et installation locale vérifiées.

## 0.30.0 — 2026-12-05

### Ajouté — plugin GPLMS

- `plugins/gplms/` : plugin Claude Code autonome **Global Project Lifecycle
  Management System** avec 5 skills, 4 agents, 5 commandes et un hook
  `SessionStart` en lecture seule.
- Marketplace `claude-config` (`.claude-plugin/marketplace.json`) et manifeste
  `gplms` 0.1.0 ; validation `claude plugin validate --strict` du plugin et de
  la marketplace.
- CLI Node sans dépendance : `detect`, `audit`, `init`, `status`, `validate`,
  `docs init|index|audit`, `config list|get|set|unset|export|import|explain`,
  `project detach`, `doctor`, `lifecycle`, `version`.
- Détection Git/worktree, classification, technologies, audit Docker de base,
  inspection des **noms** de variables `.env`, refus des racines personnelles et
  système, écritures atomiques et préservation des fichiers existants.
- Installateurs `install/install.sh` et `install/install.ps1` : GPLMS installé
  **par défaut** après déploiement, avec `--no-plugin` / `-NoPlugin` pour
  désactiver.
- Installation, activation, désactivation, désinstallation et préservation d'un
  projet vérifiées dans un `CLAUDE_CONFIG_DIR` temporaire.
- `deploy.mjs` préserve les entrées ajoutées au settings par le gestionnaire de
  plugins natif (`enabledPlugins`, `extraKnownMarketplaces`, `pluginConfigs`) ;
  `--check` compare sémantiquement le JSON et ne signale plus une simple
  réécriture d'ordre comme dérive. Le référentiel reste autoritaire pour les
  entrées qu'il déclare.
- Documentation opérationnelle et d'ingénierie du plugin, schémas et modèles
  `docs/`.

### Validation

- 13 tests supplémentaires (12 GPLMS, 1 déploiement/plugins) ; porte globale :
  **228 tests**, 31 contrôles de schémas, 281 fichiers, 0 secret.
- `claude plugin validate plugins/gplms --strict` et
  `claude plugin validate . --strict` : conformes.
- Installation réelle par `install.sh --apply` dans un `HOME` temporaire :
  plugin `gplms@claude-config` présent, activé, 5 skills / 4 agents / 5 commandes.

### Limites

Les moteurs avancés GPLMS (graphe de connaissances, analyse d'impact
automatique, migration, orchestration multi-agents, captures, maintenance hors
session) ne sont pas implémentés ; voir `plugins/gplms/docs/limitations.md`.
Windows natif, PowerShell 5.1 et CI distante restent non exécutés.

## 0.29.1 — 2026-12-05

### Ajouté — supervision immédiate et capture

- La vue **Supervision** charge automatiquement les données du superviseur à l'entrée dans la vue, en mode pont ; le bouton Actualiser reste disponible.
- Capture `docs/assets/ui/supervision.png` et galerie mise à jour.
- Validation : 215 tests, 31 contrôles, 239 fichiers, 0 secret.

## 0.29.0 — 2026-12-05

### Sécurité (M-06, M-07, M-08)

- `Bash(node *)`, `pnpm *`, `python *`, `py *` déplacés de `allow` vers `ask`.
- `secret-scan:allow` honoré uniquement sous `tests/**`, `core/hooks/secret-patterns.mjs` et `tools/doctor.mjs` ; un test d'abus vérifie qu'une marque hors fixture ne neutralise pas la détection.
- Politique d'échec des hooks documentée et testée : entrée illisible = `deny`, cible indécidable documentée, journalisation conservée.

### Intégrité et restauration (M-10, M-11, M-13, M-22)

- Déploiement transactionnel : sauvegardes, staging, journal `settings.deploy-journal.json`, activation par renommages et rollback complet sur panne.
- `--recover` rejoue un journal interrompu ; `--restore-all` restaure tous les fichiers du manifeste et retire les nouveaux.
- `undeploy --restore` remet les sauvegardes en place et supprime les fichiers absents avant déploiement.
- Chemins vérifiés par `realpath` : refus des liens symboliques en écriture, des parents hors cible et des sauvegardes hors cible.
- Tests de panne injectée, de journal, de restauration complète et de lien symbolique.

### Validation (PowerShell, `--app`, FSA, CI)

- Installateur PowerShell exécuté sous PowerShell 7.4.6 sur Linux : installation, `-Check`, `-Uninstall`, `-WithCli` et reclonage.
- Test d'intégration du lanceur : un faux navigateur reçoit `--app`, `--window-size` et `--user-data-dir`.
- File System Access détecté sous Chromium headless ; le sélecteur de dossier reste non automatisé.
- Workflow CI : `workflow_dispatch` et permissions `contents: read` ; runs distants en `startup_failure` sans job côté compte, documenté.

### Produit (P2)

- Catalogue éditable : ajout, modification et suppression des règles, agents, skills, hooks, MCP et modèles, validation JSON, export et réinitialisation ; les modifications alimentent l'aperçu, le ZIP et le déploiement.
- Vue **Supervision** et client `tools/supervisor/client.mjs` : santé, file, modèles, MCP et sauvegardes via le pont, URL et jeton en environnement, HTTP limité à la boucle locale.
- PWA : `manifest.webmanifest`, `sw.js` et `icon.svg` servis par le pont et installés par les installateurs ; le service worker ne met jamais en cache la page à jeton.
- i18n de la coque FR/EN (navigation, titres, boutons, `lang`) ; accessibilité : `aria-current`, focus visible, piège de focus, fermeture Échap, `aria-live`.

### Validation

- **215 tests**, 31 contrôles de schémas, **239 fichiers**, 0 secret.
- `node ui/build.mjs --check` : artefact et manifeste conformes.

## 0.28.1 — 2026-12-05

### Ajouté — pont durci, plugins et désinstallation

- `ui/bridge.mjs` : verrou d'action unique, limite de débit (30 actions/minute), journal d'audit JSONL en `0600` avec rédaction des options sensibles, annulation (`POST /api/cancel`), nonces CSP sur tous les scripts de la page servie.
- Actions CLI supplémentaires : `smoke`, `undeploy` et gestion des plugins (`plugin-list`, `plugin-install`, `plugin-update`, `plugin-uninstall`, `plugin-enable`, `plugin-disable`) via `claude plugin`, avec confirmation obligatoire pour toute écriture et identifiant validé.
- `tools/deploy.mjs` : le manifeste expose désormais une liste unifiée `files[]` avec chemins relatifs à la cible, type, taille, SHA-256 et sauvegarde ; les hooks, agents et règles y figurent avec leur répertoire.
- `tools/undeploy.mjs`, exposé par `lifecycle undeploy` : désinstallation pilotée par le manifeste, chemins confinés, refus de la traversée et des liens symboliques sortants, aucun fichier hors liste supprimé.
- UI **Opérations CLI** : smoke test, désinstallation confirmée, carte plugins et journal de sortie.
- `install/install-ui.sh --with-cli` et `install/install-ui.ps1 -WithCli` : téléchargement du dépôt CLI dans l'installation (git, ou archive), y compris lorsque la version de l'UI est déjà installée.

### Validation

- **199 tests**, 31 contrôles de schémas, **233 fichiers**, 0 secret.
- `node ui/build.mjs --check` : artefact distribué conforme aux sources.
- PowerShell non exécuté sur Linux ; le contrat statique est couvert par les tests.

## 0.28.0 — 2026-12-05

### Ajouté — mode application et pilotage CLI

- `ui/bridge.mjs` : pont local loopback, jeton injecté, contrôle d'origine, actions allowlistées vers la CLI, aucun shell arbitraire, cibles confinées et `--apply` confirmé.
- `ui/launch.mjs` : lancement Chromium/Chrome/Edge en mode `--app` (fenêtre dédiée sans menus ni barre d'adresse), repli navigateur par défaut.
- Vue **Opérations CLI** dans l'UI : diagnostic, inventaire, état, validation, scan de secrets, build UI, rendu JSON et déploiement CLI avec confirmation.
- Installateurs Bash/PowerShell : livraison du pont et du lanceur avec empreintes SHA-256, option `--repo` / `-Repo`, lanceur en mode application.
- Tests du pont (jeton, origine, actions, traversée, confirmation), du lanceur et du bundle.
- Documentation du mode application et de la sécurité du pont.

### Validation

- **190 tests**, 31 contrôles, **231 fichiers**, 0 secret.

## 0.27.1 — 2026-12-05

### Corrigé — reproductibilité de l'artefact

- `ui/build.mjs` : le hash de commit n'entre plus dans le HTML. Le build reste identique après un squash merge ou un rebase ; le commit reste consigné dans `ui/dist/manifest.json`.
- `node ui/build.mjs --check` passe sur `main` après fusion.

### Documentation

- README principal, `ui/README.md` et `docs/README.md` enrichis : badges locaux, captures d'écran, icônes, liens, ancrages, sections repliables, diagrammes Mermaid (architecture, séquence d'installation, cycle de déploiement).
- Ajout de `docs/assets/badges/` et `docs/assets/ui/`.
- Portfolio de captures : tableau de bord, configuration, plugins, déploiement et mobile.

### Validation

- **184 tests**, 31 contrôles, **227 fichiers**, 0 secret.

## 0.27.0 — 2026-12-05

### Ajouté — console web autonome

- `ui/` : SPA **mono-fichier** `ui/dist/claude-config-ui.html`, sans backend, sans requête réseau, ouvrable en `file://`. HTML, CSS, JavaScript, catalogues et schémas sont embarqués.
- Vues : tableau de bord, configuration des quatre couches, artefacts, catalogue, plugins et marketplaces, déploiement, maintenance et à propos.
- Gestion directe par **File System Access** (diff, sauvegarde, écriture, manifeste, vérification, restauration, désinstallation) et repli **export ZIP** pour les navigateurs sans API.
- `install/install-ui.sh` et `install/install-ui.ps1` : installation en une commande, contrôle de version et SHA-256, mise à jour, conservation de l'ancienne version, `--check`, `--dry-run`, `--force`, `--clean`, `--uninstall`, lanceur utilisateur.
- Tests du moteur de fusion, des placeholders, de la validation, des chemins confinés, du manifeste, de l'archive ZIP, du build déterministe et des installateurs.
- `docs/adr/ADR-0007-interface-web-autonome.md`, `ui/README.md` et section dédiée dans le README.

### Validation

- Porte locale : **184 tests**, 31 contrôles de schémas, 222 fichiers, 0 secret.
- `node ui/build.mjs --check` : artefact distribué conforme aux sources.

## 0.26.1 — 2026-12-05

### Corrigé

- `tools/smoke.mjs` : `--help` fonctionne à nouveau. La variable locale `usage` masquait la fonction homonyme (zone morte temporelle) ; renommée `tokenUsage`, avec test de non-régression.
- Porte locale : **163 tests**.

### Modifié

- `README.md` : description complète du dépôt, fonctionnalités, architecture, catalogues, installation, configuration, commandes, exemples, sécurité, maturité et dépannage.
- Référentiel de maturité aligné sur 0.26.1.

## 0.26.0 — 2026-12-05

### Corrigé — concurrence, prompts et superviseur

- `tools/orchestrator/lock.mjs` : jeton de propriétaire ; `release()` ne supprime que son propre verrou (F-18).
- `tools/orchestrator/queue.mjs` : `renew` vérifie propriétaire, fencing et expiration ; heartbeat dans le worker (F-17).
- `tools/orchestrator/worker.mjs` : prompt par stdin pour la commande par défaut sur toutes les plateformes ; plus de prompt dans `argv` (F-21).
- `tools/supervisor/server.mjs` : jeton uniquement en en-tête ; `?token=` refusé ; TLS obligatoire hors boucle locale, HTTPS testé avec certificat vérifié (F-22/F-23).
- `tools/deploy.mjs` : identifiants de sauvegarde uniques (UUID), manifeste enrichi (commit source, architecture, Node, provenance) (F-07/F-09).
- 9 tests ajoutés ; porte locale à **162 tests**.

### Ajouté

- `docs/maturity/` : registre machine-readable de 40 domaines, backlog priorisé, matrice de traçabilité.
- `docs/reports/audit-2026-12-05-maturity.md` et `docs/reports/validation-2026-12-05-maturity.md`.
- Version 0.26.0.

## 0.25.1 — 2026-12-05

### Corrigé — injection de commande dans le worker orchestrateur

- `tools/orchestrator/worker.mjs` : suppression de `shell: true`. Sous Windows, le prompt de tâche n'est plus placé dans la ligne de commande `cmd.exe` ; il est écrit sur stdin. Les commandes personnalisées `.cmd`/`.bat` sont refusées ; les `.exe` sont lancés sans shell. Les `--arg` du mode par défaut contenant des métacaractères cmd sont rejetés.
- 5 tests de non-régression ; porte locale à 153 tests.

## 0.25.0 — 2026-12-05

### Ajouté — rendu portable et déploiement étendu (session `memnoch-71`)

- `tools/lib/platform.mjs` et `tools/lib/template.mjs` : contexte de poste (OS, architecture, HOME, `CLAUDE_CONFIG_DIR`, racines, exécutables) et substitution de jetons `{{NOM}}` avec échec sur jeton non résolu.
- `tools/render.mjs` et `tools/deploy.mjs` : résolution des jetons, déploiement de `CLAUDE.md`, des règles et des skills, concaténation des hooks par couche, refus d'un OS croisé et manifeste étendu.
- `core/settings` : `defaultMode: acceptEdits`, `CLAUDE_PROJECTS_ROOT`, suppression de `C:/memnoch` ; hooks de base portables.
- `core/hooks/no-script-edit.mjs` : chemins résolus ; tests déplacés sous `tests/hooks/`.
- `core/mcp/registry.json` : `claude-mem` désactivé (17.2.4), risque documenté ; serveurs réalignés.
- `docs/adr/ADR-0005-resolution-plateforme.md`, `docs/runbooks/deploy.md`, `docs/audit/`.
- Intégration avec l'industrialisation 0.24.0 ; porte locale à **148 tests**, 31 contrôles, 198 fichiers, 0 secret.
- `doctor` : 0 erreur, 3 avertissements restants (version Claude Code, règles larges, dérive de déploiement).

### Modifié

- `README.md`, `docs/README.md`, `docs/tracking/registry.md`, manifeste, VERSION.

## 0.24.0 — 2026-12-05

### Ajouté — industrialisation

- `tools/lib/environment.mjs` : résolveur pur de plateforme, distribution, chemins (XDG/Windows) et exécutables ; aucun chemin utilisateur codé en dur.
- `tools/lib/checks.mjs` et `tools/doctor.mjs` : diagnostic en lecture seule (0/1/2) couvrant NodeSource/npm, dépendances Python, permissions, DeepSeek, hooks enregistrés, MCP non vérifiés, chemins en dur, dérive et Task-observer.
- `tools/lifecycle.mjs` : interface unique (`doctor`, `inventory`, `status`, `validate`, `render`, `deploy`, `backup`, `restore`, `secret-scan`) qui délègue aux outils existants sans les dupliquer.
- `install/install.sh` et `install/install.ps1` : installateurs délégants, simulation par défaut, `--apply` explicite, aucun `sudo`, aucun push, aucune installation de Claude Code.
- 34 nouveaux tests (environnement, checks, cycle de vie, installateurs, portabilité, manifeste, workflow) ; porte locale à 121 tests.
- `docs/guides/` (installation Linux/Windows, cycle de vie, diagnostic, DeepSeek), `docs/tracking/registry.md`, `docs/reports/audit-2026-12-05.md`, audits permissions et MCP, ADR-0006.
- CI : matrice Ubuntu/Windows, `node tools/verify.mjs` et inventaire.

### Modifié

- Version 0.24.0 ; README, index de documentation, `tools/README.md`, manifeste.
- Plateformes déclarées : ajout de WSL (détection ; installation via le script Bash).

### Limites

- Installateur Windows **non exécuté** ; CI distante **non vérifiée** (Actions inactives au niveau du compte).
- Les chemins en dur de `core/CLAUDE.md`, `machines/pc-guillaume.json` et `core/hooks/no-script-edit.mjs` restent présents (rendu portable en cours dans une autre session) ; `doctor` les signale.
- Aucun push n'a été effectué pour cette mission.

## 0.23.1 — 2026-12-05

### Corrigé

- `tools/verify.mjs` résout l'interpréteur Python : `CLAUDE_CONFIG_PYTHON`, puis `.venv` du dépôt, puis `python3`/`python`. Une sonde `import yaml, jsonschema` remplace la trace `ModuleNotFoundError` par un message de remédiation et un code 2.
- Le garde d'entrée suit les liens symboliques (`import.meta.main`, repli `realpathSync`) : une invocation par lien symbolique exécute réellement la porte au lieu de sortir en 0 sans rien faire.
- Contrat de sortie clarifié : 0 si toutes les étapes passent, 1 si une étape échoue, 2 si une étape n'a pas pu tourner ; README aligné.
- La CI exécute `node tools/verify.mjs` après installation de `requirements-dev.txt` ; la liste des tests n'est plus dupliquée dans le workflow.
- README, `tests/schemas/README.md` et index de documentation alignés ; rapport de validation Linux du 2026-12-05.

## 0.23.0 — 2026-11-19

### Corrigé — issus de l'audit `security-auditor`

- **D1** : `secret-scan` enregistré sur `Write|Edit|MultiEdit|NotebookEdit` ; le hook traite `NotebookEdit.new_source`. Le code `MultiEdit` n'est plus mort.
- **D2** : deny `Read(~/AppData/Roaming/GitHub CLI/**)` — sous Windows, le jeton `gh` vit là, pas dans `~/.config/gh`.
- **D3** : `publish-gate` normalise les préfixes transparents (`sudo`, `command`, `env`, options associées) et déroule `bash -c` / `cmd /c`. Il couvre `git -C … push`, `docker rm|prune`, `kubectl create|patch|scale`, `helm uninstall`, `terraform state rm`, `rsync --delete`, `twine`/`cargo publish`.
- **D4** : registre MCP aligné sur l'état live — `chrome-devtools` et `playwright` désactivés.
- **D6** : `core/hooks/README.md` décrit l'enregistrement réel.

### Risque accepté

- **D5** : `claude-mem` résout son serveur MCP depuis le répertoire courant avant les caches — un dépôt cloné peut le détourner. Documenté dans le registre ; correction hors de notre contrôle tant que le plugin n'est pas audité.

### Vérifié

`sudo -E git push`, `git -C repo push`, `command git push`, `env GIT_TRACE=1 git push`, `bash -c "cd repo && git push"` déclenchent tous `ask` ; `echo "git push"` ne déclenche pas. 16 tests de hooks.

## 0.22.0 — 2026-11-19

### Ajouté

- Sept agents complètent le catalogue : `agent-smith`, `data-engineer`, `devops`, `doc-writer`, `incident-responder`, `researcher`, `sysadmin`. **16 définitions** au total, toutes validées contre CT-02 — **31 contrôles**.
- Règle des outils reformulée : `Bash` et `PowerShell` sont réservés aux agents d'exploitation et restent soumis aux hooks `no-script-edit` et `publish-gate`.

### Déployé

- `deploy --with-agents` copie les 16 définitions avec sauvegarde et empreintes au manifeste ; 8 tests de déploiement.
- Sur le poste : **16 agents** dans `~/.claude/agents`, manifeste `v0.22.0` (5 hooks, 16 agents), `--check` conforme. Les agents seront visibles à la prochaine session.

### Corrigé

- `VERSION` et `manifest.json` étaient restés à `0.20.0` alors que le changelog annonçait `0.21.0` lors de la réactivation des plugins de design. Les trois sources sont alignées sur `0.22.0`.

## 0.21.0 — 2026-11-19

### Modifié

- **Q4 amendée** : les six plugins de design sont réactivés (`design-research`, `ux-strategy`, `ui-design`, `design-ops`, `designer-toolkit`, `ui-ux-pro-max`). Plugins actifs : **15** (noyau 9 + design 6). Coût always-on supplémentaire mesuré : environ 4 500 jetons.
- Redéploiement vérifié — sauvegarde `settings.json.bak-20261119T094610Z`, `--check` conforme.
- Le routage design du `CLAUDE.md` global redevient opérationnel ; aucune modification de ce fichier n'a été nécessaire.

## 0.20.0 — 2026-11-19

### Déployé

- `~/.claude/settings.json` remplacé par le rendu (sauvegarde `settings.json.bak-20261119T094440Z`) : allowlist de 19 commandes, `Bash(*)` retiré, bypass verrouillé, **9 plugins actifs**, 5 hooks `PreToolUse`.
- Cinq hooks copiés dans `~/.claude/hooks` : `checkpoint-gate`, `no-script-edit`, `publish-gate`, `secret-scan`, `secret-patterns`.
- Vérifié sur place : `publish-gate` → `ask` sur `git push` ; `secret-scan` → `deny` sur une valeur de secret.

### Corrigé

- Les quatre hooks tolèrent un BOM en tête de flux. PowerShell en ajoute un ; sans cette tolérance, l'échec fermé refusait toute la session. Deux tests verrouillent le cas.
- `deploy --with-hooks` copie les cinq hooks, pas trois.

## 0.19.0 — 2026-11-19

### Décisions appliquées au référentiel

- **Permissions (Q5)** : `Bash(*)` retiré, allowlist de 19 commandes, `disableBypassPermissionsMode`, deny étendu aux commandes destructives. ADR-0003 passée à « accepté ».
- **Plugins (Q4)** : noyau de **9 plugins actifs** ; les 14 autres passent à `false`.
- **Secrets (Q6)** : le chemin DPAPI existant est conservé — `~/.config/claude-switch/deepseek.key`, déchiffré par `claude-switch.ps1`. ADR-0004. Les valeurs `HKCU` hors Claude Code restent hors périmètre et documentées.
- **Machine** : `machines/pc-guillaume.json` porte les hooks (dont `publish-gate` et `secret-scan`) et la statusline.

### Ajouté

- `deploy.mjs --with-hooks` : copie `publish-gate`, `secret-scan` et `secret-patterns` avec sauvegarde et empreintes au manifeste.
- Le validateur couvre désormais `machines/*.json` — **24 contrôles**.
- 7 tests de déploiement.

### Non appliqué

Le déploiement vers `~/.claude` attend l'accord explicite (M10). Le rendu et son diff ont été produits en dry-run.

## 0.18.0 — 2026-11-19

### Ajouté

- `tools/smoke.mjs` (P4-03) : test fumée du fournisseur. Simulation par défaut, `--live` pour un appel réel ; jeton lu dans l'environnement, jamais imprimé ; `tool_choice` maintenu à `auto` (les formes `required` et nommée renvoient 400 en mode réflexion).

### Vérifié

Appel réel `POST /anthropic/v1/messages` : **HTTP 200**, modèle `deepseek-flash[1m]`, blocs `thinking` + `text`, 293 jetons d'entrée et 2 de sortie. La compatibilité Anthropic est observée, pas seulement documentée.

## 0.17.0 — 2026-11-19

### Ajouté

- `docs/runbooks/isolation.md` (P3-05) : quatre niveaux d'isolation, de `--restricted` au conteneur, avec la règle « pas de socket Docker, pas de secret d'hôte » et la liste de ce qui n'a pas été testé.
- `docs/reference/agent-delegation.md` (P6-04) : profondeur 2, six agents simultanés, un propriétaire par fichier, contrat de retour, interdictions.
- `docs/README.md` (P12-04) : index documentaire et règle de maintenance.

## 0.16.0 — 2026-11-19

### Ajouté

- `tools/verify.mjs` : porte de vérification locale — schémas, tous les tests, scan de secrets — avec `--list`. Sort en code 1 au premier échec.
- `docs/reports/validation-2026-11-19.md` : preuve de validation, résultats, limites déclarées.

### Constat

Les GitHub Actions sont **inactives pour ce dépôt** : `actions/permissions/access` renvoie `none`. Chaque push produit `startup_failure` / `BuildFailed` / 0 job — ce n'est pas un défaut du YAML. La porte locale `verify.mjs` produit la même preuve sans dépendre du réseau. Le déblocage est un réglage de compte, action du propriétaire.

## 0.15.0 — 2026-11-19

### Ajouté

- `tools/supervisor/server.mjs` : API **lecture seule** (santé, file, modèles, MCP, sauvegardes) et page unique responsive. Écoute sur la boucle locale ; un hôte non loopback est **refusé sans jeton** ; seules les méthodes `GET` sont acceptées ; aucun chemin arbitraire n'est lu ; aucun secret n'est exposé.
- 6 tests : santé, modèles/MCP, file et sauvegardes, page + 405, jeton, refus d'un hôte non loopback.

### Limites

MVP : 5 panneaux au lieu des 30 modules ; pas de TLS/OIDC ; pas de passe de design formelle ; aucune mesure de performance sous charge.

## 0.14.0 — 2026-11-19

### Ajouté

- `tools/orchestrator/lock.mjs` : verrou par fichier en création exclusive (`wx`). Un verrou n'est volé que si son **mtime** dépasse le TTL ; un verrou frais mais illisible n'est jamais volé.
- `tools/orchestrator/cli.mjs` : `enqueue`, `status` (lecture seule, sans verrou), `run` (délègue au worker et tient le verrou pendant toute l'exécution).
- 8 tests : double acquisition, libération, verrou périmé, enqueue/status, run en simulation, verrou tenu, fichier invalide.

### Sécurité

Deux workers ne peuvent plus traiter la même file : `run` tient `<queue>.lock` du premier au dernier octet traité.

## 0.13.0 — 2026-11-19

### Ajouté

- `tools/orchestrator/worker.mjs` : lanceur de workers. **Simulation par défaut** ; l'exécution réelle exige `--live`. `--command`/`--arg` permettent un worker factice, le prompt vient de `payload.prompt`, la sortie est bornée à 64 Ko et le timeout tue le processus.
- 5 tests : simulation sans lancement, succès du worker factice, échec, prompt absent, timeout.

### Vérifié

Aucun appel API n'est effectué par la suite de tests : le worker factice est un script Node local.

## 0.12.0 — 2026-11-19

### Ajouté

- `tools/orchestrator/queue.mjs` : file de tâches persistante (JSON, écriture atomique), états, priorités, dépendances, bail horodaté et **jeton de fencing jamais remis à zéro**, reprises bornées, statistiques.
- 8 tests : priorité, dépendance, fencing périmé, expiration comptée, borne de reprise, doublon, persistance, fichier corrompu.
- `tools/orchestrator/README.md` : modèle, invariants et limites déclarées (mono-écrivain, pas d'exécution, pas de nœud).

## 0.11.0 — 2026-11-19

### Ajouté

- `tools/mem-backup.mjs` : sauvegarde des trois fichiers SQLite de claude-mem (db, wal, shm) avec manifeste SHA-256 et commande `check` ; la restauration exige une cible explicite et ne vise jamais le répertoire live par défaut.
- 5 tests sur fichiers synthétiques.
- Première sauvegarde réelle : `~/.claude/backups/claude-mem/20261119T092218Z` — **3/3 fichiers conformes**.

### Limite

La copie de fichiers est un instantané **best-effort** tant que le worker claude-mem écrit. `sqlite3` est absent du poste ; pour une cohérence garantie, arrêter le worker ou installer `sqlite3` puis utiliser `.backup`.

## 0.10.0 — 2026-11-19

### Ajouté

- `tools/rules-index.mjs` : index structurel des 16 modules (titres, sections, libellés, tailles) et détection des intitulés partagés ; 3 tests.
- `docs/reference/rules-index.json` : 16 règles, **0 section `##` partagée**, **1 libellé partagé** — « Pré-vol avant livraison », dans les six règles communes.
- `core/rules/README.md` : ordre de chargement et limite déclarée.
- `docs/reference/skills-catalog.md` : 23 plugins, **19 152 jetons always-on mesurés**, doublons fonctionnels et règle d'admission en profil.

### Corrigé

- `rules-index.mjs` exclut désormais `README.md` : l'index comptait 17 règles au lieu de 16, défaut détecté par la suite de tests.

### Limite

P5-01 reste **partiel** : l'index détecte un recouvrement structurel, pas une contradiction de sens. La revue sémantique manuelle n'est pas faite.

## 0.9.0 — 2026-11-19

### Ajouté

- `core/memory/record.schema.json` (CT-05) et `core/memory/README.md` : portées, types, confiance, déduplication par hash, contradiction par `supersedes`, TTL et rétention.
- `core/mcp/registry.json` peuplé de **8 serveurs réels** lus dans les configurations de plugins : transport, version, authentification, confiance, criticité, état.
- CT-03 étendu avec `enabled` et `notes` ; validation à 23 contrôles.

### Constats de sécurité

- `plugin:playwright:playwright` lance `npx @playwright/mcp@latest` : **version non épinglée**, et le serveur échouait déjà en connexion (timeout 30 s). À épingler ou désactiver.
- `plugin:claude-mem:mcp-search` lance un **script inline** via `node -e`, non audité : classé `unverified`.
- `plugin:chrome-devtools-mcp` est correctement épinglé à `1.11.0` via `npx --prefix ${PLUGIN_DATA}`.
- `context7`, `expo` et `huggingface-skills` sont documentés comme désactivés.

## 0.8.0 — 2026-11-19

### Ajouté

- Six agents : `planner`, `architect`, `implementer` (isolation `worktree`), `test-engineer`, `reviewer`, `security-auditor`.
- `core/agents/README.md` : catalogue, périmètres d'accès, politique de modèle.
- Le validateur ignore `README.md` et compte un frontmatter illisible comme échec au lieu de s'interrompre — 21 contrôles.
- ADR-0002 (politique de modèles) et ADR-0003 (politique de permissions, **proposée** — bloquée par Q5).

### Politique

`deepseek-v4-pro` est réservé à la conception, la revue et la sécurité ; les autres agents héritent du modèle de session. Les agents en lecture seule n'ont ni `Write`, ni `Edit`, ni `Bash`.

## 0.7.0 — 2026-11-19

### Ajouté

- `tools/models.mjs` : catalogue des modèles DeepSeek au format CT-04. Le jeton est lu dans l'environnement (jamais en argument), l'origine est dérivée de `ANTHROPIC_BASE_URL`, `--fixture` permet un test hors ligne, et un champ requis absent fait échouer le mapping au lieu d'inventer une valeur.
- `core/models/catalog.json` : catalogue réel obtenu le 2026-11-19 — `deepseek-flash` (1 048 576 / 393 216, texte + image) et `deepseek-v4-pro` (1 048 576 / 393 216, texte), effort `low/high/max`, défaut `high`.
- 5 tests de catalogue ; la suite de schémas valide désormais le catalogue réel (15 contrôles).

### Vérifié

L'API expose aussi `anthropic_messages.tool_update` — `addition-only` pour `deepseek-flash`, `leading-only` pour `deepseek-v4-pro` — absent de la documentation consultée. Le catalogue conserve ce champ dans `capabilities`.

## 0.6.0 — 2026-11-19

### Ajouté

- `core/hooks/publish-gate.mjs` : demande de validation humaine avant `git push`, `docker push`, `npm/pnpm/yarn publish`, `gh release|pr merge|repo create`, `kubectl apply|delete|rollout`, `helm upgrade|install`, `terraform apply|destroy`, `scp`, `systemctl restart|stop|disable`. Motifs ancrés par segment de commande, pour ne pas bloquer une chaîne citée.
- `core/hooks/secret-scan.mjs` : refuse une écriture contenant une valeur de secret, sans jamais l'imprimer.
- `core/hooks/secret-patterns.mjs` : motifs partagés avec `tools/secret-scan.mjs` (source unique).
- 13 tests de hooks ; suite complète à 30 tests.

### À noter

Les deux hooks ne sont **pas encore enregistrés** dans `core/settings/base.json` : l'enregistrement exige un chemin absolu par machine et relève de P7-03.

## 0.5.0 — 2026-11-19

### Ajouté

- `tools/secret-scan.mjs` : motifs de valeur (préfixes AWS/GitHub/sk, clé privée, affectation nommée), n'imprime jamais la valeur détectée, exemption explicite `secret-scan:allow`, mode `--staged`.
- CI GitHub Actions `.github/workflows/validate.yml` : schémas, renderer, déploiement, scan de secrets.
- `requirements-dev.txt` épinglé (jsonschema 4.25.1, PyYAML 6.0.3).

## 0.4.0 — 2026-11-19

### Ajouté

- `tools/deploy.mjs` : simulation par défaut ; `--apply` avec sauvegarde horodatée et manifeste SHA-256 ; `--check` de dérive ; `--restore`.
- `renderSettings()` exporté par `tools/render.mjs` : le déploiement réutilise le renderer sans sous-processus.
- 6 tests de déploiement sur répertoire sandbox — aucun déploiement vers `~/.claude`.

## 0.3.0 — 2026-11-19

### Ajouté

- `tools/render.mjs` : fusion déterministe base < profil < OS < machine, union des listes de chaînes, `$overrides` obligatoire pour modifier un scalaire, `null` déclaré = suppression, `--check` pour la dérive.
- Profils `minimal`, `developer`, `autonomous` — le mode de permission devient un choix de profil plutôt qu'une modification de code.
- Fragments OS Windows et Linux (emplacements prêts ; adaptateurs en P11-02).
- 7 tests `node:test` : fusion, conflit non déclaré, suppression déclarée, déterminisme, dérive, couche absente, path traversal.
- La suite de schémas valide désormais tous les fragments (profils et OS), pas seulement `base.json` — 14 contrôles.

## 0.2.0 — 2026-11-19

### Ajouté

- Contrats CT-01 à CT-04 en JSON Schema 2020-12 : fragment de settings, frontmatter d'agent, registre MCP, catalogue de modèles.
- Suite de validation `tests/schemas/validate.py` (jsonschema + PyYAML, aucune dépendance ajoutée) avec quatre fixtures négatives prouvant que chaque schéma refuse une instance invalide.
- `permissionMode: bypassPermissions` interdit par le contrat d'agent ; noms de variables de secret interdits dans le bloc `env` d'un fragment.

## 0.1.0 — 2026-11-19

### Ajouté

- Arborescence du référentiel : `core/`, `os/`, `machines/`, `tools/`, `tests/`, `docs/`.
- Import v0 : `CLAUDE.md` global, 16 modules de règles, hooks `checkpoint-gate` et `no-script-edit` (avec test), 3 agents auditeurs en lecture seule, skills `task-observer` et `graphify`.
- `manifest.json`, `VERSION`, politique de permissions de base (deny provisoire), registre MCP vide.
- ADR-0001 : le dépôt versionné comme source de vérité.
