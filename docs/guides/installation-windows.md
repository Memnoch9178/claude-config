# Installation sous Windows

## Prérequis

- Node.js 24 et npm dans le `PATH`.
- Python 3.13 et `git`.
- Claude Code dans le `PATH`.
- PowerShell 5.1 minimum. Le script évite `&&`, `||`, le ternaire et `??`.

## Depuis le dépôt local

```powershell
powershell -File install/install.ps1                 # simulation
powershell -File install/install.ps1 -Apply          # ecrit la configuration
```

Options : `-Profile developer`, `-Machine <nom>`, `-Target <dir>`. La cible par
défaut est `$env:CLAUDE_CONFIG_DIR` ou `$HOME\.claude`.

## Depuis GitHub

```powershell
$env:CLAUDE_CONFIG_REPO_URL = "https://github.com/Memnoch9178/claude-config.git"
powershell -File install/install.ps1 -FromGitHub -Ref <tag> -Apply
```

Le clone se fait dans `%TEMP%` et n'est pas versionné. Aucun jeton n'est placé
dans l'URL.

## Ce que fait l'installateur

1. Vérifie `node`, `git`, `python` et `claude`.
2. Exécute `doctor --json` ; une erreur arrête l'installation.
3. Appelle `deploy --os windows` avec le profil et la cible ; `-Apply` ajoute
   `--with-hooks --with-agents --with-claude-md --with-rules --with-skills`.
4. Installe les plugins `gplms` et `headless-browser`, sauf `-NoPlugin`.

Aucune élévation de privilèges, aucun push.

## Vérification

```powershell
node tools/lifecycle.mjs doctor --json --target "$HOME\.claude"
node tools/lifecycle.mjs validate
node tools/lifecycle.mjs status --json
```

## Limites de validation

Le script PowerShell **n'a pas été exécuté** dans la validation de la mission :
aucun hôte Windows n'était disponible. Sa syntaxe et sa délégation ont été
relues statiquement ; PowerShell 5.1, les chemins avec espaces et les droits
restent à vérifier sur une machine réelle.
