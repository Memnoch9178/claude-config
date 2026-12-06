# État de progression — mission maturité

- **Mission :** `maturite-2026-12-05`
- **Base :** `03f0227`
- **Branche :** `docs/readmes-rich-2026-12-05`
- **Version :** 0.36.2
- **Incrément courant :** 0.36.2 — attestation des exceptions de permission,
  branche `fix/attested-overrides-0.36.2`.
- **Dernière validation :** 259/259 tests, 31 contrôles, 299 fichiers, 0 secret ;
  `doctor` 0 erreur / 2 avertissements.
- **Date :** 2026-12-06

## Incrément 0.36.2 — attestation des exceptions

- `Bash(bash *)` n'est plus une exception codée en dur dans l'audit.
- `core/settings/permissions-overrides.json` porte règle, décision, raison,
  ADR, propriétaire et expiration.
- Une attestation absente ou expirée laisse la règle en erreur ; une
  attestation valide produit `settings.attested-broad-allow`.
- Porte locale : 259/259 tests, 31 contrôles, 299 fichiers, 0 secret.

## Incrément 0.36.1 — exception Bash

- `Bash(bash *)` passe en `allow` à la demande explicite de l'utilisateur.
- ADR-0011 documente le risque d'exécution arbitraire ; le gate ne peut pas
  inspecter le contenu d'un script.
- `doctor` maintient l'avertissement de règle large ; l'audit émet
  `settings.accepted-broad-allow` sans échec.
- Porte locale : 258/258 tests, 31 contrôles, 298 fichiers, 0 secret.

## Incrément 0.36.0 — phase 1, sécurisation du socle

- `main` protégée : PR obligatoire, administrateurs inclus, force push et
  suppression interdits, résolution des conversations requise.
- Permissions génériques retirées ; lectures explicites, mutations distantes en
  `ask`, exécution inline refusée, `publish-gate` restauré.
- Audit `tools/privilege-audit.mjs` : règles larges, agents en bypass, hooks
  dynamiques, commandes plugin et MCP non vérifiés.
- CI épinglée par SHA, permissions minimales, concurrence, timeout et checkout
  sans credentials.
- ADR-0009, ADR-0010 et runbook `docs/runbooks/ci.md`.
- Porte locale : 258/258 tests, 31 contrôles, 297 fichiers, 0 secret.

## Incrément 0.35.1 — routes récentes

- `rememberRoute` refuse les identifiants hors allowlist `NAV`.
- `recentMarkup` refiltre les identifiants et échappe `href`.
- Test de régression avec une valeur `localStorage` contenant une balise et un
  gestionnaire d’événement : aucun `onerror`, `src=x` ou `<img>` dans le DOM.
- Porte locale : 253/253 tests, 31 contrôles, 292 fichiers, 0 secret.

## Incrément 0.35.0 — console de pilotage

- Tableau de bord scindé : hero, état en direct, anneau de préparation,
  statistiques, actions rapides et mise en route.
- Navigation par sous-sections, compteurs, routes récentes, groupes repliables
  et défilement interne.
- Diagnostic copiable/exportable, densité persistante, raccourcis `?`, `r`,
  `t`, `l`, séquences `g`, horloge et compteurs animés, spotlight.
- Corrections responsive mobile (grille, drawer, barre supérieure) et carte des
  jetons repliable.
- Captures réelles bureau sombre/clair, mobile, drawer, palette, raccourcis,
  filtre, configuration et catalogue ; console sans erreur.
- Porte locale : 252/252 tests, 31 contrôles, 292 fichiers, 0 secret.

## Incrément 0.34.2 — proxy validant

- Proxy HTTP local entre Chrome et le réseau : résolution, politique et
  connexion sur l'adresse validée ; redirections et rebinding DNS neutralisés.
- QUIC et WebRTC non-proxy désactivés ; garde CDP `Fetch` conservé.
- Loopback bloqué par défaut ; `--allow-loopback` pour un test local explicite.
- Tests : HTTPS public via proxy, loopback refusé sans option, parcours local
  avec option, redirection vers `169.254.169.254` bloquée.
- Porte locale : 252/252 tests, 31 contrôles, 292 fichiers, 0 secret.

## Incrément 0.34.1 — garde SSRF

- Blocage par défaut des adresses privées et link-local, y compris après
  résolution DNS ; loopback conservé pour les tests locaux.
- Réévaluation de chaque requête, redirection et sous-ressource via CDP
  `Fetch` ; `--allow-private` pour un réseau interne explicitement autorisé.
- Tests de classification IPv4/IPv6, refus avant lancement et redirection vers
  `169.254.169.254` bloquée.
- Limites résiduelles : rebinding DNS et WebSocket.
- Porte locale : 251/251 tests, 31 contrôles, 292 fichiers, 0 secret.

## Incrément 0.34.0 — navigateur headless natif

- Plugin `headless-browser` : CLI CDP sans dépendance npm sur Chrome/Chromium
  local, profil éphémère, téléchargements refusés, sortie JSON.
- Commandes `doctor`, `open`, `text`, `html`, `eval`, `screenshot`, `pdf`,
  `click`, `fill`, `press`, `wait`, `console`, `snapshot` et `run`.
- Skill, commande `/browse`, règle `core/rules/browser.md` et section dédiée
  dans `CLAUDE.md`.
- Marketplace et installateurs par défaut ; helper de cycle de vie générique
  `--plugin`.
- Tests unitaires et test réel sur serveur HTTP local : navigation, capture PNG
  et parcours `fill` → `click` → `waitText` → `text` → `eval`.
- Porte locale : 249/249 tests, 31 contrôles, 292 fichiers, 0 secret.

## Incrément 0.33.0 — console graphique immersive

- Navigation latérale en sections repliables, recherche, compteurs et
  persistance des groupes.
- Palette `Ctrl K`, drawer mobile, barre de progression, squelettes et
  animations respectant `prefers-reduced-motion`.
- Actualisation silencieuse de la santé du pont.
- Porte locale : 241/241 tests, 31 contrôles, 285 fichiers, 0 secret.

## Incrément 0.32.0 — autorisations Git/GitHub

- `permissions.allow` couvre `git`, `gh`, `grep` et `node` en Bash/PowerShell.
- `publish-gate` ne gate plus git/gh ; les autres publications restent en `ask`.
- ADR-0008 documente la décision et les risques.
- Porte locale : 239/239 tests, 31 contrôles, 284 fichiers, 0 secret.

## Incrément 0.31.1 — dépôt privé

- Le bootstrap installe la console depuis `ui/dist` du clone local ; aucune
  dépendance à `raw.githubusercontent.com`.
- Le lanceur répare l'installation avec le même artefact local.
- README : commande Git authentifiée pour dépôt privé, variante `curl` pour
  dépôt public.
- Porte locale : 239/239 tests, 31 contrôles, 283 fichiers, 0 secret.

## Incrément 0.31.0 — installation et console persistante

- Bootstrap `install/claude-config-ui.sh` : clone, déploiement, GPLMS, console,
  ouverture depuis le répertoire courant.
- Commande `claude-config-ui` : installation à la demande, pont persistant
  réutilisé, projet de référence transmis à la fenêtre.
- README réorganisé autour du démarrage rapide.
- Porte locale : 239/239 tests, 31 contrôles, 283 fichiers, 0 secret.

## Incrément 0.30.2 — cycle de vie idempotent

- `lifecycle.mjs` met à jour une marketplace existante en conservant sa source.
- `install.sh` local ne remplace plus une marketplace GitHub.
- GPLMS 0.1.2 ; porte locale : 234/234 tests.

## Incrément 0.30.1 — compatibilité et distribution

- `core/settings/base.json` rend `ENABLE_TOOL_SEARCH=false` et
  `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS=1` pour l'endpoint DeepSeek.
- Marketplace `claude-config` installable depuis
  `https://github.com/Memnoch9178/claude-config.git` ; testée dans une
  configuration temporaire.
- GPLMS 0.1.1 : contexte `SessionStart` sans nom de projet non fiable et
  écritures `docs` protégées contre les liens symboliques.
- Porte locale : 233/233 tests, 31 contrôles, 281 fichiers, 0 secret.

## Incrément 0.30.0 — plugin GPLMS

- Plugin `gplms` : 5 skills, 4 agents, 5 commandes, hook `SessionStart`.
- Marketplace `claude-config` et manifeste validés par
  `claude plugin validate --strict`.
- CLI sans dépendance : detect, audit, init, status, validate, docs, config,
  project detach, doctor, lifecycle.
- Installation par défaut dans `install/install.sh` et `install.ps1`, avec
  `--no-plugin` / `-NoPlugin`.
- Installation, activation, désactivation, désinstallation et préservation d’un
  projet vérifiées dans un `CLAUDE_CONFIG_DIR` temporaire.
- Limites : moteurs avancés, captures, orchestration, Windows natif et CI
  distante non implémentés ou non exécutés.

## Incrément 0.29.1 — supervision immédiate

- La vue Supervision charge automatiquement l’état du superviseur à l’entrée,
  en mode pont ; le bouton Actualiser reste disponible.
- Capture `docs/assets/ui/supervision.png` et galerie README mise à jour.

## Incrément 0.29.0 — sécurité, intégrité et produit

- M-06/M-07/M-08 : interpréteurs génériques en `ask`, marque
  `secret-scan:allow` limitée aux fixtures/motifs, politique d'échec des hooks
  documentée et testée.
- M-10/M-11/M-13/M-22 : staging, journal, rollback, `--recover`,
  `--restore-all`, `undeploy --restore`, chemins réels vérifiés contre les
  liens symboliques.
- Validation : PowerShell 7.4.6 Linux exécuté, lanceur `--app` testé avec un
  faux navigateur, File System Access détecté sous Chromium headless, workflow
  CI avec `workflow_dispatch` (runs distants en `startup_failure`).
- P2 : catalogue éditable (CRUD JSON validé), vue Supervision et client,
  PWA (manifeste + service worker sans cache de la page à jeton), i18n de la
  coque FR/EN, accessibilité (focus, `aria-current`, piège de focus).

## Incrément 0.28.1 — pont durci, plugins et désinstallation

- `ui/bridge.mjs` : verrou d'action unique, limite de 30 actions/minute,
  annulation `/api/cancel`, nonces CSP par page et journal d'audit JSONL en
  `0600` avec rédaction des options sensibles.
- Actions `smoke`, `undeploy` et gestion des plugins via `claude plugin` ;
  toute écriture exige une confirmation et l'identifiant est validé.
- Manifeste de déploiement unifié autour de `files[]` ; `tools/undeploy.mjs`
  retire uniquement les fichiers listés, refuse la traversée et préserve le
  reste de la cible.
- Installateurs : `--with-cli` / `-WithCli` télécharge le dépôt (git ou
  archive) dans l'installation, y compris si l'UI est déjà à jour.
- Tests : nonces CSP, audit rédigé, action unique, annulation, limiteur,
  désinstallation et téléchargement CLI.

## Incrément 0.28.0 — mode application et pont CLI

- `ui/bridge.mjs` : loopback, jeton injecté, origine contrôlée, actions
  allowlistées, cibles confinées, `--apply` confirmé, aucun shell arbitraire.
- `ui/launch.mjs` : fenêtre Chromium/Chrome/Edge `--app` sans barre d'adresse,
  repli navigateur par défaut.
- Vue Opérations CLI : diagnostic, inventaire, état, validation, secret-scan,
  build UI, rendu JSON et déploiement CLI.
- Installateurs : pont et lanceur avec empreintes SHA-256 et option `--repo`.
- Tests du pont et du lanceur ; capture `operations.png`.

## Incrément 0.27.1 — documentation et reproductibilité

- Build UI indépendant du hash de commit : `--check` reste valide après un
  squash merge.
- README principal, `ui/README.md` et `docs/README.md` enrichis : badges SVG
  locaux, captures Chrome, icônes, liens, ancrages, sections repliables,
  diagrammes Mermaid de séquence, d'état et d'architecture.
- README secondaires : navigation croisée et diagrammes pour agents, hooks,
  outils et schémas.
- Captures dans `docs/assets/ui/`, badges dans `docs/assets/badges/`.

## Incrément 0.27.0 — console web autonome

- SPA mono-fichier `ui/dist/claude-config-ui.html` : zéro backend, zéro réseau,
  CSP stricte, catalogues et moteur embarqués.
- Vues tableau de bord, configuration, artefacts, catalogue, plugins,
  déploiement et maintenance.
- File System Access avec sauvegarde, manifeste, vérification, restauration et
  désinstallation ciblée ; export ZIP pour les navigateurs sans API.
- Installateurs Bash et PowerShell avec contrôle de version, taille et SHA-256,
  mise à jour, conservation de l'ancienne version, nettoyage et désinstallation.
- Tests `tests/ui/` : moteur, archive ZIP, build déterministe, installateurs.
- ADR-0007 et `ui/README.md`.

## Réalisé dans cet incrément

- F-07 : identifiants de sauvegarde uniques (UUID) et test de non-collision.
- F-17 : renouvellement de bail (`Queue.renew`) et heartbeat worker.
- F-18 : verrou avec jeton de propriétaire et libération conditionnelle.
- F-21 : prompt de la commande par défaut sur stdin sur toutes les plateformes.
- F-22/F-23 : jeton superviseur hors URL, TLS obligatoire hors boucle locale.
- Référentiel de maturité (42 domaines, dont `UI` et `GPLMS`), backlog priorisé, matrice de traçabilité.
- Rapports d'audit et de validation de l'incrément.

## Partiel

- F-09 : manifeste enrichi (commit source, architecture, Node, provenance) ;
  validation et écarts autorisés encore absents.
- F-03 : jetons contextualisés par `platform.mjs`/`template.mjs`, mais tous les
  contextes (argv, JSON, Markdown) ne sont pas distingués.

## Ouvert

- F-01, F-02, F-04 : stratégies de fusion et provenance par propriété.
- F-13 à F-16 : contrats d'agents, routage, registre de capacités, évaluation.
- F-19, F-20 : fencing des ressources externes, cycles et propagation d'échec.
- F-24 : observabilité structurée.
- N-01 à N-03, N-05 : arbre de processus, file JSON, RBAC/OIDC,
  Docker/benchmarks/routage.

F-05, F-06, F-08, F-10, F-11, F-12 et F-25 sont réalisés en 0.29.0 (voir
l'incrément ci-dessus).

## Bloqué ou non exécuté

- Windows natif, PowerShell 5.1 et WSL : environnements indisponibles.
  L'installateur PowerShell a toutefois été exécuté sous PowerShell 7.4.6 sur
  Linux (installation, `-Check`, `-Uninstall`, `-WithCli`).
- CI GitHub Actions : workflow actif mais runs en `startup_failure` sans job
  (blocage côté compte/runner).
- Docker : disponible mais aucun image/test exécuté.
- Appels DeepSeek facturables : non exécutés.
- `deploy --apply` et restauration testés sur cibles jetables ; pas sur la
  configuration live.
- Fenêtre `--app` non observée graphiquement ; lanceur testé avec un faux
  navigateur et page servie avec Chrome headless.
- File System Access détecté sous Chromium headless ; sélecteur non automatisé.

## Prochaines actions

1. M-06 à M-08 (P0) : **fait** en 0.29.0.
2. M-09, M-15, M-16, M-20 : fencing externe, fusion par propriété, provenance
   `--explain`, graphe de dépendances.
3. M-17 à M-19 : contrats d'agents, registre des capacités, évaluation continue.
4. M-21, M-23 : observabilité structurée et backend SQLite.
5. Validation réelle Windows/WSL, fenêtre `--app` et CI distante.
6. P2 restant : isolation conteneurisée, routage de modèles, benchmarks,
   registre de plugins/LSP, gouvernance.
2. M-09 à M-11 : fencing externe, déploiement transactionnel, restauration
   complète.
3. M-13, M-23, M-24, M-25 : désinstallation, persistance SQLite, registres
   plugins/LSP.
4. M-26, M-27 : routage des modèles, isolation conteneurisée.
5. Exécuter la CI et les tests Windows dès que disponibles.

## Reprise

Lire `registry.json`, `backlog.md`, ce fichier, puis vérifier `git status` et
relancer `node tools/verify.mjs` avant toute modification.
