# Changelog GPLMS

## 0.1.0 — 2026-12-05

- Première version du plugin `gplms` : marketplace `claude-config`, manifeste,
  5 skills, 4 agents, 5 commandes, hook `SessionStart`.
- CLI Node sans dépendance : detect, audit, init, status, validate, docs,
  config, project detach, doctor, lifecycle.
- Installation par défaut dans `install/install.sh` et `install.ps1`, avec
  `--no-plugin` / `-NoPlugin`.
- Tests : 12 tests GPLMS ; installation et désinstallation vérifiées dans un
  `CLAUDE_CONFIG_DIR` isolé.
