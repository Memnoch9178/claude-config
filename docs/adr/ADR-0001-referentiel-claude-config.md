# ADR-0001 — Le dépôt versionné est la source de vérité de la configuration

- **Statut :** accepté
- **Date :** 2026-11-19
- **Décideur :** propriétaire du poste (approbation du plan global)

## Contexte

La configuration Claude Code du poste existe aujourd'hui comme un état de fait : `~/.claude/settings.json` édité à la main, 23 plugins activés, pas de dépôt, pas de contrôle de dérive, aucune restauration testée. Deux sources définissent le modèle (`settings.model` et `ANTHROPIC_MODEL`), et la politique de permissions autorise toute commande shell. L'audit du 2026-11-19 a établi ces faits et produit un plan approuvé.

## Options envisagées

1. **Continuer avec `~/.claude` édité à la main.** Rejeté : non reproductible, aucun historique, aucune revue, rollback impossible.
2. **Scripts de déploiement sans dépôt.** Rejeté : pas d'historique ni de revue de changement ; les scripts deviennent eux-mêmes une configuration non versionnée.
3. **Dépôt Git privé + renderer + vérification de dérive.** Retenu.

## Décision

Le dépôt privé `claude-config` est la source de vérité. `~/.claude` est un artefact produit par le renderer à partir de quatre couches — base commune, profil, fragment OS, surcharge machine — et vérifié par empreinte. Les secrets ne sont jamais versionnés : ils sont injectés à l'exécution par un lanceur qui lit le coffre de l'OS.

## Conséquences

**Positives :** historique et revue de chaque changement ; rollback par tag ; reproductibilité Windows/Linux ; détection de dérive ; disparition des doubles définitions grâce à l'échec explicite du renderer sur conflit de scalaire.

**Négatives :** une étape de rendu supplémentaire entre l'édition et l'effet ; discipline requise pour ne pas éditer `~/.claude` directement.

**Risques et mitigation :** la dérive reste possible tant que le contrôle n'existe pas — `tools/drift.mjs` (P2-04) compare les empreintes et signale tout écart. Les hooks importés en v0 contiennent des chemins absolus : leur paramétrage est requis avant tout déploiement sur un autre poste (P2-03, P7-03).
