# Rapport de validation — premier incrément d'industrialisation

- **Référentiel :** v0.24.0 (branche `mission/industrialisation-2026-12-05`, base `06afb59`)
- **Environnement :** Debian 13 (Linux 6.12.101), Node 24.23.0, Python 3.13.5 via `.venv`, Claude Code 2.1.337, Git 2.47.3, gh 2.106.1
- **Portée :** résolveur d'environnement, diagnostic, cycle de vie, installateurs, garde-fous de portabilité, audits permissions/MCP, tests, documentation, CI

## Commandes et résultats

| Commande | Résultat |
|---|---|
| `node tools/verify.mjs` (base `06afb59` avant incrément) | 87/87 tests, 31 contrôles, 162 fichiers, 0 secret, code 0 |
| `node tools/verify.mjs` (après incrément) | **121/121 tests**, 31 contrôles, 186 fichiers, 0 secret, code 0 |
| `node --test tests/tools/environment.test.mjs tests/tools/checks.test.mjs tests/tools/lifecycle.test.mjs tests/install/install.test.mjs` | 26 tests, 26 réussis, 0 échec |
| `node --test tests/portability/hardcoded-paths.test.mjs tests/tools/manifest.test.mjs tests/tools/workflow.test.mjs` | 8 tests, 8 réussis, 0 échec |
| `bash install/install.sh --target <mktemp> --profile developer` | code 0 ; doctor 0 erreur / 6 avertissements ; deploy en simulation ; cible inchangée |
| `node tools/lifecycle.mjs inventory` | JSON : 16 règles, 16 agents, 2 skills, 5 hooks, 8 MCP, 2 modèles, 3 profils, 2 fragments OS, 22 fichiers de test, 23 documents |
| `node tools/lifecycle.mjs status --json` | branche `mission/industrialisation-2026-12-05`, commit `06afb59`, cible `~/.claude` déployée en 0.23.1, dérive `true` |
| `node tools/doctor.mjs --json --target ~/.claude` | 0 erreur, 5 avertissements, code 1 |
| `bash -n install/install.sh` | code 0 |
| `bash install/install.sh --help` | code 0, options `--apply` et simulation affichées |
| `git diff --check` | aucune sortie, code 0 |

## Avertissements du diagnostic sur la cible réelle

1. `claude.version` : observé 2.1.337, manifeste vérifié avec 2.1.318.
2. `permissions.broadAllow` : `Bash(node *)`, `Bash(pnpm *)`, `Bash(python *)`, `Bash(py *)`.
3. `paths.hardcoded` : 18 occurrences de chemins utilisateur dans les sources.
4. `mcp.trust` : `plugin:claude-mem:mcp-search` non vérifié et activé.
5. `deploy.drift` : cible 0.23.1, dépôt 0.24.0.

Ces avertissements sont **documentés et non corrigés** : ils relèvent du rendu portable,
des settings ou des décisions de sécurité en cours dans une autre session, ou d'une
action utilisateur. Le registre `docs/tracking/registry.md` les référence.

## Ce qui est prouvé

- La résolution de plateforme et de chemins couvre Linux, WSL et Windows, les
  espaces, XDG, `CLAUDE_CONFIG_DIR`, `CLAUDE_PROJECTS_ROOT` et
  `TASK_OBSERVER_ROOT` (8 tests).
- Le diagnostic détecte le conflit NodeSource/npm Debian, le mode `auto` ou
  `bypassPermissions`, les règles larges, les chemins en dur, les MCP non
  vérifiés, les hooks absents, un fournisseur non-DeepSeek et la dérive (10 tests).
- Le cycle de vie expose les commandes, délègue `validate --list` à `verify.mjs`
  et produit un inventaire et un statut cohérents (5 tests).
- Les installateurs sont syntaxiquement valides, délèguent à `lifecycle.mjs`,
  n'utilisent ni `sudo npm`, ni `git push`, ni évaluation dynamique (3 tests).
- Le garde-fou de portabilité ne trouve des chemins utilisateur que dans les
  trois fichiers de dette connus (`core/CLAUDE.md`, `machines/pc-guillaume.json`,
  `core/hooks/no-script-edit.mjs`) et détecte une violation synthétique (2 tests).
- `VERSION`, manifeste, dernière entrée du changelog et README sont cohérents ;
  les chemins du manifeste existent (3 tests).
- La CI déclare la matrice Ubuntu/Windows, la porte unique et l'inventaire, sans
  `pull_request_target` ni secret (3 tests statiques).
- La simulation d'installation s'exécute de bout en bout et n'écrit pas dans la
  cible.
- La porte complète est verte sur Linux : schémas, 121 tests, 0 secret.

## Ce qui n'est pas prouvé

| Élément | Raison |
|---|---|
| Installateur PowerShell 5.1 | Aucun hôte Windows disponible ; non exécuté |
| `install.sh --apply` | Écriture réelle non exécutée pendant la validation |
| `install.sh --from-github` | Clone réseau non exécuté |
| CI GitHub Actions | Actions inactives au niveau du compte (`access = none`) ; matrice ajoutée mais non exécutée |
| API DeepSeek | Aucun appel facturable ; `smoke --live` non exécuté |
| Versions de Claude Code/Windows | Version observée seulement ; pas de matrice de compatibilité |
| Revue sémantique des règles/agents | Inventaire seulement |
| Starter set Task-observer (29 principes) | Non revu ; observation 0001 non fermée |
| Audits permissions et MCP | Documents produits ; recommandations **non appliquées** (settings/registre en attente de décision) |

## État Git

- Worktree : `<worktree mission>`
- Branche : `mission/industrialisation-2026-12-05`
- Aucun push pendant la validation ; la branche a ensuite été publiée en PR #1 et fusionnée dans `main` (`c882ae8`). L'arbre partagé et `~/.claude` n'ont pas été modifiés par la mission.

## Consolidation du rendu portable

Après intégration de `peer/rendu-portable-2026-12-05` (`0c15432`) et résolution
du conflit `tools/README.md`, la porte consolidée donne **148/148 tests**, 31
contrôles, 198 fichiers, 0 secret ; `doctor` 0 erreur / 3 avertissements.
Référentiel v0.25.0. Détail : `docs/reports/integration-2026-12-05.md`.
