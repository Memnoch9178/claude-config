# ADR-0011 — Exception `Bash(bash *)`

- **Statut :** accepté
- **Date :** 2026-12-06
- **Contexte :** la phase 1 a retiré les permissions d'exécution génériques.
  L'utilisateur demande explicitement, le 2026-12-06, d'autoriser `Bash(bash *)`
  au niveau global pour tous les projets afin de pouvoir lancer des scripts
  shell sans confirmation.

## Décision

Ajouter `"Bash(bash *)"` à `permissions.allow` dans
`core/settings/base.json`, et le retirer de `permissions.ask`.

L'exception n'est pas codée en dur dans l'audit : elle est déclarée dans
`core/settings/permissions-overrides.json` avec un propriétaire, une raison,
l'ADR de référence et une date d'expiration. `tools/privilege-audit.mjs` refuse
toute règle large sans attestation valide (ADR existant, date future, raison) ;
avec une attestation valide, il émet `settings.attested-broad-allow` en
avertissement. `doctor` continue de classer la règle en
`permissions.broadAllow = warning`. ADR-0009 reste la politique par défaut ;
ADR-0011 ne couvre que cette règle.

## Risque assumé

`bash *` exécute du code arbitraire et peut lancer n'importe quelle commande,
y compris des publications, des suppressions ou des lectures de secrets, sans
que le filtre de préfixe de Claude Code puisse inspecter le script. Le
`publish-gate` ne voit que la ligne `bash …` ; il ne peut pas analyser le
contenu d'un script exécuté. La protection restante est l'isolation système,
les règles `deny` de lecture, le scan de secrets et la revue humaine.

## Conséquences

- Les scripts shell lancés par `bash` ne demandent plus de validation.
- Les commandes `npm run/test`, `pnpm`, `python`, `py` et les mutations
  Git/gh restent en `ask` ; `publish-gate` reste actif sur les formes qu'il
  reconnaît.
- Toute règle large supplémentaire reste une erreur pour l'audit, sauf
  exception explicite documentée ici.
- Réversible en retirant la règle de `allow` et en la replaçant dans `ask`.

## Références

- `core/settings/base.json`
- `core/settings/permissions-overrides.json`
- `tools/privilege-audit.mjs`
- `tests/tools/checks.test.mjs`
- `tests/security/privilege-audit.test.mjs`
- ADR-0009
