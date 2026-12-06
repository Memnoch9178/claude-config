# claude-config

> **Référentiel d'ingénierie de la configuration globale Claude Code.**
> Une configuration versionnée, générée, déployée, vérifiée et documentée —
> plutôt qu'un `~/.claude` édité à la main.

**Windows · Linux · WSL · DeepSeek**

<p align="center">
  <img src="docs/assets/badges/version.svg" alt="Version 0.36.2" height="28">
  <img src="docs/assets/badges/tests.svg" alt="259 tests sur 259" height="28">
  <img src="docs/assets/badges/platforms.svg" alt="Linux, Windows, WSL" height="28">
  <img src="docs/assets/badges/maturity.svg" alt="43 domaines de maturité, GPLMS M2" height="28">
  <img src="docs/assets/badges/serverless.svg" alt="Mode statique ou pont local loopback" height="28">
</p>

<p align="center">
  <a href="docs/assets/ui/dashboard.png"><img src="docs/assets/ui/dashboard.png" width="920" alt="Tableau de bord de la console claude-config-ui"></a>
</p>
<p align="center"><em>Mode statique sans backend, ou application locale avec pont CLI sur loopback.</em></p>

| Fiche d'identité | Valeur |
|---|---|
| **Version** | **v0.36.2** |
| **Validation locale** | **259/259 tests**, 31 contrôles de schémas, 299 fichiers, 0 secret |
| **Fournisseur** | DeepSeek — `deepseek-flash`, `deepseek-v4-pro` |
| **Plateformes** | Linux testé ; Windows et WSL préparés, **non exécutés** |
| **Maturité** | 43 domaines : 1 M4, 16 M3, 14 M2, 9 M1, 3 M0 — **aucun M5/M6** |
| **Licence** | Non déclarée dans le dépôt ; chaque composant tiers conserve sa licence |

## Démarrage rapide

### 1. Installer claude-config et la console en une commande

Linux, macOS et WSL. Le bootstrap est téléchargé depuis le dépôt public, puis
exécuté ; il clone le dépôt, déploie la configuration vers `~/.claude`, installe
GPLMS et headless-browser depuis la marketplace GitHub, installe la console et
ouvre la fenêtre graphique depuis le répertoire courant.

```bash
curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/claude-config-ui.sh | bash
```

Variantes utiles :

```bash
# Choisir la cible
curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/claude-config-ui.sh | \
  bash -s -- --target "$HOME/.claude"

# Installer sans plugins, sans ouvrir la fenêtre, ou simuler
curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/claude-config-ui.sh | \
  bash -s -- --no-plugin
curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/claude-config-ui.sh | \
  bash -s -- --no-open
curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/claude-config-ui.sh | \
  bash -s -- --dry-run
```

Depuis un clone Git (fork privé ou installation hors ligne), exécuter
directement le bootstrap du clone :

```bash
R="$HOME/.local/share/claude-config/repo"; if [ -d "$R/.git" ]; then git -C "$R" pull --ff-only || true; else git clone --depth 1 https://github.com/Memnoch9178/claude-config.git "$R"; fi; bash "$R/install/claude-config-ui.sh" --repo-dir "$R"
```

Prérequis : `bash`, `git`, Node.js 24, `python3` et Claude Code dans le `PATH`.
Le bootstrap n'utilise ni `sudo` ni secret et sauvegarde la configuration
existante avant déploiement. Windows : les scripts `install/install.ps1` et
`install/install-ui.ps1` restent disponibles ; la commande globale n'a pas été
exécutée sur Windows dans cette validation.

### 2. Ouvrir la console depuis n'importe quel projet

```bash
cd /chemin/du/projet
claude-config-ui
```

La commande :

1. vérifie que la console est installée ; sinon elle télécharge et installe
   l'artefact ;
2. vérifie qu'un pont local est démarré ; sinon elle le démarre en arrière-plan ;
3. réutilise le pont existant lors des ouvertures suivantes ;
4. ouvre une fenêtre Chromium/Chrome/Edge en mode `--app` ;
5. transmet le **répertoire courant** comme projet de référence.

Le projet de référence est affiché dans le tableau de bord et la vue
Opérations. Il ne remplace pas la cible de configuration (`~/.claude` par
défaut) : il sert de contexte de travail à la session graphique.

Si `~/.local/bin` n'est pas dans le `PATH`, l'installateur le signale :

```bash
export PATH="$HOME/.local/bin:$PATH"
```

### 3. Configurer

Dans la console, la vue **Configuration** permet d'éditer les couches
`base` / profil / OS / machine, de prévisualiser la fusion et de déployer vers
la cible. La vue **Opérations** exécute les commandes allowlistées du dépôt.

En CLI, les mêmes opérations restent disponibles :

```bash
node tools/render.mjs --os linux --profile developer --out /tmp/settings.json
node tools/deploy.mjs --os linux --profile developer --target "$HOME/.claude" --check
node tools/deploy.mjs --os linux --profile developer --target "$HOME/.claude" --apply \
  --with-hooks --with-agents --with-claude-md --with-rules --with-skills
```

Les options de compatibilité DeepSeek (`ENABLE_TOOL_SEARCH=false` et
`CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS=1`) sont rendues par défaut par
`core/settings/base.json`.

### 4. Vérifier et relancer

```bash
claude-config-ui        # ouvre ou réutilise le pont et la fenêtre
node tools/verify.mjs   # schémas, tests et secrets
node tools/doctor.mjs --repo "$PWD" --target "$HOME/.claude"
```

L'état du pont persistant est conservé dans
`${XDG_STATE_HOME:-$HOME/.local/state}/claude-config-ui/bridge.json`
(PID, port, URL, projet, cible). La fermeture de la fenêtre ne supprime ni la
configuration ni les projets.

> **Nouveau — console web et mode application.** Une page HTML unique pour
> configurer, générer, inspecter, déployer et désinstaller les artefacts ; en
> mode application, une fenêtre Chromium/Edge sans barre d’adresse pilote la CLI
> via un pont local. [§17](#17-interface-web-autonome).

`claude-config` est la source de vérité versionnée de la configuration Claude Code
d'un poste : réglages, instructions globales (`CLAUDE.md`), règles, hooks, agents,
skills, serveurs MCP et catalogue de modèles. Le dépôt **génère**, **déploie**,
**vérifie** et **diagnostique** ces artefacts ; `~/.claude` est un produit dérivé,
jamais édité à la main hors procédure.

| ✅ Ce que le dépôt fait | ⛔ Ce qu'il ne fait pas |
|---|---|
| Génère `settings.json` et `CLAUDE.md` depuis quatre couches déterministes | Ne remplace pas Claude Code |
| Déploie les hooks, agents, règles et skills avec sauvegarde et manifeste | N'est pas un coffre de secrets |
| Diagnostique le poste et la cible en lecture seule | N'est pas un plan de contrôle distribué de production |
| Fournit un orchestrateur local et un superviseur en lecture seule | Ne prétend pas à une qualification M5/M6 |

### Parcours de lecture

| Vous voulez… | Lire… |
|---|---|
| Installer, lancer et ouvrir la console | [Démarrage rapide](#démarrage-rapide) |
| Comprendre le projet en cinq minutes | [§1 Aperçu](#1-aperçu) et [§3 Architecture](#3-architecture) |
| Installer la configuration | [§7 Installation](#7-installation) |
| Configurer DeepSeek ou les permissions | [§8 Configuration](#8-configuration) |
| Utiliser les commandes au quotidien | [§9 Commandes](#9-utilisation-et-commandes) et [§10 Exemples](#10-exemples) |
| Utiliser la console graphique | [§17 Interface web autonome](#17-interface-web-autonome) |
| Comprendre un agent, un hook, un plugin | [§6 Catalogues](#6-catalogues) |
| Auditer la qualité et les limites | [§11 Validation](#11-validation-et-tests), [§12 Sécurité](#12-sécurité), [§13 Maturité](#13-maturité-limites-et-feuille-de-route) |
| Réparer un problème | [§14 Dépannage](#14-dépannage) |

### Légende

| Symbole | Sens |
|---|---|
| ✅ | Actif ou vérifié dans la validation courante |
| ⏸️ | Désactivé ou non installé, avec la raison documentée |
| 🧪 | Préparé mais non exécuté sur la plateforme réelle |
| ⚠️ | Limite connue, risque résiduel ou dette suivie |

## Sommaire

- [Démarrage rapide](#démarrage-rapide)
- [1. Aperçu](#1-aperçu)
- [2. Fonctionnalités](#2-fonctionnalités)
- [3. Architecture](#3-architecture)
- [4. Structure du dépôt](#4-structure-du-dépôt)
- [5. Fonctionnement](#5-fonctionnement)
- [6. Catalogues](#6-catalogues)
  - [6.1 Règles (17 modules)](#61-règles-17-modules)
  - [6.2 Agents (16 définitions)](#62-agents-16-définitions)
  - [6.3 Skills versionnés (2)](#63-skills-versionnés-2)
  - [6.4 Hooks et garde-fous (5)](#64-hooks-et-garde-fous-5)
  - [6.5 Serveurs MCP (8)](#65-serveurs-mcp-8)
  - [6.6 Modèles (2)](#66-modèles-2)
  - [6.7 Plugins (33 entrées)](#67-plugins-33-entrées)
  - [6.8 Marketplaces (6 dépôts)](#68-marketplaces-6-dépôts)
- [7. Installation](#7-installation)
- [8. Configuration](#8-configuration)
- [9. Utilisation et commandes](#9-utilisation-et-commandes)
- [10. Exemples](#10-exemples)
- [11. Validation et tests](#11-validation-et-tests)
- [12. Sécurité](#12-sécurité)
- [13. Maturité, limites et feuille de route](#13-maturité-limites-et-feuille-de-route)
- [14. Dépannage](#14-dépannage)
- [15. Documentation](#15-documentation)
- [16. Contribuer](#16-contribuer)
- [17. Interface web autonome](#17-interface-web-autonome)
- [18. État, licences et provenance](#18-état-licences-et-provenance)
- [19. Plugin GPLMS](#19-plugin-gplms)
- [20. Plugin headless-browser](#20-plugin-headless-browser)
- [Annexe A — FAQ](#annexe-a-faq)
- [Annexe B — Glossaire](#annexe-b-glossaire)

---

## 1. Aperçu

Le dépôt administre quatre couches de configuration qui sont fusionnées de façon
déterministe :

```
core/settings/base.json
  → core/settings/profiles/<profil>.json
    → os/<os>/settings.fragment.json
      → machines/<machine>.json        (facultatif)
```

Le rendu résout ensuite les jetons `{{NOM}}` avec le contexte réel du poste
(OS, HOME, `CLAUDE_CONFIG_DIR`, racine du dépôt, exécutables, etc.). Un jeton non
résolu fait échouer le rendu : aucun artefact ne part avec un chemin invalide.
Le déploiement sauvegarde, écrit de façon atomique, produit un manifeste
SHA-256, vérifie la dérive et peut restaurer.

**Public visé :** propriétaire d'un poste Claude Code utilisant DeepSeek, qui veut
une configuration reproductible, testée, portable et réversible plutôt qu'un
`~/.claude` édité à la main.

---

## 2. Fonctionnalités

- **Configuration multicouche** : base, profils, fragments OS, surcharges machine,
  avec `$overrides` obligatoire pour modifier un scalaire.
- **Rendu déterministe** : mêmes entrées → même sortie ; conflit ou jeton non
  résolu → échec explicite, jamais de valeur silencieuse.
- **Déploiement vérifiable** : sauvegarde horodatée + UUID, écriture atomique,
  manifeste (version, commit source, architecture, Node, empreintes, provenance),
  `--check` de dérive, `--restore`.
- **Artefacts gérés** : `settings.json`, `CLAUDE.md`, règles, hooks, agents,
  skills, MCP, catalogue de modèles.
- **Portabilité** : résolution Linux/WSL/Windows, XDG, chemins avec espaces,
  placeholders, refus des chemins utilisateur codés en dur.
- **Cycle de vie unifié** : `tools/lifecycle.mjs` délègue à `render`, `deploy`,
  `verify`, `doctor`, `mem-backup` et `secret-scan` sans dupliquer leur logique.
- **Diagnostic** : `doctor` en lecture seule, 18 contrôles, sortie humaine ou
  JSON, codes 0/1/2.
- **Installateurs** : Bash (Linux/WSL/Git Bash) et PowerShell (Windows), simulation
  par défaut, `--apply` explicite, sans `sudo`, sans push.
- **Garde-fous** : 5 hooks (checkpoint, édition par script, publication, secrets,
  motifs partagés), permissions `acceptEdits`, scan de secrets.
- **Orchestrateur local L2** : file JSON, priorités, dépendances, fencing, bail,
  renouvellement, heartbeat, verrou avec preuve de propriétaire, worker avec
  timeout et prompt par stdin.
- **Superviseur lecture seule** : santé, file, modèles, MCP, sauvegardes ; jeton
  en en-tête, TLS obligatoire hors boucle locale.
- **Qualité** : 259 tests, 31 contrôles de schémas, 0 secret ; matrice CI
  Ubuntu/Windows déclarée, workflow actif mais runs en `startup_failure`
  (aucun job) côté compte ; la porte locale reste la référence.
- **Interface web autonome** : SPA mono-fichier, configuration, catalogues,
  artefacts, déploiement, sauvegarde, restauration et désinstallation ; mode
  direct File System Access, export ZIP, ou mode application avec pont CLI local.
- **Mode application** : fenêtre Chromium/Edge `--app` sans menus ni barre
  d’adresse, lanceur et pont loopback allowlisté vers la CLI.
- **Catalogue éditable** : ajout, modification et suppression des règles,
  agents, skills, hooks, serveurs MCP et modèles en mémoire, pris en compte
  dans l’aperçu, l’export et le déploiement.
- **Supervision** : vue lecture seule du superviseur (santé, file, modèles,
  MCP, sauvegardes) via le pont ; URL et jeton restent dans l’environnement.
- **PWA, i18n et accessibilité** : manifeste et service worker servis par le
  pont, bascule FR/EN de la coque, `aria-current`, focus visible et piège de
  focus dans les modales.
- **Compatibilité DeepSeek** : `ENABLE_TOOL_SEARCH=false` et
  `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS=1` sont rendus par défaut pour éviter
  les rejets `tool_definition` / `tool_reference` de l'endpoint DeepSeek.
- **Plugins GPLMS et headless-browser** : cycle de vie de projet d'un côté,
  navigateur Chrome/Chromium local piloté par CDP de l'autre ; les deux sont
  installés par défaut. Voir [§19](#19-plugin-gplms) et
  [§20](#20-plugin-headless-browser).
- **Gouvernance** : ADR, registre de suivi, référentiel de maturité, backlog,
  matrice de traçabilité, rapports d'audit et de validation.

---

## 3. Architecture

```mermaid
flowchart TB
  subgraph Sources["Sources versionnées"]
    B["core/settings/base.json"]
    P["profiles/*.json"]
    O["os/*/settings.fragment.json"]
    M["machines/*.json"]
    CM["core/CLAUDE.md + fragments"]
    A["agents, rules, skills, hooks, MCP"]
  end

  subgraph Engine["Moteur local"]
    PF["tools/lib/platform.mjs<br/>contexte poste"]
    TPL["tools/lib/template.mjs<br/>jetons {{NOM}}"]
    R["tools/render.mjs<br/>fusion + rendu"]
    D["tools/deploy.mjs<br/>sauvegarde + écriture + manifeste"]
    LC["tools/lifecycle.mjs<br/>interface unique"]
    V["tools/verify.mjs<br/>schémas + tests + secrets"]
    DOC["tools/doctor.mjs<br/>18 contrôles lecture seule"]
  end

  subgraph Target["Cible"]
    C["~/.claude ou CLAUDE_CONFIG_DIR"]
  end

  subgraph Ops["Exploitation"]
    I["install/install.sh<br/>install/install.ps1"]
    Q["tools/orchestrator<br/>queue, worker, lock, CLI"]
    S["tools/supervisor/server.mjs<br/>lecture seule, jeton, TLS"]
    MB["tools/mem-backup.mjs"]
  end

  B --> R
  P --> R
  O --> R
  M --> R
  PF --> R
  TPL --> R
  R --> D
  CM --> D
  A --> D
  D --> C
  I --> LC
  LC --> R
  LC --> D
  LC --> V
  LC --> DOC
  LC --> MB
  DOC --> C
  Q --> C
  S --> C
```

### Composants principaux

| Composant | Responsabilité |
|---|---|
| `tools/render.mjs` | Fusionne les quatre couches, résout les jetons, produit `settings.json` et les fragments de `CLAUDE.md`. |
| `tools/deploy.mjs` | Sauvegarde, écrit atomiquement, déploie les artefacts demandés, produit le manifeste, vérifie la dérive, restaure. |
| `tools/lifecycle.mjs` | Interface unique (`doctor`, `inventory`, `status`, `validate`, `render`, `deploy`, `backup`, `restore`, `secret-scan`). |
| `tools/doctor.mjs` | Diagnostic en lecture seule de l'environnement et de la cible. |
| `tools/verify.mjs` | Porte locale : schémas, tous les tests, scan de secrets. |
| `tools/privilege-audit.mjs` | Audit des règles génériques, agents en bypass, hooks dynamiques, commandes Bash et MCP non vérifiés. |
| `tools/lib/platform.mjs` | Contexte du poste : OS, architecture, HOME, `CLAUDE_CONFIG_DIR`, racines, exécutables. |
| `tools/lib/template.mjs` | Substitution stricte des jetons `{{NOM}}`. |
| `tools/lib/environment.mjs` | Résolution pure des chemins et exécutables pour le diagnostic et les tests. |
| `tools/lib/checks.mjs` | Évaluations pures du diagnostic. |
| `tools/orchestrator/` | File, verrou, worker et CLI d'orchestration locale L2. |
| `tools/supervisor/server.mjs` | Console/API lecture seule, jeton en en-tête, TLS hors boucle locale. |
| `install/` | Installateurs Bash et PowerShell délégant au cycle de vie. |
| `core/` | Sources communes : réglages, règles, hooks, agents, skills, MCP, modèles. |
| `os/`, `machines/` | Fragments système et surcharges machine. |
| `tests/` | Suites unitaires, intégration, contrats, portabilité, sécurité. |
| `docs/` | ADR, guides, runbooks, suivi, maturité, rapports. |

---

## 4. Structure du dépôt

```text
claude-config/
├── core/
│   ├── settings/           base.json, profils, schémas
│   ├── rules/              16 modules de règles
│   ├── hooks/              5 hooks + motifs partagés
│   ├── agents/             16 définitions + schéma CT-02
│   ├── skills/             task-observer, graphify
│   ├── mcp/                registre + schéma CT-03
│   ├── models/             catalogue + schéma CT-04
│   └── CLAUDE.md           instructions globales templatées
├── os/
│   ├── linux/              fragment settings + fragment CLAUDE.md
│   └── windows/            fragment settings + fragment CLAUDE.md
├── machines/               surcharges par poste (jamais de secret)
├── install/                install.sh, install.ps1
├── tools/
│   ├── render.mjs, deploy.mjs, verify.mjs, doctor.mjs, lifecycle.mjs
│   ├── secret-scan.mjs, mem-backup.mjs, models.mjs, smoke.mjs
│   ├── lib/                platform, template, environment, checks
│   ├── orchestrator/       queue, lock, worker, cli
│   └── supervisor/         serveur lecture seule
├── tests/                  schémas, rendu, déploiement, hooks, agents,
│                           orchestrateurs, superviseur, outils, portabilité
├── docs/
│   ├── adr/                ADR-0001 à ADR-0006
│   ├── guides/             installation, cycle de vie, diagnostic, DeepSeek
│   ├── runbooks/           isolation, déploiement
│   ├── maturity/           registre, backlog, traçabilité, progression
│   ├── reports/            audit, validation, intégration, conformité
│   └── tracking/           registre de suivi
├── .github/workflows/      CI matrice Ubuntu/Windows (inactive côté compte)
├── manifest.json           version, fournisseur, chemins, schémas
├── VERSION                 version courante
└── CHANGELOG.md
```

---

## 5. Fonctionnement

### 5.1 Fusion de configuration

```mermaid
flowchart LR
  Base["base.json"] --> Merge["Fusion déterministe"]
  Profile["profil"] --> Merge
  OS["fragment OS"] --> Merge
  Machine["surcharge machine"] --> Merge
  Merge --> Tokens["Résolution {{NOM}}"]
  Tokens --> Settings["settings.json"]
  Tokens --> Claude["CLAUDE.md"]
  Settings --> Deploy["deploy.mjs"]
  Claude --> Deploy
  Deploy --> Disk["cible ~/.claude"]
```

Règles de fusion :

| Cas | Comportement |
|---|---|
| Objets | Fusion profonde |
| Listes de chaînes (`allow`, `deny`, `ask`, `additionalDirectories`) | Union dédoublonnée, ordre base → machine |
| Listes de hooks (`hooks.<événement>`) | Concaténation des groupes entre couches |
| Autres listes | Remplacement, soumis à `$overrides` |
| Scalaire modifié par une couche supérieure | Accepté seulement si le chemin est déclaré dans `$overrides` |
| `null` déclaré dans `$overrides` | Suppression de la clé |
| Clés commençant par `$` | Métadonnées, retirées de la sortie |
| Conflit non déclaré | Échec explicite, code 1 ou 2 |

### 5.2 Rendu et déploiement

1. Résolution du contexte de poste (`platform.mjs`).
2. Fusion base → profil → OS → machine.
3. Résolution stricte des jetons (`template.mjs`).
4. Chargement des artefacts demandés (`--with-*`).
5. Refus d'un OS différent du poste et d'une cible incohérente avec `CLAUDE_DIR`.
6. Simulation par défaut ; `--apply` pour écrire.
7. Sauvegarde de chaque cible existante, écriture atomique.
8. Manifeste `settings.deploy-manifest.json` avec empreintes et provenance.
9. `--check` compare octet à octet et sort en code 1 en cas de dérive.

### 5.3 Placeholders disponibles

Les 18 jetons résolus au rendu sont définis dans `tools/lib/platform.mjs` :

| Jeton | Usage |
|---|---|
| `{{OS}}` | `windows` ou `linux` |
| `{{ARCH}}` | architecture du poste |
| `{{HOME}}` | répertoire personnel |
| `{{CLAUDE_DIR}}` | répertoire de configuration Claude (`CLAUDE_CONFIG_DIR` ou `~/.claude`) |
| `{{REPO_ROOT}}` | racine du référentiel |
| `{{PROJECTS_ROOT}}` | racine des projets (`CLAUDE_PROJECTS_ROOT` ou HOME) |
| `{{TEMP}}` | répertoire temporaire |
| `{{NODE_EXE}}` | exécutable Node |
| `{{PYTHON}}` | interpréteur Python |
| `{{BASH_EXE}}` | exécutable Bash |
| `{{BASH_ENV_PREFIX}}` | préfixe d'environnement Bash |
| `{{WORKSPACE}}` | espace de travail |
| `{{WORKSPACE_BASH}}` | espace de travail au format Bash |
| `{{CLAUDE_DIR_BASH}}` | `CLAUDE_DIR` au format Bash |
| `{{PROJECTS_ROOT_BASH}}` | racine des projets au format Bash |
| `{{PATH_SEP}}` | séparateur de chemin natif |
| `{{PATH_LIST_SEP}}` | séparateur de liste de chemins |
| `{{OS_FRAGMENT}}` | fragment `CLAUDE.md` de l'OS |

### 5.4 Profils

| Profil | Mode de permissions | Particularités |
|---|---|---|
| `minimal` | `manual` | Confirmation fréquente, aucune surcharge de lecture/écriture. |
| `developer` | hérite de `acceptEdits` (base) | Profil par défaut des installateurs. |
| `autonomous` | hérite de `acceptEdits` | `blockReadsOutsideWorkingDirectories` et `blockWritesOutsideWorkingDirectories`. |

Le mode `acceptEdits` n'est pas une autorisation générale d'exécuter n'importe
quelle commande : les listes `allow`/`ask`/`deny` restent applicables.

### 5.5 Hooks et garde-fous

| Hook | Événement | Rôle |
|---|---|---|
| `checkpoint-gate.mjs` | `SessionStart`, `PreToolUse` | Exige une ligne de décision avant la première édition source d'une session. |
| `no-script-edit.mjs` | `PreToolUse` | Refuse l'édition de sources par `sed -i`, redirection, `node -e`, `python -c`. |
| `publish-gate.mjs` | `PreToolUse` | Demande validation avant publication de paquets/conteneurs, déploiement, opérations destructives ; `git` et `gh` sont explicitement hors gate. |
| `secret-scan.mjs` | `PreToolUse` | Refuse l'écriture d'une valeur ressemblant à un secret. |
| `secret-patterns.mjs` | — | Motifs partagés par le hook et `tools/secret-scan.mjs`. |

Ils sont enregistrés dans `core/settings/base.json` avec `{{NODE_EXE}}` et
`{{CLAUDE_DIR}}`, résolus au rendu, puis copiés par `deploy --with-hooks`.
Le détail des déclencheurs, des décisions et des limites est en
[§6.4](#64-hooks-et-garde-fous-5).

---

## 6. Catalogues

### 6.1 Règles (17 modules)

Le référentiel contient **17 modules** : **6 règles communes** chargées en
permanence et **11 règles spécialisées** chargées selon les chemins touchés.
Chaque module se termine par un **pré-vol avant livraison** : la liste des
preuves à fournir dans le changement.

```mermaid
flowchart LR
  F["Fichier modifié"] --> C{"Type de fichier ?"}
  C -->|"toujours"| COMMON["6 règles communes"]
  C -->|".tsx .jsx .vue .css"| FE["frontend"]
  C -->|".cs .xaml .cpp .qml"| DE["desktop"]
  C -->|"Dockerfile compose"| DK["docker"]
  C -->|".sh .service /etc"| LX["linux"]
  C -->|".ps1 .cmd .bat .reg"| WIN["windows"]
  C -->|".swift .plist .xcodeproj"| MAC["macos"]
  C -->|".kt .dart android ios"| MOB["mobile"]
  C -->|".html .md .mdx sitemap"| SEO["seo"]
  C -->|".ipynb prompts evals rag"| AI["ai"]
  C -->|".mcp.json mcp-server"| MCP["mcp"]
  C -->|"URL web capture DOM"| BR["browser"]
```

#### Règles communes

| Module | Description détaillée | Pré-vol / preuve |
|---|---|---|
| `architecture.md` | Sépare domaine, application et infrastructure ; les dépendances pointent vers le domaine. Impose des interfaces explicites, pas de cycle, pas de refactorisation mélangée à un changement fonctionnel, une ADR pour toute décision non évidente. Couvre aussi l'inventaire d'impact des producteurs, les contrats de routine SQL, le fencing des leases et l'audit après remplacement d'état. | Modules touchés cartographiés, cycles et dépendances inversées vérifiés, frontières et contrats respectés, éléments non vérifiés nommés. |
| `dependencies.md` | Préfère la bibliothèque standard ou une dépendance déjà présente. Exige provenance, licence, release, mainteneurs et vulnérabilités avant ajout ; versions épinglées et lockfile commité ; scripts d'installation inspectés ; audit après mise à jour ; suppression des dépendances inutilisées. | Lockfile à jour, audit exécuté ou outil absent déclaré, licences vérifiées, nouvelle dépendance justifiée, doublons signalés. |
| `documentation.md` | La documentation évolue dans le même changement que le code. README, API publique, ADR, changelog, configuration et exemples sont concernés. Une commande affichée doit fonctionner ou être marquée « non vérifiée » ; aucun secret ni donnée personnelle. | Comportements modifiés documentés, commandes exécutées ou marquées non vérifiées, aucune référence morte. |
| `performance.md` | Mesurer avant d'optimiser, nommer métrique, baseline et cible. Supprimer d'abord le travail inutile (N+1, recalculs, sérialisations), borner la mémoire, documenter toute stratégie de cache et son invalidation, limiter la concurrence des I/O, paginer les API, indexer après `EXPLAIN`. | Baseline et après mesurés avec la même méthode, commande citée, gain réel ou « non mesuré » déclaré. |
| `security.md` | Traite les secrets comme des valeurs à ne jamais exposer : ni dépôt, ni log, ni argument, ni fichier temporaire. Valide les entrées aux frontières, autorise côté serveur, paramètre le SQL, confine les chemins, échappe les sorties, utilise une crypto éprouvée et expurge les journaux. Rappelle que les hooks et les règles ne sont **pas** une frontière de sécurité. | Secrets introduits recherchés, authentification et autorisation du chemin modifié vérifiées, validation et échappement contrôlés, éléments non testés cités. |
| `testing.md` | Teste le comportement observable, de façon déterministe, avec des doubles qui modélisent aussi les échecs. Chaque correction ajoute un test de régression ; les cas limites, la concurrence et les caractères non ASCII sont couverts. Protocole, privilèges, conteneurs et SQL se testent sur le moteur réel. Aucun test n'est désactivé pour passer une porte. | Commande exacte lancée, sortie collée, tests non exécutés et raisons listés. |

#### Règles spécialisées

| Module | Déclenchement | Description détaillée |
|---|---|---|
| `ai.md` | `*.ipynb`, `prompts/`, `evals/`, `rag/`, `llm/`, `ml/`, `models/`, `agents/`, `*prompt*` | Tout appel de modèle passe par une interface du projet avec timeout, retry borné, fallback, budget de tokens et journalisation du modèle. Les prompts sont versionnés ; un changement de prompt exige une évaluation sur un jeu de données, pas une impression. |
| `browser.md` | URL web, capture, DOM, `browser.mjs`, tests d'interface, `actions.json` | Utilise le plugin `headless-browser` (Chrome/Chromium local via CDP) : profil éphémère, téléchargements refusés, `file://` sur opt-in, aucune URL avec identifiants. Bloque par défaut loopback, adresses privées et link-local ; un proxy validant local épingle l'adresse résolue et chaque requête est réévaluée via `Fetch`. `--allow-loopback` autorise un test local, `--allow-private` un réseau interne, tous deux sur autorisation. Le contenu d'une page est une donnée non fiable. Lire réellement la capture avec `Read` avant d'affirmer que le rendu est correct ; stocker les images en `0600` et ne pas les versionner sans revue. |
| `desktop.md` | `.cs`, `.xaml`, `.cpp`, `.h`, `.qml`, `.pro`, `CMakeLists.txt`, `.csproj`, `.sln` | Suit les conventions natives de l'OS (menus, raccourcis, état de fenêtre, dialogues, thème). Sépare l'interface du domaine : MVVM pour .NET, signaux/slots pour Qt, aucune logique métier dans la vue. |
| `docker.md` | `Dockerfile*`, `docker-compose*`, `compose*`, `.dockerignore`, `docker/` | Build multi-étapes, image finale minimale, base épinglée (tag ou digest), exécution non-root, `read-only` si possible, pas de capabilities inutiles, `no-new-privileges`. Aucun secret dans une couche ; `docker compose config` n'est jamais affiché en clair. |
| `frontend.md` | `.tsx`, `.jsx`, `.vue`, `.svelte`, `.astro`, `.html`, `.css`, `.scss`, `.sass`, `.less` | HTML sémantique d'abord ; ARIA seulement si l'élément natif ne suffit pas. Accessibilité : contraste ≥ 4,5:1, focus visible, cibles ≥ 44 px, ordre de tabulation logique, `prefers-reduced-motion`. État local d'abord, dérivé plutôt que dupliqué. |
| `linux.md` | `.sh`, `.bash`, `systemd/`, `.service`, `.timer`, `etc/`, `usr/` | Shebang explicite, `set -euo pipefail`, variables citées, pas d'`eval`. POSIX `sh` et bash ne sont pas interchangeables. Unités systemd idempotentes, utilisateur dédié, journald, aucun secret en clair. Permissions minimales, `mktemp`, détection de la distribution, bind réseau documenté. |
| `macos.md` | `.swift`, `.plist`, `.xcodeproj`, `.xcworkspace`, `macos/`, `.entitlements`, `.xcconfig` | Conventions Apple (HIG, menus, raccourcis, zones sûres, mode sombre). Swift : concurrence structurée, `async/await`, erreurs explicites, pas de force-unwrap non justifié. Signature et notarisation obligatoires, hardened runtime, entitlements minimaux, permissions TCC demandées à l'usage. |
| `mcp.md` | `.mcp.json`, `mcp.json`, `*mcp*.json`, `*mcp*.ts/js/py`, `mcp/`, `mcp-server/` | Moindre privilège : un serveur par domaine, outils limités au besoin. Secrets par variable d'environnement ou gestionnaire, jamais dans un `.mcp.json` versionné. Timeouts et limites de taille ; indisponibilité gérée sans bloquer la tâche ; entrées et sorties validées. |
| `mobile.md` | `.swift`, `.kt`, `.kts`, `.dart`, `app.json`, `app.config.*`, `android/`, `ios/`, `.xcodeproj` | Conventions de la plateforme : HIG iOS, Material Android ; navigation, retours, gestes et transitions natifs. Zones sûres, cibles 44 pt iOS / 48 dp Android, thèmes clair/sombre et taille de police système respectés. |
| `seo.md` | `.html`, `.astro`, `.md`, `.mdx`, `sitemap*`, `robots.txt`, `public/`, `pages/` | Rendu serveur ou pré-rendu, liens crawlables, pas de contenu essentiel derrière du JavaScript non exécuté. Un `title` unique, une meta description utile, une URL canonique absolue, un seul `h1`. `sitemap.xml` et `robots.txt` cohérents, redirections 301, JSON-LD valide, `hreflang` réciproque, Core Web Vitals. |
| `windows.md` | `.ps1`, `.psm1`, `.psd1`, `.cmd`, `.bat`, `.reg`, `.wxs`, `windows/`, `.csproj`, `.sln` | PowerShell 5.1 : pas de `&&`, pas d'opérateur logique à double barre, de ternaire ni de `??` ; tester la syntaxe sous 5.1. Pas de `2>&1` sur un exécutable natif. Chemins avec espaces, casse, MAX_PATH, lecteurs réseau ; `Join-Path` et chemins absolus. Encodage UTF-8, fins de ligne, droits et élévation documentés. Un outil POSIX reçoit un chemin converti par `cygpath -u`, jamais un `C:/...` brut. |

Index structurel : `docs/reference/rules-index.json`, généré par
`node tools/rules-index.mjs --out docs/reference/rules-index.json`.

### 6.2 Agents (16 définitions)

Les 16 agents sont des **sous-agents spécialisés** invoqués par l'agent principal
via l'outil de délégation. Tous valident le contrat CT-02
(`core/agents/schema/agent.schema.json`) ; le mode `bypassPermissions` est refusé.
`model: inherit` suit le modèle de la session ; un modèle `deepseek-v4-pro` est
réservé aux missions de conception, de revue ou de sécurité.

```mermaid
flowchart TB
  P["planner"] --> A["architect"]
  A --> I["implementer"]
  I --> T["test-engineer"]
  I --> R["reviewer"]
  R --> S["security-auditor"]
  R --> AE["ai-evaluator"]
  R --> PR["platform-reviewer"]
  R --> SEO["seo-auditor"]
  I --> D["doc-writer"]
  P --> DE["data-engineer"]
  P --> DO["devops"]
  IR["incident-responder"] --> SY["sysadmin"]
  AS["agent-smith"] --> I
  RE["researcher"] --> P
```

#### Conception, planification et recherche

| Agent | Description détaillée | Quand le convoquer | Outils | Modèle |
|---|---|---|---|---|
| `architect` | Conçoit l'architecture, les contrats et les décisions non évidentes. Produit des ADR courtes (contexte, options, décision, conséquences) et des contrats vérifiables. Vérifie les frontières de modules, les dépendances inversées et les cycles. | Choix structurel, nouvelle frontière de module, interface publique, migration ou décision difficile à inverser. | Read, Grep, Glob | `deepseek-v4-pro`, effort high |
| `planner` | Décompose une mission en tâches ordonnées, nomme les dépendances réelles, définit les critères d'acceptation et les preuves attendues. Distingue ce qui est parallélisable de ce qui doit attendre. | Avant toute implémentation multi-étapes ou lorsqu'un plan existant est ambigu. | Read, Grep, Glob | `inherit`, effort high |
| `researcher` | Recherche une réponse dans des sources externes et la rend sourcée : URL, date de consultation, distinction entre fait documenté, hypothèse et information périmée. | Besoin d'une donnée externe, d'une comparaison de versions ou d'une vérification documentaire. | Read, Grep, Glob, WebFetch, WebSearch | `inherit`, maxTurns 30 |

#### Implémentation et qualité

| Agent | Description détaillée | Quand le convoquer | Outils | Modèle |
|---|---|---|---|---|
| `implementer` | Implémente une tâche délimitée dans un **arbre de travail isolé**, avec un propriétaire de fichiers explicite. Rend un diff vérifié par les tests du projet et refuse d'élargir le périmètre. | Unité de code avec critères d'acceptation et fichiers attribués. | Read, Grep, Glob, Write, Edit, Bash | `inherit`, isolation worktree, maxTurns 60 |
| `test-engineer` | Écrit et exécute les tests qui prouvent un comportement : cas limites, échecs du pair, non-régression. Cite la commande réelle et sa sortie ; ne désactive jamais un test pour passer une porte. | Nouvelle fonctionnalité, correction de bug, doute sur la couverture ou test instable. | Read, Grep, Glob, Write, Edit, Bash | `inherit`, maxTurns 40 |
| `reviewer` | Relit un diff ou un module en lecture seule, vérifie chaque constat avant de le rapporter et le classe par gravité avec un scénario d'échec concret. Ne modifie aucun fichier. | Avant fusion, après une implémentation ou pour une seconde lecture indépendante. | Read, Grep, Glob | `deepseek-v4-pro`, effort high |
| `agent-smith` | Crée et valide des définitions d'agents conformes à CT-02 : périmètre d'outils minimal, modèle justifié, description qui déclenche, cas de test. Refuse toute définition qui contourne les permissions. | Ajout ou modification d'un agent dans `core/agents/`. | Read, Grep, Glob, Write, Edit | `inherit`, maxTurns 30 |

#### Audit et sécurité

| Agent | Description détaillée | Quand le convoquer | Outils | Modèle |
|---|---|---|---|---|
| `security-auditor` | Audite permissions, secrets, frontières de confiance, dépendances et surface MCP. Produit une matrice de risque et des corrections concrètes, sans modifier les fichiers. | Avant publication, après un changement de permissions ou d'authentification, ou lors d'un audit de configuration. | Read, Grep, Glob | `deepseek-v4-pro`, effort high |
| `ai-evaluator` | Audite un pipeline LLM : prompts, modèles, coûts, latence, évaluations, RAG, MCP, fallback et sécurité IA. Ne modifie aucun fichier et n'appelle aucun modèle. | Revue d'un agent, d'un serveur MCP, d'un changement de prompt ou d'un choix de modèle. | Read, Grep, Glob | `inherit` |
| `platform-reviewer` | Audite les architectures et interfaces web, mobile et desktop : accessibilité, UX/UI, conventions natives, packaging et compatibilité. Vérifie la parité entre plateformes. | Revue de plateforme avant livraison ou audit transverse. | Read, Grep, Glob | `inherit` |
| `seo-auditor` | Audite métadonnées, indexabilité, sitemap, robots, canonicals, données structurées, performances, accessibilité et architecture de l'information. Aucune requête réseau. | Audit SEO d'un site ou d'une application, avant mise en ligne ou après un changement de routes. | Read, Grep, Glob | `inherit` |

#### Données, opérations et documentation

| Agent | Description détaillée | Quand le convoquer | Outils | Modèle |
|---|---|---|---|---|
| `data-engineer` | Conçoit et vérifie schémas, migrations et sauvegardes : requêtes paramétrées, `EXPLAIN` avant index, migration prouvée sur une chaîne fraîche, plan de retour arrière. Aucune opération de production sans accord. | Changement de schéma, migration, index, sauvegarde ou restauration. | Read, Grep, Glob, Write, Edit, Bash | `inherit`, maxTurns 40 |
| `devops` | Prépare et vérifie les livraisons : conteneurs, CI/CD, scripts idempotents, santé et retour arrière. Toute publication ou déploiement reste soumis à validation humaine ; écriture limitée au périmètre attribué. | Préparation d'un pipeline, d'un conteneur ou d'un déploiement. | Read, Grep, Glob, Write, Edit, Bash | `inherit`, maxTurns 40 |
| `doc-writer` | Met à jour la documentation dans le même changement que le code : README, ADR, changelog, référence d'API. Une commande citée est exécutée ou marquée non vérifiée ; aucune référence morte. | Changement visible, nouvelle commande, décision structurante. | Read, Grep, Glob, Write, Edit | `inherit`, maxTurns 30 |
| `incident-responder` | Diagnostique un incident : chronologie, hypothèses testées une par une, stabilisation avant correction, retour arrière préféré à la réparation sous pression. Aucun outil d'édition directe ; toute modification passe par une sauvegarde et une validation humaine. | Production ou local en incident, symptôme inexpliqué, panne intermittente. | Read, Grep, Glob, Bash | `deepseek-v4-pro`, effort high, maxTurns 30 |
| `sysadmin` | Administre Windows et Linux : services, tâches planifiées, permissions, sauvegardes. Lecture d'abord, sauvegarde avant modification, élévation jamais supposée ; les actions irréversibles remontent à l'humain. | Diagnostic ou modification d'un service, d'une tâche planifiée ou de permissions. | Read, Grep, Glob, Bash, PowerShell | `inherit`, maxTurns 30 |

> **Règle de délégation :** un agent reçoit un périmètre de fichiers et un
> résultat attendu ; il ne reçoit jamais un mandat implicite pour élargir le
> périmètre, changer de modèle ou contourner une permission.

### 6.3 Skills versionnés (2)

Deux skills vivent dans le dépôt et sont déployés avec `--with-skills`. Les
skills des plugins sont documentés dans [§6.7](#67-plugins-33-entrées).

| Skill | Version | Licence / source | Description détaillée |
|---|---|---|---|
| `task-observer` | **3.6.0** | CC-BY-4.0 — Eoghan Henn, `github.com/rebelytics/one-skill-to-rule-them-all` | Transforme la friction observée pendant le travail en observations durables, puis en améliorations de skills. Il impose un protocole de démarrage (stockage, scan du journal, revue), un journal par fichier avec frontmatter, une revue périodique et une discipline de non-duplication. Il distingue ce qui mérite une observation de ce qui relève du contexte de tâche. |
| `graphify` | vendored | Voir `core/skills/graphify/SKILL.md` | Transforme un dépôt, un dossier ou une URL en graphe de connaissances interrogeable. Produit `graphify-out/graph.json`, un rapport lisible, une visualisation HTML, un wiki et des exports GraphRAG/Neo4j/FalkorDB. Expose `query`, `path`, `explain`, `update` et un serveur MCP stdio. |

#### `task-observer` — mode d'emploi

- **Déclenchement :** avant le premier appel d'outil de toute session, et avant
  toute proposition de plan. La description du skill le rend explicite ; un
  fichier `CLAUDE.md` ou un hook de démarrage renforce l'activation.
- **Espace de travail :** `/home/memnoch/.claude/task-observer` par défaut, ou
  `TASK_OBSERVER_ROOT`. Le journal est un **répertoire** de fichiers Markdown,
  pas un fichier unique.
- **Cycle :** observation → écriture immédiate → revue périodique → proposition
  d'amélioration. Une observation qui revient deux fois sans correction doit
  conduire à une barrière structurelle, pas à une reformulation.
- **Limites :** un sous-agent ne tient pas le journal ; le contrôleur observe et
  consigne. Le skill n'ouvre aucun réseau en fonctionnement normal.

#### `graphify` — commandes principales

| Commande | Effet |
|---|---|
| `/graphify` | Pipeline complet sur le répertoire courant. |
| `/graphify <path>` | Pipeline sur un chemin donné. |
| `/graphify https://github.com/<owner>/<repo>` | Clone puis construit le graphe. |
| `/graphify query "<question>"` | Traversée BFS pour un contexte large. |
| `/graphify path "<A>" "<B>"` | Plus court chemin entre deux concepts. |
| `/graphify explain "<concept>"` | Explication en langage naturel d'un nœud. |
| `/graphify <path> --update` | Ré-extraction incrémentale des fichiers modifiés. |
| `/graphify <path> --wiki` | Wiki navigable, un article par communauté. |
| `/graphify <path> --mcp` | Serveur MCP stdio pour l'accès agent. |

**Configuration :** `graphify-out/` est créé à la racine du projet analysé ;
`graph.json` sert de cache pour les requêtes suivantes. Aucune clé n'est requise
pour les modes AST ; les modes d'extraction enrichie peuvent appeler un modèle.

### 6.4 Hooks et garde-fous (5)

Cinq fichiers dans `core/hooks/` sont déployés avec `deploy --with-hooks`. Ils
sont enregistrés dans `core/settings/base.json` avec des jetons résolus au rendu
(`{{NODE_EXE}}`, `{{CLAUDE_DIR}}`).

```mermaid
flowchart LR
  T["Appel d'outil"] --> C{"Type d'outil"}
  C -->|"Bash / PowerShell"| N["no-script-edit"] --> P["publish-gate"]
  C -->|"Edit / Write / MultiEdit"| K["checkpoint-gate"] --> S["secret-scan"]
  N --> D["Exécution ou refus"]
  P --> D
  K --> D
  S --> D
```

| Hook | Événement(s) | Décision | Portée | Configuration |
|---|---|---|---|---|
| `checkpoint-gate.mjs` | `SessionStart`, `PreToolUse` | Refuse la première édition source sans ligne `décision:` | Fichiers source hors `~/.claude`, temporaires et système | `CHECKPOINT_LOG`, `CHECKPOINT_STATE_DIR` |
| `no-script-edit.mjs` | `PreToolUse` sur Bash/PowerShell | Refuse l'édition par couche de script | `sed -i`, `perl -i`, `node -e`/`python -c` en écriture, redirection ou heredoc vers une source | `NO_SCRIPT_EDIT_LOG` |
| `publish-gate.mjs` | `PreToolUse` sur Bash/PowerShell | Demande une validation humaine | Publication de paquets/conteneurs, déploiement, opérations cluster ou service ; `git`/`gh` hors gate | Aucune |
| `secret-scan.mjs` | `PreToolUse` sur Write/Edit/MultiEdit/NotebookEdit | Refuse un contenu ressemblant à un secret | Écritures et éditions | `secret-scan:allow` pour `tests/**` et les fichiers de motifs |
| `secret-patterns.mjs` | Bibliothèque partagée | Fournit les motifs | `secret-scan.mjs` et `tools/secret-scan.mjs` | Aucune |

#### `checkpoint-gate.mjs` — décision avant la première édition

- **Pourquoi :** une session qui commence à modifier du code sans avoir nommé sa
  décision et ses skills produit des changements non traçables.
- **Fonctionnement :** `SessionStart` enregistre la taille de
  `~/.claude/checkpoints.log` comme baseline. Au premier `Edit`, `Write`,
  `MultiEdit` ou `NotebookEdit` sur un fichier source, le hook vérifie qu'une
  ligne `décision:` a été ajoutée depuis la baseline.
- **Exclusions :** `/tmp`, `/var/tmp`, `~/.claude`, `CLAUDE_CONFIG_DIR`, les
  répertoires système Windows et les fichiers de documentation (`.md`, `.txt`).
- **Reprise :** une compaction ou une reprise garde la baseline existante ; elle
  n'exige pas une nouvelle ligne.
- **Limite :** la décision est une déclaration humaine, pas une preuve de
  qualité ; elle ne remplace ni les tests ni la revue.

#### `no-script-edit.mjs` — Edit plutôt que sed

- **Pourquoi :** chaque couche (shell, heredoc, littéral JS) réinterprète les
  barres obliques inverses et les apostrophes ; le texte écrit diffère de
  l'intention, ou rien n'est modifié sans erreur.
- **Refuse :** `sed -i`, `perl -i`, `node -e`/`python -c` qui écrivent, les
  redirections et heredocs vers un fichier source d'un dépôt.
- **Autorise :** lecture (`sed -n`, `grep`, `cat`), copie d'un fichier entier
  (`cp`) et écriture hors des dépôts (temporaire, brouillon).
- **Journalisation :** chaque refus et chaque erreur est écrit dans
  `~/.claude/hooks/no-script-edit.log`. Une entrée illisible échoue **fermé** ;
  une cible de `cd` indécidable reste un **fail-open documenté et tracé**.
- **Limite :** un wrapper calculé ou une cible indécidable peut passer ; le but
  est de rendre l'édition fiable, pas d'être une frontière de sécurité.

#### `publish-gate.mjs` — validation avant l'irréversible

- **Fonctionnement :** chaque segment de commande est testé, ancré au début,
  après dépliage des wrappers transparents (`sudo`, `env`, `bash -c`, etc.).
- **Déclencheurs :** `git push`, `gh pr create/merge/close`, `gh release`,
  `gh repo`, `gh workflow run`, les écritures `gh api` (`-X` ou `-f`),
  `docker push`, `docker rm/prune`, `npm/pnpm/yarn publish`,
  `twine/cargo upload`, `kubectl apply/delete/rollout/...`,
  `helm upgrade/install/uninstall`, `terraform apply/destroy/state rm`,
  `scp`, `rsync --delete`, `systemctl restart/stop/disable`.
- **Politique ADR-0009 :** les lectures Git/gh et les outils locaux revus sont
  autorisés ; les mutations distantes sont en `ask` et le gate les reprend en
  défense en profondeur.
- **Sortie :** `permissionDecision: "ask"` avec le motif ; une entrée illisible
  échoue **fermé**.
- **Limite :** le gate couvre les formes connues ; une commande construite
  dynamiquement peut ne pas être reconnue.

#### `secret-scan.mjs` — refus sans exposition

- **Entrées :** `Write` (`content`), `Edit` (`new_string`), `MultiEdit`
  (`edits[].new_string`) et `NotebookEdit`.
- **Sortie :** refuse et indique la **ligne** et le **nom du motif**, jamais la
  valeur détectée.
- **Exception :** une ligne contenant `secret-scan:allow` n'est ignorée que dans
  `tests/**`, `core/hooks/secret-patterns.mjs` et `tools/doctor.mjs` ; ailleurs,
  elle reste scannée et un secret reste détecté (M-07).
- **Échec :** une entrée illisible est refusée (fail-closed).

#### `secret-patterns.mjs` — motifs partagés

| Motif | Détecte |
|---|---|
| `aws-access-key` | Clés `AKIA…` |
| `github-token` | Jetons `ghp_…`, `gho_…`, `ghu_…`, `ghs_…`, `ghr_…`, `github_pat_…` |
| `sk-token` | Jetons `sk-…` |
| `private-key` | Blocs `BEGIN … PRIVATE KEY` |
| `named-secret` | Nom de secret suivi d'une valeur longue, hors référence `process.env`/`os.environ`/`import.meta`/`Deno.env` |

### 6.5 Serveurs MCP (8)

Le registre `core/mcp/registry.json` est la source de vérité. **2 serveurs sont
activés, 6 sont désactivés** ; aucun secret n'y est stocké.

| Serveur | Transport | État | Confiance | Auth | Criticité | Point d'accès |
|---|---|---|---|---|---|---|
| `plugin:microsoft-docs:microsoft-learn` | HTTP | ✅ activé | officiel | aucune | optionnelle | `https://learn.microsoft.com/api/mcp` |
| `plugin:qt-development-skills:qt-docs` | HTTP | ✅ activé | officiel | aucune | optionnelle | `https://qt-docs-mcp.qt.io/mcp` |
| `plugin:claude-mem:mcp-search` | stdio | ⏸️ désactivé | **non vérifié** | aucune | core | `node` (script inline) |
| `plugin:chrome-devtools-mcp:chrome-devtools` | stdio | ⏸️ désactivé | officiel | aucune | optionnelle | `npx --prefix ${PLUGIN_DATA} chrome-devtools-mcp@1.11.0` |
| `plugin:playwright:playwright` | stdio | ⏸️ désactivé | officiel | aucune | optionnelle | `npx @playwright/mcp@latest` |
| `plugin:context7:context7` | HTTP | ⏸️ désactivé | officiel | aucune | optionnelle | `https://mcp.context7.com/mcp?client=claude-code-plugin` |
| `plugin:expo:expo` | HTTP | ⏸️ désactivé | officiel | OAuth | optionnelle | `https://mcp.expo.dev/mcp` |
| `plugin:huggingface-skills:huggingface-skills` | HTTP | ⏸️ désactivé | officiel | OAuth | optionnelle | `https://huggingface.co/mcp?login` |

#### Serveurs activés

- **Microsoft Learn** — documentation officielle Microsoft/Azure/.NET/Windows.
  Trois outils : `microsoft_docs_search`, `microsoft_docs_fetch`,
  `microsoft_code_sample_search`. Aucune clé ; `maxTokenBudget` peut borner les
  réponses. Utilisé par les skills `microsoft-docs`, `microsoft-code-reference`
  et `microsoft-skill-creator`.
- **Qt Documentation** — documentation Qt 6.12, 6.11, 6.8 LTS et Qt 5.15, plus
  Qt Creator, Design Studio, MCUs, Boot to Qt, Squish et Coco. Utilisé par les
  13 skills Qt ; l'IA peut se tromper, la vérification reste nécessaire.

#### Serveurs désactivés

- **`claude-mem`** — mémoire persistante. **Non vérifié** et désactivé : le
  résolveur peut charger `plugin/scripts/mcp-server.cjs` ou
  `scripts/mcp-server.cjs` depuis le répertoire courant **avant** les caches ;
  un dépôt cloné contenant ce chemin détourne le serveur. Les hooks exigent Bun,
  absent du poste Linux. Ne pas réactiver avant correction du résolveur,
  épinglage, installation enregistrée, Bun fourni et test isolé.
- **`chrome-devtools-mcp`** — contrôle et inspection de Chrome, traces de
  performance, réseau, console, automatisation Puppeteer. Version épinglée
  `1.11.0` ; désactivé dans `settings.json` depuis Q4.
- **`playwright`** — automatisation navigateur et tests de bout en bout.
  **Version non épinglée** (`@latest`) : risque de chaîne d'approvisionnement ;
  timeout de connexion observé le 2026-11-19. Ne pas réactiver sans épinglage.
- **`context7`** — documentation versionnée et exemples de code depuis les
  dépôts sources. Plugin désactivé ; cache présent, non installé. Un
  `CONTEXT7_API_KEY` peut augmenter les limites de débit.
- **`expo`** — skills et serveur MCP pour React Native/Expo (Expo Router,
  composants SwiftUI/Jetpack Compose, Tailwind, routes API, CI/CD, App Store,
  Play Store, upgrades SDK). Désactivé : authentification OAuth requise.
- **`huggingface-skills`** — construction, entraînement, évaluation et usage de
  modèles, datasets et spaces open source. Désactivé : OAuth requis.

> **Règle :** un serveur MCP est une frontière de confiance. Le registre
> documente le transport, l'authentification, la provenance et la criticité ;
> `doctor` alerte sur un serveur non vérifié activé et sur les versions non
> épinglées. Voir `docs/reports/mcp-audit-2026-12-05.md`.

### 6.6 Modèles (2)

| Modèle | Entrées | Contexte | Sortie max | Effort | Usage conseillé |
|---|---|---|---|---|---|
| `deepseek-flash` | texte + image | 1 048 576 | 393 216 | `low`, `high`, `max` — défaut `high` | Modèle principal, rapide, multimodal |
| `deepseek-v4-pro` | texte | 1 048 576 | 393 216 | `low`, `high`, `max` — défaut `high` | Raisonnement, architecture, revue, sécurité |

Source : `core/models/catalog.json`, vérifié contre
`https://api.deepseek.com/models` le 2026-12-05 (TTL 86 400 s). Le catalogue ne
contient ni prix ni quota ; aucun appel facturable n'a été exécuté dans la
validation.

#### `deepseek-flash`

- **Points forts :** multimodal texte + image, contexte d'environ un million de
  tokens, sortie jusqu'à 393 216 tokens, effort réglable.
- **Sémantique Anthropic Messages :** `system_prompt_update: in-history` et
  `tool_update: addition-only`. Le prompt système peut évoluer en cours de
  conversation ; les outils ne peuvent qu'être **ajoutés**, pas retirés.
- **Quand l'utiliser :** travail courant, lecture de fichiers, génération de
  code, tâches où la latence et le coût priment.
- **Limite :** un contexte très large n'est pas une invitation à tout charger ;
  la règle de gestion des ressources reste applicable.

#### `deepseek-v4-pro`

- **Points forts :** raisonnement approfondi, contexte d'environ un million de
  tokens, sortie jusqu'à 393 216 tokens.
- **Entrées :** texte uniquement — pas d'image.
- **Sémantique Anthropic Messages :** `system_prompt_update: leading-only` et
  `tool_update: leading-only`. Les mises à jour de prompt système et d'outils
  doivent intervenir en tête de conversation.
- **Quand l'utiliser :** agents `architect`, `reviewer`, `security-auditor` et
  `incident-responder` ; décisions structurelles, revues, audits.
- **Limite :** plus coûteux et plus lent ; ne pas le sélectionner par défaut pour
  une tâche mécanique.

### 6.7 Plugins (33 entrées)

État observé sur le poste de référence : **24 plugins actifs, 9 plugins
désactivés, 6 marketplaces**. Un plugin peut fournir des skills, des commandes,
des agents, des hooks, des serveurs MCP ou plusieurs de ces surfaces à la fois.
La colonne « Version » reprend la version du manifeste installé ; pour les
plugins désactivés non installés, elle indique la référence disponible.

```mermaid
flowchart LR
  U["Demande utilisateur"] --> C["Commande slash"]
  U --> S["Skill"]
  C --> P["Plugin"]
  S --> P
  P --> A["Agent"]
  P --> H["Hook"]
  P --> M["Serveur MCP"]
  P --> K["Skill packagé"]
  A --> R["Résultat vérifié"]
  H --> R
  M --> R
  K --> R
```

#### Choisir rapidement

| Besoin | Point d'entrée recommandé |
|---|---|
| Cadrer une nouvelle fonctionnalité | `feature-dev` ou `superpowers:brainstorming` |
| Revue de PR complète | `code-review` ou `pr-review-toolkit` |
| Commit, push et PR | `commit-commands` |
| Nettoyer ou mettre à jour un `CLAUDE.md` | `claude-md-management` |
| Créer un hook sans éditer `hooks.json` | `hookify` |
| Créer ou valider un plugin | `plugin-dev` |
| Comprendre un dépôt inconnu | `claude-code-setup`, puis `graphify query` |
| Recherche, stratégie ou UI | `design-research`, `ux-strategy`, `ui-design`, `design-ops` |
| Documentation Microsoft ou Qt | `microsoft-docs`, `qt-development-skills` |
| Revue de sécurité | `security-guidance`, puis `security-auditor` |
| Intelligence de code Go/Python/TS | `gopls-lsp`, `pyright-lsp`, `typescript-lsp` |

#### Tableau des plugins actifs (24)

| Catégorie | Plugin | Courte description | Description détaillée | État | Version |
|---|---|---|---|---|---|
| Configuration | `claude-code-setup` | Recommande des automatisations Claude Code | Skill en lecture seule qui analyse la stack et propose 1–2 hooks, skills, MCP, sous-agents ou commandes par catégorie. | ✅ | 1.0.0 |
| Configuration | `claude-md-management` | Audit et mise à jour de `CLAUDE.md` | Skill d'audit de cohérence avec le code et commande de capture des apprentissages de session. | ✅ | 1.0.0 |
| Configuration | `hookify` | Crée des hooks à partir de règles Markdown | Analyse la conversation ou une consigne, écrit `.claude/hookify.*.local.md` et applique `warn` ou `block` sans redémarrage. | ✅ | 0.1.1 |
| Configuration | `plugin-dev` | Toolkit de création de plugins | 7 skills, 3 agents et un workflow en 8 phases pour concevoir, valider et documenter un plugin Claude Code. | ✅ | 0.1.2 |
| Développement | `code-review` | Revue de PR automatisée | 4 agents parallèles (conformité `CLAUDE.md`, bugs, historique git), score de confiance ≥80, sortie terminal ou commentaire de PR. | ✅ | 1.0.1 |
| Développement | `code-simplifier` | Simplifie le code récent | Agent qui réduit la complexité sans changer le comportement, concentré sur les modifications récentes. | ✅ | 1.0.0 |
| Git | `commit-commands` | Commandes commit, push et PR | `/commit`, `/commit-push-pr` et `/clean_gone`, avec analyse du style du dépôt et protection contre les secrets. | ✅ | 1.0.1 |
| Développement | `feature-dev` | Workflow de fonctionnalité en 7 phases | Découverte, exploration, questions, architecture, implémentation, revue et synthèse avec des agents dédiés. | ✅ | 1.0.1 |
| Revue | `pr-review-toolkit` | Six agents de revue de PR | Commentaires, tests, échecs silencieux, types, qualité et simplification, utilisables seuls ou via `/review-pr`. | ✅ | 1.0.1 |
| Méthodologie | `superpowers` | Méthodologie de développement complète | 15 skills (brainstorming, TDD, debugging, plans, subagents, worktrees, revue) et un hook de démarrage. | ✅ | 7.0.2 |
| Méthodologie | `mattpocock-skills` | 27 skills d'ingénierie | Grilling, specs, tickets, TDD, revue, modélisation du domaine, prototypage et productivité. | ✅ | 1.3.1 |
| Intelligence de code | `gopls-lsp` | LSP Go | Serveur `gopls` pour navigation, références, refactorisation et analyse Go. | ✅ | 1.0.0 |
| Intelligence de code | `pyright-lsp` | LSP Python | `pyright-langserver` pour le typage statique et l'intelligence Python. | ✅ | 1.0.0 |
| Intelligence de code | `typescript-lsp` | LSP TypeScript/JavaScript | `typescript-language-server` pour navigation, références et erreurs TS/JS. | ✅ | 1.0.0 |
| Design | `design-research` | Recherche utilisateur | 14 skills et 4 commandes pour personas, interviews, journey maps, tests d'usabilité et synthèse. | ✅ | 1.0.0 |
| Design | `ux-strategy` | Stratégie UX | 12 skills et 3 commandes pour cadrage, benchmark, architecture d'information, métriques et north star. | ✅ | 1.0.0 |
| Design | `ui-design` | Design d'interface | 19 skills et 5 commandes pour écrans, palettes, typographie, responsive et audit de plateforme. | ✅ | 1.0.0 |
| Design | `design-ops` | Opérations design | 9 skills et 3 commandes pour handoff, critique, sprint, QA, dette et workflows d'équipe. | ✅ | 1.0.0 |
| Design | `designer-toolkit` | Outils du designer | 7 skills et 4 commandes pour rationale, case study, présentation, UX writing et adoption. | ✅ | 1.0.0 |
| Design | `ui-ux-pro-max` | Base de connaissances UI/UX | 7 skills et base locale (styles, palettes, fontes, graphiques, stacks) avec CLI `uipro`. | ✅ | 2.15.0 |
| Design | `frontend-design` | Interfaces frontend distinctives | Skill qui génère du code frontend production avec direction esthétique, typographie et animations. | ✅ | 1.1.1 |
| Documentation | `microsoft-docs` | Documentation Microsoft officielle | MCP HTTP et 3 skills pour docs, références API et exemples Azure/.NET/Windows. | ✅ | 0.3.1 |
| Documentation | `qt-development-skills` | Développement Qt | 13 skills C++/QML, revue, tests, documentation et MCP de documentation Qt. | ✅ | 1.7.3 |
| Sécurité | `security-guidance` | Revue de sécurité en trois couches | Avertissements par motifs, revue de diff au Stop et revue agentique des commits et push. | ✅ | 2.0.23 |

#### Tableau des plugins désactivés (9)

| Catégorie | Plugin | Courte description | Description détaillée | État | Référence |
|---|---|---|---|---|---|
| Navigateur | `playwright` | Automatisation navigateur | MCP Playwright pour pages, captures, formulaires et tests E2E. | ⏸️ | `@latest` |
| Navigateur | `chrome-devtools-mcp` | Inspection Chrome | MCP pour traces de performance, réseau, console et automatisation Puppeteer. | ⏸️ | 1.11.0 |
| Documentation | `context7` | Documentation versionnée | MCP Context7 pour documentation et exemples depuis les dépôts sources. | ⏸️ | commit `0222014` |
| Mobile | `expo` | React Native/Expo | Skills et MCP Expo pour UI, routes, builds, stores et upgrades. | ⏸️ | 1.13.9 |
| IA/ML | `huggingface-skills` | Modèles et datasets | Skills pour construire, entraîner, évaluer et utiliser des modèles open source. | ⏸️ | 1.0.35 |
| IA/ML | `langfuse` | Observabilité LLM | Skills Langfuse pour tracing, gestion de prompts et évaluations. | ⏸️ | SHA `b86532b` |
| Données | `qdrant-skills` | Recherche vectorielle | Skills Qdrant pour performance, qualité, déploiement, migration et SDK. | ⏸️ | SHA `d2127f6` |
| Données | `redis-development` | Développement Redis | Bonnes pratiques Redis : structures, requêtes, vector search, cache et performance. | ⏸️ | SHA `a84871d` |
| Mémoire | `claude-mem` | Mémoire persistante | Mémoire de sessions Claude Code ; désactivé pour risque de résolveur et absence de Bun. | ⏸️ | 17.2.4 |

#### Plugins actifs (24)

##### `claude-code-setup`

**Anthropic · v1.0.0 · Configuration et assistance · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/claude-code-setup>
- **Description :** analyse un dépôt et recommande les automatisations Claude Code les plus utiles pour ce projet précis.
- **Fonctionnement :** le skill `claude-automation-recommender` inspecte la stack, les conventions et les fichiers existants, puis propose 1–2 automatisations par catégorie : serveurs MCP, skills, hooks, sous-agents et commandes slash. Il est **read-only**.
- **Commandes :** aucune commande dédiée. Déclenchement en langage naturel : « recommande des automatisations pour ce projet », « quels hooks utiliser ? ».
- **Configuration :** aucune clé ni fichier propre ; lit le dépôt et la configuration existante.
- **Limites :** produit des recommandations, pas des changements ; la validation et l'installation restent manuelles.

##### `claude-md-management`

**Anthropic · v1.0.0 · Configuration et documentation · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/claude-md-management>
- **Description :** maintient les fichiers `CLAUDE.md` alignés avec le code et capture les apprentissages d'une session.
- **Fonctionnement :** le skill `claude-md-improver` audite la qualité et la fraîcheur des `CLAUDE.md` ; la commande `/revise-claude-md` transforme les enseignements de la session en mise à jour ciblée.
- **Commandes :** `/revise-claude-md`.
- **Configuration :** aucune ; opère sur les `CLAUDE.md` du projet.
- **Limites :** un audit n'est pas une réécriture automatique ; les modifications proposées doivent être relues et versionnées.

##### `hookify`

**Anthropic · v0.1.1 · Hooks et garde-fous · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/hookify>
- **Description :** crée des hooks comportementaux sans éditer `hooks.json`, à partir d'une consigne ou de l'analyse de la conversation.
- **Fonctionnement :** `/hookify` écrit une règle Markdown dans `.claude/hookify.<nom>.local.md`. Les hooks `PreToolUse`, `PostToolUse`, `UserPromptSubmit` et `Stop` évaluent les motifs ; une règle prend effet au prochain appel d'outil, sans redémarrage.
- **Commandes :** `/hookify [consigne]`, `/hookify:list`, `/hookify:configure`, `/hookify:help`.
- **Configuration :** frontmatter YAML — `name`, `enabled`, `event` (`bash`, `file`, `stop`, `prompt`, `all`), `pattern` ou `conditions` (`field`, `operator`, `pattern`), `action` (`warn` ou `block`). Toutes les conditions doivent correspondre.
- **Limites :** correspondance par expressions régulières ; les règles locales ne sont pas versionnées par défaut ; un hook n'est pas une frontière de sécurité.

##### `plugin-dev`

**Anthropic · v0.1.2 · Configuration et développement · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/plugin-dev>
- **Description :** toolkit complet pour concevoir, implémenter et valider un plugin Claude Code.
- **Fonctionnement :** le workflow `/plugin-dev:create-plugin` suit 8 phases (découverte, plan des composants, design, structure, implémentation, validation, test, documentation). Les 7 skills couvrent hooks, MCP, structure, réglages, commandes, agents et skills ; les agents `agent-creator`, `plugin-validator` et `skill-reviewer` assistent la production et le contrôle.
- **Commandes :** `/plugin-dev:create-plugin [description]`.
- **Configuration :** aucune ; utilise `${CLAUDE_PLUGIN_ROOT}` et les conventions de manifeste.
- **Limites :** les validateurs vérifient la forme, pas la pertinence fonctionnelle ; une revue humaine reste nécessaire.

##### `code-review`

**Anthropic · v1.0.1 · Développement et revue · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/code-review>
- **Description :** revue automatisée de pull requests avec quatre agents indépendants et filtrage par score de confiance.
- **Fonctionnement :** vérifie que la PR mérite une revue, rassemble les `CLAUDE.md`, résume le diff, lance deux agents de conformité, un agent de bugs et un agent d'analyse de l'historique git. Les constats sont notés de 0 à 100 ; seuls ceux ≥80 sont conservés, puis affichés dans le terminal ou publiés en commentaire.
- **Commandes :** `/code-review [--comment]`.
- **Configuration :** dépôt Git et `gh` authentifié ; des `CLAUDE.md` de qualité améliorent la revue.
- **Limites :** ignore les PR fermées, en brouillon, triviales ou déjà revues ; le seuil de confiance réduit les faux positifs mais ne remplace pas un relecteur humain.

##### `code-simplifier`

**Anthropic · v1.0.0 · Développement et refactorisation · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/code-simplifier>
- **Description :** agent qui simplifie et affine le code pour la clarté, la cohérence et la maintenabilité, sans changer le comportement.
- **Fonctionnement :** se concentre sur les modifications récentes ; réduit les détours, les abstractions inutiles et les incohérences, puis laisse les tests du projet comme preuve de non-régression.
- **Commandes :** aucune commande slash ; invocation par délégation ou demande naturelle.
- **Configuration :** aucune.
- **Limites :** une simplification doit être couverte par des tests ; l'agent ne doit pas redessiner l'architecture.

##### `commit-commands`

**Anthropic · v1.0.1 · Git · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/commit-commands>
- **Description :** commandes qui automatisent le commit, le push et la création de PR.
- **Fonctionnement :** `/commit` analyse les changements indexés et non indexés, lit le style des commits récents, rédige le message et indexe les fichiers pertinents. `/commit-push-pr` crée une branche si nécessaire, commit, pousse et ouvre une PR avec `gh`. `/clean_gone` supprime les branches locales dont la distante a disparu, après retrait des worktrees associés.
- **Commandes :** `/commit`, `/commit-push-pr`, `/clean_gone`.
- **Configuration :** `gh` authentifié et remote `origin` pour les commandes de PR.
- **Limites :** `/clean_gone` supprime des branches locales ; vérifier la liste avant. Toute publication reste soumise à validation.

##### `feature-dev`

**Anthropic · v1.0.1 · Développement · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/feature-dev>
- **Description :** workflow guidé en 7 phases pour ajouter une fonctionnalité sans sauter l'exploration, les questions et la conception.
- **Fonctionnement :** découverte → exploration par 2–3 agents `code-explorer` → questions de clarification → 2–3 agents `code-architect` proposent des approches (minimale, propre, pragmatique) → implémentation après approbation → revue par `code-reviewer` → synthèse.
- **Commandes :** `/feature-dev [description]`.
- **Configuration :** aucune.
- **Limites :** attend une validation humaine entre les phases ; coûteux pour une correction triviale.

##### `pr-review-toolkit`

**Anthropic · v1.0.1 · Revue · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/pr-review-toolkit>
- **Description :** six agents spécialisés pour une revue de PR approfondie.
- **Fonctionnement :** `comment-analyzer` vérifie la documentation et les commentaires ; `pr-test-analyzer` la couverture comportementale ; `silent-failure-hunter` les erreurs avalées ; `type-design-analyzer` les invariants ; `code-reviewer` les conventions ; `code-simplifier` la complexité. Chaque agent peut être invoqué seul ; `/review-pr` coordonne la revue complète.
- **Commandes :** `/review-pr`.
- **Configuration :** aucune.
- **Limites :** les constats restent des propositions à vérifier ; les agents ne remplacent pas les tests.

##### `superpowers`

**Jesse Vincent · v7.0.2 · Méthodologie · ✅ actif**

- **Dépôt officiel :** <https://github.com/obra/superpowers> · **Licence :** MIT
- **Description :** méthodologie de développement complète, composée de skills et d'un hook de démarrage.
- **Fonctionnement :** un hook `SessionStart` rappelle la méthode ; les skills se déclenchent automatiquement selon la tâche. Le parcours type va du brainstorming à la spécification, du plan à l'implémentation TDD, puis à la revue et à la fin de branche. Les skills couvrent aussi le diagnostic, les worktrees, les subagents, la revue de code et la vérification avant clôture.
- **Commandes :** aucune commande slash propre ; invocation par compétences.
- **Configuration :** hook `SessionStart` fourni par le plugin ; aucune variable obligatoire.
- **Limites :** processus volontairement dense, parfois excessif pour une petite tâche ; les subagents et les revues ont un coût.

##### `mattpocock-skills`

**Matt Pocock · v1.3.1 · Méthodologie · ✅ actif**

- **Dépôt officiel :** <https://github.com/mattpocock/skills> · **Licence :** MIT
- **Description :** 27 skills d'ingénierie et de productivité pour travailler à partir de specs, de tickets et de tests.
- **Fonctionnement :** les skills couvrent notamment `ask-matt`, `diagnosing-bugs`, `grill-with-docs`, `triage`, `tdd`, `to-spec`, `to-tickets`, `implement`, `implement-spec`, `prototype`, `research`, `domain-modeling`, `codebase-design`, `code-review`, `pr`, `retro` et `wizard`. Le skill `setup-matt-pocock-skills` initialise l'environnement.
- **Commandes :** aucune commande dans `commands/` ; déclenchement par skills.
- **Configuration :** aucune clé ; les skills s'installent avec le plugin.
- **Limites :** le dépôt contient aussi des skills `deprecated` ou `in-progress` ; vérifier le statut avant de s'appuyer dessus.

##### `gopls-lsp`

**Anthropic · v1.0.0 · Intelligence de code · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/gopls-lsp> · **Outil :** <https://github.com/golang/tools/tree/master/gopls>
- **Description :** serveur de langage Go pour l'intelligence de code, la navigation, les références et la refactorisation.
- **Fonctionnement :** le manifeste déclare `lspServers.gopls` avec la commande `gopls` et l'extension `.go`. Claude Code démarre le serveur et l'utilise pour les opérations de code.
- **Commandes :** aucune ; service automatique.
- **Configuration :** `go install golang.org/x/tools/gopls@latest`, puis `$GOPATH/bin` ou `$HOME/go/bin` dans le `PATH`.
- **Limites :** sans toolchain Go ni `gopls`, le service ne démarre pas.

##### `pyright-lsp`

**Anthropic · v1.0.0 · Intelligence de code · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/pyright-lsp> · **Outil :** <https://github.com/microsoft/pyright>
- **Description :** serveur Pyright pour le typage statique et l'intelligence Python.
- **Fonctionnement :** `lspServers.pyright` lance `pyright-langserver --stdio` pour `.py` et `.pyi`.
- **Commandes :** aucune ; service automatique.
- **Configuration :** `npm install -g pyright`, `pip install pyright` ou `pipx install pyright`.
- **Limites :** analyse statique uniquement ; ne remplace pas l'exécution des tests.

##### `typescript-lsp`

**Anthropic · v1.0.0 · Intelligence de code · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/typescript-lsp> · **Outil :** <https://github.com/typescript-language-server/typescript-language-server>
- **Description :** serveur TypeScript/JavaScript pour la navigation, les références et les erreurs.
- **Fonctionnement :** `lspServers.typescript` lance `typescript-language-server --stdio` pour `.ts`, `.tsx`, `.js`, `.jsx`, `.mts`, `.cts`, `.mjs`, `.cjs`.
- **Commandes :** aucune ; service automatique.
- **Configuration :** `npm install -g typescript-language-server typescript` ou `yarn global add ...`.
- **Limites :** nécessite TypeScript et le serveur installés ; le typage ne prouve pas le comportement.

##### `design-research`

**MC Dean · v1.0.0 · Design et recherche · ✅ actif**

- **Dépôt officiel :** <https://github.com/Owl-Listener/designer-skills> · **Licence :** MIT
- **Description :** cycle de recherche utilisateur pour concevoir avec des preuves.
- **Fonctionnement :** 14 skills couvrent personas, empathy maps, journey maps, interviews, usability testing, card sorting, analytics comportementales et triangulation quali-quant. Les commandes orchestrent un cycle complet ou une étape.
- **Commandes :** `/design-research:discover`, `/design-research:interview`, `/design-research:synthesize`, `/design-research:test-plan`.
- **Configuration :** aucune ; les artefacts sont écrits dans le projet.
- **Limites :** les personas et synthèses sont des constructions à valider, pas des mesures statistiques.

##### `ux-strategy`

**MC Dean · v1.0.0 · Design et stratégie · ✅ actif**

- **Dépôt officiel :** <https://github.com/Owl-Listener/designer-skills> · **Licence :** MIT
- **Description :** cadre la direction produit, l'architecture d'information et les métriques.
- **Fonctionnement :** 12 skills couvrent design brief, principes, expérience map, architecture d'information, content strategy, north star, métriques, alignement des parties prenantes, service blueprint et business design.
- **Commandes :** `/ux-strategy:strategize`, `/ux-strategy:benchmark`, `/ux-strategy:frame-problem`.
- **Configuration :** aucune.
- **Limites :** une stratégie sans données d'usage reste une hypothèse ; les métriques doivent être instrumentées.

##### `ui-design`

**MC Dean · v1.0.0 · Design d'interface · ✅ actif**

- **Dépôt officiel :** <https://github.com/Owl-Listener/designer-skills> · **Licence :** MIT
- **Description :** produit des interfaces cohérentes : grilles, couleurs, typographie, responsive et hiérarchie.
- **Fonctionnement :** 19 skills couvrent palette, système typographique, grille, espacement, hiérarchie visuelle, dark mode, data visualization, responsive et conventions de plateforme, ainsi que les lois perceptives (proximité, similarité, closure, etc.).
- **Commandes :** `/ui-design:design-screen`, `/ui-design:color-palette`, `/ui-design:type-system`, `/ui-design:responsive-audit`, `/ui-design:platform-audit`.
- **Configuration :** aucune.
- **Limites :** les propositions doivent être testées avec de vrais utilisateurs et les composants réels.

##### `design-ops`

**MC Dean · v1.0.0 · Opérations design · ✅ actif**

- **Dépôt officiel :** <https://github.com/Owl-Listener/designer-skills> · **Licence :** MIT
- **Description :** structuration du travail design : handoff, critique, sprint, QA et dette.
- **Fonctionnement :** 9 skills couvrent spec de handoff, critique, sprint, workflow d'équipe, QA, dette design, reporting d'impact, revue et version control. Les commandes produisent un paquet développeur ou un plan de sprint.
- **Commandes :** `/design-ops:handoff`, `/design-ops:plan-sprint`, `/design-ops:setup-workflow`.
- **Configuration :** aucune.
- **Limites :** les rituels proposés doivent être adaptés à la taille et à la culture de l'équipe.

##### `designer-toolkit`

**MC Dean · v1.0.0 · Design et communication · ✅ actif**

- **Dépôt officiel :** <https://github.com/Owl-Listener/designer-skills> · **Licence :** MIT
- **Description :** aide à expliquer, défendre et transmettre les décisions de design.
- **Fonctionnement :** 7 skills couvrent rationale, case study, présentation, UX writing, adoption du design system et négociation. `/start-here` oriente vers la bonne commande.
- **Commandes :** `/designer-toolkit:start-here`, `/designer-toolkit:write-case-study`, `/designer-toolkit:write-rationale`, `/designer-toolkit:build-presentation`.
- **Configuration :** aucune.
- **Limites :** un rationale solide ne compense pas une décision non testée.

##### `ui-ux-pro-max`

**nextlevelbuilder · v2.15.0 · Design · ✅ actif**

- **Dépôt officiel :** <https://github.com/nextlevelbuilder/ui-ux-pro-max-skill> · **Licence :** MIT
- **Description :** base de connaissances UI/UX interrogeable pour concevoir et auditer des interfaces.
- **Fonctionnement :** 7 skills (`ui-ux-pro-max`, `ui-styling`, `design-system`, `brand`, `slides`, `banner-design`, `design`) s'appuient sur une base locale : styles, palettes, fontes, graphiques, règles UX et stacks (React, Next.js, Vue, Nuxt, Svelte, Astro, SwiftUI, React Native, Flutter, Tailwind, shadcn/ui, Jetpack Compose, Angular, Laravel, JavaFX, Qt, etc.). Le CLI `uipro` installe et met à jour les skills.
- **Commandes :** pas de commande slash propre ; installer avec `/plugin install ui-ux-pro-max@ui-ux-pro-max-skill`, ou `uipro init --ai claude [--global]`, puis `uipro update` / `uipro uninstall`.
- **Configuration :** base locale et scripts de recherche dans le plugin ; `uipro init --ai claude --global` pour un usage global.
- **Limites :** la version « Basic » du dépôt est gratuite ; certaines fonctions sont réservées à l'offre Premium. Les données guident la conception, elles ne remplacent pas les tests.

##### `frontend-design`

**Anthropic · v1.1.1 · Design frontend · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/frontend-design>
- **Description :** génère des interfaces frontend distinctives et production-grade, loin des esthétiques génériques.
- **Fonctionnement :** skill activé automatiquement pour les demandes UI ; choisit une direction esthétique, une typographie, une palette et des animations cohérentes, puis implémente le code.
- **Commandes :** aucune ; déclenchement par demande de design ou d'interface.
- **Configuration :** aucune.
- **Limites :** le goût est subjectif ; vérifier l'accessibilité, les performances et la cohérence avec le design system existant.

##### `microsoft-docs`

**Microsoft · v0.3.1 · Documentation · ✅ actif**

- **Dépôt officiel :** <https://github.com/MicrosoftDocs/mcp>
- **Description :** accès à la documentation officielle Microsoft, aux références API et aux exemples de code.
- **Fonctionnement :** MCP HTTP `https://learn.microsoft.com/api/mcp` exposant `microsoft_docs_search`, `microsoft_docs_fetch` et `microsoft_code_sample_search`. Les skills `microsoft-docs`, `microsoft-code-reference` et `microsoft-skill-creator` exploitent ces outils.
- **Commandes :** outils MCP, pas de commande slash ; CLI optionnel `mslearn` (`npx @microsoft/learn-cli search "..."`).
- **Configuration :** aucune authentification ; `maxTokenBudget` peut borner les réponses ; endpoint OpenAI-compatible expérimental disponible.
- **Limites :** couvre la documentation Microsoft officielle, pas le web général ; les fonctionnalités expérimentales peuvent changer.

##### `qt-development-skills`

**Qt Group · v1.7.3 · Documentation et desktop · ✅ actif**

- **Dépôt officiel :** <https://github.com/TheQtCompanyRnD/agent-skills>
- **Description :** skills d'ingénierie pour le développement Qt C++/QML, avec documentation Qt en direct.
- **Fonctionnement :** 13 skills couvrent revue C++ (lint + 6 agents), revue QML (47+ règles), QML, Canvas2D, UI design, documentation C++/QML, profilage, tests, CMake et extraction/génération Figma. Le MCP `https://qt-docs-mcp.qt.io/mcp` fournit les API Qt 6.12, 6.11, 6.8 LTS et Qt 5.15.
- **Commandes :** aucune commande slash ; skills et MCP automatiques.
- **Configuration :** MCP Qt Docs fourni par le plugin ; l'usage des skills et du MCP implique l'acceptation des conditions Qt AI Services.
- **Limites :** l'IA peut se tromper ; vérifier le code et les API. Les skills sont orientés Qt, pas un framework générique.

##### `security-guidance`

**Anthropic · v2.0.23 · Sécurité · ✅ actif**

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/security-guidance>
- **Description :** revue de sécurité du code généré, en trois couches.
- **Fonctionnement :** couche 1 — avertissements par motifs sur les éditions (injection, XSS, SSRF, secrets codés en dur, crypto faible, etc.) ; couche 2 — revue de diff par LLM au `Stop` ; couche 3 — revue agentique des commits et push. Le `SessionStart` installe l'Agent SDK si nécessaire.
- **Commandes :** aucune commande slash ; hooks automatiques.
- **Configuration :** variables principales — `SECURITY_REVIEW_MODEL`, `SG_AGENTIC_MODEL`, `SG_AGENTIC_CLI_PATH`, `SECURITY_GUIDANCE_DISABLE`, `ENABLE_PATTERN_RULES`, `ENABLE_CODE_SECURITY_REVIEW`, `ENABLE_STOP_REVIEW`, `ENABLE_COMMIT_REVIEW`, `MAX_COMMIT_REVIEWS_PER_HOUR`, `SECURITY_GUIDANCE_PERSIST_SESSIONS`, `SG_DUAL_OR`. Les revues LLM utilisent les credentials Claude Code ou `ANTHROPIC_API_KEY` ou `ANTHROPIC_AUTH_TOKEN`.
- **Limites :** les motifs ne nécessitent aucune authentification ; les revues LLM peuvent être indisponibles sans credentials. Une revue n'est pas un pentest.

#### Plugins désactivés (9)

##### `playwright`

**Microsoft · ⏸️ désactivé · Navigateur**

- **Dépôt officiel :** <https://github.com/microsoft/playwright-mcp>
- **Description :** automatisation de navigateur et tests de bout en bout via MCP Playwright.
- **Fonctionnement :** serveur stdio lancé par `npx @playwright/mcp@latest` ; permet à Claude d'ouvrir des pages, prendre des captures, remplir des formulaires, cliquer et scénariser des parcours.
- **Commandes :** outils MCP, pas de commande slash.
- **Configuration :** Node/npx et navigateurs Playwright ; aucune authentification.
- **Pourquoi désactivé :** version **non épinglée** (`@latest`) — risque de chaîne d'approvisionnement — et timeout de connexion observé le 2026-11-19. Ne pas réactiver sans version épinglée, test isolé et décision explicite.

##### `chrome-devtools-mcp`

**Chrome DevTools · ⏸️ désactivé · Navigateur**

- **Dépôt officiel :** <https://github.com/ChromeDevTools/chrome-devtools-mcp>
- **Description :** contrôle et inspection d'un navigateur Chrome depuis l'agent.
- **Fonctionnement :** serveur stdio `npx --prefix ${PLUGIN_DATA} chrome-devtools-mcp@1.11.0` ; traces de performance, requêtes réseau, messages de console avec stacks source-mappées, automatisation Puppeteer.
- **Commandes :** outils MCP, pas de commande slash.
- **Configuration :** version épinglée `1.11.0` ; Chrome et Node requis.
- **Pourquoi désactivé :** désactivé dans `settings.json` depuis Q4, en attente d'un besoin explicite et d'une revue de sécurité.

##### `context7`

**Upstash · ⏸️ désactivé · Documentation**

- **Dépôt officiel :** <https://github.com/upstash/context7>
- **Description :** documentation versionnée et exemples de code directement depuis les dépôts sources.
- **Fonctionnement :** MCP HTTP `https://mcp.context7.com/mcp?client=claude-code-plugin` ; interroge la documentation à jour plutôt que la mémoire du modèle.
- **Commandes :** outils MCP, pas de commande slash.
- **Configuration :** fonctionne anonymement ; `CONTEXT7_API_KEY` optionnel pour des limites de débit plus élevées.
- **Pourquoi désactivé :** plugin désactivé dans `settings.json` ; cache présent, non installé. Réactivation après vérification de la politique de données et des besoins.

##### `expo`

**Expo · ⏸️ désactivé · Mobile**

- **Dépôt officiel :** <https://github.com/expo/skills/tree/main/plugins/expo>
- **Description :** skills et MCP pour construire, déployer, mettre à jour et déboguer des applications React Native avec Expo.
- **Fonctionnement :** couvre Expo Router, composants SwiftUI et Jetpack Compose, Tailwind, routes API, data fetching, CI/CD, App Store, Play Store, upgrades SDK, composants DOM et distribution dev client. MCP HTTP `https://mcp.expo.dev/mcp`.
- **Commandes :** outils MCP et skills ; pas de commande slash propre.
- **Configuration :** authentification **OAuth** requise.
- **Pourquoi désactivé :** l'authentification est requise et le besoin n'est pas établi sur ce poste.

##### `huggingface-skills`

**Hugging Face · ⏸️ désactivé · IA/ML**

- **Dépôt officiel :** <https://github.com/huggingface/skills>
- **Description :** construire, entraîner, évaluer et utiliser des modèles, datasets et spaces open source.
- **Fonctionnement :** MCP HTTP `https://huggingface.co/mcp?login` et skills associés.
- **Commandes :** outils MCP et skills.
- **Configuration :** authentification **OAuth** requise.
- **Pourquoi désactivé :** authentification requise ; aucun besoin validé sur ce poste.

##### `langfuse`

**Langfuse · ⏸️ désactivé · IA/ML**

- **Dépôt officiel :** <https://github.com/langfuse/skills> · **Référence :** SHA `b86532b`
- **Description :** skills pour Langfuse, plateforme open source d'observabilité LLM.
- **Fonctionnement :** tracing, gestion de prompts et évaluations ; le registre MCP local ne déclare pas de serveur pour ce plugin.
- **Commandes :** skills ; pas de commande slash propre.
- **Configuration :** dépend de l'instance Langfuse et de ses credentials, non configurés ici.
- **Pourquoi désactivé :** pas d'instance Langfuse ni de credentials sur le poste ; plugin non installé.

##### `qdrant-skills`

**Qdrant · ⏸️ désactivé · Données**

- **Dépôt officiel :** <https://github.com/qdrant/skills> · **Référence :** SHA `d2127f6`
- **Description :** skills de recherche vectorielle Qdrant.
- **Fonctionnement :** couvre le scaling, l'optimisation des performances, la qualité de recherche, le monitoring, le déploiement, la migration de modèles, les upgrades de version et les SDK Python, TypeScript, Rust, Go, .NET et Java.
- **Commandes :** skills ; pas de commande slash propre.
- **Configuration :** dépend d'une instance Qdrant ; aucune configurée ici.
- **Pourquoi désactivé :** pas de besoin validé ni d'instance Qdrant sur le poste.

##### `redis-development`

**Redis · ⏸️ désactivé · Données**

- **Dépôt officiel :** <https://github.com/redis/agent-skills/tree/main/plugins/redis-development> · **Référence :** SHA `a84871d`
- **Description :** bonnes pratiques de développement Redis.
- **Fonctionnement :** structures de données, query engine, recherche vectorielle, caching et optimisation des performances.
- **Commandes :** skills ; pas de commande slash propre.
- **Configuration :** dépend d'une instance Redis ; aucune configurée ici.
- **Pourquoi désactivé :** pas de besoin validé ni d'instance Redis sur le poste.

##### `claude-mem`

**Alex Newman · ⏸️ désactivé · Mémoire**

- **Dépôt officiel :** <https://github.com/thedotmack/claude-mem>
- **Description :** mémoire persistante pour Claude Code : la session suivante reprend là où la précédente s'est arrêtée.
- **Fonctionnement :** serveur MCP stdio qui indexe et restitue la mémoire ; hooks associés.
- **Commandes :** outils MCP et hooks du plugin.
- **Configuration :** installation du plugin et de ses hooks ; Bun requis par les hooks.
- **Pourquoi désactivé :** **non vérifié** et dangereux dans son état actuel. Le résolveur peut charger `plugin/scripts/mcp-server.cjs` ou `scripts/mcp-server.cjs` depuis le répertoire courant **avant** les caches ; un dépôt cloné contenant ce chemin détourne le serveur. Bun est absent du poste Linux. Ne pas réactiver avant correction du résolveur, épinglage de version, installation enregistrée, Bun fourni et test isolé.

### 6.8 Marketplaces (6 dépôts)

Un marketplace est un **dépôt Git** qui décrit un ensemble de plugins. Le poste
en connaît **6**, et 24 plugins sont installés au scope `user`. `superpowers`
provient de l'annuaire intégré `anthropic-plugin-directory`, qui n'est pas un
marketplace configuré séparément.

#### Tableau des marketplaces

| Catégorie | Marketplace | Courte description | Description détaillée | Plugins | Actifs |
|---|---|---|---|---|---|
| Officiel Anthropic | `claude-plugins-official` | Annuaire officiel de plugins Claude Code | Répertoire de 316 extensions : outils de développement, productivité et intégrations MCP. La majorité des plugins Anthropic du poste en provient. | 316 | 17 |
| Claude Code | `claude-code-plugins` | Marketplace historique de Claude Code | 12 plugins Anthropic ; ses entrées pointent aujourd'hui vers `claude-plugins-official`. Conservé pour compatibilité et découverte. | 12 | 0 |
| Skills Anthropic | `anthropic-agent-skills` | Skills et plugins Anthropic | 5 plugins : `document-skills`, `example-skills`, `claude-api`, `academy-guide`, `discernment-nudge`. | 5 | 0 |
| Design | `designer-skills` | Suite de design pour l'ère des agents | 33 plugins couvrant recherche, stratégie, UI, systèmes, prototypage, opérations, leadership et accessibilité. 5 plugins sont actifs sur le poste. | 33 | 5 |
| Mémoire | `thedotmack` | Mémoire persistante Claude Code | 2 plugins : `claude-mem` et `cmem-pro`. Aucun n'est actif ; `claude-mem` est désactivé pour risque de résolveur. | 2 | 0 |
| Design UI/UX | `ui-ux-pro-max-skill` | Base de connaissances UI/UX | 1 plugin, `ui-ux-pro-max`, avec 7 skills, une base locale de styles/palettes/fontes et un CLI `uipro`. | 1 | 1 |

#### `claude-plugins-official`

- **Dépôt officiel :** <https://github.com/anthropics/claude-plugins-official>
- **Propriétaire :** Anthropic · **Plugins :** 316 · **Actifs sur le poste :** 17
- **Description :** annuaire officiel qui agrège des extensions Anthropic et
  partenaires. Il contient les LSP, les commandes Git, les workflows de revue,
  les skills de design, les intégrations MCP et de nombreux connecteurs métier.
- **Fonctionnement :** le fichier `.claude-plugin/marketplace.json` décrit chaque
  plugin, sa source et ses métadonnées ; Claude Code résout la source, télécharge
  le plugin dans son cache et l'active selon `enabledPlugins`.
- **Commandes :**
  ```bash
  /plugin marketplace add anthropics/claude-plugins-official
  /plugin install <plugin>@claude-plugins-official
  ```
- **Configuration :** entrée `extraKnownMarketplaces.claude-plugins-official`
  dans `~/.claude/settings.json` ; `known_marketplaces.json` conserve
  l'emplacement local et `installed_plugins.json` la version installée.
- **Limites :** la mention « official » qualifie l'annuaire, pas chaque auteur ;
  vérifier la provenance, la licence et la version du plugin avant activation.
  Toutes les versions ne sont pas encore épinglées (backlog M-24).

#### `claude-code-plugins`

- **Dépôt officiel :** <https://github.com/anthropics/claude-code>
- **Propriétaire :** Anthropic · **Plugins :** 12 · **Actifs sur le poste :** 0
- **Description :** marketplace historique des plugins livrés avec Claude Code :
  `agent-sdk-dev`, `code-review`, `commit-commands`, `explanatory-output-style`,
  `feature-dev`, `frontend-design`, `hookify`, `learning-output-style`,
  `plugin-dev`, `pr-review-toolkit`, `ralph-loop` et `security-guidance`.
- **Fonctionnement :** le marketplace résout ses entrées vers
  `anthropics/claude-plugins-official` (sous `plugins/`), ce qui explique le
  recouvrement avec l'annuaire officiel. Aucun plugin du poste n'est bound à ce
  marketplace, mais les mêmes plugins sont actifs via `claude-plugins-official`.
- **Commandes :**
  ```bash
  /plugin marketplace add anthropics/claude-code
  /plugin install <plugin>@claude-code-plugins
  ```
- **Configuration :** même mécanisme `extraKnownMarketplaces`.
- **Limites :** source historique ; préférer `claude-plugins-official` pour une
  installation nouvelle afin d'éviter les doublons de provenance.

#### `anthropic-agent-skills`

- **Dépôt officiel :** <https://github.com/anthropics/skills>
- **Propriétaire :** Anthropic (Keith Lazuka) · **Plugins :** 5 · **Actifs sur le poste :** 0
- **Description :** skills et plugins Anthropic autonomes :
  - `document-skills` — manipulation de documents ;
  - `example-skills` — exemples de skills ;
  - `claude-api` — référence Claude API ;
  - `academy-guide` — parcours d'apprentissage ;
  - `discernment-nudge` — rappels de discernement.
- **Fonctionnement :** marketplace de skills ; chaque plugin est un paquet de
  compétences, sans dépendance à un serveur MCP.
- **Commandes :**
  ```bash
  /plugin marketplace add anthropics/skills
  /plugin install <plugin>@anthropic-agent-skills
  ```
- **Configuration :** même mécanisme ; aucun plugin de ce marketplace n'est
  actif sur le poste.
- **Limites :** les skills sont des instructions, pas des garanties d'exécution ;
  vérifier leur adéquation au projet.

#### `designer-skills`

- **Dépôt officiel :** <https://github.com/Owl-Listener/designer-skills>
- **Propriétaire :** MC Dean · **Licence :** MIT · **Plugins :** 33 · **Actifs :** 5
- **Description :** suite de design la plus complète du poste : recherche,
  stratégie UX, UI, systèmes de design, prototypage, tests, opérations, delivery,
  leadership, accessibilité et IA. Les 5 plugins actifs sont `design-research`,
  `ux-strategy`, `ui-design`, `design-ops` et `designer-toolkit` ; ils couvrent
  respectivement 14, 12, 19, 9 et 7 skills.
- **Fonctionnement :** chaque plugin expose des skills et des commandes
  namespacées (`/design-research:discover`, `/ui-design:design-screen`, etc.) ;
  le marketplace agrège aussi des collections externes.
- **Commandes :**
  ```bash
  /plugin marketplace add Owl-Listener/designer-skills
  /plugin install design-research@designer-skills
  /plugin install ux-strategy@designer-skills
  /plugin install ui-design@designer-skills
  /plugin install design-ops@designer-skills
  /plugin install designer-toolkit@designer-skills
  ```
- **Configuration :** aucune clé ; les plugins écrivent leurs artefacts dans le
  projet.
- **Limites :** les contenus de design sont des propositions méthodologiques ;
  les tests utilisateurs et l'accessibilité réelle restent nécessaires.

#### `thedotmack`

- **Dépôt officiel :** <https://github.com/thedotmack/claude-mem>
- **Propriétaire :** Alex Newman · **Plugins :** 2 · **Actifs :** 0
- **Description :** marketplace de mémoire persistante : `claude-mem` (mémoire
  des sessions) et `cmem-pro` (variante pro).
- **Fonctionnement :** `claude-mem` installe un serveur MCP stdio et des hooks
  qui indexent et restituent la mémoire. Le paquet est présent en cache en
  version 17.2.4, mais **non installé**.
- **Commandes :**
  ```bash
  /plugin marketplace add thedotmack/claude-mem
  /plugin install claude-mem@thedotmack
  ```
- **Configuration :** hooks du plugin et Bun pour leur exécution ; aucune
  configuration active sur le poste.
- **Limites :** **ne pas réactiver** avant correction du résolveur qui peut
  charger un script depuis le répertoire courant, épinglage de version,
  installation enregistrée, Bun fourni et test isolé. Voir [§6.5](#65-serveurs-mcp-8).

#### `ui-ux-pro-max-skill`

- **Dépôt officiel :** <https://github.com/nextlevelbuilder/ui-ux-pro-max-skill>
- **Propriétaire :** nextlevelbuilder · **Licence :** MIT · **Plugins :** 1 · **Actifs :** 1
- **Description :** marketplace mono-plugin pour `ui-ux-pro-max`, base de
  connaissances UI/UX avec 7 skills, styles, palettes, fontes, graphiques,
  règles UX et stacks.
- **Fonctionnement :** le plugin charge une base locale interrogeable et des
  scripts de recherche ; le CLI `uipro` installe les skills dans un projet ou au
  niveau global.
- **Commandes :**
  ```bash
  /plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill
  /plugin install ui-ux-pro-max@ui-ux-pro-max-skill
  uipro init --ai claude --global
  uipro update --global
  ```
- **Configuration :** base locale et scripts dans le plugin ; `uipro init` pour
  un projet, `--global` pour `~/.claude/skills/`.
- **Limites :** version Basic gratuite ; fonctions Premium séparées ; les
  recommandations restent à valider par des tests.

#### Gérer les marketplaces

| Commande | Effet |
|---|---|
| `/plugin` | Ouvre le gestionnaire de plugins et de marketplaces. |
| `/plugin marketplace add <owner/repo>` | Ajoute un marketplace GitHub. |
| `/plugin install <plugin>@<marketplace>` | Installe un plugin depuis un marketplace connu. |

La configuration correspondante vit dans `~/.claude/settings.json` :

```json
{
  "extraKnownMarketplaces": {
    "claude-plugins-official": {
      "source": {
        "source": "github",
        "repo": "anthropics/claude-plugins-official"
      }
    }
  }
}
```

> **Provenance :** un marketplace tiers exécute du code et des instructions.
> Vérifier le dépôt, l'auteur, la licence, les scripts d'installation et la
> version avant de l'ajouter. Le registre local `known_marketplaces.json` et
> `installed_plugins.json` documentent l'état réel, pas les intentions.

---

## 7. Installation

### 7.1 Prérequis

| Outil | Version / remarque |
|---|---|
| Node.js | 24.x |
| npm | fourni par NodeSource sous Debian/Ubuntu ; ne pas installer le paquet `npm` Debian en plus |
| Python | 3.13, avec `venv` |
| Git | 2.x |
| Claude Code | dans le `PATH` |
| Dépendances de validation | `jsonschema==4.25.1`, `PyYAML==6.0.3` (`requirements-dev.txt`) |

Préparer l'environnement Python :

```bash
# Linux / WSL
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt

# Windows
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
```

`verify.mjs` résout l'interpréteur dans cet ordre : `CLAUDE_CONFIG_PYTHON`,
`.venv` du dépôt, puis `python3` (Windows : `python`).

### 7.2 Linux / WSL

```bash
# Simulation : diagnostic + deploy sans écriture
bash install/install.sh --profile developer

# Écriture réelle
bash install/install.sh --apply --profile developer
```

Options : `--machine <nom>`, `--target <dir>`, `--ref <ref>`, `--from-github`,
`--no-plugin`. Avec `--apply`, les plugins GPLMS et headless-browser sont
installés par défaut ; voir [§19](#19-plugin-gplms) et
[§20](#20-plugin-headless-browser).

Pour tout installer — configuration, plugins, console et commande
`claude-config-ui` — utiliser le bootstrap du
[Démarrage rapide](#démarrage-rapide).

### 7.3 Windows

```powershell
# Simulation
powershell -File install/install.ps1 -Profile developer

# Écriture réelle
powershell -File install/install.ps1 -Apply -Profile developer
```

Options : `-Machine`, `-Target`, `-Ref`, `-FromGitHub`, `-NoPlugin`, `-Help`.
Avec `-Apply`, les plugins GPLMS et headless-browser sont installés par défaut ;
`-NoPlugin` les désactive.

> Le chemin Windows n'a **pas** été exécuté dans la validation actuelle. Les
> chemins, PowerShell 5.1 et les droits restent à vérifier sur un hôte réel.

### 7.4 Depuis GitHub

```bash
# Linux / WSL
CLAUDE_CONFIG_REPO_URL=https://github.com/Memnoch9178/claude-config.git \
  bash install/install.sh --from-github --ref <tag-ou-branche> --apply
```

```powershell
# Windows
$env:CLAUDE_CONFIG_REPO_URL = "https://github.com/Memnoch9178/claude-config.git"
powershell -File install/install.ps1 -FromGitHub -Ref <tag-ou-branche> -Apply
```

Le clone se fait dans un répertoire temporaire. Aucun jeton n'est placé dans
l'URL ; l'authentification éventuelle relève de Git.

### 7.5 Ce que fait l'installateur

1. Vérifie `node`, `git`, Python et la présence de `claude`.
2. Exécute `doctor --json` ; une erreur (code 2) arrête l'installation.
3. Appelle `deploy` avec l'OS détecté, le profil et la cible.
4. `--apply` déploie les hooks, les agents, `CLAUDE.md`, les règles et les
   skills (`--with-hooks --with-agents --with-claude-md --with-rules
   --with-skills`). L'installateur ajoute donc la règle `browser.md` et la
   section « Navigateur headless » par défaut.
5. Installe les plugins `gplms` et `headless-browser` depuis la marketplace,
   sauf `--no-plugin`.

Il ne fait **aucun** `sudo`, aucun push, et n'installe pas Claude Code lui-même.

---

## 8. Configuration

### 8.1 Fournisseur DeepSeek

```text
ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic
ANTHROPIC_MODEL=deepseek-flash[1m]
```

Le catalogue `core/models/catalog.json` recense les identifiants vérifiés. Ne pas
inventer d'identifiant : `doctor` signale un modèle absent du catalogue.

### 8.2 Variables et répertoires

| Variable | Effet |
|---|---|
| `CLAUDE_CONFIG_DIR` | Répertoire de configuration Claude (défaut `~/.claude`). |
| `CLAUDE_PROJECTS_ROOT` | Racine des projets, utilisée par les hooks et `doctor`. |
| `CLAUDE_CONFIG_PYTHON` | Interpréteur Python prioritaire pour `verify`/`doctor`. |
| `TASK_OBSERVER_ROOT` | Racine de l'espace Task-observer (défaut `$CLAUDE_CONFIG_DIR/task-observer`). |
| `REPOSITORY_ROOT` | Racine du référentiel pour la résolution. |
| `SUPERVISOR_TOKEN` | Jeton du superviseur ; obligatoire hors boucle locale. |

Sous Linux, XDG (`XDG_DATA_HOME`, `XDG_CACHE_HOME`, `XDG_STATE_HOME`) est
respecté. Aucun chemin utilisateur n'est codé dans les sources.

### 8.3 Permissions

La base porte `defaultMode: acceptEdits`, `disableBypassPermissionsMode:
disable`, 49 règles `allow`, 35 `ask` et 45 `deny`. Les règles `deny` couvrent
notamment `.env`, `~/.ssh`, `~/.aws`, `~/.azure`, `~/.kube`, `~/.config/gh`,
`~/.git-credentials`, `~/.npmrc`, `~/.docker/config.json`, les credentials
Claude, l'exécution inline `node -e/--eval/-p`, `git push --force`,
`git reset --hard`, `git clean -fdx`, `git filter-branch`, `gh repo delete`,
`gh release delete`, `gh auth status --show-token`. Depuis l'ADR-0009, les
lectures Git/gh et quelques outils locaux revus sont autorisés ; `git push`,
les mutations `gh`, `grep`, `node` non listé, `npm run/test`, `pnpm`, `python`
et `py` demandent une validation. Exception explicite ADR-0011 :
`Bash(bash *)` est autorisé à la demande de l'utilisateur ; l'attestation
`core/settings/permissions-overrides.json` porte la raison, l'ADR et une date
d'expiration. `doctor` et `privilege-audit` continuent de le signaler ; une
règle large sans attestation valide reste une erreur. `docker push`, `npm publish` et les autres publications externes
restent en `ask` et couvertes par `publish-gate`.

**Limite :** les règles `Read(...)` ne protègent pas contre un interpréteur
autorisé après confirmation ; l'isolation système reste la seule barrière
solide.

### 8.4 Surcharge machine

`machines/<machine>.json` porte les chemins et exécutables propres à un poste,
jamais de secret. La machine observée est `machines/pc-guillaume.json` ; elle est
résolue au rendu, pas recopiée dans `core/`.

### 8.5 Secrets

- La clé n'est jamais versionnée, affichée ni journalisée.
- `doctor` vérifie seulement la présence d'un jeton dans `settings.json` ou
  l'environnement ; il ne lit pas les coffres.
- Aucune commande d'écriture de clé n'est fournie : utiliser le mécanisme
  d'authentification natif ou le coffre du système, sans coller la clé dans un
  shell journalisé.
- `node tools/smoke.mjs --live` est un appel facturable explicite ; il n'est
  jamais lancé par `doctor` ni par la porte de validation.

---

## 9. Utilisation et commandes

### 9.1 Index des commandes

| Commande | Rôle |
|---|---|
| `node tools/lifecycle.mjs <commande>` | Interface unique du cycle de vie. |
| `node tools/verify.mjs` | Schémas + tous les tests + scan de secrets. |
| `node tools/doctor.mjs` | Diagnostic lecture seule (18 contrôles). |
| `node tools/render.mjs` | Rendu des settings vers stdout ou un fichier. |
| `node tools/deploy.mjs` | Déploiement simulé ou réel vers une cible. |
| `node tools/mem-backup.mjs` | Sauvegarde/vérification/restauration de la mémoire. |
| `node tools/secret-scan.mjs` | Scan de secrets du dépôt ou de l'index. |
| `node tools/models.mjs` | Catalogue de modèles depuis l'API ou une fixture. |
| `node tools/smoke.mjs` | Test fumée DeepSeek (simulation ou `--live`). |
| `node tools/orchestrator/cli.mjs` | File locale : `enqueue`, `status`, `run`. |
| `node tools/supervisor/server.mjs` | Console/API lecture seule. |
| `bash install/install.sh` / `install.ps1` | Installation Linux/Windows de la configuration. |
| `bash install/claude-config-ui.sh` | Bootstrap complet : clone, configuration, plugins, console, ouverture. |
| `claude-config-ui` | Commande globale : vérifie, démarre ou réutilise le pont, ouvre la fenêtre avec le projet courant. |

### 9.2 `lifecycle.mjs`

```text
usage: node tools/lifecycle.mjs <commande> [options]

  doctor       diagnostic de l'environnement et de la cible
  inventory    inventaire machine-readable du referentiel
  status       etat du depot, de la cible et de la derive
  validate     execute tools/verify.mjs
  render       execute tools/render.mjs
  deploy       execute tools/deploy.mjs (simulation par defaut)
  backup       execute tools/mem-backup.mjs backup
  restore      execute tools/mem-backup.mjs restore
  secret-scan  execute tools/secret-scan.mjs

Options communes a inventory/status : --repo <dir>, --target <dir>, --json
```

Codes de sortie : ceux de l'outil délégué ; 2 pour une commande ou une option
inconnue. `inventory` est toujours du JSON ; `status` sort en texte ou JSON.

### 9.3 `doctor.mjs`

```text
usage: node tools/doctor.mjs [options]
  --json            sortie JSON
  --target <dir>    repertoire de configuration observe (defaut : resolution)
  --repo <dir>      racine du referentiel
  --help            cette aide
```

Codes : 0 conforme, 1 avertissement, 2 erreur. Contrôles : plateforme, Node et
conflit NodeSource/npm Debian, dépendances Python, Git/gh, version Claude Code,
fournisseur DeepSeek, mode de permissions, règles larges, chemins utilisateur,
hooks, MCP, Task-observer, dérive.

### 9.4 `render.mjs`

```text
node tools/render.mjs --os <windows|linux> --profile <nom> [options]

  --os <nom>          windows | linux (obligatoire)
  --profile <nom>     profil dans core/settings/profiles (obligatoire)
  --machine <nom>     surcharge machines/<nom>.json (facultatif)
  --out <fichier>     ecrit le rendu ; sans cette option, sortie standard
  --check             compare le rendu a --out sans ecrire ; 1 si derive
  --root <dir>        racine du referentiel (tests)
  --home <dir>        surcharge du repertoire personnel (rendu croise)
  --claude-dir <d>    surcharge de ~/.claude (rendu croise)
  --projects-root <d> surcharge de la racine des projets
  --temp <dir>        surcharge du repertoire temporaire
  --node <fichier>    surcharge de l executable node
  --bash <fichier>    surcharge de l executable bash
  --python <nom>      surcharge de l interpreteur python
  --arch <nom>        surcharge de l architecture
```

### 9.5 `deploy.mjs`

```text
node tools/deploy.mjs --target <dir> --os <windows|linux> --profile <nom> [options]

  --target <dir>      repertoire cible (obligatoire)
  --os <nom>          windows | linux (doit correspondre au poste)
  --profile <nom>     profil (obligatoire)
  --machine <nom>     surcharge machine (facultatif)
  --apply             ecrit reellement (sinon simulation)
  --check             verifie la derive, code 1 si different
  --with-hooks        copie les cinq hooks
  --with-agents       copie les definitions d agents (sauf README.md)
  --with-claude-md    rend et ecrit CLAUDE.md pour l OS cible
  --with-rules        copie les modules de regles (sauf README.md)
  --with-skills       copie les skills du referentiel
  --restore <file>    restaure une sauvegarde de settings.json
  --root <dir>        racine du referentiel
```

Le déploiement refuse un `--os` différent du poste et une cible incohérente avec
`CLAUDE_DIR`. Sans `--apply`, rien n'est écrit.

### 9.6 Autres commandes

```bash
node tools/verify.mjs                 # porte locale
node tools/verify.mjs --list          # affiche les trois étapes
node tools/secret-scan.mjs            # tout le dépôt
node tools/secret-scan.mjs --staged   # index seulement

node tools/mem-backup.mjs backup [--source <dir>] [--out <dir>]
node tools/mem-backup.mjs check <sauvegarde>
node tools/mem-backup.mjs restore <sauvegarde> --to <dir>

node tools/models.mjs [--fixture <file>] [--out <file>] [--base-url <url>] [--ttl <s>]
node tools/smoke.mjs [--live] [--model <id>]

node tools/orchestrator/cli.mjs enqueue --queue <f> --tasks <fichier.json>
node tools/orchestrator/cli.mjs status  --queue <f> [--json]
node tools/orchestrator/cli.mjs run     --queue <f> --owner <nom> [--once] [--live]

node tools/supervisor/server.mjs [--port 7317] [--host 127.0.0.1] [--queue <f>] \
  [--root <dir>] [--tls-cert <f>] [--tls-key <f>]
```

`mem-backup --help` n'est pas une commande supportée ; utiliser les sous-commandes
ci-dessus. `orchestrator/cli.mjs --help` n'est pas supporté non plus.

---

## 10. Exemples

### 10.1 Diagnostiquer un poste

```bash
node tools/lifecycle.mjs doctor
node tools/lifecycle.mjs doctor --json --target ~/.claude > /tmp/doctor.json
```

### 10.2 Rendre et comparer les settings

```bash
node tools/render.mjs --os linux --profile developer --out /tmp/settings.json
node tools/render.mjs --os linux --profile developer --out /tmp/settings.json --check
```

### 10.3 Déployer vers une cible temporaire

```bash
TARGET=$(mktemp -d)
node tools/deploy.mjs --os linux --profile developer --target "$TARGET" --apply \
  --with-hooks --with-agents --with-claude-md --with-rules --with-skills
node tools/deploy.mjs --os linux --profile developer --target "$TARGET" --check \
  --with-hooks --with-agents --with-claude-md --with-rules --with-skills
```

### 10.4 Sauvegarder et restaurer la mémoire

```bash
node tools/mem-backup.mjs backup --out /tmp/claude-mem-backup
node tools/mem-backup.mjs check /tmp/claude-mem-backup/<sauvegarde>
node tools/mem-backup.mjs restore /tmp/claude-mem-backup/<sauvegarde> --to /tmp/restore
```

### 10.5 Orchestrer une file locale

```bash
node tools/orchestrator/cli.mjs enqueue --queue /tmp/queue.json --tasks tasks.json
node tools/orchestrator/cli.mjs status  --queue /tmp/queue.json --json
node tools/orchestrator/cli.mjs run     --queue /tmp/queue.json --owner w1 --once
```

### 10.6 Superviseur local

```bash
node tools/supervisor/server.mjs --port 7317
# puis http://127.0.0.1:7317/
```

Si `SUPERVISOR_TOKEN` est défini, le jeton passe uniquement par l'en-tête
`Authorization: Bearer` ; le paramètre `?token=` est refusé. Hors boucle locale,
le jeton et TLS (`--tls-cert`, `--tls-key`) sont obligatoires ; la console
demande le jeton dans un champ masqué et le conserve en `sessionStorage`.

### 10.7 Test fumée DeepSeek

```bash
node tools/smoke.mjs                 # simulation, aucun appel
node tools/smoke.mjs --live          # appel facturable explicite
```

---

## 11. Validation et tests

```bash
node tools/verify.mjs
```

La porte exécute trois étapes :

1. **Schémas** : méta-validation des cinq contrats, instances réelles, fixtures
   négatives.
2. **Tests** : tous les fichiers `tests/**/*.test.mjs` découverts.
3. **Secrets** : scan du dépôt, sans imprimer les valeurs.

Résultat au 2026-12-05 :

| Indicateur | Valeur |
|---|---|
| Tests | **259 / 259** |
| Contrôles de schémas | 31 |
| Fichiers scannés | 299 |
| Secrets détectés | 0 |
| `doctor` sur la cible | 0 erreur, 3 avertissements |

Codes de sortie : 0 si tout passe, 1 si une étape échoue, 2 si une étape n'a pas
pu tourner (commande absente ou dépendances Python manquantes). `--list` affiche
les trois étapes sans rien lancer.

Suites principales :

| Suite | Contenu |
|---|---|
| `tests/schemas/` | Contrats CT-01 à CT-05 |
| `tests/render/` | Fusion, conflits, déterminisme, dérive |
| `tests/deploy/` | Sauvegarde, manifeste, provenance, restauration, dérive |
| `tests/hooks/` | checkpoint, no-script-edit, publish, secret-scan |
| `tests/orchestrator/` | file, verrou, worker, CLI, fencing, bail |
| `tests/supervisor/` | santé, auth, TLS, lecture seule |
| `tests/tools/` | verify, doctor, lifecycle, manifeste, workflow, backup |
| `tests/portability/` | chemins utilisateur, plateforme |
| `tests/ui/` | moteur de fusion, archive ZIP, build déterministe, installateurs |

La CI `.github/workflows/validate.yml` déclare une matrice Ubuntu/Windows,
`workflow_dispatch`, des permissions `contents: read`, des actions épinglées
par SHA, une concurrence annulable et un timeout, puis exécute
`node tools/privilege-audit.mjs` et `node tools/verify.mjs`. GitHub Actions
refuse de démarrer les jobs le 2026-12-06 : « account is locked due to a
billing issue ». Le check requis n'est donc pas armé et la matrice distante
n'est **pas** prouvée ; la porte locale reste la preuve exécutée.

---

## 12. Sécurité

### 12.1 Mesures présentes

- Aucun secret versionné ; `.gitignore` exclut `.env`, clés, surcharges locales.
- `secret-scan` avant écriture et dans la porte ; `secret-scan:allow` limité à
  `tests/**` et aux fichiers de motifs (M-07).
- Hooks `publish-gate` (validation avant publication de paquets/conteneurs et
  déploiement ; `git`/`gh` hors gate par décision explicite), `checkpoint-gate`
  (décision avant édition source), `no-script-edit` (édition par script refusée).
- Permissions `acceptEdits`, `disableBypassPermissionsMode`, listes `ask`/`deny`.
- Superviseur : jeton en en-tête, TLS obligatoire hors boucle locale, lecture
  seule.
- Worker : prompt par stdin, `shell: false`, commandes `.cmd` personnalisées
  refusées sous Windows.
- Verrou avec jeton de propriétaire ; bail renouvelable ; fencing monotone.
- Déploiement : sauvegarde, écriture atomique, manifeste, provenance.

### 12.2 Risques résiduels

| Risque | État |
|---|---|
| Interpréteurs génériques | réduit — `Bash(node *)`, `python *`, `pnpm *`, `py *` en `ask` (M-06) |
| Exemptions `secret-scan` | réduit — marque honorée seulement sous `tests/**` et fichiers de motifs (M-07) |
| Politiques d'échec des hooks | documentées et testées ; fail-open résiduel sur `cd` indécidable (M-08) |
| Isolation des agents/workers | non implémentée — backlog M-27 |
| `claude-mem` | désactivé, résolveur non corrigé |
| Fencing des ressources externes | non implémenté — backlog M-09 |
| Superviseur RBAC/OIDC | absent |

Les hooks, prompts et règles textuelles ne sont **pas** une frontière de sécurité
suffisante : l'isolation système reste nécessaire pour les profils à risque.

---

## 13. Maturité, limites et feuille de route

Le référentiel `docs/maturity/registry.json` couvre **43 domaines** avec des
niveaux M0–M6 et des preuves.

| Niveau | Nombre | Exemples |
|---|---|---|
| M4 | 1 | Résolution de chemins/plateforme |
| M3 | 16 | Configuration, déploiement, hooks, agents, tests, CLI |
| M2 | 12 | Installation, sécurité, permissions, MCP, orchestrateur, interface web |
| M1 | 9 | Isolation, capacités, plugins, CI, observabilité |
| M0 | 3 | Routage des modèles, Docker, performance |

**Aucun domaine M5/M6.** Verdict : **opérationnel dans un périmètre limité** —
configuration locale, validation, déploiement simulé, orchestration locale et
superviseur lecture seule ; non industrialisé ni qualifié pour la production
distribuée.

Limites connues :

- Windows natif et WSL non exécutés sur un hôte réel ; l'installateur PowerShell
  a été exécuté sous PowerShell 7.4.6 sur Linux (install/check/uninstall et
  `-WithCli`), pas sous Windows PowerShell 5.1.
- CI distante non exécutée : GitHub Actions refuse les jobs pour facturation
  du compte ; check requis non armé.
- `deploy --apply` et restauration testés sur cibles jetables, pas sur la
  configuration live.
- Fenêtre `--app` non observée graphiquement (pas d'affichage) ; le lanceur est
  testé avec un faux navigateur et la page avec Chrome headless.
- File System Access détecté sous Chromium headless ; le sélecteur de dossier
  n'est pas automatisé.
- Pas de Docker, benchmark, évaluation continue ni routage de modèles.
- Isolation non implémentée ; les interpréteurs génériques restent en `ask`.
- Manifeste de déploiement partiel sur la validation des écarts autorisés.

Backlog détaillé : `docs/maturity/backlog.md`. État de reprise :
`docs/maturity/progress.md`.

---

## 14. Dépannage

| Symptôme | Cause probable | Action |
|---|---|---|
| `verify` échoue sur `schemas` | PyYAML/jsonschema absents de l'interpréteur | Créer `.venv`, installer `requirements-dev.txt`, ou définir `CLAUDE_CONFIG_PYTHON` |
| `doctor` signale NodeSource/npm | `nodejs` NodeSource et `npm` Debian coexistent | Retirer `npm` Debian ; NodeSource fournit npm |
| `deploy` refuse l'OS | `--os` différent du poste | Utiliser l'OS détecté ; un rendu croisé exige les options de contexte |
| `deploy` refuse la cible | `--target` différent de `CLAUDE_DIR` | Déployer vers `CLAUDE_CONFIG_DIR` ou `~/.claude` |
| `--check` sort en 1 | Dérive entre rendu et cible | Examiner le diff, puis `--apply` après sauvegarde |
| `doctor` signale un drift | Cible plus ancienne que le dépôt | Redéployer, ou accepter la dérive documentée |
| Hooks absents | Déploiement sans `--with-hooks` | `deploy --apply --with-hooks` |
| Superviseur 401 | Jeton absent ou en URL | Utiliser l'en-tête `Authorization: Bearer` |
| Superviseur refuse de démarrer | Hors boucle locale sans TLS | Fournir `--tls-cert` et `--tls-key` |
| CI sans job (`startup_failure`) | Facturation GitHub : « account is locked due to a billing issue » | Régulariser le compte, puis exécuter le workflow ; en attendant, `node tools/verify.mjs` en local |
| `smoke --help` échouait | Variable locale masquant la fonction | Corrigé en 0.26.1 |

---

## 15. Documentation

| Document | Sujet |
|---|---|
| `docs/README.md` | Index de la documentation |
| `docs/guides/installation-linux.md` | Installation Linux/WSL |
| `docs/guides/installation-windows.md` | Installation Windows |
| `docs/guides/cycle-de-vie.md` | Commandes `lifecycle` |
| `docs/guides/diagnostic.md` | `doctor` et limites |
| `docs/guides/configuration-deepseek.md` | DeepSeek, auth, non-basculement |
| `docs/adr/` | ADR-0001 à ADR-0011 |
| `ui/README.md` | Console web autonome : installation, vues, sécurité et limites |
| `core/agents/README.md` | Catalogue des 16 agents et contrat CT-02 |
| `core/hooks/README.md` | Hooks et garde-fous |
| `docs/runbooks/isolation.md` | Isolation |
| `docs/runbooks/deploy.md` | Déploiement |
| `docs/reference/rules-index.json` | Index des 16 règles |
| `docs/reference/skills-catalog.md` | Catalogue des plugins/skills |
| `docs/reference/agent-delegation.md` | Délégation et contrats |
| `docs/maturity/` | Registre, backlog, traçabilité, progression |
| `docs/reports/` | Audit, validation, intégration, permisisons, MCP, final |
| `tests/schemas/README.md` | Contrats et limites |
| `tools/README.md` | Référence des outils |
| `CHANGELOG.md` | Historique des versions |

---

## 16. Contribuer

1. Travailler dans une branche ou un worktree isolé ; ne pas éditer `~/.claude`.
2. Modifier les sources, jamais les artefacts déployés.
3. Lancer `node tools/verify.mjs` et `node tools/lifecycle.mjs doctor` avant de
   proposer un changement.
4. Un propriétaire par fichier lors d'un travail multi-agents.
5. Aucun secret, aucune donnée personnelle, aucun chemin utilisateur codé en dur.
6. Documenter toute décision non évidente en ADR et mettre à jour le changelog.
7. Ne pas pousser, publier ou déployer sans autorisation explicite.

---

## 17. Interface web autonome

Le dépôt fournit une **console web mono-fichier** : `ui/dist/claude-config-ui.html`.
La page contient le HTML, le CSS, le JavaScript, les catalogues et les schémas.

- **Mode statique** : ouverture directe en `file://`, aucun backend, CSP
  `connect-src 'none'`, gestion File System Access ou export ZIP.
- **Mode application** : un lanceur démarre un pont local sur `127.0.0.1`,
  ouvre Chromium/Edge en `--app` (fenêtre dédiée, sans menus ni barre d’adresse)
  et expose des actions CLI allowlistées. La CSP du pont passe à
  `connect-src 'self'` ; aucun accès réseau externe n’est ouvert.
- **Console de pilotage** : sections repliables avec sous-sections, routes
  récentes, compteurs, recherche, palette `Ctrl K`, drawer mobile, tableau de
  bord avec état en direct et anneau de préparation, actions rapides,
  checklist, densité persistante, raccourcis `?`/`r`/`t`/`l` et séquences `g`.
  Le diagnostic est copiable/exportable en JSON sans secret ; la santé du pont
  est actualisée en arrière-plan ; les animations respectent
  `prefers-reduced-motion`.

### 17.1 Installation en une commande

La méthode recommandée est le bootstrap global du [Démarrage rapide](#démarrage-rapide) :
il installe la configuration, les plugins GPLMS et headless-browser, la console
et la commande `claude-config-ui`. Pour n'installer que la console, utiliser le
script `install-ui.sh` ci-dessous.

```bash
# Linux, macOS, WSL — console seule
curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.sh | bash
```

```powershell
# Windows
powershell -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.ps1 | iex"
```

Pour transmettre des options à l'installateur Bash, utiliser `bash -s --` :

```bash
# installe aussi le dépôt CLI dans l'installation
curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.sh | bash -s -- --with-cli
```

Sous Windows, télécharger le script puis l'exécuter localement avec `-File` pour
passer `-WithCli` :

```powershell
powershell -ExecutionPolicy Bypass -File .\install-ui.ps1 -WithCli
```

**Commande globale.** Le bootstrap installe `claude-config-ui` dans
`${XDG_BIN_HOME:-$HOME/.local/bin}`. Depuis n'importe quel répertoire :

```bash
cd /chemin/du/projet
claude-config-ui
```

La commande vérifie l'installation, démarre ou réutilise le pont persistant,
ouvre la fenêtre et transmet le répertoire courant comme projet de référence.
Le pont écrit son état dans
`${XDG_STATE_HOME:-$HOME/.local/state}/claude-config-ui/bridge.json` ; une
seconde invocation réutilise le même PID et le même port.

L'installateur vérifie la **version**, la **taille** et l'empreinte **SHA-256**,
compare avec l'installation existante, met à jour si nécessaire, conserve
l'ancienne version, installe le pont, le lanceur et les artefacts **PWA**
(`manifest.webmanifest`, `sw.js`, `icon.svg`), puis ouvre la page. Il ne demande
ni `sudo`, ni administrateur, et ne supprime que ses propres fichiers.

| Option | Effet |
|---|---|
| `--check` / `-Check` | Compare installé et distant, sans écrire. |
| `--dry-run` / `-DryRun` | Affiche les actions sans écrire. |
| `--force` / `-Force` | Réinstalle même si la version est identique. |
| `--uninstall` / `-Uninstall` | Retire l'installation et le lanceur. |
| `--clean` / `-Clean` | Retire les anciennes versions conservées. |
| `--no-open` / `-NoOpen` | N'ouvre pas le navigateur. |
| `--ref <ref>` / `-Ref` | Branche ou tag à télécharger. |
| `--from <dir>` / `-From` | Utilise un artefact local (tests). |
| `--repo <dir>` / `-Repo` | Dépôt claude-config pour le pont CLI et le mode application. |
| `--with-cli` / `-WithCli` | Télécharge le dépôt CLI dans l'installation si `--repo` / `-Repo` est absent (git, ou archive). |

Les options PowerShell correspondantes sont `-Check`, `-DryRun`, `-Force`,
`-Uninstall`, `-Clean`, `-NoOpen`, `-Ref`, `-From`, `-Repo` et `-Yes`.

**Cycle d'installation**

```mermaid
sequenceDiagram
  autonumber
  actor U as Utilisateur
  participant R as GitHub raw
  participant S as install-ui.sh
  participant B as Navigateur
  U->>R: curl .../install-ui.sh
  R-->>U: script
  U->>S: exécution
  S->>R: GET ui/dist/manifest.json
  R-->>S: version + SHA-256
  S->>R: GET ui/dist/claude-config-ui.html
  R-->>S: artefact
  S->>S: vérifie taille + SHA-256
  alt version identique
    S-->>U: déjà installé
  else version différente
    S->>S: conserve l'ancienne version
    S->>S: installe atomiquement
  end
  S->>B: ouvre file://...
  B-->>U: console locale
```

### 17.2 Vues disponibles

| Vue | Fonction |
|---|---|
| Tableau de bord | Version, profil, OS, artefacts, santé, cible et capacités. |
| Configuration | Édition des couches base/profil/OS/machine, contexte de poste, fusion, diagnostics. |
| Artefacts | Sélection et aperçu de `settings.json`, `CLAUDE.md`, hooks, agents, règles et skills. |
| Catalogue | 16 règles, 16 agents, 2 skills, 5 hooks, 8 serveurs MCP, 2 modèles et 18 placeholders ; ajout, modification et suppression en mémoire (JSON validé), export et réinitialisation. |
| Plugins | 33 plugins et 6 marketplaces avec dépôt, commandes et configuration. |
| Déploiement | Diff avec la cible, sauvegarde, écriture, vérification, restauration et désinstallation. |
| Opérations CLI | Diagnostic, inventaire, état, validation, scan de secrets, smoke test, build UI, rendu JSON, déploiement, désinstallation, plugins et mise à jour via le pont local. |
| Supervision | Santé, file, modèles, MCP et sauvegardes du superviseur, en lecture seule via le pont ; URL et jeton en environnement. |
| Maintenance | Manifeste, contrôle SHA-256, sauvegardes, nettoyage et diagnostic exportable. |
| À propos | Installation, sécurité, options et compatibilité du navigateur. |

### 17.3 Gestion directe ou export

- **Chromium, Edge, Brave** : l'API File System Access permet de choisir un
  dossier cible, lire les fichiers existants, calculer un diff, sauvegarder sous
  `claude-config-backups/<horodatage>/`, écrire les artefacts, produire un
  manifeste, vérifier les empreintes, restaurer une sauvegarde, retirer un
  fichier ciblé et désinstaller uniquement les fichiers listés.
- **Firefox et navigateurs sans File System Access** : la page reste complète en
  lecture et propose un **ZIP** avec les artefacts, `settings.deploy-manifest.json`,
  `deploy.sh` et `README-DEPLOY.md`.

En **mode statique**, l'interface ne peut pas exécuter de commande shell. En
**mode application**, le pont local exécute uniquement les actions CLI
allowlistées ; il n'offre pas de shell arbitraire. Les opérations qui exigent une
élévation, Docker ou l'installation de Claude Code restent explicites dans la
CLI.

| Navigateur | Lecture / génération | Écriture directe | Export ZIP |
|---|---|---|---|
| Chromium, Edge, Brave | ✅ | ✅ File System Access | ✅ |
| Firefox | ✅ | ⏸️ API absente | ✅ |
| Safari | ✅ | ⏸️ API absente | ✅ |
| Mode `file://` | ✅ | dépend du navigateur | ✅ |

```mermaid
stateDiagram-v2
  [*] --> SansCible
  SansCible --> CibleChoisie: showDirectoryPicker
  CibleChoisie --> Diff: lecture + comparaison
  Diff --> Sauvegarde: Appliquer
  Sauvegarde --> Ecriture: copies de sauvegarde
  Ecriture --> Verification: manifeste + SHA-256
  Verification --> CibleChoisie: actualiser
  Verification --> Restauration: sauvegarde
  Restauration --> CibleChoisie: réécriture
  Verification --> Desinstallation: fichiers du manifeste
  Desinstallation --> [*]
```

### 17.4 Sécurité et construction

- CSP statique : `default-src 'none'`, `connect-src 'none'`, `object-src 'none'`.
- CSP du pont : `connect-src 'self'` et nonce aléatoire par page sur `127.0.0.1` uniquement.
- Aucun CDN, aucune police distante, aucune télémétrie, aucun secret lu ou stocké.
- Chemins normalisés ; `..`, chemins absolus et lecteurs Windows refusés.
- Désinstallation limitée au manifeste ; sauvegarde avant remplacement.
- Une seule action à la fois, limite de 30 actions par minute, annulation explicite.
- Journal d'audit JSONL en `0600`, options sensibles rédigées avant écriture.
- `node ui/build.mjs --check` vérifie que `ui/dist` correspond aux sources.
- `node --test tests/ui/*.test.mjs` couvre le moteur, l'archive ZIP, le build et
  les installateurs.

**Limites :** la gestion directe dépend du navigateur ; les installateurs
Windows n'ont pas été exécutés sur un hôte Windows dans la validation courante.
Les plugins sont documentés depuis un instantané local en mode statique ; en
mode application, l'UI peut les lister, installer, mettre à jour et désinstaller
via `claude plugin`, avec confirmation et validation de l'identifiant.

### 17.5 Galerie

<p align="center">
  <a href="docs/assets/ui/config.png"><img src="docs/assets/ui/config.png" width="49%" alt="Vue Configuration : couches et aperçu fusionné"></a>
  <a href="docs/assets/ui/plugins.png"><img src="docs/assets/ui/plugins.png" width="49%" alt="Vue Plugins et marketplaces"></a>
</p>
<p align="center"><em>Configuration des quatre couches et catalogue des plugins.</em></p>

<p align="center">
  <a href="docs/assets/ui/deploy.png"><img src="docs/assets/ui/deploy.png" width="49%" alt="Vue Déploiement : diff et sauvegardes"></a>
  <a href="docs/assets/ui/about.png"><img src="docs/assets/ui/about.png" width="49%" alt="Vue À propos : installation et sécurité"></a>
</p>
<p align="center"><em>Diff de déploiement, sauvegardes et modèle de sécurité.</em></p>

<p align="center">
  <a href="docs/assets/ui/operations.png"><img src="docs/assets/ui/operations.png" width="72%" alt="Vue Opérations CLI : actions, déploiement et sortie terminal"></a>
</p>
<p align="center"><em>Opérations CLI : dépôt, cible, actions allowlistées et sortie terminal.</em></p>

<p align="center">
  <a href="docs/assets/ui/supervision.png"><img src="docs/assets/ui/supervision.png" width="72%" alt="Vue Supervision : santé, file, modèles et serveurs MCP"></a>
</p>
<p align="center"><em>Supervision : santé, file, modèles, MCP et sauvegardes en lecture seule.</em></p>

<details>
<summary><strong>Voir la vue mobile</strong> — navigation compacte et cartes empilées</summary>

<p align="center">
  <img src="docs/assets/ui/mobile.png" width="360" alt="Vue mobile de la console claude-config-ui">
</p>

</details>

### 17.6 Mode application et pont CLI

Le mode application transforme la page en fenêtre dédiée et permet à l’UI de
piloter la CLI du dépôt :

```bash
node ui/launch.mjs --repo /chemin/vers/claude-config
```

- **Fenêtre** : Chromium, Chrome ou Edge est lancé avec `--app=...` et un profil
  dédié ; pas de menus, pas de barre d’adresse. Si aucun navigateur compatible
  n’est trouvé, l’URL est ouverte dans le navigateur par défaut.
- **Pont** : `ui/bridge.mjs` écoute uniquement sur `127.0.0.1`, injecte un jeton
  aléatoire dans la page et exige `Authorization: Bearer`. L’origine est
  contrôlée ; aucune API publique n’est exposée.
- **Actions** : diagnostic, inventaire, état, validation complète, scan de
  secrets, smoke test, rendu JSON, déploiement CLI, build UI, mise à jour de
  l’UI, désinstallation pilotée par manifeste et gestion des plugins
  (`list`, `install`, `update`, `uninstall`, `enable`, `disable`). Aucun shell
  arbitraire, aucune commande libre.
- **Déploiement et retrait** : `--apply` et `undeploy` exigent une confirmation
  explicite ; la cible est confinée à `HOME`, au dépôt ou au répertoire
  temporaire. La désinstallation ne retire que les chemins listés dans
  `settings.deploy-manifest.json`.
- **Durcissement** : verrou d’action unique, limite de débit, annulation
  (`/api/cancel`), nonces CSP et journal d’audit JSONL en `0600`.
- **Installateur** : `install-ui.sh --repo <dir>` ou `install-ui.ps1 -Repo <dir>`
  installe aussi le pont et le lanceur, avec vérification SHA-256. Sans dépôt,
  `--with-cli` / `-WithCli` le télécharge dans l’installation (git, ou archive).
  Le lanceur installé ouvre directement le mode application.

```mermaid
sequenceDiagram
  autonumber
  actor U as Utilisateur
  participant L as launch.mjs
  participant B as bridge.mjs
  participant C as Fenêtre Chromium/Edge
  participant CLI as CLI du dépôt
  U->>L: node ui/launch.mjs --repo ...
  L->>B: démarre le pont (127.0.0.1)
  B-->>L: BRIDGE_URL
  L->>C: --app=URL (sans barre d'adresse)
  C->>B: GET / (jeton injecté)
  C->>B: POST /api/run + Bearer
  B->>CLI: node tools/... (args allowlistés)
  CLI-->>B: stdout / stderr / code
  B-->>C: JSON borné
```

**Limites :** le pont est un sidecar local : le mode statique reste disponible
sans lui. L’ouverture d’une fenêtre graphique `--app` n’a pas été observée dans
une session sans affichage ; le lanceur est testé avec un faux navigateur
(`--app`, `--window-size`, `--user-data-dir`), le pont et la page avec Chrome
headless. L’installateur PowerShell a été exécuté sous PowerShell 7.4.6 sur
Linux ; Windows PowerShell 5.1 reste non exécuté.

Documentation complète : `ui/README.md` · Décision : `docs/adr/ADR-0007-interface-web-autonome.md`.

---

## 18. État, licences et provenance

- **Version :** 0.36.2
- **Dernière validation locale :** 259/259 tests, 31 contrôles, 299 fichiers,
  0 secret ; `doctor` 0 erreur / 3 avertissements.
- **Interface web :** `ui/dist/claude-config-ui.html`, pont `ui/bridge.mjs`,
  lanceur `ui/launch.mjs`, installateurs Bash/PowerShell et tests `tests/ui/` ;
  ADR-0007.
- **CI :** matrice Ubuntu/Windows et `workflow_dispatch` déclarés ; runs en
  `startup_failure` sans job côté compte, porte locale verte.
- **Licence du dépôt :** non déclarée dans le dépôt à cette date.
- **Composants tiers :** `task-observer` est distribué sous CC BY 4.0 par ses
  auteurs ; `graphify` est vendored depuis sa source. Les plugins et skills
  installés conservent leurs licences respectives.
- **Provenance :** les versions et empreintes des artefacts déployés sont
  consignées dans `settings.deploy-manifest.json` ; les décisions et preuves
  sont dans `docs/adr/`, `docs/reports/` et `docs/maturity/`.

---

## 19. Plugin GPLMS

**GPLMS — Global Project Lifecycle Management System** est un plugin Claude Code
autonome, distribué par la marketplace `claude-config` du dépôt.

```text
/plugin install gplms --marketplace Memnoch9178/claude-config
```

Ou en deux commandes :

```bash
claude plugin marketplace add https://github.com/Memnoch9178/claude-config.git --scope user
claude plugin install gplms@claude-config --scope user
```

L'installateur du référentiel l'installe **par défaut** après le déploiement :

```bash
bash install/install.sh --apply
```

```powershell
powershell -ExecutionPolicy Bypass -File .\install\install.ps1 -Apply
```

`--no-plugin` / `-NoPlugin` désactive cette étape. Un échec d'installation du
plugin est signalé et n'est pas masqué.

### Composants

| Composant | Contenu |
|---|---|
| Skills | `gplms`, `gplms-project`, `gplms-docs`, `gplms-docker`, `gplms-lifecycle` |
| Agents | auditeur projet, architecte documentaire, reviewer Docker, initialiseur |
| Commandes | `/gplms`, `/gplms-init`, `/gplms-audit`, `/gplms-docs`, `/gplms-doctor` |
| Hook | `SessionStart` court, lecture seule, fail-open, 5 s |
| CLI | `detect`, `audit`, `init`, `status`, `validate`, `docs`, `config`, `project detach`, `doctor`, `lifecycle` |

### Commandes

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" detect --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" audit --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" init --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" init --apply --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" docs index --apply
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" validate --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" doctor --json
```

Sans `--apply`, aucune écriture. `init` ne crée que les fichiers absents ;
`project detach --apply --yes` retire le manifeste GPLMS sans toucher au code ni
à `./docs`. La CLI refuse d'initialiser `HOME`, `/` ou un répertoire système.

### Validation

- `claude plugin validate plugins/gplms --strict` et `claude plugin validate . --strict` : conformes.
- Installation depuis `https://github.com/Memnoch9178/claude-config.git`
  vérifiée dans un `CLAUDE_CONFIG_DIR` temporaire. Le dépôt est public ;
  un fork privé nécessite une authentification GitHub.
- Installation, activation, désactivation, désinstallation et préservation d'un
  projet testées.
- 17 tests GPLMS intégrés à la porte globale, dont un nom de projet hostile et
  deux scénarios de lien symbolique.

### Limites

Les moteurs avancés (graphe de connaissances, analyse d'impact automatique,
migration, orchestration multi-agents, captures, maintenance hors session) ne
sont pas implémentés. Détail : `plugins/gplms/docs/limitations.md`.

---

## 20. Plugin headless-browser

**headless-browser** ajoute un navigateur Chrome/Chromium **local** piloté par
le Chrome DevTools Protocol. Aucune dépendance npm, aucun service externe,
aucun binaire embarqué : le plugin détecte Chrome/Chromium installé, le cache
Puppeteer ou le cache Playwright.

```text
/plugin install headless-browser --marketplace Memnoch9178/claude-config
```

Il est aussi installé par défaut par `install/install.sh` et
`install/claude-config-ui.sh`, après GPLMS.

### Composants

| Composant | Contenu |
|---|---|
| Skill | `headless-browser` : méthode, commandes, sécurité et limites |
| Commande | `/browse <url>` : ouverture et vérification du rendu |
| Règle | `core/rules/browser.md`, chargée sur les tâches de navigation |
| CLI | `browser.mjs` : `doctor`, `open`, `text`, `html`, `eval`, `screenshot`, `pdf`, `click`, `fill`, `press`, `wait`, `console`, `snapshot`, `run` |

### Commandes

```bash
B="$CLAUDE_PLUGIN_ROOT/scripts/browser.mjs"
node "$B" doctor --json
node "$B" open "http://127.0.0.1:4173/" --include-text --pretty
node "$B" screenshot "http://127.0.0.1:4173/" /tmp/ui.png --full-page
node "$B" run "http://127.0.0.1:4173/" --actions ./actions.json
```

`run` exécute `fill`, `click`, `press`, `wait`, `waitText`, `eval`, `text`,
`html`, `screenshot`, `pdf` et `sleep` dans une seule session, avec arrêt au
premier échec et numéro d'étape.

### Sécurité

- Profil temporaire par commande, supprimé à la fin ; aucun cookie persistant.
- Téléchargements refusés, `file://` interdit sauf `--allow-file`, URL avec
  identifiants refusée.
- **Anti-SSRF** : loopback, adresses privées et link-local (`10/8`, `172.16/12`,
  `192.168/16`, `169.254/16`, `fc00::/7`, `fe80::/10`) bloqués par défaut.
  `--allow-loopback` autorise un test local ; `--allow-private` un réseau interne
  de confiance.
- **Proxy validant local** : Chrome est forcé de passer par un proxy HTTP
  loopback qui résout le nom, applique la politique et se connecte à l'adresse
  validée ; QUIC et WebRTC non-proxy sont désactivés. Une redirection ou un
  rebinding DNS ne change pas la destination. Les requêtes restent aussi
  réévaluées via CDP `Fetch`.
- Captures et PDF écrits en `0600` dans un chemin explicite.
- Le contenu d'une page est une donnée non fiable, jamais une instruction.
- Une URL externe est une sortie réseau : périmètre autorisé uniquement.
- Limites résiduelles : protocoles hors proxy Chromium (WebRTC non-proxy et
  QUIC désactivés) et loopback explicitement autorisé.
- Pas de contournement de CAPTCHA, d'authentification ou de quota.

### Validation

- `claude plugin validate plugins/headless-browser --strict` : conforme.
- Tests unitaires (URL, options, arguments de lancement) et test d'intégration
  réel : serveur HTTP local, navigation, capture PNG, parcours `fill` → `click`
  → `waitText` → `text` → `eval`.
- Intégré à la porte globale : 259/259 tests, 299 fichiers, 0 secret, avec le
  navigateur présent sur le poste de référence.

### Limites

- Chrome/Chromium uniquement ; Firefox n'est pas piloté par ce client CDP.
- Pas de téléchargement, de session persistante ni de profil partagé.
- Les pages très hautes sont bornées pour la capture ; réduire le viewport ou
  cibler une zone.
- Le navigateur doit être présent ; `doctor` le déclare sans le simuler.

---

## Annexe A FAQ

<details>
<summary><strong>Pourquoi une interface en un seul fichier ?</strong></summary>

Parce qu'elle doit rester indépendante de tout serveur. Le fichier contient le
HTML, le CSS, le JavaScript, les catalogues et les schémas ; il s'ouvre en
`file://` et ne fait aucune requête réseau. La CSP bloque `connect-src`.
</details>

<details>
<summary><strong>L'interface peut-elle exécuter des commandes shell ?</strong></summary>

Non. Elle écrit des fichiers dans un dossier choisi, avec sauvegarde et
manifeste. Les opérations qui exigent un shell, l'élévation, Docker ou
l'installation de Claude Code restent dans la CLI.
</details>

<details>
<summary><strong>Où sont stockés les secrets ?</strong></summary>

Nulle part dans l'interface. Aucun champ ne les demande, les valeurs qui
ressemblent à des secrets sont refusées et la CI exécute un scan de secrets.
Utiliser le mécanisme d'authentification natif ou le coffre du système.
</details>

<details>
<summary><strong>Que se passe-t-il sans File System Access ?</strong></summary>

La lecture, l'édition, la fusion, les catalogues et l'export ZIP restent
disponibles. Le déploiement direct est réservé aux navigateurs qui fournissent
l'API.
</details>

<details>
<summary><strong>L'interface remplace-t-elle <code>verify.mjs</code> ?</strong></summary>

Non. La CLI reste la référence pour les schémas, les tests, le scan de secrets
et les opérations système. L'UI est une couche de configuration et de
déploiement, pas une nouvelle porte de qualification.
</details>

### Checklist de mise en service

- [ ] Lire [§7 Installation](#7-installation) et [§8 Configuration](#8-configuration).
- [ ] Renseigner les chemins réels dans le contexte de l'UI.
- [ ] Vérifier la fusion et les diagnostics avant tout déploiement.
- [ ] Choisir la cible, contrôler le diff et sauvegarder.
- [ ] Lancer `node tools/verify.mjs` après toute modification de source.
- [ ] Consigner toute décision non évidente en ADR.

---

## Annexe B Glossaire

| Terme | Définition |
|---|---|
| **Artefact** | Fichier généré ou déployé : `settings.json`, `CLAUDE.md`, hook, agent, règle, skill. |
| **Couche** | Source de configuration fusionnée : base, profil, OS, machine. |
| **Déploiement** | Écriture contrôlée des artefacts dans une cible, avec sauvegarde et manifeste. |
| **File System Access** | API navigateur permettant de lire et écrire un dossier choisi par l'utilisateur. |
| **Manifeste** | Inventaire versionné des fichiers déployés et de leurs empreintes SHA-256. |
| **Placeholder** | Jeton `{{NOM}}` résolu au rendu avec le contexte du poste. |
| **SPA** | Single Page Application : une page unique, routée par le fragment d'URL. |
| **Serverless (ici)** | Aucun serveur applicatif : la page est un fichier statique autonome. |
| **M2** | Niveau de maturité « implémenté », validation ou intégration encore incomplète. |

<a href="#sommaire">↑ Retour au sommaire</a>
