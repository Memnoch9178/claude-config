# Conception — assainir la porte de validation et la documentation

- **Date :** 2026-12-05
- **Portée :** outillage de validation, documentation, CI
- **Décision utilisateur :** périmètre « assainir + documenter », publication directe sur `main`

## Intention

Le dépôt est sain sur le fond — 78 tests Node passent, le scan de secrets est propre —
mais sa porte locale échoue sur un poste Linux fraîchement cloné, et sa documentation
annonce un état périmé. L'objectif est de restaurer la confiance dans
`node tools/verify.mjs`, de rendre la CI équivalente à cette porte, et de consigner la
validation Linux, **sans toucher au comportement des hooks, des permissions ou du
déploiement**.

Défaut observé ce jour : `node tools/verify.mjs` sort en code 1. L'étape `schemas`
échoue avec `ModuleNotFoundError: No module named 'yaml'` parce que le script appelle
`python3` système, alors que le venv du projet
(`~/.local/share/claude-config-venv`) contient exactement les versions épinglées
(PyYAML 6.0.3, jsonschema 4.25.1). Les étapes `tests` (78/78) et `secrets` (158
fichiers, 0 détection) passent.

## Objectifs

1. `verify.mjs` résout explicitement l'interpréteur Python : `CLAUDE_CONFIG_PYTHON`,
   puis `.venv` du dépôt, puis `python3` (POSIX) / `python` (Windows).
2. Avant l'étape `schemas`, une sonde vérifie `import yaml, jsonschema` ; en cas
   d'absence, message de remédiation actionnable et code 2, au lieu d'une trace.
3. Le README reflète la réalité : version, statuts de tâches factuels, commande de
   validation qui fonctionne, note CI exacte.
4. Un rapport de validation daté `docs/reports/validation-2026-12-05.md` consigne la
   première validation Linux avec les sorties réelles et les limites déclarées.
5. La CI installe `requirements-dev.txt` puis exécute `node tools/verify.mjs` ; la
   liste des tests n'est plus dupliquée dans le workflow.
6. Tests unitaires de la résolution d'interpréteur et de la sonde.
7. Version `0.23.1` alignée entre `VERSION`, `manifest.json` et `CHANGELOG.md` ;
   `.venv/` ajouté au `.gitignore`.
8. Un commit cohérent, poussé directement sur `main`.

## Non-objectifs

- Aucun changement de comportement des hooks, des permissions ou du déploiement.
- Pas d'avancement de P5-01, P7-03, P10 (TLS/OIDC) ni des tâches partielles.
- Pas de correction du réglage de compte GitHub Actions (`access_level: none`).
- Pas de déploiement vers `~/.claude`.
- Aucune nouvelle dépendance.

## Anti-objectifs

- Coder en dur un chemin absolu propre à ce poste dans le dépôt.
- Affaiblir la porte : sauter les schémas sans échec, ou sortir 0 quand une étape
  n'a pas tourné.
- Documenter une commande non exécutée ou un état non vérifié.

## Approches considérées

| Approche | Verdict |
|---|---|
| A. Installer PyYAML/jsonschema dans le Python système | Rejetée : modifie la machine hors dépôt, non reproductible, PEP 668 |
| B. Créer un venv local sans changer `verify.mjs` | Rejetée : la résolution reste implicite, l'erreur reste une trace illisible |
| C. Résolution explicite (env → `.venv` → python3/python) + sonde + message | **Retenue** : portable, testable, aucune dépendance |
| D. Remplacer la validation Python par un validateur Node | Rejetée : nouvelle dépendance et réécriture pour un défaut d'environnement |

## Décidé

- Ordre de résolution : `CLAUDE_CONFIG_PYTHON` s'il est défini ; sinon
  `.venv/bin/python` (POSIX) ou `.venv/Scripts/python.exe` (Windows) si présent ;
  sinon `python3` / `python`. `--list` affiche l'interpréteur résolu.
- La sonde échoue en code 2 avec un message nommant `requirements-dev.txt` et
  `CLAUDE_CONFIG_PYTHON` ; les autres étapes tournent quand même et le résumé
  affiche `FAIL schemas (2)`. Le processus sort en 2 si une étape n'a pas pu
  tourner, 1 si une étape a échoué, 0 si tout est passé.
- Le script ne se déclenche comme point d'entrée que s'il est réellement exécuté
  (`import.meta.main`, repli `realpathSync`) : une invocation par lien symbolique
  ne produit pas un faux vert silencieux.
- Sur ce poste, un `.venv` local (lien vers le venv conforme existant) rend
  `node tools/verify.mjs` vert sans variable d'environnement ; `.venv` est ignoré.
- Un seul commit, message au style du dépôt (`fix: ...`), puis `git push origin main`.
- Le rapport de validation distingue explicitement ce qui est prouvé de ce qui ne
  l'est pas (CI distante inactive, Windows non revalidé).

## Reste à l'implémenteur

- Formulation exacte des messages, ordre des tests ajoutés, mise en forme du README.
- Découpage du commit (un seul commit demandé).

## Vérification prévue

| Commande | Attendu |
|---|---|
| `node --test tests/tools/verify.test.mjs` | tous les tests du fichier passent |
| `node tools/verify.mjs` | `schemas` = 31 contrôles, 0 échec ; tests ≥ 87, 0 échec ; secrets = 0 détection |
| `node tools/verify.mjs --list` | 3 étapes, interpréteur résolu affiché |
| `git diff --check` | aucune erreur d'espacement |
| CI GitHub Actions | **non vérifiée** — Actions inactives au niveau du compte |
