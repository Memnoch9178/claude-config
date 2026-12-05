# Rapport de validation — 2026-12-05

- **Référentiel :** v0.23.1
- **Environnement :** Debian 13, noyau Linux 6.12.101, Node 24.23.0, Python 3.13.5 via `.venv` (lien vers `~/.local/share/claude-config-venv`), `jsonschema` 4.25.1, PyYAML 6.0.3
- **Portée :** porte de validation locale, documentation, CI

## Défaut trouvé et corrigé

Sur un poste Linux, `node tools/verify.mjs` sortait en code 1 :

```
ModuleNotFoundError: No module named 'yaml'
```

L'étape `schemas` appelait `python3` système, sans PyYAML, alors que le venv du
poste contenait les versions épinglées. Les étapes `tests` (78/78) et `secrets`
(158 fichiers, 0 détection) passaient malgré l'échec.

`tools/verify.mjs` résout désormais l'interpréteur dans cet ordre :
`CLAUDE_CONFIG_PYTHON`, puis `.venv` du dépôt, puis `python3`/`python`. Une sonde
`import yaml, jsonschema` s'exécute avant l'étape schémas ; si elle échoue, la
porte affiche un message de remédiation, marque `schemas` en code 2 et continue
les autres étapes.

## Commandes et résultats

Validation exécutée sur un arbre de travail détaché propre (commit parent
`a7a79fb` plus ce changement), afin d'isoler le résultat des modifications non
versionnées présentes sur le poste au même moment.

| Commande | Résultat |
|---|---|
| `node tools/verify.mjs` | `schemas` : 31 contrôles, 0 échec ; `tests` : 87/87 ; `secrets` : 162 fichiers, 0 détection ; code 0 |
| `node tools/verify.mjs --list` | 3 étapes ; interpréteur résolu : `.venv/bin/python` |
| `node --test tests/tools/verify.test.mjs` | 10 tests, 10 réussis, 0 échec |
| `CLAUDE_CONFIG_PYTHON=/bin/false node tools/verify.mjs` | `FAIL schemas (2)` avec le message de remédiation ; `tests` 87/87 ; `secrets` 162 fichiers ; code 2 |
| `git diff --check` (fichiers du changement) | aucune sortie |

Extrait de `--list` (chemin du dépôt abrégé en `<repo>`) :

```
schemas: <repo>/.venv/bin/python tests/schemas/validate.py
tests: <node> --test tests/deploy/deploy.test.mjs ... tests/tools/verify.test.mjs
secrets: <node> tools/secret-scan.mjs
```

## Ce qui est prouvé

- La résolution de l'interpréteur suit l'ordre annoncé, y compris le cas Windows
  (`Scripts/python.exe`), la variable vide et la priorité de
  `CLAUDE_CONFIG_PYTHON` — couverts par 9 tests unitaires.
- La sonde refuse un interpréteur absent ou en échec et accepte un succès.
- La porte complète est verte sur Linux : schémas, 87 tests, scan de secrets.
- Le garde d'entrée suit les liens symboliques : une invocation par lien symbolique
  exécute réellement la porte au lieu de sortir en 0 sans rien faire (test POSIX).
- Le code de sortie distingue 0 (tout passe), 1 (une étape échoue) et 2 (une étape
  n'a pas pu tourner) ; le chemin sans dépendances sort en 2.
- Le chemin d'échec est actionnable : `FAIL schemas (2)`, message nommant
  `requirements-dev.txt` et `CLAUDE_CONFIG_PYTHON`, autres étapes exécutées.
- La CI appelle désormais `node tools/verify.mjs` après installation de
  `requirements-dev.txt` ; elle n'entretient plus une liste de tests dupliquée.

## Ce qui n'est pas prouvé

| Élément | Raison |
|---|---|
| CI GitHub Actions | **Non vérifiée** — `actions/permissions/access = none` au niveau du compte ; l'exécution s'arrête en `startup_failure` |
| Windows | **Non revalidé** — aucune machine Windows dans cette session ; seuls les tests unitaires de résolution couvrent le chemin `Scripts/python.exe` |
| Déploiement vers `~/.claude` | **Non exécuté** — hors périmètre de ce changement |
| `python3 -m venv .venv` et `pip install -r requirements-dev.txt` | **Non exécutés ici** — le `.venv` local est un lien vers un venv existant conforme ; l'installation réseau n'a pas été utilisée |
| Effet réel du workflow CI | **Non exécuté** — seule sa conformité textuelle à la porte locale est établie |

Aucun secret, aucune donnée personnelle dans ce rapport.
