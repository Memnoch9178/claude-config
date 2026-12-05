# Cycle de vie GPLMS

## Installation vérifiée

```bash
claude plugin marketplace add https://github.com/Memnoch9178/claude-config.git --scope user
claude plugin install gplms@claude-config --scope user
```

Résultat observé dans un `CLAUDE_CONFIG_DIR` temporaire :

- marketplace `claude-config` ajoutée depuis le dépôt GitHub ;
- plugin `gplms@claude-config` installé, version `0.1.2`, activé ;
- inventaire : 5 skills, 4 agents, 5 commandes, 1 hook `SessionStart` ;
- coût always-on estimé par `claude plugin details` : environ 839 tokens.

## Activation et désactivation

```bash
claude plugin disable gplms@claude-config --json
claude plugin enable gplms@claude-config --json
```

Testé : les deux commandes retournent `outcome: ok`.

## Désinstallation

```bash
claude plugin uninstall gplms@claude-config --scope user --json
```

Testé : le plugin disparaît de `claude plugin list --json` ; un projet initialisé
et son `.claude/gplms/manifest.json` sont préservés. La marketplace
`claude-config` reste déclarée ; la retirer est une décision séparée
(`claude plugin marketplace remove claude-config`) qui peut affecter d'autres
plugins.

## Réinstallation

Réinstaller avec `claude plugin install`, puis vérifier :

```bash
claude plugin list --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" doctor --json
```

## Installateur du référentiel

`install/install.sh --apply` et `install/install.ps1 -Apply` installent GPLMS
après le déploiement de la configuration. `--no-plugin` / `-NoPlugin` désactive
cette étape. L'installation réelle a été exécutée sous Linux dans un `HOME` et
un `CLAUDE_CONFIG_DIR` temporaires ; le plugin est présent et activé à la fin.
