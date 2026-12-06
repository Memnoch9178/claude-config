# Installation sous Linux et WSL

## Prérequis

- Node.js 24 et npm. Sur Debian/Ubuntu, préférer NodeSource : npm est alors
  fourni avec Node.js. **Ne pas installer le paquet `npm` Debian** en plus de
  NodeSource ; `doctor` détecte ce conflit.
- Python 3.13, `git`, et Claude Code dans le `PATH`.
- Les dépendances de validation : `python3 -m venv .venv` puis
  `.venv/bin/python -m pip install -r requirements-dev.txt`.

## Installation complète en une commande

```bash
curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/claude-config-ui.sh | bash
```

Le bootstrap clone le dépôt, déploie la configuration, installe GPLMS depuis
la marketplace GitHub, installe la console et ouvre la fenêtre depuis le
répertoire courant. Options : `--ref`, `--repo-dir`, `--target`, `--no-plugin`,
`--no-open`, `--dry-run`.

Depuis un clone Git (fork privé ou hors ligne) :

```bash
R="$HOME/.local/share/claude-config/repo"; if [ -d "$R/.git" ]; then git -C "$R" pull --ff-only || true; else git clone --depth 1 https://github.com/Memnoch9178/claude-config.git "$R"; fi; bash "$R/install/claude-config-ui.sh" --repo-dir "$R"
```

Pour n'installer que la configuration à partir d'un clone local :

## Depuis le dépôt local

```bash
cd <depot>
bash install/install.sh                 # simulation : diagnostic + deploy sans ecriture
bash install/install.sh --apply         # ecrit la configuration
```

Options utiles : `--profile developer`, `--machine <nom>`, `--target <dir>`.
Par défaut la cible est `$CLAUDE_CONFIG_DIR` ou `~/.claude`.

## Depuis GitHub

```bash
CLAUDE_CONFIG_REPO_URL=https://github.com/Memnoch9178/claude-config.git \
  bash install/install.sh --from-github --ref <tag-ou-branche> --apply
```

Le clone se fait dans un répertoire temporaire supprimé à la sortie. Aucun
jeton n'est placé dans l'URL ; l'authentification éventuelle relève de `git`.

## Ce que fait l'installateur

1. Vérifie `node`, `git`, `python3` et la présence de `claude`.
2. Exécute `doctor --json` ; une erreur (code 2) arrête l'installation.
3. Appelle `deploy` avec l'OS détecté, le profil et la cible ; `--apply` ajoute
   `--with-hooks --with-agents --with-claude-md --with-rules --with-skills`.
4. Installe les plugins `gplms` et `headless-browser`, sauf `--no-plugin`.

Il ne fait **aucun** `sudo`, aucun push, et n'installe pas Claude Code.

## Commande globale

Le bootstrap installe `claude-config-ui` dans
`${XDG_BIN_HOME:-$HOME/.local/bin}`. Depuis n'importe quel projet :

```bash
cd /chemin/du/projet
claude-config-ui
```

La commande réutilise le pont persistant, ouvre la fenêtre et transmet le
répertoire courant comme projet de référence.

## Vérification

```bash
node tools/lifecycle.mjs doctor --json --target ~/.claude
node tools/lifecycle.mjs validate
node tools/lifecycle.mjs status --json
```

## Limites connues

- Windows natif et PowerShell 5.1 ne sont pas exécutés dans cette validation.
- Le pont persistant utilise un état local `0600` ; la commande nécessite
  `~/.local/bin` dans le `PATH`.
- Les captures UI ne sont pas régénérées automatiquement à chaque release.
