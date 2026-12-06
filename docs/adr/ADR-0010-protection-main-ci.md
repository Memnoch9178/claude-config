# ADR-0010 — Protection de main et chaîne CI de confiance

- **Statut :** accepté
- **Date :** 2026-12-06
- **Contexte :** `main` n'était pas protégée (aucune revue obligatoire, force
  push et suppression possibles). La CI utilisait des actions référencées par
  tag mobile (`@v4`, `@v5`), sans concurrence, sans délai maximal et avec les
  credentials du checkout persistés par défaut. La phase 1 demande de protéger
  main, d'imposer des validations fiables et de contrôler les publications.

## Options examinées

1. **Protection manuelle documentée seulement** — ne résiste pas à un push
   accidentel ou à une action automatisée.
2. **Protection avec tous les jobs de la matrice obligatoires** — bloque tant
   que Windows n'est pas qualifié ; la matrice Windows reste informative.
3. **Protection de main avec PR obligatoire, checks Ubuntu requis, force push
   et suppression interdits, administrateurs inclus ; CI épinglée et bornée** —
   protège la branche sans bloquer sur une plateforme non qualifiée.

## Décision

Retenir l'option 3 :

- protection de `main` : pull request obligatoire, check `validate
  (ubuntu-latest)` prévu et à armer après un premier run vert, force push et
  suppression interdits, administrateurs inclus ;
- workflow `validate` : `permissions: contents: read`, concurrence annulable,
  `timeout-minutes: 20`, checkout sans persistance des credentials ;
- actions épinglées par SHA de commit (`checkout`, `setup-node`,
  `setup-python`) avec la version en commentaire ;
- étape d'audit des privilèges indirects avant la porte de validation ;
- matrice Ubuntu/Windows conservée : Ubuntu est requis, Windows reste
  informatif tant qu'il n'est pas qualifié.

## Conséquences

- Toute modification de `main` passe par une PR et le check Ubuntu ; un
  administrateur ne peut pas contourner la protection sans la désactiver
  explicitement.
- Une action compromise ou déplacée ne peut pas changer de code sans modifier
  le SHA épinglé.
- Le checkout ne laisse pas le jeton GitHub dans le dépôt de travail.
- Windows reste visible dans la CI mais ne conditionne pas la fusion.
- La protection est une configuration GitHub, pas un fichier du dépôt : elle
  doit être vérifiée par `gh api` et documentée dans les runbooks.
- **Blocage constaté le 2026-12-06 :** GitHub Actions refuse de démarrer les
  jobs (« account is locked due to a billing issue »). Le check requis n'est
  donc pas armé : une PR peut être fusionnée sans validation distante. La
  porte locale reste obligatoire et la CI sera armée après régularisation du
  compte. Cet état ne doit pas être présenté comme une CI verte.

## Références

- `.github/workflows/validate.yml`
- `tools/privilege-audit.mjs`
- `tests/tools/workflow.test.mjs`
- `docs/runbooks/ci.md` (à créer lors de l'application)
