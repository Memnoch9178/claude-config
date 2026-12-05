# Installation sous Linux et WSL

## Prérequis

- Node.js 24 et npm. Sur Debian/Ubuntu, préférer NodeSource : npm est alors
  fourni avec Node.js. **Ne pas installer le paquet `npm` Debian** en plus de
  NodeSource ; `doctor` détecte ce conflit.
- Python 3.13, `git`, et Claude Code dans le `PATH`.
- Les dépendances de validation : `python3 -m venv .venv` puis
  `.venv/bin/python -m pip install -r requirements-dev.txt`.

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
   `--with-hooks --with-agents`.

Il ne fait **aucun** `sudo`, aucun push, et n'installe pas Claude Code.

## Vérification

```bash
node tools/lifecycle.mjs doctor --json --target ~/.claude
node tools/lifecycle.mjs validate
node tools/lifecycle.mjs status --json
```

## Limites connues

- L'enregistrement générique des hooks dépend du rendu `settings` ; à la date de
  ce guide, les hooks sont portés par la surcharge machine.
- L'installateur n'a pas été exécuté avec `--apply` dans la validation de la
  mission ; seuls `--help`, la syntaxe et la délégation ont été vérifiés.
- La désinstallation contrôlée n'est pas encore implémentée.
