<!-- governance:environnement-windows:1.0.1 -->
## Environnement Windows (Git Bash, chemins)

- Bash on this machine: plain `bash` resolves to the WSL launcher
  (C:\Windows\System32\bash.exe) — never use it. Always invoke Git Bash by
  its full path: `{{BASH_EXE}}`.
- Git Bash réécrit tout ce qui ressemble à un chemin POSIX quand il lance un
  exécutable Windows (node, docker, bash.exe), dans les **arguments** et dans
  les **valeurs d'environnement**. Symptôme : une valeur commençant par `/`
  arrive en `C:/Program Files/Git/…`. Arguments : `MSYS_NO_PATHCONV=1` ;
  variables : `MSYS2_ENV_CONV_EXCL=<PRÉFIXE_DE_LA_VARIABLE>`.
- Le chemin du scratchpad dépasse MAX_PATH pour les outils Windows natifs
  (curl.exe, python.exe) : comme dossier de travail de ces outils, prendre un
  dossier court sous `%TEMP%` (par ex. `%TEMP%\<tâche>`) et recopier les livrables
  avec `cp`.
- Les fichiers sources se modifient avec Edit ou Write, jamais par `sed -i`,
  `node -e`, `python -c`, une redirection ou un heredoc : le hook
  `{{CLAUDE_DIR}}/hooks/no-script-edit.mjs` les refuse (observation 0022).
- Une charge non ASCII destinée à un exécutable natif (curl.exe, python.exe)
  ne passe jamais par la ligne de commande : Git Bash la corrompt. Écrire la
  charge dans un fichier UTF-8 et passer le fichier en argument.
- cc-safety-net ne peut pas analyser la source d'un script calculée : résoudre
  le chemin en littéral, ou passer par un fichier, avant de l'exécuter.
- Dans un appel shell groupé, `cd` ne retargete pas la commande suivante : ne pas s'y fier. Utiliser `git -C <repo>`, `npm --prefix <dir>` ou des chemins absolus ; si un `cd` est indispensable, imprimer `pwd` ou `git rev-parse --show-toplevel` dans la même commande et exiger la correspondance avant toute écriture.
- Pour les commandes qui passent un chemin au shell Git Bash, préférer la forme `/c/…` (jetons `{{WORKSPACE_BASH}}`, `{{CLAUDE_DIR_BASH}}`) : la forme `C:/…` peut être réécrite par MSYS.
<!-- /governance:environnement-windows -->
