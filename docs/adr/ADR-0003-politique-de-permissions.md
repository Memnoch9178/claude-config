# ADR-0003 — Politique de permissions

- **Statut :** **accepté** — 2026-11-19, arbitrage Q5 ; complété puis remplacé
  pour les commandes concernées par
  [ADR-0009](ADR-0009-permissions-minimales.md) (lectures explicites, mutations
  distantes en `ask`, gate restauré)
- **Date :** 2026-11-19
- **Artefact autoritatif :** `core/settings/schema/settings-fragment.schema.json` (contrat CT-01)

## Contexte

La configuration actuelle du poste autorise `Bash(*)` et `defaultMode: "auto"`. Toute commande shell est donc approuvée, sans isolation : un agent peut supprimer, publier ou exfiltrer sans qu'aucune barrière ne s'y oppose. La politique demandée est « autonomie avancée en environnement isolé, avec validation humaine avant publication ou déploiement ». Elle n'est aujourd'hui ni isolée, ni validée.

Deux mécanismes natifs changent la donne : `deny` l'emporte sur `allow` en toute circonstance, et un hook `PreToolUse` peut renvoyer `ask` — une décision différente du refus.

## Options

1. **`manual` partout.**` *Friction maximale*, aucune action sans confirmation. Sûr, mais incompatible avec le travail autonome attendu.
2. **`auto` + allowlist + `publish-gate`.** L'autonomie reste entière sur les actions locales et réversibles ; toute action externe ou irréversible (`git push`, `docker push`, `npm publish`, `kubectl`, `terraform`, `scp`, redémarrage de service) déclenche une demande de validation. C'est l'option recommandée.
3. **`auto` + confinement de répertoire** (`blockReadsOutsideWorkingDirectories`, `blockWritesOutsideWorkingDirectories`) + `publish-gate`. Plus strict, adapté à un poste où plusieurs projets cohabitent.

## Décision

Option 2 retenue le 2026-11-19 : **`auto` + allowlist + `publish-gate`**.

- `defaultMode: "auto"`, `disableBypassPermissionsMode: "disable"`.
- `Bash(*)` **retiré** ; la liste `allow` énumère 19 commandes de lecture, de test et de versionnage réellement utilisées.
- Liste `deny` conservée et étendue aux stores de credentials et aux commandes destructives (`rm -rf /`, `format`, `diskpart`, `shutdown`, `reg delete`).
- `publish-gate.mjs` enregistré en `PreToolUse` sur `Bash|PowerShell`.
- `secret-scan.mjs` enregistré en `PreToolUse` sur `Write|Edit`.

## Conséquences

**Positives :** l'autonomie ne s'arrête plus sur chaque `ls`, mais aucune publication ne part sans confirmation humaine.

**Négatives :** un faux positif du gate coûte une confirmation ; la liste `allow` doit être maintenue.

**État :** la politique est dans `core/settings/base.json`. Elle n'est **pas encore active** : le déploiement vers `~/.claude` attend l'accord explicite (M10), et les hooks `publish-gate`, `secret-scan` et `secret-patterns` doivent être copiés par `deploy.mjs --with-hooks`.

## Ce qui invaliderait cette décision

Un environnement isolé permanent (conteneur dédié) rendrait l'option 3 inutile ; un incident de sécurité imposerait de passer à `manual` sans attendre.
