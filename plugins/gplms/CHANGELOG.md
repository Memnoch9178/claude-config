# Changelog GPLMS

## 0.1.2 — 2026-12-05

- Cycle de vie : une marketplace `claude-config` déjà enregistrée est mise à
  jour en conservant sa source ; un installateur local ne remplace plus une
  marketplace GitHub par un chemin local.
- Tests : 17 tests GPLMS, dont la réutilisation d'une marketplace existante.

## 0.1.1 — 2026-12-05

- Sécurité du hook `SessionStart` : le nom du projet n'est plus injecté dans le
  contexte du modèle ; seuls des faits énumérés (type, état, classification,
  nombre de documents) sont transmis. Un nom de dépôt ne peut donc plus
  injecter d'instructions.
- Sécurité des écritures `docs` : refus des liens symboliques sur chaque
  composant du chemin, vérification du parent réel et écriture atomique par
  fichier temporaire + renommage. `docs init` et `docs index` ne peuvent plus
  écrire hors du projet via `docs/`, `_meta/` ou un fichier symbolique.
- Tests : 16 tests GPLMS, dont un nom de projet hostile et deux scénarios de
  lien symbolique (répertoire et fichier).

## 0.1.0 — 2026-12-05

- Première version du plugin `gplms` : marketplace `claude-config`, manifeste,
  5 skills, 4 agents, 5 commandes, hook `SessionStart`.
- CLI Node sans dépendance : detect, audit, init, status, validate, docs,
  config, project detach, doctor, lifecycle.
- Installation par défaut dans `install/install.sh` et `install.ps1`, avec
  `--no-plugin` / `-NoPlugin`.
- Tests : 12 tests GPLMS ; installation et désinstallation vérifiées dans un
  `CLAUDE_CONFIG_DIR` isolé.
