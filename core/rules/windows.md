---
paths:
  - "**/*.ps1"
  - "**/*.psm1"
  - "**/*.psd1"
  - "**/*.cmd"
  - "**/*.bat"
  - "**/*.reg"
  - "**/*.wxs"
  - "**/windows/**"
  - "**/*.csproj"
  - "**/*.sln"
  - "**/*.py"
  - "**/*.sh"
---
# Windows — règles conditionnelles

- PowerShell 5.1 : pas de `&&`, `||`, ternaire ni `??` ; enchaîner avec `; if ($?) { ... }`. Tester la syntaxe réellement sous 5.1 si le script doit y tourner.
- Ne pas rediriger `2>&1` sur un exécutable natif en 5.1 (NativeCommandError) ; laisser stderr au harnais.
- Chemins : espaces, casse insensible, longueur MAX_PATH, lecteurs réseau. Utiliser `Join-Path` et des chemins absolus.
- Git Bash réécrit les arguments qui ressemblent à des chemins POSIX : `MSYS_NO_PATHCONV=1` pour les arguments, `MSYS2_ENV_CONV_EXCL` pour les variables. Invoquer bash par son chemin complet.
- Outils natifs et chemins longs : travailler dans un dossier court sous `%TEMP%`, puis copier le livrable.
- Encodage : UTF-8 explicite pour les fichiers lus par d'autres outils ; attention aux fins de ligne CRLF.
- Services, tâches planifiées, registre et journal d'événements : documenter les droits requis ; ne pas supposer l'élévation.
- Ne pas supposer qu'un outil Unix existe ; vérifier sa présence avant de l'appeler.
- cc-safety-net ne peut pas analyser la source d'un script calculée : résoudre le chemin en littéral, ou passer par un fichier, avant de l'exécuter.
- Durabilité Python sous Windows : `os.fsync` exige un descripteur ouvert en écriture (`rb+`, `ab`, `os.open(..., os.O_RDWR)`) ; un descripteur en lecture seule (`rb`) lève `EBADF` (errno 9) même quand le fichier existe et appartient au processus. Le fsync de répertoire est POSIX et s'ignore sous Windows. Tester la routine sur chaque OS supporté.
- Un outil POSIX (tar, rsync, scp) reçoit un chemin converti par `cygpath -u` (ou un chemin relatif), jamais un `C:/...` brut : GNU tar lit `C:` comme un hôte distant (« Cannot connect to C: resolve failed »). `MSYS_NO_PATHCONV=1` ne corrige que les arguments d'un exécutable Windows. Dans un script : convertir si `command -v cygpath` réussit, passer le chemin tel quel sinon.
- Pré-vol : test sous PowerShell 5.1, chemins avec espaces, casse, longueur, droits, encodage.
