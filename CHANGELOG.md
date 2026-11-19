# Changelog

## 0.2.0 — 2026-11-19

### Ajouté

- Contrats CT-01 à CT-04 en JSON Schema 2020-12 : fragment de settings, frontmatter d'agent, registre MCP, catalogue de modèles.
- Suite de validation `tests/schemas/validate.py` (jsonschema + PyYAML, aucune dépendance ajoutée) avec quatre fixtures négatives prouvant que chaque schéma refuse une instance invalide.
- `permissionMode: bypassPermissions` interdit par le contrat d'agent ; noms de variables de secret interdits dans le bloc `env` d'un fragment.

## 0.1.0 — 2026-11-19

### Ajouté

- Arborescence du référentiel : `core/`, `os/`, `machines/`, `tools/`, `tests/`, `docs/`.
- Import v0 : `CLAUDE.md` global, 16 modules de règles, hooks `checkpoint-gate` et `no-script-edit` (avec test), 3 agents auditeurs en lecture seule, skills `task-observer` et `graphify`.
- `manifest.json`, `VERSION`, politique de permissions de base (deny provisoire), registre MCP vide.
- ADR-0001 : le dépôt versionné comme source de vérité.
