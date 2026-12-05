---
name: gplms-lifecycle
description: This skill should be used when the user asks to "install GPLMS", "update the GPLMS plugin", "repair a plugin installation", "uninstall GPLMS", "check plugin status", or "distribute a Claude Code plugin". It applies the native Claude Code plugin and marketplace lifecycle.
version: 0.1.0
---

# GPLMS — cycle de vie du plugin

## Principe

Utiliser les commandes natives `claude plugin` et `claude plugin marketplace`.
Ne jamais modifier directement les fichiers internes de Claude Code ni le cache
d'installation. Les données projet et les documents restent hors du plugin.

## Installation

Depuis le dépôt claude-config :

```bash
claude plugin marketplace add /chemin/vers/claude-config --scope user
claude plugin install gplms@claude-config --scope user
```

Ou en une étape sur Claude Code récent :

```text
/plugin install gplms --marketplace Memnoch9178/claude-config
```

Le helper `scripts/lifecycle.mjs` encapsule ces commandes pour les installateurs :

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/lifecycle.mjs" install \
  --source /chemin/vers/claude-config --scope user --json
node "$CLAUDE_PLUGIN_ROOT/scripts/lifecycle.mjs" status --json
```

## Mise à jour et réparation

```bash
claude plugin update gplms@claude-config --json
```

Réparer d'abord avec `gplms doctor`, puis réinstaller avec
`claude plugin install` / `claude plugin update`. Préserver les configurations
et les données projet ; ne jamais supprimer un projet pour réparer un plugin.

## Désactivation et réactivation

```bash
claude plugin disable gplms@claude-config
claude plugin enable gplms@claude-config
```

La désactivation suspend les skills, agents, commandes et hooks ; elle ne
supprime pas les données GPLMS ni les projets.

## Désinstallation

```bash
claude plugin uninstall gplms@claude-config --scope user
```

Modes logiques :

- **standard** : retire le plugin, préserve les données GPLMS et les projets ;
- **nettoyage** : retire aussi les caches et états temporaires ;
- **détachement** : `gplms project detach --apply --yes` retire le manifeste
  GPLMS d'un projet, en préservant code, README et `./docs` ;
- **purge** : suppression des données GPLMS uniquement, après autorisation
  explicite ; jamais les données métier.

Ne jamais supprimer les fichiers d'un projet, son `README.md`, son `./docs`, ses
configurations applicatives, ses secrets ou les composants d'autres plugins.

## Données et chemins

- Configuration : `$XDG_CONFIG_HOME/gplms` ou `~/.config/gplms`.
- État, journaux, sauvegardes : `$XDG_STATE_HOME/gplms` ou
  `~/.local/state/gplms`.
- Cache : `$XDG_CACHE_HOME/gplms` ou `~/.cache/gplms`.
- Surcharges : `GPLMS_CONFIG_HOME`, `GPLMS_STATE_HOME`, `GPLMS_CACHE_HOME`.
- Windows : `%APPDATA%\gplms\config` et `%LOCALAPPDATA%\gplms\state`.

Le manifeste de projet vit dans `.claude/gplms/manifest.json`. Les documents
opérationnels vivent dans `./docs` et ne sont pas supprimés par la
désinstallation du plugin.

## Vérification

```bash
claude plugin list --json
claude plugin details gplms@claude-config --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" doctor --json
```

Distinguer installé, activé, découvert et opérationnel. Une présence de fichier
ne prouve pas une activation. Ne jamais déclarer une désinstallation propre
sans l'avoir testée dans un environnement isolé.
