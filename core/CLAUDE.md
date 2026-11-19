# task-observer

Before the first tool call of any session — and before writing or
proposing a plan, not merely before executing one — invoke the
task-observer skill AND execute its Session Start Protocol (storage
check, frontmatter scan, review trigger). Loading the skill and running
the protocol are separate steps; a session that loads the file and stops
has activated nothing. Any turn that will involve a tool call counts; do
not classify the session as "too simple" from its opening message.

Select skills on the DECISION the request is about, not on the artefact it
arrived as. Name what the user is deciding, then match the installed skill
descriptions against that — a request handed over as a file to review
still needs the skill whose description names its subject.

After completing each task, list the observation records written this
session in the same turn and report a one-line summary from that listing
(ids and titles, or "none logged and why") — never from memory of
writing them. This is the activation backstop: it forces a look at the log,
so a session that silently skipped the protocol is discovered at the
first task boundary instead of never.

Loading a skill is not complete until you have queried the observation
log for OPEN observations naming it and read their bodies:
  find "C:/Users/geninasca/.claude/task-observer/skill-observations/observation-log" -maxdepth 1 \
    -name '*.md' -exec grep -l "skill:.*<skill-name>" {} +
(<skill-name> is the bare name: drop a plugin: prefix, up to the last
colon. A qualified pattern misses every entry filed under the bare name
and reports a clean zero; the bare one matches both spellings.)
Apply their insights to the current work — meaning: let them change what
you do in THIS task. Editing the skill file, or writing the rule into any
other file a later session reads, is acting on the observation and waits
for the review. See "Log, don't act" in SKILL.md. Run this at every skill
load, however many skills load in one session.

The grep, and any checkpoint line recording the load, run only in the same
batch as the Skill invocation, and take the skill name from a load that has
actually happened — never from a list of skills you built to load.

Bash on this machine: plain `bash` resolves to the WSL launcher
(C:\Windows\System32\bash.exe) — never use it. Always invoke Git Bash by
its full path: "C:/Program Files/Git/bin/bash.exe".

Where scripts run, the lookup and its checkpoint line are one command:
  "C:/Program Files/Git/bin/bash.exe" "C:/Users/geninasca/.claude/skills/task-observer/scripts/skill-load.sh" "C:/Users/geninasca/.claude/task-observer" <skill-name>
The Skill invocation and that call are ONE batch — emit them together,
one call per skill loaded, never the call in a later batch.

The task-observer workspace is:
  C:/Users/geninasca/.claude/task-observer
Every path the skill uses derives from that root and nothing else:
  C:/Users/geninasca/.claude/task-observer/skill-observations/observation-log/   (the log)
  C:/Users/geninasca/.claude/task-observer/skill-observations/cross-cutting-principles.md
  C:/Users/geninasca/.claude/task-observer/skill-updates/                        (staging root)
  C:/Users/geninasca/.claude/task-observer/skill-updates/PENDING.md              (staging manifest)
Never resolve any of them from the current working directory. This pinned
path is the single shared location for every project and agent.

The user's repositories live under:
  C:/memnoch

A subagent dispatched by a session that already runs this protocol does
not run it again and does not write to the log. The controller observes;
a subagent that notices something worth logging says so in its final
report, and the controller writes it.

An observation file comes into being only through
  MSYS_NO_PATHCONV=1 "C:/Program Files/Git/bin/bash.exe" "C:/Users/geninasca/.claude/skills/task-observer/scripts/new-observation.sh" <slug> "/c/Users/geninasca/.claude/task-observer"
which prints the path to write into. Never by copying another file's
header or counting a listing. Sur cette installation Windows, la forme
`C:/…` est réécrite par Git Bash et échoue : garder `MSYS_NO_PATHCONV=1`
et le chemin `/c/…`.

# graphify
- **graphify** (`~/.claude/skills/graphify/SKILL.md`) - any input to knowledge graph. Trigger: `/graphify`
When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

<!-- governance:environnement-windows:1.0.1 -->
## Environnement Windows (Git Bash, chemins)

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
  `~/.claude/hooks/no-script-edit.mjs` les refuse (observation 0022).
- Une charge non ASCII destinée à un exécutable natif (curl.exe, python.exe)
  ne passe jamais par la ligne de commande : Git Bash la corrompt. Écrire la
  charge dans un fichier UTF-8 et passer le fichier en argument.
- cc-safety-net ne peut pas analyser la source d'un script calculée : résoudre
  le chemin en littéral, ou passer par un fichier, avant de l'exécuter.
- Dans un appel shell groupé, `cd` ne retargete pas la commande suivante : ne pas s'y fier. Utiliser `git -C <repo>`, `npm --prefix <dir>` ou des chemins absolus ; si un `cd` est indispensable, imprimer `pwd` ou `git rev-parse --show-toplevel` dans la même commande et exiger la correspondance avant toute écriture.
<!-- /governance:environnement-windows -->

<!-- governance:design-routing:1.0.0 -->
## Routage design (designer-skills)

Plugins `design-research`, `ux-strategy`, `ui-design`, `design-ops`, `designer-toolkit` installés au niveau utilisateur. Pour toute tâche de conception, invoquer automatiquement le skill d'entrée ci-dessous (nom `plugin:skill`) avant de produire le livrable — sans attendre que l'utilisateur tape la commande.

| Tâche | Skill d'entrée |
|---|---|
| Recherche : personas, interviews, journey maps, tests d'utilisabilité, sondages, synthèse | `design-research:discover` |
| Cadrage : brief, architecture d'information, content strategy, benchmark, north star, métriques | `ux-strategy:strategize` |
| UI : écran, palette, typographie, grille, responsive, dark mode, hiérarchie visuelle, dataviz | `ui-design:design-screen` |
| Ops : handoff, spécification de livraison, critique, QA, sprint, dette design | `design-ops:handoff` ou `design-ops:design-critique` |
| Artefacts : rationale, case study, présentation, UX writing, adoption du design system | `designer-toolkit:start-here` |
| Point d'entrée incertain | `designer-toolkit:start-here` |

- Si plusieurs étapes s'appliquent, les ordonner : recherche → stratégie → UI → ops → artefacts ; n'invoquer que les étapes nécessaires.
- Le skill invoqué fait autorité : lire et suivre son contenu au lieu d'improviser des conseils génériques.
- Ne pas les invoquer pour du travail purement backend, infra ou data sans interface.
<!-- /governance:design-routing -->

<!-- governance:engineering-standards:1.0.1 -->
## Socle d'ingénierie (global)

Ces règles s'appliquent à tous les projets. Le détail vit dans `~/.claude/rules/` : les six règles communes (sécurité, architecture, tests, performance, documentation, dépendances) sont toujours chargées ; les règles spécialisées (frontend, mobile, desktop, IA, SEO, Windows, Linux, macOS, Docker, MCP) ne se chargent que sur les fichiers correspondants.

- Examine l'existant avant de modifier ; préfère le changement minimal cohérent ; ne réécris pas ce qui fonctionne.
- Détecte la stack réelle du projet (manifestes, extensions, configuration) et applique ses conventions ; n'impose pas la techno d'un projet à un autre.
- Vérifie tes changements avec la commande de test, de lint ou de build réellement définie par le projet, et cite la sortie. « Non exécuté » se déclare, ne se suppose pas.
- Sécurité : aucun secret dans le code ou les logs ; validation aux frontières ; autorisation côté serveur ; requêtes paramétrées.
- Documentation mise à jour dans le même changement ; décision non évidente consignée en ADR dans le dépôt.
- Gestion des ressources : charger le contexte utile seulement, éviter les duplications, ne pas multiplier les sous-agents, préférer les opérations ciblées.
- Opération risquée ou irréversible : demander confirmation. Ne jamais élargir une permission, changer de modèle, de fournisseur ou de routage sans accord explicite. Un mandat d'autonomie (« continue sans m'interrompre ») règle la cadence, jamais la portée : les actions gatées restent gatées.
- Suppression « complète » : la complétude se prouve par un balayage indépendant de l'inventaire du plan — racines projet, profil (Downloads, Documents, Desktop), `%TEMP%`, caches d'outils, archives — par nom et par contenu (motifs ancrés), puis par la répétition du même balayage après purge avec citation du zéro.
- Ne pas basculer en plan mode pendant que des sous-agents écrivent : le changement de mode bloque leurs écritures. Attendre leur fin ou les arrêter explicitement.
- Arbre de travail partagé : avant de diagnostiquer un échec de build ou de committer, attribuer chaque fichier modifié (`git status` contre les fichiers de la tâche) ; ne jamais restaurer un fichier étranger.
- Reprise ou jointure d'un dépôt : vérifier d'abord qu'aucun contrôleur n'est encore vivant (ListAgents ; mtime du transcript précédent) avant de prendre en main l'état mutable partagé. « Reprendre » suppose que le précédent s'est arrêté : le prouver.
- Avant la première édition source d'une tâche, nommer la décision et les skills choisis (ou « aucun, parce que… ») dans `~/.claude/checkpoints.log` — log canonique, appliqué par le hook `checkpoint-gate.mjs` : une session sans ligne `décision:` ajoutée depuis son démarrage se voit refuser sa première édition source (hors documentation, `~/.claude` et `%TEMP%`). Toute écriture dans un fichier source compte — y compris une correction d'espacement, de commentaire ou de formatage : le déclencheur porte sur l'action, jamais sur la taille de l'édition ; une règle de sélection non écrite ne se déclenche pas.
- Authentification vers un forge distant : ne jamais chercher un credential (helper git, `.forgejo`, variables d'environnement, page d'admin). Demander à l'utilisateur si le dépôt existe et comment il souhaite s'authentifier, puis lui laisser fournir le secret ou exécuter la commande. « Repository not found » est ambigu (absent ou privé) : c'est une question, pas un signal de sondage.
<!-- /governance:engineering-standards -->

