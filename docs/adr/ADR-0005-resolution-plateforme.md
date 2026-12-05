# ADR-0005 — Résolution dynamique des chemins et rendu multi-plateforme

- **Statut :** accepté — 2026-12-05
- **Contexte :** audit de portabilité du 2026-12-05 (observation task-observer 0001)

## Contexte

Le référentiel importait des fichiers de configuration propres au poste Windows :
`core/CLAUDE.md` contenait `C:/Users/<compte>`, `C:/memnoch` et le chemin Git Bash ;
les hooks `no-script-edit` et `checkpoint-gate` figeaient des chemins de compte ;
`core/settings/base.json` portait `additionalDirectories: ["C:/memnoch"]`. Sur le
poste Linux, `~/.claude` était néanmoins le même fichier : les instructions
d'activation task-observer rendaient le compagnon de lot obligatoire
(`Skill` + `skill-load.sh`) impossible à construire, et les garde-fous n'étaient
pas enregistrés.

L'outillage ne déployait que `settings.json`, les hooks et les agents : `CLAUDE.md`,
les règles et les skills étaient copiés hors procédure, et le manifeste ne
certifiait plus l'état réel (`defaultMode`, plugins et hooks divergeaient).

## Décision

1. **Une seule source de chemins.** `tools/lib/platform.mjs` résout l'OS cible,
   l'architecture, le répertoire personnel, `CLAUDE_CONFIG_DIR`, la racine du
   référentiel, la racine des projets, le répertoire temporaire, les exécutables
   (`node`, Python, bash) et les séparateurs. Précédence : surcharge machine >
   variable d'environnement > défaut dérivé du répertoire personnel. Aucun nom
   de compte ni lettre de lecteur n'est codé dans le module.
2. **Des modèles à jetons stricts.** Les fichiers de configuration utilisent
   `{{NOM}}`. `tools/lib/template.mjs` substitue récursivement et échoue si un
   jeton reste non résolu. Un `{{...}}` brut ne peut pas atteindre une session.
3. **Rendu et déploiement par plateforme.** `tools/render.mjs` résout les jetons
   après la fusion des quatre couches. Un rendu croisé exige explicitement
   `--home`, `--claude-dir`, `--projects-root`, `--temp`, `--node`, `--bash` et
   `--python`. `tools/deploy.mjs` refuse un OS différent du poste et une cible
   différente de `CLAUDE_DIR`, puis déploie `settings.json`, les hooks, les
   agents, `CLAUDE.md` (avec le fragment OS), les règles et les skills, avec
   sauvegarde horodatée et manifeste SHA-256.
4. **Des adaptateurs OS explicites.** Les comportements propres à un système
   vivent dans `os/windows/` et `os/linux/` : fragment de settings et fragment
   de `CLAUDE.md`. Le cœur (`core/`) reste agnostique.
5. **Des hooks portables.** Les commandes sont rendues avec `{{NODE_EXE}}` et
   `{{CLAUDE_DIR}}`. `no-script-edit` dérive ses racines de
   `CLAUDE_PROJECTS_ROOT` et de la racine `.git` du répertoire effectif ; sans
   racine connue, une écriture de fichier source échoue fermé plutôt que de
   retomber silencieusement sur le répertoire personnel. Il journalise sous
   `CLAUDE_CONFIG_DIR` ; `checkpoint-gate` honore `CLAUDE_CONFIG_DIR` et ne
   replie la casse que sous Windows. Les hooks d'un même événement se
   concatènent entre couches ; `$overrides` permet à une couche de remplacer un
   événement.
6. **La couche machine reste la seule exception.** `machines/*.json` porte les
   valeurs d'un poste (racine des projets, statusline, outil de sûreté externe)
   sous forme de jetons, sans nom de compte ni chemin de répertoire personnel.

## Alternatives écartées

- **Deux variantes complètes Windows/Linux.** Duplication intégrale des
  settings, du `CLAUDE.md` et des hooks ; toute correction devrait être écrite
  deux fois, et les variantes divergeraient.
- **Remplacer les chemins Windows par des chemins Linux.** Résout un poste et
  retarde le défaut sur l'autre ; rejeté par la mission.
- **Chemins relatifs au répertoire courant.** Un `CLAUDE.md` ou un hook chargé
  depuis un autre projet casserait la résolution ; le référentiel doit rester
  absolu et ancré sur le poste.

## Conséquences

- Un clone frais doit être exécuté avec Node (les outils) et un interpréteur
  Python avec `yaml`/`jsonschema` pour l'étape schémas ; `node tools/verify.mjs`
  le vérifie et explique la remédiation.
- Un rendu de l'autre OS n'est possible qu'avec un contexte explicite ; le
  déploiement vers l'autre OS est refusé par conception.
- Les tests de portabilité (`tests/portability/`) échouent si un chemin de
  compte ou un jeton inconnu réapparaît dans les fichiers de première-partie.
- La validation runtime Windows reste à faire sur un poste Windows : ce poste
  Linux valide le rendu Windows par les tests, pas l'exécution.
- Un composant tiers non portable (skill `graphify` en PowerShell, plugin
  `security-guidance` avec modèles Anthropic par défaut) reste hors du périmètre
  d'édition locale ; il est signalé dans le rapport d'audit.
