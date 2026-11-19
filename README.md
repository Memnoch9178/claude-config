# claude-config

Référentiel d'ingénierie de la configuration globale Claude Code — Windows et Linux.

**Statut :** bootstrap (v0.1.0). Le dépôt distant privé est la source de vérité ; `~/.claude` est un artefact déployé, jamais édité à la main hors procédure.

## Principes

- Une seule source de vérité ; toute modification passe par ce dépôt.
- Fragments (base, profil, OS, machine) fusionnés par le renderer ; le rendu échoue explicitement si deux sources définissent un scalaire avec des valeurs différentes.
- Aucun secret versionné : ils sont injectés à l'exécution par un lanceur.
- Les garde-fous sont techniques (hooks, permissions), jamais de simples instructions textuelles.
- Un propriétaire par fichier lors d'une exécution multi-agents ; vérification unique après la fin du lot.

## Arborescence

```
core/          configuration commune (règles, hooks, agents, skills, settings, MCP, politiques)
os/            fragments propres à Windows et Linux
machines/      surcharges par poste (jamais de secret)
tools/         renderer, déploiement, dérive, catalogue de modèles, coûts
tests/         tests du renderer, des hooks, des schémas, tests fumée
docs/          ADR, runbooks, matrices, référence
```

## État des tâches

| Tâche | État |
|---|---|
| P2-01 Bootstrap du dépôt et import v0 | fait |
| P2-02 Schémas des contrats (CT-01 à CT-04) | fait |
| P2-03 Renderer et tests | fait |
| P2-04 Déploiement, dérive, rollback | fait |
| P2-05 CI et scan de secrets | fait |
| P3-03 Politique de permissions définitive | à faire — `core/settings/base.json` est provisoire en attendant l'arbitrage Q5 |
| P3-04 Hooks `publish-gate` et `secret-scan` | faits — **non enregistrés**, enregistrement en P7-03 |
| P4-01 Catalogue de modèles | fait — `core/models/catalog.json` vérifié contre l'API le 2026-11-19 |
| P6-01/P6-02 Catalogue d'agents | fait — 9 agents validés contre CT-02 |
| P5-02 Contrat mémoire (CT-05) | fait |
| P7-02 Registre MCP | fait — 8 serveurs réels, 2 constats de sécurité |
| P5-01 Index des règles | **partiel** — structurel fait, revue sémantique à faire |
| P7-04 Catalogue des skills | fait — 19 152 jetons always-on mesurés |
| P5-04 Sauvegarde claude-mem | fait — première sauvegarde vérifiée 3/3 |
| P8-01 File d'orchestration L2 | fait — 8 tests (fencing, bail, dépendances) |
| P8-02 Lanceur de workers | fait — simulation par défaut, 5 tests sans appel API |
| P8-03 CLI et verrou | fait — 8 tests (verrou périmé, double worker refusé) |
| P10-01/P10-02 Console de supervision | **MVP** — API lecture seule + page, 6 tests ; TLS/OIDC et design formel à faire |
| P12-03 Validation globale | **partiel** — 72 tests + 23 contrôles verts ; rapport `docs/reports/validation-2026-11-19.md` |
| P3-05 Isolation | fait — runbook, **non testé** sur le poste |
| P6-04 Protocole de délégation | fait |
| P12-04 Documentation | fait — index `docs/README.md` |

## Import v0

`core/` contient l'import brut de la configuration existante : `CLAUDE.md` global, 16 modules de règles, les hooks `checkpoint-gate` et `no-script-edit` (avec leur test), les 3 agents auditeurs, et les skills `task-observer` et `graphify`.

Cet import n'est pas encore portable : les hooks contiennent des chemins absolus propres au poste. Leur paramétrage est l'objet de P2-03 et P7-03.

## Validation

```
python tests/schemas/validate.py
node --test tests/render/render.test.mjs tests/deploy/deploy.test.mjs tests/tools/secret-scan.test.mjs tests/hooks/publish-gate.test.mjs tests/hooks/secret-scan.test.mjs tests/models/models.test.mjs tests/tools/rules-index.test.mjs tests/tools/mem-backup.test.mjs tests/orchestrator/queue.test.mjs tests/orchestrator/worker.test.mjs tests/orchestrator/lock.test.mjs tests/orchestrator/cli.test.mjs tests/supervisor/server.test.mjs
node tools/secret-scan.mjs
```

La CI (`.github/workflows/validate.yml`) exécute exactement ces commandes à chaque push et pull request — **mais elle est actuellement inactive** : le compte a `actions/permissions/access = none`, donc chaque exécution s'arrête en `startup_failure` avec 0 job. En attendant le déblocage côté compte, la porte équivalente est locale :

```
node tools/verify.mjs
```

La première commande méta-valide les quatre schémas, valide chaque instance réelle (dont tous les profils et fragments OS) et vérifie que chaque fixture négative est refusée. La seconde couvre la fusion, les conflits, la suppression déclarée, le déterminisme et la dérive. Aucune dépendance ajoutée : `jsonschema` et `PyYAML` sont déjà présents sur le poste. Détail et limites dans `tests/schemas/README.md` et `tools/README.md`.

## Sécurité

Ne jamais committer de secret. `.gitignore` exclut les fichiers d'environnement et les surcharges locales ; un contrôle de secrets précède chaque commit. Le matériel d'authentification (`.credentials.json`, jetons de forge) reste hors dépôt.
