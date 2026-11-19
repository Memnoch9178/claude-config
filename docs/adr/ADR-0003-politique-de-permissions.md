# ADR-0003 — Politique de permissions

- **Statut :** **proposé** — bloqué par l'arbitrage Q5
- **Date :** 2026-11-19
- **Artefact autoritatif :** `core/settings/schema/settings-fragment.schema.json` (contrat CT-01)

## Contexte

La configuration actuelle du poste autorise `Bash(*)` et `defaultMode: "auto"`. Toute commande shell est donc approuvée, sans isolation : un agent peut supprimer, publier ou exfiltrer sans qu'aucune barrière ne s'y oppose. La politique demandée est « autonomie avancée en environnement isolé, avec validation humaine avant publication ou déploiement ». Elle n'est aujourd'hui ni isolée, ni validée.

Deux mécanismes natifs changent la donne : `deny` l'emporte sur `allow` en toute circonstance, et un hook `PreToolUse` peut renvoyer `ask` — une décision différente du refus.

## Options

1. **`manual` partout.**` *Friction maximale*, aucune action sans confirmation. Sûr, mais incompatible avec le travail autonome attendu.
2. **`auto` + allowlist + `publish-gate`.** L'autonomie reste entière sur les actions locales et réversibles ; toute action externe ou irréversible (`git push`, `docker push`, `npm publish`, `kubectl`, `terraform`, `scp`, redémarrage de service) déclenche une demande de validation. C'est l'option recommandée.
3. **`auto` + confinement de répertoire** (`blockReadsOutsideWorkingDirectories`, `blockWritesOutsideWorkingDirectories`) + `publish-gate`. Plus strict, adapté à un poste où plusieurs projets cohabitent.

## Décision proposée

- `defaultMode: "auto"`, profil `developer` ou `autonomous`.
- Liste `deny` conservée et étendue aux stores de credentials.
- `publish-gate.mjs` enregistré en `PreToolUse` sur `Bash|PowerShell`.
- `secret-scan.mjs` enregistré en `PreToolUse` sur `Write|Edit`.
- `Bash(*)` retiré : la liste `allow` énumère les commandes de lecture et de test réellement utilisées ; le reste passe par la demande normale.

## Conséquences

**Positives :** l'autonomie ne s'arrête plus sur chaque `ls`, mais aucune publication ne part sans confirmation humaine.

**Négatives :** un faux positif du gate coûte une confirmation ; la liste `allow` doit être maintenue.

**Bloquant :** le choix entre l'option 2 et l'option 3 est l'arbitrage **Q5**. Tant qu'il n'est pas tranché, `core/settings/base.json` ne porte qu'une politique de refus provisoire et `Bash(*)` reste dans la configuration live.

## Ce qui invaliderait cette décision

Un environnement isolé permanent (conteneur dédié) rendrait l'option 3 inutile ; un incident de sécurité imposerait de passer à `manual` sans attendre.
