# claude-config

**Référentiel d'ingénierie de la configuration globale Claude Code — Windows, Linux, WSL.**

| Version | Tests | Plateformes | Maturité |
|---|---|---|---|
| **v0.26.1** | **163 / 163** | Linux testé ; Windows/WSL préparés, non exécutés | 1 domaine M4, 16 M3, 11 M2, 9 M1, 3 M0 — aucun M5/M6 |

`claude-config` est la source de vérité versionnée de la configuration Claude Code
d'un poste : réglages, instructions globales (`CLAUDE.md`), règles, hooks, agents,
skills, serveurs MCP et catalogue de modèles. Le dépôt **génère**, **déploie**,
**vérifie** et **diagnostique** ces artefacts ; `~/.claude` est un produit dérivé,
jamais édité à la main hors procédure.

Ce dépôt n'est pas Claude Code lui-même, ni un coffre de secrets, ni un plan de
contrôle distribué de production. Il fournit un mode local autonome, un
orchestrateur local, un superviseur en lecture seule et les contrats nécessaires
pour aller plus loin sans confondre déclaration et qualification.

## Sommaire

- [1. Aperçu](#1-aperçu)
- [2. Fonctionnalités](#2-fonctionnalités)
- [3. Architecture](#3-architecture)
- [4. Structure du dépôt](#4-structure-du-dépôt)
- [5. Fonctionnement](#5-fonctionnement)
- [6. Catalogues](#6-catalogues)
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
- [17. État, licences et provenance](#17-état-licences-et-provenance)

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
- **Qualité** : 163 tests, 31 contrôles de schémas, 0 secret, matrice CI
  Ubuntu/Windows préparée (Actions actuellement inactives au niveau du compte).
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
| `publish-gate.mjs` | `PreToolUse` | Demande validation avant push, publication, déploiement, opérations destructives. |
| `secret-scan.mjs` | `PreToolUse` | Refuse l'écriture d'une valeur ressemblant à un secret. |
| `secret-patterns.mjs` | — | Motifs partagés par le hook et `tools/secret-scan.mjs`. |

Ils sont enregistrés dans `core/settings/base.json` avec `{{NODE_EXE}}` et
`{{CLAUDE_DIR}}`, résolus au rendu, puis copiés par `deploy --with-hooks`.

---

## 6. Catalogues

### 6.1 Règles — 16 modules

Six règles communes sont chargées en permanence ; dix règles spécialisées se
chargent selon les fichiers touchés.

| Règles communes | Règles spécialisées |
|---|---|
| `architecture.md` | `ai.md` |
| `dependencies.md` | `desktop.md` |
| `documentation.md` | `docker.md` |
| `performance.md` | `frontend.md` |
| `security.md` | `linux.md` |
| `testing.md` | `macos.md` |
| | `mcp.md` |
| | `mobile.md` |
| | `seo.md` |
| | `windows.md` |

Index structurel : `docs/reference/rules-index.json`, généré par
`node tools/rules-index.mjs --out docs/reference/rules-index.json`.

### 6.2 Agents — 16 définitions

Tous valident le contrat CT-02 (`core/agents/schema/agent.schema.json`) ; le mode
`bypassPermissions` est refusé.

| Agent | Accès | Rôle |
|---|---|---|
| `architect` | Lecture | Conception, ADR, contrats |
| `planner` | Lecture | Décomposition, dépendances, critères d'acceptation |
| `implementer` | Écriture worktree | Implémentation délimitée |
| `reviewer` | Lecture | Revue indépendante |
| `test-engineer` | Écriture | Tests, cas limites, non-régression |
| `security-auditor` | Lecture | Permissions, secrets, frontières, MCP |
| `ai-evaluator` | Lecture | Audit de pipeline LLM, prompts, MCP |
| `platform-reviewer` | Lecture | Accessibilité, conventions natives, parité |
| `seo-auditor` | Lecture | Métadonnées, indexabilité, données structurées |
| `agent-smith` | Écriture | Création/validation d'agents CT-02 |
| `data-engineer` | Écriture | Schémas, migrations, sauvegardes |
| `devops` | Écriture | Conteneurs, CI/CD, livraisons gatées |
| `doc-writer` | Écriture | Documentation, ADR, changelog |
| `incident-responder` | Lecture + Bash | Chronologie, hypothèses, stabilisation |
| `researcher` | Lecture + Web | Recherche sourcée et datée |
| `sysadmin` | Lecture + Bash/PowerShell | Administration Windows/Linux |

### 6.3 Skills — 2 composants versionnés

| Skill | Version | Rôle |
|---|---|---|
| `task-observer` | 3.6.0 | Observation, journal, revue et amélioration continue des skills. |
| `graphify` | vendored | Graphe de connaissances : ingestion, requêtes, mise à jour. |

Les skills de plugins (superpowers, design, Microsoft, Qt, etc.) sont fournis par
les plugins et ne sont pas versionnés dans ce dépôt.

### 6.4 Hooks — 5 fichiers

Voir le tableau [5.5](#55-hooks-et-garde-fous).

### 6.5 Serveurs MCP — 8 entrées

| Serveur | Transport | État | Confiance |
|---|---|---|---|
| `plugin:microsoft-docs:microsoft-learn` | HTTP | activé | officiel |
| `plugin:qt-development-skills:qt-docs` | HTTP | activé | officiel |
| `plugin:claude-mem:mcp-search` | stdio | **désactivé** | non vérifié |
| `plugin:chrome-devtools-mcp:chrome-devtools` | stdio | désactivé | officiel |
| `plugin:playwright:playwright` | stdio | désactivé | officiel |
| `plugin:context7:context7` | HTTP | désactivé | officiel |
| `plugin:expo:expo` | HTTP | désactivé | officiel |
| `plugin:huggingface-skills` | HTTP | désactivé | officiel |

`claude-mem` reste désactivé : son résolveur peut charger un
`scripts/mcp-server.cjs` depuis le répertoire courant avant les caches. Voir
`docs/reports/mcp-audit-2026-12-05.md`.

### 6.6 Modèles — 2 entrées

| Modèle | Contexte | Sortie max | Rôle |
|---|---|---|---|
| `deepseek-flash` | 1 048 576 | 393 216 | Modèle principal, rapide |
| `deepseek-v4-pro` | 1 048 576 | 393 216 | Raisonnement, revue, sécurité |

Source : `core/models/catalog.json`, vérifié contre `https://api.deepseek.com/models`.

### 6.7 Plugins et marketplaces

État observé : **24 plugins actifs, 9 désactivés, 6 marketplaces**.

<details>
<summary>Plugins actifs</summary>

`claude-code-setup`, `typescript-lsp`, `pyright-lsp`, `gopls-lsp`,
`mattpocock-skills`, `microsoft-docs`, `qt-development-skills`, `superpowers`,
`design-research`, `ux-strategy`, `ui-design`, `design-ops`, `designer-toolkit`,
`ui-ux-pro-max`, `code-review`, `code-simplifier`, `feature-dev`,
`frontend-design`, `security-guidance`, `pr-review-toolkit`, `commit-commands`,
`plugin-dev`, `claude-md-management`, `hookify`.

</details>

Marketplaces : `anthropic-agent-skills`, `claude-code-plugins`,
`claude-plugins-official`, `designer-skills`, `thedotmack`,
`ui-ux-pro-max-skill`. Les versions et la provenance ne sont pas encore
entièrement épinglées : voir le backlog M-24.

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

Options : `--machine <nom>`, `--target <dir>`, `--ref <ref>`, `--from-github`.

### 7.3 Windows

```powershell
# Simulation
powershell -File install/install.ps1 -Profile developer

# Écriture réelle
powershell -File install/install.ps1 -Apply -Profile developer
```

Options : `-Machine`, `-Target`, `-Ref`, `-FromGitHub`, `-Help`.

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
4. `--apply` ajoute les hooks et les agents (`--with-hooks --with-agents`) ;
   `CLAUDE.md`, les règles et les skills se déploient avec les options
   correspondantes de `deploy` (`--with-claude-md`, `--with-rules`,
   `--with-skills`).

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
disable`, 19 règles `allow`, 5 `ask` et 20 `deny`. Les règles `deny` couvrent
notamment `.env`, `~/.ssh`, `~/.aws`, `~/.azure`, `~/.kube`, `~/.config/gh`,
`~/.git-credentials`, `~/.npmrc`, `~/.docker/config.json` et les credentials
Claude.

**Limite :** les règles `Read(...)` ne protègent pas contre un interpréteur
autorisé (`Bash(node *)`, `python *`, `pnpm *`). Ces règles restent dans le
backlog P0 (M-06) ; l'isolation système est la seule barrière solide.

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
| `bash install/install.sh` / `install.ps1` | Installation Linux/Windows. |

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
| Tests | **163 / 163** |
| Contrôles de schémas | 31 |
| Fichiers scannés | 206 |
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

La CI `.github/workflows/validate.yml` déclare une matrice Ubuntu/Windows et
appelle `node tools/verify.mjs`. Elle est **actuellement inactive** au niveau du
compte (`actions/permissions/access = none`) : aucune exécution distante n'est
prouvée.

---

## 12. Sécurité

### 12.1 Mesures présentes

- Aucun secret versionné ; `.gitignore` exclut `.env`, clés, surcharges locales.
- `secret-scan` avant écriture et dans la porte ; `secret-scan:allow` réservé aux
  fixtures/motifs.
- Hooks `publish-gate` (validation avant publication/déploiement),
  `checkpoint-gate` (décision avant édition source), `no-script-edit` (édition par
  script refusée).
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
| Règles `Bash(node *)`, `python *`, `pnpm *` | ouvert — backlog M-06 |
| Exemptions `secret-scan` | à durcir — backlog M-07 |
| Politiques d'échec des hooks | à harmoniser — backlog M-08 |
| Isolation des agents/workers | non implémentée — backlog M-27 |
| `claude-mem` | désactivé, résolveur non corrigé |
| Fencing des ressources externes | non implémenté — backlog M-09 |
| Superviseur RBAC/OIDC | absent |

Les hooks, prompts et règles textuelles ne sont **pas** une frontière de sécurité
suffisante : l'isolation système reste nécessaire pour les profils à risque.

---

## 13. Maturité, limites et feuille de route

Le référentiel `docs/maturity/registry.json` couvre **40 domaines** avec des
niveaux M0–M6 et des preuves.

| Niveau | Nombre | Exemples |
|---|---|---|
| M4 | 1 | Résolution de chemins/plateforme |
| M3 | 16 | Configuration, déploiement, hooks, agents, tests, CLI |
| M2 | 11 | Installation, sécurité, permissions, MCP, orchestrateur |
| M1 | 9 | Isolation, capacités, plugins, CI, observabilité |
| M0 | 3 | Routage des modèles, Docker, performance |

**Aucun domaine M5/M6.** Verdict : **opérationnel dans un périmètre limité** —
configuration locale, validation, déploiement simulé, orchestration locale et
superviseur lecture seule ; non industrialisé ni qualifié pour la production
distribuée.

Limites connues :

- Windows/WSL/PowerShell non exécutés sur un hôte réel.
- CI distante non exécutée.
- `deploy --apply` et restauration réelle non exécutés dans la validation.
- Pas de Docker, benchmark, évaluation continue ni routage de modèles.
- Règles larges, isolation et exemptions de secrets non corrigées.
- Manifeste de déploiement encore partiel (validation/écarts autorisés).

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
| CI sans job | Actions inactives au niveau du compte | Utiliser `node tools/verify.mjs` en local |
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
| `docs/adr/` | ADR-0001 à ADR-0006 |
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

## 17. État, licences et provenance

- **Version :** 0.26.1
- **Dernière validation locale :** 163/163 tests, 31 contrôles, 206 fichiers,
  0 secret ; `doctor` 0 erreur / 3 avertissements.
- **CI :** matrice Ubuntu/Windows déclarée, inactive au niveau du compte.
- **Licence du dépôt :** non déclarée dans le dépôt à cette date.
- **Composants tiers :** `task-observer` est distribué sous CC BY 4.0 par ses
  auteurs ; `graphify` est vendored depuis sa source. Les plugins et skills
  installés conservent leurs licences respectives.
- **Provenance :** les versions et empreintes des artefacts déployés sont
  consignées dans `settings.deploy-manifest.json` ; les décisions et preuves
  sont dans `docs/adr/`, `docs/reports/` et `docs/maturity/`.
