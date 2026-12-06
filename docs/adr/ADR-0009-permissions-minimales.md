# ADR-0009 — Permissions minimales et gate des mutations distantes

- **Statut :** accepté
- **Date :** 2026-12-06
- **Remplace :** ADR-0008
- **Contexte :** la phase 1 du programme de durcissement demande de corriger les
  permissions génériques, de contrôler les publications et d'identifier les
  privilèges indirects. ADR-0008 avait autorisé `git`, `gh`, `grep` et `node`
  en bloc, ce qui rendait le contournement trivial : `node -e`, `git push`,
  `gh api -X DELETE` et les scripts Git/gh n'étaient plus gated.

## Options examinées

1. **Conserver ADR-0008** — autonomie maximale, mais aucune barrière sur les
   publications, les suppressions et l'exécution de code arbitraire.
2. **Tout passer en `ask`** — sûr mais impraticable : chaque lecture de statut
   demanderait une confirmation.
3. **Allowlist de lectures et d'outils locaux revus, `ask` sur les mutations
   distantes, `deny` sur les formes d'exécution inline, gate restauré** —
   concilie le travail courant et le contrôle des effets externes.

## Décision

Retenir l'option 3 :

- `allow` : lectures Git (`status`, `diff`, `log`, `show`, `rev-parse`,
  `branch --list`, `remote -v`, `tag --list`, `ls-files`, `blame`, `fetch`),
  lectures gh (`pr view/list/diff/checks`, `issue view/list`, `run view/list`,
  `repo view`, `auth status`, `release view/list`), `git add`/`commit`, et
  outils locaux revus (`node tools/verify.mjs`, `doctor`, `secret-scan`,
  `render`, `rules-index`, `node --version`).
- `ask` : `git push/pull/switch/checkout/reset/clean/rebase/merge/tag/remote/
  config/stash`, mutations gh (`pr create/merge/close`, `release`, `repo`,
  `api`, `workflow`, `run rerun/cancel`), shells génériques (`bash`, `sh`,
  `zsh`), `pnpm`, `python`, `py`, publications de paquets/conteneurs.
- `deny` : `node -e/--eval/-p/--print/-`, `git push --force/-f`,
  `git reset --hard`, `git clean -fdx`, `git filter-branch`,
  `gh repo delete`, `gh release delete`, et les garde-fous de lecture de
  credentials existants.
- `publish-gate.mjs` gate à nouveau `git push`, les mutations `gh pr/release/
  repo`, `gh workflow run` et les écritures `gh api` (`-X` ou `-f`).

## Conséquences

- Les lectures courantes restent fluides ; les mutations distantes demandent
  une validation explicite, même si `acceptEdits` est actif.
- `node` n'est plus une permission générique : un script non listé demande une
  validation, et l'exécution inline est refusée.
- `grep` n'est plus une permission générique ; une recherche non listée
  demande validation.
- Les agents qui combinent `Bash` et `Write` restent des privilèges indirects
  à surveiller : `tools/privilege-audit.mjs` les classe en avertissement.
- Le `doctor` doit désormais rapporter `permissions.broadAllow = ok` ; les
  règles larges restantes sont un défaut.
- Exception explicite : `Bash(bash *)` est autorisé par ADR-0011 à la demande
  de l'utilisateur, avec un avertissement maintenu dans `doctor` et l'audit.
- Réversible en réintroduisant les règles d'ADR-0008, au prix assumé de la
  surface correspondante.

## Références

- `core/settings/base.json`
- `core/hooks/publish-gate.mjs`
- `tools/privilege-audit.mjs`
- `tests/hooks/publish-gate.test.mjs`
- `tests/tools/checks.test.mjs`
- `tests/security/privilege-audit.test.mjs`
