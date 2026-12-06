# claude-config-ui

<p align="center">
  <img src="../docs/assets/badges/version.svg" alt="Version 0.36.0" height="28">
  <img src="../docs/assets/badges/tests.svg" alt="258 tests sur 258" height="28">
  <img src="../docs/assets/badges/serverless.svg" alt="Mode statique ou pont local loopback" height="28">
</p>

Console web **mono-fichier** pour administrer la configuration Claude Code
produite par ce référentiel. Elle fonctionne en **mode statique** (`file://`,
sans backend) ou en **mode application** avec un pont CLI local optionnel.

Le fichier `dist/claude-config-ui.html` contient le HTML, le CSS, le JavaScript,
les catalogues et les schémas. En mode statique, il ne fait aucune requête
réseau et la CSP bloque `connect-src`. En mode application, le pont sert la page
sur `127.0.0.1` avec `connect-src 'self'`.

Le catalogue est **éditable en mémoire** (règles, agents, skills, hooks, MCP et
modèles) avec validation JSON, export et réinitialisation ; les modifications
alimentent l’aperçu, l’export ZIP et le déploiement. Le pont sert aussi les
artefacts **PWA** (`manifest.webmanifest`, `sw.js`, `icon.svg`) : l’application
est installable sur `http://127.0.0.1`, sans jamais mettre en cache la page `/`
qui contient le jeton. La coque dispose d’une bascule **FR/EN** et de repères
d’accessibilité (`aria-current`, `aria-live`, focus visible, piège de focus).

<p align="center">
  <a href="../docs/assets/ui/dashboard.png"><img src="../docs/assets/ui/dashboard.png" width="900" alt="Tableau de bord de claude-config-ui"></a>
</p>
<p align="center"><em>Tableau de bord : version, profil, santé, capacités et cible.</em></p>

## Sommaire

- [Installation en une commande](#installation-en-une-commande)
- [Mode application](#mode-application)
- [Fonctionnalités](#fonctionnalités)
- [Gestion des fichiers](#gestion-des-fichiers)
- [Sécurité](#sécurité)
- [Développement](#développement)
- [Architecture](#architecture)
- [Galerie](#galerie)
- [Limites](#limites)
- [Retour au README principal](../README.md)

## Installation en une commande

### Installation complète recommandée

```bash
curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/claude-config-ui.sh | bash
```

Cette commande installe la configuration, GPLMS, la console et la commande
globale `claude-config-ui`. Elle clone le dépôt, déploie vers `~/.claude` et
ouvre la console depuis le répertoire courant.

Depuis un clone Git (fork privé ou hors ligne) :

```bash
R="$HOME/.local/share/claude-config/repo"; if [ -d "$R/.git" ]; then git -C "$R" pull --ff-only || true; else git clone --depth 1 https://github.com/Memnoch9178/claude-config.git "$R"; fi; bash "$R/install/claude-config-ui.sh" --repo-dir "$R"
```

Ensuite, depuis n'importe quel projet :

```bash
cd /chemin/du/projet
claude-config-ui
```

La commande vérifie l'installation, démarre ou réutilise le pont persistant,
ouvre la fenêtre et transmet le répertoire courant comme projet de référence.

### Console seule — Linux, macOS, WSL

```bash
curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.sh | bash
```

### Windows

```powershell
powershell -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.ps1 | iex"
```

Avec options, le script Bash se lance via `bash -s --` ; sous Windows, utiliser
une copie locale avec `-File` :

```bash
curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.sh | bash -s -- --with-cli
```

```powershell
powershell -ExecutionPolicy Bypass -File .\install-ui.ps1 -WithCli
```

L'installateur :

1. télécharge `manifest.json` et `claude-config-ui.html` ;
2. vérifie la **version**, la **taille** et l'empreinte **SHA-256** ;
3. compare avec l'installation existante ;
4. ne réécrit rien si la version est identique (sauf `--force`) ;
5. conserve l'ancienne version avant une mise à jour ;
6. installe le pont, le lanceur et les artefacts PWA (manifeste, service worker, icône) ;
7. télécharge le dépôt CLI si `--with-cli` / `-WithCli` est demandé ;
8. installe un lanceur dans le profil utilisateur ;
9. ouvre la page HTML.

Aucun `sudo`, aucun administrateur, aucun secret, aucune télémétrie.

```mermaid
sequenceDiagram
  autonumber
  actor U as Utilisateur
  participant G as GitHub raw
  participant I as install-ui
  participant B as Navigateur
  U->>G: télécharge le script
  G-->>U: install-ui.sh / .ps1
  U->>I: exécute
  I->>G: manifest + HTML
  G-->>I: version, taille, SHA-256
  I->>I: vérifie et compare
  alt version identique
    I-->>U: déjà installé
  else version différente
    I->>I: sauvegarde puis installe
  end
  I->>B: ouvre file://
  B-->>U: console
```

### Options

| Option | Effet |
|---|---|
| `--check` / `-Check` | Compare installé et distant, sans écrire. |
| `--dry-run` / `-DryRun` | Affiche les actions sans écrire. |
| `--force` / `-Force` | Réinstalle même si la version est identique. |
| `--uninstall` / `-Uninstall` | Retire l'installation et le lanceur. |
| `--clean` / `-Clean` | Retire les anciennes versions conservées. |
| `--no-open` / `-NoOpen` | N'ouvre pas le navigateur. |
| `--ref <ref>` / `-Ref` | Branche ou tag à télécharger. |
| `--base-url <url>` / `-BaseUrl` | Miroir ou base de test. |
| `--from <dir>` / `-From` | Utilise un artefact local (tests). |
| `--repo <dir>` / `-Repo` | Dépôt claude-config pour le pont CLI et le mode application. |
| `--with-cli` / `-WithCli` | Télécharge le dépôt CLI dans l'installation si `--repo` / `-Repo` est absent (git, ou archive). |
| `--yes` / `-Yes` | Mode non interactif pour la désinstallation. |

Emplacements par défaut :

- Linux : `${XDG_DATA_HOME:-$HOME/.local/share}/claude-config-ui` et
  `${XDG_BIN_HOME:-$HOME/.local/bin}/claude-config-ui` ;
- Windows : `%LOCALAPPDATA%\claude-config-ui` et son lanceur `.cmd`.

## Mode application

Le mode application ouvre une **fenêtre dédiée** et donne accès aux commandes
de la CLI par un pont local :

```bash
node ui/launch.mjs --repo /chemin/vers/claude-config
```

Le lanceur démarre `ui/bridge.mjs`, attend `BRIDGE_URL`, puis ouvre
Chromium/Chrome/Edge avec `--app=...` et un profil dédié : pas de menus, pas de
barre d'adresse. Sans navigateur compatible, l'URL est ouverte dans le
navigateur par défaut.

<p align="center">
  <a href="../docs/assets/ui/operations.png"><img src="../docs/assets/ui/operations.png" width="900" alt="Vue Opérations CLI avec pont local"></a>
</p>
<p align="center"><em>Opérations CLI : dépôt, cible, actions allowlistées et sortie terminal.</em></p>

### Actions pilotées

| Action | Effet |
|---|---|
| Diagnostic | `doctor` en lecture seule. |
| Inventaire / État | `lifecycle inventory` / `status`. |
| Validation complète | `verify.mjs` : schémas, tests, secrets. |
| Scan de secrets | `secret-scan.mjs`. |
| Smoke test | `smoke.mjs` en simulation. |
| Rendu JSON | `render.mjs` avec OS/profil/machine. |
| Déploiement CLI | `deploy.mjs --check` ou `--apply` après confirmation. |
| Désinstallation | `undeploy.mjs --apply` depuis le manifeste, après confirmation. |
| Plugins | `claude plugin list/install/update/uninstall/enable/disable` ; écritures confirmées et identifiant validé. |
| Build UI | `build.mjs --check`. |
| Mise à jour UI | `install-ui.sh --force` après confirmation. |

### Sécurité du pont

- Écoute uniquement `127.0.0.1`.
- Jeton aléatoire injecté dans la page, requis en `Authorization: Bearer`.
- Origine contrôlée ; aucune API publique.
- Actions allowlistées, **aucun shell arbitraire**.
- Cible confinée à `HOME`, au dépôt ou au répertoire temporaire.
- `--apply`, `undeploy` et les mutations de plugins exigent une confirmation explicite.
- Une seule action à la fois ; limite de 30 actions par minute ; annulation via `/api/cancel`.
- Nonce CSP aléatoire par page ; journal d'audit JSONL en `0600` avec options sensibles rédigées.
- Les secrets restent hors périmètre ; les revues LLM ne sont pas exposées.

```mermaid
sequenceDiagram
  autonumber
  actor U as Utilisateur
  participant L as launch.mjs
  participant B as bridge.mjs
  participant C as Fenêtre --app
  participant CLI as CLI du dépôt
  U->>L: --repo ...
  L->>B: démarre sur 127.0.0.1
  B-->>L: BRIDGE_URL
  L->>C: --app=URL
  C->>B: GET / (jeton injecté)
  C->>B: POST /api/run + Bearer
  B->>CLI: outils allowlistés
  CLI-->>B: stdout / stderr / code
  B-->>C: JSON
```

## Navigation et interactions

La console est organisée en **sections repliables** dans la barre latérale :

| Section | Vues |
|---|---|
| Pilotage | Tableau de bord |
| Configuration | Configuration, Artefacts |
| Ressources | Catalogue, Plugins |
| Exploitation | Déploiement, Opérations CLI, Supervision |
| Système | Maintenance, À propos |

- **Recherche de navigation** : filtre les sections et les vues sans recharger.
- **Palette `Ctrl K`** : accès clavier à toutes les vues, au thème, à la langue,
  à la cible et à l’actualisation du pont.
- **Drawer mobile** : la barre latérale devient un panneau coulissant avec
  backdrop, fermeture au clic ou via `Échap`.
- **Mouvements** : ouverture de vue, cartes en cascade, fond ambiant, focus et
  transitions de thème ; tout est désactivé sous `prefers-reduced-motion`.
- **État live** : la santé du pont est actualisée silencieusement ; les groupes
  et préférences de thème/langue sont mémorisés localement.
- **Projet de référence** : le répertoire d’appel de `claude-config-ui` est
  affiché et transmis à la fenêtre.

## Fonctionnalités

| Vue | Contenu |
|---|---|
| Tableau de bord | Hero et état en direct, anneau de préparation, version, profil, OS, artefacts, santé, cible, capacités, actions rapides et mise en route. |
| Configuration | Édition des couches base/profil/OS/machine, contexte de poste, fusion, diagnostics, téléchargements. |
| Artefacts | Sélection des hooks, agents, règles, skills, `CLAUDE.md` et `settings.json`, aperçu et export. |
| Catalogue | 17 règles, 16 agents, 2 skills, 5 hooks, 8 serveurs MCP, 2 modèles et 18 placeholders ; CRUD en mémoire, validation JSON, export et réinitialisation. |
| Plugins | 33 plugins (24 actifs, 9 désactivés) et 6 marketplaces, avec dépôt, commandes et configuration. |
| Déploiement | Diff avec la cible, sauvegarde, écriture, vérification, restauration, désinstallation. |
| Opérations CLI | Diagnostic, inventaire, état, validation, secrets, smoke test, rendu, déploiement, désinstallation, plugins et mise à jour via le pont. |
| Supervision | Santé, file, modèles, MCP et sauvegardes du superviseur en lecture seule via le pont ; URL et jeton en environnement. |
| Maintenance | Manifeste, contrôle SHA-256, sauvegardes, nettoyage, diagnostic exportable. |
| À propos | Installation, sécurité, options et capacités du navigateur. |

La version 0.35 ajoute une navigation par **sous-sections** (Réglages/Sorties,
Référentiel/Écosystème, Livraison/Contrôle, Entretien/Informations), des routes
récentes, des compteurs par item et un défilement interne qui garde le pied de
barre visible. Le tableau de bord réunit un état en direct, un anneau de
préparation, des actions rapides et une checklist de mise en route. Les
raccourcis `?`, `r`, `t`, `l` et les séquences `g d`, `g c`, `g a`, `g p`,
`g o`, `g s`, `g m` complètent la palette `Ctrl K`. La densité, le thème et la
langue sont persistants ; le diagnostic est copiable et exportable en JSON sans
secret.

## Gestion des fichiers

### Navigateurs Chromium (Chrome, Edge, Brave, Chromium)

L'API **File System Access** permet de choisir un dossier cible et de :

- lire les fichiers existants ;
- calculer un diff avant écriture ;
- sauvegarder les fichiers remplacés sous `claude-config-backups/<horodatage>/` ;
- écrire `settings.json`, `CLAUDE.md`, les hooks, agents, règles et skills ;
- écrire `settings.deploy-manifest.json` ;
- vérifier les empreintes ;
- restaurer une sauvegarde ;
- retirer un fichier ciblé avec sauvegarde et mise à jour du manifeste ;
- désinstaller uniquement les fichiers listés dans le manifeste.

Le déploiement direct refuse un OS cible différent du poste et un nom de dossier
qui ne correspond pas au dernier segment de `CLAUDE_DIR`. Ces garde-fous
reprennent ceux de `tools/deploy.mjs`.

La page ne peut pas exécuter de commande shell. Les opérations qui exigent
l'élévation, Docker, les services ou l'installation de Claude Code restent du
ressort de la CLI.

### Firefox et navigateurs sans File System Access

Le mode **export** reste disponible :

- génération d'un ZIP contenant les artefacts, `settings.deploy-manifest.json`,
  `deploy.sh` et `README-DEPLOY.md` ;
- téléchargement individuel de chaque fichier ;
- inspection complète des couches et des catalogues.

Pour le déploiement direct, ouvrir la page dans Chromium/Edge ou utiliser
`tools/deploy.mjs`.

```mermaid
stateDiagram-v2
  [*] --> SansCible
  SansCible --> CibleChoisie: showDirectoryPicker
  CibleChoisie --> Diff: lecture + comparaison
  Diff --> Sauvegarde: Appliquer
  Sauvegarde --> Ecriture: sauvegardes
  Ecriture --> Verification: manifeste + SHA-256
  Verification --> CibleChoisie: actualiser
  Verification --> Restauration: backup
  Restauration --> CibleChoisie
  Verification --> Desinstallation: fichier ciblé ou manifeste
  Desinstallation --> [*]
```

## Sécurité

- CSP : `default-src 'none'`, `connect-src 'none'`, `object-src 'none'`.
- Aucun appel réseau, aucun CDN, aucune police distante, aucune télémétrie.
- Les catalogues et schémas sont figés au build.
- Les chemins de déploiement sont normalisés ; `..`, chemins absolus et lecteurs
  Windows sont refusés.
- La désinstallation ne touche que les fichiers du manifeste.
- Les champs de contexte refusent les noms et motifs de secrets connus.
- Les secrets ne sont ni lus, ni stockés, ni journalisés.
- L'installateur vérifie la taille et le SHA-256 avant écriture.

## Développement

```bash
# Construire l'artefact et le manifeste
node ui/build.mjs

# Vérifier que ui/dist correspond aux sources
node ui/build.mjs --check

# Construire puis ouvrir
node ui/build.mjs --open

# Tests du moteur, de l'archive, du build et des installateurs
node --test tests/ui/*.test.mjs
```

Le build est déterministe : le HTML ne dépend pas de l'heure. Le manifeste
contient `version`, `bytes`, `sha256`, `entry`, `builtAt` et le commit source.

## Architecture

```mermaid
flowchart LR
  SRC["ui/src"] --> BUILD["ui/build.mjs"]
  BUILD --> HTML["claude-config-ui.html"]
  BUILD --> MAN["manifest.json"]
  HTML --> FS["File System Access"]
  HTML --> ZIP["Export ZIP"]
  HTML --> CAT["Catalogues embarqués"]
  FS --> TARGET["~/.claude ou cible choisie"]
  ZIP --> TARGET
  LAUNCH["ui/launch.mjs"] --> BRIDGE["ui/bridge.mjs"]
  BRIDGE --> CLI["CLI du dépôt"]
  BRIDGE --> APP["Fenêtre --app"]
  APP --> HTML
```

```text
ui/
├── build.mjs              # génère le fichier unique et le manifeste
├── bridge.mjs             # pont local loopback vers la CLI
├── launch.mjs             # lanceur Chromium/Edge --app
├── src/
│   ├── index.html         # template avec placeholders CSS/data/JS
│   ├── styles.css         # design system clair/sombre, responsive
│   ├── engine.mjs         # fusion, placeholders, validation, manifeste
│   ├── zip.mjs            # écriture ZIP "stored" sans dépendance
│   ├── app.js             # SPA, routes, FS Access, déploiement
│   └── data/plugins.json  # snapshot local des plugins/marketplaces
└── dist/
    ├── claude-config-ui.html
    └── manifest.json
```

## Galerie

<p align="center">
  <a href="../docs/assets/ui/config.png"><img src="../docs/assets/ui/config.png" width="49%" alt="Configuration des couches"></a>
  <a href="../docs/assets/ui/plugins.png"><img src="../docs/assets/ui/plugins.png" width="49%" alt="Plugins et marketplaces"></a>
</p>
<p align="center">
  <a href="../docs/assets/ui/operations.png"><img src="../docs/assets/ui/operations.png" width="72%" alt="Opérations CLI"></a>
</p>
<p align="center">
  <a href="../docs/assets/ui/supervision.png"><img src="../docs/assets/ui/supervision.png" width="72%" alt="Supervision : santé, file, modèles et MCP"></a>
</p>

<details>
<summary><strong>Voir le déploiement, la sécurité et la vue mobile</strong></summary>

<p align="center">
  <a href="../docs/assets/ui/deploy.png"><img src="../docs/assets/ui/deploy.png" width="49%" alt="Diff de déploiement"></a>
  <a href="../docs/assets/ui/about.png"><img src="../docs/assets/ui/about.png" width="49%" alt="Sécurité et installation"></a>
</p>
<p align="center">
  <img src="../docs/assets/ui/mobile.png" width="340" alt="Vue mobile">
</p>

</details>

## Limites

- Les plugins sont documentés depuis un instantané local en mode statique ; en
  mode application, leur gestion passe par `claude plugin`, avec confirmation.
- Le déploiement direct dépend du navigateur et de la permission utilisateur.
- L'installateur PowerShell a été exécuté sous PowerShell 7.4.6 sur Linux
  (installation, `-Check`, `-Uninstall`, `-WithCli`), pas sous Windows
  PowerShell 5.1 ni sur un hôte Windows.
- Les manifestes UI et CLI partagent `files[]` (chemin, type, taille, SHA-256) ;
  `tools/undeploy.mjs` lit les deux. Le manifeste CLI conserve la provenance
  détaillée (commit, architecture, Node) absente du manifeste UI.
- L'UI ne remplace pas `node tools/verify.mjs` : les schémas, tests et scans de
  secrets restent la porte de référence.
- Le mode application exige un dépôt claude-config accessible pour le pont ; le
  mode statique reste utilisable sans dépôt.
- L'ouverture graphique `--app` n'a pas été observée dans une session sans
  affichage ; le lanceur est testé avec un faux navigateur (arguments `--app`,
  `--window-size`, `--user-data-dir`), le pont et la page avec Chrome headless.
- File System Access est détecté sous Chromium headless ; le sélecteur de
  dossier et l'écriture directe ne sont pas automatisés de bout en bout.

---

[← README principal](../README.md) · [ADR-0007](../docs/adr/ADR-0007-interface-web-autonome.md) · [Guide de déploiement](../docs/runbooks/deploy.md)
