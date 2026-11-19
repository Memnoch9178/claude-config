# Rapport de validation — 2026-11-19

- **Référentiel :** v0.16.0
- **Environnement :** Windows 11 build 26300, Claude Code 2.1.318, Node 24.20.0, Python 3.12.4, `jsonschema` 4.25.1, PyYAML 6.0.3
- **Portée :** référentiel, outils, hooks, agents, contrats, orchestrateur L2, console de supervision

## Commandes et résultats

| Commande | Résultat |
|---|---|
| `node tools/verify.mjs` | 3/3 étapes : schémas, tests, scan de secrets |
| `python tests/schemas/validate.py` | **23 contrôles, 0 échec** |
| `node --test tests/**/*.test.mjs` | **72 tests, 72 réussis, 0 échec** |
| `node tools/secret-scan.mjs` | 143 fichiers, **0 détection** |
| `node tools/mem-backup.mjs check <sauvegarde>` | 3/3 fichiers conformes |
| `node tools/smoke.mjs --live` | **HTTP 200**, `deepseek-flash[1m]`, blocs `thinking` + `text`, 293 jetons d'entrée / 2 de sortie |
| `deploy.mjs --apply --with-hooks` | **déployé** ; `--check` conforme ; sauvegarde `settings.json.bak-20261119T094440Z` |
| Hooks live (entrées forgées) | `publish-gate` → `ask` sur `git push` ; `secret-scan` → `deny` sur une valeur de secret |

## CI GitHub Actions — indisponible, cause établie

```
gh api repos/Memnoch9178/claude-config/actions/permissions/access
→ {"access_level":"none"}
```

Le workflow `validate.yml` est présent, valide et `active`. Chaque push produit néanmoins `startup_failure`, un workflow synthétique `BuildFailed`, et **0 job** : la signature d'un arrêt avant construction du graphe de jobs. Ici la cause est le **réglage d'accès aux Actions du compte**, pas le YAML — `enabled: true` au niveau du dépôt ne suffit pas quand `access_level` vaut `none`.

**Remédiation :** action du propriétaire du compte (Settings → Actions → General). Aucun réglage de compte n'a été modifié par l'agent.

**Substitut en place :** `node tools/verify.mjs` exécute localement les trois mêmes étapes et sort en code 1 au premier échec.

## Ce qui est prouvé

- Les quatre contrats (CT-01 à CT-04) valident leurs instances réelles et **refusent** des instances invalides (fixtures négatives).
- Le renderer fusionne quatre couches, échoue sur un scalaire non déclaré, et produit une sortie déterministe.
- Le déploiement écrit atomiquement, sauvegarde, vérifie la dérive et restaure.
- Les hooks `publish-gate` et `secret-scan` demandent/refusent avec des entrées forgées.
- Le catalogue de modèles a été obtenu par un **appel réel** à `GET https://api.deepseek.com/models`.
- Un appel réel `POST /anthropic/v1/messages` avec un outil déclaré et `tool_choice: auto` a renvoyé 200, des blocs `thinking` et `text`, et les compteurs d'usage. La compatibilité Anthropic du fournisseur est donc **observée**, pas seulement documentée.
- La file d'orchestration respecte le fencing, le bail, les dépendances et les reprises bornées.
- La console répond en lecture seule, exige un jeton hors boucle locale et refuse les écritures.
- La sauvegarde claude-mem réelle est vérifiée 3/3.

## Déploiement du 2026-11-19

`~/.claude/settings.json` a été remplacé par le rendu : allowlist de 19 commandes, `Bash(*)` retiré, `disableBypassPermissionsMode`, **15 plugins actifs** (noyau 9 + design 6), 5 hooks `PreToolUse`. Les cinq hooks ont été copiés dans `~/.claude/hooks` avec sauvegarde. Vérifié sur place : `publish-gate` demande validation, `secret-scan` refuse. Dernière sauvegarde : `settings.json.bak-20261119T094610Z`.

**Défaut trouvé pendant ce déploiement :** les quatre hooks refusaient un flux précédé d'un BOM — PowerShell en ajoute un — et l'échec fermé bloquait toute la session. Corrigé et verrouillé par deux tests.

**Routage design :** la suite de design a été réactivée après le déploiement ; le `CLAUDE.md` global reste cohérent avec les plugins actifs.

## Ce qui n'est pas prouvé

| Élément | Raison |
|---|---|
| Exécution réelle d'un worker `claude -p` | Aucun appel API dans la suite ; le worker factice est local |
| Latence et débit | Aucune mesure de charge |
| Déploiement vers `~/.claude` | **Action gatée**, non exécutée |
| CI distante | Actions désactivées au niveau du compte |
| Linux | Aucune machine accessible |
| Design de la console | Passe `ui-design:design-screen` non exécutée |

## Tâches bloquées à cette date

| Tâche | Blocage |
|---|---|
| P3-01 Origine d'`ANTHROPIC_AUTH_TOKEN` | Lecture des réglages VS Code bloquée par `cc-safety-net` ; action utilisateur |
| P3-02 Coffre de secrets | Q6 non tranchée |
| P3-03 Permissions live | Q5 non tranchée |
| P4-02 Politique de repli | Q2 non tranchée (repli intra-DeepSeek seulement) |
| P9, P11 Distribué et Linux | Q3 — aucune seconde machine |
| M10 Déploiement | Validation humaine requise |
