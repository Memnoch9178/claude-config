# GPLMS — Global Project Lifecycle Management System

Plugin Claude Code autonome pour détecter, auditer, initialiser et maintenir le
cycle de vie des projets : racine, technologies, configuration, documentation,
standards Docker et cycle de vie du plugin.

<p align="center">
  <img src="./.claude-plugin/icon.png" alt="Icône GPLMS" width="128">
</p>

## 1. Présentation

GPLMS fournit :

- une CLI Node sans dépendance pour détecter un projet, l'auditer, initialiser
  son manifeste et son référentiel `./docs`, valider les liens et les standards,
  gérer une configuration utilisateur/projet et diagnostiquer l'installation ;
- un skill principal et quatre skills spécialisés (projet, documentation,
  Docker, cycle de vie) chargés progressivement ;
- quatre agents en lecture seule ou à périmètre d'écriture explicite ;
- cinq commandes slash ;
- un hook `SessionStart` court, en lecture seule et fail-open ;
- une marketplace `claude-config` et un manifeste de plugin conformes.

Le plugin ne remplace pas Claude Code : il utilise ses mécanismes natifs de
plugins, de skills, d'agents, de commandes et de hooks.

## 2. Téléchargement

Le plugin est distribué dans le dépôt `Memnoch9178/claude-config` :

```bash
git clone https://github.com/Memnoch9178/claude-config.git
```

Ou depuis la marketplace du dépôt, sans clonage manuel :

```text
/plugin install gplms --marketplace Memnoch9178/claude-config
```

Le dépôt est privé : l'installation depuis GitHub nécessite un accès au dépôt
et une authentification GitHub. Une copie locale du dépôt reste utilisable
hors ligne.

## 3. Installation

### Installation native en une étape (Claude Code récent)

```text
/plugin install gplms --marketplace Memnoch9178/claude-config
```

### Installation en deux commandes

```bash
claude plugin marketplace add https://github.com/Memnoch9178/claude-config.git --scope user
claude plugin install gplms@claude-config --scope user
```

### Depuis un clone local

```bash
claude plugin marketplace add /chemin/vers/claude-config --scope user
claude plugin install gplms@claude-config --scope user
```

### Installation par défaut avec claude-config

L'installateur du référentiel installe GPLMS après le déploiement de la
configuration :

```bash
bash install/install.sh --apply
```

Sous Windows :

```powershell
powershell -ExecutionPolicy Bypass -File .\install\install.ps1 -Apply
```

Utiliser `--no-plugin` / `-NoPlugin` pour installer la configuration sans GPLMS.
Un échec d'installation du plugin est signalé et n'est pas masqué.

Prérequis : Node.js 20 ou plus, Claude Code avec support des plugins, Git pour
la détection de racine. Aucun paquet npm supplémentaire.

## 4. Configuration

La configuration utilisateur vit dans `$XDG_CONFIG_HOME/gplms/config.json`
(Windows : `%APPDATA%\gplms\config\config.json`). Les surcharges projet vivent
dans `.claude/gplms/config.json`.

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" config list
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" config set autoInit false
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" config get docs.generateReadme
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" config explain docker
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" config export > gplms-config.json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" config import --file gplms-config.json --apply
```

Clés principales :

| Clé | Type | Défaut | Effet |
|---|---|---|---|
| `enabled` | booléen | `true` | active le hook et les skills |
| `autoDetect` | booléen | `true` | contexte SessionStart sur projet non initialisé |
| `autoInit` | booléen | `false` | réservé à une initialisation automatique future |
| `docs.generateReadme` | booléen | `true` | réserve la génération de README (non automatique) |
| `docs.indexMarkers` | booléen | `true` | index entre marqueurs |
| `docker.persistenceRoot` | chaîne | `./data` | racine de persistance Docker |
| `docker.requireBindMounts` | booléen | `true` | applique les standards de bind mounts |
| `logging.enabled` | booléen | `true` | journal JSONL local |
| `logging.retentionDays` | entier | `30` | rétention prévue |

Aucune valeur secrète n'est lue, écrite ou journalisée. Les noms de variables
`.env` sont inspectés, jamais leurs valeurs.

## 5. Exécution

Dans un projet :

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" detect --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" audit --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" init --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" init --apply --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" docs init --apply
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" docs index --apply
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" validate --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" doctor --json
```

Commandes slash : `/gplms`, `/gplms-init`, `/gplms-audit`, `/gplms-docs`,
`/gplms-doctor`.

Sans `--apply`, aucune écriture. `init` crée uniquement les fichiers absents ;
`docs index` préserve le contenu hors marqueurs ; `project detach --apply --yes`
retire le manifeste GPLMS en préservant code et documents.

## 6. Cycle de vie du plugin

```bash
claude plugin list --json
claude plugin update gplms@claude-config --json
claude plugin disable gplms@claude-config
claude plugin enable gplms@claude-config
claude plugin uninstall gplms@claude-config --scope user --json
```

Le helper `scripts/lifecycle.mjs` encapsule l'ajout de marketplace et
l'installation/mise à jour pour les installateurs. Les données GPLMS et les
projets ne sont pas supprimés par la désinstallation.

Modes de retrait : standard (plugin seul), nettoyage (caches/états temporaires),
détachement (`project detach --apply --yes` pour un projet), purge des données
GPLMS après autorisation explicite. Ne jamais inclure les données métier d'un
projet dans une purge.

## 7. Structure

```text
plugins/gplms/
├── .claude-plugin/plugin.json
├── .claude-plugin/icon.png
├── skills/{gplms,gplms-project,gplms-docs,gplms-docker,gplms-lifecycle}/SKILL.md
├── agents/*.md
├── commands/*.md
├── hooks/hooks.json
├── scripts/gplms.mjs
├── scripts/lifecycle.mjs
├── scripts/session-start.mjs
├── scripts/lib/*.mjs
├── schemas/*.schema.json
├── templates/docs/*.md
└── tests/*.test.mjs
```

## 8. Limites actuelles

- La détection et la classification sont heuristiques ; un projet atypique peut
  nécessiter une confirmation.
- Le parseur Compose est minimal ; `docker compose config` reste la référence.
- Les moteurs de graphe de connaissances, de planification avancée, de captures,
  de migration automatique et d'orchestration multi-agents ne sont pas encore
  exposés. Ils sont documentés comme travaux à planifier, pas comme
  fonctionnalités disponibles.
- L'installation native est vérifiée dans un `CLAUDE_CONFIG_DIR` isolé ; la
  désinstallation réelle sur l'installation principale reste à exécuter dans un
  environnement dédié.
- Windows natif et PowerShell 5.1 ne sont pas exécutés dans cette validation.

## 9. Sécurité

- Aucune commande shell arbitraire : la CLI n'exécute que Git, Claude Code et
  les opérations de fichiers qu'elle implémente.
- Écritures atomiques, refus des racines personnelles/système, préservation des
  fichiers existants.
- `--apply` obligatoire pour écrire ; `project detach --apply` exige `--yes`.
- Journaux locaux sans valeur secrète ; permissions `0600`.
- Le hook SessionStart est en lecture seule, avec timeout de 5 secondes, et
  échoue ouvert.

## 10. Licence et support

Le plugin est distribué avec le dépôt `claude-config` ; voir `LICENSE`. Les
composants tiers conservent leurs licences. Documentation d'ingénierie :
[`docs/README.md`](docs/README.md).
