<!-- governance:environnement-linux:1.0.0 -->
## Environnement Linux (bash, chemins)

- Shell : `{{BASH_EXE}}` (bash explicite). Pas de réécriture MSYS : les chemins POSIX restent littéraux.
- Chemins sensibles à la casse : utiliser le chemin exact retourné par `pwd -P`.
- Fichiers temporaires : `mktemp -d` sous `$TMPDIR`, permissions restrictives, suppression après usage ; ne pas écrire dans un `/tmp` partagé sans protection.
- Interpréteurs : `{{PYTHON}}` (python3, pas `py`) et `{{NODE_EXE}}` ; ne pas supposer la présence de PowerShell.
- Scripts : shebang explicite, `set -euo pipefail`, guillemets autour des variables ; ne pas supposer `sudo` ni une distribution particulière.
- Les fichiers sources se modifient avec Edit ou Write, jamais par `sed -i`, `node -e`, `python -c`, une redirection ou un heredoc : le hook `{{CLAUDE_DIR}}/hooks/no-script-edit.mjs` les refuse (observation 0022).
- Dans un appel shell groupé, `cd` ne retargete pas la commande suivante : utiliser `git -C <repo>`, `npm --prefix <dir>` ou des chemins absolus ; si un `cd` est indispensable, imprimer `pwd` dans la même commande et exiger la correspondance avant toute écriture.
- cc-safety-net ne peut pas analyser la source d'un script calculée : résoudre le chemin en littéral, ou passer par un fichier, avant de l'exécuter. Si l'outil n'est pas installé, le hook correspondant n'est pas enregistré.
<!-- /governance:environnement-linux -->
