# ADR-0008 — Autorisations automatiques pour git, gh, grep et node

- **Statut :** remplacé par ADR-0009 (2026-12-06)
- **Date :** 2026-12-06
- **Contexte :** l'utilisateur demande explicitement que toutes les commandes
  `git`, `gh`, `grep` et `node` s'exécutent sans demande de validation, dans
  toutes les sessions. La politique précédente plaçait `git push` et `node`
  dans `ask`, et le hook `publish-gate` demandait confirmation pour `git push`
  et plusieurs commandes `gh`.

## Options examinées

1. **Conserver `ask` et le gate** — plus sûr, mais contredit la demande
   explicite et ralentit chaque opération Git/GitHub.
2. **Autoriser seulement les lectures** (`git status`, `gh pr view`, etc.) —
   insuffisant : l'utilisateur demande toutes les commandes.
3. **Allowlist large `Bash`/`PowerShell` pour `git`, `gh`, `grep`, `node` et
   retrait de ces commandes du `publish-gate`** — répond exactement à la
   demande, au prix d'une autonomie élevée sur des commandes capables d'écrire
   localement, de publier, de fusionner ou d'exécuter du code arbitraire.

## Décision

Retenir l'option 3 :

- ajouter `Bash(git)`, `Bash(git *)`, `Bash(gh)`, `Bash(gh *)`,
  `Bash(grep)`, `Bash(grep *)`, `Bash(node)`, `Bash(node *)` et leurs
  équivalents `PowerShell(...)` à `permissions.allow` ;
- retirer `Bash(git push *)`, `Bash(node *)` et `PowerShell(git push *)` de
  `permissions.ask` ;
- retirer `git push`, `gh release create`, `gh pr merge` et `gh repo create`
  des déclencheurs de `publish-gate.mjs` ;
- conserver le gate pour les autres publications et opérations externes :
  `docker push`, `docker rm/prune`, `npm/pnpm/yarn publish`,
  `twine/cargo upload`, `kubectl`, `helm`, `terraform`, `scp`,
  `rsync --delete`, `systemctl` ;
- conserver les règles `deny` de lecture des credentials et les autres
  garde-fous (checkpoint, no-script-edit, secret-scan).

## Conséquences

- Les commandes `git` et `gh` ne demandent plus de confirmation, y compris
  `git push`, `gh pr merge`, `gh release create` et `gh repo delete` si les
  droits GitHub l'autorisent.
- `node` peut exécuter du code arbitraire ; `node -e` et les scripts ne sont
  plus une barrière de permission. Les règles `deny` sur les outils de lecture
  ne protègent pas un sous-processus Node contre la lecture de fichiers.
- `grep` est autorisé sans confirmation pour la recherche de contenu.
- Les publications de conteneurs/paquets et les opérations cluster restent
  soumises au `publish-gate`.
- Le `doctor` signale ces règles comme « règles larges » : c'est attendu et
  documenté.
- Cette décision est réversible en retirant les règles larges et en restaurant
  les entrées `ask` et les déclencheurs du gate.

## Références

- `core/settings/base.json`
- `core/hooks/publish-gate.mjs`
- `tests/render/render.test.mjs`
- `tests/hooks/publish-gate.test.mjs`
