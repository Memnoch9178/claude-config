# claude-config

Référentiel d'ingénierie de la configuration globale Claude Code — Windows et Linux.

**Statut :** v0.26.0 (voir `CHANGELOG.md`). Le dépôt distant privé est la source de vérité ; `~/.claude` est un artefact déployé, jamais édité à la main hors procédure.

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
install/       installateurs Bash et PowerShell délégant au cycle de vie
tools/         renderer, déploiement, dérive, diagnostic, cycle de vie
tests/         tests du renderer, des hooks, des schémas, du cycle de vie
docs/          ADR, guides, runbooks, suivi, maturité, rapports
```

## État des tâches

| Tâche | État |
|---|---|
| P2-01 Bootstrap du dépôt et import v0 | fait |
| P2-02 Schémas des contrats (CT-01 à CT-04) | fait |
| P2-03 Renderer et tests | fait |
| P2-04 Déploiement, dérive, rollback | fait |
| P2-05 CI et scan de secrets | fait |
| P3-02 Chemin des secrets | fait — DPAPI existant conservé (ADR-0004) |
| P3-03 Politique de permissions définitive | **déployée** le 2026-11-19 (M10) |
| M10 Déploiement vers `~/.claude` | fait — sauvegarde, manifeste, `--check` conforme |
| P3-04 Hooks `publish-gate` et `secret-scan` | faits — enregistrés et portables (`{{CLAUDE_DIR}}`), rendus par `deploy` |
| P4-01 Catalogue de modèles | fait — `core/models/catalog.json` vérifié contre l'API le 2026-11-19 |
| P6-01/P6-02 Catalogue d'agents | fait — 16 agents validés et **déployés** |
| P5-02 Contrat mémoire (CT-05) | fait |
| P7-02 Registre MCP | fait — 8 serveurs réels, 2 constats de sécurité |
| P5-01 Index des règles | **partiel** — structurel fait, revue sémantique à faire |
| P7-04 Catalogue des skills | fait — 19 152 jetons always-on mesurés |
| P5-04 Sauvegarde claude-mem | fait — première sauvegarde vérifiée 3/3 |
| P8-01 File d'orchestration L2 | fait — 8 tests (fencing, bail, dépendances) |
| P8-02 Lanceur de workers | fait — simulation par défaut, 5 tests sans appel API |
| P8-03 CLI et verrou | fait — 8 tests (verrou périmé, double worker refusé) |
| P10-01/P10-02 Console de supervision | **MVP** — API lecture seule + page, 6 tests ; TLS/OIDC et design formel à faire |
| P12-03 Validation globale | **partiel** — porte locale verte (schémas, 162 tests, secrets) ; voir `docs/reports/validation-2026-12-05-maturity.md` |
| Industrialisation 2026-12-05 | fait — `tools/lifecycle.mjs`, `doctor`, résolveur d'environnement, installateurs ; voir `docs/reports/audit-2026-12-05.md` |
| Rendu portable et déploiement étendu | fait — intégré (session `memnoch-71`) ; voir `docs/reports/integration-2026-12-05.md` |
| Maturité 2026-12-05 | fait — `docs/maturity/` : 40 domaines, backlog, traçabilité ; aucun domaine M5/M6 |
| P3-05 Isolation | fait — runbook, **non testé** sur le poste |
| P6-04 Protocole de délégation | fait |
| P12-04 Documentation | fait — index `docs/README.md` |
| P4-03 Test fumée DeepSeek | fait — appel réel vérifié (200, thinking + text) |
| P7-01 Profils de plugins | fait — 15 actifs (noyau 9 + design 6), 8 désactivés |

## Cycle de vie

`tools/lifecycle.mjs` est l'interface unique ; il délègue aux outils existants sans dupliquer leur logique.

```bash
node tools/lifecycle.mjs doctor --json      # 0 conforme, 1 avertissement, 2 erreur
node tools/lifecycle.mjs inventory           # inventaire machine-readable
node tools/lifecycle.mjs status --json       # dépôt, cible, dérive
node tools/lifecycle.mjs validate            # porte locale
node tools/lifecycle.mjs deploy --os linux --profile developer --target ~/.claude   # simulation
```

Installation : `bash install/install.sh` (simulation) puis `--apply`. Windows : `powershell -File install/install.ps1` (simulation) puis `-Apply`. Les installateurs ne font aucun push, n'élèvent pas les privilèges et n'installent pas Claude Code. Guides : `docs/guides/`.

Limites connues : la CI distante reste inactive au niveau du compte ; `doctor` signale encore les règles d'exécution génériques, la version Claude Code postérieure au manifeste et la dérive de déploiement (cible 0.23.1, dépôt 0.25.0).

## Import v0

`core/` contient l'import brut de la configuration existante : `CLAUDE.md` global, 16 modules de règles, les hooks `checkpoint-gate` et `no-script-edit` (avec leur test), les 3 agents auditeurs, et les skills `task-observer` et `graphify`.

Cet import est désormais rendu portable : les hooks et `CLAUDE.md` utilisent des jetons résolus au déploiement (ADR-0005). Les chemins spécifiques au poste vivent dans la surcharge machine ou les variables d'environnement.

## Validation

Les dépendances Python sont épinglées dans `requirements-dev.txt`. `verify.mjs`
résout l'interpréteur dans cet ordre : `CLAUDE_CONFIG_PYTHON`, puis le `.venv` du
dépôt, puis `python3` (Windows : `python`).

```bash
# Linux
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt

# Windows
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt

node tools/verify.mjs
```

`verify.mjs` exécute les schémas, **tous** les tests découverts sous `tests/`, puis le
scan de secrets, puis sort en code 0 si tout passe, 1 si une étape échoue, 2 si une
étape n'a pas pu tourner (commande absente ou dépendances Python manquantes). `--list`
affiche les trois étapes sans rien lancer. Si `yaml` ou `jsonschema` manquent, l'étape
schémas s'arrête en code 2 avec un message de remédiation, sans exécuter `validate.py`.

Diagnostic : `node tools/lifecycle.mjs doctor --json` (lecture seule, aucun appel réseau).

L'étape schémas méta-valide les cinq contrats (CT-01 à CT-05), valide chaque instance réelle (dont
tous les profils et fragments OS) et vérifie que chaque fixture négative est refusée.
Les tests couvrent la fusion, les conflits, la suppression déclarée, le déterminisme,
la dérive, le déploiement, les hooks, les modèles, la file d'orchestration et la
console. Détail et limites dans `tests/schemas/README.md` et `tools/README.md`.

La CI (`.github/workflows/validate.yml`) installe `requirements-dev.txt` puis exécute
`node tools/verify.mjs` à chaque push et pull request — **mais elle est actuellement
inactive** : le compte a `actions/permissions/access = none`, donc chaque exécution
s'arrête en `startup_failure` avec 0 job. En attendant le déblocage côté compte, la
porte équivalente reste locale :

```bash
node tools/verify.mjs
```

## Sécurité

Ne jamais committer de secret. `.gitignore` exclut les fichiers d'environnement et les surcharges locales ; un contrôle de secrets précède chaque commit. Le matériel d'authentification (`.credentials.json`, jetons de forge) reste hors dépôt.
